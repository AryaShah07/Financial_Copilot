# Financial Copilot

This repository contains training and inference code for a financial intelligence system with three models:

* **LSTM** for daily sales/cashflow forecasting
* **XGBoost** for monthly risk prediction
* **Isolation Forest** for daily anomaly detection

## Recent Improvements (Production-grade Safety)

* **Uncertainty estimates** for LSTM via Monte Carlo dropout. `predict_lstm` now returns mean, 5th/95th percentile ranges and raw samples.
* **Overfitting monitoring** in LSTM training with train/validation gap warnings.
* **Input sanity checks** added before forecasting and risk preprocessing.
* **Probability calibration** for XGBoost using Platt scaling; calibration curves and error metrics are saved.
* **Risk thresholds** defined (`high`/`medium`/`low`) and category counts logged.
* **SHAP explanations** generated during training and returned in inference (top‑3 drivers per instance).
* **Severity scores** for anomaly model and multi‑day confirmation logic in inference.
* **Drift utilities** in `training/monitoring.py` for rolling error computation and simple drift checks.
* Added necessary dependencies (e.g. `shap`) to `requirements.txt`.

## How to Run

```bash
# create & activate virtual environment
python -m venv .venv
.\.venv\Scripts\Activate.ps1   # Windows PowerShell

# install requirements
pip install -r requirements.txt

# train all models
dotnet?  # not used
python -m backend.training.run_training

# perform inference
python -m backend.training.inference --model lstm --input data/example.csv
```

For more details on using the models, see the relevant functions in `backend/training`.
