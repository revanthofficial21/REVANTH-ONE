#!/usr/bin/env node
// Smoke test for a running REVANTH ONE backend.
//
//   node scripts/smoke-test.mjs http://127.0.0.1:5050
//   node scripts/smoke-test.mjs https://your-app.onrender.com <access-token>
//
// Exits 0 when every check passes, 1 otherwise.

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
