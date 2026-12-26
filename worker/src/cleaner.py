import difflib
import hashlib
import re
from bs4 import BeautifulSoup

# Tags that change frequently (analytics, menus, footers) without affecting changelogs/pricing
NOISE_TAGS = (
    "script",
    "style",
    "noscript",
    "svg",
    "nav",
    "footer",
    "header",
    "aside",
    "iframe",
    "form",
)


def clean_html(raw_html: str) -> str:
    """Strip noisy HTML elements and normalize whitespace into deterministic plain text."""
    soup = BeautifulSoup(raw_html, "html.parser")

    for tag in soup(NOISE_TAGS):
        tag.decompose()

    raw_text = soup.get_text(separator="\n")

    # Collapse internal spaces per line and drop empty lines so formatting tweaks don't shift hashes
    cleaned_lines = []
    for line in raw_text.splitlines():
        normalized = re.sub(r"\s+", " ", line).strip()
        if normalized:
            cleaned_lines.append(normalized)

    return "\n".join(cleaned_lines)


def compute_hash(clean_text: str) -> str:
    """Return a deterministic SHA-256 hex digest of normalized content."""
    return hashlib.sha256(clean_text.encode("utf-8")).hexdigest()


def has_content_changed(previous_hash: str | None, clean_text: str) -> tuple[bool, str]:
    """Stage 1 Gate: returns (changed, new_hash). Skips LLM if False."""
    new_hash = compute_hash(clean_text)
    return (previous_hash != new_hash), new_hash


def build_unified_diff(old_text: str, new_text: str, max_chars: int = 12000) -> str:
    """Extract only changed lines (+ context) so Stage 2 LLM stays fast, cheap, and accurate."""
    diff_lines = list(
        difflib.unified_diff(
            old_text.splitlines(),
            new_text.splitlines(),
            fromfile="previous",
            tofile="current",
            lineterm="",
            n=2,
        )
    )
    diff_text = "\n".join(diff_lines)
    if len(diff_text) > max_chars:
        return diff_text[:max_chars] + "\n... [diff truncated]"
    return diff_text