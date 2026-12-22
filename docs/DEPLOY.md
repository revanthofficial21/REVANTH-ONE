# Deploying REVANTH ONE

The backend serves the built React app in one process on one port, so a deploy is a single
service. That keeps free tiers usable and removes the CORS problem entirely.

```
build client  ->  client/dist  ->  Express serves it at /  and keeps /api
```

---

## Before you deploy: one honest warning

**A free host cannot run Ollama.** Hosted free tiers give you about 512 MB of RAM and no
GPU, which is not enough for a model. On a hosted deploy the app runs in **mock mode**: the
dashboard, chat window, voice input and UI all work, but replies are the fixed rules in
`server/services/mockModel.js`.

Three real options:

| Option | Model quality | Cost |
| --- | --- | --- |
| Local only (`npm run dev:server`) | Ollama on your PC | free |
| Hosted, mock mode | fixed rules, clearly labelled | free |
| Hosted + Ollama on your PC via a tunnel (Cloudflare Tunnel / ngrok), `OLLAMA_URL` pointing at it | real model | free, but your PC must stay on |

If you pick the third, the backend is now reachable from the internet — set `AUTH_TOKEN`.

---

## Option 1 — Render (free, no card)

1. Push the repo (already done).
2. <https://dashboard.render.com> → **New** → **Blueprint** → pick `REVANTH-ONE`.
   Render reads `render.yaml` and fills in the build and start commands.
3. Set these in the dashboard when asked:
   - `ALLOWED_ORIGINS` = your service URL, e.g. `https://revanth-one.onrender.com`
   - `AUTH_TOKEN` is generated for you; copy it into the app's Settings → Access token
4. Deploy. Health check path is `/api/health`.

Free instances sleep after 15 minutes idle, so the first request afterwards takes ~30 s.
That is the platform, not the app.

## Option 2 — Docker (any VPS, Fly, Railway, your own PC)

```bash
docker build -t revanth-one .
docker run -p 5050:5050 \
  -e AUTH_TOKEN=your-long-random-token \
  -e ALLOWED_ORIGINS=https://your-domain.example \
  revanth-one
```

Open <http://localhost:5050>. The image is multi-stage, so it ships only the server, the
built client and production dependencies.

## Option 3 — any Node host (Railway, Koyeb, a VPS)

Build command:

```bash
npm run install:all && npm run build
```

Start command:

```bash
npm start
```

Environment: `NODE_ENV=production`, `HOST=0.0.0.0`, `PORT` (the platform usually sets it),
`ALLOWED_ORIGINS`, `AUTH_TOKEN`.

Behind nginx or any reverse proxy, forward `/` to the Node port and keep `trust proxy` on —
the server already enables it when `NODE_ENV=production`.

---

## Memory data

The memory file lives in `DATA_DIR` (default `./data`). In a container that is ephemeral, so
mount a volume if you want memories to survive a redeploy:

```bash
docker run -p 5050:5050 -v revanth-one-data:/app/data revanth-one
```

On Render, attach a disk and set `DATA_DIR` to its mount path. With no disk, memory resets on
each deploy — the app still works, it just forgets.

Backup is copying `memory.json`; recovery is putting it back. A file that cannot be parsed is
moved aside rather than deleted, so a bad write never destroys the old copy silently.

---

## Environment variables

| Variable | Default | Notes |
| --- | --- | --- |
| `PORT` | `5050` | Most hosts set this for you |
| `HOST` | `127.0.0.1` | Set `0.0.0.0` in a container or on a host |
| `NODE_ENV` | `development` | `production` enables `trust proxy` and static serving |
| `AUTH_TOKEN` | empty | Empty = no auth. **Set it on any public deploy** |
| `ALLOWED_ORIGINS` | local dev origins | Comma-separated. Add your deployed URL |
| `OLLAMA_URL` | `http://127.0.0.1:11434` | Only useful if something is actually listening |
| `REVANTH_MODEL` | `qwen2.5:0.5b` | Ignored in mock mode |
| `OLLAMA_TIMEOUT_MS` | `45000` | Model call timeout |
| `DATA_DIR` | `./data` | Where `memory.json` lives. Never served, git-ignored |
| `MEMORY_ENABLED` | `1` | `0` turns memory off entirely |

Generate a token:

```bash
node -e "console.log(require('crypto').randomBytes(24).toString('hex'))"
```

---

## Verify a deploy

```bash
node scripts/smoke-test.mjs https://your-app.onrender.com your-access-token
```

It checks: health, a real chat reply, invalid-role rejection (400), missing-messages
rejection (400), unknown route (404), token enforcement (401 without the token) and that the
client page is served at `/`. Exit code 0 means the deploy is good.

Without the token argument it skips the 401 check.

---

## Security checklist for a public deploy

- [ ] `AUTH_TOKEN` set to a long random value, and pasted into Settings in the app
- [ ] `ALLOWED_ORIGINS` lists only your real URL, no wildcard
- [ ] `NODE_ENV=production`
- [ ] Health endpoint no longer shows system memory and the Ollama URL to strangers
      (it hides them automatically once a token is required)
- [ ] Nothing secret in the repo — `.env` is git-ignored, `.env.example` holds only placeholders
- [ ] Rate limits still in place: 30 chat calls and 120 API calls per minute per IP
- [ ] You accept that browser speech recognition sends audio to the browser vendor

There is no user account system yet. `AUTH_TOKEN` is one shared secret — right for one
person, not for several users. Real authentication is Phase 7.

---

## CI

`.github/workflows/ci.yml` runs on every push and pull request: install both packages,
build the client, start the backend, wait for `/api/health`, then run the smoke test. A red
check means the deploy would fail, not that your browser is odd.
