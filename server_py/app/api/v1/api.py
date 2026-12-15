from fastapi import APIRouter
from app.api.v1.routes import (
    auth_router,
    amazon_review_router,
    flipkart_product_router,
    rapidapi_amazon_product_router,
    rapidapi_flipkart_product_router,
    analytics_router,
    payment_order_router,
    legacy_router,
    seller_router
)
from app.api.v1.routes.profitability_router import router as profitability_router
from app.api.v1.routes.profitability_ai_router import router as profitability_ai_router
from app.api.v1.routes.saved_products_router import router as saved_products_router
from app.api.v1.routes.comparison_router import router as comparison_router
from app.api.v1.routes.white_space import router as white_space_router
from app.api.v1.routes.keyword_tracker_router import router as keyword_tracker_router
from app.api.v1.routes.keyword_gap_router import router as keyword_gap_router
from app.api.v1.routes.onboarding_router import router as onboarding_router
from app.api.v1.routes.seller_optimizer_router import router as seller_optimizer_router
from app.api.v1.routes.rank_tracker_router import router as rank_tracker_router
from app.api.v1.routes.seller_ai_advisor_router import router as seller_ai_advisor_router
from app.api.v1.routes.festive_router import router as festive_router
from app.api.v1.routes.watchlist_router import router as watchlist_router
from app.api.v1.routes.seller_festive_router import router as seller_festive_router
from app.api.v1.routes.consent_router import router as consent_router
from app.api.v1.routes.data_router import router as data_router
from app.api.v1.routes.listing_agent_router import router as listing_agent_router

api_router = APIRouter()

api_router.include_router(auth_router, prefix="/auth", tags=["Auth"])
api_router.include_router(amazon_review_router, prefix="/amazon-reviews", tags=["Amazon Reviews"])
api_router.include_router(flipkart_product_router, prefix="/flipkart-products", tags=["Flipkart Products"])
api_router.include_router(rapidapi_amazon_product_router, tags=["RapidAPI Amazon"])
api_router.include_router(rapidapi_flipkart_product_router, tags=["RapidAPI Flipkart"])
api_router.include_router(analytics_router, tags=["Analytics"])
api_router.include_router(profitability_router, tags=["Profitability"])
api_router.include_router(profitability_ai_router, tags=["Profitability AI"])
api_router.include_router(saved_products_router)
api_router.include_router(white_space_router, prefix="/white-space", tags=["white-space"])
api_router.include_router(keyword_tracker_router)
api_router.include_router(comparison_router) 
api_router.include_router(keyword_gap_router)
api_router.include_router(onboarding_router, tags=["Onboarding"])
api_router.include_router(payment_order_router, prefix="/payments", tags=["Payment Order"])
api_router.include_router(seller_router, prefix="/seller", tags=["Seller Dashboard"])
api_router.include_router(seller_optimizer_router, tags=["AI"])
api_router.include_router(rank_tracker_router)
api_router.include_router(seller_ai_advisor_router)
api_router.include_router(festive_router)
api_router.include_router(watchlist_router)
api_router.include_router(seller_festive_router)
from app.api.v1.routes.promo_router import router as promo_router
api_router.include_router(promo_router, prefix="/promo", tags=["Promo Codes"])
api_router.include_router(consent_router)
api_router.include_router(data_router)
api_router.include_router(listing_agent_router)

from app.api.v1.routes.credentials_router import router as credentials_router
api_router.include_router(credentials_router)



from app.api.v1.routes.amazon_ads_router import router as amazon_ads_router
api_router.include_router(amazon_ads_router)

from app.api.v1.routes.amazon_ads_analytics_router import router as amazon_ads_analytics_router
api_router.include_router(amazon_ads_analytics_router)

from app.api.v1.routes.amazon_sp_api_router import router as amazon_sp_api_router
api_router.include_router(amazon_sp_api_router)

from app.api.v1.routes.amazon_sp_api_profitability_router import router as amazon_sp_api_profitability_router
api_router.include_router(amazon_sp_api_profitability_router)

from app.api.v1.routes.amazon_sp_api_reimbursement_router import router as amazon_sp_api_reimbursement_router
api_router.include_router(amazon_sp_api_reimbursement_router)

from app.api.v1.routes.amazon_sp_api_inventory import router as amazon_sp_api_inventory_router
api_router.include_router(amazon_sp_api_inventory_router)

from app.api.v1.routes.amazon_sp_api_reviews import router as amazon_sp_api_reviews_router
api_router.include_router(amazon_sp_api_reviews_router, prefix="/amazon-sp-api/reviews", tags=["Amazon SP-API Reviews"])

from app.api.v1.routes.amazon_sp_api_listings_router import router as amazon_sp_api_listings_router
api_router.include_router(amazon_sp_api_listings_router)

from app.api.v1.routes.demo_booking_router import router as demo_booking_router
api_router.include_router(demo_booking_router, prefix="/demo-bookings", tags=["Demo Bookings"])


from app.api.v1.routes.seller_service_order_router import router as seller_service_order_router
api_router.include_router(seller_service_order_router, prefix="/seller-services", tags=["Seller Setup Services"])

from app.api.v1.routes.listing_service_router import router as listing_service_router
api_router.include_router(listing_service_router, prefix="/listing-services", tags=["Listing Wallet & Services"])

from app.api.v1.routes.pct_router import router as pct_router
api_router.include_router(pct_router)
api_router.include_router(pct_router, prefix="/v1")

from app.api.v1.routes.pct_fk_router import router as pct_fk_router
api_router.include_router(pct_fk_router)
api_router.include_router(pct_fk_router, prefix="/v1")

from app.api.v1.routes.attribution_router import router as attribution_router
api_router.include_router(attribution_router)

