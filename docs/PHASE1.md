# Phase 1 — Foundation, dashboard and chat

Status: **built and tested** on a Linux sandbox with Node 20. Windows commands are in the
README; they have not been run on Windows, so run the checklist below on your machine.

---

## 1. Hardware analysis (4 GB RAM, no GPU, 128 GB)

What is cheap and what is expensive on this machine:

| Component | Cost | Verdict |
| --- | --- | --- |
| Node.js + Express backend | ~40–60 MB RAM idle | Fine, always on |
| React dev server (Vite) | ~150–250 MB RAM | Fine |
| Chrome with the dashboard open | ~300–500 MB | Fine, but close other tabs |
| Ollama process (idle) | ~150 MB | Fine |
| `qwen2.5:0.5b` while answering | ~1.2–1.8 GB extra | Tight. Expect swapping |
| Any 3B+ model | 3 GB+ | Not usable on this machine |

Rules that follow from this:

1. Run the backend and the browser first, and add the model last.
2. Never run two models at once, and stop the model when you are not chatting.
3. Keep one browser window and few tabs. Each tab costs memory.
4. The app must work with the model off — that is why mock mode exists and is labelled.

Disk: Node dependencies are ~200 MB, the 0.5B model is ~400 MB. Your 128 GB is not the
constraint; RAM is.

---

## 2. Architecture

```
Browser (React + Vite, port 5173)
   │  fetch /api/...
   ▼
Vite dev proxy  ──────────────►  Express backend (127.0.0.1:5050)
                                     │
                                     ├─ routes/health.js   status + system info
                                     ├─ routes/chat.js     validation + rate limit
                                     └─ services/modelAdapter.js
                                             │
                                    ┌────────┴────────┐
                                    ▼                 ▼
                          Ollama 127.0.0.1:11434   mockModel.js
                          (real model, if running)  (labelled fallback)
```

The design decision that matters: **the model is behind one adapter**. The adapter probes
Ollama, decides `mode: "ollama"` or `mode: "mock"`, and the rest of the app only sees
`{ reply, mode, model, latencyMs }`. Swapping to another runtime later means editing
`server/services/modelAdapter.js` and nothing else.

Data layer in Phase 1: browser `localStorage` only (settings + last 40 messages). No
database yet — SQLite arrives in Phase 2 when memory needs structure and queries.

---

## 3. What was built

Backend (`server/`)

- `GET /api/health` — service, version, uptime, model status, platform, memory
- `GET /api/models` — model status only
- `POST /api/chat` — validated messages, 20-message window, model call, mock fallback
- `POST /api/chat/refresh` — clears the cached probe
- Security middleware: security headers, origin allow list, two rate limiters
- Error handler: every failure returns readable JSON and is logged server-side
- Config through environment variables, no hard-coded secrets

Frontend (`client/`)

- Hash-routed shell: Dashboard, AI Chat, Settings; later modules visible but disabled
- Dashboard: hero with status orb, quick command bar, backend/model/uptime cards, system
  health table, honest "built in phase 1" and "next up" panels
- Chat: message list, per-reply mode tag and latency, copy, read aloud, typing indicator,
  error banner, notice banner, clear conversation, localStorage persistence
- Voice: Web Speech API wrapper with feature detection and human-readable error messages
- Settings: API base override, language, speech rate, auto-speak, data deletion, about
- Theme: dark surfaces, red accent, one CSS file, no web fonts or images, no libraries
  beyond React — light on a low-end device
- Responsive: usable at 360 px wide; sidebar becomes a drawer under 900 px

---

## 4. Test log (run in the sandbox, not on Windows)

Backend, with `curl` against `http://localhost:5050`:

| Case | Expected | Result |
| --- | --- | --- |
| `GET /api/health` | 200, model mode `mock`, system block | 200, correct |
| `POST /api/chat` `hello` | 200, reply, mode `mock`, warning | 200, correct |
| `POST /api/chat` `What is a neural network?` | 200, honest mock reply | 200, correct |
| role `hacker` | 400 `INVALID_REQUEST` | 400, correct |
| `messages: []` | 400 | 400, correct |
| `{}` | 400 "messages must be an array" | 400, correct |
| 4100-character message | 400 length error | 400, correct |
| last message not `user` | 400 | 400, correct |
| `GET /api/nope` | 404 JSON | 404, correct |
| Origin `http://localhost:5173` | `Access-Control-Allow-Origin` set | correct |
| Origin `http://evil.example` | 403 `ORIGIN_NOT_ALLOWED` | 403, correct |
| 35 rapid chat calls | 30 × 200, then 429 | 30 × 200, then 429, correct |

Frontend, headless Chromium driving the real UI:

| Case | Expected | Result |
| --- | --- | --- |
| Dashboard at 1280×900 and 390×844 | renders, MOCK badge, health filled | correct |
| Type `hello revanth-one`, send | user bubble, then assistant bubble tagged `mock` | correct |
| Second message `what can you do?` | second reply, context preserved | correct |
| Reload chat page | 4 messages restored from localStorage | correct |
| Composer position at 390×844, 360×800, 1280×900 | composer fully visible, page does not scroll | correct after the flex fix |
| Browser console during the run | no errors | none |
| Backend rate-limited (429) during a send | error banner with the server's message | correct |
| `npm run build` | production build | 167 kB JS, 16 kB CSS |

Two bugs were found and fixed during testing:

1. A disallowed origin returned 500 instead of 403 (the CORS callback error had no status).
2. On phone widths the chat composer was pushed below the fold — the flex chain needed
   `min-height: 0` and a non-scrolling page container.

---

## 5. Run this checklist on your PC

Tick each one; if one fails, stop and fix it before Phase 2.

1. `node -v` prints v18.11 or newer.
2. `npm run install:all` finishes without `ERR!` lines.
3. `npm run dev:server` prints the banner and stays running.
4. <http://127.0.0.1:5050/api/health> returns JSON in the browser.
5. `npm run dev:client` prints `Local: http://localhost:5173`.
6. Dashboard shows the amber **MOCK** badge and a filled System health table.
7. Chat answers `hello` within a second.
8. Reload keeps the conversation.
9. Read aloud speaks (Chrome or Edge).
10. Speak transcribes one sentence (allow the microphone).
11. Settings → Delete all local data empties the chat after a reload.
12. Optional: `ollama pull qwen2.5:0.5b`, restart nothing, press the badge — it turns green.
13. Optional: with the model on, ask a question and note the latency. If Windows becomes
    unstable, unload the model and stay in mock mode.

---

## 6. Known limits of Phase 1

- Replies are non-streaming: the whole answer arrives at once, with a typing indicator.
  Streaming arrives with Phase 3, together with the voice work.
- Mock replies are fixed rules. They test the plumbing, not intelligence.
- Conversation context is capped at 20 messages per request to protect RAM.
- Voice input depends on the browser engine and, in Chrome/Edge, needs internet.
- No authentication: the app is for one person on one machine. Auth is required before
  anything is exposed to other devices (Phase 7).
- Telugu and Hindi appear in the language list, but recognition quality is the browser's,
  not ours. Phase 3 is where that gets real attention.

---

## 7. Phase 2 — exact next steps

Goal: REVANTH ONE remembers what you approve, and survives a restart.

1. Add SQLite through `node:sqlite` (Node 22+) or `better-sqlite3`, in `server/services/db.js`.
   One file: `revanth-one.db`, git-ignored.
2. Tables: `messages(id, role, content, created_at)`, `facts(id, key, value, source,
   approved, created_at)`.
3. Endpoints: `GET/POST /api/messages`, `GET/POST/PATCH/DELETE /api/facts`.
4. Move the client's conversation store from localStorage to the API, keeping localStorage
   as the offline cache.
5. Add a Memory page: list, edit, delete, and an explicit "save this" confirmation before
   any fact is written. Never auto-save personal data.
6. Inject the approved facts into the system message in the adapter — and cap the token
   count, because 4 GB of RAM cannot hold a long prompt plus a model.
7. Test: restart the backend, confirm the conversation and facts return.

Only after that, Phase 3 (voice) starts.
