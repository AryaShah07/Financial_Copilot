"""
XGBoost Risk Prediction Service — API layer only.
Replicates the exact feature engineering from training/preprocess.py::prepare_xgb_data
without importing or modifying the training pipeline.

What the model predicts:
  - Input  : daily financial data (30+ days, covering at least 1 full month)
  - Output : per-month risk label (0 = low risk, 1 = high risk)
             + risk probability + human-readable category (low/medium/high)
"""

import os
import logging
import numpy as np
import pandas as pd
import joblib

from training.config import MODEL_SAVE_PATH

log = logging.getLogger(__name__)

# ── Thresholds (must match train_xgboost.py) ──────────────────────────────────
HIGH_RISK_THRESHOLD   = 0.75
MEDIUM_RISK_THRESHOLD = 0.50

# ── Exact feature order the pipeline was fitted on ────────────────────────────
# Verified by inspecting xgb_pipeline.pkl transformer columns
NUMERIC_FEATURES = [
    "credit_score", "years_in_business", "city_tier", "gst_registered",
    "loan_amount", "loan_interest_rate", "loan_tenure_months", "monthly_rent",
    "avg_monthly_sales", "avg_monthly_expense", "debt_to_income_ratio",
    "emi_missed_flag_count", "bounce_transaction_count_sum",
    "avg_loan_emi", "avg_gst_payment", "sales_volatility",
]
BIZ_TYPE_COLS = [
    "biz_Clothing", "biz_Electronics", "biz_Grocery",
    "biz_Pharmacy", "biz_Restaurant",
]
ALL_FEATURES = NUMERIC_FEATURES + BIZ_TYPE_COLS  # 21 total

REQUIRED_INPUT_COLS = [
    "business_id", "date", "daily_sales", "daily_expense",
    "inventory_purchase", "loan_emi", "gst_payment_due",
    "emi_missed_flag", "bounce_transaction_count",
    "credit_score", "years_in_business", "city_tier", "gst_registered",
    "loan_amount", "loan_interest_rate", "loan_tenure_months",
    "monthly_rent", "debt_to_income_ratio", "business_type",
]


def _load_file(file_path: str) -> pd.DataFrame:
    ext = os.path.splitext(file_path)[-1].lower()
    if ext in (".xlsx", ".xls"):
        return pd.read_excel(file_path)
    return pd.read_csv(file_path)


def _build_monthly_features(df: pd.DataFrame) -> pd.DataFrame:
    """
    Replicates prepare_xgb_data monthly aggregation exactly.
    Returns a DataFrame with one row per (business_id, year_month)
    with all 21 features the pipeline expects.
    """
    df = df.copy()
    df["date"] = pd.to_datetime(df["date"])
    df = df.sort_values("date").reset_index(drop=True)

    # Clip negatives (same as training)
    df["daily_sales"]   = df["daily_sales"].clip(lower=0)
    df["daily_expense"] = df["daily_expense"].clip(lower=0)

    # city_tier: handle "Tier1", "Tier 1", or already numeric
    df["city_tier"] = (
        df["city_tier"]
        .astype(str)
        .str.replace("Tier", "", regex=False)
        .str.strip()
        .astype(float)
    )

    # gst_registered: "Yes"/"No" → 1/0, or already numeric
    df["gst_registered"] = df["gst_registered"].astype(str).str.strip().map(
        {"Yes": 1, "No": 0, "1": 1, "0": 0, "1.0": 1, "0.0": 0}
    ).fillna(0).astype(int)

    # One-hot encode business_type — must produce same columns as training
    df = pd.get_dummies(df, columns=["business_type"], prefix="biz")

    # Ensure all biz columns exist (user data may not have all types)
    for col in BIZ_TYPE_COLS:
        if col not in df.columns:
            df[col] = 0

    df["year_month"] = df["date"].dt.to_period("M")

    monthly_rows = []
    for (business_id, year_month), group in df.groupby(["business_id", "year_month"]):
        row = {
            "business_id"               : business_id,
            "year_month"                : str(year_month),
            # Static — use first value of month
            "credit_score"              : group["credit_score"].iloc[0],
            "years_in_business"         : group["years_in_business"].iloc[0],
            "city_tier"                 : group["city_tier"].iloc[0],
            "gst_registered"            : group["gst_registered"].iloc[0],
            "loan_amount"               : group["loan_amount"].iloc[0],
            "loan_interest_rate"        : group["loan_interest_rate"].iloc[0],
            "loan_tenure_months"        : group["loan_tenure_months"].iloc[0],
            "monthly_rent"              : group["monthly_rent"].iloc[0],
            # Monthly aggregates — exact same logic as training
            "avg_monthly_sales"         : group["daily_sales"].mean(),
            "avg_monthly_expense"       : group["daily_expense"].mean(),
            "debt_to_income_ratio"      : group["debt_to_income_ratio"].mean(),
            "emi_missed_flag_count"     : group["emi_missed_flag"].sum(),
            "bounce_transaction_count_sum": group["bounce_transaction_count"].sum(),
            "avg_loan_emi"              : group["loan_emi"].mean(),
            "avg_gst_payment"           : group["gst_payment_due"].mean(),
            "sales_volatility"          : group["daily_sales"].std(ddof=1) if len(group) > 1 else 0.0,
        }
        # One-hot biz columns
        for col in BIZ_TYPE_COLS:
            row[col] = int(group[col].iloc[0]) if col in group.columns else 0

        monthly_rows.append(row)

    return pd.DataFrame(monthly_rows)


def _categorize(prob: float) -> str:
    if prob >= HIGH_RISK_THRESHOLD:
        return "high"
    elif prob >= MEDIUM_RISK_THRESHOLD:
        return "medium"
    return "low"


def run_xgb_risk(file_path: str) -> dict:
    """
    Main entry point called by the Flask route.
    Returns per-month risk prediction for each business in the uploaded file.
    """
    log.info(f"[XGBService] Loading file: {file_path}")
    df = _load_file(file_path)
    log.info(f"[XGBService] Raw data shape: {df.shape}")

    # Validate required columns
    missing = [c for c in REQUIRED_INPUT_COLS if c not in df.columns]
    if missing:
        raise ValueError(f"Missing required columns: {missing}")

    # Need at least 1 full month of data
    df["date"] = pd.to_datetime(df["date"])
    months_available = df["date"].dt.to_period("M").nunique()
    if months_available < 1:
        raise ValueError("Need at least 1 month of data.")

    log.info(f"[XGBService] Months available: {months_available}")

    # Build monthly feature matrix
    df_monthly = _build_monthly_features(df)
    log.info(f"[XGBService] Monthly records built: {len(df_monthly)}")

    # Prepare feature matrix in exact column order pipeline expects
    X = df_monthly[ALL_FEATURES].fillna(0)

    # Load pipeline (StandardScaler fitted during training)
    pipeline = joblib.load(os.path.join(MODEL_SAVE_PATH, "xgb_pipeline.pkl"))
    X_scaled = pipeline.transform(X)
    log.info(f"[XGBService] Features scaled. Shape: {X_scaled.shape}")

    # Load model and predict
    model = joblib.load(os.path.join(MODEL_SAVE_PATH, "xgboost_risk.pkl"))
    probs = model.predict_proba(X_scaled)
    risk_probs = probs[:, 1]  # probability of being high risk

    # Build per-month results
    monthly_results = []
    for i, row in df_monthly.iterrows():
        prob = float(risk_probs[i])
        monthly_results.append({
            "business_id"  : row["business_id"],
            "month"        : row["year_month"],
            "risk_probability" : round(prob, 4),
            "risk_category": _categorize(prob),
            "risk_label"   : int(prob >= MEDIUM_RISK_THRESHOLD),
        })

    # Summary across all months
    high_risk_months   = sum(1 for r in monthly_results if r["risk_category"] == "high")
    medium_risk_months = sum(1 for r in monthly_results if r["risk_category"] == "medium")
    low_risk_months    = sum(1 for r in monthly_results if r["risk_category"] == "low")
    avg_risk_prob      = round(float(np.mean(risk_probs)), 4)
    overall_category   = _categorize(avg_risk_prob)

    # ── Build human-readable risk factors from actual data ────────────────────
    total_emi_missed    = int(df["emi_missed_flag"].sum())
    total_bounces       = int(df["bounce_transaction_count"].sum())
    avg_dti             = round(float(df["debt_to_income_ratio"].mean()), 2)
    avg_monthly_sales   = round(float(df["daily_sales"].mean() * 30), 0)
    avg_monthly_expense = round(float(df["daily_expense"].mean() * 30), 0)
    business_type       = str(df["business_type"].iloc[0]) if "business_type" in df.columns else "Unknown"
    credit_score        = int(df["credit_score"].iloc[0]) if "credit_score" in df.columns else 0
    monthly_rent        = round(float(df["monthly_rent"].iloc[0]), 0) if "monthly_rent" in df.columns else 0

    risk_factors = []
    if total_emi_missed > 0:
        risk_factors.append({
            "factor"      : "EMI Missed Payments",
            "value"       : f"{total_emi_missed} missed EMI(s) detected",
            "severity"    : "critical" if total_emi_missed >= 2 else "high",
            "contribution": "High impact on credit risk score",
        })
    if avg_dti > 0.50:
        risk_factors.append({
            "factor"      : "Debt-to-Income Ratio",
            "value"       : f"{round(avg_dti * 100, 1)}% (safe threshold: 50%)",
            "severity"    : "high" if avg_dti > 0.65 else "medium",
            "contribution": "Indicates high financial burden relative to income",
        })
    if total_bounces > 0:
        risk_factors.append({
            "factor"      : "Bounced Transactions",
            "value"       : f"{total_bounces} bounce(s) recorded",
            "severity"    : "medium",
            "contribution": "Signals cash flow irregularities",
        })
    if monthly_rent > 0 and avg_monthly_sales > 0:
        rent_ratio = round(monthly_rent / avg_monthly_sales * 100, 1)
        if rent_ratio > 15:
            risk_factors.append({
                "factor"      : "High Rent Burden",
                "value"       : f"Rent is {rent_ratio}% of avg monthly sales",
                "severity"    : "medium",
                "contribution": "Fixed cost pressure on cashflow",
            })
    if credit_score < 650:
        risk_factors.append({
            "factor"      : "Low Credit Score",
            "value"       : f"Credit score: {credit_score} (recommended: 700+)",
            "severity"    : "high",
            "contribution": "Affects loan eligibility and interest rates",
        })

    result = {
        "summary": {
            "total_months_analyzed" : len(monthly_results),
            "overall_risk_category" : overall_category,
            "avg_risk_probability"  : avg_risk_prob,
            "high_risk_months"      : high_risk_months,
            "medium_risk_months"    : medium_risk_months,
            "low_risk_months"       : low_risk_months,
            # Business context
            "business_type"         : business_type,
            "credit_score"          : credit_score,
            "total_emi_missed"      : total_emi_missed,
            "total_bounces"         : total_bounces,
            "avg_debt_to_income_pct": round(avg_dti * 100, 1),
            "avg_monthly_sales"     : avg_monthly_sales,
            "avg_monthly_expense"   : avg_monthly_expense,
        },
        "risk_factors"    : risk_factors,
        "monthly_breakdown": monthly_results,
    }

    log.info(f"[XGBService] Done. Overall risk: {overall_category} (avg prob: {avg_risk_prob})")
    return result
