import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { once } from "node:events";

// A separate process: the token is read once, at import.
const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "revanth-auth-"));
process.env.DATA_DIR = dataDir;
process.env.NODE_ENV = "test";
process.env.AUTH_TOKEN = "test-token-123456";
process.env.OLLAMA_URL = "http://127.0.0.1:9";

let server;
let base;

before(async () => {
  const { default: app } = await import("../../server/app.js");
  server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  base = "http://127.0.0.1:" + server.address().port;
});

after(() => {
  server.close();
  fs.rmSync(dataDir, { recursive: true, force: true });
});

const auth = { Authorization: "Bearer test-token-123456" };

test("chat is refused without a token and accepted with one", async () => {
  const noToken = await fetch(base + "/api/chat", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ messages: [{ role: "user", content: "hi" }] }),
  });
  assert.equal(noToken.status, 401);
  assert.equal((await noToken.json()).error.code, "UNAUTHORIZED");

  const wrong = await fetch(base + "/api/chat", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: "Bearer wrong" },
    body: JSON.stringify({ messages: [{ role: "user", content: "hi" }] }),
  });
  assert.equal(wrong.status, 401);

  const good = await fetch(base + "/api/chat", {
    method: "POST",
    headers: { "Content-Type": "application/json", ...auth },
    body: JSON.stringify({ messages: [{ role: "user", content: "hi" }] }),
  });
  assert.equal(good.status, 200);
});

test("the streaming endpoint is protected too", async () => {
  const res = await fetch(base + "/api/chat/stream", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ messages: [{ role: "user", content: "hi" }] }),
  });
  assert.equal(res.status, 401);
});

test("memory is protected", async () => {
  assert.equal((await fetch(base + "/api/memory")).status, 401);

  const created = await fetch(base + "/api/memory", {
    method: "POST",
    headers: { "Content-Type": "application/json", ...auth },
    body: JSON.stringify({ text: "authorised note", approved: true }),
  });
  assert.equal(created.status, 201);

  const list = await fetch(base + "/api/memory", { headers: auth });
  assert.equal(list.status, 200);
  assert.equal((await list.json()).entries.length, 1);
});

test("health stays public but hides system detail without a token", async () => {
  const anonymous = await (await fetch(base + "/api/health")).json();
  assert.equal(anonymous.status, "ok");
  assert.equal(anonymous.system, undefined);
  assert.equal(anonymous.model.ollama, undefined);

  const authorised = await (await fetch(base + "/api/health", { headers: auth })).json();
  assert.ok(authorised.system);
  assert.ok(authorised.model.ollama);
});
