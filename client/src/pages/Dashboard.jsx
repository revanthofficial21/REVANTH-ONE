import { useState } from "react";
import StatusPill from "../components/StatusPill.jsx";
import VoiceButton from "../components/VoiceButton.jsx";
import { speechSupport } from "../services/speech.js";

function formatUptime(seconds) {
  if (seconds == null) return "—";
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  if (m < 60) return m + "m " + s + "s";
  const h = Math.floor(m / 60);
  return h + "h " + (m % 60) + "m";
}

const PHASE_ONE_ITEMS = [
  "Express backend on port 5050 with a health endpoint",
  "React + Vite frontend talking to the backend",
  "Model adapter with Ollama detection and a labelled mock fallback",
  "Chat with history kept in this browser",
  "Browser speech input and spoken replies",
  "Dark dashboard, responsive down to phone width",
];

const NEXT_PHASE_ITEMS = [
  "Phase 2 — personal memory and conversation history",
  "Phase 3 — voice improvements and Telugu / Hindi",
  "Phase 4 — tasks, notes and reminders",
];

export default function Dashboard({ health, settings, onNavigate, onQuickChat, onRefresh }) {
  const [draft, setDraft] = useState("");
  const [voiceError, setVoiceError] = useState("");

  const online = health.state === "ok";
  const model = (online && health.data.model) || null;
  const mode = model ? model.mode : health.state === "down" ? "offline" : "checking";
  const system = online ? health.data.system : null;

  function submit(event) {
    event.preventDefault();
    const text = draft.trim();
    if (!text) return;
    onQuickChat(text);
    setDraft("");
  }

  return (
    <div className="page dashboard">
      <section className="hero">
        <div className="hero-glow" aria-hidden="true" />

        <div className="orb" data-state={mode} aria-hidden="true">
          <span className="orb-ring orb-ring-1" />
          <span className="orb-ring orb-ring-2" />
          <span className="orb-core" />
        </div>

        <div className="hero-text">
          <p className="eyebrow">Personal intelligence system</p>
          <h2>
            REVANTH ONE <span className="hero-accent">online</span>
          </h2>
          <p className="hero-sub">
            {online
              ? model && model.mode === "ollama"
                ? "Connected to the local model " + model.model + ". Everything runs on this machine."
                : "Backend is healthy. The model adapter is in mock mode, so replies are rule-based until Ollama is connected."
              : health.state === "down"
                ? "Backend unreachable. Start it with npm run dev:server in the project folder."
                : "Checking the backend…"}
          </p>

          <div className="hero-actions">
            <StatusPill health={health} onClick={onRefresh} />
            <button type="button" className="ghost-btn" onClick={() => onNavigate("chat")}>
              Open chat
            </button>
            <button type="button" className="ghost-btn" onClick={() => onNavigate("settings")}>
              Settings
            </button>
          </div>
        </div>
      </section>

      <section className="card quick-card">
        <h3 className="card-title">Quick command</h3>
        <form onSubmit={submit} className="quick-form">
          <input
            className="quick-input"
            value={draft}
            onChange={(e) => setDraft(e.target.value.slice(0, 4000))}
            placeholder="Type a request, or press Speak and talk…"
            aria-label="Quick command"
          />
          <VoiceButton
            lang={settings.lang}
            onText={(text) => {
              setDraft(text);
              setVoiceError("");
            }}
            onError={(err) => setVoiceError(err.message)}
            label="Speak"
          />
          <button type="submit" className="send-btn" disabled={!draft.trim()}>
            Send
          </button>
        </form>

        {!speechSupport.recognition && (
          <p className="hint">
            Voice input needs Chrome or Edge. Typing works everywhere.
          </p>
        )}
        {voiceError && <p className="error-line">{voiceError}</p>}
      </section>

      <section className="grid-3">
        <div className="card stat">
          <span className="stat-label">Backend</span>
          <strong className={"stat-value " + (online ? "good" : health.state === "down" ? "bad" : "")}>
            {online ? "Online" : health.state === "down" ? "Offline" : "Checking"}
          </strong>
          <span className="stat-foot">
            {online ? health.latencyMs + " ms response" : health.error || "…"}
          </span>
        </div>

        <div className="card stat">
          <span className="stat-label">Model</span>
          <strong className={"stat-value " + (mode === "ollama" ? "good" : mode === "offline" ? "bad" : "warn")}>
            {mode === "ollama" ? "Local model" : mode === "mock" ? "Mock engine" : mode === "offline" ? "Unknown" : "Checking"}
          </strong>
          <span className="stat-foot">{model ? model.model : "no data yet"}</span>
        </div>

        <div className="card stat">
          <span className="stat-label">Server uptime</span>
          <strong className="stat-value">{system ? formatUptime(health.data.uptimeSeconds) : "—"}</strong>
          <span className="stat-foot">{system ? "Node " + system.nodeVersion : "—"}</span>
        </div>
      </section>

      <section className="card">
        <h3 className="card-title">System health</h3>

        {health.state === "down" ? (
          <div className="alert">
            <strong>Backend not reachable.</strong>
            <p>{health.error}</p>
            <p className="hint">
              In a terminal inside the project folder run: npm run dev:server — then press the status
              badge above to recheck.
            </p>
          </div>
        ) : (
          <dl className="kv">
            <div>
              <dt>Service</dt>
              <dd>{online ? health.data.service + " v" + health.data.version : "…"}</dd>
            </div>
            <div>
              <dt>Platform</dt>
              <dd>{system ? system.platform : "…"}</dd>
            </div>
            <div>
              <dt>Process memory</dt>
              <dd>{system ? system.memoryUsedMb + " MB used of " + system.totalMemoryMb + " MB" : "…"}</dd>
            </div>
            <div>
              <dt>Model endpoint</dt>
              <dd className="mono">{model ? model.ollama.url : "…"}</dd>
            </div>
            <div>
              <dt>Adapter note</dt>
              <dd>{model ? model.note : "…"}</dd>
            </div>
            <div>
              <dt>Last check</dt>
              <dd>{health.checkedAt ? health.checkedAt.toLocaleTimeString("en-IN") : "…"}</dd>
            </div>
          </dl>
        )}
      </section>

      <section className="grid-2">
        <div className="card">
          <h3 className="card-title">Built in phase 1</h3>
          <ul className="check-list">
            {PHASE_ONE_ITEMS.map((item) => (
              <li key={item}>
                <span className="tick" aria-hidden="true">
                  ✓
                </span>
                {item}
              </li>
            ))}
          </ul>
        </div>

        <div className="card">
          <h3 className="card-title">Next up</h3>
          <ul className="plain-list">
            {NEXT_PHASE_ITEMS.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
          <p className="hint">
            Locked modules stay visible in the sidebar so the plan is clear, but they do nothing yet.
          </p>
        </div>
      </section>
    </div>
  );
}
