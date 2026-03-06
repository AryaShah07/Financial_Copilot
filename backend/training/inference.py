import argparse
import os
import joblib
import pandas as pd
import numpy as np

from .config import MODEL_SAVE_PATH


def load_lstm_scalers():
    X_scaler = joblib.load(os.path.join(MODEL_SAVE_PATH, "lstm_scaler_X.pkl"))
    y_scaler = joblib.load(os.path.join(MODEL_SAVE_PATH, "lstm_scaler_y.pkl"))
    return X_scaler, y_scaler


def load_pipeline(name):
    return joblib.load(os.path.join(MODEL_SAVE_PATH, f"{name}_pipeline.pkl"))


def load_iso_scalers():
    return joblib.load(os.path.join(MODEL_SAVE_PATH, "iso_scalers.pkl"))


def predict_lstm(input_csv, seq_length=30, mc_runs=50):
    """Return predicted next-day sales along with uncertainty bounds.
    Uses Monte‑Carlo dropout by keeping model in train mode during prediction.
    """
    from .preprocess import generate_lstm_sequences
    from .lstm_model import LSTMModel
    import torch

    df = pd.read_csv(input_csv)
    # basic sanity checks
    if df['daily_sales'].min() < 0:
        raise ValueError("daily_sales contains negative values; input should be cleaned")
    if df.shape[0] < seq_length:
        raise ValueError("not enough rows for the required sequence length")

    sequences = generate_lstm_sequences(df, seq_length=seq_length)
    if sequences.size == 0:
        raise ValueError("not enough data to build any sequence")
    seq = sequences[-1:]

    X_scaler, y_scaler = load_lstm_scalers()
    seq_scaled = X_scaler.transform(seq.reshape(-1, seq.shape[2])).reshape(seq.shape)
    model = LSTMModel(seq.shape[2])
    model.load_state_dict(torch.load(os.path.join(MODEL_SAVE_PATH, "lstm_cashflow.pt")))
    # MC dropout: keep dropout active
    model.train()

    preds = []
    with torch.no_grad():
        for _ in range(mc_runs):
            out = model(torch.tensor(seq_scaled, dtype=torch.float32)).numpy()
            preds.append(out)
    preds = np.array(preds).reshape(mc_runs, -1)

    # convert back to original scale
    preds_real = []
    for p in preds:
        inv = y_scaler.inverse_transform(p.reshape(-1, 1))
        real = np.expm1(inv)
        preds_real.append(real[0][0])
    preds_real = np.array(preds_real)

    mean = preds_real.mean()
    lower = np.percentile(preds_real, 5)
    upper = np.percentile(preds_real, 95)

    return {
        "mean": mean,
        "lower_90": lower,
        "upper_90": upper,
        "samples": preds_real
    }


def predict_xgb(input_csv):
    from .train_xgboost import train_xgb  # for signature only
    import shap

    df = pd.read_csv(input_csv)
    from .preprocess import prepare_xgb_data
    X_train, X_test, y_train, y_test = prepare_xgb_data(df)

    pipeline = load_pipeline("xgb")
    model = joblib.load(os.path.join(MODEL_SAVE_PATH, "xgboost_risk.pkl"))
    # model may be a calibrated wrapper; handle accordingly for shap
    try:
        explainer = shap.TreeExplainer(model)
    except Exception:
        # fallback to base estimator
        try:
            explainer = shap.TreeExplainer(model.base_estimator)
        except Exception:
            explainer = None
    
    probs = None
    if hasattr(model, "predict_proba"):
        probs = model.predict_proba(X_test)
        if probs.shape[1] == 2:
            prob_pos = probs[:, 1]
        else:
            prob_pos = np.max(probs, axis=1)
    else:
        prob_pos = None

    preds = model.predict(X_test)

    # reconstruct DataFrame for explanation if possible
    try:
        from .preprocess import xgb_feature_names
        X_test_df = pd.DataFrame(X_test, columns=xgb_feature_names)
    except Exception:
        X_test_df = None

    result = {"predictions": preds}
    if prob_pos is not None:
        # categorize risk
        def categorize(p):
            if p > 0.75:
                return "high"
            elif p > 0.5:
                return "medium"
            else:
                return "low"
        categories = [categorize(p) for p in prob_pos]
        result.update({"probabilities": prob_pos, "categories": categories})

    if explainer is not None and X_test_df is not None:
        try:
            shap_vals = explainer.shap_values(X_test_df)
            # return top-3 features for each test example
            top3 = []
            for i in range(X_test_df.shape[0]):
                vals = shap_vals[i]
                idx = np.argsort(np.abs(vals))[-3:][::-1]
                top3.append({"features": X_test_df.columns[idx].tolist(),
                             "shap_values": vals[idx].tolist()})
            result["shap_top3"] = top3
        except Exception:
            pass
    return result


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Run basic inference for models")
    parser.add_argument("--model", choices=["lstm", "xgb", "iso"], required=True)
    parser.add_argument("--input", help="CSV file with the required features", required=True)
    args = parser.parse_args()

    if args.model == "lstm":
        print("Forecasted bank balance:", predict_lstm(args.input))
    elif args.model == "xgb":
        print("Risk predictions:", predict_xgb(args.input))
    else:
        # anomaly detection
        from .preprocess import generate_iso_features
        df = pd.read_csv(args.input)
        X, _ = generate_iso_features(df)
        # load scalers and scale data
        iso_scalers = load_iso_scalers()
        # apply per-business scaling (same logic as training)
        X = pd.DataFrame(X)
        biz_col = X.columns[-1]
        for biz, scaler in iso_scalers.items():
            mask = X[biz_col] == biz
            X.loc[mask, :] = scaler.transform(X.loc[mask, :])
        X_arr = X.values
        model = joblib.load(os.path.join(MODEL_SAVE_PATH, "isolation_model.pkl"))
        # raw prediction (-1 for anomaly, 1 for normal)
        raw_preds = model.predict(X_arr)
        preds = [1 if p == -1 else 0 for p in raw_preds]
        # severity score from decision_function (higher means more normal)
        try:
            scores = model.decision_function(X_arr)
        except Exception:
            scores = None
        # prepare output dataframe for inspection
        out_df = pd.DataFrame({biz_col: X[biz_col], 'anomaly': preds})
        if scores is not None:
            out_df['score'] = scores
        # multi-day confirmation flag per business: require 2+ anomalies in last 5 records
        confirmed = []
        for biz, grp in out_df.groupby(biz_col):
            last5 = grp.tail(5)
            flag = 1 if last5['anomaly'].sum() >= 2 else 0
            confirmed.extend([flag] * len(grp))
        out_df['confirmed'] = confirmed
        print("Anomaly dataframe (with severity and confirmation):")
        print(out_df)
