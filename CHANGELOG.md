# Changelog

## 0.3.1 — security hardening

Findings, evidence and remaining risks: [docs/SECURITY-AUDIT.md](docs/SECURITY-AUDIT.md).

**Fixed**

- **SEC-01 (High) — a production build started fully open without a token.** With
  `NODE_ENV=production HOST=0.0.0.0` and no `AUTH_TOKEN`, chat answered unauthenticated and
  health exposed host details. The server now refuses to start in that combination and says
  how to fix it; `ALLOW_INSECURE=1` is the explicit override. A non-loopback bind without a
  token also prints a warning in development.
- **SEC-02 (Medium) — no Host header validation.** `Host: evil.example` was accepted, so a
  DNS-rebinding page could reach the local API. A new `hostGuard` answers `421` unless the
  host is loopback or listed in `ALLOWED_HOSTS`. Applies only to loopback-bound servers.
- **SEC-03 (Medium) — `trust proxy` was on for every production run**, so a directly exposed
  server let clients spoof `X-Forwarded-For` and skip the rate limits. Now opt-in with
  `TRUST_PROXY=1`; `render.yaml` sets it because Render is a proxy.
- **SEC-04 (Medium) — model responses were read without a size limit.** `res.text()` would
  buffer anything the endpoint returned. Reads now stop at 1 MB and fall back to mock.
- **SEC-05 (Low) — no Content-Security-Policy.** Added, along with
  `Cross-Origin-Opener-Policy: same-origin` and HSTS on HTTPS. Verified against the built app:
  no violations, app and chat still work.
- **SEC-06 (Low) — two dev-only dependency advisories** (esbuild/vite dev server,
  GHSA-67mh-4wv8-2f99). Mitigated with `server.cors: false` in the Vite config, which removes
  the cross-origin read path. Not force-upgraded: the fix is a breaking major and nothing
  vulnerable ships.
- **Slow clients.** 15 s header timeout, 30 s request timeout, 5 s keep-alive.
- **CI token.** The workflow now declares `permissions: contents: read`, and both actions are
  pinned to commit SHAs instead of moving tags.

**Added**

- `SECURITY.md` — how to report a vulnerability, scope, what the project does and does not
  promise.
- `PRIVACY.md` — exactly what is stored, what leaves the machine, and the controls you have.
- `docs/SECURITY-AUDIT.md` — the audit report: findings with evidence, verified controls, the
  gaps that were not tested.
- `scripts/smoke-test.mjs` now checks oversized body (413), malformed JSON (400), foreign
  origin (403), unsupported method, and a spoofed `Host` (421).
- CI step that fails the build if the production start guard stops working.
- `Dockerfile` health check; the image can run with `--read-only` since the server writes
  nothing.
- Settings now states, in the UI, that browser speech recognition is not offline.
- New environment variables: `TRUST_PROXY`, `ALLOWED_HOSTS`, `ALLOW_INSECURE`.

## 0.3.0 — bug fixes and readable code

Six bugs found by testing the running app, plus one feature that the product needed.

**Fixed**

- **Stale or hand-edited settings blanked the whole app.** `settings.rate` could be `null`
  after an upgrade or a browser sync, and `rate.toFixed(1)` threw, unmounting the page.
  Settings and restored messages are now validated field by field, with a default for
  anything unusable. `Number(null)` being `0` was handled too, so a blank rate no longer
  clamps to 0.6×.
- **`.env` was documented but never read.** The README told you to copy `.env.example`, and
  nothing loaded it. `server/config.js` now parses `.env` itself, without a dependency, and
  never overrides a variable already set in the real environment. The banner prints the file
  it used.
- **The document could scroll, hiding the top bar.** The chat page forced `height: 100%`
  inside a flex column, making the document 20 px taller than the viewport; on a phone that
  pushes the composer under the URL bar. `html`, `body` and the app shell no longer scroll,
  the chat page fills its parent, and the dashboard's blocks keep their natural height
  instead of shrinking and clipping their own text.
- **Mobile viewport height.** The shell now uses `100dvh`, and the viewport meta sets
  `interactive-widget=resizes-content` so the Android keyboard resizes the layout.
- **The composer was a fixed 46 px box**, so a multi-line message was written through a
  two-line slot. It now grows to 150 px and then scrolls.
- **The mobile drawer ignored Escape.** It closes now.
- **Health polling kept running in a hidden tab** every 15 seconds. It pauses on
  `visibilitychange` and refreshes once when the tab returns — real CPU on a 4 GB machine.
- **The chat log was silent to screen readers.** It is now `role="log"` with
  `aria-live="polite"`.

**Added**

- **Fenced code blocks in replies.** Triple-backtick fences render as a code block with a
  language label and a per-block copy button; single backticks render as inline code.
  Everything is built as React elements — no `dangerouslySetInnerHTML` — so a reply
  containing `<script>` or an `onerror` attribute displays as text and cannot execute
  (verified with a hostile payload).

## Unreleased — documentation

No code changes. Documentation only.

- Rewrote `README.md`: badges, screenshot, honest status table, quick start, architecture,
  feature summary, API and configuration tables, docs index.
- Added `docs/ARCHITECTURE.md`: hand-drawn SVG diagram plus five Mermaid diagrams
  (module map, request sequence, adapter states, client state, deployment topology),
  middleware order, and a table of deliberate limits.
- Added `docs/architecture.svg`.
- Added `docs/FEATURES.md`: every feature, endpoint, error code, limit and security control,
  with an explicit list of what does not exist yet.
- Added `docs/INSTALL.md`: prerequisites, Windows/macOS/Linux/Docker setup, verification
  checklist, troubleshooting table, removal steps.
- Added `docs/COMMERCIAL.md`: packaging options, licensing paths, what must exist before
  charging money, India-specific practicalities, staged plan.

## 0.2.0 — deployable

Deployment layer. Local development is unchanged.

**Added**

- `Dockerfile` and `.dockerignore` — multi-stage build, single image, single port, runs as
  the `node` user.
- `render.yaml` — free-tier blueprint with a health check path and a generated `AUTH_TOKEN`.
- `scripts/smoke-test.mjs` — checks a running deployment end to end: health, chat, three
  rejection cases, token enforcement, and that the client page is served.
- `.github/workflows/ci.yml` — installs, builds, starts the backend, waits for health, runs
  the smoke test on every push and pull request.
- `.env.example` — every environment variable in one place.
- `.nvmrc`, `LICENSE` (MIT).
- `docs/DEPLOY.md` — Render, Docker and plain Node, the free-tier memory reality, and a
  security checklist.
- Optional `AUTH_TOKEN`: when set, `/api/chat` requires `Authorization: Bearer <token>` and
  `/api/health` stops exposing system memory and the Ollama URL to unauthenticated callers.
- Settings → **Access token** field, stored in this browser only.
- Root scripts: `npm run smoke`, `npm run docker:build`, `npm run docker:run`.

**Changed**

- The backend now serves the built client at `/` with an SPA fallback, so production is one
  process on one port. Hashed assets get a one-year immutable cache; `index.html` is never
  cached.
- `trust proxy` is enabled when `NODE_ENV=production`, so rate limiting keys on the real
  client IP behind a proxy.
- CORS rewritten by hand and mounted on `/api` only. The previous version rejected the
  production build's own stylesheet request, and the `cors` package cannot see the request
  host to allow same-origin. Dependency removed.

**Fixed**

- Same-origin assets were answered with `403 ORIGIN_NOT_ALLOWED` in a single-process
  deploy, leaving the page unstyled.

## 0.1.0 — phase 1 foundation

- Express backend on `127.0.0.1:5050` with health, models and chat endpoints.
- Strict request validation, origin allow list, rate limiting, security headers.
- Model adapter with Ollama detection and a labelled mock fallback.
- React + Vite client: dashboard, chat, settings, browser speech in and out.
- Dark red-accent theme, responsive to 360 px wide.
