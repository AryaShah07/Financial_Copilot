import { FileCheck, X, Upload } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { useUploadedFile } from "../context/FileContext";

export function DocumentStatusBar() {
  const { fileName, removeFile, pdfFiles } = useUploadedFile();
  const navigate = useNavigate();

  if (!fileName && pdfFiles.length === 0) {
    return (
      <div className="flex items-center gap-2 px-4 py-2 bg-amber-50 border-b border-amber-100 text-xs text-amber-700">
        <Upload className="w-3.5 h-3.5 flex-shrink-0" />
        <span>No document loaded. AI features require a data file.</span>
        <button
          onClick={() => navigate("/documents")}
          className="ml-1 underline font-medium hover:text-amber-900"
        >
          Upload now
        </button>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-2 px-4 py-2 bg-teal-50 border-b border-teal-100 text-xs text-teal-800">
      <FileCheck className="w-3.5 h-3.5 flex-shrink-0 text-teal-600" />
      {fileName && (
        <>
          <span>Data file:</span>
          <span className="font-semibold truncate max-w-xs">{fileName}</span>
          <span className="px-1.5 py-0.5 bg-teal-100 text-teal-700 rounded-full font-medium">
            Active
          </span>
          <button
            onClick={removeFile}
            className="flex items-center gap-1 px-2 py-0.5 rounded hover:bg-teal-100 text-teal-600 hover:text-red-600 transition-colors"
            title="Remove data file"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </>
      )}
      {pdfFiles.length > 0 && (
        <span className="ml-2 px-1.5 py-0.5 bg-red-50 text-red-600 rounded-full font-medium">
          {pdfFiles.length} PDF{pdfFiles.length > 1 ? "s" : ""}
        </span>
      )}
      {!fileName && pdfFiles.length > 0 && (
        <span className="text-amber-600 ml-1">— upload a CSV/Excel for AI predictions</span>
      )}
    </div>
  );
}
