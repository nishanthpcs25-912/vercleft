import os
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import httpx

# 100% aligned with supabase/migrations/001_initial_schema.sql
COLS = {
    "display_name": "display_name",
    "source_url": "source_url",
    "last_hash": "last_content_hash",
    "last_snapshot": "last_clean_text",
    "last_checked": "last_checked_at",
    "diff_source_fk": "source_id",
}

NOTIFY_COLS = {
    "stack_source_fk": "source_id",
    "channel_type": "channel_type",
    "channel_target": "target",
    "channel_secret": "signing_secret",
    "channel_active": "is_enabled",
    "delivery_diff_fk": "diff_id",
    "delivery_channel_fk": "channel_id",
    "delivery_status": "status",
    "delivery_error": "last_error",
}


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
            "order": f"{COLS['display_name']}.asc",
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
            COLS["last_checked"]: datetime.now(timezone.utc).isoformat()
        }
        if content_hash is not None:
            payload[COLS["last_hash"]] = content_hash
        if clean_text is not None:
            payload[COLS["last_snapshot"]] = clean_text[:100_000]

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
        async with httpx.AsyncClient(timeout=20.0) as client:
            resp = await client.post(
                f"{self.url}/rest/v1/catalog_diffs",
                headers=self.headers,
                json=rows,
            )
            resp.raise_for_status()
            return resp.json()

    async def get_channels_for_source(self, source_id: str) -> list[dict[str, Any]]:
        """Finds enabled notification_channels for all users tracking source_id."""
        async with httpx.AsyncClient(timeout=20.0) as client:
            stack_resp = await client.get(
                f"{self.url}/rest/v1/user_stacks",
                headers=self.headers,
                params={
                    "select": "user_id",
                    NOTIFY_COLS["stack_source_fk"]: f"eq.{source_id}",
                },
            )
            stack_resp.raise_for_status()
            user_ids = sorted({row["user_id"] for row in stack_resp.json() if row.get("user_id")})
            if not user_ids:
                return []

            in_filter = f"({','.join(user_ids)})"
            ch_resp = await client.get(
                f"{self.url}/rest/v1/notification_channels",
                headers=self.headers,
                params={
                    "select": "*",
                    "user_id": f"in.{in_filter}",
                    NOTIFY_COLS["channel_active"]: "eq.true",
                },
            )
            ch_resp.raise_for_status()
            return ch_resp.json()

    async def delivery_exists(self, diff_id: str, channel_id: str) -> bool:
        """Idempotency guard: prevents double-alerting the same diff to the same channel."""
        async with httpx.AsyncClient(timeout=15.0) as client:
            resp = await client.get(
                f"{self.url}/rest/v1/alert_deliveries",
                headers=self.headers,
                params={
                    "select": "id",
                    NOTIFY_COLS["delivery_diff_fk"]: f"eq.{diff_id}",
                    NOTIFY_COLS["delivery_channel_fk"]: f"eq.{channel_id}",
                    NOTIFY_COLS["delivery_status"]: "eq.sent",
                    "limit": "1",
                },
            )
            resp.raise_for_status()
            return len(resp.json()) > 0

    async def log_delivery(
        self,
        diff_id: str,
        channel_id: str,
        *,
        status: str,
        user_id: str | None = None,
        error_message: str | None = None,
    ) -> None:
        payload: dict[str, Any] = {
            NOTIFY_COLS["delivery_diff_fk"]: diff_id,
            NOTIFY_COLS["delivery_channel_fk"]: channel_id,
            NOTIFY_COLS["delivery_status"]: status,
            "attempt_count": 1,
        }
        if user_id:
            payload["user_id"] = user_id
        if status == "sent":
            payload["delivered_at"] = datetime.now(timezone.utc).isoformat()
        if error_message:
            payload[NOTIFY_COLS["delivery_error"]] = error_message[:500]

        async with httpx.AsyncClient(timeout=15.0) as client:
            resp = await client.post(
                f"{self.url}/rest/v1/alert_deliveries",
                headers=self.headers,
                json=payload,
            )
            resp.raise_for_status()
