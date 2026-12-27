import hashlib
import secrets
from dataclasses import dataclass

from fastapi import Depends, Header, HTTPException, status

from src.db import API_COLS, SupabaseAPIClient


@dataclass(frozen=True)
class AuthContext:
    user_id: str
    key_id: str


def generate_api_key() -> tuple[str, str, str]:
    """Returns (raw_key, key_prefix, sha256_hex_hash) for minting new keys."""
    raw = f"vc_live_{secrets.token_urlsafe(32)}"
    return raw, raw[:14], hash_api_key(raw)


def hash_api_key(raw_key: str) -> str:
    """Deterministic SHA-256 hex digest used for constant-time DB lookup."""
    return hashlib.sha256(raw_key.strip().encode("utf-8")).hexdigest()


def extract_raw_key(authorization: str | None, x_api_key: str | None) -> str | None:
    if x_api_key and x_api_key.strip():
        return x_api_key.strip()
    if authorization and authorization.lower().startswith("bearer "):
        token = authorization[7:].strip()
        return token or None
    return None


def get_db() -> SupabaseAPIClient:
    return SupabaseAPIClient()


async def require_api_key(
    authorization: str | None = Header(default=None),
    x_api_key: str | None = Header(default=None),
    db: SupabaseAPIClient = Depends(get_db),
) -> AuthContext:
    raw_key = extract_raw_key(authorization, x_api_key)
    if not raw_key:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Missing API key. Pass 'Authorization: Bearer <key>' or 'X-API-Key: <key>'.",
        )

    record = await db.lookup_api_key(hash_api_key(raw_key))
    if not record:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid API key.")

    # Reject explicitly deactivated or revoked keys
    active_col = API_COLS["key_active"]
    if active_col in record and record[active_col] is False:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="API key is revoked.")
    if record.get("revoked_at"):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="API key is revoked.")

    try:
        await db.touch_api_key(str(record["id"]))
    except Exception:
        pass  # Never fail a valid request just because last_used_at update errored

    return AuthContext(user_id=str(record["user_id"]), key_id=str(record["id"]))