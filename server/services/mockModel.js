// Built-in fallback engine used when no local model is available.
// It is deliberately simple and rule-based: it never pretends to be the AI
// model. The UI labels every reply it produces as MOCK.

const RULES = [
  {
    test: /\b(hi|hii|hello|hey|namaste|namaskaram|good morning|good evening)\b/i,
    reply:
      "Hello. REVANTH ONE backend is running. I am currently answering from the built-in mock engine, not from a language model, so my replies are fixed rules. Connect Ollama to get real model answers.",
  },
  {
    test: /\b(who are you|what are you|your name)\b/i,
    reply:
      "I am REVANTH ONE, your local assistant. Phase 1 gives me a dashboard, a chat window and voice input in the browser. The reasoning comes from a model adapter, which is in mock mode right now.",
  },
  {
    test: /\b(help|what can you do|features|commands)\b/i,
    reply:
      "In Phase 1 I can: show backend health, hold a text conversation, keep the conversation in your browser, read replies aloud, and take voice input in Chrome or Edge. Tasks, notes, reminders and memory arrive in later phases.",
  },
  {
    test: /\b(status|health|online|working)\b/i,
    reply:
      "Backend: online. Model: mock engine. Open the Dashboard for the full health panel, or run ollama list in a terminal to check the local model.",
  },
  {
    test: /\b(ollama|model|qwen)\b/i,
    reply:
      "To switch me to a real local model: install Ollama, run 'ollama pull qwen2.5:0.5b', then restart the backend. The adapter detects the model automatically and the status badge turns to OLLAMA.",
  },
  {
    test: /\b(thank|thanks|ok|okay)\b/i,
    reply: "Noted. Ask me anything else, or open Settings to check the backend connection.",
  },
];

function normalise(text) {
  return String(text || "").trim();
}

export function mockReply(messages) {
  const last = Array.isArray(messages) ? messages[messages.length - 1] : null;
  const text = normalise(last && last.content);

  if (!text) {
    return "I did not receive any text. Type a message and send it again. (mock engine)";
  }

  for (const rule of RULES) {
    if (rule.test.test(text)) return rule.reply;
  }

  if (text.endsWith("?")) {
    return (
      "Mock engine here, so I cannot reason about that question yet. You asked: \"" +
      text.slice(0, 160) +
      "\". Connect Ollama (see Settings) and the same question goes to the local model instead. (mock engine)"
    );
  }

  return (
    "Received: \"" +
    text.slice(0, 160) +
    "\". This reply comes from the built-in mock engine, not a language model, so treat it as a connection test. (mock engine)"
  );
}
