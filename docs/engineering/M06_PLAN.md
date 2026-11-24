# M06 Implementation Plan — Consent, mock payment, confirmation and restricted meeting details

**Status: APPROVED DESIGN BASELINE — OD-M6-ALL (owner, 2026-11-23, Beijing time).**

**Batch 1 (T0–T2) AUTHORIZED — AUTH-M06-B1** (branch `claude/m06-b1-booking-core`, from `92d2d7b`).
Batch 1 is **not accepted**. Batch 2 and Batch 3 are **not authorized**.

- Baseline: `main` `92d2d7bf0c58455dbde9a0f389bd95147f83e8f3` (M05 merged via PR #8; MERGE-M05).
- Screens: A01, F02, OPS visit consent, meeting-detail sheet.
- PRs: 002, 005, 012–013, 017, 023, 028–030, 039, 042.
- Tests in scope: P-02, P-03, P-06, P-07, P-09, P-18; AT-02, AT-13 (payment part), AT-16, AT-22, AT-27.

**Approval rules:**
- Design approval authorizes nothing by itself.
- Each batch needs its own explicit authorization (AUTH-M06-Bn) and its own acceptance (ACC-M06-Bn).
- CR-006 does **not** apply.
- OD-M6-13 (mandatory independent human review) applies.

## Document history

| Revision | Date | Outcome |
|---|---|---|
| Rev 0 | 2026-11-22 | Not approved. Ten review issues raised. |
| Rev 1 | 2026-11-22 | Architecture provisionally accepted. Four blockers and two P1 items raised. |
| Rev 2 | 2026-11-23 | Accepted in principle. Blockers F1–F2 (P0), F3 (P1) and decision F4 raised. |
| Rev 2 Final Addendum | 2026-11-23 | F1–F4 resolved. |
| Documentation handoff | 2026-11-23 | Independent review produced corrections C1–C4, applied below. |
| **Approved baseline (this document)** | 2026-11-23 | **OD-M6-ALL**, with OD-M6-9 Option B, OD-M6-4 Option D, the bounded corrections, C1–C4 and the AUTH-M06-B1 test clarifications. |

Earlier drafts are superseded where they conflict with this document. They are preserved in the planning
record and summarized in `docs/master/09_DECISION_LOG.md`.

---

## 1. Context, scope and boundaries

### 1.1 Starting point and goal

M05 ends at "意向已达成 · 尚未确认预约": a proposal with `status='agreed'` at `agreed_revision`.

M06 produces a **confirmed fictional booking**. Confirmation happens only when all of the following hold
together, inside one transaction:
- a fictional venue that both parties agreed to;
- independent simulated prior consent from the recipient, covering exactly those terms, that visitor
  and that venue;
- exactly one internal mock charge by the authorized payer;
- every authority, eligibility, conflict and expiry gate.

After confirmation, a staged fictional meeting detail is disclosed only to the selected companion.
Every refused, stale, revoked or cancelled path fails closed on the server.

### 1.2 In scope

- Booking from an agreed proposal, for both paths (A and B).
- Venue proposal and companion acceptance of the venue.
- Prior consent through either the recipient's own account or the OPS simulation for accountless
  recipients: grant, refuse and withdraw, including after confirmation.
- The refusal and rescheduling policy (OD-M6-4 Option D).
- Mock ledger: `charge` and `release`.
- Atomic confirmation.
- Staged D1/D2/D3 disclosure.
- Minimal cancellation.
- Phase-aware manager revocation (OD-M6-9 Option B).
- Conflict check (closes B1-L5).
- UI: A01, consent card, OPS visit consent, meeting sheet, F02 status. Chinese and English, at 375 px
  and 1280 px.

### 1.3 Out of scope

- M07: arrival consent, check-in/check-out, completion, dispute, payout, settlement, penalties,
  notifications.
- M08 messaging and M10 recurrence.
- Any fee (PR-037).
- Any real payment, verification, address lookup or outbound call.
- Free text.

### 1.4 Boundaries with M05 and M07

- **M05:** M06 reads `agreed` and `agreed_revision`. The only changes to M05 code are the bounded edits
  in §10 and the approved B2-L4 amendment (OD-M6-9 Option B).
- **M07:** M06 hands M07 a `confirmed` booking with a held `charge`. That includes bookings whose
  manager's authority lapsed during or after the visit window; M07 must resolve those.

### 1.5 Verified code facts (at `92d2d7b`)

| # | Fact | Location |
|---|---|---|
| 1 | `store.transaction` (`BEGIN IMMEDIATE`) **commits whatever is returned**, including `{ok:false}`. It rolls back only when an exception is thrown. | `src/store/db.ts:390–399` |
| 2 | An agreed proposal can still be countered, withdrawn and lapsed. | `src/store/proposals.ts` |
| 3 | `v5SchemaProblems` runs an exact, closed-world check of the V5 objects on every open. | `src/store/upgrade.ts:453–484` |
| 4 | `isListable` requires `canActForRecipient(requester)`. | `src/domain/discovery.ts:102–110` |
| 5 | The paths that write `orders` are `createOrderDraft`, `editOrder`, `submitOrder`, `closeOrder` and `decideModerationCase`. | `src/store/orders.ts` |
| 6 | The M02 operator confirmation context clears the acting persona and re-checks inside the transaction. | `src/server/routes/ops-m02.ts:121–190` |

---

## 2. Approved decisions (OD-M6-1 … 18)

| OD | Approved decision |
|---|---|
| 1 | A `bookings` aggregate pinned to (proposal, revision). Stored statuses: `pending`, `confirmed`, `void`, `cancelled`. Only the U1–U5 write patterns (§4.2). Sub-stages and staleness are derived. At most one live booking per proposal. |
| 2 | Consent channel. A recipient with an own account consents in-app. An accountless recipient consents only through the OPS visit-consent context, including withdrawal after confirmation and during the visit window. **The two channels are mutually exclusive for a given recipient.** The manager, a requester acting as manager, and the companion can never record consent. Enforced in SQL and pinned by `seq`, `revision_no` and `meeting_place_id`. |
| 3 | Independence relies on the M02 context pattern plus a SQL actor guard. The procedural limitation (R1) is accepted. |
| 4 | Consent lifecycle goes only through `bookingActionability`. A stale booking refuses every decision and writes nothing. Withdrawal is allowed until the scheduled end. No silent duplicate no-ops. **Option D refusal policy (§6).** |
| 5 | Pending bookings become stale under any M05 action. A confirmed booking freezes its proposal and its order (domain check and SQL). An expiry lapse is still allowed. |
| 6 | Order: venue, then consent, then pay. Charge and confirm happen in one transaction. M06 entry points use check/apply inside `transactionStrict`, never nested. Revocation writes go only through `applyRevocationPlanInTx`, inside the existing M02 transaction. |
| 7 | D3 is shown only to the selected companion, only while the booking is confirmed, the companion is eligible and the requester's authority is valid, and only until the scheduled end. It is suspended as soon as authority lapses. Before confirmation the companion sees only the non-identifying public D2 label. The requester, self-recipient and OPS see the party D2 label. |
| 8 | Mock ledger: `charge` (held) and `release` (full, to the original payer), only in the cases listed in §5. The adapter is pure and synchronous. A decline or exception leaves no trace. |
| 9 | **Option B.** Revocation is phase-aware and ends **every** live M05 proposal of that manager for that recipient (§7). This amends B2-L4. `isListable` is unchanged. |
| 10 | Party cancellation: the requester (with authority) or the companion, before the start. Full release. The proposal is withdrawn by the system if it is still live. |
| 11 | No overlapping confirmed bookings for the same companion or the same recipient. Enforced in SQL at U4. |
| 12 | fixture-v6 = v5 plus vetted `meeting_places`. V5 objects and `v5SchemaProblems` stay byte-identical. `v6SchemaProblems` is a superset. The v4→v5 label is pinned. |
| 13 | Mandatory independent human review after Batch 2 (§14). CR-007 only by a later, explicit owner decision. |

**Decision 13 status pointer (2026-11-24):** The above is the original approved OD-M6-13 requirement; CR-008 supersedes its *classroom-only mandatory review gate* (see the §14 amendment and `docs/master/09_DECISION_LOG.md`). Public-release review remains mandatory.
| 14 | Venue: the requester proposes one from the catalogue and the companion accepts it. One immutable `meeting_place_id`, with labels specific to each audience. D3 contains logistics only. |
| 15 | The payer is the proposal's requester account. Authority is checked before idempotency (§5). A replay returns only the current projection. A new manager cannot take over an existing booking. |
| 16 | A confirmed booking keeps its order hidden (derived) and frozen (domain check and SQL). No new order status. |
| 17 | After the start: party cancellation returns 409. The recipient may withdraw until the end. Revocation follows OD-9. After the end, the booking stays confirmed for M07. |
| 18 | Restricted self-recipient: may refuse or withdraw, may not grant. Restricted requester: a derived hold. Restricted companion: D3 returns 404, progress is blocked, cancellation before the start is still possible. |

**Bounded corrections (approved):**
- A Path B replacement request must come only from a **new authorized requester** (a newly activated
  manager, or the recipient's own account). The companion can never create it.
- Proposals that are already terminal never receive a second transition.
- No nested transactions.
- Stale bookings and stale proposals are handled consistently under retries and concurrency.

---

## 3. Data model (`V6_SCHEMA`, fixture-v6; all tables STRICT)

| Table | Columns | Rules |
|---|---|---|
| `meeting_places` | `id` (`mp-` + 16 hex), `kind` (`home`/`public`), `recipient_id` (home rows only), `area_code` (public rows only), `label_public_zh`, `label_public_en`, `label_party_zh`, `label_party_en`, `detail_zh`, `detail_en` | Read-only. Every label column is UNIQUE. Every label carries the fictional marker (`虚构` / `Fictional`). For public venues, party label = public label. `mp_public_label_anonymous` aborts when a persona display name appears in a public label. |
| `bookings` | `id` (`bk-` + 16 hex), `proposal_id`, `revision_no`, `recipient_id`, `requester_account_id`, `companion_account_id`, `meeting_place_id`, `start_local`, `start_min`, `end_min`, `duration_min`, `amount_fen`, `status`, `end_reason`, `version`, `consent_seq`, `venue_accepted_at`, `venue_accepted_by`, `created_at`, `updated_at`, `confirmed_at`, `ended_at` | Composite foreign key (`proposal_id`, `revision_no`) → `proposal_revisions`. `start_min` is Beijing epoch minutes; `end_min = start_min + duration_min`. |
| `visit_consents` | `id`, `booking_id`, `seq`, `revision_no`, `meeting_place_id`, `stage` (`prior`), `decision` (`grant`/`refuse`/`withdraw`), `method` (`self_account`/`operator_simulation`), `actor`, `at` | `UNIQUE(booking_id, seq)`. Append-only. |
| `mock_ledger_entries` | `id` (`ml-` + 16 hex), `booking_id`, `kind` (`charge`/`release`), `amount_fen`, `payer_account_id`, `idempotency_key`, `at` | Append-only. One charge per booking, one release per booking. The charge `idempotency_key` is **globally** UNIQUE. |

**Indexes:**
- One live booking per proposal: a partial UNIQUE index where status is `pending` or `confirmed`.
- One charge and one release per booking.
- The charge key is unique.

**Triggers:**
- `bk_insert_guard`, `bk_identity_immutable`, `bk_update_guard`, `bk_delete_guard`
- **`bk_freeze_proposal`** (on `proposals`) and **`bk_freeze_order`** (on `orders`)
- `vc_insert_guard`, `vc_no_update`, `vc_delete_guard`
- `ml_insert_guard`, `ml_no_update`, `ml_delete_guard`
- `mp_read_only`, `mp_delete_guard`, `mp_public_label_anonymous`

**Fixture-v6 data:**
- One home venue each for r-wang and r-li. Example public label `【虚构】海淀区 · 住宅地点 H1`; matching
  party label `【虚构】王阿姨家中 · 海淀区（住宅地点 H1）`.
- At least one public venue in each of: haidian, chaoyang, dongcheng, fengtai, xicheng.
- No bookings and no date changes.
- The owner vets every label and every detail text before ACC-M06-B1.

---

## 4. Domain model

### 4.1 States, sub-stages and phases

- **Stored statuses:** `pending`, `confirmed`, `void`, `cancelled`.
- **Derived sub-stages of `pending`:**
  - `awaiting_venue`
  - `awaiting_consent`
  - `awaiting_payment` (the latest consent is `grant`)
  - `stale` (the booking is not `effectivelyLive`)
- **Confirmed phases:** `before_start`, `in_window` (`[start, end)`), `after_end`.
- **Derived flags:**
  - `authority_lapsed`: D3 is suspended and progress is blocked.
  - `requester_restricted`: a derived hold.
- **`void` reasons:** `venue_declined`, `consent_refused`, `consent_withdrawn`, `terms_changed`,
  `proposal_closed`, `expired`, `requester_cancelled`, `companion_cancelled`,
  `manager_authority_revoked`.
- **`cancelled` reasons:** `requester_cancelled`, `companion_cancelled`, `consent_withdrawn`,
  `manager_authority_revoked` (the last only before the start).

### 4.2 Write patterns (the only permitted `UPDATE bookings`; enforced by `bk_update_guard`)

Every pattern also requires:
- `version + 1`;
- `updated_at` never moves backwards;
- these identity columns stay unchanged: `id`, `proposal_id`, `revision_no`, `recipient_id`,
  `requester_account_id`, `companion_account_id`, `meeting_place_id`, `start_local`, `start_min`,
  `end_min`, `duration_min`, `amount_fen`, `created_at`;
- `consent_seq` either stays the same or goes up by 1, and when it goes up the matching
  `visit_consents` row must already exist.

| Pattern | Transition | Changes allowed | SQL conditions |
|---|---|---|---|
| U1 venue accept | pending → pending | `venue_accepted_*` from NULL to a value | The companion accepts. `consent_seq` unchanged. The proposal is `agreed` at `revision_no`. |
| U2 consent grant | pending → pending | `consent_seq` + 1 | The new row is a `grant`. The venue is accepted. The proposal is `agreed` at `revision_no`. |
| U3 void | pending → void | `end_reason`, `ended_at`; `consent_seq` + 1 when the reason is a refusal or withdrawal | The consent decision matches the reason. No charge exists. |
| U4 confirm | pending → confirmed | `confirmed_at` | The latest consent is `grant`. The venue is accepted. The proposal is `agreed` at `revision_no`. Exactly one charge. No overlap. |
| U5 cancel | confirmed → cancelled | `end_reason`, `ended_at`; `consent_seq` + 1 when the reason is `consent_withdrawn` | A release exists. |

There is no other pattern; in particular, no `confirmed → confirmed` update.

Write order inside a transaction: consent row, then ledger row, then booking row, then proposal.

### 4.3 Actionability (one function, evaluated inside the transaction)

```
effectivelyLive := booking.status = 'pending'
                   AND proposal.status = 'agreed'
                   AND proposal.agreed_revision = booking.revision_no
                   AND proposal.current_revision = booking.revision_no
                   AND now < start
                   AND canActForRecipient(requester)
progressReady   := effectivelyLive AND M05 progress conditions AND channel conditions
```

| Action | Allowed when | Stale `pending` | Repeat |
|---|---|---|---|
| Venue accept / decline | `progressReady`, venue not yet decided, actor is the companion | 409 `booking_unavailable` | 409 `stale_version` |
| Consent grant | `progressReady`, venue accepted, latest consent is not `grant`, own account active or OPS context | 409 | 409 `stale_version` |
| Consent refuse | `effectivelyLive`, venue accepted, latest consent is not `grant` | 409 | 409 |
| Consent withdraw | (`effectivelyLive` and latest consent = `grant`) or (`confirmed` and phase is `before_start` or `in_window`) | 409 | 409 |
| Pay | §5 | 409 | §5 |
| Party cancel | `effectivelyLive`, or `confirmed` and `before_start` | 409 | 409 |

A stale booking is never revived. It is written as `void`, with its true reason, only as part of another
successful authorized write on the same proposal.

### 4.4 Consent

- Stage is `prior` only.
- Each consent row is pinned to its booking, its `seq`, the `revision_no` and the `meeting_place_id`.
- **Channel:**
  - If the recipient has a `self_account_id`, only that account, acting as itself, can record consent.
  - Otherwise, only the OPS context can: operator, demo mode, persona cleared and re-checked inside the
    transaction. These decisions are audited with `simulated_actor: 'recipient_visit_consent_simulation'`.
  - The channels are mutually exclusive per recipient. OPS on an own-account recipient returns 404.
- Both consent screens show the party D2 label, plus the sentence
  "您同意的是：在【地点】由【陪伴者】进行【活动】".

---

## 5. Mock payment and ledger (correction C1 applied)

Steps P1–P4 always run before any idempotency-key lookup. A caller who fails P1–P4 never learns whether
a key, a charge or an earlier result exists. Everything runs inside one `transactionStrict`; P1–P7b only
read.

| Step | Check | Refusal |
|---|---|---|
| P1 | An acting account exists | 401 |
| P2 | The booking exists and the actor is its payer (`requester_account_id`) | identical 404 |
| P3 | The payer still has authority (self, or active manager) | identical 404 |
| P4 | The payer has requester capability (not restricted) | 403 |
| P5 | The body is exactly `{expectedVersion, idempotencyKey}`, with a UUID v4 key | 400 |
| P6a | The key is already used by a charge on a **different** booking (by any payer) | 409 `idempotency_key_reused`. Generic: it never reveals whose booking or charge it is, and never violates the global uniqueness of the key. |
| P6b | The booking is `cancelled`, with any key **including the original charge key** | 409 `booking_cancelled` |
| P6c | The booking is `void` | 409 `booking_unavailable` |
| P6d | The booking is `confirmed` and the key **equals** its charge key | **200** with the current authorized projection; no write |
| P6e | The booking is `confirmed` and the key is different | 409 `already_confirmed` |
| P7 | The booking is `pending` and `expectedVersion` is stale | 409 `stale_version` |
| P7b | `progressReady`, the latest consent is `grant`, no overlap | 409 (`booking_unavailable`, `consent_required` or `schedule_conflict`) |
| P8 | Pure adapter → insert `charge` → U4 → audit | Decline: ROLLBACK and 409 `mock_payment_declined`. Exception: ROLLBACK and 500. |

**Consequences of this order:**
- A 200 replay is possible only while the booking is still `confirmed` **and** the payer still passes
  P2–P4.
- A revoked payer gets 404 and a restricted payer gets 403; neither reaches the key lookup.
- After cancellation, every key gets 409 `booking_cancelled`.

**When a `release` is written:**
- only on a cancellation before the start (party cancel, revocation or withdrawal), or on a recipient
  withdrawal during the visit window;
- always to the original payer, for the full amount.

There is no release after the end, and none on a revocation during or after the window; M07 decides those
cases. There is no fee field.

---

## 6. Refusal and rescheduling policy — OD-M6-4 Option D (approved; correction C4 applied)

**Definitions:**
- A **recipient decline** is a booking that ended with `consent_refused` or `consent_withdrawn` through
  the recipient channel.
- A companion's venue decline does **not** count as a recipient decline.
- `D(p)` is the set of recipient declines on proposal `p`.

**Rules:**

| Rule | Content |
|---|---|
| D-1 | No booking may be created on a revision that already has a recipient decline. |
| D-2 | When `\|D(p)\| = 1` (the decline was on revision r1, with start s1 and duration d1), a new booking needs all of: (a) `revision_no > r1`, which means a new M05 revision agreed again by both parties; (b) `(start_local, duration_min) ≠ (s1, d1)` — **a price-only change, of any amount, is refused** with 409 `reschedule_required`; (c) **only one rescheduling opportunity**: every booking after the first decline must use the same revision r2 (the first one booked after the decline). Any other revision is refused with 409 `reschedule_used`. Retrying on r2 is allowed, for example after a venue decline. |
| D-3 | **The second recipient decline ends the proposal**, atomically (layer (b) below). |
| D-4 | If a confirmed visit is withdrawn before its start, the cancellation rules already withdraw the proposal. A withdrawal inside the window leaves the proposal expired. A terminal proposal is never revived. The rescheduling opportunity therefore exists only after a decline on a **pending** booking. |
| D-5 | Every new booking needs a fresh venue acceptance and fresh consent. |
| D-6 | The UI never offers to re-ask on a declined revision, and never shows decline counts to the recipient or to OPS. After the first decline the requester sees "长者已拒绝此次来访；可通过修改时间或时长重新协商一次". After the second decline the requester sees "长者已再次拒绝，本次协商已结束". |

**Domain check.** `rescheduleCheck` (pure) runs in the check phase of booking creation. Its refusals are
`recipient_declined`, `reschedule_required` and `reschedule_used`.

**Layer (a): the SQL insert guard against further bookings.** `bk_insert_guard` aborts a new booking on
proposal `p` when any of these hold:
- a recipient-declined booking on `p` has the same `revision_no`;
- a recipient-declined booking on `p` has the same `start_local` **and** the same `duration_min`;
- `p` already has two or more recipient-declined bookings;
- `p` has exactly one recipient-declined booking (at r1), and a booking at a revision greater than r1
  already exists at a revision other than `NEW.revision_no`.

Layer (a) cannot end a proposal, release a reservation or free the Path B slot, and this plan does not
claim that it does.

**Layer (b): the store-level atomic termination on the second decline.** The decline operation
(own-account route or OPS) runs inside one `transactionStrict` and writes, in order:
1. the consent row;
2. the booking: `void` (U3), or `cancelled` with its release (U5);
3. if this is the second decline on the proposal, the proposal transition:
   - live, with a future start: withdrawn by the system (this releases the Path A reservation and frees
     the Path B `one_live_direct_request` slot);
   - live, with a start already passed: lapsed `expired`;
   - already terminal: no write;
4. the audit rows.

Any failure throws, and the whole operation rolls back. Each individual write is protected by
`bk_update_guard`, `vc_insert_guard`, `bk_freeze_proposal` and the M05 proposal triggers. **No trigger
forces the termination itself**; that guarantee rests on the store code and the tests in §11.

---

## 7. Manager revocation — OD-M6-9 Option B (approved)

Revocation runs inside the existing M02 transaction (`ops-m02.ts`, decision `revoke`):
- `bookingRevocationPlan` (pure) builds the plan;
- `applyRevocationPlanInTx` applies it. It asserts that a transaction is already open, never opens one
  itself, has no refusal branches, and throws on any failure.

| Step | Selection | Write |
|---|---|---|
| 1 | The manager's pending bookings for that recipient that are still effectively live | U3 `void(manager_authority_revoked)` |
| 1b | Pending bookings that are already stale | U3 `void` with the true stale reason |
| 2 | Confirmed bookings with now < start | release, then U5 `cancelled(manager_authority_revoked)` |
| 2b | Confirmed bookings with now ≥ start | No booking or ledger write. Audit `booking_authority_lapsed`. D3 is suspended (derived). OPS withdrawal stays possible inside the window. |
| 3 | **Every** live proposal of the manager for that recipient whose start is in the future | Withdrawn by the system (`reserved = 0`) |
| 3b | Live proposals whose start has passed | Lapsed `expired` |
| 3c | Proposals that are already terminal | No write and no second transition |
| 4 | The authorization | The existing `setManagerAuthStatus(revoked)` and its audit |

**Invariants after the revocation commits:**
- R1: the manager has no live proposal left for that recipient.
- R2: no pending booking is left.
- R3: no confirmed future booking is left.
- R4: an order is re-listed only through the unchanged `isListable`, so the revoked manager's Path A
  orders stay unlisted.
- R5: the Path B slot is freed. A replacement can come only from a **new authorized requester**.

---

## 8. Integrity and transaction rules

**`transactionStrict(fn)`** (new, in `db.ts`) is used by every M06 entry point:
- it rolls back when `fn` returns `{ok:false}`;
- it throws if a transaction is already open;
- the check phase only reads, and the apply phase has no refusal branches;
- lazy voids happen only inside a successful apply phase.

**BC-1 and BC-2** apply to every M06 operation: a refusal leaves the database snapshot and the audit count
unchanged, and GET requests never write.

**Schema checks:**
- `V5_SCHEMA`, `V5_OBJECTS` and `v5SchemaProblems` stay **byte-identical**.
- `v6SchemaProblems` uses the same closed-world comparison against a reference built from the M04
  dependency tables plus V5 plus V6.
- Its relevance rule covers the M05 and M06 tables, plus every trigger whose SQL matches
  `/proposal|maintenance_lock|booking|visit_consent|mock_ledger|meeting_place/i`.

**v5 → v6 upgrade:**
1. `v5SchemaProblems` must report nothing.
2. Fingerprint the database and write a verified `VACUUM INTO` backup.
3. `BEGIN IMMEDIATE`, then re-check the fingerprint.
4. Abort if any M06 leftovers exist.
5. Create V6 and seed `meeting_places`.
6. Run `v6SchemaProblems`, the foreign-key check, and checksums of the existing rows.
7. Set the label, record the backup in `meta`, write the audit row, commit.

**Other rules:**
- The v4→v5 step is pinned to the `fixture-v5` label.
- **Rollback:** restore the v5 backup and check out `92d2d7b`. M05 code refuses to open v6.
- **Reset:** the four new tables are added to `FIXTURE_TABLES`, `DELETE_ORDER` (deleted before the
  proposal and recipient tables), `insertFixture` and the checksum.

### 8.1 Invariant matrix

| # | Invariant | Domain / store | SQL guard |
|---|---|---|---|
| B1 | Identity immutable | `nextBookingWrite` | `bk_identity_immutable` |
| B2 | Parties equal the proposal's | copied from the proposal | `bk_insert_guard` |
| B3 | Agreed revision and terms | `effectivelyLive` | `bk_insert_guard`, CHECKs, foreign key |
| B4 | Venue compatibility | catalogue lookup | `bk_insert_guard`, `meeting_places` CHECKs and unique labels, anonymity trigger |
| B5 | Initial state | — | `bk_insert_guard` |
| B6 | Venue accepted by the companion only | actionability | U1 |
| B7 | Consent channel and actor (channels mutually exclusive) | channel derivation | `vc_insert_guard` |
| B8 | Consent sequence | actionability | `vc_insert_guard`, `vc_no_update` |
| B9 | Charge and release | §5 | `ml_insert_guard`, unique indexes, `ml_no_update` |
| B10 | Write patterns | `nextBookingWrite` | `bk_update_guard` (U1–U5) |
| B11 | Gates re-checked | `progressReady` | U1/U2/U4 conditions |
| B12 | Cancellation requires a release | write order | U5 |
| B13 | One live booking per proposal | lazy void inside apply | partial UNIQUE |
| B14 | No overlap | P7b | U4 condition |
| B15 | Booked proposal frozen; expiry still allowed | 409 `booking_confirmed` | `bk_freeze_proposal` |
| B16 | Booked order frozen | 409 `order_booked` | `bk_freeze_order` |
| B17 | No fee | — | no fee column (schema inspection) |
| B18 | Deletes only during reset | — | `*_delete_guard` |
| B19 | Refusals never commit | check/apply | `transactionStrict` (rollback tests) |
| B20 | Option D | `rescheduleCheck` before create; atomic termination on the second decline (store layer (b)) | `bk_insert_guard` blocks further bookings only (layer (a)) |

---

## 9. API, authorization and projections (Batch 2)

### 9.1 Routes

| Route | Actor | Body | Refusal codes (besides 404) |
|---|---|---|---|
| `GET /api/proposals/:id/booking-options` | requester with authority | — | — |
| `POST /api/proposals/:id/booking` | requester with authority | `{expectedRevision, meetingPlaceId}` | `stale_revision`, `booking_unavailable`, `recipient_declined`, `reschedule_required`, `reschedule_used`, `invalid_field` |
| `GET /api/bookings`, `GET /api/bookings/:id` | parties | — | — |
| `POST /api/bookings/:id/venue` | companion | `{expectedVersion, decision}` | `stale_version`, `booking_unavailable` |
| `POST /api/bookings/:id/consent` | recipient's own account | `{expectedVersion, decision}` | `stale_version`, `booking_unavailable`, `venue_not_agreed`, `visit_window_ended` |
| `POST /api/ops/visit-consent/open` | operator (clears the persona) | — | — |
| `POST /api/ops/visit-consent` | OPS context, accountless recipients only | `{bookingId, expectedVersion, decision}` | as above, plus `confirmation_context_required` |
| `POST /api/bookings/:id/pay` | payer (§5) | `{expectedVersion, idempotencyKey}` | §5 |
| `POST /api/bookings/:id/cancel` | requester with authority, or companion | `{expectedVersion}` | `stale_version`, `visit_started`, `booking_unavailable` |
| `GET /api/bookings/:id/meeting-detail` | companion; booking confirmed; companion eligible; requester authority valid; now < end | — | an identical 404 for every refusal |

### 9.2 Authorization matrix

| Action | Self-recipient | Active manager | Revoked manager | Restricted requester | Selected companion | Other companion | Others | OPS context | Operator acting as a persona |
|---|---|---|---|---|---|---|---|---|---|
| Create booking | ✓ | ✓ | 404 | 403 | 404 | 404 | 404 | — | as that persona |
| Venue decision | 404 | 404 | 404 | 404 | ✓ | 404 | 404 | — | as that persona |
| Consent | ✓ (grant needs an active account) | **404** | 404 | refuse/withdraw only (self) | 404 | 404 | 404 | ✓ accountless only | 409 |
| Pay | ✓ | ✓ | 404 | 403 | 404 | 404 | 404 | — | — |
| Cancel before the start | ✓ | ✓ | 404 | ✓ | ✓ | 404 | 404 | — | — |
| Read booking | ✓ | ✓ | 404 | ✓ | ✓ | 404 | 404 | OPS view | — |
| D3 | 404 | 404 | 404 | 404 | ✓ (conditions in §9.1) | 404 | 404 | 404 | 404 |

### 9.3 Projections (built field by field from allowlists)

- **Requester and self-recipient:** id, status, sub-stage, phase, version, terms, recipient name,
  companion alias, **party D2 label**, venue/consent/payment status, amount, `actions_allowed`,
  `reschedule_state` (`none`, `one_used` or `ended`).
- **Companion:**
  - id, status, sub-stage, phase, terms, area, place type, **public D2 label**,
    `meeting_detail_available`;
  - no requester or recipient identity before confirmation; after confirmation, the recipient's name
    appears only in the D3 sheet.
- **OPS:** recipient name, terms, party D2 label, companion alias, allowed decisions. No price, no D3 and
  no decline count.
- **Audit:** ids, enums and phase only.

---

## 10. Bounded edits to accepted code

| File | Change |
|---|---|
| `src/store/db.ts` | `transactionStrict` (`transaction` itself unchanged); version routing; `assertV6Structure` |
| `src/store/proposals.ts` | `booking_confirmed` prechecks in `counterProposal`/`exitProposal`; `actionContext.bookingConfirmed`; `orderReservedLive` treats a confirmed booking as reserved; internal `withdrawBySystemInTx`; `holdsLiveReservation` unchanged |
| `src/domain/negotiation.ts` | `checkAction`/`allowedActions` take `bookingConfirmed` |
| `src/store/orders.ts` | `order_booked` precheck in `editOrder`/`closeOrder` before any write |
| `src/server/routes/ops-m02.ts` | the revoke branch calls `applyRevocationPlanInTx` inside its existing transaction |
| `src/store/upgrade.ts` | v4→v5 label pin; v5→v6 upgrade; `v6SchemaProblems` |
| `src/store/schema.ts` | `V6_SCHEMA`, `DELETE_ORDER`, `insertFixture`; optional `at` parameter on `appendAudit` |
| `src/store/reset.ts`, `src/domain/fixture.ts` | fixture-v6 |
| Client (Batch 3 only) | `M06Steps` becomes a link to A01 |
| Tests | Fixture-version references and superseded disabled-M06 assertions (B3-D2 precedent). Each edit is listed in the batch report. |

---

## 11. Test plan

**Unit tests:** U1–U5; actionability at the start/end boundaries; `rescheduleCheck` (D-1, D-2a, D-2b,
D-2c, D-3); `bookingRevocationPlan` for every phase; P1–P8; channel derivation and mutual exclusion;
overlap; projection allowlists.

**Integration tests:**
- `bookings-store`, `bookings-sql-guards` (every SQL-enforceable rule, plus the 23 U-pattern negatives),
  `bookings-stale`, `bookings-revocation` (T1–T11), `bookings-atomicity`, `bookings-reschedule`,
  `bookings-concurrency`, `bookings-lifecycle`, `orders-freeze`, `migration-v6`, reset, M02–M05
  regression, and the BC-2 sweep.
- In Batch 2: `bookings-api` and `bookings-privacy`.

**Revocation scenarios T1–T11:**
- T1: revoke before venue acceptance.
- T2: revoke after consent.
- T3: stale booking, with the open proposal withdrawn.
- T4: expired.
- T5: proposal already terminal, so no transition.
- T6: a Path B replacement by a **new manager or the recipient's own account** succeeds; the companion
  cannot create one.
- T7: a Path A order stays unlisted.
- T8: confirmed booking before the start: cancelled with one release.
- T9: confirmed booking inside the window: no write, D3 returns 404, OPS withdrawal still works.
- T10: revocation racing pay or create.
- T11: an open proposal with no booking is withdrawn.

**C1 payment tests:**
- the original key after cancellation → 409;
- after revocation → 404;
- while restricted → 403;
- while confirmed and authorized → 200 with the ledger count unchanged;
- a key used on another payer's booking → generic 409, with no leak and the global uniqueness of the key
  intact;
- every 404 body and snapshot identical to those of an unknown booking.

**B20 (C4) tests:**
- **Layer (a):** each of the four conditions gets a direct-SQL abort test.
- **Layer (b), full second-decline transaction:** the proposal becomes terminal, the reservation is
  released, Path A discoverability is decided only by `isListable`, the Path B slot is freed (a new
  authorized requester can create a request), and audit rows exist.
- Variants: start already passed → `expired`; proposal already terminal → no write.
- **Fault injection** after the consent row, after the booking write, and after the proposal write: the
  checksum, audit count, booking, proposal and reservation are all restored exactly.
- **Concurrency:** two decline requests on the same booking through the **same channel** (the channels
  are mutually exclusive per recipient, so this means a double submit by the own account, or a double
  submit through OPS for an accountless recipient) → exactly one decline and one proposal transition;
  the other request gets 409 `stale_version` or `booking_unavailable`. A second decline racing a create
  or a counter ends in a state consistent with D-1 to D-3.

**Other concurrency tests:** N pays → one charge; pay racing counter, withdraw, revoke or cancel;
overlapping pays across paths; two creates on a stale row; create racing counter.

**Browser tests (Batch 3):** zh and en; mobile and desktop. They cover the Path A and Path B flows, the
Option D UI, revocation, double-click on pay, and the absence of persona names on companion screens
before confirmation.

**Owner Windows tests W1–W10 (Batch 3 runbook):** `C:\gx-m06-sandbox`, port 8798, by 2026-12-14.
- W1: migration.
- W2: Path A.
- W3: Path B through OPS.
- W4: the manager cannot consent.
- W5: venue decline, refusal, one reschedule, the second refusal ends the proposal, a price-only change
  is refused.
- W6: double pay.
- W7: D3 privacy.
- W8: cancel, OPS withdraw, old link.
- W9: revocation and restriction.
- W10: reset, English, both viewports.
- Each run also records "original M02 untouched: yes/no".

---

## 12. Threat model summary

| Threat | Control |
|---|---|
| Forged consent | channel and actor SQL guard |
| Stale terms | `effectivelyLive` plus the U1/U2/U4 SQL checks |
| Repeated prompting of the recipient | Option D (B20) |
| Venue substitution | immutable venue; consent pinned to it |
| Identity leak | public labels and allowlists |
| Double charge | authority-first idempotency and unique indexes |
| Replay leak | P2–P4 run before P6 |
| Address leak | a single D3 route |
| Stale link | derived gate |
| Revocation rewriting a past visit | phase table; no `confirmed → confirmed` write |
| Refusal leaking a write | `transactionStrict` |
| Partial revocation | in-transaction throw and rollback |
| Order mutated while booked | precheck plus trigger |
| Schema tampering | V5 byte-identical plus the V6 closed world |
| Real side effect | pure adapter, `no-network`, source scan |
| UI-only enforcement | server-side checks everywhere |

---

## 13. Batches (each needs its own authorization and acceptance)

| Batch | Tasks | Gate | Target |
|---|---|---|---|
| B1 | T0 documentation; T1 `src/domain/booking.ts`; T2 schema, store, hooks, tests, report | §13.1 | about 11-28 |
| B2 | T3 routes, OPS visit consent, matrix, leak scans; T4 projections, discovery, F02 status; **independent human review** | review exit criteria | about 12-03 |
| B3 | T5 UI; T6 Playwright and screenshots; T7 report, security notes, AI reviews, CI, runbook | CI 3/3 | about 12-09 |
| Owner | W1–W10, then ACC-M06 | — | by 12-14 |

Never without separate explicit authorization: a PR, a merge, a deployment, `main`, new dependencies,
CI changes, M07+, or the original Windows data.

### 13.1 Batch 1 acceptance criteria (for a separate owner decision, ACC-M06-B1)

| # | Criterion |
|---|---|
| B1-AC1 | The full existing suite passes, apart from the listed fixture-version edits. The M05 SQL-guard tests and M03 order tests are otherwise unchanged. |
| B1-AC2 | Every invariant B1–B20 has appropriate evidence: direct-SQL negative tests for SQL-enforceable rules, domain tests for behavioural rules, schema inspection for structural absences (for example B17), and rollback/fault-injection tests for transaction guarantees (for example B19 and B20 layer (b)). The report maps each invariant to its evidence type and test names. All 23 U-pattern direct-SQL negatives pass. |
| B1-AC3 | Option D: D-1, D-2a, D-2b (price-only refused), D-2c (one reschedule), D-3 (the second decline ends the proposal, releases the reservation and frees the Path B slot), venue-decline exclusion, no revival, and the concurrent same-channel decline test all pass at the layer each claim belongs to (C4). |
| B1-AC4 | Option B: T1–T11 pass, including T6 (replacement only by a new authorized requester) and T7 (`isListable` unchanged). |
| B1-AC5 | Atomicity: every fault-injection test restores the checksum, the audit count, the authorization, bookings, ledger, proposals and reservations. The `transactionStrict` nesting guard and the `applyRevocationPlanInTx` outside-transaction guard both pass. |
| B1-AC6 | BC-1/BC-2: every refusal reached through the store API leaves the snapshot and the audit count unchanged. |
| B1-AC7 | Under concurrency: exactly one successful mock charge per confirmed booking. When a confirmed booking is cancelled before its start, exactly one matching release is committed atomically. No pre-start manager revocation leaves an affected future booking confirmed without the required cancellation and release. Pay-versus-revoke and create-versus-counter races end in states the plan allows. |
| B1-AC8 | Migration: v5→v6 with a verified backup and preserved rows; the v1→v6 chain; tamper tests refused; v5 is still checked by the unchanged `v5SchemaProblems`; `92d2d7b` code refuses fixture-v6; `foreign_key_check` is empty. |
| B1-AC9 | Reset restores fixture-v6 with a matching checksum. The meeting-place texts are owner-vetted and anonymous. |
| B1-AC10 | No network access, no new dependency and no CI change; the source scans pass. |
| B1-AC11 | `M06_BATCH1_REPORT.md` lists the commits, tests, bounded edits, deviations and limitations. AI code and security reviews have been run, and each finding is either fixed or recorded. |
| B1-AC12 | Branch CI: Linux and Windows unit jobs green. No PR created. |

---

## 14. Review policy (OD-M6-13)

**Mandatory independent human review:**
- by a person who did not implement the code;
- about 1–2 hours, after Batch 2 and before ACC-M06-B2;
- scope: the V6 triggers against §8.1 and §4.2; `v6SchemaProblems`; `transactionStrict` and the
  check/apply split; `store/bookings.ts` (including Option D and revocation); the consent, pay and D3
  routes; the bounded edits;
- exit criteria: no open Critical or High finding, and every Medium either fixed or explicitly accepted
  by the owner.

**Also mandatory:**
- AI `/code-review` and `/security-review` in every batch;
- a fresh-session adversarial AI review;
- all automated tests;
- Linux and Windows CI;
- owner W1–W10;
- explicit owner acceptances.

**Fallback:** CR-007, only by a later explicit owner decision and only if no reviewer is available by
2026-12-04.

None of the above is a security certification.

### CR-008 amendment — 2026-11-24 (owner-approved; supersedes OD-M6-13 for classroom gates only)

For the fictional, isolated, **local-only** university classroom prototype, an independent human security review is **recommended, not mandatory**, for ACC-M06-B2, ACC-M06-B3 and whole-milestone ACC-M06. The original OD-M6-13 review policy above remains preserved as historical context. **CR-007 was not triggered or retroactively satisfied.** No human review took place and AI-assisted reviews are not human reviews.

**INDEPENDENT HUMAN REVIEW NOT PERFORMED — OPTIONAL FOR CLASSROOM PROTOTYPE UNDER CR-008 — REQUIRED BEFORE REAL PUBLIC LAUNCH.**

All unit/integration, authorization, privacy, concurrency, rollback and Playwright tests; passing Linux and Windows CI; AI code, security and adversarial reviews with documented findings; current permission/consent/SQL/transaction/audit invariants; and explicit owner authorization/acceptance gates remain required. No implementation invariant, PR-001–PR-049 product requirement, fictional-data boundary or local-only restriction is weakened.

**Future release gate (mandatory):** Before any real public operation, real-user onboarding, real payments or storing real sensitive participant information, a qualified independent person who did not implement the code must conduct a security and privacy review of the **actual release candidate**, including all changes since M06 and real verification/consent/payment/storage integrations. Resolve Critical/High findings and fix or explicitly owner-accept Medium findings before release. This review is necessary but not itself proof of production readiness. No public launch, deployment or real-data collection is authorized by CR-008. Batch 3 and ACC-M06-B2 still require separate owner decisions.

---

## 15. Accepted limitations and risks

| # | Item |
|---|---|
| R1 | Recipient independence is procedural only: a single operator can switch personas. |
| R2 | Schedule pressure. Batch 3 has priority; the fallback demo is M05. |
| R3 | Fixture-version test edits. |
| R5 | A confirmed booking past its end freezes its order until M07. |
| R6 | The release after a withdrawal following the start is illustrative (O-05 and PR-016 are open). |
| R7 | Catalogue texts need owner vetting. |
| R8 | A revocation during or after the window leaves a held charge for M07. |
| R9 | `transactionStrict` is a new primitive. |
| R10 | Option D is a classroom-demo policy, not a validated real-world consent protocol (O-04 is open). |

All M01–M05 limitations stay in force, except B2-L4, which OD-M6-9 Option B amends. M01 AC8 remains
pending.
