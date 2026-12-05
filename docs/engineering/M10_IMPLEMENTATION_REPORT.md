# M10 implementation report — favorites, recurring plans, reviews, enforcement, appeals

**Status:** **M10 FORMALLY ACCEPTED (ACC-M10, 2026-12-05, Beijing time), classroom-demo scope.** Batches 1, 2 and 3 accepted (ACC-M10-B1, ACC-M10-B2, ACC-M10-B3); owner Windows W1–W10 all PASS (WIN-M10-EVID, owner-reported). Accepted implementation `28e3fc1`. Not merged: `main` = `5c97471` (unchanged); a PR and merge need a separate owner authorization. Not production readiness. **INDEPENDENT HUMAN REVIEW NOT PERFORMED — OPTIONAL FOR THE M10 CLASSROOM PROTOTYPE UNDER CR-012 — REQUIRED BEFORE REAL PUBLIC OPERATION.**

## 1. Design and governance
- Plan: `docs/engineering/M10_PLAN.md` (ACC-M10-PLAN; OD-M10-1…33; clarifications §Q).
- Decision log: `docs/master/09_DECISION_LOG.md` (AUTH/ACC-M10-*).

## 2. Batches
| Batch | Scope | Tested code | Report | State |
|---|---|---|---|---|
| 1 | Pure domain, fixture-v10 (13 STRICT tables), verified v9→v10 migration, second moderator, reset | `5b3174b` | `M10_BATCH1_REPORT.md` | Accepted (ACC-M10-B1) |
| 2 | Enforcement ledger and recomputation, signals, moderator enforcement, favorites, rebook, recurring plans, double-blind reviews, appeals, notices | `7eb2023` | `M10_BATCH2_REPORT.md` | Accepted (ACC-M10-B2) |
| 3 | Q1 appeal predicate, G1–G5 read contracts, companion offers (Q2); the bilingual client (nine screens, entries); E1–E11 | `28e3fc1` (`28e3fc1867faed592d798536d0ec489a496c50f0`) | `M10_BATCH3_REPORT.md` §1–§2 | Accepted (ACC-M10-B3; documentation checkpoint `2180b1a`) |

## 3. Evidence at the Batch 3 tested code
- Typecheck and build passed.
- Vitest 2512/2512.
- Playwright 476/476: 432 accepted and 44 new. Local runs used a browser-build substitution (headless shell build 1243 in place of the pinned 1255); they are not exact pinned-browser verification. See `M10_BATCH3_REPORT.md` §1.3.
- CI and the Windows smoke results: `M10_BATCH3_REPORT.md` §1.7.

## 4. Limitations
All binding, as listed in the batch reports. The inherited Windows payment HTTP 500 (FC-B2-1) remains unresolved. See `M10_SECURITY_NOTES.md`.

## 5. Owner Windows acceptance (WIN-M10-EVID, 2026-12-05, Beijing time)
`docs/engineering/M10_WINDOWS_RUNBOOK.md` (W1–W10; W2 step 4 corrected under AUTH-M10-WIN-RUNBOOK-CORRECTION, checkpoint `09c357e`). **All ten checks PASS, executed and reported by the owner** in `C:\gx-m10-sandbox`, port 8800 (Node.js v24.22.3, Git 2.56.1.windows.1), W1 from `main` `5c97471` (fixture-v9) to `28e3fc1` (fixture-v10). Not executed, observed or independently verified by the implementing agent; no screenshots or logs claimed. W10 rests on the owner's explicit PASS and completed main checklist, not on separately recorded layout checkbox results. Original installations, previous sandboxes, databases and backups untouched (owner statement). Results and observations: runbook §5.

## 6. Final acceptance (ACC-M10, 2026-12-05, Beijing time)
M10 is formally accepted for the isolated, fictional classroom-demo scope.

| Evidence | Result |
|---|---|
| Vitest | 2512/2512 |
| Playwright | 476/476 (local runs used the browser-build substitution; CI used the pinned browser) |
| Windows smoke | 42/42 (manual dispatch `47516289816`) |
| Owner Windows W1–W10 | 10/10 PASS (WIN-M10-EVID) |
| CI on the accepted implementation | push `47514514581`, dispatch `47516289816`, passed on attempt 1; the failed push CI `47511382899` on `a30a3d4` stays in the record |
| Documentation CI | `47517954840` (`2180b1a`), `47534406048` (`09c357e`), passed on attempt 1 |
| Accepted implementation | `28e3fc1` (`28e3fc1867faed592d798536d0ec489a496c50f0`) |

Every Batch 1–3 disposition stays binding. In particular:
- **FC-B2-1 remains unresolved.** The passing runs do not establish that the intermittent Windows payment HTTP 500 (L-B2-2, B1-L10, L-M8-16) is fixed.
- **D-M10-B2-2** keeps its conditional disposition.
- **L-M10-B3-3 and L-M10-B3-4** keep their conditional pre-public-operation dispositions.
- **N131–N134** remain deferred (neither satisfied nor cancelled).
- **CR-012** remains open: independent human review is required before real public operation; AI review does not substitute for it.
- All inherited limitations, the documented CI failures and the browser-verification exceptions are preserved.

This is classroom-demo acceptance, not production-readiness approval, security certification or deployment authorization. Not authorized: a PR, a merge or any change to `main`; rewards foundations; comprehensive visual integration; external integrations; deployment.

## 7. Proposed PR and merge procedure (for separate owner authorization; not authorized)
Following the M09 precedent (MERGE-M09, PR #12):
1. Open one PR `claude/clever-wozniak-xqrc94` → `main` with the head at the ACC-M10 documentation checkpoint. `main` `5c97471` is an ancestor of the branch (no rebase, no conflicts expected); the diff touches no `package.json`, lockfile or workflow.
2. PR CI must pass all three jobs (Linux Vitest and Playwright; Windows unit; Windows smoke, which runs on PRs into `main`). On a failure: report it; no rerun without authorization.
3. Merge with a **normal merge commit**, guarded on the head SHA (no squash, no rebase); keep the feature branch.
4. Verify the merged tree equals the accepted head, and that every non-documentation file is identical to `28e3fc1`.
5. `main` push CI, then one manual dispatch on the merge commit (all three jobs).
6. Isolated post-merge verification on disposable databases in temporary directories (fixture-v9 → v10 upgrade with backup, data preservation, reset, loopback only); no owner installation is touched.
7. A documentation-only MERGE-M10 commit recording the PR, merge commit, CI and verification.
