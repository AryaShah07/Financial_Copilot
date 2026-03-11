import { TrendingUp, TrendingDown } from "lucide-react";
import { LineChart, Line, ResponsiveContainer } from "recharts";

const miniChartData = [
  { value: 20 },
  { value: 35 },
  { value: 28 },
  { value: 45 },
  { value: 38 },
  { value: 52 },
  { value: 48 },
];

export function MetricCard({
  title,
  value,
  change,
  subtitle,
  icon: Icon,
  iconColor,
  iconBg,
  showMiniChart,
  alert,
}) {
  return (
    <div className="bg-white rounded-xl p-6 shadow-sm border border-gray-100">
      <div className="flex items-start justify-between mb-4">
        <div className={`${iconBg} ${iconColor} p-3 rounded-xl`}>
          <Icon className="w-5 h-5" />
        </div>
      </div>

      <div className="space-y-1">
        <p className="text-sm text-gray-600">{title}</p>
        <p className="text-3xl font-semibold text-gray-900">{value}</p>

        {change !== undefined && (
          <div className="flex items-center gap-1 mt-2">
            {change > 0 ? (
              <>
                <TrendingUp className="w-4 h-4 text-green-600" />
                <span className="text-sm text-green-600">+{change}%</span>
              </>
            ) : (
              <>
                <TrendingDown className="w-4 h-4 text-red-600" />
                <span className="text-sm text-red-600">{change}%</span>
              </>
            )}
            <span className="text-sm text-gray-500 ml-1">from last month</span>
          </div>
        )}

        {subtitle && <p className="text-sm text-gray-500 mt-1">{subtitle}</p>}
      </div>

      {showMiniChart && (
        <div className="mt-4 h-12">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={miniChartData}>
              <Line
                type="monotone"
                dataKey="value"
                stroke="#14B8A6"
                strokeWidth={2}
                dot={false}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      )}

      {alert && (
        <div className="mt-3 px-3 py-2 bg-amber-50 rounded-lg">
          <p className="text-xs text-amber-800">Review recommended</p>
        </div>
      )}
    </div>
  );
}
