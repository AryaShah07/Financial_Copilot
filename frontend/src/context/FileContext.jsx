import { createContext, useContext, useState, useEffect } from "react";

const FileContext = createContext(null);

const TABULAR_EXTS = [".csv", ".xlsx", ".xls"];

// ── sessionStorage helpers ────────────────────────────────────────────────────
function ssGet(key) {
  try { return JSON.parse(sessionStorage.getItem(key)); } catch { return null; }
}
function ssSet(key, value) {
  try { sessionStorage.setItem(key, JSON.stringify(value)); } catch { }
}
function ssClear(...keys) {
  keys.forEach((k) => sessionStorage.removeItem(k));
}
// ── IndexedDB helpers (stores actual File binary — survives refresh) ──────────
const IDB_NAME = "finsight_db";
const IDB_STORE = "uploaded_file";

function openDB() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = (e) => e.target.result.createObjectStore(IDB_STORE);
    req.onsuccess = (e) => resolve(e.target.result);
    req.onerror = (e) => reject(e.target.error);
  });
}
async function idbSaveFile(file) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(IDB_STORE, "readwrite");
    tx.objectStore(IDB_STORE).put(file, "current");
    tx.oncomplete = resolve;
    tx.onerror = (e) => reject(e.target.error);
  });
}
async function idbGetFile() {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(IDB_STORE, "readonly");
    const req = tx.objectStore(IDB_STORE).get("current");
    req.onsuccess = (e) => resolve(e.target.result || null);
    req.onerror = (e) => reject(e.target.error);
  });
}
async function idbClearFile() {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(IDB_STORE, "readwrite");
    tx.objectStore(IDB_STORE).delete("current");
    tx.oncomplete = resolve;
    tx.onerror = (e) => reject(e.target.error);
  });
}

// ─────────────────────────────────────────────────────────────────────────────

export function FileProvider({ children }) {
  // ── Tabular data file (CSV/XLSX) — exactly ONE, used by all 3 ML models ──
  const [uploadedFile, setUploadedFileState] = useState(null);
  const [fileName, setFileName] = useState(() => ssGet("fileName") || null);
  const [fileId, setFileIdState] = useState(() => ssGet("fileId") || null); // MongoDB file_id

  // ── PDF files — multiple allowed, used by RAG ─────────────────────────────
  const [pdfFiles, setPdfFilesState] = useState(() => ssGet("pdfFiles") || []);

  // ── ML model results (cached in sessionStorage) ───────────────────────────
  const [lstmResult, setLstmResultState] = useState(() => ssGet("lstmResult") || null);
  const [lstmChartData, setLstmChartDataState] = useState(() => ssGet("lstmChartData") || []);
  const [xgbResult, setXgbResultState] = useState(() => ssGet("xgbResult") || null);
  const [isoResult, setIsoResultState] = useState(() => ssGet("isoResult") || null);

  // Restore tabular File object from IndexedDB on refresh
  useEffect(() => {
    const storedName = ssGet("fileName");
    if (storedName && !uploadedFile) {
      idbGetFile().then((file) => {
        if (file) setUploadedFileState(file);
      }).catch(() => { });
    }
  }, []);

  // ── Setters for ML results ────────────────────────────────────────────────
  const setLstmResult = (v) => { setLstmResultState(v); ssSet("lstmResult", v); };
  const setLstmChartData = (v) => { setLstmChartDataState(v); ssSet("lstmChartData", v); };
  const setXgbResult = (v) => { setXgbResultState(v); ssSet("xgbResult", v); };
  const setIsoResult = (v) => { setIsoResultState(v); ssSet("isoResult", v); };

  // ── Set the ONE tabular data file ─────────────────────────────────────────
  const setUploadedFile = (file) => {
    const newName = file ? file.name : null;
    const isDifferentFile = newName && newName !== fileName;

    setUploadedFileState(file);
    setFileName(newName);
    ssSet("fileName", newName);

    if (file) idbSaveFile(file).catch(() => { });
    else idbClearFile().catch(() => { });

    // Only clear results when a DIFFERENT file is uploaded — not on same file or removal
    if (isDifferentFile) {
      setFileIdState(null);
      ssSet("fileId", null);
      setLstmResultState(null); setLstmChartDataState([]);
      setXgbResultState(null);
      setIsoResultState(null);
      ssClear("lstmResult", "lstmChartData", "xgbResult", "isoResult");
    }
  };

  // ── Remove the tabular file — keeps model results so user can still view them ──
  const removeFile = () => {
    setUploadedFileState(null);
    setFileName(null);
    ssSet("fileName", null);
    idbClearFile().catch(() => { });
    // Results intentionally kept — cleared only when a new different file is uploaded
  };

  // Called after backend returns file_id for the uploaded tabular file
  const setFileId = (id) => {
    setFileIdState(id);
    ssSet("fileId", id);
  };

  // ── Add PDF files (multiple allowed, no limit) ───────────────────────────
  // Accepts array of { name, size, file_id } to add multiple at once atomically
  const addPdfFiles = (newEntries) => {
    setPdfFilesState((prev) => {
      const existingNames = new Set(prev.map((f) => f.name));
      const toAdd = newEntries.filter((e) => !existingNames.has(e.name));
      if (toAdd.length === 0) return prev;
      const updated = [...prev, ...toAdd];
      ssSet("pdfFiles", updated.map(({ name, size, file_id }) => ({ name, size, file_id })));
      return updated;
    });
  };

  // Keep single-file version for backward compat
  const addPdfFile = (file, mongoFileId = null) => {
    addPdfFiles([{ name: file.name, size: file.size, raw: file, file_id: mongoFileId }]);
  };

  // ── Remove a PDF by name ──────────────────────────────────────────────────
  const removePdfFile = (name) => {
    setPdfFilesState((prev) => {
      const updated = prev.filter((f) => f.name !== name);
      ssSet("pdfFiles", updated.map(({ name, size, file_id }) => ({ name, size, file_id })));
      return updated;
    });
  };

  return (
    <FileContext.Provider value={{
      // Tabular file (for ML models)
      uploadedFile, setUploadedFile, removeFile, fileName,
      fileId, setFileId,
      // PDF files (for RAG)
      pdfFiles, addPdfFile, addPdfFiles, removePdfFile,
      // ML results
      lstmResult, setLstmResult,
      lstmChartData, setLstmChartData,
      xgbResult, setXgbResult,
      isoResult, setIsoResult,
    }}>
      {children}
    </FileContext.Provider>
  );
}

export function useUploadedFile() {
  return useContext(FileContext);
}

export { TABULAR_EXTS };
