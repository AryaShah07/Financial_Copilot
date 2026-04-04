import { useState, useEffect, useRef } from "react";
import { Send, Bot, User, Loader2 } from "lucide-react";
import { useApi } from "../lib/api";

const API = "http://localhost:5000";

const SUGGESTED = [
  "What is my overall financial risk?",
  "Why were there anomalies in my data?",
  "What is my cashflow forecast for tomorrow?",
  "How can I reduce my risk score?",
  "What does my GST document say about my liability?",
  "Which invoices are overdue?",
];

export function Copilot() {
  const { authFetch } = useApi();
  const [messages, setMessages] = useState([]);
  const [input, setInput]       = useState("");
  const [loading, setLoading]   = useState(false);
  const [historyLoaded, setHistoryLoaded] = useState(false);
  const bottomRef = useRef(null);

  // Load chat history and ensure all PDFs are indexed on mount
  useEffect(() => {
    const init = async () => {
      try {
        // Re-index any PDFs that weren't indexed (e.g. JWT expired during upload)
        await authFetch(`${API}/api/rag/reindex-all`, { method: "POST" });
      } catch { /* non-critical */ }

      try {
        const res  = await authFetch(`${API}/api/rag/history`);
        const data = await res.json();
        if (data.status === "success" && data.history.length > 0) {
          const formatted = data.history.reverse().flatMap((h) => [
            { role: "user", content: h.question, time: h.timestamp },
            { role: "ai",   content: h.answer,   time: h.timestamp },
          ]);
          setMessages(formatted);
        }
      } catch { /* ignore */ }
      setHistoryLoaded(true);
    };
    init();
  }, []);

  // Auto-scroll to bottom on new message
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const sendMessage = async (text) => {
    const q = (text || input).trim();
    if (!q || loading) return;

    setInput("");
    setMessages((prev) => [...prev, { role: "user", content: q }]);
    setLoading(true);

    try {
      const formData = new FormData();
      formData.append("question", q);
      const res  = await authFetch(`${API}/api/rag/chat`, { method: "POST", body: formData });
      const data = await res.json();

      setMessages((prev) => [
        ...prev,
        { role: "ai", content: data.answer || "Sorry, I couldn't generate a response." },
      ]);
    } catch {
      setMessages((prev) => [
        ...prev,
        { role: "ai", content: "Cannot reach server. Make sure backend is running on port 5000." },
      ]);
    } finally {
      setLoading(false);
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  };

  return (
    <div className="flex flex-col h-full bg-gray-50">

      {/* Header */}
      <div className="bg-gradient-to-br from-[#1E3A8A] via-[#1E3A8A] to-[#14B8A6] p-8 text-white text-center flex-shrink-0">
        <div className="inline-flex items-center justify-center w-14 h-14 bg-white/20 backdrop-blur-sm rounded-2xl mb-3">
          <Bot className="w-7 h-7 text-white" />
        </div>
        <h1 className="text-2xl font-bold">AI Financial Copilot</h1>
        <p className="text-blue-100 text-sm mt-1 max-w-xl mx-auto">
          Ask anything about your business finances. Answers are grounded in your uploaded documents and prediction data.
        </p>
      </div>

      {/* Chat area */}
      <div className="flex-1 overflow-y-auto px-6 py-4 space-y-4 max-w-4xl w-full mx-auto">

        {/* Welcome message */}
        {historyLoaded && messages.length === 0 && (
          <div className="flex gap-3">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#1E3A8A] to-[#14B8A6] flex items-center justify-center flex-shrink-0">
              <Bot className="w-4 h-4 text-white" />
            </div>
            <div className="bg-white rounded-2xl rounded-tl-sm px-4 py-3 shadow-sm border border-gray-100 max-w-lg">
              <p className="text-sm text-gray-700">
                Hi! I'm your FinSight AI Copilot. I can answer questions about your financial risk, cashflow forecast, anomalies, and uploaded documents.
              </p>
              <p className="text-xs text-gray-400 mt-2">Upload documents on the Documents page to unlock deeper insights.</p>
            </div>
          </div>
        )}

        {/* Messages */}
        {messages.map((msg, i) => (
          <div key={i} className={`flex gap-3 ${msg.role === "user" ? "flex-row-reverse" : ""}`}>
            <div className={`w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0 ${
              msg.role === "user"
                ? "bg-gradient-to-br from-[#14B8A6] to-[#1E3A8A]"
                : "bg-gradient-to-br from-[#1E3A8A] to-[#14B8A6]"
            }`}>
              {msg.role === "user"
                ? <User className="w-4 h-4 text-white" />
                : <Bot  className="w-4 h-4 text-white" />
              }
            </div>
            <div className={`max-w-2xl px-4 py-3 rounded-2xl text-sm leading-relaxed whitespace-pre-wrap shadow-sm ${
              msg.role === "user"
                ? "bg-[#1E3A8A] text-white rounded-tr-sm"
                : "bg-white text-gray-800 border border-gray-100 rounded-tl-sm"
            }`}>
              {msg.content}
            </div>
          </div>
        ))}

        {/* Loading indicator */}
        {loading && (
          <div className="flex gap-3">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#1E3A8A] to-[#14B8A6] flex items-center justify-center flex-shrink-0">
              <Bot className="w-4 h-4 text-white" />
            </div>
            <div className="bg-white rounded-2xl rounded-tl-sm px-4 py-3 shadow-sm border border-gray-100 flex items-center gap-2">
              <Loader2 className="w-4 h-4 text-[#14B8A6] animate-spin" />
              <span className="text-sm text-gray-500">Thinking...</span>
            </div>
          </div>
        )}

        <div ref={bottomRef} />
      </div>

      {/* Suggested questions */}
      {messages.length === 0 && historyLoaded && (
        <div className="px-6 pb-3 max-w-4xl w-full mx-auto">
          <p className="text-xs text-gray-500 mb-2">Suggested questions:</p>
          <div className="grid grid-cols-2 gap-2">
            {SUGGESTED.map((q, i) => (
              <button
                key={i}
                onClick={() => sendMessage(q)}
                className="text-left text-xs text-gray-600 bg-white border border-gray-200 rounded-xl px-3 py-2 hover:border-[#14B8A6] hover:bg-teal-50 transition-colors"
              >
                {q}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Input */}
      <div className="border-t border-gray-200 bg-white px-6 py-4 flex-shrink-0">
        <div className="max-w-4xl mx-auto flex gap-3">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Ask a question about your business finances..."
            disabled={loading}
            className="flex-1 px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-[#14B8A6] focus:border-transparent disabled:opacity-50"
          />
          <button
            onClick={() => sendMessage()}
            disabled={!input.trim() || loading}
            className="px-5 py-3 bg-[#14B8A6] text-white rounded-xl hover:bg-teal-600 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <Send className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
