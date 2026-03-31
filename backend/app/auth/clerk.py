"""
Clerk JWT verification for FastAPI.
Fetches Clerk's public JWKS and verifies every incoming Bearer token.
"""
import os
import logging
import httpx
from fastapi import HTTPException, Security
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from jose import jwt, JWTError
from dotenv import load_dotenv

load_dotenv()

log = logging.getLogger(__name__)

CLERK_SECRET_KEY = os.getenv("CLERK_SECRET_KEY")
security = HTTPBearer()

# Clerk's JWKS endpoint — public keys used to verify JWT signatures
CLERK_JWKS_URL = "https://api.clerk.com/v1/jwks"

_jwks_cache = None


async def _get_jwks() -> dict:
    """Fetch and cache Clerk's public keys."""
    global _jwks_cache
    if _jwks_cache:
        return _jwks_cache
    async with httpx.AsyncClient() as client:
        headers = {"Authorization": f"Bearer {CLERK_SECRET_KEY}"}
        resp = await client.get(CLERK_JWKS_URL, headers=headers)
        resp.raise_for_status()
        _jwks_cache = resp.json()
        log.info("Clerk JWKS fetched and cached")
        return _jwks_cache


async def verify_clerk_token(
    credentials: HTTPAuthorizationCredentials = Security(security),
) -> dict:
    """
    FastAPI dependency — verifies the Bearer JWT from Clerk.
    Returns the decoded payload (contains 'sub' = clerk_user_id).
    Usage: token_data: dict = Depends(verify_clerk_token)
    """
    token = credentials.credentials
    try:
        jwks = await _get_jwks()
        header = jwt.get_unverified_header(token)
        # Find the matching public key by key id
        key = next(
            (k for k in jwks.get("keys", []) if k.get("kid") == header.get("kid")),
            None,
        )
        if not key:
            raise HTTPException(status_code=401, detail="Token signing key not found")

        payload = jwt.decode(
            token,
            key,
            algorithms=["RS256"],
            options={"verify_aud": False},
        )
        return payload  # payload["sub"] = clerk_user_id

    except JWTError as e:
        log.warning("JWT verification failed: %s", e)
        raise HTTPException(status_code=401, detail=f"Invalid token: {e}")
    except HTTPException:
        raise
    except Exception as e:
        log.error("Unexpected auth error: %s", e)
        raise HTTPException(status_code=401, detail="Authentication failed")
