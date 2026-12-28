import os
from typing import Any

from fastapi import Depends, FastAPI, Query
from fastapi.middleware.cors import CORSMiddleware

from src.auth import AuthContext, get_db, require_api_key
from src.db import API_COLS, SupabaseAPIClient

app = FastAPI(
    title="Vercleft Radar API",
    version="1.0.0",
    description="Stack-aware breaking change, deprecation, security, and pricing radar API.",
)

allowed_origins = [
    o.strip()
    for o in os.environ.get(
        "ALLOWED_ORIGINS",
        "https://vercleft.stv028427.workers.dev,http://localhost:3000",
    ).split(",")
    if o.strip()
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_credentials=True,
    allow_methods=["GET", "OPTIONS"],
    allow_headers=["Authorization", "X-API-Key", "Content-Type"],
)


def _attach_source_meta(
    diffs: list[dict[str, Any]], sources: list[dict[str, Any]]
) -> list[dict[str, Any]]:
    fk = API_COLS["diff_source_fk"]
    by_id = {str(s["id"]): s for s in sources}
    enriched: list[dict[str, Any]] = []
    for d in diffs:
        src = by_id.get(str(d.get(fk)))
        enriched.append(
            {
                **d,
                "source_name": src.get("display_name") if src else None,
                "source_slug": src["slug"] if src else None,
                "ecosystem": src["ecosystem"] if src else None,
            }
        )
    return enriched


@app.get("/health")
async def health() -> dict[str, str]:
    return {"status": "ok", "service": "vercleft-api"}


@app.get("/v1/radar")
async def get_radar(
    limit: int = Query(default=25, ge=1, le=100),
    auth: AuthContext = Depends(require_api_key),
    db: SupabaseAPIClient = Depends(get_db),
) -> dict[str, Any]:
    """Returns the authenticated user's tracked stack and latest matching diffs."""
    source_ids = await db.get_user_stack_source_ids(auth.user_id)
    sources = await db.get_catalog_sources(source_ids)
    diffs = await db.get_diffs(source_ids=source_ids, limit=limit)

    return {
        "tracked_count": len(sources),
        "stack": sources,
        "diff_count": len(diffs),
        "diffs": _attach_source_meta(diffs, sources),
    }


@app.get("/v1/diffs")
async def list_diffs(
    source: str | None = Query(default=None, description="Filter by slug or package name (e.g. next, stripe)"),
    severity: str | None = Query(default=None, description="critical | high | medium | low | info"),
    category: str | None = Query(default=None, description="breaking | deprecation | security | pricing"),
    scope: str = Query(default="stack", pattern="^(stack|all)$"),
    limit: int = Query(default=25, ge=1, le=100),
    auth: AuthContext = Depends(require_api_key),
    db: SupabaseAPIClient = Depends(get_db),
) -> dict[str, Any]:
    """Lists diffs scoped to the user's stack (default) or full shared catalog."""
    all_sources = await db.get_catalog_sources()

    if scope == "stack":
        allowed_ids = set(await db.get_user_stack_source_ids(auth.user_id))
        candidate_sources = [s for s in all_sources if str(s["id"]) in allowed_ids]
    else:
        candidate_sources = all_sources

    if source:
        needle = source.strip().lower()
        candidate_sources = [
            s
            for s in candidate_sources
            if needle in {
                str(s.get("slug") or "").lower(),
                str(s.get("package_name") or "").lower(),
                str(s.get("display_name") or "").lower(),
            }
        ]

    target_ids = [str(s["id"]) for s in candidate_sources]
    diffs = await db.get_diffs(
        source_ids=target_ids,
        severity=severity,
        category=category,
        limit=limit,
    )

    return {
        "scope": scope,
        "count": len(diffs),
        "diffs": _attach_source_meta(diffs, candidate_sources),
    }