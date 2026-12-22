import test from "node:test";
import assert from "node:assert/strict";
import { createSSEParser } from "../../client/src/services/sse.js";

test("parses a complete event", () => {
  const push = createSSEParser();
  const events = push('event: delta\ndata: {"text":"hi"}\n\n');
  assert.equal(events.length, 1);
  assert.equal(events[0].event, "delta");
  assert.deepEqual(events[0].data, { text: "hi" });
});

test("parses several events in one chunk", () => {
  const push = createSSEParser();
  const events = push('event: a\ndata: 1\n\nevent: b\ndata: 2\n\n');
  assert.deepEqual(events.map((e) => e.event), ["a", "b"]);
});

test("holds an incomplete event until the rest arrives", () => {
  const push = createSSEParser();
  assert.deepEqual(push('event: delta\ndata: {"te'), []);
  const events = push('xt":"hi"}\n\n');
  assert.equal(events.length, 1);
  assert.equal(events[0].data.text, "hi");
});

test("handles CRLF line endings", () => {
  const push = createSSEParser();
  const events = push('event: delta\r\ndata: {"n":1}\r\n\r\n');
  assert.equal(events.length, 1);
  assert.equal(events[0].data.n, 1);
});

test("joins multiple data lines with a newline", () => {
  const push = createSSEParser();
  const events = push("event: note\ndata: one\ndata: two\n\n");
  assert.equal(events[0].data, "one\ntwo");
});

test("ignores comment lines", () => {
  const push = createSSEParser();
  const events = push(": keep-alive\nevent: ping\ndata: ok\n\n");
  assert.equal(events.length, 1);
  assert.equal(events[0].event, "ping");
});

test("non-JSON data is returned as a string, not thrown", () => {
  const push = createSSEParser();
  const events = push("event: delta\ndata: plain text\n\n");
  assert.equal(events[0].data, "plain text");
});

test("an event with no data field is dropped", () => {
  const push = createSSEParser();
  assert.deepEqual(push("event: empty\n\n"), []);
});

test("a split multibyte character across chunks does not corrupt output", () => {
  const push = createSSEParser();
  push('event: delta\ndata: {"text":"');
  const events = push('న"}\n\n');
  assert.equal(events[0].data.text, "న");
});
