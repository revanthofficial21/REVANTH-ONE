# Privacy

Short version: REVANTH ONE runs on your machine, talks to no cloud AI service, collects
nothing, and has no telemetry. The one exception is browser speech recognition, which sends
audio to your browser's own speech service — explained below.

## What is stored, and where

| Data | Where | Kept until |
| --- | --- | --- |
| Settings (API base, token, language, speech rate) | `localStorage` in your browser, prefix `revanth-one.` | You delete it, or clear browser data |
| Conversation | `localStorage`, last 40 messages | Same. Settings → **Delete conversation** |
| Memory entries you approve | `DATA_DIR/memory.json` (default `./data/`) | You delete them in the Memory page, or delete the file |
| Nothing else | — | — |

The backend holds no conversation state: it receives messages, answers, and forgets them.
Restart the server and the chat is gone from memory. The **only** thing written to disk is the
memory file, and only when you approve an entry.

The memory file is plain JSON with owner-only permissions on Unix — it is **not encrypted**.
Anyone with access to your user account can read it. Keep secrets out of it; the app refuses
obvious credential patterns, but that is a guard, not a guarantee.

## What leaves your machine

| Destination | When | What |
| --- | --- | --- |
| Your own Ollama instance (`OLLAMA_URL`, default `127.0.0.1:11434`) | When you send a chat message and a model is connected | Your messages, so the model can answer |
| Your browser vendor's speech service | Only while you hold the microphone button | Audio of what you say |

That is the complete list. There is no analytics, no crash reporting, no update check, no
remote configuration, and no cloud AI API. The app makes no network request you did not
trigger, except the health probe to your own backend every 15 seconds.

### The speech exception, stated plainly

`SpeechRecognition` in Chrome and Edge is **not offline**. When you press **Speak**, the
browser streams your audio to Google's speech service and returns text. This app receives
only the resulting text; it stores no audio and keeps no copy. Firefox has no recognition at
all. Typing avoids this entirely, and so does leaving the microphone alone.

If that is unacceptable for what you are saying, type it instead. This is a limitation of the
browser API, not a choice this project can switch off — a self-hosted speech engine is
planned for Phase 3.

## What is in the logs

The server logs a line for each failed request: HTTP method, path, and the reason. It does
**not** log message content, model output, or your access token. Verified by sending a
malformed and an oversized request and reading the log.

If you deploy to a host, that host's own platform logs (startup output, request metadata) are
outside this project's control.

## Your controls

- **Settings → Delete conversation** — removes the stored chat.
- **Settings → Reset settings** — restores defaults.
- **Settings → Delete all local data** — clears every `revanth-one.*` key.
- Deleting the project folder removes everything the app ever wrote on disk, because it writes
  nothing outside it.
- No account exists, so there is nothing to delete on a server.

## Model output

Replies are treated as untrusted text. They are rendered as text and code blocks built from
React elements — never as HTML, never executed. A reply containing `<script>` or an `onerror`
attribute is displayed as characters on the screen.

## Children

The app has no accounts and collects no personal data, but it is a general-purpose assistant.
It is not directed at children.

## Changes

If a future phase adds storage, sync or a hosted component, this file and
`docs/SECURITY-AUDIT.md` are updated in the same commit as the code, before release.

## Contact

Privacy questions and security reports both go through the GitHub repository: see
[SECURITY.md](SECURITY.md) for the reporting route. No email address is published here on
purpose.
