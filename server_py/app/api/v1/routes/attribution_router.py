import csv
import io
import os
from datetime import datetime, timezone
from typing import Any, Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import StreamingResponse
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.db.session import get_db
from app.models.schema_v2 import GoogleAdsConversion, UserAttribution, UserSubscription

router = APIRouter(prefix="/admin/attribution", tags=["Attribution & Conversions"])


def _require_admin(current_user: Any) -> None:
    admin_email = (os.getenv("ADMIN_EMAIL") or "syatharthdelhi@gmail.com").strip().lower()
    user_email = (getattr(current_user, "email", "") or "").strip().lower()
    if not user_email or user_email != admin_email:
        raise HTTPException(status_code=404, detail="Not found")


@router.get("/summary")
def get_attribution_summary(
    current_user: Any = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    _require_admin(current_user)

    channel_rows = (
        db.query(
            UserAttribution.channel,
            UserAttribution.sub_channel,
            UserAttribution.utm_campaign,
            UserAttribution.utm_content,
            func.count(UserAttribution.id).label("signups"),
        )
        .group_by(
            UserAttribution.channel,
            UserAttribution.sub_channel,
            UserAttribution.utm_campaign,
            UserAttribution.utm_content,
        )
        .order_by(func.count(UserAttribution.id).desc())
        .all()
    )

    paid_by_channel_rows = (
        db.query(
            UserAttribution.channel,
            UserAttribution.sub_channel,
            func.count(UserSubscription.id).label("paid_users"),
        )
        .join(UserSubscription, UserSubscription.user_id == UserAttribution.user_id)
        .filter(UserSubscription.subscription_tier != "free")
        .group_by(UserAttribution.channel, UserAttribution.sub_channel)
        .all()
    )
    paid_map = {
        (r.channel or "unknown", r.sub_channel or "none"): r.paid_users
        for r in paid_by_channel_rows
    }

    conv_status_rows = (
        db.query(
            GoogleAdsConversion.upload_status,
            func.count(GoogleAdsConversion.id).label("count"),
        )
        .group_by(GoogleAdsConversion.upload_status)
        .all()
    )

    return {
        "channels": [
            {
                "channel": r.channel or "unknown",
                "sub_channel": r.sub_channel or "none",
                "utm_campaign": r.utm_campaign,
                "utm_content": r.utm_content,
                "signups": r.signups,
                "paid_users": paid_map.get((r.channel or "unknown", r.sub_channel or "none"), 0),
            }
            for r in channel_rows
        ],
        "google_ads_conversions": {
            r.upload_status: r.count for r in conv_status_rows
        },
    }


@router.get("/google-ads-conversions")
def list_google_ads_conversions(
    status: Optional[str] = Query(None),
    limit: int = Query(100, ge=1, le=1000),
    current_user: Any = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    _require_admin(current_user)

    query = db.query(GoogleAdsConversion).order_by(GoogleAdsConversion.created_at.desc())
    if status:
        query = query.filter(GoogleAdsConversion.upload_status == status)

    rows = query.limit(limit).all()
    return [
        {
            "id": r.id,
            "user_id": r.user_id,
            "payment_order_id": r.payment_order_id,
            "plan_id": r.plan_id,
            "gclid": r.gclid,
            "gbraid": r.gbraid,
            "wbraid": r.wbraid,
            "sha256_email": r.sha256_email,
            "conversion_name": r.conversion_name,
            "conversion_time": r.conversion_time,
            "conversion_value": float(r.conversion_value),
            "conversion_currency": r.conversion_currency,
            "order_id": r.order_id,
            "upload_status": r.upload_status,
            "upload_error": r.upload_error,
            "uploaded_at": str(r.uploaded_at) if r.uploaded_at else None,
            "created_at": str(r.created_at) if r.created_at else None,
        }
        for r in rows
    ]


@router.get("/google-ads-conversions.csv")
def export_google_ads_conversions_csv(
    status: str = Query("pending"),
    mark_uploaded: bool = Query(False),
    current_user: Any = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    _require_admin(current_user)

    query = db.query(GoogleAdsConversion).order_by(GoogleAdsConversion.created_at.asc())
    if status != "all":
        query = query.filter(GoogleAdsConversion.upload_status == status)

    rows = query.all()

    buf = io.StringIO()
    buf.write("Parameters:TimeZone=+0530\n")
    writer = csv.writer(buf)
    writer.writerow([
        "Google Click ID",
        "gbraid",
        "wbraid",
        "Conversion Name",
        "Conversion Time",
        "Conversion Value",
        "Conversion Currency",
        "Order ID",
        "Hashed Email",
    ])

    for r in rows:
        writer.writerow([
            r.gclid or "",
            r.gbraid or "",
            r.wbraid or "",
            r.conversion_name,
            r.conversion_time,
            f"{float(r.conversion_value):.2f}",
            r.conversion_currency,
            r.order_id,
            r.sha256_email or "",
        ])

    if mark_uploaded and rows:
        now_utc = datetime.now(timezone.utc)
        for r in rows:
            if r.upload_status == "pending":
                r.upload_status = "uploaded"
                r.uploaded_at = now_utc
        db.commit()

    filename = f"google_ads_plan_purchase_{datetime.now().strftime('%Y%m%d_%H%M%S')}.csv"
    return StreamingResponse(
        iter([buf.getvalue()]),
        media_type="text/csv",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )
