// Central configuration. Everything overridable with environment variables,
// so no secret or machine-specific value is ever hard-coded in the source.
const config = {
  version: "0.1.0",
  phase: 1,
  port: Number(process.env.PORT) || 5050,
  // Bind to loopback only: the backend is never exposed to the network by default.
  host: process.env.HOST || "127.0.0.1",
  nodeEnv: process.env.NODE_ENV || "development",

  // Only these browser origins may call the API.
  allowedOrigins: (process.env.ALLOWED_ORIGINS ||
    "http://localhost:5173,http://127.0.0.1:5173")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean),

  ollama: {
    url: (process.env.OLLAMA_URL || "http://127.0.0.1:11434").replace(/\/+$/, ""),
    model: process.env.REVANTH_MODEL || "qwen2.5:0.5b",
    timeoutMs: Number(process.env.OLLAMA_TIMEOUT_MS) || 45000,
    probeTimeoutMs: 1500,
  },

  limits: {
    maxMessages: 20,
    maxContentChars: 4000,
    jsonBodyLimit: "64kb",
    rateLimitWindowMs: 60 * 1000,
    rateLimitMax: 30,
  },
};

export default config;
