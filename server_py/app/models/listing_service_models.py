from sqlalchemy import (
    Boolean,
    Column,
    Integer,
    String,
    Text,
    DateTime,
    ForeignKey,
    SmallInteger,
)
from sqlalchemy.orm import relationship
from sqlalchemy.sql import func

from app.db.session import Base
from app.core.cryptography import EncryptedString, HashedString


class ListingServiceWallet(Base):
    """Isolated INR wallet dedicated exclusively to Assisted Product Listing orders."""

    __tablename__ = "listing_service_wallets"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    user_id = Column(
        Integer,
        ForeignKey("users_auth.id", ondelete="CASCADE"),
        nullable=False,
        unique=True,
        index=True,
    )
    balance_inr = Column(Integer, default=0, nullable=False)
    total_added_inr = Column(Integer, default=0, nullable=False)
    total_spent_inr = Column(Integer, default=0, nullable=False)

    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())

    auth = relationship("UserAuth", backref="listing_service_wallet")


class ListingWalletTransaction(Base):
    """Ledger for Listing Service wallet Razorpay top-ups (TOPUP) and order debits (DEBIT)."""

    __tablename__ = "listing_wallet_transactions"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    user_id = Column(
        Integer,
        ForeignKey("users_auth.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    tx_type = Column(String(20), nullable=False)  # 'TOPUP' | 'DEBIT'
    amount_inr = Column(Integer, nullable=False)
    balance_after_inr = Column(Integer, nullable=True)
    listings_count = Column(Integer, nullable=True)
    description = Column(Text, nullable=True)

    razorpay_order_id = Column(String(100), unique=True, index=True, nullable=True)
    razorpay_payment_id = Column(String(100), nullable=True)
    razorpay_signature = Column(String(256), nullable=True)
    status = Column(String(20), default="completed", nullable=False)  # 'pending' | 'completed'

    created_at = Column(DateTime(timezone=True), server_default=func.now())

    auth = relationship("UserAuth", backref="listing_wallet_transactions")


class ListingServiceOrder(Base):
    """Per-platform assisted listing order paid from wallet with admin-controlled progress."""

    __tablename__ = "listing_service_orders"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    batch_id = Column(String(64), nullable=False, index=True)
    user_id = Column(
        Integer,
        ForeignKey("users_auth.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    wallet_tx_id = Column(
        Integer,
        ForeignKey("listing_wallet_transactions.id", ondelete="SET NULL"),
        nullable=True,
    )

    platform = Column(String(30), nullable=False, index=True)  # 'amazon' | 'flipkart' | 'meesho'
    listings_bought = Column(Integer, nullable=False)
    listings_done = Column(Integer, default=0, nullable=False)
    rate_per_listing = Column(Integer, nullable=False)  # 50 (<=100) or 25 (>100)
    amount_inr = Column(Integer, nullable=False)

    # DPDP / GDPR Encrypted PII (AES-256-GCM)
    contact_full_name = Column(EncryptedString(), nullable=True)
    contact_mobile = Column(EncryptedString(), nullable=True)
    contact_mobile_hash = Column(HashedString(255), index=True, nullable=True)
    notes = Column(Text, nullable=True)

    # DPDP / GDPR Compliance & Legal Audit
    ip_hash = Column(HashedString(255), nullable=True)
    user_agent = Column(Text, nullable=True)
    terms_version = Column(String(30), default="v1.0_listing_terms")
    consent_agreed = Column(Boolean, default=True)

    status = Column(String(20), default="pending", nullable=False)  # 'pending' | 'in_progress' | 'completed'
    key_version = Column(SmallInteger, default=1)

    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())
    completed_at = Column(DateTime(timezone=True), nullable=True)

    auth = relationship("UserAuth", backref="listing_service_orders")
