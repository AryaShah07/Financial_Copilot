import torch
import torch.nn as nn

class LSTMModel(nn.Module):
    def __init__(self, input_size):
        super(LSTMModel, self).__init__()

        self.lstm = nn.LSTM(
            input_size=input_size,
            hidden_size=64,
            num_layers=1,
            batch_first=True,
            dropout=0.3  # Built-in LSTM dropout for regularization
        )

        self.dropout = nn.Dropout(0.4)  # Increased dropout for better generalization
        self.fc = nn.Linear(64, 1)

    def forward(self, x):
        out, _ = self.lstm(x)
        out = out[:, -1, :]      # take last timestep
        out = self.dropout(out)
        out = self.fc(out)
        return out   # shape: [batch_size, 1]