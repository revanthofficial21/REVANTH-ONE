import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

// Minimal .env loader. The README tells people to copy .env.example to .env, so
// something has to read it — before this, those variables were silently ignored.
// No dependency, no interpolation, and never overrides a variable that is
// already set in the real environment.
const here = path.dirname(fileURLToPath(import.meta.url));

function loadEnvFile() {
  const candidates = [path.resolve(here, "..", ".env"), path.resolve(process.cwd(), ".env")];

  for (const file of candidates) {
    if (!fs.existsSync(file)) continue;

    for (const line of fs.readFileSync(file, "utf8").split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) continue;

      const eq = trimmed.indexOf("=");
      if (eq === -1) continue;

      const key = trimmed.slice(0, eq).trim();
      if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(key)) continue;

      let value = trimmed.slice(eq + 1).trim();
      const quoted =
        (value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith("'") && value.endsWith("'"));
      if (quoted) value = value.slice(1, -1);

      if (process.env[key] === undefined) process.env[key] = value;
    }

    return file;
  }

  return null;
}

export const envFile = loadEnvFile();

// Central configuration. Everything overridable with environment variables,
// so no secret or machine-specific value is ever hard-coded in the source.
function splitOrigins(raw) {
  return String(raw || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

const LOOPBACK = ["127.0.0.1", "::1", "localhost", "0:0:0:0:0:0:0:1"];

export function isLoopbackHost(host) {
  return LOOPBACK.includes(String(host || "").toLowerCase());
}

const config = {
  version: "0.6.1",
  phase: 1,
  port: Number(process.env.PORT) || 5050,
  // Loopback by default. A host like Render needs HOST=0.0.0.0.
  host: process.env.HOST || "127.0.0.1",
  nodeEnv: process.env.NODE_ENV || "development",

  // Shared secret for the API. Empty means "local only, no token".
  authToken: process.env.AUTH_TOKEN || "",

  // Trust X-Forwarded-For only when a reverse proxy you control is in front.
  // Trusting it unconditionally would let a direct client spoof its IP and
  // walk around the rate limits.
  trustProxy: process.env.TRUST_PROXY === "1",

  // Extra host names to answer to, beyond loopback. Needed when the server is
  // reached through a proxy that forwards a public name.
  allowedHosts: splitOrigins(process.env.ALLOWED_HOSTS || ""),

  // Escape hatch for the "no token on a public interface" startup guard.
  allowInsecure: process.env.ALLOW_INSECURE === "1",

  // Only these browser origins may call the API.
  allowedOrigins: splitOrigins(
    process.env.ALLOWED_ORIGINS || "http://localhost:5173,http://127.0.0.1:5173"
  ),

  ollama: {
    url: (process.env.OLLAMA_URL || "http://127.0.0.1:11434").replace(/\/+$/, ""),
    // Only http(s) endpoints are allowed; anything else is rejected at startup
    // so a typo cannot turn the adapter into a local file reader.
    urlValid: /^https?:\/\/[^\s]+$/i.test(process.env.OLLAMA_URL || "http://127.0.0.1:11434"),
    model: process.env.REVANTH_MODEL || "qwen2.5:0.5b",
    timeoutMs: Number(process.env.OLLAMA_TIMEOUT_MS) || 45000,
    probeTimeoutMs: 1500,
  },

  // Where local memory lives. Kept out of the repo and out of client/dist.
  dataDir: process.env.DATA_DIR || path.resolve(here, "..", "data"),

  memory: {
    enabled: process.env.MEMORY_ENABLED !== "0",
    maxEntries: 200,
    maxEntryChars: 500,
    promptMaxEntries: 5,
    promptMaxChars: 600,
  },

  limits: {
    maxMessages: 20,
    maxContentChars: 4000,
    jsonBodyLimit: "64kb",
    rateLimitWindowMs: 60 * 1000,
    rateLimitMax: 30,
  },
};

// Computed once so middleware does not re-parse it per request.
config.bindsLoopback = isLoopbackHost(config.host);

export default config;
