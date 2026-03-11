import { useState } from "react";
import {
  ChevronDown,
  ChevronUp,
  AlertTriangle,
  TrendingUp,
  Activity,
} from "lucide-react";
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  ResponsiveContainer,
  ReferenceLine,
} from "recharts";

// Isolation Forest Model Output
const anomalies = [
  {
    id: 1,
    date: "Jan 12, 2026",
    category: "Expense",
    amount: 42000,
    normalAverage: 11200,
    deviation: 3.8,
    anomalyScore: 0.92,
    chartData: [
      { day: 1, amount: 10800 },
      { day: 2, amount: 11500 },
      { day: 3, amount: 11000 },
      { day: 4, amount: 42000, isAnomaly: true },
    ],
  },
  {
    id: 2,
    date: "Jan 15, 2026",
    category: "Sales",
    amount: 2100,
    normalAverage: 45000,
    deviation: 21.4,
    anomalyScore: 0.88,
    chartData: [
      { day: 1, amount: 44000 },
      { day: 2, amount: 46000 },
      { day: 3, amount: 45500 },
      { day: 4, amount: 2100, isAnomaly: true },
    ],
  },
  {
    id: 3,
    date: "Jan 17, 2026",
    category: "Inventory",
    amount: 80000,
    normalAverage: 25000,
    deviation: 3.2,
    anomalyScore: 0.85,
    chartData: [
      { day: 1, amount: 24000 },
      { day: 2, amount: 26000 },
      { day: 3, amount: 25500 },
      { day: 4, amount: 80000, isAnomaly: true },
    ],
  },
  {
    id: 4,
    date: "Jan 20, 2026",
    category: "Marketing",
    amount: 55000,
    normalAverage: 18000,
    deviation: 3.1,
    anomalyScore: 0.81,
    chartData: [
      { day: 1, amount: 17500 },
      { day: 2, amount: 18500 },
      { day: 3, amount: 18000 },
      { day: 4, amount: 55000, isAnomaly: true },
    ],
  },
  {
    id: 5,
    date: "Jan 22, 2026",
    category: "Utilities",
    amount: 32000,
    normalAverage: 9000,
    deviation: 3.6,
    anomalyScore: 0.79,
    chartData: [
      { day: 1, amount: 8800 },
      { day: 2, amount: 9200 },
      { day: 3, amount: 9000 },
      { day: 4, amount: 32000, isAnomaly: true },
    ],
  },
  {
    id: 6,
    date: "Jan 25, 2026",
    category: "Revenue",
    amount: 5000,
    normalAverage: 50000,
    deviation: 10.0,
    anomalyScore: 0.94,
    chartData: [
      { day: 1, amount: 49000 },
      { day: 2, amount: 51000 },
      { day: 3, amount: 50500 },
      { day: 4, amount: 5000, isAnomaly: true },
    ],
  },
  {
    id: 7,
    date: "Jan 28, 2026",
    category: "Payroll",
    amount: 95000,
    normalAverage: 60000,
    deviation: 1.6,
    anomalyScore: 0.76,
    chartData: [
      { day: 1, amount: 59000 },
      { day: 2, amount: 61000 },
      { day: 3, amount: 60500 },
      { day: 4, amount: 95000, isAnomaly: true },
    ],
  },
  {
    id: 8,
    date: "Feb 02, 2026",
    category: "Office Supplies",
    amount: 28000,
    normalAverage: 8500,
    deviation: 3.3,
    anomalyScore: 0.84,
    chartData: [
      { day: 1, amount: 8200 },
      { day: 2, amount: 8800 },
      { day: 3, amount: 8500 },
      { day: 4, amount: 28000, isAnomaly: true },
    ],
  },
  {
    id: 9,
    date: "Feb 05, 2026",
    category: "Travel",
    amount: 45000,
    normalAverage: 12000,
    deviation: 3.8,
    anomalyScore: 0.87,
    chartData: [
      { day: 1, amount: 11500 },
      { day: 2, amount: 12500 },
      { day: 3, amount: 12000 },
      { day: 4, amount: 45000, isAnomaly: true },
    ],
  },
  {
    id: 10,
    date: "Feb 08, 2026",
    category: "Consulting",
    amount: 75000,
    normalAverage: 30000,
    deviation: 2.5,
    anomalyScore: 0.78,
    chartData: [
      { day: 1, amount: 29000 },
      { day: 2, amount: 31000 },
      { day: 3, amount: 30500 },
      { day: 4, amount: 75000, isAnomaly: true },
    ],
  },
  {
    id: 11,
    date: "Feb 12, 2026",
    category: "Insurance",
    amount: 48000,
    normalAverage: 15000,
    deviation: 3.2,
    anomalyScore: 0.83,
    chartData: [
      { day: 1, amount: 14500 },
      { day: 2, amount: 15500 },
      { day: 3, amount: 15000 },
      { day: 4, amount: 48000, isAnomaly: true },
    ],
  },
  {
    id: 12,
    date: "Feb 15, 2026",
    category: "Equipment",
    amount: 120000,
    normalAverage: 35000,
    deviation: 3.4,
    anomalyScore: 0.91,
    chartData: [
      { day: 1, amount: 34000 },
      { day: 2, amount: 36000 },
      { day: 3, amount: 35500 },
      { day: 4, amount: 120000, isAnomaly: true },
    ],
  },
];

const totalTransactions = 23400;
const anomaliesDetected = anomalies.length;
const anomalyRate = ((anomaliesDetected / totalTransactions) * 100).toFixed(2);

export function AnomalyDetection() {
  const [expandedId, setExpandedId] = useState(null);

  const toggleExpand = (id) => {
    setExpandedId(expandedId === id ? null : id);
  };

  return (
    <div className="space-y-6 p-8 bg-gray-50 min-h-screen">
      {/* Page Header */}
      <div className="bg-gradient-to-br from-amber-500 via-orange-500 to-red-500 rounded-2xl p-8 text-white">
        <div className="flex items-center gap-4">
          <div className="w-14 h-14 bg-white/20 backdrop-blur-sm rounded-xl flex items-center justify-center">
            <AlertTriangle className="w-7 h-7 text-white" />
          </div>
          <div>
            <h1 className="text-3xl font-bold">Financial Anomaly Detection</h1>
            <p className="text-orange-100 mt-1">
              AI-powered detection of unusual financial activity
            </p>
          </div>
        </div>
      </div>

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
                {totalTransactions.toLocaleString()}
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
                {anomaliesDetected}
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
                {anomalyRate}%
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Anomaly Table */}
      <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
        {/* Table Header */}
        <div className="grid grid-cols-12 gap-4 px-6 py-4 bg-gray-50 border-b border-gray-200">
          <div className="col-span-2 text-xs font-semibold text-gray-700 uppercase">
            Date
          </div>
          <div className="col-span-2 text-xs font-semibold text-gray-700 uppercase">
            Category
          </div>
          <div className="col-span-2 text-xs font-semibold text-gray-700 uppercase">
            Amount
          </div>
          <div className="col-span-2 text-xs font-semibold text-gray-700 uppercase">
            Anomaly Score
          </div>
          <div className="col-span-3 text-xs font-semibold text-gray-700 uppercase">
            Status
          </div>
          <div className="col-span-1"></div>
        </div>

        {/* Table Rows */}
        {anomalies.map((anomaly) => (
          <div key={anomaly.id}>
            {/* Main Row */}
            <div
              className="grid grid-cols-12 gap-4 px-6 py-4 border-b border-gray-100 hover:bg-gray-50 cursor-pointer transition-colors"
              onClick={() => toggleExpand(anomaly.id)}
            >
              <div className="col-span-2 text-sm text-gray-900">
                {anomaly.date}
              </div>
              <div className="col-span-2">
                <span className="inline-block px-3 py-1 bg-blue-100 text-blue-700 text-xs font-medium rounded-full">
                  {anomaly.category}
                </span>
              </div>
              <div className="col-span-2 text-sm font-semibold text-gray-900">
                ₹{anomaly.amount.toLocaleString()}
              </div>
              <div className="col-span-2">
                <div className="flex items-center gap-2">
                  <div className="flex-1 bg-gray-200 rounded-full h-2">
                    <div
                      className="bg-red-500 h-2 rounded-full"
                      style={{ width: `${anomaly.anomalyScore * 100}%` }}
                    ></div>
                  </div>
                  <span className="text-sm font-semibold text-red-600">
                    {anomaly.anomalyScore}
                  </span>
                </div>
              </div>
              <div className="col-span-3">
                <span className="inline-flex items-center gap-2 px-3 py-1 bg-red-100 text-red-700 text-xs font-medium rounded-full">
                  <AlertTriangle className="w-3 h-3" />
                  Anomaly
                </span>
              </div>
              <div className="col-span-1 flex justify-end">
                {expandedId === anomaly.id ? (
                  <ChevronUp className="w-5 h-5 text-gray-400" />
                ) : (
                  <ChevronDown className="w-5 h-5 text-gray-400" />
                )}
              </div>
            </div>

            {/* Expanded Details */}
            {expandedId === anomaly.id && (
              <div className="px-6 py-6 bg-gradient-to-br from-red-50 to-orange-50 border-b border-gray-100">
                <h3 className="text-lg font-bold text-gray-900 mb-4">
                  Anomaly Details
                </h3>
                <div className="grid grid-cols-2 gap-6">
                  {/* Left: Transaction Details */}
                  <div className="space-y-4">
                    <div className="bg-white rounded-lg p-4 border border-red-100">
                      <div className="grid grid-cols-2 gap-4">
                        <div>
                          <p className="text-xs text-gray-600 mb-1">
                            Transaction Date
                          </p>
                          <p className="text-lg font-bold text-gray-900">
                            {anomaly.date}
                          </p>
                        </div>
                        <div>
                          <p className="text-xs text-gray-600 mb-1">Category</p>
                          <p className="text-lg font-bold text-gray-900">
                            {anomaly.category}
                          </p>
                        </div>
                      </div>
                    </div>

                    <div className="bg-white rounded-lg p-4 border border-red-100">
                      <div className="grid grid-cols-2 gap-4">
                        <div>
                          <p className="text-xs text-gray-600 mb-1">
                            {anomaly.category} Amount
                          </p>
                          <p className="text-2xl font-bold text-red-600">
                            ₹{anomaly.amount.toLocaleString()}
                          </p>
                        </div>
                        <div>
                          <p className="text-xs text-gray-600 mb-1">
                            Normal Average
                          </p>
                          <p className="text-2xl font-bold text-gray-900">
                            ₹{anomaly.normalAverage.toLocaleString()}
                          </p>
                        </div>
                      </div>
                    </div>

                    <div className="bg-gradient-to-br from-red-100 to-orange-100 rounded-lg p-4 border-2 border-red-200">
                      <div className="grid grid-cols-2 gap-4">
                        <div>
                          <p className="text-xs text-gray-700 mb-1">
                            Deviation
                          </p>
                          <p className="text-2xl font-bold text-red-700">
                            {anomaly.deviation}x higher
                          </p>
                          <p className="text-xs text-gray-600 mt-1">
                            than normal
                          </p>
                        </div>
                        <div>
                          <p className="text-xs text-gray-700 mb-1">
                            Anomaly Score
                          </p>
                          <p className="text-2xl font-bold text-red-700">
                            {anomaly.anomalyScore}
                          </p>
                          <p className="text-xs text-gray-600 mt-1">
                            High confidence
                          </p>
                        </div>
                      </div>
                    </div>

                    {/* AI Explanation */}
                    <div className="bg-white rounded-lg p-4 border border-amber-200">
                      <div className="flex items-start gap-3">
                        <div className="w-8 h-8 bg-[#14B8A6] rounded-lg flex items-center justify-center flex-shrink-0">
                          <span className="text-white font-bold text-xs">
                            AI
                          </span>
                        </div>
                        <div>
                          <p className="text-sm font-semibold text-gray-900 mb-2">
                            Analysis
                          </p>
                          <p className="text-sm text-gray-700 leading-relaxed">
                            This transaction is flagged as an anomaly because it
                            deviates{" "}
                            <span className="font-bold text-red-600">
                              {anomaly.deviation}x
                            </span>{" "}
                            from the normal average of ₹
                            {anomaly.normalAverage.toLocaleString()}.
                          </p>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Right: Mini Chart */}
                  <div className="bg-white rounded-lg p-5 border border-red-100">
                    <h4 className="font-semibold text-gray-900 mb-4">
                      Recent {anomaly.category} Pattern
                    </h4>
                    <ResponsiveContainer width="100%" height={220}>
                      <LineChart data={anomaly.chartData}>
                        <XAxis
                          dataKey="day"
                          stroke="#9CA3AF"
                          style={{ fontSize: 11 }}
                          tickLine={false}
                          axisLine={{ stroke: "#E5E7EB" }}
                        />
                        <YAxis
                          stroke="#9CA3AF"
                          style={{ fontSize: 11 }}
                          tickLine={false}
                          axisLine={{ stroke: "#E5E7EB" }}
                          tickFormatter={(value) => `₹${value / 1000}k`}
                        />
                        {/* Average Reference Line */}
                        <ReferenceLine
                          y={anomaly.normalAverage}
                          stroke="#F59E0B"
                          strokeDasharray="3 3"
                          strokeWidth={2}
                          label={{
                            value: `Avg: ₹${anomaly.normalAverage.toLocaleString()}`,
                            position: "right",
                            fontSize: 11,
                            fill: "#F59E0B",
                          }}
                        />
                        <Line
                          type="monotone"
                          dataKey="amount"
                          stroke="#EF4444"
                          strokeWidth={2}
                          dot={(props) => {
                            const { cx, cy, payload } = props;
                            return (
                              <circle
                                cx={cx}
                                cy={cy}
                                r={payload.isAnomaly ? 8 : 4}
                                fill={payload.isAnomaly ? "#EF4444" : "#EF4444"}
                                stroke={payload.isAnomaly ? "#FFF" : "none"}
                                strokeWidth={payload.isAnomaly ? 2 : 0}
                              />
                            );
                          }}
                        />
                      </LineChart>
                    </ResponsiveContainer>
                    <div className="flex items-center justify-center gap-4 mt-4 text-xs">
                      <div className="flex items-center gap-2">
                        <div className="w-3 h-3 bg-red-500 rounded-full"></div>
                        <span className="text-gray-600">
                          Transaction Amount
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <div className="w-6 h-0.5 bg-amber-500 border-dashed"></div>
                        <span className="text-gray-600">Normal Average</span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
