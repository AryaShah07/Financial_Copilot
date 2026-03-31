import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Shield, AlertTriangle, Upload, AlertCircle, Loader2, TrendingDown, CreditCard, Building2 } from "lucide-react";
import {
  LineChart, Line, XAxis, YAxis, CartesianGrid,
  Tooltip, ResponsiveContainer,
} from "recharts";
import { useUploadedFile } from "../context/FileContext";
import { useApi } from "../lib/api";

const RISK_API = "http://localhost:5000/api/predict/risk";

function riskColor(prob) {
  if (prob >= 0.75) return "#EF4444";
  if (prob >= 0.50) return "#F59E0B";
  return "#10B981";
}
function riskLabel(prob) {
  if (prob >= 0.75) return "HIGH RISK";
  if (prob >= 0.50) return "MEDIUM RISK";
  return "LOW RISK";
}

const SEVERITY_STYLE = {
  critical: "bg-red-50 border-red-200 text-red-700",
  high: "bg-orange-50 border-orange-200 text-orange-700",
  medium: "bg-amber-50 border-amber-200 text-amber-700",
};

export function RiskAnalysis() {
  const navigate = useNavigate();
  const { uploadedFile, fileName, xgbResult, setXgbResult } = useUploadedFile();
  const { authFetch } = useApi();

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
      const res = await authFetch(RISK_API, { method: "POST", body: formData });
      const data = await res.json();
      if (data.status === "success") {
        setXgbResult(data);
      } else {
        setError(data.message || "Risk analysis failed.");
      }
    } catch {
      setError("Cannot reach server. Make sure backend is running on port 5000.");
    } finally {
      setLoading(false);
    }
  };

  const summary = xgbResult?.summary;
  const breakdown = xgbResult?.monthly_breakdown || [];
  const riskFactors = xgbResult?.risk_factors || [];
  const prob = summary ? summary.avg_risk_probability : null;
  const pct = prob !== null ? Math.round(prob * 100) : null;
  const color = prob !== null ? riskColor(prob) : "#6B7280";
  const label = prob !== null ? riskLabel(prob) : "";

  const trendData = breakdown.map((m, i) => {
    const raw = String(m.month);
    let displayLabel;
    if (raw.match(/^\d{4}-\d{2}$/)) {
      const [year, mon] = raw.split("-");
      const names = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
      displayLabel = `${names[parseInt(mon, 10) - 1]} ${year.slice(2)}`;
    } else {
      displayLabel = raw || `M${i + 1}`;
    }
    return { month: displayLabel, probability: Math.round(m.risk_probability * 100) };
  });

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
          <Upload className="w-10 h-10 text-orange-400 mx-auto mb-4" />
          <p className="text-gray-700 font-semibold mb-2">No data file uploaded yet</p>
          <p className="text-gray-500 text-sm mb-6">Upload your CSV or Excel business data on the Documents page first.</p>
          <button onClick={() => navigate("/documents")} className="px-6 py-2.5 bg-orange-500 text-white text-sm font-medium rounded-xl hover:bg-orange-600 transition-colors">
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

      {loading && (
        <div className="flex items-center justify-center gap-3 p-10 bg-white rounded-xl shadow-sm border border-gray-100">
          <Loader2 className="w-6 h-6 text-orange-500 animate-spin" />
          <p className="text-gray-600 font-medium">Running XGBoost risk model on your data...</p>
        </div>
      )}

      {error && !loading && (
        <div className="flex items-center gap-3 p-4 bg-red-50 border border-red-200 rounded-xl text-red-700 text-sm">
          <AlertCircle className="w-5 h-5 flex-shrink-0" />
          {error}
          <button onClick={() => callApi(uploadedFile)} className="ml-auto text-xs underline">Retry</button>
        </div>
      )}

      {xgbResult && !loading && (
        <>
          {/* ── Business Profile + Risk Score ── */}
          <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-8">
            <div className="grid grid-cols-2 gap-8">

              {/* Left: Circular Gauge */}
              <div className="flex flex-col items-center justify-center">
                <h2 className="text-lg font-semibold text-gray-900 mb-6">Overall Risk Probability</h2>
                <div className="relative w-48 h-48 mb-4">
                  <svg className="transform -rotate-90" width="192" height="192">
                    <circle cx="96" cy="96" r="80" stroke="#E5E7EB" strokeWidth="16" fill="none" />
                    <circle cx="96" cy="96" r="80" stroke={color} strokeWidth="16" fill="none"
                      strokeDasharray={502} strokeDashoffset={502 - (502 * pct) / 100}
                      strokeLinecap="round" style={{ transition: "stroke-dashoffset 1s ease" }}
                    />
                  </svg>
                  <div className="absolute inset-0 flex flex-col items-center justify-center">
                    <p className="text-5xl font-bold" style={{ color }}>{pct}%</p>
                    <p className="text-sm text-gray-600 mt-1">Probability</p>
                  </div>
                </div>
                <div className="px-6 py-3 rounded-full font-bold text-white text-sm mb-6" style={{ backgroundColor: color }}>
                  {label}
                </div>
                {/* Gauge bar */}
                <div className="w-full">
                  <div className="flex justify-between text-xs text-gray-500 mb-1">
                    <span>Low</span><span>Medium</span><span>High</span>
                  </div>
                  <div className="relative h-3 bg-gradient-to-r from-green-500 via-yellow-500 to-red-500 rounded-full">
                    <div className="absolute top-1/2 -translate-y-1/2 w-5 h-5 bg-white border-2 rounded-full shadow"
                      style={{ left: `${Math.min(pct, 96)}%`, borderColor: color }}>
                      <div className="absolute -top-7 left-1/2 -translate-x-1/2 text-xs font-bold whitespace-nowrap" style={{ color }}>
                        {pct}%
                      </div>
                    </div>
                  </div>
                  <div className="flex justify-between text-xs text-gray-400 mt-1">
                    <span>0%</span><span>50%</span><span>100%</span>
                  </div>
                </div>
              </div>

              {/* Right: Business Context + Summary */}
              <div className="space-y-4">
                {/* Business profile */}
                {summary?.business_type && (
                  <div className="bg-gray-50 rounded-xl p-4 border border-gray-100">
                    <p className="text-xs font-semibold text-gray-500 uppercase mb-3">Business Profile</p>
                    <div className="grid grid-cols-2 gap-3">
                      <div className="flex items-center gap-2">
                        <Building2 className="w-4 h-4 text-gray-400" />
                        <div>
                          <p className="text-xs text-gray-500">Business Type</p>
                          <p className="text-sm font-semibold text-gray-900">{summary.business_type}</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <CreditCard className="w-4 h-4 text-gray-400" />
                        <div>
                          <p className="text-xs text-gray-500">Credit Score</p>
                          <p className="text-sm font-semibold text-gray-900">{summary.credit_score}</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <TrendingDown className="w-4 h-4 text-gray-400" />
                        <div>
                          <p className="text-xs text-gray-500">Debt-to-Income</p>
                          <p className="text-sm font-semibold text-gray-900">{summary.avg_debt_to_income_pct}%</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <AlertTriangle className="w-4 h-4 text-gray-400" />
                        <div>
                          <p className="text-xs text-gray-500">EMI Missed</p>
                          <p className={`text-sm font-semibold ${summary.total_emi_missed > 0 ? "text-red-600" : "text-green-600"}`}>
                            {summary.total_emi_missed} time(s)
                          </p>
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {/* Month summary */}
                <div className="grid grid-cols-3 gap-3">
                  <div className="bg-gray-50 rounded-lg p-3 border text-center">
                    <p className="text-xs text-gray-500">Months Analyzed</p>
                    <p className="text-2xl font-bold text-gray-900">{summary.total_months_analyzed}</p>
                  </div>
                  <div className="bg-red-50 rounded-lg p-3 border border-red-100 text-center">
                    <p className="text-xs text-gray-500">High Risk</p>
                    <p className="text-2xl font-bold text-red-600">{summary.high_risk_months}</p>
                  </div>
                  <div className="bg-green-50 rounded-lg p-3 border border-green-100 text-center">
                    <p className="text-xs text-gray-500">Low Risk</p>
                    <p className="text-2xl font-bold text-green-600">{summary.low_risk_months}</p>
                  </div>
                </div>

                {/* Avg financials */}
                {summary?.avg_monthly_sales && (
                  <div className="grid grid-cols-2 gap-3">
                    <div className="bg-blue-50 rounded-lg p-3 border border-blue-100">
                      <p className="text-xs text-gray-500">Avg Monthly Sales</p>
                      <p className="text-lg font-bold text-gray-900">
                        ₹{Number(summary.avg_monthly_sales).toLocaleString("en-IN")}
                      </p>
                    </div>
                    <div className="bg-orange-50 rounded-lg p-3 border border-orange-100">
                      <p className="text-xs text-gray-500">Avg Monthly Expense</p>
                      <p className="text-lg font-bold text-gray-900">
                        ₹{Number(summary.avg_monthly_expense).toLocaleString("en-IN")}
                      </p>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* ── Risk Factors (from actual data) ── */}
          {riskFactors.length > 0 && (
            <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-6">
              <h2 className="text-lg font-semibold text-gray-900 mb-4">Key Risk Factors Detected</h2>
              <div className="space-y-3">
                {riskFactors.map((f, i) => (
                  <div key={i} className={`flex items-start gap-4 p-4 rounded-xl border ${SEVERITY_STYLE[f.severity] || SEVERITY_STYLE.medium}`}>
                    <div className="w-7 h-7 rounded-full flex items-center justify-center font-bold text-white text-xs flex-shrink-0 mt-0.5"
                      style={{ backgroundColor: f.severity === "critical" ? "#EF4444" : f.severity === "high" ? "#F97316" : "#F59E0B" }}>
                      {i + 1}
                    </div>
                    <div className="flex-1">
                      <p className="text-sm font-semibold">{f.factor}</p>
                      <p className="text-sm mt-0.5">{f.value}</p>
                      <p className="text-xs mt-1 opacity-75">{f.contribution}</p>
                    </div>
                    <span className="text-xs font-semibold uppercase px-2 py-0.5 rounded-full bg-white/60">
                      {f.severity}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* ── Monthly Risk Trend ── */}
          <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-6">
            <h2 className="text-lg font-semibold text-gray-900 mb-1">Monthly Risk Probability Trend</h2>
            <p className="text-sm text-gray-600 mb-6">Risk probability per month from your uploaded data</p>
            <ResponsiveContainer width="100%" height={300}>
              <LineChart data={trendData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                <XAxis dataKey="month" stroke="#6B7280" style={{ fontSize: 12 }} />
                <YAxis stroke="#6B7280" style={{ fontSize: 12 }}
                  label={{ value: "Risk %", angle: -90, position: "insideLeft", style: { fontSize: 12 } }}
                  domain={[0, 100]} />
                <Tooltip
                  contentStyle={{ backgroundColor: "white", border: "1px solid #E5E7EB", borderRadius: "8px", fontSize: 12 }}
                  formatter={(value) => [`${value}%`, "Risk Probability"]}
                />
                <Line type="monotone" dataKey="probability" stroke="#EF4444" strokeWidth={3}
                  dot={{ fill: "#EF4444", r: 5 }} activeDot={{ r: 7 }} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </>
      )}
    </div>
  );
}