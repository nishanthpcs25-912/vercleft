import pytest

from vercleft_mcp.client import VercleftClient
from vercleft_mcp.server import format_diffs_markdown


def test_client_requires_api_key_for_auth_headers(monkeypatch):
    monkeypatch.delenv("VERCLEFT_API_KEY", raising=False)
    client = VercleftClient(api_url="https://vercleft-api.onrender.com", api_key="")
    with pytest.raises(ValueError, match="VERCLEFT_API_KEY"):
        client._auth_headers()


def test_client_builds_bearer_header():
    client = VercleftClient(api_url="https://vercleft-api.onrender.com/", api_key="vc_live_test123")
    assert client.api_url == "https://vercleft-api.onrender.com"
    headers = client._auth_headers()
    assert headers["Authorization"] == "Bearer vc_live_test123"


def test_format_diffs_markdown_renders_old_and_new():
    diffs = [
        {
            "source_name": "Next.js",
            "version_tag": "v16.0.0",
            "severity": "critical",
            "category": "breaking",
            "title": "Sync cookies() removed",
            "summary": "Must await cookies().",
            "old_behavior": "cookies()",
            "new_behavior": "await cookies()",
        }
    ]
    out = format_diffs_markdown(diffs, header="Tracked Stack Radar")
    assert "[CRITICAL | BREAKING] Next.js (v16.0.0)" in out
    assert "Old: `cookies()`" in out
    assert "New: `await cookies()`" in out


def test_format_diffs_markdown_empty_state():
    out = format_diffs_markdown([], header="Tracked Stack Radar")
    assert "No matching breaking changes" in out