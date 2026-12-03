"""
Isolated SP-API-Only Product Listing & Scheduled Publisher Router.

Prefix: /api/amazon-sp-api/listings
Tier Gate: Strictly Premium, Enterprise, and Trial only (matching Restock, Reviews, Refunds).
Error Policy: Never exposes raw tracebacks, SQL/Redis/R2 errors, HTTP codes, or raw Amazon JSON.
Rate Limit Policy: Protected by per-user SPAPIRateLimit, Redis SET NX mutexes, read-through
caches, and dual-scope Redis token buckets + shared circuit breaker.
"""

import logging
import uuid
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, Request, UploadFile
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.db.session import get_db
from app.models.schema_v2 import (
    AmazonSPAPIAuditLog,
    AmazonSPAPICredential,
    AmazonSPAPIListingDraft,
    AmazonSPAPIListingSubmission,
    AmazonSPAPIListingTemplate,
    AmazonSPAPIProductTypeSchema,
    AmazonSPAPIScheduledListing,
)
from app.schemas.amazon_sp_api_listings_schema import (
    DraftUpsertRequest,
    FeesEstimateRequest,
    KeywordOptimizeRequest,
    QuickPatchItemRequest,
    RescheduleRequest,
    ScheduleListingRequest,
    SchedulePatchDirectRequest,
    TemplateCreateRequest,
    VariationBuildRequest,
    VariationScheduleRequest,
)
from app.services.profitability_service import get_user_tier, require_tier
from app.services.r2_media_service import MediaValidationError, validate_and_upload_to_r2
from app.services.rate_limiter import SPAPIRateLimit
from app.services.sp_api_listings_client import (
    MARKETPLACE_ID_IN,
    SPAPIAuthError,
    SPAPIBusyError,
    SPAPIListingsError,
    delete_listings_item,
    get_catalog_item,
    get_fees_estimate_for_asin,
    get_fees_estimate_for_sku,
    get_item_offers,
    get_listings_item,
    get_listings_restrictions,
    get_product_type_definition,
    patch_listings_item,
    put_listings_item,
    search_catalog_items,
    search_listings_items,
    search_product_types,
    submit_json_listings_feed,
)
from app.services.sp_api_listings_engine import (
    build_amazon_attributes_payload,
    build_json_patch_operations,
    build_variation_matrix_payloads,
    optimize_search_keywords,
    parse_ptd_schema_to_wizard_fields,
    summarize_fees_response,
    summarize_offers_response,
    translate_amazon_issues_list,
    translate_raw_sp_api_error_text,
)
from app.services.sp_api_listings_rate_limiter import (
    acquire_inflight_lock,
    cache_delete_prefix,
    cache_get_json,
    cache_set_json,
    check_json_listings_feed_window,
    release_inflight_lock,
)

router = APIRouter(prefix="/amazon-sp-api/listings", tags=["Amazon SP-API Listings"])
logger = logging.getLogger("SPAPIListingsRouter")


def verify_tenant_and_tier(
    selling_partner_id: str,
    current_user=Depends(get_current_user),
    db: Session = Depends(get_db),
) -> AmazonSPAPICredential:
    """Enforce Premium/Enterprise/Trial tier and Python-decrypted SP-API store ownership."""
    require_tier(current_user.id, "premium", db)
    creds = (
        db.query(AmazonSPAPICredential)
        .filter(AmazonSPAPICredential.user_id == current_user.id)
        .all()
    )
    target = next((c for c in creds if c.selling_partner_id == selling_partner_id), None)
    if not target:
        raise HTTPException(
            status_code=403,
            detail="Please connect your Amazon Seller store first.",
        )
    return target


def _handle_sp_api_error(exc: Exception, db: Session, cred: Optional[AmazonSPAPICredential] = None) -> HTTPException:
    if isinstance(exc, SPAPIAuthError):
        if exc.permanent and cred is not None:
            cred.sync_status = "FAILED"
            cred.updated_at = datetime.utcnow()
            db.commit()
        return HTTPException(status_code=401, detail=exc.safe_message)
    if isinstance(exc, SPAPIBusyError):
        return HTTPException(status_code=503, detail=exc.safe_message, headers={"Retry-After": str(exc.retry_after)})
    if isinstance(exc, SPAPIListingsError):
        if exc.status_code == 400:
            return HTTPException(status_code=400, detail=translate_raw_sp_api_error_text(exc.safe_message))
        return HTTPException(status_code=exc.status_code, detail=exc.safe_message)
    logger.error(f"Unexpected SP-API listings error: {exc}", exc_info=True)
    return HTTPException(status_code=500, detail="Something went wrong. Please try again in a moment.")


def _log_audit(
    db: Session,
    *,
    user_id: int,
    selling_partner_id: str,
    action: str,
    sku_or_asin: Optional[str],
    old_val: Optional[str],
    new_val: Optional[str],
    request: Request,
) -> None:
    ip = request.client.host if request.client else "unknown"
    db.add(
        AmazonSPAPIAuditLog(
            user_id=user_id,
            selling_partner_id=selling_partner_id,
            action=action,
            asin=(sku_or_asin or "")[:50] or None,
            old_value=(old_val or "")[:250] or None,
            new_value=(new_val or "")[:250] or None,
            ip_address=ip[:50],
        )
    )


# ── Summary KPIs (100% PostgreSQL — 0 SP-API calls on page load) ─────────────

@router.get("/{selling_partner_id}/summary", dependencies=[Depends(SPAPIRateLimit("default", tokens=1))])
def get_listings_workspace_summary(
    cred: AmazonSPAPICredential = Depends(verify_tenant_and_tier),
    current_user=Depends(get_current_user),
    db: Session = Depends(get_db),
):
    sp_id = cred.selling_partner_id
    drafts_count = (
        db.query(AmazonSPAPIListingDraft)
        .filter(
            AmazonSPAPIListingDraft.user_id == current_user.id,
            AmazonSPAPIListingDraft.selling_partner_id == sp_id,
            AmazonSPAPIListingDraft.status.in_(["DRAFT", "VALIDATED"]),
        )
        .count()
    )
    scheduled_count = (
        db.query(AmazonSPAPIScheduledListing)
        .filter(
            AmazonSPAPIScheduledListing.user_id == current_user.id,
            AmazonSPAPIScheduledListing.selling_partner_id == sp_id,
            AmazonSPAPIScheduledListing.status.in_(["PENDING", "PROCESSING", "SUBMITTED_FEED"]),
        )
        .count()
    )
    thirty_days_ago = datetime.now(timezone.utc) - timedelta(days=30)
    published_30d = (
        db.query(AmazonSPAPIListingSubmission)
        .filter(
            AmazonSPAPIListingSubmission.user_id == current_user.id,
            AmazonSPAPIListingSubmission.selling_partner_id == sp_id,
            AmazonSPAPIListingSubmission.status.in_(["ACCEPTED", "DONE"]),
            AmazonSPAPIListingSubmission.submitted_at >= thirty_days_ago,
        )
        .count()
    )
    needs_attention = (
        db.query(AmazonSPAPIScheduledListing)
        .filter(
            AmazonSPAPIScheduledListing.user_id == current_user.id,
            AmazonSPAPIScheduledListing.selling_partner_id == sp_id,
            AmazonSPAPIScheduledListing.status.in_(["FAILED", "CANCELLED_TIER_EXPIRED"]),
        )
        .count()
    )
    return {
        "drafts_count": drafts_count,
        "scheduled_count": scheduled_count,
        "published_30d": published_30d,
        "needs_attention_count": needs_attention,
    }


# ── Catalog & Schema Discovery (Cached + Rate-Limited) ───────────────────────

@router.get("/{selling_partner_id}/catalog/search", dependencies=[Depends(SPAPIRateLimit("catalog", tokens=1))])
async def search_amazon_catalog(
    q: str = Query(..., min_length=2, max_length=120),
    search_type: str = Query("KEYWORD", pattern="^(ASIN|GTIN|EAN|UPC|ISBN|KEYWORD)$"),
    cred: AmazonSPAPICredential = Depends(verify_tenant_and_tier),
    db: Session = Depends(get_db),
):
    cache_key = f"catalog_search:{MARKETPLACE_ID_IN}:{search_type}:{q.strip().lower()}"
    cached = await cache_get_json(cache_key)
    if cached is not None:
        return cached

    try:
        raw = await search_catalog_items(
            selling_partner_id=cred.selling_partner_id,
            refresh_token=cred.refresh_token,
            query=q,
            search_type=search_type,
        )
    except Exception as exc:
        raise _handle_sp_api_error(exc, db, cred)

    items = []
    for item in raw.get("items") or []:
        summaries = item.get("summaries") or [{}]
        summary = summaries[0] if summaries else {}
        ptypes = item.get("productTypes") or [{}]
        ptype = ptypes[0].get("productType") if ptypes else None
        images_blocks = item.get("images") or []
        main_img = None
        if images_blocks and images_blocks[0].get("images"):
            main_img = images_blocks[0]["images"][0].get("link")
        items.append({
            "asin": item.get("asin"),
            "title": summary.get("itemName") or "Amazon Product",
            "brand": summary.get("brand") or "",
            "product_type": ptype or "",
            "image_url": main_img,
        })

    result = {"items": items}
    await cache_set_json(cache_key, result, ttl_seconds=21600)  # 6 hours
    return result


@router.get("/{selling_partner_id}/catalog/item/{asin}", dependencies=[Depends(SPAPIRateLimit("catalog", tokens=1))])
async def get_amazon_catalog_details(
    asin: str,
    cred: AmazonSPAPICredential = Depends(verify_tenant_and_tier),
    db: Session = Depends(get_db),
):
    clean_asin = asin.strip().upper()
    cache_key = f"catalog_item:{MARKETPLACE_ID_IN}:{clean_asin}"
    cached = await cache_get_json(cache_key)
    if cached is not None:
        return cached

    try:
        raw = await get_catalog_item(
            selling_partner_id=cred.selling_partner_id,
            refresh_token=cred.refresh_token,
            asin=clean_asin,
        )
    except Exception as exc:
        raise _handle_sp_api_error(exc, db, cred)

    summaries = raw.get("summaries") or [{}]
    summary = summaries[0] if summaries else {}
    ptypes = raw.get("productTypes") or [{}]
    ptype = ptypes[0].get("productType") if ptypes else ""
    images_blocks = raw.get("images") or []
    image_url = None
    if images_blocks and images_blocks[0].get("images"):
        image_url = images_blocks[0]["images"][0].get("link")

    result = {
        "asin": raw.get("asin") or clean_asin,
        "title": summary.get("itemName") or "",
        "brand": summary.get("brand") or "",
        "manufacturer": summary.get("manufacturer") or "",
        "color": summary.get("color") or "",
        "size": summary.get("size") or "",
        "product_type": ptype,
        "image_url": image_url,
    }
    await cache_set_json(cache_key, result, ttl_seconds=21600)
    return result


@router.get("/{selling_partner_id}/restrictions/{asin}", dependencies=[Depends(SPAPIRateLimit("default", tokens=1))])
async def check_listing_restrictions(
    asin: str,
    condition: str = Query("new_new"),
    cred: AmazonSPAPICredential = Depends(verify_tenant_and_tier),
    current_user=Depends(get_current_user),
    db: Session = Depends(get_db),
):
    clean_asin = asin.strip().upper()
    cache_key = f"restrictions:{current_user.id}:{cred.selling_partner_id}:{clean_asin}:{condition}"
    cached = await cache_get_json(cache_key)
    if cached is not None:
        return cached

    try:
        raw = await get_listings_restrictions(
            selling_partner_id=cred.selling_partner_id,
            refresh_token=cred.refresh_token,
            asin=clean_asin,
            condition_type=condition,
        )
    except Exception as exc:
        raise _handle_sp_api_error(exc, db, cred)

    restrictions = raw.get("restrictions") or []
    reasons = []
    approval_required = False
    for r in restrictions:
        for reason in r.get("reasons") or []:
            code = str(reason.get("reasonCode") or "").upper()
            if code in ("APPROVAL_REQUIRED", "NOT_ELIGIBLE"):
                approval_required = code == "APPROVAL_REQUIRED"
                reasons.append(
                    "Brand or category approval is required on Amazon before listing this item."
                    if code == "APPROVAL_REQUIRED"
                    else "This product is currently not eligible to list on this seller account."
                )

    result = {
        "asin": clean_asin,
        "eligible": len(restrictions) == 0,
        "approval_required": approval_required,
        "status_label": "Currently Eligible to List" if not restrictions else ("Approval Required on Amazon" if approval_required else "Restricted"),
        "reasons": list(dict.fromkeys(reasons)),
    }
    await cache_set_json(cache_key, result, ttl_seconds=900)  # 15 minutes
    return result


@router.get("/{selling_partner_id}/product-types/search", dependencies=[Depends(SPAPIRateLimit("default", tokens=1))])
async def search_amazon_product_types(
    keywords: str = Query(..., min_length=2, max_length=80),
    cred: AmazonSPAPICredential = Depends(verify_tenant_and_tier),
    db: Session = Depends(get_db),
):
    cache_key = f"ptd_search:{MARKETPLACE_ID_IN}:{keywords.strip().lower()}"
    cached = await cache_get_json(cache_key)
    if cached is not None:
        return cached

    try:
        raw = await search_product_types(
            selling_partner_id=cred.selling_partner_id,
            refresh_token=cred.refresh_token,
            keywords=keywords,
        )
    except Exception as exc:
        raise _handle_sp_api_error(exc, db, cred)

    types_out = [
        {"name": pt.get("name"), "display_name": pt.get("displayName") or pt.get("name")}
        for pt in (raw.get("productTypes") or [])
        if pt.get("name")
    ]
    result = {"product_types": types_out[:25]}
    await cache_set_json(cache_key, result, ttl_seconds=86400)  # 24 hours
    return result


@router.get("/{selling_partner_id}/product-types/{product_type}/schema", dependencies=[Depends(SPAPIRateLimit("default", tokens=1))])
async def get_product_type_wizard_schema(
    product_type: str,
    requirements: str = Query("LISTING", pattern="^(LISTING|LISTING_OFFER_ONLY)$"),
    cred: AmazonSPAPICredential = Depends(verify_tenant_and_tier),
    db: Session = Depends(get_db),
):
    clean_pt = product_type.strip().upper()
    seven_days_ago = datetime.now(timezone.utc) - timedelta(days=7)

    # 1. Global shared DB cache across all sellers
    db_cached = (
        db.query(AmazonSPAPIProductTypeSchema)
        .filter(
            AmazonSPAPIProductTypeSchema.marketplace_id == MARKETPLACE_ID_IN,
            AmazonSPAPIProductTypeSchema.product_type == clean_pt,
            AmazonSPAPIProductTypeSchema.requirements == requirements,
            AmazonSPAPIProductTypeSchema.locale == "en_IN",
        )
        .first()
    )
    if db_cached and db_cached.fetched_at and db_cached.fetched_at.replace(tzinfo=timezone.utc) >= seven_days_ago.replace(tzinfo=timezone.utc):
        return db_cached.schema_json

    # 2. Fetch live from SP-API & parse into clean plain-English wizard fields
    try:
        raw_meta = await get_product_type_definition(
            selling_partner_id=cred.selling_partner_id,
            refresh_token=cred.refresh_token,
            product_type=clean_pt,
            requirements=requirements,
        )
    except Exception as exc:
        if db_cached:
            return db_cached.schema_json
        raise _handle_sp_api_error(exc, db, cred)

    parsed_wizard = parse_ptd_schema_to_wizard_fields(raw_meta, requirements=requirements)
    if not db_cached:
        db_cached = AmazonSPAPIProductTypeSchema(
            marketplace_id=MARKETPLACE_ID_IN,
            product_type=clean_pt,
            requirements=requirements,
            locale="en_IN",
            schema_version=parsed_wizard.get("schema_version"),
            schema_json=parsed_wizard,
            property_groups_json=raw_meta.get("propertyGroups"),
        )
        db.add(db_cached)
    else:
        db_cached.schema_version = parsed_wizard.get("schema_version")
        db_cached.schema_json = parsed_wizard
        db_cached.property_groups_json = raw_meta.get("propertyGroups")
        db_cached.fetched_at = datetime.now(timezone.utc)
    db.commit()

    return parsed_wizard


# ── Pre-Flight Intelligence: Fees, Pricing, Keywords, Images (Zero AI) ───────

@router.post("/{selling_partner_id}/fees-estimate", dependencies=[Depends(SPAPIRateLimit("default", tokens=1))])
async def estimate_amazon_fees(
    payload: FeesEstimateRequest,
    cred: AmazonSPAPICredential = Depends(verify_tenant_and_tier),
    current_user=Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if not payload.asin and not payload.sku:
        raise HTTPException(
            status_code=400,
            detail="Pick an existing product or similar reference product first to estimate Amazon fees.",
        )

    target_key = (payload.asin or payload.sku or "").strip().upper()
    kind = "asin" if payload.asin else "sku"
    price_rounded = round(float(payload.listing_price), 2)
    scope = f"{current_user.id}:{cred.selling_partner_id}" if kind == "sku" else "global"
    cache_key = f"fees:{scope}:{kind}:{target_key}:{price_rounded}:{payload.is_fba}"
    cached = await cache_get_json(cache_key)
    if cached is not None:
        return cached

    try:
        if payload.sku:
            raw = await get_fees_estimate_for_sku(
                selling_partner_id=cred.selling_partner_id,
                refresh_token=cred.refresh_token,
                sku=payload.sku.strip(),
                listing_price=payload.listing_price,
                shipping_price=payload.shipping_price,
                is_fba=payload.is_fba,
            )
        else:
            raw = await get_fees_estimate_for_asin(
                selling_partner_id=cred.selling_partner_id,
                refresh_token=cred.refresh_token,
                asin=str(payload.asin),
                listing_price=payload.listing_price,
                shipping_price=payload.shipping_price,
                is_fba=payload.is_fba,
            )
    except Exception as exc:
        raise _handle_sp_api_error(exc, db, cred)

    summary = summarize_fees_response(raw, payload.listing_price)
    await cache_set_json(cache_key, summary, ttl_seconds=600)  # 10 minutes
    return summary


@router.get("/{selling_partner_id}/pricing/{asin}", dependencies=[Depends(SPAPIRateLimit("default", tokens=1))])
async def get_asin_competitor_offers(
    asin: str,
    cred: AmazonSPAPICredential = Depends(verify_tenant_and_tier),
    db: Session = Depends(get_db),
):
    clean_asin = asin.strip().upper()
    cache_key = f"pricing_offers:{MARKETPLACE_ID_IN}:{clean_asin}"
    cached = await cache_get_json(cache_key)
    if cached is not None:
        return cached

    try:
        raw = await get_item_offers(
            selling_partner_id=cred.selling_partner_id,
            refresh_token=cred.refresh_token,
            asin=clean_asin,
        )
    except Exception as exc:
        raise _handle_sp_api_error(exc, db, cred)

    summary = summarize_offers_response(raw)
    await cache_set_json(cache_key, summary, ttl_seconds=600)  # 10 minutes
    return summary


@router.post("/{selling_partner_id}/keywords/optimize")
def optimize_keywords_endpoint(
    payload: KeywordOptimizeRequest,
    cred: AmazonSPAPICredential = Depends(verify_tenant_and_tier),
):
    """Pure deterministic UTF-8 keyword byte optimizer (0 SP-API calls, 0 AI)."""
    return optimize_search_keywords(
        title=payload.title,
        brand=payload.brand,
        bullets=payload.bullets,
        raw_keywords=payload.raw_keywords,
        max_bytes=payload.max_bytes,
    )


@router.post("/{selling_partner_id}/images/validate", dependencies=[Depends(SPAPIRateLimit("default", tokens=2))])
async def validate_and_upload_image(
    file: UploadFile = File(...),
    is_main_image: bool = Form(True),
    cred: AmazonSPAPICredential = Depends(verify_tenant_and_tier),
    current_user=Depends(get_current_user),
):
    """Pure-PIL photo check (zoom >= 1000px + white background) + Cloudflare R2 upload."""
    image_bytes = await file.read()
    try:
        return await validate_and_upload_to_r2(
            user_id=current_user.id,
            selling_partner_id=cred.selling_partner_id,
            image_bytes=image_bytes,
            is_main_image=is_main_image,
        )
    except MediaValidationError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.safe_message)


# ── Saved Brand & Company Profiles (Templates) ───────────────────────────────

@router.get("/{selling_partner_id}/templates")
def list_templates(
    cred: AmazonSPAPICredential = Depends(verify_tenant_and_tier),
    current_user=Depends(get_current_user),
    db: Session = Depends(get_db),
):
    rows = (
        db.query(AmazonSPAPIListingTemplate)
        .filter(
            AmazonSPAPIListingTemplate.user_id == current_user.id,
            AmazonSPAPIListingTemplate.selling_partner_id == cred.selling_partner_id,
        )
        .order_by(AmazonSPAPIListingTemplate.updated_at.desc())
        .all()
    )
    return {
        "templates": [
            {
                "id": r.id,
                "template_name": r.template_name,
                "product_type": r.product_type,
                "defaults": r.defaults_json or {},
                "updated_at": r.updated_at.isoformat() if r.updated_at else None,
            }
            for r in rows
        ]
    }


@router.post("/{selling_partner_id}/templates")
def upsert_template(
    payload: TemplateCreateRequest,
    request: Request,
    cred: AmazonSPAPICredential = Depends(verify_tenant_and_tier),
    current_user=Depends(get_current_user),
    db: Session = Depends(get_db),
):
    row = (
        db.query(AmazonSPAPIListingTemplate)
        .filter(
            AmazonSPAPIListingTemplate.user_id == current_user.id,
            AmazonSPAPIListingTemplate.selling_partner_id == cred.selling_partner_id,
            AmazonSPAPIListingTemplate.template_name == payload.template_name.strip(),
        )
        .first()
    )
    if not row:
        row = AmazonSPAPIListingTemplate(
            user_id=current_user.id,
            selling_partner_id=cred.selling_partner_id,
            template_name=payload.template_name.strip(),
        )
        db.add(row)
    row.product_type = payload.product_type
    row.defaults_json = payload.defaults
    _log_audit(
        db,
        user_id=current_user.id,
        selling_partner_id=cred.selling_partner_id,
        action="SAVE_LISTING_TEMPLATE",
        sku_or_asin=payload.template_name,
        old_val=None,
        new_val=payload.template_name,
        request=request,
    )
    db.commit()
    db.refresh(row)
    return {"id": row.id, "template_name": row.template_name, "defaults": row.defaults_json}


@router.delete("/{selling_partner_id}/templates/{template_id}")
def delete_template(
    template_id: int,
    cred: AmazonSPAPICredential = Depends(verify_tenant_and_tier),
    current_user=Depends(get_current_user),
    db: Session = Depends(get_db),
):
    row = (
        db.query(AmazonSPAPIListingTemplate)
        .filter(
            AmazonSPAPIListingTemplate.id == template_id,
            AmazonSPAPIListingTemplate.user_id == current_user.id,
            AmazonSPAPIListingTemplate.selling_partner_id == cred.selling_partner_id,
        )
        .first()
    )
    if not row:
        raise HTTPException(status_code=404, detail="Saved profile not found.")
    db.delete(row)
    db.commit()
    return {"status": "deleted"}


# ── Drafts, Dry-Run Validation & Variations ──────────────────────────────────

@router.get("/{selling_partner_id}/drafts")
def list_drafts(
    cred: AmazonSPAPICredential = Depends(verify_tenant_and_tier),
    current_user=Depends(get_current_user),
    db: Session = Depends(get_db),
):
    rows = (
        db.query(AmazonSPAPIListingDraft)
        .filter(
            AmazonSPAPIListingDraft.user_id == current_user.id,
            AmazonSPAPIListingDraft.selling_partner_id == cred.selling_partner_id,
        )
        .order_by(AmazonSPAPIListingDraft.updated_at.desc())
        .limit(100)
        .all()
    )
    return {
        "drafts": [
            {
                "id": d.id,
                "sku": d.sku,
                "asin": d.asin,
                "listing_mode": d.listing_mode,
                "parent_sku": d.parent_sku,
                "product_type": d.product_type,
                "status": d.status,
                "form_data": d.attributes_json or {},
                "media_urls": d.media_urls_json or [],
                "validation_issues": d.validation_issues_json or [],
                "updated_at": d.updated_at.isoformat() if d.updated_at else None,
            }
            for d in rows
        ]
    }


@router.post("/{selling_partner_id}/drafts")
def save_draft(
    payload: DraftUpsertRequest,
    request: Request,
    cred: AmazonSPAPICredential = Depends(verify_tenant_and_tier),
    current_user=Depends(get_current_user),
    db: Session = Depends(get_db),
):
    clean_sku = payload.sku.strip()
    row = (
        db.query(AmazonSPAPIListingDraft)
        .filter(
            AmazonSPAPIListingDraft.user_id == current_user.id,
            AmazonSPAPIListingDraft.selling_partner_id == cred.selling_partner_id,
            AmazonSPAPIListingDraft.sku == clean_sku,
        )
        .first()
    )
    if not row:
        row = AmazonSPAPIListingDraft(
            user_id=current_user.id,
            selling_partner_id=cred.selling_partner_id,
            marketplace_id=MARKETPLACE_ID_IN,
            sku=clean_sku,
            product_type=payload.product_type.strip().upper(),
        )
        db.add(row)

    row.asin = payload.asin.strip().upper() if payload.asin else None
    row.listing_mode = payload.listing_mode
    row.parent_sku = payload.parent_sku.strip() if payload.parent_sku else None
    row.product_type = payload.product_type.strip().upper()
    row.attributes_json = payload.form_data
    row.media_urls_json = payload.media_urls
    if row.status in ("ERROR", "VALIDATED"):
        row.status = "DRAFT"

    _log_audit(
        db,
        user_id=current_user.id,
        selling_partner_id=cred.selling_partner_id,
        action="SAVE_LISTING_DRAFT",
        sku_or_asin=clean_sku,
        old_val=None,
        new_val=row.product_type,
        request=request,
    )
    db.commit()
    db.refresh(row)
    return {"id": row.id, "sku": row.sku, "status": row.status}


@router.delete("/{selling_partner_id}/drafts/{draft_id}")
def delete_draft(
    draft_id: int,
    cred: AmazonSPAPICredential = Depends(verify_tenant_and_tier),
    current_user=Depends(get_current_user),
    db: Session = Depends(get_db),
):
    row = (
        db.query(AmazonSPAPIListingDraft)
        .filter(
            AmazonSPAPIListingDraft.id == draft_id,
            AmazonSPAPIListingDraft.user_id == current_user.id,
            AmazonSPAPIListingDraft.selling_partner_id == cred.selling_partner_id,
        )
        .first()
    )
    if not row:
        raise HTTPException(status_code=404, detail="Draft not found.")
    db.delete(row)
    db.commit()
    return {"status": "deleted"}


@router.post("/{selling_partner_id}/drafts/{draft_id}/validate", dependencies=[Depends(SPAPIRateLimit("default", tokens=1))])
async def validate_draft_against_amazon(
    draft_id: int,
    cred: AmazonSPAPICredential = Depends(verify_tenant_and_tier),
    current_user=Depends(get_current_user),
    db: Session = Depends(get_db),
):
    draft = (
        db.query(AmazonSPAPIListingDraft)
        .filter(
            AmazonSPAPIListingDraft.id == draft_id,
            AmazonSPAPIListingDraft.user_id == current_user.id,
            AmazonSPAPIListingDraft.selling_partner_id == cred.selling_partner_id,
        )
        .first()
    )
    if not draft:
        raise HTTPException(status_code=404, detail="Draft not found.")

    lock_key = f"validate:{current_user.id}:{cred.selling_partner_id}:{draft.sku}"
    if not await acquire_inflight_lock(lock_key, ttl_seconds=15):
        raise HTTPException(status_code=409, detail="Already checking this product. Please wait a few seconds.")

    try:
        attrs, requirements = build_amazon_attributes_payload(
            form_data=draft.attributes_json or {},
            media_urls=draft.media_urls_json or [],
            listing_mode=draft.listing_mode,
            asin=draft.asin,
            parent_sku=draft.parent_sku,
        )
        res = await put_listings_item(
            selling_partner_id=cred.selling_partner_id,
            refresh_token=cred.refresh_token,
            sku=draft.sku,
            product_type=draft.product_type,
            attributes=attrs,
            requirements=requirements,
            validation_preview=True,
        )
        friendly_issues = translate_amazon_issues_list(res.get("issues"))
        has_errors = any(i.get("severity") == "Needs Fix" for i in friendly_issues)

        draft.validation_issues_json = friendly_issues
        draft.last_validated_at = datetime.now(timezone.utc)
        draft.status = "ERROR" if has_errors else "VALIDATED"
        db.commit()

        return {
            "valid": not has_errors,
            "issues": friendly_issues,
            "summary": "0 Pre-Check Errors Found — Ready to Publish" if not has_errors else "Please fix the highlighted details below.",
        }
    except Exception as exc:
        raise _handle_sp_api_error(exc, db, cred)
    finally:
        await release_inflight_lock(lock_key)


@router.post("/{selling_partner_id}/variations/publish", dependencies=[Depends(SPAPIRateLimit("default", tokens=2))])
async def publish_variation_family_now(
    payload: VariationBuildRequest,
    request: Request,
    cred: AmazonSPAPICredential = Depends(verify_tenant_and_tier),
    current_user=Depends(get_current_user),
    db: Session = Depends(get_db),
):
    lock_key = f"pub_var:{current_user.id}:{cred.selling_partner_id}:{payload.parent_sku.strip()}"
    if not await acquire_inflight_lock(lock_key, ttl_seconds=20):
        raise HTTPException(status_code=409, detail="Already publishing these variants. Please wait a few seconds.")

    try:
        feed_ok, wait_s = await check_json_listings_feed_window(cred.selling_partner_id)
        if not feed_ok:
            raise HTTPException(
                status_code=429,
                detail="You have sent several bulk updates in the last few minutes. Please wait a minute before sending another.",
                headers={"Retry-After": str(wait_s)},
            )

        messages = build_variation_matrix_payloads(
            parent_sku=payload.parent_sku,
            product_type=payload.product_type.strip().upper(),
            variation_theme=payload.variation_theme,
            base_form_data=payload.base_form_data,
            media_urls=payload.media_urls,
            children=[c.model_dump() for c in payload.children],
        )
        feed_res = await submit_json_listings_feed(
            selling_partner_id=cred.selling_partner_id,
            refresh_token=cred.refresh_token,
            messages=messages,
        )
        sub = AmazonSPAPIListingSubmission(
            user_id=current_user.id,
            selling_partner_id=cred.selling_partner_id,
            marketplace_id=MARKETPLACE_ID_IN,
            submission_type="JSON_LISTINGS_FEED",
            sku=payload.parent_sku.strip(),
            feed_id=feed_res.get("feedId"),
            feed_document_id=feed_res.get("feedDocumentId"),
            status="IN_PROGRESS",
        )
        db.add(sub)
        _log_audit(
            db,
            user_id=current_user.id,
            selling_partner_id=cred.selling_partner_id,
            action="PUBLISH_VARIATION_FEED",
            sku_or_asin=payload.parent_sku,
            old_val=None,
            new_val=f"variants:{len(payload.children)}",
            request=request,
        )
        db.commit()
        db.refresh(sub)
        await cache_delete_prefix(f"live_items:{current_user.id}:{cred.selling_partner_id}:")
        return {
            "status": "IN_PROGRESS",
            "submission_id": sub.id,
            "message": "Your product and its variants were sent to Amazon. Check Publish History in a few minutes for final status.",
        }
    except HTTPException:
        raise
    except Exception as exc:
        raise _handle_sp_api_error(exc, db, cred)
    finally:
        await release_inflight_lock(lock_key)


# ── Immediate Publish & Surgical Patch ───────────────────────────────────────

@router.post("/{selling_partner_id}/drafts/{draft_id}/publish", dependencies=[Depends(SPAPIRateLimit("default", tokens=1))])
async def publish_draft_now(
    draft_id: int,
    request: Request,
    cred: AmazonSPAPICredential = Depends(verify_tenant_and_tier),
    current_user=Depends(get_current_user),
    db: Session = Depends(get_db),
):
    draft = (
        db.query(AmazonSPAPIListingDraft)
        .filter(
            AmazonSPAPIListingDraft.id == draft_id,
            AmazonSPAPIListingDraft.user_id == current_user.id,
            AmazonSPAPIListingDraft.selling_partner_id == cred.selling_partner_id,
        )
        .first()
    )
    if not draft:
        raise HTTPException(status_code=404, detail="Draft not found.")

    lock_key = f"publish:{current_user.id}:{cred.selling_partner_id}:{draft.sku}"
    if not await acquire_inflight_lock(lock_key, ttl_seconds=20):
        raise HTTPException(status_code=409, detail="Already publishing this product. Please wait a few seconds.")

    try:
        attrs, requirements = build_amazon_attributes_payload(
            form_data=draft.attributes_json or {},
            media_urls=draft.media_urls_json or [],
            listing_mode=draft.listing_mode,
            asin=draft.asin,
            parent_sku=draft.parent_sku,
        )
        res = await put_listings_item(
            selling_partner_id=cred.selling_partner_id,
            refresh_token=cred.refresh_token,
            sku=draft.sku,
            product_type=draft.product_type,
            attributes=attrs,
            requirements=requirements,
            validation_preview=False,
        )
        status_str = str(res.get("status") or "ACCEPTED").upper()
        friendly_issues = translate_amazon_issues_list(res.get("issues"))

        sub = AmazonSPAPIListingSubmission(
            user_id=current_user.id,
            selling_partner_id=cred.selling_partner_id,
            marketplace_id=MARKETPLACE_ID_IN,
            submission_type="PUT_ITEM",
            sku=draft.sku,
            amazon_submission_id=res.get("submissionId"),
            status=status_str,
            issues_json=friendly_issues,
            completed_at=datetime.now(timezone.utc),
        )
        db.add(sub)

        draft.status = "LIVE" if status_str == "ACCEPTED" else "ISSUES"
        draft.validation_issues_json = friendly_issues
        _log_audit(
            db,
            user_id=current_user.id,
            selling_partner_id=cred.selling_partner_id,
            action="PUBLISH_LISTING_NOW",
            sku_or_asin=draft.sku,
            old_val=None,
            new_val=status_str,
            request=request,
        )
        db.commit()
        db.refresh(sub)
        await cache_delete_prefix(f"live_items:{current_user.id}:{cred.selling_partner_id}:")
        await cache_delete_prefix(f"live_item:{current_user.id}:{cred.selling_partner_id}:{draft.sku}")

        return {
            "status": status_str,
            "submission_id": sub.id,
            "issues": friendly_issues,
            "message": "Submitted to Amazon!" if status_str == "ACCEPTED" else "Amazon flagged a few details to fix before it goes live.",
        }
    except Exception as exc:
        raise _handle_sp_api_error(exc, db, cred)
    finally:
        await release_inflight_lock(lock_key)


@router.patch("/{selling_partner_id}/items/{sku}", dependencies=[Depends(SPAPIRateLimit("default", tokens=1))])
async def patch_existing_item_now(
    sku: str,
    payload: QuickPatchItemRequest,
    request: Request,
    cred: AmazonSPAPICredential = Depends(verify_tenant_and_tier),
    current_user=Depends(get_current_user),
    db: Session = Depends(get_db),
):
    clean_sku = sku.strip()
    patches = build_json_patch_operations(
        price=payload.price,
        mrp=payload.mrp,
        quantity=payload.quantity,
        fulfillment_channel=payload.fulfillment_channel,
        handling_time=payload.handling_time,
        title=payload.title,
        description=payload.description,
        bullets=payload.bullets,
        generic_keyword=payload.generic_keyword,
        main_image_url=payload.main_image_url,
        extra_attributes=payload.extra_attributes,
    )
    if not patches:
        raise HTTPException(status_code=400, detail="Please change at least one detail before updating.")

    lock_key = f"patch:{current_user.id}:{cred.selling_partner_id}:{clean_sku}"
    if not await acquire_inflight_lock(lock_key, ttl_seconds=15):
        raise HTTPException(status_code=409, detail="Already updating this product. Please wait a few seconds.")

    try:
        res = await patch_listings_item(
            selling_partner_id=cred.selling_partner_id,
            refresh_token=cred.refresh_token,
            sku=clean_sku,
            product_type=payload.product_type.strip().upper(),
            patches=patches,
        )
        status_str = str(res.get("status") or "ACCEPTED").upper()
        friendly_issues = translate_amazon_issues_list(res.get("issues"))
        sub = AmazonSPAPIListingSubmission(
            user_id=current_user.id,
            selling_partner_id=cred.selling_partner_id,
            marketplace_id=MARKETPLACE_ID_IN,
            submission_type="PATCH_ITEM",
            sku=clean_sku,
            amazon_submission_id=res.get("submissionId"),
            status=status_str,
            issues_json=friendly_issues,
            completed_at=datetime.now(timezone.utc),
        )
        db.add(sub)
        _log_audit(
            db,
            user_id=current_user.id,
            selling_partner_id=cred.selling_partner_id,
            action="PATCH_LISTING",
            sku_or_asin=clean_sku,
            old_val=None,
            new_val=status_str,
            request=request,
        )
        db.commit()
        await cache_delete_prefix(f"live_items:{current_user.id}:{cred.selling_partner_id}:")
        await cache_delete_prefix(f"live_item:{current_user.id}:{cred.selling_partner_id}:{clean_sku}")

        return {
            "status": status_str,
            "issues": friendly_issues,
            "message": "Updated on Amazon!" if status_str == "ACCEPTED" else "Amazon flagged a detail to review.",
        }
    except Exception as exc:
        raise _handle_sp_api_error(exc, db, cred)
    finally:
        await release_inflight_lock(lock_key)


@router.delete("/{selling_partner_id}/items/{sku}", dependencies=[Depends(SPAPIRateLimit("default", tokens=1))])
async def delete_existing_item_now(
    sku: str,
    request: Request,
    cred: AmazonSPAPICredential = Depends(verify_tenant_and_tier),
    current_user=Depends(get_current_user),
    db: Session = Depends(get_db),
):
    clean_sku = sku.strip()
    lock_key = f"del:{current_user.id}:{cred.selling_partner_id}:{clean_sku}"
    if not await acquire_inflight_lock(lock_key, ttl_seconds=15):
        raise HTTPException(status_code=409, detail="Already removing this product. Please wait a few seconds.")

    try:
        res = await delete_listings_item(
            selling_partner_id=cred.selling_partner_id,
            refresh_token=cred.refresh_token,
            sku=clean_sku,
        )
        status_str = str(res.get("status") or "ACCEPTED").upper()
        db.add(
            AmazonSPAPIListingSubmission(
                user_id=current_user.id,
                selling_partner_id=cred.selling_partner_id,
                marketplace_id=MARKETPLACE_ID_IN,
                submission_type="DELETE_ITEM",
                sku=clean_sku,
                amazon_submission_id=res.get("submissionId"),
                status=status_str,
                completed_at=datetime.now(timezone.utc),
            )
        )
        _log_audit(
            db,
            user_id=current_user.id,
            selling_partner_id=cred.selling_partner_id,
            action="DELETE_LISTING",
            sku_or_asin=clean_sku,
            old_val=None,
            new_val=status_str,
            request=request,
        )
        db.commit()
        await cache_delete_prefix(f"live_items:{current_user.id}:{cred.selling_partner_id}:")
        await cache_delete_prefix(f"live_item:{current_user.id}:{cred.selling_partner_id}:{clean_sku}")
        return {"status": status_str, "message": "Listing removal sent to Amazon."}
    except Exception as exc:
        raise _handle_sp_api_error(exc, db, cred)
    finally:
        await release_inflight_lock(lock_key)


# ── Scheduled Publishing (Pre-Validated, Rate-Limit-Safe) ────────────────────

def _normalize_utc(dt: datetime) -> datetime:
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


@router.post("/{selling_partner_id}/drafts/{draft_id}/schedule", dependencies=[Depends(SPAPIRateLimit("default", tokens=1))])
async def schedule_draft_publish(
    draft_id: int,
    payload: ScheduleListingRequest,
    request: Request,
    cred: AmazonSPAPICredential = Depends(verify_tenant_and_tier),
    current_user=Depends(get_current_user),
    db: Session = Depends(get_db),
):
    sched_utc = _normalize_utc(payload.scheduled_at)
    if sched_utc < datetime.now(timezone.utc) + timedelta(minutes=5):
        raise HTTPException(
            status_code=400,
            detail="Please choose a scheduled time at least 5 minutes in the future.",
        )

    draft = (
        db.query(AmazonSPAPIListingDraft)
        .filter(
            AmazonSPAPIListingDraft.id == draft_id,
            AmazonSPAPIListingDraft.user_id == current_user.id,
            AmazonSPAPIListingDraft.selling_partner_id == cred.selling_partner_id,
        )
        .first()
    )
    if not draft:
        raise HTTPException(status_code=404, detail="Draft not found.")

    lock_key = f"sched:{current_user.id}:{cred.selling_partner_id}:{draft.sku}"
    if not await acquire_inflight_lock(lock_key, ttl_seconds=15):
        raise HTTPException(status_code=409, detail="Already scheduling this product. Please wait a few seconds.")

    try:
        attrs, requirements = build_amazon_attributes_payload(
            form_data=draft.attributes_json or {},
            media_urls=draft.media_urls_json or [],
            listing_mode=draft.listing_mode,
            asin=draft.asin,
            parent_sku=draft.parent_sku,
        )
        # Pre-schedule Amazon dry-run so invalid drafts are caught now, not at midnight
        if payload.action_type == "PUT_LISTING":
            val_res = await put_listings_item(
                selling_partner_id=cred.selling_partner_id,
                refresh_token=cred.refresh_token,
                sku=draft.sku,
                product_type=draft.product_type,
                attributes=attrs,
                requirements=requirements,
                validation_preview=True,
            )
            friendly_issues = translate_amazon_issues_list(val_res.get("issues"))
            if any(i.get("severity") == "Needs Fix" for i in friendly_issues):
                draft.validation_issues_json = friendly_issues
                draft.status = "ERROR"
                db.commit()
                raise HTTPException(
                    status_code=400,
                    detail=friendly_issues[0]["message"],
                )

        tier = get_user_tier(current_user.id, db)
        job = AmazonSPAPIScheduledListing(
            user_id=current_user.id,
            selling_partner_id=cred.selling_partner_id,
            marketplace_id=MARKETPLACE_ID_IN,
            draft_id=draft.id,
            sku=draft.sku,
            action_type=payload.action_type,
            product_type=draft.product_type,
            payload_json={"requirements": requirements, "attributes": attrs},
            scheduled_at=sched_utc,
            user_timezone=payload.user_timezone,
            tier_snapshot=tier,
            status="PENDING",
            idempotency_key=f"sched-{current_user.id}-{uuid.uuid4().hex}",
        )
        db.add(job)
        draft.status = "SCHEDULED"
        _log_audit(
            db,
            user_id=current_user.id,
            selling_partner_id=cred.selling_partner_id,
            action="SCHEDULE_LISTING",
            sku_or_asin=draft.sku,
            old_val=None,
            new_val=sched_utc.isoformat(),
            request=request,
        )
        db.commit()
        db.refresh(job)
        return {"id": job.id, "status": job.status, "scheduled_at": job.scheduled_at.isoformat()}
    except HTTPException:
        raise
    except Exception as exc:
        raise _handle_sp_api_error(exc, db, cred)
    finally:
        await release_inflight_lock(lock_key)


@router.post("/{selling_partner_id}/variations/schedule", dependencies=[Depends(SPAPIRateLimit("default", tokens=2))])
async def schedule_variation_family_publish(
    payload: VariationScheduleRequest,
    request: Request,
    cred: AmazonSPAPICredential = Depends(verify_tenant_and_tier),
    current_user=Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Queue parent + all variant SKUs at the same IST timestamp; the worker coalesces them into 1 JSON_LISTINGS_FEED."""
    sched_utc = _normalize_utc(payload.scheduled_at)
    if sched_utc < datetime.now(timezone.utc) + timedelta(minutes=5):
        raise HTTPException(
            status_code=400,
            detail="Please choose a scheduled time at least 5 minutes in the future.",
        )

    lock_key = f"sched_var:{current_user.id}:{cred.selling_partner_id}:{payload.parent_sku.strip()}"
    if not await acquire_inflight_lock(lock_key, ttl_seconds=15):
        raise HTTPException(status_code=409, detail="Already scheduling these variants. Please wait a few seconds.")

    try:
        messages = build_variation_matrix_payloads(
            parent_sku=payload.parent_sku,
            product_type=payload.product_type.strip().upper(),
            variation_theme=payload.variation_theme,
            base_form_data=payload.base_form_data,
            media_urls=payload.media_urls,
            children=[c.model_dump() for c in payload.children],
        )
        tier = get_user_tier(current_user.id, db)
        created_ids = []
        for msg in messages:
            job = AmazonSPAPIScheduledListing(
                user_id=current_user.id,
                selling_partner_id=cred.selling_partner_id,
                marketplace_id=MARKETPLACE_ID_IN,
                draft_id=None,
                sku=msg["sku"],
                action_type="PUT_LISTING",
                product_type=msg["productType"],
                payload_json={"requirements": msg["requirements"], "attributes": msg["attributes"]},
                scheduled_at=sched_utc,
                user_timezone=payload.user_timezone,
                tier_snapshot=tier,
                status="PENDING",
                idempotency_key=f"varsched-{current_user.id}-{uuid.uuid4().hex}",
            )
            db.add(job)
            db.flush()
            created_ids.append(job.id)

        _log_audit(
            db,
            user_id=current_user.id,
            selling_partner_id=cred.selling_partner_id,
            action="SCHEDULE_VARIATION_FAMILY",
            sku_or_asin=payload.parent_sku.strip(),
            old_val=None,
            new_val=f"{len(created_ids)} skus @ {sched_utc.isoformat()}",
            request=request,
        )
        db.commit()
        return {
            "scheduled_count": len(created_ids),
            "scheduled_at": sched_utc.isoformat(),
            "status": "PENDING",
        }
    except HTTPException:
        raise
    except Exception as exc:
        raise _handle_sp_api_error(exc, db, cred)
    finally:
        await release_inflight_lock(lock_key)


@router.post("/{selling_partner_id}/schedules/patch", dependencies=[Depends(SPAPIRateLimit("default", tokens=1))])
def schedule_live_item_patch(
    payload: SchedulePatchDirectRequest,
    request: Request,
    cred: AmazonSPAPICredential = Depends(verify_tenant_and_tier),
    current_user=Depends(get_current_user),
    db: Session = Depends(get_db),
):
    sched_utc = _normalize_utc(payload.scheduled_at)
    if sched_utc < datetime.now(timezone.utc) + timedelta(minutes=5):
        raise HTTPException(
            status_code=400,
            detail="Please choose a scheduled time at least 5 minutes in the future.",
        )

    patches = build_json_patch_operations(
        price=payload.patch_data.price,
        mrp=payload.patch_data.mrp,
        quantity=payload.patch_data.quantity,
        fulfillment_channel=payload.patch_data.fulfillment_channel,
        handling_time=payload.patch_data.handling_time,
        title=payload.patch_data.title,
        description=payload.patch_data.description,
        bullets=payload.patch_data.bullets,
        generic_keyword=payload.patch_data.generic_keyword,
        main_image_url=payload.patch_data.main_image_url,
        extra_attributes=payload.patch_data.extra_attributes,
    )
    if not patches:
        raise HTTPException(status_code=400, detail="Please enter at least one price, stock, or detail change.")

    is_price_stock = any(
        p["path"] in ("/attributes/purchasable_offer", "/attributes/fulfillment_availability", "/attributes/maximum_retail_price")
        for p in patches
    )
    action_type = "PRICE_STOCK_PATCH" if is_price_stock else "PATCH_LISTING"
    tier = get_user_tier(current_user.id, db)

    job = AmazonSPAPIScheduledListing(
        user_id=current_user.id,
        selling_partner_id=cred.selling_partner_id,
        marketplace_id=MARKETPLACE_ID_IN,
        draft_id=None,
        sku=payload.sku.strip(),
        action_type=action_type,
        product_type=payload.patch_data.product_type.strip().upper(),
        payload_json={},
        patch_operations_json=patches,
        scheduled_at=sched_utc,
        user_timezone=payload.user_timezone,
        tier_snapshot=tier,
        status="PENDING",
        idempotency_key=f"patchsched-{current_user.id}-{uuid.uuid4().hex}",
    )
    db.add(job)
    _log_audit(
        db,
        user_id=current_user.id,
        selling_partner_id=cred.selling_partner_id,
        action="SCHEDULE_LISTING",
        sku_or_asin=payload.sku,
        old_val=None,
        new_val=sched_utc.isoformat(),
        request=request,
    )
    db.commit()
    db.refresh(job)
    return {"id": job.id, "status": job.status, "scheduled_at": job.scheduled_at.isoformat()}


@router.get("/{selling_partner_id}/schedules")
def list_scheduled_listings(
    cred: AmazonSPAPICredential = Depends(verify_tenant_and_tier),
    current_user=Depends(get_current_user),
    db: Session = Depends(get_db),
):
    rows = (
        db.query(AmazonSPAPIScheduledListing)
        .filter(
            AmazonSPAPIScheduledListing.user_id == current_user.id,
            AmazonSPAPIScheduledListing.selling_partner_id == cred.selling_partner_id,
        )
        .order_by(AmazonSPAPIScheduledListing.scheduled_at.desc())
        .limit(150)
        .all()
    )
    return {
        "schedules": [
            {
                "id": r.id,
                "sku": r.sku,
                "action_type": r.action_type,
                "product_type": r.product_type,
                "scheduled_at": r.scheduled_at.isoformat() if r.scheduled_at else None,
                "user_timezone": r.user_timezone,
                "status": r.status,
                "attempts": r.attempts,
                "error_summary": r.error_summary,
                "executed_at": r.executed_at.isoformat() if r.executed_at else None,
            }
            for r in rows
        ]
    }


@router.put("/{selling_partner_id}/schedules/{schedule_id}")
def reschedule_listing(
    schedule_id: int,
    payload: RescheduleRequest,
    request: Request,
    cred: AmazonSPAPICredential = Depends(verify_tenant_and_tier),
    current_user=Depends(get_current_user),
    db: Session = Depends(get_db),
):
    sched_utc = _normalize_utc(payload.scheduled_at)
    if sched_utc < datetime.now(timezone.utc) + timedelta(minutes=5):
        raise HTTPException(status_code=400, detail="Please choose a time at least 5 minutes in the future.")

    row = (
        db.query(AmazonSPAPIScheduledListing)
        .filter(
            AmazonSPAPIScheduledListing.id == schedule_id,
            AmazonSPAPIScheduledListing.user_id == current_user.id,
            AmazonSPAPIScheduledListing.selling_partner_id == cred.selling_partner_id,
        )
        .first()
    )
    if not row:
        raise HTTPException(status_code=404, detail="Scheduled item not found.")
    if row.status != "PENDING":
        raise HTTPException(status_code=400, detail="Only waiting schedules can be changed.")

    old_t = row.scheduled_at.isoformat() if row.scheduled_at else None
    row.scheduled_at = sched_utc
    row.user_timezone = payload.user_timezone
    _log_audit(
        db,
        user_id=current_user.id,
        selling_partner_id=cred.selling_partner_id,
        action="RESCHEDULE_LISTING",
        sku_or_asin=row.sku,
        old_val=old_t,
        new_val=sched_utc.isoformat(),
        request=request,
    )
    db.commit()
    return {"id": row.id, "scheduled_at": row.scheduled_at.isoformat()}


@router.delete("/{selling_partner_id}/schedules/{schedule_id}")
def cancel_scheduled_listing(
    schedule_id: int,
    request: Request,
    cred: AmazonSPAPICredential = Depends(verify_tenant_and_tier),
    current_user=Depends(get_current_user),
    db: Session = Depends(get_db),
):
    row = (
        db.query(AmazonSPAPIScheduledListing)
        .filter(
            AmazonSPAPIScheduledListing.id == schedule_id,
            AmazonSPAPIScheduledListing.user_id == current_user.id,
            AmazonSPAPIScheduledListing.selling_partner_id == cred.selling_partner_id,
        )
        .first()
    )
    if not row:
        raise HTTPException(status_code=404, detail="Scheduled item not found.")
    if row.status != "PENDING":
        raise HTTPException(status_code=400, detail="Only waiting schedules can be cancelled.")

    row.status = "CANCELLED"
    _log_audit(
        db,
        user_id=current_user.id,
        selling_partner_id=cred.selling_partner_id,
        action="CANCEL_SCHEDULED_LISTING",
        sku_or_asin=row.sku,
        old_val="PENDING",
        new_val="CANCELLED",
        request=request,
    )
    db.commit()
    return {"status": "CANCELLED"}


# ── Live Catalog & Publish History ───────────────────────────────────────────

@router.get("/{selling_partner_id}/live-items", dependencies=[Depends(SPAPIRateLimit("default", tokens=1))])
async def list_live_catalog_items(
    q: Optional[str] = Query(None, max_length=100),
    search_by: str = Query("AUTO", pattern="^(AUTO|SKU|ASIN)$"),
    page_token: Optional[str] = Query(None, max_length=255),
    cred: AmazonSPAPICredential = Depends(verify_tenant_and_tier),
    current_user=Depends(get_current_user),
    db: Session = Depends(get_db),
):
    q_clean = (q or "").strip()
    cache_key = f"live_items:{current_user.id}:{cred.selling_partner_id}:{search_by}:{q_clean}:{page_token or 'first'}"
    cached = await cache_get_json(cache_key)
    if cached is not None:
        return cached

    try:
        identifiers = [q_clean] if q_clean else None
        if search_by in ("SKU", "ASIN"):
            ident_type = search_by
        else:
            ident_type = "ASIN" if (q_clean.upper().startswith("B0") and len(q_clean) == 10) else "SKU"
        raw = await search_listings_items(
            selling_partner_id=cred.selling_partner_id,
            refresh_token=cred.refresh_token,
            identifiers=identifiers,
            identifiers_type=ident_type,
            page_token=page_token,
            page_size=20,
        )
    except Exception as exc:
        raise _handle_sp_api_error(exc, db, cred)

    items_out = []
    for item in raw.get("items") or []:
        summaries = item.get("summaries") or [{}]
        summary = summaries[0] if summaries else {}
        offers = item.get("offers") or [{}]
        offer = offers[0] if offers else {}
        fa_list = item.get("fulfillmentAvailability") or [{}]
        fa = fa_list[0] if fa_list else {}

        raw_issues = item.get("issues") or []
        friendly_issues = translate_amazon_issues_list(raw_issues)
        statuses = summary.get("status") or []

        price_amt = ((offer.get("price") or {}).get("amount"))
        qty = fa.get("quantity")
        channel = str(fa.get("fulfillmentChannelCode") or "DEFAULT")

        if any(i.get("severity") == "Needs Fix" for i in friendly_issues):
            display_status = "Needs Fix"
        elif "BUYABLE" in statuses:
            display_status = "Live & Selling"
        elif "DISCOVERABLE" in statuses:
            display_status = "Live"
        else:
            display_status = "Hidden by Amazon"

        items_out.append({
            "sku": item.get("sku"),
            "asin": summary.get("asin") or "",
            "title": summary.get("itemName") or item.get("sku"),
            "product_type": summary.get("productType") or "",
            "display_status": display_status,
            "price": float(price_amt) if price_amt is not None else None,
            "quantity": int(qty) if qty is not None else None,
            "fulfillment": "FBA" if channel.startswith("AMAZON") else "Self-Ship",
            "issues": friendly_issues,
            "image_url": ((summary.get("mainImage") or {}).get("link")),
        })

    result = {
        "items": items_out,
        "next_page_token": ((raw.get("pagination") or {}).get("nextToken")),
    }
    await cache_set_json(cache_key, result, ttl_seconds=90)  # 90s cache prevents F5 spam
    return result


@router.get("/{selling_partner_id}/live-items/{sku}", dependencies=[Depends(SPAPIRateLimit("default", tokens=1))])
async def get_live_item_detail(
    sku: str,
    cred: AmazonSPAPICredential = Depends(verify_tenant_and_tier),
    current_user=Depends(get_current_user),
    db: Session = Depends(get_db),
):
    clean_sku = sku.strip()
    cache_key = f"live_item:{current_user.id}:{cred.selling_partner_id}:{clean_sku}"
    cached = await cache_get_json(cache_key)
    if cached is not None:
        return cached

    try:
        raw = await get_listings_item(
            selling_partner_id=cred.selling_partner_id,
            refresh_token=cred.refresh_token,
            sku=clean_sku,
        )
    except Exception as exc:
        raise _handle_sp_api_error(exc, db, cred)

    summaries = raw.get("summaries") or [{}]
    summary = summaries[0] if summaries else {}
    attrs = raw.get("attributes") or {}
    offers = raw.get("offers") or [{}]
    offer = offers[0] if offers else {}
    fa_list = raw.get("fulfillmentAvailability") or [{}]
    fa = fa_list[0] if fa_list else {}

    def _first_val(attr_key: str) -> Any:
        arr = attrs.get(attr_key)
        if isinstance(arr, list) and arr and isinstance(arr[0], dict):
            return arr[0].get("value")
        return None

    mrp_arr = attrs.get("maximum_retail_price") or attrs.get("list_price") or []
    mrp_val = mrp_arr[0].get("value") if isinstance(mrp_arr, list) and mrp_arr else None
    bullets = [
        b.get("value")
        for b in (attrs.get("bullet_point") or [])
        if isinstance(b, dict) and b.get("value")
    ]

    result = {
        "sku": raw.get("sku") or clean_sku,
        "asin": summary.get("asin") or "",
        "product_type": summary.get("productType") or "",
        "title": _first_val("item_name") or summary.get("itemName") or "",
        "description": _first_val("product_description") or "",
        "bullets": bullets,
        "generic_keyword": _first_val("generic_keyword") or "",
        "price": float((offer.get("price") or {}).get("amount")) if (offer.get("price") or {}).get("amount") is not None else None,
        "mrp": float(mrp_val) if mrp_val is not None else None,
        "quantity": fa.get("quantity"),
        "fulfillment_channel": "FBA" if str(fa.get("fulfillmentChannelCode") or "").startswith("AMAZON") else "MFN",
        "issues": translate_amazon_issues_list(raw.get("issues")),
    }
    await cache_set_json(cache_key, result, ttl_seconds=90)
    return result


@router.get("/{selling_partner_id}/submissions")
def list_submission_history(
    cred: AmazonSPAPICredential = Depends(verify_tenant_and_tier),
    current_user=Depends(get_current_user),
    db: Session = Depends(get_db),
):
    rows = (
        db.query(AmazonSPAPIListingSubmission)
        .filter(
            AmazonSPAPIListingSubmission.user_id == current_user.id,
            AmazonSPAPIListingSubmission.selling_partner_id == cred.selling_partner_id,
        )
        .order_by(AmazonSPAPIListingSubmission.submitted_at.desc())
        .limit(100)
        .all()
    )
    return {
        "submissions": [
            {
                "id": r.id,
                "submission_type": r.submission_type,
                "sku": r.sku,
                "status": r.status,
                "issues": r.issues_json or [],
                "submitted_at": r.submitted_at.isoformat() if r.submitted_at else None,
                "completed_at": r.completed_at.isoformat() if r.completed_at else None,
            }
            for r in rows
        ]
    }
