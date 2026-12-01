# M07 Batch 4 Report — minimum bilingual UI, browser verification and M07 close-out (AUTH-M07-B4)

**Status (2026-12-01, Beijing time): FORMALLY ACCEPTED (ACC-M07-B4; conditional owner acceptance, §12). M07 AS A WHOLE NOT ACCEPTED.** Tested code **`8c867acfb7a8452d0885908a796d7a13f83b74da`** (after AUTH-M07-B4-FIX-1, AUTH-M07-B4-FIX-2 and AUTH-M07-B4-CI-1, §8); documentation close-out `cb65896d9035054c1dd572d4588fa3e027de4e30`. The text below was written when Batch 4 was presented for the owner decision **ACC-M07-B4**; final **ACC-M07** additionally requires the owner's W1–W10. Nothing here is an acceptance. M08+, a PR, a merge, `main`, deployment and any access to the original Windows M02 installation, database or backups stay **not authorized**.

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
Linear chain on `claude/upbeat-allen-6d3vq4` from `fbeda0b` (oldest first):

| # | Commit | Checkpoint | Content |
|---|---|---|---|
| 1 | `2912380` | T0 | AUTH-M07-B4 and CI-EVID-ACC-M07-B3 records; status lines; this report's T0 checkpoint |
| 2 | `e4b954b` | T1 | `GET /api/me/notifications` (read-only) and its tests |
| 3 | `5ff9b64` | T1–T2 | The UI: visit sheet, notices, OPS visit desk and operator tools, moderator queue, routes, links, dictionary (one commit: these share the router, App, dictionary and booking screen). It also contains the stacked clock-target buttons that `fcf72c0`'s message mentions |
| 4 | `fcf72c0` | T3 | The bilingual 375/1280 browser matrix and targeted scenarios |
| 5 | `4404504` | T4 | Review dispositions and the explicit arrival-simulation button (push CI `46292331992` failed: §8.1) |
| 6 | `47fbd0d` | FIX-1 | AUTH-M07-B4-FIX-1: M03 moderator case rows (CSS) and the font-stress regression test (push CI `46297201252` failed: §8.2) |
| 7 | `8c867ac` | FIX-2 | AUTH-M07-B4-FIX-2: M07 moderator queue actions (CSS) and the strengthened stress test — **tested code** (`8c867acfb7a8452d0885908a796d7a13f83b74da`) |

`2912380…4404504` were pushed once (no intermediate push); `47fbd0d` and `8c867ac` were each pushed once. The single docs-only close-out commit (this report, the runbook, the implementation report and security notes, governance) follows; it is **not** the tested code. Total `fbeda0b..8c867ac`: 26 files, +2,624 / −7.

## 2. Changed-file register
All inside the T0 allowlist (§0.4), verified with `git diff --name-only fbeda0b`:

| File | +/− | Purpose |
|---|---|---|
| `src/store/notifications.ts` (new) | +42 | Read-only notices helper (§4) |
| `src/server/routes/me.ts` | +12/−1 | `GET /api/me/notifications` |
| `src/client/visit.ts` (new) | +195 | M07 types, routes, ordering, labels, Beijing time, refusal codes, `dynKey` fallback |
| `src/client/screens/VisitPanel.tsx` (new) | +233 | Visit sheet |
| `src/client/screens/OpsVisits.tsx` (new) | +358 | OPS visit desk, clock, sweep, arrival channel, per-booking operator tools |
| `src/client/screens/ModVisits.tsx` (new) | +147 | Moderator visit queue |
| `src/client/screens/Notices.tsx` (new) | +47 | Simulated notices |
| `src/client/screens/Booking.tsx` | +12/−4 | `(version, visit.version)` ordering; embeds the visit sheet and operator tools |
| `src/client/screens/{bookingViews,OPS,Me,Mod}.tsx` | +18 | Card status line; links; moderator embed |
| `src/client/{App.tsx,router.ts,styles.css}` | +40/−2 | Two routes; one CSS class; the FIX-1 and FIX-2 rule blocks (§8.2, §8.3) |
| `src/client/i18n.ts` | +392 | 195 zh/en entries |
| Tests (new) | +927 | `tests/unit/visit-client.test.ts`, `tests/integration/m07-notifications.test.ts`, `tests/e2e/m07.spec.ts` (incl. the FIX-1/FIX-2 stress test), `tests/e2e/m07-support.ts` |

**Not changed:** settlement engine, transitions, moderator and booking authority rules, schema, migrations, fixtures, reset, `package*.json`, CI workflow, `vitest.config.ts`, `playwright.config.ts`, explicit test budgets and every accepted test.

## 3. UI and API integration
- **Visit sheet** (`VisitPanel`, in `#/booking/<id>`): status from `effective_status` and `visit.state` (scheduled, arrived, arrival confirmed, in progress, awaiting review, disputed, needs review, every closed outcome); money (`none/held/released/paid_out`); deadlines A/S/E/G/D in Beijing time from the server, labelled illustrative; separate arrival-consent explanation; "check-out is not settlement" note. Every action in `visit.actions_allowed` is offered with a confirmation. The dialog keeps the **visit version displayed when it was opened** and sends it; if the server stops offering the action the dialog closes. Refusals are explained (`visit.err.*`) and the booking is re-read; nothing is re-sent. Dispute reasons and incident category/severity are selects over the approved enums. The emergency confirmation and urgent incidents show the approved warning. The release note appears only where a release follows.
- **Operator tools** on a booking (operator session acting as a persona): clock to A/S/E/G/D, targeted sweep (AT-27), desk no-show/unavailable.
- **OPS visit desk** (`#/ops-visits`): demo-time indicator; +15 min / +1 h / +1 day; a separate sweep with structured outcomes; the accountless arrival simulation (opened only by an explicit button, which clears the persona on the server).
- **Moderator queue** (in `#/mod`, above the accepted M03 cases): urgent incidents first, incident status, blocking / post-settlement flags, reporter role, settlement; review visits with structured reasons, money and blocking counts; conflict indication; binary payout/release and triage/close with explicit confirmation; the urgent demo notice from `demo_notice`. Never requests a booking view or D3.
- **Notices** (`#/notices`, from 我的): own notices, labelled 「模拟通知 · 未发送短信/微信」 / "Simulated notice, no SMS or WeChat sent"; linked to the booking; read-only.
- API mapping: §0.5 (unchanged).

## 4. Notifications endpoint evidence
`tests/integration/m07-notifications.test.ts` (5 tests): exact own notices per party with fields `id, booking_id, type, at`, newest first; 401 for no session and OPS-only sessions; 400 for any query; empty inbox for the moderator and an uninvolved account; persona switching on one client; after revocation the manager's notices for the booking disappear and a generation-B re-authorization does not bring them back, while the companion keeps its own; every call wrapped in a read-only snapshot (`noWrite`, demo_clock included). The adversarial review added about 35 probes (path/method variants, restricted accounts, 150 planted rows → exactly 100 returned, deterministic order). Review fix: even a bare `?` is refused.

## 5. Bilingual and responsive evidence
- **Bilingual:** 195 new dictionary entries in both languages; `en` is typed against `zh`, so a missing entry fails the typecheck. A unit test checks that every server status, close reason, review reason, notice type, dispute reason, incident category and visit action has text in both languages, and that the two approved warnings are exact. Unknown future server values fall back instead of breaking a screen (`dynKey`).
- **Responsive:** every M07 browser test runs in both projects (375 × 812 and 1280 × 800); explicit no-horizontal-overflow checks on the booking, moderator and OPS desk screens. One layout fix during development: the five clock-target buttons are stacked at 375 px. Two CI-found layout defects on the moderator desk were corrected under FIX-1 and FIX-2 (§8.2–8.3); the moderator desk is additionally verified under test-only font stress ×1, 1.08, 1.16 and 1.25 in both languages at both widths.
- **Screenshots** (both languages × both widths), produced by the tests in `test-results/screens/{mobile,desktop}/{zh-CN,en}-m07-*.png` and uploaded by CI as the `e2e-screens` artifact: awaiting review, completed, refused, moderator queue, no-show, late cancel, incidents, auto-settled, and the moderator desk under ×1.25 font stress (`m07-09-mod-desk-wide-fonts`).

## 6. Browser-test traceability
`tests/e2e/m07.spec.ts` — 23 tests × 2 projects = **46 runs** (21 Batch 4 tests plus the FIX-1/FIX-2 stress test in two languages):

| Scenario | zh 375 | zh 1280 | en 375 | en 1280 |
|---|---|---|---|---|
| Normal visit and completion (`@smoke`) | ✓ | ✓ | ✓ | ✓ |
| Arrival refusal | ✓ | ✓ | ✓ | ✓ |
| Dispute → moderator | ✓ | ✓ | ✓ | ✓ |
| No-show | ✓ | ✓ | ✓ | ✓ |
| Late cancellation | ✓ | ✓ | ✓ | ✓ |

Targeted (one language each, both widths): OPS accountless arrival (persona kept until the simulation is opened, then cleared; no names); STOP and emergency (exact warning, structured urgent incident with no text inputs, STOP → needs review, urgent-first triage and close); auto-settle only after D **and** an explicit sweep, then a no-op targeted replay; revocation in the window and re-authorization (readable, no M07 action buttons); D3 removal (the open sheet and its private text disappear); notices and persona switching; reset clearing M07 state (and the demo clock); stale `expectedVersion` (one POST, explained, the refusal's own re-read shows the new state); moderator blocking incident (release only until triage); an open dialog closes when its action is withdrawn (no POST); STOP after check-in does not promise a release; the moderator desk under font stress (FIX-1/FIX-2, zh and en: no horizontal overflow, no element outside its card, the M03 badge whole and View usable, payout/release inside the card, unclipped, ≥ 48 px and each opening its confirmation, which cancels without a request). Every behaviour is driven through the UI; preconditions use the accepted APIs. Moderator conflict-of-interest visibility is not browser-tested (the fixture has no conflicted moderator and grants cannot be created through the app); it is covered by the Batch 3 HTTP and store tests.

**Smoke:** the normal path in both languages; Windows smoke 24 → **26**.

## 7. Review findings and dispositions
Both reviewers were **AI agents launched by this session** (CR-009 independence caveat). **No independent human review was performed.**

**Fresh code review** (no Critical/High; 1940/1940 Vitest and 38/38 M07 browser tests in its copy):

| # | Severity | Finding | Disposition |
|---|---|---|---|
| 1 | Medium | A confirmation dialog sent the version current at confirm time, not the displayed one | **Fixed** (`4404504`): version stored at open; dialog closes when the action is withdrawn; browser test |
| 2 | Medium | The STOP dialog always promised a release | **Fixed**: release note only before check-in; neutral review note otherwise; browser test |
| 3 | Low | A late moderator poll could overwrite the post-action re-read | **Fixed**: one predating answer is skipped |
| 4 | Low | OPS desk buttons are not driven by a server hint | **Documented** (§9 L-B4-1): the operator desk acts on any eligible booking; the server re-checks every record |
| 5 | Low | The arrival list could stay on "loading" forever | **Fixed**: load error shown |
| 6 | Low | `recipient_not_eligible` had no message | **Fixed** |
| 7 | Low | The stale test did not prove the post-refusal re-read | **Fixed**: the freeze lifts when the POST is sent; the re-read must show the new state within 2.5 s (before the 3 s poll) |
| 8 | Info | An unknown server enum would break a screen | **Fixed**: `dynKey` fallback with a unit test |
| 9 | Info | A visit action in flight does not lock the M06 buttons | **No change**: the modal dialog covers them during the request |

**Adversarial security review** (no Critical/High/Medium; about 150 executable HTTP, Vitest and browser probe checks, all blocked as expected — notifications ~35, hidden actions ~40, request bodies ~30, D3 network watch, OPS arrival channel, double submission, isolation and storage, clock vs security timers, outbound network):

| # | Severity | Finding | Disposition |
|---|---|---|---|
| 1 | Low | As code review 1 (version at open) | **Fixed** |
| 2 | Info | A bare `?` passed the query check (nothing read) | **Fixed** |
| 3 | Info | A cross-tab persona switch can show the previous persona's data for at most one poll | **Documented** (L-B4-2; the accepted M03–M06 pattern) |

The arrival simulation's explicit open button was added after the reviews (both reviewed `fcf72c0`); it only removes an automatic call. The reviewers noted, as by design: A1 (a generation-B manager can read the booking) and the `file_incident` exception.

**Targeted reviews of the two CSS corrections** (AI agents launched by this session; same CR-009 caveat): FIX-1 — two Lows (the badge/View column could squeeze View at 2×; the test was too weak), both fixed before `47fbd0d` (§8.2). FIX-2 — no Critical/High/Medium; Low-1 and Low-2 fixed before `8c867ac`; Info items recorded (§8.3).

## 8. Local and CI evidence

Historical runs are kept as they occurred; none was deleted, re-labelled or retried outside the authorizations named here. The Windows CI unit step keeps the approved 30 s default (`--testTimeout=30000`); no workflow, runner, timeout, schema, backend, dependency or accepted-test change was made at any point.

### 8.1 Push CI `46292331992` on `4404504` — FAILED (historical)
Attempt 1. Windows unit passed. Linux: typecheck, Vitest 1941/1941, build and audit passed; **Playwright 307/308**. The only failure was the English 375 px dispute → moderator test (`tests/e2e/m07.spec.ts:103`, `expectNoOverflow`): page width **420 px > 375**. Read-only diagnosis (no change, STOP and report): the overflow came from the **accepted M03 open-case row** — the non-wrapping badge 「Service not offered · reject only」 next to the View column — under the CI runner's font metrics; locally the same row reached 398 px at ×1.08 and 423 px at ×1.16 test-only font stress.

### 8.2 AUTH-M07-B4-FIX-1 → `47fbd0d`; push CI `46297201252` — FAILED (historical)
- **Correction (`src/client/styles.css`, CSS only):** scoped to the M03 sections `mod-open` and `mod-recent`: the text column may shrink (`min-width: 0`, long words may break), the badge/View column may shrink to at most 55 % but never below its longest word or 「View ›」, and the badge wraps between words. Nothing hidden, clipped or resized; the production CSP is unchanged.
- **Regression test (`tests/e2e/m07.spec.ts`):** zh/en × 375/1280; test-only font stress ×1, 1.08, 1.16, 1.25 through the DOM style API; no page overflow; the full badge wording, unclipped; row/card/View geometry; View still opens the case. Without the CSS, 3 of the 4 variants failed locally. Fresh targeted review (AI agent): two Lows, both fixed before the commit.
- **CI `46297201252`, attempt 1:** Windows unit passed; Linux typecheck, Vitest 1941/1941, build and audit passed; **Playwright 311/312**. **The original failure was resolved**: the English 375 px dispute → moderator test (§8.1) passed on CI. The one failure was the new stress test, English 375 px (`m07.spec.ts:439`): page width **393 px > 375**; the failing scale was not reported, and locally the test had passed at every scale. STOP and report; no retry.

### 8.3 AUTH-M07-B4-FIX-2 → `8c867ac` (tested code)
- **Diagnosis before change** (temporary local probes, deleted before the commit): the complete moderator page (M03 open and recent cases, the M07 issue-report queue, the M07 visits-to-resolve queue, every button row, card, badge and heading) in zh/en × 375/1280 at ×1, 1.08, 1.16, 1.25 and — as a diagnostic only, not a new threshold — ×1.35 and ×1.5, with the default font and with a wider font (DejaVu Sans) forced, with and without an urgent incident. Every element was checked against its enclosing card and the viewport.
- **Finding (the only offender):** the M07 visits-to-resolve card's `.btn-row` does not wrap, and `.btn` is `width: 100%`, so 「Decide: pay out to the companion」 and 「Decide: release to the requester」 were each squeezed to half the card (131.5 px of 309 px at 375 px; 159 px of 364 px in the narrow desk column at 1280 px; 5 text lines each at ×1). A button cannot shrink below its longest bold word plus padding, so under wider metrics the **release button left its card** (English 375 px: from ×1.08 with DejaVu Sans; L216 R357 against a card ending at 342) **and then the page** — **exactly 393 px at ×1.25 with DejaVu Sans**, the width CI reported. At English 1280 px the release button left its card only at the diagnostic scales beyond ×1.25 (no page overflow); every 1280 px variant passed at ×1–1.25 even without the fix. Chinese labels never overflowed; with a blocking incident only release is offered and nothing overflowed. No M03 element left its card. The previously suggested settlement-button explanation is therefore **confirmed locally**; that the CI runner's fonts are the trigger is **plausible but not proven** (only the reproduced width matches).
- **Correction (`src/client/styles.css`, CSS only, +9 lines):** scoped to `modv-visits` and `modv-incidents`: `.btn-row { flex-wrap: wrap }` and `.btn-row > .btn { flex: 1 1 auto; width: auto; max-width: 100% }`. Each button starts from its full label width; when both do not fit they stack at full card width in the same order; when they fit they stay side by side. Labels wrap only between words. Nothing hidden, clipped, truncated, re-ordered or resized; no label shortened; the FIX-1 rules are unchanged.
- **Test changes (only the unaccepted `tests/e2e/m07.spec.ts`, additive):**
  - **Deterministic font stress:** every inline font size is cleared, every element's unscaled size is read before any is written, exactly `k` is applied to every element, and a self-check asserts it. The FIX-1 helper could scale an element re-rendered by a poll between scales twice (k²); every element present is still scaled by exactly `k`, so the stress is never weaker.
  - **Failure context at every scale:** language, viewport, scale, page width, and each element under `<main>` outside its card or the viewport, with section, test id, geometry and text. The page-width check uses `≤` (targeted review L-1).
  - **Payout/release geometry at every scale:** both inside their card, not overlapping, inside the viewport, full labels, unclipped, ≥ 48 × 48 px.
  - **Usability:** under ×1.25 both open their own confirmation; the dialog is itself stressed at ×1.25 and both of its buttons (Cancel, the full decision label) stay inside the dialog and the viewport, unclipped (targeted review L-2); cancelling sends no resolve request and the visit stays `disputed`.
  - Scales `[1, 1.08, 1.16, 1.25]`, viewports, the M03 badge/geometry assertions, the View navigation check and every other assertion are unchanged.
- **Mutation evidence:** with the FIX-2 CSS removed (source restored afterwards), the test fails at English 375 px — at ×1.25 with the default local font and at **×1.08** with DejaVu Sans forced (scratch fontconfig, outside the repository) — with `modv-visits/modv-release L216 R357 card 33–342 "Decide: release to the requester"`. With the CSS, all 8 targeted runs pass with DejaVu Sans forced, including the original dispute → moderator test.
- **Screenshots** (English 375 px, DejaVu Sans, ×1.25, outside the repository): before — page 393 px, the release button beyond the card and the page; after — the two decisions stacked inside the card, page 375 px.
- **Fresh targeted review** (AI agent; read-only; it reproduced the defect on `47fbd0d` with DejaVu Sans at ×1.08 and confirmed that the CSS is what fixes it): no Critical, High or Medium. Low-1 (exact page-width equality could fail falsely with classic scrollbars): **fixed**. Low-2 (the confirmation dialog not checked under stress): **fixed**. Info: selectors cannot leak (only the two `ModVisits` rows are inside the scoped sections; `ActionConfirm` is a sibling); single-button incident rows still fill the card; the route counter is reliable; non-`.first()` locators are acceptable for this fixture; buttons that fit side by side now have label-based, unequal widths (§9 L-B4-6).

### 8.4 Final local gate on `8c867ac`
Typecheck clean; **Vitest 1941/1941** in 92 files (1929 accepted + 12 Batch 4); **Playwright 312/312** (266 accepted + 46 M07); `@smoke` 26 in the mobile project (Windows smoke selection; 52 across both projects); `vite build` OK; `npm audit` 0 vulnerabilities; `git diff --check` clean. Changed against `47fbd0d`: `src/client/styles.css` and `tests/e2e/m07.spec.ts` only. Tests changed against the baseline `fbeda0b`: only the four new Batch 4 files; **no accepted test file** (the 90 baseline Vitest files and the M02–M06 browser specs) **changed**.

### 8.5 Push CI `46302994752` on `8c867ac`
- **Attempt 1 — FAILED, infrastructure (historical):** created 2026-11-29 19:49:03Z; `linux` and `windows-unit` concluded *failure* two seconds later **without a runner being assigned** (runner id 0, no runner name, no job log; empty check-run output); `windows-e2e-smoke` skipped (push). No step, test, typecheck or build ran. The cause was not visible to this session; the owner subsequently confirmed that the GitHub Actions monthly compute allowance has reset. STOP and report; no retry until AUTH-M07-B4-CI-1.
- **Attempt 2 — PASSED (AUTH-M07-B4-CI-1: the failed jobs re-run once on the same SHA; no code, test, workflow or commit change):** 2026-12-01.
  - `linux` (job `142415093690`, runner GitHub Actions 1000000413), 05:10:05Z–05:21:17Z: typecheck, **Vitest 1941/1941** (92 files, 123.47 s), build, audit 0 vulnerabilities, **Playwright 312/312** (8.5 min) — **success**.
  - `windows-unit` (job `142415093341`, runner GitHub Actions 1000000412), 05:10:05Z–05:20:47Z: **Vitest 1941/1941** (92 files, 592.93 s, `--testTimeout=30000`), audit 0 — **success**.
  - `windows-e2e-smoke` (job `142415095872`): skipped on push, as the workflow defines.

### 8.6 Manual dispatch `46582380889` on `8c867ac`
Run `46582380889` (`workflow_dispatch`, attempt 1, 2026-12-01; AUTH-M07-B4-CI-1), head SHA **`8c867acfb7a8452d0885908a796d7a13f83b74da`** — the exact tested code — **success**:
- `linux` (job `142419875867`, runner GitHub Actions 1000000415), 05:21:45Z–05:34:01Z: typecheck, **Vitest 1941/1941** (92 files, 138.19 s), build, audit 0 vulnerabilities, **Playwright 312/312** (9.2 min) — **success**.
- `windows-unit` (job `142419875901`, runner GitHub Actions 1000000416), 05:21:44Z–05:28:11Z: **Vitest 1941/1941** (92 files, 353.05 s, `--testTimeout=30000`), audit 0 — **success**.
- `windows-e2e-smoke` (job `142419875557`, runner GitHub Actions 1000000414), 05:21:45Z–05:23:17Z: `--grep @smoke --project=mobile`, **26/26** (43.1 s) — **success**.

All three required jobs passed on attempt 1; no retry, no budget or workflow change. L-B2-2 remains OPEN: passing runs do not diagnose or eliminate the Windows timing variability.

### 8.7 Documentation close-out
The single documentation-only commit that records this report, the runbook, the implementation report, the security notes and the governance records is pushed after §8.6 and is **not** tested code; its own push CI is reported to the owner with the handover (it cannot be recorded inside the commit it tests).

**Recorded with ACC-M07-B4:** documentation close-out `cb65896d9035054c1dd572d4588fa3e027de4e30` — push CI **`46583968629`, attempt 1, passed** (`linux` job `142425184265`: Vitest 1941/1941, Playwright 312/312; `windows-unit` job `142425184038`: Vitest 1941/1941; `windows-e2e-smoke` skipped on push).

## 9. Limitations
**Carried forward, unchanged:** L-B3-1…4; L-B2-1; **L-B2-2 OPEN**; B1-L3/B1-L4; B1-L10/B1-L11 unresolved; L-M7-1…12; inherited M02–M06 limitations and deviations; A1 (classroom only); PD-B2-1/PD-B2-2; the narrow `requester_restricted` disclosure; append-only incident replay; the inherited audit-timestamp limitation; the STOP/V10 pre-start replay asymmetry. O-05/O-06 OPEN; M01 AC8 PENDING.

**New (proposed for owner acknowledgement):**
- **L-B4-1:** the OPS desk no-show/unavailable buttons on a booking are shown to any operator session without a server hint (there is no OPS projection of all bookings); every desk record is re-checked by the server and refused when not applicable.
- **L-B4-2:** after a persona switch in another tab, an open screen can show the previous persona's data until its next poll (≤ 3 s); a reset or navigation remounts at once (the accepted M03–M06 pattern).
- **L-B4-3:** booking-specific operator tools appear on the participant booking screen when the session is an operator acting as a persona (the demo's persona switching); they are labelled 演示控制（操作员） and carry no participant authority.
- **L-B4-4:** the deadlines and money labels are the server's illustrative values; no real policy is implied (O-05/O-06).
- **L-B4-5:** the moderator conflict-of-interest display is not browser-tested (no conflicted moderator can be created through the app); covered by Batch 3 HTTP/store tests.
- **L-B4-6 (visual side effect of FIX-2):** in the M07 moderator queue the payout/release buttons now take their label width. Where both fit on one line they have unequal, label-based widths instead of equal halves; where they do not (375 px, and the narrow desk column at 1280 px in English) they are stacked at full card width. Order, wording, colors and behaviour are unchanged.
- **L-B4-7 (visual side effects of FIX-1, accepted M03 rows):** the open-case severity badge may wrap onto several lines even at normal font sizes; under wider font metrics a long case title may break inside a word (observed: 「Accompanie/d grocery errand」 at ×1.25 with DejaVu Sans) because the text column may break long words rather than widen the page. Nothing is clipped, hidden or overflowing; M03 behaviour is unchanged. The fixture has no `mod-recent` rows, so that section's rule is exercised only by its shared selector.
- **L-B4-8:** the font-stress verification is test-only (DOM style API, ×1–1.25) on the Linux CI fonts; real devices with other fonts or user text-size settings are covered only by the owner's W10 and are not guaranteed beyond the tested range.

## 10. Owner Windows verification
`docs/engineering/M07_WINDOWS_RUNBOOK.md`: a new sandbox `C:\gx-m07-sandbox`, W1 starting from the accepted M06 code (`main` `0d49d62`, fixture-v6) and upgrading to the tested commit `8c867acfb7a8452d0885908a796d7a13f83b74da`; exact PowerShell steps (`npm.cmd`, sandbox-only passcode, port 8797, loopback only), personas, buttons, expected results, pass criteria, evidence and a result form; it must run before Sat 2026-12-19 10:00 (Beijing time). **W1–W10 are PENDING owner execution; nothing here reports them as done.**

## 11. Excluded scope
Not implemented and not authorized: visual redesign; M08 messaging, M09 social, M10+; new financial policies, appeals, penalties, partial settlements; further moderator policy; real payment, notification or emergency integrations; schema, migration, fixture, dependency and CI changes; accepted-test changes; a PR, a merge, `main`, deployment; any access to the original Windows M02 installation, database or backups, and the M05/M06 sandboxes. **ACC-M07-B4 and final ACC-M07 are not recorded here.**

## 12. Owner acceptance (ACC-M07-B4, 2026-12-01, Beijing time)

**M07 Batch 4 is FORMALLY ACCEPTED** for the fictional, isolated, local-only classroom prototype, subject to the documented limitations and the owner clarifications below. **M07 as a whole is NOT accepted.** ACC-M07-B1, ACC-M07-B2 and ACC-M07-B3 remain valid.

- **Accepted baseline:** tested application checkpoint `8c867acfb7a8452d0885908a796d7a13f83b74da`; documentation close-out `cb65896d9035054c1dd572d4588fa3e027de4e30`; branch `claude/upbeat-allen-6d3vq4`; `main` = `0d49d62d803cf48317cd8aa7a4f181fea8cad2c7` (unchanged). The commit recording this acceptance is documentation only and is not tested code.
- **Accepted evidence (independently verified by the owner):**
  - Vitest 1941/1941; Playwright 312/312; Windows smoke 26/26; typecheck and build passed; audit 0 vulnerabilities; no accepted test modified.
  - Push CI `46302994752` attempt 2 (PASSED); manual dispatch `46582380889` attempt 1, all three required jobs (PASSED); documentation CI `46583968629` attempt 1 (PASSED).
  - Historical runs kept as they occurred: `46292331992` (failed, §8.1), `46297201252` (failed, §8.2), `46302994752` attempt 1 (no runner, §8.5).
- **Accepted limitations:** L-B4-1…8 (§9), within the isolated, fictional classroom prototype scope only.
- **Binding owner clarifications:**
  1. **L-B4-2** is accepted only within the existing isolated classroom environment. Cross-tab identity and data isolation must be reconsidered before any multi-device or remotely accessible deployment.
  2. **L-B4-6 and L-B4-7** are accepted visual limitations. They may be reconsidered during the separately authorized comprehensive visual redesign.
  3. **L-B4-8** remains subject to the owner's W10 verification.
  4. All inherited limitations, unresolved issues, deviations and existing restrictions remain binding (including L-B3-1…4, L-B2-1, **L-B2-2 OPEN**, B1-L3/B1-L4, B1-L10/B1-L11 unresolved, L-M7-1…12, A1, inherited M02–M06, PD-B2-1/PD-B2-2; O-05/O-06 OPEN; M01 AC8 PENDING; the 30 s Windows default).
  5. **CR-009 remains unchanged.** No independent human review has been performed, and classroom acceptance does not constitute production security approval.
- **Owner Windows W1–W10:** **PENDING** the owner's personal execution in the new isolated sandbox (`M07_WINDOWS_RUNBOOK.md`, tested code `8c867ac`). Nothing here records them as passed.
- **NOT authorized:** final ACC-M07; recording W1–W10 as passed; application, test, schema, fixture, dependency or workflow changes; a PR, a merge or any change to `main`; M08, M09 or later functional milestones; the visual redesign, rewards implementation or deployment; any access to the original M02 installation or previous Windows sandboxes.
- **Next gate:** the owner's W1–W10, then a separate final ACC-M07 decision.

## 13. Owner Windows verification and final ACC-M07 (2026-12-01, Beijing time)

The owner reported W1–W10 **PASS** (owner-reported; executed by the owner in `C:\gx-m07-sandbox` on tested code `8c867ac`, W1 from `0d49d62`; recorded in `M07_WINDOWS_RUNBOOK.md` §6 and `M07_IMPLEMENTATION_REPORT.md` §5), satisfying the W10 requirement of **L-B4-8**, and formally accepted **M07 as a whole (ACC-M07)**; see `M07_IMPLEMENTATION_REPORT.md` §6. Batch 4 acceptance record `9dc4163`: push CI `46586120836`, attempt 1, PASSED. Everything above, including §8's historical failed runs and §12, is unchanged.
