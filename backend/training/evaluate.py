import json
import numpy as np
import os
import matplotlib.pyplot as plt
import seaborn as sns
from sklearn.metrics import confusion_matrix

from sklearn.metrics import (
    accuracy_score,
    precision_score,
    recall_score,
    f1_score,
    mean_squared_error,
    mean_absolute_error,
    r2_score
)
from .config import BASE_DIR

METRICS_PATH = os.path.join(BASE_DIR, "models", "metrics")
os.makedirs(METRICS_PATH, exist_ok=True)


def save_metrics(metrics_dict):
    with open(os.path.join(METRICS_PATH, "metrics.json"), "w") as f:
        json.dump(metrics_dict, f, indent=4)

    print("📊 Metrics Saved")


# -------- Classification --------
def evaluate_classification(y_true, y_pred, model_name):
    # determine if problem is binary or multiclass
    labels = np.unique(y_true)
    average = "binary" if len(labels) == 2 else "weighted"

    acc = accuracy_score(y_true, y_pred)
    precision = precision_score(y_true, y_pred, average=average, zero_division=0)
    recall = recall_score(y_true, y_pred, average=average, zero_division=0)
    f1 = f1_score(y_true, y_pred, average=average, zero_division=0)

    print(f"\n{model_name} Metrics ({average}):")
    print(f"Accuracy  : {acc:.4f}")
    print(f"Precision : {precision:.4f}")
    print(f"Recall    : {recall:.4f}")
    print(f"F1 Score  : {f1:.4f}")

    # optionally plot confusion matrix for diagnostics
    try:
        plot_confusion_matrix(y_true, y_pred, model_name, f"{model_name.lower()}_cm.png")
    except Exception:
        pass

    # save a textual classification report for deeper analysis
    try:
        from sklearn.metrics import classification_report
        report = classification_report(y_true, y_pred)
        with open(os.path.join(METRICS_PATH, f"{model_name.lower()}_report.txt"), "w") as f:
            f.write(report)
    except Exception:
        pass

    return {
        "accuracy": acc,
        "precision": precision,
        "recall": recall,
        "f1_score": f1
    }


# -------- Regression --------
def evaluate_regression(y_true, y_pred, model_name):
    mse = mean_squared_error(y_true, y_pred)
    rmse = mse ** 0.5
    mae = mean_absolute_error(y_true, y_pred)
    r2 = r2_score(y_true, y_pred)

    print(f"\n{model_name} Metrics:")
    print(f"MSE  : {mse:.4f}")
    print(f"RMSE : {rmse:.4f}")
    print(f"MAE  : {mae:.4f}")
    print(f"R2   : {r2:.4f}")

    return {
        "mse": mse,
        "rmse": rmse,
        "mae": mae,
        "r2": r2
    }

def plot_confusion_matrix(y_true, y_pred, model_name, filename):
    cm = confusion_matrix(y_true, y_pred)

    plt.figure()
    sns.heatmap(cm, annot=True, fmt="d")
    plt.title(f"{model_name} Confusion Matrix")
    plt.xlabel("Predicted")
    plt.ylabel("Actual")
    plt.savefig(os.path.join(METRICS_PATH, filename))
    plt.close()


# -------- Plot Function --------
def plot_training_curve(values, title, filename):

    os.makedirs("models/metrics", exist_ok=True)

    plt.figure()
    plt.plot(values)
    plt.title(title)
    plt.xlabel("Epoch")
    plt.ylabel("Loss")

    plt.savefig(os.path.join(METRICS_PATH, filename))
    plt.close()