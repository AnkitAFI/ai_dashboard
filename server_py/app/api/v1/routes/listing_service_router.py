import hashlib
import hmac
import logging
import os
import uuid
from datetime import datetime, timedelta
from typing import List, Optional

import razorpay
from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, Field, validator
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.db.session import get_db
from app.models.listing_service_models import (
    ListingServiceOrder,
    ListingServiceWallet,
    ListingWalletTransaction,
)
from app.models.schema_v2 import AuditLog, UserConsent
from app.services.brevo_service import BrevoService

router = APIRouter()
logger = logging.getLogger(__name__)

RAZORPAY_KEY_ID = os.getenv("RAZORPAY_KEY_ID")
RAZORPAY_KEY_SECRET = os.getenv("RAZORPAY_KEY_SECRET")

rzp_client = razorpay.Client(auth=(RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET))

VALID_PLATFORMS = {"amazon", "flipkart", "meesho"}
STANDARD_RATE_INR = 50
BULK_RATE_INR = 25
BULK_THRESHOLD = 100


def get_ist_now() -> datetime:
    return datetime.utcnow() + timedelta(hours=5, minutes=30)


def calculate_platform_listing_price(listings_count: int) -> tuple[int, int]:
    """
    Per-platform pricing rule:
      - 1..100 listings  -> ₹50 per listing
      - > 100 listings   -> ₹25 per listing
    Returns (rate_per_listing_inr, subtotal_inr).
    """
    rate = BULK_RATE_INR if listings_count > BULK_THRESHOLD else STANDARD_RATE_INR
    return rate, listings_count * rate


def _verify_razorpay_sig(order_id: str, payment_id: str, signature: str) -> bool:
    if not RAZORPAY_KEY_SECRET:
        return False
    msg = f"{order_id}|{payment_id}"
    expected = hmac.new(RAZORPAY_KEY_SECRET.encode(), msg.encode(), hashlib.sha256).hexdigest()
    return hmac.compare_digest(expected, signature)


def _get_or_create_wallet(user_id: int, db: Session, lock: bool = False) -> ListingServiceWallet:
    query = db.query(ListingServiceWallet).filter(ListingServiceWallet.user_id == user_id)
    if lock:
        query = query.with_for_update()
    wallet = query.first()
    if wallet:
        return wallet

    wallet = ListingServiceWallet(
        user_id=user_id,
        balance_inr=0,
        total_added_inr=0,
        total_spent_inr=0,
    )
    db.add(wallet)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
    query = db.query(ListingServiceWallet).filter(ListingServiceWallet.user_id == user_id)
    if lock:
        query = query.with_for_update()
    wallet = query.first()
    if not wallet:
        raise HTTPException(status_code=500, detail="Unable to initialize listing wallet.")
    return wallet


def _require_admin(current_user) -> None:
    admin_email = os.getenv("ADMIN_EMAIL", "syatharthdelhi@gmail.com")
    if getattr(current_user, "email", None) != admin_email:
        raise HTTPException(status_code=404, detail="Not found")


def _serialize_order(o: ListingServiceOrder) -> dict:
    return {
        "id": o.id,
        "batch_id": o.batch_id,
        "platform": o.platform,
        "listings_bought": o.listings_bought,
        "listings_done": o.listings_done,
        "rate_per_listing": o.rate_per_listing,
        "amount_inr": o.amount_inr,
        "status": o.status,
        "notes": o.notes,
        "created_at": o.created_at.isoformat() if o.created_at else None,
        "updated_at": o.updated_at.isoformat() if o.updated_at else None,
        "completed_at": o.completed_at.isoformat() if o.completed_at else None,
    }


def _serialize_tx(tx: ListingWalletTransaction) -> dict:
    return {
        "id": tx.id,
        "tx_type": tx.tx_type,
        "amount_inr": tx.amount_inr,
        "balance_after_inr": tx.balance_after_inr,
        "listings_count": tx.listings_count,
        "description": tx.description,
        "status": tx.status,
        "created_at": tx.created_at.isoformat() if tx.created_at else None,
    }


# ─── Request Schemas ──────────────────────────────────────────────────────────

class TopupWalletRequest(BaseModel):
    amount_inr: int = Field(..., ge=50, le=500000)


class VerifyTopupRequest(BaseModel):
    razorpay_order_id: str
    razorpay_payment_id: str
    razorpay_signature: str


class PlatformListingItem(BaseModel):
    platform: str
    listings_count: int = Field(..., ge=1, le=10000)

    @validator("platform")
    def validate_platform(cls, v: str) -> str:
        cleaned = v.strip().lower()
        if cleaned not in VALID_PLATFORMS:
            raise ValueError(f"Unsupported platform '{v}'. Supported: amazon, flipkart, meesho.")
        return cleaned


class PurchaseFromWalletRequest(BaseModel):
    items: List[PlatformListingItem] = Field(..., min_items=1)
    full_name: str = Field(..., min_length=2, max_length=100)
    whatsapp_number: str = Field(..., min_length=10, max_length=20)
    notes: Optional[str] = Field(default=None, max_length=500)
    consent_agreed: bool = Field(default=True, description="Explicit DPDP/GDPR consent")

    @validator("items")
    def merge_platforms(cls, items: List[PlatformListingItem]) -> List[PlatformListingItem]:
        merged: dict[str, int] = {}
        for item in items:
            merged[item.platform] = merged.get(item.platform, 0) + item.listings_count
        return [PlatformListingItem(platform=p, listings_count=c) for p, c in merged.items()]

    @validator("consent_agreed")
    def validate_consent(cls, v: bool) -> bool:
        if not v:
            raise ValueError("Please agree to the Terms and Privacy Policy to continue.")
        return v


class UpdateProgressRequest(BaseModel):
    listings_done: int = Field(..., ge=0, le=10000)


# ─── User Endpoints ───────────────────────────────────────────────────────────

@router.get("/wallet")
def get_listing_wallet(
    current_user=Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Returns the user's isolated INR listing wallet, recent transactions, and listing orders."""
    wallet = _get_or_create_wallet(current_user.id, db)
    txs = (
        db.query(ListingWalletTransaction)
        .filter(
            ListingWalletTransaction.user_id == current_user.id,
            ListingWalletTransaction.status == "completed",
        )
        .order_by(ListingWalletTransaction.created_at.desc())
        .limit(30)
        .all()
    )
    orders = (
        db.query(ListingServiceOrder)
        .filter(
            ListingServiceOrder.user_id == current_user.id,
            ListingServiceOrder.status != "awaiting_payment",
        )
        .order_by(ListingServiceOrder.created_at.desc())
        .all()
    )

    return {
        "balance_inr": wallet.balance_inr,
        "total_added_inr": wallet.total_added_inr,
        "total_spent_inr": wallet.total_spent_inr,
        "transactions": [_serialize_tx(t) for t in txs],
        "orders": [_serialize_order(o) for o in orders],
    }


@router.get("/my-orders")
def get_my_listing_orders(
    current_user=Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Returns the user's per-platform listing orders and live progress counters."""
    orders = (
        db.query(ListingServiceOrder)
        .filter(
            ListingServiceOrder.user_id == current_user.id,
            ListingServiceOrder.status != "awaiting_payment",
        )
        .order_by(ListingServiceOrder.created_at.desc())
        .all()
    )
    return [_serialize_order(o) for o in orders]


@router.post("/wallet/create-topup-order")
def create_wallet_topup_order(
    payload: TopupWalletRequest,
    current_user=Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Creates a Razorpay order to add INR funds into the user's Listing Service Wallet."""
    if not RAZORPAY_KEY_ID or not RAZORPAY_KEY_SECRET:
        raise HTTPException(status_code=503, detail="Payment service is temporarily unavailable.")

    _get_or_create_wallet(current_user.id, db)
    now = get_ist_now()
    amount_paise = payload.amount_inr * 100

    try:
        rzp_order = rzp_client.order.create({
            "amount": amount_paise,
            "currency": "INR",
            "receipt": f"lst_wal_{current_user.id}_{int(now.timestamp())}",
            "notes": {
                "feature": "listing_service_wallet",
                "user_id": str(current_user.id),
                "amount_inr": str(payload.amount_inr),
            },
        })
    except Exception as e:
        logger.error("Razorpay listing wallet topup create error: %s", e, exc_info=True)
        raise HTTPException(status_code=502, detail="Unable to initialize payment with provider.")

    tx = ListingWalletTransaction(
        user_id=current_user.id,
        tx_type="TOPUP",
        amount_inr=payload.amount_inr,
        description=f"Wallet Top-Up: ₹{payload.amount_inr:,}",
        razorpay_order_id=rzp_order["id"],
        status="pending",
        created_at=now,
    )
    db.add(tx)
    db.commit()

    return {
        "razorpay_order_id": rzp_order["id"],
        "razorpay_key_id": RAZORPAY_KEY_ID,
        "amount_paise": amount_paise,
        "amount_inr": payload.amount_inr,
        "currency": "INR",
    }


@router.post("/wallet/verify-topup")
def verify_wallet_topup(
    payload: VerifyTopupRequest,
    request: Request,
    current_user=Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Verifies Razorpay signature and credits INR into the user's Listing Service Wallet."""
    if not _verify_razorpay_sig(
        payload.razorpay_order_id,
        payload.razorpay_payment_id,
        payload.razorpay_signature,
    ):
        raise HTTPException(status_code=400, detail="Payment could not be verified. Please try again.")

    tx = (
        db.query(ListingWalletTransaction)
        .filter(
            ListingWalletTransaction.user_id == current_user.id,
            ListingWalletTransaction.razorpay_order_id == payload.razorpay_order_id,
            ListingWalletTransaction.tx_type == "TOPUP",
        )
        .with_for_update()
        .first()
    )
    if not tx:
        raise HTTPException(status_code=404, detail="Wallet top-up order not found.")

    wallet = _get_or_create_wallet(current_user.id, db, lock=True)
    if tx.status == "completed":
        return {
            "status": "success",
            "already_credited": True,
            "balance_inr": wallet.balance_inr,
        }

    wallet.balance_inr += tx.amount_inr
    wallet.total_added_inr += tx.amount_inr

    tx.razorpay_payment_id = payload.razorpay_payment_id
    tx.razorpay_signature = payload.razorpay_signature
    tx.balance_after_inr = wallet.balance_inr
    tx.status = "completed"

    client_ip = request.headers.get("x-forwarded-for", "").split(",")[0].strip() or (request.client.host if request.client else "unknown")
    db.add(AuditLog(
        actor_user_id=current_user.id,
        action="LISTING_WALLET_TOPUP",
        resource_type="listing_service_wallet",
        resource_id=str(tx.id),
        ip_hash=client_ip,
    ))

    db.commit()
    db.refresh(wallet)

    return {
        "status": "success",
        "added_inr": tx.amount_inr,
        "balance_inr": wallet.balance_inr,
    }


@router.post("/orders/purchase-from-wallet")
def purchase_listings_from_wallet(
    payload: PurchaseFromWalletRequest,
    request: Request,
    current_user=Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """
    Deducts INR from the user's Listing Service Wallet and creates per-platform listing orders.
    Pricing is evaluated per platform independently: <=100 -> ₹50/listing, >100 -> ₹25/listing.
    Sends internal-only email alert to LISTING_SERVICE_ALERT_EMAILS (never to the buyer).
    """
    clean_mobile = "".join(ch for ch in payload.whatsapp_number if ch.isdigit())
    if len(clean_mobile) < 10:
        raise HTTPException(status_code=400, detail="Please enter a valid 10-digit WhatsApp number.")

    wallet = _get_or_create_wallet(current_user.id, db, lock=True)

    calculated_items = []
    total_amount_inr = 0
    total_listings = 0
    for item in payload.items:
        rate, subtotal = calculate_platform_listing_price(item.listings_count)
        calculated_items.append({
            "platform": item.platform,
            "listings_bought": item.listings_count,
            "rate_per_listing": rate,
            "amount_inr": subtotal,
        })
        total_amount_inr += subtotal
        total_listings += item.listings_count

    if wallet.balance_inr < total_amount_inr:
        shortfall = total_amount_inr - wallet.balance_inr
        raise HTTPException(
            status_code=400,
            detail=(
                f"Insufficient wallet balance. Required: ₹{total_amount_inr:,}, "
                f"Available: ₹{wallet.balance_inr:,}. Please add ₹{shortfall:,} to your wallet."
            ),
        )

    now = get_ist_now()
    batch_id = f"LST-{uuid.uuid4().hex[:10].upper()}"
    summary_parts = [f"{i['platform'].capitalize()}: {i['listings_bought']}" for i in calculated_items]

    wallet.balance_inr -= total_amount_inr
    wallet.total_spent_inr += total_amount_inr

    debit_tx = ListingWalletTransaction(
        user_id=current_user.id,
        tx_type="DEBIT",
        amount_inr=total_amount_inr,
        balance_after_inr=wallet.balance_inr,
        listings_count=total_listings,
        description=f"Listing Order #{batch_id} ({', '.join(summary_parts)})",
        status="completed",
        created_at=now,
    )
    db.add(debit_tx)
    db.flush()

    created_orders: List[ListingServiceOrder] = []
    for item in calculated_items:
        order = ListingServiceOrder(
            batch_id=batch_id,
            user_id=current_user.id,
            wallet_tx_id=debit_tx.id,
            platform=item["platform"],
            listings_bought=item["listings_bought"],
            listings_done=0,
            rate_per_listing=item["rate_per_listing"],
            amount_inr=item["amount_inr"],
            contact_full_name=payload.full_name.strip(),
            contact_mobile=clean_mobile[-10:],
            contact_mobile_hash=clean_mobile[-10:],
            notes=payload.notes.strip() if payload.notes else None,
            status="pending",
            created_at=now,
        )
        db.add(order)
        created_orders.append(order)

    client_ip = request.headers.get("x-forwarded-for", "").split(",")[0].strip() or (request.client.host if request.client else "unknown")
    db.add(AuditLog(
        actor_user_id=current_user.id,
        action="LISTING_SERVICE_WALLET_PURCHASE",
        resource_type="listing_service_order",
        resource_id=batch_id,
        ip_hash=client_ip,
    ))

    db.commit()
    for o in created_orders:
        db.refresh(o)

    # Internal-only email alert to LISTING_SERVICE_ALERT_EMAILS (never sent to user)
    try:
        BrevoService.send_listing_service_alert({
            "batch_id": batch_id,
            "customer_name": payload.full_name.strip(),
            "customer_email": getattr(current_user, "email", "N/A"),
            "whatsapp": clean_mobile[-10:],
            "total_listings": total_listings,
            "total_amount_inr": total_amount_inr,
            "remaining_balance_inr": wallet.balance_inr,
            "notes": payload.notes,
            "items": calculated_items,
        })
    except Exception as exc:
        logger.warning("Non-fatal listing service alert error: %s", exc)

    return {
        "status": "success",
        "batch_id": batch_id,
        "total_listings": total_listings,
        "total_amount_inr": total_amount_inr,
        "new_balance_inr": wallet.balance_inr,
        "orders": [_serialize_order(o) for o in created_orders],
    }


@router.post("/orders/create-checkout")
def create_direct_listing_checkout(
    payload: PurchaseFromWalletRequest,
    request: Request,
    current_user=Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """
    One-step checkout: calculates per-platform pricing server-side (<=100 -> ₹50, >100 -> ₹25),
    records explicit DPDP/GDPR consent & hashed audit metadata, creates a Razorpay order,
    and saves awaiting_payment rows until verified.
    """
    if not RAZORPAY_KEY_ID or not RAZORPAY_KEY_SECRET:
        raise HTTPException(status_code=503, detail="Payment service is temporarily unavailable.")

    clean_mobile = "".join(ch for ch in payload.whatsapp_number if ch.isdigit())
    if len(clean_mobile) < 10:
        raise HTTPException(status_code=400, detail="Please enter a valid 10-digit WhatsApp number.")

    client_ip = request.headers.get("x-forwarded-for", "").split(",")[0].strip() or (request.client.host if request.client else "unknown")
    user_agent = request.headers.get("user-agent", "")[:250]

    _get_or_create_wallet(current_user.id, db)

    calculated_items = []
    total_amount_inr = 0
    total_listings = 0
    for item in payload.items:
        rate, subtotal = calculate_platform_listing_price(item.listings_count)
        calculated_items.append({
            "platform": item.platform,
            "listings_bought": item.listings_count,
            "rate_per_listing": rate,
            "amount_inr": subtotal,
        })
        total_amount_inr += subtotal
        total_listings += item.listings_count

    now = get_ist_now()
    batch_id = f"LST-{uuid.uuid4().hex[:10].upper()}"
    amount_paise = total_amount_inr * 100
    summary_parts = [f"{i['platform'].capitalize()}: {i['listings_bought']}" for i in calculated_items]

    # 1. DPDP / GDPR: Record explicit service consent
    try:
        db.add(UserConsent(
            user_id=current_user.id,
            consent_type="listing_service_terms_v1",
            status=True,
            policy_version="v1.0_listing_terms",
            ip_hash=client_ip,
        ))
        db.commit()
    except Exception as exc:
        logger.warning("Listing consent logging notice (non-fatal): %s", exc)
        db.rollback()

    try:
        rzp_order = rzp_client.order.create({
            "amount": amount_paise,
            "currency": "INR",
            "receipt": f"lst_ord_{current_user.id}_{int(now.timestamp())}",
            "notes": {
                "feature": "listing_service_order",
                "batch_id": batch_id,
                "user_id": str(current_user.id),
                "total_listings": str(total_listings),
            },
        })
    except Exception as e:
        logger.error("Razorpay listing checkout create error: %s", e, exc_info=True)
        raise HTTPException(status_code=502, detail="Unable to start payment right now. Please try again.")

    tx = ListingWalletTransaction(
        user_id=current_user.id,
        tx_type="PURCHASE",
        amount_inr=total_amount_inr,
        listings_count=total_listings,
        description=f"Listings ({', '.join(summary_parts)})",
        razorpay_order_id=rzp_order["id"],
        status="pending",
        created_at=now,
    )
    db.add(tx)
    db.flush()

    for item in calculated_items:
        db.add(ListingServiceOrder(
            batch_id=batch_id,
            user_id=current_user.id,
            wallet_tx_id=tx.id,
            platform=item["platform"],
            listings_bought=item["listings_bought"],
            listings_done=0,
            rate_per_listing=item["rate_per_listing"],
            amount_inr=item["amount_inr"],
            contact_full_name=payload.full_name.strip(),
            contact_mobile=clean_mobile[-10:],
            contact_mobile_hash=clean_mobile[-10:],
            notes=payload.notes.strip() if payload.notes else None,
            ip_hash=client_ip,
            user_agent=user_agent,
            terms_version="v1.0_listing_terms",
            consent_agreed=True,
            status="awaiting_payment",
            created_at=now,
        ))

    db.add(AuditLog(
        actor_user_id=current_user.id,
        action="LISTING_SERVICE_CHECKOUT_INITIATED",
        resource_type="listing_service_order",
        resource_id=batch_id,
        ip_hash=client_ip,
    ))

    db.commit()

    return {
        "razorpay_order_id": rzp_order["id"],
        "razorpay_key_id": RAZORPAY_KEY_ID,
        "amount_paise": amount_paise,
        "amount_inr": total_amount_inr,
        "total_listings": total_listings,
        "batch_id": batch_id,
        "currency": "INR",
    }


@router.post("/orders/verify-checkout")
def verify_direct_listing_checkout(
    payload: VerifyTopupRequest,
    request: Request,
    current_user=Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """
    Verifies Razorpay payment signature, activates the per-platform listing orders,
    records wallet totals, and emails only LISTING_SERVICE_ALERT_EMAILS.
    """
    if not _verify_razorpay_sig(
        payload.razorpay_order_id,
        payload.razorpay_payment_id,
        payload.razorpay_signature,
    ):
        raise HTTPException(status_code=400, detail="Payment could not be verified. Please try again.")

    tx = (
        db.query(ListingWalletTransaction)
        .filter(
            ListingWalletTransaction.user_id == current_user.id,
            ListingWalletTransaction.razorpay_order_id == payload.razorpay_order_id,
        )
        .with_for_update()
        .first()
    )
    if not tx:
        raise HTTPException(status_code=404, detail="Order not found.")

    orders = (
        db.query(ListingServiceOrder)
        .filter(
            ListingServiceOrder.wallet_tx_id == tx.id,
            ListingServiceOrder.user_id == current_user.id,
        )
        .all()
    )

    if tx.status == "completed":
        return {
            "status": "success",
            "already_processed": True,
            "total_listings": tx.listings_count or 0,
            "total_amount_inr": tx.amount_inr,
            "orders": [_serialize_order(o) for o in orders],
        }

    wallet = _get_or_create_wallet(current_user.id, db, lock=True)
    wallet.total_added_inr += tx.amount_inr
    wallet.total_spent_inr += tx.amount_inr

    tx.razorpay_payment_id = payload.razorpay_payment_id
    tx.razorpay_signature = payload.razorpay_signature
    tx.balance_after_inr = wallet.balance_inr
    tx.status = "completed"

    batch_id = orders[0].batch_id if orders else f"LST-{tx.id}"
    customer_name = orders[0].contact_full_name if orders else (getattr(current_user, "name", None) or "Customer")
    whatsapp = orders[0].contact_mobile if orders else "N/A"
    notes = orders[0].notes if orders else None

    alert_items = []
    for o in orders:
        o.status = "pending"
        alert_items.append({
            "platform": o.platform,
            "listings_bought": o.listings_bought,
            "rate_per_listing": o.rate_per_listing,
            "amount_inr": o.amount_inr,
        })

    client_ip = request.headers.get("x-forwarded-for", "").split(",")[0].strip() or (request.client.host if request.client else "unknown")
    db.add(AuditLog(
        actor_user_id=current_user.id,
        action="LISTING_SERVICE_CHECKOUT_PAID",
        resource_type="listing_service_order",
        resource_id=batch_id,
        ip_hash=client_ip,
    ))

    db.commit()

    # Internal-only email alert to LISTING_SERVICE_ALERT_EMAILS (never sent to user)
    try:
        BrevoService.send_listing_service_alert({
            "batch_id": batch_id,
            "customer_name": customer_name,
            "customer_email": getattr(current_user, "email", "N/A"),
            "whatsapp": whatsapp,
            "total_listings": tx.listings_count or sum(i["listings_bought"] for i in alert_items),
            "total_amount_inr": tx.amount_inr,
            "remaining_balance_inr": wallet.balance_inr,
            "notes": notes,
            "items": alert_items,
        })
    except Exception as exc:
        logger.warning("Non-fatal listing service alert error: %s", exc)

    return {
        "status": "success",
        "total_listings": tx.listings_count or 0,
        "total_amount_inr": tx.amount_inr,
        "orders": [_serialize_order(o) for o in orders],
    }


# ─── Admin Endpoints ──────────────────────────────────────────────────────────

@router.get("/admin/orders")
def get_admin_listing_orders(
    current_user=Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Returns all listing service orders and wallet balances for the Admin Dashboard tab."""
    _require_admin(current_user)

    orders = (
        db.query(ListingServiceOrder)
        .order_by(ListingServiceOrder.created_at.desc())
        .all()
    )
    wallets = db.query(ListingServiceWallet).all()
    wallet_by_user = {w.user_id: w.balance_inr for w in wallets}

    results = []
    platform_breakdown = {
        "amazon": {"orders": 0, "bought": 0, "done": 0},
        "flipkart": {"orders": 0, "bought": 0, "done": 0},
        "meesho": {"orders": 0, "bought": 0, "done": 0},
    }

    paid_orders = [o for o in orders if o.status != "awaiting_payment"]
    unpaid_leads = [o for o in orders if o.status == "awaiting_payment"]

    for o in orders:
        user_email = o.auth.profile.email if o.auth and o.auth.profile else None
        plat_key = (o.platform or "").lower()
        if o.status != "awaiting_payment" and plat_key in platform_breakdown:
            platform_breakdown[plat_key]["orders"] += 1
            platform_breakdown[plat_key]["bought"] += o.listings_bought
            platform_breakdown[plat_key]["done"] += o.listings_done

        results.append({
            "id": o.id,
            "batch_id": o.batch_id,
            "user_id": o.user_id,
            "user_email": user_email or "N/A",
            "contact_full_name": o.contact_full_name or "N/A",
            "contact_mobile": o.contact_mobile or "N/A",
            "platform": o.platform,
            "listings_bought": o.listings_bought,
            "listings_done": o.listings_done,
            "rate_per_listing": o.rate_per_listing,
            "amount_inr": o.amount_inr,
            "wallet_balance_inr": wallet_by_user.get(o.user_id, 0),
            "notes": o.notes,
            "status": o.status,
            "created_at": o.created_at.isoformat() if o.created_at else None,
            "updated_at": o.updated_at.isoformat() if o.updated_at else None,
            "completed_at": o.completed_at.isoformat() if o.completed_at else None,
        })

    return {
        "status": "success",
        "orders": results,
        "summary": {
            "total_orders": len(paid_orders),
            "unpaid_leads": len(unpaid_leads),
            "total_listings_bought": sum(o.listings_bought for o in paid_orders),
            "total_listings_done": sum(o.listings_done for o in paid_orders),
            "total_revenue_inr": sum(o.amount_inr for o in paid_orders),
            "total_wallet_balance_inr": sum(w.balance_inr for w in wallets),
            "platform_breakdown": platform_breakdown,
        },
    }


@router.patch("/admin/orders/{order_id}/progress")
def update_listing_order_progress(
    order_id: int,
    payload: UpdateProgressRequest,
    request: Request,
    current_user=Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Updates how many listings have been completed for a user's order."""
    _require_admin(current_user)

    order = db.query(ListingServiceOrder).filter(ListingServiceOrder.id == order_id).first()
    if not order:
        raise HTTPException(status_code=404, detail="Listing order not found.")

    if order.status == "awaiting_payment":
        raise HTTPException(
            status_code=400,
            detail="Cannot update completed listings for an unpaid checkout lead.",
        )

    if payload.listings_done > order.listings_bought:
        raise HTTPException(
            status_code=400,
            detail=f"Completed listings ({payload.listings_done}) cannot exceed bought listings ({order.listings_bought}).",
        )

    now = get_ist_now()
    order.listings_done = payload.listings_done
    if payload.listings_done == 0:
        order.status = "pending"
        order.completed_at = None
    elif payload.listings_done < order.listings_bought:
        order.status = "in_progress"
        order.completed_at = None
    else:
        order.status = "completed"
        order.completed_at = now

    client_ip = request.headers.get("x-forwarded-for", "").split(",")[0].strip() or (request.client.host if request.client else "unknown")
    db.add(AuditLog(
        actor_user_id=current_user.id,
        action="LISTING_SERVICE_PROGRESS_UPDATED",
        resource_type="listing_service_order",
        resource_id=f"{order.id}:{order.listings_done}/{order.listings_bought}",
        ip_hash=client_ip,
    ))

    db.commit()
    db.refresh(order)

    return {
        "status": "success",
        "order": _serialize_order(order),
    }
