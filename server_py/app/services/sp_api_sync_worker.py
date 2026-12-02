import asyncio
import logging
import httpx
from datetime import datetime, timedelta
from sqlalchemy.orm import Session
from sqlalchemy import text
from app.db.session import SessionLocal
import time
from sp_api.api import Orders, Finances
from sp_api.base import SellingApiException, Marketplaces
from app.core.config import settings
from app.models.schema_v2 import (
    AmazonSPAPICredential, 
    AmazonSPAPIOrder, 
    UserSubscription
)

logger = logging.getLogger("SPAPISyncWorker")
logger.setLevel(logging.INFO)
if not logger.handlers and not logging.getLogger().handlers:
    _handler = logging.StreamHandler()
    _handler.setFormatter(logging.Formatter("%(asctime)s [%(levelname)s] %(name)s: %(message)s"))
    logger.addHandler(_handler)

# ── Amazon SP-API Strict Rate Limits ─────────────────────────────────────────
# Source: https://developer-docs.amazon.com/sp-api/docs/usage-plans-and-rate-limits
# Violating these results in 429 TooManyRequests → repeated violations = key suspension.
#
#  Orders v0   getOrders                   : 0.0167 req/s (1/60s), burst 20
#  Orders v0   getOrderItems               : 0.5 req/s    (1/2s),  burst 30 → min 2.0s between calls
#  Finances v0 listFinancialEventsForOrder : 0.5 req/s    (1/2s),  burst 30 → min 2.0s between calls
#
GET_ORDERS_MIN_INTERVAL = 60.0  # seconds between paginated getOrders calls (0.0167 req/s = 1 per 60s)
GET_ORDERS_429_BACKOFF  = 60.0  # seconds initial backoff on getOrders 429 (matches 60s token restore)
ORDER_ITEMS_DELAY       = 2.0   # seconds — getOrderItems       (0.5 req/sec = 1 per 2s)
FINANCES_DELAY          = 2.5   # seconds — listFinancialEvents (0.5 req/sec; 2.5s gives safe buffer)
ACCOUNT_DELAY           = 2.0   # seconds pause between seller accounts in a cycle
MAX_RETRIES             = 3


def _is_permanent_auth_error(exc: Exception) -> bool:
    """Return True when Amazon LWA/SP-API permanently rejects the stored refresh token."""
    error_str = str(exc).lower()
    return "invalid_grant" in error_str or "unauthorized_client" in error_str


async def execute_sp_api_with_backoff(func, *args, initial_backoff: float = 5.0, **kwargs):
    """Executes a synchronous SP-API call with exponential backoff on 429 Too Many Requests."""
    retries = 0
    backoff = initial_backoff

    while retries < MAX_RETRIES:
        try:
            return func(*args, **kwargs)
        except SellingApiException as e:
            error_str = str(e).lower()
            if "429" in error_str or "quotaexceeded" in error_str or "too many requests" in error_str:
                wait_seconds = backoff
                headers = getattr(e, "headers", None) or {}
                retry_after_raw = headers.get("Retry-After") or headers.get("retry-after")
                if retry_after_raw is not None:
                    try:
                        wait_seconds = max(wait_seconds, float(retry_after_raw))
                    except (ValueError, TypeError):
                        pass
                logger.warning(f"429 Rate Limit Hit. Backing off for {wait_seconds:.1f} seconds...")
                await asyncio.sleep(wait_seconds)
                retries += 1
                backoff *= 2 # Exponential increase
                continue
            raise

    raise Exception("Max retries exceeded on SP-API rate limits.")

async def sync_orders_for_account(db: Session, cred: AmazonSPAPICredential):
    """Delta syncs orders and fees for a specific seller account."""
    logger.info(f"Starting sync for SP-ID: {cred.selling_partner_id}")
    sync_started_at = datetime.utcnow()
    
    # Delta Pull:
    # - First sync (PENDING): pull orders created in the last 30 days (Data Hoarder protection)
    # - Subsequent syncs: pull orders updated since last sync (LastUpdatedAfter) so both
    #   brand-new orders and newly shipped orders (when Amazon posts fees) are captured.
    updated_at_naive = (
        cred.updated_at.replace(tzinfo=None)
        if cred.updated_at and cred.updated_at.tzinfo
        else cred.updated_at
    )
    
    is_initial_sync = cred.sync_status == "PENDING" or updated_at_naive is None
    if is_initial_sync:
        since_dt = sync_started_at - timedelta(days=30)
    else:
        # Amazon Orders v0 requires timestamps to be at least ~2 minutes in the past.
        since_dt = min(updated_at_naive, sync_started_at - timedelta(minutes=3))
        
    # Fetch Credentials
    credentials = dict(
        refresh_token=cred.refresh_token,
        lwa_app_id=settings.AMAZON_SP_API_LWA_CLIENT_ID,
        lwa_client_secret=settings.AMAZON_SP_API_LWA_CLIENT_SECRET,
        aws_secret_key=settings.AMAZON_SP_API_AWS_SECRET_KEY,
        aws_access_key=settings.AMAZON_SP_API_AWS_ACCESS_KEY,
        role_arn=settings.AMAZON_SP_API_ROLE_ARN,
    )

    try:
        orders_api = Orders(credentials=credentials, marketplace=Marketplaces.IN)
        finances_api = Finances(credentials=credentials, marketplace=Marketplaces.IN)
        
        next_token = None
        has_next = True
        last_get_orders_at = None
        
        # 1. Fetch Orders with Pagination (Max 100 per page)
        while has_next:
            # Enforce getOrders steady-state rate (0.0167 req/s = 1 req per 60s) across pages
            if last_get_orders_at is not None:
                elapsed = time.monotonic() - last_get_orders_at
                if elapsed < GET_ORDERS_MIN_INTERVAL:
                    await asyncio.sleep(GET_ORDERS_MIN_INTERVAL - elapsed)

            last_get_orders_at = time.monotonic()
            if next_token:
                res = await execute_sp_api_with_backoff(
                    orders_api.get_orders,
                    initial_backoff=GET_ORDERS_429_BACKOFF,
                    NextToken=next_token,
                )
            elif is_initial_sync:
                res = await execute_sp_api_with_backoff(
                    orders_api.get_orders,
                    initial_backoff=GET_ORDERS_429_BACKOFF,
                    CreatedAfter=since_dt.isoformat(),
                )
            else:
                res = await execute_sp_api_with_backoff(
                    orders_api.get_orders,
                    initial_backoff=GET_ORDERS_429_BACKOFF,
                    LastUpdatedAfter=since_dt.isoformat(),
                )
                
            orders_data = res.payload.get('Orders', [])
            next_token = res.payload.get('NextToken')
            has_next = bool(next_token)
            
            logger.info(f"Fetched {len(orders_data)} orders for SP-ID: {cred.selling_partner_id} (Has More Pages: {has_next})")
            
            for order_data in orders_data:
                amazon_order_id = order_data.get('AmazonOrderId')
                purchase_date = order_data.get('PurchaseDate')
                order_status = order_data.get('OrderStatus')
                order_total = order_data.get('OrderTotal', {})
                amount = float(order_total.get('Amount', 0.0))
                currency = order_total.get('CurrencyCode', 'INR')
                
                # Fetch Order Items for ASIN and Qty
                # getOrderItems rate: 0.5 req/sec → must wait 2.0s between calls
                await asyncio.sleep(ORDER_ITEMS_DELAY)
                items_res = await execute_sp_api_with_backoff(orders_api.get_order_items, amazon_order_id)
                items = items_res.payload.get('OrderItems', [])
                
                for item in items:
                    asin = item.get('ASIN')
                    qty = item.get('QuantityOrdered', 1)
                    
                    # UPSERT Order Data
                    upsert_order = text("""
                        INSERT INTO amazon_sp_api_orders (user_id, selling_partner_id, amazon_order_id, purchase_date, order_status, asin, quantity, item_price, currency)
                        VALUES (:user_id, :sp_id, :order_id, :p_date, :status, :asin, :qty, :price, :currency)
                        ON CONFLICT (user_id, amazon_order_id, asin) 
                        DO UPDATE SET 
                            order_status = EXCLUDED.order_status,
                            updated_at = NOW();
                    """)
                    db.execute(upsert_order, {
                        "user_id": cred.user_id, "sp_id": cred.selling_partner_id, "order_id": amazon_order_id,
                        "p_date": purchase_date, "status": order_status, "asin": asin, "qty": qty, 
                        "price": amount, "currency": currency
                    })
                
                # 2. Fetch Financial Events (Fees)
                # listFinancialEventsForOrder rate: 0.5 req/sec → must wait 2.0s between calls (using 2.5 for buffer)
                await asyncio.sleep(FINANCES_DELAY)
                fin_res = await execute_sp_api_with_backoff(finances_api.get_financial_events_for_order, amazon_order_id)
                fin_events = fin_res.payload.get('FinancialEvents', {})
                
                # Recursively extract all Amazon Fees from the complex API response
                def extract_all_fees(data):
                    extracted_total = 0.0
                    if isinstance(data, dict):
                        # SP-API stores fees under 'FeeAmount' -> 'CurrencyAmount'
                        if 'FeeAmount' in data and 'CurrencyAmount' in data['FeeAmount']:
                            extracted_total += float(data['FeeAmount']['CurrencyAmount'])
                        for value in data.values():
                            extracted_total += extract_all_fees(value)
                    elif isinstance(data, list):
                        for item in data:
                            extracted_total += extract_all_fees(item)
                    return extracted_total
                    
                total_fees = extract_all_fees(fin_events)
                
                if total_fees != 0:
                    # Clean up any existing fees for this order to prevent duplicates (since there is no unique constraint)
                    db.execute(text("DELETE FROM amazon_sp_api_financial_events WHERE amazon_order_id = :order_id"), {"order_id": amazon_order_id})
                    
                    insert_finance = text("""
                        INSERT INTO amazon_sp_api_financial_events (user_id, selling_partner_id, amazon_order_id, transaction_type, fee_type, posted_date, amount, currency)
                        VALUES (:user_id, :sp_id, :order_id, :transaction_type, :fee_type, :p_date, :amt, :currency)
                    """)
                    db.execute(insert_finance, {
                        "user_id": cred.user_id, "sp_id": cred.selling_partner_id, "order_id": amazon_order_id,
                        "transaction_type": "ShipmentEvent", "fee_type": "TotalAmazonFees", "p_date": purchase_date, "amt": total_fees, "currency": currency
                    })
                
    except SellingApiException as e:
        logger.error(f"Amazon SP-API Exception for {cred.selling_partner_id}: {e}")
        raise e
    
    # Mark as synced using sync_started_at so orders updated mid-sync aren't skipped next cycle
    cred.sync_status = "COMPLETED"
    cred.updated_at = sync_started_at
    db.commit()
    logger.info(f"Completed sync for SP-ID: {cred.selling_partner_id}")

def get_tier_sync_interval(tier: str) -> timedelta:
    """Returns the sync frequency based on subscription tier."""
    tier = tier.lower()
    if tier == "enterprise":
        return timedelta(hours=2)
    elif tier == "premium" or tier == "trial":
        return timedelta(hours=12)
    else:
        # Basic, Free, or Expired Fallback
        return timedelta(hours=24)

async def run_sync_cycle():
    """Main worker loop that queries accounts needing sync and processes them."""
    logger.info("Starting SP-API Sync Cycle...")
    db = SessionLocal()
    
    try:
        # Get all connected accounts
        credentials = db.query(AmazonSPAPICredential).all()
        
        for cred in credentials:
            if cred.sync_status in ("FAILED", "REVOKED"):
                logger.debug(f"Skipping {cred.sync_status} SP-ID {cred.selling_partner_id} until re-authorized.")
                continue

            # Check user tier
            sub = db.query(UserSubscription).filter(UserSubscription.user_id == cred.user_id).first()
            tier = sub.subscription_tier if sub else "free"
            
            sync_interval = get_tier_sync_interval(tier)
            if cred.updated_at:
                updated_at_naive = cred.updated_at.replace(tzinfo=None) if cred.updated_at.tzinfo else cred.updated_at
                time_since_last_sync = datetime.utcnow() - updated_at_naive
            else:
                time_since_last_sync = sync_interval
            
            if time_since_last_sync >= sync_interval or cred.sync_status == "PENDING":
                try:
                    await sync_orders_for_account(db, cred)
                except Exception as e:
                    logger.error(f"Failed to sync SP-ID {cred.selling_partner_id}: {e}")
                    db.rollback()  # Reset the aborted database transaction
                    if _is_permanent_auth_error(e):
                        logger.warning(
                            f"SP-ID {cred.selling_partner_id} token rejected permanently; marking FAILED until re-authorized."
                        )
                        cred.sync_status = "FAILED"
                        cred.updated_at = datetime.utcnow()
                        db.commit()
                await asyncio.sleep(ACCOUNT_DELAY)
            else:
                logger.debug(f"SP-ID {cred.selling_partner_id} is up to date (Tier: {tier})")
                
    finally:
        db.close()

if __name__ == "__main__":
    # If run standalone, execute one cycle
    asyncio.run(run_sync_cycle())
