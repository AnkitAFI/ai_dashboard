import os
import re
import time
import asyncio
import logging
from datetime import datetime, timezone, timedelta
from typing import Dict, Any, List, Tuple, Optional
from urllib.parse import urlparse
from concurrent.futures import ThreadPoolExecutor, as_completed
import httpx
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.models.pct_fk_models import PctFkTrackedItem, PctFkPriceSnapshot, PctFkPriceHistory

logger = logging.getLogger(__name__)

STALE_HOURS = 24

FLIPKART_RAPIDAPI_KEY = os.getenv("FLIPKART_RAPIDAPI_KEY", "")
FLIPKART_RAPIDAPI_HOST = os.getenv("FLIPKART_RAPIDAPI_HOST", "real-time-flipkart-data2.p.rapidapi.com")
FK_SEARCH_URL = f"https://{FLIPKART_RAPIDAPI_HOST}/product-search"

FK_API_SEMAPHORE = asyncio.Semaphore(5)


def _get_fk_headers() -> Dict[str, str]:
    key = FLIPKART_RAPIDAPI_KEY or os.getenv("FLIPKART_RAPIDAPI_KEY", "")
    host = os.getenv("FLIPKART_RAPIDAPI_HOST", FLIPKART_RAPIDAPI_HOST)
    return {
        "x-rapidapi-key": key,
        "x-rapidapi-host": host,
    }


def _get_search_url() -> str:
    host = os.getenv("FLIPKART_RAPIDAPI_HOST", FLIPKART_RAPIDAPI_HOST)
    return f"https://{host}/product-search"


def extract_slug_from_url(url: Optional[str]) -> Optional[str]:
    if not url:
        return None
    try:
        parsed = urlparse(url.strip())
        path = parsed.path or ""
        # Flipkart product paths look like: /product-slug-words/p/itm...
        parts = [p for p in path.split("/") if p]
        if len(parts) >= 2 and parts[1] == "p":
            slug = parts[0]
        elif parts and parts[0] not in {"p", "search", "dl"}:
            slug = parts[0]
        else:
            return None
        words = re.sub(r"[-_]+", " ", slug).strip()
        return words if len(words) >= 3 else None
    except Exception:
        return None


def _parse_float(val: Any) -> Optional[float]:
    if val is None or val == "":
        return None
    if isinstance(val, (int, float)):
        v = float(val)
        return v if v > 0 else None
    cleaned = re.sub(r"[^\d.]", "", str(val))
    if not cleaned:
        return None
    try:
        v = float(cleaned)
        return v if v > 0 else None
    except (ValueError, TypeError):
        return None


def _parse_int(val: Any) -> Optional[int]:
    if val is None or val == "":
        return None
    try:
        return int(val)
    except (ValueError, TypeError):
        return None


def _snapshot_to_dict(snap: PctFkPriceSnapshot) -> Dict[str, Any]:
    return {
        "pid": snap.pid,
        "country": snap.country,
        "product_title": snap.product_title,
        "slug_query": snap.slug_query,
        "brand": snap.brand,
        "product_price": str(snap.product_price) if snap.product_price is not None else None,
        "product_price_value": float(snap.product_price) if snap.product_price is not None else None,
        "product_mrp": float(snap.product_mrp) if snap.product_mrp is not None else None,
        "currency": snap.currency or "INR",
        "product_photo": snap.product_photo,
        "product_url": snap.product_url,
        "availability": snap.availability,
        "key_specs": snap.key_specs or [],
        "star_rating": float(snap.star_rating) if snap.star_rating is not None else None,
        "num_ratings": snap.num_ratings,
        "review_count": snap.review_count,
        "item_id": snap.item_id,
        "listing_id": snap.listing_id,
        "fetched_at": snap.fetched_at.isoformat() if snap.fetched_at else None,
        "raw_data": snap.raw_data or {},
    }


def _sanitize_fk_product(raw: Dict[str, Any]) -> Dict[str, Any]:
    """Keep compact Flipkart search product fields and strip rating breakup arrays if unneeded."""
    cleaned = dict(raw)
    rating = cleaned.get("rating")
    if isinstance(rating, dict):
        cleaned["rating"] = {
            "average": rating.get("average"),
            "count": rating.get("count"),
            "reviewCount": rating.get("reviewCount"),
        }
    images = cleaned.get("images")
    if isinstance(images, list):
        cleaned["images"] = images[:5]
    return cleaned


def _store_fk_snapshot_in_db(
    raw_product: Dict[str, Any],
    slug_query: Optional[str],
    country: str,
    db: Session,
    target_pid_override: Optional[str] = None,
) -> Optional[PctFkPriceSnapshot]:
    pid = (target_pid_override or str(raw_product.get("pid") or "")).strip().upper()
    if not pid:
        return None

    now = datetime.now(timezone.utc)
    snap = db.query(PctFkPriceSnapshot).filter(
        PctFkPriceSnapshot.pid == pid,
        PctFkPriceSnapshot.country == country,
    ).first()

    if not snap:
        snap = PctFkPriceSnapshot(pid=pid, country=country)
        db.add(snap)

    clean = _sanitize_fk_product(raw_product)
    title = str(clean.get("title") or "").strip()
    if title:
        snap.product_title = title

    url = str(clean.get("url") or "").strip()
    if url:
        snap.product_url = url

    derived_slug = slug_query or extract_slug_from_url(url) or (title if title else None)
    if derived_slug:
        snap.slug_query = derived_slug

    brand = str(clean.get("brand") or "").strip()
    if brand:
        snap.brand = brand

    price_val = _parse_float(clean.get("price"))
    mrp_val = _parse_float(clean.get("mrp"))
    avail = str(clean.get("availability") or "").strip()

    # If explicitly marked out of stock or price is missing, keep price as None
    if avail and avail.upper() not in {"IN_STOCK", "AVAILABLE"}:
        snap.product_price = None
    else:
        snap.product_price = price_val

    snap.product_mrp = mrp_val
    snap.currency = "INR"

    images = clean.get("images") or []
    if isinstance(images, list) and images:
        snap.product_photo = str(images[0])

    snap.availability = avail or ("IN_STOCK" if price_val is not None else "Unavailable")

    key_specs = clean.get("keySpecs")
    if isinstance(key_specs, list):
        snap.key_specs = [str(s).strip() for s in key_specs if s][:6]

    rating = clean.get("rating") or {}
    if isinstance(rating, dict):
        avg_r = _parse_float(rating.get("average"))
        cnt_r = _parse_int(rating.get("count"))
        rev_r = _parse_int(rating.get("reviewCount"))
        snap.star_rating = avg_r if (avg_r and avg_r > 0) else None
        snap.num_ratings = cnt_r if (cnt_r and cnt_r > 0) else None
        snap.review_count = rev_r if (rev_r and rev_r > 0) else None

    item_id = str(clean.get("itemId") or "").strip()
    if item_id:
        snap.item_id = item_id
    listing_id = str(clean.get("listingId") or "").strip()
    if listing_id:
        snap.listing_id = listing_id

    snap.fetched_at = now
    snap.raw_data = clean

    if snap.product_price is not None:
        db.add(PctFkPriceHistory(
            pid=pid,
            country=country,
            price=snap.product_price,
            recorded_at=now,
        ))

    db.commit()
    db.refresh(snap)
    return snap


def _mark_fk_snapshot_unavailable(pid: str, country: str, db: Session) -> Optional[PctFkPriceSnapshot]:
    """Marks an already-known snapshot as unavailable when search returns no match."""
    snap = db.query(PctFkPriceSnapshot).filter(
        PctFkPriceSnapshot.pid == pid,
        PctFkPriceSnapshot.country == country,
    ).first()
    if not snap:
        return None
    snap.product_price = None
    snap.availability = "Unavailable"
    snap.fetched_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(snap)
    return snap


def resolve_query_for_pid(
    pid: str,
    provided_slug: Optional[str],
    country: str,
    db: Session,
) -> Optional[str]:
    """Resolves the best search query for a Flipkart PID from URL slug, snapshot cache, or catalog DB."""
    if provided_slug and provided_slug.strip():
        return provided_slug.strip()

    clean_pid = pid.strip().upper()
    snap = db.query(PctFkPriceSnapshot).filter(
        PctFkPriceSnapshot.pid == clean_pid,
        PctFkPriceSnapshot.country == country,
    ).first()
    if snap:
        if snap.slug_query:
            return snap.slug_query
        if snap.product_url:
            from_url = extract_slug_from_url(snap.product_url)
            if from_url:
                return from_url
        if snap.product_title:
            return snap.product_title

    # Fallback lookup in rapidapi_flipkart_products catalog table (read-only)
    try:
        row = db.execute(
            text("""
                SELECT product_title, product_url
                FROM rapidapi_flipkart_products
                WHERE UPPER(pid) = :pid
                ORDER BY updated_at DESC NULLS LAST
                LIMIT 1
            """),
            {"pid": clean_pid},
        ).fetchone()
        if row:
            from_url = extract_slug_from_url(row.product_url)
            if from_url:
                return from_url
            if row.product_title:
                return str(row.product_title).strip()
    except Exception as e:
        logger.debug(f"Catalog lookup skipped for {clean_pid}: {e}")

    return None


def resolve_item_id_for_pid(pid: str, provided_item_id: Optional[str], country: str, db: Session) -> Optional[str]:
    if provided_item_id and provided_item_id.strip():
        return provided_item_id.strip().upper()
    snap = db.query(PctFkPriceSnapshot).filter(
        PctFkPriceSnapshot.pid == pid.strip().upper(),
        PctFkPriceSnapshot.country == country,
    ).first()
    if snap and snap.item_id:
        return snap.item_id.strip().upper()
    return None


def search_flipkart_sync(
    query: str,
    page: int = 1,
    sort_by: str = "RELEVANCE",
) -> Tuple[List[Dict[str, Any]], bool]:
    """Calls RapidAPI Flipkart /product-search synchronously. Returns (products, has_next_page)."""
    if not query or not query.strip():
        return [], False

    headers = _get_fk_headers()
    if not headers.get("x-rapidapi-key"):
        logger.warning("FLIPKART_RAPIDAPI_KEY is not configured.")
        return [], False

    params = {
        "q": query.strip()[:140],
        "page": str(page),
        "sort_by": sort_by,
    }
    try:
        with httpx.Client(timeout=20.0) as client:
            resp = client.get(_get_search_url(), headers=headers, params=params)
            if resp.status_code == 200:
                payload = resp.json()
                if payload.get("success") and isinstance(payload.get("data"), dict):
                    data = payload["data"]
                    products = data.get("products") or []
                    has_next = bool(data.get("hasNextPage", False))
                    if isinstance(products, list):
                        return products, has_next
            else:
                logger.warning(f"Flipkart search returned HTTP {resp.status_code} for query='{query[:40]}'")
    except Exception as e:
        logger.error(f"Error calling Flipkart product search: {e}")

    return [], False


async def search_flipkart_async(
    query: str,
    client: httpx.AsyncClient,
    page: int = 1,
    sort_by: str = "RELEVANCE",
) -> Tuple[List[Dict[str, Any]], bool]:
    """Calls RapidAPI Flipkart /product-search asynchronously with semaphore throttling."""
    if not query or not query.strip():
        return [], False

    headers = _get_fk_headers()
    if not headers.get("x-rapidapi-key"):
        return [], False

    params = {
        "q": query.strip()[:140],
        "page": str(page),
        "sort_by": sort_by,
    }
    async with FK_API_SEMAPHORE:
        try:
            resp = await client.get(_get_search_url(), headers=headers, params=params)
            if resp.status_code == 200:
                payload = resp.json()
                if payload.get("success") and isinstance(payload.get("data"), dict):
                    data = payload["data"]
                    products = data.get("products") or []
                    has_next = bool(data.get("hasNextPage", False))
                    if isinstance(products, list):
                        return products, has_next
        except Exception as e:
            logger.error(f"Async error calling Flipkart product search: {e}")

    return [], False


def _find_pid_with_search_sync(
    pid: str,
    query: str,
    item_id: Optional[str] = None,
) -> Tuple[Optional[Dict[str, Any]], Dict[str, Dict[str, Any]]]:
    """
    Searches page 1 (and page 2 if missed and hasNextPage) for target pid,
    falling back to itemId match (e.g. apparel size variants sharing the same /p/itm... listing).
    Returns (matched_product_dict_or_None, seen_products_by_pid).
    """
    target = pid.strip().upper()
    target_item_id = item_id.strip().upper() if item_id else None
    seen: Dict[str, Dict[str, Any]] = {}
    seen_by_item_id: Dict[str, Dict[str, Any]] = {}

    for page in (1, 2):
        products, has_next = search_flipkart_sync(query, page=page, sort_by="RELEVANCE")
        for prod in products:
            p_id = str(prod.get("pid") or "").strip().upper()
            i_id = str(prod.get("itemId") or "").strip().upper()
            if p_id:
                seen[p_id] = prod
            if i_id and i_id not in seen_by_item_id:
                seen_by_item_id[i_id] = prod
        if target in seen:
            return seen[target], seen
        if not has_next:
            break
        time.sleep(0.15)

    # Secondary match by itemId (covers apparel sizes where Flipkart returns 1 default size PID per item)
    if target_item_id and target_item_id in seen_by_item_id:
        return seen_by_item_id[target_item_id], seen

    return None, seen


def fetch_batch_and_cache(
    items: List[Dict[str, Optional[str]]],
    country: str,
    db: Session,
) -> Tuple[Dict[str, Dict[str, Any]], bool]:
    """
    Fetches fresh Flipkart data via /product-search ONLY (no fallback) for uncached/stale PIDs.
    `items` is a list of {"pid": "...", "item_id": "...", "slug_query": "..."}.
    Returns (results_by_pid, any_api_call_made).
    """
    results: Dict[str, Dict[str, Any]] = {}
    misses: List[Dict[str, Optional[str]]] = []

    now = datetime.now(timezone.utc)
    cutoff = now - timedelta(hours=STALE_HOURS)

    seen_pids = set()
    for entry in items:
        pid = str(entry.get("pid") or "").strip().upper()
        if not pid or pid in seen_pids:
            continue
        seen_pids.add(pid)

        snap = db.query(PctFkPriceSnapshot).filter(
            PctFkPriceSnapshot.pid == pid,
            PctFkPriceSnapshot.country == country,
            PctFkPriceSnapshot.fetched_at > cutoff,
            PctFkPriceSnapshot.product_title.isnot(None),
        ).first()

        if snap:
            # Update slug_query if a fresher URL slug was provided
            if entry.get("slug_query") and not snap.slug_query:
                snap.slug_query = entry["slug_query"]
                db.commit()
            results[pid] = _snapshot_to_dict(snap)
        else:
            q = resolve_query_for_pid(pid, entry.get("slug_query"), country, db)
            iid = resolve_item_id_for_pid(pid, entry.get("item_id"), country, db)
            if q:
                misses.append({"pid": pid, "query": q, "item_id": iid})
            else:
                results[pid] = {
                    "pid": pid,
                    "country": country,
                    "product_title": None,
                    "product_price": None,
                    "product_price_value": None,
                    "availability": "Unavailable",
                    "not_found": True,
                }

    if not misses:
        return results, False

    api_called = False
    found_map: Dict[str, Tuple[Dict[str, Any], str]] = {}

    remaining = list(misses)
    max_workers = min(len(remaining), 4) if remaining else 1

    with ThreadPoolExecutor(max_workers=max_workers) as executor:
        future_map = {
            executor.submit(_find_pid_with_search_sync, m["pid"] or "", m["query"] or "", m.get("item_id")): m
            for m in remaining
        }
        api_called = True
        for fut in as_completed(future_map):
            meta = future_map[fut]
            try:
                matched, all_seen = fut.result()
                if matched:
                    found_map[meta["pid"] or ""] = (matched, meta["query"] or "")
                # Opportunistically collect any other requested PIDs/itemIds seen in this page
                seen_by_iid = {
                    str(v.get("itemId") or "").strip().upper(): v
                    for v in all_seen.values()
                    if v.get("itemId")
                }
                for other in remaining:
                    opid = other["pid"] or ""
                    oiid = (other.get("item_id") or "").upper()
                    if opid not in found_map:
                        if opid in all_seen:
                            found_map[opid] = (all_seen[opid], other["query"] or "")
                        elif oiid and oiid in seen_by_iid:
                            found_map[opid] = (seen_by_iid[oiid], other["query"] or "")
            except Exception as ex:
                logger.error(f"Flipkart search thread error for {meta['pid']}: {ex}")

    for m in misses:
        pid = m["pid"] or ""
        if pid in found_map:
            raw_prod, q_used = found_map[pid]
            saved = _store_fk_snapshot_in_db(raw_prod, q_used, country, db, target_pid_override=pid)
            if saved:
                results[pid] = _snapshot_to_dict(saved)
                continue

        # Search miss: mark existing known snapshot unavailable (no /product-details fallback)
        existing_unavail = _mark_fk_snapshot_unavailable(pid, country, db)
        if existing_unavail:
            results[pid] = _snapshot_to_dict(existing_unavail)
        else:
            results[pid] = {
                "pid": pid,
                "country": country,
                "product_title": None,
                "product_price": None,
                "product_price_value": None,
                "availability": "Unavailable",
                "not_found": True,
            }

    return results, api_called


def is_price_compatible(cand_price: Optional[float], our_price: Optional[float]) -> bool:
    if not our_price or our_price <= 0 or not cand_price or cand_price <= 0:
        return True
    return (0.35 * our_price) <= cand_price <= (2.5 * our_price)


def _build_fk_search_query(
    our_title: str,
    our_brand: str,
    key_specs: List[str],
    slug_query: Optional[str],
) -> str:
    """Builds a clean product-type search query for finding rival Flipkart products."""
    spec_text = " ".join(str(s) for s in (key_specs or [])).lower()

    # 1. Smartphones: use standardized spec query so rival phones (not accessories) rank first
    if ("ram" in spec_text and "rom" in spec_text) or "processor" in spec_text:
        storage_match = re.search(r"\b(\d+\s*GB)\b", our_title or "", re.IGNORECASE)
        has_5g = "5g" in (our_title or "").lower()
        parts = []
        if has_5g:
            parts.append("5G")
        parts.append("smartphone")
        if storage_match:
            parts.append(storage_match.group(1))
        return " ".join(parts)

    # 2. Primary for all other categories: strip brand + parenthesized variants from actual title
    source = (our_title or slug_query or "").strip()
    clean = re.sub(r"[\(\[\{].*?[\)\]\}]", " ", source)
    clean = re.split(r"[,|\-:]", clean)[0].strip()
    if our_brand:
        brand_clean = our_brand.strip()
        if clean.lower().startswith(brand_clean.lower()):
            clean = clean[len(brand_clean):].strip()
        else:
            # Also strip brand tokens if multi-word or slightly cased
            pattern = re.compile(r"\b" + re.escape(brand_clean) + r"\b", re.IGNORECASE)
            clean = pattern.sub(" ", clean).strip()

    words = [w for w in clean.split() if len(w) > 0]
    if len(words) >= 2:
        return " ".join(words[:6])

    # 3. Last-resort fallback: non-attribute keySpec
    for spec in (key_specs or []):
        s = str(spec).strip()
        if (
            6 <= len(s) <= 40
            and len(s.split()) >= 2
            and ":" not in s
            and not s.lower().startswith("for ")
            and not any(bad in s.lower() for bad in ("pattern", "sleeve", "fabric", "color", "mah", "display", "camera"))
        ):
            return s

    return slug_query or source


def _detect_gender_tag(text_val: str) -> Optional[str]:
    low = f" {(text_val or '').lower()} "
    has_women = any(w in low for w in (" women ", " woman ", " women's ", " girls ", " girl ", " ladies "))
    has_men = any(w in low for w in (" men ", " man ", " men's ", " boys ", " boy "))
    if has_women and not has_men:
        return "women"
    if has_men and not has_women:
        return "men"
    return None


def discover_competitors(
    our_pid: str,
    our_data: Dict[str, Any],
    country: str,
    db: Session,
) -> List[str]:
    """
    Auto-discovers up to 4 rival Flipkart competitors via /product-search
    and caches their full snapshots directly from the search response.
    Excludes same pid, same itemId (color/storage variants), same brand,
    gender mismatches, and out-of-range prices, prioritizing same product-type prefix.
    """
    clean_pid = our_pid.strip().upper()
    our_prefix = clean_pid[:3]
    our_brand = str(our_data.get("brand") or "").strip().lower()
    our_item_id = str(our_data.get("item_id") or "").strip()
    our_price = our_data.get("product_price_value")
    our_title = str(our_data.get("product_title") or "")
    key_specs = our_data.get("key_specs") or []
    slug_query = our_data.get("slug_query")
    our_gender = _detect_gender_tag(f"{our_title} {' '.join(str(s) for s in key_specs)}")

    # Phase 0: Reuse existing tracker's competitors only if they match vertical prefix
    existing = db.query(PctFkTrackedItem).filter(
        PctFkTrackedItem.our_pid == clean_pid,
        PctFkTrackedItem.country == country,
        PctFkTrackedItem.competitor_pids.isnot(None),
    ).first()
    if existing and len(existing.competitor_pids or []) >= 2:
        same_vertical = [p for p in (existing.competitor_pids or []) if str(p).upper()[:3] == our_prefix]
        if len(same_vertical) >= 2:
            return same_vertical[:4]

    query = _build_fk_search_query(our_title, our_brand, key_specs, slug_query)
    if not query:
        return []

    products, _ = search_flipkart_sync(query, page=1, sort_by="RELEVANCE")
    same_prefix_prods: List[Dict[str, Any]] = []
    other_prefix_prods: List[Dict[str, Any]] = []
    seen_pids = set()

    for prod in products:
        c_pid = str(prod.get("pid") or "").strip().upper()
        if not c_pid or c_pid == clean_pid or c_pid in seen_pids:
            continue

        c_item_id = str(prod.get("itemId") or "").strip()
        if our_item_id and c_item_id and c_item_id == our_item_id:
            continue

        c_brand = str(prod.get("brand") or "").strip().lower()
        c_title = str(prod.get("title") or "").strip()
        c_title_low = c_title.lower()
        if our_brand and (c_brand == our_brand or our_brand in c_title_low.split()[:2]):
            continue

        c_specs = " ".join(str(s) for s in (prod.get("keySpecs") or []))
        c_gender = _detect_gender_tag(f"{c_title} {c_specs}")
        if our_gender and c_gender and c_gender != our_gender:
            continue

        avail = str(prod.get("availability") or "").strip().upper()
        if avail and avail not in {"IN_STOCK", "AVAILABLE"}:
            continue

        c_price = _parse_float(prod.get("price"))
        if not c_price or not is_price_compatible(c_price, our_price):
            continue

        seen_pids.add(c_pid)
        if c_pid[:3] == our_prefix:
            same_prefix_prods.append(prod)
        else:
            other_prefix_prods.append(prod)

    selected = (same_prefix_prods + other_prefix_prods)[:4]
    discovered: List[str] = []
    for prod in selected:
        c_pid = str(prod.get("pid") or "").strip().upper()
        _store_fk_snapshot_in_db(prod, None, country, db)
        discovered.append(c_pid)

    return discovered
