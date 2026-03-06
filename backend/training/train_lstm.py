import torch
import torch.nn as nn
import torch.optim as optim
import numpy as np
from torch.optim.lr_scheduler import CosineAnnealingLR
from .lstm_model import LSTMModel
from .config import *
from .evaluate import evaluate_regression, plot_training_curve
import os

def train_lstm(X_train, X_val, y_train, y_val):
    """
    Train LSTM for daily sales forecasting.
    - Input: 30-day sequences of [daily_expense, inventory_purchase, marketing_spend, loan_emi, weekend_flag, festival_flag]
    - Output: Next day daily_sales prediction (regression)
    """
    print("\n" + "="*60)
    print("LSTM: DAILY SALES FORECASTING (30-day sequences)")
    print("="*60)

    # Determine device (use GPU if available)
    device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
    print(f"Using device: {device}")

    # Convert to tensors and move to device
    X_train_tensor = torch.tensor(X_train, dtype=torch.float32).to(device)
    y_train_tensor = torch.tensor(y_train, dtype=torch.float32).to(device)

    X_val_tensor = torch.tensor(X_val, dtype=torch.float32).to(device)
    y_val_tensor = torch.tensor(y_val, dtype=torch.float32).to(device)

    print(f"X_train shape: {X_train_tensor.shape}")
    print(f"y_train shape: {y_train_tensor.shape}")

    model = LSTMModel(X_train.shape[2]).to(device)  # n_features from sequences
    criterion = nn.MSELoss()
    optimizer = optim.Adam(model.parameters(), lr=LR, weight_decay=1e-5)
    scheduler = CosineAnnealingLR(optimizer, T_max=EPOCHS, eta_min=1e-6)

    # create data loaders for batching (use config value)
    from torch.utils.data import TensorDataset, DataLoader
    batch_size = BATCH_SIZE
    train_ds = TensorDataset(X_train_tensor, y_train_tensor)
    val_ds = TensorDataset(X_val_tensor, y_val_tensor)
    train_loader = DataLoader(train_ds, batch_size=batch_size, shuffle=True)
    val_loader = DataLoader(val_ds, batch_size=batch_size, shuffle=False)

    best_val_loss = float("inf")
    patience = 7
    trigger = 0

    train_losses = []
    val_losses = []

    for epoch in range(EPOCHS):

        # ---------------- TRAIN ----------------
        model.train()
        epoch_train_loss = 0.0
        for xb, yb in train_loader:
            optimizer.zero_grad()
            preds = model(xb)
            loss = criterion(preds, yb)
            loss.backward()
            optimizer.step()
            epoch_train_loss += loss.item()
        scheduler.step()

        train_loss = epoch_train_loss / len(train_loader)
        train_losses.append(train_loss)

        # ---------------- VALIDATION ----------------
        model.eval()
        epoch_val_loss = 0.0
        with torch.no_grad():
            for xb, yb in val_loader:
                preds = model(xb)
                epoch_val_loss += criterion(preds, yb).item()
        val_loss = epoch_val_loss / len(val_loader)
        val_losses.append(val_loss)
# hello
        # warn if the gap between train and val loss grows beyond threshold
        if len(train_losses) > 0:
            gap = train_loss - val_loss
            if gap > 0.02:
                print(f"⚠️  Train/val loss gap is {gap:.4f}, check for overfitting")

        if (epoch + 1) % 5 == 0:
            print(f"Epoch {epoch+1}/{EPOCHS} | Train Loss: {train_loss:.6f} | Val Loss: {val_loss:.6f}")

        # Early stopping
        if val_loss < best_val_loss:
            best_val_loss = val_loss
            trigger = 0
            os.makedirs(MODEL_SAVE_PATH, exist_ok=True)
            torch.save(model.state_dict(), os.path.join(MODEL_SAVE_PATH, "lstm_cashflow.pt"))
        else:
            trigger += 1

        if trigger >= patience:
            print(f"✓ Early stopping triggered at epoch {epoch+1}")
            break

    # Save training curves
    plot_training_curve(train_losses, "LSTM Train Loss", "lstm_train_loss.png")
    plot_training_curve(val_losses, "LSTM Val Loss", "lstm_val_loss.png")

    # Final evaluation
    model.eval()
    with torch.no_grad():
        final_val_output = model(X_val_tensor)

    # move to cpu for numpy
    final_val_output = final_val_output.cpu()

    # save scalers for inference
    os.makedirs(MODEL_SAVE_PATH, exist_ok=True)
    try:
        from .preprocess import lstm_scaler_X, lstm_scaler_y
        import joblib
        joblib.dump(lstm_scaler_X, os.path.join(MODEL_SAVE_PATH, "lstm_scaler_X.pkl"))
        joblib.dump(lstm_scaler_y, os.path.join(MODEL_SAVE_PATH, "lstm_scaler_y.pkl"))
        print("✓ LSTM scalers saved")
    except Exception as e:
        print(f"Warning: Could not save LSTM scalers: {e}")

    # inverse transform to original scale before reporting
    from .preprocess import lstm_scaler_y
    y_true_real = lstm_scaler_y.inverse_transform(y_val_tensor.cpu().numpy())
    y_pred_real = lstm_scaler_y.inverse_transform(final_val_output.numpy())
    # we used log1p on the target, invert it
    y_true_real = np.expm1(y_true_real)
    y_pred_real = np.expm1(y_pred_real)

    # Also evaluate on train set to detect overfitting
    with torch.no_grad():
        train_output = model(X_train_tensor)
    train_output = train_output.cpu()
    y_train_real = lstm_scaler_y.inverse_transform(y_train_tensor.cpu().numpy())
    y_train_pred_real = lstm_scaler_y.inverse_transform(train_output.numpy())

    print("\n--- LSTM Train vs Val Comparison (Daily Sales Forecast) ---")
    from sklearn.metrics import mean_squared_error, r2_score
    train_r2 = r2_score(y_train_real, y_train_pred_real)
    val_r2 = r2_score(y_true_real, y_pred_real)
    print(f"Train R²: {train_r2:.4f}")
    print(f"Val R²  : {val_r2:.4f}")
    print(f"Overfitting Gap: {abs(train_r2 - val_r2):.4f}")

    metrics = evaluate_regression(
        y_true_real,
        y_pred_real,
        "LSTM"
    )

    return metrics