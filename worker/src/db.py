import os
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import httpx


def load_local_env() -> None:
    """Loads worker/.env locally without requiring extra packages."""
    env_path = Path(__file__).resolve().parent.parent / ".env"
    if not env_path.exists():
        return
    for line in env_path.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        k, v = line.split("=", 1)
        os.environ.setdefault(k.strip(), v.strip().strip('"').strip("'"))


class SupabaseAdminClient:
    """Minimal async PostgREST client using service-role auth."""

    def __init__(self) -> None:
        load_local_env()
        self.url = os.environ["SUPABASE_URL"].rstrip("/")
        self.key = os.environ["SUPABASE_SERVICE_ROLE_KEY"]
        self.headers = {
            "apikey": self.key,
            "Authorization": f"Bearer {self.key}",
            "Content-Type": "application/json",
            "Prefer": "return=representation",
        }

    async def get_catalog_sources(self, limit: int | None = None) -> list[dict[str, Any]]:
        params: dict[str, str] = {
            "select": "*",
            "is_active": "eq.true",
            "order": "display_name.asc",
        }
        if limit is not None:
            params["limit"] = str(limit)

        async with httpx.AsyncClient(timeout=20.0) as client:
            resp = await client.get(
                f"{self.url}/rest/v1/catalog_sources",
                headers=self.headers,
                params=params,
            )
            resp.raise_for_status()
            return resp.json()

    async def update_source_state(
        self,
        source_id: str,
        *,
        content_hash: str | None = None,
        clean_text: str | None = None,
    ) -> None:
        payload: dict[str, Any] = {
            "last_checked_at": datetime.now(timezone.utc).isoformat()
        }
        if content_hash is not None:
            payload["last_content_hash"] = content_hash
        if clean_text is not None:
            # Cap stored snapshot at 100k chars to keep Supabase Free Tier lean
            payload["last_clean_text"] = clean_text[:100_000]

        async with httpx.AsyncClient(timeout=20.0) as client:
            resp = await client.patch(
                f"{self.url}/rest/v1/catalog_sources",
                headers=self.headers,
                params={"id": f"eq.{source_id}"},
                json=payload,
            )
            resp.raise_for_status()

    async def insert_diffs(self, rows: list[dict[str, Any]]) -> list[dict[str, Any]]:
        if not rows:
            return []
        headers = {
            **self.headers,
            "Prefer": "resolution=ignore-duplicates,return=representation",
        }
        async with httpx.AsyncClient(timeout=20.0) as client:
            resp = await client.post(
                f"{self.url}/rest/v1/catalog_diffs",
                headers=headers,
                params={"on_conflict": "source_id,content_hash"},
                json=rows,
            )
            resp.raise_for_status()
            return resp.json()