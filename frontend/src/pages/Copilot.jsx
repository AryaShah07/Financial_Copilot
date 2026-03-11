import { useState } from "react";
import { Send, Bot, User } from "lucide-react";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  ResponsiveContainer,
  Tooltip,
} from "recharts";

const initialMessages = [
  {
    id: 1,
    type: "user",
    content: "Why was my risk high in December?",
    timestamp: "10:23 AM",
  },
  {
    id: 2,
    type: "ai",
    content:
      "Your risk score increased to 72 in December due to three main factors:\n\n• Revenue dropped by 23% compared to November (₹8.9L → ₹6.85L)\n• Fixed expenses remained constant at ₹5.2L, increasing your expense ratio to 76%\n• You had 4 overdue invoices totaling ₹1.8L\n\nThe combination of lower revenue and high fixed costs created a cashflow constraint, which significantly impacted your risk profile.",
    chart: [
      { month: "Sep", value: 890000 },
      { month: "Oct", value: 920000 },
      { month: "Nov", value: 890000 },
      { month: "Dec", value: 685000 },
      { month: "Jan", value: 845000 },
    ],
    timestamp: "10:23 AM",
  },
];

export function Copilot() {
  const [messages, setMessages] = useState(initialMessages);
  const [inputValue, setInputValue] = useState("");

  const handleSend = () => {
    if (!inputValue.trim()) return;

    // Add user message
    const newUserMessage = {
      id: messages.length + 1,
      type: "user",
      content: inputValue,
      timestamp: new Date().toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit",
      }),
    };

    setMessages([...messages, newUserMessage]);
    setInputValue("");

    // Simulate AI response
    setTimeout(() => {
      const aiResponse = {
        id: messages.length + 2,
        type: "ai",
        content:
          "I can help you with that. Based on your financial data, I'll analyze the relevant metrics and provide you with detailed insights.",
        timestamp: new Date().toLocaleTimeString([], {
          hour: "2-digit",
          minute: "2-digit",
        }),
      };
      setMessages((prev) => [...prev, aiResponse]);
    }, 1000);
  };

  const handleKeyPress = (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  return (
    <div className="space-y-6 p-8 bg-gray-50 min-h-screen">
      {/* Page Header */}
      <div className="bg-gradient-to-br from-[#1E3A8A] via-[#1E3A8A] to-[#14B8A6] rounded-2xl p-8 text-white text-center">
        <div className="inline-flex items-center justify-center w-16 h-16 bg-white/20 backdrop-blur-sm rounded-2xl mb-4">
          <Bot className="w-8 h-8 text-white" />
        </div>
        <h1 className="text-3xl font-bold mb-2">AI Financial Copilot</h1>
        <p className="text-blue-100 max-w-2xl mx-auto">
          Ask anything about your business finances. Get instant AI-powered
          insights on cashflow, risk factors, anomalies, and financial trends.
        </p>
      </div>

      {/* Chat Container */}
      <div className="max-w-4xl mx-auto">
        <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
          {/* Messages Area */}
          <div className="h-[600px] overflow-y-auto p-6 space-y-6">
            {messages.map((message) => (
              <div
                key={message.id}
                className={`flex gap-4 ${
                  message.type === "user" ? "flex-row-reverse" : ""
                }`}
              >
                {/* Avatar */}
                <div
                  className={`w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 ${
                    message.type === "user"
                      ? "bg-gradient-to-br from-[#14B8A6] to-[#1E3A8A]"
                      : "bg-gradient-to-br from-[#1E3A8A] to-[#14B8A6]"
                  }`}
                >
                  {message.type === "user" ? (
                    <User className="w-5 h-5 text-white" />
                  ) : (
                    <Bot className="w-5 h-5 text-white" />
                  )}
                </div>

                {/* Message Content */}
                <div
                  className={`flex-1 ${
                    message.type === "user" ? "flex flex-col items-end" : ""
                  }`}
                >
                  <div
                    className={`inline-block px-4 py-3 rounded-2xl max-w-2xl ${
                      message.type === "user"
                        ? "bg-[#1E3A8A] text-white"
                        : "bg-gray-50 text-gray-900"
                    }`}
                  >
                    <p className="text-sm leading-relaxed whitespace-pre-line">
                      {message.content}
                    </p>
                  </div>

                  {/* Chart if present */}
                  {message.chart && (
                    <div className="mt-4 p-4 bg-gray-50 rounded-xl max-w-2xl">
                      <p className="text-xs font-medium text-gray-600 mb-3">
                        Revenue Trend
                      </p>
                      <ResponsiveContainer width="100%" height={180}>
                        <BarChart data={message.chart}>
                          <XAxis
                            dataKey="month"
                            stroke="#9CA3AF"
                            style={{ fontSize: 11 }}
                            tickLine={false}
                            axisLine={false}
                          />
                          <YAxis
                            stroke="#9CA3AF"
                            style={{ fontSize: 11 }}
                            tickLine={false}
                            axisLine={false}
                            tickFormatter={(value) => `₹${value / 100000}L`}
                          />
                          <Tooltip
                            contentStyle={{
                              backgroundColor: "white",
                              border: "1px solid #E5E7EB",
                              borderRadius: "8px",
                              fontSize: 12,
                            }}
                            formatter={(value) => [
                              `₹${value.toLocaleString()}`,
                              "Revenue",
                            ]}
                          />
                          <Bar
                            dataKey="value"
                            fill="#14B8A6"
                            radius={[8, 8, 0, 0]}
                          />
                        </BarChart>
                      </ResponsiveContainer>
                      <div className="mt-3 flex items-center gap-2">
                        <div className="flex-1 h-px bg-red-200"></div>
                        <span className="text-xs text-red-600 font-medium">
                          23% drop in December
                        </span>
                        <div className="flex-1 h-px bg-red-200"></div>
                      </div>
                    </div>
                  )}

                  <p className="text-xs text-gray-400 mt-1 px-1">
                    {message.timestamp}
                  </p>
                </div>
              </div>
            ))}
          </div>

          {/* Input Area */}
          <div className="border-t border-gray-100 p-4 bg-gray-50">
            <div className="flex gap-3">
              <input
                type="text"
                value={inputValue}
                onChange={(e) => setInputValue(e.target.value)}
                onKeyPress={handleKeyPress}
                placeholder="Ask a question about your business..."
                className="flex-1 px-4 py-3 bg-white border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-[#14B8A6] focus:border-transparent"
              />
              <button
                onClick={handleSend}
                disabled={!inputValue.trim()}
                className="px-6 py-3 bg-[#14B8A6] text-white rounded-xl hover:bg-[#14B8A6]/90 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <Send className="w-5 h-5" />
              </button>
            </div>
          </div>
        </div>

        {/* Suggested Questions */}
        <div className="mt-6">
          <p className="text-sm font-medium text-gray-600 mb-3">
            Suggested questions:
          </p>
          <div className="grid grid-cols-2 gap-3">
            {[
              "What are my top expenses this month?",
              "How can I improve my risk score?",
              "Show me cashflow forecast for next quarter",
              "Which invoices are overdue?",
            ].map((question, index) => (
              <button
                key={index}
                onClick={() => setInputValue(question)}
                className="px-4 py-3 text-left text-sm text-gray-700 bg-white border border-gray-200 rounded-xl hover:border-[#14B8A6] hover:bg-teal-50 transition-colors"
              >
                {question}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
