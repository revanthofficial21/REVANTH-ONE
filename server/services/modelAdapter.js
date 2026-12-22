import config from "../config.js";
import { mockReply } from "./mockModel.js";

// The adapter is the only place that knows how to talk to a model.
// Swap the engine here (Ollama today, another runtime later) and the rest of
// REVANTH ONE keeps working unchanged.

let cache = { at: 0, status: null };
const CACHE_MS = 15000;

// A reply is text; anything past this is a broken or hostile endpoint, not a
// model answer. Without a cap, res.text() would happily buffer gigabytes.
const MAX_RESPONSE_BYTES = 1024 * 1024;

async function readCapped(res, limit) {
  if (!res.body) return "";

  const reader = res.body.getReader();
  const chunks = [];
  let received = 0;

  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;

    received += value.byteLength;
    if (received > limit) {
      await reader.cancel().catch(() => {});
      throw new Error("Response larger than " + limit + " bytes");
    }
    chunks.push(Buffer.from(value));
  }

  return Buffer.concat(chunks).toString("utf8");
}

async function fetchJson(url, options = {}, timeoutMs = 1500) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { ...options, signal: controller.signal });
    const body = await readCapped(res, MAX_RESPONSE_BYTES);
    if (!res.ok) {
      throw new Error("HTTP " + res.status + " " + body.slice(0, 160));
    }
    return body ? JSON.parse(body) : {};
  } finally {
    clearTimeout(timer);
  }
}

function nameMatches(installed, wanted) {
  const base = wanted.split(":")[0];
  return installed.some((name) => {
    const clean = name.replace(/:latest$/, "");
    return clean === wanted || clean === base || clean.split(":")[0] === base;
  });
}

export async function probeOllama() {
  try {
    const data = await fetchJson(
      config.ollama.url + "/api/tags",
      {},
      config.ollama.probeTimeoutMs
    );
    const installed = (data.models || []).map((m) => m.name);
    return {
      reachable: true,
      hasModel: nameMatches(installed, config.ollama.model),
      installed: installed.slice(0, 12),
      error: null,
    };
  } catch (err) {
    const cause = err.cause && (err.cause.code || err.cause.message);
    return {
      reachable: false,
      hasModel: false,
      installed: [],
      error:
        err.name === "AbortError"
          ? "timeout after " + config.ollama.probeTimeoutMs + "ms"
          : cause
            ? err.message + " (" + cause + ")"
            : err.message,
    };
  }
}

export async function getStatus({ refresh = false } = {}) {
  if (!refresh && cache.status && Date.now() - cache.at < CACHE_MS) {
    return cache.status;
  }

  const probe = await probeOllama();
  const mode = probe.reachable && probe.hasModel ? "ollama" : "mock";

  const status = {
    mode,
    adapter: "ollama-adapter",
    model: mode === "ollama" ? config.ollama.model : "mock-engine",
    ollama: {
      url: config.ollama.url,
      reachable: probe.reachable,
      hasModel: probe.hasModel,
      installed: probe.installed,
      error: probe.error,
    },
    note:
      mode === "ollama"
        ? "Local model is ready. Replies come from " + config.ollama.model + "."
        : probe.reachable
          ? "Ollama is running but " +
            config.ollama.model +
            " is not installed. Run: ollama pull " +
            config.ollama.model
          : "Ollama is not reachable at " +
            config.ollama.url +
            ". Replies come from the built-in mock engine.",
  };

  cache = { at: Date.now(), status };
  return status;
}

export async function chat(messages) {
  const status = await getStatus();
  const started = Date.now();

  if (status.mode === "ollama") {
    try {
      const data = await fetchJson(
        config.ollama.url + "/api/chat",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            model: config.ollama.model,
            messages,
            stream: false,
            options: { temperature: 0.7, num_predict: 320 },
          }),
        },
        config.ollama.timeoutMs
      );

      const reply = ((data.message && data.message.content) || "").trim();
      if (!reply) throw new Error("Model returned an empty message");

      return {
        reply,
        mode: "ollama",
        model: config.ollama.model,
        latencyMs: Date.now() - started,
        warning: null,
      };
    } catch (err) {
      // Never hide a model failure: log it and tell the client too.
      console.error("[adapter] Ollama chat failed: " + err.message);
      return {
        reply: mockReply(messages),
        mode: "mock",
        model: "mock-engine",
        latencyMs: Date.now() - started,
        warning:
          "The local model call failed (" + err.message + "). This reply came from the mock engine.",
      };
    }
  }

  return {
    reply: mockReply(messages),
    mode: "mock",
    model: "mock-engine",
    latencyMs: Date.now() - started,
    warning: status.note,
  };
}

export function invalidateStatus() {
  cache = { at: 0, status: null };
}
