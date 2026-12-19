# REVANTH ONE

A local-first personal AI assistant. Phase 1 gives you a working foundation: a React
dashboard, an Express backend, a chat interface, browser voice input/output, and a model
adapter that talks to Ollama when it is available.

**Nothing leaves your machine.** No account, no cloud API, no telemetry.

---

## Screenshots

Desktop:

| Dashboard | AI Chat |
| --- | --- |
| ![Dashboard](docs/screenshots/dashboard-desktop.png) | ![AI Chat](docs/screenshots/chat-desktop.png) |

Phone, 390 px wide — the sidebar becomes a drawer:

| Dashboard | AI Chat | Navigation |
| --- | --- | --- |
| ![Dashboard on a phone](docs/screenshots/dashboard-phone.png) | ![Chat on a phone](docs/screenshots/chat-phone.png) | ![Sidebar drawer](docs/screenshots/sidebar-phone.png) |

![Settings](docs/screenshots/settings-desktop.png)

The amber **MOCK** badge in every shot means no local model was connected when the picture
was taken, so the replies come from the rule-based fallback — short and fixed, by design.
With Ollama running the badge turns green and the same box answers with the model.

---

## What Phase 1 actually does

| Working now | Not built yet |
| --- | --- |
| Dashboard with backend health, model status, uptime | Memory and saved facts (Phase 2) |
| Text chat with history kept in the browser | Tasks, notes, reminders (Phase 4) |
| Model adapter: Ollama if present, otherwise a labelled mock engine | Documents, code review (Phase 5) |
| Speech input (Chrome/Edge) and spoken replies | Computer automation (Phase 6) |
| Settings: language, speech rate, data deletion | Android / iOS / desktop packaging (Phase 7) |

The sidebar shows the later modules greyed out with their phase number. They are not
clickable because they do not exist yet.

---

## Requirements

- Windows 11 (also runs on macOS/Linux), Node.js 18.11 or newer
- Chrome or Edge for voice features (typing works in any browser)
- Optional: [Ollama](https://ollama.com/download) for real model answers

Check Node is installed:

```bat
node -v
npm -v
```

If `node -v` prints nothing, install the LTS build from <https://nodejs.org> and reopen
the terminal.

---

## Install (Windows, PowerShell or Command Prompt)

```bat
cd path\to\REVANTH-ONE
npm run install:all
```

That installs the backend dependencies and the frontend dependencies. It takes a couple of
minutes on first run and about 200 MB of disk.

---

## Run

Open **two** terminals in the project folder.

Terminal 1 — backend:

```bat
npm run dev:server
```

Expected output:

```
  REVANTH ONE backend  v0.1.0  (phase 1)
  http://127.0.0.1:5050/api/health
  model adapter: ollama at http://127.0.0.1:11434 (qwen2.5:0.5b)
  allowed origins: http://localhost:5173, http://127.0.0.1:5173
```

Terminal 2 — frontend:

```bat
npm run dev:client
```

Then open <http://localhost:5173>.

Shortcut: double-click `start-revanth-one.bat` to open both terminals at once.

---

## Quick test

1. Dashboard loads and the status badge reads **MOCK** (amber) — the backend is healthy
   but no model is connected. Green **OLLAMA** means a model is connected.
2. Open **AI Chat**, send `hello`. A reply appears with a `mock` tag.
3. Reload the page. The conversation is still there (it is in localStorage).
4. Click **Read aloud** on a reply. Chrome/Edge speaks it.
5. Click **Speak** and say something. Chrome/Edge may ask for microphone permission.
6. Settings → **Delete all local data** clears everything in this browser.

Backend check without a browser:

```bat
curl http://127.0.0.1:5050/api/health
```

---

## Connecting a real local model (optional)

On a 4 GB machine, test this only when nothing else heavy is running.

```bat
ollama pull qwen2.5:0.5b
ollama list
```

Leave `ollama serve` running (the Windows app does this for you), then reload the dashboard.
The badge turns green within a few seconds. If it stays amber, the note under **System
health** tells you exactly why (not reachable / model not installed).

Change the model without touching code:

```bat
set REVANTH_MODEL=qwen2.5:1.5b
npm run dev:server
```

Reality check: a 0.5B model writes short, often wrong answers. It is a plumbing test, not
a JARVIS. Quality comes with a bigger model, and a bigger model needs more than 4 GB of RAM.

---

## Project structure

```
REVANTH-ONE/
  client/
    index.html
    vite.config.js
    src/
      App.jsx                 page routing, health polling, settings state
      config/defaults.js      default settings
      components/             sidebar, top bar, chat pieces, voice button, status pill
      pages/                  Dashboard.jsx, Chat.jsx, Settings.jsx
      services/               api.js, speech.js, storage.js
      styles/global.css       the whole theme
  server/
    index.js                  Express entry; also serves the built client in production
    config.js                 ports, limits, auth token, Ollama URL — all env-overridable
    middleware/               security.js, auth.js, errorHandler.js
    routes/                   health.js, chat.js
    services/                 modelAdapter.js, mockModel.js
  scripts/smoke-test.mjs      checks a running deployment end to end
  docs/PHASE1.md              architecture, test log, next steps
  docs/DEPLOY.md              Render, Docker, VPS, environment, security checklist
  Dockerfile                  single image, single port
  render.yaml                 free-tier blueprint
  .github/workflows/ci.yml    build + smoke test on every push
  start-revanth-one.bat       opens both terminals on Windows
  package.json                convenience scripts
```

---

## API

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/api/health` | Backend, model and system status. Add `?refresh=1` to re-probe the model. |
| GET | `/api/models` | Model status only. |
| POST | `/api/chat` | `{ "messages": [{ "role": "user", "content": "hi" }] }` |
| POST | `/api/chat/refresh` | Clear the cached model probe. |

Limits: 20 messages per request, 4000 characters per message, 30 chat requests per minute.

---

## Configuration

All optional, set as environment variables before `npm run dev:server`.
`.env.example` lists every one.

| Variable | Default | Meaning |
| --- | --- | --- |
| `PORT` | `5050` | Backend port |
| `HOST` | `127.0.0.1` | Bind address — loopback by default, `0.0.0.0` in a container |
| `NODE_ENV` | `development` | `production` enables `trust proxy` and static client serving |
| `AUTH_TOKEN` | empty | Shared secret for the API. **Required on any public deploy** |
| `OLLAMA_URL` | `http://127.0.0.1:11434` | Where Ollama listens |
| `REVANTH_MODEL` | `qwen2.5:0.5b` | Model name |
| `ALLOWED_ORIGINS` | `http://localhost:5173,http://127.0.0.1:5173` | CORS allow list |
| `OLLAMA_TIMEOUT_MS` | `45000` | Model call timeout |

---

## Deploy

One process serves the API and the built client, so a deploy is a single service.

```bat
npm run install:all
npm run build
npm start
```

Then open <http://localhost:5050> — the production build, no Vite needed.

- **Render (free)** — push, then New → Blueprint. `render.yaml` fills everything in.
- **Docker** — `npm run docker:build` then `npm run docker:run`.
- **Any Node host** — build `npm run install:all && npm run build`, start `npm start`,
  set `HOST=0.0.0.0` and `AUTH_TOKEN`.

Check a deploy with:

```bat
node scripts/smoke-test.mjs https://your-app.onrender.com your-access-token
```

Full steps, the free-tier memory reality and the security checklist: **`docs/DEPLOY.md`**.

---

## Security notes

- The backend binds to `127.0.0.1`, so it is not reachable from your network.
- CORS is restricted to the origins in `ALLOWED_ORIGINS`; others get a 403.
- Every request body is validated; bad input returns a 400 with a readable reason.
- Rate limits: 30 chat requests and 120 API requests per minute.
- Optional `AUTH_TOKEN`: when set, `/api/chat` needs a Bearer token and the health
  endpoint stops showing system details to strangers.
- No secrets in the code, no `.env` committed, no shell execution, no file access.
- Speech recognition in Chrome and Edge sends audio to Google's servers. That is a browser
  behaviour, not something REVANTH ONE controls — use typing if that matters to you.

---

## Troubleshooting

**Badge says OFFLINE / "Cannot reach the backend"**
The backend is not running, or it is on another port. Start `npm run dev:server` and check
the terminal for `EADDRINUSE` — then close the other process or set `PORT=5051` and change
the proxy target in `client/vite.config.js` to match.

**Badge says MOCK even though Ollama is installed**
Run `ollama list`. If `qwen2.5:0.5b` is missing, `ollama pull qwen2.5:0.5b`. If it is there,
the note under System health shows the connection error.

**First reply takes 30+ seconds**
Normal for a cold model on 4 GB RAM. The server waits up to 45 seconds.

**Microphone does nothing**
Voice input needs Chrome or Edge, a working microphone, and permission for `localhost`. In
Edge, check Settings → Cookies and site permissions → Microphone.

**Port 5173 already in use**
Vite refuses to start. Close the other Vite window, or change `server.port` in
`client/vite.config.js`.

**Windows is slow or swapping**
Close the model, or work in mock mode. Nothing in Phase 1 needs the model.

---

## Roadmap

1. **Phase 1 — foundation and chat** (this build)
2. Phase 2 — memory and conversation history
3. Phase 3 — voice intelligence, Telugu and Hindi
4. Phase 4 — tasks, notes, reminders, dashboard
5. Phase 5 — coding and document assistant
6. Phase 6 — controlled automation
7. Phase 7 — cross-platform access (PWA, Android, iOS, desktop)
8. Phase 8 — advanced intelligence

See `docs/PHASE1.md` for the architecture, the test log and the exact next steps.
