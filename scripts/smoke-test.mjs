#!/usr/bin/env node
// Smoke test for a running REVANTH ONE backend.
//
//   node scripts/smoke-test.mjs http://127.0.0.1:5050
//   node scripts/smoke-test.mjs https://your-app.onrender.com <access-token>
//
// Exits 0 when every check passes, 1 otherwise.

import http from "node:http";

const base = (process.argv[2] || "http://127.0.0.1:5050").replace(/\/+$/, "");
const token = process.argv[3] || process.env.AUTH_TOKEN || "";

let failures = 0;

function headers(extra = {}) {
  const h = { ...extra };
  if (token) h.Authorization = "Bearer " + token;
  return h;
}

function check(name, ok, detail) {
  if (ok) {
    console.log("  PASS  " + name);
  } else {
    failures += 1;
    console.log("  FAIL  " + name + (detail ? "  -> " + detail : ""));
  }
}

async function call(path, options = {}) {
  const res = await fetch(base + path, { ...options, headers: headers(options.headers) });
  let body = null;
  const text = await res.text();
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = { raw: text.slice(0, 200) };
  }
  return { status: res.status, body };
}

function rawStatus(url, hostHeader) {
  return new Promise((resolve, reject) => {
    const u = new URL(url);
    const req = http.request(
      {
        hostname: u.hostname.replace(/^\[|\]$/g, ""),
        port: u.port || 80,
        path: u.pathname + u.search,
        method: "GET",
        headers: { Host: hostHeader },
      },
      (res) => {
        res.resume();
        res.on("end", () => resolve(res.statusCode));
      }
    );
    req.on("error", reject);
    req.end();
  });
}

async function main() {
  console.log("REVANTH ONE smoke test -> " + base + (token ? " (with token)" : " (no token)"));
  console.log("");

  const health = await call("/api/health");
  check("GET /api/health returns 200", health.status === 200, "status " + health.status);
  check("health reports status ok", health.body?.status === "ok");
  check(
    "model mode is ollama or mock",
    health.body?.model?.mode === "ollama" || health.body?.model?.mode === "mock",
    String(health.body?.model?.mode)
  );

  const chat = await call("/api/chat", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ messages: [{ role: "user", content: "hello" }] }),
  });
  const chatOk = chat.status === 200 && typeof chat.body?.reply === "string" && chat.body.reply.length > 0;
  check("POST /api/chat returns a reply", chatOk, "status " + chat.status + " " + JSON.stringify(chat.body).slice(0, 120));

  const bad = await call("/api/chat", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ messages: [{ role: "hacker", content: "x" }] }),
  });
  check("invalid role is rejected with 400", bad.status === 400, "status " + bad.status);

  const missing = await call("/api/chat", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({}),
  });
  check("missing messages is rejected with 400", missing.status === 400, "status " + missing.status);

  const notFound = await call("/api/does-not-exist");
  check("unknown API route returns 404", notFound.status === 404, "status " + notFound.status);

  if (token) {
    const noToken = await fetch(base + "/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ messages: [{ role: "user", content: "hello" }] }),
    });
    check("chat without the token is rejected with 401", noToken.status === 401, "status " + noToken.status);
  }

  const streamRes = await call("/api/chat/stream", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ messages: [{ role: "user", content: "hello" }] }),
  });
  // call() parses JSON, so read the raw body with fetch for the SSE check.
  const rawStream = await fetch(base + "/api/chat/stream", {
    method: "POST",
    headers: { ...headers(), "Content-Type": "application/json" },
    body: JSON.stringify({ messages: [{ role: "user", content: "hello" }] }),
  });
  const sse = await rawStream.text();
  const hasMeta = /event: meta/.test(sse);
  const hasDelta = /event: delta/.test(sse);
  const hasDone = /event: done/.test(sse);
  check("POST /api/chat/stream streams meta, deltas and done", hasMeta && hasDelta && hasDone,
    "meta=" + hasMeta + " delta=" + hasDelta + " done=" + hasDone);
  check("the stream is sent as text/event-stream",
    /text\/event-stream/.test(rawStream.headers.get("content-type") || ""),
    String(rawStream.headers.get("content-type")));

  const memoryConsent = await call("/api/memory", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text: "smoke test should not be stored" }),
  });
  check("memory refuses a write without approval", memoryConsent.status === 400 || memoryConsent.status === 403,
    "status " + memoryConsent.status);

  const memoryList = await call("/api/memory");
  check("memory list answers", memoryList.status === 200, "status " + memoryList.status);

  // ---- security checks ----
  const oversized = await call("/api/chat", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ messages: [{ role: "user", content: "A".repeat(100000) }] }),
  });
  check("an oversized body is refused with 413", oversized.status === 413, "status " + oversized.status);

  const malformed = await fetch(base + "/api/chat", {
    method: "POST",
    headers: { ...headers(), "Content-Type": "application/json" },
    body: '{"messages": [',
  });
  check("malformed JSON is refused with 400", malformed.status === 400, "status " + malformed.status);

  const foreign = await fetch(base + "/api/health", { headers: { Origin: "http://evil.example" } });
  check("a foreign browser origin is refused with 403", foreign.status === 403, "status " + foreign.status);

  const wrongMethod = await call("/api/chat", { method: "PUT" });
  check("an unsupported method is refused", wrongMethod.status === 404 || wrongMethod.status === 405, "status " + wrongMethod.status);

  // The Host check only applies to a loopback-bound server. fetch() cannot set
  // Host, so this one goes through node:http.
  if (/^(localhost|127\.0\.0\.1|\[::1\])$/.test(new URL(base).hostname)) {
    const status = await rawStatus(base + "/api/health", "evil.example");
    check("a spoofed Host header is refused with 421", status === 421, "status " + status);
  } else {
    console.log("  SKIP  spoofed Host header (server is not loopback-bound)");
  }

  const page = await fetch(base + "/");
  const html = await page.text();
  check(
    "client page is served at /",
    page.status === 200 && /<div id="root">/.test(html),
    "status " + page.status
  );

  console.log("");
  if (failures) {
    console.log(failures + " check(s) failed.");
    process.exit(1);
  }
  console.log("All checks passed.");
}

main().catch((err) => {
  console.error("smoke test crashed: " + err.message);
  process.exit(1);
});
