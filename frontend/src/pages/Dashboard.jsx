import { DollarSign, TrendingUp, Users, ShoppingCart } from "lucide-react";
import { MetricCard } from "../components/MetricCard";
import { RiskScoreCard } from "../components/RiskScoreCard";
import { HowItWorks } from "../components/HowItWorks";
import { QuickActions } from "../components/QuickActions";
import { RecentActivity } from "../components/RecentActivity";

export function Dashboard() {
  return (
    <div className="min-h-screen bg-gray-50">
      {/* Hero Section */}
      <div className="bg-gradient-to-br from-[#1E3A8A] via-[#1E40AF] to-[#14B8A6] text-white p-8 rounded-b-3xl">
        <div className="max-w-7xl mx-auto">
          <div className="mb-8">
            <h1 className="text-3xl font-bold mb-2">Welcome back, John!</h1>
            <p className="text-blue-100">
              Monitor cashflow, detect risks, and get AI-driven recommendations
              for your business
            </p>
          </div>

          <QuickActions />
        </div>
      </div>

      {/* Main Content */}
      <div className="max-w-7xl mx-auto p-8 -mt-4">
        {/* Metrics Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
          <MetricCard
            title="Total Revenue"
            value="₹12.5L"
            change={12.5}
            icon={DollarSign}
            iconColor="text-green-600"
            iconBg="bg-green-50"
            showMiniChart={true}
          />
          <MetricCard
            title="Cashflow"
            value="₹8.2L"
            change={8.3}
            icon={TrendingUp}
            iconColor="text-blue-600"
            iconBg="bg-blue-50"
            showMiniChart={true}
          />
          <MetricCard
            title="Active Clients"
            value="142"
            change={5.2}
            icon={Users}
            iconColor="text-purple-600"
            iconBg="bg-purple-50"
          />
          <RiskScoreCard />
        </div>

        {/* How It Works */}
        <div className="mb-8">
          <HowItWorks />
        </div>

        {/* Recent Activity */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <RecentActivity />
          <div className="bg-white rounded-xl p-6 shadow-sm border border-gray-100">
            <div className="mb-6">
              <h3 className="text-base font-semibold text-gray-900">
                Quick Stats
              </h3>
              <p className="text-sm text-gray-600 mt-1">
                Key metrics at a glance
              </p>
            </div>
            <div className="space-y-4">
              <div className="flex items-center justify-between p-4 bg-gray-50 rounded-lg">
                <div>
                  <p className="text-sm text-gray-600">Pending Invoices</p>
                  <p className="text-2xl font-semibold text-gray-900">23</p>
                </div>
                <ShoppingCart className="w-8 h-8 text-gray-400" />
              </div>
              <div className="flex items-center justify-between p-4 bg-gray-50 rounded-lg">
                <div>
                  <p className="text-sm text-gray-600">Overdue Payments</p>
                  <p className="text-2xl font-semibold text-red-600">5</p>
                </div>
                <DollarSign className="w-8 h-8 text-red-400" />
              </div>
              <div className="flex items-center justify-between p-4 bg-gray-50 rounded-lg">
                <div>
                  <p className="text-sm text-gray-600">Monthly Growth</p>
                  <p className="text-2xl font-semibold text-green-600">+18%</p>
                </div>
                <TrendingUp className="w-8 h-8 text-green-400" />
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
