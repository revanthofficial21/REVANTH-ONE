import test from "node:test";
import assert from "node:assert/strict";
import { splitSegments, splitInline } from "../../client/src/services/markdown.js";

test("plain text is one text segment", () => {
  const segments = splitSegments("hello there");
  assert.equal(segments.length, 1);
  assert.equal(segments[0].type, "text");
  assert.equal(segments[0].value, "hello there");
});

test("empty, null and undefined input give no segments", () => {
  assert.deepEqual(splitSegments(""), []);
  assert.deepEqual(splitSegments(null), []);
  assert.deepEqual(splitSegments(undefined), []);
});

test("a fenced block becomes a code segment with its language", () => {
  const segments = splitSegments("before\n```js\nconst x = 1;\n```\nafter");
  assert.deepEqual(
    segments.map((s) => s.type),
    ["text", "code", "text"]
  );
  assert.equal(segments[1].lang, "js");
  assert.equal(segments[1].value, "const x = 1;");
});

test("a fence with no language still renders as code", () => {
  const segments = splitSegments("```\nplain\n```");
  assert.equal(segments[0].type, "code");
  assert.equal(segments[0].lang, "");
  assert.equal(segments[0].value, "plain");
});

test("two code blocks are kept apart", () => {
  const segments = splitSegments("```js\na\n```\nmid\n```py\nb\n```");
  assert.deepEqual(
    segments.map((s) => s.type),
    ["code", "text", "code"]
  );
  assert.equal(segments[0].value, "a");
  assert.equal(segments[2].value, "b");
});

test("an unterminated fence is left as text, never half-rendered", () => {
  const segments = splitSegments("start\n```js\nconst x = 1;");
  assert.equal(segments.length, 1);
  assert.equal(segments[0].type, "text");
});

test("CRLF fences are handled", () => {
  const segments = splitSegments("a\r\n```js\r\nx\r\n```\r\nb");
  assert.equal(segments[1].type, "code");
  assert.equal(segments[1].value, "x");
});

test("unicode and emoji survive unchanged", () => {
  const input = "నమస్కారం 🙏 ```js\nconst s = \"हिन्दी\";\n```";
  const segments = splitSegments(input);
  assert.equal(segments[0].value, "నమస్కారం 🙏 ");
  assert.match(segments[1].value, /हिन्दी/);
});

test("inline code splits on single backticks", () => {
  const parts = splitInline("use `npm ci` here");
  assert.deepEqual(parts, ["use ", "`npm ci`", " here"]);
});

test("a lone backtick does not open inline code", () => {
  assert.deepEqual(splitInline("a ` b"), ["a ` b"]);
});
