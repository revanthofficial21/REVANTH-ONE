# Changelog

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
