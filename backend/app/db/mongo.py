"""
MongoDB async connection using Motor.
Call connect_db() on app startup, close_db() on shutdown.
"""
import os
import logging
from motor.motor_asyncio import AsyncIOMotorClient
from dotenv import load_dotenv

load_dotenv()

log = logging.getLogger(__name__)

MONGO_URI = os.getenv("MONGO_URI")
MONGO_DB  = os.getenv("MONGO_DB", "finsight_ai")

_client: AsyncIOMotorClient = None
_db = None


async def connect_db():
    global _client, _db
    _client = AsyncIOMotorClient(MONGO_URI)
    _db = _client[MONGO_DB]
    # Create indexes once on startup
    await _db.users.create_index("clerk_user_id", unique=True)
    await _db.files.create_index("user_id")
    await _db.predictions.create_index("file_id")
    await _db.chat_history.create_index("user_id")
    log.info("✅ MongoDB connected to: %s", MONGO_DB)


async def close_db():
    if _client:
        _client.close()
        log.info("MongoDB connection closed")


def get_db():
    return _db
