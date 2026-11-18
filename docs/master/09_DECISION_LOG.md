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

## 9.4 Current decision-gate summary

- **M00: COMPLETE** — D1–D5 approved (see `docs/M00_DECISION_SHEET.md`); final documentation sign-off given by the project owner on 2026-11-17.
- **M01: implementation COMPLETE.** Merged into `main` via PR #3 (merge `ba2a96b`, 2026-11-18). Owner's Windows functional testing and automated Linux/Windows testing PASSED. **AC8 not fully passed:** physical projector acceptance PENDING. See `docs/engineering/M01_IMPLEMENTATION_REPORT.md`.
- **M02:** decisions Q1–Q4 and N1–N3 approved by the project owner on 2026-11-18 (`docs/engineering/M02_PLAN.md` §13); Batches 1–3 (T0–T8) authorized and implemented on branch `claude/relaxed-noether-pu6m0r` (not merged). Audit labels approved: `manager_request_created` → `manager_request_simulation`; activation/revocation → `recipient_confirmation_simulation`; fixture upgrade actor `system`. Owner-authorized exception: 5 M01 test files' fixture-v1 baseline assertions → fixture-v2 (`M02_BATCH1_REPORT.md` §2). Owner Windows acceptance W1–W10 PASSED (owner-reported, 2026-11-18). **M02 NOT ACCEPTED** until the D4 independent review is completed. **M03 NOT AUTHORIZED.** No PR text changed. Q1 (simulated recipient confirmation of a family manager) applies to M02 manager authorization only and does not preapprove M06 visit consent. D4 independent review required before M02 acceptance.
- **No real-world pilot or public launch** has been authorized.
- **PR-037:** platform fee payer/rate unresolved.
- **PR-047:** demand-side segment priority unresolved pending evidence.
- All safety/permission/consent controls still apply to the internally functional mock workflows.
