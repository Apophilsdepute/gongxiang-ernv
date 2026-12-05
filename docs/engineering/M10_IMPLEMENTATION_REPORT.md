# M10 implementation report — favorites, recurring plans, reviews, enforcement, appeals

**Status:** Batches 1, 2 and 3 accepted (ACC-M10-B1, ACC-M10-B2, ACC-M10-B3 on 2026-12-05, classroom-demo scope). Owner Windows W1–W10 (WIN-M10-EVID) and final ACC-M10 are **pending**; M10 as a whole is not accepted. `main` = `5c97471` (unchanged). **INDEPENDENT HUMAN REVIEW NOT PERFORMED — OPTIONAL FOR THE M10 CLASSROOM PROTOTYPE UNDER CR-012 — REQUIRED BEFORE REAL PUBLIC OPERATION.**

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

## 5. Owner Windows acceptance
`docs/engineering/M10_WINDOWS_RUNBOOK.md` (W1–W10; W2 step 4 corrected under AUTH-M10-WIN-RUNBOOK-CORRECTION). **Pending; not executed by the implementing agent.** It is required before final ACC-M10.
