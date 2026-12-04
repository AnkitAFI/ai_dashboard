from datetime import datetime
from typing import Any, Dict, List, Optional
from pydantic import BaseModel, Field


class TemplateCreateRequest(BaseModel):
    template_name: str = Field(..., min_length=2, max_length=120)
    product_type: Optional[str] = Field(None, max_length=150)
    defaults: Dict[str, Any] = Field(default_factory=dict)


class KeywordOptimizeRequest(BaseModel):
    title: str = ""
    brand: str = ""
    bullets: List[str] = Field(default_factory=list)
    raw_keywords: str = ""
    max_bytes: int = Field(250, ge=50, le=500)


class DraftUpsertRequest(BaseModel):
    sku: str = Field(..., min_length=1, max_length=100)
    asin: Optional[str] = Field(None, max_length=32)
    listing_mode: str = Field("NEW_PRODUCT", pattern="^(NEW_PRODUCT|OFFER_ONLY|VARIATION_PARENT|VARIATION_CHILD)$")
    parent_sku: Optional[str] = Field(None, max_length=100)
    product_type: str = Field(..., min_length=1, max_length=150)
    form_data: Dict[str, Any] = Field(default_factory=dict)
    media_urls: List[str] = Field(default_factory=list)


class VariationRowInput(BaseModel):
    sku: str = Field(..., min_length=1, max_length=100)
    color: Optional[str] = None
    size: Optional[str] = None
    variant_attributes: Dict[str, Any] = Field(default_factory=dict)
    external_id: Optional[str] = None
    external_id_type: Optional[str] = "ean"
    price: float = Field(..., gt=0)
    mrp: float = Field(..., gt=0)
    quantity: int = Field(0, ge=0)


class VariationBuildRequest(BaseModel):
    parent_sku: str = Field(..., min_length=1, max_length=100)
    product_type: str = Field(..., min_length=1, max_length=150)
    variation_theme: str = Field(..., min_length=1, max_length=120)
    base_form_data: Dict[str, Any] = Field(default_factory=dict)
    media_urls: List[str] = Field(default_factory=list)
    children: List[VariationRowInput] = Field(..., min_length=1, max_length=100)


class VariationScheduleRequest(VariationBuildRequest):
    scheduled_at: datetime
    user_timezone: str = Field("Asia/Kolkata", max_length=64)


class FeesEstimateRequest(BaseModel):
    asin: Optional[str] = None
    sku: Optional[str] = None
    listing_price: float = Field(..., gt=0)
    shipping_price: float = Field(0.0, ge=0)
    is_fba: bool = True


class QuickPatchItemRequest(BaseModel):
    product_type: str = Field(..., min_length=1, max_length=150)
    price: Optional[float] = Field(None, gt=0)
    mrp: Optional[float] = Field(None, gt=0)
    quantity: Optional[int] = Field(None, ge=0)
    fulfillment_channel: Optional[str] = None
    handling_time: Optional[int] = Field(None, ge=1, le=30)
    title: Optional[str] = None
    description: Optional[str] = None
    bullets: Optional[List[str]] = None
    generic_keyword: Optional[str] = None
    main_image_url: Optional[str] = None
    extra_attributes: Dict[str, Any] = Field(default_factory=dict)


class ScheduleListingRequest(BaseModel):
    scheduled_at: datetime
    user_timezone: str = Field("Asia/Kolkata", max_length=64)
    action_type: str = Field("PUT_LISTING", pattern="^(PUT_LISTING|PATCH_LISTING|DELETE_LISTING|PRICE_STOCK_PATCH)$")
    patch_data: Optional[QuickPatchItemRequest] = None


class SchedulePatchDirectRequest(BaseModel):
    sku: str = Field(..., min_length=1, max_length=100)
    scheduled_at: datetime
    user_timezone: str = Field("Asia/Kolkata", max_length=64)
    patch_data: QuickPatchItemRequest


class RescheduleRequest(BaseModel):
    scheduled_at: datetime
    user_timezone: str = Field("Asia/Kolkata", max_length=64)
