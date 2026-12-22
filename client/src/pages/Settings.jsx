/* global __REVANTH_VERSION__, __REVANTH_BUILD__ */
import { useState } from "react";
import StatusPill from "../components/StatusPill.jsx";
import { speechSupport } from "../services/speech.js";
import { clearAll, removeKey } from "../services/storage.js";
import { DEFAULT_SETTINGS, LANGUAGE_OPTIONS } from "../config/defaults.js";

export default function Settings({ settings, onChange, health, onRefresh }) {
  const [savedNote, setSavedNote] = useState("");

  function update(patch) {
    onChange({ ...settings, ...patch });
    setSavedNote("Saved");
    window.setTimeout(() => setSavedNote(""), 1500);
  }

  function resetSettings() {
    onChange({ ...DEFAULT_SETTINGS });
    setSavedNote("Settings reset");
    window.setTimeout(() => setSavedNote(""), 1500);
  }

  function clearConversation() {
    if (!window.confirm("Delete the saved conversation from this browser?")) return;
    removeKey("conversation");
    setSavedNote("Conversation deleted");
    window.setTimeout(() => setSavedNote(""), 1500);
  }

  function clearEverything() {
    if (!window.confirm("Delete all REVANTH ONE data stored in this browser (settings and conversation)?")) {
      return;
    }
    clearAll();
    onChange({ ...DEFAULT_SETTINGS });
    setSavedNote("All local data deleted");
    window.setTimeout(() => setSavedNote(""), 1500);
  }

  const model = health.state === "ok" ? health.data.model : null;

  return (
    <div className="page settings-page">
      <section className="card">
        <h3 className="card-title">Connection</h3>

        <label className="field">
          <span className="field-label">Backend API base</span>
          <input
            className="field-input mono"
            value={settings.apiBase}
            onChange={(e) => update({ apiBase: e.target.value })}
            placeholder="leave empty to use the Vite proxy (/api)"
            spellCheck="false"
          />
          <span className="field-hint">
            Empty is correct for normal use. Set something like http://192.168.1.5:5050 only when you
            deliberately open the backend to another device, and add that origin to ALLOWED_ORIGINS on
            the server.
          </span>
        </label>

        <label className="field">
          <span className="field-label">Access token</span>
          <input
            className="field-input mono"
            type="password"
            value={settings.authToken}
            onChange={(e) => update({ authToken: e.target.value })}
            placeholder="only needed when the server sets AUTH_TOKEN"
            spellCheck="false"
            autoComplete="off"
          />
          <span className="field-hint">
            Kept in this browser and sent as a Bearer token. Leave it empty for a local server,
            which needs no token.
          </span>
        </label>

        <div className="row">
          <StatusPill health={health} onClick={onRefresh} />
          <button type="button" className="ghost-btn" onClick={onRefresh}>
            Recheck now
          </button>
        </div>

        {model && (
          <dl className="kv tight">
            <div>
              <dt>Adapter</dt>
              <dd>{model.adapter}</dd>
            </div>
            <div>
              <dt>Mode</dt>
              <dd>{model.mode}</dd>
            </div>
            <div>
              <dt>Model</dt>
              <dd className="mono">{model.model}</dd>
            </div>
            <div>
              <dt>Ollama URL</dt>
              <dd className="mono">{model.ollama.url}</dd>
            </div>
            <div>
              <dt>Installed models</dt>
              <dd className="mono">
                {model.ollama.installed && model.ollama.installed.length
                  ? model.ollama.installed.join(", ")
                  : "none detected"}
              </dd>
            </div>
          </dl>
        )}
      </section>

      <section className="card">
        <h3 className="card-title">Voice</h3>

        <label className="field">
          <span className="field-label">Recognition and speech language</span>
          <select
            className="field-input"
            value={settings.lang}
            onChange={(e) => update({ lang: e.target.value })}
          >
            {LANGUAGE_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
          <span className="field-hint">
            Telugu and Hindi recognition quality depends on the browser engine. English is the most
            reliable in Phase 1.
          </span>
        </label>

        <label className="field">
          <span className="field-label">Speech rate · {Number(settings.rate).toFixed(1)}x</span>
          <input
            type="range"
            min="0.6"
            max="1.6"
            step="0.1"
            value={settings.rate}
            onChange={(e) => update({ rate: Number(e.target.value) })}
          />
        </label>

        <label className="switch">
          <input
            type="checkbox"
            checked={settings.autoSpeak}
            onChange={(e) => update({ autoSpeak: e.target.checked })}
          />
          <span>Read every reply aloud automatically</span>
        </label>

        <p className="hint">
          Speech input: {speechSupport.recognition ? "available in this browser" : "not available here"}.
          Speech output: {speechSupport.synthesis ? "available" : "not available"}.
        </p>

        <p className="hint">
          <strong>Privacy:</strong> browser speech recognition is not offline. Chrome and Edge
          send the audio of what you say to their own speech service. This app stores nothing
          and keeps no copy, but the audio does leave this machine. Typing avoids it entirely.
        </p>
      </section>

      <section className="card">
        <h3 className="card-title">Data on this device</h3>
        <p className="hint">
          Phase 1 stores settings and the conversation in this browser's localStorage. No account, no
          server copy, no telemetry.
        </p>

        <div className="row wrap">
          <button type="button" className="ghost-btn" onClick={clearConversation}>
            Delete conversation
          </button>
          <button type="button" className="ghost-btn" onClick={resetSettings}>
            Reset settings
          </button>
          <button type="button" className="danger-btn" onClick={clearEverything}>
            Delete all local data
          </button>
        </div>

        {savedNote && <p className="saved-note">{savedNote}</p>}
      </section>

      <section className="card">
        <h3 className="card-title">About</h3>
        <dl className="kv tight">
          <div>
            <dt>Frontend</dt>
            <dd>REVANTH ONE v{__REVANTH_VERSION__}</dd>
          </div>
          <div>
            <dt>Build</dt>
            <dd>{__REVANTH_BUILD__}</dd>
          </div>
          <div>
            <dt>Backend</dt>
            <dd>{health.state === "ok" ? "v" + health.data.version + " · phase " + health.data.phase : "unreachable"}</dd>
          </div>
          <div>
            <dt>Scope</dt>
            <dd>Phase 1: foundation, dashboard, chat, voice in the browser</dd>
          </div>
        </dl>
      </section>
    </div>
  );
}
