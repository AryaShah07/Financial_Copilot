import { useState, useRef, useEffect } from "react";
import { Upload, File, X, FileText, CheckCircle, AlertCircle, Info } from "lucide-react";
import { useUploadedFile, TABULAR_EXTS } from "../context/FileContext";
import { useApi } from "../lib/api";

const PDF_EXT = ".pdf";
const ALL_ACCEPTED = [...TABULAR_EXTS, PDF_EXT];
const API = "http://localhost:5000";

function formatSize(bytes) {
  if (!bytes || bytes === 0) return "—";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function getFileColor(name) {
  const ext = "." + name.split(".").pop().toLowerCase();
  const colors = {
    ".csv": "text-green-600 bg-green-50",
    ".xlsx": "text-emerald-600 bg-emerald-50",
    ".xls": "text-emerald-600 bg-emerald-50",
    ".pdf": "text-red-600 bg-red-50",
  };
  return colors[ext] || "text-blue-600 bg-blue-50";
}

export function Documents() {
  const [dragActive, setDragActive] = useState(false);
  const [error, setError] = useState(null);
  const inputRef = useRef(null);
  const { authFetch } = useApi();

  const {
    uploadedFile, setUploadedFile, removeFile, fileName, fileId, setFileId,
    pdfFiles, addPdfFiles, removePdfFile,
  } = useUploadedFile();

  const tabularEntry = fileName
    ? { name: fileName, size: uploadedFile?.size || 0, file_id: fileId }
    : null;

  const validateFile = (file) => {
    const ext = "." + file.name.split(".").pop().toLowerCase();
    if (!ALL_ACCEPTED.includes(ext))
      return `"${file.name}" is not supported. Use CSV, XLSX, XLS, or PDF.`;
    if (file.size > 50 * 1024 * 1024)
      return `"${file.name}" exceeds the 50MB limit.`;
    return null;
  };

  // Register file metadata with backend and get back a file_id
  const registerWithBackend = async (file) => {
    try {
      const formData = new FormData();
      formData.append("file", file);
      const res = await authFetch(`${API}/api/files/register`, {
        method: "POST",
        body: formData,
      });
      if (res.ok) {
        const data = await res.json();
        return data.file_id || null;
      }
    } catch {
      // Backend unavailable — continue without file_id
    }
    return null;
  };

  // Index a PDF for RAG (called after PDF is registered)
  const indexPdfForRag = async (mongoFileId) => {
    try {
      const formData = new FormData();
      formData.append("file_id", mongoFileId);
      await authFetch(`${API}/api/rag/index`, { method: "POST", body: formData });
      console.log("PDF indexed for RAG:", mongoFileId);
    } catch {
      // Non-critical — RAG indexing can be retried later
    }
  };

  const addFiles = async (newFiles) => {
    setError(null);

    const tabularFiles = [];
    const pdfFileList  = [];

    // Separate and validate
    for (const file of newFiles) {
      const err = validateFile(file);
      if (err) { setError(err); continue; }
      const ext = "." + file.name.split(".").pop().toLowerCase();
      if (TABULAR_EXTS.includes(ext)) tabularFiles.push(file);
      else if (ext === PDF_EXT)       pdfFileList.push(file);
    }

    // Handle tabular file (max 1)
    for (const file of tabularFiles) {
      if (fileName && fileName !== file.name) {
        setError(`Only one data file is allowed. Remove "${fileName}" first.`);
        continue;
      }
      setUploadedFile(file);
      const mongoFileId = await registerWithBackend(file);
      if (mongoFileId) setFileId(mongoFileId);
    }

    // Handle PDFs — register all in parallel, then add to state atomically
    if (pdfFileList.length > 0) {
      const existingNames = new Set(pdfFiles.map((f) => f.name));
      const newPdfs = pdfFileList.filter((f) => !existingNames.has(f.name));

      if (newPdfs.length > 0) {
        // Register all new PDFs with backend in parallel
        const registered = await Promise.all(
          newPdfs.map(async (file) => {
            const mongoFileId = await registerWithBackend(file);
            return { name: file.name, size: file.size, raw: file, file_id: mongoFileId };
          })
        );

        // Add all to state in one atomic update
        addPdfFiles(registered);

        // Index all for RAG in parallel (non-blocking)
        registered.forEach(({ file_id }) => {
          if (file_id) indexPdfForRag(file_id);
        });
      }
    }
  };

  const handleRemoveTabular = async () => {
    // Soft-delete in MongoDB if we have a file_id
    if (fileId) {
      try {
        await authFetch(`${API}/api/files/${fileId}`, { method: "DELETE" });
      } catch { /* ignore if backend down */ }
    }
    removeFile();
  };

  const handleRemovePdf = async (name) => {
    const pdf = pdfFiles.find((f) => f.name === name);
    if (pdf?.file_id) {
      try {
        await authFetch(`${API}/api/files/${pdf.file_id}`, { method: "DELETE" });
      } catch { /* ignore if backend down */ }
    }
    removePdfFile(name);
  };

  const handleDrag = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(e.type === "dragenter" || e.type === "dragover");
  };
  const handleDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    addFiles(Array.from(e.dataTransfer.files));
  };
  const handleInputChange = (e) => {
    addFiles(Array.from(e.target.files));
    e.target.value = "";
  };

  const hasAnyFile = tabularEntry || pdfFiles.length > 0;

  return (
    <div className="space-y-6 p-8 bg-gray-50 min-h-screen">
      {/* Header */}
      <div className="bg-gradient-to-br from-[#1E3A8A] via-[#1E3A8A] to-[#14B8A6] rounded-2xl p-8 text-white">
        <div className="flex items-center gap-4">
          <div className="w-14 h-14 bg-white/20 backdrop-blur-sm rounded-xl flex items-center justify-center">
            <FileText className="w-7 h-7 text-white" />
          </div>
          <div>
            <h1 className="text-3xl font-bold">Upload Your Data</h1>
            <p className="text-blue-100 mt-1">
              1 data file (CSV/Excel) for AI models · Multiple PDFs for document Q&A
            </p>
          </div>
        </div>
      </div>

      {/* Drop Zone */}
      <div
        className={`bg-white rounded-xl shadow-sm border-2 border-dashed transition-colors cursor-pointer ${dragActive ? "border-[#14B8A6] bg-teal-50" : "border-gray-200 hover:border-[#14B8A6]"
          }`}
        onDragEnter={handleDrag}
        onDragLeave={handleDrag}
        onDragOver={handleDrag}
        onDrop={handleDrop}
        onClick={() => inputRef.current?.click()}
      >
        <div className="flex flex-col items-center text-center p-10">
          <div className="w-16 h-16 bg-gray-100 rounded-xl flex items-center justify-center mb-4">
            <Upload className="w-8 h-8 text-gray-400" />
          </div>
          <h3 className="font-semibold text-gray-900 mb-2">
            Drop files here or click to upload
          </h3>
          <p className="text-sm text-gray-500 mb-1">
            Supported: <span className="font-medium text-gray-700">CSV, XLSX, XLS, PDF</span>
          </p>
          <p className="text-xs text-gray-400">Max 50MB per file</p>
        </div>
        <input
          ref={inputRef}
          type="file"
          multiple
          accept=".csv,.xlsx,.xls,.pdf"
          className="hidden"
          onChange={handleInputChange}
        />
      </div>

      {/* Error */}
      {error && (
        <div className="flex items-center gap-3 p-4 bg-red-50 border border-red-200 rounded-xl text-red-700 text-sm">
          <AlertCircle className="w-5 h-5 flex-shrink-0" />
          {error}
          <button onClick={() => setError(null)} className="ml-auto">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* ── Tabular Data File (exactly 1) ── */}
      <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
        <div className="px-6 py-4 border-b border-gray-100 flex items-center gap-2">
          <CheckCircle className={`w-5 h-5 ${tabularEntry ? "text-green-500" : "text-gray-300"}`} />
          <h3 className="font-semibold text-gray-900">Data File — AI Models</h3>
          <span className="ml-2 text-xs text-gray-400">(CSV / XLSX / XLS · max 1 file)</span>
          <span className="ml-auto text-xs text-gray-400">
            Used by Cashflow · Risk Analysis · Anomaly Detection
          </span>
        </div>

        {tabularEntry ? (
          <div className="px-6 py-4 flex items-center gap-4">
            <div className={`w-10 h-10 rounded-lg flex items-center justify-center flex-shrink-0 ${getFileColor(tabularEntry.name)}`}>
              <File className="w-5 h-5" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium text-gray-900 truncate">{tabularEntry.name}</p>
              <p className="text-xs text-gray-500 mt-0.5">{formatSize(tabularEntry.size)}</p>
            </div>
            <span className="text-xs px-2.5 py-1 bg-green-50 text-green-700 rounded-full font-medium">
              Active
            </span>
            <button
              onClick={handleRemoveTabular}
              className="p-2 rounded-lg hover:bg-red-50 transition-colors group"
              title="Remove data file"
            >
              <X className="w-4 h-4 text-gray-400 group-hover:text-red-500" />
            </button>
          </div>
        ) : (
          <div className="px-6 py-8 text-center text-gray-400 text-sm">
            No data file uploaded yet. Upload a CSV or Excel file to run AI predictions.
          </div>
        )}
      </div>

      {/* ── PDF Files (multiple) ── */}
      <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
        <div className="px-6 py-4 border-b border-gray-100 flex items-center gap-2">
          <FileText className={`w-5 h-5 ${pdfFiles.length > 0 ? "text-red-500" : "text-gray-300"}`} />
          <h3 className="font-semibold text-gray-900">PDF Documents — RAG / Q&A</h3>
          <span className="ml-2 text-xs text-gray-400">(multiple allowed)</span>
          <span className="ml-auto text-xs text-gray-400">Used by AI Copilot</span>
        </div>

        {pdfFiles.length > 0 ? (
          <div className="divide-y divide-gray-100">
            {pdfFiles.map((file) => (
              <div key={file.name} className="px-6 py-4 flex items-center gap-4 hover:bg-gray-50">
                <div className="w-10 h-10 rounded-lg flex items-center justify-center flex-shrink-0 text-red-600 bg-red-50">
                  <File className="w-5 h-5" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-gray-900 truncate">{file.name}</p>
                  <p className="text-xs text-gray-500 mt-0.5">{formatSize(file.size)}</p>
                </div>
                <span className="text-xs px-2.5 py-1 bg-red-50 text-red-700 rounded-full font-medium">
                  PDF
                </span>
                <button
                  onClick={() => handleRemovePdf(file.name)}
                  className="p-2 rounded-lg hover:bg-red-50 transition-colors group"
                >
                  <X className="w-4 h-4 text-gray-400 group-hover:text-red-500" />
                </button>
              </div>
            ))}
          </div>
        ) : (
          <div className="px-6 py-8 text-center text-gray-400 text-sm">
            No PDFs uploaded yet. Upload GST returns, bank statements, or loan documents.
          </div>
        )}
      </div>

      {/* Empty state */}
      {!hasAnyFile && (
        <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-10 text-center">
          <FileText className="w-10 h-10 text-gray-300 mx-auto mb-3" />
          <p className="text-gray-500 text-sm">No files uploaded yet.</p>
        </div>
      )}

      {/* How it works */}
      <div className="bg-blue-50 border border-blue-100 rounded-xl p-5">
        <div className="flex items-center gap-2 mb-3">
          <Info className="w-4 h-4 text-blue-600" />
          <p className="text-sm font-semibold text-blue-900">How it works</p>
        </div>
        <ol className="space-y-1.5 text-sm text-blue-800 list-decimal list-inside">
          <li>Upload <strong>1 CSV or Excel file</strong> — used by Cashflow, Risk & Anomaly models</li>
          <li>Upload <strong>any number of PDFs</strong> — GST returns, bank statements, loan docs</li>
          <li>Go to Cashflow / Risk / Anomaly pages — AI runs automatically on your data file</li>
          <li>Go to AI Copilot — ask questions answered from your PDFs + prediction results</li>
        </ol>
      </div>
    </div>
  );
}