# M07 Batch 2 Report — visit lifecycle, settlement engine, disputes, incidents, revocation and HTTP API (AUTH-M07-B2)

**Status (2026-11-29, Beijing time): FORMALLY ACCEPTED (ACC-M07-B2; conditional owner acceptance, §12). M07 AS A WHOLE NOT ACCEPTED.** Historical status at presentation (2026-11-28): implemented and verified; presented for owner decision; not accepted. Tested code `f6f1fd0` (push CI `46179122749` and manual dispatch `46180166427` passed, attempt 1). This report presents Batch 2 for the separate owner decision **ACC-M07-B2**. It is not an acceptance. Batch 3 and later stay **not authorized**, as do a PR, a merge, `main`, deployment, M08+ and any access to the original Windows M02 installation, database or backups.

**INDEPENDENT HUMAN REVIEW NOT PERFORMED — OPTIONAL FOR M07 CLASSROOM PROTOTYPE UNDER CR-009 — REQUIRED BEFORE REAL PUBLIC LAUNCH.**

- **Scope:** a fictional, isolated, local-only classroom prototype.
- **Authoritative design:** `docs/engineering/M07_PLAN.md` (`5474b9f`), Execution plan Revision 2, and the AUTH-M07-B2 decisions D-1…D-6 recorded in `docs/master/09_DECISION_LOG.md`.
- **Baseline:** `a63319fd8a2e5b1b069cb4ee280e9bb940298a7c` (ACC-M07-B1 valid; CI-2 push CI `45877137172` passed). `main` = `0d49d62` (unchanged).

## 1. Commits and parent chain
Linear chain on `claude/upbeat-allen-6d3vq4`, each commit the parent of the next (oldest first):

| # | Commit | Checkpoint | Content |
|---|---|---|---|
| 1 | `ba86e31` | CP-0 | Governance records: AUTH-M07-B2, CI-EVID-M07-B1-CI-2, N64-CLARIFICATION; status lines; this skeleton |
| 2 | `372497b` | CP-1 | Demo clock (G1-D, G2, G3) `src/store/clock.ts`; `withWriteTime` in the M06 entry points; three setup-only accepted-test edits |
| 3 | `496df74` | CP-2 | Visit core lifecycle and settlement (store only) |
| 4 | `fbbf707` | CP-3 | Disputes, incidents, STOP, emergency (V10) and the close-out sweep (store only) |
| 5 | `f015d17` | CP-4 | Composed revocation, generation binding, DV-2, D3 narrowing, projections; two expectation-only edits (T9, T9b) |
| 6 | `d19babd` | CP-5 | HTTP routes (participant, OPS channel/desk/clock/sweep) and STATUS codes |
| 7 | `56ad152` | — | Test support: close the reopened scratch store before cleanup (Windows EPERM, run `46151979879`) |
| 8 | `74b282f` | CP-6 | The eight §D.5 races, N58 ×6, AT-27 ×6, no-network (static and runtime) |
| 9 | `c0c5d27` | CP-7 | Dispositions of the fresh code review and the adversarial security review |
| 10 | `f6f1fd0` | CP-7 | AUTH-M07-B2-CI-3: Windows-only `--testTimeout=30000`; race-harness corrections and their targeted review fixes (**tested code**) |

Commits were pushed in groups, each push ending at the commit its CI run names (§9): `ba86e31`+`372497b`; `496df74`+`fbbf707`+`f015d17`; `d19babd`+`56ad152`; `74b282f`; `c0c5d27`+`f6f1fd0` (once, AUTH-M07-B2-CI-3). The docs-only close-out commit follows `f6f1fd0`. Total `a63319f..f6f1fd0`: 38 files, +4,605 / −39.

## 2. Changed-file register
**Application code (`src/`, all within AUTH-M07-B2 CP-1…CP-5):**

| File | +/− | Purpose |
|---|---|---|
| `src/store/clock.ts` (new) | +101 | `readDemoNow` (G2), `effectiveTimeInTx` (G1-D), `persistHighWaterInTx`, `advanceClockInTx` (G3), `withWriteTime`, `clockState` |
| `src/store/visits.ts` (new) | +1029 | V1–V7, V5L, V10–V14, STOP, RV; arrival consent; disputes, incidents; sweep; `revokeAuthorityInTx`; OPS views; `advanceDemoClock` |
| `src/store/bookings.ts` | +171/−16 | `withWriteTime` in six entry points and the revocation hook; DV-2 `visit_started`; D3 narrowing; `m07Facts`; M06/M07 mutually exclusive revocation dispatch |
| `src/store/proposals.ts` | +14 | `lapseUnbookedLiveProposalsForOrderInTx` (order system close) |
| `src/domain/visits.ts` | +203/−1 | Additive: body parsing, closing-replay bases, `'emergency'` pre-visit basis, view actions, phases, `m07ViewFields` |
| `src/domain/booking.ts` | +13 | View keys `effective_status`, `visit`, `money` |
| `src/server/routes/visits.ts` (new) | +76 | `POST /api/bookings/:id/visit/*` (12 actions); V6 `requester_restricted` → 403 |
| `src/server/routes/ops-visits.ts` (new) | +88 | OPS arrival-consent channel, desk no-show/unavailable, `GET/POST /clock`, `POST /sweep` |
| `src/server/app.ts` | +9/−2 | `now` = demo read; `realNow` = wall clock; mounts visit routes |
| `src/server/routes/ops.ts` | +6/−1 | Limiter and token use `realNow`; mounts OPS visit routes |
| `src/server/routes/ops-m02.ts` | +16/−5 | Calls `revokeAuthorityInTx` inside the M02 transaction; composed audit `at` |
| `src/server/routes/orders.ts` | +15 | STATUS codes for the new refusals |

**Tests:** 12 new integration files (`m07-api`, `m07-b2-compat`, `m07-b2-concurrency`, `m07-clock`, `m07-disputes-sweep`, `m07-incidents`, `m07-lifecycle`, `m07-no-network`, `m07-order-close`, `m07-privacy`, `m07-revocation`, `m07-time-gates`), one new unit file (`visits-b2`), two new support files (`visits-http.ts`, `visit-race-worker.ts`), and five edits in three accepted files (§3.3).

**CI:** `.github/workflows/ci.yml` windows-unit step only (+4/−1), AUTH-M07-B2-CI-3 (§3.4).

**Docs:** `CLAUDE.md`, `START_HERE.md`, `docs/master/08_ROADMAP_OPEN_ITEMS.md`, `docs/master/09_DECISION_LOG.md`, `docs/engineering/02_MILESTONES_ACCEPTANCE_v1.md`, `docs/engineering/M07_BATCH1_REPORT.md` (CI-2 row), this report.

**Not changed (verified by `git diff --name-only a63319f`):** schema, fixture, migrations, `package.json`, `package-lock.json`, `vitest.config.ts`, `playwright.config.ts`, any client/UI file, the accepted workers `booking-race-worker.ts` and `m07-race-worker.ts`, `bookings-actions.test.ts`, `m07-m06-compat.test.ts`.

## 3. Approved decisions, deviations and accepted-test edits
### 3.1 Decisions D-1…D-6 (AUTH-M07-B2) as implemented

- **D-1 (G1-D):** one effective time per mutation, `t = max(candidate, persisted high_water, MAX(bookings.updated_at), extra floors)`, computed inside the write transaction by `effectiveTimeInTx`; high-water persisted only by M07 writes. Residual: **L-B2-1**.
- **D-2:** closing actions replay by settlement (the `vst_cascade` sets `last_action='settle'`); `isClosingReplay` over `CLOSING_ACTION_BASES`.
- **D-3:** STOP and V10 act on the current state despite an older `expectedVersion`; a future version is refused.
- **D-4:** `stale_version` stays the ordinary 409; only the design's race codes are added.
- **D-5:** record-only deduplication; incidents are append-only (a repeated filing is a new row).
- **D-6:** N69 verified statically and at runtime; AT-27 is the optional `bookingId` on `POST /api/ops/sweep`.
- **Privacy:** the approved narrow `requester_restricted` disclosure has two forms: for V1 (arrive) and V4 (check-in), 409 `requester_restricted` to the authorized booking companion only (OD-B2-3); for V6 (confirm), 403 `requester_restricted` to the restricted requester (OD-M7-10). A preproduction privacy review of this disclosure remains required. Notifications only to eligible account holders; never to revoked or generation-B managers or accountless recipients (`m07-privacy`).
- **Revocation dispatch correction:** within one M02 transaction M06 and M07 handling are mutually exclusive per booking (visited bookings and their proposals go to M07 only).
- **N64 clarification:** `order_booked` while the visit is open; after the system close `stale_revision` for an old revision and `invalid_transition` for the current one.

### 3.2 Other implementation notes

- To keep the accepted N90 source scan (release-call text form) unchanged, the emergency path passes an `'emergency'` reason to the existing `preVisitBasisFor` (additive).
- `bk_freeze_proposal` blocks the M06 proposal withdrawal for a booking with a visit; the M06 proposal step is therefore not dispatched for M07-handled bookings (consistent with the dispatch correction).

### 3.3 Accepted-test edit register (six authorized; five made)

| # | File / test | Kind | Before → after |
|---|---|---|---|
| 1 | `bookings-api.test.ts` "accepted M05/M04 integration over HTTP" (≈ line 312) | setup-only | Moved the clock back to `NOW` to cancel → G2 forbids backward reads, so the cancellation part runs in a fresh, identical context at `NOW`; the same 404 → 200 discovery assertions |
| 2 | `bookings-api.test.ts` "every GET is read-only … stale and expired" (≈ line 357) | setup-only | Final projection check after moving back to `NOW` → the same projection asserted inside the forward-only loop at `NOW` |
| 3 | `bookings-privacy.test.ts` R5 summary (≈ line 196) | setup-only | Moved back to `NOW` to cancel → fresh context at `NOW`; the same confirmed → cancelled summary assertions |
| 4 | `bookings-revocation.test.ts` T9 | superseded expectation (OD-M7-23 / DV-6) | Ledger 1 row, OPS withdrawal succeeds → `charge`+`release`, visit `closed/authority_revoked`, withdrawal `visit_started`; booking row unchanged; original title kept in a comment |
| 5 | `bookings-revocation.test.ts` T9b | superseded expectation (OD-M7-23 / DV-6) | Held charge left for M07 → `charge`+`release`, visit `closed/authority_revoked`; withdrawal still refused |
| 6 | `m07-m06-compat.test.ts` (one test) | authorized, **not used** | Not superseded by the implementation; the Batch 2 compatibility evidence is in the new `m07-b2-compat.test.ts` |

`bookings-actions.test.ts` is untouched. No accepted test timeout or assertion outside rows 1–5 was changed.

### 3.4 Bounded deviation AUTH-M07-B2-CI-3 (CI command and race harness)

- **What:** the Windows CI unit step only runs `npm test -- --testTimeout=30000` (a 30 s *default* per-test budget). Explicit per-test timeouts still take precedence. Linux CI, local runs, `vitest.config.ts`, worker count and pool, the SQLite busy timeout, worker readiness deadlines, application timing, assertions and dependencies are unchanged. The Windows suite stays full and unsplit.
- **Why:** repeated Windows-only per-test timeouts (mostly on the 5 s default) in accepted and new tests (L-B2-2, run `46162140922`), and the CI-2 split-suite diagnostic (`46174193811`) that failed and was not adopted.
- **Race-harness corrections (same authorization; `m07-b2-concurrency.test.ts` and `visit-race-worker.ts` only):** all workers must reach the barrier before release, otherwise an explicit `race barrier: only N of M workers became ready` failure; worker `error`/`exit` before reporting is propagated; after release every worker must report within 20 s (shorter than the unchanged per-test `RACE_TIMEOUT`); workers are terminated and the store re-opened on every path (only over the same test's database); an unknown worker op throws. All eight races, the ×6 concurrency and the six N58 repetitions are kept; assertions on state, version, money, notifications and audit were strengthened; new harness self-tests cover a failing worker, zero readiness and partial (5 of 6) readiness.
- **This deviation does not resolve the timing issue** (§10, L-B2-2).

## 4. Clock guarantee and limitation evidence (G1-D, G2, G3, L-B2-1)
- **G2 (reads):** `readDemoNow` = max(wall + offset, persisted `high_water`, in-memory floor per Store and `reset_epoch`). Tests: `m07-clock` (never backwards within a process; restart with a backwards host clock reads ≥ high-water; reset clears the floor).
- **G1-D (writes):** one effective time per mutation inside the transaction; M06 entry points and the revocation hook use `withWriteTime`; tests show every row written by one mutation carries the same `t` and `t` ≥ every floor.
- **G3 (restart):** after a restart with a backwards wall clock, reads are at least the persisted `high_water` (`m07-clock` N61).
- **OPS clock advance (§C.6):** `POST /api/ops/clock` behind the operator check (DEMO_MODE=1 and an operator session); a named advance (validated with `Object.hasOwn`) or a booking-anchored target; a non-forward target is refused without a write (`m07-clock`).
- **Security timers** (login lockout, reset-token TTL) use `realNow` and are unaffected by the demo offset (`m07-clock`, OD-M7-22).
- **L-B2-1** (§10): inherited M02–M05 write timestamps are not covered by the floor after a restart with a backwards host clock.

## 5. Test evidence and traceability (46 Batch 2 IDs; N78–N87 unassigned)
Local final gate at `f6f1fd0` (Linux container, Node 24, Vitest 5.1.0): typecheck PASS; **Vitest 1881/1881 in 86 files** (38.1 s); **Playwright 266/266** (6.9 min); build PASS; `npm audit` 0 vulnerabilities; `git diff --check` clean. Baseline `a63319f` had 1727 Vitest tests; Batch 2 adds 154. The race file was run three consecutive times after the final harness change (19/19 each).

All 46 Batch 2 IDs of the §G catalogue are covered; N78–N87 remain **UNASSIGNED** (not used, not renumbered). B3/B4 IDs are not claimed.

| ID | Catalogue description | Test file(s) |
|---|---|---|
| N21 | Generation-B manager cannot V6/V7/V11; history readable (A1 unchanged) | `integration/m07-revocation.test.ts` |
| N22 | Unbound v6 booking cannot use money actions | `integration/m07-revocation.test.ts` |
| N23 | Revocation in each state per §C.5 | `integration/m07-revocation.test.ts` |
| N24 | Arrival consent after E → `visit_window_ended` | `integration/m07-time-gates.test.ts` |
| N25 | Check-in at E → refused | `integration/m07-time-gates.test.ts` |
| N26 | Normal check-out at G → refused (V5L applies) | `integration/m07-time-gates.test.ts` |
| N27 | Participant V1/V2/V4/V5/V11/V12 after G, before the sweep → `visit_closeout_pending` | `integration/m07-time-gates.test.ts` |
| N28 | Dispute at D → `review_window_closed` | `integration/m07-disputes-sweep.test.ts` |
| N29 | Stale action after a clock jump → specific 409 | `integration/m07-time-gates.test.ts, integration/m07-api.test.ts` |
| N30 | D3 at E, after check-out, while disputed, after re-authorization → 404 | `integration/m07-privacy.test.ts` |
| N31 | No D3 text or identity in notifications, incidents or audit | `integration/m07-privacy.test.ts` |
| N32 | M06 `/cancel` strict body unchanged | `integration/m07-api.test.ts` |
| N33 | Restricted requester: V6 → 403, V7 allowed | `integration/m07-api.test.ts` |
| N34 | No outbound network (P-18, AT-22) | `integration/m07-no-network.test.ts` |
| N41 | STOP in `arrival_confirmed` after E → `closed/recipient_stopped`, release | `integration/m07-lifecycle.test.ts` |
| N42 | STOP in `in_progress` after G and after the sweep → `needs_review`; no later payout by confirm or sweep | `integration/m07-disputes-sweep.test.ts` |
| N43 | STOP after closure → 409 `visit_closed`; incident still accepted | `integration/m07-incidents.test.ts` |
| N44 | V10 after G accepted; no outbound call (static and runtime) | `integration/m07-lifecycle.test.ts, integration/m07-no-network.test.ts` |
| N45 | Late check-out after G → `needs_review`, never `awaiting_review`; V6 refused | `integration/m07-lifecycle.test.ts` |
| N46 | STOP by the manager, the companion, or OPS for a recipient with an account → 404 | `integration/m07-lifecycle.test.ts` |
| N47 | STOP in `awaiting_review` → no auto-settle after D | `integration/m07-disputes-sweep.test.ts` |
| N48 | Arrival, arrival grant and check-in after E still refused | `integration/m07-time-gates.test.ts` |
| N49 | STOP before E with no visit produces exactly the M06 U5 rows; M06 `/consent` route unchanged | `integration/m07-lifecycle.test.ts` |
| N50 | Restricted requester disputes (200), then confirms (403); no settlement row | `integration/m07-disputes-sweep.test.ts` |
| N51 | Restricted requester's undisputed visit auto-settles at D | `integration/m07-disputes-sweep.test.ts` |
| N52 | Restricted companion: check-out → `needs_review`; V6 → 409; sweep → `needs_review` | `integration/m07-disputes-sweep.test.ts` |
| N53 | Revoked manager: dispute and confirm → 404 | `integration/m07-revocation.test.ts` |
| N55 | Open routine blocking incident blocks V6; the sweep → `needs_review` | `integration/m07-incidents.test.ts` |
| N57 | Incident after settlement has `post_settlement=1`; ledger count unchanged | `integration/m07-incidents.test.ts` |
| N58 | Incident vs confirm race ×6 → one settlement plus a post-settlement incident, or no settlement | `integration/m07-b2-concurrency.test.ts, support/visit-race-worker.ts` |
| N60 | Injected backwards wall clock: next write `at` ≥ previous; no false `bk_update_guard` failure | `integration/m07-clock.test.ts` |
| N61 | Restart with a backwards wall clock: read time ≥ persisted `high_water` | `integration/m07-clock.test.ts` |
| N62 | 100 GETs leave `demo_clock` unchanged (checksum) | `integration/m07-clock.test.ts` |
| N63 | Reset increments the epoch and clears `mem_floor`; decision time comes from writes only | `integration/m07-clock.test.ts` |
| N64 | As clarified by AUTH-M07-B2 / OD-B2-5: open booked order → 409 `order_booked`; system-closed order with a stale revision → 409 `stale_revision`; system-closed order with the current revision → 409 `invalid_transition` (original wording kept in `M07_PLAN.md` §G and the N64-CLARIFICATION record) | `integration/m07-order-close.test.ts` |
| N65 | Requester edit after the system close → refused | `integration/m07-order-close.test.ts` |
| N69 | **Static** evidence for the private helper `systemCloseOrderForVisitInTx` (not exported, first statement asserts an open transaction, exactly one call site inside `closeVisitInTx`, no other module names it); **runtime** evidence only for the enclosing transaction guard (a closing operation run outside its transaction refuses at `closeVisitInTx`'s assertion and writes nothing). The helper's own assertion is not executed directly (D-6, qualified) | `integration/m07-order-close.test.ts` |
| N70 | After the system close: booked proposal checksum unchanged; open case superseded; other live proposals lapsed | `integration/m07-order-close.test.ts` |
| N94 | Generation-B manager's incident is stored with `blocking=0`; auto-settle at D still proceeds | `integration/m07-revocation.test.ts` |
| N96 | Revoked manager without read access → the same 404 as a non-party | `integration/m07-revocation.test.ts` |
| N97 | Restricted self-recipient's incident blocks; the sweep → `needs_review` | `integration/m07-incidents.test.ts` |
| N98 | OPS for an accountless recipient blocks; OPS for a recipient with an account → 404 | `integration/m07-incidents.test.ts` |
| N99 | Restricted companion's incident blocks V6; STOP, V8r and no-show releases still succeed | `integration/m07-incidents.test.ts` |
| N100 | Restricted requester with a valid binding files a blocking incident; V6 still 403 | `integration/m07-incidents.test.ts` |
| N101 | Client-supplied `blocking` → 400 `invalid_field` | `integration/m07-incidents.test.ts` |
| N102 | Every post-settlement incident is non-blocking; ledger count unchanged | `integration/m07-incidents.test.ts` |

## 6. Replay and concurrency results
`tests/integration/m07-b2-concurrency.test.ts` (19 tests): each of the eight approved races with a controlled ordering (both orders, or sequential repeats for races 1 and 8) and as genuine worker concurrency (one SQLite connection per worker, shared barrier), in the approved order:

1. confirm ×6 (same requester, same version; one commit, five replays, D-2);
2. confirm vs dispute;
3. sweep vs dispute at D (the concurrent dispute always gets exactly `review_window_closed`);
4. sweep vs confirm at ≥ D;
5. STOP vs check-in;
6. revocation vs confirm (manager booking);
7. incident vs confirm (N58, six independent repetitions; explicit 120 s budget);
8. targeted system-side settlement attempts ×6 (AT-27).

No STOP-versus-confirm worker race was implemented.

Invariants asserted: exactly one settlement or none, never two ledger outcomes; final state and version deterministic for the winner; the loser receives a specified race code (D-4) or a replay (D-2); notifications and audit rows exactly once and in the §D.3 order where the race produces them; database coherence re-checked by re-opening the store (v7 structure checks). Harness self-tests: failing worker, 0 of 6 ready, 5 of 6 ready — each fails explicitly and runs no operation.

## 7. Revocation integration evidence
`m07-revocation` (N21–N23, N53) and the edited T9/T9b: revocation in every visit state per §C.5, inside the single M02 transaction (`ops-m02` → `revokeAuthorityInTx`), M06 and M07 handling mutually exclusive per booking; generation-B managers cannot V6/V7/V11 (history readable; A1 unchanged); unbound v6 bookings cannot use money actions; the composed M02 audit row carries the effective `at`. Revocation cases 6 and 7 timed out on Windows in `46162140922` (21,010 ms on the 5 s default; 29,506 ms against its explicit 20 s budget) and ran in 944 and 930 ms in `46174193811`. These timeouts belong to **L-B2-2**; they are not the distinct B1-L10 HTTP-concurrency finding. See §9.

## 8. Privacy and security reviews
All reviewers were **AI agents launched by this session** (CR-009 independence caveat). **No independent human review was performed.**

- **Fresh code review (CP-7):** 5 Low, 5 Info. **Fixed in `c0c5d27`:** V6 capability checked before version and state (N50, 403); a dispute after a non-confirm settlement gets the specific code; audit rows in §D.3 order; the M02 revocation audit uses the composed `at`.
- **Adversarial security review (CP-7):** no Critical, High or Medium finding; 3 Low, 4 Info; about 1,870 adversarial probes (1,754 of them actor-spoofing) were blocked as expected. **Fixed in `c0c5d27`:** L-1 (`Object.hasOwn` in the clock `advance` check); L-2 (generation-specific M06 plan: bookings bound to another authorization are excluded; unbound legacy bookings keep the accepted M06 behaviour); I-2 (incident read authority uses the effective time). **Documented only:** L-3 (append-only incidents, D-5), I-1, I-3 (L-M7-6), I-4 (ratified separate bases).
- **Documented, not changed:** append-only incidents (D-5); `proposal_lapsed` audit time (L-M7-6); the STOP vs V10 pre-start replay asymmetry (by design, D-3); precedence notes; Info items.
- **Targeted CI-3 review (harness and CI command):** Low-1 (no completion bound after barrier release; `race()` reopened via a shared `dir`) — **fixed** (20 s completion deadline; per-test `dir` capture); Low-2 (no genuine partial-readiness case) — **fixed** (5 of 6 test); Info-1 (worker-failure regex too loose) — **fixed** (`EEXIST|ENOTDIR`); other Info items noted. The CI change is confined to the windows-unit step (verified by the diff); under Vitest's documented semantics, explicit per-test timeouts take precedence over the `--testTimeout` default (no test in §9.2 reached 30 s, so the CI runs do not themselves demonstrate this).
- **Privacy:** `m07-privacy` (N31): no D3 text or identity in notifications, incidents or audit; notifications only to eligible account holders; the narrow `requester_restricted` disclosure (V1/V4 409 to the authorized companion; V6 403 to the restricted requester, §3.1).

## 9. CI evidence

### 9.1 Complete Batch 2 CI history (failed and cancelled runs preserved)

| Run | Event | Commit | Result |
|---|---|---|---|
| `46148180781` attempt 1 | push | `372497b` (CP-1) | Linux passed. **Windows unit failed** 1735/1736 in 445.31 s: accepted `migration-v4` MIG4-1 timed out at 7,695 ms (5 s default) → L-B2-2 |
| `46148180781` attempt 2 | rerun (AUTH-M07-B2-CI-1, no edit) | `372497b` | Windows unit passed 1736/1736 in 323.83 s (Case A) |
| `46151979879` | push | `f015d17` (CP-2…CP-4) | Linux passed. **Windows unit failed**: N22 scratch cleanup `EPERM` (test-support defect; the reopened store was not closed) → fixed in `56ad152` |
| `46153027348` | push | `56ad152` (with CP-5 `d19babd`) | Linux and Windows unit passed (attempt 1); Windows `npm test` 366.8 s |
| `46162140922` | push (CP-6) | `74b282f` | Linux passed. **Windows unit failed** with three per-test timeouts: `m07-migration` N92 5,701 ms (5 s default); `m07-revocation` case 6 21,010 ms (5 s default) and case 7 29,506 ms (explicit 20 s timeout). Suite 686.11 s; median per-file slowdown 1.66× against `56ad152`; the race file passed 16/16 in 39,650 ms |
| `46174193811` | push, diagnostic branch `claude/upbeat-allen-6d3vq4-ci2-diag` (`828f2a4`, AUTH-M07-B2-CI-2) | — | Linux passed. Two-phase Windows split: phase A 1857/1858 in 490.09 s (**failed**: `m07-lifecycle` "non-closing step" 5,068 ms); phase B (race file) 16/16 in 15.07 s. **Case B: not adopted**; the diagnostic branch is not merged into the M07 branch. Runner 2 vCPU AMD EPYC 9V74, 8,187 MB, image windows-2025-vs2026 20261123.321.1 |
| **`46179122749`** | **push (final checkpoint, AUTH-M07-B2-CI-3)** | **`f6f1fd0`** | **All required jobs passed, attempt 1.** Linux: Vitest 1881/1881 in 122.54 s, Playwright 266/266 in 7.9 min, build, audit. Windows unit (`--testTimeout=30000`): 1881/1881 in 86 files, **634.18 s**. Windows smoke skipped on push (by workflow design) |
| **`46180166427`** | **manual dispatch on the exact SHA** | **`f6f1fd0`** | **All three jobs passed, attempt 1.** Linux (Vitest and full Playwright, audit); Windows unit 1881/1881, **369.75 s**; Windows browser smoke 24/24 in 45.3 s |

No run was retried after AUTH-M07-B2-CI-1, and no timeout, worker or config experiment was made after AUTH-M07-B2-CI-3. Earlier Batch 1 records (`45851460130` cancelled, `45851973490` failed) remain in `M07_BATCH1_REPORT.md`.

### 9.2 Windows performance evidence at `f6f1fd0` (AUTH-M07-B2-CI-3)

- **Runner (both runs):** GitHub-hosted `windows-latest`, image windows-2025-vs2026 20261123.321.1, runner 2.338.2, Node 24.22.3 (tool cache), Vitest 5.1.0 with the default worker count. Hardware was not printed by this workflow (the CI-2 diagnostic runner on the same image had 2 vCPU and 8,187 MB).
- **Totals:** push 634.18 s, dispatch 369.75 s, the same commit, image and test count (1881 tests, 86 files). Median per-file ratio push/dispatch **1.53×** over 56 files longer than 0.5 s. For comparison: `56ad152` 366.8 s; `74b282f` 686.11 s.
- **Tests over 5 s, push run (16):**

| ms | Test | Budget |
|---|---|---|
| 27,573 | `m07-api` matrix "B awaiting review — p-chen" | explicit 120 s |
| 17,399 | `bookings-http-concurrency` SAME key | explicit 180 s |
| 17,270 | `m07-api` matrix "B awaiting review — p-li-daughter" | explicit 120 s |
| 15,862 | `bookings-http-concurrency` DIFFERENT keys | explicit 180 s |
| 12,984 | `m07-time-gates` "V5 check-out at G (N26)" | **default (30 s on Windows)** |
| 12,710 | `m07-api` matrix "A arrived — p-chen" | explicit 120 s |
| 12,416 | `m07-time-gates` "V5L at G" | **default** |
| 10,327 | `bookings-actions` role boundaries | explicit 240 s |
| 8,483 | `bookings-http-concurrency` 201/409 | explicit 120 s |
| 8,242 | `m07-api` matrix "A arrived — p-wang" | explicit 120 s |
| 7,675 | `m07-time-gates` "V5 check-out just after G (N26)" | **default** |
| 7,548 | `m07-api` matrix "A scheduled, before A — p-chen" | explicit 120 s |
| 6,751 | `m07-time-gates` "V11 no-show just before S+30" | **default** |
| 6,260 | `m07-api` matrix "A scheduled, before A — p-wang" | explicit 120 s |
| 5,889 | `m07-b2-concurrency` PARTIAL readiness (includes its 5 s readiness deadline by design) | explicit 60 s |
| 5,589 | `m07-b2-concurrency` six independent N58 races | explicit 120 s |

- **Outliers:** four default-budget `m07-time-gates` tests (6.8–13.0 s) passed only because of the 30 s Windows default; in the dispatch run the whole file took 8.0 s against 59.1 s in the push run, and no default-budget test exceeded 5 s. Dispatch run: only five tests over 5 s, all with explicit budgets (`bookings-http-concurrency` ×3 at 16.7, 16.2 and 7.1 s; `bookings-actions` role boundaries 6.0 s; PARTIAL readiness 5.4 s).
- **Previously failed tests (push run):** `m07-migration` N92 and `migration-v4` MIG4-1 sub-tests each under 300 ms (files 11.2 s and 16.6 s); `m07-revocation` case 6 466 ms, case 7 795 ms; `m07-lifecycle` "non-closing step" 619 ms. All passed in both runs.
- **Failures:** none in either run. B1-L10 (`bookings-http-concurrency` `[201, 500]`) did not recur.
- **Interpretation:** the same commit took 1.7× as long in one run as in the other on the same image, which supports a runner-side variance (L-B2-2), but the cause is **not established**. The 30 s default absorbs the observed variance; it **does not resolve** it.

## 10. Limitations (carried forward and new)

**Carried forward, unchanged and still binding:** L-M7-1…L-M7-12 (classroom only; `M07_PLAN.md` §H); B1-L3 and B1-L4 (accepted classroom-only residuals; remediation mandatory before any public launch or real financial operations); **B1-L10** (unresolved `bookings-http-concurrency` reliability finding; cause unconfirmed; it did not recur in any Batch 2 run, which does not show it is fixed); **B1-L11** (Windows migration-test timing; distinct from B1-L10); A1 (Medium, classroom only); the M06 D3 scheduled-end cutoff (narrowed further by Batch 2, never widened); all inherited M02–M06 deviations and limitations. O-05/O-06 stay OPEN (timing and cancellation values illustrative). M01 AC8 stays PENDING.

**New in Batch 2:**

- **Design residuals documented in review, not changed:** append-only incidents mean a repeated filing creates a new row (D-5); the `proposal_lapsed` audit time follows L-M7-6; STOP (D-3) and V10 differ on pre-start replay by design.

- **L-B2-1 (D-1, classroom only):** inherited M02–M05 write timestamps (no monotonic SQL guard) are not covered by the G1-D floor after a restart with a backwards host clock.
- **L-B2-2 (verification infrastructure; AUTH-M07-B2-CI-1):** Windows test execution times vary materially between runs, and several unrelated accepted tests have exceeded their execution budgets.
  - **Event:** push CI `46148180781` on `372497b` (CP-1), attempt 1. Windows unit failed 1735/1736 in 445.31 s: the accepted `migration-v4.test.ts` MIG4-1 timed out at 7,695 ms (5 s default).
  - **Same test elsewhere:** 817 ms and 749 ms in earlier runs; 923 ms in the authorized no-edit rerun.
  - **Authorized rerun:** attempt 2 of the same run, on the same commit `372497b`. It passed 1736/1736 in 323.83 s, on the same image (windows-2025-vs2026 20261111.635), runner version 2.338.2, Node 24.22.3 and Vitest 5.1.0.
  - **Slowdown:** median common-file slowdown against the baseline run `45877137172` (`a63319f`, 314.88 s) was 1.32× in attempt 1 and 1.05× in attempt 2. Attempt 1 outliers included `ops.test.ts` (1.6 s → 18.5 s), `order-discoverable` (1.1 s → 8.6 s) and `bookings-lifecycle` (2.2 s → 12.0 s). Files that CP-1 cannot affect (`m07-sql-guards`, `m07-cascade`, the migration suites) were also slower.
  - **Local check:** comparative full-suite runs showed no systematic CP-1 slowdown (73 common files: 76.7 s at base, 75.6 s at head).
  - **Cause:** the evidence does not establish a root cause. The logs expose no resource telemetry. Cross-referenced with B1-L10 and B1-L11; the causes are not claimed to be identical.
  - **Changes:** no accepted test timeout, global timeout, concurrency, workflow or runner setting was changed.
  - **Scope:** the passing rerun demonstrates passing behaviour on that attempt only, not the elimination of the timing issue.
  - **Later events:** CP-6 push `46162140922` failed with three per-test timeouts (N92 and revocation case 6 on the 5 s default; revocation case 7 against its explicit 20 s timeout); the CI-2 split diagnostic `46174193811` failed in phase A (`m07-lifecycle` 5,068 ms) and was not adopted.
  - **AUTH-M07-B2-CI-3 (bounded deviation):** Windows CI only runs with a 30 s default per-test budget (§3.4). With it, push `46179122749` and dispatch `46180166427` on `f6f1fd0` passed, at 634.18 s and 369.75 s respectively. The 1.7× spread on identical code is itself evidence that the variance persists. **L-B2-2 remains open; the timing issue is not claimed fixed.** A recurrence beyond 30 s, or any failure, must be reported without retry or further budget change.


## 11. Excluded scope
Not implemented and not authorized: Batch 3 (V8p, V8r, V15, moderator queue), Batch 4 (UI, W1–W10 runbook), visual redesign, M08+; schema, fixture, migration and dependency changes; real payments, notifications or emergency operations (all mock, no outbound network — N34, N44); a PR, a merge, `main`, deployment; any access to the original Windows M02 installation, database or backups. **ACC-M07-B2 is not recorded here**; it is a separate owner decision. W1–W10 remain mandatory for final ACC-M07.

## 12. Owner acceptance (ACC-M07-B2, 2026-11-29, Beijing time)

**M07 Batch 2 is FORMALLY ACCEPTED** for the fictional, isolated, local-only classroom prototype, subject to the documented limitations and the documentation corrections below. **M07 as a whole is NOT accepted.**

- **Accepted baseline:** tested code/configuration `f6f1fd0c4bce8cc5021d8a55b41464abbb410f3f`; documentation close-out `eab189bec71ea7cb4c77394c85e67b5db72f47ab`; branch `claude/upbeat-allen-6d3vq4`; `main` = `0d49d62d803cf48317cd8aa7a4f181fea8cad2c7` (unchanged).
- **Accepted evidence:** local Vitest 1881/1881 (86 files), Playwright 266/266, typecheck, build, audit and diff checks; +154 Vitest tests against Batch 1; race harness 19/19 in three consecutive runs; all 46 Batch 2 IDs covered; N78–N87 unassigned; push CI `46179122749` passed; manual dispatch `46180166427` on the exact SHA passed all three jobs (Windows smoke 24/24); **documentation CI `46181259290` (`eab189b`) passed** (Linux incl. Playwright; Windows unit; Windows smoke skipped on push).
- **Approved implementation and deviations:** OD-B2-1…OD-B2-5; D-1…D-6 (bounded G1-D clock integration; settlement-based exact replay; narrow STOP and V10 stale-version exceptions; approved conflict precedence; record-only deduplication and append-only incidents; targeted OPS sweep for AT-27); generation-specific composed revocation; D3 narrowing; the N64 clarification; the qualified N69 verification; five accepted-test edits from the six authorized locations (the `m07-m06-compat.test.ts` edit stays unused). AUTH-M07-B2-CI-1, CI-2 (the unsuccessful isolation experiment, not adopted) and CI-3 are ratified as executed. **The 30 s Windows CI default remains approved; no further change to test execution budgets or scheduling is authorized.**
- **Review dispositions:** accepted as documented in §8 for the classroom prototype.
- **Limitations carried forward:** L-B2-1; **L-B2-2 OPEN** (Windows timing variability not diagnosed or eliminated); B1-L3 and B1-L4 (mandatory preproduction remediation); B1-L10 and B1-L11 unresolved (the final passing runs do not establish their resolution); L-M7-1…L-M7-12; all applicable inherited M02–M06 limitations and deviations; A1 (classroom only); the approved narrow privacy disclosure; the append-only incident replay limitation; the pre-start STOP/V10 replay asymmetry; the inherited audit-timestamp limitation (L-M7-6). O-05 and O-06 stay OPEN; M01 AC8 stays PENDING.
- **INDEPENDENT HUMAN REVIEW NOT PERFORMED — OPTIONAL FOR M07 CLASSROOM PROTOTYPE UNDER CR-009 — REQUIRED BEFORE REAL PUBLIC LAUNCH.**

### 12.1 Documentation corrections applied in the acceptance commit

- **A.** §6 race inventory replaced by the approved order (confirm ×6; confirm vs dispute; sweep vs dispute at D; sweep vs confirm; STOP vs check-in; revocation vs confirm; incident vs confirm ×6 (N58); targeted system-side settlement ×6 (AT-27)). The earlier text listed a STOP-versus-confirm race that was not implemented.
- **B.** §9.2: the N58 six-repetition test budget is explicit 120,000 ms (was shown as 60 s). The test is unchanged.
- **C.** §9.1, §10 (L-B2-2) and §3.4: the CP-6 failures are N92 and revocation case 6 on the 5 s default and revocation case 7 against its explicit 20 s timeout (all three were previously called default-budget). The same misclassification in the AUTH-M07-B2-CI-2 row of `09_DECISION_LOG.md` is left as written there and corrected by the ACC-M07-B2 row.
- **D.** §3.1 and §8: the V1/V4 409 `requester_restricted` disclosure to the authorized booking companion is distinguished from the V6 403 `requester_restricted` to the restricted requester; the preproduction privacy-review requirement is kept.
- **E.** §7: the revocation case 6 and 7 timeouts are attributed to L-B2-2, not to B1-L10.
- **F.** §5: the N64 traceability entry now states the clarified expectations; the original wording stays in `M07_PLAN.md` §G and the N64-CLARIFICATION record.
- **G.** §5: N69 now distinguishes the static evidence for the private helper from the runtime evidence of the enclosing transaction guard.
- **Other transcription corrections:** §1 push grouping (not every commit was pushed individually); §4 G3 is the restart guarantee (the OPS advance is separate, behind the operator check, not an OPS token) and the security-timer evidence is in `m07-clock`; §8 code-review and security-review fixes are attributed to the correct review, the security review's ~1,870 blocked probes are stated as reported, and the CI-3 review statement is limited to the diff and Vitest's documented timeout precedence; §9.1 notes that `46153027348` also carried CP-5 `d19babd`.

### 12.2 Procedural deviations recorded (no historical evidence deleted or rewritten)

- **PD-B2-1:** the race-harness corrections were prepared in the working tree (and stashed) before AUTH-M07-B2-CI-3 authorized them. They were not committed or pushed before that authorization, and were then reviewed and tested under it.
- **PD-B2-2:** during Batch 2, a few read-only `gh api` calls were used to poll CI run and job status, although `gh` is reserved for search in this environment. They only read status; GitHub actions such as reruns and dispatches went through the GitHub tools.

### 12.3 Exclusions (not authorized by this acceptance)

Batch 3 planning or implementation; Batch 4; the moderator queue, moderator settlement and incident triage; UI changes; M08+; a PR, a merge, any change to `main`, deployment; real payments, notifications or emergency calls; any access to the original Windows M02 installation, database or backups. **W1–W10 remain mandatory before final ACC-M07.** The next gate is a separate AUTH-M07-B3.
