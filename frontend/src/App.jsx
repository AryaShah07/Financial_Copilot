import { BrowserRouter as Router, Routes, Route } from "react-router-dom";
import { useEffect } from "react";
import { useAuth, SignedIn, SignedOut, RedirectToSignIn } from "@clerk/clerk-react";
import { Sidebar } from "./components/Sidebar";
import { DocumentStatusBar } from "./components/DocumentStatusBar";
import { Dashboard } from "./pages/Dashboard";
import { Cashflow } from "./pages/Cashflow";
import { RiskAnalysis } from "./pages/RiskAnalysis";
import { AnomalyDetection } from "./pages/AnomalyDetection";
import { Documents } from "./pages/Documents";
import { Copilot } from "./pages/Copilot";
import { FileProvider } from "./context/FileContext";

// Syncs the signed-in Clerk user to MongoDB on first login
function UserSync() {
  const { getToken, isSignedIn } = useAuth();

  useEffect(() => {
    if (!isSignedIn) return;
    const sync = async () => {
      try {
        const token = await getToken();
        await fetch("http://localhost:5000/api/me", {
          headers: { Authorization: `Bearer ${token}` },
        });
      } catch {
        // Backend not running yet — silently ignore during frontend-only dev
      }
    };
    sync();
  }, [isSignedIn]);

  return null;
}

function App() {
  return (
    <FileProvider>
      <Router>
        <SignedIn>
          <UserSync />
          <div className="flex h-screen bg-gray-50">
            <Sidebar />
            <div className="flex-1 flex flex-col overflow-hidden">
              <DocumentStatusBar />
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
          </div>
        </SignedIn>
        <SignedOut>
          <RedirectToSignIn />
        </SignedOut>
      </Router>
    </FileProvider>
  );
}

export default App;
