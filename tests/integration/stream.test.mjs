import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { once } from "node:events";
import { startFakeOllama, parseSSE } from "./helpers/fakeOllama.mjs";

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "revanth-stream-"));
process.env.DATA_DIR = dataDir;
process.env.NODE_ENV = "test";
process.env.OLLAMA_TIMEOUT_MS = "3000";

let fake;
let server;
let base;

before(async () => {
  fake = await startFakeOllama({ reply: "Streamed from a fake model.", splitLine: true, malformedLine: true });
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

const stream = (body) =>
  fetch(base + "/api/chat/stream", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

test("a fake Ollama stream is passed through chunk by chunk", async () => {
  const res = await stream({ messages: [{ role: "user", content: "hello" }] });
  const events = parseSSE(await res.text());

  const meta = events.find((e) => e.event === "meta");
  assert.equal(meta.data.mode, "ollama");
  assert.equal(meta.data.model, "qwen2.5:0.5b");

  const text = events.filter((e) => e.event === "delta").map((e) => e.data.text).join("");
  assert.equal(text, "Streamed from a fake model.");

  const done = events.find((e) => e.event === "done");
  assert.equal(done.data.mode, "ollama");
  assert.equal(done.data.chars, text.length);
});

test("split lines and a malformed line do not break the stream", async () => {
  const res = await stream({ messages: [{ role: "user", content: "again" }] });
  const events = parseSSE(await res.text());

  const text = events.filter((e) => e.event === "delta").map((e) => e.data.text).join("");
  assert.equal(text, "Streamed from a fake model.");
  assert.ok(events.some((e) => e.event === "done"));
});

test("non-streaming chat uses the same adapter", async () => {
  const res = await fetch(base + "/api/chat", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ messages: [{ role: "user", content: "hi" }] }),
  });
  const body = await res.json();
  assert.equal(body.mode, "ollama");
  assert.equal(body.reply, "Streamed from a fake model.");
});
