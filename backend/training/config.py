import os

BASE_DIR = os.path.dirname(os.path.dirname(__file__))

DATA_PATH = os.path.join(BASE_DIR, "data", "msme_financial_intelligence_2022_2024.csv")
MODEL_SAVE_PATH = os.path.join(BASE_DIR, "models", "saved")

SEQ_LENGTH = 30   # for LSTM (30-day sequences for daily sales forecasting)
BATCH_SIZE = 32
EPOCHS = 30
LR = 0.001