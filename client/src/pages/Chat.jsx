import { useEffect, useRef, useState } from "react";
import ChatInput from "../components/ChatInput.jsx";
import ChatMessage from "../components/ChatMessage.jsx";
import StatusPill from "../components/StatusPill.jsx";
import { sendChat, streamChat } from "../services/api.js";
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
  const [streaming, setStreaming] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const listRef = useRef(null);
  const abortRef = useRef(null);
  // A ref, not state: two clicks in the same tick would both read busy === false,
  // and the user would get two replies for one question.
  const busyRef = useRef(false);

  // Persist only settled messages: writing on every streamed token would hammer
  // localStorage on a small machine.
  useEffect(() => {
    if (messages.some((m) => m.streaming)) return;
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
    return () => {
      stopSpeaking();
      if (abortRef.current) abortRef.current.abort();
    };
  }, []);

  function patchMessage(id, patch) {
    setMessages((current) => current.map((m) => (m.id === id ? { ...m, ...patch } : m)));
  }

  function appendToMessage(id, text) {
    setMessages((current) =>
      current.map((m) => (m.id === id ? { ...m, content: m.content + text } : m))
    );
  }

  function stop() {
    if (abortRef.current) abortRef.current.abort();
  }

  async function send(text) {
    const content = String(text || "").trim();
    if (!content || busyRef.current) return;
    busyRef.current = true;

    const userMessage = { id: newId(), role: "user", content, at: Date.now() };
    const replyId = newId();

    setMessages((current) => [
      ...current,
      userMessage,
      { id: replyId, role: "assistant", content: "", at: Date.now(), streaming: true },
    ]);
    setInput("");
    setError("");
    setNotice("");
    setBusy(true);
    setStreaming(true);

    const payload = [...messages, userMessage]
      .slice(-20)
      .map((m) => ({ role: m.role, content: m.content }));

    const controller = new AbortController();
    abortRef.current = controller;

    let received = "";
    let settled = false;

    try {
      await streamChat(payload, {
        signal: controller.signal,
        onMeta: (meta) => patchMessage(replyId, { mode: meta.mode, model: meta.model }),
        onDelta: (chunk) => {
          received += chunk;
          appendToMessage(replyId, chunk);
        },
        onDone: (data) => {
          settled = true;

          // Only overwrite what the stream actually reported: a cancelled
          // stream sends { cancelled: true } and would otherwise erase the
          // mode that the meta event already set.
          const patch = { streaming: false };
          if (data.mode) patch.mode = data.mode;
          if (data.model) patch.model = data.model;
          if (typeof data.latencyMs === "number") patch.latencyMs = data.latencyMs;
          patchMessage(replyId, patch);

          if (data.cancelled) {
            if (!received) {
              setMessages((current) => current.filter((m) => m.id !== replyId));
            } else {
              setNotice("Reply stopped.");
            }
          } else if (data.warning) {
            setNotice(data.warning);
          }

          if (settings.autoSpeak && received) {
            speak(received, {
              lang: settings.lang,
              rate: settings.rate,
              onEnd: (err) => {
                if (err) setError(err.message);
              },
            });
          }
        },
        onError: (err) => {
          settled = true;
          patchMessage(replyId, { streaming: false });
          if (!received) setMessages((current) => current.filter((m) => m.id !== replyId));
          setError(err.message);
        },
      });
    } catch (err) {
      // A server without the streaming route still answers the old way.
      if (err.status === 404 || err.status === 405) {
        try {
          const data = await sendChat(payload);
          patchMessage(replyId, {
            streaming: false,
            content: data.reply,
            mode: data.mode,
            model: data.model,
            latencyMs: data.latencyMs,
          });
          if (data.warning) setNotice(data.warning);
          settled = true;
        } catch (fallbackErr) {
          setMessages((current) => current.filter((m) => m.id !== replyId));
          setError(fallbackErr.message);
          settled = true;
        }
      } else {
        setMessages((current) => current.filter((m) => m.id !== replyId));
        setError(err.message);
        settled = true;
      }
    } finally {
      abortRef.current = null;
      busyRef.current = false;
      setBusy(false);
      setStreaming(false);
      if (!settled) {
        patchMessage(replyId, { streaming: false });
      }
    }
  }

  function clearConversation() {
    if (messages.length && !window.confirm("Delete this conversation from this browser?")) {
      return;
    }
    if (abortRef.current) abortRef.current.abort();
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
              Type below, or press Speak and talk. In mock mode REVANTH ONE only follows fixed rules —
              connect Ollama in Settings for real answers.
            </p>
          </div>
        )}

        {messages.map((message) => (
          <ChatMessage
            key={message.id}
            message={message}
            settings={settings}
            onError={(e) => setError(e.message)}
          />
        ))}

        {busy && !streaming && (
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
        streaming={streaming}
        onStop={stop}
        lang={settings.lang}
        onError={(e) => setError(e.message)}
        autoFocus
      />
    </div>
  );
}
