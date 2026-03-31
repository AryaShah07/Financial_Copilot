"""
File Service — manages file metadata in MongoDB.

FILE ROLES:
  "tabular" → CSV / XLSX / XLS  — used by LSTM, XGBoost, IsolationForest
  "pdf"     → PDF documents      — used by RAG / AI Copilot

TABULAR RULE (enforced here AND in frontend):
  A user can only have ONE active tabular file at a time.
  When a new tabular file is uploaded, the previous one is deactivated
  (is_active = False) so predictions always reference the current file.

PDF RULE:
  A user can have multiple active PDFs simultaneously.
  Each PDF gets its own FAISS index for RAG.

MongoDB document shape (files collection):
  {
    user_id    : str   — clerk_user_id
    file_id    : str   — UUID, unique across all files
    name       : str   — original filename
    ext        : str   — "csv" | "xlsx" | "xls" | "pdf"
    role       : str   — "tabular" | "pdf"
    size_bytes : int
    is_active  : bool  — False once replaced (tabular) or deleted (pdf)
    uploaded_at: datetime
  }
"""
import uuid
import logging
from datetime import datetime, timezone
from app.db.mongo import get_db, TABULAR_EXTENSIONS

log = logging.getLogger(__name__)


def _get_role(filename: str) -> str:
    """Returns 'tabular' for CSV/XLSX/XLS, 'pdf' for PDF."""
    ext = filename.rsplit(".", 1)[-1].lower() if "." in filename else ""
    return "tabular" if ext in TABULAR_EXTENSIONS else "pdf"


async def save_file_metadata(
    user_id: str,
    filename: str,
    size_bytes: int,
) -> str:
    """
    Saves file metadata to MongoDB and returns the new file_id.

    For tabular files:
      - Deactivates any previously active tabular file for this user first.
      - Inserts the new file as is_active=True.

    For PDF files:
      - Simply inserts as is_active=True (no limit on PDFs).
    """
    db = get_db()
    ext  = filename.rsplit(".", 1)[-1].lower() if "." in filename else "unknown"
    role = "tabular" if ext in TABULAR_EXTENSIONS else "pdf"

    # Enforce 1-active-tabular rule: deactivate previous tabular file
    if role == "tabular":
        deactivated = await db.files.update_many(
            {"user_id": user_id, "role": "tabular", "is_active": True},
            {"$set": {"is_active": False}},
        )
        if deactivated.modified_count > 0:
            log.info(
                "Deactivated %d previous tabular file(s) for user %s",
                deactivated.modified_count, user_id,
            )

    file_id = str(uuid.uuid4())
    doc = {
        "user_id"    : user_id,
        "file_id"    : file_id,
        "name"       : filename,
        "ext"        : ext,
        "role"       : role,
        "size_bytes" : size_bytes,
        "is_active"  : True,
        "uploaded_at": datetime.now(timezone.utc),
    }
    await db.files.insert_one(doc)
    log.info("File saved: %s (role=%s, file_id=%s)", filename, role, file_id)
    return file_id


async def deactivate_file(user_id: str, file_id: str) -> bool:
    """
    Marks a file as inactive (soft delete).
    Called when user removes a file from the UI.
    Returns True if a document was updated.
    """
    db = get_db()
    result = await db.files.update_one(
        {"user_id": user_id, "file_id": file_id},
        {"$set": {"is_active": False}},
    )
    if result.modified_count:
        log.info("File deactivated: file_id=%s", file_id)
    return result.modified_count > 0


async def get_active_tabular_file(user_id: str) -> dict | None:
    """
    Returns the currently active tabular file for a user, or None.
    Used by prediction endpoints to verify a file is registered.
    """
    db = get_db()
    return await db.files.find_one(
        {"user_id": user_id, "role": "tabular", "is_active": True},
        {"_id": 0},
    )


async def get_active_pdf_files(user_id: str) -> list:
    """
    Returns all active PDF files for a user.
    Used by RAG service to know which FAISS indexes to search.
    """
    db = get_db()
    cursor = db.files.find(
        {"user_id": user_id, "role": "pdf", "is_active": True},
        {"_id": 0},
    ).sort("uploaded_at", -1)
    return await cursor.to_list(length=50)


async def get_all_user_files(user_id: str) -> list:
    """Returns all active files for a user (tabular + pdf), newest first."""
    db = get_db()
    cursor = db.files.find(
        {"user_id": user_id, "is_active": True},
        {"_id": 0},
    ).sort("uploaded_at", -1)
    return await cursor.to_list(length=100)
