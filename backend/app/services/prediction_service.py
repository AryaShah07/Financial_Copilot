"""
Prediction Service — saves model results to MongoDB after each prediction.

WHY THIS EXISTS:
  After LSTM / XGBoost / IsolationForest runs, we save the result here.
  This lets the RAG/chat system later answer questions like:
    "What was my risk score last month?" → fetched from MongoDB, not re-run.
  It also gives users a history of all their predictions.

WHAT IT STORES (predictions collection):
  {
    user_id    : clerk_user_id
    file_id    : which file was used
    model      : "lstm" | "xgb" | "isolation_forest"
    result     : the full prediction dict from the model
    created_at : timestamp
  }
"""
import logging
from datetime import datetime, timezone
from app.db.mongo import get_db

log = logging.getLogger(__name__)


async def save_prediction(
    user_id: str,
    file_id: str,
    model: str,
    result: dict,
) -> None:
    """
    Saves a prediction result to MongoDB.
    Called after every successful model run.

    Args:
        user_id : clerk_user_id of the user
        file_id : UUID of the file that was used
        model   : one of "lstm", "xgb", "isolation_forest"
        result  : the full dict returned by the model service
    """
    db = get_db()
    doc = {
        "user_id"   : user_id,
        "file_id"   : file_id,
        "model"     : model,
        "result"    : result,
        "created_at": datetime.now(timezone.utc),
    }
    await db.predictions.insert_one(doc)
    log.info("Prediction saved: model=%s user=%s", model, user_id)


async def get_latest_predictions(user_id: str) -> dict:
    """
    Returns the most recent prediction for each model for a given user.
    Used by the RAG/chat system to give context to the LLM.

    Returns:
        {
          "lstm": { ...latest lstm result... },
          "xgb":  { ...latest xgb result... },
          "isolation_forest": { ...latest iso result... }
        }
    """
    db = get_db()
    result = {}
    for model in ["lstm", "xgb", "isolation_forest"]:
        doc = await db.predictions.find_one(
            {"user_id": user_id, "model": model},
            {"_id": 0, "result": 1, "created_at": 1},
            sort=[("created_at", -1)],
        )
        if doc:
            result[model] = doc
    return result
