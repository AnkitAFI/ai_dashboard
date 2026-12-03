"""
Amazon SP-API Scheduled Listing Publisher Cron Worker.

Intended crontab entry (runs every 1 minute with flock -n to prevent overlap):
* * * * * /usr/bin/flock -n /tmp/sp_api_scheduled_listings.lock sh -c "cd /home/root-insydz/ai_dashboard/server_py && /home/root-insydz/ai_dashboard/venv/bin/python -m scripts.amazon_scheduled_listings_worker" >> /home/root-insydz/ai_dashboard/server_py/sp_api_scheduled_listings.log 2>&1

Safety & Scale Guarantees:
- Checks shared Redis circuit breaker before starting
- Claims bounded batches atomically via PostgreSQL FOR UPDATE SKIP LOCKED
- Re-verifies Premium / Enterprise / Trial subscription + expiry before executing
- Coalesces 2+ due jobs for the same seller into 1 JSON_LISTINGS_FEED (respecting 4 feeds / 5 min)
- Uses asyncio.Semaphore(10) + Background QoS Lane (<= 70% app bucket, reserving 30% for UI)
- Immediately halts retries on invalid_grant (marks credential FAILED) and on 4xx validation errors
"""

import asyncio
import logging
import os
import random
import socket
import sys
from collections import defaultdict
from datetime import datetime, timedelta, timezone
from typing import Dict, List

from sqlalchemy import case, text

sys.path.append(os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from app.db.session import SessionLocal
from app.models.schema_v2 import (
    AmazonSPAPIAuditLog,
    AmazonSPAPICredential,
    AmazonSPAPIListingDraft,
    AmazonSPAPIListingSubmission,
    AmazonSPAPIScheduledListing,
    UserSubscription,
)
from app.services.sp_api_listings_client import (
    MARKETPLACE_ID_IN,
    SPAPIAuthError,
    SPAPIBusyError,
    SPAPIListingsError,
    delete_listings_item,
    patch_listings_item,
    put_listings_item,
    submit_json_listings_feed,
)
from app.services.sp_api_listings_engine import (
    translate_amazon_issues_list,
    translate_raw_sp_api_error_text,
)
from app.services.sp_api_listings_rate_limiter import (
    cache_delete_prefix,
    check_json_listings_feed_window,
    is_circuit_breaker_tripped,
)

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
)
logger = logging.getLogger("SPAPIScheduledListingsWorker")

WORKER_ID = f"{socket.gethostname()}:{os.getpid()}"
BATCH_SIZE = 100
MAX_CONCURRENT_STORES = 10
ELIGIBLE_TIERS = {"premium", "enterprise", "trial"}


def _is_user_tier_active(sub: UserSubscription | None, now_utc: datetime) -> bool:
    if not sub:
        return False
    tier = (sub.subscription_tier or "free").lower()
    if tier not in ELIGIBLE_TIERS:
        return False
    if sub.subscription_expires_at:
        exp = (
            sub.subscription_expires_at.replace(tzinfo=timezone.utc)
            if sub.subscription_expires_at.tzinfo is None
            else sub.subscription_expires_at.astimezone(timezone.utc)
        )
        if exp <= now_utc:
            return False
    return True


def _recover_stale_locks(db) -> None:
    stale_cutoff = datetime.now(timezone.utc) - timedelta(minutes=10)
    stale_rows = (
        db.query(AmazonSPAPIScheduledListing)
        .filter(
            AmazonSPAPIScheduledListing.status == "PROCESSING",
            AmazonSPAPIScheduledListing.locked_at < stale_cutoff,
        )
        .all()
    )
    for row in stale_rows:
        row.attempts += 1
        if row.attempts >= row.max_attempts:
            row.status = "FAILED"
            row.error_summary = "Timed out while publishing. Please reschedule this update."
        else:
            row.status = "PENDING"
            row.next_retry_at = datetime.now(timezone.utc) + timedelta(seconds=60)
        row.locked_by = None
        row.locked_at = None
    if stale_rows:
        db.commit()


def _claim_due_jobs(db) -> List[AmazonSPAPIScheduledListing]:
    now_utc = datetime.now(timezone.utc)
    tier_priority = case(
        (AmazonSPAPIScheduledListing.tier_snapshot == "enterprise", 1),
        (AmazonSPAPIScheduledListing.tier_snapshot == "premium", 2),
        else_=3,
    )
    due_rows = (
        db.query(AmazonSPAPIScheduledListing)
        .filter(
            AmazonSPAPIScheduledListing.status == "PENDING",
            AmazonSPAPIScheduledListing.scheduled_at <= now_utc,
            (
                (AmazonSPAPIScheduledListing.next_retry_at.is_(None))
                | (AmazonSPAPIScheduledListing.next_retry_at <= now_utc)
            ),
        )
        .order_by(tier_priority.asc(), AmazonSPAPIScheduledListing.scheduled_at.asc())
        .with_for_update(skip_locked=True)
        .limit(BATCH_SIZE)
        .all()
    )
    for row in due_rows:
        row.status = "PROCESSING"
        row.locked_by = WORKER_ID
        row.locked_at = now_utc
    if due_rows:
        db.commit()
    return due_rows


def _schedule_retry(job: AmazonSPAPIScheduledListing, delay_seconds: int, reason: str, count_attempt: bool = True) -> None:
    if count_attempt:
        job.attempts += 1
    if job.attempts >= job.max_attempts:
        job.status = "FAILED"
        job.error_summary = reason
    else:
        job.status = "PENDING"
        jitter = random.randint(2, 15)
        job.next_retry_at = datetime.now(timezone.utc) + timedelta(seconds=delay_seconds + jitter)
        job.error_summary = reason
    job.locked_by = None
    job.locked_at = None


async def _process_store_jobs(
    semaphore: asyncio.Semaphore,
    user_id: int,
    sp_id: str,
    job_ids: List[int],
) -> None:
    async with semaphore:
        db = SessionLocal()
        try:
            now_utc = datetime.now(timezone.utc)
            jobs = (
                db.query(AmazonSPAPIScheduledListing)
                .filter(AmazonSPAPIScheduledListing.id.in_(job_ids))
                .all()
            )
            if not jobs:
                return

            sub = db.query(UserSubscription).filter(UserSubscription.user_id == user_id).first()
            if not _is_user_tier_active(sub, now_utc):
                for j in jobs:
                    j.status = "CANCELLED_TIER_EXPIRED"
                    j.error_summary = "Paused because your plan expired or changed. Upgrade to Premium to schedule listings."
                    j.locked_by = None
                    j.locked_at = None
                db.commit()
                return

            creds = db.query(AmazonSPAPICredential).filter(AmazonSPAPICredential.user_id == user_id).all()
            cred = next((c for c in creds if c.selling_partner_id == sp_id), None)
            if not cred or cred.sync_status in ("FAILED", "REVOKED"):
                for j in jobs:
                    j.status = "FAILED"
                    j.error_summary = "Your Amazon store connection needs to be reconnected in Amazon Store Setup."
                    j.locked_by = None
                    j.locked_at = None
                db.commit()
                return

            feedable_jobs = [j for j in jobs if j.action_type in ("PUT_LISTING", "PATCH_LISTING", "PRICE_STOCK_PATCH")]
            single_jobs = [j for j in jobs if j.action_type == "DELETE_LISTING"]

            # Coalesce 2+ PUT/PATCH jobs for the same seller into 1 JSON_LISTINGS_FEED
            if len(feedable_jobs) >= 2:
                feed_ok, wait_s = await check_json_listings_feed_window(sp_id)
                if not feed_ok:
                    for j in feedable_jobs:
                        _schedule_retry(
                            j,
                            delay_seconds=wait_s,
                            reason="Waiting briefly for Amazon bulk upload window.",
                            count_attempt=False,
                        )
                    db.commit()
                else:
                    messages = []
                    for idx, j in enumerate(feedable_jobs, start=1):
                        if j.action_type == "PUT_LISTING":
                            p_json = j.payload_json or {}
                            messages.append({
                                "messageId": idx,
                                "sku": j.sku,
                                "operationType": "UPDATE",
                                "productType": j.product_type,
                                "requirements": p_json.get("requirements", "LISTING"),
                                "attributes": p_json.get("attributes", {}),
                            })
                        else:
                            messages.append({
                                "messageId": idx,
                                "sku": j.sku,
                                "operationType": "PATCH",
                                "productType": j.product_type,
                                "patches": j.patch_operations_json or [],
                            })
                    try:
                        feed_res = await submit_json_listings_feed(
                            selling_partner_id=sp_id,
                            refresh_token=cred.refresh_token,
                            messages=messages,
                            lane="worker",
                        )
                        sub_row = AmazonSPAPIListingSubmission(
                            user_id=user_id,
                            selling_partner_id=sp_id,
                            marketplace_id=MARKETPLACE_ID_IN,
                            submission_type="JSON_LISTINGS_FEED",
                            sku=feedable_jobs[0].sku if len(feedable_jobs) == 1 else f"{len(feedable_jobs)} SKUs",
                            feed_id=feed_res.get("feedId"),
                            feed_document_id=feed_res.get("feedDocumentId"),
                            status="IN_PROGRESS",
                        )
                        db.add(sub_row)
                        db.flush()

                        for j in feedable_jobs:
                            j.status = "SUBMITTED_FEED"
                            j.submission_id = sub_row.id
                            j.executed_at = now_utc
                            j.locked_by = None
                            j.locked_at = None
                            j.error_summary = None
                            db.add(
                                AmazonSPAPIAuditLog(
                                    user_id=user_id,
                                    selling_partner_id=sp_id,
                                    action="EXECUTE_SCHEDULED_FEED",
                                    asin=j.sku[:50],
                                    old_value="PENDING",
                                    new_value="SUBMITTED_FEED",
                                    ip_address="scheduler_worker",
                                )
                            )
                        db.commit()
                    except SPAPIAuthError as exc:
                        if exc.permanent:
                            cred.sync_status = "FAILED"
                            cred.updated_at = datetime.utcnow()
                        for j in feedable_jobs:
                            j.status = "FAILED"
                            j.error_summary = exc.safe_message
                            j.locked_by = None
                            j.locked_at = None
                        db.commit()
                    except SPAPIBusyError as exc:
                        for j in feedable_jobs:
                            _schedule_retry(j, max(exc.retry_after, 30 * (2 ** j.attempts)), exc.safe_message)
                        db.commit()
                    except SPAPIListingsError as exc:
                        msg = translate_raw_sp_api_error_text(exc.safe_message) if exc.status_code == 400 else exc.safe_message
                        for j in feedable_jobs:
                            j.status = "FAILED"
                            j.error_summary = msg
                            j.locked_by = None
                            j.locked_at = None
                        db.commit()
            else:
                single_jobs.extend(feedable_jobs)

            for j in single_jobs:
                try:
                    if j.action_type == "PUT_LISTING":
                        p_json = j.payload_json or {}
                        res = await put_listings_item(
                            selling_partner_id=sp_id,
                            refresh_token=cred.refresh_token,
                            sku=j.sku,
                            product_type=j.product_type or "",
                            attributes=p_json.get("attributes") or {},
                            requirements=p_json.get("requirements") or "LISTING",
                            lane="worker",
                        )
                        sub_type = "PUT_ITEM"
                    elif j.action_type in ("PATCH_LISTING", "PRICE_STOCK_PATCH"):
                        res = await patch_listings_item(
                            selling_partner_id=sp_id,
                            refresh_token=cred.refresh_token,
                            sku=j.sku,
                            product_type=j.product_type or "",
                            patches=j.patch_operations_json or [],
                            lane="worker",
                        )
                        sub_type = "PATCH_ITEM"
                    else:
                        res = await delete_listings_item(
                            selling_partner_id=sp_id,
                            refresh_token=cred.refresh_token,
                            sku=j.sku,
                            lane="worker",
                        )
                        sub_type = "DELETE_ITEM"

                    status_str = str(res.get("status") or "ACCEPTED").upper()
                    friendly_issues = translate_amazon_issues_list(res.get("issues"))
                    sub_row = AmazonSPAPIListingSubmission(
                        user_id=user_id,
                        selling_partner_id=sp_id,
                        marketplace_id=MARKETPLACE_ID_IN,
                        submission_type=sub_type,
                        sku=j.sku,
                        amazon_submission_id=res.get("submissionId"),
                        status=status_str,
                        issues_json=friendly_issues,
                        completed_at=datetime.now(timezone.utc),
                    )
                    db.add(sub_row)
                    db.flush()

                    j.submission_id = sub_row.id
                    j.executed_at = datetime.now(timezone.utc)
                    j.locked_by = None
                    j.locked_at = None

                    if status_str == "ACCEPTED":
                        j.status = "PUBLISHED"
                        j.error_summary = None
                        if j.draft_id:
                            draft = (
                                db.query(AmazonSPAPIListingDraft)
                                .filter(
                                    AmazonSPAPIListingDraft.id == j.draft_id,
                                    AmazonSPAPIListingDraft.user_id == user_id,
                                    AmazonSPAPIListingDraft.selling_partner_id == sp_id,
                                )
                                .first()
                            )
                            if draft:
                                draft.status = "LIVE"
                    else:
                        j.status = "FAILED"
                        j.error_summary = friendly_issues[0]["message"] if friendly_issues else "Amazon flagged a detail to review."
                        if j.draft_id:
                            draft = (
                                db.query(AmazonSPAPIListingDraft)
                                .filter(
                                    AmazonSPAPIListingDraft.id == j.draft_id,
                                    AmazonSPAPIListingDraft.user_id == user_id,
                                    AmazonSPAPIListingDraft.selling_partner_id == sp_id,
                                )
                                .first()
                            )
                            if draft:
                                draft.status = "ISSUES"
                                draft.validation_issues_json = friendly_issues

                    db.add(
                        AmazonSPAPIAuditLog(
                            user_id=user_id,
                            selling_partner_id=sp_id,
                            action="EXECUTE_SCHEDULED_LISTING",
                            asin=j.sku[:50],
                            old_value="PROCESSING",
                            new_value=j.status,
                            ip_address="scheduler_worker",
                        )
                    )
                    db.commit()
                    await cache_delete_prefix(f"live_items:{user_id}:{sp_id}:")
                    await cache_delete_prefix(f"live_item:{user_id}:{sp_id}:{j.sku}")
                except SPAPIAuthError as exc:
                    if exc.permanent:
                        cred.sync_status = "FAILED"
                        cred.updated_at = datetime.utcnow()
                    j.status = "FAILED"
                    j.error_summary = exc.safe_message
                    j.locked_by = None
                    j.locked_at = None
                    db.commit()
                    if exc.permanent:
                        break
                except SPAPIBusyError as exc:
                    _schedule_retry(j, max(exc.retry_after, 30 * (2 ** j.attempts)), exc.safe_message)
                    db.commit()
                except SPAPIListingsError as exc:
                    j.status = "FAILED"
                    j.error_summary = (
                        translate_raw_sp_api_error_text(exc.safe_message)
                        if exc.status_code == 400
                        else exc.safe_message
                    )
                    j.locked_by = None
                    j.locked_at = None
                    db.commit()
        except Exception as exc:
            logger.error(f"Unexpected error processing scheduled jobs for {sp_id}: {exc}", exc_info=True)
            db.rollback()
        finally:
            db.close()


async def run_scheduler_cycle() -> None:
    tripped, wait_s = await is_circuit_breaker_tripped()
    if tripped:
        logger.warning(f"Global SP-API circuit breaker active ({wait_s}s left). Skipping cycle.")
        return

    db = SessionLocal()
    try:
        # Fast DB health check to release flock promptly if DB is unreachable
        db.execute(text("SELECT 1"))
        _recover_stale_locks(db)
        due_jobs = _claim_due_jobs(db)
        if not due_jobs:
            logger.info("No scheduled listings due.")
            return

        grouped: Dict[tuple[int, str], List[int]] = defaultdict(list)
        for j in due_jobs:
            grouped[(j.user_id, j.selling_partner_id)].append(j.id)

        logger.info(f"Claimed {len(due_jobs)} due scheduled job(s) across {len(grouped)} store(s).")
    except Exception as exc:
        logger.error(f"Scheduler DB claim failed cleanly: {exc}")
        return
    finally:
        db.close()

    semaphore = asyncio.Semaphore(MAX_CONCURRENT_STORES)
    tasks = [
        _process_store_jobs(semaphore, uid, sp_id, j_ids)
        for (uid, sp_id), j_ids in grouped.items()
    ]
    await asyncio.gather(*tasks)


if __name__ == "__main__":
    asyncio.run(run_scheduler_cycle())
