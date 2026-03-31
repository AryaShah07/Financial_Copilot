"""
User service — auto-creates a MongoDB user document on first Clerk login.
"""
import os
import logging
import httpx
from datetime import datetime, timezone
from app.db.mongo import get_db

log = logging.getLogger(__name__)

CLERK_SECRET_KEY = os.getenv("CLERK_SECRET_KEY")


async def _fetch_clerk_email(clerk_user_id: str) -> str:
    """Fetch full user profile from Clerk API to get email (needed for Google OAuth)."""
    try:
        async with httpx.AsyncClient() as client:
            resp = await client.get(
                f"https://api.clerk.com/v1/users/{clerk_user_id}",
                headers={"Authorization": f"Bearer {CLERK_SECRET_KEY}"},
            )
            resp.raise_for_status()
            data = resp.json()
            # Primary email address is in email_addresses list
            emails = data.get("email_addresses", [])
            if emails:
                return emails[0].get("email_address", "")
    except Exception as e:
        log.warning("Could not fetch email from Clerk API: %s", e)
    return ""


async def get_or_create_user(clerk_payload: dict) -> dict:
    """
    Called on every /api/me request.
    - If user exists in MongoDB → return it
    - If not → fetch email from Clerk API, create document, return it
    """
    db = get_db()
    clerk_user_id = clerk_payload.get("sub")

    if not clerk_user_id:
        raise ValueError("Token missing 'sub' (clerk_user_id)")

    existing = await db.users.find_one({"clerk_user_id": clerk_user_id})
    if existing:
        existing["_id"] = str(existing["_id"])
        return existing

    # First login — fetch real email from Clerk (works for Google OAuth too)
    email = await _fetch_clerk_email(clerk_user_id)

    user = {
        "clerk_user_id": clerk_user_id,
        "email": email,
        "plan": "free",
        "created_at": datetime.now(timezone.utc),
    }
    result = await db.users.insert_one(user)
    user["_id"] = str(result.inserted_id)
    log.info("New user created in MongoDB: %s", email or clerk_user_id)
    return user
