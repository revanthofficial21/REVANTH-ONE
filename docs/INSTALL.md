# Installation

Two ways to run REVANTH ONE: the development flow (two processes, live reload) or the
production flow (one process, one port). Pick one; you can switch at any time.

- [1. Prerequisites](#1-prerequisites)
- [2. Windows](#2-windows)
- [3. macOS and Linux](#3-macos-and-linux)
- [4. First run and verification](#4-first-run-and-verification)
- [5. Production mode](#5-production-mode)
- [6. Optional: a local model](#6-optional-a-local-model)
- [7. Optional: Docker](#7-optional-docker)
- [8. Troubleshooting](#8-troubleshooting)
- [9. Removing everything](#9-removing-everything)

---

## 1. Prerequisites

| Requirement | Version | Why |
| --- | --- | --- |
| Node.js | 18.11 or newer (20 LTS recommended) | The backend and the build tool |
| npm | Ships with Node | Dependency install |
| Chrome or Edge | Current | Speech input and output only |
| Git | Any recent | To clone, and for your own commits |
| Ollama | Optional | Real model answers instead of the mock engine |

Check what you have:

```bash
node -v
npm -v
git --version
```

If `node -v` prints nothing, install the LTS build from <https://nodejs.org> and open a new
terminal. No Python, Docker, database or Android tooling is needed.

**Disk and memory.** About 250 MB for dependencies, plus ~400 MB if you pull a 0.5B model.
On a 4 GB machine, close other browser tabs before running a model.

---

## 2. Windows

### Step 1 — get the code

```bat
git clone https://github.com/revanthofficial21/REVANTH-ONE.git
cd REVANTH-ONE
```

No Git? Download the ZIP from the repo page, extract it, and open a terminal in that folder.

### Step 2 — install dependencies

```bat
npm run install:all
```

This installs the backend and the frontend. Expect a couple of minutes on the first run.

### Step 3 — run it

Either double-click **`start-revanth-one.bat`**, which opens both terminals for you, or use
two terminals manually:

```bat
npm run dev:server
```

```bat
npm run dev:client
```

Expected backend output:

```
  REVANTH ONE backend  v0.2.0  (phase 1)
  http://127.0.0.1:5050/api/health
  model adapter: ollama at http://127.0.0.1:11434 (qwen2.5:0.5b)
  client build: not found (dev mode)
  access token: not set (local mode)
  allowed origins: http://localhost:5173, http://127.0.0.1:5173
```

Expected frontend output:

```
  VITE v5.4.21  ready in 280 ms
  ➜  Local:   http://127.0.0.1:5173/
```

Open <http://localhost:5173>.

> Windows Firewall may ask about Node.js. Allow it on private networks only — the server
> binds to loopback, so nothing needs to come in from outside.

---

## 3. macOS and Linux

```bash
git clone https://github.com/revanthofficial21/REVANTH-ONE.git
cd REVANTH-ONE
npm run install:all
```

Terminal 1:

```bash
npm run dev:server
```

Terminal 2:

```bash
npm run dev:client
```

Open <http://localhost:5173>. `start-revanth-one.bat` is Windows-only; on macOS and Linux use
the two commands above, or a small shell script of your own.

---

## 4. First run and verification

Walk these in order. If one fails, fix it before moving on.

1. `node -v` prints 18.11 or newer.
2. `npm run install:all` finishes without `ERR!` lines.
3. `npm run dev:server` prints the banner and keeps running.
4. <http://127.0.0.1:5050/api/health> returns JSON in a browser.
5. `npm run dev:client` prints `Local: http://127.0.0.1:5173/`.
6. The dashboard loads with an amber **MOCK** badge and a filled System health table.
7. Chat answers `hello` in about a second.
8. Reloading the page keeps the conversation.
9. **Read aloud** on a reply speaks it (Chrome or Edge).
10. **Speak** transcribes one sentence (allow the microphone when asked).
11. Settings → **Delete all local data** empties the chat after a reload.

Run the automated suites (no model needed):

```bash
npm run test:unit          # 54 pure-function tests
npm run test:integration   # 22 tests against the real app, fake Ollama
npm run test:browser       # 17 checks in real Chromium
```

The browser suite needs a browser: `npm run install:all` installs Puppeteer with its own
Chromium, or set `PUPPETEER_EXECUTABLE_PATH` to an existing Chrome. See
[docs/TESTING.md](TESTING.md).

Automated check against a running server:

```bash
node scripts/smoke-test.mjs http://127.0.0.1:5050
```

It checks health, a real reply, three rejection cases, an unknown route and that the client
page is served. Exit code 0 means all good.

---

## 5. Production mode

One process, one port, no Vite:

```bash
npm run build
npm start
```

Open <http://localhost:5050>. The server logs `client build: …/client/dist` when it finds the
build. Hashed assets are cached for a year; `index.html` is never cached, so a rebuild shows
up on the next reload.

To expose it beyond your own machine, set at least these:

```bash
# macOS / Linux
HOST=0.0.0.0 AUTH_TOKEN=$(node -e "console.log(require('crypto').randomBytes(24).toString('hex'))") \
ALLOWED_ORIGINS=http://192.168.1.5:5050 npm start
```

```bat
:: Windows
set HOST=0.0.0.0
set AUTH_TOKEN=your-long-random-token
set ALLOWED_ORIGINS=http://192.168.1.5:5050
npm start
```

Then paste the token into Settings → **Access token**. Without it, chat returns `401`.

If you deploy behind a proxy (Render, Fly, nginx), also set `TRUST_PROXY=1` so the rate
limiter sees the real client IP. Do **not** set it on a server that is exposed directly — it
would let a client spoof its address.

Rather than typing variables every time, copy `.env.example` to `.env` and edit it — the
server reads `.env` on start and prints which file it loaded (`env file: …`). A variable set
in the real environment wins over the file.

---

## 6. Optional: a local model

Only worth doing if you have memory to spare.

```bash
ollama pull qwen2.5:0.5b
ollama list
```

Keep Ollama running, reload the dashboard. The badge turns green within a few seconds. If it
stays amber, the note under System health says why (not reachable, or model missing).

Use a different model without touching code:

```bash
REVANTH_MODEL=qwen2.5:1.5b npm run dev:server
```

```bat
set REVANTH_MODEL=qwen2.5:1.5b
npm run dev:server
```

**Reality check.** A 0.5B model is a plumbing test, not a good assistant: short, often wrong
answers, and roughly 1.2–1.8 GB of RAM while it runs. If Windows starts swapping, stop the
model — mock mode still exercises every other part of the app.

---

## 7. Optional: Docker

```bash
docker build -t revanth-one .
docker run -p 5050:5050 -e AUTH_TOKEN=change-me revanth-one
```

Open <http://localhost:5050>. The image builds the client in a first stage and ships only the
server, `dist/` and production dependencies. Ollama is **not** inside the image; point
`OLLAMA_URL` at a reachable instance if you have one.

---

## 8. Troubleshooting

| Symptom | Cause | Fix |
| --- | --- | --- |
| `'npm' is not recognized` | Node not installed or not on PATH | Install Node LTS, open a new terminal |
| `EADDRINUSE` on 5050 | Another process holds the port | Close it, or `PORT=5051` and change the proxy target in `client/vite.config.js` |
| Port 5173 in use | A previous Vite is still running | Close that terminal; Vite is set to `strictPort` |
| Badge says **OFFLINE** | Backend not running | `npm run dev:server`, then click the badge |
| Badge stays **MOCK** with Ollama running | Model not pulled, or wrong URL | `ollama list`; check the note under System health |
| First reply takes 30+ s | Cold model on a small machine | Wait; the timeout is 45 s. Or stay in mock mode |
| Microphone does nothing | Permission, or unsupported browser | Allow the mic for `localhost`; use Chrome or Edge |
| `401 UNAUTHORIZED` | Server has `AUTH_TOKEN`, app has none | Paste the token in Settings → Access token |
| `403 ORIGIN_NOT_ALLOWED` | Page served from an origin not in the list | Add that origin to `ALLOWED_ORIGINS` and restart |
| `429 RATE_LIMITED` | More than 30 chat calls a minute | Wait a minute |
| Memory page says "disabled on the server" | `MEMORY_ENABLED=0` | Remove it, or leave memory off deliberately |
| `421 HOST_NOT_ALLOWED` | The `Host` header is not a name the server answers to | Use `localhost` / `127.0.0.1`, or add the name to `ALLOWED_HOSTS` |
| `[fatal] Refusing to start` | Production build on a public interface without a token | Set `AUTH_TOKEN`, or bind `HOST=127.0.0.1` |
| Blank page after `npm run build` | Stale cache | Hard reload (Ctrl+Shift+R); check the build stamp in the footer |
| `env file: none` in the banner | No `.env` in the project root | Copy `.env.example` to `.env`, or ignore it — defaults are fine locally |
| `npm ci` fails in CI | Lockfile out of step with `package.json` | Run `npm install` in that package and commit the lockfile |

Nothing in the app hides an error: backend failures are logged in the server terminal, and
browser failures appear in the UI banner and the DevTools console.

---

## 9. Removing everything

The app stores nothing outside its own folder and your browser.

1. Delete the project folder.
2. In the browser, open DevTools → Application → Local Storage → delete the `revanth-one.*`
   keys (or use Settings → **Delete all local data** first).
3. If you installed Ollama, `ollama rm qwen2.5:0.5b` removes the model.

No service, registry entry or background process is left behind.
