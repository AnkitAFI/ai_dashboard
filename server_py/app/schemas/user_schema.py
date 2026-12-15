from pydantic import BaseModel, EmailStr, Field, ConfigDict
from typing import Optional, List, Dict
from datetime import datetime


class AttributionData(BaseModel):
    channel: Optional[str] = None
    sub_channel: Optional[str] = None
    utm_source: Optional[str] = None
    utm_medium: Optional[str] = None
    utm_campaign: Optional[str] = None
    utm_content: Optional[str] = None
    utm_term: Optional[str] = None
    gclid: Optional[str] = None
    gbraid: Optional[str] = None
    wbraid: Optional[str] = None
    gclid_captured_at: Optional[str] = None
    fbclid: Optional[str] = None
    referrer_url: Optional[str] = None
    landing_page: Optional[str] = None
    first_touch_at: Optional[str] = None
    raw_params: Optional[Dict[str, str]] = None


class UserCreate(BaseModel):
    first_name: str = Field(..., example="John")
    last_name: str = Field(..., example="Doe")
    email: EmailStr = Field(..., example="john.doe@example.com")
    password: str = Field(..., min_length=6, example="password123")
    business_name: Optional[str] = Field(None, example="My Business")
    location: Optional[str] = Field(None, example="mumbai")
    mobile_number: str
    business_interests: Optional[List[str]] = Field(default=[])
    attribution: Optional[AttributionData] = None

class UserProfileUpdate(BaseModel):
    business_name: Optional[str] = None
    location: str = Field(..., example="mumbai")
    business_interests: List[str] = Field(..., example=["electronics"])

class UserOut(BaseModel):
    id: int
    first_name: str
    last_name: str
    email: EmailStr
    business_name: Optional[str] = None
    location: Optional[str] = None
    business_interests: Optional[List[str]] = []
    mobile_number: Optional[str] = None
    created_at: datetime
    updated_at: datetime
    onboarding_completed: bool = False
    onboarding_goal: Optional[str] = None
    onboarding_marketplace: Optional[str] = None
    onboarding_details: Optional[str] = None
    seller_id: Optional[str] = None
    explorer_tour_completed: bool = False
    seller_tour_completed: bool = False
    welcome_card_dismissed: bool = False

    model_config = ConfigDict(from_attributes=True)

class OnboardingUpdate(BaseModel):
    onboarding_goal: str
    onboarding_marketplace: str
    onboarding_details: Optional[str] = None
    seller_id: Optional[str] = None

    
class UserLogin(BaseModel):
    email: EmailStr
    password: str
