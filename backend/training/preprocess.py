import pandas as pd
import numpy as np
from sklearn.preprocessing import StandardScaler, RobustScaler
from sklearn.model_selection import train_test_split
from sklearn.compose import ColumnTransformer
from sklearn.pipeline import Pipeline

# ------------------------------------------------------------------
# global objects (persist scalers and pipelines for later use)
# ------------------------------------------------------------------
lstm_scaler_X = None
lstm_scaler_y = None
xgb_pipeline = None
iso_scaler = None
iso_pipeline = None

# ====================================================================
# 1️⃣ CASHFLOW FORECASTING DATA (LSTM) - Time Series Sequences
# ====================================================================
def prepare_lstm_data(df, seq_length=30):
    """
    Prepare LSTM data for DAILY SALES FORECASTING.
    - Target: log1p(daily_sales) next day
    - Features: time-series variables + rolling stats (shifted to avoid look-ahead)
    - Chronological split PER BUSINESS (no shuffling)
    - First 80% of each business -> train, last 20% -> validation
    """
    # Filter anomalies before processing
    if "anomaly_flag" in df.columns:
        df = df[df["anomaly_flag"] == 0]

    df = df.copy()
    df["date"] = pd.to_datetime(df["date"])
    df = df.sort_values(["business_id", "date"]).reset_index(drop=True)

    # Rolling features with shift to prevent look-ahead bias
    df["sales_7d"] = (
        df.groupby("business_id")["daily_sales"]
        .transform(lambda x: x.rolling(7).mean().shift(1))
    )
    df["sales_30d"] = (
        df.groupby("business_id")["daily_sales"]
        .transform(lambda x: x.rolling(30).mean().shift(1))
    )
    df["sales_growth"] = (
        df.groupby("business_id")["daily_sales"]
        .pct_change()
        .shift(1)
        .fillna(0)
    )

    lstm_features = [
        "daily_sales",
        "daily_expense",
        "inventory_purchase",
        "marketing_spend",
        "loan_emi",
        "weekend_flag",
        "festival_flag",
        "sales_7d",
        "sales_30d",
        "sales_growth",
    ]

    # Chronological split PER BUSINESS (no global shuffle)
    X_train_seq = []
    X_val_seq = []
    y_train_seq = []
    y_val_seq = []

    for biz, group in df.groupby("business_id"):
        grp = group[lstm_features + ["daily_sales"]].dropna()
        if len(grp) < seq_length + 1:
            continue

        values = grp[lstm_features].values
        targets = np.log1p(grp["daily_sales"]).values.reshape(-1, 1)

        # Split chronologically: first 80% -> train, last 20% -> validation
        split_point = int(0.8 * len(grp))

        # Training sequences (from beginning to split_point)
        for i in range(seq_length, split_point):
            X_train_seq.append(values[i - seq_length : i])
            y_train_seq.append(targets[i])

        # Validation sequences (from split_point to end)
        for i in range(split_point, len(grp)):
            if i - seq_length < 0:
                continue
            X_val_seq.append(values[i - seq_length : i])
            y_val_seq.append(targets[i])

    X_train_seq = np.array(X_train_seq)
    X_val_seq = np.array(X_val_seq)
    y_train_seq = np.array(y_train_seq).reshape(-1, 1)
    y_val_seq = np.array(y_val_seq).reshape(-1, 1)

    print(f"[LSTM] Train sequences: {X_train_seq.shape}, Val sequences: {X_val_seq.shape}")

    # Scale AFTER chronological split
    n_features = X_train_seq.shape[2]
    X_train_flat = X_train_seq.reshape(-1, n_features)
    X_val_flat = X_val_seq.reshape(-1, n_features)

    global lstm_scaler_X, lstm_scaler_y
    lstm_scaler_X = StandardScaler()
    lstm_scaler_y = StandardScaler()

    X_train_scaled_flat = lstm_scaler_X.fit_transform(X_train_flat)
    X_val_scaled_flat = lstm_scaler_X.transform(X_val_flat)

    y_train_scaled_flat = lstm_scaler_y.fit_transform(y_train_seq)
    y_val_scaled_flat = lstm_scaler_y.transform(y_val_seq)

    # Reshape back to 3D sequences
    X_train_seq = X_train_scaled_flat.reshape(X_train_seq.shape)
    X_val_seq = X_val_scaled_flat.reshape(X_val_seq.shape)
    y_train_seq = y_train_scaled_flat
    y_val_seq = y_val_scaled_flat

    print(f"[LSTM] Scaling complete. Ready for training.")

    return X_train_seq, X_val_seq, y_train_seq, y_val_seq


def generate_lstm_sequences(df, seq_length=30):
    """Generate sequences for inference using identical feature engineering as training.
    Uses chronological order per business (no shuffling).
    """
    df = df.copy()
    if "anomaly_flag" in df.columns:
        df = df[df["anomaly_flag"] == 0]
    df["date"] = pd.to_datetime(df["date"])
    df = df.sort_values(["business_id", "date"]).reset_index(drop=True)

    # IDENTICAL feature engineering as prepare_lstm_data
    df["sales_7d"] = (
        df.groupby("business_id")["daily_sales"]
        .transform(lambda x: x.rolling(7).mean().shift(1))
    )
    df["sales_30d"] = (
        df.groupby("business_id")["daily_sales"]
        .transform(lambda x: x.rolling(30).mean().shift(1))
    )
    df["sales_growth"] = (
        df.groupby("business_id")["daily_sales"]
        .pct_change()
        .shift(1)
        .fillna(0)
    )

    features = [
        "daily_sales",
        "daily_expense",
        "inventory_purchase",
        "marketing_spend",
        "loan_emi",
        "weekend_flag",
        "festival_flag",
        "sales_7d",
        "sales_30d",
        "sales_growth",
    ]

    X_seq = []
    for biz, group in df.groupby("business_id"):
        grp = group[features + ["daily_sales"]].dropna()
        if len(grp) < seq_length + 1:
            continue
        vals = grp[features].values
        for i in range(len(vals) - seq_length):
            X_seq.append(vals[i : i + seq_length])
    return np.array(X_seq)


# ====================================================================
# 2️⃣ RISK PREDICTION DATA (XGBoost) - Monthly Tabular Classification
# ====================================================================
def prepare_xgb_data(df):
    """
    Prepare XGBoost data for MONTHLY RISK SCORING:
    - Target: risk_label (monthly level, binary: 0 or 1)
    - Features: Static (credit_score, years_in_business, etc) + Monthly aggregates
    - Monthly aggregates: avg_sales, avg_expense, cashflow_ratio, debt_to_income_ratio,
                          emi_missed_flag (count), negative_cashflow_days, 
                          bounce_transaction_count (sum), sales_growth_rate
    - Splits chronologically by month, scales on train only
    Returns: (X_train, X_test, y_train, y_test)
    """
    df = df.copy().sort_values("date").reset_index(drop=True)
    df["date"] = pd.to_datetime(df["date"])
    # simple sanity checks
    if (df["daily_sales"] < 0).any():
        print("⚠️  negative daily_sales detected; clipping to 0")
        df["daily_sales"] = df["daily_sales"].clip(lower=0)
    if (df.get("daily_expense", pd.Series()).min() < 0):
        print("⚠️  negative daily_expense detected; clipping to 0")
        df["daily_expense"] = df["daily_expense"].clip(lower=0)
    
    # Extract year-month for grouping
    df["year_month"] = df["date"].dt.to_period("M")

    # Map risk_label to numeric (handle both numeric and string formats)
    if pd.api.types.is_numeric_dtype(df["risk_label"]):
        df["risk_label_num"] = df["risk_label"].astype(int)
    else:
        df["risk_label_num"] = df["risk_label"].map({"Low": 0, "Medium": 1, "High": 2})

    df = df.dropna(subset=["risk_label_num"])
    df["risk_label_num"] = df["risk_label_num"].astype(int)

    # Clean categorical features
    df["city_tier"] = df["city_tier"].str.replace("Tier", "").astype(float)
    if pd.api.types.is_numeric_dtype(df["gst_registered"]):
        df["gst_registered"] = df["gst_registered"].astype(int)
    else:
        df["gst_registered"] = df["gst_registered"].map({"Yes": 1, "No": 0})

    # One-hot encode business_type
    df = pd.get_dummies(df, columns=["business_type"], prefix="biz")

    # MONTHLY AGGREGATION: Group by business and month
    print("[XGBoost] Aggregating daily data to monthly level...")
    
    monthly_data = []
    for (business_id, year_month), group in df.groupby(["business_id", "year_month"]):
        # CRITICAL: Risk aggregation - if ANY day in month has risk=1, month is risky
        # This preserves the imbalance and avoids collapsing all to negative
        has_risk_in_month = (group["risk_label_num"] == 1).any()
        
        monthly_row = {
            "business_id": business_id,
            "year_month": year_month,
            # Static features (use first value in month)
            "credit_score": group["credit_score"].iloc[0],
            "years_in_business": group["years_in_business"].iloc[0],
            "city_tier": group["city_tier"].iloc[0],
            "gst_registered": group["gst_registered"].iloc[0],
            "loan_amount": group["loan_amount"].iloc[0],
            "loan_interest_rate": group["loan_interest_rate"].iloc[0],
            "loan_tenure_months": group["loan_tenure_months"].iloc[0],
            "monthly_rent": group["monthly_rent"].iloc[0],
            # Monthly aggregates
            "avg_monthly_sales": group["daily_sales"].mean(),
            "avg_monthly_expense": group["daily_expense"].mean(),
            "cashflow_ratio": (group["daily_sales"].sum() / (group["daily_expense"].sum() + 1)),
            "debt_to_income_ratio": group["debt_to_income_ratio"].mean(),
            "emi_missed_flag_count": group["emi_missed_flag"].sum(),  # Count of missed EMIs in month
            "negative_cashflow_days": (group["daily_sales"] - group["daily_expense"] < 0).sum(),
            "bounce_transaction_count_sum": group["bounce_transaction_count"].sum(),
            "avg_loan_emi": group["loan_emi"].mean(),
            "avg_gst_payment": group["gst_payment_due"].mean(),
            # Calculate sales growth rate (month-over-month)
            "sales_volatility": group["daily_sales"].std(),
            # Target: 1 if ANY day in month had risk, else 0
            "risk_label_num": 1 if has_risk_in_month else 0
        }
        
        # Add business_type one-hot columns
        for col in df.columns:
            if col.startswith("biz_"):
                monthly_row[col] = group[col].iloc[0]  # All same within month
        
        monthly_data.append(monthly_row)

    df_monthly = pd.DataFrame(monthly_data)
    print(f"[XGBoost] Created {len(df_monthly)} monthly records from {len(df)} daily records")

    # Select features for XGBoost
    xgb_features = [
        "credit_score",
        "years_in_business",
        "city_tier",
        "gst_registered",
        "loan_amount",
        "loan_interest_rate",
        "loan_tenure_months",
        "monthly_rent",
        "avg_monthly_sales",
        "avg_monthly_expense",
        # removed cashflow_ratio/negative_cashflow_days to avoid direct leakage
        "debt_to_income_ratio",
        "emi_missed_flag_count",
        "bounce_transaction_count_sum",
        "avg_loan_emi",
        "avg_gst_payment",
        "sales_volatility"
    ]
    # expose feature names globally for training/interpretability
    global xgb_feature_names
    xgb_feature_names = xgb_features.copy()

    biz_cols = [c for c in df_monthly.columns if c.startswith("biz_")]
    xgb_features += biz_cols

    X = df_monthly[xgb_features].fillna(0)
    y = df_monthly["risk_label_num"]

    # Debug output
    print(f"[prepare_xgb_data] X.shape={X.shape}, y.shape={y.shape}")
    print(f"[prepare_xgb_data] y.unique={sorted(y.unique().tolist())}")
    print(f"[prepare_xgb_data] nulls in X: {X.isna().sum().sum()}")

    # Split by unique months to avoid mixing
    unique_months = sorted(df_monthly["year_month"].unique())
    split_month = unique_months[int(0.8 * len(unique_months))]

    train_mask = df_monthly["year_month"] < split_month
    test_mask = df_monthly["year_month"] >= split_month

    X_train = X[train_mask].reset_index(drop=True)
    X_test = X[test_mask].reset_index(drop=True)
    y_train = y[train_mask].reset_index(drop=True)
    y_test = y[test_mask].reset_index(drop=True)

    print(f"[prepare_xgb_data] Train: {X_train.shape}, Test: {X_test.shape}")
    print("[prepare_xgb_data] class distribution (train):")
    print(y_train.value_counts(normalize=True))
    print("[prepare_xgb_data] class distribution (test):")
    print(y_test.value_counts(normalize=True))

    # Fit pipeline on train, transform both
    global xgb_pipeline
    numeric_cols = X_train.select_dtypes(include=["float", "int"]).columns.tolist()
    transformer = ColumnTransformer(
        [("scale", StandardScaler(), numeric_cols)],
        remainder="passthrough"
    )
    xgb_pipeline = Pipeline([("transform", transformer)])

    X_train = xgb_pipeline.fit_transform(X_train)
    X_test = xgb_pipeline.transform(X_test)

    # return splits for xgb
    return X_train, X_test, y_train, y_test


# ====================================================================
# 3️⃣ ANOMALY DETECTION DATA (Isolation Forest) - Daily Anomaly Detection
# ====================================================================


def generate_iso_features(df):
    """Produce raw anomaly features from a dataframe without splitting or scaling.
    Used during inference so that the same feature engineering is applied.
    Returns DataFrame of features and optionally the numeric target if present.
    """
    df = df.copy().sort_values("date").reset_index(drop=True)
    df["date"] = pd.to_datetime(df["date"])

    # create numeric anomaly flag if available
    if "anomaly_flag" in df.columns:
        if pd.api.types.is_numeric_dtype(df["anomaly_flag"]):
            df["anomaly_num"] = df["anomaly_flag"].astype(int)
        else:
            df["anomaly_num"] = df["anomaly_flag"].map({"Yes": 1, "No": 0})
        df["anomaly_num"] = df["anomaly_num"].astype(int)

    df["net_cashflow"] = (
        df["daily_sales"]
        - df["daily_expense"]
        - df["loan_emi"]
        - df["gst_payment_due"]
    )
    df["cashflow_ratio"] = df["daily_sales"] / (df["daily_expense"] + 1)
    df["biz_enc"] = df["business_id"].astype("category").cat.codes
    df["sales_dev"] = df["daily_sales"] - df.groupby("business_id")["daily_sales"].transform(lambda x: x.rolling(7, min_periods=1).mean())
    df["expense_dev"] = df["daily_expense"] - df.groupby("business_id")["daily_expense"].transform(lambda x: x.rolling(7, min_periods=1).mean())

    iso_features = [
        "daily_sales",
        "daily_expense",
        "inventory_purchase",
        "marketing_spend",
        "loan_emi",
        "bank_balance_end_of_day",
        "cashflow_ratio",
        "sales_dev",
        "expense_dev",
        "biz_enc"
    ]

    X = df[iso_features].fillna(0)
    if "anomaly_num" in df.columns:
        return X, df["anomaly_num"]
    return X, None

def prepare_anomaly_data(df):
    """
    Prepare anomaly detection data for DAILY FINANCIAL ANOMALIES:
    - Target: anomaly_flag (0 or 1, daily level)
    - Features: Daily operational features only
      [daily_sales, daily_expense, inventory_purchase, marketing_spend, 
       loan_emi, bank_balance_end_of_day, cashflow_ratio]
    - Split chronologically, scales on train only
    Returns: (X_train, X_test, y_train, y_test)
    """
    df = df.copy().sort_values("date").reset_index(drop=True)
    df["date"] = pd.to_datetime(df["date"])

    # Map anomaly_flag to numeric (handle both numeric and string formats)
    if pd.api.types.is_numeric_dtype(df["anomaly_flag"]):
        df["anomaly_num"] = df["anomaly_flag"].astype(int)
    else:
        df["anomaly_num"] = df["anomaly_flag"].map({"Yes": 1, "No": 0})

    df = df.dropna(subset=["anomaly_num"])
    df["anomaly_num"] = df["anomaly_num"].astype(int)

    # Calculate net cashflow for anomaly detection
    df["net_cashflow"] = (
        df["daily_sales"]
        - df["daily_expense"]
        - df["loan_emi"]
        - df["gst_payment_due"]
    )

    # Calculate cashflow_ratio
    df["cashflow_ratio"] = df["daily_sales"] / (df["daily_expense"] + 1)

    # business encoding to help model differentiate streams
    df["biz_enc"] = df["business_id"].astype("category").cat.codes

    # deviation features (difference from 7-day rolling mean per business)
    df["sales_dev"] = df["daily_sales"] - df.groupby("business_id")["daily_sales"].transform(lambda x: x.rolling(7, min_periods=1).mean())
    df["expense_dev"] = df["daily_expense"] - df.groupby("business_id")["daily_expense"].transform(lambda x: x.rolling(7, min_periods=1).mean())

    # EXPERT FEATURE SET: Only pure daily operational metrics with deviations
    iso_features = [
        "daily_sales",
        "daily_expense",
        "inventory_purchase",
        "marketing_spend",
        "loan_emi",
        "bank_balance_end_of_day",
        "cashflow_ratio",
        "sales_dev",
        "expense_dev",
        "biz_enc"
    ]

    X = df[iso_features].fillna(0)
    y = df["anomaly_num"]

    # rule-based anomaly criteria (for hybrid detection)
    # 1. sales drop >30% from previous day
    # 2. expense spike >50% from previous day
    # 3. emi missed flag
    df["sales_pct_change"] = df.groupby("business_id")["daily_sales"].pct_change().fillna(0)
    df["expense_pct_change"] = df.groupby("business_id")["daily_expense"].pct_change().fillna(0)
    df["rule_anomaly"] = (
        (df["sales_pct_change"] < -0.3)
        | (df["expense_pct_change"] > 0.5)
        | (df.get("emi_missed_flag", 0) == 1)
    )
    rule_flags = df["rule_anomaly"].astype(int)

    # Debug output
    print(f"[prepare_anomaly_data] X.shape={X.shape}, y.shape={y.shape}")
    print(f"[prepare_anomaly_data] y.unique={sorted(y.unique().tolist())}")
    print(f"[prepare_anomaly_data] nulls in X: {X.isna().sum().sum()}")

    # Debug output
    print(f"[prepare_anomaly_data] X.shape={X.shape}, y.shape={y.shape}")
    print(f"[prepare_anomaly_data] y.unique={sorted(y.unique().tolist())}")
    print(f"[prepare_anomaly_data] nulls in X: {X.isna().sum().sum()}")


    # Chronological split: train/val/test
    split_idx = int(0.8 * len(X))
    X_train_full = X.iloc[:split_idx].reset_index(drop=True)
    y_train_full = y.iloc[:split_idx].reset_index(drop=True)
    rule_train_full = rule_flags.iloc[:split_idx].reset_index(drop=True)
    X_test = X.iloc[split_idx:].reset_index(drop=True)
    y_test = y.iloc[split_idx:].reset_index(drop=True)
    rule_test = rule_flags.iloc[split_idx:].reset_index(drop=True)

    # further split train into train/val (80/20 of training portion)
    split2 = int(0.8 * len(X_train_full))
    X_train = X_train_full.iloc[:split2].reset_index(drop=True)
    y_train = y_train_full.iloc[:split2].reset_index(drop=True)
    rule_train = rule_train_full.iloc[:split2].reset_index(drop=True)
    X_val = X_train_full.iloc[split2:].reset_index(drop=True)
    y_val = y_train_full.iloc[split2:].reset_index(drop=True)
    rule_val = rule_train_full.iloc[split2:].reset_index(drop=True)

    print(f"[prepare_anomaly_data] Train: {X_train.shape}, Val: {X_val.shape}, Test: {X_test.shape}")
    print("[prepare_anomaly_data] distribution train:")
    print(y_train.value_counts(normalize=True))
    print("[prepare_anomaly_data] distribution val:")
    print(y_val.value_counts(normalize=True))
    print("[prepare_anomaly_data] distribution test:")
    print(y_test.value_counts(normalize=True))

    # Fit scaler on train, transform both
    global iso_scaler, iso_pipeline, iso_scalers
    # perform per-business scaling to normalize within each entity
    X_train = pd.DataFrame(X_train)
    X_val = pd.DataFrame(X_val)
    X_test = pd.DataFrame(X_test)

    # add biz_enc column to know grouping (it should be last column)
    biz_col = X_train.columns[-1]
    iso_scalers = {}
    feature_cols = [c for c in X_train.columns if c != biz_col]
    for biz in X_train[biz_col].unique():
        mask = X_train[biz_col] == biz
        scaler = RobustScaler()
        X_train.loc[mask, feature_cols] = scaler.fit_transform(X_train.loc[mask, feature_cols])
        iso_scalers[biz] = scaler
    # apply to val/test sets
    for biz, scaler in iso_scalers.items():
        mask = X_val[biz_col] == biz
        X_val.loc[mask, feature_cols] = scaler.transform(X_val.loc[mask, feature_cols])
        mask = X_test[biz_col] == biz
        X_test.loc[mask, feature_cols] = scaler.transform(X_test.loc[mask, feature_cols])

    # drop biz_enc before returning since it's not truly numeric feature
    X_train = X_train[feature_cols].values
    X_val = X_val[feature_cols].values
    X_test = X_test[feature_cols].values

    # save iso_scalers dict as global for later serialization
    iso_pipeline = None

    # also return rule-based flags for hybrid detection
    return X_train, X_val, X_test, y_train, y_val, y_test, rule_train, rule_val, rule_test, iso_scalers
