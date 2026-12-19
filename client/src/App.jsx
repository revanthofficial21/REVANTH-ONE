import { useCallback, useEffect, useState } from "react";
import Sidebar from "./components/Sidebar.jsx";
import TopBar from "./components/TopBar.jsx";
import BuildStamp from "./components/BuildStamp.jsx";
import Dashboard from "./pages/Dashboard.jsx";
import Chat from "./pages/Chat.jsx";
import Settings from "./pages/Settings.jsx";
import { getHealth } from "./services/api.js";
import { loadJSON, saveJSON } from "./services/storage.js";
import { DEFAULT_SETTINGS } from "./config/defaults.js";

const ROUTES = ["dashboard", "chat", "settings"];
const PAGE_TITLES = { dashboard: "Dashboard", chat: "AI Chat", settings: "Settings" };

function readRoute() {
  const raw = window.location.hash.replace(/^#\/?/, "");
  return ROUTES.includes(raw) ? raw : "dashboard";
}

export default function App() {
  const [route, setRoute] = useState(readRoute);
  const [menuOpen, setMenuOpen] = useState(false);
  const [prefill, setPrefill] = useState("");
  const [settings, setSettings] = useState(() => ({
    ...DEFAULT_SETTINGS,
    ...loadJSON("settings", {}),
  }));
  const [health, setHealth] = useState({
    state: "checking",
    data: null,
    error: null,
    latencyMs: null,
    checkedAt: null,
  });

  const navigate = useCallback((next) => {
    window.location.hash = "#/" + next;
    setRoute(next);
    setMenuOpen(false);
  }, []);

  useEffect(() => {
    const onHash = () => setRoute(readRoute());
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  useEffect(() => {
    saveJSON("settings", settings);
  }, [settings]);

  const checkHealth = useCallback(async (refresh = false) => {
    const started = performance.now();
    try {
      const data = await getHealth(refresh);
      setHealth({
        state: "ok",
        data,
        error: null,
        latencyMs: Math.round(performance.now() - started),
        checkedAt: new Date(),
      });
    } catch (err) {
      setHealth({
        state: "down",
        data: null,
        error: err.message,
        latencyMs: Math.round(performance.now() - started),
        checkedAt: new Date(),
      });
    }
  }, []);

  useEffect(() => {
    checkHealth(true);
    const id = window.setInterval(() => checkHealth(false), 15000);
    return () => window.clearInterval(id);
  }, [checkHealth]);

  const quickChat = useCallback(
    (text) => {
      setPrefill(text);
      navigate("chat");
    },
    [navigate]
  );

  return (
    <div className="app">
      <Sidebar
        route={route}
        open={menuOpen}
        onNavigate={navigate}
        onClose={() => setMenuOpen(false)}
      />

      <div className="main">
        <TopBar
          title={PAGE_TITLES[route] || "Dashboard"}
          health={health}
          onRefresh={() => checkHealth(true)}
          onMenu={() => setMenuOpen((v) => !v)}
        />

        <main className="content">
          {route === "dashboard" && (
            <Dashboard
              health={health}
              settings={settings}
              onNavigate={navigate}
              onQuickChat={quickChat}
              onRefresh={() => checkHealth(true)}
            />
          )}

          {route === "chat" && (
            <Chat
              health={health}
              settings={settings}
              prefill={prefill}
              onConsumePrefill={() => setPrefill("")}
              onRefresh={() => checkHealth(true)}
            />
          )}

          {route === "settings" && (
            <Settings
              settings={settings}
              onChange={setSettings}
              health={health}
              onRefresh={() => checkHealth(true)}
            />
          )}
        </main>

        <BuildStamp health={health} />
      </div>
    </div>
  );
}
