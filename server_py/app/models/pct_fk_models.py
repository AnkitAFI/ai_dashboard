from sqlalchemy import (
    Column, Integer, BigInteger, String, Text, Boolean,
    Numeric, DateTime, ForeignKey, UniqueConstraint
)
from sqlalchemy.sql import func
from sqlalchemy.dialects.postgresql import ARRAY, JSONB
from app.db.session import Base


class PctFkTrackedItem(Base):
    __tablename__ = "pct_fk_tracked_items"

    id                    = Column(Integer, primary_key=True, autoincrement=True)
    user_id               = Column(Integer, ForeignKey("users_auth.id", ondelete="CASCADE"), nullable=False, index=True)
    sheet_name            = Column(Text)
    our_pid               = Column(String(64), nullable=False, index=True)
    competitor_pids       = Column(ARRAY(Text), nullable=False)
    alert_competitor_pids = Column(ARRAY(Text), default=list)
    country               = Column(String(5), default="IN", nullable=False)
    alert_enabled         = Column(Boolean, default=False, nullable=False)
    alert_threshold       = Column(Numeric(5, 2), default=5.0)
    alert_emails          = Column(ARRAY(Text))
    is_active             = Column(Boolean, default=True, nullable=False)
    created_at            = Column(DateTime(timezone=True), server_default=func.now())
    updated_at            = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())

    __table_args__ = (UniqueConstraint("user_id", "our_pid", name="uq_pct_fk_user_our_pid"),)


class PctFkPriceSnapshot(Base):
    __tablename__ = "pct_fk_price_snapshots"

    id            = Column(Integer, primary_key=True, autoincrement=True)
    pid           = Column(String(64), nullable=False, index=True)
    country       = Column(String(5), default="IN", nullable=False)
    product_title = Column(Text)
    slug_query    = Column(Text)
    brand         = Column(String(200))
    product_price = Column(Numeric(12, 2))
    product_mrp   = Column(Numeric(12, 2))
    currency      = Column(String(10), default="INR")
    product_photo = Column(Text)
    product_url   = Column(Text)
    availability  = Column(Text)
    key_specs     = Column(JSONB)
    star_rating   = Column(Numeric(3, 1))
    num_ratings   = Column(Integer)
    review_count  = Column(Integer)
    item_id       = Column(String(100))
    listing_id    = Column(String(100))
    fetched_at    = Column(DateTime(timezone=True), server_default=func.now(), index=True)
    raw_data      = Column(JSONB)

    __table_args__ = (UniqueConstraint("pid", "country", name="uq_pct_fk_snap_pid_country"),)


class PctFkPriceHistory(Base):
    __tablename__ = "pct_fk_price_history"

    id          = Column(BigInteger, primary_key=True, autoincrement=True)
    pid         = Column(String(64), nullable=False, index=True)
    country     = Column(String(5), default="IN", nullable=False)
    price       = Column(Numeric(12, 2))
    recorded_at = Column(DateTime(timezone=True), server_default=func.now(), index=True)


class PctFkAlertLog(Base):
    __tablename__ = "pct_fk_alert_logs"

    id            = Column(Integer, primary_key=True, autoincrement=True)
    tracker_id    = Column(Integer, ForeignKey("pct_fk_tracked_items.id", ondelete="CASCADE"), nullable=False, index=True)
    user_id       = Column(Integer, ForeignKey("users_auth.id", ondelete="CASCADE"), nullable=False, index=True)
    trigger_pid   = Column(String(64), nullable=False)
    our_price     = Column(Numeric(12, 2))
    their_price   = Column(Numeric(12, 2))
    diff_pct      = Column(Numeric(5, 2))
    email_sent_to = Column(ARRAY(Text))
    sent_at       = Column(DateTime(timezone=True), server_default=func.now())
