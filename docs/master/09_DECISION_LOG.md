# 9. Decision log and governance

## 9.1 Baseline decision register

All entries below reflect user-confirmed direction as of the baseline. PR-037 and PR-047 deliberately defer substantive choices. This log is not proof that the application has been implemented.

| ID | Decision | Current status |
|---|---|---|
| PR-001 | User entry paths | Confirmed |
| PR-002 | Recipient consent authority | Confirmed |
| PR-003 | Permitted services | Confirmed |
| PR-004 | Repeat relationships | Confirmed |
| PR-005 | Meeting places | Confirmed |
| PR-006 | Provider eligibility | Confirmed |
| PR-007 | Geographic focus | Confirmed |
| PR-008 | Hybrid matching | Confirmed |
| PR-009 | Social feed visibility | Confirmed |
| PR-010 | Messaging requests | Confirmed |
| PR-011 | Role-based verification | Confirmed |
| PR-012 | Accountless elderly recipients | Confirmed |
| PR-013 | Two-step visit consent | Confirmed |
| PR-014 | Check-in/out and incidents | Confirmed |
| PR-015 | Mutual selective reviews | Confirmed |
| PR-016 | Balanced cancellation | Confirmed |
| PR-017 | In-app paid booking model | Confirmed |
| PR-018 | Hybrid offer pricing | Confirmed |
| PR-019 | Structured counteroffers | Confirmed |
| PR-020 | Map and list discovery | Confirmed |
| PR-021 | Fixed/flexible scheduling | Confirmed |
| PR-022 | Marketplace visibility | Confirmed |
| PR-023 | Progressive disclosure | Confirmed |
| PR-024 | Order moderation | Confirmed |
| PR-025 | Social moderation | Confirmed |
| PR-026 | MVP scope | Confirmed |
| PR-027 | Primary platform | Confirmed |
| PR-028 | Layered account checks | Confirmed |
| PR-029 | One family manager | Confirmed |
| PR-030 | Manager authorization | Confirmed |
| PR-031 | Severity-based incidents | Confirmed |
| PR-032 | Completion and settlement | Confirmed |
| PR-033 | Companion onboarding | Confirmed |
| PR-034 | Standing photo consent | Confirmed |
| PR-035 | Risk-based enforcement | Confirmed |
| PR-036 | Off-platform friendships | Confirmed |
| PR-037 | Deferred platform fee | Deferred detail |
| PR-038 | Internal-only development | Confirmed |
| PR-039 | Isolated testing | Confirmed |
| PR-040 | AI development quality | Confirmed |
| PR-041 | Source of truth | Confirmed |
| PR-042 | Functional classroom app | Confirmed |
| PR-043 | Guided demo mode | Confirmed |
| PR-044 | Persistent + reset | Confirmed |
| PR-045 | Live demo backup | Confirmed |
| PR-046 | Marketing validation methods | Confirmed |
| PR-047 | Deferred segment priority | Deferred detail |
| PR-048 | Actionable marketing strategy | Confirmed |
| PR-049 | Evidence protocol | Confirmed |

## 9.2 Change-request procedure

1. Describe exact existing PR IDs affected and why change is requested.
2. Distinguish policy/product change from simply implementing an existing requirement.
3. Update charter, requirement, workflow, permission and relevant acceptance tests together.
4. Obtain explicit owner approval before silently changing a confirmed decision.
5. Record date, approver, summary, affected artifacts, risks and rollback/compatibility plan.
6. Commit updated versioned plain-text source alongside any future implementation.

## 9.3 Example change-log entry template

| Date | Change ID | Affected PR | Before → after | Rationale | Approved by | Test impact |
|---|---|---|---|---|---|---|
| TBD | CR-xxx | PR-xxx | TBD | TBD | Pending | TBD |

## 9.3a Change log

| Date | Change ID | Affected PR | Before → after | Rationale | Approved by | Test impact |
|---|---|---|---|---|---|---|
| 2026-11-17 | CR-001 | PR-027, PR-045 (classroom treatment only; Decision text unchanged) | Classroom demo as WeChat Mini Program → mobile-first browser web app with WeChat-inspired UI. WeChat Mini Program stays the intended first commercial channel; whether it increases consumer trust is a research hypothesis. | User clarification `docs/CURRENT_DECISIONS_2026-11-17.md`; M00 review | Project owner (M00 review) | AT-25, AT-30 reworded for mobile browser + projector |
| 2026-11-17 | CR-002 | None (classroom-demo enhancement; no PR text changed) | Chinese-only interface → bilingual interface: Simplified Chinese default, English optional, switch on every screen, language kept in the URL. Fictional content not translated. | Owner request during M01 (T9.5); see `docs/engineering/M01_T9.5_BILINGUAL_UI.md` | Project owner (M01 batch authorization) | New i18n unit tests; T10 browser tests run in both languages |
| 2026-11-19 | CR-003 | None (M00 decision D4 only). Related process texts noted, not changed: PR-040 "independent audit" and `06_GUARDRAILS.md` §6.3 item 5 (independent scrutiny) are interpreted for M02 under this decision. | D4 "a human teammate checks critical acceptance tests before final demonstration approval" (mandatory) → for this fictional, local-only classroom prototype an independent human security/permissions review is **recommended but not mandatory** for M02 acceptance. M02 acceptance may rely on: owner Windows acceptance W1–W10 (owner-reported); automated unit, integration, authorization and rollback tests; passing Linux and Windows CI; AI-assisted code and security reviews with limitations documented; explicit final owner acceptance. This does **not** claim an independent review took place, and it changes no application security behavior (simulated recipient confirmation, authorization controls and verification checks unchanged). | Solo university marketing project; no independent human teammate available; fictional data only; local only; no public launch. | Project owner, 2026-11-19 | None to code or tests. `M02_D4_REVIEW_CHECKLIST.md` kept as optional reference, marked NOT PERFORMED — OPTIONAL / WAIVED FOR M02. AC11 revised in `M02_PLAN.md`. |
| 2026-11-19 | CR-004 | None (M03 process decision only; M00 D4 as revised by CR-003 for M02). Related process texts noted, **not changed**: PR-040 "independent audit" and `06_GUARDRAILS.md` §6.3 item 5 (independent scrutiny) are interpreted for **M03 only** under this decision. | For M03 milestone acceptance: independent human review is **recommended but not mandatory**. M03 acceptance may rely on: owner Windows acceptance tests (W1–W13, `M03_PLAN.md` §14); automated authorization, security, screening/moderation and rollback tests; passing Linux and Windows CI; AI-assisted code and security reviews with their limitations stated; explicit final owner acceptance. An optional short checklist for critical permission, screening, moderation and migration checks remains available. This does **not** claim an independent review took place; it does **not** weaken any implementation security requirement, permission rule, consent boundary, audit requirement or negative test; it does **not** extend to M04 or later (each later milestone needs its own decision). CR-003 itself is unchanged and remains M02-only. | Solo university marketing project; no independent human teammate available; fictional data only; local only; no public launch. Approved as M03 OD-13 (`docs/engineering/M03_PLAN.md` §15). | Project owner (M03 decision review of plan commit `db734eb`) | None to code or tests. M03 AC11 states this evidence basis. No M03 implementation is authorized by this entry. |
| 2026-11-19 | ACC-M03-B1 | None (milestone acceptance record; no PR text changed) | M03 Batch 1 (T0–T3): implemented → **FORMALLY ACCEPTED** by the owner at checkpoint `df11fc6`. Scope: T0 status docs; T1 validation, screening and contact/privacy safeguards (incl. owner-review corrections `0c7a200`, `d9e0ddc`); T2 lifecycle, permissions and moderation domain logic; T3 fixture-v3, verified migrations, atomic reset and rollback safeguards. | Owner review of implementation, corrections, regression tests, migration/rollback evidence and CI run `44385087303` (all three jobs PASS). Known limitations accepted for the fictional, local-only prototype. No independent human review (optional under CR-004). | Project owner, 2026-11-19 (Beijing time) | None. Batch 2 (T4–T5) and Batch 3 (T6–T8) remain NOT AUTHORIZED; M03 as a whole NOT YET ACCEPTED. |
| 2026-11-19 | ACC-M03-B2 | None (milestone acceptance record; no PR text changed) | M03 Batch 2 (T4–T5): implemented → **FORMALLY ACCEPTED** by the owner at checkpoint `25e8268`. Scope: T4 requester HTTP APIs (`a8852ff`: create, edit, submit, close, list and retrieve orders; server-side requester/recipient authorization; immediate rescreening, privacy safeguards and revision control; explicit requester projections; server-derived `roles` on `GET /api/me`); T5 moderator HTTP APIs (`5403ff9`: case list, detail and decisions; moderator role verification and conflict-of-interest protection; prohibited cases reject-only; privacy-restricted projections; transactional decisions and audit integrity); owner-approved correction `ba40470` (oversized requests → `413 payload_too_large`; 16 KB limit and other middleware unchanged; unexpected exceptions remain sanitized 500). | Owner review after an independent AI-assisted technical review; CI run `44508062550` on `ba40470` (same application code; linux, windows-unit, windows-e2e-smoke PASS; 682 unit/integration and 50 browser tests; typecheck, build, audit PASS). Accepted limitations: code-based labels awaiting the bilingual UI, bounded moderator case visibility, the Batch 1 heuristic screening/privacy limitations. No independent human review (optional under CR-004). | Project owner, 2026-11-19 (Beijing time) | None. M03 Windows owner tests W1–W13 NOT performed. Authorizes neither Batch 3 (T6–T8, NOT AUTHORIZED) nor any Windows database upgrade or operation. M03 as a whole NOT YET ACCEPTED. |
| 2026-11-19 | AUTH-M03-B3 | None (implementation authorization and status record; no PR text changed; **not an acceptance**) | Owner explicitly AUTHORIZED M03 Batch 3 only (T6 bilingual requester/moderator UI, T7 Playwright tests and screenshots, T8 close-out documentation and AI-assisted reviews) on 2026-11-19 (Beijing time); the owner then approved the T8 completion plan with clarifications (exact test counts, the 403 review fix in the tested checkpoint, conflict-of-interest scope recorded as a policy limitation, skipped review nits documented as unresolved). Implemented: T6 `189f2aa`, T7 `cc782e6`, `/code-review` fix `0a06629`, T8 documentation. Status: **AWAITING OWNER REVIEW**. Batch 1 and Batch 2 FORMALLY ACCEPTED; M03 as a whole NOT YET ACCEPTED; M03 Windows W1–W13 NOT PERFORMED; Windows migration PENDING SEPARATE OWNER AUTHORIZATION; M01 AC8 PENDING; no independent human review performed (optional under CR-004); M04 and later NOT AUTHORIZED. Evidence: `docs/engineering/M03_IMPLEMENTATION_REPORT.md`. |
| 2026-11-19 | REV-M03-B3-1 | None (owner review finding and narrowly authorized correction; no PR text changed; **not an acceptance**) | Owner's Batch 3 review: code and CI passed, but E02 (`OrderForm.tsx`) fetched the order / eligible recipients only once, so a revoked manager or ineligible requester could keep a visible edit form or recipient picker (server already refused writes). Owner authorized a narrowly scoped correction: re-check access ~3 s and on visibility; 401/403/404 → denied with data dropped; `can_modify: false` → read-only; ineligible recipients removed; unsaved draft never overwritten; stale-revision handling and server authority unchanged; late answers cannot restore data after a denial. Implemented: fix `cc5d808`, regression tests `4b0142d` (16 browser + 5 unit). No server, schema, migration, policy or dependency change. Batch 3 remains **AWAITING OWNER REVIEW**; M03 NOT YET ACCEPTED; W1–W13 NOT PERFORMED; M01 AC8 PENDING; M04+ NOT AUTHORIZED. Evidence: `docs/engineering/M03_IMPLEMENTATION_REPORT.md` §4.1. |
| 2026-11-19 | ACC-M03-B3 | None (milestone batch acceptance record; no PR text changed) | M03 Batch 3 (T6–T8): implemented → **FORMALLY ACCEPTED** by the owner on 2026-11-19 (Beijing time) at checkpoint `519886f` (`519886f13223357cf56d4a9eb5b24bfda038d347`); tested application code `4b0142d` (`4b0142d23b0c4c683f511766704ed3ac04c543cf`); commits after `4b0142d` are documentation only. Scope: T6 `189f2aa` (bilingual responsive requester and moderator UI; server-derived entries and permissions); T7 `cc782e6` (Playwright tests, real screenshots, isolated test clock); AI-review correction `0a06629` (revoked moderator loses displayed case content); T8 `1a372d4` (report, security notes, optional checklist, Windows runbook documentation, status); owner-review correction `cc5d808` (requester forms re-check authorization; late responses cannot restore denied data) with regression tests `4b0142d`; documentation `58590aa`, `519886f`. Evidence: manual CI run `44521349408` on `58590aa` (identical application code to `4b0142d`): linux, windows-unit and windows-e2e-smoke PASS; 716 unit/integration and 114 browser tests passing; typecheck, build and audit passing; no new dependencies. Accepted limitations (not resolved): L1 author-only conflict of interest (broader relationship conflicts need a separate policy decision); L2 stale revision after 409; L3 imprecise non-numeric budget message; L4 heuristic screening/contact detection; L5 full-page screenshot artifacts; L6 seeded edit window ends 2026-12-18; L7 ~3 s refresh; L8 real-device keyboard untested; L9 no independent human review (optional under CR-004, NOT PERFORMED); L10 own typed content may stay visible after revocation once a draft exists; L11 visibility refresh not separately browser-tested. **M03 milestone as a whole NOT YET ACCEPTED.** W1–W13 NOT PERFORMED; Windows fixture-v2 → fixture-v3 migration PENDING SEPARATE OWNER AUTHORIZATION; M01 AC8 PENDING; M04+ NOT AUTHORIZED. This acceptance authorizes no merge, PR, deployment, Windows database operation or M04 work. |

## 9.4 Current decision-gate summary

- **M00: COMPLETE** — D1–D5 approved (see `docs/M00_DECISION_SHEET.md`); final documentation sign-off given by the project owner on 2026-11-17.
- **M01: implementation COMPLETE.** Merged into `main` via PR #3 (merge `ba2a96b`, 2026-11-18). Owner's Windows functional testing and automated Linux/Windows testing PASSED. **AC8 not fully passed:** physical projector acceptance PENDING. See `docs/engineering/M01_IMPLEMENTATION_REPORT.md`.
- **M02:** decisions Q1–Q4 and N1–N3 approved by the project owner on 2026-11-18 (`docs/engineering/M02_PLAN.md` §13); Batches 1–3 (T0–T8) implemented and merged via PR #5 (`7de46b49`, 2026-11-19). Audit labels approved: `manager_request_created` → `manager_request_simulation`; activation/revocation → `recipient_confirmation_simulation`; fixture upgrade actor `system`. Owner-authorized exception: 5 M01 test files' fixture-v1 baseline assertions → fixture-v2 (`M02_BATCH1_REPORT.md` §2). Owner Windows acceptance W1–W10 PASSED (owner-reported, 2026-11-18). Independent human review made optional for M02 by CR-003 (not performed). **M02 FORMALLY ACCEPTED by the owner on 2026-11-19.** M03 status: see the M03 line below. No PR text changed. Q1 (simulated recipient confirmation of a family manager) applies to M02 manager authorization only and does not preapprove M06 visit consent. D4 independent review: optional for M02 (CR-003), not performed.
- **M03:** planning document `docs/engineering/M03_PLAN.md` (Revision 3, branch `claude/exciting-knuth-8z3v7p`, not merged). Owner **APPROVED** design decisions OD-1–OD-10 and OD-12–OD-14 (13 decisions), with a mandatory moderation clarification: explicit medical-appointment accompaniment and explicit off-platform payment requests are `hold_prohibited` and reject-only; mere medical/payment mentions may be `hold_review`; no moderator approval can publish a prohibited case (API, domain and database). **OD-11 APPROVED** afterwards: classroom presentation **Thursday 2026-12-17, Beijing time**; option (a), deterministic fictional fixture schedule dates 2026-12-19…2026-12-22 (`M03_PLAN.md` §8.1, Revision 3). **All 14 M03 design decisions are approved; the M03 planning gate is fully resolved.** OD-13 recorded as **CR-004** (M03 only). **Batch 1 (T0–T3) explicitly AUTHORIZED by the owner on 2026-11-19 (Beijing time), implemented and FORMALLY ACCEPTED by the owner on 2026-11-19 (Beijing time)** at checkpoint `df11fc6` (branch `claude/exciting-knuth-8z3v7p`, not merged). Evidence: `docs/engineering/M03_BATCH1_REPORT.md`, including both owner-review corrections to the T1 contact guard, and CI run `44385087303` on `667b188` (same application code; linux, windows-unit and windows-e2e-smoke PASS; 628 unit/integration and 50 browser tests passing). Documented limitations, including non-production-grade screening and contact detection, accepted for this fictional, local-only prototype. Under CR-004, no independent human review was performed. **Batch 2 (T4–T5) explicitly AUTHORIZED by the owner on 2026-11-19 (Beijing time)** with the approved implementation plan and three clarifications (requester moderation view follows the current lifecycle; moderator relation from order attribution; `allowed_decisions` informational); implemented in `a8852ff` (T4) and `5403ff9` (T5), with the owner-approved 413 correction `ba40470`, and **FORMALLY ACCEPTED by the owner on 2026-11-19 (Beijing time)** at checkpoint `25e8268` (ACC-M03-B2; `docs/engineering/M03_BATCH2_REPORT.md`). M03 Windows owner tests W1–W13 NOT performed; this acceptance authorizes neither Batch 3 nor any Windows database operation. **Batch 3 (T6–T8) explicitly AUTHORIZED by the owner on 2026-11-19 (Beijing time)** (AUTH-M03-B3), implemented (T6 `189f2aa`, T7 `cc782e6`, `/code-review` fix `0a06629`, T8 `1a372d4`, owner-review correction `cc5d808`/`4b0142d`) and **FORMALLY ACCEPTED by the owner on 2026-11-19 (Beijing time)** at checkpoint `519886f`, tested application code `4b0142d` (ACC-M03-B3; `docs/engineering/M03_IMPLEMENTATION_REPORT.md`). Windows fixture-v2 → fixture-v3 migration PENDING SEPARATE OWNER AUTHORIZATION; W1–W13 NOT PERFORMED; independent human review NOT PERFORMED (optional under CR-004). M03 milestone as a whole NOT YET ACCEPTED. OD-14 applies: bounded fixture-version test edits only, each listed in `M03_BATCH1_REPORT.md`. The owner's Windows database is not touched by Batch 1. No PR text changed.
- **M04 and later: NOT AUTHORIZED.**
- **No real-world pilot or public launch** has been authorized.
- **PR-037:** platform fee payer/rate unresolved.
- **PR-047:** demand-side segment priority unresolved pending evidence.
- All safety/permission/consent controls still apply to the internally functional mock workflows.
