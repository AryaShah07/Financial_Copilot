from .data_loader import load_data
from .preprocess import (
    prepare_lstm_data,
    prepare_xgb_data,
    prepare_anomaly_data
)
from .train_lstm import train_lstm
from .train_xgboost import train_xgb
from .train_isolation import train_isolation
from .evaluate import save_metrics

def run():

    print(">>> Starting Financial Intelligence Training...")

    df = load_data()

    # basic dataset overview for diagnostics
    print("\n[run_training] dataset size:", df.shape)
    if "bank_balance_end_of_day" in df.columns:
        print("balance range:", df["bank_balance_end_of_day"].min(),"to",df["bank_balance_end_of_day"].max())
    if "risk_label" in df.columns:
        print("risk_label distribution:")
        print(df["risk_label"].value_counts())
    if "anomaly_flag" in df.columns:
        print("anomaly_flag distribution:")
        print(df["anomaly_flag"].value_counts())

    # ---------------- LSTM ----------------
    X_train_lstm, X_val_lstm, y_train_lstm, y_val_lstm = prepare_lstm_data(df)
    lstm_metrics = train_lstm(X_train_lstm, X_val_lstm, y_train_lstm, y_val_lstm)

    # ---------------- XGBoost ----------------
    X_train_xgb, X_test_xgb, y_train_xgb, y_test_xgb = prepare_xgb_data(df)
    xgb_metrics = train_xgb(X_train_xgb, X_test_xgb, y_train_xgb, y_test_xgb)

    # ---------------- Isolation ----------------
    # returns train/val/test, rule flags, and scalers for tuning
    (
        X_train_iso,
        X_val_iso,
        X_test_iso,
        y_train_iso,
        y_val_iso,
        y_test_iso,
        rule_train_iso,
        rule_val_iso,
        rule_test_iso,
        iso_scalers,
    ) = prepare_anomaly_data(df)
    iso_metrics = train_isolation(
        X_train_iso,
        X_val_iso,
        X_test_iso,
        y_train_iso,
        y_val_iso,
        y_test_iso,
        rule_train_iso,
        rule_val_iso,
        rule_test_iso,
    )

    metrics = {
        "LSTM": lstm_metrics,
        "XGBoost": xgb_metrics,
        "IsolationForest": iso_metrics
    }

    save_metrics(metrics)

    print(">>> All Financial Intelligence Models Trained Successfully!")

if __name__ == "__main__":
    run()