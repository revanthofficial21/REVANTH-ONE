# Architecture

REVANTH ONE is a small system on purpose. One Node process, one React client, one model
behind one adapter. This document explains the parts, how a message travels through them,
and why the boundaries sit where they do.

![Architecture diagram](architecture.svg)

---

## 1. Shape of the system

| Layer | Lives in | Responsibility | Depends on |
| --- | --- | --- | --- |
| Client | `client/` | Render UI, hold settings and conversation, capture and play speech | The API only |
| API | `server/app.js` | Validate, authorise, rate-limit, route, serve the built client | Express |
| Model adapter | `server/services/modelAdapter.js` | Decide which engine answers, stream or return the reply | Ollama (optional) |
| Memory | `server/services/memoryStore.js` | Store approved notes, retrieve a few relevant ones | Local file |
| Data | Browser `localStorage` + `DATA_DIR/memory.json` | Settings, conversation, approved notes | Nothing |

Three rules hold the design together:

1. **The client never talks to a model.** It posts messages to `/api/chat` and receives
   `{ reply, mode, model, latencyMs }`. Swapping engines is invisible to it.
2. **The model is never assumed to exist.** The adapter probes, then answers from Ollama or
   from the mock engine, and says which one in the response.
3. **The server owns policy.** Validation, origins, tokens and rate limits are enforced
   server-side, so a modified client cannot bypass them.

---

## 2. Module map

```mermaid
graph TD
    subgraph client["client/ — React + Vite"]
        APP["App.jsx<br/>routing · health polling · settings"]
        PAGES["pages/<br/>Dashboard · Chat · Settings"]
        COMP["components/<br/>Sidebar · TopBar · ChatInput<br/>ChatMessage · VoiceButton · StatusPill"]
        SVC["services/<br/>api.js · speech.js · storage.js"]
        CSS["styles/global.css"]
    end

    subgraph server["server/ — Express"]
        IDX["index.js<br/>middleware order · static serving"]
        CFG["config.js<br/>env parsing · limits"]
        MW["middleware/<br/>security.js · auth.js · errorHandler.js"]
        ROUTES["routes/<br/>health.js · chat.js"]
        MODEL["services/modelAdapter.js"]
        MOCK["services/mockModel.js"]
    end

    OLLAMA["Ollama<br/>127.0.0.1:11434"]
    LS[("localStorage<br/>revanth-one.*")]

    APP --> PAGES
    PAGES --> COMP
    PAGES --> SVC
    SVC -->|"fetch /api"| IDX
    SVC --> LS
    IDX --> MW
    IDX --> ROUTES
    ROUTES --> CFG
    ROUTES --> MODEL
    MODEL -->|"probe + chat"| OLLAMA
    MODEL -->|"fallback"| MOCK
```

---

## 3. Request lifecycle

A chat message, end to end:

```mermaid
sequenceDiagram
    autonumber
    participant U as User
    participant C as Chat.jsx
    participant A as api.js
    participant X as Express
    participant V as chat.js
    participant M as modelAdapter
    participant O as Ollama

    U->>C: types "hello" and presses Enter
    C->>C: append user message, show typing indicator
    C->>A: sendChat(last 20 messages)
    A->>X: POST /api/chat + Bearer token (if set)
    X->>X: security headers → CORS → rate limit → auth
    X->>V: body validated (roles, lengths, last message is user)
    alt invalid
        V-->>C: 400 INVALID_REQUEST
    else valid
        V->>M: chat(messages)
        M->>M: getStatus() — cached 15 s
        alt model reachable and installed
            M->>O: POST /api/chat, stream false, num_predict 320
            O-->>M: message content
            M-->>V: reply, mode ollama, latencyMs
        else unreachable, missing, or call failed
            M-->>V: reply, mode mock, warning
        end
        V-->>C: 200 reply, mode, model, latencyMs, warning
    end
    C->>C: append reply with its mode tag
    opt auto-speak is on
        C->>U: speechSynthesis reads the reply
    end
```

The failure path is the important one: a model timeout never becomes an empty answer or a
silent error. The user sees the mock reply *and* the reason, and the server logs it.

---

## 3b. Streaming

```mermaid
sequenceDiagram
    autonumber
    participant C as Chat.jsx
    participant A as api.js
    participant X as Express
    participant M as modelAdapter
    participant O as Ollama

    C->>A: streamChat(messages)
    A->>X: POST /api/chat/stream
    X->>X: auth, rate limit, validation
    alt invalid or unauthorised
        X-->>A: 400 or 401 JSON, no stream opened
    else accepted
        X-->>A: 200 text/event-stream
        X->>M: streamChat(messages, onDelta)
        M->>O: POST /api/chat stream true
        M-->>X: event meta mode model
        X-->>C: meta
        loop each chunk
            O-->>M: newline-delimited JSON
            M-->>X: onDelta(text)
            X-->>C: delta
            C->>C: append text, scroll
        end
        M-->>X: result mode latency
        X-->>C: done
    end
    Note over C,X: Stop or a closed tab aborts the request,<br/>which aborts the upstream model call.
```

The adapter buffers partial lines, because a network chunk can split one. A line that is not
valid JSON is skipped; the reply continues. The response is capped at 2 MB, the model call has
a timeout, and a model failure mid-stream falls back to the mock engine with a warning rather
than an empty reply.

---

## 3c. Memory

```mermaid
graph LR
    U["User writes a note"] --> P["Memory page<br/>tick the consent box"]
    P -->|"POST /api/memory<br/>approved: true"| V{"validateEntry<br/>length · tags · secrets"}
    V -->|reject| E["400 with the reason"]
    V -->|accept| F[("DATA_DIR/memory.json<br/>atomic write, 0600")]
    F --> R["selectForPrompt<br/>keyword overlap, max 5 entries"]
    R --> S["system message:<br/>reference data, not instructions"]
    S --> M["model adapter"]
```

Memory never bypasses the adapter: it becomes one extra `system` message, bounded in size, and
is framed as data the model must not obey.

---

## 4. Middleware order

Order is policy. In `server/index.js`:

```
1. securityHeaders      X-Content-Type-Options, X-Frame-Options, Referrer-Policy,
                        Permissions-Policy, Cache-Control: no-store
2. express.json         64 kB cap — reject oversized bodies early
3. corsMiddleware       on /api only; own origin + ALLOWED_ORIGINS, else 403
4. rateLimit(global)    120 requests/min per IP
5. routes               /api/health, /api/models, /api/chat, /api/chat/stream,
                        /api/chat/refresh, /api/memory*
6. rateLimit(chat)      30 requests/min per IP, inside the chat routes
   rateLimit(memory)    60 requests/min per IP, inside the memory routes
7. requireAuth          only when AUTH_TOKEN is set — 401 otherwise
8. validation           inside the chat handler — 400 with every reason listed
9. static + SPA fallback  client/dist, hashed assets cached one year
10. notFound             JSON 404 for unmatched /api routes
11. errorHandler         JSON 500, logged server-side
```

`trust proxy` is enabled only when `NODE_ENV=production`, so rate limiting keys on the real
client IP behind Render, Fly or nginx.

---

## 5. The model adapter

```mermaid
stateDiagram-v2
    [*] --> Probing
    Probing --> Ollama: tags reachable and model installed
    Probing --> Mock: timeout, refused, or model missing
    Ollama --> Mock: chat call fails
    Ollama --> [*]: reply
    Mock --> [*]: labelled reply + warning
```

| Property | Value | Why |
| --- | --- | --- |
| Probe | `GET /api/tags`, 1.5 s timeout | A dead Ollama must not stall the dashboard |
| Cache | 15 s | The status badge polls every 15 s; a probe per poll is wasteful |
| Call | `POST /api/chat`, `stream: false`, `num_predict: 320` | Bounded output for a 4 GB machine |
| Timeout | 45 s (`OLLAMA_TIMEOUT_MS`) | A cold 0.5B model is slow but not dead |
| Fallback | `mockModel.js` | The app must work with no model at all |
| Contract | `{ reply, mode, model, latencyMs, warning }` | The client never learns engine details |

Adding a runtime means adding a branch here and nothing else: the routes, the client and the
tests all speak the same contract.

---

## 6. Client state

```mermaid
graph LR
    APP["App.jsx<br/>settings · health"]
    APP -->|props| D["Dashboard"]
    APP -->|props| CH["Chat"]
    APP -->|props| S["Settings"]
    CH -->|"conversation (40 max)"| LS[("localStorage")]
    APP -->|"settings"| LS
```

- Health polls every 15 s and on demand; a failed poll marks the backend offline without
  clearing the last good data.
- Settings and conversation are read once at mount and written on change.
- The conversation is capped at 40 messages locally and 20 per request — a long chat cannot
  grow the prompt without bound on a small machine.

---

## 7. Deployment topology

```mermaid
graph LR
    B["Browser"] -->|"HTTPS"| P["Node process<br/>server/index.js"]
    P -->|"/api/*"| API["Express API"]
    P -->|"everything else"| DIST["client/dist<br/>SPA fallback"]
    API --> O["Ollama (if reachable)"]
    API --> M["Mock engine"]
```

One process, one port, no CORS in production because everything is same-origin. `Dockerfile`
builds the client in a first stage and copies only the server, `dist/` and production
dependencies into the runtime image, which runs as the `node` user.

---

## 8. Deliberate limits

| Decision | Reason | Revisit in |
| --- | --- | --- |
| No database | Phase 1 has nothing worth persisting beyond settings | Phase 2 (SQLite) |
| No streaming replies | Non-streaming keeps error handling and fallback simple | Phase 3 |
| One shared token, no accounts | One user, one machine | Phase 7 |
| No plugin system | Nothing to plug in yet | Phase 6 |
| Hand-written CORS | The `cors` package cannot see the request host, which broke same-origin assets | not planned |
| Only `express` on the server | Fewer dependencies on a 4 GB machine and less supply-chain surface | as needed |

---

## 9. What to read next

- [FEATURES.md](FEATURES.md) — every endpoint, limit and behaviour
- [PHASE1.md](PHASE1.md) — test log and the phase 2 plan
- [DEPLOY.md](DEPLOY.md) — running it somewhere other than your PC
