"""
File Service — manages file metadata in MongoDB AND physical file storage.

STORAGE:
  Files are saved permanently to:  backend/uploads/{user_id}/{file_id}.{ext}
  This path is stored in MongoDB as "storage_path".
  RAG service reads PDFs from this path.
  Tabular files are also kept so models can re-run without re-upload.

FILE ROLES:
  "tabular" → CSV / XLSX / XLS  — used by LSTM, XGBoost, IsolationForest
  "pdf"     → PDF documents      — used by RAG / AI Copilot

TABULAR RULE:
  Only ONE active tabular file per user at a time.
  Previous tabular file is deactivated (not deleted from disk) when a new one is uploaded.

MongoDB document shape (files collection):
  {
    user_id      : str   — clerk_user_id
    file_id      : str   — UUID
    name         : str   — original filename
    ext          : str   — "csv" | "xlsx" | "xls" | "pdf"
    role         : str   — "tabular" | "pdf"
    size_bytes   : int
    storage_path : str   — absolute path on disk
    is_active    : bool
    uploaded_at  : datetime
  }
"""
import os
import uuid
import shutil
import logging
from datetime import datetime, timezone
from app.db.mongo import get_db, TABULAR_EXTENSIONS

log = logging.getLogger(__name__)

# Root directory where all uploaded files are stored permanently
UPLOAD_ROOT = os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(__file__))), "uploads")


def _user_upload_dir(user_id: str) -> str:
    """Returns (and creates) the upload directory for a specific user."""
    path = os.path.join(UPLOAD_ROOT, user_id)
    os.makedirs(path, exist_ok=True)
    return path


async def save_file_metadata(
    user_id: str,
    filename: str,
    size_bytes: int,
    file_bytes: bytes = None,
) -> str:
    """
    Saves file to disk permanently and records metadata in MongoDB.
    Returns the generated file_id.

    file_bytes: raw bytes of the uploaded file.
                If None, only metadata is saved (used when file is already on disk).
    """
    db   = get_db()
    ext  = filename.rsplit(".", 1)[-1].lower() if "." in filename else "unknown"
    role = "tabular" if ext in TABULAR_EXTENSIONS else "pdf"

    # Enforce 1-active-tabular rule
    if role == "tabular":
        deactivated = await db.files.update_many(
            {"user_id": user_id, "role": "tabular", "is_active": True},
            {"$set": {"is_active": False}},
        )
        if deactivated.modified_count > 0:
            log.info("Deactivated %d previous tabular file(s) for user %s",
                     deactivated.modified_count, user_id)

    file_id      = str(uuid.uuid4())
    upload_dir   = _user_upload_dir(user_id)
    storage_path = os.path.join(upload_dir, f"{file_id}.{ext}")

    # Save bytes to disk if provided
    if file_bytes:
        with open(storage_path, "wb") as f:
            f.write(file_bytes)
        log.info("File saved to disk: %s", storage_path)

    doc = {
        "user_id"     : user_id,
        "file_id"     : file_id,
        "name"        : filename,
        "ext"         : ext,
        "role"        : role,
        "size_bytes"  : size_bytes,
        "storage_path": storage_path if file_bytes else None,
        "is_active"   : True,
        "uploaded_at" : datetime.now(timezone.utc),
    }
    await db.files.insert_one(doc)
    log.info("File metadata saved: %s (role=%s, file_id=%s)", filename, role, file_id)
    return file_id


async def save_file_from_path(
    user_id: str,
    filename: str,
    size_bytes: int,
    tmp_path: str,
) -> str:
    """
    Moves a temp file to permanent storage and saves metadata.
    Used by prediction endpoints (file already saved to temp by FastAPI).
    """
    db   = get_db()
    ext  = filename.rsplit(".", 1)[-1].lower() if "." in filename else "unknown"
    role = "tabular" if ext in TABULAR_EXTENSIONS else "pdf"

    if role == "tabular":
        await db.files.update_many(
            {"user_id": user_id, "role": "tabular", "is_active": True},
            {"$set": {"is_active": False}},
        )

    file_id      = str(uuid.uuid4())
    upload_dir   = _user_upload_dir(user_id)
    storage_path = os.path.join(upload_dir, f"{file_id}.{ext}")

    # Copy from temp to permanent storage (don't move — caller still needs temp)
    shutil.copy2(tmp_path, storage_path)
    log.info("File copied to permanent storage: %s", storage_path)

    doc = {
        "user_id"     : user_id,
        "file_id"     : file_id,
        "name"        : filename,
        "ext"         : ext,
        "role"        : role,
        "size_bytes"  : size_bytes,
        "storage_path": storage_path,
        "is_active"   : True,
        "uploaded_at" : datetime.now(timezone.utc),
    }
    await db.files.insert_one(doc)
    log.info("File saved: %s (role=%s, file_id=%s)", filename, role, file_id)
    return file_id


async def deactivate_file(user_id: str, file_id: str) -> bool:
    """Soft-deletes a file (is_active=False). Does NOT delete from disk."""
    db = get_db()
    result = await db.files.update_one(
        {"user_id": user_id, "file_id": file_id},
        {"$set": {"is_active": False}},
    )
    if result.modified_count:
        log.info("File deactivated: file_id=%s", file_id)
    return result.modified_count > 0


async def get_active_tabular_file(user_id: str) -> dict | None:
    """Returns the active tabular file doc (with storage_path) or None."""
    db = get_db()
    return await db.files.find_one(
        {"user_id": user_id, "role": "tabular", "is_active": True},
        {"_id": 0},
    )


async def get_active_pdf_files(user_id: str) -> list:
    """
    Returns all active PDF file docs for a user.
    Each doc contains storage_path — used by RAG to read the actual file.
    """
    db = get_db()
    cursor = db.files.find(
        {"user_id": user_id, "role": "pdf", "is_active": True},
        {"_id": 0},
    ).sort("uploaded_at", -1)
    return await cursor.to_list(length=50)


async def get_all_user_files(user_id: str) -> list:
    """Returns all active files for a user, newest first."""
    db = get_db()
    cursor = db.files.find(
        {"user_id": user_id, "is_active": True},
        {"_id": 0},
    ).sort("uploaded_at", -1)
    return await cursor.to_list(length=100)
