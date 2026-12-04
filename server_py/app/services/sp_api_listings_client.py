"""
Pure Async HTTPX Amazon SP-API Client for Product Listing & Scheduled Publishing.

Uses LWA access tokens (cached 50 min in Redis) without AWS SigV4/boto3, matching the
verified production venv (httpx 0.28.1, redis 7.4.0). Enforces dual-scope rate limits,
reads x-amzn-RateLimit-Limit & Retry-After, halts immediately on invalid_grant, and
never leaks raw API/internal errors to the frontend.
"""

import asyncio
import gzip
import hashlib
import json
import logging
from typing import Any, Dict, List, Optional
from urllib.parse import quote

import httpx

from app.core.config import settings
from app.services.sp_api_listings_rate_limiter import (
    acquire_inflight_lock,
    acquire_sp_api_slot,
    cache_get_json,
    cache_set_json,
    record_429_and_maybe_trip,
    record_json_listings_feed_submission,
    release_inflight_lock,
)

logger = logging.getLogger("SPAPIListingsClient")

AMAZON_TOKEN_URL = "https://api.amazon.com/auth/o2/token"
SP_API_ENDPOINT = "https://sellingpartnerapi-eu.amazon.com"
MARKETPLACE_ID_IN = "A21TJRUUN4KGV"


class SPAPIListingsError(Exception):
    """Base error with safe user-facing message (raw detail stays in server logs)."""

    def __init__(self, safe_message: str, status_code: int = 502):
        super().__init__(safe_message)
        self.safe_message = safe_message
        self.status_code = status_code


class SPAPIBusyError(SPAPIListingsError):
    def __init__(self, retry_after: int = 30):
        super().__init__(
            "Amazon is busy right now. Please try again in a minute.",
            status_code=503,
        )
        self.retry_after = retry_after


class SPAPIAuthError(SPAPIListingsError):
    def __init__(self, permanent: bool = False):
        super().__init__(
            "Your Amazon store connection needs to be reconnected. Please visit Amazon Store Setup.",
            status_code=401,
        )
        self.permanent = permanent


def _is_permanent_lwa_error(text_body: str) -> bool:
    low = (text_body or "").lower()
    return "invalid_grant" in low or "unauthorized_client" in low


async def get_lwa_access_token(
    selling_partner_id: str,
    refresh_token: str,
    lane: str = "ui",
) -> str:
    """Return a Redis-cached LWA access token (50-min TTL) scoped to this token's user credential."""
    token_scope = hashlib.sha256(refresh_token.encode("utf-8")).hexdigest()[:12]
    cache_key = f"lwa_token:{selling_partner_id}:{token_scope}"
    cached = await cache_get_json(cache_key)
    if isinstance(cached, dict) and cached.get("access_token"):
        return str(cached["access_token"])

    lock_key = f"lwa_refresh:{selling_partner_id}:{token_scope}"
    got_lock = await acquire_inflight_lock(lock_key, ttl_seconds=10)
    if not got_lock:
        # Another worker/tab is refreshing right now — wait briefly and read cache
        for _ in range(10):
            await asyncio.sleep(0.3)
            cached = await cache_get_json(cache_key)
            if isinstance(cached, dict) and cached.get("access_token"):
                return str(cached["access_token"])

    try:
        allowed, wait_s = await acquire_sp_api_slot(
            selling_partner_id,
            "lwa_token",
            lane=lane,
            wait_for_worker=(lane == "worker"),
        )
        if not allowed:
            raise SPAPIBusyError(wait_s)

        async with httpx.AsyncClient(timeout=20.0) as client:
            resp = await client.post(
                AMAZON_TOKEN_URL,
                data={
                    "grant_type": "refresh_token",
                    "refresh_token": refresh_token,
                    "client_id": settings.AMAZON_SP_API_LWA_CLIENT_ID,
                    "client_secret": settings.AMAZON_SP_API_LWA_CLIENT_SECRET,
                },
                headers={"Content-Type": "application/x-www-form-urlencoded"},
            )

        if resp.status_code == 429:
            retry_after = float(resp.headers.get("Retry-After", "30") or 30)
            await record_429_and_maybe_trip(selling_partner_id, "lwa_token", retry_after)
            raise SPAPIBusyError(int(retry_after))

        if resp.status_code in (400, 401, 403):
            logger.error(f"LWA token exchange failed for {selling_partner_id}: {resp.status_code} {resp.text}")
            raise SPAPIAuthError(permanent=_is_permanent_lwa_error(resp.text))

        if resp.status_code >= 400:
            logger.error(f"LWA unexpected error for {selling_partner_id}: {resp.status_code} {resp.text}")
            raise SPAPIListingsError("Could not reach Amazon right now. Please try again shortly.", 502)

        payload = resp.json()
        access_token = payload.get("access_token")
        if not access_token:
            raise SPAPIAuthError(permanent=False)

        ttl = max(300, min(3000, int(payload.get("expires_in", 3600)) - 600))
        await cache_set_json(cache_key, {"access_token": access_token}, ttl_seconds=ttl)
        return access_token
    finally:
        if got_lock:
            await release_inflight_lock(lock_key)


async def _sp_api_request(
    *,
    method: str,
    path: str,
    op: str,
    selling_partner_id: str,
    refresh_token: str,
    lane: str = "ui",
    params: Optional[List[tuple[str, str]]] = None,
    json_body: Optional[Any] = None,
) -> Dict[str, Any]:
    """Rate-limited, header-monitored SP-API request helper."""
    allowed, wait_s = await acquire_sp_api_slot(
        selling_partner_id,
        op,
        lane=lane,
        wait_for_worker=(lane == "worker"),
    )
    if not allowed:
        raise SPAPIBusyError(wait_s)

    access_token = await get_lwa_access_token(selling_partner_id, refresh_token, lane=lane)
    url = f"{SP_API_ENDPOINT}{path}"
    headers = {
        "x-amz-access-token": access_token,
        "Content-Type": "application/json",
        "Accept": "application/json",
    }

    try:
        async with httpx.AsyncClient(timeout=30.0) as client:
            resp = await client.request(
                method=method,
                url=url,
                headers=headers,
                params=params,
                json=json_body,
            )
    except httpx.RequestError as exc:
        logger.error(f"SP-API network error on {op} for {selling_partner_id}: {exc}")
        raise SPAPIListingsError("Could not connect to Amazon right now. Please try again in a moment.", 502)

    rate_header = resp.headers.get("x-amzn-RateLimit-Limit")
    if rate_header:
        logger.debug(f"SP-API {op} x-amzn-RateLimit-Limit={rate_header}")

    if resp.status_code == 429:
        retry_raw = resp.headers.get("Retry-After")
        retry_s = float(retry_raw) if retry_raw and retry_raw.replace(".", "", 1).isdigit() else 30.0
        cd = await record_429_and_maybe_trip(selling_partner_id, op, retry_s)
        logger.warning(f"SP-API 429 on {op} for {selling_partner_id}, cooldown={cd}s, limit_hdr={rate_header}")
        raise SPAPIBusyError(cd)

    if resp.status_code in (401, 403):
        logger.error(f"SP-API auth error {resp.status_code} on {op} for {selling_partner_id}: {resp.text}")
        raise SPAPIAuthError(permanent=False)

    if resp.status_code >= 500:
        logger.error(f"SP-API 5xx {resp.status_code} on {op} for {selling_partner_id}: {resp.text}")
        raise SPAPIListingsError("Amazon is temporarily unavailable. Please try again shortly.", 502)

    if resp.status_code >= 400:
        logger.warning(f"SP-API 4xx {resp.status_code} on {op} for {selling_partner_id}: {resp.text}")
        # Return parsed JSON if Amazon provided structured errors so engine can translate them safely
        try:
            err_json = resp.json()
        except Exception:
            err_json = {}
        raise SPAPIListingsError(
            json.dumps(err_json) if err_json else "Amazon could not process this request. Please check your product details.",
            status_code=400,
        )

    if not resp.content:
        return {}
    return resp.json()


# ── Catalog Items API (2022-04-01) ────────────────────────────────────────────

async def search_catalog_items(
    *,
    selling_partner_id: str,
    refresh_token: str,
    query: str,
    search_type: str = "KEYWORD",
    marketplace_id: str = MARKETPLACE_ID_IN,
    lane: str = "ui",
) -> Dict[str, Any]:
    q_clean = query.strip()
    s_type = search_type.upper()
    params: List[tuple[str, str]] = [
        ("marketplaceIds", marketplace_id),
        ("includedData", "summaries,identifiers,images,productTypes,dimensions"),
        ("pageSize", "10"),
    ]
    if s_type == "ASIN":
        params.append(("identifiers", q_clean.upper()))
        params.append(("identifiersType", "ASIN"))
    elif s_type in ("GTIN", "EAN", "UPC", "ISBN"):
        params.append(("identifiers", q_clean))
        params.append(("identifiersType", s_type if s_type != "GTIN" else "EAN"))
    else:
        params.append(("keywords", q_clean))

    return await _sp_api_request(
        method="GET",
        path="/catalog/2022-04-01/items",
        op="catalog_search",
        selling_partner_id=selling_partner_id,
        refresh_token=refresh_token,
        lane=lane,
        params=params,
    )


async def get_catalog_item(
    *,
    selling_partner_id: str,
    refresh_token: str,
    asin: str,
    marketplace_id: str = MARKETPLACE_ID_IN,
    lane: str = "ui",
) -> Dict[str, Any]:
    return await _sp_api_request(
        method="GET",
        path=f"/catalog/2022-04-01/items/{quote(asin.strip().upper(), safe='')}",
        op="catalog_get",
        selling_partner_id=selling_partner_id,
        refresh_token=refresh_token,
        lane=lane,
        params=[
            ("marketplaceIds", marketplace_id),
            ("includedData", "summaries,identifiers,images,productTypes,dimensions,attributes"),
        ],
    )


# ── Product Type Definitions API (2020-09-01) ─────────────────────────────────

async def search_product_types(
    *,
    selling_partner_id: str,
    refresh_token: str,
    keywords: str,
    marketplace_id: str = MARKETPLACE_ID_IN,
    lane: str = "ui",
) -> Dict[str, Any]:
    return await _sp_api_request(
        method="GET",
        path="/definitions/2020-09-01/productTypes",
        op="ptd_search",
        selling_partner_id=selling_partner_id,
        refresh_token=refresh_token,
        lane=lane,
        params=[
            ("marketplaceIds", marketplace_id),
            ("keywords", keywords.strip()),
        ],
    )


async def get_product_type_definition(
    *,
    selling_partner_id: str,
    refresh_token: str,
    product_type: str,
    requirements: str = "LISTING",
    locale: str = "en_IN",
    marketplace_id: str = MARKETPLACE_ID_IN,
    lane: str = "ui",
) -> Dict[str, Any]:
    meta = await _sp_api_request(
        method="GET",
        path=f"/definitions/2020-09-01/productTypes/{quote(product_type.strip().upper(), safe='')}",
        op="ptd_get",
        selling_partner_id=selling_partner_id,
        refresh_token=refresh_token,
        lane=lane,
        params=[
            ("marketplaceIds", marketplace_id),
            ("requirements", requirements),
            ("requirementsEnforced", "ENFORCED"),
            ("locale", locale),
        ],
    )
    schema_url = (meta.get("schema") or {}).get("link", {}).get("resource")
    if schema_url:
        async with httpx.AsyncClient(timeout=30.0) as client:
            s_resp = await client.get(schema_url)
            s_resp.raise_for_status()
            meta["_resolved_schema"] = s_resp.json()
    return meta


# ── Listings Restrictions API (2021-08-01) ────────────────────────────────────

async def get_listings_restrictions(
    *,
    selling_partner_id: str,
    refresh_token: str,
    asin: str,
    condition_type: str = "new_new",
    marketplace_id: str = MARKETPLACE_ID_IN,
    lane: str = "ui",
) -> Dict[str, Any]:
    return await _sp_api_request(
        method="GET",
        path="/listings/2021-08-01/restrictions",
        op="restrictions",
        selling_partner_id=selling_partner_id,
        refresh_token=refresh_token,
        lane=lane,
        params=[
            ("asin", asin.strip().upper()),
            ("conditionType", condition_type),
            ("sellerId", selling_partner_id),
            ("marketplaceIds", marketplace_id),
            ("reasonLocale", "en_IN"),
        ],
    )


# ── Listings Items API (2021-08-01) ───────────────────────────────────────────

async def search_listings_items(
    *,
    selling_partner_id: str,
    refresh_token: str,
    identifiers: Optional[List[str]] = None,
    identifiers_type: str = "SKU",
    page_token: Optional[str] = None,
    page_size: int = 20,
    marketplace_id: str = MARKETPLACE_ID_IN,
    lane: str = "ui",
) -> Dict[str, Any]:
    params: List[tuple[str, str]] = [
        ("marketplaceIds", marketplace_id),
        ("includedData", "summaries,issues,offers,fulfillmentAvailability"),
        ("pageSize", str(min(20, max(1, page_size)))),
    ]
    if identifiers:
        for ident in identifiers[:20]:
            params.append(("identifiers", ident))
        params.append(("identifiersType", identifiers_type))
    if page_token:
        params.append(("pageToken", page_token))

    return await _sp_api_request(
        method="GET",
        path=f"/listings/2021-08-01/items/{quote(selling_partner_id, safe='')}",
        op="listings_search",
        selling_partner_id=selling_partner_id,
        refresh_token=refresh_token,
        lane=lane,
        params=params,
    )


async def get_listings_item(
    *,
    selling_partner_id: str,
    refresh_token: str,
    sku: str,
    marketplace_id: str = MARKETPLACE_ID_IN,
    lane: str = "ui",
) -> Dict[str, Any]:
    return await _sp_api_request(
        method="GET",
        path=f"/listings/2021-08-01/items/{quote(selling_partner_id, safe='')}/{quote(sku, safe='')}",
        op="listings_get",
        selling_partner_id=selling_partner_id,
        refresh_token=refresh_token,
        lane=lane,
        params=[
            ("marketplaceIds", marketplace_id),
            ("includedData", "summaries,attributes,issues,offers,fulfillmentAvailability"),
            ("issueLocale", "en_IN"),
        ],
    )


async def put_listings_item(
    *,
    selling_partner_id: str,
    refresh_token: str,
    sku: str,
    product_type: str,
    attributes: Dict[str, Any],
    requirements: str = "LISTING",
    validation_preview: bool = False,
    marketplace_id: str = MARKETPLACE_ID_IN,
    lane: str = "ui",
) -> Dict[str, Any]:
    params: List[tuple[str, str]] = [
        ("marketplaceIds", marketplace_id),
        ("issueLocale", "en_IN"),
    ]
    if validation_preview:
        params.append(("mode", "VALIDATION_PREVIEW"))

    body = {
        "productType": product_type,
        "requirements": requirements,
        "attributes": attributes,
    }
    return await _sp_api_request(
        method="PUT",
        path=f"/listings/2021-08-01/items/{quote(selling_partner_id, safe='')}/{quote(sku, safe='')}",
        op="listings_put",
        selling_partner_id=selling_partner_id,
        refresh_token=refresh_token,
        lane=lane,
        params=params,
        json_body=body,
    )


async def patch_listings_item(
    *,
    selling_partner_id: str,
    refresh_token: str,
    sku: str,
    product_type: str,
    patches: List[Dict[str, Any]],
    validation_preview: bool = False,
    marketplace_id: str = MARKETPLACE_ID_IN,
    lane: str = "ui",
) -> Dict[str, Any]:
    params: List[tuple[str, str]] = [
        ("marketplaceIds", marketplace_id),
        ("issueLocale", "en_IN"),
    ]
    if validation_preview:
        params.append(("mode", "VALIDATION_PREVIEW"))

    return await _sp_api_request(
        method="PATCH",
        path=f"/listings/2021-08-01/items/{quote(selling_partner_id, safe='')}/{quote(sku, safe='')}",
        op="listings_patch",
        selling_partner_id=selling_partner_id,
        refresh_token=refresh_token,
        lane=lane,
        params=params,
        json_body={"productType": product_type, "patches": patches},
    )


async def delete_listings_item(
    *,
    selling_partner_id: str,
    refresh_token: str,
    sku: str,
    marketplace_id: str = MARKETPLACE_ID_IN,
    lane: str = "ui",
) -> Dict[str, Any]:
    return await _sp_api_request(
        method="DELETE",
        path=f"/listings/2021-08-01/items/{quote(selling_partner_id, safe='')}/{quote(sku, safe='')}",
        op="listings_delete",
        selling_partner_id=selling_partner_id,
        refresh_token=refresh_token,
        lane=lane,
        params=[("marketplaceIds", marketplace_id), ("issueLocale", "en_IN")],
    )


# ── Feeds API (2021-06-30 — JSON_LISTINGS_FEED) ───────────────────────────────

async def submit_json_listings_feed(
    *,
    selling_partner_id: str,
    refresh_token: str,
    messages: List[Dict[str, Any]],
    marketplace_id: str = MARKETPLACE_ID_IN,
    lane: str = "ui",
) -> Dict[str, Any]:
    """Create feed document, upload JSON_LISTINGS_FEED payload, and createFeed."""
    doc_info = await _sp_api_request(
        method="POST",
        path="/feeds/2021-06-30/documents",
        op="feed_doc_create",
        selling_partner_id=selling_partner_id,
        refresh_token=refresh_token,
        lane=lane,
        json_body={"contentType": "application/json; charset=UTF-8"},
    )
    upload_url = doc_info["url"]
    feed_doc_id = doc_info["feedDocumentId"]

    feed_payload = {
        "header": {
            "sellerId": selling_partner_id,
            "version": "2.0",
            "issueLocale": "en_IN",
        },
        "messages": messages,
    }
    async with httpx.AsyncClient(timeout=45.0) as client:
        up_resp = await client.put(
            upload_url,
            content=json.dumps(feed_payload).encode("utf-8"),
            headers={"Content-Type": "application/json; charset=UTF-8"},
        )
        up_resp.raise_for_status()

    feed_res = await _sp_api_request(
        method="POST",
        path="/feeds/2021-06-30/feeds",
        op="feed_create",
        selling_partner_id=selling_partner_id,
        refresh_token=refresh_token,
        lane=lane,
        json_body={
            "feedType": "JSON_LISTINGS_FEED",
            "marketplaceIds": [marketplace_id],
            "inputFeedDocumentId": feed_doc_id,
        },
    )
    await record_json_listings_feed_submission(selling_partner_id)
    return {
        "feedId": feed_res.get("feedId"),
        "feedDocumentId": feed_doc_id,
    }


async def get_feed_status(
    *,
    selling_partner_id: str,
    refresh_token: str,
    feed_id: str,
    lane: str = "worker",
) -> Dict[str, Any]:
    return await _sp_api_request(
        method="GET",
        path=f"/feeds/2021-06-30/feeds/{quote(feed_id, safe='')}",
        op="feed_get",
        selling_partner_id=selling_partner_id,
        refresh_token=refresh_token,
        lane=lane,
    )


async def download_feed_result_document(
    *,
    selling_partner_id: str,
    refresh_token: str,
    result_document_id: str,
    lane: str = "worker",
) -> Dict[str, Any]:
    doc_info = await _sp_api_request(
        method="GET",
        path=f"/feeds/2021-06-30/documents/{quote(result_document_id, safe='')}",
        op="feed_doc_get",
        selling_partner_id=selling_partner_id,
        refresh_token=refresh_token,
        lane=lane,
    )
    dl_url = doc_info["url"]
    compression = doc_info.get("compressionAlgorithm")
    async with httpx.AsyncClient(timeout=45.0) as client:
        resp = await client.get(dl_url)
        resp.raise_for_status()
        raw = resp.content
        if compression == "GZIP":
            raw = gzip.decompress(raw)
        return json.loads(raw.decode("utf-8"))


# ── Product Fees API (v0) & Product Pricing API (v0) ─────────────────────────

async def get_fees_estimate_for_asin(
    *,
    selling_partner_id: str,
    refresh_token: str,
    asin: str,
    listing_price: float,
    shipping_price: float = 0.0,
    is_fba: bool = True,
    marketplace_id: str = MARKETPLACE_ID_IN,
    lane: str = "ui",
) -> Dict[str, Any]:
    body = {
        "FeesEstimateRequest": {
            "MarketplaceId": marketplace_id,
            "IsAmazonFulfilled": is_fba,
            "PriceToEstimateFees": {
                "ListingPrice": {"CurrencyCode": "INR", "Amount": round(float(listing_price), 2)},
                "Shipping": {"CurrencyCode": "INR", "Amount": round(float(shipping_price), 2)},
            },
            "Identifier": f"asin-{asin}-{round(float(listing_price), 2)}",
        }
    }
    return await _sp_api_request(
        method="POST",
        path=f"/products/fees/v0/items/{quote(asin.strip().upper(), safe='')}/feesEstimate",
        op="fees_estimate",
        selling_partner_id=selling_partner_id,
        refresh_token=refresh_token,
        lane=lane,
        json_body=body,
    )


async def get_fees_estimate_for_sku(
    *,
    selling_partner_id: str,
    refresh_token: str,
    sku: str,
    listing_price: float,
    shipping_price: float = 0.0,
    is_fba: bool = True,
    marketplace_id: str = MARKETPLACE_ID_IN,
    lane: str = "ui",
) -> Dict[str, Any]:
    body = {
        "FeesEstimateRequest": {
            "MarketplaceId": marketplace_id,
            "IsAmazonFulfilled": is_fba,
            "PriceToEstimateFees": {
                "ListingPrice": {"CurrencyCode": "INR", "Amount": round(float(listing_price), 2)},
                "Shipping": {"CurrencyCode": "INR", "Amount": round(float(shipping_price), 2)},
            },
            "Identifier": f"sku-{sku}-{round(float(listing_price), 2)}",
        }
    }
    return await _sp_api_request(
        method="POST",
        path=f"/products/fees/v0/listings/{quote(sku, safe='')}/feesEstimate",
        op="fees_estimate",
        selling_partner_id=selling_partner_id,
        refresh_token=refresh_token,
        lane=lane,
        json_body=body,
    )


async def get_item_offers(
    *,
    selling_partner_id: str,
    refresh_token: str,
    asin: str,
    item_condition: str = "New",
    marketplace_id: str = MARKETPLACE_ID_IN,
    lane: str = "ui",
) -> Dict[str, Any]:
    return await _sp_api_request(
        method="GET",
        path=f"/products/pricing/v0/items/{quote(asin.strip().upper(), safe='')}/offers",
        op="pricing_offers",
        selling_partner_id=selling_partner_id,
        refresh_token=refresh_token,
        lane=lane,
        params=[
            ("MarketplaceId", marketplace_id),
            ("ItemCondition", item_condition),
        ],
    )
