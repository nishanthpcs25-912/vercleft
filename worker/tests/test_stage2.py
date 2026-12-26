import json
from types import SimpleNamespace
import httpx
import pytest
from src.extractor import DiffExtractionResult, extract_structured_diffs
from src.fetcher import fetch_url


@pytest.mark.asyncio
async def test_fetch_url_retries_on_503_then_succeeds():
    attempts = 0

    def handler(request: httpx.Request) -> httpx.Response:
        nonlocal attempts
        attempts += 1
        if attempts < 3:
            return httpx.Response(503, text="Temporarily Unavailable")
        return httpx.Response(200, text="<html><body>v2.0 Released</body></html>")

    transport = httpx.MockTransport(handler)
    async with httpx.AsyncClient(transport=transport) as client:
        html = await fetch_url("https://example.com/changelog", max_retries=3, base_delay=0.01, client=client)

    assert attempts == 3
    assert "v2.0 Released" in html


@pytest.mark.asyncio
async def test_fetch_url_fails_fast_on_404():
    attempts = 0

    def handler(request: httpx.Request) -> httpx.Response:
        nonlocal attempts
        attempts += 1
        return httpx.Response(404, text="Not Found")

    transport = httpx.MockTransport(handler)
    async with httpx.AsyncClient(transport=transport) as client:
        with pytest.raises(httpx.HTTPStatusError):
            await fetch_url("https://example.com/missing", max_retries=3, base_delay=0.01, client=client)

    assert attempts == 1


def test_extractor_parses_structured_breaking_change():
    fake_payload = {
        "has_material_change": True,
        "changes": [
            {
                "category": "breaking_change",
                "severity": "high",
                "title": "Next.js 15 makes cookies() asynchronous",
                "summary": "Dynamic request APIs now return Promises and must be awaited.",
                "old_behavior": "const cookieStore = cookies()",
                "new_behavior": "const cookieStore = await cookies()",
                "action_required": "Update all Route Handlers and Server Components to await cookies().",
                "affected_versions": ">=15.0.0",
            }
        ],
    }

    fake_client = SimpleNamespace(
        models=SimpleNamespace(
            generate_content=lambda **kwargs: SimpleNamespace(text=json.dumps(fake_payload))
        )
    )

    result = extract_structured_diffs(
        source_name="Next.js Releases",
        source_type="github_release",
        diff_text="-const c = cookies()\n+const c = await cookies()",
        genai_client=fake_client,
    )

    assert isinstance(result, DiffExtractionResult)
    assert result.has_material_change is True
    assert len(result.changes) == 1
    assert result.changes[0].category == "breaking_change"
    assert result.changes[0].severity == "high"


def test_extractor_skips_llm_on_empty_diff():
    result = extract_structured_diffs(
        source_name="Stripe Pricing",
        source_type="pricing",
        diff_text="   ",
    )
    assert result.has_material_change is False
    assert result.changes == []