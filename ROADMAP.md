# Roadmap

The plan is deliberately small. Each version is something you could use, not a milestone in a
deck.

| Version | Theme | State |
| --- | --- | --- |
| 0.1.0 | Foundation: dashboard, chat, model adapter, voice in the browser | done |
| 0.2.0 | Deployable: one process, access token, Docker, Render, CI | done |
| 0.3.x | Bug fixes, code blocks in replies, security hardening and audit | done |
| 0.6.0 | Streaming replies, local memory with consent, 93-test suite | **current** |
| 0.7.0 | Voice reliability | next |
| 0.8.0 | Tasks, notes and reminders | planned |
| 1.0.0 | Stable core local-first assistant | planned |

`0.4.0` (tests and reliability) and `0.5.0` (streaming) were folded into `0.6.0` because they
landed in the same change set.

---

## 0.7.0 — Voice reliability

The weakest part of the app today: Chrome/Edge only, internet-dependent, no interruption, and
Telugu/Hindi quality is whatever the browser offers.

- Barge-in: stop speaking when the user starts talking.
- Wake/stop controls that survive a page change.
- A clear per-language indicator of what the browser actually supports.
- Investigate a self-hosted engine (Vosk, whisper.cpp) behind the same interface, so the
  privacy story stops depending on the browser vendor.
- Tests: a fake `SpeechRecognition` in the browser suite, so voice logic is covered without a
  microphone.

## 0.8.0 — Tasks, notes and reminders

- Tasks with due dates and priorities, notes with search, reminders that fire while the app is
  open.
- Same storage shape as memory: one local file, consent per write, delete anything.
- No background service: a reminder shows when the app is open, and the docs say so.

## 1.0.0 — Stable core

- API frozen, migration path documented, `CHANGELOG` complete.
- Memory export/import, so leaving is as easy as arriving.
- Backup instructions verified on Windows.

---

## Not planned

These are not "later" — they need a separate design and security review, and may never belong
in this project:

- Unrestricted automation or shell execution.
- Filesystem access for the model beyond an explicit allow-list.
- Multi-user accounts and cloud sync.
- Mobile apps.
- Agent orchestration with autonomous tool use.
- Any dependency on a paid API or a hosted service.

## How a version ships

1. Work on a branch.
2. All suites green locally: `npm test`, `npm run build`, `npm run smoke`.
3. Update `CHANGELOG.md`, `docs/FEATURES.md` and anything else the change touched.
4. Merge to `main`. CI runs unit, integration, smoke and browser tests on every push.
5. A version number is not bumped to mark a working day — only when the release state is real.
