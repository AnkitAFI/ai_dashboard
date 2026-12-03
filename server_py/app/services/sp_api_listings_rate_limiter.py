"""
Dual-Scope Redis Rate Limiter, Caching, In-Flight Mutex & Circuit Breaker
for the SP-API-Only Product Listing & Scheduled Publisher module.

Protects SP-API developer keys across 3 Uvicorn workers + cron jobs + 1,000+ concurrent users:
1. Per-Seller-Account Token Bucket: sp_api_rl:acct:{selling_partner_id}:{op} (75% safety margin)
2. Global Application Token Bucket: sp_api_rl:app:{op} (75% safety margin + 30% UI reserve)
3. JSON_LISTINGS_FEED sliding-window cap: max 4 feeds per 5 minutes per account (Amazon limit: 5)
4. Shared Redis Circuit Breaker: trips for 180s if >5 global 429s occur in 10s
5. Per-Account 429 Cooldown + Double-Click In-Flight Mutex (SET NX)
"""

import asyncio
import json
import logging
import os
import time
from typing import Any, Optional, Tuple

import redis.asyncio as aioredis

logger = logging.getLogger("SPAPIListingsRateLimiter")

_redis_pool = aioredis.ConnectionPool(
    host=os.environ.get("REDIS_HOST", "localhost"),
    port=int(os.environ.get("REDIS_PORT", 6379)),
    password=os.environ.get("REDIS_PASSWORD", None),
    decode_responses=True,
    protocol=2,
    max_connections=2000,
)
redis_client = aioredis.Redis(connection_pool=_redis_pool)

# Fallback in-memory state used only if Redis is unreachable (keeps local tests safe)
_local_buckets: dict[str, dict[str, float]] = {}
_local_locks: dict[str, float] = {}
_local_cache: dict[str, tuple[float, str]] = {}
_local_cb_until: float = 0.0

CIRCUIT_BREAKER_KEY = "sp_api:listings:circuit_breaker_until"
GLOBAL_429_BURST_KEY = "sp_api:listings:global_429_count"
CIRCUIT_BREAKER_SECONDS = 180
GLOBAL_429_THRESHOLD = 5

# 75% safety-margin token buckets derived from verified Amazon SP-API usage plans
ACCOUNT_LIMITS: dict[str, dict[str, float]] = {
    "catalog_search": {"rate": 1.5, "capacity": 2},
    "catalog_get": {"rate": 1.5, "capacity": 2},
    "ptd_search": {"rate": 3.75, "capacity": 4},
    "ptd_get": {"rate": 3.75, "capacity": 5},
    "restrictions": {"rate": 3.75, "capacity": 7},
    "listings_put": {"rate": 3.5, "capacity": 6},
    "listings_patch": {"rate": 3.5, "capacity": 6},
    "listings_get": {"rate": 3.75, "capacity": 8},
    "listings_delete": {"rate": 3.75, "capacity": 8},
    "listings_search": {"rate": 3.5, "capacity": 5},
    "feed_doc_create": {"rate": 0.375, "capacity": 10},
    "feed_create": {"rate": 0.0075, "capacity": 2},  # ~1 per 133s (Amazon: 1 per 120s)
    "feed_get": {"rate": 1.5, "capacity": 10},
    "feed_doc_get": {"rate": 0.02, "capacity": 5},  # ~1 per 50s (Amazon: 1 per 45s)
    "fees_estimate": {"rate": 0.75, "capacity": 2},
    "pricing_offers": {"rate": 0.375, "capacity": 1},
    "lwa_token": {"rate": 0.75, "capacity": 2},
}

APP_LIMITS: dict[str, dict[str, float]] = {
    "catalog_search": {"rate": 35.0, "capacity": 35},   # Amazon app limit: 50 req/s
    "catalog_get": {"rate": 150.0, "capacity": 150},    # Amazon app limit: 250 req/s
    "ptd_search": {"rate": 75.0, "capacity": 75},       # Amazon app limit: 100 req/s
    "ptd_get": {"rate": 75.0, "capacity": 75},          # Amazon app limit: 100 req/s
    "restrictions": {"rate": 15.0, "capacity": 15},     # Amazon app limit: 20 req/s
    "listings_put": {"rate": 40.0, "capacity": 60},
    "listings_patch": {"rate": 40.0, "capacity": 60},
    "listings_get": {"rate": 50.0, "capacity": 75},     # Amazon app burst: 100
    "listings_delete": {"rate": 50.0, "capacity": 75},  # Amazon app burst: 100
    "listings_search": {"rate": 40.0, "capacity": 60},
    "feed_doc_create": {"rate": 20.0, "capacity": 30},
    "feed_create": {"rate": 10.0, "capacity": 15},
    "feed_get": {"rate": 30.0, "capacity": 45},
    "feed_doc_get": {"rate": 15.0, "capacity": 20},
    "fees_estimate": {"rate": 25.0, "capacity": 35},
    "pricing_offers": {"rate": 20.0, "capacity": 30},
    "lwa_token": {"rate": 25.0, "capacity": 35},
}

_TOKEN_BUCKET_LUA = """
local bucket_key = KEYS[1]
local rate = tonumber(ARGV[1])
local capacity = tonumber(ARGV[2])
local now = tonumber(ARGV[3])
local tokens_requested = tonumber(ARGV[4])
local min_reserve_ratio = tonumber(ARGV[5])

local bucket = redis.call('HMGET', bucket_key, 'tokens', 'last_update')
local current_tokens = tonumber(bucket[1])
local last_update = tonumber(bucket[2])

if not current_tokens then
    current_tokens = capacity
    last_update = now
end

local elapsed = math.max(0, now - last_update)
current_tokens = math.min(capacity, current_tokens + (elapsed * rate))

local after_tokens = current_tokens - tokens_requested
local reserve_floor = capacity * min_reserve_ratio

if after_tokens >= reserve_floor then
    redis.call('HMSET', bucket_key, 'tokens', after_tokens, 'last_update', now)
    redis.call('EXPIRE', bucket_key, math.max(5, math.ceil(capacity / math.max(rate, 0.001))))
    return 1
else
    redis.call('HMSET', bucket_key, 'tokens', current_tokens, 'last_update', now)
    redis.call('EXPIRE', bucket_key, math.max(5, math.ceil(capacity / math.max(rate, 0.001))))
    return 0
end
"""


def _local_bucket_take(key: str, rate: float, capacity: float, tokens: float, reserve_ratio: float) -> bool:
    now = time.time()
    bucket = _local_buckets.get(key)
    if bucket is None:
        current = capacity
    else:
        elapsed = max(0.0, now - bucket["last_update"])
        current = min(capacity, bucket["tokens"] + elapsed * rate)
    after = current - tokens
    if after >= capacity * reserve_ratio:
        _local_buckets[key] = {"tokens": after, "last_update": now}
        return True
    _local_buckets[key] = {"tokens": current, "last_update": now}
    return False


async def _take_bucket(
    bucket_key: str,
    rate: float,
    capacity: float,
    tokens: int = 1,
    min_reserve_ratio: float = 0.0,
) -> bool:
    now = time.time()
    try:
        res = await redis_client.eval(
            _TOKEN_BUCKET_LUA,
            1,
            bucket_key,
            rate,
            capacity,
            now,
            tokens,
            min_reserve_ratio,
        )
        return bool(res)
    except Exception as exc:
        logger.warning(f"Redis bucket fallback for {bucket_key}: {exc}")
        return _local_bucket_take(bucket_key, rate, capacity, float(tokens), min_reserve_ratio)


async def is_circuit_breaker_tripped() -> Tuple[bool, int]:
    """Return (tripped, retry_after_seconds) shared across all workers via Redis."""
    global _local_cb_until
    now = time.time()
    try:
        raw = await redis_client.get(CIRCUIT_BREAKER_KEY)
        if raw:
            until = float(raw)
            if until > now:
                return True, max(1, int(until - now))
        return False, 0
    except Exception:
        if _local_cb_until > now:
            return True, max(1, int(_local_cb_until - now))
        return False, 0


async def get_account_cooldown_seconds(selling_partner_id: str, op: str) -> int:
    key = f"sp_api:listings:cooldown:{selling_partner_id}:{op}"
    try:
        ttl = await redis_client.ttl(key)
        return max(0, int(ttl)) if ttl and ttl > 0 else 0
    except Exception:
        return 0


async def record_429_and_maybe_trip(
    selling_partner_id: str,
    op: str,
    retry_after_seconds: Optional[float] = None,
) -> int:
    """Record per-account 429 cooldown and trip global Redis circuit breaker on burst 429s."""
    global _local_cb_until
    cooldown_s = max(15, min(300, int(retry_after_seconds or 30)))
    acct_key = f"sp_api:listings:cooldown:{selling_partner_id}:{op}"
    try:
        await redis_client.set(acct_key, "1", ex=cooldown_s)
        burst_count = await redis_client.incr(GLOBAL_429_BURST_KEY)
        if burst_count == 1:
            await redis_client.expire(GLOBAL_429_BURST_KEY, 10)
        if burst_count >= GLOBAL_429_THRESHOLD:
            until = time.time() + CIRCUIT_BREAKER_SECONDS
            await redis_client.set(CIRCUIT_BREAKER_KEY, str(until), ex=CIRCUIT_BREAKER_SECONDS)
            logger.critical(
                f"SP-API Listings Redis circuit breaker TRIPPED for {CIRCUIT_BREAKER_SECONDS}s "
                f"(burst_429={burst_count})"
            )
    except Exception as exc:
        logger.warning(f"Redis 429 tracking error: {exc}")
        _local_cb_until = time.time() + 60
    return cooldown_s


async def check_json_listings_feed_window(selling_partner_id: str) -> Tuple[bool, int]:
    """Enforce Amazon's JSON_LISTINGS_FEED cap: max 4 feeds per 300s per account (Amazon allows 5)."""
    key = f"sp_api:listings:feed_window:{selling_partner_id}"
    now = time.time()
    try:
        await redis_client.zremrangebyscore(key, 0, now - 300)
        count = await redis_client.zcard(key)
        if count >= 4:
            oldest = await redis_client.zrange(key, 0, 0, withscores=True)
            wait_s = int(max(30, 300 - (now - oldest[0][1]))) if oldest else 65
            return False, wait_s
        return True, 0
    except Exception:
        return True, 0


async def record_json_listings_feed_submission(selling_partner_id: str) -> None:
    key = f"sp_api:listings:feed_window:{selling_partner_id}"
    now = time.time()
    try:
        await redis_client.zadd(key, {f"{now}": now})
        await redis_client.expire(key, 320)
    except Exception:
        pass


async def acquire_sp_api_slot(
    selling_partner_id: str,
    op: str,
    lane: str = "ui",
    wait_for_worker: bool = False,
    max_wait_seconds: float = 20.0,
) -> Tuple[bool, int]:
    """
    Acquire BOTH per-account and global-app tokens.
    lane='ui' uses full app bucket; lane='worker' preserves 30% capacity for live UI users.
    Returns (allowed, retry_after_seconds).
    """
    tripped, cb_wait = await is_circuit_breaker_tripped()
    if tripped:
        return False, cb_wait

    acct_cd = await get_account_cooldown_seconds(selling_partner_id, op)
    if acct_cd > 0:
        return False, acct_cd

    acct_cfg = ACCOUNT_LIMITS.get(op, {"rate": 1.0, "capacity": 2})
    app_cfg = APP_LIMITS.get(op, {"rate": 15.0, "capacity": 20})
    reserve_ratio = 0.30 if lane == "worker" else 0.0

    deadline = time.monotonic() + max_wait_seconds
    while True:
        # Check global app limit first so workers don't waste account tokens when app bucket is tight
        app_ok = await _take_bucket(
            f"sp_api_rl:app:{op}",
            app_cfg["rate"],
            app_cfg["capacity"],
            tokens=1,
            min_reserve_ratio=reserve_ratio,
        )
        if app_ok:
            acct_ok = await _take_bucket(
                f"sp_api_rl:acct:{selling_partner_id}:{op}",
                acct_cfg["rate"],
                acct_cfg["capacity"],
                tokens=1,
                min_reserve_ratio=0.0,
            )
            if acct_ok:
                return True, 0

        if not wait_for_worker or time.monotonic() >= deadline:
            suggested_wait = max(2, int(1.0 / max(acct_cfg["rate"], 0.01)))
            return False, min(suggested_wait, 120)

        await asyncio.sleep(0.5)


async def acquire_inflight_lock(lock_key: str, ttl_seconds: int = 15) -> bool:
    """Prevent double-click / multi-tab duplicate SP-API mutations."""
    full_key = f"sp_api:listings:lock:{lock_key}"
    try:
        acquired = await redis_client.set(full_key, "1", ex=ttl_seconds, nx=True)
        return bool(acquired)
    except Exception:
        now = time.time()
        exp = _local_locks.get(full_key, 0.0)
        if exp > now:
            return False
        _local_locks[full_key] = now + ttl_seconds
        return True


async def release_inflight_lock(lock_key: str) -> None:
    full_key = f"sp_api:listings:lock:{lock_key}"
    try:
        await redis_client.delete(full_key)
    except Exception:
        _local_locks.pop(full_key, None)


async def cache_get_json(cache_key: str) -> Optional[Any]:
    full_key = f"sp_api:listings:cache:{cache_key}"
    try:
        raw = await redis_client.get(full_key)
        return json.loads(raw) if raw else None
    except Exception:
        item = _local_cache.get(full_key)
        if item and item[0] > time.time():
            return json.loads(item[1])
        return None


async def cache_set_json(cache_key: str, value: Any, ttl_seconds: int) -> None:
    full_key = f"sp_api:listings:cache:{cache_key}"
    try:
        await redis_client.set(full_key, json.dumps(value, default=str), ex=ttl_seconds)
    except Exception:
        _local_cache[full_key] = (time.time() + ttl_seconds, json.dumps(value, default=str))


async def cache_delete_prefix(prefix: str) -> None:
    pattern = f"sp_api:listings:cache:{prefix}*"
    try:
        keys = [k async for k in redis_client.scan_iter(match=pattern, count=100)]
        if keys:
            await redis_client.delete(*keys)
    except Exception:
        for k in list(_local_cache.keys()):
            if k.startswith(f"sp_api:listings:cache:{prefix}"):
                _local_cache.pop(k, None)
