import { useEffect, useRef, useState } from "react";
import ChatInput from "../components/ChatInput.jsx";
import ChatMessage from "../components/ChatMessage.jsx";
import StatusPill from "../components/StatusPill.jsx";
import { sendChat } from "../services/api.js";
import { loadJSON, removeKey, saveJSON } from "../services/storage.js";
import { sanitizeMessages } from "../config/defaults.js";
import { speak, stopSpeaking } from "../services/speech.js";

function newId() {
  if (window.crypto && window.crypto.randomUUID) return window.crypto.randomUUID();
  return String(Date.now()) + "-" + Math.random().toString(16).slice(2);
}

const MAX_KEPT = 40;

export default function Chat({ health, settings, prefill, onConsumePrefill, onRefresh }) {
  const [messages, setMessages] = useState(() => sanitizeMessages(loadJSON("conversation", [])));
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const listRef = useRef(null);

  useEffect(() => {
    saveJSON("conversation", messages.slice(-MAX_KEPT));
  }, [messages]);

  useEffect(() => {
    const node = listRef.current;
    if (node) node.scrollTop = node.scrollHeight;
  }, [messages, busy]);

  useEffect(() => {
    if (!prefill) return;
    onConsumePrefill();
    send(prefill);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prefill]);

  useEffect(() => {
    return () => stopSpeaking();
  }, []);

  async function send(text) {
    const content = String(text || "").trim();
    if (!content || busy) return;

    const userMessage = { id: newId(), role: "user", content, at: Date.now() };
    const next = [...messages, userMessage];

    setMessages(next);
    setInput("");
    setError("");
    setNotice("");
    setBusy(true);

    try {
      const payload = next.slice(-20).map((m) => ({ role: m.role, content: m.content }));
      const data = await sendChat(payload);

      setMessages((current) => [
        ...current,
        {
          id: newId(),
          role: "assistant",
          content: data.reply,
          at: Date.now(),
          mode: data.mode,
          model: data.model,
          latencyMs: data.latencyMs,
        },
      ]);

      if (data.warning) setNotice(data.warning);

      if (settings.autoSpeak) {
        speak(data.reply, {
          lang: settings.lang,
          rate: settings.rate,
          onEnd: (err) => {
            if (err) setError(err.message);
          },
        });
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  function clearConversation() {
    if (messages.length && !window.confirm("Delete this conversation from this browser?")) {
      return;
    }
    setMessages([]);
    removeKey("conversation");
    setError("");
    setNotice("");
    stopSpeaking();
  }

  const model = health.state === "ok" ? health.data.model : null;

  return (
    <div className="page chat-page">
      <div className="chat-head">
        <div>
          <p className="eyebrow">Conversation</p>
          <h2 className="chat-title">
            {model && model.mode === "ollama" ? "Local model session" : "Mock session"}
          </h2>
          <p className="hint">
            {model ? model.note : "Waiting for the backend…"} History stays in this browser only.
          </p>
        </div>

        <div className="chat-head-actions">
          <StatusPill health={health} onClick={onRefresh} compact />
          <button type="button" className="ghost-btn" onClick={clearConversation}>
            Clear
          </button>
        </div>
      </div>

      <div className="chat-list" ref={listRef} role="log" aria-live="polite" aria-label="Conversation">
        {messages.length === 0 && !busy && (
          <div className="empty-state">
            <div className="empty-orb" aria-hidden="true" />
            <h3>Start a conversation</h3>
            <p>
              Type below, or press Speak and talk. In mock mode REVANTH ONE only follows fixed rules — connect
              Ollama in Settings for real answers.
            </p>
          </div>
        )}

        {messages.map((message) => (
          <ChatMessage key={message.id} message={message} settings={settings} onError={(e) => setError(e.message)} />
        ))}

        {busy && (
          <div className="msg msg-assistant">
            <div className="msg-head">
              <span className="msg-role">REVANTH ONE</span>
            </div>
            <div className="typing" aria-label="Generating a reply">
              <span />
              <span />
              <span />
            </div>
          </div>
        )}
      </div>

      {error && (
        <div className="alert alert-error">
          <strong>Something went wrong</strong>
          <p>{error}</p>
          <button type="button" className="text-btn" onClick={() => setError("")}>
            Dismiss
          </button>
        </div>
      )}

      {notice && !error && (
        <div className="alert alert-notice">
          <p>{notice}</p>
          <button type="button" className="text-btn" onClick={() => setNotice("")}>
            Dismiss
          </button>
        </div>
      )}

      <ChatInput
        value={input}
        onChange={setInput}
        onSend={() => send(input)}
        busy={busy}
        lang={settings.lang}
        onError={(e) => setError(e.message)}
        autoFocus
      />
    </div>
  );
}
