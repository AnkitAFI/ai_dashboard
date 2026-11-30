import logging
from typing import Optional, List
from datetime import datetime, timezone, timedelta
from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, Form, Query, status
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.api.deps import get_current_user
from app.models.pct_fk_models import PctFkTrackedItem, PctFkPriceHistory
from app.services import pct_fk_tracker_service

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/pct/flipkart", tags=["Price Comparison Tracker - Flipkart"])


class PctFkAlertUpdateRequest(BaseModel):
    alert_enabled: Optional[bool] = None
    alert_threshold: Optional[float] = None
    alert_emails: Optional[List[str]] = None
    alert_competitor_pids: Optional[List[str]] = None


@router.post("/upload")
async def pct_fk_upload(
    file: UploadFile = File(...),
    sheet_name: str = Form(default="Flipkart Products"),
    country: str = Form(default="IN"),
    current_user=Depends(get_current_user),
    db: Session = Depends(get_db),
):
    tier = getattr(current_user, "subscription_tier", "free")
    if (tier or "free").lower() == "free":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Price Comparison Tracker is available on paid plans. Please upgrade to start tracking products."
        )

    file_bytes = await file.read()
    if not file_bytes:
        raise HTTPException(
            status_code=400,
            detail="The selected file appears to be empty. Please choose a valid spreadsheet."
        )

    cleaned_sheet_name = sheet_name.strip() or "Flipkart Products"
    return pct_fk_tracker_service.process_upload(
        user_id=current_user.id,
        tier=tier,
        file_bytes=file_bytes,
        sheet_name=cleaned_sheet_name,
        country="IN",
        db=db,
    )


@router.get("/trackers")
def get_fk_trackers(
    current_user=Depends(get_current_user),
    db: Session = Depends(get_db),
):
    tier = getattr(current_user, "subscription_tier", "free")
    if (tier or "free").lower() == "free":
        raise HTTPException(
            status_code=403,
            detail="Price Comparison Tracker is available on paid plans. Please upgrade to start tracking prices."
        )
    return pct_fk_tracker_service.get_trackers_with_prices(current_user.id, db)


@router.get("/trackers/{tracker_id}")
def get_fk_tracker_detail(
    tracker_id: int,
    current_user=Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return pct_fk_tracker_service.get_tracker_detail(tracker_id, current_user.id, db)


@router.delete("/trackers/{tracker_id}")
def delete_fk_tracker(
    tracker_id: int,
    current_user=Depends(get_current_user),
    db: Session = Depends(get_db),
):
    pct_fk_tracker_service.delete_tracker(tracker_id, current_user.id, db)
    return {"success": True, "message": "Product removed successfully"}


@router.post("/trackers/{tracker_id}/refresh")
def refresh_fk_tracker(
    tracker_id: int,
    current_user=Depends(get_current_user),
    db: Session = Depends(get_db),
):
    tier = getattr(current_user, "subscription_tier", "free")
    return pct_fk_tracker_service.refresh_tracker(tracker_id, current_user.id, tier, db)


@router.patch("/trackers/{tracker_id}/alert")
def update_fk_tracker_alert(
    tracker_id: int,
    payload: PctFkAlertUpdateRequest,
    current_user=Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return pct_fk_tracker_service.update_alert(
        tracker_id=tracker_id,
        user_id=current_user.id,
        alert_enabled=payload.alert_enabled,
        alert_threshold=payload.alert_threshold,
        alert_emails=payload.alert_emails,
        alert_competitor_pids=payload.alert_competitor_pids,
        db=db,
    )


@router.get("/history/{pid}")
def get_fk_price_history(
    pid: str,
    country: str = "IN",
    days: Optional[int] = Query(default=None),
    current_user=Depends(get_current_user),
    db: Session = Depends(get_db),
):
    query = db.query(PctFkPriceHistory).filter(
        PctFkPriceHistory.pid == pid.upper().strip(),
        PctFkPriceHistory.country == country.upper().strip(),
    )
    if days and days > 0:
        cutoff = datetime.now(timezone.utc) - timedelta(days=days)
        query = query.filter(PctFkPriceHistory.recorded_at >= cutoff)

    history = query.order_by(PctFkPriceHistory.recorded_at.asc()).all()
    return {
        "pid": pid,
        "country": country,
        "history": [
            {
                "date": h.recorded_at.strftime("%Y-%m-%d"),
                "price": float(h.price) if h.price is not None else None,
            }
            for h in history if h.price is not None
        ],
    }
