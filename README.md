# gongxiang-ernv — 共享儿女 classroom demo

A mobile-first browser demo of the 共享儿女 companionship platform for a marketing course.
**All people and data are fictional. Local use only. No real payments, verification, notifications or visits.**

- Start here: `START_HERE.md` and `CLAUDE.md`
- Product decisions: `docs/master/` (PR-001..PR-049)
- Status: M01 (demo foundation) implementation complete and merged. The physical projector check is still pending. M02 is not authorized. Report: `docs/engineering/M01_IMPLEMENTATION_REPORT.md`

## Run it (Windows, macOS or Linux)

Full Windows steps: `docs/engineering/M01_RUNBOOK_WINDOWS.md`.

```bash
npm ci
```

Copy `.env.example` to `.env.local`, then set `OPERATOR_PASSCODE` (12+ characters).

```bash
npm run build
```

```bash
npm start
```

Open http://127.0.0.1:8787 (English: click **English**, or open http://127.0.0.1:8787/?lang=en).

## Test it

```bash
npm test
```

```bash
npm run test:e2e
```

Stack: TypeScript, Hono, Preact, Vite, built-in `node:sqlite` (Node 24), Vitest, Playwright.

## Copyright

青助助 (formerly 共享儿女). All rights reserved; the source is visible for reference only. See [`NOTICE.md`](NOTICE.md) and [`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md). The artist retains copyright in the artwork. This is a fictional, local-only classroom prototype; visibility does not authorize deployment or real-world operation.
