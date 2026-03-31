import { NavLink } from "react-router-dom";
import { UserButton } from '@clerk/clerk-react'

import {
  LayoutDashboard,
  TrendingUp,
  AlertTriangle,
  Target,
  FileText,
  Bot,
  Sparkles,
} from "lucide-react";

const navItems = [
  { path: "/", label: "Dashboard", icon: LayoutDashboard, exact: true },
  { path: "/cashflow", label: "Cashflow Forecast", icon: TrendingUp },
  { path: "/risk", label: "Risk Analysis", icon: Target },
  { path: "/anomalies", label: "Anomaly Detection", icon: AlertTriangle },
  { path: "/documents", label: "Documents (RAG)", icon: FileText },
  { path: "/copilot", label: "AI Copilot", icon: Bot, badge: "AI" },
];

export function Sidebar() {
  return (
    <div className="w-64 bg-white border-r border-gray-200 flex flex-col">
      {/* Logo */}
      <div className="h-16 flex items-center px-6 border-b border-gray-200">
        <div className="flex items-center gap-2">
          <div className="w-9 h-9 bg-gradient-to-br from-[#1E3A8A] to-[#14B8A6] rounded-xl flex items-center justify-center shadow-lg shadow-[#14B8A6]/20">
            <Sparkles className="w-5 h-5 text-white" />
          </div>
          <div>
            <span className="font-bold text-gray-900 block leading-tight">
              FinSight AI
            </span>
            <span className="text-[10px] text-gray-500">Risk Copilot</span>
          </div>
        </div>
      </div>

      {/* Navigation */}
      <nav className="flex-1 p-4">
        <ul className="space-y-1">
          {navItems.map((item) => (
            <li key={item.path}>
              <NavLink
                to={item.path}
                end={item.exact}
                className={({ isActive }) =>
                  `flex items-center gap-3 px-4 py-2.5 rounded-xl transition-all ${
                    isActive
                      ? "bg-gradient-to-r from-[#1E3A8A] to-[#1E3A8A] text-white shadow-md"
                      : "text-gray-600 hover:bg-gray-50 hover:text-gray-900"
                  }`
                }
              >
                {({ isActive }) => (
                  <>
                    <item.icon
                      className={`w-5 h-5 ${isActive ? "text-[#14B8A6]" : ""}`}
                    />
                    <span className="text-sm font-medium flex-1">
                      {item.label}
                    </span>
                    {item.badge && (
                      <span
                        className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${
                          isActive
                            ? "bg-[#14B8A6] text-white"
                            : "bg-gradient-to-r from-[#14B8A6] to-[#1E3A8A] text-white"
                        }`}
                      >
                        {item.badge}
                      </span>
                    )}
                  </>
                )}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>

      <div className="p-4 border-t border-gray-200 flex items-center gap-3">
        <UserButton />
        <div>
          <p className="text-xs font-semibold text-gray-900">My Account</p>
          <p className="text-xs text-gray-500">Manage profile</p>
        </div>
      </div>

      {/* Footer - Quick Tip */}
      <div className="p-4 border-t border-gray-200">
        <div className="bg-gradient-to-br from-teal-50 to-blue-50 rounded-xl p-4 border border-teal-100">
          <div className="flex items-start gap-2 mb-2">
            <div className="w-6 h-6 bg-[#14B8A6] rounded-lg flex items-center justify-center flex-shrink-0">
              <Sparkles className="w-3 h-3 text-white" />
            </div>
            <div>
              <p className="text-xs font-semibold text-gray-900">Quick Tip</p>
              <p className="text-xs text-gray-600 mt-1 leading-relaxed">
                Upload documents to unlock deeper AI insights
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
