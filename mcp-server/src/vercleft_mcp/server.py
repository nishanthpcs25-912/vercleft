from typing import Any

import httpx
from mcp.server.mcpserver import MCPServer
from vercleft_mcp.client import VercleftClient

mcp = MCPServer(
    "vercleft",
    instructions=(
        "Use Vercleft tools to check breaking changes, deprecations, security patches, "
        "and pricing hikes across the developer's tracked stack before recommending upgrades or writing code."
    ),
)

def format_diffs_markdown(diffs: list[dict[str, Any]], header: str) -> str:
    """Formats Vercleft diff records into compact, LLM-friendly Markdown."""
    if not diffs:
        return f"### {header}\nNo matching breaking changes or pricing shifts found."

    lines = [f"### {header} ({len(diffs)} found)\n"]
    for d in diffs:
        src = d.get("source_name") or d.get("source_slug") or "Unknown Source"
        sev = str(d.get("severity") or "info").upper()
        cat = str(d.get("category") or "change").upper()
        title = d.get("title") or "Detected Change"
        version = f" ({d['version_tag']})" if d.get("version_tag") else ""
        old_val = d.get("old_behavior") or "—"
        new_val = d.get("new_behavior") or "—"

        lines.append(f"- **[{sev} | {cat}] {src}{version}: {title}**")
        if d.get("summary"):
            lines.append(f"  - Summary: {d['summary']}")
        lines.append(f"  - Old: `{old_val}`")
        lines.append(f"  - New: `{new_val}`")
    return "\n".join(lines)


def _format_error(exc: Exception) -> str:
    if isinstance(exc, ValueError):
        return f"Configuration error: {exc}"
    if isinstance(exc, httpx.HTTPStatusError):
        code = exc.response.status_code
        if code == 401:
            return "Authentication failed (401): check that VERCLEFT_API_KEY is valid and not revoked."
        return f"Vercleft API returned HTTP {code}: {exc.response.text[:200]}"
    return f"Vercleft request failed: {exc}"


@mcp.tool()
async def check_vercleft_health() -> str:
    """Check Vercleft API availability and wake up the service if cold."""
    client = VercleftClient()
    try:
        data = await client.health()
        return f"Vercleft API online ({client.api_url}): status={data.get('status')}"
    except Exception as exc:
        return _format_error(exc)


@mcp.tool()
async def get_my_stack_radar(limit: int = 15) -> str:
    """Get the user's tracked tech stack and their latest breaking changes and pricing diffs."""
    client = VercleftClient()
    try:
        data = await client.get_radar(limit=limit)
    except Exception as exc:
        return _format_error(exc)

    stack_names = [s.get("name", s.get("slug", "")) for s in data.get("stack", [])]
    stack_line = ", ".join(stack_names) if stack_names else "None tracked yet"
    body = format_diffs_markdown(data.get("diffs", []), header="Tracked Stack Radar")
    return f"**Tracked Stack ({data.get('tracked_count', 0)}):** {stack_line}\n\n{body}"


@mcp.tool()
async def search_vercleft_diffs(
    source: str | None = None,
    severity: str | None = None,
    category: str | None = None,
    scope: str = "stack",
    limit: int = 20,
) -> str:
    """
    Search Vercleft diffs by package/source, severity, or category.
    - source: optional package name or slug (e.g. 'next', 'stripe', 'fastapi')
    - severity: optional 'critical' | 'high' | 'medium' | 'low' | 'info'
    - category: optional 'breaking' | 'deprecation' | 'security' | 'pricing'
    - scope: 'stack' (user's tracked packages, default) or 'all' (entire shared catalog)
    """
    client = VercleftClient()
    try:
        data = await client.search_diffs(
            source=source,
            severity=severity,
            category=category,
            scope=scope,
            limit=limit,
        )
    except Exception as exc:
        return _format_error(exc)

    title = f"Vercleft Diffs (scope={data.get('scope', scope)})"
    return format_diffs_markdown(data.get("diffs", []), header=title)


def main() -> None:
    mcp.run(transport="stdio")


if __name__ == "__main__":
    main()