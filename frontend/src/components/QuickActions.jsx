import { useState } from "react";
import { Upload, Bot, Send, FileText, Sparkles } from "lucide-react";
import { useNavigate } from "react-router-dom";

export function QuickActions() {
  const [query, setQuery] = useState("");
  const [dragActive, setDragActive] = useState(false);
  const navigate = useNavigate();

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
    // Navigate to documents page
    navigate("/documents");
  };

  const handleAskAI = () => {
    if (query.trim()) {
      navigate("/copilot");
    }
  };

  const handleKeyPress = (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      handleAskAI();
    }
  };

  return (
    <div className="grid grid-cols-2 gap-4">
      {/* AI Chat Input */}
      <div className="bg-white/10 backdrop-blur-sm border border-white/20 rounded-xl p-4">
        <div className="flex items-center gap-2 mb-3">
          <div className="w-8 h-8 bg-[#14B8A6] rounded-lg flex items-center justify-center">
            <Bot className="w-4 h-4 text-white" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-white">Ask AI Copilot</h3>
            <p className="text-xs text-blue-100">Get instant insights</p>
          </div>
        </div>
        <div className="flex gap-2">
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyPress={handleKeyPress}
            placeholder="e.g., Why is my risk score high?"
            className="flex-1 px-4 py-2.5 bg-white/90 border-0 rounded-lg text-sm text-gray-900 placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-white/50"
          />
          <button
            onClick={handleAskAI}
            className="px-4 py-2.5 bg-[#14B8A6] hover:bg-[#14B8A6]/90 rounded-lg transition-colors"
          >
            <Send className="w-4 h-4 text-white" />
          </button>
        </div>
      </div>

      {/* Document Upload */}
      <div
        className={`bg-white/10 backdrop-blur-sm border-2 border-dashed rounded-xl p-4 transition-colors cursor-pointer ${
          dragActive
            ? "border-[#14B8A6] bg-[#14B8A6]/20"
            : "border-white/20 hover:border-white/40"
        }`}
        onDragEnter={handleDrag}
        onDragLeave={handleDrag}
        onDragOver={handleDrag}
        onDrop={handleDrop}
        onClick={() => navigate("/documents")}
      >
        <div className="flex items-center gap-2 mb-3">
          <div className="w-8 h-8 bg-white/20 rounded-lg flex items-center justify-center">
            <Upload className="w-4 h-4 text-white" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-white">
              Upload Documents
            </h3>
            <p className="text-xs text-blue-100">GST, Bank, Invoices</p>
          </div>
        </div>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-xs text-white/80">
            <FileText className="w-3 h-3" />
            <span>Drag & drop or click</span>
          </div>
          <Sparkles className="w-4 h-4 text-[#14B8A6]" />
        </div>
      </div>
    </div>
  );
}
