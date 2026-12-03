# M08 Batch 2 report — booking communication, live authorization, reports and moderation

**Status (2026-12-02, Beijing time): IMPLEMENTED AND VERIFIED; TESTED CODE `d06433e` PUSHED; PRESENTED FOR ACC-M08-B2; NOT ACCEPTED.** Tested code `d06433e` (`d06433e415eddc4492ea131d9632a556755ce5bc`); baseline: accepted Batch 1 code `6b5037e`, documentation `b41c113`; T0 `379d9d7`. `main` = `a4a6f87` (unchanged). The accepted-test adaptation was approved and applied (AUTH-M08-B2-ADAPT-1, §6).

**INDEPENDENT HUMAN REVIEW NOT PERFORMED — OPTIONAL FOR THE M08 CLASSROOM PROTOTYPE UNDER CR-010 — REQUIRED BEFORE REAL PUBLIC LAUNCH.**

---

## 0. T0 — governance and implementation preparation

### 0.1 Preflight (2026-12-02)
- Remote `main` = `a4a6f87027f4aeb3ccc36db3c36c9060eb09b097` (unchanged).
- Feature branch `claude/determined-bohr-b2931m` head = `b41c11320764beafd25ad201fd6ba8fc892fc282` (local = remote); working tree clean.
- `git diff 6b5037e b41c113 -- src tests package.json package-lock.json .github` is empty: the application and tests are identical to the accepted tested code `6b5037e`.
- Fixture version `fixture-v8` (`FIXTURE_V8_VERSION`); the six M08 tables, their guards and the closed-world `v8SchemaProblems` are in place.
- Accepted baseline: Vitest 2095 (1941 M01–M07 + 145 Batch 1 + 9 FIX-1), Playwright 312, Windows smoke 26.
- **ACC-M08-B1** and **AUTH-M08-B2** are recorded in `docs/master/09_DECISION_LOG.md` and the four status documents in this T0 commit (no separate ACC-M08-B1 push).

### 0.2 Batch 2 file allowlist (AUTH-M08-B2 §10; `M08_PLAN.md` §I.1)
**Application:**
- `src/domain/messaging.ts`, `src/store/messaging.ts`, `src/server/routes/messages.ts`;
- new `src/server/routes/mod-messages.ts`;
- `src/server/app.ts` — route mount only;
- `src/server/routes/orders.ts` — `STATUS` map only, and only if necessary (the messaging routes keep their own local map, Batch 1 deviation 1, so no change is planned).

**New tests:** `tests/integration/m08-{booking-chat,booking-lifecycle,booking-revocation,reports,moderator-privacy,idor-sweep,m07-compat,booking-concurrency}.test.ts`, with M08-specific support helpers and workers under `tests/support/m08*.ts`.

**Existing tests:** unchanged, except the one authorized diagnostic line (§0.5).

**Documentation:** this report, `docs/engineering/M08_SECURITY_NOTES.md`, the governance and status files.

**Not touched:** every accepted M01–M07 application file (M06/M07 helpers are imported read-only: `bookingViewFor`, `loadVisitCtx`, `REL_ACTOR`, `effectiveStatus`, `canModerate`, `effectiveTimeInTx`), the session infrastructure (`src/server/session.ts`, `src/server/routes/ops.ts`; L-M8-15 stays temporarily accepted), the schema, fixture, migration, seeds and reset, dependencies, the workflow, timeouts and the SQLite busy timeout.

**Stop rule:** if a needed helper is not exported, or a structural defect requires a schema change, implementation stops and the exact deviation is submitted.

### 0.3 Checkpoints and rollback points
| Checkpoint | Content | Rollback |
|---|---|---|
| T0 | This governance record; the §0.5 diagnostic line | `b41c113` |
| T1 | Booking-thread reader/sender sets, GET/POST booking thread, booking send/read, unified inbox and summary, booking projections, multi-party blocks; FIX-1 identity protection reused by every new mutation | T0 |
| T2 | Message reports; `/api/mod/message-reports` list, detail and close with the historical-involvement conflict of interest | T1 |
| T3 | The eight new suites, reviews, gates, tested-code push CI, report and security notes | T2 |

Local commits are pushed only after every gate passes (one tested-code push, then one documentation push), strictly sequentially. Per `M08_PLAN.md` §I.3 no manual dispatch is scheduled for Batch 2; any evidence that would warrant one is reported first.

### 0.4 Test matrix (`M08_PLAN.md` §I.2, Batch 2 scope)
| Suite | Catalogue IDs | Content |
|---|---|---|
| `m08-booking-chat` | N27–N31, N92–N93, N107–N109 | Reader and sender sets on real bookings (Path A self, Path B manager); creation requires current send eligibility; GET never creates; authorized read-only open; role labels; projection key allowlists; no handles, account ids or unauthorized names; inert free text; restriction refuses create and send only |
| `m08-booking-lifecycle` | N33–N35, N98 | The real `effective_status` / `sub_stage` matrix: pending (live and stale), void, cancelled, scheduled, visit_active, awaiting_review, disputed, needs_review, closed:* — sendable versus read-only with the approved reason; history retained |
| `m08-booking-revocation` | N32, N94–N97, N110–N114 | Revoked manager loses read, badge and report rights at once; generation-B and replacement managers excluded; unbound requester excluded; distinct account-holding recipient participates as herself; accountless recipient never a principal; replay after lost permission |
| `m08-reports` | N36–N44, N107 | Report eligibility (current reader, not own message, message in that thread), one per reporter per message, strict categories, no sanctions, no automatic effects, audit ids only |
| `m08-moderator-privacy` | N38–N39, N99–N101 | Moderator authority server-derived and fresh; OPS alone refused; conflict of interest via member, booking party, bound or revoked manager, historical sender, historical reader, reporter; conflicted rows omitted; evidence key allowlist |
| `m08-idor-sweep` | N60 | Every Batch 2 route × every persona × foreign, unknown and malformed ids |
| `m08-m07-compat` | N88, N102–N104 | Blocks never alter booking, consent, visit, money, dispute, incident, notice or clock state; STOP, emergency, cancel, dispute and incident routes unaffected; M01–M07 table checksums identical after every M08 mutation type; no external effects |
| `m08-booking-concurrency` | N53–N54 | Worker races: revocation vs send, block vs send, lifecycle mutation vs send, create vs create; FIX-1 interleavings on the new mutation routes |

Test-only setup on scratch databases builds the distinct account-holding recipient scenario (no fixture change). Every accepted test (2095 Vitest, 312 Playwright, 26 Windows smoke) is preserved; none is weakened.

### 0.5 L-M8-16 diagnostic adaptation (AUTH-M08-B2 §9) — exact one-line change
`tests/integration/m08-concurrency.test.ts:121` (the eight-parallel-sends test):

```diff
-    expect(rs.every((r) => r.ok)).toBe(true);
+    expect(rs.every((r) => r.ok), `L-M8-16: ${JSON.stringify(rs.map((r, i) => (r.ok ? null : { worker: i, error: r.error, message: (r as { message?: string }).message })))}`).toBe(true);
```

- Only the assertion message changes. The predicate, the expected value, the worker count, the barrier, the sequence assertion, the coherence check, setup, cleanup, timing and budget are unchanged; no application code changes.
- The message lists, per worker, only its refusal code or captured exception text (a non-ok result never carries a message body). Successful workers appear as `null`.
- It does not resolve L-M8-16. A recurrence is preserved and investigated; no automatic retry.

### 0.6 T0 push CI
| Run | Event | SHA | Attempt | Jobs | Result |
|---|---|---|---|---|---|
| `46848939036` | push (T0 governance + diagnostic line) | `379d9d7` (`379d9d7235f579e5ed71af6c39eda40872287868`) | 1 | Linux `143348308546`: Vitest 2095/2095, Playwright 312/312; Windows unit `143348308129`: 2095/2095 (30 s default unchanged); Windows smoke `143348310967`: skipped on push, as expected | **success** |

---

## 1. Implemented contracts (T1–T2)

### 1.1 Booking-thread authority (`src/store/messaging.ts` `bookingChat`; §C.3, §D.2)
**Readers** R(K) = { companion; recipient self-account if any; the requester **only if** `REL_ACTOR(requester)` } ∩ { accounts for which the accepted `bookingViewFor(K)` is defined }, derived live from the accepted read helpers `loadVisitCtx`, `REL_ACTOR` and `bookingViewFor` (imported read-only).

| Account | Reader | Label | Why |
|---|---|---|---|
| Selected companion | ✔ | `companion` | candidate; `bookingViewFor` defined |
| Recipient who booked for herself (Path A) | ✔ | `requester_self` | self-account; the requester is the self-account |
| Distinct account-holding recipient (manager booked) | ✔ | `recipient` | self-account; speaks as herself |
| Active, originally bound manager | ✔ | `family_manager` | `REL_ACTOR` true |
| Revoked manager | — | — | `REL_ACTOR` false (bound authorization revoked) |
| Generation-B manager (re-authorized) | — | — | bound authorization is still the revoked one; no A1 extension (OD-M8-6) |
| Replacement manager | — | — | not the booking's requester |
| Unbound legacy requester | — | — | `REL` false for `unbound` |
| Unselected applicant, unrelated account, moderator, operator | — | — | not a candidate |
| Accountless recipient (李奶奶) | — | — | no account; never a principal |

Every non-reader receives the identical caller-only 404 on every thread route.

**Senders** S(K) (`decideBookingSend`, evaluated inside the write transaction): a current reader who is `active` (IC-M8-1), in a sendable phase, and has no active block in either direction with any other current reader.

### 1.2 Phase matrix (`bookingChatPhase`; accepted enums only; OD-M8-4/5)
| `effective_status` (M07) | `sub_stage` (M06) | Chat | `read_only_reason` |
|---|---|---|---|
| `pending` | `awaiting_venue`, `awaiting_consent`, `awaiting_payment` | sendable | — |
| `pending` | `stale` | read-only | `pending_stale` |
| `scheduled`, `visit_active`, `awaiting_review` | — | sendable | — |
| `void`, `cancelled` | — | read-only | `booking_ended` |
| `disputed`, `needs_review` | — | read-only | `under_review` |
| `closed:*` (and anything unexpected: fails closed) | — | read-only | `booking_closed` |

History stays readable for current readers in every phase. A restricted reader sees `read_only_reason: 'account_restricted'`; a reader involved in a block sees `send_not_allowed` (neutral; never who blocked whom).

### 1.3 Routes and precedence
| Route | Contract |
|---|---|
| `GET /api/messages/bookings/:bookingId/thread` | reader → 200 `{viewer, thread_id\|null, can_send, read_only_reason}`; never writes; non-reader/unknown/malformed → 404; a query string → 400 after read authority |
| `POST /api/messages/bookings/:bookingId/thread` | body `{expected_viewer}`; 401 → FIX-1 identity (409 `viewer_changed`) → 404 non-reader → 400 body → existing thread 200 (no write) → 403 `account_restricted` → 409 `thread_read_only` + `reason` → 403 `send_not_allowed` → 201 + audit `booking_thread_created {thread_id, booking_id}` |
| `POST /api/messages/threads/:id/messages` (booking) | §D.4: 401 → 409 `viewer_changed` → 404 non-reader → 400 body → exact replay 200 / 409 `idempotency_key_reused` → 403 `account_restricted` → 409 `thread_read_only` + `reason` → 403 `send_not_allowed` → 429 → 409 `thread_full` → 201 |
| `POST /api/messages/threads/:id/read` (booking) | as social; monotonic; no receipt is ever shown to others |
| `GET /api/messages/threads/:id` (booking) | `{viewer, thread: {id, kind, booking_id, title, version}, members: [{label}], messages: [{id, seq, mine, sender_label, body, at}], has_more, can_send, read_only_reason, counterpart_read_seq: null}` |
| `POST …/threads/:id/accept\|decline\|reconsider` on a booking thread | 404 (requests are social only) |
| `POST /api/messages/threads/:id/messages/:msgId/report` | body `{category, expected_viewer}`; 401 → 409 → 404 (non-reader, unknown or malformed id, message not in that thread) → 400 body (`category` from the closed catalogue) → 400 `self_report` → 409 `report_exists` → 201 `{viewer, report_id, category, status: 'open'}` + audit `message_report_filed {report_id}`; restriction does not apply |
| `GET /api/mod/message-reports` | 401 → 403 `not_moderator` → 400 query → 200 `{viewer, reports}`; conflicted reports omitted; open first, then oldest first |
| `GET /api/mod/message-reports/:id` | 401 → 403 `not_moderator` → 403 `conflict_of_interest` → 404 → 400 query → 200 `{viewer, report}` |
| `POST /api/mod/message-reports/:id/close` | body `{outcome, expected_viewer}`; 401 → 409 `viewer_changed` → (in the transaction) 403 `not_moderator` → 403 `conflict_of_interest` → 404 → 400 body → exact replay 200 / 409 `invalid_transition` → 200 + audit `message_report_closed {report_id}` |

### 1.4 Projections (structural separation, §C.1)
- **Unified inbox** = the union of the social query and the booking query, each independently authorized; sorted by last sequence. Booking item keys exactly `{thread_id, kind, booking_id, title, unread, last_seq, can_send, read_only_reason}`; social items unchanged and carry no booking data. `summary.unread_total` counts only threads readable now.
- **Booking title:** the label the caller's own accepted booking projection already shows — the companion alias for a party, the start time for the companion. No handle, account id or counterpart name appears in any booking projection; messages carry role labels only.
- **No booking read receipts** (`counterpart_read_seq` is always null); no message previews; no new notice type; `mock_notifications` is never written.
- **Moderator evidence** (§F.3) keys exactly `{report_id, category, status, outcome, reported_at, closed_at, thread_kind, message: {body, at, sender_role}}`; `sender_role` is a booking label or `member`. Never names, handles, account ids, booking ids, other messages, the reporter or the closer.

### 1.5 Conflict of interest (§F.2, IC-M8-8)
I(thread) = social members; for booking threads the stored requester (a revoked manager included), the companion, the recipient self-account and the **bound** manager; for both kinds every historical sender, every account with a read marker and every reporter of any message in the thread. Membership in I is historical and never shrinks when participant access is lost. Moderator authority is `canModerate` (stored grant and current capability), checked fresh on every request and again inside the close transaction; the operator flag is never consulted.

### 1.6 FIX-1 identity protection on every new mutation
The Batch 1 FIX-1 logic is now a shared, exported helper `liveIdentity` in `src/server/routes/messages.ts`, used by every messaging write and by the moderator close route (no copy of the original stale pattern). After the asynchronous body read it re-resolves the live session, rejects a deleted or cleared session (401), checks the reset epoch and the captured actor (409), validates `expected_viewer` against the fresh handle, and hands only the fresh identity to the handler. Restriction, participant authority, blocks, phase and moderator authority are re-read inside each write transaction. L-M8-15 (A → B → A) remains as accepted; the session infrastructure is unchanged.

## 2. Changed-file inventory (relative to T0 `379d9d7`)
**Application (within the §0.2 allowlist):**
- `src/domain/messaging.ts` — booking labels, read-only reasons, `bookingChatPhase`, `decideBookingSend`, report and close body parsers, `decideClose` (additive).
- `src/store/messaging.ts` — `bookingChat` (live R(K)), `bookingRoleOf`, booking access and titles, unified `readable`, the union inbox and summary, paging shared by both kinds, booking send and read, `createBookingThread`, `bookingThreadFor`, `fileReport`, `isModerator`, `involvedIn`, `moderatorReports`, `moderatorReport`, `closeReport`. Read signatures gained `now` (used for the accepted booking projection).
- `src/server/routes/messages.ts` — the shared `liveIdentity` (FIX-1, unchanged semantics), the status map extended (`self_report`, `not_moderator`, `conflict_of_interest`, `thread_read_only`, `report_exists`), `reason` in error envelopes, three new routes.
- new `src/server/routes/mod-messages.ts` — `/api/mod/message-reports` list, detail, close.
- `src/server/app.ts` — one import and one mount line; the adjacent M08 comment updated so it no longer says reports are unmounted (deviation D-B2-6).
- `src/server/routes/orders.ts` — **not changed**.

**Tests (new):** `tests/integration/m08-{booking-chat,booking-lifecycle,booking-revocation,reports,moderator-privacy,idor-sweep,m07-compat,booking-concurrency}.test.ts`; `tests/support/m08-booking.ts`; `tests/support/m08-booking-race-worker.ts`.

**Tests (existing):** only the T0 diagnostic line (§0.5) and the approved AUTH-M08-B2-ADAPT-1 adaptation of `tests/integration/m08-social-privacy.test.ts:48–61` (§6).

**Documentation:** this report; `docs/engineering/M08_SECURITY_NOTES.md`; the governance and status files.

## 3. Test evidence
| Suite | Tests | Covers |
|---|---|---|
| `m08-booking-chat` | 15 | R(K) on Path A, Path B and the distinct recipient; GET never writes; creation and idempotency; strict bodies; projections and key allowlists; inert free text; restriction; multi-party blocks; replay after a block; D-B2-2 read-only POST on an existing thread |
| `m08-booking-lifecycle` | 8 | the real-enum phase matrix, history retention, replay in a read-only phase |
| `m08-booking-revocation` | 7 | revoked, generation-B, replacement and unbound managers; unselected applicant; unrelated personas; replay after lost permission |
| `m08-reports` | 6 | eligibility, duplicates, self-report, cross-thread ids, blocked-out party, strict categories, restriction, no effects |
| `m08-moderator-privacy` | 9 | 401/403 order, OPS separation, restricted moderator, evidence allowlist, close-only triage, conflicts via membership, bound/revoked/generation-B manager, replacement manager not involved, historical sender or reader after unlinking, reporter; D-B2-3/D-B2-4 added fields and stale-identity precedence |
| `m08-idor-sweep` | 4 | six personas × every Batch 2 route × own, foreign, unknown and malformed ids; moderator routes |
| `m08-m07-compat` | 10 | N88 isolation after every M08 mutation type; STOP, emergency, incident, dispute, cancel and venue flows identical with and without blocks; static no-network scan of the Batch 2 files |
| `m08-booking-concurrency` | 12 | worker races (revoke/block/cancel vs send, create vs create, parallel sends) with coherence checks; FIX-1 interleavings on every new mutation route |

**Mutation checks (evidence that the tests detect the defects they target):**
- Reverting `writeBody` to the pre-FIX-1 captured identity makes the four identity-change interleavings fail (switch, logout, reset, revocation); the restriction and block interleavings still pass because those are re-read inside the transaction.
- Removing the historical sender, reader and reporter queries from `involvedIn` makes the historical-involvement conflict test fail.

## 4. Review findings and dispositions
**Fresh AI code review** (independent agent; read-only; probes in a scratch copy): no Critical or High.

| # | Severity | Finding | Disposition |
|---|---|---|---|
| M1 | Medium | The historical sender/reader/reporter part of the conflict set had no test that would detect its removal | **Fixed:** new test (a former distinct recipient who only sent or only read, unlinked and granted moderator, stays conflicted); mutation-checked |
| L1 | Low | Role-label logic duplicated (`roleOf`, `senderRole`) | **Fixed:** one `bookingRoleOf` |
| L2 | Low | Per-request cost of inbox/summary/moderator list grows linearly | **Recorded:** proposed L-M8-18 |
| L3 | Low | `outcome` and `closed_at` in the evidence beyond the §F.3 list | **Recorded:** deviation D-B2-3 |
| L4 | Low | Opening an existing thread returns 200 to any current reader, not only S(K) | **Recorded:** deviation D-B2-2 (follows §C.3 "opens read-only") |
| L5 | Low | Misnamed interleaving test; no booking send/read interleavings; no booking replay-after-block test | **Fixed:** renamed; new booking send (A → B, logout) and booking mark-read interleavings; replay-after-block test |
| I1 | Info | Close checks `expected_viewer` before `not_moderator` | **Recorded:** deviation D-B2-4 (IC-M8-3 step 2 before any lookup) |
| I2 | Info | A requester without REL_ACTOR gets 404 (not a reader), never 403 | Consistent with §C.3; no change |
| I3 | Info | `mod-messages.ts` imports helpers from `messages.ts`; unnecessary casts | One cast removed; the shared import is intentional (one FIX-1 implementation) |

**Adversarial security review** (independent agent; 13 scenarios, about 120 HTTP probes on scratch databases): no Critical or High.

| # | Severity | Finding | Disposition |
|---|---|---|---|
| S1 | Medium | Linkage oracle: under the approved OD-M8-14 rule, blocking a handle flips one's own booking `can_send`, so a block/lift scan links a booking alias to a social handle and display name (both directions) | **Open for owner decision:** proposed L-M8-17 with options (booking-scoped blocks; only between accounts with a social thread; rate-limit block/lift). Not changed silently — it is approved product policy |
| S2 | Low | Per-request cost (about 167 prepared statements per booking thread per summary poll) | **Recorded:** proposed L-M8-18 |
| S3 | Info | The conflict set reads `self_account_id` live (no runtime writer exists) | Recorded in the security notes |
| S4 | Info | Extra non-identifying keys (`outcome`, `closed_at`, `booking_id`, `last_seq`); 500 paths carry no `viewer` | Recorded: D-B2-3, D-B2-5; 500 follows L-M8-14 |

## 5. Implementation deviations (for decision at ACC-M08-B2; none is implicitly approved)
1. **D-B2-1 — read signatures take `now`.** `inbox`, `summary` and `readThread` (store) take the request time, because a booking's chat phase comes from the accepted, time-dependent booking projection (`bookingViewFor`; `sub_stage = stale` once the start has passed). The routes pass the same clock as the accepted booking GET routes. Effect: none on social behaviour; booking phases agree with the booking screens.
2. **D-B2-2 — POST on an EXISTING booking thread by a read-only reader.**
   - **GET** `…/bookings/:bookingId/thread` never writes and never creates; a current reader learns `thread_id` (or null), `can_send` and `read_only_reason`.
   - **POST** `…/bookings/:bookingId/thread` creates a thread only for a caller with **current send eligibility** S(K) (active, sendable phase, no block with another reader); otherwise 403 `account_restricted`, 409 `thread_read_only` or 403 `send_not_allowed`, and nothing is written. The creation policy is unchanged.
   - **Departure from the plan's POST wording:** `M08_PLAN.md` §E.4 lists the POST caller as "member of S(K)". When a thread **already exists**, the implementation returns it (200, `can_send: false` with the reason) to any **current reader**, including a restricted, blocked or read-only-phase reader. This follows §C.3 ("a reader not in S(K) opens an existing thread read-only") and is presented for explicit decision.
   - **Demonstrated** (`m08-booking-chat`, "D-B2-2"): for a restricted reader, a reader involved in a block, and both readers after cancellation, the POST returns the existing thread with no database or audit change (independent-connection snapshot); a non-reader gets the identical 404 with no write; the booking still has exactly one thread. Read authority is checked first in the transaction (`bookingChat(...).readers`), so this path cannot bypass current read authorization or create a thread.
3. **D-B2-3 — additional response fields.**
   | Field | Location | Content | Privacy rationale |
   |---|---|---|---|
   | `outcome` | moderator evidence (`GET /api/mod/message-reports`, `/:id`, close response) | `null` or a `REPORT_OUTCOMES` enum value | review metadata only; no person, account or booking |
   | `closed_at` | moderator evidence | `null` or an ISO timestamp | review metadata only; `closed_by` is never returned |
   | `booking_id` | booking inbox items (`GET /api/messages/inbox`) | the booking id the caller already holds in their own accepted booking projection | identifies the caller's own booking, needed to reach the existing structured booking routes; never a person, handle or account id; social items never carry it |
   | `last_seq` | booking inbox items | an integer message count marker | already present on social items; no identity |
   
   **Demonstrated:** `leaksNothing` asserts no member handle, persona id (`p-`), thread id in evidence, booking id in evidence, message id in evidence, or any fixture display name in the moderator list, detail and closed-report evidence (`m08-moderator-privacy`, including "D-B2-3 / D-B2-4"), and no handle, persona id or counterpart name in booking inbox items and thread views (`m08-booking-chat`).
4. **D-B2-4 — close precedence.** On `POST /api/mod/message-reports/:id/close`, the live-identity and `expected_viewer` check (400 malformed / 409 `viewer_changed`) runs **before** 403 `not_moderator`, as for every M08 write (IC-M8-3, §D.4 step 2); the §F.3 order (403 `not_moderator` → 403 `conflict_of_interest` → 404) applies after it. **Demonstrated:** a stale-identity close answers the identical 409 (with the caller's own `viewer` only) for a real and an unknown report id, for a moderator and a non-moderator, with no write — so it reveals neither the report's existence nor moderator-only information.
5. **D-B2-5 — booking error extras.** `thread_read_only` carries a viewer-visible `reason` (`pending_stale`, `booking_ended`, `booking_closed`, `under_review`); new caller-own codes `self_report` (400) and `report_exists` (409). Effect: the caller learns only facts about their own action.
6. **D-B2-6 — `app.ts` comment.** The existing M08 comment beside the route mounts was corrected so it no longer states that reports and moderation are unmounted (comment only; the code change is one import and one mount line).
7. **D-B2-7 — booking titles.** A party sees the companion alias from their own booking projection; the companion sees the booking start time (their projection shows no counterpart name). Effect: no new identity disclosure in either direction.

## 6. Accepted-test adaptation — APPROVED (AUTH-M08-B2-ADAPT-1) and APPLIED in `5166fa1`
The accepted Batch 1 test `tests/integration/m08-social-privacy.test.ts:48–61` asserted Batch 1-only behaviour ("booking threads exist structurally but are unreachable in Batch 1": both parties got 404 on their own booking thread). AUTH-M08-B2 authorizes exactly that access; the stage-specific requirement is superseded. Exact applied diff (`git diff 61aa687 5166fa1`):

```diff
-// inaccessible booking threads (Batch 2 runtime not authorized). Scratch databases only.
+// booking threads reachable only by their current readers (AUTH-M08-B2-ADAPT-1). Scratch databases only.
@@
-describe('Booking threads exist structurally but are unreachable in Batch 1', () => {
-  it('a booking thread (inserted directly) is 404 to its own parties and never listed', async () => {
+describe('Booking threads are reachable only by their current readers (AUTH-M08-B2 supersedes the Batch 1-only expectation)', () => {
+  it('a booking thread (inserted directly) is readable and listed for its own parties, and the identical 404 for everyone else', async () => {
     const t = app();
     const { bookingId } = pathA.pending(t);
     const at = new Date(t.clock.ms).toISOString();
@@
     for (const persona of ['p-wang', 'p-chen']) {
       const m = await as(t, persona);
-      for (const call of routesFor(m, 'th-00000000000000b1')) expect(await call()).toEqual(notFound(m));
+      expect((await noWrite(t, () => thread(m, 'th-00000000000000b1'))).status).toBe(200);
+      expect(JSON.stringify((await get(m, '/inbox')).body)).toContain('th-00000000000000b1');
+    }
+    for (const persona of ['p-zhou', 'p-community', 'p-li-daughter', 'p-moderator']) {
+      const m = await as(t, persona);
+      for (const call of routesFor(m, 'th-00000000000000b1')) expect(await noWrite(t, call)).toEqual(notFound(m));
       expect(JSON.stringify((await get(m, '/inbox')).body)).not.toContain('th-00000000000000b1');
     }
```

**Semantic justification:** the test still builds a genuine booking and its booking thread. The two genuine readers (requester-self and companion) now read it (200, with no database or audit change) and see it in their inboxes, as Batch 2 requires. The refusal side is retained and strengthened: four unrelated personas (previously none) receive the identical 404 on every applicable thread route (read, paged read, send, mark-read, accept, decline, reconsider), each verified to cause no database or audit mutation, and never see the thread in their inbox. The test count is unchanged (a stage-compatibility adaptation, not a deletion). The rest of the file is unchanged. Before the adaptation it was the only failing test; afterwards the file passes 9/9.

## 7. Proposed limitations (classroom only; for ACC-M08-B2)
- **L-M8-17 — identity correlation through block probing (Medium; open; preferred disposition: temporary classroom-only acceptance).**
  - **Mechanism:** under the approved combination of cross-context blocking (blocks are by social handle, OD-M8-13) and booking-chat send eligibility (a block in either direction with any other current reader bars sending, OD-M8-14), a booking party who blocks a social handle sees their own `can_send` change on the booking thread (GET `…/thread`, inbox items, thread view, the 403 on send) exactly when that handle belongs to another current reader. Scanning the directory with block, check, lift links the counterpart's booking alias to their social handle and display name, in either direction (requester-self ↔ companion; companion ↔ family manager).
  - **Affected guarantee:** separation of social identity from protected booking identity (§C.1, §C.7; OD-M8-10). **Structural** identifier separation still holds (no booking projection carries a handle, account id or counterpart name); this is an **indirect behavioural inference**, not a field leak. It is not harmless, not resolved and not suitable for genuine sensitive data.
  - **Remediation alternatives (each needs owner approval; none applied):** booking-scoped blocks that never take a social handle; applying booking-chat blocks only between accounts that already share a social thread; rate-limiting block and lift (reduces probing frequency only — it does **not** eliminate the inference). No weakening of safety-related blocking is proposed. Remediation and an independent security and privacy review are mandatory before genuine public operation.
- **L-M8-18 — per-request query cost (Low; classroom scale only).**
  - **Pattern:** for every booking thread a caller is a structural party to, `inbox` (and therefore `summary`, which the client polls every ≤ 3 s) runs `loadVisitCtx` (which loads every manager authorization) and `bookingViewFor` once per candidate reader (up to three; the companion's view also evaluates `meetingDetail`), then block lookups for each reader pair. `GET /threads/:id` derives the booking context twice (probe, then page). `GET /api/mod/message-reports` scans every report and computes `involvedIn` plus the sender's role per report, with no pagination.
  - **Measured:** about 167 extra prepared statements per booking thread per summary call (security review), about 9.7 ms and 320 statements per inbox call with two booking threads (code review).
  - **Scaling concern:** linear growth with booking threads per caller and with total reports; polling multiplies it. No production scalability is claimed from the fictional fixture. No optimization or schema change is made.

## 8. Final local verification on the tested code `d06433e` (Node 24.22.3; Chromium 1243 via `PW_CHROMIUM_PATH`)
- `npm run typecheck`: passed. `npm run build`: passed. `npm audit --omit=dev --audit-level=high`: 0 vulnerabilities.
- `npx vitest run`: **2166/2166** (114 files) = the 2095 accepted tests (including the 9 FIX-1 regressions and the adapted `m08-social-privacy` test) + 71 new Batch 2 tests. The previously failing stage-specific test passes (`m08-social-privacy` 9/9). The SQL-integrity, migration, authorization, concurrency and isolation suites are all included and pass; the L-M8-16 diagnostic message is preserved.
- `npx playwright test --trace off`: **312/312** (9.0 min).
- The working tree was clean at `d06433e` throughout the run. No dependency, workflow, timeout, SQLite-setting, schema, fixture, migration or session-infrastructure change; no accepted M01–M07 application file changed; the only accepted-test changes are the T0 diagnostic line and the approved §6 adaptation.

## 9. Checkpoints and CI (strictly sequential)
| Commit | Content |
|---|---|
| `379d9d7` | T0: governance (ACC-M08-B1, AUTH-M08-B2) and the L-M8-16 diagnostic line |
| `37e2166` | T1–T3: booking chat, reports, moderator review, eight new suites |
| `61aa687` | Batch 2 report and security notes (pending decision) |
| `5166fa1` | AUTH-M08-B2-ADAPT-1: the approved accepted-test adaptation |
| `d06433e` | additive tests demonstrating D-B2-2, D-B2-3 and D-B2-4 — **tested code** |

| Run | Event | SHA | Attempt | Jobs | Result |
|---|---|---|---|---|---|
| `46848939036` | push (T0) | `379d9d7` | 1 | Linux `143348308546`: 2095/2095, Playwright 312/312; Windows unit `143348308129`: 2095/2095; Windows smoke `143348310967`: skipped on push | **success** |
| `46859202307` | push (tested code) | `d06433e` | 1 | Linux `143383677552` (10:14:59–10:26:28 UTC): Vitest 2166/2166, Playwright 312/312; Windows unit `143383679434` (10:15:00–10:28:45 UTC): 2166/2166 (30 s default unchanged; `m08-concurrency` passed, no L-M8-16 recurrence); Windows smoke `143383680447`: skipped on push, as expected | **success** |

The local commits `37e2166`, `61aa687` and `5166fa1` reached the remote only with the single tested-code push. The documentation close-out push that adds this table follows; its CI is recorded in the final handover and the decision log.

- No manual dispatch was run for Batch 2 (`M08_PLAN.md` §I.3; AUTH-M08-B2-ADAPT-1 §8).

## 10. For owner decision and still binding
- **For decision at ACC-M08-B2:** D-B2-1…7 (§5); L-M8-17 (Medium; temporary classroom-only acceptance proposed) and L-M8-18 (§7).
- **Security review evidence retained** (§4): fixed findings (code review M1, L1, L5) are distinguished from recorded deviations (L3, L4, I1) and from proposed residual limitations (S1 → L-M8-17; L2/S2 → L-M8-18). The implementation is **not** claimed to be free of privacy risk.
- **Still binding:** CR-010; L-M8-1…16 as dispositioned at ACC-M08-B1 (L-M8-15 temporarily accepted with the session-generation proposal due at Batch 3 T0; L-M8-16 unresolved); L-B4-2; **L-B2-2 OPEN**; B1-L10/B1-L11 unresolved; B1-L3/B1-L4; O-05/O-06 OPEN; M01 AC8 PENDING; all inherited limitations; the 30 s Windows default.
