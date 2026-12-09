# Unresolved concurrency inventory (for the final merge and deployment decision)

Prepared under ACC-RW-B2 §D (2026-12-06, Beijing time). **This is a record, not a diagnosis or a fix.** Nothing here changes application code, the database configuration (busy timeout, journal mode, transaction policy), retries, test budgets, assertions, worker counts, isolation or CI. Every failure stays in the record, and none is waived.

## 1. Open findings

| Id | What is observed | Status | Where recorded |
|---|---|---|---|
| **FC-B2-1** | Concurrent booking creation and payment on Windows occasionally answer HTTP 500 `server_error`, instead of the defined 409, or 200 for an idempotent replay | **Open.** Cause and the invariants after a failed iteration are unverified. A lock wait beyond the 2 s busy timeout was shown to produce this answer with nothing written: a possible explanation, not a diagnosis | M09 merge record; `WINDOWS_CI_STABILIZATION_1.md` §6.3 item 9 |
| **N51** | A wrong outcome (`'thrown'` instead of `'incoming_request_pending'`) in an M08 concurrency test on Windows | **Open**, distinct from FC-B2-1 | §6.3 item 1 |
| **L-M8-16** | The M08 "eight parallel sends" test: several workers throw `database is locked` on Windows | **Open.** Recurred in the sixth and seventh failures. Diagnostics added (`RW_B2_REPORT.md` §3.3) | M08 Batch 1 report §11.5; §6.3 items 6–7 |
| **Eighth failure** | M05 `proposals-concurrency.test.ts:148`: at least one of ten parallel creates threw; the exception was **not captured** | **Open.** Recurred as the twelfth failure (§6.3 item 12), where the instrumentation captured `database is locked` at `BEGIN` acquisition in 9 of 10 workers; whether the eighth failure had the same cause is unknown. Not classified as `SQLITE_BUSY`. M05 worker instrumentation prepared (`RW_B2_REPORT.md` §3.3c) | §6.3 item 8 |
| **L-B2-2** | Windows timing variance: accepted tests exceed their budgets intermittently | **Open**; cause not established. Recurred in the tenth and eleventh failures (accepted M08 migration tests) and the thirteenth (the accepted RW-B3 in-place rebuild, 64.4 s / 60 s); the fourteenth (accepted `m08-migration.test.ts:162`, 27.3 s / 20 s, and `rw-watermark.test.ts:121`, 24.5 s / 20 s) | M07 Batch 2 report; §6.3 items 2–5, 10, 11, 13 and 14 |
| **B1-L10 (M07)** | An unresolved reliability finding from M07 Batch 1; lock contention a hypothesis only | **Open** | ACC-M07-B1 |
| **B1-L11** | After an automatic rollback (SQLITE_FULL, IOERR, NOMEM), the explicit `ROLLBACK` can mask the original error | Pre-existing; open | M05 Batch 1 report |

## 2. Hosted Windows failure history (all preserved)

| # | Run | Commit | Test | Kind |
|---|---|---|---|---|
| earlier | M06 dispatch `45360864698` (attempt 1) | `a2ae6c7` | `bookings-concurrency` (M06 Batch 1) | timeout (rerun passed) |
| earlier | M07 push `46148180781` (attempt 1) and later runs | — | MIG4-1 and others | timeouts (L-B2-2) |
| earlier | M08 dispatch `46823382733` (attempt 1) | `6b5037e` | `m08-concurrency.test.ts:121` | assertion (L-M8-16) |
| earlier | M09 documentation CI `47186024274` (attempt 1) | — | `bookings-privacy` leak scan | timeout (L-B2-2) |
| earlier | M09 `main` CI `47209597191` (attempt 1) | `a25591d` | `bookings-http-concurrency.test.ts:107` | HTTP 500 (FC-B2-1) |
| 1 | `47618932775` | `b8edd1f` | `m08-concurrency` | N51, wrong outcome |
| 2 | `47620891166` attempt 1 | `25c1317` | `m08-migration:232` | timeout |
| 3 | `47620891166` attempt 2 | `25c1317` | `m07-notifications` | timeout |
| 4 | `47625624188` | `7d34e97` | `m07-incidents:167` | timeout |
| 5 | `47628107150` | `f13c403` | `m07-revocation:133` | timeout |
| 6 | `47644313637` | `a452e3e` | `m08-concurrency.test.ts:121:176` | assertion, `database is locked` |
| 7 | `47667800998` | `20ff0ac` | `m08-concurrency.test.ts:121:176` | assertion, `database is locked` |
| 8 | `47672528493` | `788f6c7` | `proposals-concurrency.test.ts:148:59` | assertion, exception unknown |
| 9 | `47674624042` (manual dispatch) | `788f6c7` | `bookings-http-concurrency.test.ts` ×2 | HTTP 500 (FC-B2-1); exceptions unknown |
| 10 | `47682222928` | `232fd4f` (code `8017baa`) | `m08-migration.test.ts:213` (accepted, 21.9 s / 20 s) and `rw-b3-presentation.test.ts:156` (new, 63.9 s / 60 s) | two timeouts (L-B2-2 class); no functional assertion failure |
| 11 | `47694504147` | `7889dd1` (code `7c05659`) | `m08-migration.test.ts:232` (accepted, 20.8 s / 20 s) | timeout (L-B2-2 class); no functional assertion failure; narrow classroom exception at ACC-RW-B3 |
| 12 | `48016335870` | `234e731` | `proposals-concurrency.test.ts:150` (accepted M05; the eighth failure's test) | assertion: 9/10 workers `database is locked` at `BEGIN` acquisition (~3 s); captured by the instrumentation |
| 13 | `48075738115` | `536966d` | `rw-b3-presentation.test.ts:125` (accepted RW-B3, 64.4 s / 60 s) | timeout (L-B2-2 class); no functional assertion failure |

The numbered rows are the list in `WINDOWS_CI_STABILIZATION_1.md` §6.3. "Earlier" rows come from the milestone records cited in the status paragraphs.

## 3. What is and is not known

- **Known:**
  - Every recorded concurrency failure is on the hosted Windows runner.
  - The same suites pass on hosted Linux, locally, and on the owner's physical Windows machine (2615/2615 at `788f6c7`, WIN-RW-B2-EVID).
  - The M08 failures threw `database is locked`.
  - Probes show this stack reports a lock wait at about 2 s, at `BEGIN` or at `COMMIT`.
- **Not known:**
  - the exception behind the eighth and ninth failures;
  - whether any failed iteration left an inconsistent state (the failed tests neither show that duplicate charges or corrupted data occurred nor prove their absence);
  - whether the findings share a cause. **No connection between them is proven.**

## 4. For the final merge and deployment decision (not authorized now)

1. A disposition of each open finding in §1, by the owner.
2. Whether to push the prepared M05 instrumentation, so that a later recurrence of the eighth failure captures its exception.
3. Whether to instrument the FC-B2-1 HTTP path (the server-side 500 is not logged in test output) before any multi-user deployment.
4. Whether the concurrency design (busy timeout, journal mode, transaction policy) needs a reviewed change before real multi-user operation. **This is a design decision, not a test change.**
5. CR-012: an independent human review before real public operation, as already required.

Note (2026-12-09): the fifteenth hosted Windows failure (`48259157413`, `vi3-assets.test.ts:73`) is a deterministic path-separator defect in a test, **not** a concurrency or timing finding. It is listed in `WINDOWS_CI_STABILIZATION_1.md` §6.3 item 15 only for continuity of numbering. No entry in this inventory changes. Corrected locally in `cf4583b` (AUTH-VI-3-PORTABILITY-FIX-1); not yet verified on hosted Windows.

Note (2026-12-09): the sixteenth hosted Windows failure (`48336386260`, push on `6d6157b`) has three timeouts in the L-B2-2 class (RW-B3 part-way rebuild, MIG-10, M07 N33) and one documentation-hygiene defect, not a concurrency finding (`WINDOWS_CI_STABILIZATION_1.md` §6.3 item 16). No entry in this inventory changes; every finding stays open.
