import os
from typing import Any, Literal
from google import genai
from google.genai import types
from pydantic import BaseModel, Field

Category = Literal["breaking_change", "deprecation", "security", "pricing_hike", "other"]
Severity = Literal["critical", "high", "medium", "low"]


class ExtractedDiff(BaseModel):
    category: Category
    severity: Severity
    title: str = Field(..., max_length=160)
    summary: str
    old_behavior: str | None = None
    new_behavior: str | None = None
    action_required: str | None = None
    affected_versions: str | None = None


class DiffExtractionResult(BaseModel):
    has_material_change: bool
    changes: list[ExtractedDiff] = Field(default_factory=list)


SYSTEM_PROMPT = """You are Vercleft, a strict developer changelog and pricing analyst.
Analyze the unified diff below and extract ONLY actionable developer risks:
- breaking_change: removed APIs, changed defaults, incompatible signatures
- deprecation: sunset notices or features scheduled for removal
- security: CVEs, auth/crypto patches, urgent security fixes
- pricing_hike: price increases, tighter free-tier limits, new usage fees

Rules:
1. Ignore marketing copy, typos, docs styling, and minor feature announcements.
2. If no material risk exists, return has_material_change=false and changes=[].
3. Be concrete in old_behavior, new_behavior, and action_required."""


def extract_structured_diffs(
    source_name: str,
    source_type: str,
    diff_text: str,
    api_key: str | None = None,
    model: str = "gemini-3.5-flash-lite",
    genai_client: Any | None = None,
) -> DiffExtractionResult:
    """Stage 2: Ask Gemini Flash to turn a Stage-1 unified diff into structured risk alerts."""
    if not diff_text.strip():
        return DiffExtractionResult(has_material_change=False, changes=[])

    client = genai_client
    if client is None:
        key = api_key or os.getenv("GEMINI_API_KEY")
        if not key:
            raise ValueError("Missing GEMINI_API_KEY environment variable.")
        client = genai.Client(api_key=key)

    user_prompt = (
        f"Source: {source_name}\n"
        f"Source Type: {source_type}\n\n"
        f"Unified Diff:\n```diff\n{diff_text}\n```"
    )

    response = client.models.generate_content(
        model=model,
        contents=user_prompt,
        config=types.GenerateContentConfig(
            system_instruction=SYSTEM_PROMPT,
            response_mime_type="application/json",
            response_schema=DiffExtractionResult,
            temperature=0.1,
        ),
    )

    return DiffExtractionResult.model_validate_json(response.text)