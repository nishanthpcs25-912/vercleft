import os
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import httpx

# 🔧 Align these with 001_initial_schema.sql if any column name differs
API_COLS = {
    "key_hash": "key_hash",
    "key_active": "is_active",
    "key_last_used": "last_used_at",
    "stack_source_fk": "source_id",
    "diff_source_fk": "source_id",
}


def load_local_env() -> None:
    """Loads apps/api/.env or worker/.env locally without extra packages."""
    base = Path(__file__).resolve().parent.parent
    for env_path in (base / ".env", base.parent.parent / "worker" / ".env"):
        if not env_path.exists():
            continue
        for line in env_path.read_text(encoding="utf-8").splitlines():
            line = line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            k, v = line.split("=", 1)
            os.environ.setdefault(k.strip(), v.strip().strip('"').strip("'"))


class SupabaseAPIClient:
    """Minimal async PostgREST client for the FastAPI service."""

    def __init__(self) -> None:
        load_local_env()
        self.url = os.environ["SUPABASE_URL"].rstrip("/")
        self.key = os.environ["SUPABASE_SERVICE_ROLE_KEY"]
        self.headers = {
            "apikey": self.key,
            "Authorization": f"Bearer {self.key}",
            "Content-Type": "application/json",
        }

    async def lookup_api_key(self, key_hash: str) -> dict[str, Any] | None:
        async with httpx.AsyncClient(timeout=15.0) as client:
            resp = await client.get(
                f"{self.url}/rest/v1/api_keys",
                headers=self.headers,
                params={
                    "select": "*",
                    API_COLS["key_hash"]: f"eq.{key_hash}",
                    "limit": "1",
                },
            )
            resp.raise_for_status()
            rows = resp.json()
            return rows[0] if rows else None

    async def touch_api_key(self, key_id: str) -> None:
        async with httpx.AsyncClient(timeout=10.0) as client:
            await client.patch(
                f"{self.url}/rest/v1/api_keys",
                headers=self.headers,
                params={"id": f"eq.{key_id}"},
                json={API_COLS["key_last_used"]: datetime.now(timezone.utc).isoformat()},
            )

    async def get_user_stack_source_ids(self, user_id: str) -> list[str]:
        fk = API_COLS["stack_source_fk"]
        async with httpx.AsyncClient(timeout=15.0) as client:
            resp = await client.get(
                f"{self.url}/rest/v1/user_stacks",
                headers=self.headers,
                params={"select": fk, "user_id": f"eq.{user_id}"},
            )
            resp.raise_for_status()
            return [str(r[fk]) for r in resp.json() if r.get(fk)]

    async def get_catalog_sources(self, source_ids: list[str] | None = None) -> list[dict[str, Any]]:
        params: dict[str, str] = {
            "select": "id,slug,display_name,ecosystem,package_name,source_url",
            "order": "display_name.asc",
        }
        if source_ids is not None:
            if not source_ids:
                return []
            params["id"] = f"in.({','.join(source_ids)})"

        async with httpx.AsyncClient(timeout=15.0) as client:
            resp = await client.get(
                f"{self.url}/rest/v1/catalog_sources",
                headers=self.headers,
                params=params,
            )
            resp.raise_for_status()
            return resp.json()

    async def get_diffs(
        self,
        *,
        source_ids: list[str] | None = None,
        severity: str | None = None,
        category: str | None = None,
        limit: int = 25,
    ) -> list[dict[str, Any]]:
        fk = API_COLS["diff_source_fk"]
        params: dict[str, str] = {
            "select": "*",
            "order": "detected_at.desc",
            "limit": str(max(1, min(limit, 100))),
        }
        if source_ids is not None:
            if not source_ids:
                return []
            params[fk] = f"in.({','.join(source_ids)})"
        if severity:
            params["severity"] = f"eq.{severity.lower()}"
        if category:
            params["category"] = f"eq.{category.lower()}"

        async with httpx.AsyncClient(timeout=15.0) as client:
            resp = await client.get(
                f"{self.url}/rest/v1/catalog_diffs",
                headers=self.headers,
                params=params,
            )
            resp.raise_for_status()
            return resp.json()