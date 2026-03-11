import { Target } from "lucide-react";

export function RiskScoreCard() {
  const riskScore = 68;
  const riskLevel =
    riskScore >= 70 ? "high" : riskScore >= 40 ? "medium" : "low";
  const riskColor =
    riskLevel === "high"
      ? "#EF4444"
      : riskLevel === "medium"
      ? "#F59E0B"
      : "#10B981";
  const strokeDashoffset = 251 - (251 * riskScore) / 100;

  return (
    <div className="bg-white rounded-xl p-6 shadow-sm border border-gray-100">
      <div className="flex items-start justify-between mb-4">
        <div className="bg-amber-50 text-amber-600 p-3 rounded-xl">
          <Target className="w-5 h-5" />
        </div>
      </div>

      <div className="space-y-1 mb-4">
        <p className="text-sm text-gray-600">Risk Score</p>
      </div>

      {/* Circular Progress */}
      <div className="flex items-center justify-center">
        <div className="relative w-24 h-24">
          <svg className="w-24 h-24 transform -rotate-90">
            {/* Background circle */}
            <circle
              cx="48"
              cy="48"
              r="40"
              stroke="#F3F4F6"
              strokeWidth="8"
              fill="none"
            />
            {/* Progress circle */}
            <circle
              cx="48"
              cy="48"
              r="40"
              stroke={riskColor}
              strokeWidth="8"
              fill="none"
              strokeDasharray="251"
              strokeDashoffset={strokeDashoffset}
              strokeLinecap="round"
              className="transition-all duration-500"
            />
          </svg>
          <div className="absolute inset-0 flex items-center justify-center">
            <span className="text-2xl font-semibold text-gray-900">
              {riskScore}
            </span>
          </div>
        </div>
      </div>

      <div className="mt-4 text-center">
        <span
          className="inline-block px-3 py-1 rounded-full text-xs font-medium"
          style={{
            backgroundColor: `${riskColor}20`,
            color: riskColor,
          }}
        >
          {riskLevel === "high"
            ? "High Risk"
            : riskLevel === "medium"
            ? "Medium Risk"
            : "Low Risk"}
        </span>
      </div>
    </div>
  );
}
