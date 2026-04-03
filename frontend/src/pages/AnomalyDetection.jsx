import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  AlertTriangle, TrendingUp, TrendingDown, Activity,
  Upload, AlertCircle, Loader2, DollarSign, Wallet,
} from "lucide-react";
import { useUploadedFile } from "../context/FileContext";
import { useApi } from "../lib/api";

const ANOMALY_API = "http://localhost:5000/api/predict/anomaly";

// Classify anomaly type and return display config
function classifyAnomaly(row) {
  if (row.cashflow_ratio < 0.5)
    return { label: "Expense Spike", color: "bg-red-100 text-red-700", icon: TrendingUp, dot: "bg-red-500" };
  if (row.cashflow_ratio > 4.0)
    return { label: "Sales Spike", color: "bg-purple-100 text-purple-700", icon: TrendingUp, dot: "bg-purple-500" };
  if (row.daily_sales < 5000)
    return { label: "Sales Crash", color: "bg-orange-100 text-orange-700", icon: TrendingDown, dot: "bg-orange-500" };
  if (row.daily_expense > 40000)
    return { label: "High Expense", color: "bg-amber-100 text-amber-700", icon: DollarSign, dot: "bg-amber-500" };
  if (row.emi_missed_flag === 1)
    return { label: "EMI Missed", color: "bg-red-100 text-red-700", icon: AlertTriangle, dot: "bg-red-500" };
  return { label: "Unusual Activity", color: "bg-gray-100 text-gray-700", icon: Activity, dot: "bg-gray-500" };
}

// Invert IsolationForest score so higher = more anomalous for display
function displayScore(s) {
  const clamped = Math.max(-0.2, Math.min(0.2, s));
  return Math.round(((0.2 - clamped) / 0.4) * 100) / 100;
}

export function AnomalyDetection() {
  const navigate = useNavigate();
  const { uploadedFile, fileName, isoResult, setIsoResult } = useUploadedFile();
  const { authFetch } = useApi();

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    // Force re-fetch if cached result is from old schema (missing 'reason' field)
    const isStale = isoResult && isoResult.daily_breakdown?.length > 0
      && !isoResult.daily_breakdown[0].hasOwnProperty("reason");
    if (isStale) {
      setIsoResult(null);
      return;
    }
    if (uploadedFile && !isoResult) callApi(uploadedFile);
  }, [uploadedFile, isoResult]);

  const callApi = async (file) => {
    setLoading(true);
    setError(null);
    const formData = new FormData();
    formData.append("file", file);
    try {
      const res = await authFetch(ANOMALY_API, { method: "POST", body: formData });
      const data = await res.json();
      if (data.status === "success") setIsoResult(data);
      else setError(data.message || "Anomaly detection failed.");
    } catch {
      setError("Cannot reach server. Make sure backend is running on port 5000.");
    } finally {
      setLoading(false);
    }
  };

  const summary = isoResult?.summary;
  const allRows = isoResult?.daily_breakdown || [];
  const anomalyRows = allRows
    .filter((r) => r.anomaly === 1)
    .sort((a, b) => a.severity_score - b.severity_score); // most severe first

  if (!uploadedFile && !isoResult) {
    return (
      <div className="space-y-6 p-8 bg-gray-50 min-h-screen">
        <div className="bg-gradient-to-br from-amber-500 via-orange-500 to-red-500 rounded-2xl p-8 text-white">
          <div className="flex items-center gap-4">
            <div className="w-14 h-14 bg-white/20 backdrop-blur-sm rounded-xl flex items-center justify-center">
              <AlertTriangle className="w-7 h-7 text-white" />
            </div>
            <div>
              <h1 className="text-3xl font-bold">Financial Anomaly Detection</h1>
              <p className="text-orange-100 mt-1">AI-powered detection of unusual financial activity</p>
            </div>
          </div>
        </div>
        <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-12 text-center">
          <Upload className="w-10 h-10 text-orange-400 mx-auto mb-4" />
          <p className="text-gray-700 font-semibold mb-2">No data file uploaded yet</p>
          <p className="text-gray-500 text-sm mb-6">Upload your CSV or Excel business data on the Documents page first.</p>
          <button onClick={() => navigate("/documents")}
            className="px-6 py-2.5 bg-orange-500 text-white text-sm font-medium rounded-xl hover:bg-orange-600 transition-colors">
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
            <AlertTriangle className="w-7 h-7 text-white" />
          </div>
          <div>
            <h1 className="text-3xl font-bold">Financial Anomaly Detection</h1>
            <p className="text-orange-100 mt-1">AI-powered detection of unusual financial activity</p>
            {fileName && <p className="text-orange-200 text-xs mt-1">File: {fileName}</p>}
          </div>
        </div>
      </div>

      {loading && (
        <div className="flex items-center justify-center gap-3 p-10 bg-white rounded-xl shadow-sm border border-gray-100">
          <Loader2 className="w-6 h-6 text-orange-500 animate-spin" />
          <p className="text-gray-600 font-medium">Running Isolation Forest model on your data...</p>
        </div>
      )}

      {error && !loading && (
        <div className="flex items-center gap-3 p-4 bg-red-50 border border-red-200 rounded-xl text-red-700 text-sm">
          <AlertCircle className="w-5 h-5 flex-shrink-0" />
          {error}
          <button onClick={() => callApi(uploadedFile)} className="ml-auto text-xs underline">Retry</button>
        </div>
      )}

      {isoResult && !loading && (
        <>
          {/* ── Summary Cards ── */}
          <div className="grid grid-cols-4 gap-4">
            <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-5 flex items-center gap-4">
              <div className="w-11 h-11 bg-blue-100 rounded-xl flex items-center justify-center">
                <Activity className="w-5 h-5 text-blue-600" />
              </div>
              <div>
                <p className="text-xs text-gray-500">Days Analyzed</p>
                <p className="text-2xl font-bold text-gray-900">{summary.total_days_analyzed}</p>
              </div>
            </div>

            <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-5 flex items-center gap-4">
              <div className="w-11 h-11 bg-red-100 rounded-xl flex items-center justify-center">
                <AlertTriangle className="w-5 h-5 text-red-600" />
              </div>
              <div>
                <p className="text-xs text-gray-500">Anomalies Found</p>
                <p className="text-2xl font-bold text-red-600">{summary.anomaly_days}</p>
              </div>
            </div>

            <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-5 flex items-center gap-4">
              <div className="w-11 h-11 bg-amber-100 rounded-xl flex items-center justify-center">
                <TrendingUp className="w-5 h-5 text-amber-600" />
              </div>
              <div>
                <p className="text-xs text-gray-500">Anomaly Rate</p>
                <p className="text-2xl font-bold text-amber-600">{summary.anomaly_rate_pct}%</p>
              </div>
            </div>

            <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-5 flex items-center gap-4">
              <div className="w-11 h-11 bg-orange-100 rounded-xl flex items-center justify-center">
                <Wallet className="w-5 h-5 text-orange-600" />
              </div>
              <div>
                <p className="text-xs text-gray-500">EMI Misses</p>
                <p className="text-2xl font-bold text-orange-600">
                  {summary.emi_misses_on_anomaly_days ?? 0}
                </p>
              </div>
            </div>
          </div>

          {/* ── Anomaly Type Breakdown ── */}
          {(summary.sales_crashes > 0 || summary.sales_spikes > 0 || summary.expense_spikes > 0) && (
            <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-6">
              <h2 className="text-base font-semibold text-gray-900 mb-4">Anomaly Breakdown by Type</h2>
              <div className="flex gap-4 flex-wrap">
                {summary.sales_crashes > 0 && (
                  <div className="flex items-center gap-2 px-4 py-2 bg-orange-50 border border-orange-200 rounded-xl">
                    <TrendingDown className="w-4 h-4 text-orange-600" />
                    <span className="text-sm font-medium text-orange-700">
                      {summary.sales_crashes} Sales Crash{summary.sales_crashes > 1 ? "es" : ""}
                    </span>
                  </div>
                )}
                {summary.sales_spikes > 0 && (
                  <div className="flex items-center gap-2 px-4 py-2 bg-purple-50 border border-purple-200 rounded-xl">
                    <TrendingUp className="w-4 h-4 text-purple-600" />
                    <span className="text-sm font-medium text-purple-700">
                      {summary.sales_spikes} Sales Spike{summary.sales_spikes > 1 ? "s" : ""}
                    </span>
                  </div>
                )}
                {summary.expense_spikes > 0 && (
                  <div className="flex items-center gap-2 px-4 py-2 bg-red-50 border border-red-200 rounded-xl">
                    <DollarSign className="w-4 h-4 text-red-600" />
                    <span className="text-sm font-medium text-red-700">
                      {summary.expense_spikes} Expense Spike{summary.expense_spikes > 1 ? "s" : ""}
                    </span>
                  </div>
                )}
                {summary.emi_misses_on_anomaly_days > 0 && (
                  <div className="flex items-center gap-2 px-4 py-2 bg-red-50 border border-red-200 rounded-xl">
                    <AlertTriangle className="w-4 h-4 text-red-600" />
                    <span className="text-sm font-medium text-red-700">
                      {summary.emi_misses_on_anomaly_days} EMI Miss{summary.emi_misses_on_anomaly_days > 1 ? "es" : ""}
                    </span>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ── Anomaly Cards ── */}
          <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
            <div className="px-6 py-4 border-b border-gray-100 flex items-center justify-between bg-gray-50/60">
              <div>
                <h2 className="text-sm font-semibold text-gray-900">Detected Anomalies</h2>
                <p className="text-xs text-gray-400 mt-0.5">{anomalyRows.length} flagged days · sorted by severity</p>
              </div>
              <span className="text-xs font-medium px-3 py-1 bg-red-50 text-red-600 border border-red-100 rounded-full">
                {anomalyRows.length} Flags
              </span>
            </div>

            {anomalyRows.length === 0 ? (
              <div className="px-6 py-16 text-center text-gray-400 text-sm">
                No anomalies detected in the uploaded data.
              </div>
            ) : (
              <div className="divide-y divide-gray-100">
                {anomalyRows.map((row, idx) => {
                  const score = displayScore(row.severity_score);
                  const type = classifyAnomaly(row);
                  const TypeIcon = type.icon;
                  const scoreColor = score >= 0.6 ? "text-red-600" : score >= 0.4 ? "text-amber-500" : "text-yellow-500";
                  const barColor = score >= 0.6 ? "bg-red-500" : score >= 0.4 ? "bg-amber-400" : "bg-yellow-400";

                  return (
                    <div key={idx} className="px-6 py-5 hover:bg-gray-50/70 transition-colors group">
                      <div className="flex items-start gap-5">

                        {/* Left accent bar */}
                        <div className={`w-1 self-stretch rounded-full flex-shrink-0 ${type.dot}`} />

                        {/* Main content */}
                        <div className="flex-1 min-w-0 space-y-3">

                          {/* Row 1: date + badges */}
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-sm font-bold text-gray-800 tabular-nums">{row.date}</span>
                            <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold ${type.color}`}>
                              <TypeIcon className="w-3 h-3" />
                              {type.label}
                            </span>
                            {row.emi_missed_flag === 1 && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-red-100 text-red-700 rounded-full text-xs font-medium">
                                <AlertTriangle className="w-3 h-3" /> EMI Missed
                              </span>
                            )}
                            {row.bounce_transaction_count > 0 && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-amber-100 text-amber-700 rounded-full text-xs font-medium">
                                {row.bounce_transaction_count} Bounce{row.bounce_transaction_count > 1 ? "s" : ""}
                              </span>
                            )}
                          </div>

                          {/* Row 2: reason */}
                          <p className="text-xs text-gray-500 leading-relaxed">{row.reason}</p>

                          {/* Row 3: metrics */}
                          <div className="grid grid-cols-4 gap-2">
                            {[
                              { label: "Daily Sales", value: `₹${(row.daily_sales || 0).toLocaleString("en-IN")}`, color: "text-gray-800" },
                              { label: "Daily Expense", value: `₹${(row.daily_expense || 0).toLocaleString("en-IN")}`, color: "text-gray-800" },
                              { label: "Cashflow Ratio", value: `${(row.cashflow_ratio || 0).toFixed(2)}x`, color: row.cashflow_ratio < 1 ? "text-red-600" : "text-emerald-600" },
                              { label: "Bank Balance", value: `₹${(row.bank_balance_end_of_day || 0).toLocaleString("en-IN")}`, color: "text-gray-800" },
                            ].map((m) => (
                              <div key={m.label} className="bg-white border border-gray-100 rounded-xl px-3 py-2.5 shadow-sm">
                                <p className="text-[10px] text-gray-400 uppercase tracking-wide mb-0.5">{m.label}</p>
                                <p className={`text-sm font-semibold ${m.color}`}>{m.value}</p>
                              </div>
                            ))}
                          </div>
                        </div>

                        {/* Score badge */}
                        <div className="flex-shrink-0 flex flex-col items-center gap-1.5 pt-0.5">
                          <p className="text-[10px] text-gray-400 uppercase tracking-wide">Score</p>
                          <div className={`text-xl font-black tabular-nums ${scoreColor}`}>
                            {score.toFixed(2)}
                          </div>
                          <div className="w-14 bg-gray-100 rounded-full h-1.5">
                            <div className={`${barColor} h-1.5 rounded-full transition-all`} style={{ width: `${score * 100}%` }} />
                          </div>
                        </div>

                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
