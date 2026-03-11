import { useState } from "react";
import { Upload, File, Check, X, Search, Trash2, FileText } from "lucide-react";

const mockDocuments = [
  {
    id: 1,
    name: "GST_Return_Jan_2026.pdf",
    type: "GST Return",
    size: "2.4 MB",
    uploadDate: "Feb 20, 2026",
    status: "indexed",
  },
  {
    id: 2,
    name: "Bank_Statement_Q4_2025.pdf",
    type: "Bank Statement",
    size: "1.8 MB",
    uploadDate: "Feb 18, 2026",
    status: "indexed",
  },
  {
    id: 3,
    name: "Loan_Agreement_2024.pdf",
    type: "Loan Document",
    size: "3.2 MB",
    uploadDate: "Feb 15, 2026",
    status: "indexed",
  },
  {
    id: 4,
    name: "Tax_Invoice_1245.pdf",
    type: "Invoice",
    size: "856 KB",
    uploadDate: "Feb 12, 2026",
    status: "processing",
  },
];

export function Documents() {
  const [documents, setDocuments] = useState(mockDocuments);
  const [dragActive, setDragActive] = useState(false);

  const handleDrag = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === "dragenter" || e.type === "dragover") {
      setDragActive(true);
    } else if (e.type === "dragleave") {
      setDragActive(false);
    }
  };

  const handleDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    // In a real app, handle file upload here
  };

  const handleDelete = (id) => {
    setDocuments(documents.filter((doc) => doc.id !== id));
  };

  return (
    <div className="space-y-6 p-8 bg-gray-50 min-h-screen">
      {/* Page Header */}
      <div className="bg-gradient-to-br from-[#1E3A8A] via-[#1E3A8A] to-[#14B8A6] rounded-2xl p-8 text-white">
        <div className="flex items-center gap-4 mb-3">
          <div className="w-14 h-14 bg-white/20 backdrop-blur-sm rounded-xl flex items-center justify-center">
            <FileText className="w-7 h-7 text-white" />
          </div>
          <div>
            <h1 className="text-3xl font-bold">Document Intelligence (RAG)</h1>
            <p className="text-blue-100 mt-1">
              Upload financial documents and query them using natural language AI
            </p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-6">
        {/* Left Column - Upload & Documents */}
        <div className="col-span-2 space-y-6">
          {/* Upload Area */}
          <div
            className={`bg-white rounded-xl p-8 shadow-sm border-2 border-dashed transition-colors ${
              dragActive
                ? "border-[#14B8A6] bg-teal-50"
                : "border-gray-200 hover:border-gray-300"
            }`}
            onDragEnter={handleDrag}
            onDragLeave={handleDrag}
            onDragOver={handleDrag}
            onDrop={handleDrop}
          >
            <div className="flex flex-col items-center text-center">
              <div className="w-16 h-16 bg-gray-100 rounded-xl flex items-center justify-center mb-4">
                <Upload className="w-8 h-8 text-gray-400" />
              </div>
              <h3 className="font-semibold text-gray-900 mb-2">
                Drop files here or click to upload
              </h3>
              <p className="text-sm text-gray-600 mb-4">
                Support for PDF files (GST returns, bank statements, invoices,
                loan documents)
              </p>
              <button className="px-6 py-2.5 bg-[#1E3A8A] text-white text-sm font-medium rounded-xl hover:bg-[#1E3A8A]/90 transition-colors">
                Choose Files
              </button>
            </div>
          </div>

          {/* Document List */}
          <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
            <div className="px-6 py-4 border-b border-gray-100">
              <h3 className="font-semibold text-gray-900">Uploaded Documents</h3>
            </div>
            <div className="divide-y divide-gray-100">
              {documents.map((doc) => (
                <div
                  key={doc.id}
                  className="px-6 py-4 hover:bg-gray-50 transition-colors"
                >
                  <div className="flex items-center gap-4">
                    {/* File Icon */}
                    <div className="w-10 h-10 bg-blue-50 rounded-lg flex items-center justify-center flex-shrink-0">
                      <File className="w-5 h-5 text-blue-600" />
                    </div>

                    {/* File Info */}
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-gray-900 truncate">
                        {doc.name}
                      </p>
                      <div className="flex items-center gap-3 mt-1">
                        <span className="text-xs text-gray-500">{doc.type}</span>
                        <span className="text-xs text-gray-400">•</span>
                        <span className="text-xs text-gray-500">{doc.size}</span>
                        <span className="text-xs text-gray-400">•</span>
                        <span className="text-xs text-gray-500">
                          {doc.uploadDate}
                        </span>
                      </div>
                    </div>

                    {/* Status Badge */}
                    <div className="flex items-center gap-2">
                      {doc.status === "indexed" && (
                        <div className="flex items-center gap-1.5 px-3 py-1 bg-green-50 text-green-700 rounded-full">
                          <Check className="w-3 h-3" />
                          <span className="text-xs font-medium">Indexed</span>
                        </div>
                      )}
                      {doc.status === "processing" && (
                        <div className="px-3 py-1 bg-blue-50 text-blue-700 rounded-full">
                          <span className="text-xs font-medium">
                            Processing...
                          </span>
                        </div>
                      )}
                      {doc.status === "failed" && (
                        <div className="flex items-center gap-1.5 px-3 py-1 bg-red-50 text-red-700 rounded-full">
                          <X className="w-3 h-3" />
                          <span className="text-xs font-medium">Failed</span>
                        </div>
                      )}

                      {/* Delete Button */}
                      <button
                        onClick={() => handleDelete(doc.id)}
                        className="p-2 rounded-lg hover:bg-red-50 transition-colors group"
                      >
                        <Trash2 className="w-4 h-4 text-gray-400 group-hover:text-red-600" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Right Column - Ask Questions */}
        <div className="col-span-1">
          <div className="bg-white rounded-xl p-6 shadow-sm border border-gray-100 sticky top-8">
            <div className="mb-6">
              <h3 className="font-semibold text-gray-900 mb-2">
                Ask About Your Documents
              </h3>
              <p className="text-sm text-gray-600">
                Query your financial documents using natural language
              </p>
            </div>

            {/* Search Input */}
            <div className="relative mb-6">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
              <input
                type="text"
                placeholder="Why did my loan EMI increase?"
                className="w-full pl-10 pr-4 py-3 bg-gray-50 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-[#14B8A6] focus:border-transparent"
              />
            </div>

            <button className="w-full px-4 py-2.5 bg-[#14B8A6] text-white text-sm font-medium rounded-xl hover:bg-[#14B8A6]/90 transition-colors mb-6">
              Ask AI
            </button>

            {/* Example Questions */}
            <div>
              <p className="text-xs font-medium text-gray-500 mb-3">
                Example questions:
              </p>
              <div className="space-y-2">
                {[
                  "What's my GST liability for Jan?",
                  "Show me largest expenses last month",
                  "What are my loan terms?",
                  "Compare Q3 vs Q4 revenue",
                ].map((question, index) => (
                  <button
                    key={index}
                    className="w-full text-left px-3 py-2 text-xs text-gray-600 bg-gray-50 hover:bg-gray-100 rounded-lg transition-colors"
                  >
                    {question}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
