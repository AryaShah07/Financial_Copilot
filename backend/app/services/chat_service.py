"""
Chat Service — AI Copilot using Groq LLM + RAG context + prediction history.

HOW IT WORKS:
  1. Fetch relevant PDF chunks from FAISS (RAG context)
  2. Fetch user's latest predictions from MongoDB (risk score, anomalies, cashflow)
  3. Build a prompt combining all context + user question
  4. Send to Groq LLM (llama3-8b-8192 — fast and free)
  5. Save question + answer to MongoDB chat_history
  6. Return answer

The LLM is instructed to answer ONLY from the provided context (grounded answers).
"""
import os
import logging
from datetime import datetime, timezone

from groq import Groq
from app.db.mongo import get_db

log = logging.getLogger(__name__)

GROQ_API_KEY = os.getenv("GROQ_API_KEY")
GROQ_MODEL   = "llama-3.3-70b-versatile"   # current active Groq model

_groq_client: Groq = None


def _get_groq() -> Groq:
    global _groq_client
    if _groq_client is None:
        _groq_client = Groq(api_key=GROQ_API_KEY)
    return _groq_client


def _build_prediction_context(predictions: dict) -> str:
    """
    Converts MongoDB prediction results into readable text for the LLM prompt.
    """
    parts = []

    lstm = predictions.get("lstm")
    if lstm:
        r = lstm.get("result", {})
        parts.append(
            f"Cashflow Forecast: Tomorrow's predicted sales = ₹{r.get('mean', 'N/A')}, "
            f"90% confidence range: ₹{r.get('lower_90', 'N/A')} – ₹{r.get('upper_90', 'N/A')}"
        )

    xgb = predictions.get("xgb")
    if xgb:
        s = xgb.get("result", {}).get("summary", {})
        parts.append(
            f"Risk Analysis: Overall risk = {s.get('overall_risk_category', 'N/A').upper()}, "
            f"avg probability = {round(s.get('avg_risk_probability', 0) * 100, 1)}%, "
            f"high-risk months = {s.get('high_risk_months', 0)}, "
            f"EMI missed = {s.get('total_emi_missed', 0)} times, "
            f"debt-to-income = {s.get('avg_debt_to_income_pct', 'N/A')}%, "
            f"business type = {s.get('business_type', 'N/A')}"
        )

    iso = predictions.get("isolation_forest")
    if iso:
        s = iso.get("result", {}).get("summary", {})
        parts.append(
            f"Anomaly Detection: {s.get('anomaly_days', 0)} anomalous days out of "
            f"{s.get('total_days_analyzed', 0)} total days "
            f"({s.get('anomaly_rate_pct', 0)}% anomaly rate), "
            f"sales crashes = {s.get('sales_crashes', 0)}, "
            f"expense spikes = {s.get('expense_spikes', 0)}, "
            f"EMI misses on anomaly days = {s.get('emi_misses_on_anomaly_days', 0)}"
        )

    return "\n".join(parts) if parts else "No prediction data available yet."


async def ask_copilot(
    user_id: str,
    question: str,
    rag_chunks: list[str],
    predictions: dict,
) -> str:
    """Main entry point — generates an AI answer using RAG context + predictions."""

    log.info("━━━ AI COPILOT PIPELINE START ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━")
    log.info("❓ Question: %s", question)

    # Step 1: Build prediction context
    log.info("📊 STEP 1/5 — Loading prediction data from MongoDB...")
    pred_context = _build_prediction_context(predictions)
    has_preds = bool(predictions)
    log.info("✅ STEP 1/5 — Predictions loaded: lstm=%s, xgb=%s, iso=%s",
             "✓" if predictions.get("lstm") else "✗",
             "✓" if predictions.get("xgb") else "✗",
             "✓" if predictions.get("isolation_forest") else "✗")

    # Step 2: Build document context
    log.info("📄 STEP 2/5 — Loading PDF context from FAISS (%d chunks retrieved)...", len(rag_chunks))
    doc_context = "\n\n---\n\n".join(rag_chunks) if rag_chunks else "No documents uploaded yet."
    log.info("✅ STEP 2/5 — Document context ready (%d chars)", len(doc_context))

    # Step 3: Build prompt
    log.info("🔧 STEP 3/5 — Building LLM prompt (predictions + document chunks + question)...")
    system_prompt = """You are FinSight AI, a financial copilot for small business owners in India.
You help users understand their financial health, risk factors, cashflow, and anomalies.

RULES:
- Answer ONLY based on the provided context (documents + prediction data).
- If the answer is not in the context, say "I don't have enough data to answer that."
- Be concise, clear, and use simple language suitable for small business owners.
- Use Indian currency format (₹) when mentioning amounts.
- Do not make up numbers or predictions not present in the context.
"""
    user_message = f"""Here is the context about this business:

=== FINANCIAL PREDICTIONS ===
{pred_context}

=== UPLOADED DOCUMENTS (relevant sections) ===
{doc_context}

=== QUESTION ===
{question}

Please answer the question based only on the above context."""

    log.info("✅ STEP 3/5 — Prompt built (%d chars total)", len(user_message))

    # Step 4: Send to LLM
    log.info("🤖 STEP 4/5 — Sending to Groq LLM (model=%s)...", GROQ_MODEL)
    try:
        client = _get_groq()
        response = client.chat.completions.create(
            model=GROQ_MODEL,
            messages=[
                {"role": "system", "content": system_prompt},
                {"role": "user",   "content": user_message},
            ],
            temperature=0.3,
            max_tokens=1024,
        )
        answer = response.choices[0].message.content.strip()
        log.info("✅ STEP 4/5 — LLM response received (%d chars)", len(answer))
    except Exception as e:
        log.error("❌ STEP 4/5 — Groq API error: %s", e)
        answer = "Sorry, I couldn't generate a response right now. Please try again."

    # Step 5: Save to MongoDB
    log.info("💾 STEP 5/5 — Saving Q&A to MongoDB chat_history...")
    await _save_chat(user_id, question, answer)
    log.info("✅ STEP 5/5 — Chat saved to MongoDB")
    log.info("━━━ AI COPILOT PIPELINE COMPLETE ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━")
    return answer


async def _save_chat(user_id: str, question: str, answer: str) -> None:
    """Saves a Q&A pair to MongoDB chat_history."""
    db = get_db()
    await db.chat_history.insert_one({
        "user_id"  : user_id,
        "question" : question,
        "answer"   : answer,
        "timestamp": datetime.now(timezone.utc),
    })


async def get_chat_history(user_id: str, limit: int = 20) -> list:
    """Returns the last N chat messages for a user, newest first."""
    db = get_db()
    cursor = db.chat_history.find(
        {"user_id": user_id},
        {"_id": 0, "question": 1, "answer": 1, "timestamp": 1},
    ).sort("timestamp", -1).limit(limit)
    return await cursor.to_list(length=limit)
