import { useEffect, useRef } from "react";
import VoiceButton from "./VoiceButton.jsx";

export default function ChatInput({
  value,
  onChange,
  onSend,
  busy,
  streaming = false,
  onStop,
  lang,
  onError,
  autoFocus = false,
}) {
  const ref = useRef(null);

  useEffect(() => {
    if (autoFocus && ref.current) ref.current.focus();
  }, [autoFocus]);

  // Grow with the text up to 150px, then scroll. A fixed 46px box made anything
  // longer than one line painful to write.
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = Math.min(el.scrollHeight, 150) + "px";
  }, [value]);

  function handleKeyDown(event) {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      onSend();
    }
  }

  const remaining = 4000 - value.length;

  return (
    <div className="composer">
      <textarea
        ref={ref}
        className="composer-input"
        rows={1}
        value={value}
        placeholder="Ask REVANTH ONE anything…"
        title="Enter to send, Shift+Enter for a new line"
        onChange={(e) => onChange(e.target.value.slice(0, 4000))}
        onKeyDown={handleKeyDown}
        disabled={busy}
        aria-label="Message"
      />

      <div className="composer-actions">
        <VoiceButton
          lang={lang}
          disabled={busy}
          onText={(text) => onChange(text)}
          onError={onError}
        />

        {remaining < 400 && <span className="composer-count">{remaining}</span>}

        {streaming ? (
          <button type="button" className="stop-btn" onClick={onStop} aria-label="Stop generating">
            Stop
          </button>
        ) : (
          <button
            type="button"
            className="send-btn"
            onClick={onSend}
            disabled={busy || !value.trim()}
          >
            {busy ? "Thinking…" : "Send"}
          </button>
        )}
      </div>
    </div>
  );
}
