import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { once } from "node:events";

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "revanth-off-"));
process.env.DATA_DIR = dataDir;
process.env.NODE_ENV = "test";
process.env.MEMORY_ENABLED = "0";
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

test("with memory disabled, listing is empty and writing is refused", async () => {
  const list = await (await fetch(base + "/api/memory")).json();
  assert.equal(list.enabled, false);
  assert.deepEqual(list.entries, []);

  const write = await fetch(base + "/api/memory", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text: "should not be stored", approved: true }),
  });
  assert.equal(write.status, 403);
  assert.equal((await write.json()).error.code, "MEMORY_DISABLED");
});

test("chat still works with memory disabled", async () => {
  const res = await fetch(base + "/api/chat", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ messages: [{ role: "user", content: "hi" }] }),
  });
  const body = await res.json();
  assert.equal(res.status, 200);
  assert.equal(body.memoryUsed, 0);
});
