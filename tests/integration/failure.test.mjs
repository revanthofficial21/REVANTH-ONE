import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { once } from "node:events";
import { startFakeOllama, parseSSE } from "./helpers/fakeOllama.mjs";

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "revanth-fail-"));
process.env.DATA_DIR = dataDir;
process.env.NODE_ENV = "test";
process.env.OLLAMA_TIMEOUT_MS = "2000";

let fake;
let server;
let base;

before(async () => {
  // The model endpoint answers every chat call with a 500.
  fake = await startFakeOllama({ failChat: true, failStatus: 500 });
  process.env.OLLAMA_URL = fake.url;

  const { default: app } = await import("../../server/app.js");
  server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  base = "http://127.0.0.1:" + server.address().port;
});

after(async () => {
  server.close();
  await fake.close();
  fs.rmSync(dataDir, { recursive: true, force: true });
});

test("a failing model falls back to mock and says so", async () => {
  const res = await fetch(base + "/api/chat/stream", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ messages: [{ role: "user", content: "hello" }] }),
  });

  const events = parseSSE(await res.text());
  const done = events.find((e) => e.event === "done");

  assert.equal(done.data.mode, "mock");
  assert.match(done.data.warning, /failed/i);

  const text = events.filter((e) => e.event === "delta").map((e) => e.data.text).join("");
  assert.ok(text.length > 0, "the user still gets an answer");
});

test("the upstream error is logged but never sent to the browser", async () => {
  const res = await fetch(base + "/api/chat/stream", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ messages: [{ role: "user", content: "hello again" }] }),
  });

  const raw = await res.text();
  assert.doesNotMatch(raw, /model exploded/);
  assert.doesNotMatch(raw, /at Object|node_modules|\.js:\d+/);
});
