# REVANTH ONE

**A local-first personal AI assistant.** Streaming chat, local memory you approve, voice and a
futuristic dashboard — on your own machine, with no account and no cloud API.

[![CI](https://github.com/revanthofficial21/REVANTH-ONE/actions/workflows/ci.yml/badge.svg)](https://github.com/revanthofficial21/REVANTH-ONE/actions/workflows/ci.yml)
[![version](https://img.shields.io/badge/version-0.6.1-ff2f45)](CHANGELOG.md)
[![node](https://img.shields.io/badge/node-%E2%89%A518.11-informational)](https://nodejs.org)
[![license](https://img.shields.io/badge/license-MIT-green)](LICENSE)
[![security](https://img.shields.io/badge/security-policy-ff2f45)](SECURITY.md)

![REVANTH ONE dashboard](docs/screenshots/dashboard-desktop.png)

---

## What this is, and what it is not

This is **phase 1 of a staged build**: a working foundation you can run, test and extend.
The dashboard, the chat window, the backend and the voice layer are real and tested. The
assistant behind them is not intelligent yet — until Ollama is running, replies come from a
rule-based mock engine, and the UI says `MOCK` on every message it produces.

| Honest status | |
| --- | --- |
| Working, tested | Dashboard, streaming chat, local memory with consent, settings, health API, model adapter, voice in/out, production serving, 95 automated tests, CI |
| Working, untested on your machine | Windows setup, Ollama connection, microphone, Docker image, hosted deploy |
| Not built yet | Tasks, notes, reminders, documents, automation, mobile apps, user accounts |

There is no pretending otherwise anywhere in the app: the status badge, the settings screen
and every mock reply state exactly which mode is running.

### Screenshots

| Chat, with a code block | Memory you approved |
| --- | --- |
| ![Chat](docs/screenshots/chat-desktop.png) | ![Memory](docs/screenshots/memory-desktop.png) |

| Settings | Phone: dashboard · chat · memory |
| --- | --- |
| ![Settings](docs/screenshots/settings-desktop.png) | ![Dashboard on a phone](docs/screenshots/dashboard-phone.png) ![Chat on a phone](docs/screenshots/chat-phone.png) ![Memory on a phone](docs/screenshots/memory-phone.png) |

Captured from the 0.6.0 production build with no model connected, which is why every shot
shows the amber **MOCK** badge. The sidebar becomes a drawer on a phone:
[dashboard](docs/screenshots/sidebar-phone.png).

---

## Quick start

```bash
git clone https://github.com/revanthofficial21/REVANTH-ONE.git
cd REVANTH-ONE
npm run install:all
```

Then either the two-terminal development flow:

```bash
npm run dev:server     # backend  → http://127.0.0.1:5050
npm run dev:client     # frontend → http://localhost:5173
```

or the single-process production build:

```bash
npm run build && npm start   # → http://localhost:5050
```

On Windows, `start-revanth-one.bat` opens both terminals for you. Full steps, prerequisites
and troubleshooting: **[docs/INSTALL.md](docs/INSTALL.md)**.

Optional local model (needs ~1.5 GB of free RAM):

```bash
ollama pull qwen2.5:0.5b
```

The badge turns from amber `MOCK` to green `OLLAMA` within a few seconds. Nothing else
changes.

---

## Architecture

![Architecture](docs/architecture.svg)

The one decision that matters: **the model sits behind a single adapter**
(`server/services/modelAdapter.js`). It probes Ollama, decides `mode: "ollama"` or
`mode: "mock"`, and the rest of the app only ever sees `{ reply, mode, model, latencyMs }`.
Replacing the model runtime means editing that one file.

Full diagrams — request sequence, module map, adapter states, deployment topology:
**[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)**.

---

## Features

| Area | Phase 1 | Later |
| --- | --- | --- |
| Chat | **Streaming replies** with a Stop button, fenced code blocks with a copy button, per-reply mode tag and latency, read aloud, history in the browser | Multi-conversation (2–3) |
| Voice | Speech input, spoken output, language and rate settings | Interruption, offline engines, Telugu and Hindi quality (3) |
| Dashboard | Backend health, model mode, uptime, memory, quick command bar | Today's tasks and reminders (4) |
| Model | Ollama adapter with a labelled mock fallback, model swap by env var | Tool routing, better reasoning (8) |
| Memory | **Local memory**: you approve each entry, keyword retrieval, edit and delete, disable with `MEMORY_ENABLED=0` | Semantic retrieval (later) |
| Security | Input validation, origin allow list, rate limits, optional token | User accounts (7) |
| Deploy | One process, Docker, Render blueprint, smoke test, CI | PWA and mobile packaging (7) |

Every endpoint, limit and behaviour in detail: **[docs/FEATURES.md](docs/FEATURES.md)**.

---

## API

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/api/health` | Service, version, uptime, model mode. `?refresh=1` re-probes the model |
| `GET` | `/api/models` | Model status only |
| `POST` | `/api/chat` | `{ "messages": [{ "role": "user", "content": "hi" }] }` |
| `POST` | `/api/chat/stream` | Same body, answers as Server-Sent Events: `meta`, `delta`*, `done` |
| `GET` | `/api/memory` | List or search (`?q=`) saved memories |
| `POST` | `/api/memory` | Save one, requires `approved: true` |
| `PATCH` | `/api/memory/:id` | Edit one |
| `DELETE` | `/api/memory/:id` | Delete one |
| `DELETE` | `/api/memory?confirm=all` | Delete all |
| `POST` | `/api/chat/refresh` | Clears the cached model probe |

Limits: 20 messages per request, 4000 characters per message, 30 chat calls and 120 API
calls per minute per IP, 64 kB body. Bad input returns `400` with a readable reason.

---

## Configuration

Everything is optional and set through environment variables — `.env.example` lists them all.

| Variable | Default | Purpose |
| --- | --- | --- |
| `PORT` | `5050` | Backend port |
| `HOST` | `127.0.0.1` | Bind address; use `0.0.0.0` in a container |
| `NODE_ENV` | `development` | `production` enables `trust proxy` and static client serving |
| `AUTH_TOKEN` | empty | Shared secret; when set, chat needs `Authorization: Bearer …` |
| `TRUST_PROXY` | `0` | `1` only when a proxy you control is in front; otherwise IP headers are spoofable |
| `ALLOWED_HOSTS` | loopback names | Extra `Host` names to answer to |
| `ALLOW_INSECURE` | `0` | Overrides the startup guard. Do not set it on a reachable machine |
| `ALLOWED_ORIGINS` | local dev origins | Comma-separated CORS allow list |
| `OLLAMA_URL` | `http://127.0.0.1:11434` | Where Ollama listens |
| `REVANTH_MODEL` | `qwen2.5:0.5b` | Model name |
| `OLLAMA_TIMEOUT_MS` | `45000` | Model call timeout |
| `DATA_DIR` | `./data` | Where the memory file lives; git-ignored, never served |
| `MEMORY_ENABLED` | `1` | `0` disables memory completely |

---

## Deploy

One process serves the API and the built client, so a deploy is a single service.

```bash
npm run build && npm start                       # local production
npm run docker:build && npm run docker:run       # Docker
node scripts/smoke-test.mjs <url> <token>        # verify any deployment
```

Render: **New → Blueprint**, pick this repo — `render.yaml` fills in the rest.
Full guide, free-tier limits and the security checklist: **[docs/DEPLOY.md](docs/DEPLOY.md)**.

**One thing to know:** a free host cannot run Ollama (512 MB RAM, no GPU). Hosted, the app
stays in mock mode. Real answers need Ollama on your own machine.

---

## Security

- Binds to loopback by default; not reachable from your network
- **Refuses to start** as a production build on a public interface without `AUTH_TOKEN`
- `Host` allow-list, so a rebinding page cannot talk to your local API (`421`)
- CORS restricted to `ALLOWED_ORIGINS` plus the server's own origin; anything else gets `403`
- Every request body validated; invalid input is rejected, never silently coerced
- 64 kB body cap, two rate limits, 15 s header and 30 s request timeouts
- Optional `AUTH_TOKEN`, compared in constant time; when set, health stops exposing system
  details to strangers
- Content-Security-Policy, `X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy`,
  `Permissions-Policy`, HSTS over HTTPS
- Model replies are rendered as React elements, never HTML; model responses are read through
  a 1 MB cap with a hard timeout
- No secrets in the source, `.env` git-ignored, no shell execution, no file-system access
- Speech recognition sends audio to the browser vendor (Chrome/Edge). That is the browser,
  not this app — typing avoids it, and the app says so in Settings

The full audit — findings, evidence, what was fixed, what is still open — is in
**[docs/SECURITY-AUDIT.md](docs/SECURITY-AUDIT.md)**. Report a problem via
[SECURITY.md](SECURITY.md). What is stored and what leaves your machine:
[PRIVACY.md](PRIVACY.md).

No account system exists yet. `AUTH_TOKEN` is one shared secret: right for one person, not
for several users.

---

## Roadmap

| Version | Scope | Status |
| --- | --- | --- |
| 0.1.0 | Foundation: dashboard, chat, model adapter, voice | done |
| 0.2.0 | Deployable: single process, token, Docker, Render, CI | done |
| 0.3.x | Bug fixes, code blocks, security hardening | done |
| 0.4.0 | Tests, interface reliability, security | done (folded into 0.6.0) |
| 0.5.0 | Streaming responses | done (folded into 0.6.0) |
| 0.6.1 | Bug fixes: double submit, cancelled replies, empty memory PATCH | **current** |
| 0.7.0 | Voice reliability and usability | next |
| 0.8.0 | Tasks, notes, reminders | planned |
| 1.0.0 | Stable core local-first assistant | planned |

Deliberately **not** on this roadmap: unrestricted automation, shell commands, filesystem
access for the model, multi-user sync, mobile apps, agent orchestration. Each needs its own
design and security review.

The sidebar shows later modules greyed out with their phase number — visible, not clickable,
because they do not exist yet.

---

## Repository layout

```
REVANTH-ONE/
├── client/                      React + Vite frontend
│   ├── index.html
│   ├── vite.config.js
│   └── src/
│       ├── App.jsx              hash routing, health polling, settings state
│       ├── main.jsx
│       ├── config/defaults.js   defaults + sanitizers for stored data
│       ├── components/          Sidebar, TopBar, ChatInput, ChatMessage, MessageBody,
│       │                        VoiceButton, StatusPill, BuildStamp
│       ├── pages/               Dashboard, Chat, Memory, Settings
│       ├── services/            api.js (REST + SSE), speech.js, storage.js,
│       │                        markdown.js, sse.js
│       └── styles/global.css    the entire theme
│
├── server/                      Express backend
│   ├── app.js                   the app: middleware, routes, static serving
│   ├── index.js                 startup guards, listen, shutdown
│   ├── config.js                env parsing, limits, .env loader
│   ├── middleware/              security.js, auth.js, errorHandler.js
│   ├── routes/                  health.js, chat.js, memory.js
│   └── services/                modelAdapter.js, mockModel.js, memoryStore.js, prompt.js
│
├── tests/
│   ├── unit/                    54 tests: validation, settings, markdown, SSE, memory
│   ├── integration/             22 tests: real app, fake Ollama, auth, failures
│   └── browser/run.cjs          17 checks in real Chromium
│
├── scripts/smoke-test.mjs       end-to-end check of any running deployment
├── docs/                        architecture, features, install, deploy, testing,
│                                security audit, commercial notes, screenshots
├── .github/                     CI workflow, issue and pull-request templates
├── Dockerfile · render.yaml     deployment
├── README.md · ROADMAP.md       what it is, what ships next
├── SECURITY.md · PRIVACY.md     how to report, what is stored
├── CONTRIBUTING.md              the constraints a change must keep
└── CHANGELOG.md
```

Three rules hold it together:

1. **The client never talks to a model.** It posts to `/api` and receives text, mode and
   latency — streaming or not.
2. **The model is never assumed to exist.** The adapter probes, then answers from Ollama or
   from the labelled mock engine.
3. **The server owns policy.** Validation, origins, tokens and rate limits live on the server,
   so a modified client cannot bypass them.

---

## Documentation

Everything below is also indexed at **[docs/README.md](docs/README.md)**.

| Document | Contents |
| --- | --- |
| [docs/INSTALL.md](docs/INSTALL.md) | Prerequisites, Windows/macOS/Linux/Docker setup, first run, troubleshooting |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | Diagrams, module responsibilities, request lifecycle, design decisions |
| [docs/FEATURES.md](docs/FEATURES.md) | Every feature and endpoint, with limits and known constraints |
| [docs/DEPLOY.md](docs/DEPLOY.md) | Render, Docker, VPS, environment, security checklist |
| [docs/TESTING.md](docs/TESTING.md) | How to run the unit, integration and browser suites |
| [docs/PHASE1.md](docs/PHASE1.md) | Hardware analysis, test log, verification checklist, phase 2 plan |
| [docs/COMMERCIAL.md](docs/COMMERCIAL.md) | What a sellable version would need, packaging and licensing options |
| [SECURITY.md](SECURITY.md) | Vulnerability reporting, scope, what is promised |
| [PRIVACY.md](PRIVACY.md) | Exactly what is stored, what leaves the machine, your controls |
| [docs/SECURITY-AUDIT.md](docs/SECURITY-AUDIT.md) | The audit: findings, evidence, fixes, remaining risks |
| [ROADMAP.md](ROADMAP.md) | What ships next, and what is deliberately not planned |
| [CONTRIBUTING.md](CONTRIBUTING.md) | The constraints a change must keep, and how to run the checks |
| [CHANGELOG.md](CHANGELOG.md) | Version history |

---

## Contributing

Issues and pull requests are welcome. Read [CONTRIBUTING.md](CONTRIBUTING.md) first: it lists
the constraints a change must keep (MIT, local-first, free, small, honest) and the checks to
run. In short — `npm test`, `npm run build` and the CI smoke test must pass, and no feature is
described as working until a test proves it.

## License

MIT — see [LICENSE](LICENSE).
