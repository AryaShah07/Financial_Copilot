"""
RAG Service — PDF indexing and question answering.

HOW IT WORKS:
  INDEXING (done once when PDF is uploaded):
    1. Read PDF from disk using pypdf
    2. Split text into overlapping chunks (500 chars, 100 overlap)
    3. Convert each chunk to a vector using sentence-transformers (local, free)
    4. Store all vectors in a FAISS index saved to disk
    5. Save metadata to MongoDB (embeddings_meta collection)

  QUERYING (done on every chat message):
    1. Convert user question to a vector
    2. Search all user's FAISS indexes for the top-k most similar chunks
    3. Return those chunks as context for the LLM

FAISS index location:  backend/faiss_indexes/{user_id}/{file_id}.index
Chunk text location:   backend/faiss_indexes/{user_id}/{file_id}.chunks  (pickle)
"""
import os
import pickle
import logging
import numpy as np

from pypdf import PdfReader
from sentence_transformers import SentenceTransformer

log = logging.getLogger(__name__)

# Directory where FAISS indexes are stored
FAISS_ROOT = os.path.join(
    os.path.dirname(os.path.dirname(os.path.dirname(__file__))),
    "faiss_indexes"
)

# Embedding model — runs locally, no API key needed
# all-MiniLM-L6-v2 is small (80MB), fast, and good for semantic search
_embedder: SentenceTransformer = None


def _get_embedder() -> SentenceTransformer:
    """Lazy-load the embedding model (downloaded once, cached locally)."""
    global _embedder
    if _embedder is None:
        log.info("Loading sentence-transformers model (first time may take ~30s)...")
        _embedder = SentenceTransformer("all-MiniLM-L6-v2")
        log.info("Embedding model loaded.")
    return _embedder


def _user_faiss_dir(user_id: str) -> str:
    path = os.path.join(FAISS_ROOT, user_id)
    os.makedirs(path, exist_ok=True)
    return path


def _extract_text_from_pdf(pdf_path: str) -> str:
    """Extract all text from a PDF file."""
    reader = PdfReader(pdf_path)
    pages = []
    for page in reader.pages:
        text = page.extract_text()
        if text:
            pages.append(text.strip())
    return "\n\n".join(pages)


def _split_into_chunks(text: str, chunk_size: int = 500, overlap: int = 100) -> list[str]:
    """
    Split text into overlapping chunks.
    overlap ensures context isn't lost at chunk boundaries.
    Example: chunk_size=500, overlap=100 means each chunk shares
             100 chars with the previous one.
    """
    chunks = []
    start = 0
    while start < len(text):
        end = start + chunk_size
        chunks.append(text[start:end])
        start += chunk_size - overlap
    return [c.strip() for c in chunks if c.strip()]


def index_pdf(user_id: str, file_id: str, pdf_path: str) -> int:
    """
    Index a PDF file for RAG.
    Returns the number of chunks indexed.
    """
    import faiss

    log.info("━━━ RAG INDEXING START ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━")
    log.info("📄 STEP 1/5 — Reading PDF: %s", pdf_path)

    text = _extract_text_from_pdf(pdf_path)
    if not text.strip():
        raise ValueError("PDF appears to be empty or image-only (no extractable text).")
    log.info("✅ STEP 1/5 — Text extracted: %d characters", len(text))

    log.info("✂️  STEP 2/5 — Splitting text into chunks (size=500, overlap=100)...")
    chunks = _split_into_chunks(text)
    log.info("✅ STEP 2/5 — Created %d chunks", len(chunks))

    log.info("🔢 STEP 3/5 — Generating embeddings with sentence-transformers...")
    embedder = _get_embedder()
    embeddings = embedder.encode(chunks, show_progress_bar=False)
    embeddings = np.array(embeddings, dtype="float32")
    log.info("✅ STEP 3/5 — Embeddings generated: shape=%s", embeddings.shape)

    log.info("🗄️  STEP 4/5 — Building FAISS index (L2 distance, dim=%d)...", embeddings.shape[1])
    dim = embeddings.shape[1]
    index = faiss.IndexFlatL2(dim)
    index.add(embeddings)
    log.info("✅ STEP 4/5 — FAISS index built with %d vectors", index.ntotal)

    faiss_dir   = _user_faiss_dir(user_id)
    index_path  = os.path.join(faiss_dir, f"{file_id}.index")
    chunks_path = os.path.join(faiss_dir, f"{file_id}.chunks")

    log.info("💾 STEP 5/5 — Saving index to disk: %s", index_path)
    faiss.write_index(index, index_path)
    with open(chunks_path, "wb") as f:
        pickle.dump(chunks, f)
    log.info("✅ STEP 5/5 — Index saved successfully")
    log.info("━━━ RAG INDEXING COMPLETE — %d chunks indexed for file_id=%s ━━━", len(chunks), file_id)
    return len(chunks)


def search_all_indexes(user_id: str, file_ids: list[str], question: str, top_k: int = 5) -> list[str]:
    """Search across all user's FAISS indexes for the most relevant chunks."""
    import faiss

    if not file_ids:
        log.info("🔍 RAG SEARCH — No PDF file_ids provided, skipping vector search")
        return []

    log.info("🔍 RAG SEARCH — Searching %d FAISS index(es) for: '%s'", len(file_ids), question[:60])
    embedder   = _get_embedder()
    faiss_dir  = _user_faiss_dir(user_id)
    q_vector   = embedder.encode([question], show_progress_bar=False)
    q_vector   = np.array(q_vector, dtype="float32")

    all_results = []
    found_indexes = 0

    for file_id in file_ids:
        index_path  = os.path.join(faiss_dir, f"{file_id}.index")
        chunks_path = os.path.join(faiss_dir, f"{file_id}.chunks")

        if not os.path.exists(index_path) or not os.path.exists(chunks_path):
            log.warning("⚠️  RAG SEARCH — Index not found for file_id=%s (PDF not indexed yet)", file_id)
            continue

        found_indexes += 1
        index = faiss.read_index(index_path)
        with open(chunks_path, "rb") as f:
            chunks = pickle.load(f)

        distances, indices = index.search(q_vector, min(top_k, len(chunks)))
        matched = [chunks[idx] for idx in indices[0] if idx != -1 and idx < len(chunks)]
        all_results.extend(matched)
        log.info("   ✅ file_id=%s — found %d relevant chunks", file_id, len(matched))

    log.info("🔍 RAG SEARCH COMPLETE — searched %d/%d indexes, total chunks retrieved: %d",
             found_indexes, len(file_ids), len(all_results))
    return all_results
