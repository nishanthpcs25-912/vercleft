from src.notifier import fan_out_diffs
import argparse
import asyncio
import logging
from typing import Any

from src.cleaner import build_unified_diff, clean_html, has_content_changed
from src.db import SupabaseAdminClient
from src.extractor import extract_structured_diffs
from src.fetcher import fetch_url

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s | %(levelname)s | %(message)s",
)
log = logging.getLogger("vercleft.ingest")


async def process_source(
    db: SupabaseAdminClient,
    source: dict[str, Any],
    *,
    dry_run: bool = False,
) -> dict[str, int]:
    """Runs Stage 1 (fetch + clean + SHA-256) and conditional Stage 2 (Gemini)."""
    stats = {
        "checked": 0,
        "baseline": 0,
        "unchanged": 0,
        "noise_skipped": 0,
        "diffs_inserted": 0,
        "errors": 0,
    }

    source_id = source["id"]
    name = source.get("display_name", source_id)
    source_type = source.get("source_type", "changelog")
    url = source.get("source_url")

    if not url:
        log.warning("Skipping %s: missing source_url", name)
        return stats

    # Stage 1: Fetch, strip HTML noise, hash normalized text
    try:
        raw_html = await fetch_url(url)
        clean_text = clean_html(raw_html)
        old_hash = source.get("last_content_hash")
        changed, new_hash = has_content_changed(old_hash, clean_text)
        stats["checked"] = 1
    except Exception as exc:
        log.error("Stage 1 failed for %s (%s): %s", name, url, exc)
        stats["errors"] = 1
        return stats

    # Case 1: First-ever scrape -> save baseline snapshot, spend 0 LLM tokens
    if not old_hash:
        log.info("[BASELINE] %s -> hash=%s", name, new_hash[:12])
        if not dry_run:
            await db.update_source_state(
                source_id, content_hash=new_hash, clean_text=clean_text
            )
        stats["baseline"] = 1
        return stats

    # Case 2: Hash unchanged -> touch last_checked_at only, spend 0 LLM tokens
    if not changed:
        log.info("[UNCHANGED] %s -> hash=%s", name, new_hash[:12])
        if not dry_run:
            await db.update_source_state(source_id)
        stats["unchanged"] = 1
        return stats

    # Case 3: Hash changed -> build unified diff -> Stage 2 Gemini extraction
    old_text = source.get("last_clean_text") or ""
    diff_text = build_unified_diff(old_text, clean_text)
    log.info("[CHANGED] %s -> diff_chars=%d", name, len(diff_text))

    try:
        result = await asyncio.to_thread(
            extract_structured_diffs,
            source_name=name,
            source_type=source_type,
            diff_text=diff_text,
        )
    except Exception as exc:
        log.error("Stage 2 extraction failed for %s: %s", name, exc)
        stats["errors"] = 1
        return stats

    # Cosmetic change only -> advance hash so we don't re-analyze next run
    if not result.has_material_change or not result.changes:
        log.info("[NOISE] %s -> no material developer risk", name)
        if not dry_run:
            await db.update_source_state(
                source_id, content_hash=new_hash, clean_text=clean_text
            )
        stats["noise_skipped"] = 1
        return stats

    rows_to_insert: list[dict[str, Any]] = []
    for idx, item in enumerate(result.changes):
        data = item.model_dump(mode="json")
        rows_to_insert.append(
            {
                "source_id": source_id,
                "content_hash": f"{new_hash}:{idx}",
                "category": data["category"],
                "severity": data["severity"],
                "title": data["title"],
                "summary": data["summary"],
                "old_behavior": data.get("old_behavior"),
                "new_behavior": data.get("new_behavior"),
                "action_required": data.get("action_required"),
                "affected_versions": data.get("affected_versions"),
                "source_url": url,
            }
        )

    if dry_run:
        log.info("[DRY-RUN] Would insert %d diffs for %s", len(rows_to_insert), name)
    else:        
        inserted = await db.insert_diffs(rows_to_insert)
        await fan_out_diffs(db, source_id, name, inserted)
        await db.update_source_state(
            source_id, content_hash=new_hash, clean_text=clean_text
        )
        stats["diffs_inserted"] = len(inserted)
        log.info("[SAVED] %s -> inserted %d diffs", name, len(inserted))

    return stats


async def run_ingestion(limit: int | None, dry_run: bool) -> None:
    db = SupabaseAdminClient()
    sources = await db.get_catalog_sources(limit=limit)
    log.info("Loaded %d active catalog sources (dry_run=%s)", len(sources), dry_run)

    # Cap concurrency at 3 to avoid rate limits on upstream release/pricing pages
    sem = asyncio.Semaphore(3)

    async def bounded(src: dict[str, Any]) -> dict[str, int]:
        async with sem:
            return await process_source(db, src, dry_run=dry_run)

    results = await asyncio.gather(*(bounded(s) for s in sources))

    keys = ["checked", "baseline", "unchanged", "noise_skipped", "diffs_inserted", "errors"]
    totals = {k: sum(r[k] for r in results) for k in keys}
    log.info("RUN COMPLETE -> %s", totals)


def main() -> None:
    parser = argparse.ArgumentParser(description="Vercleft Shared-Catalog Ingestion Worker")
    parser.add_argument("--limit", type=int, default=None, help="Limit number of sources to check")
    parser.add_argument("--dry-run", action="store_true", help="Fetch & hash without writing to Supabase")
    args = parser.parse_args()
    asyncio.run(run_ingestion(limit=args.limit, dry_run=args.dry_run))


if __name__ == "__main__":
    main()