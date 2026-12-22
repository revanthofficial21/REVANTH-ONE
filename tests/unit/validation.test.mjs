import test from "node:test";
import assert from "node:assert/strict";
import { validateBody, publicError } from "../../server/routes/chat.js";

const user = (content) => ({ role: "user", content });

test("a normal message passes", () => {
  const { errors, messages } = validateBody({ messages: [user("hello")] });
  assert.deepEqual(errors, []);
  assert.equal(messages.length, 1);
  assert.equal(messages[0].content, "hello");
});

test("content is trimmed", () => {
  const { messages } = validateBody({ messages: [user("  padded  ")] });
  assert.equal(messages[0].content, "padded");
});

test("missing body, non-object body and missing messages are rejected", () => {
  assert.ok(validateBody(undefined).errors.length);
  assert.ok(validateBody([]).errors.length);
  assert.ok(validateBody({}).errors.length);
  assert.ok(validateBody({ messages: "nope" }).errors.length);
});

test("an empty array is rejected", () => {
  const { errors } = validateBody({ messages: [] });
  assert.match(errors.join(" "), /at least one message/);
});

test("an unknown role is rejected", () => {
  const { errors } = validateBody({ messages: [{ role: "hacker", content: "x" }] });
  assert.match(errors.join(" "), /role must be one of/);
});

test("empty content is rejected", () => {
  const { errors } = validateBody({ messages: [user("   ")] });
  assert.match(errors.join(" "), /must not be empty/);
});

test("non-string content is rejected", () => {
  const { errors } = validateBody({ messages: [{ role: "user", content: 42 }] });
  assert.match(errors.join(" "), /must be a string/);
});

test("exactly 4000 characters is allowed, 4001 is not", () => {
  assert.deepEqual(validateBody({ messages: [user("a".repeat(4000))] }).errors, []);
  assert.match(validateBody({ messages: [user("a".repeat(4001))] }).errors.join(" "), /exceeds 4000/);
});

test("20 messages are allowed, 21 are not", () => {
  // The last of the twenty must be a user message, so the alternation starts
  // with assistant: index 19 is odd, which gives "user".
  const twenty = Array.from({ length: 20 }, (_, i) => ({ role: i % 2 ? "user" : "assistant", content: "x" }));
  assert.deepEqual(validateBody({ messages: twenty }).errors, []);
  const twentyOne = [...twenty, user("last")];
  assert.match(validateBody({ messages: twentyOne }).errors.join(" "), /at most 20/);
});

test("the last message must come from the user", () => {
  const { errors } = validateBody({ messages: [{ role: "assistant", content: "hi" }] });
  assert.match(errors.join(" "), /last message must have role "user"/);
});

test("a null entry in the array is reported, not crashed on", () => {
  const { errors } = validateBody({ messages: [null] });
  assert.match(errors.join(" "), /must be an object/);
});

test("publicError hides internal detail but keeps an HTTP status", () => {
  assert.equal(publicError(new Error("HTTP 500 boom /secret/path")), "HTTP 500 boom /secret/path".slice(0, 120));
  assert.doesNotMatch(publicError(new Error("connect ECONNREFUSED 127.0.0.1:11434")), /ECONNREFUSED/);
  assert.match(publicError(new Error("timeout of 45000ms exceeded")), /did not answer in time/);
});
