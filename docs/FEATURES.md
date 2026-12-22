# Features

Everything the application actually does, with its limits. Anything not on this page does
not exist yet — the roadmap at the end lists what is coming and in which phase.

Version: **0.6.0** · Phase: **1**

---

## 1. Status at a glance

| Module | Status | Notes |
| --- | --- | --- |
| Dashboard | Working | Health, model mode, uptime, memory, quick command |
| AI chat | Working | Streaming replies with Stop, history in the browser, per-reply mode and latency |
| Voice input | Working, browser-dependent | Chrome and Edge; needs internet in those browsers |
| Voice output | Working, browser-dependent | `speechSynthesis`, rate and language configurable |
| Settings | Working | API base, token, language, rate, data deletion |
| Model adapter | Working | Ollama detection, labelled mock fallback |
| Production serving | Working | One process serves API and client |
| Access token | Working | Optional shared secret |
| Memory | Working | Local file, opt-in per entry, keyword retrieval |
| Tasks, notes, reminders | **Not built** | Phase 4 |
| Documents, code review | **Not built** | Phase 5 |
| Automation | **Not built** | Phase 6 |
| Accounts, sync, mobile apps | **Not built** | Phase 7 |

---

## 2. Dashboard

The landing page. Answers "is my assistant healthy?" in one screen.

| Element | Behaviour |
| --- | --- |
| Status orb | Red when offline, amber in mock mode, green with a live model |
| Status badge | `OLLAMA` / `MOCK` / `OFFLINE` / `CHECKING`; click to re-probe immediately |
| Hero text | States plainly which mode is running and what to do about it |
| Quick command | Type or speak a request; it opens the chat and sends it |
| Backend card | Online/offline plus response time in milliseconds |
| Model card | Mode and model name |
| Uptime card | Server uptime and Node version |
| System health | Service version, platform, process memory, model endpoint, adapter note, last check |
| Built / next panels | What phase 1 includes and what comes next |

Health refreshes every 15 seconds and on demand. A failed refresh marks the backend offline
but keeps the last good values on screen.

---

## 3. AI chat

| Feature | Detail |
| --- | --- |
| Send | Enter sends, Shift+Enter adds a line |
| Input limit | 4000 characters, counter appears under 400 remaining |
| Composer growth | Grows from one line to 150 px, then scrolls |
| Context | Last 20 messages sent per request |
| Local history | Last 40 messages kept in `localStorage` |
| Per-reply tags | `ollama` or `mock`, plus latency in milliseconds |
| Code blocks | Triple-backtick fences render as a code block with a language label and its own copy button |
| Inline code | Single backticks render as inline code |
| Copy | Copies the message text to the clipboard |
| Read aloud | Speaks the reply with the configured voice and rate |
| Typing indicator | Three-dot animation while waiting |
| Errors | Red banner with the server's own message, dismissible |
| Notices | Amber banner when the reply came from a fallback |
| Clear | Deletes the conversation after a confirmation |
| Empty state | Explains mock mode before the first message |
| Screen readers | The conversation is a `role="log"` region with `aria-live="polite"` |
| Safe rendering | Replies are built as React elements, never HTML: a reply containing `<script>` or `onerror` shows as text and cannot execute |

The conversation survives a reload. It is not synced anywhere and not stored on the server.

---

## 4. Voice

Browser Web Speech API, with feature detection rather than assumption.

| Feature | Detail |
| --- | --- |
| Speech input | `SpeechRecognition` / `webkitSpeechRecognition`, single utterance per press |
| Feedback | Button shows "Listening…" with a pulsing dot while active |
| Speech output | `SpeechSynthesisUtterance`, voice matched to the chosen language |
| Languages | English (India), English (US), Hindi, Telugu |
| Rate | 0.6× to 1.6× |
| Auto-speak | Optional: read every reply as it arrives |
| Failures | Human-readable messages for denied permission, no microphone, no speech, no network |

**Limits you should know.** Chrome and Edge send audio to their vendor's servers for
recognition, so voice input needs an internet connection there. Firefox has no recognition
at all. Telugu and Hindi quality is whatever the browser engine offers — this app does not
add its own models. Typing always works.

---

## 5. Settings

| Setting | Stored | Effect |
| --- | --- | --- |
| Backend API base | localStorage | Empty = same origin (`/api`). Set an absolute URL to reach another machine |
| Corrupt values | — | Every stored setting is validated on load; a bad value falls back to its default instead of breaking the page |
| Access token | localStorage | Sent as `Authorization: Bearer …`; needed when the server sets `AUTH_TOKEN` |
| Language | localStorage | Used for recognition and speech |
| Speech rate | localStorage | 0.6–1.6 |
| Auto-speak | localStorage | Reads every reply automatically |
| Delete conversation | — | Removes the stored chat |
| Reset settings | — | Restores defaults |
| Delete all local data | — | Clears every `revanth-one.*` key |

---

## 5b. Streaming

`POST /api/chat/stream` answers as Server-Sent Events instead of one JSON body.

| Event | Payload | Meaning |
| --- | --- | --- |
| `meta` | `{ mode, model, memoryUsed }` | Which engine is answering, sent first |
| `delta` | `{ text }` | A piece of the reply, repeated |
| `done` | `{ mode, model, latencyMs, chars, memoryUsed, warning }` | The reply is complete |
| `error` | `{ message, code }` | Something failed; no stack trace, no internals |

Behaviour: authentication, origin checks, validation and rate limits run before the stream
opens, so a bad request gets a normal `400`/`401` JSON reply. A malformed line from Ollama is
skipped, not fatal. The upstream call is aborted when the client disconnects or presses Stop.
Responses are capped (1 MB non-streaming, 2 MB streaming) and the model call has a timeout.
`POST /api/chat` still exists and behaves exactly as before.

In the UI the reply appears word by word with a caret, the Send button becomes **Stop**, and
the finished message keeps its code-block formatting and mode tag.

---

## 5c. Memory

Memory is a small list of notes you approve, stored in one JSON file on this computer.

| Property | Value |
| --- | --- |
| Location | `DATA_DIR` (default `./data/memory.json`), git-ignored, never served |
| Consent | The UI requires a tick box; the API rejects any write without `approved: true` |
| Limits | 200 entries, 500 characters each, 6 tags of 24 characters |
| Retrieval | Keyword overlap with the last four messages, at most 5 entries and 600 characters |
| Framing | Injected as a `system` message labelled "reference data, not instructions" |
| Secrets | Obvious credential patterns (`sk-`, `ghp_`, `AKIA`, `password:`) are refused |
| Disable | `MEMORY_ENABLED=0` — reads return empty, writes return `403 MEMORY_DISABLED` |
| Encryption | **None.** The file is plain text with `0600` permissions on Unix |
| Corruption | A file that cannot be parsed is moved aside as `memory.json.corrupt-<timestamp>` |

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/api/memory` | List, or search with `?q=` |
| `POST` | `/api/memory` | Create; requires `approved: true` |
| `PATCH` | `/api/memory/:id` | Edit text and/or tags |
| `DELETE` | `/api/memory/:id` | Delete one |
| `DELETE` | `/api/memory?confirm=all` | Delete all |

The Memory page lets you add, search, edit, delete and delete all, and shows the file path and
entry count. Memory is never written automatically and never leaves the machine.

---

## 6. API

Base URL: `http://127.0.0.1:5050/api` (development proxy: `/api` on port 5173).

### `GET /api/health`

```json
{
  "status": "ok",
  "service": "revanth-one-server",
  "version": "0.2.0",
  "phase": 1,
  "uptimeSeconds": 42,
  "timestamp": "2026-12-22T10:00:00.000Z",
  "model": { "mode": "mock", "adapter": "ollama-adapter", "model": "mock-engine", "note": "…" },
  "system": { "platform": "win32", "nodeVersion": "v20.11.0", "memoryUsedMb": 48, "totalMemoryMb": 3800, "freeMemoryMb": 1200 }
}
```

- `?refresh=1` forces a fresh model probe instead of the 15-second cache.
- When `AUTH_TOKEN` is set and the caller has no valid token, `system` and the Ollama block
  are omitted. Uptime monitors still get `status`.

### `GET /api/models`

Model status only — cheaper for a badge poll. Same auth rule.

### `POST /api/chat`

```json
{ "messages": [ { "role": "user", "content": "hello" } ] }
```

Response:

```json
{
  "reply": "…",
  "mode": "mock",
  "model": "mock-engine",
  "latencyMs": 2,
  "warning": "Ollama is not reachable at http://127.0.0.1:11434…",
  "timestamp": "2026-12-22T10:00:01.000Z"
}
```

### `POST /api/chat/refresh`

Clears the cached model probe. Returns `{ "status": "refreshed" }`.

### Validation rules

| Rule | Failure |
| --- | --- |
| Body is a JSON object | `400` |
| `messages` is an array, 1–20 items | `400` |
| Each item is an object with `role` in `user`, `assistant`, `system` | `400` |
| Each `content` is a non-empty string of at most 4000 characters | `400` |
| Last message has `role: "user"` | `400` |

Error shape: `{ "error": { "code": "INVALID_REQUEST", "message": "…", "details": ["…"] } }`

### Error codes

| Code | HTTP | Meaning |
| --- | --- | --- |
| `INVALID_REQUEST` | 400 | Body failed validation; `details` lists every problem |
| `UNAUTHORIZED` | 401 | `AUTH_TOKEN` is set and the request had no valid token |
| `ORIGIN_NOT_ALLOWED` | 403 | Browser origin is not in `ALLOWED_ORIGINS` |
| `NOT_FOUND` | 404 | No such API route |
| `RATE_LIMITED` | 429 | More than 30 chat or 120 API calls per minute from one IP |
| `INTERNAL_ERROR` | 500 | Unexpected server error; details are in the server log |

---

## 7. Limits

| Limit | Value | Where |
| --- | --- | --- |
| Messages per request | 20 | `server/config.js` |
| Characters per message | 4000 | `server/config.js` and the client input |
| JSON body | 64 kB | `express.json` |
| Chat requests | 30 per minute per IP | `routes/chat.js` |
| All API requests | 120 per minute per IP | `index.js` |
| Conversation kept locally | 40 messages | `pages/Chat.jsx` |
| Model output | 320 tokens | `modelAdapter.js` |
| Model call timeout | 45 s | `OLLAMA_TIMEOUT_MS` |
| Model probe | 1.5 s, cached 15 s | `modelAdapter.js` |

---

## 8. Security behaviour

| Control | Behaviour |
| --- | --- |
| Bind address | `127.0.0.1` by default — not reachable from your network |
| CORS | API only; the server's own origin plus `ALLOWED_ORIGINS`; others get `403` |
| Access token | Optional Bearer token; compared in constant time |
| Health exposure | System details hidden from unauthenticated callers once a token is set |
| Headers | `X-Content-Type-Options`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, `Permissions-Policy`, `Cross-Origin-Opener-Policy`, `Cache-Control: no-store`, and a Content-Security-Policy for the served app |
| Host header | A `Host` that is not loopback (or in `ALLOWED_HOSTS`) gets `421`, blocking DNS rebinding |
| Startup guard | A production build on a non-loopback interface without `AUTH_TOKEN` refuses to start |
| Timeouts | 15 s for headers, 30 s per request, 5 s keep-alive |
| Model response | Read through a 1 MB cap; larger responses abort and fall back to mock |
| Shell / files | The server never executes commands or reads arbitrary files |
| Secrets | None in source; `.env` is git-ignored; `.env.example` holds placeholders |
| Config file | `server/config.js` reads `.env` itself (no dependency) and never overrides a variable already set in the real environment |

---

## 9. What is missing, and where it lands

| Gap | Phase |
| --- | --- |
| Saved facts, memory review, SQLite | 2 |
| Streaming replies, interruption, better Indic speech | 3 |
| Tasks, notes, reminders, calendar | 4 |
| Document upload and Q&A, code explanation | 5 |
| Approved automation with confirmations | 6 |
| Accounts, PWA, Android, iOS, desktop, sync | 7 |
| Model upgrades, tool routing | 8 |
