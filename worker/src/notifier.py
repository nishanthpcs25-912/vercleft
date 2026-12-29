import hashlib
import hmac
import json
import logging
import os
import time
from typing import Any

import httpx

from src.db import NOTIFY_COLS, SupabaseAdminClient

log = logging.getLogger("vercleft.notifier")


def sign_webhook_payload(raw_body: bytes, secret: str, timestamp: int | None = None) -> tuple[str, str]:
    """
    Generates replay-resistant HMAC-SHA256 webhook headers.
    Signed message format: "<unix_timestamp>.<raw_json_body>"
    Returns: (timestamp_str, "sha256=<hex_digest>")
    """
    ts = str(timestamp if timestamp is not None else int(time.time()))
    signed_content = ts.encode("utf-8") + b"." + raw_body
    digest = hmac.new(secret.encode("utf-8"), signed_content, hashlib.sha256).hexdigest()
    return ts, f"sha256={digest}"


def build_alert_text(source_name: str, diff: dict[str, Any]) -> str:
    severity = str(diff.get("severity") or "info").upper()
    category = str(diff.get("category") or "change").upper()
    title = diff.get("title") or "Detected Change"
    old_val = diff.get("old_behavior") or "—"
    new_val = diff.get("new_behavior") or "—"
    return (
        f"[Vercleft | {severity} | {category}] {source_name}\n"
        f"{title}\n"
        f"- Old: {old_val}\n"
        f"+ New: {new_val}"
    )


def build_slack_payload(source_name: str, diff: dict[str, Any]) -> dict[str, Any]:
    return {"text": build_alert_text(source_name, diff)}


def build_discord_payload(source_name: str, diff: dict[str, Any]) -> dict[str, Any]:
    severity = str(diff.get("severity") or "info").lower()
    color = 0xEF4444 if severity in ("critical", "high") else 0xF59E0B if severity == "medium" else 0x10B981
    return {
        "embeds": [
            {
                "title": f"[{severity.upper()}] {source_name}: {diff.get('title') or 'Detected Change'}",
                "description": diff.get("summary") or "",
                "color": color,
                "fields": [
                    {"name": "Old", "value": str(diff.get("old_behavior") or "—")[:1000], "inline": False},
                    {"name": "New", "value": str(diff.get("new_behavior") or "—")[:1000], "inline": False},
                ],
            }
        ]
    }


async def send_to_channel(
    client: httpx.AsyncClient,
    channel: dict[str, Any],
    source_name: str,
    diff: dict[str, Any],
) -> None:
    ch_type = str(channel.get(NOTIFY_COLS["channel_type"], "")).lower()
    target = str(channel.get(NOTIFY_COLS["channel_target"], "")).strip()
    secret = str(channel.get(NOTIFY_COLS["channel_secret"]) or "")

    if not target:
        raise ValueError(f"Channel {channel.get('id')} has empty target")

    if ch_type == "telegram":
        bot_token = os.environ.get("TELEGRAM_BOT_TOKEN", "")
        if not bot_token:
            raise RuntimeError("TELEGRAM_BOT_TOKEN not configured")
        resp = await client.post(
            f"https://api.telegram.org/bot{bot_token}/sendMessage",
            json={"chat_id": target, "text": build_alert_text(source_name, diff)},
        )
        resp.raise_for_status()
        return

    if ch_type == "slack":
        resp = await client.post(target, json=build_slack_payload(source_name, diff))
        resp.raise_for_status()
        return

    if ch_type == "discord":
        resp = await client.post(target, json=build_discord_payload(source_name, diff))
        resp.raise_for_status()
        return

    if ch_type == "webhook":
        event = {
            "event": "vercleft.diff.detected",
            "source": source_name,
            "diff": diff,
        }
        raw_body = json.dumps(event, separators=(",", ":"), sort_keys=True).encode("utf-8")
        headers = {"Content-Type": "application/json", "User-Agent": "Vercleft-Webhook/1.0"}
        if secret:
            ts, sig = sign_webhook_payload(raw_body, secret)
            headers["X-Vercleft-Timestamp"] = ts
            headers["X-Vercleft-Signature"] = sig
        resp = await client.post(target, content=raw_body, headers=headers)
        resp.raise_for_status()
        return

    raise ValueError(f"Unsupported channel_type: {ch_type}")


async def fan_out_diffs(
    db: SupabaseAdminClient,
    source_id: str,
    source_name: str,
    inserted_diffs: list[dict[str, Any]],
) -> dict[str, int]:
    """Delivers newly detected diffs to all subscribed active channels with idempotency."""
    counts = {"sent": 0, "skipped": 0, "failed": 0}
    if not inserted_diffs:
        return counts

    channels = await db.get_channels_for_source(source_id)
    if not channels:
        return counts

    async with httpx.AsyncClient(timeout=15.0) as client:
        for diff in inserted_diffs:
            diff_id = str(diff["id"])
            for ch in channels:
                channel_id = str(ch["id"])
                if await db.delivery_exists(diff_id, channel_id):
                    counts["skipped"] += 1
                    continue
                try:
                    await send_to_channel(client, ch, source_name, diff)
                    await db.log_delivery(diff_id, channel_id, status="sent")
                    counts["sent"] += 1
                except Exception as exc:
                    log.error("Delivery failed (diff=%s, ch=%s): %s", diff_id, channel_id, exc)
                    await db.log_delivery(diff_id, channel_id, status="failed", error_message=str(exc))
                    counts["failed"] += 1

    log.info("[FANOUT] %s -> %s", source_name, counts)
    return counts


import hashlib
import hmac
import json

from src.notifier import (
    build_alert_text,
    build_discord_payload,
    build_slack_payload,
    sign_webhook_payload,
)

SAMPLE_DIFF = {
    "id": "diff-123",
    "title": "Next.js 16 removes sync cookies()",
    "summary": "cookies() and headers() must now be awaited.",
    "severity": "critical",
    "category": "breaking",
    "old_behavior": "const c = cookies();",
    "new_behavior": "const c = await cookies();",
}


def test_hmac_sha256_signature_matches_spec():
    body = json.dumps({"event": "vercleft.diff.detected"}, separators=(",", ":")).encode("utf-8")
    secret = "whsec_test_12345"
    fixed_ts = 1766700000

    ts, sig = sign_webhook_payload(body, secret, timestamp=fixed_ts)

    expected = hmac.new(
        secret.encode("utf-8"),
        f"{fixed_ts}.".encode("utf-8") + body,
        hashlib.sha256,
    ).hexdigest()

    assert ts == str(fixed_ts)
    assert sig == f"sha256={expected}"


def test_slack_and_discord_payloads_contain_diff_details():
    slack = build_slack_payload("Next.js", SAMPLE_DIFF)
    assert "CRITICAL" in slack["text"]
    assert "await cookies()" in slack["text"]

    discord = build_discord_payload("Next.js", SAMPLE_DIFF)
    embed = discord["embeds"][0]
    assert embed["color"] == 0xEF4444
    assert "Next.js" in embed["title"]
    assert len(embed["fields"]) == 2


def test_alert_text_handles_missing_fields_gracefully():
    text = build_alert_text("Stripe", {})
    assert "Stripe" in text
    assert "- Old: —" in text