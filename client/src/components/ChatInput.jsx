import { useEffect, useRef } from "react";
import VoiceButton from "./VoiceButton.jsx";

export default function ChatInput({
  value,
  onChange,
  onSend,
  busy,
  lang,
  onError,
  autoFocus = false,
}) {
  const ref = useRef(null);

  useEffect(() => {
    if (autoFocus && ref.current) ref.current.focus();
  }, [autoFocus]);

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

        <button
          type="button"
          className="send-btn"
          onClick={onSend}
          disabled={busy || !value.trim()}
        >
          {busy ? "Thinking…" : "Send"}
        </button>
      </div>
    </div>
  );
}
