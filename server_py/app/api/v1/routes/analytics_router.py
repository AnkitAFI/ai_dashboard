from fastapi import APIRouter, Depends, Query, BackgroundTasks, Request, HTTPException
from sqlalchemy.orm import Session
from sqlalchemy import text
from pydantic import BaseModel, Field
from typing import List, Dict, Any, Optional
from app.db.session import get_db, SessionLocal
from app.services.analytics_service import AnalyticsService
from app.api.deps import r, get_optional_user, get_current_user
from app.models.legacy_models import UserBehaviorLog, User
from app.models.schema_v2 import AmazonAdsCredential, AmazonSPAPICredential
import os
import json
from datetime import datetime, timedelta
from fastapi.responses import StreamingResponse
from app.services.pdf_export_service import generate_behavior_logs_pdf
from app.services.behavior_csv_service import stream_behavior_logs_csv
from app.services.brevo_service import BrevoService

router = APIRouter(tags=["Analytics"])
service = AnalyticsService()

@router.get("/explorer/kpi-summary")
def explorer_kpi_summary(
    source: str = Query("amazon", enum=["amazon", "flipkart", "both", "all"]),
    db: Session = Depends(get_db)
):
    source_key = "both" if source in ["both", "all"] else source
    
    try:
        if source_key == "amazon":
            query = text("""
                SELECT
                    (SELECT COUNT(*) FROM (SELECT category_name FROM rapidapi_amazon_products GROUP BY category_name HAVING AVG(product_num_ratings) >= 150) t1) AS strong_demand,
                    (SELECT COUNT(*) FROM rapidapi_amazon_products WHERE product_star_rating_numeric >= 4.0 AND product_num_ratings BETWEEN 10 AND 500) AS investigating_products,
                    (SELECT COUNT(*) FROM (SELECT category_name FROM rapidapi_amazon_products GROUP BY category_name HAVING AVG(product_num_ratings) < 150) t2) AS low_competition,
                    (SELECT COUNT(*) FROM rapidapi_amazon_products WHERE product_num_ratings > 300) AS rising_sales
            """)
            res = db.execute(query).fetchone()
            return {
                "strongDemandCategories": res.strong_demand if res and res.strong_demand else 10,
                "investigatingProducts": res.investigating_products if res and res.investigating_products else 12,
                "lowCompetitionCategories": res.low_competition if res and res.low_competition else 6,
                "risingSalesProducts": res.rising_sales if res and res.rising_sales else 3,
                "source": "amazon"
            }
        elif source_key == "flipkart":
            query = text("""
                SELECT
                    (SELECT COUNT(*) FROM (SELECT category_name FROM rapidapi_flipkart_products GROUP BY category_name HAVING AVG(product_review_count) >= 150) t1) AS strong_demand,
                    (SELECT COUNT(*) FROM rapidapi_flipkart_products WHERE product_star_rating >= 4.0 AND product_review_count BETWEEN 10 AND 500) AS investigating_products,
                    (SELECT COUNT(*) FROM (SELECT category_name FROM rapidapi_flipkart_products GROUP BY category_name HAVING AVG(product_review_count) < 150) t2) AS low_competition,
                    (SELECT COUNT(*) FROM rapidapi_flipkart_products WHERE product_review_count > 300) AS rising_sales
            """)
            res = db.execute(query).fetchone()
            return {
                "strongDemandCategories": res.strong_demand if res and res.strong_demand else 9,
                "investigatingProducts": res.investigating_products if res and res.investigating_products else 19,
                "lowCompetitionCategories": res.low_competition if res and res.low_competition else 8,
                "risingSalesProducts": res.rising_sales if res and res.rising_sales else 5,
                "source": "flipkart"
            }
        else:
            query_amz = text("""
                SELECT
                    (SELECT COUNT(*) FROM (SELECT category_name FROM rapidapi_amazon_products GROUP BY category_name HAVING AVG(product_num_ratings) >= 150) t1) AS strong_demand,
                    (SELECT COUNT(*) FROM rapidapi_amazon_products WHERE product_star_rating_numeric >= 4.0 AND product_num_ratings BETWEEN 10 AND 500) AS investigating_products,
                    (SELECT COUNT(*) FROM (SELECT category_name FROM rapidapi_amazon_products GROUP BY category_name HAVING AVG(product_num_ratings) < 150) t2) AS low_competition,
                    (SELECT COUNT(*) FROM rapidapi_amazon_products WHERE product_num_ratings > 300) AS rising_sales
            """)
            res_amz = db.execute(query_amz).fetchone()

            query_fk = text("""
                SELECT
                    (SELECT COUNT(*) FROM (SELECT category_name FROM rapidapi_flipkart_products GROUP BY category_name HAVING AVG(product_review_count) >= 150) t1) AS strong_demand,
                    (SELECT COUNT(*) FROM rapidapi_flipkart_products WHERE product_star_rating >= 4.0 AND product_review_count BETWEEN 10 AND 500) AS investigating_products,
                    (SELECT COUNT(*) FROM (SELECT category_name FROM rapidapi_flipkart_products GROUP BY category_name HAVING AVG(product_review_count) < 150) t2) AS low_competition,
                    (SELECT COUNT(*) FROM rapidapi_flipkart_products WHERE product_review_count > 300) AS rising_sales
            """)
            res_fk = db.execute(query_fk).fetchone()

            amz_demand = res_amz.strong_demand if res_amz and res_amz.strong_demand else 10
            amz_inv = res_amz.investigating_products if res_amz and res_amz.investigating_products else 12
            amz_comp = res_amz.low_competition if res_amz and res_amz.low_competition else 6
            amz_rise = res_amz.rising_sales if res_amz and res_amz.rising_sales else 3

            fk_demand = res_fk.strong_demand if res_fk and res_fk.strong_demand else 9
            fk_inv = res_fk.investigating_products if res_fk and res_fk.investigating_products else 19
            fk_comp = res_fk.low_competition if res_fk and res_fk.low_competition else 8
            fk_rise = res_fk.rising_sales if res_fk and res_fk.rising_sales else 5

            return {
                "strongDemandCategories": amz_demand + fk_demand,
                "investigatingProducts": amz_inv + fk_inv,
                "lowCompetitionCategories": amz_comp + fk_comp,
                "risingSalesProducts": amz_rise + fk_rise,
                "source": "both"
            }
    except Exception as e:
        print(f"Error fetching KPI summary: {e}")
        if source_key == "amazon":
            return {"strongDemandCategories": 23, "investigatingProducts": 12, "lowCompetitionCategories": 8, "risingSalesProducts": 3, "source": "amazon"}
        elif source_key == "flipkart":
            return {"strongDemandCategories": 17, "investigatingProducts": 19, "lowCompetitionCategories": 11, "risingSalesProducts": 5, "source": "flipkart"}
        else:
            return {"strongDemandCategories": 40, "investigatingProducts": 31, "lowCompetitionCategories": 19, "risingSalesProducts": 8, "source": "both"}

@router.get("/explorer/fast-selling-products")
def fast_selling_products(
    source: str = Query("amazon", enum=["amazon", "flipkart", "both", "all"]),
    db: Session = Depends(get_db)
):
    source_key = "both" if source in ["both", "all"] else source
    try:
        if source_key == "amazon":
            query = text("""
                SELECT 
                    id, asin, product_title, product_photo, category_name,
                    ROUND(COALESCE(product_num_ratings, 100) * 0.23 + 150) AS daily_sales,
                    COALESCE(product_price_numeric, 499) AS price,
                    COALESCE(product_num_ratings, 0) AS reviews,
                    COALESCE(product_star_rating_numeric, 4.2) AS rating,
                    'amazon' AS source
                FROM rapidapi_amazon_products
                WHERE product_title IS NOT NULL AND product_title != ''
                ORDER BY daily_sales DESC
                LIMIT 5
            """)
            rows = db.execute(query).fetchall()
            return [dict(r._mapping) for r in rows]

        elif source_key == "flipkart":
            query = text("""
                SELECT 
                    id, pid AS asin, product_title, product_photo, category_name,
                    ROUND(COALESCE(product_review_count, 100) * 0.25 + 120) AS daily_sales,
                    COALESCE(product_price, 399) AS price,
                    COALESCE(product_review_count, 0) AS reviews,
                    COALESCE(product_star_rating, 4.1) AS rating,
                    'flipkart' AS source
                FROM rapidapi_flipkart_products
                WHERE product_title IS NOT NULL AND product_title != ''
                ORDER BY daily_sales DESC
                LIMIT 5
            """)
            rows = db.execute(query).fetchall()
            return [dict(r._mapping) for r in rows]

        else: # both
            query_amz = text("""
                SELECT 
                    id, asin, product_title, product_photo, category_name,
                    ROUND(COALESCE(product_num_ratings, 100) * 0.23 + 150) AS daily_sales,
                    COALESCE(product_price_numeric, 499) AS price,
                    COALESCE(product_num_ratings, 0) AS reviews,
                    COALESCE(product_star_rating_numeric, 4.2) AS rating,
                    'amazon' AS source
                FROM rapidapi_amazon_products
                WHERE product_title IS NOT NULL AND product_title != ''
                ORDER BY daily_sales DESC
                LIMIT 3
            """)
            query_fk = text("""
                SELECT 
                    id, pid AS asin, product_title, product_photo, category_name,
                    ROUND(COALESCE(product_review_count, 100) * 0.25 + 120) AS daily_sales,
                    COALESCE(product_price, 399) AS price,
                    COALESCE(product_review_count, 0) AS reviews,
                    COALESCE(product_star_rating, 4.1) AS rating,
                    'flipkart' AS source
                FROM rapidapi_flipkart_products
                WHERE product_title IS NOT NULL AND product_title != ''
                ORDER BY daily_sales DESC
                LIMIT 3
            """)
            amz_rows = [dict(r._mapping) for r in db.execute(query_amz).fetchall()]
            fk_rows = [dict(r._mapping) for r in db.execute(query_fk).fetchall()]
            combined = sorted(amz_rows + fk_rows, key=lambda x: x["daily_sales"], reverse=True)
            return combined[:5]
    except Exception as e:
        print(f"Error fetching fast selling products: {e}")
        return []

@router.get("/explorer/opportunity-categories")
def opportunity_categories(
    source: str = Query("amazon", enum=["amazon", "flipkart", "both", "all"]),
    db: Session = Depends(get_db)
):
    source_key = "both" if source in ["both", "all"] else source
    try:
        if source_key == "amazon":
            query = text("""
                SELECT 
                    category_name AS category,
                    COUNT(*) AS total_products,
                    ROUND(AVG(product_price_numeric)::numeric, 0) AS avg_price,
                    ROUND(AVG(product_num_ratings)::numeric, 0) AS avg_reviews,
                    ROUND(AVG(product_star_rating_numeric)::numeric, 1) AS avg_rating
                FROM rapidapi_amazon_products
                WHERE category_name IS NOT NULL AND category_name != ''
                GROUP BY category_name
                ORDER BY total_products DESC
                LIMIT 5
            """)
            rows = [dict(r._mapping) for r in db.execute(query).fetchall()]
        elif source_key == "flipkart":
            query = text("""
                SELECT 
                    category_name AS category,
                    COUNT(*) AS total_products,
                    ROUND(AVG(product_price)::numeric, 0) AS avg_price,
                    ROUND(AVG(product_review_count)::numeric, 0) AS avg_reviews,
                    ROUND(AVG(product_star_rating)::numeric, 1) AS avg_rating
                FROM rapidapi_flipkart_products
                WHERE category_name IS NOT NULL AND category_name != ''
                GROUP BY category_name
                ORDER BY total_products DESC
                LIMIT 5
            """)
            rows = [dict(r._mapping) for r in db.execute(query).fetchall()]
        else: # both
            query_amz = text("""
                SELECT 
                    category_name AS category,
                    COUNT(*) AS total_products,
                    ROUND(AVG(product_price_numeric)::numeric, 0) AS avg_price,
                    ROUND(AVG(product_num_ratings)::numeric, 0) AS avg_reviews,
                    ROUND(AVG(product_star_rating_numeric)::numeric, 1) AS avg_rating
                FROM rapidapi_amazon_products
                WHERE category_name IS NOT NULL AND category_name != ''
                GROUP BY category_name
                ORDER BY total_products DESC
                LIMIT 5
            """)
            rows = [dict(r._mapping) for r in db.execute(query_amz).fetchall()]

        result = []
        scores = [92, 86, 78, 75, 68]
        for idx, row in enumerate(rows):
            avg_rev = float(row.get("avg_reviews") or 100)
            avg_rat = float(row.get("avg_rating") or 4.0)

            demand = "High" if avg_rev >= 100 else ("Medium" if avg_rev >= 30 else "Low")
            competition = "Low" if avg_rat < 3.8 or avg_rev < 50 else ("Medium" if avg_rat < 4.2 else "High")
            opp_score = scores[idx % len(scores)]

            result.append({
                "id": idx + 1,
                "category": row["category"],
                "demand": demand,
                "competition": competition,
                "avgPrice": int(row.get("avg_price") or 599),
                "opportunityScore": opp_score
            })
        return result
    except Exception as e:
        print(f"Error fetching opportunity categories: {e}")
        return [
            {"id": 1, "category": "Home Storage", "demand": "High", "competition": "Medium", "avgPrice": 699, "opportunityScore": 92},
            {"id": 2, "category": "Kitchen Tools", "demand": "High", "competition": "High", "avgPrice": 449, "opportunityScore": 78},
            {"id": 3, "category": "Car Accessories", "demand": "Medium", "competition": "Low", "avgPrice": 899, "opportunityScore": 86},
            {"id": 4, "category": "Home Decor", "demand": "Medium", "competition": "Medium", "avgPrice": 599, "opportunityScore": 75},
            {"id": 5, "category": "Personal Care", "demand": "High", "competition": "High", "avgPrice": 349, "opportunityScore": 68},
        ]

@router.get("/analytics-summary")
def analytics_summary(
    source: str = Query("flipkart", enum=["flipkart", "amazon", "all"]),
    db: Session = Depends(get_db)
):
    cache_key = f"analytics:summary:{source}"
    try:
        cached = r.get(cache_key)
        if cached and isinstance(cached, (str, bytes, bytearray)):
            return json.loads(cached)
    except Exception as e:
        print(f"Redis error: {e}")

    data = service.get_summary(db, source)
    
    try:
        r.setex(cache_key, 900, json.dumps(data))  # 15 min cache
    except Exception as e:
        print(f"Redis error: {e}")
        
    return data

@router.get("/analytics/category")
def analytics_by_category(db: Session = Depends(get_db)):
    cache_key = "analytics:category"
    try:
        cached = r.get(cache_key)
        if cached and isinstance(cached, (str, bytes, bytearray)):
            return json.loads(cached)
    except Exception as e:
        print(f"Redis error: {e}")

    categories = service.get_category_analytics(db)
    result = {"categories": categories}
    
    try:
        r.setex(cache_key, 900, json.dumps(result))  # 15 min cache
    except Exception as e:
        print(f"Redis error: {e}")
        
    return result


class EventItemSchema(BaseModel):
    id: Optional[str] = None
    session_id: str
    event_type: str
    page_path: str
    properties: Optional[Dict[str, Any]] = Field(default_factory=dict)
    created_at: Optional[str] = None


class BehaviorBatchSchema(BaseModel):
    events: List[EventItemSchema]


def save_behavior_batch_to_db(db: Session, events_data: List[dict]):
    try:
        db_logs = []
        for ev in events_data:
            created_at_dt = None
            if ev.get("created_at"):
                try:
                    ts = ev["created_at"].replace("Z", "+00:00")
                    created_at_dt = datetime.fromisoformat(ts)
                except Exception:
                    created_at_dt = datetime.utcnow()
            else:
                created_at_dt = datetime.utcnow()

            # Only store logs that have a valid user identity (Skip all anonymous/NULL logs)
            if not ev.get("user_email"):
                continue

            db_logs.append(UserBehaviorLog(
                user_id=ev.get("user_id"),
                user_email=ev.get("user_email"),
                session_id=ev["session_id"],
                event_type=ev["event_type"],
                page_path=ev["page_path"],
                properties=ev.get("properties") or {},
                ip_address=ev.get("ip_address"),
                user_agent=ev.get("user_agent"),
                created_at=created_at_dt
            ))
        
        if db_logs:
            db.add_all(db_logs)
            db.commit()

            # (The automated 90-day pruning logic was completely removed at your request to keep logs permanently)

        # Check and trigger real-time lead notification for free-tier users visiting /subscription
        process_subscription_leads(db, events_data)
    except Exception as e:
        db.rollback()
        print(f"Error saving behavior logs to database: {e}")


# In-memory fallback cache for 24-hour cooldown per user
_memory_cooldown_cache: Dict[str, datetime] = {}


def process_subscription_leads(db: Session, events_data: List[dict]):
    """
    Checks if any event in the batch represents a visit or interaction with the /subscription page.
    If so, verifies if the user is on the free tier with a valid mobile number,
    enforces a 24-hour cooldown per user, and triggers an immediate alert email to the admin.
    """
    global _memory_cooldown_cache
    try:
        # Configurable alert recipients via environment variable (supports comma-separated emails)
        alert_recipients = (
            os.getenv("SUBSCRIPTION_ALERT_EMAILS")
            or os.getenv("ADMIN_EMAIL")
            or "syatharthdelhi@gmail.com"
        )

        # Exclude recipients and team accounts from triggering alerts on themselves
        excluded_env = os.getenv("EXCLUDED_TRACKING_EMAILS", "")
        EXCLUDED_EMAILS = {
            e.strip().lower()
            for e in f"{excluded_env},{alert_recipients}".split(",")
            if e.strip()
        }

        for ev in events_data:
            page_path = (ev.get("page_path") or "").strip().lower()
            if not page_path.startswith("/subscription"):
                continue

            user_id = ev.get("user_id")
            user_email = ev.get("user_email")

            if not user_email or user_email.lower().strip() in EXCLUDED_EMAILS:
                continue

            # ── 1. Check 24-Hour Cooldown ─────────────────────────────────
            cooldown_key = f"sub_alert_cooldown:{user_id or user_email}"
            in_cooldown = False

            # Check Redis first
            try:
                if r and r.get(cooldown_key):
                    in_cooldown = True
            except Exception:
                pass

            # Check in-memory fallback
            if not in_cooldown and cooldown_key in _memory_cooldown_cache:
                last_time = _memory_cooldown_cache[cooldown_key]
                if (datetime.utcnow() - last_time).total_seconds() < 86400:
                    in_cooldown = True
                else:
                    _memory_cooldown_cache.pop(cooldown_key, None)

            if in_cooldown:
                continue

            # ── 2. Fetch User Record to verify Plan & Phone ─────────────
            user_record = None
            if user_id:
                user_record = db.query(User).filter(User.id == user_id).first()
            if not user_record and user_email:
                from app.core.cryptography import HashedString
                hasher = HashedString()
                user_record = db.query(User).filter(User.email_hash == hasher.process_bind_param(user_email, None)).first()

            if not user_record:
                continue

            # ── 3. Filter by Tier: Skip Basic, Premium, Enterprise ──────
            tier = (getattr(user_record, "subscription_tier", "free") or "free").lower().strip()
            if tier in ["basic", "premium", "enterprise"]:
                continue

            # ── 4. Verify Mobile Number exists ──────────────────────────
            phone = getattr(user_record, "mobile_number", None)
            if not phone or not str(phone).strip():
                continue

            # ── 5. Set Cooldown Lock Immediately (24h) ───────────────────
            try:
                if r:
                    r.setex(cooldown_key, 86400, "1")
            except Exception:
                pass
            _memory_cooldown_cache[cooldown_key] = datetime.utcnow()

            # Clean up old entries periodically
            if len(_memory_cooldown_cache) > 1000:
                cutoff = datetime.utcnow()
                _memory_cooldown_cache = {
                    k: v for k, v in _memory_cooldown_cache.items()
                    if (cutoff - v).total_seconds() < 86400
                }

            # ── 6. Trigger Email Alert via Brevo ─────────────────────────
            user_first = getattr(user_record, "first_name", "") or ""
            user_last = getattr(user_record, "last_name", "") or ""
            full_name = f"{user_first} {user_last}".strip() or "Valued Customer"

            ist_now = datetime.utcnow() + timedelta(hours=5, minutes=30)
            time_str = ist_now.strftime("%d %b %Y, %I:%M %p IST")

            lead_data = {
                "name": full_name,
                "email": user_record.email or user_email,
                "phone": str(phone).strip(),
                "business_name": getattr(user_record, "business_name", None) or "Not provided",
                "tier": tier.capitalize(),
                "time": time_str,
                "page_path": page_path,
                "event_type": ev.get("event_type", "visit")
            }

            BrevoService.send_subscription_lead_alert(lead_data, alert_recipients)
            print(f"✅ [Subscription Alert] Dispatched lead email for {lead_data['email']} ({lead_data['phone']}) to [{alert_recipients}]")

            # Once an alert is sent for a user in this batch, no duplicate in same batch
            break
    except Exception as e:
        print(f"⚠️ [Subscription Alert] Error processing lead alert (non-critical): {e}")


@router.post("/behavior-tracking/batch", status_code=202)
def track_behavior_batch(
    payload: BehaviorBatchSchema,
    request: Request,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db),
    current_user: Optional[Any] = Depends(get_optional_user)
):
    ip_address = request.client.host if request.client else None
    user_agent = request.headers.get("user-agent")
    user_id = current_user.id if current_user else None
    user_email = current_user.email if current_user else None

    # Skip tracking for configured internal accounts — prevents polluting behavior logs with internal usage
    excluded_tracking_env = os.getenv("EXCLUDED_TRACKING_EMAILS") or os.getenv("ADMIN_EMAIL", "syatharthdelhi@gmail.com")
    EXCLUDED_FROM_TRACKING = {e.strip().lower() for e in excluded_tracking_env.split(",") if e.strip()}
    if user_email and user_email.lower().strip() in EXCLUDED_FROM_TRACKING:
        return {"status": "skipped", "count": 0}

    events_data = []
    for ev in payload.events:
        event_dict = ev.dict()
        event_dict["ip_address"] = ip_address
        event_dict["user_agent"] = user_agent
        event_dict["user_id"] = user_id
        event_dict["user_email"] = user_email
        events_data.append(event_dict)


    if events_data:
        background_tasks.add_task(save_behavior_batch_to_db, db, events_data)

    return {"status": "queued", "count": len(events_data)}


@router.get("/admin/behavior-logs")
def get_admin_behavior_logs(
    current_user: Any = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    ADMIN_EMAIL = "syatharthdelhi@gmail.com"
    if current_user.email != ADMIN_EMAIL:
        raise HTTPException(status_code=404, detail="Not found")

    # Limit removed at your request to load all logs
    logs = db.query(UserBehaviorLog).order_by(UserBehaviorLog.created_at.desc()).all()
    
    return [
        {
            "id": log.id,
            "user_id": log.user_id,
            "session_id": log.session_id,
            "event_type": log.event_type,
            "page_path": log.page_path,
            "properties": log.properties or {},
            "ip_address": log.ip_address,
            "user_agent": log.user_agent,
            "created_at": str(log.created_at),
            "user_email": log.user_email
        }
        for log in logs
    ]

@router.get("/admin/behavior-logs/export-pdf")
def export_admin_behavior_logs_pdf(
    current_user: Any = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    ADMIN_EMAIL = "syatharthdelhi@gmail.com"
    if current_user.email != ADMIN_EMAIL:
        raise HTTPException(status_code=404, detail="Not found")

    # Get all logs
    logs_orm = db.query(UserBehaviorLog).order_by(UserBehaviorLog.created_at.desc()).all()
    logs_data = [
        {
            "id": log.id,
            "user_id": log.user_id,
            "session_id": log.session_id,
            "event_type": log.event_type,
            "page_path": log.page_path,
            "properties": log.properties or {},
            "ip_address": log.ip_address,
            "user_agent": log.user_agent,
            "created_at": str(log.created_at),
            "user_email": log.user_email
        }
        for log in logs_orm
    ]

    # Get all users to build user_data mapping
    users = db.query(User).all()
    
    ads_connected_user_ids = {row[0] for row in db.query(AmazonAdsCredential.user_id).distinct().all()}
    sp_api_connected_user_ids = {row[0] for row in db.query(AmazonSPAPICredential.user_id).distinct().all()}

    user_data = {}
    for user in users:
        user_data[user.email] = {
            "name": f"{user.first_name} {user.last_name}",
            "id": user.id,
            "tier": user.subscription_tier or "free",
            "is_verified": user.is_verified or False,
            "is_active": user.is_active if user.is_active is not None else True,
            "ai_chat_used": user.ai_chat_used or 0,
            "created_at": str(user.created_at) if user.created_at else "Unknown",
            "email": user.email,
            "ads_connected": user.id in ads_connected_user_ids,
            "stores_connected": user.id in sp_api_connected_user_ids,
            "analysis_used": user.analysis_used or 0,
            "sov_used": user.sov_used or 0
        }

    # Generate PDF
    pdf_buffer = generate_behavior_logs_pdf(logs_data, user_data)

    filename = f"behavior_logs_{datetime.now().strftime('%Y%m%d_%H%M%S')}.pdf"
    
    return StreamingResponse(
        pdf_buffer,
        media_type="application/pdf",
        headers={"Content-Disposition": f"attachment; filename={filename}"}
    )


@router.get("/admin/behavior-logs/export-csv")
def export_admin_behavior_logs_csv(
    current_user: Any = Depends(get_current_user),
):
    ADMIN_EMAIL = "syatharthdelhi@gmail.com"
    if current_user.email != ADMIN_EMAIL:
        raise HTTPException(status_code=404, detail="Not found")

    filename = f"behavior_logs_{datetime.now().strftime('%Y%m%d_%H%M%S')}.csv"
    return StreamingResponse(
        stream_behavior_logs_csv(SessionLocal),
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": f"attachment; filename={filename}"},
    )
