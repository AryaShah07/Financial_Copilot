import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { TrendingUp, Info, Target, Upload, AlertCircle, Loader2 } from "lucide-react";
import * as XLSX from "xlsx";
import {
  Area,
  ComposedChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from "recharts";
import { useUploadedFile } from "../context/FileContext";
import { useApi } from "../lib/api";

const LSTM_API = "http://localhost:5000/api/predict/lstm";

// Parses CSV or XLSX in the browser.
// Returns last 30 rows as [{ day: "01-15", sales: 45000 }, ...]
function parseFileForChart(file) {
  return new Promise((resolve) => {
    const ext = file.name.split(".").pop().toLowerCase();
    const reader = new FileReader();

    reader.onload = (e) => {
      let rows = [];

      if (ext === "csv") {
        const lines = e.target.result.trim().split("\n");
        const headers = lines[0].split(",").map((h) => h.trim().replace(/"/g, ""));
        const si = headers.findIndex((h) => h === "daily_sales");
        const di = headers.findIndex((h) => h === "date");
        if (si === -1) { resolve([]); return; }
        rows = lines.slice(1).filter(Boolean).map((line) => {
          const c = line.split(",");
          return { date: di !== -1 ? c[di]?.trim() : null, sales: parseFloat(c[si]) || 0 };
        });
      } else {
        // cellDates:true makes SheetJS return actual JS Date objects instead of serial numbers
        const wb = XLSX.read(e.target.result, { type: "array", cellDates: true });
        const ws = wb.Sheets[wb.SheetNames[0]];
        const json = XLSX.utils.sheet_to_json(ws, { defval: "" });
        rows = json.map((r) => {
          let dateStr = null;
          if (r["date"]) {
            const d = r["date"];
            // If SheetJS returned a JS Date object, format it as MM-DD
            if (d instanceof Date) {
              const mm = String(d.getMonth() + 1).padStart(2, "0");
              const dd = String(d.getDate()).padStart(2, "0");
              dateStr = `${mm}-${dd}`;
            } else {
              // Already a string like "2024-01-15"
              const s = String(d).trim();
              dateStr = s.length >= 10 ? s.slice(5, 10) : s;
            }
          }
          return { date: dateStr, sales: parseFloat(r["daily_sales"]) || 0 };
        });
      }

      const last30 = rows.slice(-30);
      resolve(
        last30.map((r, i) => ({
          day: i + 1,          // sequential: 1, 2, 3 ... 30
          sales: r.sales,
          lower: null,
          upper: null,
        }))
      );
    };

    if (ext === "csv") reader.readAsText(file);
    else reader.readAsArrayBuffer(file);
  });
}

export function Cashflow() {
  const navigate = useNavigate();
  const { uploadedFile, fileName, fileId, lstmResult, setLstmResult, lstmChartData, setLstmChartData } =
    useUploadedFile();
  const { authFetch } = useApi();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    // Run model if we have a file_id and no cached result
    if (fileId && !lstmResult) callApi(fileId, uploadedFile);
  }, [fileId]);

  const callApi = async (fid, file) => {
    setLoading(true);
    setError(null);

    // Parse chart data from local file if available, otherwise skip chart
    const historical = file ? await parseFileForChart(file) : [];

    // Send file_id only — backend reads from disk
    const formData = new FormData();
    formData.append("file_id", fid);

    try {
      const res = await authFetch(LSTM_API, { method: "POST", body: formData });
      const data = await res.json();

      if (data.status === "success") {
        const pred = data.prediction;
        setLstmResult(pred);
        setLstmChartData([
          ...historical,
          {
            day: historical.length > 0 ? historical.length + 1 : 31,
            sales: pred.mean,
            lower: pred.lower_90,
            upper: pred.upper_90,
            isForecast: true,
          },
        ]);
      } else {
        setError(data.message || "Prediction failed.");
      }
    } catch {
      setError("Cannot reach server. Make sure Flask is running on port 5000.");
    } finally {
      setLoading(false);
    }
  };

  // Show empty state only if no file_id AND no cached results
  if (!fileId && !lstmResult) {
    return (
      <div className="space-y-6 p-8 bg-gray-50 min-h-screen">
        <div className="bg-gradient-to-br from-[#14B8A6] via-teal-500 to-cyan-500 rounded-2xl p-8 text-white">
          <div className="flex items-center gap-4">
            <div className="w-14 h-14 bg-white/20 backdrop-blur-sm rounded-xl flex items-center justify-center">
              <TrendingUp className="w-7 h-7 text-white" />
            </div>
            <div>
              <h1 className="text-3xl font-bold">Cashflow Forecast</h1>
              <p className="text-teal-100 mt-1">AI-powered prediction for tomorrow's business sales</p>
              {fileName && <p className="text-teal-200 text-xs mt-1">File: {fileName}</p>}
            </div>
          </div>
        </div>
        <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-12 text-center">
          <div className="w-16 h-16 bg-teal-50 rounded-xl flex items-center justify-center mx-auto mb-4">
            <Upload className="w-8 h-8 text-[#14B8A6]" />
          </div>
          <p className="text-gray-700 font-semibold mb-2">No data file uploaded yet</p>
          <p className="text-gray-500 text-sm mb-6">
            Upload your CSV or Excel business data file on the Documents page first.
          </p>
          <button
            onClick={() => navigate("/documents")}
            className="px-6 py-2.5 bg-[#14B8A6] text-white text-sm font-medium rounded-xl hover:bg-teal-600 transition-colors"
          >
            Go to Documents
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6 p-8 bg-gray-50 min-h-screen">

      <div className="bg-gradient-to-br from-[#14B8A6] via-teal-500 to-cyan-500 rounded-2xl p-8 text-white">
        <div className="flex items-center gap-4">
          <div className="w-14 h-14 bg-white/20 backdrop-blur-sm rounded-xl flex items-center justify-center">
            <TrendingUp className="w-7 h-7 text-white" />
          </div>
          <div>
            <h1 className="text-3xl font-bold">Cashflow Forecast</h1>
            <p className="text-teal-100 mt-1">AI-powered prediction for tomorrow's business sales</p>
          </div>
        </div>
      </div>

      {loading && (
        <div className="flex items-center justify-center gap-3 p-10 bg-white rounded-xl shadow-sm border border-gray-100">
          <Loader2 className="w-6 h-6 text-[#14B8A6] animate-spin" />
          <p className="text-gray-600 font-medium">Running LSTM model on your data...</p>
        </div>
      )}

      {error && !loading && (
        <div className="flex items-center gap-3 p-4 bg-red-50 border border-red-200 rounded-xl text-red-700 text-sm">
          <AlertCircle className="w-5 h-5 flex-shrink-0" />
          {error}
          <button onClick={() => callApi(fileId, uploadedFile)} className="ml-auto text-xs underline">
            Retry
          </button>
        </div>
      )}

      {lstmResult && !loading && (
        <>
          {/* Prediction Cards */}
          <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-6">
            <div className="grid grid-cols-3 gap-6">
              <div className="bg-gradient-to-br from-teal-50 to-cyan-50 rounded-xl p-6 border border-teal-100">
                <div className="flex items-center gap-2 mb-2">
                  <Target className="w-5 h-5 text-[#14B8A6]" />
                  <h3 className="text-sm font-medium text-gray-600">Predicted Sales (Tomorrow)</h3>
                </div>
                <p className="text-4xl font-bold text-gray-900 mb-1">
                  ₹{lstmResult.mean.toLocaleString("en-IN")}
                </p>
                <p className="text-sm text-gray-600">Based on your uploaded data</p>
              </div>

              <div className="bg-gradient-to-br from-blue-50 to-indigo-50 rounded-xl p-6 border border-blue-100">
                <div className="flex items-center gap-2 mb-2">
                  <Info className="w-5 h-5 text-[#1E3A8A]" />
                  <h3 className="text-sm font-medium text-gray-600">Confidence Interval</h3>
                </div>
                <p className="text-2xl font-bold text-gray-900 mb-1">
                  ₹{lstmResult.lower_90.toLocaleString("en-IN")} – ₹{lstmResult.upper_90.toLocaleString("en-IN")}
                </p>
                <p className="text-sm text-gray-600">90% confidence range</p>
              </div>

              <div className="bg-gradient-to-br from-purple-50 to-pink-50 rounded-xl p-6 border border-purple-100">
                <div className="flex items-center gap-2 mb-2">
                  <Info className="w-5 h-5 text-purple-600" />
                  <h3 className="text-sm font-medium text-gray-600">Prediction Accuracy</h3>
                </div>
                <p className="text-4xl font-bold text-gray-900 mb-1">86%</p>
                <p className="text-sm text-gray-600">High confidence</p>
              </div>
            </div>
          </div>

          {/* Chart */}
          <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-6">
            <div className="mb-6">
              <h2 className="text-lg font-semibold text-gray-900 mb-1">Sales Forecast</h2>
              <p className="text-sm text-gray-600">
                Past {lstmChartData.length - 1} days historical sales + Tomorrow's AI prediction with confidence band
              </p>
            </div>

            <ResponsiveContainer width="100%" height={350}>
              <ComposedChart data={lstmChartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                <XAxis
                  dataKey="day"
                  stroke="#6B7280"
                  style={{ fontSize: 10 }}
                  interval={4}
                  tick={{ fill: "#6B7280", fontSize: 10 }}
                  label={{ value: "Day", position: "insideBottom", offset: -5, style: { fontSize: 12 } }}
                />
                <YAxis
                  stroke="#6B7280"
                  style={{ fontSize: 12 }}
                  tickFormatter={(v) => `₹${(v / 1000).toFixed(0)}k`}
                  label={{ value: "Sales (₹)", angle: -90, position: "insideLeft", style: { fontSize: 12 } }}
                />
                <Tooltip
                  contentStyle={{ backgroundColor: "white", border: "1px solid #E5E7EB", borderRadius: "8px", fontSize: 12 }}
                  formatter={(value, name) => {
                    if (value == null) return null;
                    return [`₹${Number(value).toLocaleString("en-IN")}`, name];
                  }}
                />
                <Area type="monotone" dataKey="upper" stroke="none" fill="#14B8A6" fillOpacity={0.2} name="Upper bound" />
                <Area type="monotone" dataKey="lower" stroke="none" fill="#ffffff" fillOpacity={1} name="Lower bound" />
                <Line
                  type="monotone"
                  dataKey="sales"
                  stroke="#1E3A8A"
                  strokeWidth={2.5}
                  dot={false}
                  name="Historical Sales"
                  connectNulls={false}
                />
                <Line
                  type="monotone"
                  dataKey={(d) => (d.isForecast ? d.sales : null)}
                  stroke="#14B8A6"
                  strokeWidth={3}
                  strokeDasharray="5 5"
                  dot={{ fill: "#14B8A6", r: 6 }}
                  name="Tomorrow Prediction"
                />
              </ComposedChart>
            </ResponsiveContainer>

            <div className="flex items-center justify-center gap-6 mt-4 text-sm">
              <div className="flex items-center gap-2">
                <div className="w-8 h-0.5 bg-[#1E3A8A]"></div>
                <span className="text-gray-600">Past 30 Days</span>
              </div>
              <div className="flex items-center gap-2">
                <div className="w-8 h-0.5 bg-[#14B8A6] border-dashed"></div>
                <span className="text-gray-600">Tomorrow Prediction</span>
              </div>
              <div className="flex items-center gap-2">
                <div className="w-8 h-3 bg-[#14B8A6] opacity-20"></div>
                <span className="text-gray-600">Confidence Interval</span>
              </div>
            </div>
          </div>

          {/* Key Factors */}
          <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-6">
            <h2 className="text-lg font-semibold text-gray-900 mb-4">Key Factors Influencing Forecast</h2>
            <div className="grid grid-cols-3 gap-4">
              <div className="flex items-start gap-3 p-4 bg-blue-50 rounded-lg border border-blue-100">
                <div className="w-8 h-8 bg-[#1E3A8A] rounded-full flex items-center justify-center flex-shrink-0 mt-0.5">
                  <span className="text-white text-sm font-bold">1</span>
                </div>
                <div>
                  <p className="text-sm font-medium text-gray-900">30-day sales trend</p>
                  <p className="text-xs text-gray-600 mt-1">Rolling average used as baseline</p>
                </div>
              </div>
              <div className="flex items-start gap-3 p-4 bg-teal-50 rounded-lg border border-teal-100">
                <div className="w-8 h-8 bg-[#14B8A6] rounded-full flex items-center justify-center flex-shrink-0 mt-0.5">
                  <span className="text-white text-sm font-bold">2</span>
                </div>
                <div>
                  <p className="text-sm font-medium text-gray-900">Expense and inventory patterns</p>
                  <p className="text-xs text-gray-600 mt-1">Correlated with sales movement</p>
                </div>
              </div>
              <div className="flex items-start gap-3 p-4 bg-purple-50 rounded-lg border border-purple-100">
                <div className="w-8 h-8 bg-purple-600 rounded-full flex items-center justify-center flex-shrink-0 mt-0.5">
                  <span className="text-white text-sm font-bold">3</span>
                </div>
                <div>
                  <p className="text-sm font-medium text-gray-900">Weekend and festival flags</p>
                  <p className="text-xs text-gray-600 mt-1">Seasonal demand patterns</p>
                </div>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
