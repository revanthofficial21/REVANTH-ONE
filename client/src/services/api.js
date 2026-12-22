import { loadJSON } from "./storage.js";
import { createSSEParser } from "./sse.js";

// In development the Vite proxy forwards /api to the backend, so the default
// relative base works with zero configuration.
export function getApiBase() {
  const settings = loadJSON("settings", {});
  const raw = String(settings.apiBase || "").trim().replace(/\/+$/, "");
  if (!raw) return "/api";
  return raw.endsWith("/api") ? raw : raw + "/api";
}

function authHeaders() {
  const settings = loadJSON("settings", {});
  const token = String(settings.authToken || "").trim();
  return token ? { Authorization: "Bearer " + token } : {};
}

async function request(path, { method = "GET", body, timeoutMs = 60000 } = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const url = getApiBase() + path;

  try {
    const res = await fetch(url, {
      method,
      headers: { ...authHeaders(), ...(body ? { "Content-Type": "application/json" } : {}) },
      body: body ? JSON.stringify(body) : undefined,
      signal: controller.signal,
    });

    const text = await res.text();
    let data = null;

    if (text) {
      try {
        data = JSON.parse(text);
      } catch {
        throw new Error(
          "The backend answered with something that is not JSON (HTTP " +
            res.status +
            "). Check the server terminal."
        );
      }
    }

    if (!res.ok) {
      const message =
        (data && data.error && data.error.message) ||
        "Request failed with HTTP " + res.status + ".";
      const err = new Error(message);
      err.status = res.status;
      err.code = data && data.error && data.error.code;
      throw err;
    }

    return data;
  } catch (err) {
    if (err.name === "AbortError") {
      throw new Error(
        "The backend did not answer within " + Math.round(timeoutMs / 1000) + " seconds."
      );
    }
    if (err instanceof TypeError) {
      throw new Error(
        "Cannot reach the backend at " + url + ". Is the server running? Start it with: npm run dev:server"
      );
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

export function getHealth(refresh = false) {
  return request("/health" + (refresh ? "?refresh=1" : ""), { timeoutMs: 8000 });
}

export function getModelStatus(refresh = false) {
  return request("/models" + (refresh ? "?refresh=1" : ""), { timeoutMs: 8000 });
}

export function sendChat(messages) {
  return request("/chat", { method: "POST", body: { messages }, timeoutMs: 90000 });
}

// Streaming: fetch + SSE. Calls onMeta once, onDelta per chunk, then onDone.
// A user cancellation is reported as onDone({ cancelled: true }), not an error.
export async function streamChat(messages, { onMeta, onDelta, onDone, onError, signal } = {}) {
  const url = getApiBase() + "/chat/stream";

  let res;
  try {
    res = await fetch(url, {
      method: "POST",
      headers: { ...authHeaders(), "Content-Type": "application/json" },
      body: JSON.stringify({ messages }),
      signal,
    });
  } catch (err) {
    if (err.name === "AbortError") {
      if (onDone) onDone({ cancelled: true });
      return;
    }
    throw new Error("Cannot reach the backend at " + url + ". Is the server running?");
  }

  if (!res.ok) {
    let message = "The server refused the request (HTTP " + res.status + ").";
    try {
      const body = await res.json();
      if (body && body.error && body.error.message) message = body.error.message;
    } catch {
      /* keep the generic message */
    }
    const error = new Error(message);
    error.status = res.status;
    throw error;
  }

  if (!res.body) throw new Error("This browser cannot read a streamed response.");

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  const parse = createSSEParser();
  let finished = false;

  const handle = (events) => {
    for (const evt of events) {
      if (evt.event === "meta" && onMeta) onMeta(evt.data || {});
      else if (evt.event === "delta" && onDelta && evt.data && typeof evt.data.text === "string") onDelta(evt.data.text);
      else if (evt.event === "done") {
        finished = true;
        if (onDone) onDone(evt.data || {});
      } else if (evt.event === "error") {
        finished = true;
        const message = (evt.data && evt.data.message) || "The stream failed.";
        if (onError) onError(new Error(message));
      }
    }
  };

  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      handle(parse(decoder.decode(value, { stream: true })));
    }
    handle(parse(decoder.decode()));
  } catch (err) {
    if (err.name === "AbortError" || (signal && signal.aborted)) {
      if (onDone) onDone({ cancelled: true });
      return;
    }
    throw err;
  }

  if (!finished) {
    if (onError) onError(new Error("The connection closed before the reply finished."));
  }
}

// ---------------------------------------------------------------- memory

export async function getMemory(query = "") {
  const suffix = query ? "?q=" + encodeURIComponent(query) : "";
  return request("/memory" + suffix, { timeoutMs: 15000 });
}

export function addMemory({ text, tags }) {
  return request("/memory", {
    method: "POST",
    body: { text, tags, approved: true },
    timeoutMs: 15000,
  });
}

export function updateMemory(id, { text, tags }) {
  return request("/memory/" + encodeURIComponent(id), {
    method: "PATCH",
    body: { text, tags },
    timeoutMs: 15000,
  });
}

export function deleteMemory(id) {
  return request("/memory/" + encodeURIComponent(id), { method: "DELETE", timeoutMs: 15000 });
}

export function deleteAllMemory() {
  return request("/memory?confirm=all", { method: "DELETE", timeoutMs: 15000 });
}
