"""
MongoDB async connection using Motor.
Call connect_db() on app startup, close_db() on shutdown.

Collections:
  users          → one doc per user (clerk_user_id, email, plan)
  files          → all uploaded files with role: "tabular" | "pdf"
                   only ONE tabular file can be active per user at a time
  predictions    → model results linked to a file_id
  embeddings_meta→ FAISS index metadata for PDF files (RAG)
  chat_history   → AI Copilot conversation history per user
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

# File extensions that count as tabular (used by ML models)
TABULAR_EXTENSIONS = {"csv", "xlsx", "xls"}


async def connect_db():
    global _client, _db
    _client = AsyncIOMotorClient(MONGO_URI)
    _db = _client[MONGO_DB]

    # ── Indexes ───────────────────────────────────────────────────────────────
    # users: fast lookup by clerk_user_id
    await _db.users.create_index("clerk_user_id", unique=True)

    # files: fast lookup by user + role + active status
    await _db.files.create_index([("user_id", 1), ("role", 1)])
    await _db.files.create_index([("user_id", 1), ("role", 1), ("is_active", 1)])
    await _db.files.create_index("file_id", unique=True)

    # predictions: fast lookup by user and by file
    await _db.predictions.create_index([("user_id", 1), ("model", 1)])
    await _db.predictions.create_index("file_id")

    # embeddings_meta: fast lookup by user and file
    await _db.embeddings_meta.create_index([("user_id", 1)])
    await _db.embeddings_meta.create_index("file_id", unique=True)

    # chat_history: fast lookup by user, sorted by time
    await _db.chat_history.create_index([("user_id", 1), ("timestamp", -1)])

    log.info("✅ MongoDB connected to: %s", MONGO_DB)


async def close_db():
    if _client:
        _client.close()
        log.info("MongoDB connection closed")


def get_db():
    return _db
