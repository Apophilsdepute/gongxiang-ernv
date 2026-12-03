# M08 plan — Member messaging and booking conversation access

**Status (2026-12-02, Beijing time): DESIGN APPROVED (OD-M8-ALL); documentation checkpoint AUTH-M08-PLAN-DOC. NO M08 IMPLEMENTATION IS AUTHORIZED.** Each batch needs its own `AUTH-M08-Bx` and `ACC-M08-Bx`. The next gates are ACC-M08-PLAN-DOC and then AUTH-M08-B1.

**INDEPENDENT HUMAN REVIEW NOT PERFORMED — OPTIONAL FOR THE M08 CLASSROOM PROTOTYPE UNDER CR-010 — REQUIRED BEFORE REAL PUBLIC LAUNCH.**

**Scope and sources**
- **Base:** `main` = `a4a6f87027f4aeb3ccc36db3c36c9060eb09b097`. Accepted tested code `8c867ac`. Fixture-v7. M07 complete (MERGE-M07).
- **Sources:** this plan consolidates the planning report Revision 1, the Revision 2 addendum (response to REV-M08-PLAN-1), the owner's OD-M8-27 decision (CR-010) and OD-M8-ALL, including the binding engineering clarifications IC-M8-1…8 (§K).
- **Requirements:** PR-010, PR-023, PR-031, PR-035, PR-042. PR-036 and PR-019 are respected, not implemented.
- **Screens:** M01 (message-request inbox and booking chat).
- **Tests:** P-11, P-12; AT-09, AT-22.

**Guiding rule.** Social messaging and booking communication share infrastructure but never authority:
- social acceptance grants nothing about bookings;
- booking participation grants nothing in social messaging;
- free text never acts as price acceptance, consent, payment authorization or any structured action.

**Still binding:**
- L-B4-2 (classroom only), **L-B2-2 OPEN**, B1-L10/B1-L11 unresolved;
- B1-L3/B1-L4 (remediation before real operation);
- O-05/O-06 OPEN; M01 AC8 PENDING;
- A1, L-M7-1…12, L-B3-1…4, L-B4-1…8, and all inherited M02–M06 limitations and deviations;
- the 30 s Windows CI default.

CR-008 and CR-009 keep their original scopes.

---

## A. Baseline and existing implementation

### A.1 Baseline (verified 2026-12-02, Beijing time)
- `origin/main` = `a4a6f87`.
- M07 merge `e5e8656` has parents `0d49d62` and `19bfeaf`.
- No non-documentation difference between `8c867ac` and `a4a6f87`.
- MERGE-M07 CI `46689750829` succeeded on attempt 1.
- Regression baseline: Vitest 1941, Playwright 312, Windows smoke 26 (13 `@smoke` tests × 2 languages), fixture-v7.

### A.2 Reused, accepted components (read-only use unless an allowlist says otherwise)
- **Identity:** `actingAccount` (session → account, re-read per request).
- **Request guards:** `allowedHostsOnly`, `sameOriginJson`, the 16 KiB body limit, loopback-only binding.
- **Capabilities:** `capabilitiesOf` (`social` always true; `requester` and `companion` need `status='active'`).
- **Booking reads:** `bookingViewFor` / `rolesOf`, `loadVisitCtx`, `REL`, `REL_ACTOR`, `effectiveStatus`.
- **Transactions and time:** `transactionStrict`; the read-only `effectiveTimeInTx`.
- **Errors:** `sendError` and the `STATUS` map.
- **Moderators:** `canModerate` and the M03 moderator route order.
- **Client:** `useLive` and `liveGate`; `X-Demo-Epoch` remount.
- **Storage patterns:** `writeVerifiedBackup` and the upgrade-chain pattern; the reset lock; STRICT tables; `xx-<16hex>` ids; insert guards that reject REPLACE; the closed-world schema check.

### A.3 Missing
- Thread, message, read, block, report and handle tables.
- The social request state machine and booking-thread binding.
- Messaging and moderator message-report routes.
- The inbox, request, conversation, block and report UI.
- fixture-v8, the v7→v8 migration and `v8SchemaProblems`.

### A.4 Constraints
- **The v7 closed-world check flags new triggers.** `v7SchemaProblems` reports any new trigger matching `V7_RELEVANT_SQL` (e.g. one referencing `bookings`) as unexpected, so a `v8SchemaProblems` is required.
- **Every table must be classified.** It must appear in `FIXTURE_TABLES` or `EXCLUDED_TABLES`.
- **Existing notice and incident tables are booking-bound** (`booking_id NOT NULL`, enum-only) and are not reused.
- **Identity rules (M05 OD-9, M06 projections):** a companion sees no requester or recipient identity before confirmation; a requester sees only the companion alias. The names in the M01 wireframe are illustrative only.
- **Restricted accounts** may still exist and act socially (`M02_PLAN.md` §5.2, AT-21).
- **Fixture-v7 has no seeded bookings.** Booking chat appears only after a booking is created live.

---

## B. Requirements traceability

| Source | M08 element | Tests (§I) |
|---|---|---|
| PR-010; M08 AC-1; AT-09 | Social request state machine (§C.2); single quarantined request message | N1–N12, N61–N80 |
| PR-010 "booking chat direct" | Booking thread, no request needed (§C.3) | N27–N35, N94–N98 |
| PR-023 | No D3, ids or extra identity in booking chat; labels from existing projections | N29–N31, N92–N93 |
| PR-031 | Report categories incl. `safety_concern`; fixed simulated notice; no new emergency path | N40–N42 |
| PR-035 | Action-specific restrictions (§K IC-M8-1) | N33–N35, N107–N109 |
| PR-042; AT-22 | SQLite persistence; badges only; no outbound effects | N45–N47 |
| PR-019, PR-036; WF §4.8; Data §4.16 | Free text inert; no automated surveillance | N28, N44 |
| M08 AC-2; P-11, P-12 | Identical 404; blocked party loses social read; declined sender never re-requests | N6–N12 |
| M08 AC-3 | Reload and reset persistence | N45–N50 |
| §5.3 pack #1, #6 | IDOR sweep over every new route | N60 |
| Data §8.2, §11 | No message bodies in logs or audit; moderator gets a single-message fragment | N38–N39, N48, N99–N101 |

**Out of scope:**
- M09: feed, posts, follows, photo consent.
- M10: sanctions, appeals, the AT-21 policy page.

---

## C. Architecture and state machines

### C.1 Thread kinds and unified inbox (OD-M8-1 = A)
One `threads` table with `kind ∈ {social, booking}`. Message, read, report and block infrastructure is shared. There is one 消息 inbox with a 消息请求 segment.

**Binding structural rules** (they also bind the later visual redesign):
1. The inbox is the union of two independently authorized queries. No code groups, merges or links rows by counterpart.
2. `booking` items carry no handle, display name or account id. `social` items carry no booking id or status.
3. Booking cards and structured actions in a booking thread are rendered at view time from the viewer's own `bookingViewFor` projection. They are never stored in messages, and they link to the existing structured routes.
4. Social and service notices stay separate sources.
5. A redesign may restyle and re-layout, but must keep the separate endpoints and projections. Contract tests N92 and N93 enforce this.

**Why one pair conversation was rejected:**
- it would link social display names to booking aliases (M05/M06);
- booking membership is not pairwise (manager, companion, self-recipient) and changes with authority;
- `01_ARCHITECTURE_REVIEW_v1.md` C8 and data model §4.15 specify separate channels.

### C.2 Social request model (OD-M8-12 = R2-S)
**Columns (social only):**
- `requester_account_id` (immutable);
- `state ∈ {requested, accepted, declined}`;
- `decided_by` / `decided_at`: the non-requester, NULL iff `requested`;
- `request_seq` = 1.

**Message rules:**
- The request message is exactly `seq = 1`, sent by the requester.
- `seq > 1` is possible only while `accepted`.
- There is one request per pair, ever: no generations and no second request message.

| From \ event | Requester R requests | Other member O requests R | O accepts | O declines | O blocks R | R blocks O | Block lifted | Send `seq > 1` |
|---|---|---|---|---|---|---|---|---|
| no thread | create `requested` + seq-1 message → 201 | (O becomes the requester) | — | — | block row only | block row only | lift row | 404 |
| `requested` | exact replay → 200 (§K IC-M8-2); otherwise 409 `request_pending` | 409 `incoming_request_pending` + `thread_id` | → `accepted` | → `declined` | → `declined` + block row | state unchanged; O loses read while blocked | visibility restored, state unchanged | 409 `request_not_accepted` (for R and for O) |
| `accepted` | 409 `conversation_exists` + `thread_id` | 409 `conversation_exists` + `thread_id` | 409 `invalid_transition` | 409 `invalid_transition` | block overlay (§C.6) | block overlay | resumes | allowed (§D.4) |
| `declined` | 403 `request_not_allowed` (P-12) | 409 `incoming_request_declined_by_you` + `thread_id` (O may reconsider) | → `accepted` (reconsider) | 409 `invalid_transition` | block row; state unchanged | block row; state unchanged | unchanged | 409 `request_not_accepted` |

**Visibility of the request message:**
- R always.
- O in every state, so O can reconsider or report. The declined list stays (OD-M8-31).
- Read is always subject to the block rule in §C.6.

Every cell is tested at store level (N61–N72) and, where SQL participates, by direct SQL (N73–N80).

### C.3 Booking-thread reader and sender sets (OD-M8-2…6)
**Readers.** For booking K:

> `R(K)` = { companion; recipient self-account if any; the requester **only if** `REL_ACTOR(requester, facts)` } ∩ { accounts for which `bookingViewFor(K)` is defined }

- This is the M07 notice set (`notifyInTx`) intersected with read authority.
- **Labels:**
  - `companion`;
  - `recipient` (a distinct account-holding recipient speaks as herself);
  - `requester_self` (an elder booking for herself);
  - `family_manager` (an active, originally bound manager).
- **Not readers:**
  - a replacement manager;
  - a generation-B (re-authorized) manager — **no A1 extension to chat history** (OD-M8-6);
  - an unbound v6 requester;
  - the accountless recipient.

**Senders.** `S(K)` = members of `R(K)` with `status='active'` (IC-M8-1) where:
- `effectiveStatus(K) ∈ {pending with sub_stage ≠ stale, scheduled, visit_active, awaiting_review}`; and
- the sender has no active block, in either direction, with any other member of `R(K)`.

**Read-only phases:** `pending/stale`, `void`, `cancelled`, `disputed`, `needs_review`, `closed:*`. History stays readable for current readers until reset (OD-M8-5).

**Creation and opening:**
- `POST …/bookings/:id/thread` requires the caller to be in `S(K)` (current send eligibility) and creates idempotently.
- A reader not in `S(K)` opens an existing thread read-only. If no thread exists, `GET …/bookings/:id/thread` returns `thread_id: null` and writes nothing.

**Accountless elder.** 李奶奶 takes no part in chat and there is no operator proxy. The manager speaks as 家属 and never as the recipient. Booking-thread header for an accountless recipient: 「受助老人未使用本应用，不参与聊天；家属以家属身份发言。」

**M07 transactional rules preserved:**
- Message mutations write only M08 tables plus `audit_events` (§K IC-M8-6).
- They call only read helpers inside their own top-level `transactionStrict`.
- They never call or nest an M06/M07 writer.

### C.4 Messages, ordering, unread
- **Messages:** append-only; per-thread contiguous `seq` (`max + 1` inside `BEGIN IMMEDIATE`; `UNIQUE(thread_id, seq)`).
- **Timestamps:** `created_at` is the read-only `effectiveTimeInTx` floored by the thread's latest `created_at`, for display only. Ordering always uses `seq`.
- **Idempotency:** `client_msg_id` is a lowercase UUIDv4 with `UNIQUE(sender_account_id, client_msg_id)` (§K IC-M8-2).
- **Unread:** `thread_reads.last_read_seq` is monotonic.
  - For X, unread = messages with `seq > last_read_seq` and sender ≠ X, counted only over threads X can read now.
  - It is marked only by an explicit `POST …/read`; GET requests never write.
- **Read receipts (OD-M8-21):** social threads only, via `counterpart_read_seq`. Booking threads have none. There are no message previews anywhere.
- **Request badge:** incoming `requested` threads that the viewer can currently read.

### C.5 Notices
Badges and counts are derived on every request. There are no new notice types and `mock_notifications` is unchanged (OD-M8-23). No SMS, WeChat or e-mail.

### C.6 Blocking (OD-M8-13…15)
**Records.**
- `blocks` rows are directional; lifting sets `lifted_at`.
- Rows are deleted only by reset, so history is preserved.
- At most one active row per direction.

**Social read.** X may read a social thread only if the other member has no active block on X.
- **Mutual block:** neither member reads; both can still lift from their own block lists.

**Pending request when a block is placed:**
- the recipient blocks the requester → `declined` + block row;
- the requester blocks the recipient → state unchanged, but the request is invisible to the recipient until the block is lifted.

**Lift:** restores visibility and leaves the state unchanged. An accepted thread resumes; a declined thread stays declined and can still be reconsidered.

**Booking threads:**
- A sender with an active block, in either direction, with any other current reader cannot send.
- Uninvolved readers can still send, and everyone keeps read access.
- A neutral banner points to the booking's existing cancel, STOP, emergency, incident, dispute and arrival controls, which stay fully available.

**Never touched by a block:** bookings, proposals, consents, arrival consents, visits, settlements, ledger, disputes, incidents, notices, the demo clock.

### C.7 Identity and directory (OD-M8-10 = D1)
- `member_handles` maps each account to an opaque `mb-<16hex>` handle. It is seeded and immutable.
- Handles appear only in social projections, the directory, block lists and the caller's own `viewer` field. They never appear in booking, companion, discovery, OPS or moderator projections.
- **Directory:** `{handle, display_name}` only. No role label, bio, area, age, alias or capability. There is no DM entry from companion profiles.
- **Residual inferences (L-M8-9; not prevented and not claimed to be):**
  - the tiny fictional population;
  - user-typed text;
  - timing correlation;
  - block or decline inferable from "unavailable";
  - existence of an account inferable from the directory.

---

## D. Permission matrix and error precedence

### D.1 Social threads

**Legend:**
- R = read
- S = send
- U = unread counted
- N = request inbox
- "—" = identical 404 on thread routes

| Actor | R | S | U | N |
|---|---|---|---|---|
| Guest / no persona / OPS without persona | 401 | 401 | — | — |
| Unrelated member | — | — | — | — |
| Requester, `requested` or `declined` | own request message | — | — | outgoing (pending / 未被接受) |
| Recipient, `requested` | request message | — (accept first) | — | ✔ accept / decline / block / report |
| Recipient, `declined` | request message | — | — | declined list: reconsider / report |
| Both members, `accepted` | ✔ | ✔ | ✔ | — |
| Blocker (not itself blocked) | ✔ | — | ✔ | — |
| Blocked party | — | — | — | — |
| Restricted member | ✔ | ✔ in `accepted` threads | ✔ | accept / decline / reconsider / block / report; **no new requests** |
| Moderator (as moderator) / demo operator | — | — | — | — |

A moderator may message as an ordinary member (OD-M8-25). An operator acts only by switching persona (L-M8-3).

### D.2 Booking threads (§C.3)

| Actor | R | S | U |
|---|---|---|---|
| Companion; self-requester; distinct self-recipient; active originally bound manager | ✔ | ✔ in sendable phases while active and not blocked | ✔ |
| Same actor while restricted | ✔ | — | ✔ |
| Revoked manager / generation-B manager / replacement manager / unbound requester | — | — | — |
| Unselected applicant / unrelated member / moderator / operator / accountless recipient | — | — | — |
| Any reader in a read-only phase | ✔ | — | ✔ |

### D.3 Restriction is action-specific (IC-M8-1)
A restricted account:
- **keeps:** reading permitted history; sending in **accepted social** threads; accept, decline and reconsider; block and lift; report; marking read;
- **is refused** (403 `account_restricted`) only for **creating a new social request** and for **booking-thread creation or sending**.

There is no global restriction check.

### D.4 Error precedence for sending a message
1. 401 `no_persona`.
2. 409 `viewer_changed` if `expected_viewer` ≠ the session's handle. Checked before any lookup; no write.
3. 404 `not_found`: malformed or unknown id, or the caller is not a current reader. The answer is identical for unrelated users, a blocked-out party and revoked, replacement or generation-B managers.
4. 400 `invalid_body`: strict keys and text validation (§E.4). Checked only after read authorization.
5. **Idempotency** (§K IC-M8-2): an exact replay → 200 with the stored message; any other reuse of the key → 409 `idempotency_key_reused`.
6. Action-specific restriction: booking threads only → 403 `account_restricted`.
7. 409 `request_not_accepted` (social, not accepted) or 409 `thread_read_only` with a viewer-visible reason (`booking_ended`, `booking_closed`, `under_review`, `pending_stale`).
8. 403 `send_not_allowed`. Neutral: covers blocks in either direction, a missing `REL_ACTOR` and similar. It never says who blocked whom.
9. 429 `rate_limited` (§K IC-M8-7).
10. 409 `thread_full` (2000 messages).
11. Insert.

**Request creation** (`POST /api/messages/requests`):
1. 401.
2. 409 `viewer_changed`.
3. 400 `invalid_body`, or 400 `self_request`.
4. 404 for an unknown handle (counted as refused).
5. Idempotency (§K IC-M8-2).
6. 429 if the refused-attempt lockout is active.
7. 403 `account_restricted`.
8. State outcomes from the §C.2 table. The uniform 403 `request_not_allowed` covers both "the target blocked me" and "the target declined me".
9. 429 for the creation rate.
10. 409 `too_many_pending_requests` (cap of 5).
11. Insert of the thread plus the seq-1 message.

---

## E. Data and API

### E.1 Schema (fixture-v8; all tables land in Batch 1; §K IC-M8-5)
**General rules:**
- STRICT tables. Every column is `NOT NULL` unless it is state-dependent.
- Every compound CHECK is written `CHECK (coalesce((…), 0))`. In SQLite a CHECK that evaluates to NULL passes; `coalesce` makes NULL fail.
- `IN` and `GLOB` are applied only to NOT NULL columns or are guarded with `IS NULL OR`.
- Ids use `GLOB '<p>-<16hex>'`. Timestamps use `GLOB` with the ISO-ms-Z pattern.
- Foreign keys reference `personas`, `threads`, `messages` and `bookings`.
- **Account-only principals.** An insert trigger requires `(SELECT kind FROM personas WHERE id = X) IS 'account'` for every member, requester, sender, reader, blocker, blocked account, reporter, closer and handle owner. This is NULL-safe: a missing persona aborts.
- Every insert guard rejects an existing key (no REPLACE).
- Identity columns are immutable. Deletes are allowed only while the reset lock is held.

| Table | Columns (abridged) | SQL-enforced invariants |
|---|---|---|
| `threads` | `id th-`, `kind`, `member_lo`, `member_hi`, `requester_account_id`, `state`, `decided_by`, `decided_at`, `request_seq`, `booking_id` UNIQUE, `version`, `created_at`, `updated_at` | **Social:** `member_lo < member_hi`; requester ∈ members; `state` NOT NULL; `request_seq = 1`; `booking_id` NULL; (`state='requested'`) ⇔ `decided_*` NULL; `decided_by` ∈ members and ≠ requester; **deferred composite FK `(id, request_seq) → messages(thread_id, seq)`** (the M05 proposals pattern).<br>**Booking:** `booking_id` NOT NULL; every social column NULL.<br>**Insert:** `state='requested'`, `version = 1`.<br>**Update:** `version = OLD + 1`, `updated_at ≥ OLD`; edges only requested→accepted, requested→declined, declined→accepted, each requiring the seq-1 message by the requester to exist. Booking rows are never updated. |
| `messages` | `id ms-`, `thread_id`, `seq` 1–2000, `sender_account_id`, `body`, `client_msg_id`, `created_at` | `UNIQUE(thread_id, seq)`; `UNIQUE(sender, client_msg_id)`; `seq` contiguous; `length(body)` 1–500; no NUL or CR; append-only.<br>**Social:** (`seq = 1` ∧ sender = requester ∧ `state = requested`) ∨ (`seq > 1` ∧ `state = accepted` ∧ sender ∈ members).<br>**Booking:** sender ∈ stored {companion, requester, recipient self-account}; booking `status ∈ (pending, confirmed)`; a manager-requester's bound authorization must be `active` (defence in depth only). |
| `thread_reads` | `thread_id`, `account_id`, `last_read_seq`, `updated_at` | Account is a stored member; `0 ≤ last_read_seq ≤ max(seq)`; monotonic; identity immutable. |
| `blocks` | `id bl-`, `blocker_account_id`, `blocked_account_id`, `created_at`, `lifted_at` | Blocker ≠ blocked; one active row per direction (partial unique index); update only `lifted_at` NULL → ISO ≥ `created_at`. |
| `message_reports` | `id mr-`, `message_id`, `reporter_account_id`, `category`, `status`, `outcome`, `closed_by`, `created_at`, `closed_at` | Reporter ≠ message sender; reporter is a stored member of the message's thread; `UNIQUE(message_id, reporter)`; closed ⇔ outcome, `closed_by` and `closed_at` set; only `open → closed`; `closed_by` holds a `moderator` grant and ∉ {reporter, sender}. |
| `member_handles` | `account_id` PK, `handle mb-` UNIQUE | One per account; immutable. |

**Report categories** (PROPOSED catalogue, structured only): `harassment`, `spam`, `scam_or_off_platform_payment`, `safety_concern`, `inappropriate`, `other`.

**Close outcomes:** `reviewed_no_action`, `reviewed_noted`. No sanctions.

### E.2 Division of guarantees (IC-M8-5)

| Layer | Guarantees |
|---|---|
| SQL (structural, always on) | Everything in §E.1, including the deferred request-message foreign key and legal edges. **Structural membership is not live authorization.** |
| Trusted store, inside `transactionStrict` | Live read and send authority (`bookingViewFor`, `REL_ACTOR`, generation B, action-specific restriction); phases and sub-stages; blocks; request-message visibility; idempotency semantics; rate limits; moderator conflict of interest and projections. |
| Startup and reset coherence (`m08CoherenceProblems`, run on open and after every reset, like `M07_COHERENCE_SQL`) | Every social thread has its seq-1 message from the requester; no `seq` gaps; booking threads reference existing bookings; reads ≤ max `seq`; every report's reporter is a stored member; every account has exactly one handle. |
| Closed world | `v8SchemaProblems`. Any added, dropped or altered M08 object → refuse to open (N87). |

Batch 2 tables (booking threads, reports) exist with full guards from Batch 1. No Batch 1 route or store function writes them. Direct SQL against them is tested in Batch 1 (N73–N86).

### E.3 Migration, fixture, reset
- **Fixture version:** `FIXTURE_V8_VERSION = 'fixture-v8'`.
- **Seeds (OD-M8-24),** identical for fresh databases, reset and upgrade, all marked （虚构） at `FIXTURE_TIME`:
  - `member_handles` for the six accounts;
  - a `requested` social thread 小林→小陈 with one message;
  - an `accepted` thread 王阿姨↔小林 with two messages.
- **`upgradeFixtureV7ToV8`:**
  1. verified backup;
  2. `BEGIN IMMEDIATE`;
  3. re-check the fingerprint;
  4. create the tables;
  5. insert the seeds;
  6. run the exact `v8SchemaProblems`, the foreign-key check and the coherence check;
  7. verify all prior rows are unchanged;
  8. update meta, write the `fixture_upgrade` audit row.
- The v1→v8 chain stays intact.
- **Reset delete order:** `message_reports → thread_reads → messages → blocks → threads → member_handles`. Inserts run in reverse. The deferred foreign keys are satisfied at COMMIT. The M08 checksum joins the reset verification.
- **i18n:** four reset strings change `fixture-v7` → `fixture-v8` (B1-D1 precedent).

### E.4 API (all under the existing middleware)

**Response contract (IC-M8-3):**
- Every `/api/messages/*` and `/api/mod/message-reports*` success is **200 or 201 JSON**, never 204, and includes `viewer` (the caller's own handle).
- Errors are `{error, viewer}` when a persona acts; a 401 has no `viewer`.
- Every write body is strict (unknown keys → 400) and includes `expected_viewer`.
- `viewer` identifies only the caller. It never carries a counterpart handle or a protected identity.

| Method and path | Caller | Notes |
|---|---|---|
| `GET /api/messages/summary` | persona | `{viewer, unread_total, requests_incoming}` |
| `GET /api/messages/inbox` | persona | `{viewer, conversations, requests: {incoming, outgoing}}` |
| `GET /api/messages/requests?status=declined` | persona | Declined-by-me list |
| `GET /api/messages/members` | persona | `{viewer, members: [{handle, display_name, blocked_by_me}]}` |
| `POST /api/messages/requests` | persona | `{to, body, client_msg_id, expected_viewer}` (§D.4) |
| `POST /api/messages/threads/:id/accept` · `/decline` · `/reconsider` | recipient or decliner | `{expected_version, expected_viewer}` |
| `GET /api/messages/bookings/:bookingId/thread` | booking reader | `{viewer, thread_id\|null, can_send, read_only_reason}` |
| `POST /api/messages/bookings/:bookingId/thread` | member of `S(K)` | Idempotent create |
| `GET /api/messages/threads/:id` | reader | `after_seq` or `before_seq`, plus `limit`. Returns `{viewer, thread, members: [{label}], messages, has_more, can_send, read_only_reason, counterpart_read_seq?}` |
| `POST /api/messages/threads/:id/messages` | sender | `{body, client_msg_id, expected_viewer}` |
| `POST /api/messages/threads/:id/read` | reader | `{seq, expected_viewer}` → 200 `{viewer, last_read_seq}` |
| `GET /api/messages/blocks` · `POST /api/messages/blocks` · `POST /api/messages/blocks/:handle/lift` | persona | Create body `{handle, expected_viewer}`; lift body `{expected_viewer}` only. Both idempotent (`{viewer, active}`). Self → 400; unknown handle → 404. |
| `POST /api/messages/threads/:id/messages/:msgId/report` | reader ≠ sender | `{category, expected_viewer}`; duplicate → 409 `report_exists` |
| `GET /api/mod/message-reports` · `/:id` · `POST /:id/close` | moderator | §F.3; close body `{outcome, expected_viewer}` |

**Pagination:**
- Only one of `after_seq` / `before_seq`, as a decimal with no sign or leading zero, range 0–2000.
- `limit` 1–50, default 30.
- Anything else → 400, checked after read authorization.
- The visibility filter applies before the limit. Results are ascending, with `has_more`.

**Text validation:**
- CRLF → LF; trim; 1–500 code points; at most 20 lines; well-formed (`isWellFormed`).
- Rejected: `\p{Cc}` except `\n`; `\p{Cf}` except U+200D (this covers bidi controls, U+200B/C/E/F, U+2060, U+FEFF and U+061C); U+2028/2029; noncharacters; whitespace-only text.
- Rendering: text nodes only, `white-space: pre-wrap`, `overflow-wrap: anywhere`. No links, markdown or HTML. The CSP is unchanged.

**Projections (explicit key allowlists):**
- `MessageItem` = `{id, seq, mine, sender_label, body, at}`. In booking threads `sender_label` is a role label; in social threads it is the display name.
- `ConversationItem` = `{thread_id, kind, title, unread, can_send, read_only_reason}`. A booking title is the label the viewer's own booking projection already shows.

**Consistency:**
- Unknown, unrelated and blocked-out threads → identical 404.
- A request refused by a block or by an earlier decline → identical 403.
- Distinct codes concern only the caller's own facts.
- Failure copy is neutral (「暂时无法发送」, 「该会话不可用」, 「对方暂未接受」) and never reveals another participant's restriction or block.

**Hidden threads:** summary, inbox and badges are computed live on every poll. The client drops its cache on 404 and on any §K IC-M8-4 trigger.

### E.5 Limits (OD-M8-20; illustrative)
- Body length 500; 20 lines.
- 5 pending outgoing requests.
- 2000 messages per thread.
- Rate limits in §K IC-M8-7.

---

## F. Moderation and reports

### F.1 Report eligibility
The reporter must be able to read the message now and must not be its sender. One report per reporter per message. A report triggers no automatic action (PR-035, P-20 spirit).

### F.2 Conflict of interest (OD-M8-18, IC-M8-8)
The involvement set `I(thread)` is:
- **social:** both members;
- **booking:** `requester_account_id` (including a revoked manager), the companion, the recipient self-account and the bound manager account;
- **both kinds:** every historical sender, every account with a `thread_reads` row, and the reporter.

A moderator in `I` has conflicted rows **omitted** from the list, and gets 403 `conflict_of_interest` on detail and close. A removed participant can never moderate their former conversation.

### F.3 Evidence projection
`{report_id, category, status, reported_at, thread_kind, message: {body, at, sender_role}}`, where `sender_role` is a booking role or `member`.
- **Never exposed:** names, handles, account ids, booking id, other messages, reporter identity, whole-thread access, sanctions.
- **Route order** (M03 pattern): 401 → 403 `not_moderator` → 403 `conflict_of_interest` → 404.
- Moderator screens apply the same identity clearing as messaging screens.

---

## G. Threat model (summary)

| Threat | Control | Tests |
|---|---|---|
| IDOR on threads, messages or reports | Live reader check; identical 404; message must belong to the thread | N6, N7, N60 |
| Impersonation, forged sender or role keys | Session-only identity; strict bodies; SQL sender guard | N13, N14 |
| Unauthorized thread creation | Social threads only via a request; booking threads need `S(K)` | N15, N27 |
| Request bypass | §C.2 matrix in the store and in SQL | N2–N5, N61–N80 |
| Harassment or flooding | Pending cap, rate and refusal limits, block, report | N16–N18, N91 |
| Cross-booking or identity leakage | Separate kinds, label allowlists, no ids, opaque handles, no profile DM | N29–N31, N92–N93 |
| Stale permissions, revocation races | Live evaluation inside `BEGIN IMMEDIATE`; worker races | N32–N35, N51–N55, N94–N97 |
| Replay resurrecting access | Replay only after the current read check (§K IC-M8-2) | N90, N110–N114 |
| Wrong-identity send or display | `expected_viewer`; client identity generation; BroadcastChannel (§K IC-M8-4) | N89, E14–E15 |
| Injection, Unicode spoofing | Prepared statements; §E.4 validation; text rendering; CSP | N19, N55, N105, E13 |
| Sensitive logs | Audit records carry ids only; no body logging | N48 |
| Moderator overreach | One-message fragment; historical-involvement conflict of interest | N38–N39, N99–N101 |
| Free text treated as a transaction | No parser; checksum invariants | N28, N88 |
| Reset inconsistency | Ordering, checksum, coherence, epoch remount | N49, N50 |
| Residual inference | Documented (L-M8-9) | — |

---

## H. Owner decisions — OD-M8-ALL (approved 2026-12-02, Beijing time)

| ID | Approved choice |
|---|---|
| OD-M8-1 | A: two thread kinds, shared infrastructure, one unified inbox, with the §C.1 structural rules |
| OD-M8-2 | Booking chat opens at booking creation (`pending`); there is no proposal-stage chat |
| OD-M8-3 | Readers = the M07 notice set ∩ `bookingViewFor`. A distinct self-recipient speaks as herself; a manager speaks as family manager |
| OD-M8-4 | Sendable: `pending` (not `stale`), `scheduled`, `visit_active`, `awaiting_review`. Every other phase is read-only |
| OD-M8-5 | Read-only history kept for current readers until reset |
| OD-M8-6 | No A1 extension to chat. Generation-B and replacement managers have no booking-chat access, badge or report rights |
| OD-M8-7 | Labels come from existing projections and roles only |
| OD-M8-8 | One quarantined request message (≤ 500 characters) |
| OD-M8-9 | Any active account may initiate a request; a restricted account may not |
| OD-M8-10 | D1: opaque handles and a display-name-only directory; no DM entry from companion profiles |
| OD-M8-11 | No automatic acceptance of reciprocal requests |
| OD-M8-12 | R2-S: one request per pair; only the declining recipient may reconsider |
| OD-M8-13 | Directional, preserved block records; the blocked party loses social read; a mutual block means neither member reads |
| OD-M8-14 | A block bars booking-chat sending for the parties involved only, and never alters booking, money, consent, settlement, incident or notice state |
| OD-M8-15 | Lifting a block restores visibility; the state is unchanged |
| OD-M8-16 | Action-specific restriction (§D.3) |
| OD-M8-17 | Separate `message_reports` table; close-only triage; no sanctions |
| OD-M8-18 | One-message evidence; historical-involvement conflict of interest |
| OD-M8-19 | No automated message surveillance or content screening |
| OD-M8-20 | Illustrative classroom limits (§E.5, §K IC-M8-7) |
| OD-M8-21 | Read receipts in social threads only; no previews |
| OD-M8-22 | No editing or deleting of messages |
| OD-M8-23 | Badges only; no new notice types |
| OD-M8-24 | Seeds as in §E.3 |
| OD-M8-25 | A moderator may message as an ordinary member |
| OD-M8-26 | Audit records for lifecycle events only, carrying ids only |
| OD-M8-27 | **Option B — CR-010** (§J) |
| OD-M8-28 | No blanket edits to accepted tests; exact changes are submitted at each T0 |
| OD-M8-29 | Streamlined CI (§I.3). Documentation CI is mandatory evidence; no failure is ignored |
| OD-M8-30 | Option B: server-side viewer binding plus same-origin BroadcastChannel identity signalling. The narrow changes to accepted client handlers may be proposed for Batch 3 authorization |
| OD-M8-31 | The declined-request list and reconsideration are retained |
| OD-M8-32 | Three independently accepted batches |
| OD-M8-33 | The accelerated schedule (§L) is approved as a planning target. **No M08 feature deferral is approved** |
| OD-M8-34 | Direction approved: separate read-only M09 planning in parallel. Starting it requires a separate AUTH-M09-PLAN |

No permanent product requirement is removed.

---

## I. Batches, tests and gates

### I.1 Batches

**Batch 1 — data foundations, migration, social messaging and permissions (T0–T3)**
- **Scope:**
  - fixture-v8 (every §E.1 table and guard), seeds, v7→v8 migration, `v8SchemaProblems`, `m08CoherenceProblems`, reset;
  - `src/domain/messaging.ts` (state machine, predicates) and `src/domain/messaging-text.ts` (validation);
  - `src/store/messaging.ts`: requests, accept, decline, reconsider, social send and read, blocks, unread, idempotency, limits;
  - `src/server/routes/messages.ts` (social routes, summary, inbox, members, blocks);
  - the 4 reset strings.
- **Excluded:** booking-thread runtime, reports, moderator routes, any UI.
- **File allowlist:**
  - new `src/domain/messaging.ts`, `src/domain/messaging-text.ts`, `src/store/messaging.ts`, `src/server/routes/messages.ts`;
  - modified `src/store/schema.ts`, `src/store/upgrade.ts`, `src/store/db.ts`, `src/store/reset.ts`, `src/domain/fixture.ts`;
  - `src/server/app.ts` (mount only); `src/server/routes/orders.ts` (`STATUS` map only); `src/client/i18n.ts` (reset strings only);
  - new tests `tests/unit/messaging.test.ts`, `tests/unit/messaging-text.test.ts` and `tests/integration/m08-{migration,sql-guards,request-matrix,social-api,social-privacy,blocks,rate-limits,projections,concurrency,isolation,reset,no-network}.test.ts`, with `tests/support/m08*.ts`;
  - only the accepted-test edits approved at B1-T0 (§I.4);
  - `docs/engineering/M08_BATCH1_REPORT.md` and the governance files.
- **Rollback:** `a4a6f87` (fixture-v7) plus a verified v7 backup.

**Batch 2 — booking communication, live authorization, reports and moderation (T0–T3)**
- **Scope:**
  - §C.3 reader and sender sets; create requires `S(K)`; §D.4 precedence;
  - the generation-B exclusion; multi-party blocks;
  - reports; `/api/mod/message-reports` with §F.2 conflict of interest and §F.3 evidence;
  - M06/M07 integration (revocation, cancel, dispute, close, restriction).
- **File allowlist:**
  - `src/domain/messaging.ts`, `src/store/messaging.ts`, `src/server/routes/messages.ts`;
  - new `src/server/routes/mod-messages.ts`;
  - `src/server/app.ts` (mount only); `src/server/routes/orders.ts` (`STATUS` only);
  - new tests `tests/integration/m08-{booking-chat,booking-lifecycle,booking-revocation,reports,moderator-privacy,idor-sweep,m07-compat,booking-concurrency}.test.ts` and their support workers;
  - `M08_BATCH2_REPORT.md`, `M08_SECURITY_NOTES.md`, the governance files.
- Accepted M06/M07 modules are imported **read-only**. A missing export is a deviation requiring approval.
- **Rollback:** the accepted Batch 1 commit.

**Batch 3 — minimal bilingual UI, client identity safeguards and integration (T0–T4)**
- **Scope:**
  - the 消息 tab (聊天 / 消息请求, declined list, badges);
  - the conversation screen (sending / failed with retry using the same key / sent / 已读);
  - accept, decline, reconsider and block; the member picker; the block list;
  - the report sheet; the non-binding banner;
  - the 预约会话 entry on the booking screen; the moderator message-report list and close;
  - neutral failure states;
  - the §K IC-M8-4 identity safeguards;
  - Playwright zh/en × 375/1280 with 1–2 `@smoke` tests;
  - `docs/engineering/M08_WINDOWS_RUNBOOK.md`.
- **File allowlist:**
  - new `src/client/messaging.ts`, `src/client/identity.ts`, `src/client/screens/{Messages,Conversation,ModMessages}.tsx`;
  - modified `src/client/{App.tsx,router.ts,i18n.ts,messages.ts,styles.css}`, `src/client/components/TabBar.tsx`;
  - entry links only in `src/client/screens/{Booking,Me,Mod}.tsx`;
  - the OD-M8-30 BroadcastChannel post in the exact accepted switch, logout and reset handlers, named at B3-T0 (`src/client/screens/OPS.tsx`, `src/client/App.tsx`) — **subject to Batch 3 authorization**;
  - new `tests/e2e/m08.spec.ts`, `tests/e2e/m08-support.ts`, `tests/unit/m08-client.test.ts`;
  - the batch, implementation and runbook documents.
- `tests/e2e/demo.spec.ts` (the guest `#/messages` smoke check) is designed to pass unchanged.
- **Rollback:** the accepted Batch 2 commit.

### I.2 Negative-test catalogue (IDs reserved; final list fixed at each T0)

| IDs | Batch | Content |
|---|---|---|
| N1–N12 | B1 | Quarantine, single message, accept/decline, P-11, P-12, block overlay, no existence oracles |
| N13–N26 | B1 | Impersonation, forged creation, caps and rates, injection, replay versus reuse, unread, pagination, ordering |
| N27–N35 | B2 | Booking authority, inert free text, no leakage, revocation, restriction, read-only phases |
| N36–N44 | B2 | Reports, moderator scope, no sanctions, no surveillance path |
| N45–N50 | B1/B2 | No network, no bodies in audit or logs, reset and migration preservation |
| N51–N55 | B1/B2 | Worker races: reciprocal requests, accept vs decline, block vs send, revoke vs send, reset vs send |
| N60 | B2 | IDOR sweep: every route × every persona × foreign, unknown and malformed ids |
| N61–N72 | B1 | Every store cell of the §C.2 matrix |
| N73–N86 | B1 | Direct SQL: forbidden edges, `seq` gaps, second request message, post-decline insert, kind/column mixing, NULLs, malformed ids and timestamps, REPLACE, accountless principals, read-seq regression, report self-sender and non-member, non-moderator close, handle mutation, booking-thread and report tables |
| N87 | B1 | Closed-world tamper → refuse to open |
| N88 | B1/B2 | §K IC-M8-6 isolation invariants |
| N89–N93 | B1/B2 | Viewer mismatch; replay after lost read; rate limits; projection contracts |
| N94–N98 | B2 | Generation B; revocation interval; replacement manager; distinct self-recipient; real-enum phase matrix |
| N99–N104 | B2 | Conflict of interest via historical sender, reader or revoked manager; evidence allowlist; multi-party and mutual blocks; STOP, emergency and incident unaffected by a block |
| N105–N106 | B1 | Unicode refusal set; cursor fuzzing |
| N107–N109 | B1/B2 | Restriction is action-specific (each allowed and each refused action) |
| N110–N114 | B1/B2 | Replay after acceptance, decline, block, revocation and restriction (§K IC-M8-2) |
| N115–N117 | B1 | Incomplete thread creation (no seq-1 message at COMMIT), illegal state combinations, coherence-check detection |
| E1–E16 | B3 | Browser zh/en × 375/1280; text rendering; identity clearing incl. A→B→A and cross-tab; hidden-thread disappearance; neutral copy; moderator screen clearing |

### I.3 Gates and CI (OD-M8-29)
**Per batch:**
- typecheck, full Vitest, full Playwright, build, `npm audit`;
- fresh AI code review and AI adversarial security review;
- SQL integrity, migration and concurrency suites;
- a batch report;
- a separate ACC-M08-Bx.

**CI:**
- One push CI on the tested code per batch.
- One manual dispatch at Batch 1 (migration on Windows) and one at Batch 3 (smoke).
- **Every push, including documentation-only pushes, is mandatory evidence.** A failure is dispositioned before progressing; nothing is re-run without a recorded cause and authorization.
- No timeout, dependency, workflow, SQLite busy-timeout or accepted-test change is implied.

### I.4 Accepted-test adaptations (OD-M8-28)
There is no blanket permission. Batch 1 T0 submits the exact list below, confirmed by a dry run. Any further failure is **reported, not edited**.

**(a) End-state version `'fixture-v7'` → `'fixture-v8'`:**

| File | Lines |
|---|---|
| `tests/unit/domain.test.ts` | 30 |
| `tests/integration/server.test.ts` | 37 |
| `tests/integration/store.test.ts` | 27 |
| `tests/integration/store-v2.test.ts` | 30, 188 |
| `tests/integration/store-v3.test.ts` | 33, 185 |
| `tests/integration/store-v4.test.ts` | 63, 310 |
| `tests/integration/reset.test.ts` | 35, 41 |
| `tests/integration/ops.test.ts` | 70, 148 |
| `tests/integration/migration.test.ts` | 69, 124, 309 |
| `tests/integration/migration-v3.test.ts` | 97, 156, 223, 242 |
| `tests/integration/migration-v4.test.ts` | 123, 212, 300, 319, 328 |
| `tests/integration/migration-v6.test.ts` | 70, 115 |
| `tests/integration/rollback-compat.test.ts` | 116 |
| `tests/integration/m07-migration.test.ts` | 85, 203 |

**(b) Upgrade-chain audit list — append `'fixture-v8'`:**

| File | Lines |
|---|---|
| `tests/integration/migration-v3.test.ts` | 232 |
| `tests/integration/migration-v4.test.ts` | 307 |
| `tests/integration/migration-v5.test.ts` | 209 |

**(c) Table count:** `FIXTURE_TABLES` `toHaveLength(29)` → 35 (6 M08 tables) in `tests/integration/store-v3.test.ts:31` and `tests/integration/store-v4.test.ts:61`.

**(d) Reset string:** `toContain('fixture-v7')` → `'fixture-v8'` in `tests/unit/m04-client.test.ts:83-84`.

**(e) Schema-mismatch error regexes for tamper tests on freshly seeded databases:** `/fixture-v7 schema mismatch/` → `/fixture-v8 schema mismatch/`, **only where the database under test is now seeded at v8**. Candidates:

| File | Lines |
|---|---|
| `tests/integration/m07-sql-guards.test.ts` | 378–383, 553 |
| `tests/integration/proposals-sql-guards.test.ts` | 478 |
| `tests/integration/m07-cascade.test.ts` | 115 |
| `tests/integration/migration-v6.test.ts` | 167–172 |
| `tests/integration/m07-migration.test.ts` | 233 |

A test that deliberately builds a v7-labelled database keeps its v7 expectation.

**(f) Test-support helpers** that derive older fixtures from a fresh database (`tests/support/fixture-v6.ts`, `tests/support/fixture-v5.ts`) must also strip the M08 tables and seeds. This is a bounded helper change, submitted with exact lines at T0.

Every assertion keeps its meaning (the current end state, or a refusal on tamper). Nothing is weakened.

---

## J. CR-010 (approved 2026-12-02, Beijing time; OD-M8-27 Option B)
For the **isolated, fictional M08 classroom prototype only**, an independent human security and privacy review is **recommended but not mandatory** for ACC-M08-B1, ACC-M08-B2, ACC-M08-B3 and final ACC-M08.

**All of these stay mandatory:**
- full automated regression;
- Linux and Windows CI;
- fresh AI-assisted code and security reviews;
- adversarial security testing;
- SQL integrity, migration and concurrency testing;
- owner-operated isolated Windows acceptance;
- explicit owner authorization and acceptance.

**Before genuine public operation**, real-user onboarding, real payments or handling genuine sensitive participant data, a qualified independent human security and privacy review of the actual release candidate is mandatory.

CR-010 does not extend to M09, later milestones or multi-device deployment. CR-008 and CR-009 keep their original scopes.

---

## K. Final engineering addendum — binding clarifications IC-M8-1…8

### IC-M8-1 — Action-specific restrictions
Resolved in §D.3. The restriction check runs only inside the request-creation path and the booking-thread create and send paths, after idempotency (§D.4 step 6). No other path checks `status`. Tests N107–N109.

### IC-M8-2 — Request and message replay
**Message replay.**
- A replay is the same sender, same `client_msg_id`, same thread and an identical normalized body.
- It returns 200 with the stored message **only after** the current read check (§D.4 step 3).
- It never re-evaluates send eligibility, consumes no `seq`, writes nothing and is exempt from rate limits.

| Situation at replay time | Result |
|---|---|
| Thread accepted, or now read-only | 200, stored message |
| Caller restricted (social) | 200 |
| Booking thread, caller restricted but still a reader | 200 (no write) |
| Caller blocked out of the thread or revoked | 404 |
| Same key with another body or thread | 409 `idempotency_key_reused` |

**Request replay.**
- A replay is the same requester, same `client_msg_id`, same `to` and an identical normalized body.
- If the caller can read the thread now → 200 `{viewer, thread_id, status}` with `status ∈ {pending, accepted, not_accepted}`. This holds after acceptance (`accepted`) and after a decline (`not_accepted`).
- If the target has blocked the caller → the identical 403 `request_not_allowed` that a fresh attempt receives.
- A replay never reopens a request, changes a state, bypasses a block, consumes a `seq` or creates a message.
- Restriction does not affect a replay.

**Matrix wording:** in `requested`, sending `seq > 1` gives 409 `request_not_accepted` to **both** members; non-members get 404.

Tests N90, N110–N114.

### IC-M8-3 — Viewer response contracts
Resolved in §E.4:
- no 204 responses;
- every success is 200 or 201 JSON with `viewer`;
- errors carry `viewer` when a persona acts;
- the moderator report routes follow the same contract, and close requires `expected_viewer`;
- `viewer` is only ever the caller's own handle, including in booking-chat responses.

### IC-M8-4 — Client identity races
**Server (authoritative).** `expected_viewer` on every write; 409 `viewer_changed` before any lookup.

**Client.** A module `src/client/identity.ts` holds a monotonically increasing **identity generation**. It is incremented on:
- a successful local persona switch, logout or reset;
- a received BroadcastChannel `gx-identity` message;
- a `viewer` mismatch in any messaging or moderator-report response;
- an `X-Demo-Epoch` change;
- a 401 response.

Every asynchronous messaging or moderator-report operation captures the generation at start and discards its result if the generation has changed. An A→B→A sequence therefore cannot restore stale data, because the generation changed twice.

On every increment the client clears message arrays, the inbox, request and report caches, composer drafts, and pending sends and responses, and returns to the inbox. Drafts live only in memory, never in `localStorage` or `sessionStorage`.

BroadcastChannel messages are posted **only after** the server has confirmed the switch, logout or reset.

**Guarantees and limits:**
- The guarantee is same-origin tabs of one browser profile, delivered asynchronously (normally within milliseconds).
- Delivery may be delayed in throttled or suspended background tabs. It does not reach other browsers, profiles or devices.
- Until delivery or the next poll (≤ 3 s), another tab may still **display** the previous persona's messages. It cannot **send** as the wrong identity, because the server rejects it.
- No multi-device isolation is claimed. This residual (L-M8-5) is owner-visible and is not an automatic acceptance of L-B4-2 for private messages.

### IC-M8-5 — Database coherence
Resolved in §E.1 and §E.2:
- a deferred composite foreign key `threads(id, request_seq) → messages(thread_id, seq)` (DEFERRABLE INITIALLY DEFERRED; the M05 `proposals` → `proposal_revisions` pattern), so a social thread cannot commit without its seq-1 request message;
- the edge-update trigger requires that message;
- startup and reset coherence checks.

Tests N73–N87, N115–N117. SQL membership guards are structural only.

### IC-M8-6 — Mutation isolation and audit

| Mutation | M08 table effects | Infrastructure effect |
|---|---|---|
| Create request | `threads` insert; `messages` insert (seq 1) | `audit_events`: `message_request_created` {thread_id} |
| Accept / decline / reconsider | `threads` update | `audit_events`: `message_request_{accepted,declined,reconsidered}` {thread_id} |
| Create booking thread | `threads` insert | `audit_events`: `booking_thread_created` {thread_id, booking_id} |
| Send message | `messages` insert | none |
| Mark read | `thread_reads` insert or update | none |
| Block / lift | `blocks` insert or update; may update `threads` (`declined`) | `audit_events`: `account_block{ed,_lifted}` {block_id} |
| Report / close | `message_reports` insert or update | `audit_events`: `message_report_{filed,closed}` {report_id} |

**Constraints:**
- Audit detail carries approved identifiers and event metadata only, never a message body.
- Timestamps come from the **read-only** `effectiveTimeInTx`. M08 never calls `persistHighWaterInTx` and never writes `demo_clock`, so M07 clock semantics are unchanged.
- `mock_notifications` is never written.
- In-memory rate counters are the only non-database effect.

**Tests (N88):** after every M08 mutation type, every M01–M07 table and `demo_clock` is checksum-identical. Booking, proposal, consent, visit, settlement, ledger, incident and notice invariants are asserted explicitly. `audit_events` gains only the listed operations, with no body text.

### IC-M8-7 — Rate-limit semantics
Counters are in memory, keyed by **account id** (server-derived), on the real clock.

| Counter | Limit | Incremented by | Not incremented by |
|---|---|---|---|
| Messages | 10 / 10 s and 60 / 60 s | Each committed new message (201) | Replays; refusals |
| Successful request creation | 3 / 10 min and 10 / h | Each committed new request (201) | Replays; refusals |
| Refused request attempts | 10 / 10 min, then 429 for 10 min | 404 unknown handle; 403 `request_not_allowed`; 403 `account_restricted` on creation; 409 `request_pending`, `conversation_exists`, `incoming_request_pending`, `incoming_request_declined_by_you`, `too_many_pending_requests` | 400, 401, 409 `viewer_changed`, 409 `idempotency_key_reused`, 429; replays |

- Replays are answered before any limit check.
- A persona switch cannot bypass a limit: counters belong to the account, not the session or tab.
- A server restart and a reset (epoch change) clear all counters.
- This is a single loopback process with no persistence; it is not a security boundary for any multi-device or public deployment (L-M8-2).

Tests N16–N18, N91.

### IC-M8-8 — Moderator privacy
Resolved in §F.2 and §F.3:
- historical-involvement conflict of interest;
- conflicted rows omitted from lists; 403 on detail and close;
- one-message fragment and review metadata only;
- no whole-thread access, protected identities or sanctions;
- §K IC-M8-4 clearing on moderator screens.

---

## L. Schedule, risks, limitations

### L.1 Accelerated schedule (planning target, not a guarantee; Beijing time)

| Date | M08 | In parallel (separately authorized) |
|---|---|---|
| 12-02 | ACC-M08-PLAN-DOC; AUTH-M08-B1; Batch 1 | — |
| 12-03 | Batch 1 CI + dispatch; ACC-M08-B1 | M09 planning (AUTH-M09-PLAN) |
| 12-04 | Batch 2 + CI; ACC-M08-B2 | M09 plan review |
| 12-05→06 | Batch 3 + CI + dispatch; ACC-M08-B3; owner W1–W10 | M09 decisions |
| 12-07 | ACC-M08; MERGE-M08 (separate authorization) | M09 Batch 1 |
| 12-07→11 | — | M09 implementation and acceptance |
| 12-12→14 | — | Visual integration (scope to be authorized separately) |
| 12-15 | — | Freeze, regression, reset rehearsal, truthful backup recording |
| 12-16 | — | Buffer |

The community feature, visual integration and classroom rehearsal remain essential presentation objectives. No M08 feature deferral is approved.

### L.2 Risks

| Risk | Severity | Mitigation |
|---|---|---|
| Schedule (about one day of slack) | High | Fast acceptance turnarounds; parallel M09 planning |
| Windows timing recurrence (L-B2-2, B1-L10/L11) | Medium | No budget changes; new races only with explicit per-test budgets; report every recurrence |
| Fixture bump breaks accepted tests | Medium | §I.4 exact list; dry run at T0 |
| Identity leakage | Medium | §C.1 and §C.7 rules; N92–N93 |
| Closed-world regressions | Medium | `v8SchemaProblems` plus tamper tests |

### L.3 New limitations (classroom only)

| ID | Limitation |
|---|---|
| L-M8-1 | A1 is **not** extended to chat; a re-authorized manager loses all prior chat history (intended; recorded for transparency) |
| L-M8-2 | Rate limits are in memory, per process and reset by restart or reset; illustrative values |
| L-M8-3 | The demo operator can read any conversation by switching persona (inherent to the demo design) |
| L-M8-4 | The accountless recipient has no chat voice; the manager speaks as manager |
| L-M8-5 | Cross-tab and asynchronous display residual (§K IC-M8-4); no multi-device isolation |
| L-M8-6 | No retention policy (data held until reset) |
| L-M8-7 | No automated content screening; reports carry no sanctions (M10) |
| L-M8-8 | Polling with up to 3 s latency; no push |
| L-M8-9 | Residual identity inference (§C.7) |
| L-M8-10 | SQL membership guards are structural only, like L-M7-9 / B1-L3 |

---

## M. Owner Windows runbook (outline; the full runbook is a Batch 3 deliverable)
- **Sandbox:** `C:\gx-m08-sandbox`, port 8798 on 127.0.0.1.
- **Start point:** `a4a6f87` (fixture-v7), then the M08 commit under test.
- **Never touch** the original M02 installation or the M05/M06/M07 sandboxes.

| Check | What is verified |
|---|---|
| W1 | v7→v8 upgrade with a backup; the booking is preserved |
| W2 | Seeded request: no reply until accepted; accept; send; reload |
| W3 | A new request is limited to one message; decline; re-request refused; reconsider |
| W4 | Block and unblock: the blocked party sees "unavailable"; the blocker keeps history |
| W5 | Booking chat: banner shown; free text inert; an unselected student sees nothing |
| W6 | Family path; revocation removes the manager's chat; the companion keeps history |
| W7 | Cancelled or closed booking → read-only |
| W8 | Report → the moderator sees one message and closes it; conflicted moderator excluded |
| W9 | Restriction is action-specific |
| W10 | Offline operation; reset restores seeds; zh/en at 375 px; a persona switch clears an open conversation in a second tab |

---

## Appendix — design change log
- **Revision 1 (2026-12-02, Beijing time):** planning report under AUTH-M08-PLAN.
- **Revision 2 (2026-12-02):** response to REV-M08-PLAN-1 — R2-S request model; NULL-safe schema; create requires `S(K)`; real enums; no A1 extension; historical-involvement conflict of interest; opaque handles; viewer binding; request rate limits; exact test list.
- **OD-M8-27 (2026-12-02):** CR-010 approved.
- **OD-M8-ALL with IC-M8-1…8 (2026-12-02):** design approved; this consolidated plan (AUTH-M08-PLAN-DOC).
