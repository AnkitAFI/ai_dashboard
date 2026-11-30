import os
import sys

# Add server_py root to path
sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from sqlalchemy import text
from app.db.session import engine

DDL = """
-- 1. pct_fk_tracked_items
CREATE TABLE IF NOT EXISTS pct_fk_tracked_items (
    id                    SERIAL PRIMARY KEY,
    user_id               INTEGER      NOT NULL REFERENCES users_auth(id) ON DELETE CASCADE,
    sheet_name            VARCHAR(255),
    our_pid               VARCHAR(64)  NOT NULL,
    competitor_pids       TEXT[]       NOT NULL,
    alert_competitor_pids TEXT[]       DEFAULT '{}',
    country               VARCHAR(5)   NOT NULL DEFAULT 'IN',
    alert_enabled         BOOLEAN      NOT NULL DEFAULT FALSE,
    alert_threshold       NUMERIC(5,2) DEFAULT 5.0,
    alert_emails          TEXT[],
    is_active             BOOLEAN      NOT NULL DEFAULT TRUE,
    created_at            TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at            TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_pct_fk_user_our_pid UNIQUE (user_id, our_pid)
);
CREATE INDEX IF NOT EXISTS idx_pct_fk_items_user    ON pct_fk_tracked_items(user_id);
CREATE INDEX IF NOT EXISTS idx_pct_fk_items_our_pid ON pct_fk_tracked_items(our_pid);

-- 2. pct_fk_price_snapshots
CREATE TABLE IF NOT EXISTS pct_fk_price_snapshots (
    id            SERIAL PRIMARY KEY,
    pid           VARCHAR(64)  NOT NULL,
    country       VARCHAR(5)   NOT NULL DEFAULT 'IN',
    product_title TEXT,
    slug_query    TEXT,
    brand         VARCHAR(200),
    product_price NUMERIC(12,2),
    product_mrp   NUMERIC(12,2),
    currency      VARCHAR(10)  DEFAULT 'INR',
    product_photo TEXT,
    product_url   TEXT,
    availability  VARCHAR(100),
    key_specs     JSONB,
    star_rating   NUMERIC(3,1),
    num_ratings   INTEGER,
    review_count  INTEGER,
    item_id       VARCHAR(100),
    listing_id    VARCHAR(100),
    fetched_at    TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    raw_data      JSONB,
    CONSTRAINT uq_pct_fk_snap_pid_country UNIQUE (pid, country)
);
CREATE INDEX IF NOT EXISTS idx_pct_fk_snap_pid     ON pct_fk_price_snapshots(pid, country);
CREATE INDEX IF NOT EXISTS idx_pct_fk_snap_fetched ON pct_fk_price_snapshots(fetched_at);

-- 3. pct_fk_price_history
CREATE TABLE IF NOT EXISTS pct_fk_price_history (
    id          BIGSERIAL    PRIMARY KEY,
    pid         VARCHAR(64)  NOT NULL,
    country     VARCHAR(5)   NOT NULL DEFAULT 'IN',
    price       NUMERIC(12,2),
    recorded_at TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_pct_fk_hist_pid_time ON pct_fk_price_history(pid, recorded_at DESC);

-- 4. pct_fk_alert_logs
CREATE TABLE IF NOT EXISTS pct_fk_alert_logs (
    id            SERIAL      PRIMARY KEY,
    tracker_id    INTEGER     NOT NULL REFERENCES pct_fk_tracked_items(id) ON DELETE CASCADE,
    user_id       INTEGER     NOT NULL REFERENCES users_auth(id) ON DELETE CASCADE,
    trigger_pid   VARCHAR(64) NOT NULL,
    our_price     NUMERIC(12,2),
    their_price   NUMERIC(12,2),
    diff_pct      NUMERIC(5,2),
    email_sent_to TEXT[],
    sent_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_pct_fk_alerts_user ON pct_fk_alert_logs(user_id);
"""


def main():
    print("Running DDL to create 4 Flipkart PCT tables...")
    with engine.begin() as conn:
        for statement in DDL.split(";"):
            stmt = statement.strip()
            if stmt:
                conn.execute(text(stmt))
    print("All 4 Flipkart PCT tables successfully created/verified!")


if __name__ == "__main__":
    main()
