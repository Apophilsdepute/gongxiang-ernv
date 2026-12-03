# M08 implementation report — messaging (social and booking communication)

**Status (2026-12-03, Beijing time): M08 COMPLETE — FORMALLY ACCEPTED, MERGED INTO MAIN AND POST-MERGE VERIFIED (MERGE-M08, §7).** ACC-M08-B1, ACC-M08-B2, ACC-M08-B3 and final ACC-M08 accepted for the isolated, fictional classroom prototype; owner Windows W1–W10 all PASS (WIN-M08-EVID, owner-reported).

<details><summary>Status line at ACC-M08 (historical)</summary>

**Status (2026-12-02, Beijing time): M08 FORMALLY ACCEPTED IN ITS ENTIRETY (ACC-M08) for the isolated, fictional classroom prototype. ACC-M08-B1, ACC-M08-B2 and ACC-M08-B3 accepted; owner Windows W1–W10 all PASS (WIN-M08-EVID, owner-reported). Not merged: `main` = `a4a6f87` (unchanged); the merge needs a separate AUTH-M08-MERGE.**

</details>

<details><summary>Earlier status line (historical)</summary>

**Status (2026-12-02, Beijing time): Batches 1 and 2 FORMALLY ACCEPTED (ACC-M08-B1, ACC-M08-B2). Batch 3 FORMALLY ACCEPTED (ACC-M08-B3; tested code `7640f50`, documentation `845033d`). ALL THREE ENGINEERING BATCHES ACCEPTED; FINAL ACC-M08 PENDING THE OWNER'S WINDOWS W1–W10.** Final ACC-M08 additionally requires the owner's Windows W1–W10 (`M08_WINDOWS_RUNBOOK.md`) and a separate owner decision. `main` = `a4a6f87` (unchanged).

</details>

**INDEPENDENT HUMAN REVIEW NOT PERFORMED — OPTIONAL FOR THE M08 CLASSROOM PROTOTYPE UNDER CR-010 — REQUIRED BEFORE REAL PUBLIC LAUNCH.** This is a fictional, isolated, local-only classroom prototype; nothing here is production readiness or security certification.

## 1. Design and governance
- Approved design: `M08_PLAN.md` (OD-M8-1…34, CR-010, IC-M8-1…8; ACC-M08-PLAN-DOC).
- Decision record: `docs/master/09_DECISION_LOG.md` (AUTH/ACC entries for each batch).

## 2. Batches
| Batch | Scope | Tested code | State | Report |
|---|---|---|---|---|
| 1 | Pure messaging domain; fixture-v8 and the verified v7→v8 migration with backup, rollback and reset; social requests, acceptance, decline, reconsider; accepted conversations; unread counts and social read receipts; directional blocks; rate limits; exact replay; caller-only `viewer`; FIX-1 (fresh identity after the body read) | `6b5037e` | **Accepted** (ACC-M08-B1) | `M08_BATCH1_REPORT.md` |
| 2 | Booking-thread readers and senders (∩ `bookingViewFor`), creation, send, read; unified inbox; multi-party blocks; message reports; `/api/mod/message-reports` with the historical-involvement conflict of interest | `d06433e` | **Accepted** (ACC-M08-B2) | `M08_BATCH2_REPORT.md`, `M08_SECURITY_NOTES.md` |
| 3 | Server session generation and mandatory request-generation binding (L-M8-15 remediation); client identity safeguards; minimal bilingual UI (消息, conversations, booking chat, 消息举报审核) and entry links; two M08 Windows smoke scenarios | `7640f50` (after AUTH-M08-B3-FIX-1; earlier `81ed219`) | **Accepted** (ACC-M08-B3) | `M08_BATCH3_REPORT.md` |

## 3. Evidence at the Batch 3 tested code `7640f50`
- Local: typecheck; Vitest **2196/2196** (2166 accepted + 12 `m08-session-generation` + 18 `m08-client`); build; `npm audit` 0 vulnerabilities; Playwright **376/376** (312 accepted + 64 `m08.spec.ts`); Windows smoke selection 30/30.
- The earlier tested code `81ed219` (2191, 360, 30) stays in the record; AUTH-M08-B3-FIX-1 corrected two client findings (`M08_BATCH3_REPORT.md` §9).
- CI at `7640f50`: push CI `46940217005` and the single manual dispatch `46943600134` (Windows smoke 30/30) passed on attempt 1 (`M08_BATCH3_REPORT.md` §9.4); at `81ed219`: §6.

## 4. Limitations (all binding)
- **L-M8-15:** remediated within the demonstrated M08 server-side scope (ACC-M08-B3; this does not establish generation binding for M01–M07 mutations or instantaneous cross-tab display clearing): every M08 mutation is bound to the session generation it was created under (`X-Expected-Generation`), so a stale operation after A → B → A, a re-selection, a reset or a session replacement is refused (409 / 401) without a write. Not claimed beyond what the tests in `m08-session-generation` and `m08-stale-session` demonstrate; M01–M07 writes are not generation-bound (out of scope).
- **L-M8-16:** unresolved (unconfirmed Windows concurrency failure).
- **L-M8-17:** OPEN, Medium, temporarily accepted for the classroom only (identity correlation through block probing).
- **L-M8-18:** accepted at classroom scale (per-request query cost).
- Proposed in Batch 3 (`M08_BATCH3_REPORT.md` §7–§8, amended in §9.5 after AUTH-M08-B3-FIX-1): deviations D-B3-1…3 and limitations L-B3-1…4 — all accepted at ACC-M08-B3 (L-B3 within classroom scope). D-B3-2: before the viewer is established, the badge relies on the matching authoritative session-generation token; once the viewer is known, it additionally requires the exact viewer match; the badge never adopts the viewer itself.
- Client safeguards are best effort within one browser profile (BroadcastChannel is same-origin and best effort); the server remains the enforcement for every write.
- Inherited: L-M8-1…14 as dispositioned; L-B4-2; **L-B2-2 OPEN**; B1-L10/B1-L11 unresolved; B1-L3/B1-L4; O-05/O-06 OPEN; M01 AC8 PENDING; the 30 s Windows default.

## 5. Owner Windows acceptance (WIN-M08-EVID)
**Owner-executed and owner-reported.** The implementing agent did not execute, observe or independently verify these checks; no screenshots or logs are claimed. Sandbox `C:\gx-m08-sandbox`, port 8798; W1 from `a4a6f87` (fixture-v7) to `7640f50` (fixture-v8).

| Check | Result |
|---|---|
| W1 — Migration, backup and existing data preservation | PASS |
| W2 — Seeded message request and acceptance | PASS |
| W3 — New request, decline and reconsideration | PASS |
| W4 — Block and unblock | PASS |
| W5 — Path A booking conversation and non-binding chat | PASS |
| W6 — Family booking and authorization revocation | PASS |
| W7 — Cancelled booking and read-only conversation | PASS |
| W8 — Message reporting, moderation and evidence clearing | PASS |
| W9 — Action-specific account restriction | PASS |
| W10 — Identity safeguards, offline operation, reset and responsive layout | PASS |

W10 included: cross-tab draft invalidation; cross-tab logout; local messaging without internet; reset to fixture-v8 seeded data; messaging entry following A → B, A → B → A and logout; Chinese and English mobile layout; literal HTML rendering, line breaks and long-message wrapping. All previous installations, databases and backups remained untouched (owner statement). Record: `M08_WINDOWS_RUNBOOK.md` §5.

## 6. Final acceptance (ACC-M08, owner, 2026-12-02, Beijing time)
- **M08 accepted in its entirety** for the isolated, fictional classroom prototype.
- **References:** tested code `7640f50b3ba5e3619334e050b5f713bc4cbc1e62`; documentation close-out `845033d9274cdaf90d8ed81305f5ab41b9f901ac`; ACC-M08-B3 checkpoint `02be8f0020e62499d6db632a01ec97fb129770b1` (push CI `46953639439`, attempt 1, passed); fixture-v8; branch `claude/determined-bohr-b2931m`; `main` = `a4a6f87` (unchanged).
- **Automated evidence:** Vitest 2196/2196; Playwright 376/376; Windows smoke 30/30; typecheck, build, audit passed. Tested-code push CI `46940217005`, the single manual dispatch `46943600134` and documentation CI `46948915376` all passed on attempt 1.
- **Limitations (all binding):**
  - L-M8-15 remediated within the demonstrated M08 server-side scope;
  - L-M8-16 unresolved; **L-M8-17 OPEN** (temporary classroom-only disposition); L-M8-18 accepted at classroom scale;
  - L-B3-1…4 accepted within classroom scope;
  - **L-B2-2 OPEN**; B1-L10/B1-L11 unresolved; B1-L3/B1-L4 inherited;
  - O-05/O-06 OPEN; M01 AC8 PENDING;
  - all other inherited limitations and decisions unchanged.
- CR-010 remains binding. **INDEPENDENT HUMAN REVIEW NOT PERFORMED — OPTIONAL FOR THE M08 CLASSROOM PROTOTYPE UNDER CR-010 — REQUIRED BEFORE REAL PUBLIC LAUNCH.** This acceptance is not production readiness, security certification, public-launch authorization or multi-device deployment authorization.

## 7. Integration into `main` (MERGE-M08, 2026-12-03, Beijing time)

- **PR #11** (`claude/determined-bohr-b2931m` → `main`; 30 feature commits, 95 files, +11,945 / −124) merged at 2026-12-03 07:12:04 UTC under AUTH-M08-MERGE with a **normal merge commit**, guarded on head `21e75b5`.
- **Merge commit** `91b221093c7d3ac57f15efda58f084cf9663ec97`: first parent `a4a6f87027f4aeb3ccc36db3c36c9060eb09b097` (previous `main`), second parent `21e75b57e1907fe34ac21e8917ba03cb5f218020` (accepted feature head). Full feature history preserved; feature branch kept at `21e75b5`.
- **Equivalence:** merged tree `27cab7f09b9e72651edf4fd79795ea7b18811541` = accepted feature head tree. Every non-documentation file (application, tests, scripts, schema, workflows, package and lock files, configuration) is identical to tested code `7640f50b3ba5e3619334e050b5f713bc4cbc1e62`.
- **CI (all attempt 1):**
  - PR CI `47053718794` on head `21e75b5`: Linux `144071770202`, Windows unit `144071770243`, Windows smoke `144071769791` — passed.
  - `main` push CI `47055995813` on `91b2210`: Linux `144079382907` (Vitest 2196/2196; Playwright 376/376; audit 0) and Windows unit `144079383306` (2196/2196; audit 0) passed; Windows smoke `144079384910` skipped on push (expected).
  - `main` manual dispatch `47058223099` on `91b2210`: Linux `144086895685` (Vitest 2196/2196; Playwright 376/376), Windows unit `144086895145` (2196/2196), Windows smoke `144086895507` (30/30) — passed.
- **Isolated post-merge verification — executed by Claude, distinct from the owner-reported W1–W10.** Code exported with `git archive` (`a4a6f87` and `91b2210`) into temporary agent-controlled directories; fresh databases; a random sandbox-only passcode; loopback ports 8821–8822.

  | Check | Result |
  |---|---|
  | fixture-v7 → fixture-v8 migration | PASS: a fresh fixture-v7 database created by the accepted M07 code (`a4a6f87`) with a confirmed Path B booking (`bk-2257b321f2e66145`; version 4, 90 min) and 王阿姨's bio `升级前`; merged `main` reported `fixture-v8` |
  | Backup creation and content | PASS: `data/backups/demo-fixture-v7-….sqlite` created and recorded in the `fixture_upgrade` audit event. Its SHA-256 differs from the source file (SQLite writes the backup itself); logical content identical: `fixture-v7`, integrity `ok`, 32 tables, 85 rows with identical per-table counts, identical booking row, bio `升级前` |
  | Booking and profile preservation | PASS: after the upgrade 李女士 and 小陈 read the booking (confirmed, version 4, 90 min, visit `scheduled`, money `held`); booking row identical; bio `升级前`; among v7 tables only `audit_events` (+1 `fixture_upgrade`) and `meta` (+2 backup file and hash) changed; six new M08 tables; integrity `ok` |
  | Messaging after upgrade | PASS: 王阿姨's inbox shows the seeded social conversation with 小林 (caller `viewer` and session-generation header present); 李女士 reads the booking thread (200) |
  | Reset and demo clock | PASS: after a +15 min advance (simulated), reset restored `fixture-v8`, offset 0, no bookings (the booking returns 404), the fixture bio and the seeded conversation |
  | Loopback-only operation | PASS: every server announced `127.0.0.1` only; a connection to the container's non-loopback address was refused |
  | No observed outbound effects | PASS: only local requests were made; the automated no-network tests passed in CI |

  No owner Windows installation, database, sandbox or backup was accessed or modified; no additional owner W1–W10 execution is required.
- **Limitations:** unchanged and binding (§4, §6). **CR-010:** independent human review not performed; required before a real public launch. Not production readiness or approval for real-world operation.
- **Status:** **M08 COMPLETE.** The next gate is a separate AUTH-M09-PLAN.

## 8. Not authorized
M09 planning (separate AUTH-M09-PLAN) or implementation; the comprehensive redesign, rewards, deployment; real data, external notifications or integrations; any access to the owner's Windows installations, databases, sandboxes or backups.
