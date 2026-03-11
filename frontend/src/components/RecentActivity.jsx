import { ArrowUpRight, ArrowDownRight } from "lucide-react";

const activities = [
  {
    id: 1,
    type: "income",
    title: "Payment Received",
    description: "Invoice #1247",
    amount: 45000,
    time: "2 hours ago",
  },
  {
    id: 2,
    type: "expense",
    title: "Rent Payment",
    description: "Monthly office rent",
    amount: -25000,
    time: "5 hours ago",
  },
  {
    id: 3,
    type: "income",
    title: "Client Payment",
    description: "Project milestone",
    amount: 80000,
    time: "1 day ago",
  },
  {
    id: 4,
    type: "expense",
    title: "Inventory Purchase",
    description: "Raw materials",
    amount: -35000,
    time: "2 days ago",
  },
  {
    id: 5,
    type: "expense",
    title: "Utility Bills",
    description: "Electricity & water",
    amount: -8500,
    time: "3 days ago",
  },
];

export function RecentActivity() {
  return (
    <div className="bg-white rounded-xl p-6 shadow-sm border border-gray-100">
      <div className="mb-6">
        <h3 className="text-base font-semibold text-gray-900">
          Recent Activity
        </h3>
        <p className="text-sm text-gray-600 mt-1">Latest transactions</p>
      </div>

      <div className="space-y-4">
        {activities.map((activity) => (
          <div key={activity.id} className="flex items-start gap-3">
            <div
              className={`p-2 rounded-lg ${
                activity.type === "income"
                  ? "bg-green-50 text-green-600"
                  : "bg-red-50 text-red-600"
              }`}
            >
              {activity.type === "income" ? (
                <ArrowUpRight className="w-4 h-4" />
              ) : (
                <ArrowDownRight className="w-4 h-4" />
              )}
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium text-gray-900">
                {activity.title}
              </p>
              <p className="text-xs text-gray-500">{activity.description}</p>
              <p className="text-xs text-gray-400 mt-1">{activity.time}</p>
            </div>
            <div className="text-right">
              <p
                className={`text-sm font-semibold ${
                  activity.type === "income" ? "text-green-600" : "text-red-600"
                }`}
              >
                {activity.amount > 0 ? "+" : ""}₹
                {Math.abs(activity.amount).toLocaleString()}
              </p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
