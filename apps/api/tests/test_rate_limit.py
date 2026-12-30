import asyncio
import pytest
from fastapi import HTTPException

from src.auth import SlidingWindowRateLimiter, api_rate_limiter, require_api_key


def test_sliding_window_blocks_after_limit_and_recovers():
    now = 1000.0
    limiter = SlidingWindowRateLimiter(max_requests=3, window_seconds=60, clock=lambda: now)

    # First 3 requests pass
    assert limiter.check("key_a") == (True, 2, 0)
    assert limiter.check("key_a") == (True, 1, 0)
    assert limiter.check("key_a") == (True, 0, 0)

    # 4th request is blocked with Retry-After = 60s
    allowed, remaining, retry_after = limiter.check("key_a")
    assert allowed is False
    assert remaining == 0
    assert retry_after == 60

    # Different key is unaffected
    assert limiter.check("key_b") == (True, 2, 0)

    # Advance clock past the 60s window -> key_a recovers cleanly
    now += 61.0
    assert limiter.check("key_a") == (True, 2, 0)


def test_require_api_key_raises_429_before_db_call():
    class FailIfCalledDB:
        async def lookup_api_key(self, key_hash: str):
            raise AssertionError("DB should not be called when rate-limited!")

    api_rate_limiter.reset()
    original_max = api_rate_limiter.max_requests
    api_rate_limiter.max_requests = 1
    try:
        # 1st call hits the rate-limiter bucket (pre-fill directly)
        api_rate_limiter.check("dummy")
        # Trigger 1 allowed check for our test key, then assert 2nd raises 429 before DB
        from src.auth import hash_api_key

        test_key = "vc_live_rate_limit_test_key"
        api_rate_limiter.check(hash_api_key(test_key))

        with pytest.raises(HTTPException) as exc_info:
            asyncio.run(require_api_key(authorization=f"Bearer {test_key}", x_api_key=None, db=FailIfCalledDB()))

        assert exc_info.value.status_code == 429
        assert int(exc_info.value.headers["Retry-After"]) >= 1
        assert exc_info.value.headers["X-RateLimit-Remaining"] == "0"
    finally:
        api_rate_limiter.max_requests = original_max
        api_rate_limiter.reset()