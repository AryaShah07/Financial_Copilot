from sklearn.ensemble import IsolationForest
from sklearn.covariance import EllipticEnvelope
from sklearn.neighbors import LocalOutlierFactor
import numpy as np
import joblib
import os
from .config import MODEL_SAVE_PATH
from .evaluate import evaluate_classification
from sklearn.metrics import accuracy_score, precision_score, recall_score, f1_score

def train_isolation(X_train, X_val, X_test, y_train, y_val, y_test,
                    rule_train=None, rule_val=None, rule_test=None):
    """
    Train Isolation Forest for DAILY FINANCIAL ANOMALY DETECTION.
    - Input: Daily operational features (n features)
    - Output: Anomaly flag (0 or 1, binary)
    - Uses separate validation set for tuning contamination to avoid leakage
    """
    print("\n" + "="*60)
    print("🎯 Isolation Forest: DAILY ANOMALY DETECTION (Unsupervised)")
    print("="*60)

    print(f"📊 Training data size: {X_train.shape}")
    print(f"📊 Validation data size: {X_val.shape}")
    print(f"📊 Test data size: {X_test.shape}")

    print("\n--- Tuning Contamination Parameter for IsolationForest (using validation set) ---")
    
    true_anomaly_prop_val = np.mean(y_val == 1)
    print(f"Anomaly proportion in validation: {true_anomaly_prop_val:.4f}")

    contamination_values = [0.02, 0.05, 0.10, 0.15, 0.20, true_anomaly_prop_val]
    best_f1 = 0
    best_recall = 0
    best_contamination = 0.05
    best_model = None
    best_preds_val = None

    for cont in contamination_values:
        if cont <= 0 or cont >= 1:
            continue

        model = IsolationForest(contamination=cont, n_estimators=200, random_state=42, n_jobs=-1)
        model.fit(X_train)

        raw_preds_val = model.predict(X_val)
        preds_val = np.array([1 if p == -1 else 0 for p in raw_preds_val])

        f1 = f1_score(y_val, preds_val, zero_division=0)
        recall = recall_score(y_val, preds_val, zero_division=0)
        precision = precision_score(y_val, preds_val, zero_division=0)
        accuracy = accuracy_score(y_val, preds_val)

        print(f"  Contamination {cont:.4f} | Val Acc: {accuracy:.4f} | Prec: {precision:.4f} | Recall: {recall:.4f} | F1: {f1:.4f}")

        if f1 > best_f1 or (f1 == best_f1 and recall > best_recall):
            best_f1 = f1
            best_recall = recall
            best_contamination = cont
            best_model = model
            best_preds_val = preds_val

    print(f"\n✓ Optimal Contamination: {best_contamination:.4f}")
    print(f"✓ Best validation F1 Score: {best_f1:.4f}")

    # evaluate alternative detectors on validation set
    print("\n--- Evaluating LocalOutlierFactor (LOF) ---")
    try:
        lof = LocalOutlierFactor(n_neighbors=20, contamination=best_contamination, novelty=True)
        lof.fit(X_train)
        lof_raw_val = lof.predict(X_val)
        lof_preds_val = np.array([1 if p == -1 else 0 for p in lof_raw_val])
        lof_f1 = f1_score(y_val, lof_preds_val, zero_division=0)
        lof_precision = precision_score(y_val, lof_preds_val, zero_division=0)
        lof_recall = recall_score(y_val, lof_preds_val, zero_division=0)
        lof_accuracy = accuracy_score(y_val, lof_preds_val)
        
        print(f"  LOF | Val Acc: {lof_accuracy:.4f} | Prec: {lof_precision:.4f} | Recall: {lof_recall:.4f} | F1: {lof_f1:.4f}")

        if lof_f1 > best_f1:
            best_model = lof
            best_preds_val = lof_preds_val
            best_f1 = lof_f1
            print("✓ Selected LocalOutlierFactor based on validation")
        else:
            print("✓ Selected IsolationForest based on validation")
    except Exception as e:
        print(f"LOF fitting failed: {e}, keeping IsolationForest")
        print("✓ Selected IsolationForest based on validation")

    # tune threshold on validation set using decision_function (optimize precision)
    best_threshold = None
    try:
        val_scores = best_model.decision_function(X_val)
        thresholds = np.linspace(val_scores.min(), val_scores.max(), 100)
        best_prec = 0
        best_rec = 0
        for thr in thresholds:
            preds_thr = np.where(val_scores < thr, 1, 0)
            prec = precision_score(y_val, preds_thr, zero_division=0)
            rec = recall_score(y_val, preds_thr, zero_division=0)
            # choose highest precision, tie break with recall
            if prec > best_prec or (prec == best_prec and rec > best_rec):
                best_prec, best_rec, best_threshold = prec, rec, thr
        if best_threshold is not None:
            print(f"Threshold tuned to {best_threshold:.4f} (val prec={best_prec:.4f}, rec={best_rec:.4f})")
    except Exception:
        pass

    # now make final predictions on test set using selected model
    raw_preds_test = best_model.predict(X_test)
    best_preds_test = np.array([1 if p == -1 else 0 for p in raw_preds_test])
    # apply threshold if available
    if best_threshold is not None:
        try:
            scores_test = best_model.decision_function(X_test)
            best_preds_test = np.where(scores_test < best_threshold, 1, 0)
        except Exception:
            pass

    # severity scores (distance from decision boundary)
    try:
        scores_test = best_model.decision_function(X_test)
        print(f"Anomaly score statistics (test): mean={np.mean(scores_test):.4f}, std={np.std(scores_test):.4f}")
    except Exception:
        scores_test = None

    # hybrid rule combination if rules provided
    hybrid = False
    if rule_test is not None and rule_val is not None and rule_train is not None:
        # evaluate hybrid on validation
        hybrid_val = best_preds_val & rule_val.values
        hybrid_f1 = f1_score(y_val, hybrid_val, zero_division=0)
        print(f"Hybrid model validation F1: {hybrid_f1:.4f} (base F1 {best_f1:.4f})")
        if hybrid_f1 >= best_f1:
            hybrid = True
            print("Using hybrid rules + model for final predictions")
    if hybrid and rule_test is not None:
        best_preds_test = best_preds_test & rule_test.values

    # Final evaluation with best model on test set
    metrics = evaluate_classification(y_test, best_preds_test, "IsolationForest")

    os.makedirs(MODEL_SAVE_PATH, exist_ok=True)
    # save whichever best model we ended up with
    joblib.dump(best_model, os.path.join(MODEL_SAVE_PATH, "isolation_model.pkl"))
    print("✓ Anomaly detection model saved")
    
    # also save the preprocessing pipeline if available
    try:
        from .preprocess import iso_pipeline, iso_scalers
        if iso_pipeline is not None:
            joblib.dump(iso_pipeline, os.path.join(MODEL_SAVE_PATH, "iso_pipeline.pkl"))
            print("✓ Anomaly detection pipeline saved")
        # save per-business scalers as well
        try:
            joblib.dump(iso_scalers, os.path.join(MODEL_SAVE_PATH, "iso_scalers.pkl"))
            print("✓ Anomaly scaler dictionary saved")
        except Exception as e:
            print(f"Warning: could not save iso_scalers dict: {e}")
    except Exception as e:
        print(f"Warning: Could not save anomaly detection pipeline: {e}")

    return metrics