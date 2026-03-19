"""
Flask API server for MSME Financial Intelligence models.
Run from backend/ folder: python app.py
"""

import os
import logging
import tempfile
import traceback

import pandas as pd
from flask import Flask, request, jsonify
from flask_cors import CORS

# Logging setup
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s  [%(levelname)s]  %(message)s",
    datefmt="%Y-%m-%d %H:%M:%S",
)
log = logging.getLogger(__name__)

app = Flask(__name__)
CORS(app)

LSTM_REQUIRED_COLS = [
    "business_id", "date", "daily_sales", "daily_expense",
    "inventory_purchase", "marketing_spend", "loan_emi",
    "weekend_flag", "festival_flag",
]


def _save_temp(file) -> str:
    """Save uploaded file to a temp path, preserving extension."""
    ext = os.path.splitext(file.filename)[-1].lower() or ".csv"
    with tempfile.NamedTemporaryFile(delete=False, suffix=ext) as tmp:
        file.save(tmp.name)
        return tmp.name


def _load_df(path: str) -> pd.DataFrame:
    """Read CSV or Excel into a DataFrame."""
    ext = os.path.splitext(path)[-1].lower()
    if ext in (".xlsx", ".xls"):
        return pd.read_excel(path)
    return pd.read_csv(path)


# Health check
@app.route("/api/health", methods=["GET"])
def health():
    log.info("Health check called")
    return jsonify({"status": "ok", "message": "API is running"})


# LSTM - daily sales forecast
@app.route("/api/predict/lstm", methods=["POST"])
def predict_lstm_endpoint():
    log.info("=== /api/predict/lstm called ===")

    if "file" not in request.files:
        return jsonify({"status": "error", "message": "No file uploaded. Send as 'file' field."}), 400
    file = request.files["file"]
    if file.filename == "":
        return jsonify({"status": "error", "message": "Empty filename."}), 400

    tmp_path = None
    try:
        tmp_path = _save_temp(file)
        df = _load_df(tmp_path)
        log.info(f"File loaded. Shape: {df.shape}, columns: {list(df.columns)}")

        missing = [c for c in LSTM_REQUIRED_COLS if c not in df.columns]
        if missing:
            return jsonify({"status": "error", "message": f"Missing columns: {missing}"}), 400

        if len(df) < 30:
            return jsonify({"status": "error", "message": f"Need at least 30 rows. Got {len(df)}."}), 400

        log.info("Validation passed. Running LSTM inference...")
        from app.services.lstm_service import run_lstm_forecast
        result = run_lstm_forecast(tmp_path)

        return jsonify({
            "status": "success",
            "prediction": {
                "mean": round(float(result["mean"]), 2),
                "lower_90": round(float(result["lower_90"]), 2),
                "upper_90": round(float(result["upper_90"]), 2),
                "unit": "daily_sales (INR)",
                "note": "90% confidence interval via Monte-Carlo dropout"
            }
        })

    except ValueError as ve:
        log.error(f"Validation error: {ve}")
        return jsonify({"status": "error", "message": str(ve)}), 422
    except Exception:
        log.error(f"Unexpected error:\n{traceback.format_exc()}")
        return jsonify({"status": "error", "message": "Internal server error. Check server logs."}), 500
    finally:
        if tmp_path and os.path.exists(tmp_path):
            os.remove(tmp_path)
            log.info(f"Temp file cleaned up: {tmp_path}")


# XGBoost - monthly risk prediction
@app.route("/api/predict/risk", methods=["POST"])
def predict_risk_endpoint():
    log.info("=== /api/predict/risk called ===")

    if "file" not in request.files:
        return jsonify({"status": "error", "message": "No file uploaded. Send as 'file' field."}), 400
    file = request.files["file"]
    if file.filename == "":
        return jsonify({"status": "error", "message": "Empty filename."}), 400

    tmp_path = None
    try:
        tmp_path = _save_temp(file)
        log.info(f"File saved: {tmp_path}")

        from app.services.xgb_service import run_xgb_risk
        result = run_xgb_risk(tmp_path)

        return jsonify({"status": "success", **result})

    except ValueError as ve:
        log.error(f"Validation error: {ve}")
        return jsonify({"status": "error", "message": str(ve)}), 422
    except Exception:
        log.error(f"Unexpected error:\n{traceback.format_exc()}")
        return jsonify({"status": "error", "message": "Internal server error. Check server logs."}), 500
    finally:
        if tmp_path and os.path.exists(tmp_path):
            os.remove(tmp_path)
            log.info(f"Temp file cleaned up: {tmp_path}")


if __name__ == "__main__":
    log.info("Starting Flask API server on http://localhost:5000")
    app.run(debug=True, host="0.0.0.0", port=5000)
