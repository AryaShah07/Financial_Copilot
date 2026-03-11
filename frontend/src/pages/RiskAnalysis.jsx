import { Shield, AlertTriangle } from "lucide-react";
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from "recharts";

// XGBoost Model Output - Monthly risk probability
const riskTrendData = [
  { month: "Oct", probability: 35 },
  { month: "Nov", probability: 42 },
  { month: "Dec", probability: 48 },
  { month: "Jan", probability: 55 },
  { month: "Feb", probability: 65 },
  { month: "Mar", probability: 72 },
];

const currentRiskProbability = 72; // XGBoost output
const riskLabel =
  currentRiskProbability >= 60
    ? "HIGH RISK"
    : currentRiskProbability >= 40
      ? "MEDIUM RISK"
      : "LOW RISK";
const riskColor =
  currentRiskProbability >= 60
    ? "#EF4444"
    : currentRiskProbability >= 40
      ? "#F59E0B"
      : "#10B981";

export function RiskAnalysis() {
  return (
    <div className="space-y-6 p-8 bg-gray-50 min-h-screen">
      {/* Page Header */}
      <div className="bg-gradient-to-br from-amber-500 via-orange-500 to-red-500 rounded-2xl p-8 text-white">
        <div className="flex items-center gap-4">
          <div className="w-14 h-14 bg-white/20 backdrop-blur-sm rounded-xl flex items-center justify-center">
            <Shield className="w-7 h-7 text-white" />
          </div>
          <div>
            <h1 className="text-3xl font-bold">Financial Risk Analysis</h1>
            <p className="text-orange-100 mt-1">
              AI-powered monthly risk assessment for your business
            </p>
          </div>
        </div>
      </div>

      {/* Risk Score Card */}
      <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-8">
        <div className="grid grid-cols-2 gap-8">
          {/* Risk Probability Gauge */}
          <div className="flex flex-col items-center justify-center">
            <h2 className="text-lg font-semibold text-gray-900 mb-6">
              Risk Probability
            </h2>

            {/* Circular Progress */}
            <div className="relative w-48 h-48 mb-4">
              <svg className="transform -rotate-90" width="192" height="192">
                {/* Background Circle */}
                <circle
                  cx="96"
                  cy="96"
                  r="80"
                  stroke="#E5E7EB"
                  strokeWidth="16"
                  fill="none"
                />
                {/* Progress Circle */}
                <circle
                  cx="96"
                  cy="96"
                  r="80"
                  stroke={riskColor}
                  strokeWidth="16"
                  fill="none"
                  strokeDasharray={502}
                  strokeDashoffset={502 - (502 * currentRiskProbability) / 100}
                  strokeLinecap="round"
                  style={{ transition: "stroke-dashoffset 1s ease" }}
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <p
                  className="text-5xl font-bold"
                  style={{ color: riskColor }}
                >
                  {currentRiskProbability}%
                </p>
                <p className="text-sm text-gray-600 mt-1">Probability</p>
              </div>
            </div>

            {/* Status Badge */}
            <div
              className="px-6 py-3 rounded-full font-bold text-white text-sm"
              style={{ backgroundColor: riskColor }}
            >
              {riskLabel}
            </div>

            {/* Visual Risk Gauge */}
            <div className="w-full mt-8">
              <div className="flex items-center justify-between text-xs text-gray-600 mb-2">
                <span>Low</span>
                <span>Medium</span>
                <span>High</span>
              </div>
              <div className="relative h-3 bg-gradient-to-r from-green-500 via-yellow-500 to-red-500 rounded-full">
                <div
                  className="absolute top-1/2 -translate-y-1/2 w-6 h-6 bg-white border-2 rounded-full shadow-lg"
                  style={{
                    left: `${currentRiskProbability}%`,
                    borderColor: riskColor,
                  }}
                >
                  <div
                    className="absolute -top-8 left-1/2 -translate-x-1/2 text-xs font-bold whitespace-nowrap"
                    style={{ color: riskColor }}
                  >
                    {currentRiskProbability}%
                  </div>
                </div>
              </div>
              <div className="flex items-center justify-between text-xs text-gray-600 mt-1">
                <span>0%</span>
                <span>50%</span>
                <span>100%</span>
              </div>
            </div>
          </div>

          {/* AI Explanation */}
          <div className="flex flex-col justify-center">
            <div className="bg-gradient-to-br from-red-50 to-orange-50 rounded-xl p-6 border border-red-100">
              <div className="flex items-start gap-3 mb-4">
                <div className="w-10 h-10 bg-red-500 rounded-lg flex items-center justify-center flex-shrink-0">
                  <AlertTriangle className="w-5 h-5 text-white" />
                </div>
                <div>
                  <h3 className="text-lg font-bold text-gray-900 mb-1">
                    Risk Assessment
                  </h3>
                  <p className="text-sm text-gray-600">AI-powered analysis</p>
                </div>
              </div>

              <div className="space-y-3">
                <p className="text-sm text-gray-900 leading-relaxed">
                  Your business is currently classified as{" "}
                  <span className="font-bold text-red-600">HIGH RISK</span>.
                </p>

                <div className="bg-white rounded-lg p-4 border border-red-100">
                  <p className="text-sm font-semibold text-gray-900 mb-2">
                    Main Reasons:
                  </p>
                  <ul className="space-y-2 text-sm text-gray-700">
                    <li className="flex items-start gap-2">
                      <span className="text-red-500 mt-0.5">•</span>
                      <span>EMI payments consume large share of revenue</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <span className="text-red-500 mt-0.5">•</span>
                      <span>2 missed EMI payments detected in last quarter</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <span className="text-red-500 mt-0.5">•</span>
                      <span>Sales volatility increased by 18%</span>
                    </li>
                  </ul>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Risk Trend Chart */}
      <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-6">
        <div className="mb-6">
          <h2 className="text-lg font-semibold text-gray-900 mb-1">
            Monthly Risk Probability Trend
          </h2>
          <p className="text-sm text-gray-600">
            6-month risk probability trend showing increasing risk pattern
          </p>
        </div>

        <ResponsiveContainer width="100%" height={300}>
          <LineChart data={riskTrendData}>
            <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
            <XAxis dataKey="month" stroke="#6B7280" style={{ fontSize: 12 }} />
            <YAxis
              stroke="#6B7280"
              style={{ fontSize: 12 }}
              label={{
                value: "Risk Probability (%)",
                angle: -90,
                position: "insideLeft",
                style: { fontSize: 12 },
              }}
              domain={[0, 100]}
            />
            <Tooltip
              contentStyle={{
                backgroundColor: "white",
                border: "1px solid #E5E7EB",
                borderRadius: "8px",
                fontSize: 12,
              }}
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
    </div>
  );
}
