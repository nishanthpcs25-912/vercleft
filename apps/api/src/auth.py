import hashlib
import math
import os
import secrets
import time
from collections import deque
from collections.abc import Callable
from dataclasses import dataclass

from fastapi import Depends, Header, HTTPException, status

from src.db import API_COLS, SupabaseAPIClient


@dataclass(frozen=True)
class AuthContext:
    user_id: str
    key_id: str


class SlidingWindowRateLimiter:
    """In-memory per-key sliding-window rate limiter with bounded memory."""

    def __init__(
        self,
        max_requests: int = 60,
        window_seconds: int = 60,
        max_keys: int = 5000,
        clock: Callable[[], float] = time.monotonic,
    ) -> None:
        self.max_requests = max(1, max_requests)
        self.window_seconds = max(1, window_seconds)
        self.max_keys = max(1, max_keys)
        self._clock = clock
        self._buckets: dict[str, deque[float]] = {}

    def check(self, key: str) -> tuple[bool, int, int]:
        """Records a request if under the limit. Returns (allowed, remaining, retry_after_sec)."""
        now = self._clock()
        cutoff = now - self.window_seconds

        bucket = self._buckets.get(key)
        if bucket is not None:
            while bucket and bucket[0] <= cutoff:
                bucket.popleft()
            if not bucket:
                del self._buckets[key]
                bucket = None

        if bucket is None:
            if len(self._buckets) >= self.max_keys:
                self._prune(cutoff)
            if len(self._buckets) >= self.max_keys:
                oldest_key = next(iter(self._buckets))
                del self._buckets[oldest_key]
            bucket = deque()
            self._buckets[key] = bucket

        if len(bucket) >= self.max_requests:
            retry_after = max(1, math.ceil(self.window_seconds - (now - bucket[0])))
            return False, 0, retry_after

        bucket.append(now)
        remaining = self.max_requests - len(bucket)
        return True, remaining, 0

    def _prune(self, cutoff: float) -> None:
        expired = [k for k, q in self._buckets.items() if not q or q[-1] <= cutoff]
        for k in expired:
            del self._buckets[k]

    def reset(self) -> None:
        self._buckets.clear()


api_rate_limiter = SlidingWindowRateLimiter(
    max_requests=int(os.environ.get("RATE_LIMIT_REQUESTS", "60")),
    window_seconds=int(os.environ.get("RATE_LIMIT_WINDOW_SECONDS", "60")),
)


def generate_api_key() -> tuple[str, str, str]:
    """Returns (raw_key, key_prefix, sha256_hex_hash) for minting new keys."""
    raw = f"vc_live_{secrets.token_urlsafe(32)}"
    return raw, raw[:14], hash_api_key(raw)


def hash_api_key(raw_key: str) -> str:
    """Deterministic SHA-256 hex digest used for constant-time DB lookup."""
    return hashlib.sha256(raw_key.strip().encode("utf-8")).hexdigest()


def extract_raw_key(authorization: str | None, x_api_key: str | None) -> str | None:
    if x_api_key and x_api_key.strip():
        return x_api_key.strip()
    if authorization and authorization.lower().startswith("bearer "):
        token = authorization[7:].strip()
        return token or None
    return None


def get_db() -> SupabaseAPIClient:
    return SupabaseAPIClient()


async def require_api_key(
    authorization: str | None = Header(default=None),
    x_api_key: str | None = Header(default=None),
    db: SupabaseAPIClient = Depends(get_db),
) -> AuthContext:
    raw_key = extract_raw_key(authorization, x_api_key)
    if not raw_key:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Missing API key. Pass 'Authorization: Bearer <key>' or 'X-API-Key: <key>'.",
        )

    key_hash = hash_api_key(raw_key)
    allowed, _remaining, retry_after = api_rate_limiter.check(key_hash)
    if not allowed:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail=(
                f"Rate limit exceeded ({api_rate_limiter.max_requests} requests per "
                f"{api_rate_limiter.window_seconds}s). Retry after {retry_after}s."
            ),
            headers={
                "Retry-After": str(retry_after),
                "X-RateLimit-Limit": str(api_rate_limiter.max_requests),
                "X-RateLimit-Remaining": "0",
            },
        )

    record = await db.lookup_api_key(key_hash)
    if not record:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid API key.")

    # Reject explicitly deactivated or revoked keys
    active_col = API_COLS["key_active"]
    if active_col in record and record[active_col] is False:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="API key is revoked.")
    if record.get("revoked_at"):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="API key is revoked.")

    try:
        await db.touch_api_key(str(record["id"]))
    except Exception:
        pass  # Never fail a valid request just because last_used_at update errored

    return AuthContext(user_id=str(record["user_id"]), key_id=str(record["id"]))