import pandas as pd
from .config import DATA_PATH

def load_data():
    """
    Load and lightly clean the dataset.
    - Remove completely empty rows, but preserve rows with selective missing values.
    - Individual prepare_* functions will handle their specific features.
    """
    df = pd.read_csv(DATA_PATH)

    # Keep all rows; individual prepare_* functions will handle nulls in their features
    # This avoids removing rows that are valid for some models but not others
    df = df.sort_values(by="date")

    return df