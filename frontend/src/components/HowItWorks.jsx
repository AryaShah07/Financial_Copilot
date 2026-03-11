import { Upload, Brain, LineChart, Shield } from "lucide-react";

const steps = [
  {
    icon: Upload,
    title: "Upload Documents",
    description: "Add your GST, bank statements, invoices",
    color: "bg-blue-50",
    iconColor: "text-blue-600",
  },
  {
    icon: Brain,
    title: "AI Analyzes",
    description: "Automatic risk detection & cashflow forecasting",
    color: "bg-purple-50",
    iconColor: "text-purple-600",
  },
  {
    icon: LineChart,
    title: "Get Insights",
    description: "Real-time dashboards & anomaly alerts",
    color: "bg-teal-50",
    iconColor: "text-teal-600",
  },
  {
    icon: Shield,
    title: "Take Action",
    description: "AI recommendations to reduce risk",
    color: "bg-green-50",
    iconColor: "text-green-600",
  },
];

export function HowItWorks() {
  return (
    <div className="bg-gradient-to-br from-gray-50 to-white rounded-xl p-6 border border-gray-100">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h2 className="text-lg font-semibold text-gray-900">
            How FinSight AI Works
          </h2>
          <p className="text-sm text-gray-600 mt-1">
            Your AI copilot for financial health in 4 simple steps
          </p>
        </div>
      </div>

      <div className="grid grid-cols-4 gap-4">
        {steps.map((step, index) => (
          <div key={index} className="relative">
            {/* Connector Line */}
            {index < steps.length - 1 && (
              <div className="absolute top-8 left-[60%] right-[-40%] h-0.5 bg-gradient-to-r from-gray-300 to-gray-200 z-0"></div>
            )}

            {/* Card */}
            <div className="relative bg-white rounded-xl p-4 border border-gray-100 hover:shadow-md transition-shadow z-10">
              <div
                className={`w-12 h-12 ${step.color} rounded-xl flex items-center justify-center mb-3`}
              >
                <step.icon className={`w-6 h-6 ${step.iconColor}`} />
              </div>
              <div className="flex items-center gap-2 mb-1">
                <span className="w-5 h-5 bg-gray-100 rounded-full flex items-center justify-center text-xs font-semibold text-gray-600">
                  {index + 1}
                </span>
                <h3 className="font-semibold text-gray-900 text-sm">
                  {step.title}
                </h3>
              </div>
              <p className="text-xs text-gray-600 leading-relaxed">
                {step.description}
              </p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
