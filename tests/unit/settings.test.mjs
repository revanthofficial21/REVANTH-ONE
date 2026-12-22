import test from "node:test";
import assert from "node:assert/strict";
import { sanitizeSettings, sanitizeMessages, DEFAULT_SETTINGS } from "../../client/src/config/defaults.js";

test("empty input gives defaults", () => {
  assert.deepEqual(sanitizeSettings(undefined), DEFAULT_SETTINGS);
  assert.deepEqual(sanitizeSettings(null), DEFAULT_SETTINGS);
  assert.deepEqual(sanitizeSettings("nope"), DEFAULT_SETTINGS);
  assert.deepEqual(sanitizeSettings([]), DEFAULT_SETTINGS);
});

test("a null rate falls back to 1, not the minimum", () => {
  assert.equal(sanitizeSettings({ rate: null }).rate, 1);
  assert.equal(sanitizeSettings({ rate: "" }).rate, 1);
  assert.equal(sanitizeSettings({ rate: "abc" }).rate, 1);
});

test("out-of-range rates are clamped", () => {
  assert.equal(sanitizeSettings({ rate: 99 }).rate, 1.6);
  assert.equal(sanitizeSettings({ rate: -5 }).rate, 0.6);
  assert.equal(sanitizeSettings({ rate: "1.2" }).rate, 1.2);
});

test("unknown languages fall back to en-IN", () => {
  assert.equal(sanitizeSettings({ lang: "klingon" }).lang, "en-IN");
  assert.equal(sanitizeSettings({ lang: null }).lang, "en-IN");
  assert.equal(sanitizeSettings({ lang: "hi-IN" }).lang, "hi-IN");
});

test("non-string strings are replaced, not coerced", () => {
  const settings = sanitizeSettings({ apiBase: 42, authToken: { a: 1 } });
  assert.equal(settings.apiBase, "");
  assert.equal(settings.authToken, "");
});

test("booleans are coerced", () => {
  assert.equal(sanitizeSettings({ autoSpeak: "yes" }).autoSpeak, true);
  assert.equal(sanitizeSettings({ autoSpeak: 0 }).autoSpeak, false);
});

test("messages: non-arrays give an empty list", () => {
  assert.deepEqual(sanitizeMessages(null), []);
  assert.deepEqual(sanitizeMessages({}), []);
  assert.deepEqual(sanitizeMessages("x"), []);
});

test("messages: entries without content are dropped", () => {
  const messages = sanitizeMessages([
    null,
    { role: "user" },
    { role: "user", content: 42 },
    { role: "user", content: "keep me" },
  ]);
  assert.equal(messages.length, 1);
  assert.equal(messages[0].content, "keep me");
});

test("messages: roles are normalised and ids are supplied", () => {
  const messages = sanitizeMessages([
    { role: "hacker", content: "a" },
    { role: "assistant", content: "b" },
  ]);
  assert.equal(messages[0].role, "assistant");
  assert.equal(messages[1].role, "assistant");
  assert.ok(messages[0].id);
});

test("messages: a null timestamp becomes now, not 1970", () => {
  const before = Date.now();
  const [message] = sanitizeMessages([{ role: "user", content: "x", at: null }]);
  assert.ok(message.at >= before);
});

test("messages: latency is dropped when it is not a number", () => {
  const [message] = sanitizeMessages([{ role: "assistant", content: "x", latencyMs: "fast" }]);
  assert.equal(message.latencyMs, undefined);
});
