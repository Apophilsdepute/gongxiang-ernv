# M07 Plan — Visit lifecycle, cancellation, dispute and simulated settlement

**Status (2026-11-24, Beijing time): DESIGN APPROVED (OD-M7-ALL). NOTHING IMPLEMENTED. NO BATCH AUTHORIZED.** This document is the documentation checkpoint authorized by **AUTH-M07-PLAN-DOC**. That authorization covered documentation only. M07 Batch 1 and every later batch each need a separate `AUTH-M07-Bx`, and each batch needs its own `ACC-M07-Bx`. No PR, merge, deployment, `main` change, M08+ work, visual-design implementation or access to the original Windows M02 installation, database or backups is authorized.

**INDEPENDENT HUMAN REVIEW NOT PERFORMED — OPTIONAL FOR M07 CLASSROOM PROTOTYPE UNDER CR-009 — REQUIRED BEFORE REAL PUBLIC LAUNCH.**

- **Base:** `main` at `0d49d62d803cf48317cd8aa7a4f181fea8cad2c7` (MERGE-M06, PR #9). M06 was accepted under ACC-M06.
- **Sources consolidated here:** M07 Design Proposal Revision 2, the Revision 2.1 Engineering Addendum, the final IC-M7-1/IC-M7-2 integration response and the owner approval OD-M7-ALL. **Where any earlier wording conflicts with this document, this document is authoritative.** Superseded alternatives are listed only in Appendix A (change log).
- **Scope:** a fictional, isolated, local-only classroom prototype. Every actor, consent, venue, payment, incident, notification and settlement is simulated. There are no external services, real payments, real notifications, emergency-service calls or real users.
- **Requirements:** PR-013, PR-014, PR-016, PR-017, PR-031, PR-032.
- **Acceptance tests:** AT-10, AT-12, AT-13, AT-27, AT-28.
- **Negative tests:** P-08, P-09, P-10, P-18.
- **Still pending:** M01 AC8 (physical projector check).

**Guiding rule.** A companion's check-out never proves delivery and never triggers a payout.

---

## A. M06 baseline (verified at `0d49d62`)

**Stack and schema checks**
- Hono and `node:sqlite` with STRICT tables. The client uses Preact and Vite. The current fixture is `fixture-v6`.
- The schema check is closed-world (`assertV6Structure`, `src/store/upgrade.ts:580-613`). Any trigger or index change therefore needs **fixture-v7**, a v6→v7 upgrade and a v7 checker.
- Upgrade pattern (`upgradeFixtureV5ToV6`): verified `VACUUM INTO` backup → `BEGIN IMMEDIATE` → fingerprint → create the new layer → FK check → checksum the existing tables.

**Bookings**
- Statuses: `pending | confirmed | void | cancelled`. The confirmed phases `before_start | in_window | after_end` are derived, not stored.
- `bk_update_guard` permits only updates U1–U5. The only exit from `confirmed` is U5, `→ cancelled`, which requires a release. Terminal rows are frozen.

**Ledger** (`mock_ledger_entries`)
- Kinds: `charge | release`. At most one of each per booking. The charge key is globally unique. Rows are append-only.
- A release requires a `confirmed` booking, is made out to the requester and is always for the full amount. There is no fee and no payout.
- Every release is written by `insertLedger` (`src/store/bookings.ts:180-191`), called from three places: `:350`, `:480` and `:552`.

**Consent** (`visit_consents`)
- Stage is `prior` only.
- The recipient's own account and the OPS simulation are mutually exclusive channels, enforced in SQL.
- The manager and the companion can never record consent.
- Withdrawal is allowed until the scheduled end E. A withdrawal inside the visit window releases the charge (R6).

**Meeting detail (D3)**
- Shown only to the confirmed, eligible companion, and only until the scheduled end E. Nothing is redacted at rest.

**Revocation** (OPS only)
- Before the start: void, or release and cancel.
- In or after the window: an audit row only, and the charge stays held (R8).

**Authority**
- `manager_authorizations(id, …, status, created_at, effective_at, revoked_at)`.
- A re-authorization creates a new `ma-` row. Bookings store no reference to the authorization, which is the root cause of A1.

**Freezes**
- `bk_freeze_order` and `bk_freeze_proposal` freeze the order and the proposal of a confirmed booking.
- `orderHasConfirmedBooking` gates order edit and close (`orders.ts:174,246`) and hides the order from discovery.
- `createBooking` refuses `booking_confirmed`.

**Clock**
- `now` is injected through `AppServices.now`. Production uses `Date.now`. The login limiter and the reset token share this clock.
- `appendAudit` falls back to the wall clock when no time is passed.

**Roles**
- The operator is a session flag (`DEMO_MODE=1` plus a passcode). `moderator` is the only stored role.

**Not yet built:** arrival, check-in, settlement, dispute, incident and notification code do not exist.

**Evidence:** 1594/1594 Vitest and 266/266 Playwright. The Windows `bookings-concurrency` timeout flake is tracked and unfixed; that accepted test is not to be changed without authorization.

---

## B. End-to-end lifecycle

**Time points**

| Point | Meaning |
|---|---|
| A | start − 30 min |
| S | scheduled start |
| E | scheduled end |
| G | E + 60 min (close-out grace) |
| D | `checked_out_at + 24 h` (review deadline) |

All values come from one `DEMO_POLICY` constant. They are **illustrative classroom values** shown with a 示例 / "illustrative" label in the UI. **O-05 and O-06 remain OPEN.**

**Normal path**
1. The companion taps **Arrived**.
2. The recipient reconfirms, either through their own account or through the OPS 到达确认模拟 (arrival-confirmation simulation) context.
3. Check-in.
4. Check-out. **No money moves.** The requester gets a simulated notice.
5. The requester confirms, which pays out. Alternatively, at or after D, an explicit OPS sweep auto-settles a clean visit.
6. The system closes the order (resolves R5).

**Exception paths** (each has a distinct `close_reason`, per AT-12)

| Path | Outcome | Money |
|---|---|---|
| Party cancel before S (M06 `/cancel`, API unchanged) | booking `cancelled`; timing `early` (≥24 h before start) or `late` | release |
| Emergency before S, no visit (M07 emergency route) | booking `cancelled`, closure marked emergency | release |
| Emergency from S until check-in | `closed/emergency_pre_checkin` | release |
| Emergency after check-in | `needs_review` | moderator |
| Recipient stop or refusal before check-in, **at any time** | `closed/recipient_stopped` or `arrival_refused`; check-in impossible (AT-28) | release |
| Recipient stop after check-in, **at any time** | `needs_review`; the visit is never forced | moderator |
| Recipient unavailable / companion no-show / never checked in | `closed/recipient_unavailable`, `companion_no_show`, `no_visit` or `not_checked_in` | release |
| Checked in, no check-out by G | `needs_review` (`checkout_missing`) | moderator |
| Dispute before D | `disputed`; the payout gate is closed (P-10) | moderator |
| Revocation / restriction | per §C.5 and §C.6 | release or moderator |

- **Incidents** have a structured category and a severity (`urgent` or `routine`). There is no free text. They go to the moderator queue, urgent first. Urgent incidents show the static text 「演示：未联系任何紧急服务或联系人」 / "Demo: no emergency service or contact was notified".
- **Notifications** are append-only `mock_notifications` rows written inside the state-change transaction from templates. They are labelled 「模拟通知 · 未发送短信/微信」 / "simulated notice, no SMS or WeChat sent". Accountless recipients receive none.

---

## C. State machine, authorization, invariants

### C.1 Architecture (OD-M7-1)
- The M06 `bookings`, `visit_consents` and `mock_ledger_entries` tables keep their **definitions and data**. Only triggers are replaced.
- The booking stays `confirmed` as the historical commitment.
- A new 1:1 `visits` row carries the visit lifecycle.
- What screens show is `effective_status` (§C.8).

### C.2 Visit states
- **Active:** `arrived`, `arrival_confirmed`, `in_progress`.
- **Review:** `awaiting_review`, `disputed`, `needs_review`.
- **Terminal:** `closed`, with `close_reason` one of `completed | auto_settled | moderator_payout | moderator_release | arrival_refused | recipient_stopped | recipient_unavailable | companion_no_show | no_visit | not_checked_in | emergency_pre_checkin | authority_revoked`.
- **`scheduled`** (a confirmed booking with no `visits` row) is derived, never stored.
- **`needs_review` reasons:** `emergency_after_checkin | recipient_stopped | recipient_objection | authority_revoked | authority_lapsed | checkout_missing | checkout_late | companion_restricted | incident_open`.
- **`visits` columns:** `version`, `last_action`, `last_actor`, the step timestamps, `review_deadline`, `review_reason`, `closed_at`, `close_reason`.

### C.3 Predicates (evaluated inside the write transaction)

```
REL(b)          = binding.relation = 'self'
                  OR (binding.relation = 'manager' AND manager_authorizations[binding.manager_auth_id].status = 'active')
                  -- 'unbound' ⇒ false
REL_ACTOR(a,b)  = REL(b) AND a = (recipient self_account | bound manager_account)
REQ_CAP(a)      = M06 requester capability (active, verified, not restricted)
COMP_CAP(c)     = M06 companion capability
START(b)        = REL(b) ∧ REQ_CAP(requester) ∧ COMP_CAP(companion)          -- identical to the M06 D3 gate
DISPUTE(a,b)    = REL_ACTOR(a,b)                                             -- capability NOT required
CONFIRM(a,b)    = REL_ACTOR(a,b) ∧ REQ_CAP(a) ∧ COMP_CAP(companion)
AUTO(b)         = REL(b) ∧ COMP_CAP(companion)                               -- requester capability not required
RCPT(a,b)       = a = recipient self_account, or the OPS context when the recipient has no account
                  (mutually exclusive; never the manager or the companion; a restricted self-recipient may refuse/stop, never grant)
canFile(a,b)    = canRead_M06(a,b) ∨ RCPT(a,b) ∨ a = b.companion
canBlock(a,b)   = ¬settled(b) ∧ ( RCPT(a,b) ∨ a = b.companion ∨ REL_ACTOR(a,b) )
incident.blocking = canBlock(a,b)    -- server-derived; a client-supplied `blocking` is 400 invalid_field
```

**Restriction during review** is derived from the predicates above; no hook is involved.
- **Requester restricted:** V6 is refused with 403 `requester_restricted`. V7 is still allowed until D. Auto-settle still applies.
- **Companion restricted:** V6 is refused with 409 `payout_on_hold`. V7 is allowed. At D the sweep moves the visit to `needs_review` (`companion_restricted`).
- **Restriction lifted:** the normal rights return while the visit is still `awaiting_review`.
- **Revocation** is an event; see §C.5.

### C.4 Transition matrix

The actor always comes from the server session. A non-party gets the same 404 as M06. Every visit write carries `expectedVersion`.

| # | Action | Actor / predicate | From | To | Gate | Money |
|---|---|---|---|---|---|---|
| V1 | arrive | selected companion; START | scheduled | arrived | `A ≤ now < E` | — |
| V2 | arrival grant | RCPT (not a restricted self-recipient) | arrived | arrival_confirmed | `now < E` | — |
| V3 | arrival refuse | RCPT | arrived | closed/arrival_refused | **no time gate** | release |
| V4 | check-in | companion; START | arrival_confirmed | in_progress | `now < E`; latest arrival decision = grant | — |
| V5 | check-out | booking companion (identity only) | in_progress | awaiting_review (sets D) if COMP_CAP, otherwise needs_review/companion_restricted | `now < G` | **none** |
| V5L | late check-out (administrative record) | booking companion | in_progress at `≥ G`; or needs_review/checkout_missing | needs_review/checkout_late; or a `visit_late_records` row only | none | — |
| V6 | confirm completion | CONFIRM | awaiting_review | closed/completed | no dispute; no blocking incident `open` or `triaged` | payout |
| V7 | dispute | DISPUTE | awaiting_review | disputed | `now < D` | — |
| V8p | moderator payout | `canModerate` (never OPS) | disputed / needs_review | closed/moderator_payout | no blocking incident `open` (a `triaged` one is allowed); COMP_CAP not required (audit flag, OD-M7-28) | payout |
| V8r | moderator release | `canModerate` | disputed / needs_review | closed/moderator_release | none | release |
| STOP | recipient stop (`POST …/visit/stop`) | RCPT | see the table below | — | **never time-gated** | — |
| V10 | emergency (`POST …/visit/emergency`) | any party, or OPS for an accountless recipient | scheduled `< S` / scheduled `≥ S`, arrived, arrival_confirmed / in_progress / review or closed | booking cancelled (U5) / closed/emergency_pre_checkin / needs_review/emergency_after_checkin / becomes an urgent incident (V14) | **never time-gated** | release / release / — / — |
| V11 | companion no-show | requester with REL_ACTOR, or OPS | scheduled | closed/companion_no_show | `S+30 ≤ now < G` | release |
| V12 | recipient unavailable | companion or OPS | arrived | closed/recipient_unavailable | `arrived_at+30 ≤ now < G` | release |
| V13 | close-out sweep | OPS only | per §C.7 | per §C.7 | per booking, idempotent | per row |
| V14 | file incident | canFile; `blocking` per canBlock | any state after confirmation, including closed | — | none | none |
| V15 | triage / close incident | moderator | open → triaged → closed | — | forward only | none |
| RV | revocation hook (OPS M02 revoke) | — | any | §C.5 | — | §C.5 |

**STOP outcomes**

| From | To | Money |
|---|---|---|
| scheduled, `now < E`, no visit row | delegates to the unchanged M06 withdrawal (U5, `consent_withdrawn`) | release |
| scheduled, `now ≥ E`, no visit row | visit inserted as `closed/recipient_stopped` | release |
| arrived / arrival_confirmed | closed/recipient_stopped | release |
| in_progress | needs_review/recipient_stopped | moderator |
| awaiting_review | needs_review/recipient_objection (blocks auto-settle) | moderator |
| disputed / needs_review | no state change; an arrival-consent `withdraw` row is recorded | — |
| closed | 409 `visit_closed`; the incident action is offered | none |

**After a `visits` row exists**, the M06 `/cancel` route, prior-stage withdrawal and the OPS visit-consent list refuse or exclude that booking (DV-2). Before that point they behave exactly as in M06, and also write the settlement and timing rows (DV-1, DV-8).

**Replay vs stale version**
- **Replay** (200, no write, normal projection) only when `expectedVersion = version − 1` **and** `last_action` is this action **and** `last_actor` is this actor **and** the current state is this action's target.
- **Every other version mismatch** returns 409 `stale_version`.
- The sweep is idempotent per booking.

### C.5 Authorization-generation binding

**Table.** `booking_authority(booking_id PK, relation 'self'|'manager'|'unbound', manager_auth_id, source 'at_creation'|'v7_backfill', bound_at)`. It is immutable; `ba_insert_guard` checks that the referenced authorization is active and matches the recipient and requester.

**New bookings.** `createBooking` writes the binding in the same transaction, recording the active `ma-` id.

**Migrated v6 bookings.** For a manager booking, bind the single authorization with `effective_at ≤ created_at < coalesce(revoked_at, ∞)` and the same manager and recipient. If none matches, or more than one does, the booking becomes `unbound`. Self-recipient bookings become `self`.

**Unbound bookings** never satisfy REL. They can end only through the sweep, a moderator, an emergency or a recipient stop.

**Re-authorization (generation B).** The new authorization never satisfies a booking bound to generation A.
- On M06 surfaces, read access to history is **restored exactly as A1 describes (unchanged)**.
- No M07 action is available to B: those requests return 404.
- B may file **non-blocking** incident reports only (OD-M7-31).

**Revocation by state** (RV; runs inside the existing M02 revoke transaction)

| State at revocation | Behaviour |
|---|---|
| pending / confirmed before S, no visit | M06 behaviour (void, or release and cancel), plus the settlement marker (DV-8) |
| scheduled, `now ≥ S` | **immediately** `closed/authority_revoked` with release (resolves R8; OD-M7-23) |
| arrived / arrival_confirmed | closed/authority_revoked with release |
| in_progress | needs_review/authority_revoked |
| awaiting_review | needs_review/authority_lapsed; no auto-settle |
| disputed / needs_review / closed | unchanged |

Because every in-window visit leaves the D3-eligible states on revocation, the A1 restoration of in-window D3 no longer happens. This is **DV-6**. A1 read restoration is unchanged.

**Companion view.** The companion keeps history with neutral reasons, as in M06. Moderator outcomes are shown to the companion as neutral "resolved" text plus the money result.

### C.6 Demo clock

**Table.** `demo_clock(id = 1, offset_ms ≥ 0, high_water_ms ≥ 0)`. A trigger allows forward changes only.

**Guarantees** (narrowed by R2.1-4; L-M7-3)
- **G1 — write monotonicity.** Each write computes `t = max(wall + offset, high_water)` inside `BEGIN IMMEDIATE` and persists `high_water` in the same transaction. Committed write timestamps therefore never go backwards across restarts or host-clock changes.
- **G2 — per-process read monotonicity.** Reads use `max(wall + offset, high_water, mem_floor)`. `mem_floor` is held in memory only, so **GET requests never write**.
- **G3 — after a restart**, reads are at least the persisted `high_water`.
- **Not guaranteed:** a read shown before a restart, with no write after it, may be later than reads after the restart.

**Consequences**
- Every time-based decision happens inside a write, so correctness depends only on G1. Times and allowed actions shown on reads are hints only.
- If the host clock moves backwards, demo time stalls. If it jumps forwards, demo time jumps too; the OPS panel shows wall time and demo time side by side.

**Controls**
- OPS only, `DEMO_MODE=1` only, forward jumps only: +15 min, +1 h, +1 day, or "to A/S/E/G/D of booking X".
- Every change is audited. A banner 「模拟时间 +Xh」 / "Simulated time" is shown while an offset is active.

**Reset** is the only operation that moves time backwards, by design. It sets both values to 0, clears `mem_floor` and increments the epoch. Every time-stamped domain row is reseeded at `FIXTURE_TIME`. B1 verifies that every table except `audit_events` is in `FIXTURE_TABLES`.

**Scope** (OD-M7-22)
- The clock is global to domain logic.
- Security timers stay on the real clock: login limiter, reset-token TTL and session lifetime (`services.realNow`).
- M07 always passes `at` explicitly. The M02 audit wall-clock fallback remains (L-M7-6).

### C.7 Time-boundary matrix

Every gate is evaluated inside the write transaction against the demo clock. Each window includes its start and excludes its end.

| Window | Allowed | Refused (code) |
|---|---|---|
| `now < A` | M06 cancel/withdraw (no visit); V10; STOP; V14 | V1 `arrival_not_open`; V11 `no_show_too_early` |
| `A ≤ now < S` | V1, V2, V3, V4 (early check-in after a grant), V10, V12 (≥30 min after arrival), STOP, V14 | M06 cancel only while no visit row exists |
| `S ≤ now < E` | V1 (late arrival), V2, V3, **V4 (late check-in until E)**, V5, V10, V11 (from S+30), V12, STOP, V14; M06 prior withdrawal if no visit | M06 `/cancel` → `visit_started` (unchanged) |
| `E ≤ now < G` | V3, **V5 (late check-out until G)**, V10, V11, V12, STOP, V14 | V1, V2 (arrival consent after E), V4 → `visit_window_ended`; M06 prior withdrawal → `visit_window_ended` (as M06; STOP covers the recipient) |
| `now ≥ G`, before sweep | **STOP, V10, V5L**, V14, reads, moderator actions, OPS sweep | V1, V2, V4, V5, V11, V12 → `visit_closeout_pending` |
| Sweep at `≥ G` | scheduled → `no_visit`; arrived → `recipient_unavailable`; arrival_confirmed → `not_checked_in` (all release); in_progress → needs_review/checkout_missing | — |
| awaiting_review, `now < D` | V6, V7, STOP, V14 | sweep auto-settle → `review_window_open` |
| awaiting_review, `now ≥ D` | V6 (harmless late confirm); sweep → `auto_settled` if AUTO ∧ no dispute ∧ no blocking open/triaged incident, else needs_review (`authority_lapsed`, `companion_restricted` or `incident_open`) | V7 → `review_window_closed` |

- An action that was valid when the screen loaded but has since been overtaken by the clock fails with the specific code above, never as a silent no-op.
- Arrival, arrival grant and check-in are refused at or after E, because they would start a visit.

### C.8 Effective status, payment indicator, R5

**`effective_status`** (server-computed, used by every screen)

| Booking / visit | `effective_status` |
|---|---|
| `pending` / `void` / `cancelled` | as M06 |
| confirmed, no visit | `scheduled` |
| arrived … in_progress | `visit_active` |
| awaiting_review / disputed / needs_review | same name |
| closed | `closed:<reason>` |

- **Payment indicator:** `money ∈ held | released | paid_out`.
- **Booking views add** `effective_status`, `visit {state, phase, deadlines, actions_allowed}` and `money`.
- **Unchanged:** the M06 `status` field (kept for compatibility); the OPS view still shows no amount.

**Compatibility with M06**

| M06 element | Under M07 |
|---|---|
| `createBooking` refuses `booking_confirmed`; `bk_one_live_per_proposal` | unchanged, so **no repeat booking** of that proposal |
| `bk_freeze_proposal` | unchanged; the proposal stays frozen as history |
| `bk_identity_immutable`, terminal freezes | unchanged; M07 never updates the booking row on visit paths |
| U4 overlap check | unchanged; closed visits still occupy their slot (L-M7-4) |
| `orderHasConfirmedBooking`, `closeOrder` | unchanged; requesters still get `order_booked` |
| `bk_freeze_order` | replaced with the single system-close exception (§D.6) |
| client list and badges | switch to `effective_status` (B4) |

**R5 resolution.** The transaction that closes a visit system-closes an order-origin order as its last domain write (§D.6). Profile-origin proposals have no order.

### C.9 D3 meeting detail

The M06 gate is **binding, including the scheduled-end E cutoff**. M07 only narrows it: D3 is shown only while `effective_status ∈ {scheduled, visit_active}` **and** the M06 gate holds.

- No check-out: D3 still ends at E.
- Check-out or closure: D3 ends at once.
- Disputed or needs review: no D3 for anyone, including the moderator, who works from structured fields only.
- Revoked: suspended at once (M06), and the visit leaves the D3 states (§C.5).
- Re-authorized: stays closed for that booking (DV-6).
- D3 text is never copied into visits, incidents, notifications or audit rows.

### C.10 Incidents
- **Statuses:** `open → triaged → closed`, changed by the moderator only, forward only (SQL).
- **Blocking effect** (only for incidents with `blocking = 1`):
  - Any severity, `open` or `triaged`, blocks V6 and auto-settle; the sweep sends the visit to `needs_review/incident_open`.
  - `open` blocks a moderator payout; the moderator must triage first.
  - Releases are **never** blocked: STOP, V8r, no-show and sweep releases.
- Routine and urgent incidents block in the same way; they differ only in queue order (OD-M7-29).
- The moderator does not have to close an incident before resolving a dispute, but must triage it before a payout.
- **After settlement**, incidents can always be filed. `post_settlement = 1` and `blocking = 0`. They have no financial effect: no clawback and no reopening. Appeals and enforcement belong to M10.
- **Races.** `BEGIN IMMEDIATE` serializes incident and settlement writes. If the incident commits first, the settlement is refused (V6 409 `incident_open`; the sweep goes to `needs_review`). If the settlement commits first, the incident is post-settlement and inert.
- There is no free text (OD-M7-11).

### C.11 Invariants

| ID | Invariant |
|---|---|
| I1 | Check-in requires the latest arrival decision = grant. |
| I2 | Check-out writes no money row. |
| I3 | At most one `visit_settlements` row per booking (PK), so at most one disposition. |
| I4 | Every money row requires a matching settlement row; a release and a payout never coexist. |
| I5 | No payout while disputed, while needing review (except a moderator payout) or while a blocking incident is open/triaged (moderator: open). |
| I6 | A visit-bound settlement is statement-atomic with its money row and terminal visit (cascade). A pre-visit settlement is atomic by transaction only (L-M7-2). |
| I7 | Versions only move forward; a closed visit is never written again. |
| I8 | Arrival consent comes through RCPT only. |
| I9 | D3 follows §C.9. |
| I10 | No D3 text, identity or consent text appears in M07 rows or audits. |
| I11 | The order is frozen, apart from the single system close. |
| I12 | Write time is monotonic (G1). |
| I13 | Bindings are immutable and generation-checked. |
| I14 | M07 rows are deleted only under the reset lock. |

---

## D. Data, ledger, SQL ordering, idempotency

### D.1 Kept from M06
- The four M06 table definitions and their data.
- The charge flow (C1, P1–P8).
- The indexes `ml_one_charge`, `ml_one_release`, `ml_charge_key` and `bk_one_live_per_proposal`.
- `transactionStrict`.
- The backup, upgrade and reset framework.

### D.2 New fixture-v7 tables (STRICT)

| Table | Purpose and key constraints |
|---|---|
| `booking_authority` | §C.5. PK `booking_id`. Immutable. |
| `visits` | PK `booking_id`. CHECK constraints tie timestamps to state. Updated only through `vs_update_guard`; inserted only through `vs_insert_guard`. |
| `arrival_consents` | Unique `(booking_id, seq)`. Decisions `grant | refuse | withdraw`. Channel rules as in M06. Append-only. |
| `visit_settlements` | **PK `booking_id`.** `outcome` is `release | payout`. `basis`: see below. Also `decided_by` and `at`. Append-only. |
| `mock_payouts` | PK `booking_id`. Payee is the companion; amount equals the booking amount; no fee. Append-only. |
| `booking_closures` | PK `booking_id`. `timing` is `early | late`; `emergency` is 0/1; also `by_role`. Written only for party cancellations and pre-start emergencies. |
| `disputes` | PK `booking_id`. Fields `reason_code`, `status` and `resolution`. |
| `incidents` | `id`, `booking_id`, `reporter_account_id` (or `'operator'`), `reporter_role`, `category`, `severity`, `status`, `blocking`, `post_settlement`, timestamps. |
| `visit_late_records` | `booking_id`, `kind`, `actor`, `at`. Append-only and informational; no money guard reads it. |
| `mock_notifications` | `account_id`, `booking_id`, `type` (enum), `at`. Append-only, templates only. |
| `demo_clock` | §C.6. |

**Settlement bases**
- **Pre-visit** (trusted transactional sequence): `party_cancel_early`, `party_cancel_late`, `consent_withdrawn_prior`, `authority_revoked_prestart`, `emergency_prestart`, `m06_legacy`.
- **Visit-bound** (SQL cascade), shown with the `close_reason` each maps to:

| Basis | `close_reason` |
|---|---|
| `requester_confirmed` | `completed` |
| `auto_window` | `auto_settled` |
| `moderator_payout` | `moderator_payout` |
| `moderator_release` | `moderator_release` |
| `arrival_refused` | `arrival_refused` |
| `recipient_stopped` | `recipient_stopped` |
| `recipient_unavailable` | `recipient_unavailable` |
| `companion_no_show` | `companion_no_show` |
| `no_visit` | `no_visit` |
| `not_checked_in` | `not_checked_in` |
| `emergency_pre_checkin` | `emergency_pre_checkin` |
| `authority_revoked` | `authority_revoked` |

### D.3 Write order (every M07 transaction, `transactionStrict` / `BEGIN IMMEDIATE`)

1. Re-read the booking, visit, binding, dispute and blocking incidents. Compute `t` and raise `high_water`.
2. Run the domain gate: predicates, time, version, replay. On a replay, return here.
3. Consent row, if any.
4. **`visit_settlements` row**, if money is disposed. For visit-bound bases, the cascade (§D.4) writes the money row and the terminal visit inside this statement.
5. Pre-visit bases only: release through `insertLedger`, then booking U5, then the M06 proposal update.
6. Non-terminal visit insert/update, dispute row, or incident row.
7. Order system close (§D.6), if the visit closed.
8. `mock_notifications`.
9. Audit (ids and enums only).

**No circular dependency.** Each guard checks only rows that existed before it:

- **`vst_insert_guard`** checks the pre-terminal state for the basis:
  - `requester_confirmed`: the visit is `awaiting_review`; no dispute; no blocking `open`/`triaged` incident; requester and companion `account_status = 'active'`.
  - `auto_window`: the same, plus `NEW.at ≥ review_deadline`, the bound authorization still active (or self), and the companion active.
  - `moderator_payout`: the visit is `disputed` or `needs_review`, and no blocking `open` incident.
  - `moderator_release`: the visit is `disputed` or `needs_review`.
  - `arrival_refused` / `recipient_stopped`: the matching state, plus the latest arrival decision `refuse`/`withdraw` where applicable.
  - Pre-visit bases: a confirmed booking with **no** `visits` row, plus time conditions on `NEW.at` against `start_min`/`end_min`.
- **Money guards** require the matching settlement:
  - The replaced `ml_insert_guard`, for a release: a settlement with outcome `release`; no payout; all M06 conditions; and, for visit-bound bases, a visit that is not yet closed.
  - `mpo_insert_guard`: a settlement with outcome `payout`; no release; payee is the companion; amount equals the charge; the visit is not yet closed.
- **State guards** require the money row:
  - `→ closed/<reason>` only when the basis maps to the reason and the matching money row exists.
  - `→ awaiting_review`, `disputed` or `needs_review` only when no settlement exists.
  - While a settlement exists and the visit is not closed, the only update allowed is to the matching terminal state.
  - Replaced `bk_update_guard` U5: additionally requires a pre-visit settlement plus a release, and no `visits` row.

### D.4 Hybrid settlement enforcement (OD-M7-27)

```sql
CREATE TRIGGER vst_cascade AFTER INSERT ON visit_settlements
  WHEN NEW.basis IN ('requester_confirmed','auto_window','moderator_payout','moderator_release','arrival_refused',
                     'recipient_stopped','recipient_unavailable','companion_no_show','no_visit','not_checked_in',
                     'emergency_pre_checkin','authority_revoked')
BEGIN
  INSERT INTO mock_payouts (id, booking_id, payee_account_id, amount_fen, basis, at)
    SELECT 'po-' || lower(hex(randomblob(8))), b.id, b.companion_account_id, b.amount_fen, NEW.basis, NEW.at
    FROM bookings b WHERE b.id = NEW.booking_id AND NEW.outcome = 'payout';
  INSERT INTO mock_ledger_entries (id, booking_id, kind, amount_fen, payer_account_id, idempotency_key, at)
    SELECT 'ml-' || lower(hex(randomblob(8))), b.id, 'release', b.amount_fen, b.requester_account_id, NULL, NEW.at
    FROM bookings b WHERE b.id = NEW.booking_id AND NEW.outcome = 'release';
  UPDATE visits SET state = 'closed', close_reason = <map(NEW.basis)>, closed_at = NEW.at,
         version = version + 1, last_action = 'settle', last_actor = NEW.decided_by
   WHERE booking_id = NEW.booking_id;
  INSERT INTO visits (booking_id, state, close_reason, closed_at, version, last_action, last_actor, ...)
    SELECT NEW.booking_id, 'closed', <map(NEW.basis)>, NEW.at, 1, 'settle', NEW.decided_by, ...
    WHERE NOT EXISTS (SELECT 1 FROM visits WHERE booking_id = NEW.booking_id);
END;
```

- **Visit-bound bases:** the money row and the terminal visit are written in the **same statement** as the settlement. SQLite statement atomicity rolls back the whole `INSERT` on any failure, even in autocommit and even through direct SQL. All the BEFORE guards still fire inside the cascade.
- **Pre-visit bases (M06 paths):** they keep the trusted transactional sequence: settlement → `insertLedger` release → U5. The direct-SQL residual is L-M7-2.

**Three-tier enforcement boundary**
1. **SQLite against any DML, assuming the schema is intact:**
   - at most one settlement, charge, release and payout;
   - release XOR payout;
   - every money row needs its settlement;
   - every settlement needs its pre-state;
   - terminal states need settlement and money;
   - dangling-state guards;
   - visit-bound atomicity (cascade);
   - the order-freeze exception;
   - append-only tables and no deletes;
   - consent channels;
   - incident `blocking` and `post_settlement` validity;
   - `account_status` checks.
2. **`transactionStrict` and trusted store code only:**
   - the pre-visit sequence;
   - order close, notifications, dispute status and audit;
   - full capability checks (L-M7-11);
   - time measured against the demo clock (L-M7-1).
3. **Startup coherence check only:**
   - direct-SQL orphans on pre-visit paths (L-M7-2);
   - schema tampering such as `DROP TRIGGER`, caught by the closed-world v7 structure check (L-M7-9).

**`M07_COHERENCE_SQL`.** It flags:
- a settlement without its money row;
- a settlement without its terminal visit or booking;
- a money row without a settlement;
- a confirmed booking created under v7 that has no binding.

It runs at open (the database refuses to open on a violation; OD-M7-26), after upgrade and reset, and after every operation in tests.

### D.5 Exact sequences

| Path | Writes (steps 3–7) |
|---|---|
| Requester confirm | settlement(payout, `requester_confirmed`) ⇒ cascade: payout + `closed/completed` → order close |
| Auto-settle | settlement(payout, `auto_window`) ⇒ cascade → order close |
| Moderator payout / release | settlement(`moderator_payout` / `moderator_release`) ⇒ cascade → dispute `resolved` → order close |
| Arrival refusal / recipient stop before check-in | arrival consent(refuse/withdraw) → settlement(release, `arrival_refused` / `recipient_stopped`) ⇒ cascade → order close |
| No-show / no visit / revocation in window without arrival | settlement(release, basis) ⇒ cascade **inserts** `closed/<reason>` → order close |
| M06 pre-start cancel | settlement(`party_cancel_early|late`) → `insertLedger` release → U5 → proposal (M06) → `booking_closures` |
| M06 confirmed withdrawal | consent row → settlement(`consent_withdrawn_prior`) → release → U5 → proposal (M06) |
| M06 pre-start revocation of a confirmed booking | settlement(`authority_revoked_prestart`) → release → U5 → proposal (M06) |

**Races** (serialized by `BEGIN IMMEDIATE`; the settlement PK is the last barrier)

| Race | Outcome |
|---|---|
| Confirm ×6 | one commit, five replays (200) |
| Confirm vs dispute | first commit wins; the loser gets 409 `visit_state_changed` |
| Sweep vs dispute at D | windows are disjoint |
| Sweep vs confirm | one settles; the other skips or gets 409 `visit_settled` |
| STOP vs check-in | first commit wins; a later STOP goes to `needs_review` |
| Revoke vs confirm | either revoke first (`needs_review`, confirm 404/409) or confirm first (revocation is a no-op on a closed visit) |
| Incident vs settlement | §C.10 |
| Payment-callback replay ×6 (OPS "replay settle", AT-27) | one settlement, five 200 no-ops |

**Idempotency**
- Charge: the M06 key.
- Dispositions: the natural key `booking_id`.
- Visit steps: `expectedVersion` plus the replay rule.
- Sweep: per booking.

### D.6 System-only order close (OD-M7-20)

**Operation.** `systemCloseOrderForVisitInTx(store, { bookingId, at })`, private in `src/store/visits.ts`.
- It asserts `store.db.isTransaction`.
- Its only caller is the internal `closeVisitInTx`.
- A source and import-graph test enforces that.
- The accepted `closeOrder` is **unchanged**.

**Preconditions**
- `origin = 'order'`.
- The order is `published` or `held`.
- Every confirmed booking on the order has a `closed` visit.
- If the order is already `closed`, the call is a no-op.

**Effects**
- `status → 'closed'`, `revision + 1`, `updated_at = at`. All other columns are unchanged.
- Any open moderation case is superseded, as `supersedeOpenCase` does.
- Other live proposals on the order are lapsed through the existing order-closed mechanism. The booked proposal is **excluded** and stays frozen and unchanged. B1 confirms whether such proposals can exist.
- Audit `order_closed_by_system`.

**SQL exception (v7 `bk_freeze_order`)**

```sql
CREATE TRIGGER bk_freeze_order BEFORE UPDATE ON orders
  WHEN EXISTS (SELECT 1 FROM bookings b JOIN proposals p ON p.id = b.proposal_id
               WHERE p.order_id = OLD.id AND b.status = 'confirmed')
   AND NOT (
         OLD.status IN ('published','held') AND NEW.status = 'closed'
     AND NEW.revision = OLD.revision + 1 AND NEW.updated_at >= OLD.updated_at
     AND <UNCHANGED_COLS: NEW.c IS OLD.c for every other orders column>
     AND NOT EXISTS (SELECT 1 FROM bookings b JOIN proposals p ON p.id = b.proposal_id
                     WHERE p.order_id = OLD.id AND b.status = 'confirmed'
                       AND NOT EXISTS (SELECT 1 FROM visits v WHERE v.booking_id = b.id AND v.state = 'closed')))
  BEGIN SELECT RAISE(ABORT, 'an order with a confirmed booking is frozen'); END;
```

- Direct SQL can only perform the exact close the system itself performs, and only after every visit is closed.
- Once an order is closed, the exception never applies again, so the order stays frozen.

### D.7 v6 → v7 migration
1. `assertV6Structure` → verified backup → `BEGIN IMMEDIATE` → fingerprint.
2. Create the new tables. Drop and recreate `bk_update_guard`, `ml_insert_guard`, `vc_insert_guard` (which now refuses a prior-stage withdrawal once a visit exists) and `bk_freeze_order`. Create `vst_insert_guard`, `vst_cascade`, `mpo_insert_guard`, `vs_*_guard`, `ba_insert_guard`, `inc_insert_guard` and the remaining guards.
3. Back-fill `visit_settlements(m06_legacy)` for every existing release, and `booking_authority` per §C.5.
4. Set `demo_clock` to (0, 0).
5. Checksum every pre-existing table and confirm it is unchanged.
6. Run the v7 structure check and `M07_COHERENCE_SQL`.
7. Write `fixture_version`, the audit row, then commit.

Fixture-v7 seeds no bookings and no visits (OD-M7-13).

### D.8 N89 — expected record delta per M06 path under v7 (B1)

| M06 path | Booking / ledger rows (as M06) | `visit_settlements` | `booking_closures` | `booking_authority` |
|---|---|---|---|---|
| `createBooking` | booking inserted | — | — | **+1** |
| Venue accept, consent grant, pay (U1/U2/U4) | as M06 | — | — | — |
| **Any void** of a pending booking: venue declined, consent refused or withdrawn while pending, party cancel while pending, stale void, revocation of pending | as M06 (no ledger rows exist) | **none** | **none** | — |
| Party cancel of a confirmed booking before S | release + U5 | **+1** `party_cancel_early` or `party_cancel_late` | **+1** `early` or `late` | — |
| Recipient withdrawal of a confirmed booking (no visit) | release + U5 | **+1** `consent_withdrawn_prior` | **none** (not a party cancellation; never late) | — |
| Revocation of a confirmed booking before S | release + U5 | **+1** `authority_revoked_prestart` | **none** | — |
| Revocation in or after the window (B1 keeps M06 behaviour) | audit only | **none** | **none** | — |
| v6 → v7 back-fill | — | +1 `m06_legacy` per existing release | none | +1 per existing booking |

---

## E. Owner decisions — APPROVED (OD-M7-ALL, 2026-11-24)

| ID | Approved choice |
|---|---|
| OD-M7-1 | New M07 tables; M06 tables not rebuilt; trigger replacement only. |
| OD-M7-2 | `visit_settlements` PK disposition marker plus separate `mock_payouts`. M06 releases also get a marker. |
| OD-M7-3 | Separate `arrival_consents` table, keeping M00's four separate consent records. |
| OD-M7-4 | OPS context for accountless recipients' arrival decisions, mirroring M06. R1 inherited. |
| OD-M7-5 | Forward-only offset plus persisted high-water mark, `DEMO_MODE` only, reset to 0. The guarantee is narrowed to G1–G3 (§C.6). |
| OD-M7-6 | Before check-in: full release. After check-in: binary moderator decision. Labelled illustrative. The recipient's STOP right is never time-gated. Supersedes R6 for post-check-in withdrawal only. |
| OD-M7-7 | Illustrative values: A = S−30; no-show/unavailable +30; G = E+60; late cancel <24 h; D = check-out + 24 h. One `DEMO_POLICY` constant. O-05 and O-06 remain OPEN. |
| OD-M7-8 | Authorization-generation binding at booking creation (§C.5). M06 A1 read restoration unchanged. |
| OD-M7-9 | Disputes and needs-review items are resolved by the moderator only, binary payout or release; never OPS. |
| OD-M7-10 | Separate predicates (§C.3). A restricted requester may dispute but not confirm; auto-settle still applies. |
| OD-M7-11 | Structured categories only; no free text. |
| OD-M7-12 | Explicit OPS sweep plus requester confirmation. GETs never write. |
| OD-M7-13 | Fixture-v7 seeds no bookings or visits. |
| OD-M7-14 | Late-cancel and no-show counts are recorded and displayed only. Enforcement belongs to M10. |
| OD-M7-15 | In-app, append-only notifications with no read state. |
| OD-M7-16 | **Option B — CR-009.** Independent human security/privacy review is recommended but not mandatory for M07 classroom acceptance. All other gates stay mandatory. Human review stays mandatory before any real launch. |
| OD-M7-17 | Presentation priority (2026-12-17): the core classroom-demonstrable paths first. Incident UI minimal. The M06 demo is the fallback. |
| OD-M7-18 | Owner Windows checks target 2026-12-14. **Non-binding**; no gate is relaxed. |
| OD-M7-19 | v6 back-fill by deterministic interval match; otherwise `unbound` (fail-safe). |
| OD-M7-20 | Every visit closure system-closes the order (§D.6). The requester creates a new order. |
| OD-M7-21 | A restricted companion cannot start V1 or V4. Check-out is allowed and goes to `needs_review`. V6 → 409 `payout_on_hold`. |
| OD-M7-22 | The clock is global to domain logic; security timers use the real clock. |
| OD-M7-23 | In-window revocation before check-in: immediate release and close `authority_revoked` (DV-6). |
| OD-M7-24 | Incidents can always be filed. Post-settlement incidents have no financial effect. Blocking follows §C.10 for permitted reporters only. |
| OD-M7-25 | One M07 emergency route for every phase. The M06 `/cancel` API is unchanged. |
| OD-M7-26 | A coherence failure at open refuses to open the database, shows the reason and modifies nothing. |
| OD-M7-27 | **Hybrid:** SQL cascade for visit-bound settlements; trusted transactional sequence for M06 pre-visit releases. Residuals documented and tested (N76). |
| OD-M7-28 | A moderator may pay out to a restricted companion, with an audit flag. |
| OD-M7-29 | `open` and `triaged` blocking incidents block V6 and auto-settle. `open` blocks a moderator payout. Routine and urgent block alike. |
| OD-M7-30 | A STOP during `awaiting_review` → `needs_review/recipient_objection`. During `disputed`/`needs_review` it is recorded only. |
| OD-M7-31 | Re-authorized managers and eligible requesters of unbound historical bookings may file **non-blocking** reports only. No financial control is restored. |
| OD-M7-32 | A moderator hold action for non-blocking reports is **deferred beyond M07**. L-M7-12 is accepted for the classroom only. |

**CR-009 (M07 only).** For the isolated, fictional M07 classroom prototype, independent human security and privacy review is **recommended but not mandatory** for any ACC-M07-Bx and for ACC-M07. The following remain **mandatory**:
- automated tests;
- Linux/Windows CI;
- AI-assisted code and security reviews;
- adversarial, SQL-integrity, migration and concurrency testing;
- owner-operated isolated Windows acceptance;
- explicit owner approvals for every authorization and acceptance.

Before any real public operation, real-user onboarding, real payment or use of genuine sensitive participant data, a qualified independent human security and privacy review of the actual release candidate, including all subsequent changes, is **mandatory**. CR-008 remains M06-only and does not apply to M07.

---

## F. Batches (each needs a separate `AUTH-M07-Bx` and `ACC-M07-Bx`)

**B1 — Domain, schema, settlement SQL and M06 write-path compatibility (IC-M7-1)**
- **T0:** authorization docs.
- **T1:** pure domain logic and unit tests in `src/domain/visits.ts`: states, `DEMO_POLICY`, time boundaries, replay rule, the §C.3 predicates including `canFile`/`canBlock`, `effective_status`, and the basis→reason map.
- **T2:** fixture-v7.
  - All §D.2 tables; replaced and new triggers, including `vst_cascade`, `inc_insert_guard` and v7 `bk_freeze_order`.
  - The v6→v7 upgrade with back-fill, the v7 structure check, `M07_COHERENCE_SQL` at open, the reset order, `demo_clock` storage, and a fixture-v6 strip helper for migration tests.
  - **M06 store compatibility in the same batch (DV-8):**
    - `insertLedger` gets a required `settlementBasis` for releases and writes the marker first.
    - `cancelBooking` writes the marker and the `booking_closures` timing row.
    - `applyConsentDecision` (confirmed withdrawal) writes the marker.
    - `applyManagerRevocationInTx` (pre-start, confirmed) writes the marker.
    - `createBooking` writes the binding.
  - Revocation in or after the window keeps M06 behaviour in B1.
  - DV-5 fixture-version assertion edits.
- **Excluded from B1:** every M07 route, visit operations, clock wiring, notifications and UI. Visit-dependent trigger clauses can do nothing in B1, because no application path creates a `visits` row; they are proven by direct-SQL tests.
- **B1 gate:**
  - typecheck;
  - the **full** Vitest suite (all 1594 accepted tests plus the new ones; only DV-5 edits);
  - the **full** Playwright suite (266 or more);
  - build and `npm audit`;
  - push CI on Linux and Windows unit, then a manual dispatch including the Windows browser smoke job;
  - AI code review and an adversarial security review with executable direct-SQL probes, with the B3-L4 independence caveat stated;
  - `M07_BATCH1_REPORT.md` containing the v6/v7 trigger diff and N89 evidence;
  - separate ACC-M07-B1.

**B2 — Lifecycle, settlement engine, disputes and incident filing; API**
- V1–V7, V5L, V9–V14, STOP and RV.
- Full revocation behaviour by state; binding enforcement; D3 narrowing; `effective_status` projections.
- Clock wiring: `services.now`/`realNow`, `mem_floor`, OPS clock routes.
- `systemCloseOrderForVisitInTx` and the sweep; notifications; new `STATUS` codes.
- Routes: `/api/bookings/:id/visit/*` (arrive, check-in, check-out, confirm, dispute, stop, emergency, no-show, unavailable, incidents), `/api/ops/arrival-consent/*`, `/api/ops/clock`, `/api/ops/sweep`.
- Integration, privacy and concurrency tests.

**B3 — Moderator queue and resolution**
- V8p/V8r, V15 triage/close, and the moderator queue (urgent first).
- Moderator-side tests.

**B4 — Minimum bilingual UI and close-out**
- Visit sheet, completion/dispute sheet, notices, OPS arrival and clock panels, moderator queue. 375/1280 px. No redesign.
- Playwright in both languages.
- Implementation report, security notes, AI reviews, CI evidence, and `M07_WINDOWS_RUNBOOK.md` (W1–W10).

*Consolidation note C-1:* the Revision 2 batch outline placed V7 (dispute) and V14 (incident filing) in B3. The tests approved afterwards (N28, N33, N50, N53, N55, N57, N58, N94, N96–N102) assign them to B2. To keep one consistent design, V7 and V14 are in **B2**, and B3 keeps the moderator queue, V8 and V15. **No test was renumbered or moved.**

---

## G. Testing strategy and negative-test catalogue

**Unit tests:** every action × actor × time window, with ±1 min around A, S, S+30, E, G and D; replay vs stale version; generations A/B; every predicate.

**Concurrency:** worker-barrier harness, explicit per-test timeouts, a coherence check after every race. Every §D.5 race asserts exactly one settlement and one money row. The accepted `bookings-concurrency` test is not modified.

**Migration:** v6→v7 with live confirmed, cancelled and revoked bookings; back-fill including the ambiguous → `unbound` case; rollback on every fault hook; verified backup.

**Playwright:** zh/en × 375/1280 with the live demo clock, for the normal path, refusal, dispute → moderator, no-show and late cancel. `@smoke` tags.

**CI:** the three existing jobs, with no workflow changes.

**Owner Windows W1–W10** in a new sandbox `C:\gx-m07-sandbox`, with the original M02 installation untouched:

| Check | Scenario |
|---|---|
| W1 | Upgrade, backup and back-fill |
| W2 | Normal path with the clock |
| W3 | OPS arrival for an accountless recipient |
| W4 | Refusal blocks check-in |
| W5 | Dispute → moderator |
| W6 | Auto-settle after D |
| W7 | Double check-out / replay |
| W8 | No-show, late cancel and emergency |
| W9 | Revoke in the window + re-authorize (history readable, no M07 actions) |
| W10 | Reset, English, 375/1280 px |

**Negative-test catalogue** (B1–B3 = batch)

| ID | Batch | Test |
|---|---|---|
| N1 | B1 | Payout without a settlement → abort |
| N2 | B1 | Release and payout on the same booking → abort |
| N3 | B1 | Second settlement → abort |
| N4 | B1 | Payout while disputed → abort |
| N5 | B1 | Payout with a blocking open/triaged incident (requester or auto basis) → abort |
| N6 | B1 | Visit `closed` without a money row → abort |
| N7 | B1 | Settlement followed by a non-matching terminal reason → abort |
| N8 | B1 | Dispute insert after a settlement → abort |
| N9 | B1 | Check-in without an arrival grant (P-08) → abort |
| N10 | B1 | Arrival consent by the companion, the manager, or OPS for a recipient with an account → abort |
| N11 | B1 | U5 after a visit exists → abort |
| N12 | B1 | Prior-stage withdrawal after a visit exists → abort |
| N13 | B1 | Order update other than the single system close → abort |
| N14 | B1 | Order close while a visit is open → abort |
| N15 | B1 | Binding update → abort |
| N16 | B1 | Binding to an inactive or other-recipient authorization → abort |
| N17 | B1 | Clock decrease → abort |
| N18 | B1 | Delete outside reset → abort |
| N19 | B1 | v7 structure drift → refused at open |
| N20 | B1 | Coherence-violating database → refused at open |
| N21 | B2 | Generation-B manager cannot V6/V7/V11; history readable (A1 unchanged) |
| N22 | B2 | Unbound v6 booking cannot use money actions |
| N23 | B2 | Revocation in each state per §C.5 |
| N24 | B2 | Arrival consent after E → `visit_window_ended` |
| N25 | B2 | Check-in at E → refused |
| N26 | B2 | Normal check-out at G → refused (V5L applies) |
| N27 | B2 | Participant V1/V2/V4/V5/V11/V12 after G, before the sweep → `visit_closeout_pending` |
| N28 | B2 | Dispute at D → `review_window_closed` |
| N29 | B2 | Stale action after a clock jump → specific 409 |
| N30 | B2 | D3 at E, after check-out, while disputed, after re-authorization → 404 |
| N31 | B2 | No D3 text or identity in notifications, incidents or audit |
| N32 | B2 | M06 `/cancel` strict body unchanged |
| N33 | B2 | Restricted requester: V6 → 403, V7 allowed |
| N34 | B2 | No outbound network (P-18, AT-22) |
| N35 | B3 | Resolution by the moderator only; OPS → 404 |
| N36 | B3 | Binary resolution only |
| N37 | B3 | Urgent incidents ordered first |
| N38 | B3 | Incident after settlement leaves the ledger unchanged |
| N39 | B3 | OPS files incidents for accountless recipients only |
| N40 | B3 | Moderator never receives D3 |
| N41 | B2 | STOP in `arrival_confirmed` after E → `closed/recipient_stopped`, release |
| N42 | B2 | STOP in `in_progress` after G and after the sweep → `needs_review`; no later payout by confirm or sweep |
| N43 | B2 | STOP after closure → 409 `visit_closed`; incident still accepted |
| N44 | B2 | V10 after G accepted; no outbound call (static and runtime) |
| N45 | B2 | Late check-out after G → `needs_review`, never `awaiting_review`; V6 refused |
| N46 | B2 | STOP by the manager, the companion, or OPS for a recipient with an account → 404 |
| N47 | B2 | STOP in `awaiting_review` → no auto-settle after D |
| N48 | B2 | Arrival, arrival grant and check-in after E still refused |
| N49 | B2 | STOP before E with no visit produces exactly the M06 U5 rows; M06 `/consent` route unchanged |
| N50 | B2 | Restricted requester disputes (200), then confirms (403); no settlement row |
| N51 | B2 | Restricted requester's undisputed visit auto-settles at D |
| N52 | B2 | Restricted companion: check-out → `needs_review`; V6 → 409; sweep → `needs_review` |
| N53 | B2 | Revoked manager: dispute and confirm → 404 |
| N54 | B1 | Direct-SQL `requester_confirmed` settlement with a restricted requester `account_status` → abort |
| N55 | B2 | Open routine blocking incident blocks V6; the sweep → `needs_review` |
| N56 | B1 (SQL) / B3 (domain) | Moderator payout with an untriaged blocking incident → abort; moderator release allowed |
| N57 | B2 | Incident after settlement has `post_settlement=1`; ledger count unchanged |
| N58 | B2 | Incident vs confirm race ×6 → one settlement plus a post-settlement incident, or no settlement |
| N59 | B1 | Direct-SQL incident with a wrong `post_settlement`, or created in a non-`open` status → abort |
| N60 | B2 | Injected backwards wall clock: next write `at` ≥ previous; no false `bk_update_guard` failure |
| N61 | B2 | Restart with a backwards wall clock: read time ≥ persisted `high_water` |
| N62 | B2 | 100 GETs leave `demo_clock` unchanged (checksum) |
| N63 | B2 | Reset increments the epoch and clears `mem_floor`; decision time comes from writes only |
| N64 | B2 | Requester `POST close` on a booked order → `order_booked`, while the visit is open and after it closes |
| N65 | B2 | Requester edit after the system close → refused |
| N66 | B1 | Direct-SQL order close while a visit is open → abort |
| N67 | B1 | Direct-SQL close with another column changed, or with `revision + 2` → abort |
| N68 | B1 | Direct-SQL `closed → published` → abort |
| N69 | B2 | System close outside a transaction throws; the source scan finds no other call site |
| N70 | B2 | After the system close: booked proposal checksum unchanged; open case superseded; other live proposals lapsed |
| N71 | B1 | Two bookings on one order, one visit still open → close refused |
| N72 | B1 | Direct-SQL visit-bound settlement on a clean `awaiting_review` visit → payout and `closed/completed`, all or nothing |
| N73 | B1 | Direct-SQL settlement with violated preconditions → nothing committed |
| N74 | B1 | Direct money row after a settlement → abort |
| N75 | B1 | Cascade failure mid-way rolls back the settlement as well |
| N76 | B1 | **Documented residual (L-M7-2):** a direct-SQL pre-visit settlement plus release without U5 commits; the next open refuses on coherence |
| N77 | B1 | `DROP TRIGGER vst_cascade` → the next open refuses (v7 structure check) |
| N78–N87 | — | **UNASSIGNED.** Not defined in any approved design text; intentionally left unused, not renumbered. |
| N88 | B1 | Accepted M06 Vitest and Playwright suites pass on v7 (only DV-5 edits) |
| N89 | B1 | Row parity per M06 path matches the §D.8 delta table exactly; void paths produce no settlement or timing rows |
| N90 | B1 | A release cannot be written without `settlementBasis`; no direct `INSERT` into `mock_ledger_entries` outside `insertLedger` |
| N91 | B1 | A fault after the marker rolls back the whole cancel/revocation/withdrawal |
| N92 | B1 | Cancel and revoke migrated confirmed v6 bookings after the upgrade; legacy markers present; coherence passes |
| N93 | B1 | M06 races (pay vs revocation, pay vs withdrawal) on v7: one charge, at most one disposition |
| N94 | B2 | Generation-B manager's incident is stored with `blocking=0`; auto-settle at D still proceeds |
| N95 | B1 | Direct-SQL `blocking=1` incident by a generation-B manager, or by the requester of an unbound booking → abort |
| N96 | B2 | Revoked manager without read access → the same 404 as a non-party |
| N97 | B2 | Restricted self-recipient's incident blocks; the sweep → `needs_review` |
| N98 | B2 | OPS for an accountless recipient blocks; OPS for a recipient with an account → 404 |
| N99 | B2 | Restricted companion's incident blocks V6; STOP, V8r and no-show releases still succeed |
| N100 | B2 | Restricted requester with a valid binding files a blocking incident; V6 still 403 |
| N101 | B2 | Client-supplied `blocking` → 400 `invalid_field` |
| N102 | B2 | Every post-settlement incident is non-blocking; ledger count unchanged |

---

## H. Risks, deviations, limitations

**Risks**

| Risk | Severity | Mitigation |
|---|---|---|
| Replaced M06 triggers weaken an accepted guard | High | The M06 SQL-guard suite runs unchanged; trigger diff in the B1 report; N88–N93 |
| Cross-table disposition logic | High | PK marker, backward-only guards, cascade, coherence check, races |
| Schedule before 2026-12-17 | High | OD-M7-17; M06 fallback |
| Global clock surprises in M03–M05 flows | Medium | Clock-advance tests across existing flows; banner |
| Illustrative values read as policy | Medium | 示例 labels; O-05 and O-06 open |
| Windows timeout flake pattern | Low | Explicit timeouts in new tests |

**Approved deviations** (each only within its stated limits)
- **DV-1:** replace the M06 triggers `bk_update_guard`, `ml_insert_guard`, `vc_insert_guard` and `bk_freeze_order` (the last with the §D.6 system-close exception), and add the M07 guards and `vst_cascade`.
- **DV-2:** once a `visits` row exists, M06 `/cancel` and prior-stage withdrawal are refused, and the OPS visit-consent list excludes the booking.
- **DV-4:** R6 is superseded for withdrawal after check-in only.
- **DV-5:** bounded fixture-version assertion edits (precedent D-M6B3-1).
- **DV-6:** in-window revocation closes the visit, so A1's in-window D3 restoration no longer occurs. A1 read restoration is unchanged.
- **DV-7:** the recipient may stop or withdraw after E through the M07 STOP route, widening OD-M6-4/OD-17's "until the end". The M06 `/consent` route and its `visit_window_ended` response are unchanged.
- **DV-8:** B1 changes the accepted M06 store functions `insertLedger`, `cancelBooking`, `applyConsentDecision`, `applyManagerRevocationInTx` and `createBooking` internally, with no API or behaviour change (proven by N88 and N89).
- **DV-3 (D3 until check-out beyond E) is WITHDRAWN.** The M06 scheduled-end D3 cutoff is binding.

**Accepted residual limitations** (isolated fictional classroom prototype only; not approved for public deployment or real financial operations)

| ID | Limitation |
|---|---|
| L-M7-1 | SQL time checks trust the app-supplied `at`. The domain enforces time against the demo clock. |
| L-M7-2 | Visit-bound settlements are statement-atomic against direct SQL (cascade). The **M06 pre-visit paths are not**: an orphan settlement, or a settlement plus release, can be committed through direct SQL. Money stays single-disposition; the startup coherence check detects it (N76). |
| L-M7-3 | Clock monotonicity is narrowed to G1–G3. Reads are monotonic per process only. Reset moves time backwards by design. Demo time stalls if the host clock goes back. |
| L-M7-4 | Closed visits still block overlapping slots. |
| L-M7-5 | Unbound v6 bookings close only through the sweep, a moderator, an emergency or a STOP. |
| L-M7-6 | The M02 audit wall-clock fallback remains. |
| L-M7-7 | Operator and moderator independence is procedural only (as R1). |
| L-M7-8 | Settlement is final in the demo: no clawback and no appeal (M10). |
| L-M7-9 | A schema-altering direct-SQL writer can bypass triggers. This is detected only by the closed-world structure check at the next open. |
| L-M7-10 | Late administrative records are not verified against independent time. |
| L-M7-11 | Capability is enforced in SQL only through `account_status`; full capability checks depend on trusted application code. |
| L-M7-12 | Non-blocking incidents from generation-B or unbound requesters cannot delay auto-settle. There is no moderator hold action in M07 (OD-M7-32). |

**Carried forward unchanged**
- R1–R10; the B1/B2/B3 limitations; A1 (Medium, classroom-only).
- D-M6B1-1, D-M6B3-1, D-M6B3-2.
- CR-008 (M06 only).
- M01 AC8 **PENDING**.
- Human review mandatory before any real launch.
- No access to the original Windows M02 installation, database or backups.
- Visual-design work is deferred until the functional milestones are stable (owner roadmap note). It is **not** authorized by this plan.

**Out of scope:** M08 messaging, M09 social and photo consent, and M10 reviews, penalties and appeals. The only compatibility commitment is stable `booking_id` and `effective_status` values.

---

## Appendix A — Design change log
- **Revision 1:** initial proposal. It snapshotted authority at arrival, had circular I4/I6 settlement constraints, an underspecified time matrix, and D3 until check-out (DV-3).
- **Revision 2:**
  - binding at booking creation (`booking_authority`);
  - `visit_settlements` PK marker with a fixed write order;
  - full time matrix and high-water clock;
  - `effective_status` and system order close for R5;
  - **DV-3 withdrawn**;
  - exception rules; OD-M7-19…26.
- **Revision 2.1:**
  - recipient STOP and emergency never time-gated, plus late administrative records;
  - separate predicates;
  - incident blocking rules, with post-settlement incidents allowed and inert;
  - clock guarantee narrowed to G1–G3;
  - system-close operation specified;
  - three-tier enforcement boundary and the hybrid cascade;
  - OD-M7-27…30, DV-7, L-M7-9…11; N41–N77.
- **IC-M7-1 / IC-M7-2:**
  - M06 write-path compatibility moved into B1;
  - incident `blocking` derived from current bound authority (`canFile`/`canBlock`);
  - OD-M7-31/32, DV-8, L-M7-12; N88–N102.
- **OD-M7-ALL (2026-11-24):**
  - all decisions approved; CR-009 established; OD-M7-27 hybrid confirmed;
  - N89 clarified: void paths produce no settlement or timing rows (§D.8);
  - N78–N87 marked unassigned.
- **Consolidation (this document):**
  - the pre-start emergency basis is named `emergency_prestart` (pre-visit sequence), distinct from the visit-bound `emergency_pre_checkin`;
  - V7 and V14 assigned to B2 (note C-1).
