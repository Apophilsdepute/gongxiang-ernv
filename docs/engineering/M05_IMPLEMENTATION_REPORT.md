# 共享儿女 — M05 Batch 3 (T0, T5, T6, T7) Implementation Report

## Final milestone acceptance addendum — ACC-M05 (2026-11-23, Beijing time)

**Owner decision: FORMALLY ACCEPTED** the whole M05 milestone, following the previously accepted Batches 1, 2, and 3, independent evidence review, and owner-operated Windows W1–W10. This addendum supersedes historical pre-acceptance status statements below, which are preserved for auditability.

- **Final tested application code:** `a8fa1f552b5594ac10ebe938705c9771756dae84`; **owner-tested branch/documentation checkpoint:** `d3764c9a989c5f68e5d2c8dca75ebbb154d3c636` (`claude/wonderful-galileo-jt7l4w`). Subsequent changes before the Windows test were documentation-only.
- **Automated evidence:** 1317/1317 unit/integration, 226/226 Playwright browser tests; manual GitHub Actions run `45034269924` Linux, Windows-unit and Windows-e2e-smoke PASS on both attempts. Branch-head push CI `45043544454` Linux and Windows-unit PASS, Windows-e2e-smoke skipped for push as expected.
- **Windows evidence:** owner-reported 10/10 PASS in isolated `C:\gx-m05-sandbox`, fixture-v5. W1 v4→v5 migration, backup, extra request preservation; W2 Path A ¥80→¥100 negotiation and exclusive reservation; W3 Path B direct request; W4 reopen invalidates old acceptance and preserves reservation; W5 withdraw re-lists; W6 stale acceptance dialog auto-closes and double-submit creates one revision; W7 invalid price and date refused; W8 simulated restriction, authorization revocation and closure; W9 outsider access/privacy; W10 reset, English mobile 375px and desktop.
- **Scope and residual limits:** isolated synthetic-data classroom demo only, not production readiness or security certification. Previously approved deviations and acknowledged limitations B1-L1–L11, B2-L1–L8 and B3-L1–L10 remain as documented. Optional independent human review was not performed under M05-only CR-006. M01 AC8 physical-projector check remains pending. The original Windows M02 installation, database, and backups were not touched. **No PR, merge, deployment, M06+ coding, changes to `main`, or new application/schema/fixture/dependency/CI edits are authorized by ACC-M05.**

---


**Historical status before acceptance (2026-11-22, Beijing time; superseded by ACC-M05 above):** Batch 3 implemented and verified under AUTH-M05-B3 and the owner-authorized corrections (§6.4, §6.5). Final CI on the tested code is green: push run `45033488339` and manual dispatch `45034269924`, both attempts, all three jobs. The work includes the owner's review-fix clarifications for F1–F7. It is **NOT accepted**.

| Item | Value |
|---|---|
| Batch 3 acceptance (ACC-M05-B3) | Owner accepted 2026-11-22 |
| M05 milestone acceptance (ACC-M05) | Owner formally accepted 2026-11-23; see addendum |
| Owner-operated Windows W1–W10 (§9) | 10/10 PASS owner-reported; see addendum |
| Branch | `claude/wonderful-galileo-jt7l4w` |
| Starting HEAD | `334cb1b4807886f3d7d8b81bdc280c622c0bc1bc` (Batches 1 and 2 accepted) |
| **Tested code** | **`a8fa1f552b5594ac10ebe938705c9771756dae84`** (earlier tested heads `b85bba7` and `7129ec0`; see §5, §6.4 and §6.5) |
| Accepted earlier batches | B1 at `b0247c5`, B2 at `856c230` |

Not done and not authorized: PR, merge, deployment, changes to `main`, M06+, schema/fixture/server/store/domain/dependency/CI changes, and any access to the owner's original Windows M02 installation, database or external backups.

## 1. Commits (`334cb1b..a8fa1f5`, plus the T7 documentation commits)

| Commit | Task | Content |
|---|---|---|
| `f1d4554` | T0 | AUTH-M05-B3 decision-log row; status paragraphs in CLAUDE.md, START_HERE.md, the milestones doc, the roadmap and M05_PLAN.md |
| `18942f6` | T5 | Negotiation UI: C04, C05 direct request, E03, negotiation detail `#/proposal/<id>`, 我的协商 `#/negotiations` |
| `30f5ec8` | T6 | `tests/unit/m05-client.test.ts`, `tests/e2e/m05.spec.ts`, bounded B3-D2 edits in `tests/e2e/m04.spec.ts`, 48 screenshots |
| `7bb5795` | T5 follow-up | i18n key rename `neg.m06.meetingPlace` (the old key name tripped a privacy source check; the label text is unchanged) |
| `7c81b96` | **Review fixes** | F1–F7 (`/code-review`) and the CR-006 adversarial findings; client only |
| `b85bba7` | T6 follow-up | Screenshots refreshed after the review fixes (`m05-10` renamed to `uncertain-reflected`) |
| `d821562` | T7 (draft) | This report, `M05_SECURITY_NOTES.md`, the W1–W10 instructions |
| `401d80c` | **CI stabilization** (B3-DEC-M03-FLAKE, owner-authorized Option A) | `tests/e2e/m03.spec.ts` `actAs` goes to `about:blank` before the operator login; marked; no assertion changed |
| `7129ec0` | **Text correction** (owner-authorized) | Reset notice and reset confirmation body (zh and en) say `fixture-v5`; the superseded assertion in `tests/unit/m04-client.test.ts` updated and marked |
| `038812d`, `81de594` | T7 | Report updates: corrections, CI evidence, the open Windows timeout |
| `90ead6d` | **Concurrency-test correction** (owner-authorized narrow exception, D-B3-8) | `tests/integration/proposals-concurrency.test.ts`: the accept-vs-counter race test only gets an explicit 30 s per-test timeout and `[race-timing]` per-iteration diagnostics |
| `a8fa1f5` | Same authorization | The `[race-timing]` lines are written to stderr, because vitest's default reporter hides console output of passing tests in CI. Diagnostics only |
| *(final docs commit)* | T7 | Final CI and timing evidence in this report and the security notes |

## 2. Files changed (`src`, `tests`)

**New:**
- `src/client/negotiation.ts`: pure helpers for reconciliation, view ordering, terms options and price parsing.
- `src/client/screens/Negotiation.tsx`, `Negotiations.tsx`, `negotiationViews.tsx`.
- `tests/unit/m05-client.test.ts`, `tests/e2e/m05.spec.ts`.

**Edited (authorized list):**

| File | Change |
|---|---|
| `Listing.tsx` | C04 form; link to the caller's own negotiation when C03 is unavailable |
| `Companion.tsx` | C05 request form |
| `OrderDetail.tsx` | E03 section |
| `Me.tsx` | 我的协商 entry |
| `router.ts` | `proposal` and `negotiations` routes |
| `App.tsx` | Titles, back targets, screens |
| `i18n.ts` | zh/en keys |
| `styles.css` | Styles for the new screens |
| `tests/e2e/m04.spec.ts` | Bounded B3-D2 edits only |

**Unchanged (verified with `git diff --stat 334cb1b..HEAD`):**
- `src/server`, `src/store`, `src/domain`;
- `src/client/api.ts`, `src/client/live.ts`;
- `package.json`, the lockfile, `.github`.

## 3. What was built (T5)

**Path A (C03 → C04):**
- 申请陪伴 opens a structured form.
- The time comes from the order: the fixed slot exactly, or the window dates × band times.
- Duration comes from the catalogue. The price is in whole yuan, prefilled with the posted price.
- The note "提交即表示您接受此版本条款" is shown.

**Path B (C05):**
- 发起预约请求 opens a form with:
  - the requester's own actable recipients;
  - the profile's activities and areas;
  - start times limited to the profile's availability slots;
  - `park_walk` forced to a public place;
  - price prefilled at rate × hours until the user edits it.
- If there are no actable recipients, or the recipient list cannot be loaded, the form says so (F7).

**E03 (申请与协商)** in the requester's order detail lists applicants by public alias. The list comes from `GET /api/orders/:id/proposals`, and any refusal hides the section.

**Negotiation detail:**
- Current terms, the revision timeline (who proposed, who accepted, superseded acceptances) and one state banner:

  | Banner | Text |
  |---|---|
  | agreed | 意向已达成 · 尚未确认预约 |
  | reopened (Path A) | 条款修改中 · 需求已为本协商保留 |
  | reopened (Path B) | 条款修改中 · 尚未达成新的一致 |
  | blocked | 暂不可推进 |
  | expired | 已过期 |
  | closed | 已拒绝 / 已撤回 / 已失效 + reason |

- Buttons come only from `actions_allowed`, behind a confirmation dialog.
- The four M06 steps are always visible and genuinely disabled.

**我的协商:** the caller's proposals, live first; offline indicator.

**Binding rules:**
- **B3-IC1 (uncertain writes):**
  - Uncertain means no response, a timeout, a 5xx, or a 2xx without the expected projection.
  - Such a result is never treated as a failure.
  - Duplicate submission stays guarded, and nothing is retried automatically.
  - Outcomes are neutral and never claim which request produced a state:

    | Write | Outcomes |
    |---|---|
    | Actions | `reflected` / `not_applied`, from the immutable revision/acceptance history for the revision actually sent; `inconclusive` only when no fresh authorized state can be fetched; `lost_access` |
    | Creation | `found` (link only; the form stays locked) / `not_found` (re-enabled) / `inconclusive` / `lost_access` |

  - Creation compares the result against a snapshot of the caller's own proposal ids taken just before the POST. Only live or newly appeared matches count.
  - Path B creation also compares recipient, category, place and area.
  - Inconclusive offers a manual refresh and 我的协商.
- **B3-IC2:** no C03 link from any negotiation. A reserved C03 offers only the caller's own single live proposal.
- **B3-IC3:** projections only; 401/403/404 is final; a delayed poll never brings back an older state (F4).
- **B3-IC4:** agreed is labelled as not a booking; the M06 steps are disabled.
- **F2:** an action is sent with the revision that was on screen when its dialog or form opened. A change underneath closes the dialog with 协商在您查看期间已更新，请先查看最新版本。
- **F3:** the price is kept exactly as typed. Submit is disabled until it is a whole amount from ¥20 to ¥500.
- **F6:** the counter form says the system checks the schedule. A refusal keeps the form open with 所选时间不在允许范围内.

## 4. Tests and results (local, Node 24.22.3, Linux)

Re-run on the final tested code `a8fa1f5`: the results below are unchanged. In addition:
- 80/80 consecutive runs of the two affected M03 tests passed (§6.4).
- 40/40 targeted runs of the accept-vs-counter race test passed, and so did 5/5 complete runs of the concurrency file (6/6 tests each, 2.3–2.6 s per file) (§6.5).

| Check | Result |
|---|---|
| `npm run typecheck` | clean |
| `npm test` (unit + integration) | **1317 / 1317** passed (52 files; 1283 at the Batch 2 baseline + 34 new in `m05-client.test.ts`) |
| `npm run build` | success |
| Full Playwright (mobile 375 px + desktop 1280 px, zh + en) | **226 / 226** passed (158 earlier + 68 M05 = 17 tests × 2 languages × 2 viewports) |
| Screenshots | 48 in `docs/engineering/m05-screenshots/` (12 scenes × zh/en × 375/1280), reviewed |

**Unit tests (`m05-client.test.ts`, 34):**
- Uncertain detection, including a 2xx with an unreadable body.
- `reconcileAction`: counter, accept, withdraw and reject from history; later counterparty changes; fetch failure; lost access.
- `reconcileCreate`:
  - a closed identical earlier application is never evidence;
  - a pre-existing live proposal is found but not attributed;
  - an identical proposal from another tab is offered neutrally;
  - failed snapshot cases;
  - new closed matches;
  - Path B field matching.
- F4 ordering:
  - a delayed `open` cannot overwrite `agreed` on the same revision;
  - a missing acceptance cannot overwrite a present one;
  - a newer counter revision replaces the view;
  - unordered states keep the own result;
  - `liveGate` stays final after a 404.
- Price parsing; own-proposal navigation; banners and wording (agreed is never a booking; Path B reopened text without "reserved"; neutral outcome texts); terms options; routes.
- Source checks:
  - no forbidden fields, `/api/orders/` fetch or C03 link in the negotiation screens;
  - the M06 steps use only the disabled component;
  - one write call each in the detail screen and the create flow;
  - no timers;
  - `expectedRevision` comes from the opened revision.

**Browser tests (`m05.spec.ts`, 17 per language/viewport):**
- AT-07 Path A with E03 accept (`@smoke`).
- Path B convergence.
- P-07 reopen plus a stale counter from a second browser.
- Reservation hide/re-list and navigation to the own negotiation (never C03).
- Revocation: final loss of access; the companion sees "blocked" with exit only.
- Uncertain writes:
  - committed counter returned as a 500: shown as reflected, one write;
  - committed withdraw with failing reads: inconclusive, locked, one write, then a manual refresh shows it reflected;
  - during revocation: lost access;
  - uncertain create with a double click: found, one create.
- Uncertain create cases:
  - an earlier closed identical application: `not_found` and re-enabled;
  - an identical application created by another tab: `found`, neutral;
  - a failed pre-submit snapshot with a closed match: inconclusive, still locked after refresh.
- F2: a dialog open during a counterparty change closes; no accept is sent.
- F4: a delayed pre-accept poll does not bring back the old state.
- F6: a refused counter time gives a clear error and the form stays open.
- F3/F7: a typed price is kept; invalid prices disable submit; empty or failed recipient lists are explained.
- M06 steps inert; reset clears 我的协商; the 我 entry; bilingual labels.

**Bounded M04 edits (B3-D2)** in `tests/e2e/m04.spec.ts`: two `@smoke` tests, each line marked `// M05 baseline (B3-D2): superseded disabled-M05-button expectation`.
- The C03 apply button and the C05 request button are now asserted as **enabled**.
- Clicking them opens the C04/C05 form, and **no write** is sent.
- The removed assertions are exactly the old `toBeDisabled()` and `*-note` expectations.
- The C03 privacy scan is kept and repeated after the form opens. The C05 privacy scan is kept before the form opens. The open C05 form intentionally lists the requester's **own** recipients by name, so it is not scanned again; a comment in the test explains this.
- The `m04-04` screenshot is now taken before the click.
- No other M01–M05 test was changed.

## 5. CI

| Run | Commit | Event | Jobs |
|---|---|---|---|
| [45020990974](https://github.com/Apophilsdepute/gongxiang-ernv/actions/runs/45020990974) | `b85bba7` | push | linux ✅ · windows-unit ✅ · windows-e2e-smoke skipped (push) |
| [45024125517](https://github.com/Apophilsdepute/gongxiang-ernv/actions/runs/45024125517) attempt 1 | `b85bba7` | workflow_dispatch | windows-unit ✅ · windows-e2e-smoke ✅ · **linux ❌ 225/226**: M03 `@smoke 赵老师 approves…`, `/api/ops/switch` 403 in `actAs` (§6.4) |
| [45024125517](https://github.com/Apophilsdepute/gongxiang-ernv/actions/runs/45024125517) attempt 2 (failed job re-run) | `b85bba7` | workflow_dispatch | **linux ❌ 223/226**: M03 `double clicks cannot duplicate…` ×3, same `/api/ops/switch` 403 in `actAs` (§6.4) |
| [45029044584](https://github.com/Apophilsdepute/gongxiang-ernv/actions/runs/45029044584) | **`7129ec0`** | push | linux ✅ (incl. full Playwright) · windows-unit ✅ · windows-e2e-smoke skipped (push) |
| [45029840249](https://github.com/Apophilsdepute/gongxiang-ernv/actions/runs/45029840249) | **`7129ec0`** | workflow_dispatch | linux ✅ (incl. full Playwright; M03 fix held) · windows-e2e-smoke ✅ · **windows-unit ❌ 1316/1317**: Batch 1 test `proposals-concurrency.test.ts:95` timed out at 5000 ms (§6.5) |
| [45033488339](https://github.com/Apophilsdepute/gongxiang-ernv/actions/runs/45033488339) | **`a8fa1f5`** | push | linux ✅ (incl. full Playwright 226) · windows-unit ✅ 1317/1317 (race test 1089 ms) · windows-e2e-smoke skipped (push) |
| [45034269924](https://github.com/Apophilsdepute/gongxiang-ernv/actions/runs/45034269924) attempt 1 | **`a8fa1f5`** | workflow_dispatch | **linux ✅ · windows-unit ✅ 1317/1317 (race test 861 ms) · windows-e2e-smoke ✅** |
| [45034269924](https://github.com/Apophilsdepute/gongxiang-ernv/actions/runs/45034269924) attempt 2 (full re-run, for extra Windows timing evidence) | **`a8fa1f5`** | workflow_dispatch | **linux ✅ · windows-unit ✅ 1317/1317 (race test 1358 ms) · windows-e2e-smoke ✅** |
| (push of the final report) | docs only | push | see the final evidence summary; not a new code test |

## 6. Reviews (AI-assisted; independent human review not performed, which CR-006 makes optional for M05)

### 6.1 `/code-review` (high effort) on `334cb1b..7bb5795`

Seven findings, all handled in `7c81b96`:

| # | Finding | Severity | Outcome |
|---|---|---|---|
| F1 | `reconcileCreate` matched closed proposals and could falsely report "confirmed" | important | **Fixed**: pre-submit snapshot, live/new matches only, neutral `found` |
| F2 | Actions sent the latest polled revision, not the one shown | important | **Fixed**: revision captured at open; dialog closes on change |
| F3 | The price input clamped on every keystroke | important | **Fixed**: raw text, validated submit |
| F4 | A stale in-flight poll cleared a fresh action result | important | **Fixed**: conservative ordering by revision, status progression and acceptance supersets (owner clarification) |
| F5 | The inconclusive lock never cleared through refresh | nit | **Fixed**: deterministic history-based reconciliation |
| F6 | The counter form offers slots the server refuses | nit | **Partly addressed**: hint plus clear server error; limitation B3-L2 |
| F7 | No message when the requester has no actable recipient | nit | **Fixed** |

### 6.2 CR-006 adversarial AI review (B3-IC1–IC5 checklist)

The first verdict was **not acceptable**. All in-scope items were then fixed in `7c81b96`:

| # | Finding | Severity | Outcome |
|---|---|---|---|
| 1 | False confirmation against a closed proposal (same as F1) | HIGH | Fixed |
| 2 | A 2xx with an unreadable body was shown as "nothing changed" and re-enabled | medium | Fixed: treated as uncertain |
| 3 | Revision drift under an open dialog (same as F2) | medium | Fixed |
| 4 | Price input (same as F3) | medium/low | Fixed |
| 5 | A withdrawal by the other party was shown as "confirmed" | low | Fixed: neutral `reflected` wording |
| 6 | Timing of a `not_applied` result; no request timeout | low | Limitations B3-L4/L5 |
| 7 | Wording: Path B reopened text said "reserved"; "已确认" next to agreed | low | Fixed |
| 8 | Duplicate text revealed another requester's open request | low/info | Fixed: neutral unavailable text |
| 9 | No offline indicator on 我的协商 | low | Fixed |
| 10 | Test gaps | low | Fixed |

Checklist items 3, 5, 7, 9 and 10 (projections, M06, router, i18n, scope) passed.

### 6.3 `/security-review` on `origin/main...b85bba7`

**No findings** at or above the reporting threshold. Two observations below the threshold (confidence ≤ 4) are not vulnerabilities; details are in `M05_SECURITY_NOTES.md` §2.

### 6.4 CI stabilization: intermittent M03 `/api/ops/switch` 403 (B3-DEC-M03-FLAKE)

**Evidence:**
- In dispatch run `45024125517` at `b85bba7`, the Linux job failed twice, in two different M03 tests:
  - attempt 1: `@smoke 赵老师 approves…`, at the second `actAs` (`m03.spec.ts:168`);
  - attempt 2: `double clicks cannot duplicate…` ×3, at `actAs` (`m03.spec.ts:371`).
- Every failure is the same assertion: `POST /api/ops/switch` returned **403** right after a successful `/api/ops/login`.
- Both tests call `actAs` while the page is on 王阿姨's order detail, which now runs two polls: the order and the new M05 E03 section.

**Measurement (local, repeated runs of the affected test):**

| Code | Failures |
|---|---|
| Branch `b85bba7` | 1 / 40 (same 403) |
| Batch 2 baseline `334cb1b` (throwaway worktree) | 0 / 80 |
| After the fix (`401d80c`), both affected tests | **0 / 80** |

**Probable mechanism (a race that already existed):**
1. Login rotates the session id: the old session is deleted and a new operator cookie is set (session-fixation protection, `src/server/routes/ops.ts`).
2. A poll that the page sent before the login, with the old cookie, is answered after it.
3. The session middleware sees an unknown session, creates an anonymous one and sets its cookie (`src/server/app.ts`).
4. That cookie overwrites the operator cookie in the shared browser cookie jar, so `/switch` gets 403.

The E03 poll increases the number of requests in flight at that moment, which makes the race more likely.

**Fix (owner-authorized Option A):**
- The M03 helper now leaves the app (`about:blank`) before logging in. The M05 helper already did this.
- Test-only and marked. No assertion, authentication code or production behaviour changed.
- No user-facing or security impact: a real user's browser does not log in through a parallel API request while polling.

### 6.5 Windows unit-test timeout in an accepted Batch 1 concurrency test (owner-authorized narrow correction, D-B3-8)

**Original failure:**
- Dispatch run `45029840249` at `7129ec0`, job windows-unit: 1316/1317.
- The test was `tests/integration/proposals-concurrency.test.ts` "accept vs counter on the same revision never agrees on a revision the requester did not accept".
- It failed with `Error: Test timed out in 5000ms` (vitest's default per-test limit). No assertion failed.
- Before that, the same Windows suite had passed 1317/1317 in runs `45020990974`, `45024125517` (attempt 1) and `45029044584`.

**Change (owner-authorized exception to the AUTH-M05-B3 scope, limited to this one file):**
- `90ead6d`: this test only gets an explicit **30 s** per-test timeout, and `[race-timing]` lines that print start and done (with elapsed time) for each of its three iterations, plus the test total.
- `a8fa1f5`: the timing lines are written to stderr so the unchanged CI workflow shows them for passing runs.
- **Unchanged:** the two worker threads, their separate SQLite connections, the shared barrier and the `BEGIN IMMEDIATE` contention; all three iterations; every assertion.
- No global timeout, no other test, no production code, worker implementation, schema, fixture, dependency or CI change.

**Timing evidence (no stall, no timeout, no assertion failure anywhere):**

| Environment | Runs | Test total | Per iteration |
|---|---|---|---|
| Linux, local | 40 targeted runs | 527–675 ms (median 580) | 157–241 ms (median 194, n = 120) |
| Linux, local | 5 complete file runs | 519–583 ms; file 2.3–2.6 s | — |
| Windows CI, push `45033488339` | 1 | 1089 ms | 361 / 366 / 362 ms |
| Windows CI, dispatch `45034269924` attempt 1 | 1 | 861 ms | 263 / 297 / 301 ms |
| Windows CI, dispatch `45034269924` attempt 2 | 1 | 1358 ms | 408 / 470 / 479 ms |

**Assessment:**
- On Windows CI the test normally takes about 0.9–1.4 s, roughly 2× Linux. That is well below the old 5 s limit and far below the new 30 s limit.
- The measurements therefore **do not establish** why the single run in `45029840249` exceeded 5 s. It would have needed a roughly 4–6× slowdown of that runner, or a transient stall.
- Runner slowness is **not** claimed as proven. A genuine hang between the two `BEGIN IMMEDIATE` workers was not observed in any run, but one isolated event cannot fully exclude it.
- If it recurs, the timing lines will show which iteration stalled. Any run over 30 s must be reported rather than given a larger timeout.

## 7. Limitations (Batch 3)

- **B3-L1: no real-time messaging.** Screens refresh every ~3 s, so a counterparty change appears within one poll. The Messages tab is reserved for M08.
- **B3-L2: the counter form cannot show the original schedule window (F6).** The companion projection intentionally excludes the order's scheduling window (B3-IC3), and a server/projection change is not authorized. Some counter times are therefore offered but refused by the server with 所选时间不在允许范围内 after submitting. The hint under the form says so.
- **B3-L3: an inconclusive outcome stays locked.** It stays locked until a manual refresh can fetch an authorized state, or until the user leaves the screen (a new screen shows the latest server state). Server guarantees make a later deliberate re-submission safe: `expectedRevision`, idempotent accept, frozen terminal rows, and the live-duplicate refusal.
- **B3-L4: `not_applied` and `not_found` rely on the state fetched after the uncertain response.** In theory, a request still in flight could commit after that fetch. On a local single-process server this is improbable, and a re-submission is refused or deduplicated by the server.
- **B3-L5: no request timeout.** The client `api` wrapper has no timeout (changes not authorized), so a hung request shows "submitting" until the browser gives up.
- **B3-L6: RESOLVED** (owner-authorized text correction, `7129ec0`). The reset notice and the reset confirmation body (zh and en) now name `fixture-v5`.
- **B3-L7: one browser check is simulated.** Uncertain writes and the empty or failed recipient list are simulated with Playwright route interception against the disposable e2e server (B3-D3). No fixture persona can browse companions without an actable recipient.
- **B3-L8: fixture dates.** The fixture dates are 12-19 to 12-22. W1–W10 must run before Sat 2026-12-19 10:00 Beijing time, which the 2026-12-16 target satisfies; after that, `o-wang-1` is expired. Fixtures are unchanged (B3-D4).
- **B3-L10: kept as a reduced residual risk (§6.5).**
  - **Mitigated:** this test now has a 30 s limit and per-iteration timing. 40 local runs and 3 Windows CI runs passed in 0.5–1.4 s.
  - **Still open:** the cause of the one earlier >5 s Windows run is not established. A recurrence over 30 s or a stalled iteration must be reported, and the limit must not be raised again without owner approval.
- **B3-L9: M01 AC8 still pending.** The physical projector check is outside M05.

**Inherited:** B1-L1–B1-L11 and B2-L1–B2-L8 remain as acknowledged.

## 8. Deviations

| # | Deviation | Reason |
|---|---|---|
| D-B3-1 | The negotiation screens are split into `Negotiation.tsx` (detail), `Negotiations.tsx` (list) and `negotiationViews.tsx` (shared views and the create flow) | Matches the approved file list |
| D-B3-2 | i18n keys renamed: `neg.form.servedPerson` (was …recipient) and `neg.m06.meetingPlace` (was …address) | So the existing M04/M05 privacy source checks stay unchanged and strict; label texts unchanged |
| D-B3-3 | The create-reconciliation outcomes are `found`/`not_found` instead of "confirmed" | Implements the owner's F1/F5 clarification: no claim about which request created a negotiation |
| D-B3-4 | The F7 browser check uses a simulated `/api/me/recipients` answer | See B3-L7 |
| D-B3-5 | The C05 post-open privacy scan is omitted in the bounded M04 edit | See §4 |
| D-B3-6 | Bounded M03 browser-test helper edit (`401d80c`) | Owner-authorized B3-DEC-M03-FLAKE (Option A); §6.4 |
| D-B3-7 | Reset texts and one M04 unit assertion changed from fixture-v4 to fixture-v5 (`7129ec0`) | Owner-authorized text correction (former B3-L6) |
| D-B3-8 | The Batch 1 accept-vs-counter race test gets a 30 s per-test timeout and `[race-timing]` diagnostics (`90ead6d`, `a8fa1f5`); assertions and race mechanism unchanged | Owner-authorized narrow exception after dispatch `45029840249`; §6.5 |

## 9. Owner-operated Windows checks W1–W10 (isolated sandbox only; target 2026-12-16, Beijing time)

> **Practical runbook (after ACC-M05-B3):** `docs/engineering/M05_WINDOWS_RUNBOOK.md` gives the exact PowerShell setup (using `npm.cmd`), sandbox port 8797 and a results checklist. The steps and pass conditions are the same as below.

**Before you start:**
- **Isolated sandbox only.** Do **not** use or open your original M02 installation, its `data\` folder or its external backups.
- Use a **new** folder, e.g. `C:\gx-m05-sandbox`, with its own `data\`. Node 24.15+.
- Run all checks **before Sat 2026-12-19 10:00 (Beijing time)** (B3-L8).
- Switch personas from the demo console (D00 → operator login → switch). For two people at once, use a normal window plus a private (InPrivate) window, logged in separately.

**Setup (PowerShell):**
1. Clone into the sandbox folder:
   ```bash
   git clone https://github.com/Apophilsdepute/gongxiang-ernv.git C:\gx-m05-sandbox
   ```
   Then `cd C:\gx-m05-sandbox`.
2. Copy `.env.example` to `.env.local`. Keep `DEMO_MODE=1`, set a sandbox-only `OPERATOR_PASSCODE`, and confirm that `data\` does **not** exist yet.

| Check | Steps | Pass when |
|---|---|---|
| **W1 Migration preserves data** | 1. Run `git checkout main` (M04, `afd9299`), then `npm ci`, `npm run build`, `npm start`. A fresh **fixture-v4** sandbox database is created. 2. As 王阿姨, create and submit one request, and note its category. Stop the server (Ctrl+C). 3. Run `git checkout claude/wonderful-galileo-jt7l4w` (at or after `a8fa1f5`), then `npm ci`, `npm run build`, `npm start`. | `/api/health` shows `fixture-v5`. A new `data\backups\demo-fixture-v4-….sqlite` exists. 王阿姨's 我的陪伴需求 still shows the step-2 request unchanged. 我的 → 我的协商 shows 暂无协商. |
| **W2 Path A (AT-07)** | 1. As 小周 → 发现 → the 麻将/棋牌 (海淀) card → 申请陪伴. 2. Check 固定时间：2026-12-19 10:00 and 报价 80, then tap 提交. 3. Tap 提出新条款, type **100** with the keyboard, and tap 提交. 4. Switch to 王阿姨 → 我的 → 我的陪伴需求 → open the 麻将 request → 申请与协商 → 星河同学 → 接受此版本 → confirm. | After step 3: 第 2 版, ¥100. After step 4, both sides show 意向已达成 · 尚未确认预约, 第 2 版, 2026-12-19 10:00, 120 分钟, ¥100. The four M06 buttons (长者本人同意 / 模拟支付 / 预约确认 / 见面地址) are greyed out and do nothing. 小周's screen shows no 王阿姨 name, no description and no order number. Switch to 小陈 → 发现: the 麻将 request is no longer listed. |
| **W3 Path B convergence** | 1. As 王阿姨 → 发现 → 星河同学 → 发起预约请求. 2. Check that 区域 offers only 朝阳区附近 / 东城区附近, and that date 2026-12-21 (Mon) shows 该日期没有可选时间. 3. Choose 麻将/棋牌, 朝阳区附近, 公共场所, 2026-12-19, 120 分钟, 14:00. The price shows 100. Tap 提交. 4. Switch to 小周 → 我的 → 我的协商 → open it → 接受此版本. | Step 2 holds. After step 4, both sides show the same agreed layout and fields as W2, with 陪伴者参考价 ¥50/小时. |
| **W4 Reopen (P-07)** | 1. As 小陈 → 发现 → 聊天陪伴 (西城) → 申请陪伴 → 2026-12-21, 14:30 → 提交. 2. As 李女士 → 我的陪伴需求 → the 西城 request → 申请与协商 → accept. 3. As 小陈 → 我的协商 → open it → 提出新条款 → 15:00 → 提交. | 条款修改中 · 需求已为本协商保留. In 条款记录, 第 1 版 shows 已被新版本取代. As 小周, 发现 does not list the 西城 聊天陪伴 request. |
| **W5 Withdraw releases** | As 李女士, open the W4 negotiation → 退出协商 → confirm. | Both sides show 已撤回. As 小周, 发现 lists the 西城 聊天陪伴 request again. |
| **W6 Change under an open dialog; duplicate submit** | 1. As 小周, apply to the 西城 聊天陪伴 request: 2026-12-20, 15:00. 2. In the normal window, 李女士 opens it and taps 接受此版本, but does **not** confirm. 3. In a private window, 小周 opens it → 提出新条款 → price 70 → 提交. 4. In the private window, open 提出新条款 again, choose another price, and **double-click** 提交. | Within ~3 s of step 3, 李女士's dialog closes with 协商在您查看期间已更新，请先查看最新版本。, and 第 2 版 ¥70 is shown. Nothing was accepted. Step 4 adds exactly **one** version (第 3 版, never 第 4 版). |
| **W7 Refused inputs** | On the W6 negotiation as 小周: 1. 提出新条款 → clear the price, type 5. 2. Fix the price to 80, choose date 2026-12-23 → 提交. | Step 1: 请输入 ¥20–¥500 之间的整数金额, and 提交 is greyed out. Step 2: 所选时间不在允许范围内, the form stays open, and the version number is unchanged. |
| **W8 Restriction, revocation, closing** | 1. Operator → 模拟核验与风险限制 → 施加模拟风险限制 on 小周. Open the W6 negotiation as 小周, then as 李女士. Then 解除模拟限制. 2. With 李女士's W6 negotiation open in one window, revoke her authorization in another (受助老人确认（模拟）). 3. As 王阿姨 → 我的陪伴需求 → the 麻将 request (W2) → 关闭需求. Then open the W2 negotiation as 小周. | Step 1: 小周 sees only 退出协商. 李女士 sees 暂不可推进… with only 拒绝 / 退出协商. Step 2: within a few seconds 李女士's screen shows 无权限或不存在 and stays that way; 小周 sees 暂不可推进 with only 退出协商. Step 3: 小周 sees 已失效 · 需求已关闭. |
| **W9 Privacy and non-parties** | Copy the address of an open negotiation from 小周's window (`#/proposal/ng-…`). Open it as 小林, as 赵老师, and as the operator with no persona. | Each gets 无权限或不存在, with no terms shown. Across W2–W8, 小周's and 小陈's screens never showed 王阿姨, 李奶奶, 李女士, an order description or an order number. |
| **W10 Reset, language, viewport** | 1. Operator → 重置为初始测试数据 (type 重置). 2. Repeat W2 in **English** (language button), at phone width (375 px, or browser device mode) and at full desktop width. | After reset: 我的协商 shows 暂无协商 for 小周 and 王阿姨, and `/api/health` shows `fixture-v5`. The reset notice names fixture-v5. In English: "Terms agreed — not a confirmed booking", all interface text in English (fictional names and aliases are not translated), no sideways scrolling, readable buttons. |

**After testing:** stop the server, then keep or delete the sandbox folder. Report the W1–W10 results for the record. Do not copy any sandbox file into your original installation.

## 10. Owner decisions requested

1. Review Batch 3 for **ACC-M05-B3**, including deviations D-B3-1…D-B3-8 and limitations B3-L1…B3-L10 (B3-L6 resolved; B3-L10 reduced residual risk).
2. Run W1–W10 in an isolated sandbox by 2026-12-16 and report the results. These are required before any final **ACC-M05**.

**Historical note:** At initial drafting, neither acceptance was recorded. Both ACC-M05-B3 and ACC-M05 were later approved by the owner; see final addendum above.
