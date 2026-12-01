# M07 implementation report — visits, cancellation, dispute and simulated settlement

**Status (2026-12-01, Beijing time):** **M07 FORMALLY ACCEPTED as a whole (ACC-M07, 2026-12-01; §6)** for the isolated, fictional classroom prototype only. Batches 1–4 accepted (ACC-M07-B1…B4, all conditional; still valid). Owner Windows W1–W10 **PASSED (owner-reported)**. Not production security certification, approval for real transactions or authorization for public deployment.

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

See `M07_SECURITY_NOTES.md` §3 and each batch report. O-05 and O-06 (timing and cancellation values) remain **OPEN**: every M07 duration is illustrative. M01 AC8 (projector check) remains **PENDING**. Owner W1–W10 **PASSED (owner-reported; §5)**.

## 5. Owner Windows verification (WIN-M07-EVID)

All ten checks are **owner-reported**: the project owner personally executed them on Windows in the isolated sandbox `C:\gx-m07-sandbox`, with W1 starting from the accepted M06 commit `0d49d62d803cf48317cd8aa7a4f181fea8cad2c7` (fixture-v6) and the M07 application at the tested code `8c867acfb7a8452d0885908a796d7a13f83b74da`. The implementing agent did not run, observe or independently verify any Windows step and holds no Windows screenshots, logs or databases; none is claimed here.

| Check | Scope | Owner-reported result | Owner note |
|---|---|---|---|
| W1 | Database migration (fixture-v6 → fixture-v7), backup and data preservation | **PASS** | — |
| W2 | Normal visit lifecycle, arrival consent, completion, settlement and simulated notifications | **PASS** | The owner temporarily opened the wrong application version; reopening the correct M07 sandbox resolved it. No application defect was identified. |
| W3 | Accountless elderly recipient arrival consent (OPS simulation) | **PASS** | The owner additionally performed check-in after the successful arrival consent; it succeeded and does not invalidate the check. |
| W4 | Arrival refusal and simulated refund | **PASS** | — |
| W5 | Dispute handling, moderator privacy and resolution | **PASS** | — |
| W6 | Deadline-based settlement and idempotency | **PASS** | — |
| W7 | Duplicate check-out and replay protection | **PASS** | — |
| W8 | No-show, late cancellation and emergency simulation | **PASS** | — |
| W9 | Family authorization revocation and restricted re-authorization | **PASS** | — |
| W10 | Reset, English interface, mobile and desktop layouts, FIX-1 and FIX-2 | **PASS** | — |

- **Owner statements:** the original M02 installation, its database and its backups remained untouched; the M05 and M06 sandboxes remained untouched.
- **L-B4-8:** the owner's W10 requirement is satisfied (owner-reported).

## 6. Final owner acceptance (ACC-M07, 2026-12-01, Beijing time)

**M07 is FORMALLY ACCEPTED in its entirety** within the authorized isolated, fictional classroom prototype scope. ACC-M07-B1, ACC-M07-B2, ACC-M07-B3 and ACC-M07-B4 remain valid.

- **Accepted references:** repository `Apophilsdepute/gongxiang-ernv`, branch `claude/upbeat-allen-6d3vq4`; tested code `8c867acfb7a8452d0885908a796d7a13f83b74da`; documentation close-out `cb65896d9035054c1dd572d4588fa3e027de4e30`; Batch 4 acceptance record `9dc41639b5c3502409f5276ee33e6a13e5f1afc3`; `main` = `0d49d62d803cf48317cd8aa7a4f181fea8cad2c7` (unchanged). The commit recording ACC-M07 is documentation only and is not tested code.
- **Automated evidence (on `8c867ac` unless noted):** Vitest 1941/1941; Playwright 312/312; Windows smoke 26/26; typecheck and build passed; 0 reported dependency vulnerabilities. Push CI `46302994752` attempt 2, manual dispatch `46582380889` attempt 1, documentation CI `46583968629` attempt 1 (on `cb65896`) and Batch 4 acceptance CI `46586120836` attempt 1 (on `9dc4163`): all PASSED. Historical failed runs and their recorded causes and diagnoses stay unchanged in the batch reports (Batch 4: `46292331992`, `46297201252`, `46302994752` attempt 1; `M07_BATCH4_REPORT.md` §8).
- **Owner Windows W1–W10:** PASS (owner-reported; §5).
- **Limitations and scope (all remain binding):**
  - L-B4-8: the owner's W10 requirement is satisfied.
  - L-B4-2: restricted to the isolated classroom environment; cross-tab identity and data isolation must be reconsidered before any multi-device or remote deployment.
  - L-B4-6 and L-B4-7: accepted visual limitations.
  - L-B2-2 OPEN; B1-L10 and B1-L11 unresolved; O-05 and O-06 OPEN; M01 AC8 PENDING.
  - Every other accepted limitation, deviation, unresolved issue and restriction (L-B4-1…7, L-B3-1…4, L-B2-1, B1-L3/B1-L4, L-M7-1…12, A1, inherited M02–M06, PD-B2-1/PD-B2-2; the 30 s Windows default).
  - **CR-009:** independent human review has not been performed and is required before a real public launch.
- **This acceptance is not** production security certification, approval for real transactions or authorization for public deployment.
- **NOT authorized:** a PR, a merge or any change to `main` (a separate authorization will be issued); M08 planning or implementation, M09 and later; the visual redesign, rewards implementation, deployment; application, test, schema, fixture, migration, dependency or workflow changes; any access to the owner's Windows installations or databases; any real-world payment, verification, notification or emergency integration.
