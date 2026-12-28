import asyncio
import time
from typing import Any

from src.cleaner import clean_html, compute_hash
from src.db import COLS, SupabaseAdminClient
from src.fetcher import fetch_url

MIN_USEFUL_CHARS = 250


async def audit_one(source: dict[str, Any], sem: asyncio.Semaphore) -> dict[str, Any]:
    name = str(source.get("display_name") or source.get("slug") or source["id"])
    url = str(source.get(COLS["source_url"]) or "")
    start = time.perf_counter()

    if not url:
        return {"status": "FAIL", "ms": 0, "chars": 0, "name": name, "detail": "missing URL"}

    async with sem:
        try:
            raw_html = await fetch_url(url)
            clean_text = clean_html(raw_html)
            digest = compute_hash(clean_text)
            elapsed_ms = int((time.perf_counter() - start) * 1000)
            char_count = len(clean_text)

            if char_count < MIN_USEFUL_CHARS:
                return {
                    "status": "WARN",
                    "ms": elapsed_ms,
                    "chars": char_count,
                    "name": name,
                    "detail": f"low text (<{MIN_USEFUL_CHARS} chars, likely JS-rendered SPA)",
                }

            return {
                "status": "PASS",
                "ms": elapsed_ms,
                "chars": char_count,
                "name": name,
                "detail": f"sha256={digest[:10]}",
            }
        except Exception as exc:
            elapsed_ms = int((time.perf_counter() - start) * 1000)
            return {
                "status": "FAIL",
                "ms": elapsed_ms,
                "chars": 0,
                "name": name,
                "detail": str(exc)[:90],
            }


async def run_audit() -> None:
    db = SupabaseAdminClient()
    sources = await db.get_catalog_sources()
    sem = asyncio.Semaphore(5)

    results = await asyncio.gather(*(audit_one(s, sem) for s in sources))

    print(f"\n{'STATUS':<7} {'MS':>6} {'CHARS':>8}  {'SOURCE':<24} DETAIL")
    print("-" * 92)
    for r in results:
        print(f"{r['status']:<7} {r['ms']:>6} {r['chars']:>8}  {r['name'][:24]:<24} {r['detail']}")

    counts = {k: sum(1 for r in results if r["status"] == k) for k in ("PASS", "WARN", "FAIL")}
    print("-" * 92)
    print(f"TOTAL: {len(results)} | PASS: {counts['PASS']} | WARN: {counts['WARN']} | FAIL: {counts['FAIL']}\n")


if __name__ == "__main__":
    asyncio.run(run_audit())