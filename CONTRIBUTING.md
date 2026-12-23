# Contributing to REVANTH ONE

Thanks for looking. This is a small, single-maintainer project, so the rules are short.

## The constraints that do not change

Every change has to keep all of these true:

1. **MIT licence**, with the existing copyright notice.
2. **Local-first.** No cloud AI API, no telemetry, no analytics, no background network
   calls beyond the Ollama endpoint the user configured.
3. **Free.** No paid service, no trial that expires.
4. **Small.** It must still run on a 4 GB Windows machine. One server dependency is the
   current budget; adding another needs a reason in the pull request.
5. **Honest.** Mock mode stays labelled. Nothing is described as working until a test proves
   it. No claim of being "secure" or "encrypted" without evidence.
6. **Safe by default.** No shell execution, no unrestricted filesystem access for the model,
   no autonomous destructive actions, no weakening of the existing middleware.

## Before you open a pull request

```bash
npm run install:all
npm run test:unit
npm run test:integration
npm run test:browser      # needs a browser, see docs/TESTING.md
npm run build
```

A pull request that fails any of those is not ready. Do not disable or skip a test to make a
build pass — fix the cause or explain why the test is wrong.

If you change behaviour, update the matching document: `docs/FEATURES.md` for behaviour,
`docs/ARCHITECTURE.md` for structure, `docs/INSTALL.md` for setup, `CHANGELOG.md` for the
user-visible change.

## Style

- Plain JavaScript, ES modules on the server, JSX + hooks on the client. No TypeScript, no
  new framework, no state-management library.
- Keep the layer boundaries: `routes/` validate and answer, `services/` do the work,
  `middleware/` decides access. Memory code never imports the model adapter directly.
- Comments explain *why*, not *what*. If a line needs a comment to be understandable, first
  try renaming things.
- CSS lives in `client/src/styles/global.css` and follows the existing token names.

## Commit messages

Short subject line in the imperative, then a body that says what changed and why. One topic
per commit.

## Security

Never open a public issue with a vulnerability. Use the private reporting route in
[SECURITY.md](SECURITY.md).

## Conduct

Be straightforward and civil. Disagree with the idea, not the person. Reports of harassment
go through the repository owner privately.
