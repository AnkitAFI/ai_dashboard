 
# #!/usr/bin/env python3
# """
# RapidAPI Amazon Data Collector with FIXED Analytics
# Now calculates realistic price ranges and sales predictions
# """
 
# import os
# import sys
# import time
# import json
# import csv
# import logging
# import re
# from datetime import datetime
# from typing import Dict, List, Optional, Tuple
# from dotenv import load_dotenv
 
# try:
#     import psycopg2
#     from psycopg2.extras import execute_values, Json
#     DB_AVAILABLE = True
# except Exception:
#     DB_AVAILABLE = False
 
# # Import your RapidAPI client
# try:
#     from rest_client import RapidAPIClient
# except Exception:
#     import http.client
#     class RapidAPIClient:
#         def __init__(self, api_key: str, host: str):
#             self.api_key = api_key
#             self.host = host
#             self.headers = {'x-rapidapi-key': api_key, 'x-rapidapi-host': host}
#         def _make_request(self, endpoint: str, method: str = "GET") -> Optional[Dict]:
#             try:
#                 conn = http.client.HTTPSConnection(self.host, timeout=30)
#                 conn.request(method, endpoint, headers=self.headers)
#                 resp = conn.getresponse()
#                 data = resp.read()
#                 if resp.status == 200:
#                     return json.loads(data.decode("utf-8"))
#                 else:
#                     logging.error(f"RapidAPI HTTP {resp.status}: {data[:500]}")
#                     return None
#             except Exception as e:
#                 logging.error(f"RapidAPI error: {e}")
#                 return None
#             finally:
#                 try:
#                     conn.close()
#                 except:
#                     pass
#         def get_products_by_category(self, category_id: str, page: int = 1, country: str = "IN",
#                                      sort_by: str = "RELEVANCE", product_condition: str = "ALL",
#                                      is_prime: str = "false", deals_and_discounts: str = "NONE"):
#             endpoint = (f"/products-by-category?category_id={category_id}&page={page}"
#                         f"&country={country}&sort_by={sort_by}&product_condition={product_condition}"
#                         f"&is_prime={is_prime}&deals_and_discounts={deals_and_discounts}")
#             return self._make_request(endpoint, method="GET")
 
# logging.basicConfig(level=logging.INFO,
#                     format="%(asctime)s - %(levelname)s - %(message)s",
#                     handlers=[
#                         logging.FileHandler("rapidapi_amazon.log", encoding="utf-8"),
#                         logging.StreamHandler(sys.stdout)
#                     ])
# logger = logging.getLogger(__name__)
 
 
# class ProductAnalytics:
#     """FIXED: Calculate intelligent product analytics"""
   
#     @staticmethod
#     def parse_sales_volume(sales_text: str) -> Optional[float]:
#         """Parse sales volume - FIXED multiplier logic"""
#         if not sales_text:
#             return None
#         try:
#             text = str(sales_text).upper()
#             match = re.search(r'(\d+\.?\d*)', text)
#             if not match:
#                 return None
#             number = float(match.group(1))
#             # FIXED: Check M before K to prevent wrong multiplication
#             if 'M' in text:
#                 number *= 1_000_000
#             elif 'K' in text:
#                 number *= 1_000
#             return number
#         except:
#             return None
   
#     @staticmethod
#     def calculate_price_range(current_price: Optional[float],
#                             original_price: Optional[float]) -> Tuple[Optional[float], Optional[float], Optional[float]]:
#         """Calculate realistic price range"""
#         if not current_price:
#             return None, None, None
       
#         current = float(current_price)
#         original = float(original_price) if original_price else None
#         discount_margin = 0.15  # 15% typical variance
       
#         if original and original > current:
#             # Discounted product
#             avg_price = (current + original) / 2
#             min_price = max(current * (1 - discount_margin), 1.0)
#             max_price = original
#         else:
#             # No discount info
#             avg_price = current
#             min_price = max(current * (1 - discount_margin), 1.0)
#             max_price = current * (1 + discount_margin)
       
#         return (round(avg_price, 2), round(min_price, 2), round(max_price, 2))
   
#     @staticmethod
#     def estimate_sales_range(current_sales: Optional[float],
#                            is_best_seller: bool = False,
#                            is_prime: bool = False) -> Tuple[Optional[float], Optional[float], Optional[float]]:
#         """Estimate sales range based on product attributes"""
#         if not current_sales:
#             return None, None, None
       
#         sales = float(current_sales)
       
#         # Variance based on product type
#         if is_best_seller:
#             variance = 0.50  # Bestsellers have volatile sales
#         elif is_prime:
#             variance = 0.30  # Prime products are stable
#         else:
#             variance = 0.20  # Regular products
       
#         avg_sales = sales
#         min_sales = sales * (1 - variance)
#         max_sales = sales * (1 + variance)
       
#         return (round(avg_sales, 2), round(min_sales, 2), round(max_sales, 2))
 
 
# class Config:
#     def __init__(self):
#         load_dotenv()
#         self.DATABASE_URL = os.getenv("DATABASE_URL")
#         self.RAPIDAPI_KEY = os.getenv("RAPIDAPI_KEY")
#         self.RAPIDAPI_HOST = os.getenv("RAPIDAPI_HOST", "real-time-amazon-data.p.rapidapi.com")
#         self.COUNTRY = os.getenv("COUNTRY", "IN")
#         self.SORT_BY = os.getenv("SORT_BY", "RELEVANCE")
#         self.PRODUCT_CONDITION = os.getenv("PRODUCT_CONDITION", "ALL")
#         self.IS_PRIME = os.getenv("IS_PRIME", "false")
#         self.DEALS_AND_DISCOUNTS = os.getenv("DEALS_AND_DISCOUNTS", "NONE")
#         self.MAX_PAGES = int(os.getenv("MAX_PAGES", "5"))
#         self.OUTPUT_DIR = os.getenv("OUTPUT_DIR", "data_output")
#         self.DB_CONNECT_TIMEOUT = int(os.getenv("DB_CONNECT_TIMEOUT", "10"))
#         self.DB_MAX_RETRIES = int(os.getenv("DB_MAX_RETRIES", "3"))
#         self.CATEGORIES = self._load_categories()
#         if not self.RAPIDAPI_KEY:
#             raise ValueError("Missing RAPIDAPI_KEY")
#         logger.info("[CONFIG] ✓ Loaded")
 
#     def _load_categories(self):
#         categories_env = os.getenv("CATEGORIES")
#         if categories_env:
#             categories = {}
#             for cat in categories_env.split(","):
#                 if ":" in cat:
#                     cat_id, cat_name = cat.split(":", 1)
#                     categories[cat_id.strip()] = cat_name.strip()
#             return categories
#         return {
#             "1350380031": "Baby Products",
#             "976419031": "Electronics",
#             "976392031": "Computers & Accessories",
#             "1389401031": "Cell Phones",
#             "1350387031": "Toys & Games",
#             "1350384031": "Health & Personal Care"
#         }
 
 
# class Database:
#     def __init__(self, url: str, timeout: int = 10, max_retries: int = 3):
#         self.url = url
#         self.timeout = timeout
#         self.max_retries = max_retries
#         self.conn = None
#         self.available = False
 
#     def connect(self) -> bool:
#         if not self.url or not DB_AVAILABLE:
#             logger.warning("[DB] Not available")
#             return False
#         for attempt in range(1, self.max_retries + 1):
#             try:
#                 logger.info(f"[DB] Connecting ({attempt}/{self.max_retries})...")
#                 self.conn = psycopg2.connect(self.url, connect_timeout=self.timeout)
#                 self.conn.autocommit = False
#                 self.available = True
#                 logger.info("[DB] ✓ Connected")
#                 return True
#             except Exception as e:
#                 logger.error(f"[DB] Error: {e}")
#                 if attempt < self.max_retries:
#                     time.sleep(attempt * 2)
#         return False
 
#     def disconnect(self):
#         if self.conn:
#             try:
#                 self.conn.close()
#             except:
#                 pass
#             self.conn = None
#             self.available = False
#             logger.info("[DB] Disconnected")
 
#     def create_tables(self) -> bool:
#         if not self.available:
#             return False
       
#         create_sql = """
#         CREATE TABLE IF NOT EXISTS rapidapi_amazon_products (
#             id SERIAL PRIMARY KEY,
#             asin VARCHAR(50) NOT NULL,
#             category_id VARCHAR(50),
#             category_name VARCHAR(200),
#             product_title TEXT,
#             product_url TEXT,
#             product_photo TEXT,
#             product_price TEXT,
#             product_price_numeric DECIMAL(10,2),
#             product_original_price TEXT,
#             product_original_price_numeric DECIMAL(10,2),
#             product_star_rating TEXT,
#             product_star_rating_numeric DECIMAL(3,2),
#             product_num_ratings INTEGER,
#             is_best_seller BOOLEAN DEFAULT FALSE,
#             is_amazon_choice BOOLEAN DEFAULT FALSE,
#             is_prime BOOLEAN DEFAULT FALSE,
#             sales_volume TEXT,
#             country VARCHAR(10),
#             raw_data JSONB,
           
#             -- Analytics columns
#             avg_price DECIMAL(10,2),
#             min_price DECIMAL(10,2),
#             max_price DECIMAL(10,2),
#             avg_sales_volume DECIMAL(15,2),
#             min_sales_volume DECIMAL(15,2),
#             max_sales_volume DECIMAL(15,2),
           
#             created_at TIMESTAMPTZ DEFAULT now(),
#             updated_at TIMESTAMPTZ DEFAULT now(),
#             UNIQUE (asin, category_id, country)
#         );
       
#         CREATE INDEX IF NOT EXISTS idx_rapidapi_asin ON rapidapi_amazon_products(asin);
#         CREATE INDEX IF NOT EXISTS idx_rapidapi_category ON rapidapi_amazon_products(category_id);
#         """
       
#         alter_sql = """
#         DO $$
#         BEGIN
#             ALTER TABLE rapidapi_amazon_products
#             ADD COLUMN IF NOT EXISTS min_sales_volume DECIMAL(15,2),
#             ADD COLUMN IF NOT EXISTS max_sales_volume DECIMAL(15,2);
#         END $$;
#         """
       
#         try:
#             with self.conn.cursor() as cur:
#                 cur.execute(create_sql)
#                 cur.execute(alter_sql)
#             self.conn.commit()
#             logger.info("[DB] ✓ Tables ready")
#             return True
#         except Exception as e:
#             logger.error(f"[DB] Table error: {e}")
#             if self.conn:
#                 self.conn.rollback()
#             return False
 
#     def save_products(self, products: List[Dict]) -> int:
#         """Save products with FIXED analytics"""
#         if not self.available or not products:
#             return 0
 
#         tuples = []
#         for p in products:
#             try:
#                 # FIXED: Calculate analytics properly
#                 current_price = p.get("product_price_numeric")
#                 original_price = p.get("product_original_price_numeric")
               
#                 # Price analytics
#                 avg_price, min_price, max_price = ProductAnalytics.calculate_price_range(
#                     current_price, original_price
#                 )
               
#                 # Sales analytics - FIXED parsing
#                 current_sales = ProductAnalytics.parse_sales_volume(p.get("sales_volume"))
#                 avg_sales, min_sales, max_sales = ProductAnalytics.estimate_sales_range(
#                     current_sales,
#                     p.get("is_best_seller", False),
#                     p.get("is_prime", False)
#                 )
               
#                 tuples.append((
#                     p.get("asin"),
#                     p.get("category_id"),
#                     p.get("category_name"),
#                     p.get("product_title"),
#                     p.get("product_url"),
#                     p.get("product_photo"),
#                     p.get("product_price"),
#                     p.get("product_price_numeric"),
#                     p.get("product_original_price"),
#                     p.get("product_original_price_numeric"),
#                     p.get("product_star_rating"),
#                     p.get("product_star_rating_numeric"),
#                     int(p.get("product_num_ratings")) if p.get("product_num_ratings") not in (None, "") else None,
#                     bool(p.get("is_best_seller", False)),
#                     bool(p.get("is_amazon_choice", False)),
#                     bool(p.get("is_prime", False)),
#                     p.get("sales_volume"),
#                     p.get("country"),
#                     Json(p.get("raw_data", {})),
#                     avg_price, min_price, max_price,
#                     avg_sales, min_sales, max_sales
#                 ))
#             except Exception as e:
#                 logger.debug(f"[DB] Skip product {p.get('asin')}: {e}")
#                 continue
 
#         if not tuples:
#             return 0
 
#         insert_sql = """
#         INSERT INTO rapidapi_amazon_products (
#             asin, category_id, category_name, product_title, product_url,
#             product_photo, product_price, product_price_numeric,
#             product_original_price, product_original_price_numeric,
#             product_star_rating, product_star_rating_numeric,
#             product_num_ratings, is_best_seller, is_amazon_choice,
#             is_prime, sales_volume, country, raw_data,
#             avg_price, min_price, max_price,
#             avg_sales_volume, min_sales_volume, max_sales_volume
#         )
#         VALUES %s
#         ON CONFLICT (asin, category_id, country) DO UPDATE
#         SET
#             product_price = EXCLUDED.product_price,
#             product_price_numeric = EXCLUDED.product_price_numeric,
#             avg_price = EXCLUDED.avg_price,
#             min_price = EXCLUDED.min_price,
#             max_price = EXCLUDED.max_price,
#             avg_sales_volume = EXCLUDED.avg_sales_volume,
#             min_sales_volume = EXCLUDED.min_sales_volume,
#             max_sales_volume = EXCLUDED.max_sales_volume,
#             updated_at = now()
#         ;
#         """
#         try:
#             with self.conn.cursor() as cur:
#                 execute_values(cur, insert_sql, tuples, page_size=100)
#             self.conn.commit()
#             logger.info(f"[DB] ✓ Saved {len(tuples)} products with analytics")
#             return len(tuples)
#         except Exception as e:
#             logger.error(f"[DB] Save error: {e}")
#             if self.conn:
#                 self.conn.rollback()
#             return 0
 
#     def get_stats(self):
#         if not self.available:
#             return None
#         try:
#             with self.conn.cursor() as cur:
#                 cur.execute("""
#                     SELECT COUNT(*) as total,
#                            COUNT(DISTINCT asin) as unique_asins,
#                            COUNT(DISTINCT category_id) as categories,
#                            AVG(avg_price) as overall_avg_price,
#                            AVG(avg_sales_volume) as overall_avg_sales
#                     FROM rapidapi_amazon_products
#                     WHERE country = %s
#                 """, ('IN',))
#                 r = cur.fetchone()
#             return {
#                 "total": r[0],
#                 "unique_asins": r[1],
#                 "categories": r[2],
#                 "avg_price": float(r[3]) if r[3] else None,
#                 "avg_sales": float(r[4]) if r[4] else None
#             }
#         except:
#             return None
 
 
# class AmazonDataCollector:
#     def __init__(self, config: Config):
#         self.config = config
#         self.api = RapidAPIClient(config.RAPIDAPI_KEY, config.RAPIDAPI_HOST)
#         self.db = Database(config.DATABASE_URL, config.DB_CONNECT_TIMEOUT, config.DB_MAX_RETRIES)
 
#     def _parse_price(self, price_str) -> Optional[float]:
#         if not price_str:
#             return None
#         try:
#             return float(re.sub(r'[^\d.]', '', str(price_str)))
#         except:
#             return None
 
#     def _parse_rating(self, rating_str) -> Optional[float]:
#         if not rating_str:
#             return None
#         try:
#             match = re.search(r'(\d+(\.\d+)?)', str(rating_str))
#             return float(match.group(1)) if match else None
#         except:
#             return None
 
#     def extract_products(self, response: Dict, category_id: str, category_name: str) -> List[Dict]:
#         products = []
#         if not response or response.get("status") != "OK":
#             return products
       
#         for item in response.get("data", {}).get("products", []):
#             if not item.get("asin"):
#                 continue
#             products.append({
#                 "asin": item.get("asin"),
#                 "category_id": category_id,
#                 "category_name": category_name,
#                 "product_title": item.get("product_title"),
#                 "product_url": item.get("product_url"),
#                 "product_photo": item.get("product_photo"),
#                 "product_price": item.get("product_price"),
#                 "product_price_numeric": self._parse_price(item.get("product_price")),
#                 "product_original_price": item.get("product_original_price"),
#                 "product_original_price_numeric": self._parse_price(item.get("product_original_price")),
#                 "product_star_rating": item.get("product_star_rating"),
#                 "product_star_rating_numeric": self._parse_rating(item.get("product_star_rating")),
#                 "product_num_ratings": item.get("product_num_ratings", 0),
#                 "is_best_seller": item.get("is_best_seller", False),
#                 "is_amazon_choice": item.get("is_amazon_choice", False),
#                 "is_prime": item.get("is_prime", False),
#                 "sales_volume": item.get("sales_volume"),
#                 "country": self.config.COUNTRY,
#                 "raw_data": item
#             })
#         return products
 
#     def collect_category(self, category_id: str, category_name: str):
#         logger.info(f"\n{'='*70}\n[COLLECT] {category_name}")
#         total = 0
#         for page in range(1, self.config.MAX_PAGES + 1):
#             logger.info(f"[PAGE] {page}/{self.config.MAX_PAGES}...")
#             response = self.api.get_products_by_category(
#                 category_id=category_id, page=page, country=self.config.COUNTRY
#             )
#             if not response:
#                 break
#             products = self.extract_products(response, category_id, category_name)
#             if not products:
#                 break
#             saved = self.db.save_products(products)
#             total += saved
#             if saved > 0:
#                 logger.info(f"[SAVED] ✓ {saved} products")
#             if page < self.config.MAX_PAGES:
#                 time.sleep(2)
#         logger.info(f"[RESULT] {total} products saved")
#         return {"success": total > 0, "count": total}
 
#     def collect_all(self):
#         results = []
#         logger.info("[START] Collection starting")
#         if self.db.connect() and self.db.create_tables():
#             logger.info("[MODE] Using DATABASE")
#         else:
#             logger.error("[FATAL] Database required")
#             return results
 
#         for i, (cat_id, cat_name) in enumerate(self.config.CATEGORIES.items(), 1):
#             logger.info(f"\n[PROGRESS] Category {i}/{len(self.config.CATEGORIES)}")
#             res = self.collect_category(cat_id, cat_name)
#             results.append(res)
#             if i < len(self.config.CATEGORIES):
#                 time.sleep(3)
#         return results
 
 
# def main():
#     try:
#         cfg = Config()
#         collector = AmazonDataCollector(cfg)
#         results = collector.collect_all()
 
#         stats = collector.db.get_stats()
#         if stats:
#             logger.info(f"\n[STATS] Products: {stats['total']}, ASINs: {stats['unique_asins']}")
#             if stats.get('avg_price'):
#                 logger.info(f"[ANALYTICS] Avg Price: ₹{stats['avg_price']:.2f}")
#             if stats.get('avg_sales'):
#                 logger.info(f"[ANALYTICS] Avg Sales: {stats['avg_sales']:,.0f}")
 
#         total = sum(r.get("count", 0) for r in results)
#         logger.info(f"[COMPLETE] {total} products collected")
 
#     except KeyboardInterrupt:
#         logger.info("\n[STOP] Interrupted")
#     except Exception as e:
#         logger.error(f"[ERROR] {e}", exc_info=True)
#     finally:
#         try:
#             collector.db.disconnect()
#         except:
#             pass
 
 
# if __name__ == "__main__":
#     main()
 
import os
import sys
import time
import json
import html
import logging
import re
from datetime import datetime
from typing import Dict, List, Optional, Tuple
from dotenv import load_dotenv
 
try:
    import psycopg2
    from psycopg2.extras import execute_values, Json
    DB_AVAILABLE = True
except Exception:
    DB_AVAILABLE = False
 
try:
    import http.client
   
    class RapidAPIClient:
        def __init__(self, api_key: str, host: str):
            self.api_key = api_key
            self.host = host
            self.headers = {'x-rapidapi-key': api_key, 'x-rapidapi-host': host}
       
        def _make_request(self, endpoint: str, method: str = "GET") -> Optional[Dict]:
            try:
                conn = http.client.HTTPSConnection(self.host, timeout=30)
                conn.request(method, endpoint, headers=self.headers)
                resp = conn.getresponse()
                data = resp.read()
                if resp.status == 200:
                    return json.loads(data.decode("utf-8"))
                else:
                    logging.error(f"RapidAPI HTTP {resp.status}: {data[:500]}")
                    return None
            except Exception as e:
                logging.error(f"RapidAPI error: {e}")
                return None
            finally:
                try:
                    conn.close()
                except:
                    pass
       
        # Amazon methods
        def get_amazon_products_by_category(self, category_id: str, page: int = 1, country: str = "IN",
                                           sort_by: str = "NEWEST", product_condition: str = "ALL",
                                           is_prime: str = "false", deals_and_discounts: str = "NONE"):
            endpoint = (f"/products-by-category?category_id={category_id}&page={page}"
                       f"&country={country}&sort_by={sort_by}&product_condition={product_condition}"
                       f"&is_prime={is_prime}&deals_and_discounts={deals_and_discounts}")
            return self._make_request(endpoint, method="GET")
       
        # Flipkart methods
        def get_flipkart_products_by_category(self, category_id: str, page: int = 1, sort_by: str = "NEWEST"):
            """Fetch Flipkart products by category ID (BASIC plan compatible)"""
            from urllib.parse import quote
            # URL encode the category ID (handles commas and special chars)
            encoded_cat = quote(category_id, safe='')
            endpoint = f"/products-by-category?categoryId={encoded_cat}&page={page}&sortBy={sort_by}"
            return self._make_request(endpoint, method="GET")
       
        def get_flipkart_subcategories(self, category_id: str):
            """Fetch Flipkart subcategories to discover more category IDs"""
            endpoint = f"/sub-categories?categoryId={category_id}"
            return self._make_request(endpoint, method="GET")
       
        def get_flipkart_product_details(self, pid: str, pincode: str = "400001"):
            """Fetch single Flipkart product details (optional - for enrichment)"""
            endpoint = f"/product-details?pid={pid}&pincode={pincode}"
            return self._make_request(endpoint, method="GET")
       
except Exception as e:
    logging.error(f"Failed to load API client: {e}")
 
logging.basicConfig(level=logging.INFO,
                    format="%(asctime)s - %(levelname)s - %(message)s",
                    handlers=[
                        logging.FileHandler("multi_platform_collector.log", encoding="utf-8"),
                        logging.StreamHandler(sys.stdout)
                    ])
logger = logging.getLogger(__name__)
 
 
class ProductAnalytics:
    """Calculate intelligent product analytics"""
   
    @staticmethod
    def parse_sales_volume(sales_text: str) -> Optional[float]:
        """Parse sales volume - FIXED multiplier logic"""
        if not sales_text:
            return None
        try:
            text = str(sales_text).upper()
            match = re.search(r'(\d+\.?\d*)', text)
            if not match:
                return None
            number = float(match.group(1))
            if 'M' in text:
                number *= 1_000_000
            elif 'K' in text:
                number *= 1_000
            return number
        except:
            return None
   
    @staticmethod
    def calculate_price_range(current_price: Optional[float],
                            original_price: Optional[float]) -> Tuple[Optional[float], Optional[float], Optional[float]]:
        """Calculate realistic price range"""
        if not current_price:
            return None, None, None
       
        current = float(current_price)
        original = float(original_price) if original_price else None
        discount_margin = 0.15
       
        if original and original > current:
            avg_price = (current + original) / 2
            min_price = max(current * (1 - discount_margin), 1.0)
            max_price = original
        else:
            avg_price = current
            min_price = max(current * (1 - discount_margin), 1.0)
            max_price = current * (1 + discount_margin)
       
        return (round(avg_price, 2), round(min_price, 2), round(max_price, 2))
   
    @staticmethod
    def estimate_sales_range(current_sales: Optional[float],
                           is_best_seller: bool = False,
                           is_prime: bool = False) -> Tuple[Optional[float], Optional[float], Optional[float]]:
        """Estimate sales range based on product attributes"""
        if not current_sales:
            return None, None, None
       
        sales = float(current_sales)
       
        if is_best_seller:
            variance = 0.50
        elif is_prime:
            variance = 0.30
        else:
            variance = 0.20
       
        avg_sales = sales
        min_sales = sales * (1 - variance)
        max_sales = sales * (1 + variance)
       
        return (round(avg_sales, 2), round(min_sales, 2), round(max_sales, 2))
   
    @staticmethod
    def estimate_flipkart_sales(rating_count: Optional[int],
                               review_count: Optional[int],
                               star_rating: Optional[float],
                               price: Optional[float]) -> Optional[float]:
        """
        Estimate Flipkart sales using industry-standard conversion metrics
       
        Industry benchmarks:
        - Review Rate: 1-5% of buyers leave reviews
        - Rating Rate: 10-20% of buyers leave ratings
        - Conversion multiplier varies by price range and rating quality
        """
        if not rating_count and not review_count:
            return None
       
        # Base conversion rates (conservative estimates)
        RATING_TO_SALES_RATE = 0.15  # 15% of buyers rate (industry avg: 10-20%)
        REVIEW_TO_SALES_RATE = 0.03  # 3% of buyers review (industry avg: 1-5%)
       
        estimated_sales = 0
       
        # Method 1: Estimate from rating count (more reliable)
        if rating_count:
            base_from_ratings = rating_count / RATING_TO_SALES_RATE
           
            # Adjustment factor based on product rating quality
            rating_multiplier = 1.0
            if star_rating:
                if star_rating >= 4.5:
                    rating_multiplier = 1.3  # High-rated products sell more
                elif star_rating >= 4.0:
                    rating_multiplier = 1.15
                elif star_rating >= 3.5:
                    rating_multiplier = 1.0
                elif star_rating >= 3.0:
                    rating_multiplier = 0.85
                else:
                    rating_multiplier = 0.6  # Low-rated products sell less
           
            estimated_sales = base_from_ratings * rating_multiplier
       
        # Method 2: Cross-validate with review count if available
        if review_count and review_count > 0:
            base_from_reviews = review_count / REVIEW_TO_SALES_RATE
           
            # If both metrics available, use weighted average
            if estimated_sales > 0:
                # Ratings are generally more reliable (70% weight)
                estimated_sales = (estimated_sales * 0.7) + (base_from_reviews * 0.3)
            else:
                estimated_sales = base_from_reviews
       
        # Price-based adjustment (optional but adds accuracy)
        if price and estimated_sales > 0:
            if price < 500:  # Budget products
                estimated_sales *= 1.2  # Higher volume
            elif price < 2000:  # Mid-range
                estimated_sales *= 1.0
            elif price < 10000:  # Premium
                estimated_sales *= 0.8
            else:  # Luxury
                estimated_sales *= 0.6  # Lower volume, higher value
       
        return round(estimated_sales, 2) if estimated_sales > 0 else None
 
 
class Config:
    def __init__(self):
        load_dotenv()
        self.DATABASE_URL = os.getenv("DATABASE_URL")
       
        # Amazon API configuration (using your existing variable names)
        self.RAPIDAPI_KEY = os.getenv("RAPIDAPI_KEY")
        self.RAPIDAPI_HOST = os.getenv("RAPIDAPI_HOST", "real-time-amazon-data.p.rapidapi.com")
       
        # Flipkart API configuration
        self.FLIPKART_RAPIDAPI_KEY = os.getenv("FLIPKART_RAPIDAPI_KEY")
        self.FLIPKART_RAPIDAPI_HOST = os.getenv("FLIPKART_RAPIDAPI_HOST", "real-time-flipkart-data2.p.rapidapi.com")
       
        self.COUNTRY = os.getenv("COUNTRY", "IN")
        self.SORT_BY = os.getenv("SORT_BY", "RELEVANCE")
        self.PRODUCT_CONDITION = os.getenv("PRODUCT_CONDITION", "ALL")
        self.IS_PRIME = os.getenv("IS_PRIME", "false")
        self.DEALS_AND_DISCOUNTS = os.getenv("DEALS_AND_DISCOUNTS", "NONE")
        self.MAX_PAGES = int(os.getenv("MAX_PAGES", "10"))
        self.FLIPKART_MAX_PAGES = int(os.getenv("FLIPKART_MAX_PAGES", "50"))
        self.OUTPUT_DIR = os.getenv("OUTPUT_DIR", "data_output")
        self.DB_CONNECT_TIMEOUT = int(os.getenv("DB_CONNECT_TIMEOUT", "10"))
        self.DB_MAX_RETRIES = int(os.getenv("DB_MAX_RETRIES", "3"))
       
        # Platform selection
        self.ENABLE_AMAZON = os.getenv("ENABLE_AMAZON", "true").lower() == "true"
        self.ENABLE_FLIPKART = os.getenv("ENABLE_FLIPKART", "true").lower() == "true"
       
        # Categories (using your existing variable name for Amazon)
        self.CATEGORIES = self._load_amazon_categories()
        self.FLIPKART_CATEGORIES = self._load_flipkart_categories()
       
        if not self.RAPIDAPI_KEY and self.ENABLE_AMAZON:
            logger.warning("Amazon API key missing - Amazon collection will be disabled")
            self.ENABLE_AMAZON = False
        if not self.FLIPKART_RAPIDAPI_KEY and self.ENABLE_FLIPKART:
            logger.warning("Flipkart API key missing - Flipkart collection will be disabled")
            self.ENABLE_FLIPKART = False
           
        logger.info(f"[CONFIG] Loaded - Amazon: {self.ENABLE_AMAZON}, Flipkart: {self.ENABLE_FLIPKART}")
 
    def _load_amazon_categories(self):
        categories_env = os.getenv("CATEGORIES")  # Using your existing variable name
        if categories_env:
            categories = {}
            for cat in categories_env.split(","):
                if ":" in cat:
                    cat_id, cat_name = cat.split(":", 1)
                    categories[cat_id.strip()] = cat_name.strip()
            return categories
        return {
            "1350380031": "Baby Products",
            "976419031": "Electronics",
            "976392031": "Computers & Accessories",
            "1389401031": "Cell Phones",
            "1350387031": "Toys & Games",
            "1350384031": "Health & Personal Care",
            "976460031": "Video Games",
            "4771345031": "Pet Supplies",
            "1355016031": "Beauty"
        }   
    def _load_flipkart_categories(self):
        categories_env = os.getenv("FLIPKART_CATEGORIES")
        if categories_env:
            categories = {}
            for cat in categories_env.split(","):
                if ":" in cat:
                    cat_id, cat_name = cat.split(":", 1)
                    categories[cat_id.strip()] = cat_name.strip()
            return categories
        # Default Flipkart category IDs (from Flipkart URL 'sid' parameter)
        # Find more: Browse Flipkart -> Check URL for sid=xxx,yyy
        return {
            "tyy,4io": "Mobiles & Accessories",
            "6bo,b5g": "Electronics",
            "clo": "Clothing & Accessories",
            "arb": "Home Decor",
            "j9e": "Home Appliances",
            "eat": "Food and Nutrition",
            "tng": "Toys and Games",
            "zlw": "Health & Personal Care Appliances"
        }
 
 
# Amazon India title classification. These functions do not access the database.
RULES = {
    "Office Products": r"pencil sharpeners?|ballpoint pens?|gel pen set|stapler machine|whiteboard markers?|pencil case|spiral notebook|stationery set|drawing pencil set",
    "Car & Motorbike": r"car (?:dent puller|scratch remover|washer|vacuum cleaner|floor mats?|seat covers?|air freshener|dashboard mat|phone holder|mobile holder|charger|polish|shampoo|tyre inflator)|motorcycle helmets?|bike helmets?|dent puller|wiper blades?|car cleaning kit|dashboard camera|car back rest",
    "Industrial Supplies": r"digital multimeter|soldering iron|welding machine|industrial lubricant|circuit breaker|industrial adhesive|tds meter|safety shoes?|steel toe boots?|silica gel packets?|industrial safety goggles|spanner set|pipe fittings?|hex bolts?|grout sealant|industrial vacuum cleaner",
    "Toys and Games": r"remote control (?:car|airplane|helicopter)|die ?cast (?:metal )?(?:toy )?cars?|stuffed (?:toys?|animal)|plush toys?|soft toys?|montessori toys?|teddy bears?|wooden puzzles?|fidget toys?|building blocks|talking cactus|tissue box toy|toy tissue box|toy steering wheel",
    "Furniture": r"sofa set|seater sofa|recliner sofa|office chair|gaming chair|dining table set|bedside table|wooden cabinet|bookshelf|shoe rack|folding table|bed frame|laptop bed table|plastic modular drawer|foldable mattress",
    "Jewellery": r"silver anklet|gold pendant|silver earrings?|diamond ring|rakhi|gold necklace|silver bracelet|jhumka earrings?",
    "Grocery & Gourmet Foods": r"basmati rice|instant coffee powder|peanut butter|almond butter|breakfast cereal|green tea bags|whole wheat flour|coffee beans|saffron strands|tamarind candy|kellogg s chocos",
    "Watches": r"smart ?watch(?:es)?|wrist ?watch(?:es)?|analog watch|digital watch|garmin forerunner|fitbit (?:air )?(?:strap|band)|watch straps?|watch charger",
    "Home & Kitchen": r"kitchen (?:paper |cleaning |jumbo )?(?:tissues?|towels?|rolls?|wipes?|knives|knife)|paper towels?|paper napkins?|dinner napkins?|table napkins?|coffee mugs?|ceramic mugs?|tea cups?|magic eraser|melamine sponge|magic broom|floor (?:cleaning )?(?:mop|wiper)|spin mop|bathroom (?:floor )?cleaning brush|ceiling fan duster|portable blender|pressure cooker|frying pan|dishwashing liquid|electric kettle|fan cleaning brush|magnetic window cleaner|dishwashing sponge|kitchen scrubber",
    "Sports": r"(?:running|athletic|sports|badminton|football|basketball|tennis|cricket|training|trekking|hiking|cycling|jogging) shoes?|football boots|badminton racket|tennis racket|yoga mat|cricket bat|gym dumbbells?|boxing gloves|table tennis racket|skipping rope|cycling helmet|resistance bands?",
    "Books": r"paperback edition|hardcover edition|kindle edition|textbook|hardback edition|graphic novel",
    "Bags & Handbags": r"backpacks?|handbags?|duffle bag|duffel bag|tote bag|travel suitcase|sling bag|laptop bag|trolley bag|suitcase cover|toiletry bag|crossbody bag|rucksack",
    "Clothing": r"maternity (?:wear|feeding|nursing|gowns?|dresses|dress|kurti|kurta|leggings|kaftan|t shirt|track pants|tops?|pants|bra)|(?:feeding|nursing) (?:t shirt|top|kurta|kurti|gown|nighty|bra)|sun ?glasses|casual shoes?|casual sneakers?|fashion sneakers?|loafers?|sandals?|flip flops?|slippers?|chelsea boots|ballet flats|football jersey|cricket jersey|saree|kurti|hoodie|sweatshirt|polo t shirt|track pants|denim jeans|raincoat|women s kurta",
    "Baby Products": r"baby (?:wipes|diapers?|stroller|feeding bottle|swaddle|teether|pacifier|bibs?)|diaper rash cream|infant diapers?",
    "Electronics": r"wireless earbuds|bluetooth speaker|wireless neckband|bluetooth headphones|bluetooth earphones|smart tv|security camera|cctv camera|digital camera|digital projector|wireless earphones|wireless microphone|video doorbell",
    "Computers & Accessories": r"laptop stand|wireless mouse|computer keyboard|usb flash drive|microsdxc|sdxc memory card|micro sd card|laptop charger|computer monitor|laptop riser|fingerprint scanner|ethernet cable",
    "Cell Phones": r"mobile phone case|mobile back cover|phone charger|screen protector for (?:iphone|samsung galaxy)|case for (?:iphone|google pixel|samsung galaxy)|mobile charger|smartphone",
    "Health & Personal Care": r"(?:facial|face|pocket|hanky|toilet) (?:paper )?tissues?|toilet paper|nebulizer(?: machine)?|pulse oximeter|blood pressure monitor|electric toothbrush|clinical thermometer|knee brace|eye wash cup|sanitary pads?|adult diapers?|n95 mask|breast firming micro needle patches",
    "Video Games": r"(?:retro|video) game console|playstation [45] game|xbox game|nintendo switch game|handheld game console|retro game stick",
    "Pet Supplies": r"(?:dog|cat|pet) (?:food|leash|collar|shampoo|grooming brush|toy|treats|litter|harness|bed|sunglasses)|pet carrier|aquarium filter|dog chew",
    "Beauty": r"nail polish|nail lacquer|lipstick|eyeliner|hair oil applicator|face serum|mascara|(?:cosmetic|makeup|eyebrow) pencil sharpener|hair dryer|face wash|lip balm|wax heater|hair straightener",
}

RULES["Office Products"] += r"|highlighter pens?|text highlighters?"
RULES["Home & Kitchen"] += r"|floor (?:cleaning )?mop with bucket|kitchen (?:paper )?tissue rolls?|bathroom scrub brushes|toilet cleaning brush"
LABELS = list(RULES)
PRODUCT = re.compile(r"\b(?:" + "|".join(f"({pattern})" for pattern in RULES.values()) + r")\b")
AMBIGUOUS = re.compile(
    r"\b(?:test products?|not for sale|do not buy|gift card|warranty|protection plan|"
    r"gift hamper|gift set|combo|subscription|spare|replacement|miniature|keychain|"
    r"poster|figurine|sticker|refill|shaped|inspired|repair kit|sublimation blank|"
    r"blank coffee mug|sofa throw|lens protector|costume|stand for|dispenser|"
    r"insoles?|for dogs|for cats|for pets|nail polish remover|teddy bear print|"
    r"utility knife|pocket knife|commercial|laboratory|tissue culture|tissue stain)\b"
)


def normalized(title):
    return re.sub(r"[\W_]+", " ", html.unescape(title or "").casefold()).strip()


# A title can name a device it fits, a decoration, or an ingredient rather
# than the thing being sold. Keep those ambiguous assignments for review.
CONTEXT_BLOCKS = {
    "Cell Phones": r"galaxy tab|galaxy watch|pixel watch|pixel tablet|tablet|ipad|earbuds?|buds|airpods?|laptop|smartwatch|power bank",
    "Jewellery": r"baby dress|dress|clothes|bodysuits?|rompers?|t shirts?|onesies?|outfit|kurta|frock|saree|tee|wear|newborn|sibling|teddy bear|greeting card|envelopes?|cushion|mugs?|sweets?|chocolates?|cookies?|wallet|t shirt|decorations?|gift bags?|packaging|pouch|tote|stickers?|trays?|thali|books?",
    "Beauty": r"pouch|purse|wallet|handbag|makeup bag|travel bag|organiser|cosmetic grade|raw material|ph adjuster|emulsifier|surfactant|triethanolamine|ingredient|diy|empty bottle|spray bottle|soap base|mould|mold|container|storage",
    "Computers & Accessories": r"flex cable|sensor flex|fingerprint sensor|door lock|smart lock|screen guard|lens|memory card reader|card slot|adapter for|with memory card|camera with|dash cam|game console|playstation|laptop table|bed table",
    "Electronics": r"keypad|mobile phone|dual sim|feature phone|smart phone|smartphone|power bank|camera bag|remote control car|led bulb|speaker stand|camera stand|lens cap|solar panel for",
    "Watches": r"power ?bank|charging station|charging dock|watch box|watch storage|charging stand|charging pad|accessory|watch repair|watch tool|watch winder|batteries|battery for|watch links?",
    "Sports": r"gauge|measurement|measuring|size checker|key ring|key chain|pendant|shoe bag|socks?|shoe cleaner|shoe brush|laces|spare parts",
    "Grocery & Gourmet Foods": r"grinder|mixer|blender|protein powder|protein supplement|whey|shaker|dispenser|container|storage|scoop|maker|machine|kettle|scented|fragrance|flavou?r|perfume|lip balm|soap|lotion|scrub|candle|jar for",
    "Furniture": r"chair wheels?|chair pad|chair mat|neck rest|lumbar|back support|armrest|chair parts?|seat pad|sofa legs?|feet for|table legs?|desk mat|pillow|bedsheet|bed sheet|bedspread|mattress topper",
    "Clothing": r"shoe polish|shoe rack|shoe bag|blanket|bedsheets?|bed sheets?|fabric roll|saree bag|saree pin|saree belt|saree shapewear fabric|sunglass cleaner|hanging ornament|plush toy|stuffed toy|clothes dryer|garment bag",
    "Toys and Games": r"printed|print|pattern|motif|design on|bag|backpack|pouch|baby girl dress|clothes|clothing|shoes?|socks?|blankets?|towels?|bib|romper|neck pillow|key chain|tissue paper|air freshener",
    "Home & Kitchen": r"knife sharpener|knife sheath|tissue box toy|toys?|sharpener|outdoor knife|folding knife|pocket knife|survival knife|camping knife|sublimation blanks?|tumbler press|accessory for",
}
CONTEXT_BLOCKS["Beauty"] += r"|pretend|play set|playset|role play|toys?|kids?|children|dolls?|makeup kit for girls"
CONTEXT_BLOCKS["Watches"] += r"|battery|screen guard|screen film|charging cable|repair tools?"
CONTEXT_BLOCKS["Sports"] += r"|baby|infant|toddler|crawling|play ?mat|play gym"
CONTEXT_BLOCKS["Bags & Handbags"] = r"pillow|head protection|head protector|fall protection|baby safety|anti fall|head guard"
CONTEXT_BLOCKS["Books"] = r"highlighters?|markers?|pens?|book stand|book covers?|bookmarks?"
CONTEXT_BLOCKS["Office Products"] = r"makeup|eyebrow|eyeliner|cosmetic|face highlighter|shimmer|lip liner"
CONTEXT_BLOCKS["Bags & Handbags"] += r"|stools?|chairs?|folding seats?|camping seats?|trolley wheels?|rain cover|bag charms?|backpack straps?|tripods?|camera equipment"
CONTEXT_BLOCKS["Electronics"] += r"|air mouse|remote control|keyboard|usb receiver|webcam|camera cable|wall mount|battery pack"
CONTEXT_BLOCKS["Sports"] += r"|pens?|pencils?|ballpoint|stationery|writing|novelty|toy|toys|keyrings?"
CONTEXT_BLOCKS["Industrial Supplies"] = r"screen glass|repair screen|display panel|repair parts?|test leads?|carry bag|carrying case"
CONTEXT_BLOCKS["Clothing"] += r"|running shoes?|sports shoes?|athletic shoes?|training shoes?|football boots?|shoe accessories|sunglass cases?|garment covers?"
CONTEXT_BLOCKS["Bags & Handbags"] += r"|hangers?|craft kit|diy|art kit|bag making|luggage tag|bag straps?|carabiner|backpack for dolls?"
CONTEXT_BLOCKS["Clothing"] += r"|chairs?|sofa|furniture|mattress|upholstery|curtains?|cushions?|sling bags?|dolls?|craft kit"
CONTEXT_BLOCKS["Electronics"] += r"|power supply|smps|ac adapter|dc adapter|power adapter|extension cable|converter|charger for|voice amplifier|dvr|nvr"
CONTEXT_BLOCKS["Sports"] += r"|mattress|bedding|sleeping pads?|carpet|floor tiles?|yoga mat bag"
CONTEXT_BLOCKS["Cell Phones"] += r"|motorcycle|motorbike|scooter|bike|car charger|car mount|car dashboard|usb socket|cigarette lighter"
CONTEXT_BLOCKS["Beauty"] += r"|candles?|wax melter|crafts?|hair band|headband|facial bands?|makeup brushes?|head massager|baby|infant"
BLOCKERS = {key: re.compile(r"\b(?:" + value + r")\b") for key, value in CONTEXT_BLOCKS.items()}


def infer(t, source=None):
    if not t or AMBIGUOUS.search(t):
        return None
    # Titles of books, mixed gifts and accessories often name a different product.
    if source == "Books" or re.search(r"\b(?:free rakhi|hamper|bundled with|gift box|gift pack|gift combo)\b", t):
        return None
    if source == "Pet Supplies" and not re.search(r"\bnail (?:polish|lacquer)\b", t[:85]):
        return None
    if re.search(r"\b(?:dogs?|pets?|puppies|puppy|kittens?|parrots?|birds?|cats?(?! eye))\b", t):
        if (source not in ("Baby Products", "Toys and Games", "Pet Supplies")
                and re.search(r"\b(?:dog|cat|pet) (?:food|grooming brush|collar|leash)\b", t[:65])
                and not re.search(r"\b(?:toy|toys|plush|kids?|print|pattern|storage|container|holder|bags?|dispenser|bowl|scoop|costume|for use with|charm|pendant)\b", t)):
            return "Pet Supplies"
        return None
    if re.search(r"\brakhi\b", t) and (source in ("Grocery & Gourmet Foods", "Watches") or
            re.search(r"\b(?:chocolate|chocolates|cookies|sweets|mug|wallet|perfume|craft|making kit|dry fruits?|gulab jamun)\b", t)):
        return None
    if source == "Watches" and re.search(r"\b(?:watch|dial|quartz|wristwatch|smartwatch)\b", t):
        return None
    if source == "Grocery & Gourmet Foods" and re.search(r"\b(?:gelatin|gelatine|edible|powder|flavour|cooking|oil)\b", t):
        return None
    if re.search(r"\b(?:hooks?|hanger|luggage strap|tank bag|saddlebag|car seat headrest|sublimation|organizer|organiser|cleaning cloth|polishing cloth)\b", t):
        return None
    if "sharpener" in t and re.search(r"\b(?:makeup|cosmetic|lip liner|eyeliner|eyebrow)\b", t):
        return "Beauty"
    if re.search(r"\b(?:tissue box toy|toy tissue box)\b", t):
        return "Toys and Games"
    if re.search(r"\b(?:tissues?|towels?|napkins?)\b", t) and re.search(
        r"\b(?:holder|sanitary|industrial|multifold|multi fold|[mncv] fold|rack|rod|wall mounted|adhesive)\b", t
    ):
        return None
    if re.search(r"\b(?:mobile phone case|case for (?:iphone|google pixel|samsung galaxy))\b", t[:85]):
        return None if BLOCKERS["Cell Phones"].search(t) else "Cell Phones"
    if re.search(r"\b(?:car (?:phone|mobile) holder|car charger|car seat covers?)\b", t[:75]):
        return "Car & Motorbike"
    if re.search(r"\b(?:holders?|compatible with|covers?|cases?|protector|accessories|cushion|skin for|bag for|sleeve for|mount for)\b", t):
        return None
    if re.search(r"\bsun ?glasses\b", t) and re.search(r"\b(?:clips?|pouch|chain|cord|strap|hair|storage|ornament|visor|mat|dashboard|wipes?|cleaner|cleaning|polishing|cloth|rack|stand|spray|display|pads?|watch|wallet)\b", t):
        return None
    if re.search(r"\b(?:teddy bear|plush toy|soft toy)\b", t) and re.search(
        r"\b(?:shirt|slippers|romper|sweatshirt|jacket|blanket|bottle|pillow|bag|towel|nightwear)\b", t
    ):
        return None
    # Require early product evidence. A later mention can describe a use case.
    first = PRODUCT.search(t)
    if not first or first.start() > 60 or re.search(
        r"\b(?:for use (?:on|with)|suitable for|designed for|ideal for|works with|fits|compatible|used for|accessories for)\b",
        t[:first.start()]
    ):
        return None
    matches = {LABELS[m.lastindex - 1] for m in PRODUCT.finditer(t)}
    if len(matches) != 1:
        return None
    name = matches.pop()
    if name in BLOCKERS and BLOCKERS[name].search(t):
        return None
    if name == "Jewellery" and "rakhi" in t and source not in ("Jewellery", "Toys and Games"):
        return None
    if name == "Beauty" and source in ("Bags & Handbags", "Industrial Supplies", "Grocery & Gourmet Foods"):
        return None
    if name == "Grocery & Gourmet Foods" and not re.search(
        r"\b(?:rice|butter|coffee powder|cereal|tea bags|flour|coffee beans|saffron|tamarind|chocos)\b", t[:60]
    ):
        return None
    if name == "Bags & Handbags" and source in ("Car & Motorbike", "Watches", "Jewellery"):
        return None
    if name == "Cell Phones" and not re.search(r"\b(?:mobile charger|phone charger|smartphone with|5g smartphone)\b", t[:80]):
        return None
    if name == "Jewellery" and re.search(r"\b(?:watch|clock|bracelet watch|dial|plated handle)\b", t):
        return None
    if name == "Electronics" and re.search(r"\b(?:kids|children|toy|toys|bulb with|lamp with|includes|tripod)\b", t):
        return None
    if name == "Watches" and re.search(r"\b(?:strap|band|cable|charger|glass|adapter)\b", t):
        return None
    if name == "Books" and "book stand" in t:
        return None
    return name


def choose_node(name, current, title, categories):
    # Preserve a valid subcategory ID. Only select another ID if configured.
    if categories.get(current) == name:
        return current
    options = [n for n, label in categories.items() if label == name]
    if len(options) == 1:
        return options[0]
    preferred = {
        "Watches": "1350387031", "Jewellery": "7124359031",
        "Industrial Supplies": "5866078031", "Car & Motorbike": "5257472031",
        "Bags & Handbags": "2454169031", "Clothing": "1968024031",
    }.get(name)
    if name == "Clothing" and re.search(r"\b(women|womens|girls?|ladies|maternity|nursing|feeding)\b", title):
        if not re.search(r"\b(men|mens|boys?|unisex)\b", title):
            preferred = "1953602031"
    if name == "Car & Motorbike":
        if re.search(r"\b(motorcycle|bike)\b", title):
            preferred = "5257478031"
        elif re.search(r"\b(mobile|phone|dashboard camera|charger)\b", title):
            preferred = "1389221031"
    if name == "Bags & Handbags" and re.search(r"\b(handbags?|tote bag|sling bag)\b", title):
        preferred = "1983338031"
    return preferred if preferred in options else None


AUDIT_TERMS = {
    "Home & Kitchen": r"kitchen (?:paper|towel|tissue|roll|wipe)s?|paper towels?|dish ?cloths?|dish ?wash(?:ing)? (?:soap|gel|liquid)|floor (?:wiper|mop|cleaner)s?|toilet brush(?:es)?|bathroom (?:brush|cleaner|scrubber)s?|spin mop|melamine (?:foam|sponge)|magic eraser|garbage bags?|dustpan|brooms?|dish scrubbers?|food storage containers?|lunch box|water bottles?",
    "Health & Personal Care": r"facial (?:paper|tissues?)|face tissues?|toilet (?:rolls?|paper|tissues?)|sanitary napkins?|adult diapers?|hand wash|hand sanitizer",
    "Furniture": r"sofas?|couches|dining chairs?|bedside tables?|wardrobes?|computer desks?|coffee tables?|shoe racks?",
    "Office Products": r"paper clips?|scotch scissors|bulletin boards?|highlighter pens?|pencil boxes?|pencil sharpeners?",
    "Car & Motorbike": r"car (?:air purifier|headrest|seat belt|dent|sun shade|wash|wiper|dashboard)|tyre inflators?",
    "Clothing": r"maternity (?:tops?|t shirts?|dresses?)|nursing tops?|flip flops?|sunglasses|casual shoes?",
    "Sports": r"pilates socks?|athletic shoes?|running shoes?|cricket bats?",
    "Beauty": r"nail (?:paint|polish|lacquer)|lipsticks?|lip gloss|hair serum",
    "Watches": r"smart ?watches|smart ?watch|wrist ?watch|garmin (?:fenix|forerunner)",
}
AUDIT_PATTERN = re.compile(r"\b(?:" + "|".join(
    f"(?P<c{i}>{expr})" for i, expr in enumerate(AUDIT_TERMS.values())) + r")\b")


def unrelated(left, right):
    if not left or not right:
        return True
    if left == right:
        return False
    stop = {"for", "the", "and", "with", "set", "pack", "new", "from", "your", "black", "white"}
    a, b = ({s for s in text.split() if len(s) > 2} - stop for text in (left, right))
    return not a or not b or len(a & b) < 0.4 * min(len(a), len(b))


def accessory_target(t, label):
    hit = AUDIT_PATTERN.search(t[:105]) or PRODUCT.search(t[:105])
    if not hit or hit.start() > 58:
        return None
    phrase = hit.group()
    if label == "Furniture" and phrase == "laptop stand":
        if re.search(r"\b(?:bed|sofa|couch|lap desk|lapdesk|bedside|breakfast|tray|"
                     r"folding table|foldable table|laptop table|laptop desk|study table|"
                     r"wheels?|rolling|floor standing|standing desk|drawers?|side table|"
                     r"c table|desk converter|monitor arm|desk riser|shelf|wooden table|"
                     r"table legs?|chair|projector|spare|replacement|for laptop stand)\b", t):
            return None
        if re.search(r"\b(?:laptop stand for desk|vertical laptop stand|laptop riser|"
                     r"alumini?um laptop stand|laptop stand for macbook)\b", t[:130]):
            return "Computers & Accessories", "Laptop stand"
    if label == "Cell Phones" and phrase == "microsdxc":
        if (re.search(r"\b(?:32|64|128|256|512|1024) ?gb\b|\b[12] ?tb\b", t)
                and re.search(r"\b(?:memory card|uhs|class 10)\b", t)
                and not re.search(r"\b(?:reader|slot|hub|converter|holder|case|supports?|"
                                  r"expandable|smartphone with|dual sim|card adapter only)\b", t)):
            return "Computers & Accessories", "MicroSDXC card"
    if label == "Electronics" and phrase == "case for iphone":
        if (re.search(r"\bcase for iphone (?:1[1-9]|se|x[rs]?)\b", t[:85])
                and not re.search(r"\b(?:earbuds?|airpods?|charger|stand for|tripod|"
                                  r"camera kit|battery case|microphone|watch|wallet for|"
                                  r"tempered glass|screen protector|waterproof pouch|power bank)\b", t)):
            return "Cell Phones", "iPhone case"
    return None


def care_home_target(t, label):
    hit = AUDIT_PATTERN.search(t[:105]) or PRODUCT.search(t[:105])
    if not hit or hit.start() > 85 or re.search(
        r"\b(?:industrial|commercial|medical|hospital|raw materials?|ingredients? for|diy|"
        r"replacement|spare|accessories|compatible with|gift set|combo|hamper|kit|"
        r"toys?|pets?|cats?|dogs?|car|automotive|machine|electric|professional)\b", t
    ):
        return None
    phrase = hit.group()
    if label == "Beauty" and phrase == "hand wash":
        if re.search(r"\b(?:dispenser|empty|pump only|soap base|making|sles|surfactant|"
                     r"betaine|glucoside|powder|concentrate|paper|sheets?|detergent|laundry|"
                     r"body wash|face wash|shampoo|dishwash|hand wash only|scented oil)\b", t):
            return None
        if re.search(r"\b(?:liquid hand ?wash|hand ?wash refill|hand ?wash liquid)\b", t) and re.search(
                r"\b\d+(?: \d+)? ?(?:ml|litres?|liters?|ltrs?|l)\b", t):
            return "Health & Personal Care", "Liquid hand wash"
    if label == "Health & Personal Care" and phrase == "hair oil applicator":
        if re.search(r"\b(?:treatment|medicated|minoxidil|tablets?|laser|derma roller|lice|"
                     r"charger|rechargeable|vibrating|therapy|motorized|with hair oil)\b", t):
            return None
        if re.search(r"\bhair oil applicator comb\b", t[:105]) and re.search(
                r"\b(?:refillable|scalp massager|roller tips|liquid dispenser)\b", t):
            return "Beauty", "Hair oil applicator comb"
    if label == "Industrial Supplies":
        if re.search(r"\b(?:hooks?|holders?|clamps?|adhesive|wall mount\w*|stands?|racks?|"
                     r"organizers?|brackets?|clips?|connectors?|rods?|welding|pooja|mandir|"
                     r"temple|witch|costume|miniature|broom handles?|broom heads?|refills?)\b", t):
            return None
        if phrase == "wardrobe" and re.search(r"\bcloth(?:es)? hangers?\b", t[:70]):
            return "Home & Kitchen", "Clothes hanger"
        if phrase == "broom" and re.search(
                r"\b(?:plastic|coconut stick|coconut|grass|kharata|flower|no dust) broom\b", t[:70]
        ) and re.search(r"\b(?:floor|sweeping|household|home|jhadu|bathroom|kharata)\b", t):
            return "Home & Kitchen", "Household broom"
    return None


def product_review_target(t, label):
    hit = AUDIT_PATTERN.search(t[:105]) or PRODUCT.search(t[:105])
    if not hit or hit.start() > 64:
        return None
    phrase = hit.group()
    if label == "Health & Personal Care":
        if re.search(r"\b(?:pets?|dogs?|cats?|baby|infant|medical|hospital|laboratory|industrial|"
                     r"commercial|professional|acid|powder|chemicals?|raw material|phenyl concentrate|"
                     r"surfactant|sodium|oxalic|caustic|to make|making|diy|machines?|vacuum|"
                     r"replacement|spares?|compatible|parts?|accessories|brush heads?|broom handles?|"
                     r"floor cleaner bottle|empty|dispenser|combo|kit|bundles?|hand ?wash|body wash)\b", t):
            return None
        if phrase in ("floor cleaner", "bathroom cleaner") and re.search(
                r"\b\d+(?: ?\d+)? ?(?:ml|litres?|liters?|ltrs?|l)\b", t):
            if re.search(r"\b(?:liquid|disinfectant|spray|harpic|lizol|domex|gonyle|presto|beco)\b", t):
                return "Home & Kitchen", "Household cleaner"
        if phrase == "spin mop" and re.search(r"\bspin mop (?:set )?with (?:\w+ ){0,3}bucket\b", t):
            if not re.search(r"\b(?:refills?|sticks?|rod|handles? only|heads?|wheels? only|for spin mop)\b", t):
                return "Home & Kitchen", "Spin mop with bucket"
    if label == "Electronics":
        if re.search(r"\b(?:compatible|for use with|protector|tempered|screen guard|glass|film|"
                     r"chargers?|cables?|adapters?|charging dock|charging stand|power ?bank|"
                     r"covers?|cases?|holders?|mounts?|stand|strap|bands?|replacement|spare|"
                     r"repair|digitizer|flex|accessories|tripod|ring light|webcam|microphone|"
                     r"earbuds?|headphones?|projector|renewed|refurbished|dummy|toy|combo)\b", t):
            return None
        if phrase in ("smartwatch", "smart watch") and re.search(
                r"\b(?:amoled|display|touchscreen|touch screen)\b", t) and re.search(
                r"\b(?:gps|bluetooth calling|sports modes?|heart rate|spo2|fitness tracking)\b", t):
            return "Watches", "Smartwatch"
        if phrase == "smartphone" and re.search(r"\b[45]g\b", t) and re.search(
                r"\b(?:32|64|128|256|512) ?gb\b", t) and re.search(r"\b(?:ram|\d{4} ?mah|\d+ ?mp|\d+ ?gb ?(?:32|64|128|256|512) ?gb)\b", t):
            return "Cell Phones", "Smartphone"
    return None


def car_review_target(t):
    if re.search(r"\b(?:cars?|motorcycles?|motorbikes?|motor|auto|automotive|vehicles?|bikes?|"
                 r"scoot(?:er|y)s?|trucks?|bicycles?|helmets?|riding|dashboard|headrest|"
                 r"windshield|visor|mounts?|holders?|handlebars?|saddle|seat|boot|trunk|"
                 r"steering|ignition|cigarette|lighter|12 ?v|24 ?v|dc input|fm transmitter|"
                 r"wheels?|casters?|replacement|spare|hooks?|charging dock|power bank)\b", t):
        return None
    hit = AUDIT_PATTERN.search(t[:105]) or PRODUCT.search(t[:105])
    if not hit:
        return None
    if hit.group() == "wireless earbuds" and t.startswith("wireless earbuds compatible with ") and re.search(
        r"\bwith \d+ ?mah charging case\b", t
    ):
        return "Electronics", "Wireless earbuds with charging case"
    if hit.group() == "mobile charger" and re.match(
        r"^\d{1,3} ?w (?:fast )?mobile charger compatible with ", t
    ) and re.search(r"\b(?:wall (?:power|adapter|charger)|bis certified)\b", t):
        return "Cell Phones", "Phone charger"
    if hit.group() in ("trolley bag", "suitcase cover") and re.search(
        r"\b(?:trolley bag|suitcase|luggage) covers?\b", t[:100]
    ) and re.search(r"\b(?:pvc|waterproof|transparent|dustproof)\b", t):
        return "Bags & Handbags", "Luggage cover"
    return None


def furniture_reason(t):
    hit = AUDIT_PATTERN.search(t[:105]) or PRODUCT.search(t[:105])
    if not hit or hit.start() > 65:
        return None
    if re.search(r"\b(?:replacement|spares?|parts?|accessories|hardware|cover only|covers?|"
                 r"mats?|liners?|sheets?|blankets?|throws?|towels?|cushions?|runners?|tablecloths?|"
                 r"trays?|coasters?|bowls?|lamps?|lights?|vases?|figurines?|statues?|candles?|"
                 r"hooks?|hangers?|hanging|curtains?|fragrance|freshener|sachets?|bags?|"
                 r"adhesive|stickers?|hinges?|handles?|knobs?|legs?|casters?|brackets?|"
                 r"miniature|dolls?|toys?|temple|mandir|pooja|shoe slots?|shoe boxes?|"
                 r"desk organizer|desktop|tabletop|for desk|table top|storage bins?|storage boxes?)\b", t):
        return None
    lead = t[:110]
    if hit.group() in ("shoe rack", "shoe racks"):
        if re.search(r"\b(?:tier|layer|shelf|shelves|doors?|shoe cabinet|shoe stand)\b", lead):
            return "Shoe rack"
    if hit.group() in ("wardrobe", "wardrobes"):
        if (re.search(r"\b(?:foldable|plastic|portable|wooden|collapsible) wardrobe\b", lead)
                and re.search(r"\b(?:doors?|cupboard|cabinet|frame)\b", t)
                and not re.search(r"\b(?:wardrobe organi[sz]er|set of|drawer dividers?)\b", t)):
            return "Wardrobe"
    if hit.group() in ("coffee table", "bedside table"):
        if (re.search(r"\b(?:wooden|wood|sheesham|solid wood|metal|engineered wood)\b", lead)
                and re.search(r"\b(?:center table|centre table|side tables?|nightstand|drawers?|storage shelf|accent table)\b", t)):
            return "Coffee or bedside table"
    if hit.group() == "bookshelf" and re.search(r"\b(?:bookcase|floor standing|freestanding|standing bookshelf)\b", t):
        return "Bookcase"
    return None


def baby_review_target(t):
    # Limit proposals to the same first title signal used in the audit.
    hit = AUDIT_PATTERN.search(t[:105]) or PRODUCT.search(t[:105])
    if not hit or hit.start() > 75 or re.search(
        r"\b(?:pillows?|cushions?|blankets?|quilts?|comforters?|sheets?|swaddles?|"
        r"towels?|covers?|mats?|beds?|bedding|bags?|backpacks?|pouches?|carriers?|"
        r"bottles?|diapers?|hampers?|gift sets?|newborn sets?|bundle|"
        r"rompers?|onesies?|bodysuits?|jumpsuits?|booties|bibs?|mittens?|"
        r"props?|costumes?|kits?|key ?chains?|key ?rings?|charms?|holders?)\b", t
    ):
        return None
    if "combo" in t and not re.search(
        r"\b(?:maternity kurti .*combo of [23] kurtis?|feeding bra nursing bra maternity bra combo)$", t
    ):
        return None
    if hit.group().startswith(("maternity", "feeding ", "nursing ")):
        if re.search(r"\b(?:breast pump|pads?|inserts?|extenders?|straps?|clips?|accessories|"
                     r"belts?|support bands?|aprons?|scarves|shields?|for dolls?|bra hooks?)\b", t):
            return None
        if re.search(r"\b(?:maternity|feeding|nursing) (?:bras?|dresses|dress|gowns?|"
                     r"kurtis?|kurtas?|leggings|nighty|nighties|nightgowns?|tops?|"
                     r"t shirts?|sweatshirts?|maxi|kaftans?)\b", t[:130]):
            return "Clothing", "Maternity garment"
        return None
    if re.search(r"\b(?:rattles?|teeth\w*|pacifiers?|crib|cot|strollers?|prams?|"
                 r"hanging|activity gym|musical mobile|sleep aid|soother|head protect\w*|"
                 r"clothes|clothing|wear|shirts?|sweatshirts?|hoodies?|jackets?|pants?|"
                 r"frocks?|dresses|dress|suits?|fabric sets?|slippers?|shoes?|socks?|"
                 r"caps?|hats?|printed|print|pattern|teddy bear fleece|decorations?|"
                 r"storage|frames?|chairs?|sofas?|seats?|wraps?|book|pet toys?|"
                 r"for dogs|for cats|for pets|diy|crochet kit|breathing|sound machine)\b", t):
        return None
    if hit.group() in ("soft toy", "soft toys", "plush toy", "plush toys", "stuffed toy",
                      "stuffed toys", "stuffed animal", "teddy bear"):
        if re.search(r"\b(?:soft toys?|plush toys?|stuffed toys?|stuffed animals?)\b", t[:110]):
            return "Toys and Games", "Plush toy"
    if hit.group().startswith("fidget toy") and re.search(r"\b(?:stress relief|desk toy|puzzle|spinner)\b", t):
        return "Toys and Games", "Fidget toy"
    return None


def stationery_reason(t, label):
    if label not in ("Baby Products", "Toys and Games", "Bags & Handbags"):
        return None
    if re.search(r"\b(?:back ?packs?|school ?bags?|rucksacks?|lunch|bottles?|purses?|wallets?|"
                 r"handbags?|sling|crossbody|travel|toiletr\w*|cosmetic\w*|make ?up|lipstick|"
                 r"eyebrow|eyeliner|beauty|multipurpose|multi purpose|diapers?|tote|shoulder bag|"
                 r"combo|bundle|hamper|kits?|gift sets?|stationery sets?|return gifts?|"
                 r"toys?|games?|puzzles?|dolls?|playsets?|building blocks|diy|sewing|"
                 r"keychains?|apple pencil|stylus|tablets?|laptop|electronics?|chargers?|"
                 r"phone|spectacles?|glasses|replacement|blades?|refills?|accessories for)\b", t):
        return None
    # Stay within the same title signals and window used by the read-only audit.
    hit = AUDIT_PATTERN.search(t[:105]) or PRODUCT.search(t[:105])
    if not hit or hit.start() > 60:
        return None
    if hit.group() in ("pencil case", "pencil box", "pencil boxes"):
        if re.search(r"\b(?:school|stationery|students?|pencil pouch|pencil box|pen pouch|pen case|pens|pencils)\b", t):
            return "School pencil case"
    if hit.group() in ("pencil sharpener", "pencil sharpeners") and re.search(
        r"\b(?:school|stationery|kids|students?|graphite|drawing)\b", t
    ) and not re.search(r"\b(?:pencil case|pencil box|pencil pouch)\b", t):
        return "School pencil sharpener"
    return None


def home_goods_reason(t):
    """Match finished products, not parts or objects named as a use case."""
    lead = t[:92]
    if re.search(r"\b(?:industrial|commercial|factory|janitorial|warehouse|hospital|laboratory|"
                 r"replacement|spares?|refills?|parts?|components?|compatible with|machine|"
                 r"motor|automotive|car wash|soldering|power drill|raw materials?|mould|mold|"
                 r"miniature|toys?|doll|halloween|witch|costume|keychain|pendant|charms?|"
                 r"handle only|only handle|head only|brush heads?|tool holder|brackets?|"
                 r"sublimation|heat press|blank|printing machine|vinyl|decals?|stickers?)\b", t):
        return None
    if re.search(r"\b(?:magic broom|no dust broom|broom (?:sweeper|wiper|for (?:home|floor|bathroom))|"
                 r"(?:coconut|floor|squeegee|cleaning|silicone|dust) broom|broom (?:and )?(?:brush|dustpan) set|"
                 r"(?:coconut|grass|phool) jha?du)\b", lead):
        if not re.search(r"\b(?:holders?|racks?|stands?|hooks?|hangers?|broom handles?|broom heads?|"
                         r"grippers?|wall mount|organizers?|accessories|clamps?|clips?)\b", t):
            return "Broom"
    if re.search(r"\b(?:bathroom cleaning brush|toilet (?:cleaning )?brush)\b", lead):
        if (re.search(r"\b(?:with (?:a )?wiper|long handle|floor scrubber|tile scrubber)\b", t)
                and not re.search(r"\b(?:brush holder|holder for|wiper blade|dispenser|adhesive|holder only)\b", t)):
            return "Bathroom brush"
    if re.search(r"\b(?:dish scrubber|dishwashing brush|dish washer brush|soap dispensing dish brush)\b", lead):
        if (re.search(r"\b(?:soap dispens\w+|utensils?|pots|pans|cookware)\b", t)
                and not re.search(r"\b(?:holders?|racks?|caddy|organizers?|stands?|bottle only|pump only)\b", t)):
            return "Dish scrubber"
    if ("melamine foam" in t and re.search(r"\b(?:magic|cleaning|eraser|cleaner) sponges?\b", lead)
            and not re.search(r"\b(?:sheets?|insulation|acoustic|soundproof|sanding|polishing pads?)\b", t)):
        return "Cleaning sponge"
    if re.search(r"\b(?:coffee mugs?|ceramic mugs?)\b", lead) and "ceramic" in t:
        if not re.search(r"\b(?:holders?|warmers?|racks?|stands?|hooks?|coasters?|lids? for|"
                         r"sleeves?|press|heaters?|printing|transfers?|packaging|hamper|"
                         r"mug boxes?|mug covers?|resin|paint kit|diy|repair|adhesive|glue)\b", t):
            return "Ceramic mug"
    if (re.search(r"\b(?:clothes?|pants?|trouser|garment|shirt|saree|leggings?) hangers?\b", lead)
            and re.search(r"\b(?:wardrobe|closet|space saving|laundry)\b", t)
            and not re.search(r"\b(?:holders?|racks?|rods?|hooks?|brackets?|adhesive|wall mounted|"
                              r"connectors?|chains?|rails?|stand|door|drill|clips? for)\b", t)):
        return "Clothes hanger"
    return None


def household_target(t):
    """Conservative consumer-product phrases for the Industrial Supplies review."""
    if re.search(
        r"\b(?:industrial|commercial|janitorial|warehouse|factory|medical|hospital|laboratory|"
        r"professional use|machinery|welding|automotive|car wash|vehicle|pet|dog|cat|"
        r"replacement|spares?|refill head|brush heads?|only handle|handle only|"
        r"broom holders?|mop holders?|tool holders?|broom racks?|broom stands?|broom handles?|"
        r"stick only|soldering|adhesive hooks?|grippers?|clamps?|organizers?|organisers?|"
        r"costumes?|halloween|witch|toys?|miniature|doll|keychain|accessories|"
        r"compatible with|dispenser pump|empty bottles?|raw materials?|soap base|surfactants?|"
        r"sles|capb|betaine|glucoside|pearly paste|cosmetic grade|sulphate|sulfate|"
        r"ingredients?|emulsifier|for making|soap making|thickener|chemical grade|"
        r"oxalic acid|acid powder|caustic soda|sodium hydroxide)\b", t
    ):
        return None
    lead = t[:100]
    if re.search(r"\b(?:hand ?wash|facial tissues?|face tissues?|toilet paper|toilet rolls?)\b", lead):
        if re.search(r"\b(?:kitchen tissues?|for hand ?wash|shampoo|body wash)\b", t):
            return None
        if re.search(r"\b(?:dispenser|holder|cover|rack|stand|laundry|detergent|dishwash|dish wash|machine|container|gloves?|hand wash only)\b", t):
            return None
        if re.search(r"\bhand ?wash\b", lead):
            if not re.search(r"\b(?:liquid|refill|hand soap|santoor|dettol|lifebuoy|savlon|handwash gel)\b", t):
                return None
        elif not re.search(r"\b(?:ply|sheets?|pulls?|rolls? of)\b", t):
            return None
        return "Health & Personal Care"
    if re.search(r"\b(?:toilet (?:bowl |cleaning )?brush(?:es)?|bathroom cleaning brush|"
                 r"broom and dust ?pan|dust ?pan and broom|floor cleaning broom|grass broom|"
                 r"broom with (?:long handle|dust ?pan)|broom stick for home|"
                 r"dish ?(?:washing )?scrubbers?|dish ?wash(?:ing)? (?:liquid|gel)|"
                 r"liquid (?:laundry )?detergent|laundry detergent|garbage bags?|"
                 r"(?:surface and |surface )?floor clean(?:ing liquid|er)|floor wipers?|"
                 r"kitchen (?:paper )?(?:towels?|tissues?)|"
                 r"melamine foam (?:cleaning |eraser |magic ){0,2}sponge|"
                 r"scotch ?brite (?:heavy duty )?(?:scrub pads?|scrub dots)|gala steel scrubber)\b", lead):
        if re.search(r"\b(?:dispensers?|racks?|holders? for|holder only|towel holders?|towel bars?|towel rings?|"
                     r"bag holders?|wiper blade|wiper motor|wiper rubber|raw materials?|"
                     r"brush holder only|vacuum cleaner|sweeping machine|cleaning machine|"
                     r"detergent bottle|toilet brush holder|tissue box cover|tissue holders?)\b", t):
            return None
        return "Home & Kitchen"
    return None


# Context that supports retaining the current category. Never use these
# signals to assign a new category or silently discard an audit record.
KEEP_CONTEXT = {
    "Pet Supplies": r"dogs?|cats?(?! eye)|puppies|puppy|kittens?|pets?|hamsters?|aquarium|rabbit cage|parrots?|fish tank|canine|feline",
    "Grocery & Gourmet Foods": r"chocolates?|choco|sweets?|almonds?|cashews?|nuts?|dry fruits?|mithai|cookies?|baklava|laddoo|barfi|kaju|raisins|pistachios?|sugar free|snacks?|brownies?|soan papdi|dates|hampers? with food",
    "Baby Products": r"rompers?|swaddles?|feeding pillows?|nursing pillows?|teethers?|pacifiers?|strollers?|prams?|baby blankets?|diaper bags?|rattles?|onesies?|bodysuits?|jumpsuits?|baby carriers?|crib|cot|baby head protect\w*|baby safety|newborn|bib|baby bath|baby (?:boys?|girls?|clothes|winter|wear|fleece|kids)|infant|toddler|baby bottles?|feeding bottle|baby wipes?|baby bedding|kids walker|baby walkers?|baby proofing|baby food|breast pump",
    "Car & Motorbike": r"cars?|motorcycles?|motorbikes?|vehicles?|automotive|dashboard|headrest|sun visor|rearview|rear view|windshield|bike (?:charger|riding|mobile|phone)|handlebars?|bikers?|helmet visor|seat belt|steering wheel|scooter|saddle bags?|cigarette lighter|driving glasses",
    "Home & Kitchen": r"sofa covers?|throw blankets?|sofa throws?|cushion covers?|bed ?sheets?|blankets?|pillow covers?|clothes? hangers?|wardrobe organi[sz]ers?|table runners?|fridge liners?|fridge mats?|shelf liners?|shelf mats?|drawer organi[sz]ers?|tissue (?:box )?holders?|saree covers?|storage bags?|storage boxes?|storage organi[sz]ers?|food storage|coffee mugs?|ceramic mugs?|photo frames?|decorative trays?|serving trays?|wall decor|wall hanging|table cloth|curtains?|towel holders?|kitchen towels?|wall hooks?|aroma sachets?|air freshener",
    "Bags & Handbags": r"back ?packs?|bottle bags?|handbags?|clutch(?: bags?)?|sling bags?|wallets?|tote bags?|bag charms?|key ?chains?|key ?rings?|pouches?|rucksacks?|purses?|travel bags?|luggage|school bags?|shoulder bags?|trolley bags?|crossbody|messenger bags?|duff[el]+ bags?|lipstick holder|bottle carrier|diaper bag|laptop bag|lunch bags?",
    "Sports": r"cricket jerseys?|football jerseys?|running vest|gym wear|hydration|sports bottles?|athletic wear|track pants?|tracksuits?|training wear|workout|yoga|fitness|gym|cycling|running|hiking|trekking|sportswear|sports wear|badminton|football|basketball|cricket|swimming|sports shoes|camping|outdoor sports",
    "Watches": r"watches|watch|wristwatch|smartwatch|watchstrap|watchband|quartz dial|analog dial",
    "Video Games": r"gamepad|gaming controller|gaming console|video game console|game controller|joystick|xbox|playstation|gaming trigger|nintendo|game stick|gaming mouse|gaming keyboard|ps[345]|video games?|vr headset",
    "Cell Phones": r"mobile back cover|phone cases?|case for iphone|phone cover|mobile cover|phone charms?|mobile charms?|mobile phone|phone holder|mobile holder|phone stand|phone strap|phone grip|phone chain|mobile strap|back cover|phone pouch|phone lanyard|phone ring|samsung galaxy (?:s|a|m|f)\d+|iphone \d+ (?:pro |plus )?(?:case|cover)",
    "Computers & Accessories": r"computer keyboard|usb hub|card reader|laptop sleeve|wireless mouse|computer mouse|laptop charger|computer monitor|webcam|laptop stand|laptop cooling|usb flash drive|computer accessories|memory card reader|usb adapter|usb cable|hdmi|ethernet|router|ssd|graphics card|keyboard cover|mouse pad|data cable",
    "Electronics": r"camera (?:bags?|lens|cases?)|power bank|usb cable|camera backpack|charging station|charging dock|wireless charger|ring light|tripod|microphone|earbuds?|earphones?|headphones?|bluetooth speaker|cctv|digital camera|projector|dslr|hdmi|action camera|amplifier|bluetooth remote|camera mount",
    "Toys and Games": r"pretend play|role play|dolls?|costumes?|fancy dress|play ?sets?|toy camera|kids camera|toys?|puzzles?|die cast|remote control|building blocks|plush|stuffed|action figures?|board game|play kitchen|montessori|coloring kit|craft kit|dress up|superhero costume",
    "Furniture": r"shoe racks?|shoe cabinets?|shoe stands?|computer desks?|office chairs?|study tables?|lap ?desk|laptop tables?|bed tables?|folding tables?|foldable tables?|sofa tables?|side tables?|storage cabinets?|bedside table|coffee table|gaming chair|wooden wardrobe|bookcase|dining table|table with wheels",
    "Office Products": r"pencil case|stationery set|school stationery|gel pens?|ball pens?|ballpoint|notebooks?|whiteboard|writing pens?|pen stand|file folders?|school supplies|desk organizer|pencil box|sticky notes|markers?|drawing kit",
    "Jewellery": r"earrings?|pendants?|bracelets?|necklaces?|anklets?|jewellery|jewelry|saree pins?|brooch|nose ring|finger ring|bangles?|mangalsutra|charms?|silver chain",
    "Beauty": r"face wash|hair serum|lipstick|nail polish|eyeliner|makeup brushes?|makeup kit|eyebrow|kajal|sandalwood|lip liner|hair clips?|skin care|hair care|skincare|lip balm|moisturizer|perfume|hair band|hair accessories",
    "Clothing": r"sarees?|kurti|kurta|gowns?|sweatshirts?|t shirts?|hoodies?|trousers?|jeans|leggings|nightwear|dresses|cotton dress|dupatta|socks?|sunglasses|sandals?",
    "Health & Personal Care": r"knee brace|back support|lumbar support|orthopedic|orthopaedic|posture corrector|wheelchair|massage pillow|blood pressure monitor|adult diapers?|sanitary pads?|hand wash|hand sanitizer|dental care|toothbrush|nebulizer|pill box|hearing aid|walking stick|first aid",
    "Industrial Supplies": r"industrial|commercial grade|soldering|laboratory|electrical wiring|welding|silica gel|desiccant|safety goggles|safety shoes?|steel toe|raw material|bulk chemical|adhesive tape|circuit breaker|power supply|multimeter|bolts?|screws?|fasteners?|pipe fitting|pneumatic|machinery|hydraulic|bearings?|drill bits?|safety gloves|chemical grade",
    "Books": r"paperback|hardcover|edition|novel|story book|workbook|activity book|coloring book|colouring book|isbn",
}
KEEP_PATTERNS = {k: re.compile(r"\b(?:" + expr + r")\b") for k, expr in KEEP_CONTEXT.items()}


def contextual_move(t, source, target):
    """Additional title evidence for the audited destination, never a keyword alone."""
    def has(expr, text=t):
        return re.search(r"\b(?:" + expr + r")\b", text)
    head = t[:85]
    if has(r"spare|replacement parts?|stickers?|repair patches?|gift hamper|gift combos?|bundled with|"
           r"mixed combo|key ?chains?|key ?rings?|for dolls?|costumes?|miniature|figurines?|"
           r"teddy bear print|theme print|printed design|industrial grade|raw materials?|chemical grade"):
        return None
    if target == "Watches" and source in ("Electronics", "Cell Phones", "Computers & Accessories", "Sports"):
        if (has(r"smart ?watch|garmin forerunner", head)
                and has(r"bluetooth calling|amoled|touch ?screen|heart rate|fullview display|fitness tracking|gps|sports modes?")
                and not has(r"charger|charging cable|magnetic charging|adapter|cables?|dock|protector|guard|glass|"
                            r"screen film|cases?|covers?|replacement|strap|band|compatible|accessories|"
                            r"earbuds?|earphones?|combo|speaker|stand|tempered|repair|skin|for smart ?watch|"
                            r"watch box|dummy|battery for|tws|screen for|power ?bank|wristband|watch belt")):
            return "Smartwatch with device features"
    if target == "Cell Phones" and source in ("Electronics", "Computers & Accessories"):
        if (has(r"smartphone", head) and has(r"(?:32|64|128|256|512) ?gb")
                and has(r"ram|\d{4} ?mah|\d+ ?mp") and not has(
                    r"compatible|cover|case|charger|protector|adapter|tablet|tripod|memory card|renewed|refurbished|power bank|cable|stand")):
            return "Smartphone with memory and device specifications"
    if target == "Jewellery" and source in ("Toys and Games", "Home & Kitchen", "Health & Personal Care", "Office Products"):
        if (has(r"rakhi", head) and has(r"bracelet|rakhi for (?:brother|bhai|kids)|silver rakhi|thread rakhi|rakhi thread|rakhi set")
                and not has(r"combo|box|gift|chocolates?|sweets?|thali|making|mould|craft|beads?|envelope|card|toy|"
                            r"mug|hamper|stationery|pouch|pen|diary|cookie|basket|packaging|stamps?|charms?|plate|coin|bottles?|shirts?|diy|keychain|frames?|plush|candy")):
            return "Rakhi bracelet or thread"
    if target == "Toys and Games" and source == "Baby Products":
        if (has(r"soft toy|plush toy|stuffed animal|stuffed toy", head)
                and not has(r"storage|organi[sz]er|net|hammock|pillow|cushion|blanket|quilt|combo|set|hanging|clip|mat|bag|backpack|sheet|"
                            r"sleep|comforter|soother|head|protector|carrier|bottle|mobil[e]|wear|fleece|"
                            r"bath|shoes?|socks?|sling|strap|pouch|towels?|wrap|crib|safety|support|cap|dress|"
                            r"clothing|clothes|feeding|apparel|hoodie|t shirt|hand puppet|stroller|breathing|bed|sofa|seat|chair")):
            return "Standalone stuffed toy"
    if target == "Health & Personal Care" and source in ("Beauty", "Home & Kitchen", "Industrial Supplies"):
        if has(r"hand ?wash", head) and has(r"\d+ ?(?:ml|litres?|liters?|ltrs?|l)") and not has(
                r"kit|empty|bottles? for|dispenser for|hand wash dispenser|soap dispenser|foam pump|base|hand wash only|dishwash|"
                r"shampoo|lotion|body wash|dish wash|making|sles|surfactant|fragrance oil|perfume oil|"
                r"gel base|cosmetic grade|concentrate|paper|laundry|detergent|powder|hand wash bottle|soap pump|container|dispenser bottle"):
            return "Hand wash sold by volume"
    if target == "Bags & Handbags":
        if has(r"for backpacks?|bag covers?|rain covers?|backpack covers?|straps? only|padlocks?|laptop sleeves?|bag sleeve|"
               r"camera|helmet|tactical|saddle|tank bag|motorcycle|hydration|bike|pannier|mount|"
               r"baby carrier|with free bag|pillow|hooks?|sleeve only|raincoat|repair|charms?"):
            return None
        if source in ("Computers & Accessories", "Electronics", "Office Products") and has(
                r"back ?packs?|laptop bags?|rucksacks?|laptop messenger bag", head) and has(
                r"school|college|travel|office|business|compartments?|laptop backpack|\d+ ?(?:l|litres?|liters?)|anti theft|shoulder bag|water resistant"):
            return "Standalone backpack or laptop bag"
        if source in ("Beauty", "Health & Personal Care") and has(r"toiletry bag", head) and has(
                r"travel|organizer|organiser|hanging|waterproof|zipper|pouch") and not has(
                r"bottles?|containers?|with toiletries|filled|skin care kit|brushes|with cosmetics|grooming kit|shaving kit"):
            return "Travel toiletry bag"
    if target == "Home & Kitchen":
        if has(r"commercial|laboratory|acid|powder|concentrate|caustic|bulk|sles|chemical|surfactant|"
               r"spare|brackets?|hook|replacement|machine|pump only|handle only|dispenser only|"
               r"empty bottle|toy|sublimation|refill only|mop head|mop stick|rod only|glue|industrial"):
            return None
        if source in ("Health & Personal Care", "Industrial Supplies", "Grocery & Gourmet Foods"):
            if has(r"spin mop", head) and has(r"mop bucket|with bucket|twin bucket|mop with wringer") and not has(
                    r"only|refills?|spares?|replacement|compatible|stick|rod|handle|head|wheels?|parts?|for spin mop"):
                return "Complete spin mop with bucket"
            if has(r"broom|jhadu", head) and has(r"grass|coconut|phool|jhadu|jhaadu|kharata|no dust|floor cleaning|dustpan") and not has(
                    r"holders?|handles? only|broom handles?|broom heads?|stand|wall mount|hooks?|racks?|clamps?|"
                    r"accessories|concrete|halloween|witch|pooja|mandir|temple|ritual|clip|hangers?|organizers?"):
                return "Household sweeping broom"
            if has(r"coffee mug|ceramic mug", head) and has(r"\d+ ?ml|ceramic|stainless steel") and not has(
                    r"mug press|blank|printing|sublimation|warmer|coasters?|lids? for|mug lid|gift set|hamper|combo|set with|"
                    r"holder|rack|stands?|packaging|chocolate|rakhi|boxes?|thermal paste|resin|decal|stencil|adhesive"):
                return "Finished drinking mug"
            if has(r"wire dish cloth|dish cloths? for washing|kitchen towel roll|kitchen paper towels?|"
                   r"reusable kitchen towels?|microfiber kitchen towels?", head) and not has(r"holders?|racks?|rods?|stands?|dispensers?"):
                return "Dish cloth or kitchen towel"
            if has(r"toilet (?:bowl |cleaning )?brush|bathroom cleaning brush", head) and has(
                    r"with wiper|with holder|brush and holder|brush set|long handle|silicone|disposable toilet brush (?:cleaning system|with \d+)") and not has(
                    r"brush holder|brush heads?|refill heads?|refill pads?|holder for|kit for|compatible with|toilet brush refills?"):
                return "Bathroom cleaning brush"
            if has(r"dustpan with brush|dustpan and brush|broom with dustpan|broom and dustpan|broom dustpan|"
                   r"cobweb broom|jala broom|dustpan brush set|mini dustpan with", head) and not has(r"holders?|stands?|racks?|mount|hooks?|clips?|hangers?"):
                return "Dustpan or broom"
            if has(r"bathroom cleaner spray|bathroom cleaning spray|toilet cleaner|dishwash liquid|dishwashing liquid|"
                   r"dishwash gel|floor cleaner liquid", head) and has(r"spray|liquid|foam|gel|\d+ ?ml|\d+ ?litres?") and not has(
                    r"for toilet cleaner|making|bottles? for|dispenser|hand wash|body wash|air freshener|detergent base"):
                return "Household cleaning product"
        if source in ("Watches", "Toys and Games", "Office Products", "Bags & Handbags"):
            if has(r"lunch box|water bottle", head) and has(r"leak ?proof|stainless steel|bpa free|insulated|\d+ ?ml") and not has(
                    r"bags?|pouches?|holders?|covers?|carriers?|bundle|combo|watch|toy|keychain|strap only|with backpack|gift set"):
                return "Bottle or lunch box"
    if target == "Beauty" and source in ("Bags & Handbags", "Health & Personal Care"):
        if has(r"hair oil applicator comb", head) and has(r"scalp|roller|dispenser|refillable") and not has(r"kit|bundle|treatment|electric|travel bag"):
            return "Hair oil applicator comb"
        if has(r"wax heater", head) and has(r"hair removal|waxing|depilatory") and not has(r"candles?|pot only|liners?|insert|refills?|wax beans only"):
            return "Hair removal wax heater"
    if target == "Office Products":
        if source == "Industrial Supplies" and has(r"bulletin board", head) and has(r"felt|cork|pin board|pinfelt|notice board") and not has(r"pins only|push pins for|border|trims?|for bulletin board"):
            return "Bulletin board"
        if source in ("Baby Products", "Toys and Games", "Bags & Handbags") and has(
                r"pencil (?:case|box|pouch)", t[:60]) and has(r"pencil pouch|geometry|stationery|school|pencil box|eraser") and not has(
                r"backpack|school bag|cosmetics?|makeup|multipurpose|travel|gift set|hamper|combo|bottle|lunch|toy|wallet|lipstick|apple pencil|stylus"):
            return "School pencil case"
    if target == "Electronics" and source in ("Computers & Accessories", "Cell Phones"):
        if has(r"wireless earbuds|bluetooth (?:headphones|earphones)", head) and has(
                r"tws|charging case|playtime|playback|noise cancellation|bluetooth \d") and not has(
                r"case for|cover|adapters?|dongle|receiver|transmitter|charger|cable|tips|skin|cleaning|pouch|speaker|lanyard|silicone"):
            return "Wireless audio device"
    if target == "Cell Phones" and source in ("Electronics", "Computers & Accessories"):
        if has(r"(?:case|screen protector) for (?:iphone|samsung galaxy)|mobile back cover", head) and not has(
                r"tablet|galaxy tab|ipad|earbuds?|airpods?|watch|camera bag|tripod|charger|mount|keyboard|buds|microphone|gimbal"):
            return "Phone case or screen protector"
    if target == "Computers & Accessories" and source in ("Furniture", "Electronics"):
        if has(r"laptop stand|laptop riser", head) and has(r"foldable|alumini?um|ergonomic|macbook|notebook stand|vertical") and not has(
                r"table|desk with|shelf|wheels?|wood|wooden|lapdesk|bed|sofa|tray|desk converter|floor|rolling|mobile cart|projector|monitor arm|trolley"):
            return "Portable laptop stand"
    if target == "Furniture" and source == "Home & Kitchen" and has(r"shoe rack", t[:65]) and has(
            r"layers?|tiers?|shelves|shelf|cabinet|doors?|wooden shoe rack") and not has(
            r"cover for|shoe rack cover|mat|liners?|pads?|sheets?|hooks?|hanging|adhesive|slipper holder|storage bag|wall mounted|fabric only|replacement|shoe boxes?"):
        return "Freestanding shoe rack"
    if target == "Clothing":
        if source == "Baby Products" and has(r"maternity|nursing|feeding", head) and has(
                r"(?:maternity|nursing|feeding) (?:dress|kurti|gown|bra|top|nighty|nightdress|t shirt|kaftan|leggings)") and not has(
                r"pillow|cushion|pads?|inserts?|extender|clips?|straps?|covers?|pumps?|baby clothes|romper|belt|shields?|breast pads?|scarf|apron"):
            return "Maternity garment"
        if source == "Sports" and has(r"sweatshirt|hoodie|track pants", head) and has(
                r"winter|casual|fleece|cotton|printed") and not has(r"sports?|yoga|gym|athletic|jersey|workout|training|running|fitness|cricket|football|cycling|quick dry|tracksuit|activewear"):
            return "Casual clothing"
    return None


def explicit_product(t, source, target):
    """Require product-specific wording even when other ASINs share a photo."""
    def has(pattern, text=t):
        return re.search(r"\b(?:" + pattern + r")\b", text)
    lead = t[:105]
    if (target == "Car & Motorbike" and source == "Industrial Supplies"
            and has(r"car cleaning kit", lead) and has(r"microfiber duster")
            and has(r"interior brush") and not has(r"replacement|spare")):
        return "Car cleaning kit"
    if (source == "Baby Products" and target == "Clothing"
            and has(r"maternity feeding dress with built in privacy nursing cover", lead)
            and has(r"pregnancy maxi gown")):
        return "Maternity dress with built-in cover"
    if has(r"replacement|spares?|for dolls?|doll clothes|costume|miniature|toy set|cases? for|"
           r"industrial grade|commercial|raw material|adhesive tape|repair patch|charms?|"
           r"key ?chains?|for pets?|for dogs?|for cats?|printed on|accessories for"):
        return None
    if target == "Clothing" and source in ("Sports", "Industrial Supplies", "Baby Products",
                                           "Health & Personal Care", "Bags & Handbags"):
        if has(r"baby clothes|pillow|cushion|swaddle|romper|bib|backpack|handbag|hangers?|"
               r"storage|organizer|organiser|covers?|pads?|inserts?|extender|pumps?|bra strap|"
               r"belts?|hooks? for|blouse piece|fabric by|unstitched|tracksuit|workout|gym|"
               r"cycling|athletic|running|jersey|training|sportswear|activewear|sweatshirt for dogs"):
            return None
        if has(r"maternity", lead) and has(r"feeding|nursing") and has(r"dress|nightdress|kurti|nighty|gown|kaftan"):
            return "Maternity dress or nightwear"
        if has(r"readymade saree blouse|denim jeans|anarkali gown|top kurti", lead) and has(r"women|womens|men|girls|ladies"):
            return "Finished garment"
        if source != "Baby Products" and has(r"hoodies?|sweatshirts?", lead) and has(r"oversized|full sleeve|sleeve drop shoulder|"
                r"round neck|v neck|off shoulder|drop shoulder|cotton fleece|puff sleeve|pullover|"
                r"winter|printed hoodies?|heavyweight|full zip"):
            return "Casual hoodie or sweatshirt"
    if target == "Furniture" and source == "Home & Kitchen":
        if has(r"armrest|cover for|sofa covers?|chair covers?|table covers?|legs?|wheels? for|"
               r"chair parts?|casters?|repair|mats?|liners?|sheets?|blankets?|pillows?|cushion covers?|"
               r"wall mount|hanging|trays?|runners?|pads?|throws?|lights?|lamps?|brackets?|"
               r"adhesive|chair base|chair mechanism|lumbar support pillow|backrest cushion"):
            return None
        if has(r"office chair", lead) and has(r"mesh|high back|mid back|reclining|adjustable height|swivel"):
            return "Office chair"
        if has(r"shoe rack", lead) and has(r"\d+ (?:shelf|layer|tier)") and has(r"doors?|plastic|steel|wooden"):
            return "Multi-tier shoe rack"
        if has(r"plastic modular drawer", lead) and has(r"chest of drawers|storage cabinet|drawer unit"):
            return "Drawer cabinet"
        if has(r"engineered wood wardrobe", lead) and has(r"shelf|doors?|bedroom"):
            return "Wardrobe"
        if has(r"coffee table", lead) and has(r"nesting table|nesting coffee table") and has(r"drawer|finish|wood|metal"):
            return "Nesting coffee table"
        if has(r"(?:single|two|three|[123]) seater (?:fabric |wooden |leatherette )?sofa", lead) and not has(r"cover|fabric roll|protector"):
            return "Seating furniture"
    if target == "Home & Kitchen" and source in ("Industrial Supplies", "Health & Personal Care",
                                                  "Pet Supplies", "Cell Phones", "Beauty"):
        if has(r"dog|cat|pet|rabbit|soldering|factory|drill|chemical|handles? only|rod only|"
               r"stick only|head only|brush heads?|for toilet brush|holder only|refill pack|"
               r"compatible with|dispenser|concrete|temple|pooja|ritual|witch|hardware"):
            return None
        if has(r"bathroom cleaning brush with wiper|toilet brush with long handle|toilet brush with \d+ (?:sponge|disposable)", lead):
            return "Bathroom cleaning brush"
        if has(r"gap (?:dust )?cleaner|gap cleaning duster|microfiber gap duster", lead) and has(r"sofa|under bed|under furniture"):
            return "Household gap duster"
        if has(r"(?:steel|ceramic|glass) coffee mug", lead) and not has(r"gift set|combo|hamper|blank|sublimation|press|heater|warmer|holder|rack|coaster|lid for|box|printing|rakhi"):
            return "Finished coffee mug"
    if target == "Beauty" and source in ("Health & Personal Care", "Clothing"):
        if has(r"hair removal wax kit", lead) and has(r"wax heater") and not has(r"candles?|liners?|insert only|spatulas? only"):
            return "Hair removal kit with wax heater"
        if has(r"facial bands?|makeup headband", lead) and has(r"face wash|skincare|makeup"):
            return "Cosmetic headband"
    if target == "Car & Motorbike" and source in ("Industrial Supplies", "Beauty", "Home & Kitchen"):
        if has(r"car cleaning kit|pressure washer gun", lead) and has(r"car wash|car cleaning|bike cleaning") and not has(r"for pressure washer|connector only|nozzle only"):
            return "Car washing equipment"
    if target == "Bags & Handbags" and has(r"luggage cover for suitcase", lead) and has(r"trolley bag") and not has(r"wheels?|casters?"):
        return "Suitcase cover"
    if target == "Sports" and source in ("Baby Products", "Toys and Games") and has(r"willow cricket bat", lead) and not has(r"plastic|foam|toy bat"):
        return "Willow cricket bat"
    return None


def combined_target(t, label):
    # Resolve only signals that the full audit would flag. Moving to that
    # signal makes the result stable on the next run.
    hit = AUDIT_PATTERN.search(t[:105])
    if hit:
        target = list(AUDIT_TERMS)[hit.lastindex - 1]
    else:
        hit = PRODUCT.search(t[:105])
        if not hit:
            return None, None
        target = LABELS[hit.lastindex - 1]
    if target == label:
        return None, None
    if re.search(r"\b(?:industrial hand ?wash|mechanic s hand cleaner|industrial degreaser)\b", t):
        if label == "Industrial Supplies":
            return None, "Likely keep: industrial cleaning agent"
        return None, "Review industrial cleaning agent"
    context = KEEP_PATTERNS[label].search(t) if label in KEEP_PATTERNS else None
    if context:
        return None, "Likely keep: " + context.group()
    proposals = []
    extra = contextual_move(t, label, target)
    if extra:
        proposals.append((target, extra))
    if label in ("Furniture", "Cell Phones", "Electronics"):
        proposals.append(accessory_target(t, label))
    if label in ("Beauty", "Health & Personal Care", "Industrial Supplies"):
        proposals.append(care_home_target(t, label))
    if label in ("Health & Personal Care", "Electronics"):
        proposals.append(product_review_target(t, label))
    if label == "Car & Motorbike":
        proposals.append(car_review_target(t))
    if label == "Baby Products":
        proposals.append(baby_review_target(t))
    if label == "Home & Kitchen":
        reason = furniture_reason(t)
        if reason:
            proposals.append(("Furniture", reason))
    if label == "Industrial Supplies":
        reason = home_goods_reason(t)
        if reason:
            proposals.append(("Home & Kitchen", reason))
        household = household_target(t)
        if household:
            proposals.append((household, "Household product"))
    reason = stationery_reason(t, label)
    if reason:
        proposals.append(("Office Products", reason))
    general = infer(t, label)
    if general and general != label:
        proposals.append((general, hit.group()))
    matches = [pair for pair in proposals if pair]
    if not matches:
        product = explicit_product(t, label, target)
        if product:
            return target, product
    if not matches or any(pair[0] != target for pair in matches):
        if re.search(r"\b(?:charger|charging cable|screen protector|tempered glass|watch strap|"
                     r"spare|replacement|refills?|attachment|repair patch|holders?|accessories|"
                     r"broom handles?|stickers?|adhesive|covers?|lens protector|cases? for)\b", t):
            return None, "Review accessory or part: " + hit.group()
        if re.search(r"\b(?:combo|gift|hamper|bundle|pack of|kit|set of|rakhi)\b", t):
            return None, "Review bundle or occasion: " + hit.group()
        return None, "Review only: " + hit.group()
    return matches[0]


class Database:
    def __init__(self, url: str, timeout: int = 10, max_retries: int = 3, amazon_categories=None):
        self.url = url
        self.amazon_categories = amazon_categories
        self._saved_india_asins = set()
        self.timeout = timeout
        self.max_retries = max_retries
        self.conn = None
        self.available = False
 
    def connect(self) -> bool:
        if not self.url or not DB_AVAILABLE:
            logger.warning("[DB] Not available")
            return False
        for attempt in range(1, self.max_retries + 1):
            try:
                logger.info(f"[DB] Connecting (attempt {attempt}/{self.max_retries})...")
                self.conn = psycopg2.connect(self.url, connect_timeout=self.timeout)
                self.conn.autocommit = False
                self.available = True
                logger.info("[DB] Connected successfully")
                return True
            except Exception as e:
                logger.error(f"[DB] Connection error: {e}")
                if attempt < self.max_retries:
                    time.sleep(attempt * 2)
        return False
 
    def disconnect(self):
        if self.conn:
            try:
                if not self.conn.closed:
                    self.conn.commit()
                self.conn.close()
            except Exception as e:
                logger.error(f"[DB] Disconnect error: {e}")
            self.conn = None
            self.available = False
            logger.info("[DB] Disconnected")
 
    def create_tables(self) -> bool:
        if not self.available:
            return False
       
        # Keep your existing Amazon table structure
        create_amazon_table = """
        CREATE TABLE IF NOT EXISTS rapidapi_amazon_products (
            id SERIAL PRIMARY KEY,
            asin VARCHAR(50) NOT NULL,
            category_id VARCHAR(50),
            category_name VARCHAR(200),
            product_title TEXT,
            product_url TEXT,
            product_photo TEXT,
            product_price TEXT,
            product_price_numeric DECIMAL(10,2),
            product_original_price TEXT,
            product_original_price_numeric DECIMAL(10,2),
            product_star_rating TEXT,
            product_star_rating_numeric DECIMAL(3,2),
            product_num_ratings INTEGER,
            is_best_seller BOOLEAN DEFAULT FALSE,
            is_amazon_choice BOOLEAN DEFAULT FALSE,
            is_prime BOOLEAN DEFAULT FALSE,
            sales_volume TEXT,
            country VARCHAR(10),
            raw_data JSONB,
            avg_price DECIMAL(10,2),
            min_price DECIMAL(10,2),
            max_price DECIMAL(10,2),
            avg_sales_volume DECIMAL(15,2),
            min_sales_volume DECIMAL(15,2),
            max_sales_volume DECIMAL(15,2),
            created_at TIMESTAMPTZ DEFAULT now(),
            updated_at TIMESTAMPTZ DEFAULT now(),
            UNIQUE (asin, category_id, country)
        );
       
        CREATE INDEX IF NOT EXISTS idx_rapidapi_asin ON rapidapi_amazon_products(asin);
        CREATE INDEX IF NOT EXISTS idx_rapidapi_category ON rapidapi_amazon_products(category_id);
        CREATE INDEX IF NOT EXISTS idx_rapidapi_updated ON rapidapi_amazon_products(updated_at);
        """
       
        # Create separate Flipkart table
        create_flipkart_table = """
        CREATE TABLE IF NOT EXISTS rapidapi_flipkart_products (
            id SERIAL PRIMARY KEY,
            pid VARCHAR(100) NOT NULL,
            item_id VARCHAR(100),
            listing_id VARCHAR(100),
            category_id VARCHAR(100),
            category_name VARCHAR(200),
            brand VARCHAR(200),
            product_title TEXT,
            product_subtitle TEXT,
            product_url TEXT,
            product_photo TEXT,
            product_price DECIMAL(10,2),
            product_mrp DECIMAL(10,2),
            product_star_rating DECIMAL(3,2),
            product_rating_count INTEGER,
            product_review_count INTEGER,
            is_sponsored BOOLEAN DEFAULT FALSE,
            stock_status VARCHAR(50),
            highlights JSONB,
            rating_breakup JSONB,
            sales_volume TEXT,
            estimated_sales DECIMAL(15,2),
            country VARCHAR(10),
            raw_data JSONB,
            avg_price DECIMAL(10,2),
            min_price DECIMAL(10,2),
            max_price DECIMAL(10,2),
            avg_sales_volume DECIMAL(15,2),
            min_sales_volume DECIMAL(15,2),
            max_sales_volume DECIMAL(15,2),
            created_at TIMESTAMPTZ DEFAULT now(),
            updated_at TIMESTAMPTZ DEFAULT now(),
            UNIQUE (pid, category_id, country)
        );
       
        CREATE INDEX IF NOT EXISTS idx_flipkart_pid ON rapidapi_flipkart_products(pid);
        CREATE INDEX IF NOT EXISTS idx_flipkart_category ON rapidapi_flipkart_products(category_id);
        CREATE INDEX IF NOT EXISTS idx_flipkart_brand ON rapidapi_flipkart_products(brand);
        CREATE INDEX IF NOT EXISTS idx_flipkart_updated ON rapidapi_flipkart_products(updated_at);
        """
       
        try:
            with self.conn.cursor() as cur:
                cur.execute(create_amazon_table)
                cur.execute(create_flipkart_table)
            self.conn.commit()
            logger.info("[DB] Tables created successfully (rapidapi_amazon_products & rapidapi_flipkart_products)")
            return True
        except Exception as e:
            logger.error(f"[DB] Table creation error: {e}")
            if self.conn:
                self.conn.rollback()
            return False
 
    def _india_rows(self, cur, rows, asins):
        # The existing unique key includes category_id. Serialize this short
        # lookup + upsert across collector workers, including first-time ASINs.
        cur.execute("SELECT pg_advisory_xact_lock(hashtext('rapidapi_amazon_products:IN'))")
        cur.execute("""
            SELECT asin, category_id, category_name, product_title
            FROM rapidapi_amazon_products
            WHERE country = 'IN' AND asin = ANY(%s)
            FOR UPDATE
        """, (asins,))
        existing = {}
        for asin, node, label, title in cur:
            existing.setdefault(asin, []).append((node, label, title))

        categories = self.amazon_categories
        result = []
        for row in rows:
            if row[17] != "IN":
                result.append(row)
                continue
            asin, node, label, title = row[:4]
            matches = existing.get(asin, [])
            if len(matches) > 1:
                logger.warning("[AMAZON IN] Skipped conflicting stored rows for %s", asin)
                continue
            if matches:
                node, label, stored_title = matches[0]
                if not node or (title and stored_title and unrelated(
                        normalized(title), normalized(stored_title))):
                    logger.warning("[AMAZON IN] Skipped conflicting listing for %s", asin)
                    continue
            else:
                if not categories or node not in categories or not title:
                    logger.warning("[AMAZON IN] Skipped missing category or title for %s", asin)
                    continue
                label = categories[node]
                text = normalized(title)
                target, reason = combined_target(text, label)
                if target:
                    destination = choose_node(target, node, text, categories)
                    if not destination or categories.get(destination) != target:
                        logger.warning("[AMAZON IN] No configured destination for %s: %s", asin, target)
                        continue
                    node, label = destination, target
                elif reason and reason.startswith("Review"):
                    logger.warning("[AMAZON IN] Held %s for category review: %s", asin, reason)
                    continue
            result.append((asin, node, label, *row[3:]))
        return result

    def save_amazon_products(self, products: List[Dict]) -> int:
        """Save Amazon products to rapidapi_amazon_products table"""
        if not self.available or not products:
            return 0

        seen_keys = set()
        tuples = []
        for p in products:
            asin = p.get("asin")
            category_id = p.get("category_id")
            country = p.get("country")
            if country == "IN":
                asin = str(asin or "").strip().upper()
                if not re.fullmatch(r"[A-Z0-9]{10}", asin) or asin in self._saved_india_asins:
                    continue
            key = (asin, country) if country == "IN" else (asin, category_id, country)
            if not asin or key in seen_keys:
                continue
            seen_keys.add(key)
            try:
                current_price = p.get("product_price_numeric")
                original_price = p.get("product_original_price_numeric")
                avg_price, min_price, max_price = ProductAnalytics.calculate_price_range(
                    current_price, original_price
                )
                current_sales = ProductAnalytics.parse_sales_volume(p.get("sales_volume"))
                avg_sales, min_sales, max_sales = ProductAnalytics.estimate_sales_range(
                    current_sales,
                    p.get("is_best_seller", False),
                    p.get("is_prime", False)
                )
                tuples.append((
                    asin,
                    p.get("category_id"),
                    p.get("category_name"),
                    p.get("product_title"),
                    p.get("product_url"),
                    p.get("product_photo"),
                    p.get("product_price"),
                    p.get("product_price_numeric"),
                    p.get("product_original_price"),
                    p.get("product_original_price_numeric"),
                    p.get("product_star_rating"),
                    p.get("product_star_rating_numeric"),
                    int(p.get("product_num_ratings")) if p.get("product_num_ratings") not in (None, "") else None,
                    bool(p.get("is_best_seller", False)),
                    bool(p.get("is_amazon_choice", False)),
                    bool(p.get("is_prime", False)),
                    p.get("sales_volume"),
                    p.get("country"),
                    Json(p.get("raw_data", {})),
                    avg_price, min_price, max_price,
                    avg_sales, min_sales, max_sales
                ))
            except Exception as e:
                logger.debug(f"[DB] Skip Amazon product {p.get('asin')}: {e}")
                continue

        if not tuples:
            return 0

        insert_sql = """
        INSERT INTO rapidapi_amazon_products (
            asin, category_id, category_name, product_title, product_url,
            product_photo, product_price, product_price_numeric,
            product_original_price, product_original_price_numeric,
            product_star_rating, product_star_rating_numeric,
            product_num_ratings, is_best_seller, is_amazon_choice,
            is_prime, sales_volume, country, raw_data,
            avg_price, min_price, max_price,
            avg_sales_volume, min_sales_volume, max_sales_volume
        )
        VALUES %s
        ON CONFLICT (asin, category_id, country) DO UPDATE
        SET
            product_price = EXCLUDED.product_price,
            product_price_numeric = EXCLUDED.product_price_numeric,
            avg_price = EXCLUDED.avg_price,
            min_price = EXCLUDED.min_price,
            max_price = EXCLUDED.max_price,
            avg_sales_volume = EXCLUDED.avg_sales_volume,
            min_sales_volume = EXCLUDED.min_sales_volume,
            max_sales_volume = EXCLUDED.max_sales_volume,
            updated_at = now()
        ;
        """
        try:
            with self.conn.cursor() as cur:
                india_asins = [row[0] for row in tuples if row[17] == "IN"]
                if india_asins:
                    tuples = self._india_rows(cur, tuples, india_asins)
                if tuples:
                    execute_values(cur, insert_sql, tuples, page_size=100)

            self.conn.commit()
            if not tuples:
                return 0
            self._saved_india_asins.update(row[0] for row in tuples if row[17] == "IN")
            logger.info(f"[DB] COMMITTED {len(tuples)} Amazon products")

            with self.conn.cursor() as cur:
                cur.execute("SELECT COUNT(*) FROM rapidapi_amazon_products WHERE updated_at > NOW() - INTERVAL '1 minute';")
                recent_count = cur.fetchone()[0]
                logger.info(f"[DB] VERIFIED: {recent_count} Amazon records updated")

            return len(tuples)
        except Exception as e:
            logger.error(f"[DB] Amazon save error: {e}")
            if self.conn:
                self.conn.rollback()
            return 0
 
    def save_flipkart_products(self, products: List[Dict]) -> int:
        """Save Flipkart products to rapidapi_flipkart_products table"""
        if not self.available or not products:
            return 0

        seen_keys = set()
        tuples = []
        for p in products:
            pid = p.get("pid")
            category_id = p.get("category_id")
            country = p.get("country")
            key = (pid, category_id, country)
            if not pid or key in seen_keys:
                continue
            seen_keys.add(key)
            try:
                current_price = p.get("product_price")
                original_price = p.get("product_mrp")
                avg_price, min_price, max_price = ProductAnalytics.calculate_price_range(
                    current_price, original_price
                )
                current_sales = ProductAnalytics.parse_sales_volume(p.get("sales_volume"))
                avg_sales, min_sales, max_sales = ProductAnalytics.estimate_sales_range(
                    current_sales, False, False
                )
                tuples.append((
                    p.get("pid"),
                    p.get("item_id"),
                    p.get("listing_id"),
                    p.get("category_id"),
                    p.get("category_name"),
                    p.get("brand"),
                    p.get("product_title"),
                    p.get("product_subtitle"),
                    p.get("product_url"),
                    p.get("product_photo"),
                    p.get("product_price"),
                    p.get("product_mrp"),
                    p.get("product_star_rating"),
                    int(p.get("product_rating_count")) if p.get("product_rating_count") not in (None, "") else None,
                    int(p.get("product_review_count")) if p.get("product_review_count") not in (None, "") else None,
                    bool(p.get("is_sponsored", False)),
                    p.get("stock_status"),
                    Json(p.get("highlights", [])),
                    Json(p.get("rating_breakup", {})),
                    p.get("sales_volume"),
                    p.get("estimated_sales"),
                    p.get("country"),
                    Json(p.get("raw_data", {})),
                    avg_price, min_price, max_price,
                    avg_sales, min_sales, max_sales
                ))
            except Exception as e:
                logger.debug(f"[DB] Skip Flipkart product {p.get('pid')}: {e}")
                continue

        if not tuples:
            return 0

        insert_sql = """
        INSERT INTO rapidapi_flipkart_products (
            pid, item_id, listing_id, category_id, category_name, brand,
            product_title, product_subtitle, product_url, product_photo,
            product_price, product_mrp, product_star_rating,
            product_rating_count, product_review_count, is_sponsored,
            stock_status, highlights, rating_breakup, sales_volume,
            estimated_sales, country, raw_data,
            avg_price, min_price, max_price,
            avg_sales_volume, min_sales_volume, max_sales_volume
        )
        VALUES %s
        ON CONFLICT (pid, category_id, country) DO UPDATE
        SET
            product_price = EXCLUDED.product_price,
            product_mrp = EXCLUDED.product_mrp,
            avg_price = EXCLUDED.avg_price,
            min_price = EXCLUDED.min_price,
            max_price = EXCLUDED.max_price,
            sales_volume = EXCLUDED.sales_volume,
            estimated_sales = EXCLUDED.estimated_sales,
            avg_sales_volume = EXCLUDED.avg_sales_volume,
            min_sales_volume = EXCLUDED.min_sales_volume,
            max_sales_volume = EXCLUDED.max_sales_volume,
            updated_at = now()
        ;
        """
        try:
            with self.conn.cursor() as cur:
                execute_values(cur, insert_sql, tuples, page_size=100)

            self.conn.commit()
            logger.info(f"[DB] COMMITTED {len(tuples)} Flipkart products")

            with self.conn.cursor() as cur:
                cur.execute("SELECT COUNT(*) FROM rapidapi_flipkart_products WHERE updated_at > NOW() - INTERVAL '1 minute';")
                recent_count = cur.fetchone()[0]
                logger.info(f"[DB] VERIFIED: {recent_count} Flipkart records updated")

            return len(tuples)
        except Exception as e:
            logger.error(f"[DB] Flipkart save error: {e}")
            if self.conn:
                self.conn.rollback()
            return 0
 
    def get_amazon_stats(self):
        if not self.available:
            return None
        try:
            with self.conn.cursor() as cur:
                cur.execute("""
                    SELECT COUNT(*) as total,
                           COUNT(DISTINCT asin) as unique_asins,
                           COUNT(DISTINCT category_id) as categories,
                           AVG(avg_price) as overall_avg_price,
                           AVG(avg_sales_volume) as overall_avg_sales,
                           MAX(updated_at) as last_updated
                    FROM rapidapi_amazon_products
                    WHERE country = %s
                """, ('IN',))
                r = cur.fetchone()
            return {
                "total": r[0],
                "unique_products": r[1],
                "categories": r[2],
                "avg_price": float(r[3]) if r[3] else None,
                "avg_sales": float(r[4]) if r[4] else None,
                "last_updated": r[5]
            }
        except Exception as e:
            logger.error(f"[DB] Amazon stats error: {e}")
            return None
   
    def get_flipkart_stats(self):
        if not self.available:
            return None
        try:
            with self.conn.cursor() as cur:
                cur.execute("""
                    SELECT COUNT(*) as total,
                           COUNT(DISTINCT pid) as unique_pids,
                           COUNT(DISTINCT category_id) as categories,
                           AVG(avg_price) as overall_avg_price,
                           AVG(estimated_sales) as overall_avg_sales,
                           MAX(updated_at) as last_updated
                    FROM rapidapi_flipkart_products
                    WHERE country = %s
                """, ('IN',))
                r = cur.fetchone()
            return {
                "total": r[0],
                "unique_products": r[1],
                "categories": r[2],
                "avg_price": float(r[3]) if r[3] else None,
                "avg_sales": float(r[4]) if r[4] else None,
                "last_updated": r[5]
            }
        except Exception as e:
            logger.error(f"[DB] Flipkart stats error: {e}")
            return None
 
 
class MultiPlatformCollector:
    def __init__(self, config: Config):
        self.config = config
        self.db = Database(config.DATABASE_URL, config.DB_CONNECT_TIMEOUT, config.DB_MAX_RETRIES,
                           amazon_categories=config.CATEGORIES)
       
        # Initialize API clients
        self.amazon_api = None
        self.flipkart_api = None
       
        if config.ENABLE_AMAZON:
            self.amazon_api = RapidAPIClient(config.RAPIDAPI_KEY, config.RAPIDAPI_HOST)
            logger.info("[INIT] Amazon API client initialized")
           
        if config.ENABLE_FLIPKART:
            self.flipkart_api = RapidAPIClient(config.FLIPKART_RAPIDAPI_KEY, config.FLIPKART_RAPIDAPI_HOST)
            logger.info("[INIT] Flipkart API client initialized")
 
    def _parse_price(self, price_value) -> Optional[float]:
        if not price_value:
            return None
        try:
            if isinstance(price_value, (int, float)):
                return float(price_value)
            return float(re.sub(r'[^\d.]', '', str(price_value)))
        except:
            return None
 
    def _parse_rating(self, rating_value) -> Optional[float]:
        if not rating_value:
            return None
        try:
            if isinstance(rating_value, (int, float)):
                return float(rating_value)
            match = re.search(r'(\d+(\.\d+)?)', str(rating_value))
            return float(match.group(1)) if match else None
        except:
            return None
 
    # ==================== AMAZON METHODS ====================
   
    def extract_amazon_products(self, response: Dict, category_id: str, category_name: str) -> List[Dict]:
        products = []
        if not response or response.get("status") != "OK":
            return products
       
        for item in response.get("data", {}).get("products", []):
            if not item.get("asin"):
                continue
            products.append({
                "asin": item.get("asin"),
                "category_id": category_id,
                "category_name": category_name,
                "product_title": item.get("product_title"),
                "product_url": item.get("product_url"),
                "product_photo": item.get("product_photo"),
                "product_price": item.get("product_price"),
                "product_price_numeric": self._parse_price(item.get("product_price")),
                "product_original_price": item.get("product_original_price"),
                "product_original_price_numeric": self._parse_price(item.get("product_original_price")),
                "product_star_rating": item.get("product_star_rating"),
                "product_star_rating_numeric": self._parse_rating(item.get("product_star_rating")),
                "product_num_ratings": item.get("product_num_ratings", 0),
                "is_best_seller": item.get("is_best_seller", False),
                "is_amazon_choice": item.get("is_amazon_choice", False),
                "is_prime": item.get("is_prime", False),
                "sales_volume": item.get("sales_volume"),
                "country": self.config.COUNTRY,
                "raw_data": item
            })
        return products
 
    def collect_amazon_category(self, category_id: str, category_name: str):
        logger.info(f"\n{'='*70}\n[AMAZON] Collecting {category_name}")
        total = 0
        for page in range(1, self.config.MAX_PAGES + 1):
            logger.info(f"[AMAZON] Page {page}/{self.config.MAX_PAGES}...")
            response = self.amazon_api.get_amazon_products_by_category(
                category_id=category_id, page=page, country=self.config.COUNTRY
            )
            if not response:
                break
            products = self.extract_amazon_products(response, category_id, category_name)
            if not products:
                break
            saved = self.db.save_amazon_products(products)
            total += saved
            if saved > 0:
                logger.info(f"[AMAZON] Saved {saved} products")
            if page < self.config.MAX_PAGES:
                time.sleep(2)
        logger.info(f"[AMAZON] Total: {total} products saved for {category_name}")
        return {"success": total > 0, "count": total}
   
    # ==================== FLIPKART METHODS ====================
   
    def extract_flipkart_products(self, response: Dict, category_query: str, category_name: str) -> List[Dict]:
        products = []
        if not response or not response.get("success"):
            return products
       
        data_items = response.get("data", [])
        if not isinstance(data_items, list):
            return products
           
        for item in data_items:
            if not item.get("pid"):
                continue
           
            # Extract rating information
            rating_info = item.get("rating", {})
            avg_rating = rating_info.get("average") if isinstance(rating_info, dict) else None
            rating_count = rating_info.get("count", 0) if isinstance(rating_info, dict) else 0
            review_count = rating_info.get("reviewCount", 0) if isinstance(rating_info, dict) else 0
            rating_breakup = rating_info.get("breakup", []) if isinstance(rating_info, dict) else []
           
            # Get images and highlights
            images = item.get("images", [])
            first_image = images[0] if images and len(images) > 0 else None
            highlights = item.get("highlights", [])
           
            # Get prices
            current_price = self._parse_price(item.get("price"))
            mrp = self._parse_price(item.get("mrp"))
           
            # ESTIMATE SALES for Flipkart
            estimated_sales = ProductAnalytics.estimate_flipkart_sales(
                rating_count=rating_count,
                review_count=review_count,
                star_rating=self._parse_rating(avg_rating),
                price=current_price
            )
           
            # Format sales volume text
            sales_volume_text = None
            if estimated_sales:
                if estimated_sales >= 1_000_000:
                    sales_volume_text = f"{estimated_sales / 1_000_000:.1f}M+ bought"
                elif estimated_sales >= 1_000:
                    sales_volume_text = f"{estimated_sales / 1_000:.1f}K+ bought"
                else:
                    sales_volume_text = f"{int(estimated_sales)}+ bought"
           
            products.append({
                "pid": item.get("pid"),
                "item_id": item.get("itemId"),
                "listing_id": item.get("listingId"),
                "category_id": category_query,
                "category_name": category_name,
                "brand": item.get("brand"),
                "product_title": item.get("title"),
                "product_subtitle": item.get("subTitle"),
                "product_url": item.get("url"),
                "product_photo": first_image,
                "product_price": current_price,
                "product_mrp": mrp,
                "product_star_rating": self._parse_rating(avg_rating),
                "product_rating_count": rating_count,
                "product_review_count": review_count,
                "is_sponsored": item.get("isSponsored", False),
                "stock_status": item.get("stock"),
                "highlights": highlights,
                "rating_breakup": rating_breakup,
                "sales_volume": sales_volume_text,
                "estimated_sales": estimated_sales,
                "country": "IN",
                "raw_data": item
            })
        return products
 
    def collect_flipkart_category(self, category_id: str, category_name: str):
        logger.info(f"\n{'='*70}\n[FLIPKART] Collecting {category_name}")
        total = 0
       
        # Use category-based endpoint (BASIC plan compatible)
        for page in range(1, self.config.FLIPKART_MAX_PAGES + 1):
            logger.info(f"[FLIPKART] Page {page}/{self.config.FLIPKART_MAX_PAGES}...")
           
            # Call the category endpoint
            response = self.flipkart_api.get_flipkart_products_by_category(
                category_id=category_id, page=page
            )
           
            if not response:
                logger.warning(f"[FLIPKART] No response for page {page}, stopping collection")
                break
               
            products = self.extract_flipkart_products(response, category_id, category_name)
            if not products:
                logger.warning(f"[FLIPKART] No products found on page {page}, stopping collection")
                break
               
            saved = self.db.save_flipkart_products(products)
            total += saved
            if saved > 0:
                logger.info(f"[FLIPKART] Saved {saved} products")
            if page < self.config.MAX_PAGES:
                time.sleep(2)
               
        logger.info(f"[FLIPKART] Total: {total} products saved for {category_name}")
        return {"success": total > 0, "count": total}
   
    # ==================== MAIN COLLECTION LOGIC ====================
   
    def collect_all(self):
        results = {"amazon": [], "flipkart": []}
        logger.info("[START] Multi-platform collection starting")
       
        if not self.db.connect() or not self.db.create_tables():
            logger.error("[FATAL] Database required")
            return results
 
        # Collect Amazon data
        collect_amazon = self.config.ENABLE_AMAZON and self.amazon_api
        if collect_amazon and self.config.COUNTRY == "IN":
            self.db._saved_india_asins.clear()
        if collect_amazon:
            logger.info(f"\n{'#'*70}\n[AMAZON] Starting Amazon collection\n{'#'*70}")
            for i, (cat_id, cat_name) in enumerate(self.config.CATEGORIES.items(), 1):
                logger.info(f"\n[AMAZON] Category {i}/{len(self.config.CATEGORIES)}")
                res = self.collect_amazon_category(cat_id, cat_name)
                results["amazon"].append(res)
                if i < len(self.config.CATEGORIES):
                    time.sleep(3)
       
        # Collect Flipkart data
        if self.config.ENABLE_FLIPKART and self.flipkart_api:
            logger.info(f"\n{'#'*70}\n[FLIPKART] Starting Flipkart collection\n{'#'*70}")
            for i, (cat_query, cat_name) in enumerate(self.config.FLIPKART_CATEGORIES.items(), 1):
                logger.info(f"\n[FLIPKART] Category {i}/{len(self.config.FLIPKART_CATEGORIES)}")
                res = self.collect_flipkart_category(cat_query, cat_name)
                results["flipkart"].append(res)
                if i < len(self.config.FLIPKART_CATEGORIES):
                    time.sleep(3)
       
        # Final commit
        if self.db.conn and not self.db.conn.closed:
            self.db.conn.commit()
            logger.info("[DB] Final commit completed")
       
        return results
 
 
def main():
    try:
        cfg = Config()
        collector = MultiPlatformCollector(cfg)
        results = collector.collect_all()
 
        # Display statistics
        logger.info(f"\n{'='*70}\n[FINAL STATISTICS]\n{'='*70}")
       
        if cfg.ENABLE_AMAZON:
            amazon_stats = collector.db.get_amazon_stats()
            if amazon_stats:
                logger.info(f"\n[AMAZON STATS]")
                logger.info(f"  Products: {amazon_stats['total']}")
                logger.info(f"  Unique ASINs: {amazon_stats['unique_products']}")
                logger.info(f"  Categories: {amazon_stats['categories']}")
                if amazon_stats.get('avg_price'):
                    logger.info(f"  Avg Price: Rs {amazon_stats['avg_price']:.2f}")
                if amazon_stats.get('avg_sales'):
                    logger.info(f"  Avg Sales: {amazon_stats['avg_sales']:,.0f}")
                if amazon_stats.get('last_updated'):
                    logger.info(f"  Last Updated: {amazon_stats['last_updated']}")
       
        if cfg.ENABLE_FLIPKART:
            flipkart_stats = collector.db.get_flipkart_stats()
            if flipkart_stats:
                logger.info(f"\n[FLIPKART STATS]")
                logger.info(f"  Products: {flipkart_stats['total']}")
                logger.info(f"  Unique PIDs: {flipkart_stats['unique_products']}")
                logger.info(f"  Categories: {flipkart_stats['categories']}")
                if flipkart_stats.get('avg_price'):
                    logger.info(f"  Avg Price: Rs {flipkart_stats['avg_price']:.2f}")
                if flipkart_stats.get('avg_sales'):
                    logger.info(f"  Avg Estimated Sales: {flipkart_stats['avg_sales']:,.0f}")
                if flipkart_stats.get('last_updated'):
                    logger.info(f"  Last Updated: {flipkart_stats['last_updated']}")
       
        amazon_total = sum(r.get("count", 0) for r in results.get("amazon", []))
        flipkart_total = sum(r.get("count", 0) for r in results.get("flipkart", []))
        logger.info(f"\n[COMPLETE] Amazon: {amazon_total} | Flipkart: {flipkart_total} | Total: {amazon_total + flipkart_total}")
 
    except KeyboardInterrupt:
        logger.info("\n[STOP] Interrupted")
    except Exception as e:
        logger.error(f"[ERROR] {e}", exc_info=True)
    finally:
        try:
            collector.db.disconnect()
        except:
            pass
 
 
if __name__ == "__main__":
    main()
