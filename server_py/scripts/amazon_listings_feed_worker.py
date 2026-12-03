"""
Amazon SP-API Async JSON_LISTINGS_FEED Result Poller Cron Worker.

Intended crontab entry (runs every 5 minutes with flock -n):
*/5 * * * * /usr/bin/flock -n /tmp/sp_api_listings_feeds.lock sh -c "cd /home/root-insydz/ai_dashboard/server_py && /home/root-insydz/ai_dashboard/venv/bin/python -m scripts.amazon_listings_feed_worker" >> /home/root-insydz/ai_dashboard/server_py/sp_api_listings_feeds.log 2>&1

Strictly polls ONLY IN_PROGRESS JSON_LISTINGS_FEED submissions (no catalog-dump sync).
Updates linked amazon_sp_api_scheduled_listings and amazon_sp_api_listing_drafts rows.
"""

import asyncio
import logging
import os
import sys
from datetime import datetime, timezone

from sqlalchemy import text

sys.path.append(os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from app.db.session import SessionLocal
from app.models.schema_v2 import (
    AmazonSPAPICredential,
    AmazonSPAPIListingDraft,
    AmazonSPAPIListingSubmission,
    AmazonSPAPIScheduledListing,
)
from app.services.sp_api_listings_client import (
    SPAPIAuthError,
    SPAPIBusyError,
    download_feed_result_document,
    get_feed_status,
)
from app.services.sp_api_listings_engine import translate_amazon_issues_list
from app.services.sp_api_listings_rate_limiter import cache_delete_prefix, is_circuit_breaker_tripped

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
)
logger = logging.getLogger("SPAPIListingsFeedWorker")


async def run_feed_poll_cycle() -> None:
    tripped, wait_s = await is_circuit_breaker_tripped()
    if tripped:
        logger.warning(f"Global SP-API circuit breaker active ({wait_s}s left). Skipping feed poll.")
        return

    db = SessionLocal()
    try:
        db.execute(text("SELECT 1"))
        pending_feeds = (
            db.query(AmazonSPAPIListingSubmission)
            .filter(
                AmazonSPAPIListingSubmission.submission_type == "JSON_LISTINGS_FEED",
                AmazonSPAPIListingSubmission.status == "IN_PROGRESS",
                AmazonSPAPIListingSubmission.feed_id.isnot(None),
            )
            .order_by(AmazonSPAPIListingSubmission.submitted_at.asc())
            .limit(50)
            .all()
        )
        if not pending_feeds:
            logger.info("No IN_PROGRESS listing feeds to poll.")
            return

        logger.info(f"Polling {len(pending_feeds)} IN_PROGRESS listing feed(s)...")

        for sub in pending_feeds:
            creds = (
                db.query(AmazonSPAPICredential)
                .filter(AmazonSPAPICredential.user_id == sub.user_id)
                .all()
            )
            cred = next((c for c in creds if c.selling_partner_id == sub.selling_partner_id), None)
            if not cred or cred.sync_status in ("FAILED", "REVOKED"):
                sub.status = "FATAL"
                sub.completed_at = datetime.now(timezone.utc)
                sub.issues_json = [{"field": "Store Connection", "severity": "Needs Fix", "message": "Store connection needs to be reconnected."}]
                db.commit()
                continue

            try:
                feed_meta = await get_feed_status(
                    selling_partner_id=sub.selling_partner_id,
                    refresh_token=cred.refresh_token,
                    feed_id=sub.feed_id,
                    lane="worker",
                )
                proc_status = str(feed_meta.get("processingStatus") or "").upper()
                if proc_status in ("IN_QUEUE", "IN_PROGRESS"):
                    continue

                if proc_status == "DONE":
                    res_doc_id = feed_meta.get("resultFeedDocumentId")
                    sub.result_document_id = res_doc_id
                    friendly_issues = []
                    if res_doc_id:
                        report_json = await download_feed_result_document(
                            selling_partner_id=sub.selling_partner_id,
                            refresh_token=cred.refresh_token,
                            result_document_id=res_doc_id,
                            lane="worker",
                        )
                        raw_issues = report_json.get("issues") or []
                        friendly_issues = translate_amazon_issues_list(raw_issues)

                    has_errors = any(i.get("severity") == "Needs Fix" for i in friendly_issues)
                    sub.status = "INVALID" if has_errors else "DONE"
                    sub.issues_json = friendly_issues
                    sub.completed_at = datetime.now(timezone.utc)

                    linked_jobs = (
                        db.query(AmazonSPAPIScheduledListing)
                        .filter(AmazonSPAPIScheduledListing.submission_id == sub.id)
                        .all()
                    )
                    for lj in linked_jobs:
                        lj.status = "FAILED" if has_errors else "PUBLISHED"
                        if has_errors and friendly_issues:
                            lj.error_summary = friendly_issues[0]["message"]
                        if lj.draft_id:
                            draft = (
                                db.query(AmazonSPAPIListingDraft)
                                .filter(
                                    AmazonSPAPIListingDraft.id == lj.draft_id,
                                    AmazonSPAPIListingDraft.user_id == sub.user_id,
                                    AmazonSPAPIListingDraft.selling_partner_id == sub.selling_partner_id,
                                )
                                .first()
                            )
                            if draft:
                                draft.status = "ISSUES" if has_errors else "LIVE"
                                draft.validation_issues_json = friendly_issues

                    db.commit()
                    await cache_delete_prefix(f"live_items:{sub.user_id}:{sub.selling_partner_id}:")
                elif proc_status in ("FATAL", "CANCELLED"):
                    sub.status = "FATAL"
                    sub.completed_at = datetime.now(timezone.utc)
                    sub.issues_json = [{"field": "Bulk Upload", "severity": "Needs Fix", "message": "Amazon could not process this bulk update. Please review your product details."}]
                    linked_jobs = (
                        db.query(AmazonSPAPIScheduledListing)
                        .filter(AmazonSPAPIScheduledListing.submission_id == sub.id)
                        .all()
                    )
                    for lj in linked_jobs:
                        lj.status = "FAILED"
                        lj.error_summary = "Amazon could not process this bulk update. Please review your product details."
                    db.commit()

            except SPAPIAuthError as exc:
                if exc.permanent:
                    cred.sync_status = "FAILED"
                    cred.updated_at = datetime.utcnow()
                sub.status = "FATAL"
                sub.completed_at = datetime.now(timezone.utc)
                sub.issues_json = [{"field": "Store Connection", "severity": "Needs Fix", "message": exc.safe_message}]
                db.commit()
            except SPAPIBusyError:
                # Leave IN_PROGRESS for the next 5-min cron tick
                continue
            except Exception as exc:
                logger.error(f"Error polling feed {sub.feed_id}: {exc}", exc_info=True)
                db.rollback()
    finally:
        db.close()


if __name__ == "__main__":
    asyncio.run(run_feed_poll_cycle())
