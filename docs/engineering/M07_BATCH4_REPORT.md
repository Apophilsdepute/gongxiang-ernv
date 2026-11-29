# M07 Batch 4 Report — minimum bilingual UI, browser verification and M07 close-out (AUTH-M07-B4)

**Status (2026-11-29, Beijing time): IN PROGRESS (T0 checkpoint); NOT ACCEPTED.** This report will present Batch 4 for the separate owner decision **ACC-M07-B4**; final **ACC-M07** additionally requires the owner's W1–W10. Nothing here is an acceptance. M08+, a PR, a merge, `main`, deployment and any access to the original Windows M02 installation, database or backups stay **not authorized**.

**INDEPENDENT HUMAN REVIEW NOT PERFORMED — OPTIONAL FOR M07 CLASSROOM PROTOTYPE UNDER CR-009 — REQUIRED BEFORE REAL PUBLIC LAUNCH.**

- **Scope:** a fictional, isolated, local-only classroom prototype.
- **Authoritative design:** `docs/engineering/M07_PLAN.md` (`5474b9f`), the accepted Batch 1–3 backend contracts, and AUTH-M07-B4 (`docs/master/09_DECISION_LOG.md`).
- **Baseline:** `fbeda0b8d95e9d1e52393426a3057ae51a310fe7` (ACC-M07-B3 recorded; acceptance push CI `46285196670` passed); Batch 3 tested code `0487af33058d8f62e842e473d9411032e8c43c20`; `main` = `0d49d62` (unchanged). Baseline tests: 1929 Vitest in 90 files; 266 Playwright; Windows smoke 24/24.

## 0. Initial implementation checkpoint (T0 source inspection)

### 0.1 Findings

- **Client stack:** Preact, a hash router (`src/client/router.ts`), one API module (`api.ts`, same-origin `/api/` only, reset-epoch listener), `useLive` polling with out-of-order and final-denial gates (`live.ts`), a single typed dictionary (`i18n.ts`: `en` is typed against the `zh` keys, so a missing translation fails the typecheck), the `ActionConfirm` dialog, and screens keyed by `generation-route-param` (a reset remounts everything).
- **M06 booking screen** (`screens/Booking.tsx`): renders the party or companion projection, buttons only from `actions_allowed`, a double-submit guard (`busy` ref), no automatic retry on uncertain writes, D3 under an access token. It prefers its own write result over a poll by **booking** `version` — M07 actions change only `visit.version`, so the M07 integration must order by `(version, visit.version)`.
- **M07 projection** on every booking view: `effective_status`, `visit {state, version, phase, deadlines {arrival_opens, start, end, closeout, review}, actions_allowed}`, `money` (`none|held|released|paid_out`). Deadlines are true UTC instants; the UI formats them as Beijing time (UTC+8, no DST) from the server values and never recomputes policy.
- **Persona switching** is an operator facility (`/api/ops/switch`); the operator flag stays on the session. OPS routes require an operator session; the moderator routes require a moderator account (operator flag ignored).
- **OPS reads:** `GET /api/ops/clock`, the accountless arrival list (`POST /api/ops/arrival-consent/open`, clears the acting persona). There is **no OPS list of all bookings**; booking-specific OPS controls (clock to A/S/E/G/D, targeted sweep, desk no-show/unavailable) are therefore offered on the booking screen when an operator session is acting as a persona there (the page already holds the booking id), and on the accountless arrival list. No backend listing is added.
- **Notifications:** **no read endpoint exists.** The single authorized addition (§9) is `GET /api/me/notifications`.
- **Browser tests:** one shared throwaway server and database, serial; projects `mobile` (375 px) and `desktop` (1280 px); a test clock starting 2026-12-01 10:00 Beijing time; every test resets to the fixture baseline (which resets the demo clock); every non-local request is aborted and fails the test. Windows smoke runs `--grep @smoke --project=mobile`.

### 0.2 Design applied (within the authorization)

1. **Visit panel** (new `VisitPanel.tsx`) inside the accepted booking screen: state, localized close outcome, deadlines (illustrative demo policy label), money, and every server-advertised action with an explicit confirmation; `expectedVersion` = the displayed `visit.version`; a stale/time/state refusal shows a localized explanation and re-reads the booking — never an automatic re-submission.
2. **Structured inputs only:** dispute reason and incident category/severity are selects over the approved enums; no free text, no client `blocking`/`post_settlement`.
3. **Safety:** STOP and emergency follow the server hints (never hidden by a deadline); emergency confirmations and urgent incidents show 「演示：未联系任何紧急服务或联系人」 / "Demo: no emergency service or contact was notified".
4. **Arrival consent** is shown separately from the M06 booking consent; the recipient's own account decides; accountless recipients go through the OPS simulation channel.
5. **OPS visit desk** (new route `#/ops-visits`, `OpsVisits.tsx`): clock (+15 min / +1 h / +1 day; demo-time indicator; no backward control), global sweep with structured outcomes, and the accountless arrival channel (grant, refuse, STOP, emergency, structured incident, per-booking clock-to-boundary, targeted sweep, desk no-show/unavailable). Clock advance and sweep are separate buttons.
6. **Moderator** (new `ModVisits.tsx`, embedded in the accepted M03 desk): the urgent-first queue, binary payout/release with explicit confirmation, triage/close, the urgent demo notice from `demo_notice`, conflict and blocking indicators; only server-advertised actions.
7. **Notices** (new route `#/notices`, `Notices.tsx`, linked from 我的): localized structured notices labelled 「模拟通知 · 未发送短信/微信」 / "Simulated notice, no SMS or WeChat sent"; read-only.
8. **State isolation:** screens remount on reset (existing epoch) and on route change; the new screens use `useLive` (final denial drops data) and per-screen state only; nothing in storage or the URL; D3 handling unchanged.

### 0.3 `GET /api/me/notifications` (the only new backend capability)

- Acting account only from the session (401 `no_persona` otherwise, as `/api/me`); no query parameters accepted.
- Returns `{ items: [{ id, booking_id, type, at }], total }`, newest first (`at` desc, then `id`), at most 100.
- A notice is returned only if it is addressed to the acting account **and** that account is, **now**, the booking companion, the recipient's own account, or the currently authorized requester under the booking's **original binding** (`REL_ACTOR`) — the same eligibility the write path uses — **and** the account can currently read the booking (`bookingViewFor`). A revoked or replacement manager therefore never gains access; there is no accountless, OPS-global or moderator-global inbox.
- Read-only: SELECTs only (no demo_clock, audit or notification write).
- Code: `src/server/routes/me.ts` (route) and a new read-only helper `src/store/notifications.ts`.

### 0.4 Exact changed-file register (allowlist)

- **Modified client:** `src/client/App.tsx`, `src/client/router.ts`, `src/client/i18n.ts`, `src/client/styles.css` (only if a small layout class is needed), `src/client/screens/Booking.tsx`, `src/client/screens/bookingViews.tsx` (card status line), `src/client/screens/OPS.tsx` (link), `src/client/screens/Me.tsx` (link), `src/client/screens/Mod.tsx` (embed).
- **New client:** `src/client/visit.ts`, `src/client/screens/VisitPanel.tsx`, `src/client/screens/OpsVisits.tsx`, `src/client/screens/ModVisits.tsx`, `src/client/screens/Notices.tsx`.
- **Server (§9 only):** `src/server/routes/me.ts`, new `src/store/notifications.ts`.
- **Tests (new):** `tests/unit/visit-client.test.ts`, `tests/integration/m07-notifications.test.ts`, `tests/e2e/m07.spec.ts`, `tests/e2e/m07-support.ts`.
- **Docs:** `CLAUDE.md`, `START_HERE.md`, `docs/master/08_ROADMAP_OPEN_ITEMS.md`, `docs/master/09_DECISION_LOG.md`, `docs/engineering/02_MILESTONES_ACCEPTANCE_v1.md`, this report, new `docs/engineering/M07_WINDOWS_RUNBOOK.md`, and — required by M07_PLAN §F ("implementation report, security notes") — new `docs/engineering/M07_IMPLEMENTATION_REPORT.md` and `docs/engineering/M07_SECURITY_NOTES.md`.
- **Not changed:** settlement engine, transitions, moderator and booking authority rules, schema, migrations, fixtures, reset, package files, CI, Vitest and Playwright configuration, explicit test budgets, accepted tests.

### 0.5 API integration mapping

| UI | API |
|---|---|
| Visit panel actions | `POST /api/bookings/:id/visit/{arrive, arrival-decision, check-in, check-out, late-check-out, confirm, dispute, stop, emergency, no-show, unavailable, incidents}` |
| Booking state | `GET /api/bookings/:id` (live) |
| OPS clock | `GET/POST /api/ops/clock` |
| OPS sweep | `POST /api/ops/sweep` (`{}` or `{bookingId}`) |
| OPS arrival channel | `POST /api/ops/arrival-consent/{open, decision, stop, emergency, incidents}` |
| OPS desk | `POST /api/ops/visits/:id/{no-show, unavailable}` |
| Moderator | `GET /api/mod/queue`; `POST /api/mod/visits/:id/resolve`; `POST /api/mod/incidents/:id/{triage, close}` |
| Notices | `GET /api/me/notifications` |

### 0.6 Browser-test matrix (planned)

Mandatory: normal visit and completion; arrival refusal; dispute → moderator; no-show; late cancellation — each in zh/en (parameterized) × 375/1280 (the two existing projects) = 20 runs. Additional targeted tests (both projects): OPS accountless arrival; STOP and emergency warnings; incident filing, urgent ordering, triage, close; auto-settle after D with an explicit sweep; targeted sweep replay; revocation and re-authorization; D3 removal; persona switching and notice isolation; reset clearing M07 state; stale `expectedVersion`; moderator conflict. A compact `@smoke` selection (normal path, both languages).

## 1. Commits and parent chain
*(to be completed)*

## 2. Changed-file register
*(to be completed)*

## 3. UI and API integration
*(to be completed)*

## 4. Notifications endpoint evidence
*(to be completed)*

## 5. Bilingual and responsive evidence
*(to be completed)*

## 6. Browser-test traceability
*(to be completed)*

## 7. Review findings and dispositions
*(to be completed)*

## 8. Local and CI evidence
*(to be completed)*

## 9. Limitations
*(to be completed)*

## 10. Owner Windows verification
*(to be completed)*

## 11. Excluded scope
*(to be completed)*
