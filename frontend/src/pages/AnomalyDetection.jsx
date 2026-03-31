import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { AlertTriangle, TrendingUp, Activity, Upload, AlertCircle, Loader2 } from "lucide-react";
import { useUploadedFile } from "../context/FileContext";

const ANOMALY_API = "http://localhost:5000/api/predict/anomaly";

// Derive what type of anomaly this day represents based on its financial values
function getAnomalyCategory(row) {
  if (row.cashflow_ratio > 3.0) return "Sales Spike";
  if (row.cashflow_ratio < 0.8) return "Expense Spike";
  if (row.daily_sales > 60000) return "High Revenue";
  if (row.daily_expense > 35000) return "High Expense";
  return "Unusual Activity";
}
// score from model: positive = normal, negative = anomaly
// We invert and normalize so higher display score = more anomalous
function displayScore(severityScore) {
  // clamp to [-0.2, 0.2] range typical for IsolationForest, then invert
  const clamped = Math.max(-0.2, Math.min(0.2, severityScore));
  const normalized = (0.2 - clamped) / 0.4; // 0 = normal, 1 = most anomalous
  return Math.round(normalized * 100) / 100;
}

export function AnomalyDetection() {
  const navigate = useNavigate();
  const { uploadedFile, fileName, isoResult, setIsoResult } = useUploadedFile();

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (uploadedFile && !isoResult) callApi(uploadedFile);
  }, [uploadedFile]);

  const callApi = async (file) => {
    setLoading(true);
    setError(null);
    const formData = new FormData();
    formData.append("file", file);
    try {
      const res = await fetch(ANOMALY_API, { method: "POST", body: formData });
      const data = await res.json();
      if (data.status === "success") {
        setIsoResult(data);
      } else {
        setError(data.message || "Anomaly detection failed.");
      }
    } catch {
      setError("Cannot reach server. Make sure Flask is running on port 5000.");
    } finally {
      setLoading(false);
    }
  };

  const summary = isoResult?.summary;
  const allRows = isoResult?.daily_breakdown || [];
  // Show only anomaly rows in the table (anomaly === 1), sorted by severity score ascending
  const anomalyRows = allRows
    .filter((r) => r.anomaly === 1)
    .sort((a, b) => a.severity_score - b.severity_score);

  // No file + no cached result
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
            <AlertTriangle className="w-7 h-7 text-white" />
          </div>
          <div>
            <h1 className="text-3xl font-bold">Financial Anomaly Detection</h1>
            <p className="text-orange-100 mt-1">AI-powered detection of unusual financial activity</p>
            {fileName && <p className="text-orange-200 text-xs mt-1">File: {fileName}</p>}
          </div>
        </div>
      </div>

      {/* Loading */}
      {loading && (
        <div className="flex items-center justify-center gap-3 p-10 bg-white rounded-xl shadow-sm border border-gray-100">
          <Loader2 className="w-6 h-6 text-orange-500 animate-spin" />
          <p className="text-gray-600 font-medium">Running Isolation Forest model...</p>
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
      {isoResult && !loading && (
        <>
          {/* Summary Cards */}
          <div className="grid grid-cols-3 gap-6">
            <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-6">
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 bg-blue-100 rounded-xl flex items-center justify-center">
                  <Activity className="w-6 h-6 text-blue-600" />
                </div>
                <div>
                  <p className="text-sm text-gray-600">Total Transactions</p>
                  <p className="text-3xl font-bold text-gray-900">
                    {summary.total_days_analyzed.toLocaleString()}
                  </p>
                </div>
              </div>
            </div>

            <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-6">
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 bg-red-100 rounded-xl flex items-center justify-center">
                  <AlertTriangle className="w-6 h-6 text-red-600" />
                </div>
                <div>
                  <p className="text-sm text-gray-600">Anomalies Detected</p>
                  <p className="text-3xl font-bold text-red-600">
                    {summary.anomaly_days}
                  </p>
                </div>
              </div>
            </div>

            <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-6">
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 bg-amber-100 rounded-xl flex items-center justify-center">
                  <TrendingUp className="w-6 h-6 text-amber-600" />
                </div>
                <div>
                  <p className="text-sm text-gray-600">Anomaly Rate</p>
                  <p className="text-3xl font-bold text-amber-600">
                    {summary.anomaly_rate_pct}%
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Anomaly Table */}
          <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
            {/* Table Header — matches original design */}
            <div className="grid grid-cols-12 gap-4 px-6 py-4 bg-gray-50 border-b border-gray-200">
              <div className="col-span-2 text-xs font-semibold text-gray-700 uppercase">Date</div>
              <div className="col-span-2 text-xs font-semibold text-gray-700 uppercase">Category</div>
              <div className="col-span-2 text-xs font-semibold text-gray-700 uppercase">Amount</div>
              <div className="col-span-3 text-xs font-semibold text-gray-700 uppercase">Anomaly Score</div>
              <div className="col-span-3 text-xs font-semibold text-gray-700 uppercase">Status</div>
            </div>

            {anomalyRows.length === 0 ? (
              <div className="px-6 py-10 text-center text-gray-500 text-sm">
                No anomalies detected in the uploaded data.
              </div>
            ) : (
              anomalyRows.map((row, idx) => {
                const score = displayScore(row.severity_score);
                const category = getAnomalyCategory(row);
                // Show the most relevant amount for the anomaly type
                const amount = row.cashflow_ratio < 0.8
                  ? row.daily_expense
                  : row.daily_sales;
                return (
                  <div
                    key={idx}
                    className="grid grid-cols-12 gap-4 px-6 py-4 border-b border-gray-100 hover:bg-gray-50 transition-colors"
                  >
                    <div className="col-span-2 text-sm text-gray-900">{row.date}</div>
                    <div className="col-span-2">
                      <span className="inline-block px-3 py-1 bg-blue-100 text-blue-700 text-xs font-medium rounded-full">
                        {category}
                      </span>
                    </div>
                    <div className="col-span-2 text-sm font-semibold text-gray-900">
                      ₹{amount.toLocaleString("en-IN")}
                    </div>
                    <div className="col-span-3">
                      <div className="flex items-center gap-2">
                        <div className="flex-1 bg-gray-200 rounded-full h-2">
                          <div
                            className="bg-red-500 h-2 rounded-full"
                            style={{ width: `${score * 100}%` }}
                          />
                        </div>
                        <span className="text-sm font-semibold text-red-600">
                          {score.toFixed(2)}
                        </span>
                      </div>
                    </div>
                    <div className="col-span-3">
                      <span className="inline-flex items-center gap-2 px-3 py-1 bg-red-100 text-red-700 text-xs font-medium rounded-full">
                        <AlertTriangle className="w-3 h-3" />
                        Anomaly
                      </span>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </>
      )}
    </div>
  );
}
