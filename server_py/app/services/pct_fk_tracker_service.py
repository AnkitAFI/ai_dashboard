import io
import re
import csv
import logging
from typing import List, Dict, Any, Optional, Tuple
from datetime import datetime, timezone, timedelta
from urllib.parse import urlparse, parse_qs
from sqlalchemy.orm import Session
from fastapi import HTTPException
import httpx

from app.models.pct_fk_models import PctFkTrackedItem, PctFkPriceSnapshot, PctFkPriceHistory
from app.services import pct_quota_service, pct_fk_price_service
from app.core.cryptography import EncryptedString

logger = logging.getLogger(__name__)
_crypto = EncryptedString()

PID_REGEX = re.compile(r"^[A-Z0-9]{12,24}$", re.IGNORECASE)
ALLOWED_FK_SHORTLINK_HOSTS = {"dl.flipkart.com", "fkrt.it", "fkrt.cc"}


def _resolve_flipkart_shortlink(url: str) -> str:
    """Resolves allowlisted Flipkart share shortlinks to their canonical flipkart.com product URL."""
    try:
        parsed = urlparse(url)
        host = (parsed.hostname or "").lower()
        if host not in ALLOWED_FK_SHORTLINK_HOSTS:
            return url
        with httpx.Client(follow_redirects=True, timeout=8.0) as client:
            resp = client.head(url)
            final_url = str(resp.url)
            if "flipkart.com" in final_url.lower():
                return final_url
    except Exception as e:
        logger.debug(f"Could not resolve Flipkart shortlink: {e}")
    return url


def parse_flipkart_input(val: Any) -> Optional[Dict[str, Optional[str]]]:
    """
    Extracts {"pid": ..., "slug_query": ...} from a Flipkart product URL or bare product code.
    """
    if val is None:
        return None
    raw = str(val).strip().strip("\"' \t\r\n;,()")
    if not raw:
        return None

    # Ignore header-like text
    lower = raw.lower()
    if any(h in lower for h in ("our product", "competitor", "product link", "flipkart url")):
        return None

    # URL handling
    if "http://" in lower or "https://" in lower or "flipkart.com" in lower or "fkrt." in lower:
        url = raw if lower.startswith("http") else f"https://{raw}"
        parsed = urlparse(url)
        host = (parsed.hostname or "").lower()
        if host in ALLOWED_FK_SHORTLINK_HOSTS:
            url = _resolve_flipkart_shortlink(url)
            parsed = urlparse(url)
            host = (parsed.hostname or "").lower()

        if "flipkart.com" not in host:
            return None

        qs = parse_qs(parsed.query)
        pid_vals = qs.get("pid") or qs.get("PID") or []
        pid = None
        if pid_vals:
            cand = str(pid_vals[0]).strip().upper()
            if PID_REGEX.match(cand):
                pid = cand

        if not pid:
            # Fallback: look for pid= in raw string
            m = re.search(r"[?&]pid=([A-Z0-9]{12,24})", url, re.IGNORECASE)
            if m:
                pid = m.group(1).upper()

        if not pid:
            return None

        item_match = re.search(r"/p/(itm[a-z0-9]+)", parsed.path or "", re.IGNORECASE)
        item_id = item_match.group(1).upper() if item_match else None
        slug_query = pct_fk_price_service.extract_slug_from_url(url)
        return {"pid": pid, "item_id": item_id, "slug_query": slug_query}

    # Bare code handling
    cand = raw.upper()
    if PID_REGEX.match(cand) and cand not in {"COMPETITOR1", "COMPETITOR2", "OPTIONAL"}:
        return {"pid": cand, "item_id": None, "slug_query": None}

    return None


def parse_excel(file_bytes: bytes) -> List[Dict[str, Any]]:
    """
    Parses an uploaded Excel (.xlsx, .xls) or CSV sheet for Flipkart products.
    Column 1: Our Flipkart URL (or code)
    Columns 2..6: Competitor Flipkart URLs (up to 5, optional)
    """
    rows = []
    if file_bytes.startswith(b"PK\x03\x04"):
        try:
            import openpyxl
        except ImportError:
            logger.error("openpyxl is not installed in the python environment.")
            raise HTTPException(
                status_code=500,
                detail="Unable to read Excel spreadsheets right now. Please upload a CSV file instead."
            )
        try:
            wb = openpyxl.load_workbook(io.BytesIO(file_bytes), data_only=True)
            sheet = wb.active
            rows = list(sheet.iter_rows(values_only=True))
        except Exception as e:
            logger.error(f"Error reading Flipkart Excel workbook: {e}")
            raise HTTPException(
                status_code=400,
                detail="Unable to open your spreadsheet. Please make sure it is not password-protected or damaged and try again."
            )
    else:
        text = ""
        for encoding in ("utf-8-sig", "utf-8", "utf-16", "latin-1", "cp1252"):
            try:
                decoded = file_bytes.decode(encoding)
                if "\x00" not in decoded:
                    text = decoded
                    break
            except Exception:
                continue
        if text:
            delimiter = ","
            first_line = text.split("\n")[0] if "\n" in text else text
            if ";" in first_line and "," not in first_line:
                delimiter = ";"
            elif "\t" in first_line and "," not in first_line:
                delimiter = "\t"
            else:
                try:
                    dialect = csv.Sniffer().sniff(text[:2048], delimiters=",;\t|")
                    delimiter = dialect.delimiter
                except Exception:
                    delimiter = ","

            reader = csv.reader(io.StringIO(text), delimiter=delimiter)
            rows = list(reader)

    if not rows:
        return []

    start_idx = 0
    first_row_str = " ".join([str(c or "").lower() for c in rows[0]])
    if any(k in first_row_str for k in ("flipkart", "product", "competitor", "our", "url", "link", "pid")):
        start_idx = 1

    parsed_rows = []
    for r_idx in range(start_idx, len(rows)):
        row_vals = rows[r_idx]
        if not row_vals or all(v is None or str(v).strip() == "" for v in row_vals):
            continue

        our_parsed = parse_flipkart_input(row_vals[0])
        if not our_parsed:
            parsed_rows.append({
                "row_num": r_idx + 1,
                "invalid": True,
                "raw_first": str(row_vals[0])[:60],
            })
            continue

        our_pid = our_parsed["pid"]
        comp_items: List[Dict[str, Optional[str]]] = []
        seen_comp = {our_pid}
        for c in row_vals[1:6]:
            comp_parsed = parse_flipkart_input(c)
            if comp_parsed and comp_parsed["pid"] not in seen_comp:
                seen_comp.add(comp_parsed["pid"])
                comp_items.append(comp_parsed)

        parsed_rows.append({
            "row_num": r_idx + 1,
            "invalid": False,
            "our_item": our_parsed,
            "competitor_items": comp_items,
        })

    return parsed_rows


def process_upload(
    user_id: int,
    tier: Optional[str],
    file_bytes: bytes,
    sheet_name: str,
    country: str,
    db: Session,
) -> Dict[str, Any]:
    """
    Processes an uploaded Flipkart Excel/CSV sheet.
    - 1 credit charged per row only if fresh live lookup is needed.
    - Cache hits < 24h = 0 credits.
    """
    norm_tier = (tier or "free").lower()
    limits = pct_quota_service.get_tier_limits(norm_tier)
    if limits["credits"] == 0:
        raise HTTPException(
            status_code=403,
            detail="Price Comparison Tracker is available on paid plans. Please upgrade to start tracking products."
        )

    parsed_rows = parse_excel(file_bytes)
    if not parsed_rows:
        raise HTTPException(
            status_code=400,
            detail="No valid Flipkart product links were found. Please paste full Flipkart product links in Column A and try again."
        )

    created_count = 0
    updated_count = 0
    failed_rows = []

    for r in parsed_rows:
        if r.get("invalid"):
            failed_rows.append({
                "row_num": r["row_num"],
                "our_pid": r.get("raw_first") or "Row",
                "reason": "Please paste a valid Flipkart product link from your browser in Column A."
            })
            continue

        try:
            our_item = r["our_item"]
            our_pid = our_item["pid"]
            comp_items = list(r.get("competitor_items") or [])[:5]
            now = datetime.now(timezone.utc)
            cutoff = now - timedelta(hours=24)

            # Check if our product has a valid resolved query if uncached
            cached_our = db.query(PctFkPriceSnapshot).filter(
                PctFkPriceSnapshot.pid == our_pid,
                PctFkPriceSnapshot.country == country,
                PctFkPriceSnapshot.fetched_at > cutoff,
                PctFkPriceSnapshot.product_title.isnot(None),
            ).first()

            if not cached_our:
                q_our = pct_fk_price_service.resolve_query_for_pid(our_pid, our_item.get("slug_query"), country, db)
                if not q_our:
                    failed_rows.append({
                        "row_num": r["row_num"],
                        "our_pid": our_pid,
                        "reason": "Please paste the full Flipkart product link from your browser so we can identify this product."
                    })
                    continue

                can_proceed, credit_source = pct_quota_service.can_fetch(user_id, norm_tier, db)
                if not can_proceed:
                    failed_rows.append({
                        "row_num": r["row_num"],
                        "our_pid": our_pid,
                        "reason": "Tracking credits used up. Add extra credits to monitor this product."
                    })
                    continue

            # Fetch our product first if we need auto-discovery
            our_res, our_api_called = pct_fk_price_service.fetch_batch_and_cache([our_item], country, db)
            our_data = our_res.get(our_pid) or {}
            if our_data.get("not_found") or not our_data.get("product_title"):
                failed_rows.append({
                    "row_num": r["row_num"],
                    "our_pid": our_pid,
                    "reason": "We could not find this product on Flipkart right now. Please check the link and try again."
                })
                continue

            credit_deducted_for_row = False
            if our_api_called:
                can_proceed, credit_source = pct_quota_service.can_fetch(user_id, norm_tier, db)
                if not can_proceed:
                    failed_rows.append({
                        "row_num": r["row_num"],
                        "our_pid": our_pid,
                        "reason": "Tracking credits used up. Add extra credits to monitor this product."
                    })
                    continue
                pct_quota_service.deduct_credit(
                    user_id, credit_source, db,
                    description=f"1 credit used for Flipkart product tracking ({our_pid})"
                )
                credit_deducted_for_row = True

            # Competitors: manual URLs or auto-discovery
            comp_pids: List[str] = []
            if not comp_items:
                comp_pids = pct_fk_price_service.discover_competitors(our_pid, our_data, country, db)
            else:
                # Filter out competitors without a resolvable link/title if uncached
                valid_comp_items = []
                for ci in comp_items:
                    cq = pct_fk_price_service.resolve_query_for_pid(ci["pid"], ci.get("slug_query"), country, db)
                    if cq:
                        valid_comp_items.append(ci)

                if valid_comp_items:
                    # Check if any need fetching and charge at most 1 credit per row
                    needs_fetch = False
                    for ci in valid_comp_items:
                        cs = db.query(PctFkPriceSnapshot).filter(
                            PctFkPriceSnapshot.pid == ci["pid"],
                            PctFkPriceSnapshot.country == country,
                            PctFkPriceSnapshot.fetched_at > cutoff,
                            PctFkPriceSnapshot.product_title.isnot(None),
                        ).first()
                        if not cs:
                            needs_fetch = True
                            break

                    if needs_fetch and not credit_deducted_for_row:
                        can_proceed, credit_source = pct_quota_service.can_fetch(user_id, norm_tier, db)
                        if not can_proceed:
                            failed_rows.append({
                                "row_num": r["row_num"],
                                "our_pid": our_pid,
                                "reason": "Tracking credits used up. Add extra credits to monitor this product."
                            })
                            continue

                    comp_res, comp_api_called = pct_fk_price_service.fetch_batch_and_cache(valid_comp_items, country, db)
                    if comp_api_called and not credit_deducted_for_row:
                        can_proceed, credit_source = pct_quota_service.can_fetch(user_id, norm_tier, db)
                        if can_proceed and credit_source:
                            pct_quota_service.deduct_credit(
                                user_id, credit_source, db,
                                description=f"1 credit used for Flipkart product tracking ({our_pid})"
                            )
                            credit_deducted_for_row = True

                    for ci in valid_comp_items:
                        cdata = comp_res.get(ci["pid"]) or {}
                        if not cdata.get("not_found") and cdata.get("product_title"):
                            comp_pids.append(ci["pid"])

            existing_item = db.query(PctFkTrackedItem).filter(
                PctFkTrackedItem.user_id == user_id,
                PctFkTrackedItem.our_pid == our_pid,
            ).first()

            if existing_item:
                existing_item.competitor_pids = comp_pids
                existing_item.sheet_name = sheet_name
                existing_item.country = country
                existing_item.is_active = True
                existing_item.updated_at = now
                if existing_item.alert_competitor_pids is None:
                    existing_item.alert_competitor_pids = []
                updated_count += 1
            else:
                new_item = PctFkTrackedItem(
                    user_id=user_id,
                    sheet_name=sheet_name,
                    our_pid=our_pid,
                    competitor_pids=comp_pids,
                    alert_competitor_pids=[],
                    country=country,
                    alert_enabled=False,
                    alert_threshold=5.0,
                    is_active=True,
                )
                db.add(new_item)
                created_count += 1

            db.commit()
        except Exception as e:
            db.rollback()
            logger.error(f"Error processing Flipkart row {r.get('row_num')}: {e}")
            failed_rows.append({
                "row_num": r.get("row_num", 0),
                "our_pid": (r.get("our_item") or {}).get("pid", "Unknown"),
                "reason": "We could not load this product from Flipkart right now. Please check the link and try again."
            })

    quota = pct_quota_service.get_or_create_quota(user_id, norm_tier, db)
    wallet = pct_quota_service.get_or_create_wallet(user_id, db)
    credits_remaining = max(0, limits["credits"] - quota.credits_used)

    return {
        "success": True,
        "total_rows_parsed": len(parsed_rows),
        "created_count": created_count,
        "updated_count": updated_count,
        "failed_count": len(failed_rows),
        "failed_rows": failed_rows,
        "credits_remaining": credits_remaining,
        "wallet_balance": wallet.balance,
    }


def _build_fk_url(pid: str, snap: Optional[PctFkPriceSnapshot]) -> str:
    if snap and snap.product_url:
        return snap.product_url
    return f"https://www.flipkart.com/product/p/itm?pid={pid}"


def _format_mrp(mrp_val: Any) -> Optional[str]:
    if mrp_val is None:
        return None
    try:
        num = float(mrp_val)
        if num > 0:
            return f"₹{int(round(num)):,}"
    except (ValueError, TypeError):
        pass
    return None


def _decrypt_emails(enc_list: Optional[List[str]]) -> List[str]:
    dec_emails = []
    if enc_list:
        for enc in enc_list:
            try:
                dec = _crypto.process_result_value(enc, None)
                if dec:
                    dec_emails.append(dec)
            except Exception:
                dec_emails.append(enc)
    return dec_emails


def get_trackers_with_prices(user_id: int, db: Session) -> List[Dict[str, Any]]:
    items = db.query(PctFkTrackedItem).filter(
        PctFkTrackedItem.user_id == user_id,
        PctFkTrackedItem.is_active == True,
    ).order_by(PctFkTrackedItem.created_at.desc()).all()

    output = []
    for item in items:
        our_snap = db.query(PctFkPriceSnapshot).filter(
            PctFkPriceSnapshot.pid == item.our_pid,
            PctFkPriceSnapshot.country == item.country,
        ).first()

        our_price = float(our_snap.product_price) if (our_snap and our_snap.product_price is not None) else None
        our_mrp = float(our_snap.product_mrp) if (our_snap and our_snap.product_mrp is not None) else None

        competitors_data = []
        min_comp_price = None
        min_comp_pid = None

        alert_comps = item.alert_competitor_pids if item.alert_competitor_pids is not None else []
        alert_comps_set = set(alert_comps)

        for c_pid in (item.competitor_pids or [])[:5]:
            c_snap = db.query(PctFkPriceSnapshot).filter(
                PctFkPriceSnapshot.pid == c_pid,
                PctFkPriceSnapshot.country == item.country,
            ).first()

            c_price = float(c_snap.product_price) if (c_snap and c_snap.product_price is not None) else None
            c_mrp = float(c_snap.product_mrp) if (c_snap and c_snap.product_mrp is not None) else None

            diff_pct = None
            if our_price and c_price and our_price > 0:
                diff_pct = round(((our_price - c_price) / our_price) * 100.0, 1)

            if c_price is not None:
                if min_comp_price is None or c_price < min_comp_price:
                    min_comp_price = c_price
                    min_comp_pid = c_pid

            competitors_data.append({
                "pid": c_pid,
                "title": (c_snap.product_title if c_snap and c_snap.product_title else f"Flipkart Product ({c_pid})"),
                "brand": c_snap.brand if c_snap else None,
                "photo": c_snap.product_photo if c_snap else None,
                "url": _build_fk_url(c_pid, c_snap),
                "price": c_price,
                "mrp": c_mrp,
                "original_price": _format_mrp(c_mrp),
                "currency": "INR",
                "availability": c_snap.availability if c_snap else None,
                "key_specs": (c_snap.key_specs or []) if c_snap else [],
                "star_rating": float(c_snap.star_rating) if (c_snap and c_snap.star_rating is not None) else None,
                "num_ratings": c_snap.num_ratings if c_snap else None,
                "review_count": c_snap.review_count if c_snap else None,
                "diff_pct": diff_pct,
                "alert_active": bool(item.alert_enabled and (c_pid in alert_comps_set)),
            })

        cheapest_diff_pct = None
        if our_price and min_comp_price and our_price > 0:
            cheapest_diff_pct = round(((our_price - min_comp_price) / our_price) * 100.0, 1)

        output.append({
            "id": item.id,
            "sheet_name": item.sheet_name,
            "our_pid": item.our_pid,
            "our_product": {
                "title": (our_snap.product_title if our_snap and our_snap.product_title else f"Flipkart Product ({item.our_pid})"),
                "brand": our_snap.brand if our_snap else None,
                "photo": our_snap.product_photo if our_snap else None,
                "url": _build_fk_url(item.our_pid, our_snap),
                "price": our_price,
                "mrp": our_mrp,
                "original_price": _format_mrp(our_mrp),
                "currency": "INR",
                "availability": our_snap.availability if our_snap else None,
                "key_specs": (our_snap.key_specs or []) if our_snap else [],
                "star_rating": float(our_snap.star_rating) if (our_snap and our_snap.star_rating is not None) else None,
                "num_ratings": our_snap.num_ratings if our_snap else None,
                "review_count": our_snap.review_count if our_snap else None,
                "last_fetched": our_snap.fetched_at.isoformat() if (our_snap and our_snap.fetched_at) else None,
            },
            "competitors_count": len(item.competitor_pids or []),
            "competitors": competitors_data,
            "cheapest_competitor": {
                "pid": min_comp_pid,
                "price": min_comp_price,
                "diff_pct": cheapest_diff_pct,
            },
            "country": item.country,
            "alert_enabled": item.alert_enabled,
            "alert_threshold": float(item.alert_threshold) if item.alert_threshold is not None else 5.0,
            "alert_emails": _decrypt_emails(item.alert_emails),
            "alert_competitor_pids": alert_comps,
            "created_at": item.created_at.isoformat() if item.created_at else None,
            "updated_at": item.updated_at.isoformat() if item.updated_at else None,
        })

    return output


def get_tracker_detail(tracker_id: int, user_id: int, db: Session) -> Dict[str, Any]:
    item = db.query(PctFkTrackedItem).filter(
        PctFkTrackedItem.id == tracker_id,
        PctFkTrackedItem.user_id == user_id,
        PctFkTrackedItem.is_active == True,
    ).first()

    if not item:
        raise HTTPException(status_code=404, detail="This product could not be found or has already been removed.")

    our_snap = db.query(PctFkPriceSnapshot).filter(
        PctFkPriceSnapshot.pid == item.our_pid,
        PctFkPriceSnapshot.country == item.country,
    ).first()

    our_price = float(our_snap.product_price) if (our_snap and our_snap.product_price is not None) else None
    our_mrp = float(our_snap.product_mrp) if (our_snap and our_snap.product_mrp is not None) else None

    our_history = db.query(PctFkPriceHistory).filter(
        PctFkPriceHistory.pid == item.our_pid,
        PctFkPriceHistory.country == item.country,
    ).order_by(PctFkPriceHistory.recorded_at.asc()).all()

    alert_comps = item.alert_competitor_pids if item.alert_competitor_pids is not None else []
    alert_comps_set = set(alert_comps)
    competitors = []

    for c_pid in (item.competitor_pids or [])[:5]:
        c_snap = db.query(PctFkPriceSnapshot).filter(
            PctFkPriceSnapshot.pid == c_pid,
            PctFkPriceSnapshot.country == item.country,
        ).first()

        c_price = float(c_snap.product_price) if (c_snap and c_snap.product_price is not None) else None
        c_mrp = float(c_snap.product_mrp) if (c_snap and c_snap.product_mrp is not None) else None

        diff_pct = None
        if our_price and c_price and our_price > 0:
            diff_pct = round(((our_price - c_price) / our_price) * 100.0, 1)

        c_history = db.query(PctFkPriceHistory).filter(
            PctFkPriceHistory.pid == c_pid,
            PctFkPriceHistory.country == item.country,
        ).order_by(PctFkPriceHistory.recorded_at.asc()).all()

        competitors.append({
            "pid": c_pid,
            "title": (c_snap.product_title if c_snap and c_snap.product_title else f"Flipkart Product ({c_pid})"),
            "brand": c_snap.brand if c_snap else None,
            "photo": c_snap.product_photo if c_snap else None,
            "url": _build_fk_url(c_pid, c_snap),
            "price": c_price,
            "mrp": c_mrp,
            "original_price": _format_mrp(c_mrp),
            "currency": "INR",
            "availability": c_snap.availability if c_snap else None,
            "key_specs": (c_snap.key_specs or []) if c_snap else [],
            "star_rating": float(c_snap.star_rating) if (c_snap and c_snap.star_rating is not None) else None,
            "num_ratings": c_snap.num_ratings if c_snap else None,
            "review_count": c_snap.review_count if c_snap else None,
            "diff_pct": diff_pct,
            "alert_active": bool(item.alert_enabled and (c_pid in alert_comps_set)),
            "history": [
                {"date": h.recorded_at.strftime("%Y-%m-%d"), "price": float(h.price)}
                for h in c_history if h.price is not None
            ],
        })

    return {
        "id": item.id,
        "sheet_name": item.sheet_name,
        "our_pid": item.our_pid,
        "our_product": {
            "title": (our_snap.product_title if our_snap and our_snap.product_title else f"Flipkart Product ({item.our_pid})"),
            "brand": our_snap.brand if our_snap else None,
            "photo": our_snap.product_photo if our_snap else None,
            "url": _build_fk_url(item.our_pid, our_snap),
            "price": our_price,
            "mrp": our_mrp,
            "original_price": _format_mrp(our_mrp),
            "currency": "INR",
            "availability": our_snap.availability if our_snap else None,
            "key_specs": (our_snap.key_specs or []) if our_snap else [],
            "star_rating": float(our_snap.star_rating) if (our_snap and our_snap.star_rating is not None) else None,
            "num_ratings": our_snap.num_ratings if our_snap else None,
            "review_count": our_snap.review_count if our_snap else None,
            "last_fetched": our_snap.fetched_at.isoformat() if (our_snap and our_snap.fetched_at) else None,
            "history": [
                {"date": h.recorded_at.strftime("%Y-%m-%d"), "price": float(h.price)}
                for h in our_history if h.price is not None
            ],
        },
        "competitors": competitors,
        "country": item.country,
        "alert_enabled": item.alert_enabled,
        "alert_threshold": float(item.alert_threshold) if item.alert_threshold is not None else 5.0,
        "alert_emails": _decrypt_emails(item.alert_emails),
        "alert_competitor_pids": alert_comps,
        "created_at": item.created_at.isoformat() if item.created_at else None,
        "updated_at": item.updated_at.isoformat() if item.updated_at else None,
    }


def delete_tracker(tracker_id: int, user_id: int, db: Session) -> bool:
    item = db.query(PctFkTrackedItem).filter(
        PctFkTrackedItem.id == tracker_id,
        PctFkTrackedItem.user_id == user_id,
    ).first()

    if not item:
        raise HTTPException(status_code=404, detail="This product could not be found or has already been removed.")

    db.delete(item)
    db.commit()
    return True


def refresh_tracker(tracker_id: int, user_id: int, tier: Optional[str], db: Session) -> Dict[str, Any]:
    item = db.query(PctFkTrackedItem).filter(
        PctFkTrackedItem.id == tracker_id,
        PctFkTrackedItem.user_id == user_id,
        PctFkTrackedItem.is_active == True,
    ).first()

    if not item:
        raise HTTPException(status_code=404, detail="This product could not be found or has already been removed.")

    norm_tier = (tier or "free").lower()
    all_pids = [item.our_pid] + (item.competitor_pids or [])[:5]
    now = datetime.now(timezone.utc)
    cutoff = now - timedelta(hours=24)

    needs_refresh = False
    for p in all_pids:
        snap = db.query(PctFkPriceSnapshot).filter(
            PctFkPriceSnapshot.pid == p,
            PctFkPriceSnapshot.country == item.country,
            PctFkPriceSnapshot.fetched_at > cutoff,
        ).first()
        if not snap:
            needs_refresh = True
            break

    batch_items = [{"pid": p, "slug_query": None} for p in all_pids]
    if needs_refresh:
        can_proceed, credit_source = pct_quota_service.can_fetch(user_id, norm_tier, db)
        if not can_proceed:
            raise HTTPException(
                status_code=402,
                detail="All available tracking credits have been used. Please add extra credits to refresh prices."
            )
        _, api_called = pct_fk_price_service.fetch_batch_and_cache(batch_items, item.country, db)
        if api_called and credit_source:
            pct_quota_service.deduct_credit(
                user_id, credit_source, db,
                description=f"1 credit used for Flipkart price refresh ({item.our_pid})"
            )
    else:
        pct_fk_price_service.fetch_batch_and_cache(batch_items, item.country, db)

    item.updated_at = now
    db.commit()
    return get_tracker_detail(tracker_id, user_id, db)


def update_alert(
    tracker_id: int,
    user_id: int,
    alert_enabled: Optional[bool],
    alert_threshold: Optional[float],
    alert_emails: Optional[List[str]],
    alert_competitor_pids: Optional[List[str]],
    db: Session,
) -> Dict[str, Any]:
    item = db.query(PctFkTrackedItem).filter(
        PctFkTrackedItem.id == tracker_id,
        PctFkTrackedItem.user_id == user_id,
        PctFkTrackedItem.is_active == True,
    ).first()

    if not item:
        raise HTTPException(status_code=404, detail="This product could not be found or has already been removed.")

    if alert_enabled is not None:
        item.alert_enabled = alert_enabled
        if not alert_enabled and alert_competitor_pids is None:
            item.alert_competitor_pids = []

    if alert_threshold is not None:
        item.alert_threshold = alert_threshold

    if alert_emails is not None:
        enc_list = [_crypto.process_bind_param(e.strip(), None) for e in alert_emails if e.strip()]
        item.alert_emails = enc_list

    if alert_competitor_pids is not None:
        valid_set = set((item.competitor_pids or [])[:5])
        clean_comps = [c for c in alert_competitor_pids if c in valid_set]
        item.alert_competitor_pids = clean_comps
        if alert_enabled is None:
            item.alert_enabled = len(clean_comps) > 0

    item.updated_at = datetime.now(timezone.utc)
    db.commit()

    return {"success": True, "message": "Alert preferences saved successfully"}
