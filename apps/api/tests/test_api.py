from fastapi.testclient import TestClient

from src.auth import AuthContext, generate_api_key, get_db, hash_api_key, require_api_key
from src.main import app


class FakeDB:
    async def get_user_stack_source_ids(self, user_id: str) -> list[str]:
        return ["src-1"]

    async def get_catalog_sources(self, source_ids=None):
        rows = [
            {
                "id": "src-1",
                "slug": "nextjs",
                "display_name": "Next.js",
                "ecosystem": "npm",
                "package_name": "next",
                "source_url": "https://github.com/vercel/next.js/releases",
            }
        ]
        if source_ids is None:
            return rows
        return [r for r in rows if r["id"] in source_ids]

    async def get_diffs(self, *, source_ids=None, severity=None, category=None, limit=25):
        if source_ids is not None and "src-1" not in source_ids:
            return []
        return [
            {
                "id": "diff-1",
                "source_id": "src-1",
                "title": "Sync cookies() removed",
                "severity": "critical",
                "category": "breaking",
                "old_behavior": "cookies()",
                "new_behavior": "await cookies()",
            }
        ]


def test_health_endpoint():
    client = TestClient(app)
    resp = client.get("/health")
    assert resp.status_code == 200
    assert resp.json()["status"] == "ok"


def test_key_generation_and_hashing():
    raw, prefix, digest = generate_api_key()
    assert raw.startswith("vc_live_")
    assert raw.startswith(prefix)
    assert digest == hash_api_key(raw)
    assert len(digest) == 64


def test_radar_requires_api_key():
    app.dependency_overrides.clear()
    client = TestClient(app)
    resp = client.get("/v1/radar")
    assert resp.status_code == 401


def test_radar_and_diffs_with_authenticated_key():
    app.dependency_overrides[require_api_key] = lambda: AuthContext(user_id="user-1", key_id="key-1")
    app.dependency_overrides[get_db] = lambda: FakeDB()
    client = TestClient(app)

    radar = client.get("/v1/radar")
    assert radar.status_code == 200
    data = radar.json()
    assert data["tracked_count"] == 1
    assert data["diffs"][0]["source_slug"] == "nextjs"
    assert data["diffs"][0]["source_name"] == "Next.js"

    filtered = client.get("/v1/diffs?source=next&severity=critical")
    assert filtered.status_code == 200
    assert filtered.json()["count"] == 1

    app.dependency_overrides.clear()