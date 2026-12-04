# 共享儿女 | Independently Testable Development Milestones

**CURRENT STATUS — M08 COMPLETE — FORMALLY ACCEPTED, MERGED INTO MAIN AND POST-MERGE VERIFIED (MERGE-M08, 2026-12-03, Beijing time).**

- **Accepted:** ACC-M08-B1, ACC-M08-B2, ACC-M08-B3 and final ACC-M08; WIN-M08-EVID (owner-executed and owner-reported W1–W10, all PASS). Accepted tested code `7640f50` (`7640f50b3ba5e3619334e050b5f713bc4cbc1e62`); fixture-v8.
- **Merged:** PR #11 (`claude/determined-bohr-b2931m` → `main`; 30 feature commits, 95 files, +11,945 / −124), merged 2026-12-03 07:12:04 UTC with a normal merge commit under AUTH-M08-MERGE (head-SHA guarded).
  - Merge commit `91b2210` (`91b221093c7d3ac57f15efda58f084cf9663ec97`): first parent `a4a6f87` (previous `main`), second parent `21e75b5` (accepted feature head); full feature history preserved; feature branch kept at `21e75b5`.
  - Merged tree `27cab7f09b9e72651edf4fd79795ea7b18811541` = the accepted feature head. Every non-documentation file is identical to `7640f50`; no dependency, lockfile or workflow change.
  - The MERGE-M08 commit that adds this paragraph is documentation only.
- **CI (all attempt 1):** PR CI `47053718794` (all three jobs), `main` push CI `47055995813` (Linux and Windows unit; smoke skipped on push) and `main` manual dispatch `47058223099` (all three jobs) passed, both post-merge runs on `91b2210`. Vitest 2196/2196; Playwright 376/376; Windows smoke 30/30; audit 0.
- **Isolated post-merge verification (executed by Claude in temporary directories on disposable databases; distinct from the owner's W1–W10):** fixture-v7 → fixture-v8 migration, backup with logically identical content, booking and profile preservation, messaging after upgrade, reset and demo-clock restoration, loopback-only operation and no observed outbound effects: all PASS. No owner Windows installation, database, sandbox or backup was accessed.
- **Limitations (all binding):** L-M8-15 remediated within the demonstrated M08 server-side scope; L-M8-16 unresolved; **L-M8-17 OPEN** (temporary classroom-only); L-M8-18; L-B3-1…4 (classroom scope); L-B4-2; **L-B2-2 OPEN**; B1-L10/B1-L11 unresolved; B1-L3/B1-L4; O-05/O-06 OPEN; M01 AC8 PENDING; all other inherited limitations; the 30 s Windows default.
- **INDEPENDENT HUMAN REVIEW NOT PERFORMED — OPTIONAL FOR THE M08 CLASSROOM PROTOTYPE UNDER CR-010 — REQUIRED BEFORE REAL PUBLIC LAUNCH.** Not production readiness, security certification, public-launch or multi-device deployment authorization.
- **NOT authorized:** M09 planning or implementation (separate AUTH-M09-PLAN); the comprehensive redesign, rewards, deployment; real data or external notifications; any access to the owner's Windows installations, databases, sandboxes or backups.
- **Next:** a separate AUTH-M09-PLAN.

The status paragraphs below are historical snapshots and are superseded where they conflict with this one.

**CURRENT STATUS — M08 FORMALLY ACCEPTED IN ITS ENTIRETY (ACC-M08, 2026-12-02, Beijing time); OWNER WINDOWS W1–W10 ALL PASS (WIN-M08-EVID, owner-reported). NOT MERGED — AWAITING A SEPARATE AUTH-M08-MERGE.**

- **Accepted:** M08 as a whole, for the isolated, fictional classroom prototype: ACC-M08-B1, ACC-M08-B2, ACC-M08-B3 and final ACC-M08.
  - Tested code `7640f50` (`7640f50b3ba5e3619334e050b5f713bc4cbc1e62`); documentation close-out `845033d` (`845033d9274cdaf90d8ed81305f5ab41b9f901ac`); ACC-M08-B3 checkpoint `02be8f0` (`02be8f0020e62499d6db632a01ec97fb129770b1`, push CI `46953639439` passed on attempt 1); fixture-v8; branch `claude/determined-bohr-b2931m`; `main` = `a4a6f87` (unchanged). The commit that adds this paragraph is documentation only.
  - Automated evidence: Vitest 2196/2196, Playwright 376/376, Windows smoke 30/30; typecheck, build, audit passed; push CI `46940217005`, manual dispatch `46943600134` and documentation CI `46948915376` passed on attempt 1.
- **WIN-M08-EVID:** W1–W10 all PASS, **executed and reported by the owner** in `C:\gx-m08-sandbox` (port 8798), W1 from `a4a6f87` (fixture-v7) to `7640f50` (fixture-v8). Not executed, observed or independently verified by the implementing agent; no screenshots or logs claimed. Previous installations, databases and backups untouched (owner statement). Record: `docs/engineering/M08_WINDOWS_RUNBOOK.md` §5, `docs/engineering/M08_IMPLEMENTATION_REPORT.md` §5–§6.
- **Limitations (all binding):** L-M8-15 remediated within the demonstrated M08 server-side scope; L-M8-16 unresolved; **L-M8-17 OPEN** (temporary classroom-only); L-M8-18; L-B3-1…4 (classroom scope); **L-B2-2 OPEN**; B1-L10/B1-L11 unresolved; B1-L3/B1-L4; O-05/O-06 OPEN; M01 AC8 PENDING; all other inherited limitations; the 30 s Windows default.
- **INDEPENDENT HUMAN REVIEW NOT PERFORMED — OPTIONAL FOR THE M08 CLASSROOM PROTOTYPE UNDER CR-010 — REQUIRED BEFORE REAL PUBLIC LAUNCH.** Not production readiness, security certification, public-launch or multi-device deployment authorization.
- **NOT authorized:** a PR, a merge or any change to `main` (separate AUTH-M08-MERGE); M09 planning or implementation; the comprehensive redesign, rewards, deployment; application, test, schema, fixture, dependency or workflow changes; real data or integrations; any access to the owner's Windows installations, databases or backups.
- **Next:** a separate AUTH-M08-MERGE.

The status paragraphs below are historical snapshots and are superseded where they conflict with this one.

**CURRENT STATUS — M08 BATCH 3 FORMALLY ACCEPTED (ACC-M08-B3, 2026-12-02, Beijing time). ALL THREE M08 ENGINEERING BATCHES ACCEPTED (ACC-M08-B1, ACC-M08-B2, ACC-M08-B3). FINAL ACC-M08 PENDING THE OWNER'S WINDOWS W1–W10.**

- **Accepted:** ACC-M08-B3 — tested code `7640f50` (`7640f50b3ba5e3619334e050b5f713bc4cbc1e62`), documentation head `845033d` (`845033d9274cdaf90d8ed81305f5ab41b9f901ac`) on `claude/determined-bohr-b2931m`; fixture-v8; `main` = `a4a6f87` (unchanged). The commit that adds this paragraph is documentation only.
  - Evidence: Vitest 2196/2196, Playwright 376/376, Windows smoke 30/30; typecheck, build, audit passed. Push CI `46940217005`, manual dispatch `46943600134` and documentation CI `46948915376` passed on attempt 1.
  - Scope: T1–T4; Proposal S; mandatory Option B generation binding; Proposal C; the approved test adaptations; the minimal bilingual messaging UI; the review corrections; AUTH-M08-B3-FIX-1 (route-entry identity synchronization, single-flight session retry, identity-bound badge validation, out-of-order badge protection, 5 unit tests, 16 browser executions) and the bounded `route.fetch({ maxRetries: 3 })` test-proxy network retry (not permission to retry assertions, weaken accepted tests or change application networking behaviour; the historical failed local runs and the connection-reset diagnosis stay in the record).
  - Decisions: D-B3-1 and D-B3-2 as amended (`M08_BATCH3_REPORT.md` §9.5) and D-B3-3 accepted. D-B3-2 precisely: before the viewer is established, the badge relies on the matching authoritative session-generation token; once the viewer is known, it additionally requires the exact viewer match; the badge never adopts the viewer itself. L-B3-1…4 accepted within classroom scope. L-M8-15 remediated within the demonstrated M08 server-side scope (this does not establish generation binding for M01–M07 mutations or instantaneous cross-tab display clearing).
- **Owner Windows W1–W10:** PENDING. The owner runs `docs/engineering/M08_WINDOWS_RUNBOOK.md` against `7640f50` in the new isolated `C:\gx-m08-sandbox`, port 8798.
- **NOT authorized:** final ACC-M08; a PR, a merge or any change to `main`; M09; the comprehensive redesign, rewards, deployment; application, test, schema, fixture, dependency, workflow or runbook-procedure changes; real data or integrations; any access to the owner's Windows installations, databases or backups.
- **Still binding:** CR-010 (no independent human review performed); L-M8-16 unresolved; **L-M8-17 OPEN**; L-M8-18; L-B4-2; **L-B2-2 OPEN**; B1-L10/B1-L11 unresolved; B1-L3/B1-L4; O-05/O-06 OPEN; M01 AC8 PENDING; all inherited limitations; the 30 s Windows default.
- **Next:** the owner's W1–W10 results, then a separate final ACC-M08 decision.

The status paragraphs below are historical snapshots and are superseded where they conflict with this one.

**CURRENT STATUS — M08 BATCH 3 CORRECTED UNDER AUTH-M08-B3-FIX-1 (2026-12-02, Beijing time); PRESENTED FOR ACC-M08-B3; NOT ACCEPTED. ACC-M08-B1 and ACC-M08-B2 remain valid. M08 AS A WHOLE NOT ACCEPTED.**

- **Tested code:** `7640f50` (`7640f50b3ba5e3619334e050b5f713bc4cbc1e62`) on `claude/determined-bohr-b2931m`; earlier Batch 3 tested code `81ed219` stays in the record; `main` = `a4a6f87` (unchanged). Record: `docs/engineering/M08_BATCH3_REPORT.md` §9; runbook `docs/engineering/M08_WINDOWS_RUNBOOK.md` updated to `7640f50`. The commit that adds this paragraph is documentation only.
- **FIX-1:** both client findings were confirmed by reproduction on `81ed219` (16 new browser executions fail there, pass after) and corrected in `src/client/{App.tsx,identity.ts,messaging.ts}` only:
  - entering messaging after a cross-tab identity change re-establishes the session first (A → B, A → B → A, logout);
  - the unread badge applies a count only for the established generation and viewer, stays side-effect free and ignores out-of-order answers.
  - Non-messaging screens still perform no proactive session refresh; the accepted cross-tab reset behaviour is unchanged.
- **Evidence:** Vitest 2196/2196, Playwright 376/376, Windows smoke 30/30; push CI `46940217005` and the single manual dispatch `46943600134` passed on attempt 1. Targeted fresh review: no Critical or High; the Medium and every Low fixed.
- **For owner decision (ACC-M08-B3):** D-B3-1…3 (D-B3-1/2 amended), L-B3-1…4 (L-B3-4 new, Low, fail-closed), L-M8-15 remediated within the demonstrated M08 server-side scope (report §9.5).
- **NOT authorized:** final ACC-M08; a PR, a merge or any change to `main`; M09; the redesign, rewards, deployment; schema, migration, fixture, dependency, workflow, timeout or SQLite changes; real data or integrations; any access to the owner's Windows installations, databases or backups.
- **Still binding:** CR-010; L-M8-16 unresolved; **L-M8-17 OPEN**; L-M8-18; L-B4-2; **L-B2-2 OPEN**; B1-L10/B1-L11 unresolved; B1-L3/B1-L4; O-05/O-06 OPEN; M01 AC8 PENDING; all inherited limitations; the 30 s Windows default. Owner Windows W1–W10 mandatory before final ACC-M08.
- **Next:** ACC-M08-B3 is a separate owner decision. It is not recorded here.

The status paragraphs below are historical snapshots and are superseded where they conflict with this one.

**CURRENT STATUS — M08 BATCH 3 IMPLEMENTED AND VERIFIED (AUTH-M08-B3, AUTH-M08-B3-T0-DECISIONS); PRESENTED FOR ACC-M08-B3 (2026-12-02, Beijing time); NOT ACCEPTED. ACC-M08-B1 and ACC-M08-B2 remain valid. M08 AS A WHOLE NOT ACCEPTED.**

- **Tested code:** `81ed219` (`81ed21972081a9b77e3905f24b18a4a77d27838a`) on `claude/determined-bohr-b2931m` (T0 `2208bb1`); `main` = `a4a6f87` (unchanged). Reports: `docs/engineering/M08_BATCH3_REPORT.md`, `docs/engineering/M08_IMPLEMENTATION_REPORT.md`; owner runbook `docs/engineering/M08_WINDOWS_RUNBOOK.md`. The commit that adds this paragraph is documentation only.
- **AUTH-M08-B3-T0-DECISIONS (owner):** Proposal S, Option B with the strengthened contract, Proposal C, the `m08-stale-session.test.ts:166–178` adaptation, the header-only support and harness updates and the updated allowlist approved.
- **Scope delivered:**
  - server session generation (opaque per-session token, never the cookie); `X-Expected-Generation` mandatory on every `/api/messages/*` and `/api/mod/message-reports/*` mutation (missing or malformed → 400 before any lookup; stale → 409 `viewer_changed`; deleted session → 401 without a stamped token) — **L-M8-15 remediated within the tested scope**;
  - client identity generation, ordered session reads, generation-bound sends and retries, stale-response discard, generic-only BroadcastChannel signal after server success (never re-broadcast);
  - the minimal bilingual UI (消息, conversations, booking chat, 消息举报审核; entry links in 预约, 我的, 审核); two M08 Windows smoke scenarios.
- **Evidence:** local and CI Vitest 2191/2191 (2166 accepted + 25 new), Playwright 360/360 (312 accepted + 48 new), Windows smoke 30/30 (26 accepted + 4 new); push CI `46919389646` and the single manual dispatch `46922070615` passed on attempt 1. Fresh AI code review and adversarial security review: no Critical or High; every Medium fixed. A regression of the accepted `demo.spec.ts:129` cross-tab reset smoke test found by the full run was corrected in code (`81ed219`), not in the test.
- **For owner decision (ACC-M08-B3):** the Batch 3 deliverables and dispositions in `M08_BATCH3_REPORT.md` §5–§8.
- **NOT authorized:** final ACC-M08; a PR, a merge or any change to `main`; M09; the comprehensive redesign, rewards, deployment; schema, migration, fixture, dependency, workflow, timeout or SQLite busy-timeout changes; real data or integrations; any access to the owner's Windows installations, databases or backups.
- **Still binding:** CR-010; L-M8-1…18 as dispositioned (L-M8-16 unresolved; L-M8-17 OPEN); L-B4-2; **L-B2-2 OPEN**; B1-L10/B1-L11 unresolved; B1-L3/B1-L4; O-05/O-06 OPEN; M01 AC8 PENDING; all inherited limitations; the 30 s Windows default. Owner Windows W1–W10 are mandatory before final ACC-M08.
- **Next:** ACC-M08-B3 is a separate owner decision. It is not recorded here.

The status paragraphs below are historical snapshots and are superseded where they conflict with this one.

**CURRENT STATUS — M08 BATCH 2 FORMALLY ACCEPTED (ACC-M08-B2); M08 BATCH 3 AUTHORIZED FOR T0 (AUTH-M08-B3, 2026-12-02, Beijing time) — T0 STOP GATE OPEN. M08 AS A WHOLE NOT ACCEPTED.**

- **Accepted:** ACC-M08-B2 — tested code `d06433e` (`d06433e415eddc4492ea131d9632a556755ce5bc`), documentation head `ec3e78f` (`ec3e78f37d8226b3bc19bbb3e0ef882811bcf150`) on `claude/determined-bohr-b2931m`; `main` = `a4a6f87` (unchanged). Vitest 2166, Playwright 312; push CI `46859202307` and documentation CI `46861741877` passed on attempt 1; no Batch 2 dispatch. D-B2-1…7 accepted; **L-M8-17 temporarily accepted (classroom only; Medium, OPEN, unresolved; no blocking-policy change authorized)**; L-M8-18 accepted (classroom scale). ACC-M08-B1 remains valid.
- **Authorized (T0 only):** Batch 3 investigation, governance and the technical proposals in `docs/engineering/M08_BATCH3_REPORT.md` §0: the server session-generation design (L-M8-15), the accepted identity-handler changes (OD-M8-30, IC-M8-4), the allowlist, checkpoints and test matrix. The T0 commit that adds this paragraph is documentation only.
- **Awaiting owner decision (T0 stop gate):** Proposal S; Option B (header-based request-generation binding); Proposal C handler changes; the `m08-stale-session.test.ts:166–178` adaptation; the updated allowlist.
- **NOT authorized:**
  - any application change before the T0 stop gate is resolved; session-infrastructure or accepted identity-handler changes;
  - schema, migration, fixture, dependency, workflow, timeout or SQLite busy-timeout changes; accepted-test edits;
  - M09; the comprehensive visual redesign, rewards, mascot or branding work, deployment; a PR, a merge or any change to `main`;
  - real data or integrations; any access to the owner's Windows installations, databases or backups.
- **Still binding:** CR-010; L-M8-1…18 as dispositioned (L-M8-15 temporarily accepted pending Batch 3 remediation; L-M8-16 unresolved; L-M8-17 OPEN); L-B4-2; **L-B2-2 OPEN**; B1-L10/B1-L11 unresolved; B1-L3/B1-L4; O-05/O-06 OPEN; M01 AC8 PENDING; all inherited limitations; the 30 s Windows default. Owner Windows verification is mandatory before final ACC-M08.
- **Next:** the owner's T0 decisions, then T1–T4 under AUTH-M08-B3.

The status paragraphs below are historical snapshots and are superseded where they conflict with this one.

**CURRENT STATUS — M08 BATCH 2 IMPLEMENTED AND VERIFIED; PRESENTED FOR ACC-M08-B2 (2026-12-02, Beijing time); NOT ACCEPTED. ACC-M08-B1 remains valid. M08 AS A WHOLE NOT ACCEPTED.**

- **Tested code:** `d06433e` (`d06433e415eddc4492ea131d9632a556755ce5bc`) on `claude/determined-bohr-b2931m` (T0 `379d9d7`); `main` = `a4a6f87` (unchanged). Report: `docs/engineering/M08_BATCH2_REPORT.md`; security notes: `docs/engineering/M08_SECURITY_NOTES.md`. The commit that adds this paragraph is documentation only.
- **Scope delivered:** booking-thread readers (companion; recipient self-account; requester only while REL_ACTOR; ∩ `bookingViewFor`) and senders (active, sendable phase from the accepted enums, no block with another reader); GET never creates, creation needs send eligibility; role labels only; the unified inbox; multi-party blocks; message reports; `/api/mod/message-reports` list, detail and close with the historical-involvement conflict of interest; the FIX-1 live identity on every new write.
- **AUTH-M08-B2-ADAPT-1:** the approved adaptation of the accepted `m08-social-privacy.test.ts:48–61` (Batch 1-only expectation) applied in `5166fa1`; exact diff in report §6.
- **Evidence:** local and CI Vitest 2166/2166 (2095 accepted + 71 new), Playwright 312/312; push CI `46859202307` passed on attempt 1; no manual dispatch for Batch 2 (§I.3). Fresh AI code review and adversarial security review: no Critical or High; the code-review Medium (conflict-of-interest test gap) fixed and mutation-checked.
- **For owner decision (ACC-M08-B2):** deviations D-B2-1…7; **L-M8-17** (Medium: identity correlation through block probing; temporary classroom-only acceptance proposed; not resolved); **L-M8-18** (per-request query cost; classroom scale only).
- **NOT authorized:** Batch 3, messaging UI; session-infrastructure, schema, migration or fixture changes; accepted M06/M07 application changes; blocking-policy changes; other accepted-test edits; dependencies, CI, timeout or SQLite busy-timeout changes; M09; the visual redesign, rewards, deployment; a PR, a merge or any change to `main`; real data or integrations; any access to the owner's Windows installations, databases or backups.
- **Still binding:** CR-010; L-M8-1…16 as dispositioned (L-M8-15 temporarily accepted, session-generation proposal due at Batch 3 T0; L-M8-16 unresolved); L-B4-2; **L-B2-2 OPEN**; B1-L10/B1-L11 unresolved; B1-L3/B1-L4; O-05/O-06 OPEN; M01 AC8 PENDING; all inherited limitations; the 30 s Windows default.
- **Next:** ACC-M08-B2 is a separate owner decision. It is not recorded here.

The status paragraphs below are historical snapshots and are superseded where they conflict with this one.

**CURRENT STATUS — M08 BATCH 1 FORMALLY ACCEPTED (ACC-M08-B1); M08 BATCH 2 AUTHORIZED (AUTH-M08-B2, 2026-12-02, Beijing time); NOT ACCEPTED. M08 AS A WHOLE NOT ACCEPTED.**

- **Accepted:** ACC-M08-B1 — tested code `6b5037e` (`6b5037ee8cb89e375b5d5d0a58abe89df7d658b6`), documentation head `b41c113` (`b41c11320764beafd25ad201fd6ba8fc892fc282`) on `claude/determined-bohr-b2931m`; `main` = `a4a6f87` (unchanged). Vitest 2095, Playwright 312, Windows smoke 26; push CI `46821805152`; dispatch `46823382733` (attempt 1 failed, attempt 2 rerun passed; the failure stays recorded); documentation CI `46830371485`. Record: `docs/master/09_DECISION_LOG.md` (ACC-M08-B1).
  - L-M8-11…14 accepted (L-M8-14 with mandatory Batch 3 fail-closed handling); **L-M8-15 temporarily accepted, classroom only — a server-side session-generation proposal is mandatory at Batch 3 T0**; **L-M8-16 unresolved**; the five Batch 1 deviations accepted.
- **Authorized:** M08 Batch 2 (T0–T3) — booking-thread reader/sender sets, creation, send and read; the unified inbox; multi-party blocks; reports and `/api/mod/message-reports` with the historical-involvement conflict of interest; FIX-1 protection on every new mutation route; the single L-M8-16 diagnostic assertion message. Report: `docs/engineering/M08_BATCH2_REPORT.md` (allowlist §0.2). The T0 commit that adds this paragraph is governance plus that one test line.
- **NOT authorized:**
  - Batch 3, messaging UI; session-infrastructure changes; schema, migration or fixture changes; changes to accepted M06/M07 application files; other accepted-test edits;
  - new dependencies, CI, timeout or SQLite busy-timeout changes; a manual dispatch without reported evidence;
  - M09; the visual redesign, rewards, deployment; a PR, a merge or any change to `main`;
  - real messages, data, payments or integrations; any access to the owner's Windows installations, databases or backups.
- **Still binding:** CR-010; L-M8-1…16 as dispositioned; L-B4-2; **L-B2-2 OPEN**; B1-L10/B1-L11 unresolved; B1-L3/B1-L4; O-05/O-06 OPEN; M01 AC8 PENDING; all inherited limitations; the 30 s Windows default.
- **Next:** ACC-M08-B2 is a separate owner decision.

The status paragraphs below are historical snapshots and are superseded where they conflict with this one.

**CURRENT STATUS — M08 BATCH 1 STALE-SESSION DEFECT REMEDIATED (AUTH-M08-B1-FIX-1, AUTH-M08-B1-FIX-1-CI, 2026-12-02, Beijing time); PRESENTED FOR ACC-M08-B1; NOT ACCEPTED. ACC-M08-PLAN-DOC remains valid.**

- **Corrected tested code:** `6b5037e` (`6b5037ee8cb89e375b5d5d0a58abe89df7d658b6`) on `claude/determined-bohr-b2931m`; earlier tested code `f7897de` stays in the record; `main` = `a4a6f87` (unchanged). Record: `docs/engineering/M08_BATCH1_REPORT.md` §11. The commit that adds this paragraph is documentation only.
- **FIX-1:** a confirmed High (classroom scope) stale-session defect in the messaging mutation routes — a persona switch, logout, reset or restriction change while the request body was being read could commit a stale write.
  - Deterministic reproduction (gated request stream with a declared `content-length`; the first harness without it never opened the window and was corrected): 7 of 9 new tests failed before the fix, 9/9 after.
  - Correction in `src/server/routes/messages.ts` and `src/store/messaging.ts` only: fresh session, account, handle and reset-epoch resolution after the body read; deleted session → 401; account or epoch change → 409 `viewer_changed`; restriction read inside the creation transaction.
  - Targeted fresh code and security review: no Critical, High or Medium.
- **Evidence:** local Vitest 2095/2095 and Playwright 312/312; push CI `46821805152` passed. Single manual dispatch `46823382733`: attempt 1 failed (Windows unit 2094/2095, `m08-concurrency.test.ts:121`; cause **unconfirmed**, contention a hypothesis only); attempt 2, the one authorized rerun of the failed job, passed 2095/2095; Linux and Windows smoke 26/26 passed in attempt 1.
- **For owner decision (ACC-M08-B1):** proposed L-M8-11…14, the five implementation deviations, and the new L-M8-15 (A → B → A stale operation; session-generation design due at Batch 3 T0, separately authorized) and L-M8-16 (unconfirmed Windows concurrency failure).
- **NOT authorized:**
  - Batch 2 or 3; session-infrastructure changes; the proposed diagnostic test change; further CI retries;
  - booking-chat, report or moderator runtime; messaging UI; M09; the visual redesign, rewards, deployment;
  - a PR, a merge or any change to `main`; new dependencies, CI, timeout or SQLite busy-timeout changes;
  - real messages or integrations; any access to the owner's Windows installations, databases or backups.
- **Still binding:** CR-010; L-B4-2; **L-B2-2 OPEN**; B1-L10/B1-L11 unresolved; B1-L3/B1-L4; O-05/O-06 OPEN; M01 AC8 PENDING; L-M8-1…10; all inherited limitations; the 30 s Windows default.
- **Next:** ACC-M08-B1 is a separate owner decision. It is not recorded here.

The status paragraphs below are historical snapshots and are superseded where they conflict with this one.

**CURRENT STATUS — M08 BATCH 1 IMPLEMENTED AND VERIFIED; PRESENTED FOR ACC-M08-B1 (2026-12-02, Beijing time); NOT ACCEPTED. ACC-M08-PLAN-DOC remains valid.**

- **Tested code:** `f7897de` (`f7897debbd5c0ae088528e0c5f0b6da2d3c75850`) on `claude/determined-bohr-b2931m` (T0 `8ecc29d`); `main` = `a4a6f87` (unchanged). Report: `docs/engineering/M08_BATCH1_REPORT.md`. The commit that adds this paragraph is documentation only.
- **Scope delivered:** M08 Batch 1 (T0–T3):
  - pure messaging domain;
  - fixture-v8 (six STRICT tables with NULL-safe structural guards, a deferred request-message key and a closed-world v8 check including views);
  - verified v7→v8 migration with backup and rollback; reset;
  - the social messaging store and `/api/messages/*` API: requests (R2-S), accept, decline and reconsider, accepted conversations, unread counts and social read receipts, directional blocks, exact replay, rate limits, and a caller-only `viewer` on every response.
  - Booking-thread, report and moderator runtime remain unavailable (structural tables only; booking threads answer 404).
- **Evidence:**
  - Local and CI Vitest 2086/2086 (1941 accepted + 145 new), Playwright 312/312.
  - Push CI `46814060242` and the single manual dispatch `46815593742` (Windows smoke 26/26) passed on attempt 1.
  - Fresh AI code review and adversarial security review (about 330 probes): no Critical or High open; every Medium and Low finding fixed with regression tests, or recorded.
- **Accepted-test adaptations:** only §I.4(a)–(e), AUTH-M08-B1-T0-ADAPT and AUTH-M08-B1-ADAPT-2 (22 migration-chain lines).
- **For owner decision:** ACC-M08-B1, including the proposed L-M8-11…14 and the five implementation deviations (report §9–§10).
- **NOT authorized:**
  - Batch 2 or 3; booking-chat, report or moderator runtime; messaging UI; BroadcastChannel handler changes;
  - M09; the visual redesign, rewards, deployment;
  - a PR, a merge or any change to `main`;
  - new dependencies, CI, timeout or SQLite busy-timeout changes;
  - real messages or integrations;
  - any access to the owner's Windows installations, databases or backups.
- **Still binding:** CR-010; L-B4-2; **L-B2-2 OPEN**; B1-L10/B1-L11 unresolved; B1-L3/B1-L4; O-05/O-06 OPEN; M01 AC8 PENDING; L-M8-1…10; all inherited limitations; the 30 s Windows default.
- **Next:** ACC-M08-B1 is a separate owner decision. It is not recorded here.

The status paragraphs below are historical snapshots and are superseded where they conflict with this one.

**CURRENT STATUS — M08 BATCH 1 AUTHORIZED (AUTH-M08-B1, 2026-12-02, Beijing time); NOT ACCEPTED. M08 PLANNING CHECKPOINT ACCEPTED (ACC-M08-PLAN-DOC).**

- **Accepted:** ACC-M08-PLAN-DOC — planning checkpoint `b5c1f99` (`b5c1f99c65840520ff31e064ef115fde93356bd9`) on `claude/determined-bohr-b2931m`; push CI `46703368565` passed (Linux and Windows unit; smoke skipped on push). OD-M8-ALL, CR-010 and IC-M8-1…8 are binding. `main` = `a4a6f87` (unchanged).
- **Authorized:** M08 Batch 1 (T0–T3) only — T0 governance and preparation; T1 pure messaging domain; T2 fixture-v8, verified v7→v8 migration, integrity and reset; T3 social messaging store and HTTP API. File allowlist exactly `docs/engineering/M08_PLAN.md` §I.1 Batch 1.
  - Accepted-test adaptations: only `M08_PLAN.md` §I.4(a)–(d), and §I.4(e) where the database under test is genuinely fixture-v8. The §I.4(f) test-support helper edits need separate approval at T0. Any other adaptation is reported, not edited.
  - Booking-thread and report tables exist structurally only; no Batch 1 runtime activates them.
- **NOT authorized:**
  - Batch 2 or 3; booking-chat runtime; reports and moderator runtime; messaging UI; BroadcastChannel handler changes;
  - M09 planning or implementation; the visual redesign, rewards, deployment;
  - new dependencies, CI, timeout or SQLite busy-timeout changes;
  - a PR, a merge or any change to `main`;
  - real messages, payments or external integrations;
  - any access to the owner's Windows installations, databases or backups.
- **Still binding:** CR-010 (independent human review optional for the M08 classroom prototype only; mandatory before real public launch); L-B4-2; **L-B2-2 OPEN**; B1-L10/B1-L11 unresolved; B1-L3/B1-L4; O-05/O-06 OPEN; M01 AC8 PENDING; all inherited limitations; the 30 s Windows default.
- **Next:** the T0 stop gate (approval of the two test-support helper edits), then T1–T3 and a separate ACC-M08-B1.

The status paragraphs below are historical snapshots and are superseded where they conflict with this one.

**CURRENT STATUS — M08 DESIGN FORMALLY APPROVED (OD-M8-ALL, 2026-12-02, Beijing time); DOCUMENTATION CHECKPOINT AUTH-M08-PLAN-DOC. NO M08 IMPLEMENTATION IS AUTHORIZED. M07 remains COMPLETE (MERGE-M07).**

- **Approved design:** `docs/engineering/M08_PLAN.md` — the consolidated planning Revision 1 and Revision 2, owner decisions OD-M8-1…34 and binding engineering clarifications IC-M8-1…8.
  - Two thread kinds (social, booking) in shared messaging infrastructure with one unified inbox.
  - Social identity and protected booking identity stay separate.
  - Free text never acts as price acceptance, consent, payment authorization or any structured action.
  - No automated message surveillance; no external communication of any kind.
- **CR-010 (OD-M8-27 Option B):** for the isolated, fictional M08 classroom prototype only, independent human security and privacy review is recommended but not mandatory for ACC-M08-B1/B2/B3 and final ACC-M08.
  - All automated, CI, AI-review, adversarial, SQL-integrity, migration, concurrency, owner-Windows and explicit-acceptance gates stay mandatory.
  - A qualified independent human review of the actual release candidate is mandatory before any genuine public operation, real users, real payments or genuine sensitive data.
  - CR-010 does not extend to M09+ or to multi-device deployment; CR-008 and CR-009 keep their original scopes.
- **Baseline:** `main` = `a4a6f87` (`a4a6f87027f4aeb3ccc36db3c36c9060eb09b097`), unchanged. Accepted tested code `8c867ac`; fixture-v7; Vitest 1941, Playwright 312, Windows smoke 26; the 30 s Windows CI default.
  - Session branch `claude/determined-bohr-b2931m`. The checkpoint commit that adds this paragraph is documentation only.
- **Planned batches** (each needs its own AUTH and ACC):
  - B1: data foundations, fixture-v8, migration, social messaging and permissions;
  - B2: booking communication, live authorization, reports and moderation;
  - B3: minimal bilingual UI, client identity safeguards and integration.
  - The accelerated schedule in `M08_PLAN.md` §L is a target, not a guarantee. No M08 feature deferral is approved.
- **Limitations (all binding):** L-B4-2 (classroom only); **L-B2-2 OPEN**; B1-L10/B1-L11 unresolved; B1-L3/B1-L4 (remediation before real operation); O-05/O-06 OPEN; M01 AC8 PENDING; A1; all other inherited limitations and deviations.
- **INDEPENDENT HUMAN REVIEW NOT PERFORMED — OPTIONAL FOR THE M08 CLASSROOM PROTOTYPE UNDER CR-010 — REQUIRED BEFORE REAL PUBLIC LAUNCH.**
- **NOT authorized:**
  - M08 Batch 1 or any implementation;
  - schema, migration, fixture, test, dependency or workflow changes; accepted-test edits;
  - a PR, a merge or any change to `main`;
  - M09 planning (needs a separate AUTH-M09-PLAN) or implementation; the visual redesign, rewards, deployment;
  - any access to the owner's Windows installations, databases or backups.
- **Next:** ACC-M08-PLAN-DOC, then a separate AUTH-M08-B1.

The status paragraphs below are historical snapshots and are superseded where they conflict with this one.

**CURRENT STATUS — M07 COMPLETE — FORMALLY ACCEPTED, MERGED INTO MAIN AND POST-MERGE VERIFIED (MERGE-M07, 2026-12-01, Beijing time).**

- **Accepted:** ACC-M07-B1, ACC-M07-B2, ACC-M07-B3, ACC-M07-B4 and final ACC-M07; WIN-M07-EVID (owner-reported W1–W10, all PASS). Accepted tested code `8c867ac` (`8c867acfb7a8452d0885908a796d7a13f83b74da`).
- **Merged:** PR #10 (`claude/upbeat-allen-6d3vq4` → `main`; 39 feature commits, 102 files, +15,719 / −145), merged 2026-12-01 15:39:49 UTC with a normal merge commit.
  - Merge commit `e5e8656` (`e5e865675e55b098a740626f21fe39ff67e7d5b9`): first parent `0d49d62` (previous `main`), second parent `19bfeaf` (accepted feature head); full feature history preserved.
  - Merged tree `7eefe37e2270c10d250fa9365e1ddf5cff52de24` = the accepted feature head = PR test merge `85cc00f`. Every non-documentation file is identical to `8c867ac`.
  - Feature branch kept at `19bfeaf`. The MERGE-M07 commit that adds this paragraph is documentation only.
- **CI:** PR CI `46655595409` (all three jobs), `main` push CI `46681794361` (Linux and Windows unit; smoke skipped on push) and `main` manual dispatch `46684370297` (all three jobs) passed on attempt 1, on `e5e8656` for both post-merge runs. Vitest 1941/1941; Playwright 312/312; Windows smoke 26/26.
- **Isolated post-merge verification (executed by Claude on disposable databases; distinct from the owner's W1–W10):** fresh fixture-v7 initialization, fixture-v6 → fixture-v7 migration, SQLite backup with logically identical content, booking and profile preservation, reset and demo-clock restoration, loopback-only operation and no observed outbound effects: all PASS. No owner Windows installation, database or backup was accessed; no further owner W1–W10 is required.
- **Limitations (all binding):** L-B4-2 (classroom environment only; reconsider before multi-device or remote deployment); L-B4-6/L-B4-7 (accepted visual limitations); L-B4-8 (owner W10 satisfied); **L-B2-2 OPEN**; B1-L10/B1-L11 unresolved; B1-L3/B1-L4 (remediation required before real operation); O-05/O-06 OPEN; M01 AC8 PENDING; all other inherited limitations and accepted deviations.
- **INDEPENDENT HUMAN REVIEW NOT PERFORMED — OPTIONAL FOR M07 CLASSROOM PROTOTYPE UNDER CR-009 — REQUIRED BEFORE REAL PUBLIC LAUNCH.** This is not production certification or approval for real-world operation.
- **Next milestone:** M08. **NOT authorized:** M08 planning or implementation, branch creation, design integration, loyalty work, deployment, real-world integrations, and any access to the owner's Windows installations or databases.

The status paragraphs below are historical snapshots and are superseded where they conflict with this one.

**CURRENT STATUS — M07 MILESTONE FORMALLY ACCEPTED (ACC-M07, 2026-12-01, Beijing time). ACC-M07-B1, ACC-M07-B2, ACC-M07-B3 and ACC-M07-B4 remain valid.**

- **Accepted:** M07 as a whole, within the isolated, fictional classroom prototype scope.
  - Branch `claude/upbeat-allen-6d3vq4`. Tested code `8c867ac` (`8c867acfb7a8452d0885908a796d7a13f83b74da`); documentation close-out `cb65896` (`cb65896d9035054c1dd572d4588fa3e027de4e30`); Batch 4 acceptance record `9dc4163` (`9dc41639b5c3502409f5276ee33e6a13e5f1afc3`); `main` = `0d49d62` (unchanged). The commit recording ACC-M07 is documentation only.
  - Record: `docs/engineering/M07_IMPLEMENTATION_REPORT.md` §5–§6.
- **Owner Windows W1–W10: all PASS (owner-reported, WIN-M07-EVID).**
  - Executed by the owner in `C:\gx-m07-sandbox` on `8c867ac`, W1 starting from `0d49d62` (fixture-v6).
  - Owner notes: in W2 the wrong application version was opened briefly (no defect); in W3 an extra check-in after arrival consent succeeded.
  - The original M02 installation, database and backups, and the M05/M06 sandboxes, remained untouched (owner statement). No independent execution or screenshot evidence is claimed.
- **Automated evidence:**
  - Vitest 1941/1941; Playwright 312/312; Windows smoke 26/26; typecheck and build passed; 0 reported vulnerabilities.
  - Push CI `46302994752` attempt 2, manual dispatch `46582380889`, documentation CI `46583968629` and Batch 4 acceptance CI `46586120836` passed. Historical failed runs stay recorded with their causes.
- **Limitations (all binding):**
  - L-B4-8: the owner's W10 requirement is satisfied. L-B4-2: classroom environment only; reconsider before any multi-device or remote deployment. L-B4-6/L-B4-7: accepted visual limitations.
  - **L-B2-2 OPEN**; B1-L10 and B1-L11 unresolved; O-05/O-06 OPEN; M01 AC8 PENDING.
  - All other accepted limitations, deviations, unresolved issues and restrictions; the 30 s Windows default.
- **INDEPENDENT HUMAN REVIEW NOT PERFORMED — OPTIONAL FOR M07 CLASSROOM PROTOTYPE UNDER CR-009 — REQUIRED BEFORE REAL PUBLIC LAUNCH.** This acceptance is not production security certification, approval for real transactions or authorization for public deployment.
- **NOT authorized:**
  - a PR, a merge, any change to `main` (a separate authorization will be issued);
  - M08 planning or implementation, M09 or later;
  - the visual redesign, rewards implementation, deployment;
  - application, test, schema, fixture, migration, dependency or workflow changes;
  - any access to the owner's Windows installations or databases;
  - any real-world payment, verification, notification or emergency integration.
- **Next:** a separate owner authorization for the M07 PR and merge into `main`.

The status paragraphs below are historical snapshots and are superseded where they conflict with this one.

**CURRENT STATUS — M07 BATCH 4 FORMALLY ACCEPTED (ACC-M07-B4, 2026-12-01, Beijing time; conditional owner acceptance). M07 AS A WHOLE NOT ACCEPTED. ACC-M07-B1, ACC-M07-B2 and ACC-M07-B3 remain valid.**

- **Accepted:** M07 Batch 4 (T0–T4, with AUTH-M07-B4-FIX-1, AUTH-M07-B4-FIX-2 and AUTH-M07-B4-CI-1) on `claude/upbeat-allen-6d3vq4`.
  - Tested code `8c867ac` (`8c867acfb7a8452d0885908a796d7a13f83b74da`); documentation close-out `cb65896` (`cb65896d9035054c1dd572d4588fa3e027de4e30`); `main` = `0d49d62` (unchanged). The commit recording this acceptance is documentation only.
  - Report: `docs/engineering/M07_BATCH4_REPORT.md` §12.
- **Evidence (independently verified by the owner):**
  - Vitest 1941/1941; Playwright 312/312; Windows smoke 26/26; typecheck and build passed; audit 0 vulnerabilities; no accepted test modified.
  - Push CI `46302994752` attempt 2, manual dispatch `46582380889` attempt 1 (all three jobs) and documentation CI `46583968629` attempt 1 passed. Attempt 1 of `46302994752` (no runner) and the failed runs `46292331992` and `46297201252` remain in the record.
- **Owner decisions:** L-B4-1…8 accepted within the isolated, fictional classroom prototype only.
  - **L-B4-2:** accepted only in the existing isolated classroom environment; cross-tab identity and data isolation must be reconsidered before any multi-device or remotely accessible deployment.
  - **L-B4-6 and L-B4-7:** accepted visual limitations; they may be reconsidered in the separately authorized comprehensive visual redesign.
  - **L-B4-8:** remains subject to the owner's W10.
- **Still binding:**
  - All inherited limitations, unresolved issues, deviations and restrictions: L-B3-1…4, L-B2-1, **L-B2-2 OPEN**, B1-L3/B1-L4, B1-L10 and B1-L11 unresolved, L-M7-1…12, A1, inherited M02–M06, PD-B2-1/PD-B2-2.
  - O-05/O-06 OPEN; M01 AC8 PENDING; the 30 s Windows default.
- **INDEPENDENT HUMAN REVIEW NOT PERFORMED — OPTIONAL FOR M07 CLASSROOM PROTOTYPE UNDER CR-009 — REQUIRED BEFORE REAL PUBLIC LAUNCH.** Classroom acceptance is not production security approval.
- **NOT authorized:**
  - final ACC-M07; recording W1–W10 as passed;
  - application, test, schema, fixture, dependency or workflow changes;
  - a PR, a merge, `main`;
  - M08, M09 or later milestones; the visual redesign, rewards implementation, deployment;
  - any access to the original M02 installation or the previous Windows sandboxes.
- **Next:** the owner personally runs W1–W10 (`docs/engineering/M07_WINDOWS_RUNBOOK.md`, tested code `8c867ac`, new sandbox `C:\gx-m07-sandbox`); final ACC-M07 is a separate owner decision.

The status paragraphs below are historical snapshots and are superseded where they conflict with this one.

**CURRENT STATUS — M07 BATCH 4 IMPLEMENTED AND VERIFIED; PRESENTED FOR ACC-M07-B4 (2026-12-01, Beijing time); NOT ACCEPTED. ACC-M07-B1, ACC-M07-B2 and ACC-M07-B3 remain valid. M07 AS A WHOLE NOT ACCEPTED.**

- **Tested code:** `8c867ac` (`8c867acfb7a8452d0885908a796d7a13f83b74da`) on `claude/upbeat-allen-6d3vq4` (baseline `fbeda0b`); `main` = `0d49d62` (unchanged). The documentation close-out commit that adds this paragraph is not tested code. Report: `docs/engineering/M07_BATCH4_REPORT.md`.
- **Scope delivered:** the minimum bilingual UI (visit sheet, arrival consent, completion and dispute, STOP and emergency, OPS clock, sweep and arrival channel, moderator queue, simulated notices); the read-only `GET /api/me/notifications`; browser verification zh/en × 375/1280; the owner runbook `docs/engineering/M07_WINDOWS_RUNBOOK.md`.
- **Corrections under separate authorization:**
  - **AUTH-M07-B4-FIX-1** (`47fbd0d`): scoped CSS for the accepted M03 moderator case rows after push CI `46292331992` failed (English 375 px, 420 > 375).
  - **AUTH-M07-B4-FIX-2** (`8c867ac`): scoped CSS for the M07 moderator decision buttons after push CI `46297201252` failed (font-stress test, English 375 px, 393 > 375), plus the deterministic, strengthened font-stress test.
  - **AUTH-M07-B4-CI-1:** push CI `46302994752` attempt 1 failed with no runner assigned (infrastructure); its failed jobs were re-run once on the same SHA.
- **Evidence:**
  - Local Vitest 1941/1941 and Playwright 312/312.
  - Push CI `46302994752` attempt 2 passed (Linux incl. Playwright 312/312; Windows unit 1941/1941 with the unchanged 30 s default).
  - Manual dispatch `46582380889` passed (all three jobs; Windows smoke 26/26).
  - Fresh code review, adversarial security review and two targeted CSS reviews (AI agents): no Critical/High open.
- **For owner decision:** the new limitations L-B4-1…8, including the two visual side effects (L-B4-6, L-B4-7). L-B2-2 stays OPEN; B1-L10 and B1-L11 stay unresolved.
- **NOT authorized:**
  - M08+, the visual redesign, loyalty work;
  - new financial or moderator policies;
  - schema, migration, fixture, dependency or CI changes;
  - a PR, a merge, `main`, deployment;
  - real-world effects;
  - any access to the original Windows M02 installation, database or backups.
- **Still binding:** CR-009 (independent human review not performed; mandatory before a real public launch), all accepted limitations, O-05/O-06 OPEN, M01 AC8 PENDING, the 30 s Windows default.
- **Owner W1–W10:** PENDING. They remain mandatory for final ACC-M07.
- **Next:** ACC-M07-B4 is a separate owner decision. It is not recorded here.

The status paragraphs below are historical snapshots and are superseded where they conflict with this one.

**CURRENT STATUS — M07 BATCH 4 AUTHORIZED (AUTH-M07-B4, 2026-11-29, Beijing time); NOT ACCEPTED. ACC-M07-B1, ACC-M07-B2 and ACC-M07-B3 remain valid.**

- **Baseline:** `fbeda0b` (ACC-M07-B3 recorded; its acceptance push CI `46285196670` passed); Batch 3 tested code `0487af3`; `main` = `0d49d62` (unchanged).
- **Authorized:** M07 Batch 4 (T0–T4):
  - the minimum bilingual UI: visit sheet, arrival consent, completion and dispute, STOP and emergency, OPS clock, sweep and arrival channel, moderator queue, and simulated notices;
  - exactly one new read-only backend endpoint, `GET /api/me/notifications`;
  - Playwright zh/en × 375/1280;
  - reviews, reports, security notes and the owner runbook `docs/engineering/M07_WINDOWS_RUNBOOK.md`.
- **NOT authorized:**
  - visual redesign; M08+;
  - new financial or moderator policies;
  - schema, migration, fixture, dependency or CI changes; accepted-test changes;
  - a PR, a merge, `main`, deployment;
  - real-world effects;
  - any access to the original Windows M02 installation, database or backups.
- **Still binding:**
  - CR-009: independent human review not performed; mandatory before a real public launch.
  - All accepted limitations: L-B3-1…4, L-B2-1, L-B2-2 OPEN, B1-L3/L4, B1-L10/L11, L-M7-1…12, A1, inherited M02–M06, PD-B2-1/2.
  - O-05/O-06 OPEN; M01 AC8 PENDING; the 30 s Windows default.
- **Owner W1–W10** remain mandatory for final ACC-M07.
- **Next:** ACC-M07-B4 is a separate owner decision.

The status paragraphs below are historical snapshots and are superseded where they conflict with this one.

**CURRENT STATUS — M07 BATCH 3 FORMALLY ACCEPTED (ACC-M07-B3, 2026-11-29, Beijing time; conditional owner acceptance). M07 AS A WHOLE NOT ACCEPTED. ACC-M07-B1 and ACC-M07-B2 remain valid.**

- **Accepted:** M07 Batch 3 (T0–T3) on `claude/upbeat-allen-6d3vq4`.
  - Tested code `0487af3` (`0487af33058d8f62e842e473d9411032e8c43c20`); documentation close-out `8496d4c` (`8496d4c888187f1f3947b8c9111c305a7494b3c5`); `main` = `0d49d62` (unchanged).
  - Report: `docs/engineering/M07_BATCH3_REPORT.md` §13.
- **Evidence:**
  - Vitest 1929/1929: the 1881 accepted tests plus 48 new.
  - Playwright 266/266; Windows smoke 24/24.
  - Push CI `46241191837`, manual dispatch `46241999281` and documentation CI `46243247027` all passed on attempt 1.
- **Owner decisions:**
  - **L-B3-1:** the narrow conflict-of-interest policy is retained and not widened in M07. It covers booking parties, plus the reporter for V15. Classroom only; a comprehensive policy with recusal and reassignment is required before any public launch.
  - **L-B3-2** (platform-wide queue), **L-B3-3** (incident transition contract) and **L-B3-4** (Windows verification exposure) are accepted.
- **Carried forward:**
  - L-B2-1; **L-B2-2 OPEN**.
  - B1-L3/B1-L4 (preproduction remediation); B1-L10 and B1-L11 unresolved.
  - L-M7-1…12; inherited M02–M06 limitations; A1 (classroom only); PD-B2-1/PD-B2-2.
  - O-05/O-06 OPEN; M01 AC8 PENDING.
- **INDEPENDENT HUMAN REVIEW NOT PERFORMED — OPTIONAL FOR M07 CLASSROOM PROTOTYPE UNDER CR-009 — REQUIRED BEFORE REAL PUBLIC LAUNCH.**
- **NOT authorized:**
  - Batch 4 planning or implementation, and client or UI changes;
  - M08+;
  - schema, fixture, migration or dependency changes, and further moderator-policy implementation;
  - a PR, a merge, `main`, deployment;
  - real payments, notifications or emergency integrations;
  - any access to the original Windows M02 installation, database or backups.
- W1–W10 remain mandatory before final ACC-M07.
- **Next:** a separate AUTH-M07-B4.

The status paragraphs below are historical snapshots and are superseded where they conflict with this one.

**CURRENT STATUS — M07 BATCH 3 IMPLEMENTED AND VERIFIED; PRESENTED FOR ACC-M07-B3 (2026-11-29, Beijing time); NOT ACCEPTED. ACC-M07-B1 and ACC-M07-B2 remain valid.**

- **Tested code:** `0487af3` on `claude/upbeat-allen-6d3vq4` (baseline `e5b8740`); `main` = `0d49d62` (unchanged). Report: `docs/engineering/M07_BATCH3_REPORT.md`.
- **Scope delivered:** V8p moderator payout, V8r moderator release, V15 incident triage/close, the read-only moderator queue and `/api/mod` routes; N35–N40 and N56 covered (N99 not moved; N78–N87 unassigned).
- **Evidence:** local Vitest 1929/1929 (1881 accepted + 48 new) and Playwright 266/266; push CI `46241191837` and manual dispatch `46241999281` (all three jobs, Windows smoke 24/24) passed on attempt 1. Fresh code review and adversarial security review (AI agents; ~1,020 probe checks): no Critical/High/Medium.
- **For owner decision:** L-B3-1 (conflict-of-interest scope: booking parties and, for V15, the reporter) and the new limitations L-B3-2…4. L-B2-2 stays OPEN; B1-L10 and B1-L11 stay unresolved.
- **NOT authorized:** Batch 4, UI, visual redesign, M08+, appeals/penalties/clawbacks/partial settlements, moderator holds, real-world effects, schema/fixture/migration/dependency/CI changes, a PR, a merge, `main`, deployment, and any access to the original Windows M02 installation, database or backups.
- **Still binding:** CR-009 (independent human review not performed; mandatory before a real public launch), all accepted limitations, O-05/O-06 OPEN, M01 AC8 PENDING. W1–W10 remain mandatory for final ACC-M07.
- **Next:** ACC-M07-B3 is a separate owner decision. It is not recorded here.

The status paragraphs below are historical snapshots and are superseded where they conflict with this one.

**CURRENT STATUS — M07 BATCH 3 AUTHORIZED (AUTH-M07-B3, 2026-11-29, Beijing time); NOT ACCEPTED. ACC-M07-B1 and ACC-M07-B2 remain valid.**

- **Baseline:** `e5b8740` (ACC-M07-B2 recorded; its acceptance push CI `46236068336` passed); accepted application/configuration checkpoint `f6f1fd0`; `main` = `0d49d62` (unchanged).
- **Authorized:** M07 Batch 3, checkpoints T0–T3: V8p moderator payout, V8r moderator release, V15 incident triage/close, a read-only moderator queue (urgent incidents first), the necessary `/api/mod` routes and projections, and the required tests and documentation. V7 and V14 stay as accepted in Batch 2 (C-1).
- **File allowlist:** `src/store/visits.ts`, `src/domain/visits.ts`, `src/server/routes/mod.ts`, `src/server/routes/orders.ts` (STATUS only), `src/server/app.ts` (mount only), new `src/server/routes/mod-visits.ts`; the new Batch 3 test and support files; the governance files and `docs/engineering/M07_BATCH3_REPORT.md`. No accepted-test modification.
- **NOT authorized:** Batch 4 UI, visual redesign, M08+, appeals, penalties, clawbacks, partial settlements, moderator holds for non-blocking incidents, real-world effects, schema/fixture/migration/dependency/CI changes, a PR, a merge, `main`, deployment, and any access to the original Windows M02 installation, database or backups.
- **Still binding:** CR-009 (independent human review not performed; mandatory before a real public launch), all accepted limitations (L-B2-1, L-B2-2 OPEN, B1-L3/L4, B1-L10/L11, L-M7-1…12, A1, inherited M02–M06), PD-B2-1/PD-B2-2, O-05/O-06 OPEN, M01 AC8 PENDING. The 30 s Windows CI default and existing explicit budgets are unchanged. W1–W10 remain mandatory for final ACC-M07.
- **Next:** ACC-M07-B3 is a separate owner decision.

The status paragraphs below are historical snapshots and are superseded where they conflict with this one.

**CURRENT STATUS — M07 BATCH 2 FORMALLY ACCEPTED (ACC-M07-B2, 2026-11-29, Beijing time; conditional owner acceptance). M07 AS A WHOLE NOT ACCEPTED.**

- **Accepted:** M07 Batch 2 (CP-0 to CP-7) on `claude/upbeat-allen-6d3vq4`. Tested code/configuration `f6f1fd0`; documentation close-out `eab189b`; `main` = `0d49d62` (unchanged). Report: `docs/engineering/M07_BATCH2_REPORT.md` §12.
- **Evidence:** local Vitest 1881/1881 and Playwright 266/266; push CI `46179122749`, manual dispatch `46180166427` (all three jobs, Windows smoke 24/24) and documentation CI `46181259290` passed.
- **Ratified:** OD-B2-1…5, D-1…D-6, the N64 clarification, the qualified N69 verification, five accepted-test edits (the `m07-m06-compat` edit stays unused), and AUTH-M07-B2-CI-1/2/3 as executed. The 30 s Windows CI default stays approved; no further change to test budgets or scheduling is authorized.
- **Carried forward:** L-B2-1; **L-B2-2 OPEN** (Windows timing variability not diagnosed or eliminated); B1-L3/B1-L4 (mandatory preproduction remediation); B1-L10 and B1-L11 unresolved; L-M7-1…12; inherited M02–M06 limitations and deviations; A1 (classroom only); the narrow `requester_restricted` disclosure; append-only incident replay; the pre-start STOP/V10 replay asymmetry; the inherited audit-timestamp limitation. O-05/O-06 OPEN; M01 AC8 PENDING.
- **INDEPENDENT HUMAN REVIEW NOT PERFORMED — OPTIONAL FOR M07 CLASSROOM PROTOTYPE UNDER CR-009 — REQUIRED BEFORE REAL PUBLIC LAUNCH.**
- **NOT authorized:** Batch 3 planning or implementation, Batch 4, the moderator queue, moderator settlement and incident triage, UI changes, M08+, a PR, a merge, `main`, deployment, real payments, notifications or emergency calls, and any access to the original Windows M02 installation, database or backups. W1–W10 remain mandatory before final ACC-M07.
- **Next:** a separate AUTH-M07-B3.

The status paragraphs below are historical snapshots and are superseded where they conflict with this one.

**CURRENT STATUS — M07 BATCH 2 IMPLEMENTED AND VERIFIED; PRESENTED FOR ACC-M07-B2 (2026-11-28, Beijing time); NOT ACCEPTED. ACC-M07-B1 remains valid.**

- **Tested code:** `f6f1fd0` on `claude/upbeat-allen-6d3vq4` (baseline `a63319f`); `main` = `0d49d62` (unchanged). Report: `docs/engineering/M07_BATCH2_REPORT.md`.
- **CI at `f6f1fd0`:** push `46179122749` (Linux incl. Playwright; Windows unit) and manual dispatch `46180166427` (all three jobs) passed on attempt 1. The failed runs `46148180781` (attempt 1), `46151979879`, `46162140922` and the not-adopted diagnostic `46174193811` remain in the record.
- **AUTH-M07-B2-CI-1/2/3:** one no-edit rerun (passed); a split-suite diagnostic (failed, not adopted); a bounded deviation: the Windows CI unit step runs with a 30 s default per-test budget, and the race harness was corrected. **L-B2-2 stays open: the Windows timing issue is not claimed fixed.** B1-L10 and B1-L11 stay unresolved.
- **Accepted-test edits:** five of the six authorized (the `m07-m06-compat` edit was not needed).
- **NOT authorized:** Batch 3 and 4, visual redesign, M08+, schema/fixture/migration/dependency changes, further CI changes, real-world effects, a PR, a merge, `main`, deployment, and any access to the original Windows M02 installation, database or backups.
- **Still binding:** CR-009 (independent human review not performed; mandatory before a real public launch), A1, the D3 cutoff, all approved deviations and limitations, O-05/O-06 OPEN, M01 AC8 PENDING. W1–W10 remain mandatory for final ACC-M07.
- **Next:** ACC-M07-B2 is a separate owner decision. It is not recorded here.

The status paragraphs below are historical snapshots and are superseded where they conflict with this one.

**CURRENT STATUS — M07 BATCH 2 AUTHORIZED (AUTH-M07-B2, 2026-11-28, Beijing time); NOT ACCEPTED. ACC-M07-B1 remains valid.**

- **Baseline:** `a63319f` (ACC-M07-B1 plus AUTH-M07-B1-CI-2, push CI `45877137172` passed); `main` = `0d49d62` (unchanged).
- **Authorized:** M07 Batch 2 checkpoints CP-0 to CP-7 (Execution plan Revision 2 plus the AUTH-M07-B2 corrections):
  - visit lifecycle V1–V7, V5L, V10–V14, STOP and RV;
  - the settlement engine, arrival consent, dispute and incident filing;
  - state-dependent revocation, generation binding, DV-2, the D3 narrowing and projections;
  - the demo clock (G1-D, G2, G3) and the OPS clock and sweep;
  - mock notifications and HTTP routes.
- **Exactly six accepted-test edits:** three setup-only (`bookings-api.test.ts` ×2, `bookings-privacy.test.ts` ×1) and three superseded expectations (`bookings-revocation.test.ts` T9, T9b; one `m07-m06-compat.test.ts` test).
- **NOT authorized:**
  - Batch 3 (V8p, V8r, V15, moderator queue) and Batch 4 (UI);
  - visual redesign; M08+;
  - schema, fixture, migration, dependency or CI changes;
  - any other accepted-test or timeout change;
  - real-world effects;
  - a PR, a merge, any change to `main`, deployment;
  - any access to the original Windows M02 installation, database or backups.
- **Still binding:** CR-009 (independent human review not performed), A1, the D3 scheduled-end cutoff, every approved deviation and limitation (including B1-L3/L4/L10/L11 and L-M7-1…12), O-05/O-06 OPEN, M01 AC8 PENDING. W1–W10 remain mandatory for final ACC-M07.
- **Next:** ACC-M07-B2 is a separate owner decision.

The status paragraphs below are historical snapshots and are superseded where they conflict with this one.

**CURRENT STATUS — M07 BATCH 1 FORMALLY ACCEPTED (ACC-M07-B1, 2026-11-26, Beijing time; conditional owner acceptance). M07 AS A WHOLE NOT ACCEPTED.**

- **Accepted:** M07 Batch 1 (T0–T2) on `claude/upbeat-allen-6d3vq4`.
  - Tested code `8078334`; latest application-code change `5a7d644`; documentation evidence head `a24769d`; approved design `5474b9f`; `main` = `0d49d62` (unchanged).
  - CI: push `45865104696` (Linux incl. Playwright and Windows unit passed; smoke skipped on push); manual dispatch `45867663920` (all three jobs passed, attempt 1); docs push `45869426742` (Linux and Windows unit passed).
  - The earlier cancelled run `45851460130` and failed run `45851973490` remain in the historical record.
- **Owner dispositions:**
  - **B1-L3:** accepted as a classroom-only residual limitation. No new M02 authorization trigger is authorized. Remediation and verification are mandatory before any real public launch.
  - **B1-L4:** accepted as a classroom-only residual limitation. The inherited M05 reset-lock architecture is not to be modified. Remediation and verification are mandatory before a public launch or real financial operations.
  - **B1-L10:** acknowledged as an **unresolved** reliability finding. Its cause is unconfirmed; lock contention is a hypothesis only. Any recurrence must be reported and investigated without weakening tests or silently changing timeouts, API contracts or database settings.
  - These dispositions are not production security acceptance.
- **Owner Windows W1–W10:** not a Batch 1 gate. The runbook is a B4 deliverable (`M07_PLAN.md` §F/§G), and it stays mandatory for final ACC-M07 (CR-009).
- **INDEPENDENT HUMAN REVIEW NOT PERFORMED** (optional under CR-009 for the classroom prototype; mandatory before any real public launch).
- **NOT authorized:**
  - Batch 2 or later, and visit routes or APIs;
  - application, schema or test changes;
  - dependency or CI changes;
  - a PR, a merge, or any change to `main`;
  - deployment;
  - M08+;
  - visual-design implementation;
  - any access to the original Windows M02 installation, database or backups.
- **Still binding:** CR-009, A1, the M06 D3 scheduled-end cutoff, every approved deviation and limitation, O-05/O-06 OPEN, and M01 AC8 PENDING.
- **Next:** a separate AUTH-M07-B2.

The status paragraphs below are historical snapshots and are superseded where they conflict with this one.

**CURRENT STATUS — M07 BATCH 1 AUTHORIZED (AUTH-M07-B1, 2026-11-26, Beijing time); NOT ACCEPTED.**

- **Accepted:** ACC-M07-PLAN-DOC (docs checkpoint `5474b9f`, CI `45457400971`). C-1 and the separate `emergency_prestart` / `emergency_pre_checkin` bases are ratified.
- **Authorized:** M07 Batch 1 (T0–T2) only, on `claude/upbeat-allen-6d3vq4` from `5474b9f`:
  - T0 governance record;
  - T1 pure domain logic (`src/domain/visits.ts`);
  - T2 fixture-v7 schema, hybrid settlement SQL, v6→v7 migration and the IC-M7-1 M06 write-path compatibility;
  - B1-D1: four reset strings in `src/client/i18n.ts` (fixture-v6 → fixture-v7);
  - the exact DV-5 test allowlist.
  - DV-9 (AUTH-M07-B1-DV-9): three setup-only corrections in `bookings-sql-guards.test.ts`.
- **Batch 1 state:** implemented and verified; report `docs/engineering/M07_BATCH1_REPORT.md`. **Awaiting ACC-M07-B1** (not accepted).
  - `M07_PLAN.md` remains the authoritative design.
- **NOT authorized:**
  - Batch 2 or later;
  - visit routes or APIs;
  - clock wiring or OPS clock controls;
  - live visit actions, moderator interfaces or UI (beyond B1-D1);
  - dependency or CI changes;
  - a PR, a merge, or any change to `main`;
  - deployment;
  - M08+;
  - visual-design implementation;
  - any access to the original Windows M02 installation, database or backups.
- **Still binding:** CR-009, A1, the M06 D3 scheduled-end cutoff, every approved deviation and limitation, O-05/O-06 OPEN, and M01 AC8 PENDING.
- **Next:** ACC-M07-B1 is a separate owner decision.

The status paragraphs below are historical snapshots and are superseded where they conflict with this one.

**CURRENT STATUS — M06 MERGED; M07 DESIGN APPROVED (2026-11-24, Beijing time; MERGE-M06, OD-M7-ALL, CR-009, AUTH-M07-PLAN-DOC).**

- **MERGE-M06:** M06 (ACC-M06) was merged into `main` via PR #9 with a normal merge commit, so `main` = `0d49d62`. PR CI run `45443395524` passed all three jobs on the first attempt.
- **OD-M7-ALL:** the M07 design (visit lifecycle, cancellation, dispute and simulated settlement) is **formally approved**:
  - decisions OD-M7-1…32;
  - deviations DV-1, DV-2 and DV-4…DV-8, each within its limits; DV-3 is withdrawn;
  - limitations L-M7-1…12, accepted for the classroom prototype only.
  - The authoritative design is `docs/engineering/M07_PLAN.md`.
- **CR-009:** for the isolated, fictional M07 classroom prototype only, independent human security and privacy review is recommended but not mandatory.
  - All automated, CI, AI-review, adversarial, owner-Windows and explicit-approval gates stay mandatory.
  - Independent human review of the actual release candidate remains **mandatory before any real public operation, real users, real payments or genuine sensitive data**.
  - CR-008 remains M06-only.
- **Still binding:** the M06 D3 scheduled-end cutoff, A1 (a Medium limitation for the classroom only), and all inherited limitations and deviations.
- **Still open or pending:**
  - O-05 and O-06 remain OPEN: the M07 timing and cancellation values are illustrative only.
  - M01 AC8 (the physical projector check) remains PENDING.
- **Visual design:** deferred until the functional milestones are stable, and not authorized.
- **Authorized:** only the documentation checkpoint AUTH-M07-PLAN-DOC.
- **NOT authorized:**
  - M07 Batch 1 or any other implementation;
  - application, test, schema, fixture or migration changes;
  - dependency or CI changes;
  - a PR, a merge, or any change to `main`;
  - deployment;
  - M08 or later;
  - visual-design implementation;
  - any access to the original Windows M02 installation, database or backups.
- **Next:** ACC-M07-PLAN-DOC, then a separate AUTH-M07-B1.

The status paragraphs below are historical snapshots and are superseded where they conflict with this one.

**INDEPENDENT HUMAN REVIEW NOT PERFORMED — OPTIONAL FOR M07 CLASSROOM PROTOTYPE UNDER CR-009 — REQUIRED BEFORE REAL PUBLIC LAUNCH.**

**CURRENT STATUS — M06 MILESTONE FORMALLY ACCEPTED (ACC-M06, 2026-11-24, Beijing time; AUTH-M06-CLOSEOUT-DOC).** M06 (booking, recipient consent, simulated payment, restricted meeting details) is accepted for the fictional, local-only classroom prototype. ACC-M06-B1 (`23b84ad`), ACC-M06-B2 (`640d966`), ACC-M06-B3 (`a2ae6c7`), then **ACC-M06**. **Final accepted application code: `a2ae6c7`.** Owner Windows **W1–W10 all PASSED** in the isolated `C:\gx-m06-sandbox`. The original Windows M02 installation, database and backups were **untouched**. **1594/1594 Vitest and 266/266 Playwright**. CI push `45359269389` passed; dispatch `45360864698` passed 3/3, with Windows unit passing on a re-run after the known, tracked Windows `bookings-concurrency` timeout flake. All approved deviations and limitations remain binding. **A1 is a Medium, classroom-only limitation. CR-008 remains in force. M01 AC8 remains PENDING.** No PR, merge, deployment, `main` change or M07+ is authorized. Paragraphs below are historical snapshots.

**INDEPENDENT HUMAN REVIEW NOT PERFORMED — OPTIONAL FOR CLASSROOM PROTOTYPE UNDER CR-008 — REQUIRED BEFORE REAL PUBLIC LAUNCH.**

**CURRENT STATUS — M06 / CR-008 (2026-11-24, Beijing time):** M06 Batch 1 (T0–T2) **FORMALLY ACCEPTED** (ACC-M06-B1, tested code `23b84ad`, report `f7cd1e5`, CI `45237319681`). Batch 2 (T3–T4) **AUTHORIZED** (AUTH-M06-B2) and implemented/tested at `640d966`; Batch 2 report `03f1e43` and CI runs `45336297559` (code) and `45338060284` (report) passed (Linux including Playwright, Windows unit; Windows smoke skipped on push). **ACC-M06-B2 remains PENDING separate owner approval. Batch 3 NOT AUTHORIZED.** CR-008 supersedes OD-M6-13's mandatory human-review gate **only for M06 fictional, isolated, local-only classroom acceptance**; automated tests, CI, AI code/security reviews, all approved authorization/consent/privacy/SQL/transaction safeguards and explicit owner gates remain mandatory. CR-007 was NOT triggered. Before genuine public operations, onboarding real users, processing real payments, or holding genuine sensitive participant data, an independent human security and privacy review of the actual release candidate is mandatory. This is not production/security certification. No PR, merge, deployment, `main` modification, M07+, or access to the original Windows M02 installation/database/backups is authorized. Older status paragraphs below are preserved as historical snapshots and superseded where inconsistent.

**INDEPENDENT HUMAN REVIEW NOT PERFORMED — OPTIONAL FOR CLASSROOM PROTOTYPE UNDER CR-008 — REQUIRED BEFORE REAL PUBLIC LAUNCH.**


**Planning revision:** v1.0 — 17 November 2026  
**Purpose:** Break the functional classroom demonstration into small, reviewable, reversible implementation slices, with acceptance evidence.  
**Status:** PROPOSED ROADMAP. Coding is authorized only per named milestone by the owner.

**CURRENT STATUS — M06 (2026-11-23, Beijing time): OD-M6-ALL APPROVED; M06 Batch 1 (T0–T2) AUTHORIZED (AUTH-M06-B1), NOT accepted.** M05 accepted (ACC-M05) and merged via PR #8 (`main` = `92d2d7b`, MERGE-M05). Approved design: `docs/engineering/M06_PLAN.md` (Revision 2 + Final Addendum + corrections C1–C4; OD-M6-9 Option B amends M05 limitation B2-L4; OD-M6-4 Option D: no re-request on a declined revision, one start/duration rescheduling, no price-only workaround, second recipient refusal ends the proposal). Batch 1 branch: `claude/m06-b1-booking-core` from `92d2d7b`. Mandatory independent human review after Batch 2 (OD-M6-13); CR-006 does not apply. **NOT authorized:** Batch 2/3 (HTTP routes beyond the M02 revoke hook, any UI), PR, merge, deployment, changes to `main`, new dependencies, CI changes, M07+, and any access to the original Windows M02 installation, database or backups. ACC-M06-B1 requires separate owner approval. M01 AC8 pending. Earlier paragraphs are historical and superseded where inconsistent.

**CURRENT STATUS — M05 (2026-11-22, Beijing time): M05 Batch 3 (T0, T5, T6, T7) FORMALLY ACCEPTED by the owner (ACC-M05-B3); M05 milestone NOT accepted.** Baseline `334cb1b4807886f3d7d8b81bdc280c622c0bc1bc`; final tested code `a8fa1f552b5594ac10ebe938705c9771756dae84`; documentation head at acceptance `6eda308639dfa36f97a9e8e07ffbdd41dbaf7c36`; branch `claude/wonderful-galileo-jt7l4w`. Evidence: 1317/1317 unit/integration, 226/226 browser, push CI `45033488339`, manual dispatch `45034269924` (Linux, Windows unit, Windows browser smoke; both attempts) and docs CI `45035917433` PASSED. Deviations D-B3-1…D-B3-8 APPROVED; limitations B3-L1–B3-L10 ACKNOWLEDGED (B3-L6 resolved; B3-L10 reduced, unresolved; not a relaxation of future requirements); the M01 AC8 projector check is not waived. **Final M05 gate:** the owner's isolated-sandbox Windows W1–W10 (runbook `docs/engineering/M05_WINDOWS_RUNBOOK.md`, target 2026-12-16) and a separate ACC-M05 decision. **NOT authorized:** further application-code changes, ACC-M05, PR, merge, deployment, `main`, M06+, fixture changes, and any access to the owner's original Windows M02 installation, database or external backups. The paragraph below records the earlier Batch 3 authorization.

**CURRENT STATUS — M05 (2026-11-22, Beijing time): M05 Batch 3 (T0, T5, T6, T7) AUTHORIZED (AUTH-M05-B3), NOT accepted.** Starting HEAD `334cb1b4807886f3d7d8b81bdc280c622c0bc1bc` (Batches 1 and 2 accepted). Approved B3-D1 (`#/proposal/<id>`, `#/negotiations` from the 我 tab), B3-D2 (bounded M04 browser-test edits only for the superseded disabled-M05-button expectations), B3-D3 (uncertain-write simulation by Playwright route interception, no production server change), B3-D4 (owner Windows W1–W10 targeted by 2026-12-16 Beijing time; fixtures unchanged). Binding clarifications B3-IC1–IC5. Authorized client scope = the approved Batch 3 file list plus `src/client/App.tsx` (no `api.ts`/`live.ts` changes). **Still NOT authorized:** M06+, schema/fixture/server-route/store/domain changes, new dependencies, CI workflow changes, PR, merge, deployment, changes to `main`, and any access to the owner's original Windows M02 installation, database or external backups. Batch 3 completion is not ACC-M05-B3 or ACC-M05; owner W1–W10 remain required.

**CURRENT STATUS — M05 (2026-11-22, Beijing time): M05 Batch 2 (T0, T3, T4) FORMALLY ACCEPTED (ACC-M05-B2).** Starting baseline `9472a7ac120485038c6176ac0cecae45005aca2c`; tested code `856c230905f3dc4cae9c520b6f957454c3324d3e`; documented branch head at acceptance `ef5bde9e30d891c3390e24f77715bd2896d72886`; branch `claude/wonderful-galileo-jt7l4w`. Evidence: 1283/1283 unit/integration, 158/158 browser, push CI `45000108782`, manual dispatch `45012434188` (Linux, Windows unit, Windows browser smoke all PASSED), docs CI `45013011060` PASSED. Deviations D-B2-1 (M03 recipient-read rule authoritative; a revoked manager cannot read or withdraw; the companion may still withdraw), D-B2-2 and D-B2-3 APPROVED; limitations B2-L1–B2-L8 ACKNOWLEDGED (not a relaxation of future acceptance criteria). **M05 as a whole is NOT accepted. Batch 3 (T5–T7) requires a separate AUTH-M05-B3**; client changes, PR, merge, deployment, M06+, schema/fixture changes and any access to the owner's original Windows M02 installation, database or external backups remain NOT AUTHORIZED. The paragraph below records the earlier Batch 2 authorization.

**CURRENT STATUS — M05 (2026-11-22, Beijing time): M05 Batch 2 (T0, T3, T4) AUTHORIZED (AUTH-M05-B2), NOT accepted.** Starting HEAD `9472a7ac120485038c6176ac0cecae45005aca2c` on `claude/wonderful-galileo-jt7l4w` (Batch 1 accepted, ACC-M05-B1). Approved B2-D1 (E03 at `GET /api/orders/:id/proposals`, exact M03 `canReadOrder` gate) and B2-D2 (an order with a live, unexpired reservation is hidden from all discovery including C03; negotiations continue via proposal routes; release re-lists only if all M04 conditions hold); binding safeguards B2-IC1–IC4. **Still NOT authorized:** Batch 3/M05 UI, schema or fixture changes, new dependencies, M06+, PR, merge, deployment, changes to `main`, and any access to the owner's original Windows M02 installation, database or external backups.

**CURRENT STATUS — M05 (2026-11-22, Beijing time): M05 Batch 1 (T0–T2) FORMALLY ACCEPTED (ACC-M05-B1).** Baseline `afd929963b22d190d7ed2b0aad938111f5b45f6f`; corrected, tested code `b0247c57319e7c005d8ad0368eaaa7e3ac984d1f`; documented branch head at acceptance `326878105d05c7f4b0a4f6fd4f5057f2d12a13b9`; branch `claude/wonderful-galileo-jt7l4w`. Evidence: 1255/1255 unit/integration, 158/158 browser, manual CI run `44986247738` (Linux, Windows unit, Windows browser smoke all PASSED), docs CI run `44986926057` PASSED; B1-L7 privacy correction implemented and tested. Deviations D1–D5 APPROVED; limitations B1-L1–B1-L11 ACKNOWLEDGED (not a relaxation of future acceptance criteria). CR-006 remains M05-only. **M05 as a whole is NOT accepted. Batch 2 (T3–T4), Batch 3, any PR/merge/deployment, M06+, new dependencies, and any access to the owner's original Windows M02 installation, database or external backups remain NOT AUTHORIZED** (Batch 2 needs a separate AUTH-M05-B2). The paragraph below records the earlier Batch 1 authorization state.

**CURRENT STATUS — M05 (2026-11-20, Beijing time):** M04 is formally accepted (ACC-M04) and **MERGED into `main` via PR #7**, merge `afd929963b22d190d7ed2b0aad938111f5b45f6f` (MERGE-M04; PR CI `44706934023` 3/3 PASS). This supersedes every "M04 unmerged / not accepted / M05 not authorized" statement below, all of which are kept unchanged as history. **The M05 design is APPROVED (OD-M5-ALL; `docs/engineering/M05_PLAN.md` Revision 2; CR-006 applies to M05 only; binding clarifications BC-1/BC-2). M05 Batch 1 (T0–T2) is AUTHORIZED (AUTH-M05-B1) against baseline `afd9299` on branch `claude/wonderful-galileo-jt7l4w`; it is NOT accepted.** Still NOT authorized: Batch 2/3, HTTP routes or UI for M05, the M04 discovery reservation wiring, M06+, new dependencies, any PR or merge, deployment, and any access to the owner's original Windows M02 installation, database or external backups. M01 AC8 (physical projector check) is still pending.

**CURRENT M04 ACCEPTANCE (2026-11-20, Beijing time):** Owner formally accepted Batch 3 (ACC-M04-B3) and whole M04 (ACC-M04) at **tested code `6e2b922`**. Owner-operated isolated Windows **W1–W10 all PASSED (owner-reported)**, CI `44597265641` at tested code **3/3 green** (847 unit/integration, 158 browser); B3-O1 requester indicator resolved. Historical authorization/acceptance paragraphs below remain as originally recorded, but their former "not accepted" status is superseded. All documented B1/B2/B3 and inherited earlier limitations acknowledged; M01 AC8 physical projector test pending; optional M04-only independent human review not performed (CR-005). **Only acceptance documentation authorized—no PR, merge, deployment, M05+, or original Windows M02 installation/database/external-backup operation.**
- **M00:** complete.
- **M01:** implementation complete and merged (PR #3); projector acceptance pending.
- **M02:** FORMALLY ACCEPTED by owner on 2026-11-19; PR #5 merged into `main` (`7de46b49`). Windows testing PASSED; independent review optional under CR-003 and not performed. Report: `M02_IMPLEMENTATION_REPORT.md`.
- **M03:** all 14 design decisions APPROVED (OD-11: presentation Thursday 2026-12-17, Beijing time). **Batch 1 (T0–T3) FORMALLY ACCEPTED by the owner on 2026-11-19 (Beijing time)**, checkpoint `df11fc6` on branch `claude/exciting-knuth-8z3v7p` (unmerged at Batch 1 acceptance; report `docs/engineering/M03_BATCH1_REPORT.md`). **Batch 2 (T4–T5) FORMALLY ACCEPTED by the owner on 2026-11-19 (Beijing time)**, checkpoint `25e8268` (report `docs/engineering/M03_BATCH2_REPORT.md`). M03 Windows owner tests **W1–W13 PASSED** (owner-operated and owner-reported, 2026-11-19 Beijing time, in an owner-authorized isolated M03 sandbox plus a disposable scratch migration rehearsal; WIN-M03-EVID, `docs/engineering/M03_IMPLEMENTATION_REPORT.md` §11a); bilingual 375/1280 px visual coverage PASSED (owner-confirmed). **Batch 3 (T6–T8) FORMALLY ACCEPTED by the owner on 2026-11-19 (Beijing time)**, checkpoint `519886f` (tested application code `4b0142d`; T6 `189f2aa`, T7 `cc782e6`, review fix `0a06629`, T8 `1a372d4`, owner-review correction `cc5d808`/`4b0142d`; report `docs/engineering/M03_IMPLEMENTATION_REPORT.md`; ACC-M03-B3). Accepted limitations L1–L11 remain unresolved/as documented. The original Windows M02 installation and its safety backup are preserved and NOT migrated; upgrading it to fixture-v3 remains PENDING SEPARATE OWNER AUTHORIZATION. Independent human review NOT PERFORMED (optional under CR-004). **M03 FORMALLY ACCEPTED by the project owner on 2026-11-19 (Beijing time)**, accepted documentation checkpoint `98c370a`, tested code `4b0142d` (ACC-M03). This is not production readiness or security certification; limitations L1–L11 remain accepted and unresolved; M03 MERGED into `main` via PR #6 (merge `0de9318`; MERGE-M03). M04 implementation and later milestones NOT AUTHORIZED; M04 planning/review may proceed with owner approval required before coding.
- **M04 (DESIGN APPROVED; BATCHES 1 AND 2 FORMALLY ACCEPTED; BATCH 3 (T5–T7) AUTHORIZED 2026-11-20 (AUTH-M04-B3), NOT ACCEPTED):** **M04 design decisions OD-M4-1…OD-M4-16 APPROVED** by the project owner on 2026-11-19 (Beijing time), including structured-only C03, read-only companion profiles, exactly three vetted additional fictional published orders, public aliases, final-day band-end expiry, disabled M05 actions, and M04-only CR-005 (optional independent human review; mandatory tests and owner acceptance unaffected). Revision 2: `docs/engineering/M04_PLAN.md`; record `OD-M4-ALL` in `docs/master/09_DECISION_LOG.md`. **M04 Batch 1 (T0–T2) FORMALLY ACCEPTED 2026-11-20** (ACC-M04-B1; tested code `f0b42e4`, report `df96abf`; D1–D4 approved and B1-L1–B1-L5 accepted, unresolved; CI `44566976848` 3/3 passing). **M04 Batch 2 (T3–T4) FORMALLY ACCEPTED by the owner 2026-11-20 (Beijing time)** (`ACC-M04-B2`; tested code `ccebaf8`, report `43ce611`, CI `44574663852` all three jobs PASS; B2-C1–B2-C4 approved, unresolved B2-L1–B2-L4 acknowledged). **M04 milestone as a whole NOT YET ACCEPTED. Batch 3 (T5–T7), PR, merge, deployment, M05+ and any original Windows M02 installation/database/external-backup operation NOT AUTHORIZED.** No PR or merge authorized. Original Windows M02 installation and backup remain untouched; M01 AC8 projector check pending.
- No integration, account setup or deployment is authorized.

> **Scope rule:** All people, services, addresses, appointments, messages, transactions and incidents in the app are fictional. Authentication, verification, money, outbound notifications and emergency operations remain mocked. Real research surveys/interviews are *separate* from in-app participation. The 49 confirmed PRs remain authoritative; the details below are suggested engineering milestones, not 12 additional product requirements.

## 1. Definition of done for every future milestone

A milestone is **not done** because a button appears or an AI says it has finished. It must satisfy all of these gates:

- **Scope:** exact PR IDs, relevant screen IDs and known out-of-scope behaviors recorded; no unauthorized requirement change.
- **Behavior:** a reviewer can demonstrate the specific happy path and a negative/error path from a versioned fictional fixture.
- **Permissions:** role, record ownership, state and data classification enforced at the trusted application boundary, including direct attempts that bypass the UI.
- **Tests:** applicable AT-series baseline, P-series negative cases and newly added unit/integration checks pass; double actions are idempotent where material.
- **Isolation:** no real payments, IDs, emails/SMS, emergency escalation, GPS tracking or publicly distributed content.
- **Quality:** clear Chinese copy, accessible controls, no raw errors, loading/empty/error states and no obvious layout failures.
- **Reviewability:** focused change, source control checkpoint, code-review notes, smoke-test evidence and known limitations documented.
- **Rollback:** a reliable revert to the last passing milestone and fixture version exists.
- **Approval:** team explicitly accepts the milestone before moving forward; implementation itself still requires separate initial authorization.

For non-code Milestone M00, this definition applies to design reviews and documentation rather than software tests.

## 2. Milestone dependency chain

**M00 planning/feasibility** → **M01 demo sandbox/fixtures** → **M02 identities and permissions** → **M03 orders/moderation** → **M04 discovery and profiles** → **M05 matching and accepted terms** → **M06 family/consent/mock-payment/confirmation** → **M07 visits/settlement** → **M08 messaging** → **M09 social** → **M10 repeat/reviews/enforcement** → **M11 integrated classroom readiness**.

Research workstream **R0 → R1 → R2** proceeds separately and joins the presentation at M11. No milestone grants permission for a real pilot or public launch.

### Milestone M00 — Planning and feasibility gate (NOW; no code)

**Goal:** resolve only the design choices that would make the first functional demo incoherent, and decide how the classroom demo is to be shown. **Status: COMPLETE (final documentation sign-off given 2026-11-17; see `docs/M00_DECISION_SHEET.md`).**

**Input:** approved PR register; screen and data design v1; architecture review v1.

**Tasks:**
1. Review/select the proposed role-aware navigation and core screen inventory (without treating all 18 sketches as final visual designs).
2. ~~Confirm the class-demo path inside WeChat~~ — superseded by CR-001: confirm local browser demo on the owner's laptop, phone-browser option, projector and backup (resolved by M00 D2).
3. Specify a small allowed-service whitelist and an explicit excluded-service list (PR-003).
4. Agree a simulated but **independent** accountless elderly consent mechanism; family manager must not be able to self-approve.
5. Choose the simplest feasible approximate synthetic map presentation, without actual-user GPS.
6. Freeze initial fictional personas, sample orders, mock amounts and the illustrative mock clock/cancellation/dispute settings, explicitly *not* treating values as real policies.
7. Assign the team member who verifies sensitive permissions and accepts milestone results independently of the coding agent.

**Evidence/gate:** a one-page M00 decision sheet listing G1–G7 from the architecture review with each item marked approved / deferred / blocker. No coding until an explicit implementation authorization and no public publication requirement.

### Milestone M01 — Demo sandbox, persistent fixtures and guarded reset

**Goal:** an isolated shell that knows it is a fictional demo, remembers state, allows operator-only persona switching, and can reset atomically.

**Status: IMPLEMENTATION COMPLETE**, merged into `main` via PR #3 (merge `ba2a96b`, 2026-11-18).
- Owner's Windows functional testing: PASSED.
- Automated Linux and Windows tests: PASSED.
- **AC8 physical projector check: PENDING.**
- Also delivered: bilingual interface (CR-002) and a Host-header security patch.
- Report: `M01_IMPLEMENTATION_REPORT.md`.

**Screen IDs:** D00, OPS and a shared demo banner.  
**PRs:** 038–044, 027, 040–041.  
**Proposed slice:** minimal mobile-web navigation shell (CR-001); synthetic accounts; persisted fixture dataset; version label; separate operator ability to switch persona; explicit reset confirmation and coherent restoration.

**Acceptance evidence:**
- Reloading preserves an edited fictional record; reset restores the entire graph to the baseline, including its linked ledger/message records.
- Ordinary persona or direct request cannot reset or switch role; only the authorized operator can.
- No real credentials or active external payment/notification connections exist.
- Guest and ordinary screens visibly say 演示环境 / 虚构数据.

**Negative tests:** P-16, P-17, P-18; AT-22, AT-24.  
**Rollback point:** clean fixture snapshot and tagged source revision.

### Milestone M02 — Mock eligibility, role/record permissions and family authorization

**Status: FORMALLY ACCEPTED (2026-11-19).** T0–T8 complete; PR #5 merged into `main` (`7de46b49`). Owner Windows testing W1–W10 PASSED (owner-reported); independent human review optional per CR-003 and not performed. M01 AC8 physical projector check remains PENDING separately; M03 was not yet authorized at that historical point. Plan: `M02_PLAN.md`; report: `M02_IMPLEMENTATION_REPORT.md`.

**Goal:** establish trusted access boundaries *before* private marketplace data exists.

**Screen IDs:** verification subpages, E01, F02 (minimal), operator persona controls.  
**PRs:** 001–002, 006, 011–012, 022–023, 028–030, 033, 035.

**Proposed slice:** synthetic account capabilities and mock phone/identity/student/orientation statuses; adult student eligible vs ineligible; elderly self-account; accountless recipient; one active manager whose authorization is independently represented; suspension/revocation gates.

**Acceptance evidence:**
- Eligible companion role requires mock identity, student status and safety orientation, not just a profile checkbox.
- Family manager can access their assigned recipient but cannot see unrelated recipient records, create a second active manager, or self-record elder's consent.
- Revoking manager authority immediately removes related actions; generic role flag injection does not grant access.

**Negative tests:** P-04–06, P-15; AT-01, AT-06, AT-18.  
**Rollback point:** account/recipient/authorization fixture v1.

### Milestone M03 — Order authoring and deterministic screening

**Status: Batch 1 (T0–T3) FORMALLY ACCEPTED 2026-11-19 (checkpoint `df11fc6`); Batch 2 (T4–T5) FORMALLY ACCEPTED 2026-11-19 (checkpoint `25e8268`); Batch 3 (T6–T8) FORMALLY ACCEPTED 2026-11-19 (checkpoint `519886f`, tested code `4b0142d`; report `M03_IMPLEMENTATION_REPORT.md`); W1–W13 PASSED 2026-11-19 (owner-reported; isolated sandbox and scratch rehearsal; WIN-M03-EVID); original Windows M02 installation preserved, not migrated (upgrade PENDING SEPARATE OWNER AUTHORIZATION); M03 AS A WHOLE FORMALLY ACCEPTED 2026-11-19 (ACC-M03; documentation checkpoint `98c370a`, tested code `4b0142d`); MERGED into `main` via PR #6 (`0de9318`); M01 AC8 PENDING; M04 implementation NOT AUTHORIZED.** Detailed plan: `M03_PLAN.md` (Revision 3; all 14 decisions approved, including OD-11 with presentation date 2026-12-17; acceptance evidence basis per CR-004).

**Goal:** authorized requesters can publish an allowed order and see a rejected/held disallowed one.

**Screen IDs:** E01/E02, MOD queue (minimal).  
**PRs:** 001, 003, 005, 008, 021, 024, 033.

**Proposed slice:** create/edit draft with category, description, duration, proposed fee, fixed date or flexible window, public/home meeting type and approximate synthetic zone; screen initial and material edits with simple deterministic rules; allow moderator review.

**Acceptance evidence:**
- A Mahjong order publishes; medication/intimate-care/lifting request is held or rejected.
- An edit from allowed to disallowed is rescreened; private address or phone isn't returned in published card fields.
- Only appropriate requester can modify their own order; closed/held order cannot accept applications.

**Negative tests:** P-01, P-13; AT-03, AT-17 (order part).  
**Rollback point:** pre-order schema + seeded permissible/flagged orders.

### Milestone M04 — Restricted list/map discovery and companion profiles

**Goal:** approved student sees consistent list/map search and requesters can view companion profiles, without leaking a recipient's identity or address.

**Screen IDs:** C01/C02/C03/C05.  
**PRs:** 004–008, 018, 020, 022–023, 033.

**Proposed slice:** common filtered synthetic order projection shown in cards and approximate map bubbles; empty/loading cases; approved student-only access; a simple allowed companion profile with rates, allowed activities and eligibility indicator; direct booking entry point (confirmation later).

**Acceptance evidence:**
- Map/list produce identical order identifiers for the same filters; only approximate location visible.
- Guest, basic member and unauthorized companion cannot fetch detailed order data, even by guessed ID or direct call.
- Profile rate can be viewed by an eligible requester but is not itself a confirmed booking.

**Negative tests:** P-01, P-02, P-15; AT-05, AT-15, AT-16 (pre-booking).  
**Rollback point:** query/projection and order map fixture checkpoint.

### Milestone M05 — Two entry paths, applications, structured counteroffers, final terms

**Implementation outcome — ACC-M05 (2026-11-23): FORMALLY ACCEPTED** by the owner for the isolated fictional classroom demo. Final tested application code `a8fa1f5`, owner-tested documentation checkpoint `d3764c9`; 1317/1317 unit/integration, 226/226 browser, all 3 jobs of manual CI `45034269924` passed, owner-operated isolated Windows W1–W10 10/10 PASS (owner-reported). Previously accepted limitations remain and M01 AC8 projector check is pending; no PR, merge, deployment, M06+ code or original M02 Windows data operation authorized.

**Goal:** posted-order application and direct-profile request converge into the same negotiated and agreed booking proposal.

**Screen IDs:** C04/E03/C05 and common agreement summary.  
**PRs:** 008, 018–019, 021, 023.

**Proposed slice:** applicant proposal; direct request; price/time/duration/activity as one immutable terms revision; counteroffer with explicit dual acceptance; invalidation of stale approvals on material changes; exact time finalized from a flexible window.

**Acceptance evidence:**
- Student counters ¥80 to illustrative ¥100; both must accept the **same** revision before proceeding.
- Direct request and order application produce equivalent agreed terms and the same subsequent workflow.
- A revised start time invalidates prior acceptance; simultaneous/stale submissions cannot confirm incompatible terms.

**Negative tests:** P-07; AT-07, AT-14.  
**Rollback point:** proposal/terms versioning with automated race/idempotency checks.

### Milestone M06 — Consent, mock payment, confirmation and restricted meeting details

**Design outcome — OD-M6-ALL (2026-11-23): DESIGN APPROVED; Batch 1 (T0–T2) AUTHORIZED (AUTH-M06-B1), NOT accepted; Batch 2/3 not authorized.** Approved baseline `docs/engineering/M06_PLAN.md`, including OD-M6-9 Option B (revocation terminates the revoked manager's live proposals; amends M05 B2-L4) and OD-M6-4 Option D (recipient-refusal and single-rescheduling policy). The goal, screens, PRs, acceptance evidence and negative tests below are unchanged; additional M06 tests are specified in the plan. Rollback point: fixture-v6 with a verified fixture-v5 backup and baseline `92d2d7b`.

**Goal:** finalize a fictional booking only after manager permission where applicable, independent recipient prior consent, accepted final terms and mock payment; then disclose a fake meeting address only to the selected companion.

**Screen IDs:** F02, A01 and meeting-detail sheet.  
**PRs:** 002, 005, 012–013, 017, 023, 028–030, 039, 042.

**Proposed slice:** independent mock recipient consent tied to exact appointment version; simulated payment adapter/ledger; confirmed booking creation; fake address field classified separately; access revocation after cancel/suspension.

**Acceptance evidence:**
- Family manager approval alone never confirms; mock consent must be recorded by the independent simulator.
- Confirm blocked until final dual agreement, recipient pre-consent and exactly one successful mock payment event.
- Unselected, canceled or unrelated actor cannot fetch fictional meeting secret; no actual charge or address lookup.

**Negative tests:** P-02, P-03, P-06, P-09; AT-02, AT-13 (payment piece), AT-16, AT-22, AT-27.  
**Rollback point:** agreed-terms/consent/mock-ledger/secret fixture checkpoint.

### Milestone M07 — Visit lifecycle, cancellation, dispute and simulated settlement

**Approved design (OD-M7-ALL, 2026-11-24, Beijing time):** `docs/engineering/M07_PLAN.md` is authoritative for the M07 design. The milestone text below is unchanged. No M07 batch is authorized; each batch needs a separate `AUTH-M07-Bx` and `ACC-M07-Bx`.

**Goal:** complete the booking journey without assuming a companion's checkout alone proves service delivery.

**Screen IDs:** A02, completion/dispute and notification sheets.  
**PRs:** 013–014, 016–017, 031–032.

**Proposed slice:** arrival reconfirmation, check-in/check-out, requester completion confirmation/dispute, an illustrative mock clock advancing the dispute window, automated *mock* payout only when uncontested, canceled/no-show/emergency states, in-app simulated status notices and reporting.

**Acceptance evidence:**
- Arrival consent refusal prevents check-in; an authorized participant can open a report.
- Disputed visit never settles automatically; an unanswered but undisputed review may settle after the simulated window.
- Double check-out or payment callbacks do not create duplicate ledger entries; no emergency provider is contacted.

**Negative tests:** P-08–10, P-18; AT-10, AT-12, AT-13, AT-27–28.  
**Rollback point:** appointment lifecycle and mock ledger invariants checkpoint.

### Milestone M08 — Member messaging and booking conversation access

**Approved design (OD-M8-ALL, 2026-12-02, Beijing time):** `docs/engineering/M08_PLAN.md` is authoritative for the M08 design (OD-M8-1…34, IC-M8-1…8; CR-010). The milestone text below is unchanged. No M08 batch is authorized; each batch needs a separate `AUTH-M08-Bx` and `ACC-M08-Bx`.

**Goal:** make ordinary social DMs and booking-associated communication work among fictional accounts without bypassing trust boundaries.

**Screen IDs:** M01 and booking chat.  
**PRs:** 010, 023, 031, 035, 042.

**Proposed slice:** stranger request inbox, accept/decline/block, thread membership, booking conversation between legitimate parties, send/read persistence, concise report action and friendly failure states.

**Acceptance evidence:**
- Stranger's message enters requests; normal conversation cannot proceed until acceptance.
- Unrelated/blocked account fails direct thread read; restricted or canceled booking access follows documented limits.
- Messages survive reload and reset with fixtures; no SMS/WeChat message leaves sandbox.

**Negative tests:** P-11–12; AT-09, AT-22.  
**Rollback point:** messaging and thread-membership test state.

### Milestone M09 — Community feed, photo authorization and content moderation

> **2026-12-03 (OD-M9-ALL):** the approved M09 design is `docs/engineering/M09_PLAN.md`. It adds the owner's in-app notification requirement (four categories; the social slice in M09) and tracks DR-M9-1…6 (bookmarks, saved posts, nearby feed, combined indicator, notification preferences, photographic asset bank) as deferred, not cancelled. Implementation needs AUTH-M09-B1.

**Goal:** demonstrate the app's social differentiation without creating a real public community.

**Screen IDs:** F01/F03/MOD.  
**PRs:** 009–010, 025, 034–035, 038–039, 042.

**Proposed slice:** guest-visible demo feed; member post/comment/like/follow; simple deterministic moderation checks and a case queue; standing scoped *mock* permission for identifiable fictional recipients, withdrawal and removal of affected content.

**Acceptance evidence:**
- Guest sees only public-style synthetic posts and cannot publish or see private order data.
- Member can post and interact; flagged or edited harmful content routes to a reviewer.
- Revoking media authorization blocks new publication and changes availability of affected controlled media; no real photograph or unlicensed third-party content.

**Negative tests:** P-14, P-19; AT-08, AT-17 (social part), AT-19, AT-29.  
**Rollback point:** social/media fixture and moderation records.

### Milestone M10 — Repeat visits, reviews, risk controls and full secondary paths

> **2026-12-04 (AUTH-M10-PLAN-DOC):** the proposed M10 design is `docs/engineering/M10_PLAN.md`. It is presented for plan acceptance, with open owner decisions OD-M10-1…33 (including the proposed CR-012). Implementation needs a separate AUTH-M10-B1.

**Goal:** ensure the 49 approved requirements are represented at least minimally beyond the one happiest booking path.

**Screen IDs:** REV, favorites/rebook, recurrence, cancellation and appeal sheets, moderator UI.  
**PRs:** 004, 015–016, 021, 024–025, 031, 034–036.

**Proposed slice:** favorite and direct rebook, simple recurring plan with individually cancellable visits, bilateral review with selective visibility, confidential incident separate from star ratings, temporary suspension + human decision + appeal, clear platform booking policy without private-chat surveillance.

**Acceptance evidence:**
- A canceled weekly instance is not treated as consent to the next one.
- Sensitive client review text never appears in public projection; serious complaint follows confidential case workflow.
- Temporary risk restriction blocks new service actions; false report alone does not permanently ban someone; authorized moderator can decide appeal.

**Negative tests:** P-19–20; AT-04, AT-11, AT-20–21.  
**Rollback point:** repeat-booking and review/enforcement fixture checkpoint.

### Milestone M11 — Integration, target-device assurance, and presentation freeze

**Goal:** demonstrate an end-to-end fictional booking in the mobile browser and on the projector laptop (CR-001), reliably, with honest fallback artifacts.

**Screen IDs:** all selected; OPS reset; test status.  
**PRs:** 026–027, 038–045, 049 and all relevant earlier PRs.

**Proposed slice:** full regression/security suite, two matching paths, family path, safety refusal, real-device testing, fixture reset rehearsal, deterministic sample records, graceful failure messages, truthful video and screenshots, coherent Chinese copy and citations in marketing slides.

**Acceptance evidence:**
- All P0 AT-series cases and blocking negative tests pass; known P1 simplifications clearly documented.
- Operator performs complete reset then full classroom walkthrough with distinct elder, family and student personas; no external side effects.
- Live demo runs in the mobile browser and on the projector laptop (CR-001). Backup video/screenshots match the actual working app.
- Marketing narrative explicitly separates public research, primary respondents, assumptions, MiroFish and fictional app activity.

**Negative tests:** AT-22–26, AT-29–30 plus full regression; P-01–P-20 as applicable.  
**Rollback point:** frozen classroom-demo candidate, immutable fixture version and matching backup recording.

## 3. Parallel marketing workstream (independent of coding)

| Research gate | Task | Evidence required |
|---|---|---|
| R0: protocol design | Specify research question, Beijing segment hypotheses, sampling plan, interview/survey wording, consent for research participation | Methodology sheet; source ledger; no app recruitment/real booking. |
| R1: evidence gathering | Secondary demographics and competitor scan; modest student and demand-side interviews/surveys if feasible; optional MiroFish scenarios | Dates, sample counts, recruitment channels, questionnaire, raw aggregated responses, simulation assumptions and limitations. |
| R2: recommendation | Compare elderly vs relative demand segments, pricing interest vs student pay expectation, channel feasibility and differentiation | Evidence-labeled segment recommendation, uncertainty statement, actionable acquisition experiment ideas; platform-fee decision remains open pending economics. |

Research interviewees are not app participants. Do not use simulated adoption rates as measured demand, and never invent quotations, sample sizes or survey responses (PR-046–049).

## 4. Minimal classroom walkthrough and fallback

| Sequence | Operator action | Observable outcome | Negative safeguard shown |
|---|---|---|---|
| 0 | Authorized operator resets to fixture v1 | Fictional profiles/orders/posts restored | Ordinary role cannot reset |
| 1 | Switch to elderly requester, create Mahjong order | Published after screening | Medical-care order rejected/held |
| 2 | Switch to approved student; list/map and apply | Same filtered results; synthetic neighborhood only | Basic user denied order details |
| 3 | Counter ¥80 → ¥100; requester accepts | Both accept same final price/time | Stale one-sided revision blocked |
| 4 | Operator records recipient's separate prior mock consent; requester mock pays | Booking confirmed and ledger updated | No manager self-consent, no real charge |
| 5 | Selected student views fake location, obtains arrival consent, checks in/out | Restricted address, state and in-app notices update | Unselected student denied; arrival refusal blocks |
| 6 | Requester confirms completion; show payout/review | Single mock settlement; review eligible | Dispute blocks payout |
| 7 | Family-manager accountless recipient example | Manager linked to one recipient; separate visit consent | Unrelated manager denied |
| 8 | Show DM request, post/comment, scoped photo consent | Social and messaging effects persisted | Stranger DM blocked until accepted; revocation prevents post |
| 9 | Rebook/favorite; demonstrate moderator report | Repeat relationship and safety workflow | No automatic permanent ban from report count |
| 10 | Present market evidence and show backup video option | Research and app separate; live demo can fail gracefully | No fictional evidence represented as real survey data |

## 5. Traceability and global stop conditions

| Baseline requirement group | Primary milestone(s) | Source tests |
|---|---|---|
| PR-001–008 roles, scope and matching | M02–M06, M10 | AT-01–07 |
| PR-009–016 social, messaging, safety | M02, M07–M10 | AT-08–12, AT-28–29 |
| PR-017–023 money, discovery and privacy | M03–M07 | AT-13–16, AT-27 |
| PR-024–030 moderation, platform and family | M00–M04, M06, M09–M10 | AT-17–18, AT-30 |
| PR-031–037 safety, verification, fee | M02, M06–M07, M10 | AT-10–13, AT-19–21 |
| PR-038–045 isolation, agent governance and demo | M00–M02, M11 | AT-22–25, AT-30 |
| PR-046–049 research and evidence | R0–R2, M11 | AT-26 |

**Global stop:** no source-control checkpoint; regression failure; unauthorized record read; hidden live call; fabricated/sensitive user data; missing consent gate; broken ledger invariants; unapproved PR change; unrepeatable fixture reset; or an attempted public release. Fix and retest before further milestones.

## 6. Agent handoff template for future, explicitly approved milestones

Use the following one-page briefing **only after separately authorizing that specific coding milestone**:

| Field | Required content |
|---|---|
| Milestone | Mxx name and current source-of-truth version |
| Goal | One observable user task and negative test, not “build entire app” |
| Approved PRs | Exact PR IDs and unchanged policy |
| Screens/data | Specific screen IDs, entities, projections and permissions |
| Mock/live boundary | Explicit forbidden external calls and sample fixtures |
| State rules | Entry, transition, exit, revocation and retry behavior |
| Tests before acceptance | Mapped AT/P IDs, fresh negative test, device check if appropriate |
| Deliverables | Files affected, screenshots/test evidence, changed fixture version |
| Rollback | Commit/tag and data reset/migration reversal |
| Approval gate | Team review status; do not autonomously begin next milestone |

**Requested completion report:** `PR coverage | change summary | touched files | tests and observations | data/privacy consequences | remaining defects | rollback | next design decision`.

## 7. Assumptions deliberately NOT locked by this plan

We are **not** choosing a specific front-end framework, backend language, database vendor, cloud service, map SDK, WeChat merchant account, actual consent contact channel, real student screening provider, age/minor policy, duration for cancellation/dispute window, detailed recurring scheduler, public legal terms, platform-fee model, or initial demand-side target. Each needs the appropriate level of later review or research; class fixtures may hold illustrative labels but not pretend to settle business or legal policy.

**Implementation remains prohibited until a separate explicit request.** This plan is for preparation, review and eventual constrained handoff.
