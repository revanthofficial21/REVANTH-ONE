# Security audit — REVANTH ONE 0.3.0

Auditor: automated + manual review of the repository at commit `7b460be`
Date: 2026-12-22
Scope: the whole repository — Express backend, React client, model adapter, Dockerfile,
Render blueprint, GitHub Actions, dependencies, Git history.
Method: source reading plus safe, non-destructive probes against a locally running server.

**Nothing here should be read as "the project is secure".** This is what was found on one
day, by one reviewer, with the tools available. It is a snapshot, not a guarantee.

---

## 1. Verdict

The core design is sound: no shell execution, no filesystem access from the AI path, no
`eval`, no `innerHTML`, no cloud AI, no telemetry, secrets out of Git, constant-time token
comparison, loopback by default. Most of the README's security claims are accurate.

Two findings were genuinely dangerous for a deployed instance, and one was a real
denial-of-service surface. All confirmed findings are fixed in 0.3.1; the evidence below is
what the code did before the fix.

---

## 2. Confirmed findings

### SEC-01 — Production starts fully open when `AUTH_TOKEN` is empty
| | |
| --- | --- |
| Category | Authentication / secure defaults |
| Severity | **High** |
| File | `server/index.js`, `server/config.js` |
| Status | **Fixed in 0.3.1** |

**Evidence (before the fix).** With `NODE_ENV=production HOST=0.0.0.0` and no `AUTH_TOKEN`,
the server started normally and answered unauthenticated:

```
$ NODE_ENV=production HOST=0.0.0.0 PORT=5060 node server/index.js
  http://0.0.0.0:5060/api/health
  access token: not set (local mode)

$ curl -o /dev/null -w '%{http_code}' localhost:5060/api/health   -> 200
$ curl -o /dev/null -w '%{http_code}' -XPOST localhost:5060/api/chat ... -> 200
health response included the "system" block: True
```

**Exploit conditions.** The operator deploys to a host (or a LAN box) with `HOST=0.0.0.0`,
`NODE_ENV=production` and forgets `AUTH_TOKEN`. Anyone who can reach the port gets a free
model endpoint and reads host memory figures, Node version and the Ollama URL.

**Consequence.** Unauthorised use of the assistant, information disclosure, and — with a
model attached — someone else's prompts consuming your CPU and RAM.

**Fix.** The server now refuses to start in that combination and prints how to generate a
token. `ALLOW_INSECURE=1` is the explicit, deliberate override. A warning is printed for the
development equivalent (non-loopback bind with no token).

**Regression test.** CI step "Production start guard must refuse an open deployment": starts
the server with `NODE_ENV=production HOST=0.0.0.0` and fails the build if it is still alive
after 3 seconds.

---

### SEC-02 — Host header not validated (DNS rebinding)
| | |
| --- | --- |
| Category | Network / browser-origin trust |
| Severity | **Medium** |
| File | `server/middleware/security.js` (new `hostGuard`), `server/index.js` |
| Status | **Fixed in 0.3.1** |

**Evidence (before the fix).**

```
$ curl -o /dev/null -w '%{http_code}' -H 'Host: evil.example' localhost:5050/api/health
200
```

**Exploit conditions.** A page on `evil.example` re-resolves its own hostname to `127.0.0.1`
(DNS rebinding, TTL 0). The browser then sends requests to your local server believing it is
the same origin.

**Consequence.** Limited in practice: the CORS allow-list still blocks a foreign `Origin`
from *reading* responses, and every state-changing route is `POST` with a JSON body, which
forces a preflight. So this was defence-in-depth, not a live data leak — but the server had
no second line of defence, and any future `GET` route with a side effect would have been
exposed.

**Fix.** A `hostGuard` middleware answers `421` unless the `Host` header is a loopback name.
It applies only when the server binds to loopback (or when `ALLOWED_HOSTS` is set), so
proxied deployments keep working.

**Regression test.** `scripts/smoke-test.mjs` sends a raw `Host: evil.example` request via
`node:http` (fetch cannot set `Host`) and requires `421`.

---

### SEC-03 — `trust proxy` enabled for every production run
| | |
| --- | --- |
| Category | Rate limiting / client identity |
| Severity | **Medium** |
| File | `server/index.js` |
| Status | **Fixed in 0.3.1** |

**Evidence (before the fix).**

```js
if (config.nodeEnv === "production") app.set("trust proxy", 1);
```

**Exploit conditions.** A production build exposed directly (not behind a proxy). The client
sends `X-Forwarded-For: <random>` on each request; Express takes that as `req.ip`, and the
in-memory rate limiter counts every request against a fresh key.

**Consequence.** Both rate limits (30 chat/min, 120 API/min) become ineffective, which is
exactly the control that limits resource exhaustion on a 4 GB machine.

**Fix.** `trust proxy` is off unless `TRUST_PROXY=1`. `render.yaml` sets it, because Render
is a proxy; the banner prints the current state.

**Regression test.** Not directly testable without a proxy; covered by code review and the
banner output. The limiter itself is unchanged and still tested (30 × 200, then 429).

---

### SEC-04 — Model response read without a size limit
| | |
| --- | --- |
| Category | Resource exhaustion / denial of service |
| Severity | **Medium** |
| File | `server/services/modelAdapter.js` |
| Status | **Fixed in 0.3.1** |

**Evidence (before the fix).**

```js
const res = await fetch(url, { ...options, signal: controller.signal });
const body = await res.text();   // unbounded
```

**Exploit conditions.** `OLLAMA_URL` points at something that returns a very large body (a
misconfigured service, a hostile LAN host, or a compromised endpoint), or a model that emits
an enormous single response.

**Consequence.** The process buffers the whole body in memory. On a 4 GB machine that is an
out-of-memory crash — the assistant dies and takes the browser's session with it.

**Fix.** The body is read through a 1 MB cap; exceeding it aborts the read and raises an
error that flows into the existing mock fallback.

**Regression test.** Code path covered by unit-level reasoning only; a hostile endpoint was
not stood up. Documented as not directly tested.

---

### SEC-05 — No Content-Security-Policy on the served page
| | |
| --- | --- |
| Category | Frontend hardening (defence in depth) |
| Severity | **Low** |
| File | `server/middleware/security.js` |
| Status | **Fixed in 0.3.1** |

**Evidence (before the fix).** Responses carried `X-Content-Type-Options`,
`X-Frame-Options`, `Referrer-Policy`, `Cross-Origin-Resource-Policy` and
`Permissions-Policy` — but no CSP, so any future XSS had no second barrier.

**Fix.** `default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline';
img-src 'self' data:; font-src 'self'; connect-src 'self'; object-src 'none';
base-uri 'none'; form-action 'self'; frame-ancestors 'none'`, plus
`Cross-Origin-Opener-Policy: same-origin` and HSTS when the request is already HTTPS.

**Regression test.** The production build was loaded in a real browser: no CSP violations in
the console, the app mounted, the stylesheet applied, and a chat round-trip still worked.

---

### SEC-06 — Dev-only dependencies carry two advisories
| | |
| --- | --- |
| Category | Supply chain |
| Severity | **Low** (developer machine only) |
| Files | `client/package.json`, `client/vite.config.js` |
| Status | **Mitigated in 0.3.1, not upgraded** |

**Evidence.**

```
$ npm --prefix client audit
esbuild <=0.24.2  moderate  GHSA-67mh-4wv8-2f99
  vite <=6.4.5 depends on vulnerable versions of esbuild
2 vulnerabilities (1 moderate, 1 critical)
$ npm --prefix client audit --omit=dev
found 0 vulnerabilities
```

**Why this is not a shipped vulnerability.** `vite` and `esbuild` are build-time tools. The
production bundle contains neither, so users are never exposed.

**Why it still matters.** The advisory is that the Vite dev server answers cross-origin reads,
so any website open in the same browser while `npm run dev:client` runs could read files the
dev server serves.

**Mitigation.** The dev server already binds `127.0.0.1`; `server.cors: false` now stops it
sending `Access-Control-Allow-Origin`, which removes the cross-origin read path.

**Not done.** No forced upgrade. `npm audit fix --force` would jump to Vite 8, a breaking
major, for a dev-only advisory. That is a decision for you, with a fresh test pass.

---

## 3. Weaknesses that are not vulnerabilities (accepted, documented)

| ID | Item | Why accepted |
| --- | --- | --- |
| ACC-01 | Access token stored in `localStorage` | Any XSS could read it. Mitigated by never rendering HTML, the new CSP, and the fact that the token is a single shared secret with no privileges beyond chatting. `sessionStorage` would not help against XSS. |
| ACC-02 | Rate limiter is in-memory per process | Correct for one process and one user. It resets on restart and does not span instances — fine until Phase 7. |
| ACC-03 | No user accounts; one shared secret | Deliberate. Accounts arrive in Phase 7; `AUTH_TOKEN` is documented as one-person scale. |
| ACC-04 | `/api/health` reveals the model mode without a token | Needed for uptime monitors. System details are already hidden when a token is set. |
| ACC-05 | Speech recognition sends audio to the browser vendor | Browser behaviour, now stated in the UI, README and PRIVACY.md. Not described as offline anywhere. |
| ACC-06 | Ollama itself is unauthenticated on `127.0.0.1:11434` | Ollama's default. Keep it loopback-bound; never publish that port. |
| ACC-07 | Prompt injection is possible in principle | Phase 1 has no tools, no filesystem, no shell and no network actions driven by model output, so injected text can only produce text. Real risk starts at Phase 6; see the guidance below. |

---

## 4. Verified controls (tested, not assumed)

| Control | Test | Result |
| --- | --- | --- |
| Invalid role rejected | `POST /api/chat {"role":"hacker"}` | 400, readable message |
| Empty `messages` | `{"messages":[]}` | 400 |
| Missing body | `{}` | 400 |
| Oversized message | 4100 chars | 400 |
| Oversized body | 100 kB | **413** |
| Malformed JSON | truncated body | 400, position only — no body echo |
| Unknown route | `GET /api/nope` | 404 JSON |
| Unsupported method | `PUT /api/chat` | 404 |
| Foreign origin | `Origin: http://evil.example` | 403 |
| Same-origin | `Origin: http://localhost:5050` | 200 with CORS header |
| Missing token | chat with `AUTH_TOKEN` set | 401 |
| Wrong token | `Bearer wrong-token` | 401 |
| Correct token | `Bearer <token>` | 200 |
| Token comparison | `crypto.timingSafeEqual`, length-checked | constant time |
| Health exposure | no token vs token | `system` block only when authorised |
| Spoofed Host | `Host: evil.example` | **421** |
| Startup guard | production + `0.0.0.0` + no token | **refuses to start** |
| XSS in a reply | `<img onerror>` / `<script>` in message | rendered as text, 0 elements, 0 dialogs |
| CSP | built app under the new header | no violations, app works |
| Conversation in logs | malformed + oversized requests | only method, path and reason logged |
| Secrets in Git history | `git log -p` scan | no credentials; only placeholder examples |
| Tracked secret files | `git ls-files` | none (`.env.example` only, placeholders) |
| Server dependency audit | `npm audit --omit=dev` | 0 vulnerabilities |
| Dangerous primitives | grep for `eval`, `new Function`, `child_process`, `innerHTML` | none |

---

## 5. Future-phase risks (not implemented here)

- **Phase 2 (memory).** Stored facts become the most sensitive data in the project. Needs
  per-field encryption at rest or at least documented plaintext, an explicit approval step,
  and deletion that really deletes.
- **Phase 3 (voice).** Any move to a server-side speech engine means audio leaves the device
  and needs consent, retention rules and a documented endpoint.
- **Phase 4 (tasks/notes).** Import/export and any calendar sync become new network egress
  and new injection surfaces (ICS, markdown).
- **Phase 5 (documents).** Uploaded files are untrusted input: enforce type and size limits,
  never execute, extract text in a sandboxed parser, treat every document as a prompt
  injection vector.
- **Phase 6 (automation).** The dangerous phase. Requires an explicit allow-list of actions,
  a confirmation step per consequential action, an append-only activity log, no shell, no
  arbitrary paths, and a kill switch.
- **Phase 7 (accounts/sync).** Real authentication, per-user isolation, transport security,
  password reset, session revocation, and a data-deletion path that covers every device.
- **Phase 8 (tool routing).** Every tool is an attack surface; keep the allow-list explicit
  and the model's ability to choose tools bounded.

---

## 6. Not tested (be honest about the gaps)

- No Docker build or container run: Docker is unavailable in the review environment.
- No hosted deployment was exercised; `render.yaml` and `TRUST_PROXY` are unverified in
  practice.
- No fuzzing, no load test, no TLS termination test.
- The 1 MB response cap was reasoned about, not exercised against a hostile endpoint.
- Browser speech was not exercised (no microphone in the review environment).
- Windows was not tested at all.
