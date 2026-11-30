import os
import logging
import sib_api_v3_sdk
from sib_api_v3_sdk.rest import ApiException

logger = logging.getLogger(__name__)

class BrevoService:
    @staticmethod
    def get_configuration():
        """
        Initializes and returns the Brevo API configuration.
        """
        configuration = sib_api_v3_sdk.Configuration()
        configuration.api_key['api-key'] = os.environ.get("BREVO_API_KEY", "")
        return configuration

    @staticmethod
    def add_contact_to_brevo(email: str, phone_number: str = None, first_name: str = None, last_name: str = None):
        """
        Adds a new contact to Brevo.
        Uses BREVO_SYNC_LIST_ID from environment variables if set.
        Designed to be run as a background task.
        """
        configuration = BrevoService.get_configuration()
        
        if not configuration.api_key['api-key']:
            logger.warning("[Brevo] BREVO_API_KEY not found in environment, skipping contact creation.")
            return False
            
        list_id_str = os.environ.get("BREVO_SYNC_LIST_ID", "")
        
        try:
            api_instance = sib_api_v3_sdk.ContactsApi(sib_api_v3_sdk.ApiClient(configuration))
            
            # create_contact payload
            # update_enabled=True ensures we don't throw an error if they are already in Brevo
            contact_payload = {
                "email": email,
                "update_enabled": True
            }
            
            attributes = {}
            if first_name:
                attributes["FIRSTNAME"] = first_name
            if last_name:
                attributes["LASTNAME"] = last_name
            
            if phone_number:
                # Format to E.164 standard if missing the + sign
                phone_number = phone_number.strip()
                if not phone_number.startswith('+'):
                    if len(phone_number) == 10 and phone_number.isdigit():
                        phone_number = f"+91{phone_number}"
                    elif phone_number.startswith("91") and len(phone_number) == 12:
                        phone_number = f"+{phone_number}"
                    else:
                        phone_number = f"+{phone_number}"
                        
                attributes["SMS"] = phone_number
                
            if attributes:
                contact_payload["attributes"] = attributes
            # If the user has provided a List ID, assign the contact to it
            if list_id_str.isdigit():
                contact_payload["list_ids"] = [int(list_id_str)]
                
            create_contact = sib_api_v3_sdk.CreateContact(**contact_payload)
            
            api_response = api_instance.create_contact(create_contact)
            logger.info(f"[Brevo] Contact {email} successfully synced to Brevo.")
            return True
            
        except ApiException as e:
            # If Brevo rejects the phone number format or it's a duplicate, retry without the phone number
            # so that the email sync doesn't fail completely.
            error_str = str(e)
            if "Invalid phone number" in error_str or "duplicate_parameter" in error_str:
                logger.warning(f"[Brevo] Phone number rejected for {email} (invalid or duplicate). Retrying without SMS...")
                return BrevoService.add_contact_to_brevo(email, phone_number=None, first_name=first_name, last_name=last_name)
                
            logger.error(f"[Brevo] Exception when calling ContactsApi->create_contact for {email}: {e}")
            return False
        except Exception as e:
            logger.error(f"[Brevo] Unexpected error during contact sync for {email}: {e}")
            return False

    @staticmethod
    def send_demo_booking_email(booking_data: dict, admin_email: str):
        """
        Sends an email notification via Brevo Transactional Email API for new demo bookings.
        """
        configuration = BrevoService.get_configuration()
        if not configuration.api_key['api-key']:
            logger.warning("[Brevo] BREVO_API_KEY not found in environment, skipping demo email notification.")
            return False
            
        try:
            api_instance = sib_api_v3_sdk.TransactionalEmailsApi(sib_api_v3_sdk.ApiClient(configuration))
            
            sender_email = os.environ.get("BREVO_SENDER_EMAIL", "noreply@insydz.com")
            sender_name = os.environ.get("BREVO_SENDER_NAME", "Insydz")
            
            # Format HTML content
            html_content = f"""
            <html>
                <body style="font-family: Arial, sans-serif; line-height: 1.6; color: #333;">
                    <h2>New Demo Booked! 🎉</h2>
                    <p>You have a new demo booking. Here are the details:</p>
                    <ul>
                        <li><strong>Name:</strong> {booking_data.get('name')}</li>
                        <li><strong>Email:</strong> {booking_data.get('email')}</li>
                        <li><strong>Phone:</strong> {booking_data.get('phone', 'N/A')}</li>
                        <li><strong>Date:</strong> {booking_data.get('date')}</li>
                        <li><strong>Time Slot (IST):</strong> {booking_data.get('time_slot')}</li>
                        <li><strong>Context:</strong> {booking_data.get('context', 'None')}</li>
                    </ul>
                </body>
            </html>
            """
            
            send_smtp_email = sib_api_v3_sdk.SendSmtpEmail(
                to=[{"email": admin_email}],
                sender={"email": sender_email, "name": sender_name},
                subject=f"New Demo Booking: {booking_data.get('name')} - {booking_data.get('date')} at {booking_data.get('time_slot')}",
                html_content=html_content
            )
            
            api_instance.send_transac_email(send_smtp_email)
            logger.info(f"[Brevo] Demo booking email sent to {admin_email}")
            return True
            
        except Exception as e:
            logger.error(f"[Brevo] Failed to send demo booking email to {admin_email}: {e}")
            return False

    @staticmethod
    def send_subscription_lead_alert(lead_data: dict, recipient_emails: str = None) -> bool:
        """
        Sends an instant high-priority lead notification when a free-tier user visits the subscription page.
        Recipients can be configured via SUBSCRIPTION_ALERT_EMAILS or ADMIN_EMAIL in .env.
        Supports multiple comma-separated emails.
        """
        configuration = BrevoService.get_configuration()
        if not configuration.api_key.get('api-key'):
            logger.warning("[Brevo] BREVO_API_KEY not found in environment, skipping subscription lead alert.")
            return False

        try:
            api_instance = sib_api_v3_sdk.TransactionalEmailsApi(sib_api_v3_sdk.ApiClient(configuration))
            
            sender_email = os.environ.get("BREVO_SENDER_EMAIL", "noreply@insydz.com")
            sender_name = os.environ.get("BREVO_SENDER_NAME", "Insydz")
            
            name = lead_data.get("name", "Potential Customer")
            email = lead_data.get("email", "N/A")
            raw_phone = lead_data.get("phone", "N/A")
            business_name = lead_data.get("business_name", "Not specified")
            tier = lead_data.get("tier", "Free")
            time_str = lead_data.get("time", "Just now")
            page_path = lead_data.get("page_path", "/subscription")

            html_content = f"""
            <!DOCTYPE html>
            <html>
            <head>
              <meta charset="utf-8">
              <meta name="viewport" content="width=device-width, initial-scale=1.0">
            </head>
            <body style="margin: 0; padding: 0; background-color: #f1f5f9; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;">
              <table width="100%" border="0" cellspacing="0" cellpadding="0" style="background-color: #f1f5f9; padding: 30px 15px;">
                <tr>
                  <td align="center">
                    <table width="100%" style="max-width: 580px; background-color: #ffffff; border-radius: 14px; overflow: hidden; box-shadow: 0 4px 20px rgba(0,0,0,0.06); border: 1px solid #e2e8f0;">
                      
                      <!-- Header -->
                      <tr>
                        <td style="background: linear-gradient(135deg, #0f172a 0%, #1e293b 100%); padding: 26px 30px; text-align: left; border-bottom: 3px solid #3b82f6;">
                          <div style="display: inline-block; background-color: rgba(239, 68, 68, 0.18); border: 1px solid rgba(239, 68, 68, 0.4); border-radius: 20px; padding: 4px 12px; margin-bottom: 10px;">
                            <span style="color: #f87171; font-size: 11px; font-weight: 700; letter-spacing: 0.5px; text-transform: uppercase;">🔥 Hot Sales Lead</span>
                          </div>
                          <h1 style="margin: 0; color: #ffffff; font-size: 20px; font-weight: 700; line-height: 1.3;">
                            {name} is on the Subscription Page!
                          </h1>
                          <p style="margin: 6px 0 0; color: #94a3b8; font-size: 13px;">
                            A free user is actively exploring subscription plans right now.
                          </p>
                        </td>
                      </tr>

                      <!-- Quick Action & Phone Block -->
                      <tr>
                        <td style="padding: 24px 30px 16px; text-align: center; background-color: #f8fafc; border-bottom: 1px solid #e2e8f0;">
                          <p style="margin: 0 0 10px; font-size: 13px; color: #64748b; font-weight: 600;">
                            CALL IMMEDIATELY WHILE THEY ARE ON SCREEN:
                          </p>
                          <div style="display: inline-block; padding: 12px 24px; font-size: 18px; font-weight: 800; color: #15803d; background-color: #dcfce7; border: 1px solid #bbf7d0; border-radius: 8px; letter-spacing: 0.5px;">
                            📞 {raw_phone}
                          </div>
                          <div style="margin-top: 12px;">
                            <a href="mailto:{email}?subject=Subscription%20Plan%20Inquiry" style="display: inline-block; padding: 10px 18px; font-size: 13px; font-weight: 600; color: #0284c7; text-decoration: none; border: 1px solid #bae6fd; border-radius: 6px; background-color: #f0f9ff;">
                              ✉️ Email Lead: {email}
                            </a>
                          </div>
                        </td>
                      </tr>

                      <!-- Lead Information -->
                      <tr>
                        <td style="padding: 24px 30px;">
                          <h3 style="margin: 0 0 16px; font-size: 14px; font-weight: 700; color: #0f172a; text-transform: uppercase; letter-spacing: 0.5px;">
                            📋 Customer Details
                          </h3>

                          <table width="100%" border="0" cellspacing="0" cellpadding="0" style="border: 1px solid #e2e8f0; border-radius: 8px; overflow: hidden;">
                            <tr style="background-color: #f8fafc;">
                              <td style="padding: 10px 14px; font-size: 13px; font-weight: 600; color: #64748b; width: 35%; border-bottom: 1px solid #e2e8f0;">Full Name</td>
                              <td style="padding: 10px 14px; font-size: 13px; font-weight: 700; color: #0f172a; border-bottom: 1px solid #e2e8f0;">{name}</td>
                            </tr>
                            <tr>
                              <td style="padding: 10px 14px; font-size: 13px; font-weight: 600; color: #64748b; border-bottom: 1px solid #e2e8f0;">Phone Number</td>
                              <td style="padding: 10px 14px; font-size: 15px; font-weight: 800; color: #0f172a; border-bottom: 1px solid #e2e8f0;">
                                {raw_phone}
                              </td>
                            </tr>
                            <tr style="background-color: #f8fafc;">
                              <td style="padding: 10px 14px; font-size: 13px; font-weight: 600; color: #64748b; border-bottom: 1px solid #e2e8f0;">Email</td>
                              <td style="padding: 10px 14px; font-size: 13px; color: #0284c7; border-bottom: 1px solid #e2e8f0;">
                                <a href="mailto:{email}" style="color: #0284c7; text-decoration: none;">{email}</a>
                              </td>
                            </tr>
                            <tr>
                              <td style="padding: 10px 14px; font-size: 13px; font-weight: 600; color: #64748b; border-bottom: 1px solid #e2e8f0;">Business Name</td>
                              <td style="padding: 10px 14px; font-size: 13px; color: #334155; border-bottom: 1px solid #e2e8f0;">{business_name}</td>
                            </tr>
                            <tr style="background-color: #f8fafc;">
                              <td style="padding: 10px 14px; font-size: 13px; font-weight: 600; color: #64748b; border-bottom: 1px solid #e2e8f0;">Current Plan</td>
                              <td style="padding: 10px 14px; font-size: 13px; font-weight: 700; color: #f59e0b; border-bottom: 1px solid #e2e8f0;">{tier} Tier</td>
                            </tr>
                            <tr>
                              <td style="padding: 10px 14px; font-size: 13px; font-weight: 600; color: #64748b;">Visit Time</td>
                              <td style="padding: 10px 14px; font-size: 13px; color: #475569;">{time_str}</td>
                            </tr>
                          </table>

                          <div style="margin-top: 20px; padding: 12px 16px; background-color: #eff6ff; border-left: 4px solid #3b82f6; border-radius: 6px;">
                            <p style="margin: 0; font-size: 12px; color: #1e40af; line-height: 1.5;">
                              💡 <strong>Pro Tip:</strong> Reaching out within 5 minutes while the lead is actively reviewing pricing produces up to a <strong>9x higher conversion rate</strong>.
                            </p>
                          </div>
                        </td>
                      </tr>

                      <!-- Footer -->
                      <tr>
                        <td style="padding: 16px 30px; background-color: #f8fafc; border-top: 1px solid #e2e8f0; text-align: center;">
                          <p style="margin: 0; font-size: 11px; color: #94a3b8;">
                            This automated alert was triggered by User Behavior Analytics. 24-hour per-user cooldown is active.
                          </p>
                        </td>
                      </tr>

                    </table>
                  </td>
                </tr>
              </table>
            </body>
            </html>
            """

            target_emails = (
                recipient_emails
                or os.environ.get("SUBSCRIPTION_ALERT_EMAILS")
                or os.environ.get("ADMIN_EMAIL")
                or ""
            )

            # Handle single or comma-separated recipients
            recipients = []
            for addr in target_emails.split(","):
                addr = addr.strip()
                if addr:
                    recipients.append({"email": addr})

            if not recipients:
                logger.warning("[Brevo] No recipient email configured in SUBSCRIPTION_ALERT_EMAILS or ADMIN_EMAIL.")
                return False

            send_smtp_email = sib_api_v3_sdk.SendSmtpEmail(
                to=recipients,
                sender={"email": sender_email, "name": sender_name},
                subject=f"🚨 Hot Lead: {name} visited the Subscription Page! ({raw_phone})",
                html_content=html_content
            )

            api_instance.send_transac_email(send_smtp_email)
            recipient_list_str = ", ".join([r["email"] for r in recipients])
            logger.info(f"[Brevo] Subscription lead alert for {email} sent successfully to [{recipient_list_str}]")
            return True

        except Exception as e:
            logger.error(f"[Brevo] Failed to send subscription lead alert for {lead_data.get('email')}: {e}")
            return False

    @staticmethod
    def send_listing_service_alert(alert_data: dict) -> bool:
        """
        Sends an internal-only alert when a customer purchases product listings from
        their Listing Service Wallet.
        Strictly reads LISTING_SERVICE_ALERT_EMAILS from .env (no fallback to other alert vars).
        """
        configuration = BrevoService.get_configuration()
        if not configuration.api_key.get("api-key"):
            logger.warning("[Brevo] BREVO_API_KEY not configured, skipping listing service alert.")
            return False

        raw_recipients = os.environ.get("LISTING_SERVICE_ALERT_EMAILS", "")
        recipients = [{"email": addr.strip()} for addr in raw_recipients.split(",") if addr.strip()]
        if not recipients:
            logger.warning("[Brevo] LISTING_SERVICE_ALERT_EMAILS is empty; skipping listing service alert.")
            return False

        try:
            api_instance = sib_api_v3_sdk.TransactionalEmailsApi(sib_api_v3_sdk.ApiClient(configuration))
            sender_email = os.environ.get("BREVO_SENDER_EMAIL", "noreply@insydz.com")
            sender_name = os.environ.get("BREVO_SENDER_NAME", "Insydz")

            customer_name = alert_data.get("customer_name", "N/A")
            customer_email = alert_data.get("customer_email", "N/A")
            whatsapp = alert_data.get("whatsapp", "N/A")
            batch_id = alert_data.get("batch_id", "N/A")
            total_listings = alert_data.get("total_listings", 0)
            total_amount_inr = alert_data.get("total_amount_inr", 0)
            remaining_balance_inr = alert_data.get("remaining_balance_inr", 0)
            notes = alert_data.get("notes") or "None"
            items = alert_data.get("items", [])

            platform_rows = "".join(
                f"""
                <tr>
                  <td style="padding:8px 12px;border-bottom:1px solid #e2e8f0;font-weight:700;text-transform:capitalize;">{item['platform']}</td>
                  <td style="padding:8px 12px;border-bottom:1px solid #e2e8f0;text-align:center;font-weight:700;">{item['listings_bought']}</td>
                  <td style="padding:8px 12px;border-bottom:1px solid #e2e8f0;text-align:right;">&#8377;{item['rate_per_listing']}/listing</td>
                  <td style="padding:8px 12px;border-bottom:1px solid #e2e8f0;text-align:right;font-weight:700;">&#8377;{item['amount_inr']:,}</td>
                </tr>
                """
                for item in items
            )

            platforms_summary = ", ".join(
                f"{item['platform'].capitalize()} ({item['listings_bought']})" for item in items
            )

            html_content = f"""
            <!DOCTYPE html>
            <html>
            <body style="margin:0;padding:24px;background:#f8fafc;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;color:#0f172a;">
              <table width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;margin:0 auto;background:#ffffff;border-radius:12px;border:1px solid #e2e8f0;overflow:hidden;">
                <tr>
                  <td style="background:#0f172a;padding:22px 26px;color:#ffffff;">
                    <div style="font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.8px;color:#38bdf8;margin-bottom:6px;">
                      Listing Wallet Purchase Alert
                    </div>
                    <h2 style="margin:0;font-size:19px;">New Listing Order from Wallet (#{batch_id})</h2>
                    <p style="margin:6px 0 0;font-size:13px;color:#cbd5e1;">
                      {customer_name} requested {total_listings} listings ({platforms_summary})
                    </p>
                  </td>
                </tr>
                <tr>
                  <td style="padding:22px 26px;">
                    <table width="100%" cellpadding="0" cellspacing="0" style="border:1px solid #e2e8f0;border-radius:8px;margin-bottom:18px;font-size:13px;">
                      <tr style="background:#f8fafc;">
                        <td style="padding:8px 12px;font-weight:600;color:#64748b;width:38%;border-bottom:1px solid #e2e8f0;">Customer Name</td>
                        <td style="padding:8px 12px;font-weight:700;border-bottom:1px solid #e2e8f0;">{customer_name}</td>
                      </tr>
                      <tr>
                        <td style="padding:8px 12px;font-weight:600;color:#64748b;border-bottom:1px solid #e2e8f0;">Registered Email</td>
                        <td style="padding:8px 12px;border-bottom:1px solid #e2e8f0;">{customer_email}</td>
                      </tr>
                      <tr style="background:#f8fafc;">
                        <td style="padding:8px 12px;font-weight:600;color:#64748b;border-bottom:1px solid #e2e8f0;">WhatsApp / Mobile</td>
                        <td style="padding:8px 12px;font-weight:700;border-bottom:1px solid #e2e8f0;">+91 {whatsapp}</td>
                      </tr>
                      <tr>
                        <td style="padding:8px 12px;font-weight:600;color:#64748b;border-bottom:1px solid #e2e8f0;">Wallet Debited</td>
                        <td style="padding:8px 12px;font-weight:700;color:#0284c7;border-bottom:1px solid #e2e8f0;">&#8377;{total_amount_inr:,}</td>
                      </tr>
                      <tr style="background:#f8fafc;">
                        <td style="padding:8px 12px;font-weight:600;color:#64748b;border-bottom:1px solid #e2e8f0;">Remaining Wallet Balance</td>
                        <td style="padding:8px 12px;font-weight:600;border-bottom:1px solid #e2e8f0;">&#8377;{remaining_balance_inr:,}</td>
                      </tr>
                      <tr>
                        <td style="padding:8px 12px;font-weight:600;color:#64748b;">Notes</td>
                        <td style="padding:8px 12px;">{notes}</td>
                      </tr>
                    </table>

                    <h3 style="margin:0 0 10px;font-size:13px;text-transform:uppercase;letter-spacing:0.6px;color:#475569;">
                      Platform-wise Listings Requested
                    </h3>
                    <table width="100%" cellpadding="0" cellspacing="0" style="border:1px solid #e2e8f0;border-radius:8px;font-size:13px;">
                      <thead>
                        <tr style="background:#f1f5f9;color:#475569;font-size:11px;text-transform:uppercase;">
                          <th style="padding:8px 12px;text-align:left;">Platform</th>
                          <th style="padding:8px 12px;text-align:center;">Listings</th>
                          <th style="padding:8px 12px;text-align:right;">Rate</th>
                          <th style="padding:8px 12px;text-align:right;">Subtotal</th>
                        </tr>
                      </thead>
                      <tbody>
                        {platform_rows}
                      </tbody>
                    </table>
                  </td>
                </tr>
              </table>
            </body>
            </html>
            """

            send_smtp_email = sib_api_v3_sdk.SendSmtpEmail(
                to=recipients,
                sender={"email": sender_email, "name": sender_name},
                subject=f"[Listing Wallet Order] {customer_name} bought {total_listings} listings ({platforms_summary}) — ₹{total_amount_inr:,}",
                html_content=html_content,
            )
            api_instance.send_transac_email(send_smtp_email)
            logger.info("[Brevo] Listing service alert sent for batch %s to %d recipients.", batch_id, len(recipients))
            return True
        except Exception as e:
            logger.error("[Brevo] Failed to send listing service alert: %s", e)
            return False
