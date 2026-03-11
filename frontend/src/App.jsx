import { BrowserRouter as Router, Routes, Route } from "react-router-dom";
import { Sidebar } from "./components/Sidebar";
import { Dashboard } from "./pages/Dashboard";
import { Cashflow } from "./pages/Cashflow";
import { RiskAnalysis } from "./pages/RiskAnalysis";
import { AnomalyDetection } from "./pages/AnomalyDetection";
import { Documents } from "./pages/Documents";
import { Copilot } from "./pages/Copilot";

function App() {
  return (
    <Router>
      <div className="flex h-screen bg-gray-50">
        <Sidebar />
        <main className="flex-1 overflow-y-auto">
          <Routes>
            <Route path="/" element={<Dashboard />} />
            <Route path="/cashflow" element={<Cashflow />} />
            <Route path="/risk" element={<RiskAnalysis />} />
            <Route path="/anomalies" element={<AnomalyDetection />} />
            <Route path="/documents" element={<Documents />} />
            <Route path="/copilot" element={<Copilot />} />
          </Routes>
        </main>
      </div>
    </Router>
  );
}

export default App;
