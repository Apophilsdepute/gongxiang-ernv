# M08 implementation report — messaging (social and booking communication)

**Status (2026-12-02, Beijing time): Batches 1 and 2 FORMALLY ACCEPTED (ACC-M08-B1, ACC-M08-B2). Batch 3 FORMALLY ACCEPTED (ACC-M08-B3; tested code `7640f50`, documentation `845033d`). ALL THREE ENGINEERING BATCHES ACCEPTED; FINAL ACC-M08 PENDING THE OWNER'S WINDOWS W1–W10.** Final ACC-M08 additionally requires the owner's Windows W1–W10 (`M08_WINDOWS_RUNBOOK.md`) and a separate owner decision. `main` = `a4a6f87` (unchanged).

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

## 5. Not authorized
Final ACC-M08 (pending W1–W10 and a separate decision); a PR, a merge or any change to `main`; M09; the comprehensive redesign, rewards, deployment; real data or integrations; any access to the owner's Windows installations, databases or backups.
