import hashlib
import hmac
import io
import json
import logging
import os
from datetime import datetime, timedelta

def get_ist_now():
    return datetime.utcnow() + timedelta(hours=5, minutes=30)
from typing import Optional, Any

import razorpay
import sib_api_v3_sdk
from fastapi import APIRouter, Depends, HTTPException, Header, Request
from fastapi.responses import StreamingResponse
from pydantic import BaseModel
from sib_api_v3_sdk.rest import ApiException
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.api.deps import get_current_user
from app.db.models.payment_order_model import PaymentOrder
from app.db.models.user_model import User
from app.models.schema_v2 import UserSubscription
from app.models.legacy_models import PromoCode, PromoCodeSchedule, PromoCodeRedemption
from app.schemas.payment_order_schema import BillingInfo, CreateOrderRequest, VerifyPaymentRequest

# ─── Router ───────────────────────────────────────────────────────────────────
router = APIRouter()
logger = logging.getLogger(__name__)

# ─── Environment ──────────────────────────────────────────────────────────────
RAZORPAY_KEY_ID         = os.getenv("RAZORPAY_KEY_ID")
RAZORPAY_KEY_SECRET     = os.getenv("RAZORPAY_KEY_SECRET")
RAZORPAY_WEBHOOK_SECRET = os.getenv("RAZORPAY_WEBHOOK_SECRET")

BREVO_API_KEY           = os.getenv("BREVO_API_KEY")
BREVO_SENDER_EMAIL      = os.getenv("BREVO_SENDER_EMAIL", "noreply@insydz.com")
BREVO_SENDER_NAME       = os.getenv("BREVO_SENDER_NAME",  "Insydz")

APP_NAME                = os.getenv("APP_NAME", "Insydz")
APP_URL                 = os.getenv("APP_URL",  "https://insydz.com")

RAZORPAY_PLAN_STARTER   = os.getenv("RAZORPAY_PLAN_STARTER")
RAZORPAY_PLAN_BASIC     = os.getenv("RAZORPAY_PLAN_BASIC")
RAZORPAY_PLAN_PREMIUM   = os.getenv("RAZORPAY_PLAN_PREMIUM")

# ─── Razorpay client ──────────────────────────────────────────────────────────
rzp_client = razorpay.Client(auth=(RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET))

# ─── Brevo config — same pattern as your auth.py ─────────────────────────────
_brevo_config = sib_api_v3_sdk.Configuration()
_brevo_config.api_key["api-key"] = BREVO_API_KEY

# Plans ordered lowest → highest. Index = rank.
PLAN_HIERARCHY: list[str] = ["free", "starter", "basic", "premium", "enterprise"]
PLAN_PRICES:    dict[str, int] = {"starter": 499, "basic": 1999, "premium": 2999, "enterprise": 0}
PLAN_LABELS:    dict[str, str] = {"starter": "Starter", "basic": "Basic", "premium": "Premium", "free": "Free", "enterprise": "Enterprise"}

GST_RATE          = 18   # percent
SUBSCRIPTION_DAYS = 30   # one billing cycle
GRACE_DAYS        = 3    # free re-subscribe window after expiry


# ═════════════════════════════════════════════════════════════════════════════
# SCHEMAS
# ═════════════════════════════════════════════════════════════════════════════

class BillingInfo(BaseModel):
    full_name:       str
    email:           str
    mobile:          str
    company_name:    Optional[str] = None
    billing_address: str
    gst_number:      Optional[str] = None
    gst_amount:      int = 0
    base_amount:     int = 0

class CreateOrderRequest(BaseModel):
    user_id: int
    plan_id: str
    amount:  int          # ignored — always recalculated server-side
    billing: BillingInfo
    promo_code: Optional[str] = None

class VerifyPaymentRequest(BaseModel):
    razorpay_payment_id: str
    razorpay_order_id:   str
    razorpay_signature:  str
    order_db_id:         int
    user_id:             int
    plan_id:             str

class VerifySubscriptionRequest(BaseModel):
    razorpay_payment_id: str
    razorpay_subscription_id: str
    razorpay_signature:  str
    user_id:             int
    plan_id:             str


# ═════════════════════════════════════════════════════════════════════════════
# HELPERS
# ═════════════════════════════════════════════════════════════════════════════

def _rank(plan_id: str) -> int:
    try:
        return PLAN_HIERARCHY.index(plan_id)
    except ValueError:
        return -1


def _expiry(from_dt: Optional[datetime] = None) -> datetime:
    return (from_dt or get_ist_now()) + timedelta(days=SUBSCRIPTION_DAYS)


def _invoice_number(order_id: int) -> str:
    now = get_ist_now()
    return f"INV-{now.year}{now.month:02d}-{order_id:05d}"


def _verify_razorpay_sig(order_id: str, payment_id: str, signature: str) -> bool:
    msg      = f"{order_id}|{payment_id}"
    expected = hmac.new(RAZORPAY_KEY_SECRET.encode(), msg.encode(), hashlib.sha256).hexdigest()
    return hmac.compare_digest(expected, signature)


def _verify_webhook_sig(body: bytes, signature: str) -> bool:
    expected = hmac.new(RAZORPAY_WEBHOOK_SECRET.encode(), body, hashlib.sha256).hexdigest()
    return hmac.compare_digest(expected, signature)


def _active_order(user_id: int, db: Session) -> Optional["PaymentOrder"]:
    """Most recent unexpired paid order for this user."""
    return (
        db.query(PaymentOrder)
        .filter(
            PaymentOrder.user_id    == user_id,
            PaymentOrder.status     == "paid",
            PaymentOrder.expires_at >  get_ist_now(),
        )
        .order_by(PaymentOrder.expires_at.desc())
        .first()
    )


def _sync_user(user: Any, order: Any, db: Session) -> None:
    """Single place that writes tier + expiry to users table."""
    user.subscription_tier       = order.plan_id
    user.subscription_expires_at = order.expires_at
    # Anchor billing cycle and reset usage counters on subscription purchase/renewal/upgrade
    if order.paid_at:
        user.ki_cycle_start  = order.paid_at
        user.ki_searches_used = 0   # reset counter on new subscription
        user.ai_chat_used = 0
        user.analysis_used = 0
        user.sov_used = 0
        user.keyword_tracker_used = 0
        user.ai_listings_generated = 0
    user.updated_at              = get_ist_now()
    db.commit()
    db.refresh(user)
    print(f"✅ _sync_user: user {user.id} → {order.plan_id} until {order.expires_at:%Y-%m-%d}")


def _prorated_upgrade_price(current_order: "PaymentOrder", new_plan_id: str) -> tuple[int, str]:
    """
    Upgrade pricing mid-cycle:
      days_used < half cycle  →  full new price  (early, no credit)
      days_used >= half cycle →  new price minus prorated credit for remaining days
    """
    new_price      = PLAN_PRICES.get(new_plan_id, 0)
    old_price      = PLAN_PRICES.get(current_order.plan_id or "", 0)
    paid_at        = current_order.paid_at or current_order.created_at or get_ist_now()
    expires_at     = current_order.expires_at or get_ist_now()
    total_days     = max(1, (expires_at - paid_at).days)
    days_used      = max(0, (get_ist_now() - paid_at).days)
    days_remaining = max(0, (expires_at - get_ist_now()).days)

    if days_used < total_days / 2:
        charge      = new_price
        explanation = (
            f"You are {days_used} of {total_days} days into your cycle "
            f"(less than halfway) — full price applies."
        )
    else:
        credit      = int((old_price / total_days) * days_remaining)
        charge      = max(1, new_price - credit)
        explanation = (
            f"You have {days_remaining} days remaining. "
            f"₹{credit} credit from your current plan — you pay ₹{charge} today."
        )

    print(f"💰 Upgrade {current_order.plan_id}→{new_plan_id}: ₹{charge}")
    return charge, explanation


# ═════════════════════════════════════════════════════════════════════════════
# AUDIT LOG HELPER
# ═════════════════════════════════════════════════════════════════════════════

def _log_subscription_event(
    db: Session,
    user_id: int,
    action: str,
    resource_id: str,
) -> None:
    """
    Write a structured row to audit_logs for every subscription lifecycle event.
    Never raises — a logging failure must never break the main transaction.
    Call AFTER db.commit() so the flush doesn't interfere.
    """
    try:
        from app.models.schema_v2 import AuditLog
        log_entry = AuditLog(
            actor_user_id=user_id,
            action=action,
            resource_type="subscription",
            resource_id=str(resource_id)[:100],
        )
        db.add(log_entry)
        db.commit()
        logger.info("SUB_EVENT user=%s action=%s resource=%s", user_id, action, resource_id)
    except Exception as exc:
        logger.warning("audit_log write failed (non-fatal): %s", exc)
        try:
            db.rollback()
        except Exception:
            pass


# ═════════════════════════════════════════════════════════════════════════════
# EMAIL
# ═════════════════════════════════════════════════════════════════════════════

def _send_email(addr: str, name: str, subject: str, html: str) -> None:
    try:
        api = sib_api_v3_sdk.TransactionalEmailsApi(sib_api_v3_sdk.ApiClient(_brevo_config))
        api.send_transac_email(sib_api_v3_sdk.SendSmtpEmail(
            to=[{"email": addr, "name": name}],
            sender={"email": BREVO_SENDER_EMAIL, "name": BREVO_SENDER_NAME},
            subject=subject, html_content=html,
        ))
    except Exception as e:
        print(f"❌ Email failed: {e}")


def _email_payment_confirmed(
    email: str, name: str, plan_name: str, amount: int,
    invoice_number: str, order_id: int, expires_at: datetime,
    gst_number: Optional[str] = None, gst_amount: int = 0, base_amount: int = 0,
) -> None:
    gst_row = (
        f"<tr><td style='padding:10px 16px;color:#64748b;border-bottom:1px solid #f1f5f9;'>"
        f"GST @ {GST_RATE}% (CGST {GST_RATE//2}% + SGST {GST_RATE//2}%)"
        + (f"<br/><small style='color:#0284c7;font-family:monospace'>GSTIN: {gst_number}</small>" if gst_number else "")
        + f"</td><td style='padding:10px 16px;text-align:right;color:#f97316;font-weight:600;"
          f"border-bottom:1px solid #f1f5f9;'>+&#8377;{gst_amount:,}</td></tr>"
    ) if gst_amount else ""

    _send_email(email, name, f"Payment Confirmed – {plan_name} Plan | {APP_NAME}", f"""
<!DOCTYPE html><html><body style="margin:0;padding:0;background:#f8fafc;font-family:'Segoe UI',Arial,sans-serif;">
<table width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:40px 16px;">
<table width="600" cellpadding="0" cellspacing="0"
       style="background:#fff;border-radius:16px;overflow:hidden;box-shadow:0 4px 24px rgba(0,0,0,.08);">
  <tr><td style="background:linear-gradient(135deg,#0284c7,#1d4ed8);padding:36px 40px;text-align:center;">
    <h1 style="margin:0;color:#fff;font-size:26px;font-weight:800;">{APP_NAME}</h1>
    <p style="margin:6px 0 0;color:rgba(255,255,255,.8);">Payment Confirmation</p>
  </td></tr>
  <tr><td style="padding:32px 40px 0;text-align:center;">
    <div style="display:inline-block;background:#dcfce7;border-radius:50px;padding:10px 24px;margin-bottom:16px;">
      <span style="color:#16a34a;font-weight:700;">&#10003;&nbsp; Payment Successful</span>
    </div>
    <h2 style="margin:0;color:#0f172a;">Hi {name}, you're all set!</h2>
    <p style="color:#64748b;margin:8px 0 0;">
      <strong style="color:#0284c7">{plan_name} Plan</strong> active until
      <strong>{expires_at.strftime('%d %B %Y')}</strong>
    </p>
  </td></tr>
  <tr><td style="padding:28px 40px;">
    <table width="100%" cellpadding="0" cellspacing="0"
           style="background:#f0f9ff;border-radius:12px;border:1px solid #bae6fd;overflow:hidden;">
      <tr><td colspan="2" style="padding:12px 16px;background:#0284c7;">
        <span style="color:#fff;font-weight:700;font-size:12px;text-transform:uppercase;letter-spacing:1px;">
          Invoice &bull; {invoice_number}
        </span>
      </td></tr>
      <tr><td style="padding:10px 16px;color:#475569;border-bottom:1px solid #f1f5f9;">{plan_name} — Monthly</td>
          <td style="padding:10px 16px;text-align:right;font-weight:600;border-bottom:1px solid #f1f5f9;">&#8377;{base_amount:,}</td></tr>
      {gst_row}
      <tr style="background:#eff6ff;">
        <td style="padding:14px 16px;font-weight:800;font-size:16px;">Total Paid</td>
        <td style="padding:14px 16px;text-align:right;font-weight:800;color:#0284c7;font-size:20px;">&#8377;{amount:,}</td>
      </tr>
    </table>
  </td></tr>
  <tr><td style="padding:0 40px 36px;text-align:center;">
    <a href="{APP_URL}/api/payments/invoice/{order_id}"
       style="display:inline-block;background:linear-gradient(135deg,#0284c7,#1d4ed8);color:#fff;
              text-decoration:none;font-weight:700;padding:14px 36px;border-radius:10px;">
      &#128196;&nbsp; Download Invoice PDF
    </a>
  </td></tr>
  <tr><td style="background:#f8fafc;padding:20px 40px;text-align:center;border-top:1px solid #e2e8f0;">
    <p style="margin:0;color:#94a3b8;font-size:12px;">&copy; {get_ist_now().year} {APP_NAME}.</p>
  </td></tr>
</table></td></tr></table></body></html>""")


# ═════════════════════════════════════════════════════════════════════════════
# PDF INVOICE
# ═════════════════════════════════════════════════════════════════════════════

def _build_invoice_pdf(order: "PaymentOrder") -> bytes:
    from reportlab.lib import colors
    from reportlab.lib.enums import TA_CENTER, TA_LEFT, TA_RIGHT
    from reportlab.lib.pagesizes import A4
    from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
    from reportlab.lib.units import mm
    from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

    buf    = io.BytesIO()
    styles = getSampleStyleSheet()
    sky    = colors.HexColor("#0284c7")
    gray   = colors.HexColor("#64748b")
    light  = colors.HexColor("#f0f9ff")

    # Footer callback — draws at the bottom of every page
    def _draw_footer(canvas, doc):
        canvas.saveState()
        page_w, page_h = A4
        footer_y = 15 * mm
        canvas.setStrokeColor(colors.HexColor("#e2e8f0"))
        canvas.setLineWidth(0.5)
        canvas.line(doc.leftMargin, footer_y + 4*mm,
                    page_w - doc.rightMargin, footer_y + 4*mm)
        canvas.setFont("Helvetica", 8)
        canvas.setFillColor(colors.HexColor("#64748b"))
        footer_text = "Computer-generated invoice - no signature required.  |  Queries: billing@insydz.com"
        canvas.drawCentredString(page_w / 2, footer_y, footer_text)
        canvas.restoreState()

    doc = SimpleDocTemplate(buf, pagesize=A4,
                            leftMargin=20*mm, rightMargin=20*mm,
                            topMargin=20*mm,  bottomMargin=25*mm)

    def P(text, size=9, bold=False, color=None, align=TA_LEFT):
        return Paragraph(text, ParagraphStyle("_", parent=styles["Normal"],
            fontSize=size, leading=size*1.5,
            textColor=color or colors.HexColor("#0f172a"),
            fontName="Helvetica-Bold" if bold else "Helvetica", alignment=align))

    story = []
    story.append(Table([
        [P(f"<b><font size=22 color='#0284c7'>{APP_NAME}</font></b>"),
         P(f"<b>TAX INVOICE</b><br/><font size=9 color='#64748b'>{order.invoice_number or '---'}</font>",
           align=TA_RIGHT)],
    ], colWidths=[90*mm, 80*mm]))
    story.append(Spacer(1, 3*mm))
    rule = Table([[""]], colWidths=[170*mm], rowHeights=[2])
    rule.setStyle(TableStyle([("BACKGROUND", (0,0), (0,0), sky)]))
    story.append(rule)
    story.append(Spacer(1, 6*mm))

    # Address blocks — top-aligned with From / Bill To labels
    from_addr = (
        "<b>From</b><br/>"
        "Aavapti Technologies Pvt Ltd<br/>"
        "A-506, 5th Floor, Tower A,<br/>"
        "ITHUM Tower, Noida,<br/>"
        "Uttar Pradesh - 201301<br/>"
        "billing@insydz.com"
    )
    bill_to = (
        f"<b>Bill To</b><br/>{order.billing_full_name or '---'}<br/>"
        + (f"{order.billing_company}<br/>" if order.billing_company else "")
        + f"{order.billing_address or '---'}<br/>"
        + f"{order.billing_email or '---'}<br/>+91 {order.billing_mobile or '---'}"
        + (f"<br/><b>GSTIN:</b> {order.gst_number}" if order.gst_number else "")
    )
    addr_table = Table([
        [P(from_addr), P(bill_to)],
    ], colWidths=[85*mm, 85*mm])
    addr_table.setStyle(TableStyle([
        ("VALIGN",       (0,0), (-1,-1), "TOP"),
        ("LEFTPADDING",  (0,0), (-1,-1), 0),
        ("RIGHTPADDING", (0,0), (-1,-1), 6),
        ("TOPPADDING",   (0,0), (-1,-1), 0),
        ("BOTTOMPADDING",(0,0), (-1,-1), 0),
    ]))
    story.append(addr_table)
    story.append(Spacer(1, 6*mm))

    paid_str = order.paid_at.strftime("%d %B %Y")    if order.paid_at    else "---"
    exp_str  = order.expires_at.strftime("%d %B %Y") if order.expires_at else "---"
    meta = Table([
        ["Invoice Date:", paid_str,  "Invoice No.:", order.invoice_number or "---"],
        ["Valid Until:",  exp_str,   "Txn ID:",      order.razorpay_payment_id or "---"],
        ["Plan:", (order.plan_id or "").capitalize(), "Status:", "PAID"],
    ], colWidths=[35*mm, 50*mm, 35*mm, 50*mm])
    meta.setStyle(TableStyle([
        ("FONTSIZE",      (0,0),(-1,-1), 9),
        ("TEXTCOLOR",     (0,0),(0,-1),  gray), ("TEXTCOLOR",(2,0),(2,-1),gray),
        ("FONTNAME",      (1,0),(1,-1),  "Helvetica-Bold"), ("FONTNAME",(3,0),(3,-1),"Helvetica-Bold"),
        ("BOTTOMPADDING", (0,0),(-1,-1), 5), ("BACKGROUND",(0,0),(-1,-1),light),
        ("BOX",           (0,0),(-1,-1), 0.5,colors.HexColor("#e2e8f0")),
        ("INNERGRID",     (0,0),(-1,-1), 0.25,colors.HexColor("#e2e8f0")),
        ("LEFTPADDING",   (0,0),(-1,-1), 8),
    ]))
    story.append(meta)
    story.append(Spacer(1, 8*mm))

    plan_label = PLAN_LABELS.get(order.plan_id or "", (order.plan_id or "").capitalize())
    rows = [
        ["#", "Description", "Amount (INR)"],
        ["1", f"{plan_label} Plan - Monthly\nPeriod: {get_ist_now().strftime('%B %Y')}",
         f"INR {order.base_amount:,}.00"],
    ]
    
    # GST row
    if order.gst_amount:
        gst_desc = f"GST @ {GST_RATE}% (CGST {GST_RATE//2}% + SGST {GST_RATE//2}%)"
        if order.gst_number:
            gst_desc += f"\nGSTIN: {order.gst_number}"
        rows.append(["2", gst_desc, f"+ INR {order.gst_amount:,}.00"])

    rows += [["", "", ""],
             ["", P("<b>Total Paid</b>", size=11, bold=True),
                  P(f"<b>INR {order.amount:,}.00</b>", size=11, bold=True, align=TA_RIGHT)]]

    items = Table(rows, colWidths=[12*mm, 118*mm, 40*mm])
    items.setStyle(TableStyle([
        ("BACKGROUND",    (0,0), (-1,0),  sky), ("TEXTCOLOR",(0,0),(-1,0),colors.white),
        ("FONTNAME",      (0,0), (-1,0),  "Helvetica-Bold"), ("FONTSIZE",(0,0),(-1,0),10),
        ("ROWBACKGROUNDS",(0,1), (-1,-3), [colors.white,colors.HexColor("#f8fafc")]),
        ("FONTSIZE",      (0,1), (-1,-1), 9),
        ("ALIGN",         (2,0), (2,-1),  "RIGHT"), ("ALIGN",(0,0),(0,-1),"CENTER"),
        ("VALIGN",        (0,0), (-1,-1), "MIDDLE"),
        ("TOPPADDING",    (0,0), (-1,-1), 7), ("BOTTOMPADDING",(0,0),(-1,-1),7),
        ("LEFTPADDING",   (0,0), (-1,-1), 8), ("RIGHTPADDING",(0,0),(-1,-1),8),
        ("BACKGROUND",    (0,-1),(-1,-1), light), ("LINEABOVE",(0,-1),(-1,-1),1,sky),
        ("BOX",           (0,0), (-1,-1), 0.5,colors.HexColor("#e2e8f0")),
        ("INNERGRID",     (0,0), (-1,-2), 0.25,colors.HexColor("#e2e8f0")),
    ]))
    story.append(items)
    story.append(Spacer(1, 8*mm))

    def _number_to_words(n: int) -> str:
        if n == 0:
            return "Zero"
        units = ["", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten", 
                 "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen"]
        tens = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"]
        
        def helper(num):
            if num < 20:
                return units[num]
            elif num < 100:
                return tens[num // 10] + ("-" + units[num % 10] if num % 10 != 0 else "")
            elif num < 1000:
                return units[num // 100] + " Hundred" + (" " + helper(num % 100) if num % 100 != 0 else "")
            elif num < 100000: # Thousands
                return helper(num // 1000) + " Thousand" + (" " + helper(num % 1000) if num % 1000 != 0 else "")
            elif num < 10000000: # Lakhs
                return helper(num // 100000) + " Lakh" + (" " + helper(num % 100000) if num % 100000 != 0 else "")
            else: # Crores
                return helper(num // 10000000) + " Crore" + (" " + helper(num % 10000000) if num % 10000000 != 0 else "")
        return helper(n).strip()

    words = _number_to_words(order.amount)
    story.append(P(
        f"<i>Amount in words: <b>Rupees {words} Only (INR {order.amount:,.2f})</b></i>",
        color=gray
    ))

    # Footer is drawn via _draw_footer callback at page bottom
    doc.build(story, onFirstPage=_draw_footer, onLaterPages=_draw_footer)
    return buf.getvalue()


# ═════════════════════════════════════════════════════════════════════════════
# ENDPOINT 1 — BILLING PREVIEW  (GET)
# ═════════════════════════════════════════════════════════════════════════════

@router.get("/billing-preview/{user_id}/{plan_id}")
def billing_preview(
    user_id:      int,
    plan_id:      str,
    current_user: User = Depends(get_current_user),
    db:           Session     = Depends(get_db),
):
    """
    Returns what will be charged.
    Scenarios: already_active | upgrade_full | upgrade_prorated | new_subscription
    """
    if current_user.id != user_id:
        raise HTTPException(403, "Not authorised")
    if plan_id not in PLAN_PRICES:
        raise HTTPException(400, f"Unknown plan: {plan_id}")

    active = _active_order(user_id, db)

    # Same plan already active
    if active and active.plan_id == plan_id:
        return {
            "scenario":         "already_active",
            "charge":           0,
            "full_price":       PLAN_PRICES[plan_id],
            "explanation":      f"You already have an active {PLAN_LABELS[plan_id]} plan.",
            "requires_payment": False,
            "cycle_ends_at":    str(active.expires_at),
        }

    # Upgrade from lower paid plan
    if active and _rank(active.plan_id or "free") < _rank(plan_id):
        charge, explanation = _prorated_upgrade_price(active, plan_id)
        return {
            "scenario":         "upgrade_prorated" if charge < PLAN_PRICES[plan_id] else "upgrade_full",
            "charge":           charge,
            "full_price":       PLAN_PRICES[plan_id],
            "explanation":      explanation,
            "requires_payment": True,
        }

    # New subscription
    full_price = PLAN_PRICES[plan_id]
    return {
        "scenario":         "new_subscription",
        "charge":           full_price,
        "full_price":       full_price,
        "explanation":      f"Start your {PLAN_LABELS[plan_id]} plan for ₹{full_price}/month.",
        "requires_payment": True,
    }



# ═════════════════════════════════════════════════════════════════════════════
# ENDPOINT 2.5 — CREATE SUBSCRIPTION  (POST)
# ═════════════════════════════════════════════════════════════════════════════

@router.post("/create-subscription")
def create_subscription(
    data:         CreateOrderRequest,
    request:      Request,
    current_user: User = Depends(get_current_user),
    db:           Session     = Depends(get_db),
):
    if current_user.id != data.user_id:
        raise HTTPException(403, "Not authorised")
    if data.plan_id not in PLAN_PRICES:
        raise HTTPException(400, f"Unknown plan: {data.plan_id}")

    from app.services.attribution_service import refresh_click_id_for_free_user
    refresh_click_id_for_free_user(db, current_user, request, None)
        
    rzp_plan_id = RAZORPAY_PLAN_STARTER if data.plan_id == "starter" else RAZORPAY_PLAN_BASIC if data.plan_id == "basic" else RAZORPAY_PLAN_PREMIUM if data.plan_id == "premium" else None
    if not rzp_plan_id:
        raise HTTPException(400, f"Recurring subscription not available for {data.plan_id}")

    now    = get_ist_now()
    active = _active_order(current_user.id, db)

    # Same plan already active — self-heal if needed
    if active and active.plan_id == data.plan_id:
        if (current_user.subscription_tier       != active.plan_id or
            current_user.subscription_expires_at != active.expires_at):
            try:
                _sync_user(current_user, active, db)
            except Exception as e:
                print(f"⚠️ self-heal: {e}")
        return {
            "already_active":  True,
            "message":         f"{PLAN_LABELS[data.plan_id]} plan is already active.",
            "expires_at":      str(active.expires_at),
            "latest_order_id": active.id,
        }

    charge = PLAN_PRICES[data.plan_id]
    upfront_amount = None
    start_at = None

    if active and _rank(active.plan_id or "free") < _rank(data.plan_id):
        # We are upgrading. Calculate the prorated charge
        charge, _ = _prorated_upgrade_price(active, data.plan_id)

    # ─── PROMO CODE LOGIC ───
    promo_code_id = None
    if data.promo_code:
        promo = db.query(PromoCode).filter(PromoCode.code == data.promo_code).first()
        if not promo or not promo.is_active:
            raise HTTPException(400, "Invalid or inactive promo code.")
        if promo.valid_from and promo.valid_from > now:
            raise HTTPException(400, "Promo code not active yet.")
        if promo.expires_at and promo.expires_at < now:
            raise HTTPException(400, "Promo code has expired.")
        schedules = db.query(PromoCodeSchedule).filter(PromoCodeSchedule.promo_code_id == promo.id).all()
        if schedules and not any(s.start_date <= now <= s.end_date for s in schedules):
            raise HTTPException(400, "Promo code is not valid during this period.")
        redemptions = db.query(PromoCodeRedemption).filter(
            PromoCodeRedemption.promo_code_id == promo.id,
            PromoCodeRedemption.user_id == current_user.id
        ).count()
        if redemptions >= promo.max_uses_per_user:
            raise HTTPException(400, "You have already used this promo code.")
            
        discount_amount = (charge * float(promo.discount_percentage)) / 100.0
        charge = max(0, charge - int(discount_amount))
        promo_code_id = promo.id

    # If the charge was reduced (due to upgrade OR promo code)
    if charge < PLAN_PRICES[data.plan_id]:
        upfront_amount = charge * 100 # Razorpay takes paise
        
        # Start the recurring cycle exactly 30 days from now, so they only pay the upfront difference today.
        new_cycle_start = now + timedelta(days=30)
        start_at = int(new_cycle_start.timestamp())

    try:
        sub_payload = {
            "plan_id": rzp_plan_id,
            "total_count": 120, # 10 years
            "customer_notify": 1,
            "notes": {
                "plan_id": data.plan_id,
                "user_id": str(current_user.id),
                "gst_number": data.billing.gst_number or "",
                "promo_code_id": str(promo_code_id) if promo_code_id else "",
                "billing_full_name": (data.billing.full_name or "").strip()[:250],
                "billing_email": (data.billing.email or "").strip()[:250],
                "billing_mobile": (data.billing.mobile or "").strip()[:250],
                "billing_company": (data.billing.company_name or "").strip()[:250],
                "billing_address": (data.billing.billing_address or "").strip()[:250],
            }
        }
        
        if start_at and upfront_amount is not None:
            sub_payload["start_at"] = start_at
            # Razorpay requires upfront_amount to be > 0. If it's a legit upgrade, it will be.
            if upfront_amount >= 100:
                sub_payload["upfront_amount"] = upfront_amount
            else:
                # Fallback if prorated charge is somehow 0
                sub_payload.pop("start_at", None)
                
        rzp_sub = rzp_client.subscription.create(sub_payload)
    except Exception as e:
        logger.error("Razorpay subscription create error: %s", e, exc_info=True)
        raise HTTPException(502, "Unable to initialize subscription with payment provider. Please try again.")
    
    return {
        "razorpay_subscription_id": rzp_sub["id"],
        "razorpay_key_id":   RAZORPAY_KEY_ID,
        # If upfront_amount was set, we tell frontend the actual charge today is the upfront amount.
        "amount":            upfront_amount if upfront_amount is not None and upfront_amount >= 100 else (PLAN_PRICES[data.plan_id] * 100), 
        "currency":          "INR",
    }


# ═════════════════════════════════════════════════════════════════════════════
# ENDPOINT 2 — CREATE ORDER  (POST)
# ═════════════════════════════════════════════════════════════════════════════

@router.post("/create-order")
def create_payment_order(
    data:         CreateOrderRequest,
    request:      Request,
    current_user: User = Depends(get_current_user),
    db:           Session     = Depends(get_db),
):
    if current_user.id != data.user_id:
        raise HTTPException(403, "Not authorised")
    if data.plan_id not in PLAN_PRICES:
        raise HTTPException(400, f"Unknown plan: {data.plan_id}")

    from app.services.attribution_service import refresh_click_id_for_free_user
    refresh_click_id_for_free_user(db, current_user, request, None)

    now    = get_ist_now()
    active = _active_order(current_user.id, db)

    # Same plan already active — self-heal if needed
    if active and active.plan_id == data.plan_id:
        if (current_user.subscription_tier       != active.plan_id or
            current_user.subscription_expires_at != active.expires_at):
            try:
                _sync_user(current_user, active, db)
            except Exception as e:
                print(f"⚠️ self-heal: {e}")
        return {
            "already_active":  True,
            "message":         f"{PLAN_LABELS[data.plan_id]} plan is already active.",
            "expires_at":      str(active.expires_at),
            "latest_order_id": active.id,
        }

    # Calculate charge
    if active and _rank(active.plan_id or "free") < _rank(data.plan_id):
        charge, _ = _prorated_upgrade_price(active, data.plan_id)
    else:
        charge = PLAN_PRICES[data.plan_id]

    promo_code_id = None
    if data.promo_code:
        promo = db.query(PromoCode).filter(PromoCode.code == data.promo_code).first()
        if not promo or not promo.is_active:
            raise HTTPException(400, "Invalid or inactive promo code.")
        if promo.valid_from and promo.valid_from > now:
            raise HTTPException(400, "Promo code not active yet.")
        if promo.expires_at and promo.expires_at < now:
            raise HTTPException(400, "Promo code has expired.")
        schedules = db.query(PromoCodeSchedule).filter(PromoCodeSchedule.promo_code_id == promo.id).all()
        if schedules and not any(s.start_date <= now <= s.end_date for s in schedules):
            raise HTTPException(400, "Promo code is not valid during this period.")
        redemptions = db.query(PromoCodeRedemption).filter(
            PromoCodeRedemption.promo_code_id == promo.id,
            PromoCodeRedemption.user_id == current_user.id
        ).count()
        if redemptions >= promo.max_uses_per_user:
            raise HTTPException(400, "You have already used this promo code.")
            
        discount_amount = (charge * float(promo.discount_percentage)) / 100.0
        charge = max(0, charge - int(discount_amount))
        promo_code_id = promo.id

    gst_amount   = round((charge * GST_RATE) / 100) if data.billing.gst_number else 0
    total_inr    = charge + gst_amount
    amount_paise = total_inr * 100

    # Idempotency: reuse a pending order < 30 min old
    existing = (
        db.query(PaymentOrder)
        .filter(PaymentOrder.user_id == current_user.id,
                PaymentOrder.plan_id == data.plan_id,
                PaymentOrder.amount  == total_inr,
                PaymentOrder.status  == "created")
        .order_by(PaymentOrder.created_at.desc())
        .first()
    )
    if existing and (now - existing.created_at).total_seconds() < 1800:
        print(f"♻️  Reusing {existing.razorpay_order_id}")
        return {
            "razorpay_order_id": existing.razorpay_order_id,
            "razorpay_key_id":   RAZORPAY_KEY_ID,
            "amount":            amount_paise,
            "currency":          "INR",
            "order_db_id":       existing.id,
            "prorated_charge":   charge,
        }

    try:
        rzp_order = rzp_client.order.create({
            "amount":   amount_paise,
            "currency": "INR",
            "receipt":  f"rcpt_{current_user.id}_{data.plan_id}_{int(now.timestamp())}",
            "notes":    {"plan_id": data.plan_id, "user_id": str(current_user.id),
                         "gst_number": data.billing.gst_number or ""},
        })
    except Exception as e:
        logger.error("Razorpay order create error: %s", e, exc_info=True)
        raise HTTPException(502, "Unable to initialize payment with payment provider. Please try again.")

    try:
        db_order = PaymentOrder(
            user_id           = current_user.id,
            plan_id           = data.plan_id,
            razorpay_order_id = rzp_order["id"],
            amount            = total_inr,
            base_amount       = charge,
            gst_amount        = gst_amount,
            gst_number        = data.billing.gst_number,
            currency          = "INR",
            status            = "created",
            billing_full_name = data.billing.full_name,
            billing_email     = data.billing.email,
            billing_mobile    = data.billing.mobile,
            billing_company   = data.billing.company_name,
            billing_address   = data.billing.billing_address,
            created_at        = now,
            promo_code_id     = promo_code_id,
        )
        db.add(db_order)
        db.commit()
        db.refresh(db_order)
    except Exception as e:
        db.rollback()
        logger.error("create_order DB error: %s", e, exc_info=True)
        raise HTTPException(500, "Payment order creation failed. Please try again or contact support.")

    return {
        "razorpay_order_id": rzp_order["id"],
        "razorpay_key_id":   RAZORPAY_KEY_ID,
        "amount":            amount_paise,
        "currency":          "INR",
        "order_db_id":       db_order.id,
        "prorated_charge":   charge,
    }



# ═════════════════════════════════════════════════════════════════════════════
# ENDPOINT 3.5 — VERIFY SUBSCRIPTION  (POST)
# ═════════════════════════════════════════════════════════════════════════════

@router.post("/verify-subscription")
def verify_subscription(
    data:         VerifySubscriptionRequest,
    current_user: User = Depends(get_current_user),
    db:           Session     = Depends(get_db),
):
    if current_user.id != data.user_id:
        raise HTTPException(403, "Not authorised")

    msg = f"{data.razorpay_payment_id}|{data.razorpay_subscription_id}"
    expected = hmac.new(RAZORPAY_KEY_SECRET.encode(), msg.encode(), hashlib.sha256).hexdigest()
    if not hmac.compare_digest(expected, data.razorpay_signature):
        raise HTTPException(400, "Invalid payment signature")
        
    from app.models.schema_v2 import UserSubscription
    
    # ─── PREVENT WEBHOOK DELAY LOOPHOLE ───
    # Instantly process the subscription here so the user doesn't have to wait for the webhook.
    
    # Check idempotency first
    existing_order = db.query(PaymentOrder).filter(PaymentOrder.razorpay_payment_id == data.razorpay_payment_id).first()
    if existing_order:
        return {"success": True, "message": "Subscription verified."}

    # Capture old tier BEFORE _sync_user overwrites it — needed for upgrade detection
    _old_tier_vs = current_user.subscription_tier or "free"

    try:
        sub_entity = rzp_client.subscription.fetch(data.razorpay_subscription_id)
        pay_entity = rzp_client.payment.fetch(data.razorpay_payment_id)
        
        user_sub = db.query(UserSubscription).filter(UserSubscription.user_id == current_user.id).first()
        if not user_sub:
            user_sub = UserSubscription(user_id=current_user.id)
            db.add(user_sub)
            
        # Cancel old subscription if upgrading
        if user_sub.razorpay_subscription_id and user_sub.razorpay_subscription_id != data.razorpay_subscription_id:
            try:
                print(f"🔄 Verify: Upgrading... Cancelling old subscription: {user_sub.razorpay_subscription_id}")
                rzp_client.subscription.cancel(user_sub.razorpay_subscription_id, {"cancel_at_cycle_end": False})
            except Exception as e:
                print(f"⚠️ Failed to cancel old sub: {e}")
                
        # Unlock account
        user_sub.razorpay_subscription_id = data.razorpay_subscription_id
        user_sub.razorpay_plan_id = sub_entity.get("plan_id")
        user_sub.subscription_tier = data.plan_id
        expiry = _expiry()
        user_sub.subscription_expires_at = expiry
        user_sub.ki_cycle_start = get_ist_now()
        
        # Reset quotas
        user_sub.ki_searches_used = 0
        user_sub.ai_chat_used = 0
        user_sub.analysis_used = 0
        user_sub.sov_used = 0
        user_sub.keyword_tracker_used = 0
        user_sub.ai_listings_generated = 0
        
        # Create Invoice for Order History
        amount_inr = pay_entity.get("amount", 0) // 100
        notes = sub_entity.get("notes", {})
        gst_number = (notes.get("gst_number") or "").strip() or None
        
        if gst_number:
            base = round(amount_inr / 1.18)
            gst = amount_inr - base
        else:
            base = amount_inr
            gst = 0
            
        promo_code_id_str = notes.get("promo_code_id")
        promo_code_id = int(promo_code_id_str) if promo_code_id_str else None

        # Billing details for invoice
        cust_name = (
            (notes.get("billing_full_name") or "").strip()
            or f"{getattr(current_user, 'first_name', '') or ''} {getattr(current_user, 'last_name', '') or ''}".strip()
            or None
        )
        cust_email = (notes.get("billing_email") or "").strip() or getattr(current_user, "email", None) or pay_entity.get("email")
        cust_mobile = (notes.get("billing_mobile") or "").strip() or pay_entity.get("contact") or getattr(current_user, "mobile_number", None)
        cust_company = (notes.get("billing_company") or "").strip() or None
        cust_address = (notes.get("billing_address") or "").strip() or getattr(current_user, "location", None)

        db_order = PaymentOrder(
            user_id           = current_user.id,
            plan_id           = data.plan_id,
            razorpay_order_id = pay_entity.get("order_id") or f"sub_{data.razorpay_subscription_id}_{int(get_ist_now().timestamp())}",
            razorpay_payment_id = data.razorpay_payment_id,
            razorpay_signature = data.razorpay_signature,
            amount            = amount_inr,
            base_amount       = base,
            gst_amount        = gst,
            gst_number        = gst_number,
            currency          = "INR",
            status            = "paid",
            expires_at        = expiry,
            created_at        = get_ist_now(),
            paid_at           = get_ist_now(),
            promo_code_id     = promo_code_id,
            billing_full_name = cust_name,
            billing_email     = cust_email,
            billing_mobile    = cust_mobile,
            billing_company   = cust_company,
            billing_address   = cust_address,
        )
        db.add(db_order)
        db.flush()
        db_order.invoice_number = _invoice_number(db_order.id)
        
        if promo_code_id:
            already_redeemed = db.query(PromoCodeRedemption).filter(
                PromoCodeRedemption.promo_code_id == promo_code_id,
                PromoCodeRedemption.user_id == current_user.id
            ).first()
            if not already_redeemed:
                try:
                    redemption = PromoCodeRedemption(
                        promo_code_id=promo_code_id,
                        user_id=current_user.id,
                        source="checkout"
                    )
                    db.add(redemption)
                except Exception as promo_err:
                    logger.warning("Promo redemption write failed: %s", promo_err)
                
        db.commit()
        
        _sync_user(current_user, db_order, db)

        # Log Google Ads 'Plan purchase' conversion (first paid plan only, non-blocking)
        from app.services.attribution_service import record_plan_purchase_conversion
        record_plan_purchase_conversion(db, current_user, db_order)

        # Email receipt
        try:
            _email_payment_confirmed(
                email=cust_email or "noreply@insydz.com",
                name=cust_name or "",
                plan_name=PLAN_LABELS.get(data.plan_id, data.plan_id.capitalize()),
                amount=amount_inr,
                base_amount=base,
                gst_amount=gst,
                gst_number=gst_number,
                invoice_number=db_order.invoice_number,
                order_id=db_order.id,
                expires_at=expiry,
            )
        except Exception as mail_err:
            logger.warning("Email receipt send failed: %s", mail_err)

        # ── AUDIT LOG ──────────────────────────────────────────────────────────
        _sub_action = "subscription.upgraded" if _old_tier_vs not in ("free", data.plan_id) else "subscription.activated"
        _log_subscription_event(
            db, current_user.id, _sub_action,
            f"plan:{data.plan_id}|from:{_old_tier_vs}|pay:{data.razorpay_payment_id}|sub:{data.razorpay_subscription_id}"
        )
    except Exception as e:
        db.rollback()
        logger.error("Verify subscription endpoint error: %s", e, exc_info=True)
        raise HTTPException(500, "Failed to record subscription. If your payment was deducted, please contact support@insydz.com.")

    return {
        "success": True,
        "message": "Subscription verified and instantly unlocked.",
        "order_id": db_order.id,
    }


# ═════════════════════════════════════════════════════════════════════════════
# ENDPOINT 3 — VERIFY PAYMENT  (POST)
# ═════════════════════════════════════════════════════════════════════════════

@router.post("/verify")
def verify_payment(
    data:         VerifyPaymentRequest,
    current_user: User = Depends(get_current_user),
    db:           Session     = Depends(get_db),
):
    if current_user.id != data.user_id:
        raise HTTPException(403, "Not authorised")

    order = (
        db.query(PaymentOrder)
        .filter(PaymentOrder.id      == data.order_db_id,
                PaymentOrder.user_id == current_user.id)
        .first()
    )
    if not order:
        raise HTTPException(404, "Order not found")

    # Idempotency: already paid (webhook may have activated before verify arrived)
    if order.status == "paid":
        try:
            # Webhook can't store client signature — backfill it now if missing
            if not order.razorpay_signature and data.razorpay_signature:
                order.razorpay_signature  = data.razorpay_signature
                order.razorpay_payment_id = data.razorpay_payment_id
                db.commit()
            # Self-heal users table if stale
            if (current_user.subscription_tier       != order.plan_id or
                current_user.subscription_expires_at != order.expires_at):
                _sync_user(current_user, order, db)
        except Exception as e:
            db.rollback()
            print(f"❌ verify self-heal: {e}")
        return {
            "success":           True,
            "message":           "Already activated",
            "invoice_number":    order.invoice_number,
            "subscription_tier": current_user.subscription_tier,
            "expires_at":        str(order.expires_at) if order.expires_at else None,
        }

    if not _verify_razorpay_sig(
        data.razorpay_order_id, data.razorpay_payment_id, data.razorpay_signature
    ):
        order.status = "failed"
        db.commit()
        raise HTTPException(400, "Invalid payment signature")

    # Capture old tier BEFORE _sync_user overwrites it
    _old_tier_vp = current_user.subscription_tier or "free"

    try:
        expiry                    = _expiry()
        order.status              = "paid"
        order.razorpay_payment_id = data.razorpay_payment_id
        order.razorpay_signature  = data.razorpay_signature
        order.paid_at             = get_ist_now()
        order.expires_at          = expiry
        order.invoice_number      = _invoice_number(order.id)
        
        if getattr(order, "promo_code_id", None):
            already_redeemed = db.query(PromoCodeRedemption).filter(
                PromoCodeRedemption.promo_code_id == order.promo_code_id,
                PromoCodeRedemption.user_id == current_user.id
            ).first()
            if not already_redeemed:
                try:
                    redemption = PromoCodeRedemption(
                        promo_code_id=order.promo_code_id,
                        user_id=current_user.id,
                        source="checkout"
                    )
                    db.add(redemption)
                except Exception as promo_err:
                    logger.warning("Promo redemption write failed: %s", promo_err)

        user_sub = db.query(UserSubscription).filter(UserSubscription.user_id == current_user.id).first()
        if not user_sub:
            user_sub = UserSubscription(user_id=current_user.id)
            db.add(user_sub)
        user_sub.subscription_tier = data.plan_id
        user_sub.subscription_expires_at = expiry
        user_sub.ki_cycle_start = get_ist_now()
        user_sub.razorpay_subscription_id = None
        user_sub.ki_searches_used = 0
        user_sub.ai_chat_used = 0
        user_sub.analysis_used = 0
        user_sub.sov_used = 0
        user_sub.keyword_tracker_used = 0
        user_sub.ai_listings_generated = 0

        db.flush()
        _sync_user(current_user, order, db)

        # Log Google Ads 'Plan purchase' conversion (first paid plan only, non-blocking)
        from app.services.attribution_service import record_plan_purchase_conversion
        record_plan_purchase_conversion(db, current_user, order)
    except Exception as e:
        db.rollback()
        logger.error("verify_payment DB error activating plan: %s", e, exc_info=True)
        raise HTTPException(500, "Failed to activate plan. Please contact support if the issue persists.")

    # ── AUDIT LOG ──────────────────────────────────────────────────────────────
    _sub_action_vp = "subscription.upgraded" if _old_tier_vp not in ("free", data.plan_id) else "subscription.activated"
    _log_subscription_event(
        db, current_user.id, _sub_action_vp,
        f"plan:{data.plan_id}|from:{_old_tier_vp}|pay:{data.razorpay_payment_id}|order:{order.id}"
    )

    _email_payment_confirmed(
        email=order.billing_email or current_user.email,
        name=order.billing_full_name or getattr(current_user, "first_name", "") or "",
        plan_name=PLAN_LABELS.get(data.plan_id, data.plan_id.capitalize()),
        amount=order.amount, invoice_number=order.invoice_number,
        order_id=order.id, expires_at=expiry,
        gst_number=order.gst_number, gst_amount=order.gst_amount,
        base_amount=order.base_amount,
    )

    return {
        "success":           True,
        "message":           f"Subscription activated: {data.plan_id}",
        "invoice_number":    order.invoice_number,
        "subscription_tier": current_user.subscription_tier,
        "expires_at":        str(expiry),
    }


# ═════════════════════════════════════════════════════════════════════════════
# ENDPOINT 3.5 — AI CREDITS  (POST)
# ═════════════════════════════════════════════════════════════════════════════

class CreateCreditOrderRequest(BaseModel):
    user_id: int
    credits: int
    amount: int
    billing: BillingInfo

class VerifyCreditPaymentRequest(BaseModel):
    razorpay_payment_id: str
    razorpay_order_id:   str
    razorpay_signature:  str
    order_db_id:         int
    user_id:             int
    credits:             int

@router.post("/create-credit-order")
def create_credit_order(
    data:         CreateCreditOrderRequest,
    current_user: User = Depends(get_current_user),
    db:           Session = Depends(get_db),
):
    if current_user.id != data.user_id:
        raise HTTPException(403, "Not authorised")
        
    gst_amount   = round((data.amount * GST_RATE) / 100) if data.billing.gst_number else 0
    total_inr    = data.amount + gst_amount
    amount_paise = total_inr * 100
    now = get_ist_now()

    try:
        rzp_order = rzp_client.order.create({
            "amount":   amount_paise,
            "currency": "INR",
            "receipt":  f"rcpt_cred_{current_user.id}_{int(now.timestamp())}",
            "notes":    {"type": "ai_credits", "credits": data.credits, "user_id": str(current_user.id)},
        })
    except Exception as e:
        logger.error("Razorpay credit order create error: %s", e, exc_info=True)
        raise HTTPException(502, "Unable to initialize credit order with payment provider. Please try again.")

    try:
        db_order = PaymentOrder(
            user_id           = current_user.id,
            plan_id           = f"ai_credits_{data.credits}",
            razorpay_order_id = rzp_order["id"],
            amount            = total_inr,
            base_amount       = data.amount,
            gst_amount        = gst_amount,
            gst_number        = data.billing.gst_number,
            currency          = "INR",
            status            = "created",
            billing_full_name = data.billing.full_name,
            billing_email     = data.billing.email,
            billing_mobile    = data.billing.mobile,
            billing_company   = data.billing.company_name,
            billing_address   = data.billing.billing_address,
            created_at        = now,
        )
        db.add(db_order)
        db.commit()
        db.refresh(db_order)
    except Exception as e:
        db.rollback()
        logger.error("create_credit_order DB error: %s", e, exc_info=True)
        raise HTTPException(500, "Credit order creation failed. Please try again or contact support.")

    return {
        "razorpay_order_id": rzp_order["id"],
        "razorpay_key_id":   RAZORPAY_KEY_ID,
        "amount":            amount_paise,
        "currency":          "INR",
        "order_db_id":       db_order.id,
    }


@router.post("/verify-credit-order")
def verify_credit_order(
    data:         VerifyCreditPaymentRequest,
    current_user: User = Depends(get_current_user),
    db:           Session = Depends(get_db),
):
    if current_user.id != data.user_id:
        raise HTTPException(403, "Not authorised")

    order = (
        db.query(PaymentOrder)
        .filter(PaymentOrder.id == data.order_db_id, PaymentOrder.user_id == current_user.id)
        .first()
    )
    if not order:
        raise HTTPException(404, "Order not found")

    if order.status == "paid":
        return {"success": True, "message": "Already added"}

    if not _verify_razorpay_sig(data.razorpay_order_id, data.razorpay_payment_id, data.razorpay_signature):
        order.status = "failed"
        db.commit()
        raise HTTPException(400, "Invalid payment signature")

    try:
        order.status              = "paid"
        order.razorpay_payment_id = data.razorpay_payment_id
        order.razorpay_signature  = data.razorpay_signature
        order.paid_at             = get_ist_now()
        order.invoice_number      = _invoice_number(order.id)
        
        # Add credits to user
        from app.models.schema_v2 import UserSubscription
        sub = db.query(UserSubscription).filter(UserSubscription.user_id == current_user.id).first()
        if sub:
            sub.ai_credits_balance += data.credits
            
        db.commit()
    except Exception as e:
        db.rollback()
        logger.error("verify_credit_order DB error adding credits: %s", e, exc_info=True)
        raise HTTPException(500, "Failed to add credits. Please contact support if the issue persists.")

    return {
        "success": True,
        "message": f"Added {data.credits} credits to your wallet.",
        "invoice_number": order.invoice_number,
    }

# ═════════════════════════════════════════════════════════════════════════════
# ENDPOINT 4 — INVOICE PDF  (GET)
# ═════════════════════════════════════════════════════════════════════════════

@router.get("/invoice/{order_id}")
def download_invoice(
    order_id:     int,
    current_user: User = Depends(get_current_user),
    db:           Session     = Depends(get_db),
):
    query = db.query(PaymentOrder).filter(
        PaymentOrder.id == order_id,
        PaymentOrder.status == "paid"
    )
    
    # If the user is not an admin, restrict the download to their own orders only
    if getattr(current_user, "role", "user") != "admin":
        query = query.filter(PaymentOrder.user_id == current_user.id)
        
    order = query.first()
    if not order:
        raise HTTPException(404, "Paid order not found")
    pdf = _build_invoice_pdf(order)
    return StreamingResponse(io.BytesIO(pdf), media_type="application/pdf",
        headers={"Content-Disposition":
                 f'attachment; filename="invoice_{order.invoice_number or order_id}.pdf"'})


@router.get("/invoice/latest/{target_user_id}")
def download_latest_invoice(
    target_user_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Allows admins to download the latest paid invoice for any user"""
    admin_email = os.getenv("ADMIN_EMAIL", "syatharthdelhi@gmail.com")
    is_admin = getattr(current_user, "role", "user") == "admin" or current_user.email == admin_email
    
    if not is_admin and current_user.id != target_user_id:
        raise HTTPException(403, "Not authorized to view this invoice")
        
    order = (
        db.query(PaymentOrder)
        .filter(PaymentOrder.user_id == target_user_id, PaymentOrder.status == "paid")
        .order_by(PaymentOrder.created_at.desc())
        .first()
    )
    
    if not order:
        raise HTTPException(404, "No paid orders found for this user")
        
    pdf = _build_invoice_pdf(order)
    return StreamingResponse(io.BytesIO(pdf), media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="invoice_{order.invoice_number or order.id}.pdf"'})


# ═════════════════════════════════════════════════════════════════════════════
# ENDPOINT 5 — PAYMENT HISTORY  (GET)
# ═════════════════════════════════════════════════════════════════════════════

@router.get("/history/{user_id}")
def payment_history(
    user_id:      int,
    current_user: User = Depends(get_current_user),
    db:           Session     = Depends(get_db),
):
    if current_user.id != user_id:
        raise HTTPException(403, "Not authorised")
    orders = (
        db.query(PaymentOrder)
        .filter(PaymentOrder.user_id == user_id)
        .order_by(PaymentOrder.created_at.desc())
        .limit(20).all()
    )
    return [{
        "id": o.id, "plan_id": o.plan_id, "amount": o.amount,
        "base_amount": o.base_amount, "gst_amount": o.gst_amount,
        "gst_number": o.gst_number, "status": o.status,
        "invoice_number": o.invoice_number,
        "razorpay_payment_id": o.razorpay_payment_id,
        "expires_at": str(o.expires_at) if o.expires_at else None,
        "created_at": str(o.created_at),
        "paid_at":    str(o.paid_at)    if o.paid_at    else None,
    } for o in orders]


# ═════════════════════════════════════════════════════════════════════════════
# ENDPOINT 6 — WEBHOOK  (POST)
# ═════════════════════════════════════════════════════════════════════════════

@router.post("/webhook")
async def razorpay_webhook(
    request:              Request,
    x_razorpay_signature: Optional[str] = Header(None),
    db:                   Session       = Depends(get_db),
):
    body = await request.body()
    if not x_razorpay_signature:
        raise HTTPException(400, "Missing X-Razorpay-Signature header")
    if not _verify_webhook_sig(body, x_razorpay_signature):
        raise HTTPException(400, "Invalid webhook signature")

    try:
        payload = json.loads(body)
    except Exception:
        raise HTTPException(400, "Invalid JSON")

    event   = payload.get("event", "")
    
    # ─── SUBSCRIPTION EVENTS ────────────────────────────────────────────────
    if event == "subscription.charged":
        sub_entity = payload.get("payload", {}).get("subscription", {}).get("entity", {})
        pay_entity = payload.get("payload", {}).get("payment", {}).get("entity", {})
        
        rzp_sub_id = sub_entity.get("id")
        rzp_pay_id = pay_entity.get("id")
        rzp_order_id = pay_entity.get("order_id") # Razorpay creates a hidden order for each subscription charge
        
        notes = sub_entity.get("notes", {})
        user_id_str = notes.get("user_id")
        plan_id = notes.get("plan_id", "free")
        gst_number = (notes.get("gst_number") or "").strip() or None
        
        if not user_id_str:
            return {"status": "missing_user_id"}
        
        user_id = int(user_id_str)
        user = db.query(User).filter(User.id == user_id).first()
        if not user:
            return {"status": "user_not_found"}
            
        # Check if we already processed this payment
        existing_order = db.query(PaymentOrder).filter(PaymentOrder.razorpay_payment_id == rzp_pay_id).first()
        if existing_order:
            return {"status": "already_processed"}
            
        # 1. Update/Create UserSubscription in DB
        user_sub = db.query(UserSubscription).filter(UserSubscription.user_id == user_id).first()
        if not user_sub:
            user_sub = UserSubscription(user_id=user_id)
            db.add(user_sub)
            
        # ─── CANCEL OLD SUBSCRIPTION IF UPGRADING ───
        if user_sub.razorpay_subscription_id and user_sub.razorpay_subscription_id != rzp_sub_id:
            try:
                print(f"🔄 Webhook: Upgrading... Cancelling old subscription: {user_sub.razorpay_subscription_id}")
                rzp_client.subscription.cancel(user_sub.razorpay_subscription_id, {"cancel_at_cycle_end": False})
            except Exception as e:
                print(f"⚠️ Failed to cancel old sub: {e}")
                
        user_sub.razorpay_subscription_id = rzp_sub_id
        user_sub.razorpay_plan_id = sub_entity.get("plan_id")
        user_sub.subscription_tier = plan_id
        expiry = _expiry()
        user_sub.subscription_expires_at = expiry
        user_sub.ki_cycle_start = get_ist_now()
        
        # Reset quotas for the new month!
        user_sub.ki_searches_used = 0
        user_sub.ai_chat_used = 0
        user_sub.analysis_used = 0
        user_sub.sov_used = 0
        user_sub.keyword_tracker_used = 0
        user_sub.ai_listings_generated = 0
        
        db.flush()

        # 2. Create PaymentOrder record for Order History
        amount_inr = pay_entity.get("amount", 0) // 100
        
        # Reverse calculate GST (roughly, assuming 18%)
        if gst_number:
            base = round(amount_inr / 1.18)
            gst = amount_inr - base
        else:
            base = amount_inr
            gst = 0

        cust_name = (
            (notes.get("billing_full_name") or "").strip()
            or f"{getattr(user, 'first_name', '') or ''} {getattr(user, 'last_name', '') or ''}".strip()
            or None
        )
        cust_email = (notes.get("billing_email") or "").strip() or pay_entity.get("email") or getattr(user, "email", None)
        cust_mobile = (notes.get("billing_mobile") or "").strip() or pay_entity.get("contact") or getattr(user, "mobile_number", None)
        cust_company = (notes.get("billing_company") or "").strip() or None
        cust_address = (notes.get("billing_address") or "").strip() or getattr(user, "location", None)

        new_order = PaymentOrder(
            user_id           = user_id,
            plan_id           = plan_id,
            razorpay_order_id = rzp_order_id or f"sub_{rzp_sub_id}_{int(get_ist_now().timestamp())}",
            razorpay_payment_id = rzp_pay_id,
            amount            = amount_inr,
            base_amount       = base,
            gst_amount        = gst,
            gst_number        = gst_number,
            currency          = "INR",
            status            = "paid",
            created_at        = get_ist_now(),
            paid_at           = get_ist_now(),
            expires_at        = expiry,
            razorpay_signature = f"webhook:{x_razorpay_signature}",
            billing_full_name = cust_name,
            billing_email     = cust_email,
            billing_mobile    = cust_mobile,
            billing_company   = cust_company,
            billing_address   = cust_address,
        )
        db.add(new_order)
        db.flush()
        
        new_order.invoice_number = _invoice_number(new_order.id)
        
        # 3. Sync User model (since frontend pulls from here via /me)
        _sync_user(user, new_order, db)
        
        db.commit()

        # Log Google Ads 'Plan purchase' conversion (first paid plan only, non-blocking)
        from app.services.attribution_service import record_plan_purchase_conversion
        record_plan_purchase_conversion(db, user, new_order)

        # ── AUDIT LOG ──────────────────────────────────────────────────────
        _log_subscription_event(
            db, user_id, "subscription.renewed",
            f"plan:{plan_id}|sub:{rzp_sub_id}|pay:{rzp_pay_id}"
        )
        
        # Email receipt
        _email_payment_confirmed(
            email=cust_email or getattr(user, "email", "noreply@insydz.com"),
            name=cust_name or getattr(user, "first_name", "") or "",
            plan_name=PLAN_LABELS.get(plan_id, plan_id.capitalize()),
            amount=amount_inr,
            base_amount=base,
            gst_amount=gst,
            gst_number=gst_number,
            invoice_number=new_order.invoice_number,
            order_id=new_order.id,
            expires_at=expiry,
        )
        
        print(f"✅ Webhook: Subscription {rzp_sub_id} charged. User {user_id} renewed.")
        return {"status": "ok"}
        
    elif event in ["subscription.halted", "subscription.cancelled"]:
        sub_entity = payload.get("payload", {}).get("subscription", {}).get("entity", {})
        rzp_sub_id = sub_entity.get("id")
        
        user_sub = db.query(UserSubscription).filter(UserSubscription.razorpay_subscription_id == rzp_sub_id).first()
        if user_sub:
            # We don't revoke access immediately, they paid for the month.
            # We just clear the ID so the system knows it won't auto-renew.
            # Next month, the cron job will downgrade them naturally.
            _cancelled_user_id = user_sub.user_id
            _cancelled_tier    = user_sub.subscription_tier or "unknown"
            user_sub.razorpay_subscription_id = None
            db.commit()
            print(f"⚠️ Webhook: Subscription {rzp_sub_id} cancelled/halted. Will not auto-renew.")
            # ── AUDIT LOG ────────────────────────────────────────────────
            _log_action = "subscription.halted" if event == "subscription.halted" else "subscription.cancelled"
            _log_subscription_event(
                db, _cancelled_user_id, _log_action,
                f"plan:{_cancelled_tier}|sub:{rzp_sub_id}|event:{event}"
            )
        return {"status": "ok"}

    # ─── EXISTING ONE-TIME ORDER EVENTS ─────────────────────────────────────
    entity  = payload.get("payload", {}).get("payment", {}).get("entity", {})
    rzp_oid = entity.get("order_id")
    if not rzp_oid:
        return {"status": "ignored"}

    order = (db.query(PaymentOrder)
               .filter(PaymentOrder.razorpay_order_id == rzp_oid).first())
    if not order:
        return {"status": "order_not_found"}

    if event == "payment.captured" and order.status != "paid":
        expiry                    = _expiry()
        order.status              = "paid"
        order.razorpay_payment_id = entity.get("id")
        order.razorpay_signature  = f"webhook:{x_razorpay_signature}"
        order.paid_at             = get_ist_now()
        order.expires_at          = expiry
        order.invoice_number      = _invoice_number(order.id)
        
        if getattr(order, "promo_code_id", None):
            redemption = PromoCodeRedemption(
                promo_code_id=order.promo_code_id,
                user_id=order.user_id,
                source="webhook"
            )
            db.add(redemption)
            
        db.flush()
        user = db.query(User).filter(User.id == order.user_id).first()
        if user:
            _sync_user(user, order, db)
            from app.services.attribution_service import record_plan_purchase_conversion
            record_plan_purchase_conversion(db, user, order)
        else:
            db.commit()
        print(f"✅ Webhook: one-time order {order.id} activated")

    elif event == "payment.failed" and order.status != "paid":
        order.status = "failed"
        db.commit()
        # ── AUDIT LOG ────────────────────────────────────────────────────
        _log_subscription_event(
            db, order.user_id, "payment.failed",
            f"order:{order.id}|plan:{order.plan_id}|rzp:{entity.get('id', '')}"
        )

    return {"status": "ok"}




# ═════════════════════════════════════════════════════════════════════════════
# ENDPOINT 7.5 — CANCEL SUBSCRIPTION (POST)
# ═════════════════════════════════════════════════════════════════════════════

@router.post("/cancel-subscription")
def cancel_subscription(
    current_user: User = Depends(get_current_user),
    db:           Session     = Depends(get_db),
):
    user_sub = db.query(UserSubscription).filter(UserSubscription.user_id == current_user.id).first()
    if not user_sub or not user_sub.razorpay_subscription_id:
        return {
            "success": True,
            "already_cancelled": True,
            "message": "Auto-renewal is already cancelled. Your plan will remain active until the end of your billing cycle."
        }
        
    _cancel_sub_id  = user_sub.razorpay_subscription_id
    _cancel_tier    = user_sub.subscription_tier or current_user.subscription_tier or "unknown"
    _cancel_expires = str(user_sub.subscription_expires_at or current_user.subscription_expires_at or "")

    try:
        rzp_client.subscription.cancel(user_sub.razorpay_subscription_id, {"cancel_at_cycle_end": True})
    except Exception as e:
        err_str = str(e).lower()
        if "already cancelled" in err_str or "cancelled" in err_str or "cannot be cancelled" in err_str:
            logger.info("Subscription %s already cancelled on Razorpay", user_sub.razorpay_subscription_id)
        else:
            logger.error("Razorpay Cancel Error: %s", e)
            raise HTTPException(502, f"Failed to cancel subscription with payment provider. Please try again or contact support.")
        
    user_sub.razorpay_subscription_id = None
    db.commit()

    # ── AUDIT LOG ──────────────────────────────────────────────────────────────
    _log_subscription_event(
        db, current_user.id, "subscription.cancelled",
        f"plan:{_cancel_tier}|sub:{_cancel_sub_id}|access_until:{_cancel_expires[:10]}"
    )
    
    return {"success": True, "message": "Subscription auto-renewal cancelled successfully. You will not be charged again."}


# ═════════════════════════════════════════════════════════════════════════════
# ENDPOINT 7 — SUBSCRIPTION STATUS  (GET)
# ═════════════════════════════════════════════════════════════════════════════

@router.get("/subscription-status/{user_id}")
def subscription_status(
    user_id:      int,
    current_user: User = Depends(get_current_user),
    db:           Session     = Depends(get_db),
):
    if current_user.id != user_id:
        raise HTTPException(403, "Not authorised")

    now    = get_ist_now()
    active = _active_order(user_id, db)

    # Self-heal: paid order exists but users table is stale
    if active and current_user.subscription_tier != active.plan_id:
        paid_at    = active.paid_at or active.created_at or datetime.min
        updated_at = getattr(current_user, "updated_at", None) or datetime.min
        if updated_at <= paid_at:
            try:
                _sync_user(current_user, active, db)
                print(f"🔧 self-healed user {user_id} → {active.plan_id}")
            except Exception as e:
                db.rollback()
                print(f"❌ self-heal failed: {e}")

    # Natural expiry
    tier       = current_user.subscription_tier or "free"
    expires_at = getattr(current_user, "subscription_expires_at", None)
    is_expired = False

    if not active and tier != "free" and expires_at and now > expires_at:
        is_expired = True
        _expired_from_tier = tier
        try:
            current_user.subscription_tier       = "free"
            current_user.subscription_expires_at = None
            current_user.updated_at              = now
            db.commit()
            db.refresh(current_user)
        except Exception:
            db.rollback()
        tier = "free"
        print(f"⚠️  Expired: user {user_id} → free")
        # ── AUDIT LOG ────────────────────────────────────────────────────
        _log_subscription_event(
            db, user_id, "subscription.expired",
            f"from:{_expired_from_tier}|expired_at:{str(expires_at)[:19]}"
        )

    days_remaining = None
    if expires_at and not is_expired and active:
        days_remaining = max(0, (expires_at - now).days)

    user_sub = db.query(UserSubscription).filter(UserSubscription.user_id == user_id).first()
    has_auto_renew = bool(user_sub and user_sub.razorpay_subscription_id)

    return {
        "user_id":           user_id,
        "subscription_tier": tier,
        "is_active":         tier != "free",
        "is_expired":        is_expired,
        "expires_at":        str(expires_at) if expires_at else None,
        "days_remaining":    days_remaining,
        "has_auto_renew":    has_auto_renew,
    }


# ═════════════════════════════════════════════════════════════════════════════
# ENDPOINT 8 — SUBSCRIPTION ACTIVITY LOG  (GET)
# ═════════════════════════════════════════════════════════════════════════════

# Human-readable labels for each action stored in audit_logs
_ACTION_LABELS: dict[str, dict] = {
    "subscription.activated": {"label": "Subscribed",          "color": "green"},
    "subscription.upgraded":  {"label": "Plan Upgraded",       "color": "blue"},
    "subscription.renewed":   {"label": "Auto-Renewed",        "color": "green"},
    "subscription.cancelled": {"label": "Auto-Renewal Cancelled", "color": "amber"},
    "subscription.halted":    {"label": "Payment Halted",      "color": "red"},
    "subscription.expired":   {"label": "Plan Expired",        "color": "slate"},
    "payment.failed":         {"label": "Payment Failed",      "color": "red"},
}

@router.get("/activity/{user_id}")
def subscription_activity(
    user_id:      int,
    current_user: User    = Depends(get_current_user),
    db:           Session = Depends(get_db),
):
    """
    Returns the last 50 subscription lifecycle events for the user,
    pulled from audit_logs. Used by the frontend activity feed.
    """
    if current_user.id != user_id:
        raise HTTPException(403, "Not authorised")

    from app.models.schema_v2 import AuditLog
    logs = (
        db.query(AuditLog)
        .filter(
            AuditLog.actor_user_id == user_id,
            AuditLog.resource_type == "subscription",
        )
        .order_by(AuditLog.created_at.desc())
        .limit(50)
        .all()
    )

    result = []
    for log in logs:
        meta = _ACTION_LABELS.get(log.action, {"label": log.action, "color": "slate"})
        result.append({
            "id":          log.id,
            "action":      log.action,
            "label":       meta["label"],
            "color":       meta["color"],
            "resource_id": log.resource_id,
            "created_at":  str(log.created_at),
        })
    return result
