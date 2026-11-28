# M07 Batch 2 Report — visit lifecycle, settlement engine, disputes, incidents, revocation and HTTP API (AUTH-M07-B2)

**Status (2026-11-28, Beijing time): IN PROGRESS (skeleton written at CP-0); NOT ACCEPTED.** This report will present Batch 2 for the separate owner decision **ACC-M07-B2**. It is not an acceptance. Batch 3 and later stay **not authorized**, as do a PR, a merge, `main`, deployment, M08+ and any access to the original Windows M02 installation, database or backups.

**INDEPENDENT HUMAN REVIEW NOT PERFORMED — OPTIONAL FOR M07 CLASSROOM PROTOTYPE UNDER CR-009 — REQUIRED BEFORE REAL PUBLIC LAUNCH.**

- **Scope:** a fictional, isolated, local-only classroom prototype.
- **Authoritative design:** `docs/engineering/M07_PLAN.md` (`5474b9f`), Execution plan Revision 2, and the AUTH-M07-B2 decisions D-1…D-6 recorded in `docs/master/09_DECISION_LOG.md`.
- **Baseline:** `a63319fd8a2e5b1b069cb4ee280e9bb940298a7c` (ACC-M07-B1 valid; CI-2 push CI `45877137172` passed). `main` = `0d49d62` (unchanged).

## 1. Commits and parent chain
*(to be completed)*

## 2. Changed-file register
*(to be completed)*

## 3. Approved decisions, deviations and accepted-test edits
*(to be completed: D-1…D-6, N64 clarification, the six accepted-test edits with before/after, the Batch 2 supersession evidence)*

## 4. Clock guarantee and limitation evidence (G1-D, G2, G3, L-B2-1)
*(to be completed)*

## 5. Test evidence and traceability (46 Batch 2 IDs; N78–N87 unassigned)
*(to be completed)*

## 6. Replay and concurrency results
*(to be completed)*

## 7. Revocation integration evidence
*(to be completed)*

## 8. Privacy and security reviews
*(to be completed)*

## 9. CI evidence
*(to be completed)*

## 10. Limitations (carried forward and new)
*(full register to be completed)*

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


## 11. Excluded scope
*(to be completed)*
