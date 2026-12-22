# Security policy

REVANTH ONE is a local-first personal assistant. This file explains how to report a problem,
what is in scope, and what the project does and does not promise.

## Reporting a vulnerability

Please **do not open a public issue** for a security problem.

- Preferred: GitHub's private reporting —
  [Security → Report a vulnerability](https://github.com/revanthofficial21/REVANTH-ONE/security/advisories/new)
- If you cannot use that form, open a normal issue that says only "security report, please
  contact me" and nothing else — no details, no proof of concept.

Include what you can:

1. What you did, step by step.
2. What you expected and what happened.
3. Version (`api 0.3.x` in the footer, or `GET /api/health`), OS, and browser if relevant.
4. Any error text or log line — but please **do not paste real access tokens or private
   conversation content**.

You will get an acknowledgement as soon as reasonably possible. This is a personal project
maintained by one person, so please allow a few days. Fixes ship as a normal commit on
`main`, with a note in `CHANGELOG.md`; there is no private advisory list.

## Supported versions

Only the latest commit on `main` is supported. There are no long-term branches.

## Scope

**In scope**

- The Express backend: authentication bypass, injection, denial of service, information
  disclosure, misconfiguration in a deployment path.
- The React client: XSS, unsafe rendering of model output, token or data leakage.
- The model adapter: SSRF, unbounded resource use, unsafe handling of a model response.
- Deployment files: `Dockerfile`, `render.yaml`, `.github/workflows/ci.yml`.
- Dependency vulnerabilities that affect what actually ships.

**Out of scope**

- Anything that requires an already-compromised machine, browser profile or Ollama install.
- Denial of service by flooding your own local server from your own machine.
- The absence of user accounts (Phase 7), multi-user isolation, or TLS termination — the
  project documents these as not built.
- Browser speech recognition sending audio to the browser vendor. That is the browser's
  behaviour, disclosed in the UI and in [PRIVACY.md](PRIVACY.md); it is not a vulnerability.
- Reports that only say a library is missing, or that a scanner flagged a pattern, without a
  path to impact in this codebase.

## What the project promises

- No cloud AI API, no analytics, no telemetry, no background network calls beyond the
  Ollama endpoint you configure.
- No shell execution and no filesystem access from the AI path.
- Secrets stay out of the repository; `.env` is ignored and only `.env.example` is tracked.
- Every security claim in the README has a test behind it in `scripts/smoke-test.mjs` or the
  CI workflow — or is listed as untested in `docs/SECURITY-AUDIT.md`.

## What it does not promise

- That the project is secure. It is a small local application, reviewed by one person.
- That a deployment you make is safe. `AUTH_TOKEN`, `ALLOWED_ORIGINS`, TLS and network
  exposure are your responsibility; see [DEPLOY.md](docs/DEPLOY.md).
- Protection against a hostile model. Model output is treated as untrusted text and never
  executed, but a model can still produce misleading content.

## Hardening already in place

Documented with evidence in [docs/SECURITY-AUDIT.md](docs/SECURITY-AUDIT.md):

- Loopback bind by default; the server refuses to start as a production build on a public
  interface without `AUTH_TOKEN`.
- Host header allow-list (DNS rebinding), CORS allow-list, constant-time token comparison.
- Strict input validation, 64 kB body cap, two rate limits, request and header timeouts.
- Content-Security-Policy, `X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy`,
  `Permissions-Policy`, HSTS over HTTPS.
- Replies rendered as React elements, never HTML; a hostile payload is displayed as text.
- Model responses read through a 1 MB cap with a hard timeout.
- Least-privilege CI token, actions pinned to commit SHAs, dependency audit in the pipeline.
