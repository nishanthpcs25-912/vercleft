import asyncio
import httpx

RETRYABLE_STATUS_CODES = {429, 500, 502, 503, 504}
DEFAULT_HEADERS = {
    "User-Agent": "VercleftRadarBot/1.0 (+https://vercleft.dev)",
    "Accept": "text/html,application/xhtml+xml,application/json;q=0.9,*/*;q=0.8",
}


async def fetch_url(
    url: str,
    max_retries: int = 3,
    base_delay: float = 1.0,
    timeout: float = 15.0,
    client: httpx.AsyncClient | None = None,
) -> str:
    """Fetch a URL with exponential backoff on transient network/5xx/429 errors."""
    owns_client = client is None
    http_client = client or httpx.AsyncClient(
        headers=DEFAULT_HEADERS,
        timeout=timeout,
        follow_redirects=True,
    )

    try:
        last_error: Exception | None = None

        for attempt in range(max_retries + 1):
            try:
                response = await http_client.get(url)

                if response.status_code in RETRYABLE_STATUS_CODES:
                    raise httpx.HTTPStatusError(
                        f"Retryable status {response.status_code}",
                        request=response.request,
                        response=response,
                    )

                # Fail fast on permanent 4xx errors (e.g., 404 Not Found, 403 Forbidden)
                response.raise_for_status()
                return response.text

            except (httpx.RequestError, httpx.HTTPStatusError) as exc:
                is_retryable_status = (
                    isinstance(exc, httpx.HTTPStatusError)
                    and exc.response.status_code in RETRYABLE_STATUS_CODES
                )
                is_network_error = isinstance(exc, httpx.RequestError)

                if not (is_retryable_status or is_network_error):
                    raise

                last_error = exc
                if attempt == max_retries:
                    break

                delay = base_delay * (2**attempt)
                await asyncio.sleep(delay)

        raise RuntimeError(f"Failed to fetch {url} after {max_retries + 1} attempts") from last_error
    finally:
        if owns_client:
            await http_client.aclose()