import { useState } from "react";
import { speak } from "../services/speech.js";
import MessageBody from "./MessageBody.jsx";

function formatTime(at) {
  try {
    return new Date(at).toLocaleTimeString("en-IN", {
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return "";
  }
}

export default function ChatMessage({ message, settings, onError }) {
  const [copied, setCopied] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const isUser = message.role === "user";

  async function copy() {
    try {
      await navigator.clipboard.writeText(message.content);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch (err) {
      if (onError) onError(new Error("Could not copy to the clipboard: " + err.message));
    }
  }

  function play() {
    setSpeaking(true);
    speak(message.content, {
      lang: settings.lang,
      rate: settings.rate,
      onEnd: (err) => {
        setSpeaking(false);
        if (err && onError) onError(err);
      },
    });
  }

  return (
    <article className={"msg " + (isUser ? "msg-user" : "msg-assistant") + (message.streaming ? " streaming" : "")}>
      <div className="msg-head">
        <span className="msg-role">{isUser ? "You" : "REVANTH ONE"}</span>
        {!isUser && message.mode && (
          <span className={"msg-mode mode-" + message.mode}>{message.mode}</span>
        )}
        <span className="msg-time">{formatTime(message.at)}</span>
      </div>

      <MessageBody content={message.content} onError={onError} />

      <div className="msg-actions">
        <button type="button" className="text-btn" onClick={copy}>
          {copied ? "Copied" : "Copy"}
        </button>
        {!isUser && (
          <button type="button" className="text-btn" onClick={play} disabled={speaking}>
            {speaking ? "Speaking…" : "Read aloud"}
          </button>
        )}
        {!isUser && message.latencyMs != null && (
          <span className="msg-meta">{message.latencyMs} ms</span>
        )}
      </div>
    </article>
  );
}
