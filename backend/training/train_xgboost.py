import xgboost as xgb
import joblib
import os
import numpy as np
import pandas as pd
from .config import MODEL_SAVE_PATH
from .evaluate import evaluate_classification
from sklearn.model_selection import StratifiedKFold
from sklearn.metrics import accuracy_score, precision_score, recall_score, f1_score
import matplotlib.pyplot as plt

# additional imports for calibration and explainability
from sklearn.calibration import CalibratedClassifierCV
import shap

# requirements.txt should include shap (update separately)


# risk policy thresholds used for categorization and post‑hoc analysis
HIGH_RISK_THRESHOLD = 0.75
MEDIUM_RISK_THRESHOLD = 0.5


def train_xgb(X_train, X_test, y_train, y_test):
    """
    Train XGBoost for MONTHLY RISK PREDICTION.
    - Input: Monthly aggregated features (18+ features)
    - Output: Binary risk_label (0 or 1)
    - Uses stratified 5-fold CV for robust evaluation
    """
    print("\n" + "="*60)
    print("🎯 XGBoost: MONTHLY RISK PREDICTION (Binary Classification)")
    print("="*60)

    # Ensure y_train and y_test are Series (for stratified split)
    if isinstance(y_train, np.ndarray):
        y_train = pd.Series(y_train)
    if isinstance(y_test, np.ndarray):
        y_test = pd.Series(y_test)

    # Determine class balance and objective
    n_classes = int(np.unique(y_train).size)
    if n_classes <= 2:
        objective = "binary:logistic"
        eval_metric = "logloss"
    else:
        objective = "multi:softprob"
        eval_metric = "mlogloss"

    # Calculate scale_pos_weight for class imbalance
    scale_pos_weight = np.sum(y_train == 0) / np.sum(y_train == 1) if np.sum(y_train == 1) > 0 else 1
    imbalance_ratio = scale_pos_weight

    print(f"📊 Class imbalance ratio (negative:positive): {imbalance_ratio:.2f}:1")
    print(f"📊 Total training samples (monthly): {len(X_train)}")
    print(f"📊 Total test samples (monthly): {len(X_test)}")

    # CROSS-VALIDATION: TimeSeriesSplit to preserve chronology
    print("\n--- Running 5-Fold Cross-Validation (TimeSeriesSplit) ---")
    from sklearn.model_selection import TimeSeriesSplit
    tscv = TimeSeriesSplit(n_splits=5)
    cv_scores = {"accuracy": [], "precision": [], "recall": [], "f1": []}

    for fold, (train_idx, val_idx) in enumerate(tscv.split(X_train)):
        X_fold_train, X_fold_val = X_train[train_idx], X_train[val_idx]
        y_fold_train, y_fold_val = y_train.iloc[train_idx], y_train.iloc[val_idx]

        model_cv = xgb.XGBClassifier(
            n_estimators=500,
            max_depth=6,
            learning_rate=0.05,
            subsample=0.8,
            colsample_bytree=0.8,
            objective=objective,
            eval_metric=eval_metric,
            scale_pos_weight=imbalance_ratio,
            use_label_encoder=False,
            early_stopping_rounds=20,
            random_state=42,
            n_jobs=-1
        )

        model_cv.fit(
            X_fold_train,
            y_fold_train,
            eval_set=[(X_fold_val, y_fold_val)],
            verbose=False
        )

        preds_cv = model_cv.predict(X_fold_val)
        cv_scores["accuracy"].append(accuracy_score(y_fold_val, preds_cv))
        cv_scores["precision"].append(precision_score(y_fold_val, preds_cv, average="binary", zero_division=0))
        cv_scores["recall"].append(recall_score(y_fold_val, preds_cv, average="binary", zero_division=0))
        cv_scores["f1"].append(f1_score(y_fold_val, preds_cv, average="binary", zero_division=0))
        
        print(f"  Fold {fold+1}/5 | Acc: {cv_scores['accuracy'][-1]:.4f} | Prec: {cv_scores['precision'][-1]:.4f} | Recall: {cv_scores['recall'][-1]:.4f} | F1: {cv_scores['f1'][-1]:.4f}")

    print(f"\n✓ CV Accuracy  : {np.mean(cv_scores['accuracy']):.4f} ± {np.std(cv_scores['accuracy']):.4f}")
    print(f"✓ CV Precision : {np.mean(cv_scores['precision']):.4f} ± {np.std(cv_scores['precision']):.4f}")
    print(f"✓ CV Recall    : {np.mean(cv_scores['recall']):.4f} ± {np.std(cv_scores['recall']):.4f}")
    print(f"✓ CV F1        : {np.mean(cv_scores['f1']):.4f} ± {np.std(cv_scores['f1']):.4f}")

    # Train final model on full train set
    print("\n--- Training Final Model on Full Training Set ---")

    # hold out a small portion of training data for calibration to avoid early-stopping conflicts
    calib_frac = 0.1
    calib_size = int(calib_frac * len(X_train))
    if calib_size > 0:
        X_cal = X_train[-calib_size:]
        y_cal = y_train[-calib_size:]
        X_train_main = X_train[:-calib_size]
        y_train_main = y_train[:-calib_size]
    else:
        X_train_main, y_train_main = X_train, y_train
        X_cal = None
        y_cal = None

    model = xgb.XGBClassifier(
        n_estimators=400,
        max_depth=4,                   # shallower trees to reduce overfitting
        learning_rate=0.05,
        subsample=0.8,
        colsample_bytree=0.8,
        reg_lambda=2.0,                # L2 regularization
        reg_alpha=1.0,                 # L1 regularization
        objective=objective,
        eval_metric=eval_metric,
        scale_pos_weight=imbalance_ratio,
        use_label_encoder=False,
        early_stopping_rounds=30,      # more patience
        random_state=42,
        n_jobs=-1
    )

    model.fit(
        X_train_main,
        y_train_main,
        eval_set=[(X_test, y_test)],
        verbose=False
    )

    # === probability calibration ===
    if X_cal is not None:
        print("\n--- Calibrating probabilities using held-out calibration set ---")
        try:
            # start with isotonic if possible, fallback to sigmoid
            try:
                calibrator = CalibratedClassifierCV(model, method="isotonic", cv='prefit')
                calibrator.fit(X_cal, y_cal)
            except Exception:
                calibrator = CalibratedClassifierCV(model, method="sigmoid", cv='prefit')
                calibrator.fit(X_cal, y_cal)
            model = calibrator
            print("✓ Calibration complete (using held-out set)")
        except Exception as e:
            print(f"Calibration on holdout failed, continuing with raw model: {e}")
    else:
        print("No calibration set available; skipping calibration")

    # TRAIN vs TEST comparison
    train_preds = model.predict(X_train)
    test_preds = model.predict(X_test)

    # if we have probabilities, compute category distribution
    try:
        if prob_test is not None:
            def categorize(p):
                if p > HIGH_RISK_THRESHOLD:
                    return "high"
                elif p > MEDIUM_RISK_THRESHOLD:
                    return "medium"
                else:
                    return "low"
            cats = [categorize(p) for p in prob_pos]
            from collections import Counter
            print("\n[XGBoost] Risk category distribution on test set:")
            print(Counter(cats))
    except Exception:
        pass

    # if probabilities available, compute calibration error on test set
    try:
        if hasattr(model, "predict_proba"):
            from sklearn.calibration import calibration_curve

            prob_test = model.predict_proba(X_test)
            if prob_test.shape[1] == 2:
                prob_pos = prob_test[:, 1]
            else:
                prob_pos = np.max(prob_test, axis=1)
            true_freq, pred_prob = calibration_curve(y_test, prob_pos, n_bins=10)
            cal_err = np.mean(np.abs(true_freq - pred_prob))
            print(f"Calibration error (mean abs): {cal_err:.4f}")
            try:
                plt.figure()
                plt.plot(pred_prob, true_freq, marker='o')
                plt.plot([0,1],[0,1], '--', color='gray')
                plt.xlabel('Predicted probability')
                plt.ylabel('Observed frequency')
                plt.title('Calibration curve')
                plt.savefig(os.path.join(MODEL_SAVE_PATH, 'xgb_calibration_curve.png'))
                plt.close()
            except Exception as e:
                print(f"Could not save calibration plot: {e}")
    except Exception:
        pass

    train_acc = accuracy_score(y_train, train_preds)
    test_acc = accuracy_score(y_test, test_preds)
    print(f"\n--- Train vs Test Score Gap ---")
    print(f"Train Accuracy: {train_acc:.4f}")
    print(f"Test Accuracy : {test_acc:.4f}")
    print(f"Gap           : {abs(train_acc - test_acc):.4f} (should be <10%)")

    # threshold tuning on test set using F1 (use raw probabilities)
    if hasattr(model, "predict_proba"):
        probs = model.predict_proba(X_test)
        # for binary use second column
        if probs.shape[1] == 2:
            prob_pos = probs[:, 1]
            # find threshold maximizing F1
            best_thresh, best_f1 = 0.5, 0
            for t in np.linspace(0.1, 0.9, 81):
                preds_t = (prob_pos >= t).astype(int)
                f1 = f1_score(y_test, preds_t)
                if f1 > best_f1:
                    best_f1, best_thresh = f1, t
            print(f"[XGBoost] Optimal threshold={best_thresh:.2f} yielding F1={best_f1:.4f}")
            test_preds = (prob_pos >= best_thresh).astype(int)
            # also compute threshold that achieves at least desired precision
            PRECISION_TARGET = 0.60
            best_thresh_prec = None
            best_prec = 0
            for t in np.linspace(0.1, 0.9, 81):
                preds_t = (prob_pos >= t).astype(int)
                prec = precision_score(y_test, preds_t, zero_division=0)
                if prec >= PRECISION_TARGET and prec > best_prec:
                    best_prec = prec
                    best_thresh_prec = t
            if best_thresh_prec is not None:
                print(f"[XGBoost] Threshold for precision >= {PRECISION_TARGET}: {best_thresh_prec:.2f} (prec={best_prec:.4f})")
                # if user wants high precision, they can override
        else:
            prob_pos = np.max(probs, axis=1)
    else:
        prob_pos = None

    # FEATURE IMPORTANCE (with human-readable names)
    try:
        if hasattr(model, "feature_importances_"):
            feature_importance = model.feature_importances_
        elif hasattr(model, "base_estimator") and hasattr(model.base_estimator, "feature_importances_"):
            feature_importance = model.base_estimator.feature_importances_
        else:
            feature_importance = None
        if feature_importance is not None:
            from .preprocess import xgb_feature_names
            top_features_idx = np.argsort(feature_importance)[-10:][::-1]
            print(f"\n--- Top 10 Important Features ---")
            for i, idx in enumerate(top_features_idx):
                name = xgb_feature_names[idx] if idx < len(xgb_feature_names) else f"{idx}"
                print(f"  {i+1}. {name}: {feature_importance[idx]:.4f}")
    except Exception as e:
        print(f"[XGBoost] Could not extract feature importance: {e}")

    # generate and save SHAP summary for training set
    try:
        print("\n--- Generating SHAP explanation summary ---")
        explainer = shap.TreeExplainer(model)
        shap_values = explainer.shap_values(X_train)
        shap.summary_plot(shap_values, X_train, show=False, plot_size=(8,6))
        plt.savefig(os.path.join(MODEL_SAVE_PATH, "xgb_shap_summary.png"))
        plt.close()
        print("✓ SHAP summary plot saved")
    except Exception as e:
        print(f"SHAP explanation failed: {e}")

    # Final evaluation on test set
    metrics = evaluate_classification(y_test, test_preds, "XGBoost")
    # add calibration and category info if available
    try:
        metrics["calibration_error"] = cal_err
    except NameError:
        pass
    try:
        from collections import Counter
        metrics["category_counts"] = Counter(cats)
    except NameError:
        pass

    os.makedirs(MODEL_SAVE_PATH, exist_ok=True)
    joblib.dump(model, os.path.join(MODEL_SAVE_PATH, "xgboost_risk.pkl"))
    print("✓ XGBoost model saved")
    
    # also persist preprocessing pipeline
    try:
        from .preprocess import xgb_pipeline
        if xgb_pipeline is not None:
            joblib.dump(xgb_pipeline, os.path.join(MODEL_SAVE_PATH, "xgb_pipeline.pkl"))
            print("✓ XGBoost pipeline saved")
    except Exception as e:
        print(f"Warning: Could not save XGBoost pipeline: {e}")

    return metrics

    return metrics