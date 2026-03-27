"""
Isolation Forest Anomaly Detection Service - API layer only.

What the model does:
  - Input  : daily financial data (30+ days per business)
  - Output : per-row anomaly flag (0=normal, 1=anomaly) + severity score
             + summary of anomalous days

Key design decisions:
  - Scalers in training are keyed by integer biz_enc from the training dataset.
    User files have different business_ids, so we use a fallback scaler
    (averaged center/scale across all 100 training business scalers).
  - decision_function score: lower = more anomalous (negative = anomaly territory)
  - We do NOT touch training/preprocess.py or training/inference.py.
"""

import os
import logging
import numpy as np
import pandas as pd
import joblib

from training.config import MODEL_SAVE_PATH

log = logging.getLogger(__name__)

# Exact 9 features the model was trained on (biz_enc is dropped before scaling)
ISO_FEATURES = [
    "daily_sales",
    "daily_expense",
    "inventory_purchase",
    "marketing_spend",
    "loan_emi",
    "bank_balance_end_of_day",
    "cashflow_ratio",
    "sales_dev",
    "expense_dev",
]

REQUIRED_INPUT_COLS = [
    "business_id", "date", "daily_sales", "daily_expense",
    "inventory_purchase", "marketing_spend", "loan_emi",
    "bank_balance_end_of_day", "gst_payment_due",
]


def _load_file(file_path: str) -> pd.DataFrame:
    ext = os.path.splitext(file_path)[-1].lower()
    if ext in (".xlsx", ".xls"):
        return pd.read_excel(file_path)
    return pd.read_csv(file_path)


def _engineer_features(df: pd.DataFrame) -> pd.DataFrame:
    """
    Replicates prepare_anomaly_data feature engineering exactly.
    cashflow_ratio, sales_dev, expense_dev are computed here.
    biz_enc is computed but used only for scaler lookup, not as a model feature.
    """
    df = df.copy()
    df["date"] = pd.to_datetime(df["date"])
    df = df.sort_values(["business_id", "date"]).reset_index(drop=True)

    # Derived features - exact same logic as training
    df["cashflow_ratio"] = df["daily_sales"] / (df["daily_expense"] + 1)

    df["sales_dev"] = (
        df["daily_sales"]
        - df.groupby("business_id")["daily_sales"]
        .transform(lambda x: x.rolling(7, min_periods=1).mean())
    )
    df["expense_dev"] = (
        df["daily_expense"]
        - df.groupby("business_id")["daily_expense"]
        .transform(lambda x: x.rolling(7, min_periods=1).mean())
    )

    # biz_enc: integer code per business (used for scaler lookup only)
    df["biz_enc"] = df["business_id"].astype("category").cat.codes

    return df


def _scale_features(df: pd.DataFrame, iso_scalers: dict, fallback_scaler) -> np.ndarray:
    """
    Apply per-business RobustScaler.
    - If business biz_enc matches a training scaler key, use that scaler.
    - Otherwise use the fallback (averaged) scaler for unseen businesses.

    This is the professional way to handle distribution shift for new businesses.
    """
    X = df[ISO_FEATURES].fillna(0).astype(float).copy()
    X_scaled = X.copy()

    for biz_id in df["business_id"].unique():
        mask = df["business_id"] == biz_id
        biz_enc = int(df.loc[mask, "biz_enc"].iloc[0])

        # Try to find matching scaler by biz_enc
        # Convert keys to int for comparison (they are np.int8 in saved file)
        scaler_keys = {int(k): v for k, v in iso_scalers.items()}

        if biz_enc in scaler_keys:
            scaler = scaler_keys[biz_enc]
            log.info(f"[ISOService] Business '{biz_id}' matched training scaler (enc={biz_enc})")
        else:
            scaler = fallback_scaler
            log.info(f"[ISOService] Business '{biz_id}' is unseen — using fallback scaler")

        X_scaled.loc[mask, ISO_FEATURES] = scaler.transform(X.loc[mask, ISO_FEATURES])

    return X_scaled[ISO_FEATURES].values


def run_iso_anomaly(file_path: str) -> dict:
    """
    Main entry point called by the Flask route.
    Returns per-day anomaly detection results + summary.
    """
    log.info(f"[ISOService] Loading file: {file_path}")
    df = _load_file(file_path)
    log.info(f"[ISOService] Raw data shape: {df.shape}")

    # Validate required columns
    missing = [c for c in REQUIRED_INPUT_COLS if c not in df.columns]
    if missing:
        raise ValueError(f"Missing required columns: {missing}")

    if len(df) < 7:
        raise ValueError(f"Need at least 7 rows for rolling features. Got {len(df)}.")

    # Feature engineering
    df = _engineer_features(df)
    log.info(f"[ISOService] Features engineered. Shape: {df.shape}")

    # Load model and scalers
    model = joblib.load(os.path.join(MODEL_SAVE_PATH, "isolation_model.pkl"))
    iso_scalers = joblib.load(os.path.join(MODEL_SAVE_PATH, "iso_scalers.pkl"))
    fallback_scaler = joblib.load(os.path.join(MODEL_SAVE_PATH, "iso_scaler_fallback.pkl"))

    # Scale features
    X_scaled = _scale_features(df, iso_scalers, fallback_scaler)
    log.info(f"[ISOService] Scaling complete. X shape: {X_scaled.shape}")

    # Predict: IsolationForest returns -1 (anomaly) or 1 (normal)
    raw_preds = model.predict(X_scaled)
    anomaly_flags = np.where(raw_preds == -1, 1, 0)

    # Anomaly severity score: lower (more negative) = more anomalous
    scores = model.decision_function(X_scaled)

    # Build per-day results
    daily_results = []
    for i, (_, row) in enumerate(df.iterrows()):
        daily_results.append({
            "date"          : str(row["date"].date()),
            "business_id"   : str(row["business_id"]),
            "anomaly"       : int(anomaly_flags[i]),
            "severity_score": round(float(scores[i]), 4),
            "daily_sales"   : round(float(row["daily_sales"]), 2),
            "daily_expense" : round(float(row["daily_expense"]), 2),
            "cashflow_ratio": round(float(row["cashflow_ratio"]), 4),
        })

    # Summary
    total_days     = len(daily_results)
    anomaly_days   = int(anomaly_flags.sum())
    normal_days    = total_days - anomaly_days
    anomaly_rate   = round(float(anomaly_days / total_days * 100), 2)

    # Top 5 most anomalous days (lowest score = most anomalous)
    top_anomalies = sorted(daily_results, key=lambda x: x["severity_score"])[:5]

    result = {
        "summary": {
            "total_days_analyzed": total_days,
            "anomaly_days"       : anomaly_days,
            "normal_days"        : normal_days,
            "anomaly_rate_pct"   : anomaly_rate,
            "overall_status"     : "anomalies_detected" if anomaly_days > 0 else "normal",
        },
        "top_anomalies"  : top_anomalies,
        "daily_breakdown": daily_results,
    }

    log.info(f"[ISOService] Done. {anomaly_days}/{total_days} anomaly days ({anomaly_rate}%)")
    return result
