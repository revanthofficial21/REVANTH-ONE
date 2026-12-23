# Testing

Three layers, one command each, no paid service and no model required.

```bash
npm run test:unit          # pure functions, ~0.5 s
npm run test:integration   # the real Express app on an ephemeral port, ~2 s
npm run test:browser       # real Chromium against the production build, ~20 s
npm test                   # all three, in that order
```

`npm run smoke` checks a **running** server (local or deployed):

```bash
node scripts/smoke-test.mjs http://127.0.0.1:5050
node scripts/smoke-test.mjs https://your-app.onrender.com <access-token>
```

## What each layer covers

### Unit — `tests/unit/`

Plain `node:test` and `node:assert`, no framework, no dependencies. 54 tests.

| File | Covers |
| --- | --- |
| `markdown.test.mjs` | `splitSegments` / `splitInline`: fenced blocks, language tags, unterminated fences, CRLF, unicode, empty and null input |
| `sse.test.mjs` | `createSSEParser`: complete events, events split across chunks, CRLF, multi-line data, comments, non-JSON data, dropped empty events |
| `settings.test.mjs` | `sanitizeSettings` / `sanitizeMessages`: nulls, wrong types, clamping, unknown languages, null timestamps |
| `validation.test.mjs` | `validateBody` / `publicError`: roles, lengths, boundaries at exactly 4000 chars and 20 messages, null entries, error-message sanitising |
| `memory.test.mjs` | `validateEntry`, `looksLikeSecret`, CRUD, search, retrieval caps, corrupt-file recovery, file permissions, prompt framing |

### Integration — `tests/integration/`

The real Express app, imported from `server/app.js`, listening on port `0`. A temporary `DATA_DIR` keeps your real memory untouched. A **fake Ollama** (`tests/integration/helpers/fakeOllama.mjs`) speaks the two endpoints the adapter uses, so streaming is tested with no model installed. 23 tests.

| File | Covers |
| --- | --- |
| `api.test.mjs` | Mock mode, non-streaming chat, SSE shape, memory consent, CRUD, validation, static fallback, data dir outside `dist` |
| `stream.test.mjs` | Ollama streaming passthrough, a line split across two writes, a malformed line in the middle, **client disconnect aborts the upstream call**, non-streaming parity |
| `failure.test.mjs` | Model returns 500 → falls back to mock with a warning, and the upstream error never reaches the browser |
| `auth.test.mjs` | 401 without a token, 401 with a wrong one, 200 with the right one, streaming and memory protected, health hides system detail |
| `disabled.test.mjs` | `MEMORY_ENABLED=0`: writes refused with `MEMORY_DISABLED`, chat still works |

### Browser — `tests/browser/run.cjs`

Starts the production build on a free port with `OLLAMA_URL` pointing at a closed port (deterministic mock mode), drives it with Puppeteer. 18 checks:

1. Application loads, correct title
2. Dashboard renders hero, quick command, three stat cards, health table
3. Health status is filled in
4. MOCK mode is labelled
5. No card clips its text; hero text stays inside its box
6. Navigation moves between pages
7. Chat composer is visible inside the viewport
8. Sending a message renders the user bubble
9. The assistant reply streams in, settles, and is tagged `mock`
10. Fenced code renders with a language label and a copy button
11. Settings page opens with its fields
12. A settings change survives a reload
13. Memory saves only after the consent box is ticked
14. A memory can be deleted
15. At 390×844 the composer is on screen and nothing scrolls horizontally
16. The mobile drawer opens and closes on Escape
17. A double click sends only one message
18. No browser console errors

On failure it writes `tests/browser/artifacts/failure.png` (git-ignored) and CI uploads it as a build artifact.

## Browser requirement

`tests/package.json` installs `puppeteer`, which downloads its own Chromium — that is what CI uses. To use a browser you already have:

```bash
PUPPETEER_EXECUTABLE_PATH="/path/to/chrome" node tests/browser/run.cjs
```

If `puppeteer` is missing but `puppeteer-core` is available, the runner falls back to it and requires that variable.

## CI

`.github/workflows/ci.yml` runs, in order: install all three packages, build the client, unit tests, integration tests, API smoke test against a live server, browser tests, and a check that the production start guard still refuses an unauthenticated public deployment. A failed browser test fails the build. Permissions are `contents: read`, and every action is pinned to a commit SHA.

## What is not covered

- No load or fuzz testing.
- No Docker build in CI (no Docker on the runner).
- Speech input and output need a microphone and a real browser session; they are not automated.
- A real Ollama model is never exercised in CI — the fake server covers the protocol, not a model's behaviour.
