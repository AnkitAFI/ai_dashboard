import hashlib
import json
import logging
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, Optional
from urllib.parse import unquote

from fastapi import Request
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.models.legacy_models import PaymentOrder
from app.models.schema_v2 import GoogleAdsConversion, UserAttribution

logger = logging.getLogger(__name__)

IST = timezone(timedelta(hours=5, minutes=30))
PAID_PLAN_IDS = ("starter", "basic", "premium", "enterprise")
GCLID_WINDOW_DAYS = 90


def _parse_iso_dt(value: Optional[str]) -> Optional[datetime]:
    if not value or not isinstance(value, str):
        return None
    try:
        normalized = value.strip().replace("Z", "+00:00")
        dt = datetime.fromisoformat(normalized)
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)
        return dt
    except Exception:
        return None


def _to_utc(dt: datetime) -> datetime:
    """Convert naive (assumed IST in payment_order_router) or aware datetime to UTC."""
    if dt.tzinfo is None:
        return dt.replace(tzinfo=IST).astimezone(timezone.utc)
    return dt.astimezone(timezone.utc)


def _to_ist(dt: datetime) -> datetime:
    """Convert naive (assumed IST in payment_order_router) or aware datetime to IST."""
    if dt.tzinfo is None:
        return dt.replace(tzinfo=IST)
    return dt.astimezone(IST)


def compute_sha256_email(email: Optional[str]) -> Optional[str]:
    """
    Plain unsalted SHA-256 hex digest of lowercase, trimmed email
    for Google Ads Enhanced Conversions for Leads.
    (Do NOT reuse User.email_hash, which is HMAC-SHA256.)
    """
    if not email or not isinstance(email, str):
        return None
    normalized = email.strip().lower()
    if not normalized:
        return None
    return hashlib.sha256(normalized.encode("utf-8")).hexdigest()


def _read_cookie_json(request: Optional[Request], cookie_name: str) -> Dict[str, Any]:
    if not request or not getattr(request, "cookies", None):
        return {}
    raw = request.cookies.get(cookie_name)
    if not raw:
        return {}
    try:
        parsed = json.loads(unquote(raw))
        return parsed if isinstance(parsed, dict) else {}
    except Exception:
        return {}


def extract_attribution_from_request(
    request: Optional[Request],
    payload_attr: Any = None,
) -> Optional[Dict[str, Any]]:
    """
    Combines optional frontend JSON attribution payload with first-party cookies
    (_insydz_gclid and _insydz_attr) as a server-side fallback.
    """
    data: Dict[str, Any] = {}

    cookie_attr = _read_cookie_json(request, "_insydz_attr")
    cookie_gclid = _read_cookie_json(request, "_insydz_gclid")

    if cookie_attr:
        data.update(cookie_attr)

    if payload_attr is not None:
        if hasattr(payload_attr, "model_dump"):
            payload_dict = payload_attr.model_dump(exclude_none=True)
        elif hasattr(payload_attr, "dict"):
            payload_dict = payload_attr.dict(exclude_none=True)
        elif isinstance(payload_attr, dict):
            payload_dict = {k: v for k, v in payload_attr.items() if v is not None}
        else:
            payload_dict = {}
        data.update(payload_dict)

    # Prefer explicit payload click IDs if present, else fall back to _insydz_gclid cookie
    for key in ("gclid", "gbraid", "wbraid", "gclid_captured_at"):
        if not data.get(key) and cookie_gclid.get(key):
            data[key] = cookie_gclid[key]

    has_any = any(
        data.get(k)
        for k in (
            "channel",
            "sub_channel",
            "utm_source",
            "utm_medium",
            "utm_campaign",
            "utm_content",
            "utm_term",
            "gclid",
            "gbraid",
            "wbraid",
            "fbclid",
            "referrer_url",
            "landing_page",
        )
    )
    return data if has_any else None


def _safe_str(val: Any, max_len: int) -> Optional[str]:
    if val is None:
        return None
    s = str(val).strip()
    return s[:max_len] if s else None


def save_user_attribution(
    db: Session,
    user_id: int,
    attribution_data: Optional[Dict[str, Any]],
    signup_method: str = "email",
) -> Optional[UserAttribution]:
    """
    Idempotently saves first-touch attribution & Google click IDs for a newly created user.
    Never raises — attribution failures must never break user registration.
    """
    if not user_id or not attribution_data:
        return None

    try:
        existing = (
            db.query(UserAttribution)
            .filter(UserAttribution.user_id == user_id)
            .first()
        )
        if existing:
            return existing

        gclid = _safe_str(attribution_data.get("gclid"), 255)
        gbraid = _safe_str(attribution_data.get("gbraid"), 255)
        wbraid = _safe_str(attribution_data.get("wbraid"), 255)

        gclid_captured_at = _parse_iso_dt(attribution_data.get("gclid_captured_at"))
        if (gclid or gbraid or wbraid) and not gclid_captured_at:
            gclid_captured_at = datetime.now(timezone.utc)

        first_touch_at = _parse_iso_dt(attribution_data.get("first_touch_at"))
        raw_params = attribution_data.get("raw_params")
        if not isinstance(raw_params, dict):
            raw_params = None

        record = UserAttribution(
            user_id=user_id,
            channel=_safe_str(attribution_data.get("channel"), 100),
            sub_channel=_safe_str(attribution_data.get("sub_channel"), 100),
            utm_source=_safe_str(attribution_data.get("utm_source"), 255),
            utm_medium=_safe_str(attribution_data.get("utm_medium"), 255),
            utm_campaign=_safe_str(attribution_data.get("utm_campaign"), 255),
            utm_content=_safe_str(attribution_data.get("utm_content"), 255),
            utm_term=_safe_str(attribution_data.get("utm_term"), 255),
            gclid=gclid,
            gbraid=gbraid,
            wbraid=wbraid,
            gclid_captured_at=gclid_captured_at,
            fbclid=_safe_str(attribution_data.get("fbclid"), 255),
            referrer_url=_safe_str(attribution_data.get("referrer_url"), 2000),
            landing_page=_safe_str(attribution_data.get("landing_page"), 2000),
            signup_method=_safe_str(signup_method, 50),
            raw_params=raw_params,
            first_touch_at=first_touch_at,
        )
        db.add(record)
        db.commit()
        db.refresh(record)
        return record
    except IntegrityError:
        db.rollback()
        return (
            db.query(UserAttribution)
            .filter(UserAttribution.user_id == user_id)
            .first()
        )
    except Exception as exc:
        db.rollback()
        logger.warning("save_user_attribution failed (non-fatal) user=%s: %s", user_id, exc)
        return None


def refresh_click_id_for_free_user(
    db: Session,
    user: Any,
    request: Optional[Request],
    payload_attr: Any = None,
) -> Optional[UserAttribution]:
    """
    For existing FREE users (who have never purchased a paid plan yet), attaches or
    refreshes Google click IDs (gclid/gbraid/wbraid) when they arrive from a newer
    Google Ad click and log in or open checkout.

    - Never touches users who already paid or already have a GoogleAdsConversion row.
    - Preserves original signup channel/UTMs if UserAttribution already exists.
    - Never raises — safe on login and checkout paths.
    """
    if not user or not getattr(user, "id", None):
        return None

    try:
        attr_data = extract_attribution_from_request(request, payload_attr)
        if not attr_data:
            return None

        gclid = _safe_str(attr_data.get("gclid"), 255)
        gbraid = _safe_str(attr_data.get("gbraid"), 255)
        wbraid = _safe_str(attr_data.get("wbraid"), 255)
        if not (gclid or gbraid or wbraid):
            return None

        incoming_captured_at = _parse_iso_dt(attr_data.get("gclid_captured_at")) or datetime.now(timezone.utc)
        now_utc = datetime.now(timezone.utc)
        if (now_utc - _to_utc(incoming_captured_at)).total_seconds() > GCLID_WINDOW_DAYS * 86400:
            return None

        # Never modify attribution for users who already converted or already paid in the past
        existing_conv = (
            db.query(GoogleAdsConversion.id)
            .filter(GoogleAdsConversion.user_id == user.id)
            .first()
        )
        if existing_conv:
            return None

        prior_paid = (
            db.query(PaymentOrder.id)
            .filter(
                PaymentOrder.user_id == user.id,
                PaymentOrder.status == "paid",
                PaymentOrder.plan_id.in_(PAID_PLAN_IDS),
            )
            .first()
        )
        if prior_paid:
            return None

        existing_attr = (
            db.query(UserAttribution)
            .filter(UserAttribution.user_id == user.id)
            .first()
        )

        if not existing_attr:
            return save_user_attribution(
                db,
                user.id,
                attr_data,
                signup_method="existing_user",
            )

        # Preserve original signup channel/UTMs; only update click ID if newer
        should_update = False
        if not existing_attr.gclid_captured_at:
            should_update = True
        else:
            stored_utc = _to_utc(existing_attr.gclid_captured_at)
            if _to_utc(incoming_captured_at) > stored_utc:
                should_update = True

        if should_update:
            existing_attr.gclid = gclid
            existing_attr.gbraid = gbraid
            existing_attr.wbraid = wbraid
            existing_attr.gclid_captured_at = incoming_captured_at
            db.commit()
            db.refresh(existing_attr)

        return existing_attr
    except Exception as exc:
        db.rollback()
        logger.warning(
            "refresh_click_id_for_free_user failed (non-fatal) user=%s: %s",
            getattr(user, "id", None),
            exc,
        )
        return None


def record_plan_purchase_conversion(
    db: Session,
    user: Any,
    order: PaymentOrder,
) -> Optional[GoogleAdsConversion]:
    """
    Logs a Google Ads 'Plan purchase' conversion row ONLY when:
      1. The order is a paid subscription plan (starter, basic, premium, enterprise) — excludes ai_credits_*.
      2. This is the user's FIRST paid plan purchase (no prior paid plan orders, no existing GoogleAdsConversion).
      3. The user has a stored gclid, gbraid, or wbraid.
      4. If within 90 days of click capture -> queued as 'pending'. If > 90 days -> 'skipped_expired'.

    Never raises — conversion tracking must never break payment verification or webhooks.
    """
    if not user or not order:
        return None

    try:
        plan_id = (getattr(order, "plan_id", None) or "").strip().lower()
        if plan_id not in PAID_PLAN_IDS:
            return None
        if getattr(order, "status", None) != "paid":
            return None

        # 1. Fast idempotency check: already logged a conversion for this user?
        existing_conv = (
            db.query(GoogleAdsConversion)
            .filter(GoogleAdsConversion.user_id == user.id)
            .first()
        )
        if existing_conv:
            return existing_conv

        # 2. Existing-user / renewal protection: check for any prior paid plan order
        prior_paid_order = (
            db.query(PaymentOrder.id)
            .filter(
                PaymentOrder.user_id == user.id,
                PaymentOrder.id != order.id,
                PaymentOrder.status == "paid",
                PaymentOrder.plan_id.in_(PAID_PLAN_IDS),
            )
            .first()
        )
        if prior_paid_order:
            return None

        # 3. Require stored gclid, gbraid, or wbraid on user_attributions
        attr = (
            db.query(UserAttribution)
            .filter(UserAttribution.user_id == user.id)
            .first()
        )
        if not attr or not (attr.gclid or attr.gbraid or attr.wbraid):
            return None

        paid_at_raw = getattr(order, "paid_at", None) or getattr(order, "created_at", None) or datetime.utcnow()
        paid_at_utc = _to_utc(paid_at_raw)
        paid_at_ist = _to_ist(paid_at_raw)

        # 4. Enforce 90-day Google Ads click attribution window
        upload_status = "pending"
        upload_error = None
        if attr.gclid_captured_at:
            captured_utc = _to_utc(attr.gclid_captured_at)
            if (paid_at_utc - captured_utc).total_seconds() > GCLID_WINDOW_DAYS * 86400:
                upload_status = "skipped_expired"
                upload_error = f"Purchase occurred more than {GCLID_WINDOW_DAYS} days after ad click"

        conversion_time_str = paid_at_ist.strftime("%Y-%m-%d %H:%M:%S+05:30")
        order_ref = (
            getattr(order, "razorpay_payment_id", None)
            or getattr(order, "invoice_number", None)
            or f"order_{order.id}"
        )
        sha256_email = compute_sha256_email(getattr(user, "email", None))

        conv = GoogleAdsConversion(
            user_id=user.id,
            payment_order_id=order.id,
            plan_id=plan_id,
            gclid=attr.gclid,
            gbraid=attr.gbraid,
            wbraid=attr.wbraid,
            sha256_email=sha256_email,
            conversion_name="Plan purchase",
            conversion_time=conversion_time_str,
            conversion_value=order.amount,
            conversion_currency=getattr(order, "currency", None) or "INR",
            order_id=str(order_ref)[:120],
            upload_status=upload_status,
            upload_error=upload_error,
        )
        db.add(conv)
        db.commit()
        db.refresh(conv)
        logger.info(
            "Recorded Google Ads conversion user=%s plan=%s value=%s status=%s",
            user.id,
            plan_id,
            order.amount,
            upload_status,
        )
        return conv
    except IntegrityError:
        db.rollback()
        return (
            db.query(GoogleAdsConversion)
            .filter(GoogleAdsConversion.user_id == user.id)
            .first()
        )
    except Exception as exc:
        db.rollback()
        logger.warning("record_plan_purchase_conversion failed (non-fatal) user=%s: %s", getattr(user, "id", None), exc)
        return None
