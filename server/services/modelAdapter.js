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


// ---------------------------------------------------------------- streaming

// Ollama streams newline-delimited JSON. Chunks can split a line, so a buffer
// is kept and only complete lines are parsed.
const MAX_STREAM_BYTES = 2 * 1024 * 1024;

async function streamOllama(messages, { signal, onDelta }) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), config.ollama.timeoutMs);
  const forwardAbort = () => controller.abort();
  if (signal) signal.addEventListener("abort", forwardAbort);

  try {
    const res = await fetch(config.ollama.url + "/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model: config.ollama.model,
        messages,
        stream: true,
        options: { temperature: 0.7, num_predict: 320 },
      }),
      signal: controller.signal,
    });

    if (!res.ok) throw new Error("HTTP " + res.status);
    if (!res.body) throw new Error("Model returned no body");

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    let received = 0;
    let sawDone = false;

    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;

      received += value.byteLength;
      if (received > MAX_STREAM_BYTES) {
        await reader.cancel().catch(() => {});
        throw new Error("Stream exceeded " + MAX_STREAM_BYTES + " bytes");
      }

      buffer += decoder.decode(value, { stream: true });

      let newline = buffer.indexOf("\n");
      while (newline >= 0) {
        const line = buffer.slice(0, newline).trim();
        buffer = buffer.slice(newline + 1);

        if (line) {
          let chunk = null;
          try {
            chunk = JSON.parse(line);
          } catch {
            // A malformed line is skipped, not fatal: the stream may still be
            // delivering valid chunks after it.
            chunk = null;
          }

          if (chunk && chunk.error) throw new Error(String(chunk.error).slice(0, 120));

          const piece = chunk && chunk.message && chunk.message.content;
          if (typeof piece === "string" && piece) onDelta(piece);

          if (chunk && chunk.done) sawDone = true;
        }

        newline = buffer.indexOf("\n");
      }
    }

    // Flush a final line that arrived without a trailing newline.
    const rest = buffer.trim();
    if (rest) {
      try {
        const chunk = JSON.parse(rest);
        const piece = chunk && chunk.message && chunk.message.content;
        if (typeof piece === "string" && piece) onDelta(piece);
        if (chunk && chunk.done) sawDone = true;
      } catch {
        /* ignore a truncated tail */
      }
    }

    if (!sawDone) {
      // The stream ended without Ollama's done flag: suspicious, but content
      // already delivered is real, so this is only logged.
      console.warn("[adapter] Ollama stream ended without a done flag");
    }
  } finally {
    clearTimeout(timer);
    if (signal) signal.removeEventListener("abort", forwardAbort);
  }
}

// Deterministic, visibly chunked mock stream. Small delays keep the UI honest
// about what streaming looks like without pretending to be a model.
async function streamMock(messages, { signal, onDelta }) {
  const full = mockReply(messages);
  const size = 18;

  for (let i = 0; i < full.length; i += size) {
    if (signal && signal.aborted) throw new Error("aborted");
    onDelta(full.slice(i, i + size));
    await new Promise((resolve) => setTimeout(resolve, 12));
  }
}

export async function streamChat(messages, { signal, onDelta, onMeta } = {}) {
  const status = await getStatus();
  const started = Date.now();
  if (onMeta) onMeta({ mode: status.mode, model: status.mode === "ollama" ? config.ollama.model : "mock-engine" });

  if (status.mode === "ollama") {
    try {
      await streamOllama(messages, { signal, onDelta });
      return { mode: "ollama", model: config.ollama.model, latencyMs: Date.now() - started, warning: null };
    } catch (err) {
      // A client disconnect is not a model failure: do not fall back.
      if (signal && signal.aborted) throw err;

      console.error("[adapter] Ollama stream failed: " + err.message);
      await streamMock(messages, { signal, onDelta });
      return {
        mode: "mock",
        model: "mock-engine",
        latencyMs: Date.now() - started,
        warning:
          "The local model call failed (" + err.message + "). This reply came from the mock engine.",
      };
    }
  }

  await streamMock(messages, { signal, onDelta });
  return {
    mode: "mock",
    model: "mock-engine",
    latencyMs: Date.now() - started,
    warning: status.note,
  };
}

export function invalidateStatus() {
  cache = { at: 0, status: null };
}
