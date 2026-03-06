import numpy as np


def rolling_error_monitor(y_true, y_pred, window=100):
    """Compute rolling MAE over a sliding window. Returns array of same length."""
    y_true = np.array(y_true)
    y_pred = np.array(y_pred)
    if len(y_true) != len(y_pred):
        raise ValueError("y_true and y_pred must have same length")
    errors = np.abs(y_true - y_pred)
    if len(errors) < window:
        return np.array([])
    return np.convolve(errors, np.ones(window) / window, mode='valid')


def detect_drift(rolling_errors, threshold):
    """Simple drift detector: returns True if latest rolling error exceeds threshold."""
    if len(rolling_errors) == 0:
        return False
    return rolling_errors[-1] > threshold
