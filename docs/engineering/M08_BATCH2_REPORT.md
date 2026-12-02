# M08 Batch 2 report — booking communication, live authorization, reports and moderation

**Status (2026-12-02, Beijing time): IMPLEMENTED AND VERIFIED LOCALLY; NOT PUSHED — ONE ACCEPTED-TEST ADAPTATION AWAITS OWNER APPROVAL (§6); NOT ACCEPTED.** Baseline: accepted Batch 1 tested code `6b5037e`, documentation head `b41c113`; T0 `379d9d7` (push CI `46848939036` passed). `main` = `a4a6f87` (unchanged).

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

**Tests (existing):** only the T0 diagnostic line (§0.5). The accepted `tests/integration/m08-social-privacy.test.ts:48–61` is **not edited** (see §6).

**Documentation:** this report; `docs/engineering/M08_SECURITY_NOTES.md`; the governance and status files.

## 3. Test evidence
| Suite | Tests | Covers |
|---|---|---|
| `m08-booking-chat` | 14 | R(K) on Path A, Path B and the distinct recipient; GET never writes; creation and idempotency; strict bodies; projections and key allowlists; inert free text; restriction; multi-party blocks; replay after a block |
| `m08-booking-lifecycle` | 8 | the real-enum phase matrix, history retention, replay in a read-only phase |
| `m08-booking-revocation` | 7 | revoked, generation-B, replacement and unbound managers; unselected applicant; unrelated personas; replay after lost permission |
| `m08-reports` | 6 | eligibility, duplicates, self-report, cross-thread ids, blocked-out party, strict categories, restriction, no effects |
| `m08-moderator-privacy` | 8 | 401/403 order, OPS separation, restricted moderator, evidence allowlist, close-only triage, conflicts via membership, bound/revoked/generation-B manager, replacement manager not involved, historical sender or reader after unlinking, reporter |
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

## 5. Implementation deviations (for decision at ACC-M08-B2)
1. **D-B2-1 — read signatures take `now`:** `inbox`, `summary` and `readThread` take the request time, because booking phases come from the accepted time-dependent booking projection (the same clock as the booking GET routes).
2. **D-B2-2 — opening an existing booking thread** (`POST …/thread` when it exists) returns 200 to any current reader with no write, including restricted, blocked or read-only readers; only *creation* requires S(K) (§C.3 "opens an existing thread read-only").
3. **D-B2-3 — evidence and inbox keys:** moderator evidence adds `outcome` and `closed_at` (review metadata); booking inbox items add `booking_id` (to reach the existing structured routes) and `last_seq` (as social items already do). None identifies a person.
4. **D-B2-4 — close precedence:** `expected_viewer` (400/409) is checked before 403 `not_moderator`, as for every M08 write (IC-M8-3, §D.4 step 2); the §F.3 order applies after it.
5. **D-B2-5 — booking error extras:** `thread_read_only` carries `reason`; new caller-own codes `self_report` (400) and `report_exists` (409).
6. **D-B2-6 — `app.ts` comment:** the existing M08 comment beside the mount was updated so it does not state that reports are unmounted.
7. **D-B2-7 — booking titles:** a party sees the companion alias; the companion sees the start time (its projection shows no counterpart name).

## 6. Accepted-test adaptation requested (NOT applied; owner approval required)
The accepted Batch 1 test `tests/integration/m08-social-privacy.test.ts:48–61` asserts Batch 1-only behaviour ("booking threads exist structurally but are unreachable in Batch 1": both parties get 404 on their own booking thread). AUTH-M08-B2 authorizes exactly that access, so this is the only failing test in the full run. It was not edited. Proposed exact adaptation (validated only in a scratch copy, 9/9 in that file):

```diff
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

The privacy intent is kept and strengthened: every unrelated persona (now four, previously none) still gets the identical 404 on every thread route with no write and no inbox listing; only the two genuine readers' expectation changes from 404 to 200, as Batch 2 requires.

## 7. Proposed new limitations (classroom only; for ACC-M08-B2)
- **L-M8-17 (linkage oracle, S1):** a booking party can link the other party's booking alias to a social handle and display name by scanning block/lift and watching their own `can_send`. Consequence of the approved OD-M8-14 rule. Options for the owner: accept for the classroom; booking-scoped blocks; apply booking blocks only between accounts with a social thread; rate-limit block/lift.
- **L-M8-18 (per-request cost, L2/S2):** inbox, summary and the moderator list re-derive booking authority per thread or report on every request (linear growth, no moderator pagination). Negligible at classroom scale.

## 8. Local verification on the final tree (Node 24.22.3; Chromium 1243 via `PW_CHROMIUM_PATH`)
- `npm run typecheck`: passed. `npm run build`: passed. `npm audit --omit=dev --audit-level=high`: 0 vulnerabilities.
- `npx vitest run`: **2163 passed, 1 failed of 2164** (114 files) = the 2095 accepted tests + 69 new Batch 2 tests. The single failure is the superseded accepted test of §6; nothing else fails.
- `npx playwright test --trace off`: **312/312** (8.8 min).
- No dependency, workflow, timeout, SQLite busy-timeout, schema, fixture, migration or session-infrastructure change; no accepted M01–M07 application file changed.

## 9. Status and CI plan
- **Not pushed.** Following the Batch 1 precedent, the tested code is held locally while a known failing test remains; it is pushed once, as tested code, only after the owner decides on §6 (and, if approved, the adaptation is applied and the full gates re-run).
- Then, strictly sequentially: the tested-code push CI (Linux incl. Playwright, Windows unit; no manual dispatch is planned for Batch 2 per `M08_PLAN.md` §I.3), then the documentation close-out push and its CI.
- **For owner decision:** the §6 accepted-test adaptation; ACC-M08-B2, including D-B2-1…7 (§5), proposed L-M8-17 and L-M8-18 (§7), and the S1 options.
- **Still binding:** CR-010; L-M8-1…16 as dispositioned at ACC-M08-B1 (L-M8-15 temporarily accepted, session-generation proposal due at Batch 3 T0; L-M8-16 unresolved); L-B4-2; **L-B2-2 OPEN**; B1-L10/B1-L11 unresolved; B1-L3/B1-L4; O-05/O-06 OPEN; M01 AC8 PENDING; the 30 s Windows default.
