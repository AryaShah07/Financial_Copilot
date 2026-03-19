"""
LSTM inference service — API layer only.
Handles file reading, inference-safe feature engineering, and model prediction.
Does NOT touch training/preprocess.py or training/inference.py.
"""

import os
import logging
import numpy as np
import pandas as pd
import joblib
import torch

from training.lstm_model import LSTMModel
from training.config import MODEL_SAVE_PATH, SEQ_LENGTH

log = logging.getLogger(__name__)

REQUIRED_INPUT_COLS = [
    "business_id", "date", "daily_sales", "daily_expense",
    "inventory_purchase", "marketing_spend", "loan_emi",
    "weekend_flag", "festival_flag",
]


def _load_file(file_path: str) -> pd.DataFrame:
    """Read CSV or Excel — no changes to training pipeline needed."""
    ext = os.path.splitext(file_path)[-1].lower()
    if ext in (".xlsx", ".xls"):
        return pd.read_excel(file_path)
    return pd.read_csv(file_path)


def _build_sequences(df: pd.DataFrame, seq_length: int) -> np.ndarray:
    """
    Inference-safe sequence builder.
    Mirrors the feature engineering in training/preprocess.py::generate_lstm_sequences
    but uses min_periods=1 on rolling windows so small files (60+ rows) work fine.

    WHY min_periods=1 here but not in training:
    - Training uses large datasets (1000s of rows per business) — NaN rows from
      rolling(30) are a tiny fraction and dropna() is safe.
    - Inference gets small user files (30-100 rows) — rolling(30).shift(1) would
      make the first 30 rows NaN, leaving nothing after dropna().
    - min_periods=1 fills early rows with partial-window averages instead of NaN.
    - The model still sees the same 10 features in the same order — no mismatch.
    """
    df = df.copy()
    df["date"] = pd.to_datetime(df["date"])
    df = df.sort_values(["business_id", "date"]).reset_index(drop=True)

    # Rolling features — inference-safe version
    df["sales_7d"] = (
        df.groupby("business_id")["daily_sales"]
        .transform(lambda x: x.rolling(7, min_periods=1).mean().shift(1).fillna(0))
    )
    df["sales_30d"] = (
        df.groupby("business_id")["daily_sales"]
        .transform(lambda x: x.rolling(30, min_periods=1).mean().shift(1).fillna(0))
    )
    df["sales_growth"] = (
        df.groupby("business_id")["daily_sales"]
        .pct_change().shift(1).fillna(0)
    )

    X_seq = []
    for _, group in df.groupby("business_id"):
        # Replicate training behavior exactly:
        # training did grp[lstm_features + ["daily_sales"]].dropna()
        # then values = grp[lstm_features].values
        # Since daily_sales is in lstm_features AND the dropna list,
        # pandas selected 11 columns (daily_sales appears twice).
        # We must do the same here so the scaler input matches.
        base_features = [
            "daily_sales", "daily_expense", "inventory_purchase",
            "marketing_spend", "loan_emi", "weekend_flag", "festival_flag",
            "sales_7d", "sales_30d", "sales_growth",
        ]
        grp = group[base_features + ["daily_sales"]].fillna(0)  # 11 cols, matches training scaler
        grp = grp[base_features]  # select same way training did — still 11 cols due to duplicate
        if len(grp) < seq_length + 1:
            log.warning(f"Business has only {len(grp)} rows, need {seq_length + 1}. Skipping.")
            continue
        vals = grp.values  # shape: (n_rows, 11)
        for i in range(len(vals) - seq_length):
            X_seq.append(vals[i: i + seq_length])

    return np.array(X_seq)


def run_lstm_forecast(file_path: str, mc_runs: int = 50) -> dict:
    """
    Main entry point called by the Flask route.
    Returns next-day sales forecast with 90% confidence interval.
    """
    log.info(f"[LSTMService] Loading file: {file_path}")
    df = _load_file(file_path)

    # Validate required columns
    missing = [c for c in REQUIRED_INPUT_COLS if c not in df.columns]
    if missing:
        raise ValueError(f"Missing required columns: {missing}")

    if len(df) < SEQ_LENGTH:
        raise ValueError(f"Need at least {SEQ_LENGTH} rows. Got {len(df)}.")

    log.info(f"[LSTMService] Data shape: {df.shape}")

    # Build sequences
    sequences = _build_sequences(df, seq_length=SEQ_LENGTH)
    if sequences.size == 0:
        raise ValueError(
            f"Could not build sequences. Each business needs at least {SEQ_LENGTH + 1} rows."
        )

    # Use the last sequence (most recent window) for prediction
    seq = sequences[-1:]
    log.info(f"[LSTMService] Sequence shape: {seq.shape}")

    # Load scalers (fitted during training — never retrained here)
    X_scaler = joblib.load(os.path.join(MODEL_SAVE_PATH, "lstm_scaler_X.pkl"))
    y_scaler = joblib.load(os.path.join(MODEL_SAVE_PATH, "lstm_scaler_y.pkl"))

    # Scale input using training scaler
    seq_scaled = X_scaler.transform(seq.reshape(-1, seq.shape[2])).reshape(seq.shape)

    # Load model
    model = LSTMModel(input_size=seq.shape[2])
    model.load_state_dict(
        torch.load(os.path.join(MODEL_SAVE_PATH, "lstm_cashflow.pt"), map_location="cpu")
    )
    # Keep in train() mode to activate dropout → Monte-Carlo uncertainty estimation
    model.train()

    # MC Dropout: run forward pass mc_runs times to get prediction distribution
    log.info(f"[LSTMService] Running {mc_runs} MC dropout passes...")
    raw_preds = []
    with torch.no_grad():
        x_tensor = torch.tensor(seq_scaled, dtype=torch.float32)
        for _ in range(mc_runs):
            out = model(x_tensor).numpy()
            raw_preds.append(out)

    raw_preds = np.array(raw_preds).reshape(mc_runs, -1)

    # Inverse transform: scaler → expm1 (undo log1p from training)
    preds_real = []
    for p in raw_preds:
        inv = y_scaler.inverse_transform(p.reshape(-1, 1))
        preds_real.append(float(np.expm1(inv)[0][0]))
    preds_real = np.array(preds_real)

    result = {
        "mean": round(float(preds_real.mean()), 2),
        "lower_90": round(float(np.percentile(preds_real, 5)), 2),
        "upper_90": round(float(np.percentile(preds_real, 95)), 2),
    }
    log.info(f"[LSTMService] Forecast: {result}")
    return result
