import { createContext, useContext, useState, useEffect } from "react";

const FileContext = createContext(null);

// ── sessionStorage helpers (for JSON-serializable values) ────────────────────
function ssGet(key) {
  try { return JSON.parse(sessionStorage.getItem(key)); } catch { return null; }
}
function ssSet(key, value) {
  try { sessionStorage.setItem(key, JSON.stringify(value)); } catch {}
}
function ssClear(...keys) {
  keys.forEach((k) => sessionStorage.removeItem(k));
}

// ── IndexedDB helpers (for storing the actual File object across refreshes) ──
const IDB_NAME = "finsight_db";
const IDB_STORE = "uploaded_file";

function openDB() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = (e) => {
      e.target.result.createObjectStore(IDB_STORE);
    };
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
  const [uploadedFile, setUploadedFileState] = useState(null);
  const [fileName, setFileName] = useState(() => ssGet("fileName") || null);
  const [lstmResult, setLstmResultState] = useState(() => ssGet("lstmResult") || null);
  const [lstmChartData, setLstmChartDataState] = useState(() => ssGet("lstmChartData") || []);
  const [xgbResult, setXgbResultState] = useState(() => ssGet("xgbResult") || null);
  const [isoResult, setIsoResultState] = useState(() => ssGet("isoResult") || null);

  // On mount: restore File object from IndexedDB if we have a fileName but no file in memory
  useEffect(() => {
    const storedName = ssGet("fileName");
    if (storedName && !uploadedFile) {
      idbGetFile().then((file) => {
        if (file) {
          setUploadedFileState(file);
        }
      }).catch(() => {});
    }
  }, []);

  const setLstmResult = (val) => { setLstmResultState(val); ssSet("lstmResult", val); };
  const setLstmChartData = (val) => { setLstmChartDataState(val); ssSet("lstmChartData", val); };
  const setXgbResult = (val) => { setXgbResultState(val); ssSet("xgbResult", val); };
  const setIsoResult = (val) => { setIsoResultState(val); ssSet("isoResult", val); };

  const setUploadedFile = (file) => {
    setUploadedFileState(file);
    const name = file ? file.name : null;
    setFileName(name);
    ssSet("fileName", name);

    // Persist or clear the File object in IndexedDB
    if (file) {
      idbSaveFile(file).catch(() => {});
    } else {
      idbClearFile().catch(() => {});
    }

    // Clear all cached results when file changes
    setLstmResultState(null); setLstmChartDataState([]);
    setXgbResultState(null);
    setIsoResultState(null);
    ssClear("lstmResult", "lstmChartData", "xgbResult", "isoResult");
  };

  const removeFile = () => setUploadedFile(null);

  return (
    <FileContext.Provider value={{
      uploadedFile, setUploadedFile, removeFile, fileName,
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
