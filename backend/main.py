"""
FastAPI server for FinSight AI.
Run from backend/ folder:  uvicorn main:app --reload --port 5000

ARCHITECTURE:
  Files are uploaded ONCE via /api/files/register → saved to disk → file_id returned.
  All prediction endpoints accept file_id and read from disk — no re-uploading.
  This is the professional pattern: upload once, reuse everywhere.
"""
import os
import logging
import traceback
from contextlib import asynccontextmanager

from fastapi import FastAPI, File, UploadFile, Depends, HTTPException, Form
from fastapi.middleware.cors import CORSMiddleware

from app.db.mongo import connect_db, close_db
from app.auth.clerk import verify_clerk_token
from app.services.user_service import get_or_create_user
from app.services.file_service import (
    save_file_metadata, deactivate_file,
    get_all_user_files, get_active_tabular_file,
    get_active_pdf_files,
)
from app.services.prediction_service import save_prediction, get_latest_predictions

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s  [%(levelname)s]  %(message)s",
    datefmt="%Y-%m-%d %H:%M:%S",
)
log = logging.getLogger(__name__)

LSTM_REQUIRED_COLS = [
    "business_id", "date", "daily_sales", "daily_expense",
    "inventory_purchase", "marketing_spend", "loan_emi",
    "weekend_flag", "festival_flag",
]


# ── Startup / Shutdown ────────────────────────────────────────────────────────
@asynccontextmanager
async def lifespan(app: FastAPI):
    await connect_db()
    yield
    await close_db()


app = FastAPI(title="FinSight AI API", version="1.0.0", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# ── Helper: resolve file path from file_id ────────────────────────────────────
async def _resolve_file_path(user_id: str, file_id: str) -> str:
    """
    Looks up the file in MongoDB and returns its storage_path on disk.
    Raises 404 if not found or file doesn't exist on disk.
    """
    from app.db.mongo import get_db
    db  = get_db()
    doc = await db.files.find_one(
        {"user_id": user_id, "file_id": file_id, "is_active": True},
        {"storage_path": 1},
    )
    if not doc:
        raise HTTPException(status_code=404, detail=f"File {file_id} not found.")
    path = doc.get("storage_path")
    if not path or not os.path.exists(path):
        raise HTTPException(status_code=404, detail="File not found on disk. Please re-upload.")
    return path


# ── Auth / User routes ────────────────────────────────────────────────────────
@app.get("/api/health")
async def health():
    return {"status": "ok", "message": "FinSight AI API is running"}


@app.get("/api/me")
async def get_me(token_payload: dict = Depends(verify_clerk_token)):
    """Called by frontend on every load. Creates user in MongoDB on first login."""
    user = await get_or_create_user(token_payload)
    return {
        "clerk_user_id": user["clerk_user_id"],
        "email"        : user["email"],
        "plan"         : user["plan"],
    }


# ── File routes ───────────────────────────────────────────────────────────────
@app.get("/api/files")
async def list_files(token_payload: dict = Depends(verify_clerk_token)):
    """Returns all active files for the current user."""
    user_id = token_payload.get("sub")
    files   = await get_all_user_files(user_id)
    return {"status": "success", "files": files}


@app.post("/api/files/register")
async def register_file(
    file: UploadFile = File(...),
    token_payload: dict = Depends(verify_clerk_token),
):
    """
    Upload a file ONCE. Saves bytes to disk permanently + metadata to MongoDB.
    Returns file_id — used by all prediction and RAG endpoints.
    Frontend stores this file_id and sends it to prediction endpoints instead of re-uploading.
    """
    user_id    = token_payload.get("sub")
    file_bytes = await file.read()
    file_id    = await save_file_metadata(
        user_id    = user_id,
        filename   = file.filename,
        size_bytes = len(file_bytes),
        file_bytes = file_bytes,
    )
    log.info("File registered: %s → file_id=%s", file.filename, file_id)
    return {"status": "success", "file_id": file_id, "filename": file.filename}


@app.delete("/api/files/{file_id}")
async def remove_file(
    file_id: str,
    token_payload: dict = Depends(verify_clerk_token),
):
    """Soft-deletes a file (is_active=False). Called when user clicks ❌."""
    user_id = token_payload.get("sub")
    removed = await deactivate_file(user_id=user_id, file_id=file_id)
    if not removed:
        raise HTTPException(status_code=404, detail="File not found or already removed")
    return {"status": "success", "message": f"File {file_id} removed"}


# ── Prediction routes (accept file_id, read from disk) ───────────────────────
@app.post("/api/predict/lstm")
async def predict_lstm(
    file_id: str = Form(...),
    token_payload: dict = Depends(verify_clerk_token),
):
    """
    LSTM Cashflow Forecast.
    Accepts file_id (not the file itself) — reads from permanent storage on disk.
    """
    log.info("=== /api/predict/lstm | file_id=%s ===", file_id)
    user_id   = token_payload.get("sub")
    file_path = await _resolve_file_path(user_id, file_id)
    try:
        import pandas as pd
        df = pd.read_csv(file_path) if file_path.endswith(".csv") else pd.read_excel(file_path)
        log.info("File loaded from disk. Shape: %s", df.shape)

        missing = [c for c in LSTM_REQUIRED_COLS if c not in df.columns]
        if missing:
            raise HTTPException(status_code=400, detail=f"Missing columns: {missing}")
        if len(df) < 30:
            raise HTTPException(status_code=400, detail=f"Need at least 30 rows. Got {len(df)}.")

        from app.services.lstm_service import run_lstm_forecast
        result = run_lstm_forecast(file_path)

        prediction = {
            "mean"    : round(float(result["mean"]), 2),
            "lower_90": round(float(result["lower_90"]), 2),
            "upper_90": round(float(result["upper_90"]), 2),
            "unit"    : "daily_sales (INR)",
            "note"    : "90% confidence interval via Monte-Carlo dropout",
        }

        await save_prediction(user_id=user_id, file_id=file_id, model="lstm", result=prediction)
        return {"status": "success", "file_id": file_id, "prediction": prediction}

    except HTTPException:
        raise
    except ValueError as ve:
        log.error("Validation error: %s", ve)
        raise HTTPException(status_code=422, detail=str(ve))
    except Exception:
        log.error("Unexpected error:\n%s", traceback.format_exc())
        raise HTTPException(status_code=500, detail="Internal server error")


@app.post("/api/predict/risk")
async def predict_risk(
    file_id: str = Form(...),
    token_payload: dict = Depends(verify_clerk_token),
):
    """XGBoost Risk Analysis. Reads file from disk using file_id."""
    log.info("=== /api/predict/risk | file_id=%s ===", file_id)
    user_id   = token_payload.get("sub")
    file_path = await _resolve_file_path(user_id, file_id)
    try:
        from app.services.xgb_service import run_xgb_risk
        result = run_xgb_risk(file_path)
        await save_prediction(user_id=user_id, file_id=file_id, model="xgb", result=result)
        return {"status": "success", "file_id": file_id, **result}

    except HTTPException:
        raise
    except ValueError as ve:
        log.error("Validation error: %s", ve)
        raise HTTPException(status_code=422, detail=str(ve))
    except Exception:
        log.error("Unexpected error:\n%s", traceback.format_exc())
        raise HTTPException(status_code=500, detail="Internal server error")


@app.post("/api/predict/anomaly")
async def predict_anomaly(
    file_id: str = Form(...),
    token_payload: dict = Depends(verify_clerk_token),
):
    """Isolation Forest Anomaly Detection. Reads file from disk using file_id."""
    log.info("=== /api/predict/anomaly | file_id=%s ===", file_id)
    user_id   = token_payload.get("sub")
    file_path = await _resolve_file_path(user_id, file_id)
    try:
        from app.services.iso_service import run_iso_anomaly
        result = run_iso_anomaly(file_path)
        await save_prediction(user_id=user_id, file_id=file_id, model="isolation_forest", result=result)
        return {"status": "success", "file_id": file_id, **result}

    except HTTPException:
        raise
    except ValueError as ve:
        log.error("Validation error: %s", ve)
        raise HTTPException(status_code=422, detail=str(ve))
    except Exception:
        log.error("Unexpected error:\n%s", traceback.format_exc())
        raise HTTPException(status_code=500, detail="Internal server error")


# ── RAG routes ────────────────────────────────────────────────────────────────
@app.post("/api/rag/index")
async def index_pdf(
    file_id: str = Form(...),
    token_payload: dict = Depends(verify_clerk_token),
):
    """
    Index a PDF for RAG.
    Called automatically when a PDF is uploaded on the Documents page.
    Reads the PDF from disk, splits into chunks, embeds, saves FAISS index.
    """
    user_id = token_payload.get("sub")
    log.info("=== /api/rag/index | file_id=%s ===", file_id)

    file_path = await _resolve_file_path(user_id, file_id)
    if not file_path.lower().endswith(".pdf"):
        raise HTTPException(status_code=400, detail="Only PDF files can be indexed for RAG.")

    try:
        from app.services.rag_service import index_pdf as do_index
        from app.db.mongo import get_db
        chunk_count = do_index(user_id=user_id, file_id=file_id, pdf_path=file_path)

        # Save indexing metadata to MongoDB
        from datetime import datetime, timezone
        db = get_db()
        await db.embeddings_meta.update_one(
            {"file_id": file_id},
            {"$set": {
                "user_id"    : user_id,
                "file_id"    : file_id,
                "chunk_count": chunk_count,
                "indexed_at" : datetime.now(timezone.utc),
            }},
            upsert=True,
        )
        return {"status": "success", "file_id": file_id, "chunks_indexed": chunk_count}

    except ValueError as ve:
        raise HTTPException(status_code=422, detail=str(ve))
    except Exception:
        log.error("RAG indexing error:\n%s", traceback.format_exc())
        raise HTTPException(status_code=500, detail="Failed to index PDF.")


@app.post("/api/rag/chat")
async def chat(
    question: str = Form(...),
    token_payload: dict = Depends(verify_clerk_token),
):
    """
    AI Copilot chat endpoint.
    1. Searches all user's FAISS indexes for relevant PDF chunks
    2. Fetches latest prediction results from MongoDB
    3. Sends everything to Groq LLM
    4. Saves Q&A to chat_history
    5. Returns the answer
    """
    user_id = token_payload.get("sub")
    log.info("=== /api/rag/chat | user=%s | question=%s ===", user_id, question[:60])

    try:
        # Get all active PDF file_ids for this user
        pdf_files   = await get_active_pdf_files(user_id)
        pdf_file_ids = [f["file_id"] for f in pdf_files]

        # Search FAISS indexes for relevant chunks
        from app.services.rag_service import search_all_indexes
        rag_chunks = search_all_indexes(
            user_id  = user_id,
            file_ids = pdf_file_ids,
            question = question,
            top_k    = 5,
        )

        # Get latest prediction results from MongoDB
        predictions = await get_latest_predictions(user_id)

        # Generate answer with Groq LLM
        from app.services.chat_service import ask_copilot
        answer = await ask_copilot(
            user_id     = user_id,
            question    = question,
            rag_chunks  = rag_chunks,
            predictions = predictions,
        )

        return {"status": "success", "answer": answer, "sources_used": len(rag_chunks)}

    except Exception:
        log.error("Chat error:\n%s", traceback.format_exc())
        raise HTTPException(status_code=500, detail="Failed to generate response.")


@app.get("/api/rag/history")
async def chat_history(token_payload: dict = Depends(verify_clerk_token)):
    """Returns the last 20 chat messages for the current user."""
    user_id = token_payload.get("sub")
    from app.services.chat_service import get_chat_history
    history = await get_chat_history(user_id)
    return {"status": "success", "history": history}


@app.post("/api/rag/reindex-all")
async def reindex_all_pdfs(token_payload: dict = Depends(verify_clerk_token)):
    """
    Re-indexes ALL active PDFs for the current user.
    Called on Copilot page load to ensure all PDFs are indexed even if
    the initial indexing failed (e.g. due to JWT expiry).
    """
    user_id = token_payload.get("sub")
    log.info("=== /api/rag/reindex-all | user=%s ===", user_id)

    pdf_files = await get_active_pdf_files(user_id)
    if not pdf_files:
        return {"status": "success", "message": "No PDFs to index", "indexed": 0}

    from app.services.rag_service import index_pdf as do_index, FAISS_ROOT
    from app.db.mongo import get_db
    from datetime import datetime, timezone
    import os

    db = get_db()
    indexed = 0
    skipped = 0

    for pdf in pdf_files:
        file_id      = pdf["file_id"]
        storage_path = pdf.get("storage_path")

        if not storage_path or not os.path.exists(storage_path):
            log.warning("PDF file not on disk: file_id=%s", file_id)
            continue

        # Check if already indexed
        index_path = os.path.join(FAISS_ROOT, user_id, f"{file_id}.index")
        if os.path.exists(index_path):
            log.info("⏭️  Already indexed, skipping: file_id=%s", file_id)
            skipped += 1
            continue

        try:
            chunk_count = do_index(user_id=user_id, file_id=file_id, pdf_path=storage_path)
            await db.embeddings_meta.update_one(
                {"file_id": file_id},
                {"$set": {
                    "user_id"    : user_id,
                    "file_id"    : file_id,
                    "chunk_count": chunk_count,
                    "indexed_at" : datetime.now(timezone.utc),
                }},
                upsert=True,
            )
            indexed += 1
            log.info("✅ Indexed: %s (%d chunks)", pdf.get("name"), chunk_count)
        except Exception as e:
            log.error("❌ Failed to index %s: %s", pdf.get("name"), e)

    log.info("Reindex complete: %d indexed, %d skipped", indexed, skipped)
    return {"status": "success", "indexed": indexed, "skipped": skipped}
