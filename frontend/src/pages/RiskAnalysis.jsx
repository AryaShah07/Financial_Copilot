import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Shield, AlertTriangle, Upload, AlertCircle, Loader2 } from "lucide-react";
import {
  LineChart, Line, XAxis, YAxis, CartesianGrid,
  Tooltip, ResponsiveContainer,
} from "recharts";
import { useUploadedFile } from "../context/FileContext";

const RISK_API = "http://localhost:5000/api/predict/risk";

// Derive color from probability (0-1)
function riskColor(prob) {
  if (prob >= 0.75) return "#EF4444";   // red  = high
  if (prob >= 0.50) return "#F59E0B";   // amber = medium
  return "#10B981";                      // green = low
}

// Derive label from probability
function riskLabel(prob) {
  if (prob >= 0.75) return "HIGH RISK";
  if (prob >= 0.50) return "MEDIUM RISK";
  return "LOW RISK";
}

// Build human-readable reasons from the monthly breakdown data
function buildReasons(summary, breakdown) {
  const reasons = [];
  if (summary.high_risk_months > 0)
    reasons.push(`${summary.high_risk_months} month(s) flagged as high risk`);
  if (summary.medium_risk_months > 0)
    reasons.push(`${summary.medium_risk_months} month(s) flagged as medium risk`);
  const avgProb = Math.round(summary.avg_risk_probability * 100);
  if (avgProb >= 50)
    reasons.push(`Average risk probability is ${avgProb}% — above safe threshold`);
  if (breakdown.some((m) => m.risk_category === "high"))
    reasons.push("High-risk months detected — review EMI and expense patterns");
  if (reasons.length === 0)
    reasons.push("No significant risk factors detected in the uploaded data");
  return reasons;
}

export function RiskAnalysis() {
  const navigate = useNavigate();
  const { uploadedFile, fileName, xgbResult, setXgbResult } = useUploadedFile();

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (uploadedFile && !xgbResult) callApi(uploadedFile);
  }, [uploadedFile]);

  const callApi = async (file) => {
    setLoading(true);
    setError(null);
    const formData = new FormData();
    formData.append("file", file);
    try {
      const res = await fetch(RISK_API, { method: "POST", body: formData });
      const data = await res.json();
      if (data.status === "success") {
        setXgbResult(data);
      } else {
        setError(data.message || "Risk analysis failed.");
      }
    } catch {
      setError("Cannot reach server. Make sure Flask is running on port 5000.");
    } finally {
      setLoading(false);
    }
  };

  // Derive display values from API result
  const summary = xgbResult?.summary;
  const breakdown = xgbResult?.monthly_breakdown || [];
  const prob = summary ? summary.avg_risk_probability : null;
  const pct = prob !== null ? Math.round(prob * 100) : null;
  const color = prob !== null ? riskColor(prob) : "#6B7280";
  const label = prob !== null ? riskLabel(prob) : "";
  const reasons = summary ? buildReasons(summary, breakdown) : [];

  // Build trend chart data from monthly_breakdown
  // month from API is "2024-01" format — convert to "Jan 24" for display
  const trendData = breakdown.map((m, i) => {
    let label;
    const raw = String(m.month);
    if (raw.match(/^\d{4}-\d{2}$/)) {
      // "2024-01" → "Jan 24"
      const [year, mon] = raw.split("-");
      const monthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
      label = `${monthNames[parseInt(mon, 10) - 1]} ${year.slice(2)}`;
    } else {
      // already a name like "Jan" or fallback to index
      label = raw || `M${i + 1}`;
    }
    return {
      month: label,
      probability: Math.round(m.risk_probability * 100),
    };
  });

  // No file + no cached result
  if (!uploadedFile && !xgbResult) {
    return (
      <div className="space-y-6 p-8 bg-gray-50 min-h-screen">
        <div className="bg-gradient-to-br from-amber-500 via-orange-500 to-red-500 rounded-2xl p-8 text-white">
          <div className="flex items-center gap-4">
            <div className="w-14 h-14 bg-white/20 backdrop-blur-sm rounded-xl flex items-center justify-center">
              <Shield className="w-7 h-7 text-white" />
            </div>
            <div>
              <h1 className="text-3xl font-bold">Financial Risk Analysis</h1>
              <p className="text-orange-100 mt-1">AI-powered monthly risk assessment</p>
            </div>
          </div>
        </div>
        <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-12 text-center">
          <div className="w-16 h-16 bg-orange-50 rounded-xl flex items-center justify-center mx-auto mb-4">
            <Upload className="w-8 h-8 text-orange-500" />
          </div>
          <p className="text-gray-700 font-semibold mb-2">No data file uploaded yet</p>
          <p className="text-gray-500 text-sm mb-6">
            Upload your CSV or Excel business data on the Documents page first.
          </p>
          <button
            onClick={() => navigate("/documents")}
            className="px-6 py-2.5 bg-orange-500 text-white text-sm font-medium rounded-xl hover:bg-orange-600 transition-colors"
          >
            Go to Documents
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6 p-8 bg-gray-50 min-h-screen">

      {/* Header */}
      <div className="bg-gradient-to-br from-amber-500 via-orange-500 to-red-500 rounded-2xl p-8 text-white">
        <div className="flex items-center gap-4">
          <div className="w-14 h-14 bg-white/20 backdrop-blur-sm rounded-xl flex items-center justify-center">
            <Shield className="w-7 h-7 text-white" />
          </div>
          <div>
            <h1 className="text-3xl font-bold">Financial Risk Analysis</h1>
            <p className="text-orange-100 mt-1">AI-powered monthly risk assessment for your business</p>
            {fileName && <p className="text-orange-200 text-xs mt-1">File: {fileName}</p>}
          </div>
        </div>
      </div>

      {/* Loading */}
      {loading && (
        <div className="flex items-center justify-center gap-3 p-10 bg-white rounded-xl shadow-sm border border-gray-100">
          <Loader2 className="w-6 h-6 text-orange-500 animate-spin" />
          <p className="text-gray-600 font-medium">Running XGBoost risk model...</p>
        </div>
      )}

      {/* Error */}
      {error && !loading && (
        <div className="flex items-center gap-3 p-4 bg-red-50 border border-red-200 rounded-xl text-red-700 text-sm">
          <AlertCircle className="w-5 h-5 flex-shrink-0" />
          {error}
          <button onClick={() => callApi(uploadedFile)} className="ml-auto text-xs underline">Retry</button>
        </div>
      )}

      {/* Results */}
      {xgbResult && !loading && (
        <>
          {/* Risk Score Card */}
          <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-8">
            <div className="grid grid-cols-2 gap-8">

              {/* Left: Circular Gauge */}
              <div className="flex flex-col items-center justify-center">
                <h2 className="text-lg font-semibold text-gray-900 mb-6">Risk Probability</h2>

                <div className="relative w-48 h-48 mb-4">
                  <svg className="transform -rotate-90" width="192" height="192">
                    <circle cx="96" cy="96" r="80" stroke="#E5E7EB" strokeWidth="16" fill="none" />
                    <circle
                      cx="96" cy="96" r="80"
                      stroke={color}
                      strokeWidth="16"
                      fill="none"
                      strokeDasharray={502}
                      strokeDashoffset={502 - (502 * pct) / 100}
                      strokeLinecap="round"
                      style={{ transition: "stroke-dashoffset 1s ease" }}
                    />
                  </svg>
                  <div className="absolute inset-0 flex flex-col items-center justify-center">
                    <p className="text-5xl font-bold" style={{ color }}>{pct}%</p>
                    <p className="text-sm text-gray-600 mt-1">Probability</p>
                  </div>
                </div>

                <div className="px-6 py-3 rounded-full font-bold text-white text-sm" style={{ backgroundColor: color }}>
                  {label}
                </div>

                {/* Gauge bar */}
                <div className="w-full mt-8">
                  <div className="flex items-center justify-between text-xs text-gray-600 mb-2">
                    <span>Low</span><span>Medium</span><span>High</span>
                  </div>
                  <div className="relative h-3 bg-gradient-to-r from-green-500 via-yellow-500 to-red-500 rounded-full">
                    <div
                      className="absolute top-1/2 -translate-y-1/2 w-6 h-6 bg-white border-2 rounded-full shadow-lg"
                      style={{ left: `${Math.min(pct, 96)}%`, borderColor: color }}
                    >
                      <div className="absolute -top-8 left-1/2 -translate-x-1/2 text-xs font-bold whitespace-nowrap" style={{ color }}>
                        {pct}%
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center justify-between text-xs text-gray-600 mt-1">
                    <span>0%</span><span>50%</span><span>100%</span>
                  </div>
                </div>
              </div>

              {/* Right: AI Explanation */}
              <div className="flex flex-col justify-center">
                <div
                  className="rounded-xl p-6 border"
                  style={{
                    background: prob >= 0.75 ? "linear-gradient(135deg,#fef2f2,#fff7ed)"
                      : prob >= 0.50 ? "linear-gradient(135deg,#fffbeb,#fff7ed)"
                        : "linear-gradient(135deg,#f0fdf4,#ecfdf5)",
                    borderColor: prob >= 0.75 ? "#fecaca" : prob >= 0.50 ? "#fde68a" : "#bbf7d0",
                  }}
                >
                  <div className="flex items-start gap-3 mb-4">
                    <div
                      className="w-10 h-10 rounded-lg flex items-center justify-center flex-shrink-0"
                      style={{ backgroundColor: color }}
                    >
                      <AlertTriangle className="w-5 h-5 text-white" />
                    </div>
                    <div>
                      <h3 className="text-lg font-bold text-gray-900 mb-1">Risk Assessment</h3>
                      <p className="text-sm text-gray-600">AI-powered analysis</p>
                    </div>
                  </div>

                  <div className="space-y-3">
                    <p className="text-sm text-gray-900 leading-relaxed">
                      Your business is currently classified as{" "}
                      <span className="font-bold" style={{ color }}>{label}</span>.
                    </p>
                    <div className="bg-white rounded-lg p-4 border" style={{ borderColor: prob >= 0.75 ? "#fecaca" : prob >= 0.50 ? "#fde68a" : "#bbf7d0" }}>
                      <p className="text-sm font-semibold text-gray-900 mb-2">Main Reasons:</p>
                      <ul className="space-y-2 text-sm text-gray-700">
                        {reasons.map((r, i) => (
                          <li key={i} className="flex items-start gap-2">
                            <span style={{ color }} className="mt-0.5">•</span>
                            <span>{r}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                    <div className="grid grid-cols-3 gap-2 mt-2">
                      <div className="bg-white rounded-lg p-3 border text-center">
                        <p className="text-xs text-gray-500">Months Analyzed</p>
                        <p className="text-lg font-bold text-gray-900">{summary.total_months_analyzed}</p>
                      </div>
                      <div className="bg-white rounded-lg p-3 border text-center">
                        <p className="text-xs text-gray-500">High Risk</p>
                        <p className="text-lg font-bold text-red-600">{summary.high_risk_months}</p>
                      </div>
                      <div className="bg-white rounded-lg p-3 border text-center">
                        <p className="text-xs text-gray-500">Low Risk</p>
                        <p className="text-lg font-bold text-green-600">{summary.low_risk_months}</p>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Risk Trend Chart */}
          <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-6">
            <div className="mb-6">
              <h2 className="text-lg font-semibold text-gray-900 mb-1">Monthly Risk Probability Trend</h2>
              <p className="text-sm text-gray-600">
                Risk probability per month from your uploaded data
              </p>
            </div>
            <ResponsiveContainer width="100%" height={300}>
              <LineChart data={trendData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                <XAxis dataKey="month" stroke="#6B7280" style={{ fontSize: 12 }} />
                <YAxis
                  stroke="#6B7280"
                  style={{ fontSize: 12 }}
                  label={{ value: "Risk Probability (%)", angle: -90, position: "insideLeft", style: { fontSize: 12 } }}
                  domain={[0, 100]}
                />
                <Tooltip
                  contentStyle={{ backgroundColor: "white", border: "1px solid #E5E7EB", borderRadius: "8px", fontSize: 12 }}
                  formatter={(value) => [`${value}%`, "Risk Probability"]}
                />
                <Line
                  type="monotone"
                  dataKey="probability"
                  stroke="#EF4444"
                  strokeWidth={3}
                  dot={{ fill: "#EF4444", r: 5 }}
                  activeDot={{ r: 7 }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </>
      )}
    </div>
  );
}
