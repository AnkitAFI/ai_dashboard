#!/usr/bin/env python3
"""
RapidAPI Amazon US Data Collector
Mirrors the Amazon India catalog collector logic into a separate
`rapidapi_amazon_us_products` table using isolated `AMAZON_US_*` env vars.
"""

import argparse
import http.client
import json
import logging
import os
import re
import sys
import time
from pathlib import Path
from typing import Dict, List, Optional, Tuple
from urllib.parse import urlencode

from dotenv import load_dotenv

try:
    import psycopg2
    from psycopg2.extras import Json, execute_values

    DB_AVAILABLE = True
except Exception:
    DB_AVAILABLE = False

BASE_DIR = Path(__file__).resolve().parent.parent
LOG_FILE = BASE_DIR / "rapidapi_amazon_us.log"

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s - %(levelname)s - %(message)s",
    handlers=[
        logging.FileHandler(LOG_FILE, encoding="utf-8"),
        logging.StreamHandler(sys.stdout),
    ],
)
logger = logging.getLogger(__name__)


def _load_env() -> None:
    """Load environment variables from server_py/.env if present, else default dotenv search."""
    env_path = BASE_DIR / ".env"
    if env_path.exists():
        load_dotenv(dotenv_path=env_path)
    else:
        load_dotenv()


class RapidAPIUSClient:
    """Minimal HTTPS client for RapidAPI Amazon endpoints."""

    def __init__(self, api_key: str, host: str):
        self.api_key = api_key
        self.host = host
        self.headers = {
            "x-rapidapi-key": api_key,
            "x-rapidapi-host": host,
        }

    def _make_request(self, endpoint: str, method: str = "GET") -> Optional[Dict]:
        conn = None
        try:
            conn = http.client.HTTPSConnection(self.host, timeout=30)
            conn.request(method, endpoint, headers=self.headers)
            resp = conn.getresponse()
            data = resp.read()
            if resp.status == 200:
                return json.loads(data.decode("utf-8"))
            logger.error(f"[RapidAPI US] HTTP {resp.status}: {data[:500]}")
            return None
        except Exception as e:
            logger.error(f"[RapidAPI US] Request error: {e}")
            return None
        finally:
            if conn:
                try:
                    conn.close()
                except Exception:
                    pass

    def get_products_by_category(
        self,
        category_id: str,
        page: int = 1,
        country: str = "US",
        sort_by: str = "RELEVANCE",
        product_condition: str = "ALL",
        is_prime: str = "false",
        deals_and_discounts: str = "NONE",
    ) -> Optional[Dict]:
        query = urlencode(
            {
                "category_id": category_id,
                "page": page,
                "country": country,
                "sort_by": sort_by,
                "product_condition": product_condition,
                "is_prime": is_prime,
                "deals_and_discounts": deals_and_discounts,
            }
        )
        return self._make_request(f"/products-by-category?{query}", method="GET")

    def get_category_list(self, country: str = "US") -> Optional[Dict]:
        query = urlencode({"country": country})
        return self._make_request(f"/product-category-list?{query}", method="GET")


class ProductAnalytics:
    """Calculate price and sales range analytics (same logic as India collector)."""

    @staticmethod
    def parse_sales_volume(sales_text: str) -> Optional[float]:
        if not sales_text:
            return None
        try:
            text = str(sales_text).upper()
            match = re.search(r"(\d+\.?\d*)", text)
            if not match:
                return None
            number = float(match.group(1))
            if "M" in text:
                number *= 1_000_000
            elif "K" in text:
                number *= 1_000
            return number
        except Exception:
            return None

    @staticmethod
    def calculate_price_range(
        current_price: Optional[float],
        original_price: Optional[float],
    ) -> Tuple[Optional[float], Optional[float], Optional[float]]:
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
    def estimate_sales_range(
        current_sales: Optional[float],
        is_best_seller: bool = False,
        is_prime: bool = False,
    ) -> Tuple[Optional[float], Optional[float], Optional[float]]:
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


class USConfig:
    """Configuration isolated to AMAZON_US_* variables (never reads India RAPIDAPI_KEY)."""

    def __init__(self, require_categories: bool = True):
        _load_env()
        self.DATABASE_URL = os.getenv("DATABASE_URL")

        self.AMAZON_US_RAPIDAPI_KEY = os.getenv("AMAZON_US_RAPIDAPI_KEY")
        self.AMAZON_US_RAPIDAPI_HOST = os.getenv(
            "AMAZON_US_RAPIDAPI_HOST", "real-time-amazon-data.p.rapidapi.com"
        )
        self.COUNTRY = os.getenv("AMAZON_US_COUNTRY", "US")
        self.SORT_BY = os.getenv("AMAZON_US_SORT_BY", "RELEVANCE")
        self.PRODUCT_CONDITION = os.getenv("AMAZON_US_PRODUCT_CONDITION", "ALL")
        self.IS_PRIME = os.getenv("AMAZON_US_IS_PRIME", "false")
        self.DEALS_AND_DISCOUNTS = os.getenv("AMAZON_US_DEALS_AND_DISCOUNTS", "NONE")
        self.MAX_PAGES = int(os.getenv("AMAZON_US_MAX_PAGES", "10"))
        self.DB_CONNECT_TIMEOUT = int(os.getenv("DB_CONNECT_TIMEOUT", "10"))
        self.DB_MAX_RETRIES = int(os.getenv("DB_MAX_RETRIES", "3"))

        if not self.AMAZON_US_RAPIDAPI_KEY:
            raise ValueError(
                "Missing AMAZON_US_RAPIDAPI_KEY in environment/.env"
            )

        self.CATEGORIES = self._load_us_categories()
        if require_categories and not self.CATEGORIES:
            raise ValueError(
                "Missing AMAZON_US_CATEGORIES in environment/.env. "
                "Run with --list-categories first to fetch valid US category IDs."
            )

        logger.info(
            f"[CONFIG] Loaded US config - Country: {self.COUNTRY}, "
            f"Categories: {len(self.CATEGORIES)}, Max Pages: {self.MAX_PAGES}"
        )

    @staticmethod
    def _load_us_categories() -> Dict[str, str]:
        categories_env = os.getenv("AMAZON_US_CATEGORIES", "").strip()
        if not categories_env:
            return {}
        categories: Dict[str, str] = {}
        for cat in categories_env.split(","):
            if ":" in cat:
                cat_id, cat_name = cat.split(":", 1)
                if cat_id.strip():
                    categories[cat_id.strip()] = cat_name.strip()
        return categories


class USDatabase:
    """PostgreSQL persistence for `rapidapi_amazon_us_products` and its history table."""

    TABLE_NAME = "rapidapi_amazon_us_products"
    HISTORY_TABLE_NAME = "rapidapi_amazon_us_products_history"

    def __init__(self, url: str, timeout: int = 10, max_retries: int = 3):
        self.url = url
        self.timeout = timeout
        self.max_retries = max_retries
        self.conn = None
        self.available = False

    def connect(self) -> bool:
        if not self.url or not DB_AVAILABLE:
            logger.warning("[DB] Not available (missing DATABASE_URL or psycopg2)")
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

        create_sql = """
        CREATE TABLE IF NOT EXISTS rapidapi_amazon_us_products (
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

        CREATE INDEX IF NOT EXISTS idx_rapidapi_us_asin ON rapidapi_amazon_us_products(asin);
        CREATE INDEX IF NOT EXISTS idx_rapidapi_us_category ON rapidapi_amazon_us_products(category_id);
        CREATE INDEX IF NOT EXISTS idx_rapidapi_us_updated ON rapidapi_amazon_us_products(updated_at);

        CREATE TABLE IF NOT EXISTS rapidapi_amazon_us_products_history (
            history_id SERIAL PRIMARY KEY,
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
            original_created_at TIMESTAMPTZ,
            original_updated_at TIMESTAMPTZ,
            captured_at TIMESTAMPTZ DEFAULT now()
        );

        CREATE INDEX IF NOT EXISTS idx_rapidapi_us_history_asin
            ON rapidapi_amazon_us_products_history(asin);
        CREATE INDEX IF NOT EXISTS idx_rapidapi_us_history_captured_at
            ON rapidapi_amazon_us_products_history(captured_at);

        CREATE OR REPLACE FUNCTION public.log_amazon_us_history_full()
        RETURNS trigger
        LANGUAGE plpgsql
        AS $function$
        BEGIN
            INSERT INTO rapidapi_amazon_us_products_history (
                asin, category_id, category_name, product_title, product_url, product_photo,
                product_price, product_price_numeric, product_original_price, product_original_price_numeric,
                product_star_rating, product_star_rating_numeric, product_num_ratings,
                is_best_seller, is_amazon_choice, is_prime, sales_volume, country, raw_data,
                avg_price, min_price, max_price, avg_sales_volume, min_sales_volume, max_sales_volume,
                original_created_at, original_updated_at
            ) VALUES (
                NEW.asin, NEW.category_id, NEW.category_name, NEW.product_title, NEW.product_url, NEW.product_photo,
                NEW.product_price, NEW.product_price_numeric, NEW.product_original_price, NEW.product_original_price_numeric,
                NEW.product_star_rating, NEW.product_star_rating_numeric, NEW.product_num_ratings,
                NEW.is_best_seller, NEW.is_amazon_choice, NEW.is_prime, NEW.sales_volume, NEW.country, NEW.raw_data,
                NEW.avg_price, NEW.min_price, NEW.max_price, NEW.avg_sales_volume, NEW.min_sales_volume, NEW.max_sales_volume,
                NEW.created_at, NEW.updated_at
            );
            RETURN NEW;
        END;
        $function$;

        DO $$
        BEGIN
            IF NOT EXISTS (
                SELECT 1
                FROM pg_trigger
                WHERE tgname = 'trigger_amazon_us_full_history'
                  AND tgrelid = 'public.rapidapi_amazon_us_products'::regclass
            ) THEN
                CREATE TRIGGER trigger_amazon_us_full_history
                AFTER INSERT OR UPDATE ON public.rapidapi_amazon_us_products
                FOR EACH ROW
                EXECUTE FUNCTION public.log_amazon_us_history_full();
            END IF;
        END $$;
        """

        try:
            with self.conn.cursor() as cur:
                cur.execute(create_sql)
            self.conn.commit()
            logger.info(
                f"[DB] Tables & history trigger ready ({self.TABLE_NAME}, {self.HISTORY_TABLE_NAME})"
            )
            return True
        except Exception as e:
            logger.error(f"[DB] Table creation error: {e}")
            if self.conn:
                self.conn.rollback()
            return False

    def save_products(self, products: List[Dict]) -> int:
        if not self.available or not products:
            return 0

        seen_keys = set()
        tuples = []
        for p in products:
            asin = p.get("asin")
            category_id = p.get("category_id")
            country = p.get("country")
            key = (asin, category_id, country)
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
                    p.get("is_prime", False),
                )
                num_ratings = p.get("product_num_ratings")
                tuples.append(
                    (
                        asin,
                        category_id,
                        p.get("category_name"),
                        p.get("product_title"),
                        p.get("product_url"),
                        p.get("product_photo"),
                        p.get("product_price"),
                        current_price,
                        p.get("product_original_price"),
                        original_price,
                        p.get("product_star_rating"),
                        p.get("product_star_rating_numeric"),
                        int(num_ratings) if num_ratings not in (None, "") else None,
                        bool(p.get("is_best_seller", False)),
                        bool(p.get("is_amazon_choice", False)),
                        bool(p.get("is_prime", False)),
                        p.get("sales_volume"),
                        country,
                        Json(p.get("raw_data", {})),
                        avg_price,
                        min_price,
                        max_price,
                        avg_sales,
                        min_sales,
                        max_sales,
                    )
                )
            except Exception as e:
                logger.debug(f"[DB] Skip Amazon US product {asin}: {e}")
                continue

        if not tuples:
            return 0

        insert_sql = """
        INSERT INTO rapidapi_amazon_us_products (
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
            product_title = EXCLUDED.product_title,
            product_price = EXCLUDED.product_price,
            product_price_numeric = EXCLUDED.product_price_numeric,
            product_original_price = EXCLUDED.product_original_price,
            product_original_price_numeric = EXCLUDED.product_original_price_numeric,
            product_star_rating = EXCLUDED.product_star_rating,
            product_star_rating_numeric = EXCLUDED.product_star_rating_numeric,
            product_num_ratings = EXCLUDED.product_num_ratings,
            sales_volume = EXCLUDED.sales_volume,
            raw_data = EXCLUDED.raw_data,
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
                execute_values(cur, insert_sql, tuples, page_size=100)
            self.conn.commit()
            logger.info(f"[DB] COMMITTED {len(tuples)} Amazon US products")

            with self.conn.cursor() as cur:
                cur.execute(
                    "SELECT COUNT(*) FROM rapidapi_amazon_us_products "
                    "WHERE updated_at > NOW() - INTERVAL '1 minute';"
                )
                recent_count = cur.fetchone()[0]
                logger.info(f"[DB] VERIFIED: {recent_count} Amazon US records updated")

            return len(tuples)
        except Exception as e:
            logger.error(f"[DB] Amazon US save error: {e}")
            if self.conn:
                self.conn.rollback()
            return 0

    def get_stats(self, country: str = "US") -> Optional[Dict]:
        if not self.available:
            return None
        try:
            with self.conn.cursor() as cur:
                cur.execute(
                    """
                    SELECT COUNT(*) as total,
                           COUNT(DISTINCT asin) as unique_asins,
                           COUNT(DISTINCT category_id) as categories,
                           AVG(avg_price) as overall_avg_price,
                           AVG(avg_sales_volume) as overall_avg_sales,
                           MAX(updated_at) as last_updated
                    FROM rapidapi_amazon_us_products
                    WHERE country = %s
                    """,
                    (country,),
                )
                r = cur.fetchone()
            return {
                "total": r[0],
                "unique_products": r[1],
                "categories": r[2],
                "avg_price": float(r[3]) if r[3] else None,
                "avg_sales": float(r[4]) if r[4] else None,
                "last_updated": r[5],
            }
        except Exception as e:
            logger.error(f"[DB] Amazon US stats error: {e}")
            return None


class AmazonUSCollector:
    """Fetches US catalog pages from RapidAPI and persists them to `rapidapi_amazon_us_products`."""

    def __init__(self, config: USConfig):
        self.config = config
        self.api = RapidAPIUSClient(
            config.AMAZON_US_RAPIDAPI_KEY, config.AMAZON_US_RAPIDAPI_HOST
        )
        self.db = USDatabase(
            config.DATABASE_URL, config.DB_CONNECT_TIMEOUT, config.DB_MAX_RETRIES
        )
        logger.info("[INIT] Amazon US API client initialized")

    @staticmethod
    def _parse_price(price_value) -> Optional[float]:
        if not price_value:
            return None
        try:
            if isinstance(price_value, (int, float)):
                return float(price_value)
            cleaned = re.sub(r"[^\d.]", "", str(price_value))
            return float(cleaned) if cleaned else None
        except Exception:
            return None

    @staticmethod
    def _parse_rating(rating_value) -> Optional[float]:
        if not rating_value:
            return None
        try:
            if isinstance(rating_value, (int, float)):
                return float(rating_value)
            match = re.search(r"(\d+(\.\d+)?)", str(rating_value))
            return float(match.group(1)) if match else None
        except Exception:
            return None

    def extract_products(
        self, response: Dict, category_id: str, category_name: str
    ) -> List[Dict]:
        products = []
        if not response or response.get("status") != "OK":
            return products

        for item in response.get("data", {}).get("products", []):
            if not item.get("asin"):
                continue
            products.append(
                {
                    "asin": item.get("asin"),
                    "category_id": category_id,
                    "category_name": category_name,
                    "product_title": item.get("product_title"),
                    "product_url": item.get("product_url"),
                    "product_photo": item.get("product_photo"),
                    "product_price": item.get("product_price"),
                    "product_price_numeric": self._parse_price(
                        item.get("product_price")
                    ),
                    "product_original_price": item.get("product_original_price"),
                    "product_original_price_numeric": self._parse_price(
                        item.get("product_original_price")
                    ),
                    "product_star_rating": item.get("product_star_rating"),
                    "product_star_rating_numeric": self._parse_rating(
                        item.get("product_star_rating")
                    ),
                    "product_num_ratings": item.get("product_num_ratings", 0),
                    "is_best_seller": item.get("is_best_seller", False),
                    "is_amazon_choice": item.get("is_amazon_choice", False),
                    "is_prime": item.get("is_prime", False),
                    "sales_volume": item.get("sales_volume"),
                    "country": self.config.COUNTRY,
                    "raw_data": item,
                }
            )
        return products

    def collect_category(self, category_id: str, category_name: str) -> Dict:
        logger.info(f"\n{'=' * 70}\n[AMAZON US] Collecting {category_name} ({category_id})")
        total = 0
        for page in range(1, self.config.MAX_PAGES + 1):
            logger.info(f"[AMAZON US] Page {page}/{self.config.MAX_PAGES}...")
            response = self.api.get_products_by_category(
                category_id=category_id,
                page=page,
                country=self.config.COUNTRY,
                sort_by=self.config.SORT_BY,
                product_condition=self.config.PRODUCT_CONDITION,
                is_prime=self.config.IS_PRIME,
                deals_and_discounts=self.config.DEALS_AND_DISCOUNTS,
            )
            if not response:
                break
            products = self.extract_products(response, category_id, category_name)
            if not products:
                break
            saved = self.db.save_products(products)
            total += saved
            if saved > 0:
                logger.info(f"[AMAZON US] Saved {saved} products")
            if page < self.config.MAX_PAGES:
                time.sleep(2)
        logger.info(f"[AMAZON US] Total: {total} products saved for {category_name}")
        return {"success": total > 0, "count": total}

    def collect_all(self) -> List[Dict]:
        results = []
        logger.info("[START] Amazon US collection starting")

        if not self.db.connect() or not self.db.create_tables():
            logger.error("[FATAL] Database required")
            return results

        items = list(self.config.CATEGORIES.items())
        for i, (cat_id, cat_name) in enumerate(items, 1):
            logger.info(f"\n[AMAZON US] Category {i}/{len(items)}")
            res = self.collect_category(cat_id, cat_name)
            results.append(res)
            if i < len(items):
                time.sleep(3)

        if self.db.conn and not self.db.conn.closed:
            self.db.conn.commit()
            logger.info("[DB] Final commit completed")

        return results


def list_us_categories() -> None:
    """Fetch and print valid US category IDs from RapidAPI."""
    cfg = USConfig(require_categories=False)
    client = RapidAPIUSClient(cfg.AMAZON_US_RAPIDAPI_KEY, cfg.AMAZON_US_RAPIDAPI_HOST)
    res = client.get_category_list(country=cfg.COUNTRY)
    if not res or res.get("status") != "OK":
        logger.error("Failed to fetch US category list from RapidAPI.")
        sys.exit(1)

    categories = res.get("data", [])
    print(f"\nFound {len(categories)} Amazon {cfg.COUNTRY} categories:\n")
    pairs = []
    for cat in categories:
        cid = str(cat.get("id") or "").strip()
        cname = str(cat.get("name") or "").strip()
        if cid and cname:
            print(f"  {cid} -> {cname}")
            pairs.append(f"{cid}:{cname}")
    if pairs:
        print("\nExample .env format (pick the ones you want):")
        print("AMAZON_US_CATEGORIES=" + ",".join(pairs[:6]))


def main():
    parser = argparse.ArgumentParser(description="RapidAPI Amazon US Data Collector")
    parser.add_argument(
        "--list-categories",
        action="store_true",
        help="Fetch and print valid Amazon US category IDs from RapidAPI, then exit.",
    )
    args = parser.parse_args()

    if args.list_categories:
        list_us_categories()
        return

    collector = None
    try:
        cfg = USConfig(require_categories=True)
        collector = AmazonUSCollector(cfg)
        results = collector.collect_all()

        stats = collector.db.get_stats(country=cfg.COUNTRY)
        if stats:
            logger.info(f"\n{'=' * 70}\n[AMAZON US STATS]")
            logger.info(f"  Products: {stats['total']}")
            logger.info(f"  Unique ASINs: {stats['unique_products']}")
            logger.info(f"  Categories: {stats['categories']}")
            if stats.get("avg_price") is not None:
                logger.info(f"  Avg Price: ${stats['avg_price']:.2f}")
            if stats.get("avg_sales") is not None:
                logger.info(f"  Avg Sales: {stats['avg_sales']:,.0f}")
            if stats.get("last_updated"):
                logger.info(f"  Last Updated: {stats['last_updated']}")

        total = sum(r.get("count", 0) for r in results)
        logger.info(f"\n[COMPLETE] Amazon US: {total} products saved")
    except KeyboardInterrupt:
        logger.info("\n[STOP] Interrupted")
    except Exception as e:
        logger.error(f"[ERROR] {e}", exc_info=True)
        sys.exit(1)
    finally:
        if collector:
            try:
                collector.db.disconnect()
            except Exception:
                pass


if __name__ == "__main__":
    main()
