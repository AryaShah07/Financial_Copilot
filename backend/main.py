"""
FastAPI server for FinSight AI.
Run from backend/ folder:  uvicorn main:app --reload --port 5000
"""
import os
import logging
import tempfile
import traceback
from contextlib import asynccontextmanager

import pandas as pd
from fastapi import FastAPI, File, UploadFile, Depends, HTTPException
from fastapi.middleware.cors import CORSMiddleware

from app.db.mongo import connect_db, close_db
from app.auth.clerk import verify_clerk_token
from app.services.user_service import get_or_create_user
from app.services.file_service import save_file_metadata, deactivate_file, get_all_user_files
from app.services.prediction_service import save_prediction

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


# ── Helpers ───────────────────────────────────────────────────────────────────
def _save_temp(upload: UploadFile) -> str:
    """Saves uploaded file to a temp path so ML models can read it."""
    ext = os.path.splitext(upload.filename)[-1].lower() or ".csv"
    with tempfile.NamedTemporaryFile(delete=False, suffix=ext) as tmp:
        tmp.write(upload.file.read())
        return tmp.name


def _load_df(path: str) -> pd.DataFrame:
    ext = os.path.splitext(path)[-1].lower()
    if ext in (".xlsx", ".xls"):
        return pd.read_excel(path)
    return pd.read_csv(path)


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
        "email": user["email"],
        "plan": user["plan"],
    }


@app.get("/api/files")
async def list_files(token_payload: dict = Depends(verify_clerk_token)):
    """Returns all active files (tabular + pdf) for the current user."""
    user_id = token_payload.get("sub")
    files = await get_all_user_files(user_id)
    return {"status": "success", "files": files}


@app.post("/api/files/register")
async def register_file(
    file: UploadFile = File(...),
    token_payload: dict = Depends(verify_clerk_token),
):
    """
    Registers file metadata in MongoDB without running any model.
    Called by the Documents page immediately on upload.
    Returns file_id so the frontend can track it for later deletion.
    """
    user_id = token_payload.get("sub")
    file_id = await save_file_metadata(
        user_id=user_id,
        filename=file.filename,
        size_bytes=file.size or 0,
    )
    return {"status": "success", "file_id": file_id, "filename": file.filename}


@app.delete("/api/files/{file_id}")
async def remove_file(
    file_id: str,
    token_payload: dict = Depends(verify_clerk_token),
):
    """
    Soft-deletes a file (sets is_active=False).
    Called when user clicks the remove button in the Documents UI.
    """
    user_id = token_payload.get("sub")
    removed = await deactivate_file(user_id=user_id, file_id=file_id)
    if not removed:
        raise HTTPException(status_code=404, detail="File not found or already removed")
    return {"status": "success", "message": f"File {file_id} removed"}


# ── Prediction routes ─────────────────────────────────────────────────────────
@app.post("/api/predict/lstm")
async def predict_lstm(
    file: UploadFile = File(...),
    token_payload: dict = Depends(verify_clerk_token),   # ← auth added
):
    """
    LSTM Cashflow Forecast.
    Flow:
      1. Save file metadata to MongoDB (files collection)
      2. Run LSTM model
      3. Save prediction result to MongoDB (predictions collection)
      4. Return result to frontend
    """
    log.info("=== /api/predict/lstm called ===")
    tmp_path = None
    user_id = token_payload.get("sub")
    try:
        tmp_path = _save_temp(file)
        df = _load_df(tmp_path)
        log.info("File loaded. Shape: %s", df.shape)

        missing = [c for c in LSTM_REQUIRED_COLS if c not in df.columns]
        if missing:
            raise HTTPException(status_code=400, detail=f"Missing columns: {missing}")
        if len(df) < 30:
            raise HTTPException(status_code=400, detail=f"Need at least 30 rows. Got {len(df)}.")

        # Step 1 — save file metadata, get file_id
        file_id = await save_file_metadata(
            user_id=user_id,
            filename=file.filename,
            size_bytes=file.size or 0,
        )

        # Step 2 — run model
        from app.services.lstm_service import run_lstm_forecast
        result = run_lstm_forecast(tmp_path)

        prediction = {
            "mean"    : round(float(result["mean"]), 2),
            "lower_90": round(float(result["lower_90"]), 2),
            "upper_90": round(float(result["upper_90"]), 2),
            "unit"    : "daily_sales (INR)",
            "note"    : "90% confidence interval via Monte-Carlo dropout",
        }

        # Step 3 — save prediction to MongoDB
        await save_prediction(
            user_id=user_id,
            file_id=file_id,
            model="lstm",
            result=prediction,
        )

        return {"status": "success", "file_id": file_id, "prediction": prediction}

    except HTTPException:
        raise
    except ValueError as ve:
        log.error("Validation error: %s", ve)
        raise HTTPException(status_code=422, detail=str(ve))
    except Exception:
        log.error("Unexpected error:\n%s", traceback.format_exc())
        raise HTTPException(status_code=500, detail="Internal server error")
    finally:
        if tmp_path and os.path.exists(tmp_path):
            os.remove(tmp_path)


@app.post("/api/predict/risk")
async def predict_risk(
    file: UploadFile = File(...),
    token_payload: dict = Depends(verify_clerk_token),
):
    """
    XGBoost Risk Analysis.
    Same flow as LSTM: save file → run model → save prediction → return.
    """
    log.info("=== /api/predict/risk called ===")
    tmp_path = None
    user_id = token_payload.get("sub")
    try:
        tmp_path = _save_temp(file)

        file_id = await save_file_metadata(
            user_id=user_id,
            filename=file.filename,
            size_bytes=file.size or 0,
        )

        from app.services.xgb_service import run_xgb_risk
        result = run_xgb_risk(tmp_path)

        await save_prediction(
            user_id=user_id,
            file_id=file_id,
            model="xgb",
            result=result,
        )

        return {"status": "success", "file_id": file_id, **result}

    except HTTPException:
        raise
    except ValueError as ve:
        log.error("Validation error: %s", ve)
        raise HTTPException(status_code=422, detail=str(ve))
    except Exception:
        log.error("Unexpected error:\n%s", traceback.format_exc())
        raise HTTPException(status_code=500, detail="Internal server error")
    finally:
        if tmp_path and os.path.exists(tmp_path):
            os.remove(tmp_path)


@app.post("/api/predict/anomaly")
async def predict_anomaly(
    file: UploadFile = File(...),
    token_payload: dict = Depends(verify_clerk_token),
):
    """
    Isolation Forest Anomaly Detection.
    Same flow as LSTM: save file → run model → save prediction → return.
    """
    log.info("=== /api/predict/anomaly called ===")
    tmp_path = None
    user_id = token_payload.get("sub")
    try:
        tmp_path = _save_temp(file)

        file_id = await save_file_metadata(
            user_id=user_id,
            filename=file.filename,
            size_bytes=file.size or 0,
        )

        from app.services.iso_service import run_iso_anomaly
        result = run_iso_anomaly(tmp_path)

        await save_prediction(
            user_id=user_id,
            file_id=file_id,
            model="isolation_forest",
            result=result,
        )

        return {"status": "success", "file_id": file_id, **result}

    except HTTPException:
        raise
    except ValueError as ve:
        log.error("Validation error: %s", ve)
        raise HTTPException(status_code=422, detail=str(ve))
    except Exception:
        log.error("Unexpected error:\n%s", traceback.format_exc())
        raise HTTPException(status_code=500, detail="Internal server error")
    finally:
        if tmp_path and os.path.exists(tmp_path):
            os.remove(tmp_path)
