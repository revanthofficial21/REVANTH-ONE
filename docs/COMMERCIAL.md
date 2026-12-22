# Commercial options

An honest look at turning REVANTH ONE into something people pay for. This is a planning
document, not a promise: nothing here is validated demand, and the prices are illustrative
ranges to reason with, not market data.

**Read this first.** The code is phase 1 of an 8-phase plan. Today it is a well-built shell:
dashboard, chat, voice, health, deploy path. It has no memory, no tasks, no documents, no
accounts, and its intelligence is a 0.5B model or a rule-based mock. People do not pay for
shells. What follows is what would have to become true, and in what order.

---

## 1. What is actually sellable today

| Asset | Sellable now? | Why |
| --- | --- | --- |
| The app itself | No | No memory, no productivity features, mock replies without a model |
| The architecture and codebase | Not directly | MIT licence means anyone can use it free |
| Setup and support service | **Yes, small scale** | A person or small firm will pay to have this running, branded and maintained |
| A tuned vertical assistant | **Yes, after phase 4–5** | Value comes from the workflow, not the chat box |
| A desktop "pro" build | After phase 2–3 | Needs memory, streaming, a real model story |

The only revenue available this month is services: installation, branding, and a support
retainer. Everything else needs features first.

---

## 2. Five packaging options

### A. Desktop app — "REVANTH ONE Pro"

A packaged Windows/macOS/Linux application (Tauri keeps the binary around 10 MB and reuses
the existing React frontend), bundling the backend, a first-run model download and a tray
icon. Sold as a one-time licence key.

- **Needs:** phases 2–3 (memory, streaming, interruption), a model download manager, an
  installer, code-signing certificates, a licence check that works offline.
- **Price shape:** one-time ₹499–₹1,499 per licence, or ₹999/year with updates.
- **Why it can work:** "your assistant, your machine, no subscription to a cloud AI" is a
  real preference, especially for people who handle client data.
- **Hard part:** model quality. Shipping a 0.5B model invites refund requests. The honest
  pitch is "bring your own model, or use the bundled small one".

### B. Self-hosted team server

The same server, plus accounts, roles, audit logs and an admin page, sold per seat to small
firms (5–50 people) who want an internal assistant that never calls OpenAI.

- **Needs:** phase 7 auth and multi-user, per-user memory isolation, an admin console,
  upgrade path, backup instructions, a Docker compose file.
- **Price shape:** ₹15,000–₹60,000/year for up to 10 seats, plus setup.
- **Why it can work:** privacy-driven buyers (clinics, CA firms, law offices, schools) are
  the least served by cloud assistants.
- **Hard part:** support load. Self-hosted means their infrastructure becomes your problem.

### C. Vertical assistants

Same core, different shell: a recruiter assistant (CVs, screening notes), a study coach
(notes, spaced revision), a clinic front desk (appointment drafts, reminders), a freelance
developer assistant (repos, docs). The differentiator is the tool set and the prompt library,
not the chat UI.

- **Needs:** phase 4–5 (tasks, notes, documents) plus per-vertical tools and a curated
  prompt pack; a demo dataset for each.
- **Price shape:** ₹2,000–₹8,000 per month per business, or a one-time build fee.
- **Why it can work:** buyers pay for a solved workflow, not for a model.
- **Hard part:** each vertical is a separate product with separate sales. Pick one.

### D. Skill and tool packs

Sell the modules separately: a documents pack (summarise, extract, Q&A over PDFs), a coding
pack (explain, debug, review), an automation pack (approved app launching, file operations
with confirmation). Each is a plugin against a stable tool interface.

- **Needs:** phase 6 plugin system, a manifest format, permission prompts, a signing story
  so users trust a third-party pack.
- **Price shape:** ₹299–₹999 per pack, or bundled into Pro.
- **Why it can work:** low price, low support, natural upsell.
- **Hard part:** a marketplace with no users is a dead marketplace. Sell packs to your own
  Pro customers first.

### E. Service business (available now)

Installation, branding, model tuning, and a monthly retainer to keep it running.

- **Needs:** nothing beyond what exists, plus a checklist and a contract.
- **Price shape:** ₹5,000–₹15,000 setup; ₹1,500–₹4,000/month support.
- **Why it works now:** the deploy path, smoke test and docs already exist, which is exactly
  what a non-technical buyer lacks.
- **Hard part:** it does not scale, and it is a job, not a product.

---

## 3. The licence question, which you must decide before selling anything

The repo is **MIT** today. That permits anyone to use, modify and sell your code, including
as a competing product. It also cannot be undone for versions already published.

| Option | What it means | Trade-off |
| --- | --- | --- |
| Stay MIT, sell services and hosting | Keep the open repo; charge for setup, support, hosted instances | Simplest, honest; you cannot stop a competitor from reselling |
| MIT core + paid Pro build | Open phase 1 core; the desktop packaging, licence check and packs stay closed | Common and defensible; needs a clean split between the two |
| AGPL-3.0 + commercial licence | Anyone using it as a network service must publish their changes, or buy a commercial licence | Protects against hosted clones; scares some companies away |
| Source-available (e.g. BUSL) | Code is visible but commercial use needs a licence, converting to open later | Protects revenue; not "open source" by OSI definition |

My suggestion: keep this repo MIT as your portfolio piece and build the paid layer
(desktop packaging, vertical tools, licence keys) in a separate private repo that depends on
it. You keep the goodwill and the GitHub traffic, and you still have something to sell.

---

## 4. What has to be true before charging money

In order, because each depends on the previous one:

1. **A real model story.** Memory (phase 2) and streaming (phase 3), plus a documented way to
   run a 3B–7B model on the buyer's hardware or their own API key.
2. **One workflow worth paying for.** Pick a single vertical and finish it end to end. A
   recruiter who screens ten CVs in five minutes will pay; nobody pays for "chat".
3. **Accounts and isolation.** Multi-user before multi-customer. Phase 7 is not optional for
   option B.
4. **A support surface.** Error messages a non-technical user can act on, a log export, a
   reset button, and a documented backup path.
5. **Trust artefacts.** A privacy page that matches the code, a clear statement that data
   stays local, and a signed installer if you ship a desktop build.
6. **A payment and licence mechanism.** Razorpay or Lemon Squeezy for India-friendly
   checkout; offline-verifiable licence keys for a desktop app.

---

## 5. India-specific practicalities

Not legal advice — confirm with a chartered accountant and, for licensing or trademark
questions, a lawyer.

- **GST:** software and SaaS are taxable services; registration is required past the turnover
  threshold. Keep invoices and a clean record of foreign receipts if you sell abroad.
- **Trademark:** "REVANTH ONE" should be searched in the relevant classes (9 for software,
  42 for SaaS) before you print it on an invoice. Your own name in a mark is not automatic
  protection.
- **Data protection:** the DPDP Act 2023 applies once you hold other people's personal data.
  A local-first design is a strong selling point here — write the privacy page to say
  precisely what leaves the device (today: nothing, except speech audio to the browser
  vendor when voice input is used).
- **Model licences:** check the licence of the exact model you bundle. Qwen2.5 sizes do not
  all carry the same terms. Bundling a model commercially is a separate grant from using it
  locally.
- **Speech:** browser speech recognition is a vendor service with its own terms. For a
  commercial product, plan for a self-hosted speech engine rather than depending on it.

---

## 6. A realistic sequence

| Stage | Work | Revenue |
| --- | --- | --- |
| Now | Finish phases 2–3; run it on your own PC daily | none |
| +1 month | One vertical, end to end, with a demo dataset | first paid setup jobs |
| +2–3 months | Desktop Pro build, licence keys, landing page | first licences |
| +4–6 months | Team server with accounts; two or three pilot customers | retainers, annual licences |
| Later | Skill packs, hosted tier, support plans | recurring |

Two things to be honest about: most attempts at this earn nothing, and the features that make
it sellable (memory, accounts, documents) are the phases you have not written yet. The
fastest real money is option E, and it funds the rest.

---

## 7. What I would do first

1. Finish phase 2 (memory) and use the app yourself for two weeks. Real usage tells you which
   vertical is worth building.
2. Add a `docs/PRIVACY.md` that matches the code exactly — it is the core of every pitch.
3. Build one vertical demo, with sample data, and show it to three people in that trade before
   writing more code.
4. Only then decide the licence split and the price.

Say which option interests you and I can draft the concrete plan — feature list, work
breakdown, and what the first sellable version would contain.
