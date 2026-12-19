import { loadJSON } from "./storage.js";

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
