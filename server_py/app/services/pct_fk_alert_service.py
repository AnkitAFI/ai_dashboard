import os
import logging
from typing import List
from sqlalchemy.orm import Session
import sib_api_v3_sdk
from sib_api_v3_sdk.rest import ApiException

from app.models.pct_fk_models import (
    PctFkTrackedItem, PctFkPriceSnapshot, PctFkAlertLog, PctFkPriceHistory
)
from app.models.schema_v2 import UserProfile, UserSubscription
from app.services import pct_quota_service
from app.core.cryptography import EncryptedString

logger = logging.getLogger(__name__)

BREVO_API_KEY = os.getenv("BREVO_API_KEY", "")
BREVO_SENDER_EMAIL = os.getenv("BREVO_SENDER_EMAIL", "noreply@insydz.com")
BREVO_SENDER_NAME = os.getenv("BREVO_SENDER_NAME", "Insydz")

_crypto = EncryptedString()


def _encrypt_email(email: str) -> str:
    return _crypto.process_bind_param(email, None)


def _decrypt_email(cipher: str) -> str:
    return _crypto.process_result_value(cipher, None)


def _send_fk_email(to_emails: List[str], subject: str, html_content: str) -> bool:
    if not BREVO_API_KEY:
        logger.warning("BREVO_API_KEY is not configured; Flipkart alert email skipped.")
        return False
    if not to_emails:
        return False

    try:
        config = sib_api_v3_sdk.Configuration()
        config.api_key["api-key"] = BREVO_API_KEY
        api_client = sib_api_v3_sdk.ApiClient(config)
        api_instance = sib_api_v3_sdk.TransactionalEmailsApi(api_client)

        recipients = [{"email": email} for email in to_emails if email and "@" in email]
        if not recipients:
            return False

        send_smtp_email = sib_api_v3_sdk.SendSmtpEmail(
            to=recipients,
            sender={"name": BREVO_SENDER_NAME, "email": BREVO_SENDER_EMAIL},
            subject=subject,
            html_content=html_content,
        )
        api_instance.send_transac_email(send_smtp_email)
        logger.info(f"Flipkart price alert email dispatched to {len(recipients)} recipient(s).")
        return True
    except ApiException as e:
        logger.error(f"Brevo API exception while sending Flipkart alert email: {e}")
        return False
    except Exception as ex:
        logger.error(f"Unexpected error sending Flipkart alert email: {ex}")
        return False


def build_fk_alert_html(
    our_title: str,
    our_pid: str,
    our_price: float,
    comp_title: str,
    comp_pid: str,
    comp_price: float,
    diff_pct: float,
) -> str:
    curr_sym = "₹"
    gap_amount = max(0.0, our_price - comp_price)

    return f"""
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="utf-8">
      <style>
        body {{ font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background: #f8fafc; margin: 0; padding: 20px; }}
        .card {{ max-width: 600px; margin: 0 auto; background: #ffffff; border-radius: 14px; border: 1px solid #e2e8f0; overflow: hidden; box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.05); }}
        .header {{ background: #1e40af; color: #ffffff; padding: 24px; text-align: center; }}
        .header h1 {{ margin: 0; font-size: 20px; font-weight: 700; letter-spacing: -0.01em; }}
        .content {{ padding: 24px; color: #1e293b; font-size: 14px; line-height: 1.5; }}
        .badge {{ display: inline-block; background: #fee2e2; color: #b91c1c; font-weight: 700; padding: 6px 14px; border-radius: 9999px; font-size: 13px; margin-bottom: 16px; border: 1px solid #fecaca; }}
        .comparison-table {{ width: 100%; border-collapse: collapse; margin: 20px 0; }}
        .comparison-table th, .comparison-table td {{ padding: 12px 14px; text-align: left; border-bottom: 1px solid #e2e8f0; }}
        .comparison-table th {{ background: #f8fafc; color: #475569; font-size: 12px; text-transform: uppercase; letter-spacing: 0.05em; font-weight: 600; }}
        .our-row {{ background: #ffffff; font-weight: 500; }}
        .comp-row {{ background: #fff5f5; font-weight: 600; color: #991b1b; }}
        .tip-box {{ margin-top: 20px; padding: 14px 16px; background: #f0fdf4; border: 1px solid #bbf7d0; border-radius: 10px; font-size: 13px; color: #166534; }}
        .footer {{ background: #f8fafc; padding: 16px; text-align: center; font-size: 12px; color: #64748b; border-top: 1px solid #e2e8f0; }}
      </style>
    </head>
    <body>
      <div class="card">
        <div class="header">
          <h1>Flipkart Competitor Price Drop Alert</h1>
        </div>
        <div class="content">
          <div class="badge">Competitor is {diff_pct:.1f}% Cheaper</div>
          <p style="margin: 0 0 16px 0;">A competitor on Flipkart has lowered their price and is now priced lower than your product.</p>
          <table class="comparison-table">
            <thead>
              <tr>
                <th>Product</th>
                <th>Product Code</th>
                <th>Price</th>
              </tr>
            </thead>
            <tbody>
              <tr class="our-row">
                <td>
                  <strong>Your Product</strong><br>
                  <span style="font-size: 12px; color: #64748b;">{our_title[:60]}</span>
                </td>
                <td style="font-family: monospace; font-size: 12px;">{our_pid}</td>
                <td style="font-size: 15px; font-weight: 700;">{curr_sym}{our_price:,.2f}</td>
              </tr>
              <tr class="comp-row">
                <td>
                  <strong>Competitor Product</strong><br>
                  <span style="font-size: 12px; color: #991b1b;">{comp_title[:60]}</span>
                </td>
                <td style="font-family: monospace; font-size: 12px;">{comp_pid}</td>
                <td style="font-size: 15px; font-weight: 700; color: #dc2626;">{curr_sym}{comp_price:,.2f}</td>
              </tr>
            </tbody>
          </table>

          <div style="background: #f8fafc; padding: 12px 14px; border-radius: 8px; border: 1px solid #e2e8f0; font-size: 13px;">
            <strong>Price Gap:</strong> The competitor is <strong>{curr_sym}{gap_amount:,.2f}</strong> cheaper ({diff_pct:.1f}% lower than your price).
          </div>

          <div class="tip-box">
            <strong>Recommended Action:</strong> Review your listing on Flipkart Seller Hub. You may want to adjust your selling price or offer a promotion to stay competitive.
          </div>
        </div>
        <div class="footer">
          You received this message because price drop alerts are turned on for this product. You can update or pause your alert preferences anytime from your Insydz dashboard.
        </div>
      </div>
    </body>
    </html>
    """


async def check_and_send_alerts(
    item: PctFkTrackedItem,
    our_snap: PctFkPriceSnapshot,
    comp_snap: PctFkPriceSnapshot,
    diff_pct: float,
    db: Session,
) -> bool:
    comp_pid = comp_snap.pid

    if not item.alert_enabled:
        return False

    active_alert_pids = item.alert_competitor_pids if item.alert_competitor_pids is not None else []
    if comp_pid not in active_alert_pids:
        return False

    our_price = float(our_snap.product_price) if our_snap.product_price else 0.0
    comp_price = float(comp_snap.product_price) if comp_snap.product_price else 0.0
    if comp_price <= 0 or our_price <= 0:
        return False

    last_alert = db.query(PctFkAlertLog).filter(
        PctFkAlertLog.tracker_id == item.id,
        PctFkAlertLog.trigger_pid == comp_pid,
    ).order_by(PctFkAlertLog.sent_at.desc()).first()

    if last_alert and last_alert.their_price is not None and last_alert.our_price is not None:
        last_their = float(last_alert.their_price)
        last_our = float(last_alert.our_price)

        recovered = db.query(PctFkPriceHistory).filter(
            PctFkPriceHistory.pid == comp_pid,
            PctFkPriceHistory.recorded_at > last_alert.sent_at,
            PctFkPriceHistory.price > last_their,
        ).first()

        if not recovered and comp_price >= last_their and our_price <= last_our:
            return False

    sub = db.query(UserSubscription).filter(UserSubscription.user_id == item.user_id).first()
    tier = (sub.subscription_tier or "starter").lower() if sub else "starter"

    can_proceed, credit_source = pct_quota_service.can_fetch(item.user_id, tier, db)
    if not can_proceed:
        return False

    recipients = []
    if item.alert_emails:
        for enc in item.alert_emails:
            try:
                dec = _decrypt_email(enc)
                if dec:
                    recipients.append(dec)
            except Exception:
                recipients.append(enc)

    if not recipients:
        profile = db.query(UserProfile).filter(UserProfile.user_id == item.user_id).first()
        if profile and profile.email:
            recipients.append(profile.email)

    if not recipients:
        return False

    html = build_fk_alert_html(
        our_title=our_snap.product_title or item.our_pid,
        our_pid=item.our_pid,
        our_price=our_price,
        comp_title=comp_snap.product_title or comp_pid,
        comp_pid=comp_pid,
        comp_price=comp_price,
        diff_pct=diff_pct,
    )

    product_name = (our_snap.product_title or f"Product {item.our_pid}").strip()
    short_name = (product_name[:35] + "...") if len(product_name) > 38 else product_name
    subject = f"Flipkart Price Drop Alert: Competitor is {diff_pct:.0f}% cheaper on {short_name} (₹{comp_price:,.0f})"

    sent = _send_fk_email(recipients, subject, html)

    if sent and credit_source:
        pct_quota_service.deduct_credit(
            user_id=item.user_id,
            source=credit_source,
            db=db,
            description=f"Flipkart price drop alert sent for {item.our_pid}",
        )

    enc_recipients = [_encrypt_email(r) for r in recipients]
    log_entry = PctFkAlertLog(
        tracker_id=item.id,
        user_id=item.user_id,
        trigger_pid=comp_pid,
        our_price=our_price,
        their_price=comp_price,
        diff_pct=diff_pct,
        email_sent_to=enc_recipients,
    )
    db.add(log_entry)
    db.commit()
    return sent
