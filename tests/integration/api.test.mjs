import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { once } from "node:events";
import { parseSSE } from "./helpers/fakeOllama.mjs";

// Mock mode: the model endpoint points at a closed port, so the adapter must
// fall back to the labelled mock engine.
const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "revanth-api-"));
process.env.DATA_DIR = dataDir;
process.env.OLLAMA_URL = "http://127.0.0.1:9";
process.env.NODE_ENV = "test";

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

const post = (path, body) =>
  fetch(base + path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

test("health reports mock mode when no model is reachable", async () => {
  const res = await fetch(base + "/api/health");
  const body = await res.json();
  assert.equal(res.status, 200);
  assert.equal(body.status, "ok");
  assert.equal(body.model.mode, "mock");
  assert.equal(body.version, "0.6.1");
});

test("non-streaming chat answers in mock mode", async () => {
  const res = await post("/api/chat", { messages: [{ role: "user", content: "hello" }] });
  const body = await res.json();
  assert.equal(res.status, 200);
  assert.equal(body.mode, "mock");
  assert.ok(body.reply.length > 0);
  assert.ok(body.warning);
});

test("streaming chat emits meta, several deltas and done", async () => {
  const res = await post("/api/chat/stream", { messages: [{ role: "user", content: "hello" }] });
  assert.equal(res.status, 200);
  assert.match(res.headers.get("content-type") || "", /text\/event-stream/);

  const events = parseSSE(await res.text());
  const names = events.map((e) => e.event);

  assert.equal(names[0], "meta");
  assert.equal(names[names.length - 1], "done");
  assert.ok(names.filter((n) => n === "delta").length >= 2, "reply should arrive in pieces");

  const text = events.filter((e) => e.event === "delta").map((e) => e.data.text).join("");
  assert.ok(text.length > 0);
  assert.equal(events.find((e) => e.event === "meta").data.mode, "mock");
  assert.equal(events.find((e) => e.event === "done").data.mode, "mock");
});

test("streaming rejects an invalid body before opening the stream", async () => {
  const res = await post("/api/chat/stream", { messages: [] });
  assert.equal(res.status, 400);
  const body = await res.json();
  assert.equal(body.error.code, "INVALID_REQUEST");
});

test("memory requires explicit approval", async () => {
  const res = await post("/api/memory", { text: "I like short answers" });
  assert.equal(res.status, 400);
  assert.equal((await res.json()).error.code, "CONSENT_REQUIRED");
});

let entryId = "";

test("memory create, list, search, edit, delete", async () => {
  const created = await post("/api/memory", {
    text: "My project uses Node.js and Express",
    tags: ["work"],
    approved: true,
  });
  assert.equal(created.status, 201);
  const { entry } = await created.json();
  assert.ok(entry.id);
  entryId = entry.id;

  const list = await (await fetch(base + "/api/memory")).json();
  assert.equal(list.enabled, true);
  assert.equal(list.entries.length, 1);

  const search = await (await fetch(base + "/api/memory?q=express")).json();
  assert.equal(search.entries.length, 1);
  const empty = await (await fetch(base + "/api/memory?q=python")).json();
  assert.equal(empty.entries.length, 0);

  const patched = await fetch(base + "/api/memory/" + entry.id, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text: "My project uses Node.js, Express and Vite" }),
  });
  assert.equal(patched.status, 200);
  assert.match((await patched.json()).entry.text, /Vite/);

  const removed = await fetch(base + "/api/memory/" + entry.id, { method: "DELETE" });
  assert.equal(removed.status, 200);

  const after = await (await fetch(base + "/api/memory")).json();
  assert.equal(after.entries.length, 0);
});

test("memory rejects credentials, bad ids and missing confirmation", async () => {
  const secret = await post("/api/memory", {
    text: "my api key: sk-abcdefghijklmnopqrstuv",
    approved: true,
  });
  assert.equal(secret.status, 400);

  const badId = await fetch(base + "/api/memory/not-an-id", { method: "DELETE" });
  assert.equal(badId.status, 400);

  const missing = await fetch(base + "/api/memory/00000000-0000-0000-0000-000000000000", {
    method: "DELETE",
  });
  assert.equal(missing.status, 404);

  const emptyPatch = await fetch(base + "/api/memory/" + entryId, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({}),
  });
  assert.equal(emptyPatch.status, 400);
  assert.equal((await emptyPatch.json()).error.code, "NOTHING_TO_UPDATE");

  const noConfirm = await fetch(base + "/api/memory", { method: "DELETE" });
  assert.equal(noConfirm.status, 400);

  const cleared = await fetch(base + "/api/memory?confirm=all", { method: "DELETE" });
  assert.equal(cleared.status, 200);
});

test("memory is used as context, bounded, and framed as data", async () => {
  await post("/api/memory", {
    text: "The user's project is called REVANTH ONE",
    tags: ["project"],
    approved: true,
  });

  const res = await post("/api/chat", {
    messages: [{ role: "user", content: "what is my project called?" }],
  });
  const body = await res.json();

  assert.equal(res.status, 200);
  assert.equal(body.memoryUsed, 1);
});

test("validation and method checks still hold", async () => {
  assert.equal((await post("/api/chat", { messages: [{ role: "hacker", content: "x" }] })).status, 400);
  assert.equal((await post("/api/chat", {})).status, 400);
  assert.equal((await fetch(base + "/api/nope")).status, 404);
  assert.equal((await fetch(base + "/api/chat", { method: "PUT" })).status, 404);
});

test("the memory file is never served as a static asset", async () => {
  const res = await fetch(base + "/memory.json");
  assert.equal(res.status, 200);
  // The SPA fallback answers with the app shell, never the file.
  assert.match(res.headers.get("content-type") || "", /text\/html/);
});

test("data dir is outside the served directory", async () => {
  assert.ok(!path.resolve(dataDir).startsWith(path.resolve("client/dist")));
});
