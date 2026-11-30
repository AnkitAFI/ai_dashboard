import os
import sys
import asyncio
import logging
from datetime import datetime, timezone, timedelta
import httpx

# Ensure server_py root is on sys.path
sys.path.append(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from app.db.session import SessionLocal
from app.models.schema_v2 import UserSubscription, UserAuth
from app.models.pct_fk_models import PctFkTrackedItem, PctFkPriceSnapshot
from app.services.pct_fk_price_service import (
    resolve_query_for_pid,
    resolve_item_id_for_pid,
    search_flipkart_async,
    _store_fk_snapshot_in_db,
    _mark_fk_snapshot_unavailable,
)
from app.services.pct_fk_alert_service import check_and_send_alerts
from app.services import pct_quota_service

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] [PCT_FK_WORKER]: %(message)s"
)
logger = logging.getLogger(__name__)


async def _find_fk_product_async(
    pid: str,
    query: str,
    client: httpx.AsyncClient,
    item_id: str | None = None,
):
    target = pid.strip().upper()
    target_iid = item_id.strip().upper() if item_id else None
    seen = {}
    seen_by_iid = {}
    for page in (1, 2):
        products, has_next = await search_flipkart_async(query, client, page=page, sort_by="RELEVANCE")
        for prod in products:
            p_id = str(prod.get("pid") or "").strip().upper()
            i_id = str(prod.get("itemId") or "").strip().upper()
            if p_id:
                seen[p_id] = prod
            if i_id and i_id not in seen_by_iid:
                seen_by_iid[i_id] = prod
        if target in seen:
            return seen[target], seen
        if not has_next:
            break
        await asyncio.sleep(0.15)
    if target_iid and target_iid in seen_by_iid:
        return seen_by_iid[target_iid], seen
    return None, seen


async def process_daily_sync():
    logger.info("Starting Flipkart Price Comparison Tracker daily sync...")
    db = SessionLocal()
    try:
        now = datetime.now(timezone.utc)

        # 1. Subscription guard: only active paid/trial users
        active_subscriptions = db.query(UserSubscription).filter(
            UserSubscription.subscription_tier.in_(["starter", "basic", "premium", "enterprise", "trial"])
        ).all()

        valid_user_ids = set()
        user_tiers = {}
        for sub in active_subscriptions:
            auth = db.query(UserAuth).filter(UserAuth.id == sub.user_id, UserAuth.is_active == True).first()
            if not auth:
                continue
            if not sub.subscription_expires_at or sub.subscription_expires_at > now:
                valid_user_ids.add(sub.user_id)
                user_tiers[sub.user_id] = (sub.subscription_tier or "starter").lower()

        if not valid_user_ids:
            logger.info("No active paid users for Flipkart sync. Exiting.")
            return

        # 2. Collect active Flipkart tracked items
        active_items = db.query(PctFkTrackedItem).filter(
            PctFkTrackedItem.user_id.in_(list(valid_user_ids)),
            PctFkTrackedItem.is_active == True,
        ).all()

        if not active_items:
            logger.info("No active Flipkart tracked items found. Exiting.")
            return

        # 3. Refresh stale rows (> 24h) via /product-search only (no fallback)
        cutoff = now - timedelta(hours=24)
        refreshed_rows_count = 0
        skipped_rows_count = 0

        async with httpx.AsyncClient(timeout=25.0) as client:
            for item in active_items:
                country = item.country or "IN"
                tier = user_tiers.get(item.user_id, "starter")
                row_pids = [item.our_pid] + (item.competitor_pids or [])[:5]

                stale_pids = []
                for pid in row_pids:
                    snap = db.query(PctFkPriceSnapshot).filter(
                        PctFkPriceSnapshot.pid == pid,
                        PctFkPriceSnapshot.country == country,
                        PctFkPriceSnapshot.fetched_at > cutoff,
                        PctFkPriceSnapshot.product_title.isnot(None),
                    ).first()
                    if not snap:
                        stale_pids.append(pid)

                if not stale_pids:
                    continue

                can_proceed, credit_source = pct_quota_service.can_fetch(item.user_id, tier, db)
                if not can_proceed:
                    skipped_rows_count += 1
                    continue

                try:
                    any_refreshed = False
                    seen_across_row = {}

                    for pid in stale_pids:
                        if pid in seen_across_row:
                            _store_fk_snapshot_in_db(seen_across_row[pid], None, country, db, target_pid_override=pid)
                            any_refreshed = True
                            continue

                        q = resolve_query_for_pid(pid, None, country, db)
                        if not q:
                            continue

                        iid = resolve_item_id_for_pid(pid, None, country, db)
                        matched, all_seen = await _find_fk_product_async(pid, q, client, item_id=iid)
                        seen_across_row.update(all_seen)

                        if matched:
                            _store_fk_snapshot_in_db(matched, q, country, db, target_pid_override=pid)
                            any_refreshed = True
                        else:
                            _mark_fk_snapshot_unavailable(pid, country, db)
                            any_refreshed = True

                    if any_refreshed and credit_source:
                        pct_quota_service.deduct_credit(
                            item.user_id,
                            credit_source,
                            db,
                            description=f"1 credit used for daily Flipkart refresh ({item.our_pid})",
                        )
                        refreshed_rows_count += 1

                    await asyncio.sleep(0.15)
                except Exception as ex:
                    logger.error(f"Error refreshing Flipkart tracker {item.id}: {ex}")

        logger.info(
            f"Flipkart daily sync complete: {refreshed_rows_count} refreshed, {skipped_rows_count} skipped."
        )

        # 4. Evaluate price drop alerts
        for item in active_items:
            if not item.alert_enabled:
                continue

            our_snap = db.query(PctFkPriceSnapshot).filter(
                PctFkPriceSnapshot.pid == item.our_pid,
                PctFkPriceSnapshot.country == item.country,
            ).first()

            if not our_snap or not our_snap.product_price:
                continue

            allowed_comps = set((item.competitor_pids or [])[:5])
            active_alert_pids = item.alert_competitor_pids if item.alert_competitor_pids is not None else []
            if not active_alert_pids:
                continue

            for comp_pid in active_alert_pids:
                if comp_pid not in allowed_comps:
                    continue
                comp_snap = db.query(PctFkPriceSnapshot).filter(
                    PctFkPriceSnapshot.pid == comp_pid,
                    PctFkPriceSnapshot.country == item.country,
                ).first()

                if not comp_snap or not comp_snap.product_price:
                    continue

                our_price = float(our_snap.product_price)
                comp_price = float(comp_snap.product_price)
                if comp_price < our_price:
                    diff_pct = ((our_price - comp_price) / our_price) * 100.0
                    threshold = float(item.alert_threshold or 5.0)
                    if diff_pct >= threshold:
                        await check_and_send_alerts(item, our_snap, comp_snap, diff_pct, db)

    except Exception as e:
        logger.error(f"Flipkart worker encountered an unhandled exception: {e}", exc_info=True)
    finally:
        db.close()
        logger.info("Flipkart Price Comparison Tracker daily sync finished.")


if __name__ == "__main__":
    asyncio.run(process_daily_sync())
