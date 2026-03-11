import { TrendingUp, Info, Target } from "lucide-react";
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Area,
  ComposedChart,
} from "recharts";

// Last 30 days + Tomorrow's prediction
const salesData = [
  { day: 1, sales: 42000, lower: null, upper: null },
  { day: 2, sales: 38000, lower: null, upper: null },
  { day: 3, sales: 45000, lower: null, upper: null },
  { day: 4, sales: 41000, lower: null, upper: null },
  { day: 5, sales: 43500, lower: null, upper: null },
  { day: 6, sales: 39000, lower: null, upper: null },
  { day: 7, sales: 44000, lower: null, upper: null },
  { day: 8, sales: 46000, lower: null, upper: null },
  { day: 9, sales: 42500, lower: null, upper: null },
  { day: 10, sales: 47000, lower: null, upper: null },
  { day: 11, sales: 43000, lower: null, upper: null },
  { day: 12, sales: 41500, lower: null, upper: null },
  { day: 13, sales: 44500, lower: null, upper: null },
  { day: 14, sales: 46500, lower: null, upper: null },
  { day: 15, sales: 45000, lower: null, upper: null },
  { day: 16, sales: 42000, lower: null, upper: null },
  { day: 17, sales: 43500, lower: null, upper: null },
  { day: 18, sales: 47500, lower: null, upper: null },
  { day: 19, sales: 44000, lower: null, upper: null },
  { day: 20, sales: 46000, lower: null, upper: null },
  { day: 21, sales: 43000, lower: null, upper: null },
  { day: 22, sales: 45500, lower: null, upper: null },
  { day: 23, sales: 44000, lower: null, upper: null },
  { day: 24, sales: 42500, lower: null, upper: null },
  { day: 25, sales: 46500, lower: null, upper: null },
  { day: 26, sales: 45000, lower: null, upper: null },
  { day: 27, sales: 47000, lower: null, upper: null },
  { day: 28, sales: 44500, lower: null, upper: null },
  { day: 29, sales: 43500, lower: null, upper: null },
  { day: 30, sales: 46000, lower: null, upper: null },
  // Tomorrow's prediction with confidence interval
  { day: 31, sales: 48200, lower: 45100, upper: 52900, isForecast: true },
];

export function Cashflow() {
  return (
    <div className="space-y-6 p-8 bg-gray-50 min-h-screen">
      {/* Page Header */}
      <div className="bg-gradient-to-br from-[#14B8A6] via-teal-500 to-cyan-500 rounded-2xl p-8 text-white">
        <div className="flex items-center gap-4">
          <div className="w-14 h-14 bg-white/20 backdrop-blur-sm rounded-xl flex items-center justify-center">
            <TrendingUp className="w-7 h-7 text-white" />
          </div>
          <div>
            <h1 className="text-3xl font-bold">Cashflow Forecast</h1>
            <p className="text-teal-100 mt-1">
              AI-powered prediction for tomorrow's business sales
            </p>
          </div>
        </div>
      </div>

      {/* Prediction Card */}
      <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-6">
        <div className="grid grid-cols-3 gap-6">
          {/* Predicted Sales */}
          <div className="bg-gradient-to-br from-teal-50 to-cyan-50 rounded-xl p-6 border border-teal-100">
            <div className="flex items-center gap-2 mb-2">
              <Target className="w-5 h-5 text-[#14B8A6]" />
              <h3 className="text-sm font-medium text-gray-600">
                Predicted Sales (Tomorrow)
              </h3>
            </div>
            <p className="text-4xl font-bold text-gray-900 mb-1">₹48,200</p>
            <p className="text-sm text-gray-600">Based on last 30 days</p>
          </div>

          {/* Confidence Interval */}
          <div className="bg-gradient-to-br from-blue-50 to-indigo-50 rounded-xl p-6 border border-blue-100">
            <div className="flex items-center gap-2 mb-2">
              <Info className="w-5 h-5 text-[#1E3A8A]" />
              <h3 className="text-sm font-medium text-gray-600">
                Confidence Interval
              </h3>
            </div>
            <p className="text-2xl font-bold text-gray-900 mb-1">
              ₹45,100 – ₹52,900
            </p>
            <p className="text-sm text-gray-600">95% confidence range</p>
          </div>

          {/* Prediction Accuracy */}
          <div className="bg-gradient-to-br from-purple-50 to-pink-50 rounded-xl p-6 border border-purple-100">
            <div className="flex items-center gap-2 mb-2">
              <Info className="w-5 h-5 text-purple-600" />
              <h3 className="text-sm font-medium text-gray-600">
                Prediction Accuracy
              </h3>
            </div>
            <p className="text-4xl font-bold text-gray-900 mb-1">86%</p>
            <p className="text-sm text-gray-600">High confidence</p>
          </div>
        </div>
      </div>

      {/* Main Forecast Chart */}
      <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-6">
        <div className="mb-6">
          <h2 className="text-lg font-semibold text-gray-900 mb-1">
            Sales Forecast
          </h2>
          <p className="text-sm text-gray-600">
            Past 30 days historical sales + Tomorrow's AI prediction with
            confidence band
          </p>
        </div>

        <ResponsiveContainer width="100%" height={350}>
          <ComposedChart data={salesData}>
            <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
            <XAxis
              dataKey="day"
              stroke="#6B7280"
              style={{ fontSize: 12 }}
              label={{
                value: "Day",
                position: "insideBottom",
                offset: -5,
                style: { fontSize: 12 },
              }}
            />
            <YAxis
              stroke="#6B7280"
              style={{ fontSize: 12 }}
              label={{
                value: "Sales (₹)",
                angle: -90,
                position: "insideLeft",
                style: { fontSize: 12 },
              }}
              tickFormatter={(value) => `₹${value / 1000}k`}
            />
            <Tooltip
              contentStyle={{
                backgroundColor: "white",
                border: "1px solid #E5E7EB",
                borderRadius: "8px",
                fontSize: 12,
              }}
              formatter={(value) => [`₹${value.toLocaleString()}`, "Sales"]}
            />

            {/* Confidence Interval (shaded area) */}
            <Area
              type="monotone"
              dataKey="upper"
              stroke="none"
              fill="#14B8A6"
              fillOpacity={0.2}
            />
            <Area
              type="monotone"
              dataKey="lower"
              stroke="none"
              fill="#14B8A6"
              fillOpacity={0.2}
            />

            {/* Historical Sales (solid blue line) */}
            <Line
              type="monotone"
              dataKey="sales"
              stroke="#1E3A8A"
              strokeWidth={2.5}
              dot={false}
              name="Historical Sales"
              connectNulls={false}
            />

            {/* Tomorrow Prediction (dotted line with special marker) */}
            <Line
              type="monotone"
              dataKey={(data) => (data.isForecast ? data.sales : null)}
              stroke="#14B8A6"
              strokeWidth={3}
              strokeDasharray="5 5"
              dot={{ fill: "#14B8A6", r: 6 }}
              name="Tomorrow Prediction"
            />
          </ComposedChart>
        </ResponsiveContainer>

        {/* Legend */}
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
        <h2 className="text-lg font-semibold text-gray-900 mb-4">
          Key Factors Influencing Forecast
        </h2>
        <div className="grid grid-cols-3 gap-4">
          <div className="flex items-start gap-3 p-4 bg-blue-50 rounded-lg border border-blue-100">
            <div className="w-8 h-8 bg-[#1E3A8A] rounded-full flex items-center justify-center flex-shrink-0 mt-0.5">
              <span className="text-white text-sm font-bold">1</span>
            </div>
            <div>
              <p className="text-sm font-medium text-gray-900">
                Marketing spend increased this week
              </p>
              <p className="text-xs text-gray-600 mt-1">
                +15% impact on sales forecast
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3 p-4 bg-teal-50 rounded-lg border border-teal-100">
            <div className="w-8 h-8 bg-[#14B8A6] rounded-full flex items-center justify-center flex-shrink-0 mt-0.5">
              <span className="text-white text-sm font-bold">2</span>
            </div>
            <div>
              <p className="text-sm font-medium text-gray-900">
                Inventory purchase yesterday
              </p>
              <p className="text-xs text-gray-600 mt-1">
                Positive correlation with sales
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3 p-4 bg-purple-50 rounded-lg border border-purple-100">
            <div className="w-8 h-8 bg-purple-600 rounded-full flex items-center justify-center flex-shrink-0 mt-0.5">
              <span className="text-white text-sm font-bold">3</span>
            </div>
            <div>
              <p className="text-sm font-medium text-gray-900">
                Weekend demand expected
              </p>
              <p className="text-xs text-gray-600 mt-1">
                Historical pattern analysis
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
