import { useState, useRef, useEffect } from "react";
import { Upload, File, X, FileText, CheckCircle, AlertCircle } from "lucide-react";
import { useUploadedFile } from "../context/FileContext";

const ACCEPTED_EXTENSIONS = [".csv", ".xlsx", ".xls", ".pdf"];

function formatSize(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function getFileColor(name) {
  const ext = name.split(".").pop().toLowerCase();
  const colors = {
    csv: "text-green-600 bg-green-50",
    xlsx: "text-emerald-600 bg-emerald-50",
    xls: "text-emerald-600 bg-emerald-50",
    pdf: "text-red-600 bg-red-50",
  };
  return colors[ext] || "text-blue-600 bg-blue-50";
}

export function Documents() {
  const [files, setFiles] = useState([]);
  const [dragActive, setDragActive] = useState(false);
  const [error, setError] = useState(null);
  const inputRef = useRef(null);

  const { setUploadedFile, fileName, removeFile } = useUploadedFile();

  // On mount: if a file is already in context (restored from IndexedDB after refresh),
  // show it in the file list so the user can see and remove it
  useEffect(() => {
    if (fileName && files.length === 0) {
      setFiles([{
        id: "restored",
        name: fileName,
        size: "—",
        ext: "." + fileName.split(".").pop().toLowerCase(),
        uploadedAt: "Restored",
        raw: null,
      }]);
    }
  }, [fileName]);

  const validateFile = (file) => {
    const ext = "." + file.name.split(".").pop().toLowerCase();
    if (!ACCEPTED_EXTENSIONS.includes(ext))
      return `"${file.name}" is not supported. Use CSV, XLSX, XLS, or PDF.`;
    if (file.size > 50 * 1024 * 1024)
      return `"${file.name}" exceeds the 50MB limit.`;
    return null;
  };

  const addFiles = (newFiles) => {
    setError(null);
    const toAdd = [];
    for (const file of newFiles) {
      const err = validateFile(file);
      if (err) { setError(err); continue; }
      if (files.some((f) => f.name === file.name)) continue;
      toAdd.push({
        id: Date.now() + Math.random(),
        name: file.name,
        size: formatSize(file.size),
        ext: "." + file.name.split(".").pop().toLowerCase(),
        uploadedAt: new Date().toLocaleDateString("en-IN", {
          day: "2-digit", month: "short", year: "numeric",
        }),
        raw: file,
      });
    }
    if (toAdd.length) {
      setFiles((prev) => [...prev, ...toAdd]);
      // Save the first model-ready file (CSV/XLSX) to global context
      const modelFile = toAdd.find((f) => [".csv", ".xlsx", ".xls"].includes(f.ext));
      if (modelFile) setUploadedFile(modelFile.raw);
    }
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

  const handleDelete = (id) => {
    const file = files.find((f) => f.id === id);
    setFiles((prev) => prev.filter((f) => f.id !== id));
    // If the deleted file was the active model file, clear global context
    if (file && [".csv", ".xlsx", ".xls"].includes(file.ext) && fileName === file.name) {
      removeFile();
    }
  };

  const modelFiles = files.filter((f) => [".csv", ".xlsx", ".xls"].includes(f.ext));
  const pdfFiles = files.filter((f) => f.ext === ".pdf");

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
              Upload CSV or Excel files to run AI predictions, or PDFs for document queries
            </p>
          </div>
        </div>
      </div>

      {/* Drop Zone */}
      <div
        className={`bg-white rounded-xl shadow-sm border-2 border-dashed transition-colors cursor-pointer ${
          dragActive ? "border-[#14B8A6] bg-teal-50" : "border-gray-200 hover:border-[#14B8A6]"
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
        </div>
      )}

      {/* CSV / Excel files */}
      {modelFiles.length > 0 && (
        <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
          <div className="px-6 py-4 border-b border-gray-100 flex items-center gap-2">
            <CheckCircle className="w-5 h-5 text-green-500" />
            <h3 className="font-semibold text-gray-900">Data Files — Ready for AI Models</h3>
            <span className="ml-auto text-xs text-gray-400">
              Used by Cashflow, Risk Analysis and Anomaly Detection
            </span>
          </div>
          <div className="divide-y divide-gray-100">
            {modelFiles.map((file) => (
              <div key={file.id} className="px-6 py-4 flex items-center gap-4 hover:bg-gray-50">
                <div className={`w-10 h-10 rounded-lg flex items-center justify-center flex-shrink-0 ${getFileColor(file.name)}`}>
                  <File className="w-5 h-5" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-gray-900 truncate">{file.name}</p>
                  <div className="flex items-center gap-2 mt-0.5">
                    <span className="text-xs text-gray-500">{file.ext.replace(".", "").toUpperCase()}</span>
                    <span className="text-xs text-gray-400">•</span>
                    <span className="text-xs text-gray-500">{file.size}</span>
                    <span className="text-xs text-gray-400">•</span>
                    <span className="text-xs text-gray-500">{file.uploadedAt}</span>
                  </div>
                </div>
                <span className="text-xs px-2.5 py-1 bg-green-50 text-green-700 rounded-full font-medium">
                  Ready
                </span>
                <button
                  onClick={() => handleDelete(file.id)}
                  className="p-2 rounded-lg hover:bg-red-50 transition-colors group"
                >
                  <X className="w-4 h-4 text-gray-400 group-hover:text-red-500" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* PDF files */}
      {pdfFiles.length > 0 && (
        <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
          <div className="px-6 py-4 border-b border-gray-100">
            <h3 className="font-semibold text-gray-900">PDF Documents</h3>
          </div>
          <div className="divide-y divide-gray-100">
            {pdfFiles.map((file) => (
              <div key={file.id} className="px-6 py-4 flex items-center gap-4 hover:bg-gray-50">
                <div className="w-10 h-10 rounded-lg flex items-center justify-center flex-shrink-0 text-red-600 bg-red-50">
                  <File className="w-5 h-5" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-gray-900 truncate">{file.name}</p>
                  <div className="flex items-center gap-2 mt-0.5">
                    <span className="text-xs text-gray-500">PDF</span>
                    <span className="text-xs text-gray-400">•</span>
                    <span className="text-xs text-gray-500">{file.size}</span>
                    <span className="text-xs text-gray-400">•</span>
                    <span className="text-xs text-gray-500">{file.uploadedAt}</span>
                  </div>
                </div>
                <button
                  onClick={() => handleDelete(file.id)}
                  className="p-2 rounded-lg hover:bg-red-50 transition-colors group"
                >
                  <X className="w-4 h-4 text-gray-400 group-hover:text-red-500" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Empty state */}
      {files.length === 0 && (
        <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-12 text-center">
          <div className="w-16 h-16 bg-gray-100 rounded-xl flex items-center justify-center mx-auto mb-4">
            <FileText className="w-8 h-8 text-gray-400" />
          </div>
          <p className="text-gray-500 text-sm">No files uploaded yet.</p>
          <p className="text-gray-400 text-xs mt-1">
            Upload a CSV or Excel file to start getting AI predictions.
          </p>
        </div>
      )}

      {/* How it works */}
      <div className="bg-blue-50 border border-blue-100 rounded-xl p-5">
        <p className="text-sm font-semibold text-blue-900 mb-2">How it works</p>
        <ol className="space-y-1 text-sm text-blue-800 list-decimal list-inside">
          <li>Upload your business data as CSV or Excel (30+ days of daily records)</li>
          <li>Go to Cashflow, Risk Analysis, or Anomaly Detection pages</li>
          <li>Each page will use your uploaded file to run the AI model</li>
          <li>PDF files will be available for document Q&amp;A (coming soon)</li>
        </ol>
      </div>
    </div>
  );
}
