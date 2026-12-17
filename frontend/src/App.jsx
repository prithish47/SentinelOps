import React, { useEffect, useState } from "react";
import SecurityConsole from "./components/SecurityConsole";
import SocDashboard from "./components/SocDashboard";
import LiveFeed from "./components/LiveFeed";
import SimulationLab from "./components/SimulationLab";
import MlopsPanel from "./components/MlopsPanel";
import { fetchHealth, fetchModelInfo } from "./api";

export default function App() {
  const [activeTab, setActiveTab] = useState("overview");
  const [apiStatus, setApiStatus] = useState("checking");
  const [modelInfo, setModelInfo] = useState(null);
  const [errorMessage, setErrorMessage] = useState(null);

  const initData = async () => {
    setApiStatus("checking");
    setErrorMessage(null);
    try {
      const health = await fetchHealth();
      setApiStatus(health.status === "healthy" && health.model_loaded ? "connected" : "disconnected");
      setModelInfo(await fetchModelInfo());
    } catch (err) {
      setApiStatus("disconnected");
      setErrorMessage(err.message);
    }
  };

  useEffect(() => {
    initData();
    const interval = setInterval(async () => {
      try {
        const health = await fetchHealth();
        setApiStatus(health.status === "healthy" && health.model_loaded ? "connected" : "disconnected");
      } catch {
        setApiStatus("disconnected");
      }
    }, 20000);
    return () => clearInterval(interval);
  }, []);

  return (
    <SecurityConsole tab={activeTab} setTab={setActiveTab} apiStatus={apiStatus} modelInfo={modelInfo}>
      {apiStatus === "disconnected" && (
        <div className="sc-feed-error" role="alert">
          <span>{errorMessage || "Backend unreachable."}</span>
          <button type="button" className="sc-button" onClick={initData}>Retry</button>
        </div>
      )}
      {activeTab === "live" && <LiveFeed />}
      {activeTab === "detect" && <SocDashboard />}
      {activeTab === "simulation" && <SimulationLab />}
      {activeTab === "mlops" && <MlopsPanel modelInfo={modelInfo} />}
    </SecurityConsole>
  );
}
