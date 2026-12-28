import os
from typing import Any

import httpx

DEFAULT_API_URL = "https://vercleft-api.onrender.com"


class VercleftClient:
    """Thin async HTTP client for the Vercleft FastAPI service."""

    def __init__(
        self,
        api_url: str | None = None,
        api_key: str | None = None,
        timeout: float = 65.0,
    ) -> None:
        self.api_url = (api_url or os.environ.get("VERCLEFT_API_URL") or DEFAULT_API_URL).rstrip("/")
        self.api_key = (api_key if api_key is not None else os.environ.get("VERCLEFT_API_KEY", "")).strip()
        self.timeout = timeout

    def _auth_headers(self) -> dict[str, str]:
        if not self.api_key:
            raise ValueError(
                "VERCLEFT_API_KEY is not set. Add it to your MCP client env configuration."
            )
        return {
            "Authorization": f"Bearer {self.api_key}",
            "Accept": "application/json",
            "User-Agent": "vercleft-mcp/0.1.0",
        }

    async def health(self) -> dict[str, Any]:
        async with httpx.AsyncClient(timeout=self.timeout) as client:
            resp = await client.get(f"{self.api_url}/health")
            resp.raise_for_status()
            return resp.json()

    async def get_radar(self, limit: int = 15) -> dict[str, Any]:
        async with httpx.AsyncClient(timeout=self.timeout) as client:
            resp = await client.get(
                f"{self.api_url}/v1/radar",
                headers=self._auth_headers(),
                params={"limit": max(1, min(limit, 100))},
            )
            resp.raise_for_status()
            return resp.json()

    async def search_diffs(
        self,
        *,
        source: str | None = None,
        severity: str | None = None,
        category: str | None = None,
        scope: str = "stack",
        limit: int = 20,
    ) -> dict[str, Any]:
        params: dict[str, Any] = {
            "scope": scope if scope in ("stack", "all") else "stack",
            "limit": max(1, min(limit, 100)),
        }
        if source:
            params["source"] = source.strip()
        if severity:
            params["severity"] = severity.strip().lower()
        if category:
            params["category"] = category.strip().lower()

        async with httpx.AsyncClient(timeout=self.timeout) as client:
            resp = await client.get(
                f"{self.api_url}/v1/diffs",
                headers=self._auth_headers(),
                params=params,
            )
            resp.raise_for_status()
            return resp.json()