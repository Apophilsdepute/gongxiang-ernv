# M07 implementation report — visits, cancellation, dispute and simulated settlement

**Status (2026-12-01, Beijing time):** Batches 1–4 formally accepted (ACC-M07-B1, ACC-M07-B2, ACC-M07-B3, ACC-M07-B4, all conditional); **M07 as a whole NOT accepted** — final ACC-M07 additionally requires the owner's Windows W1–W10 (`M07_WINDOWS_RUNBOOK.md`), which are **pending**.

**INDEPENDENT HUMAN REVIEW NOT PERFORMED — OPTIONAL FOR M07 CLASSROOM PROTOTYPE UNDER CR-009 — REQUIRED BEFORE REAL PUBLIC LAUNCH.**

This is the consolidated M07 report required by `M07_PLAN.md` §F (B4: "implementation report, security notes"). It summarizes and links the batch reports, which hold the detailed evidence; nothing here restates or replaces their records.

## 1. Design and batches

- **Design:** `M07_PLAN.md` (`5474b9f`; OD-M7-1…32; DV-1, DV-2, DV-4…DV-8; L-M7-1…12; CR-009).
- **Branch:** `claude/upbeat-allen-6d3vq4`; `main` = `0d49d62` (M06; unchanged by M07).

| Batch | Scope | Tested code | Report | Status |
|---|---|---|---|---|
| B1 | Pure domain rules, fixture-v7 schema and SQL guards, hybrid settlement cascade, v6→v7 migration | `8078334` | `M07_BATCH1_REPORT.md` | ACC-M07-B1 (conditional) |
| B2 | Visit lifecycle V1–V7, V5L, V10–V14, STOP, settlement engine, disputes, incidents, sweep, composed revocation, demo clock (G1-D/G2/G3), HTTP routes | `f6f1fd0` | `M07_BATCH2_REPORT.md` | ACC-M07-B2 (conditional) |
| B3 | V8p/V8r moderator resolution, V15 incident triage/close, moderator queue | `0487af3` | `M07_BATCH3_REPORT.md` | ACC-M07-B3 (conditional) |
| B4 | Minimum bilingual UI (visit sheet, OPS visit desk, moderator queue, notices), `GET /api/me/notifications`, browser verification, runbook | `8c867ac` (after FIX-1, FIX-2 and CI-1; `M07_BATCH4_REPORT.md` §8) | `M07_BATCH4_REPORT.md` | ACC-M07-B4 (conditional; docs close-out `cb65896`) |

## 2. What a classroom demo can now show

1. A normal visit with the simulated clock: arrival → the recipient's own arrival confirmation → check-in → check-out → requester confirmation → mock payout.
2. Arrival refusal (the recipient refuses; check-in is impossible; mock release).
3. Recipient STOP and the simulated emergency, with the demo warning; structured incident reports.
4. Dispute → moderator → binary payout or release; urgent incidents first; triage and close.
5. Automatic settlement only after the review deadline **and** an explicit OPS sweep.
6. No-show, recipient unavailable, late cancellation (M06), revocation and re-authorization.
7. Simulated in-app notices, clearly labelled as not sent by SMS or WeChat.

## 3. Verification summary

Per batch: typecheck, full Vitest, full Playwright, build, audit, `git diff --check`, inventory and changed-file comparisons, fresh AI code and adversarial security reviews, Linux and Windows CI, a manual dispatch with Windows browser smoke, and a documentation close-out CI. Exact counts, runs and dispositions are in each batch report.

Batch 4 final evidence on tested code `8c867ac`: Vitest 1941/1941, Playwright 312/312 (46 M07 runs: zh/en × 375/1280, including the moderator desk under ×1–1.25 font stress), Windows smoke 26. Two CI-found moderator-desk layout defects were corrected with scoped CSS only (AUTH-M07-B4-FIX-1: the accepted M03 case rows; AUTH-M07-B4-FIX-2: the M07 decision buttons). One push CI attempt failed without a runner and was re-run once on the same SHA under AUTH-M07-B4-CI-1. See `M07_BATCH4_REPORT.md` §8.

## 4. Limitations and open items

See `M07_SECURITY_NOTES.md` §3 and each batch report. O-05 and O-06 (timing and cancellation values) remain **OPEN**: every M07 duration is illustrative. M01 AC8 (projector check) remains **PENDING**. Owner W1–W10 remain **pending**.
