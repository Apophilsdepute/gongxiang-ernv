# M10 Batch 2 report

## 0. T0 report (AUTH-M10-B2, 2026-12-04, Beijing time)

**Status: T0 COMPLETE — STOPPED AT THE T0 GATE FOR TARGETED OWNER DECISIONS (T0-B2-Q1, T0-B2-Q2). NO BATCH 2 IMPLEMENTATION.** AUTH-M10-B2 requires a stop when a schema change or an unresolved product decision is needed, and two such items were found (§0.4). This section is documentation only. The commit that adds it is the Batch 2 rollback point.

### 0.1 Acceptance recorded (ACC-M10-B1)

- Batch 1 accepted after the owner's independent repository and CI verification:
  - tested code `5b3174b` (`5b3174ba294d53366022cf09fad5c631f6ce08a3`);
  - documentation head `5fbbed6` (`5fbbed61d12589465afe65114b1c20a942953e89`);
  - implementation CI `47332418980` and documentation CI `47335060421`, both passed on attempt 1;
  - Vitest 2437/2437, Playwright 432/432; fixture-v10 with 63 managed tables, 13 of them M10 tables.
- D-M10-B1-1…5, every review disposition and the documented limitations are accepted.
- **D-M10-B1-2 condition (binding):** every new runtime restriction takes effect immediately, on the authoritative demo-clock basis. There are no future-scheduled restrictions. Inherited migration timestamp handling is preserved.
  - Already enforced in SQL: `ea_insert_guard` requires `starts_at = created_at` for every non-migration action.
  - Batch 2 keeps this: every action is dated at the effective write time (§0.3 item 2).

### 0.2 Baseline and allowlist

- HEAD = `origin/claude/clever-wozniak-xqrc94` = `5fbbed6`; the working tree was clean; `main` = `5c97471` (unchanged).
- Local preflight on `5fbbed6`: typecheck passed; Vitest **2437/2437** (132 files).
- **Reconciled Batch 2 allowlist** (`M10_PLAN.md` §I.1 Batch 2 as replaced by §Q.7):
  - **New:**
    - `src/store/repeat.ts`, `reviews.ts`, `enforcement.ts`, `appeals.ts`, `account-notices.ts`;
    - `src/server/routes/favorites.ts`, `recurring.ts`, `reviews.ts`, `appeals.ts`, `mod-enforcement.ts`, `mod-reviews.ts`, `mod-appeals.ts` (no `policy.ts`, because OD-M10-25 = static client page);
    - the M10 integration, adversarial, race and privacy tests;
    - this report.
  - **Modified, with restrictions:**
    - `src/server/app.ts`: mount lines only.
    - `src/server/routes/ops-m02.ts`: the account-status ledger write, the operator recheck and the effective response (T0-Q1).
    - `src/store/proposals.ts`: an optional rebook or instance link written in the same transaction; no rule change.
    - `src/store/visits.ts`: additive hooks only, in `closeVisitInTx`, `fileIncident`/`fileIncidentOps`, the sweep and `advanceDemoClock`.
    - `src/store/messaging.ts`: an additive signal hook in `fileReport`.
    - `src/store/community.ts`: an additive signal hook in `fileContentReport`, plus the restore-with-revalidation export.
    - `src/store/db.ts`: `recomputeAccountStatus`; `setAccountStatus` routed through it.
    - `src/store/notification-center.ts`, `src/server/routes/me.ts`.
  - **Not modified:** `bookings.ts` rules, M07 settlement and OD-M7-10, the M08 blocking policy, M09 media rules, payment code, `src/server/routes/companions.ts`, every schema and fixture.

### 0.3 The seven T0 items

**1. The three inherited raw `account_status` SQL tests** (`tests/integration/m07-sql-guards.test.ts:123`, `:125`, `:413`): their defence-in-depth coverage is retained, with no adaptation.
- Each test writes `account_status` by raw SQL, then inserts a `visit_settlements` row by raw SQL (`tests/support/visits.ts` `settle`). It asserts that the M07 SQL guard reads the **stored** status (an `auto_window` payout needs an active companion; a `requester_confirmed` payout needs an active requester).
- Recomputation is a **store function only**. It is never a trigger and never runs inside a raw SQL statement, and the visit guards are not modified.
- These tests never reopen the database, so the open-time M10 coherence rule (which would flag a restricted account without an action) does not run in them.
- Their meaning is therefore unchanged: the SQL layer still refuses a settlement whose party is stored as restricted, whatever wrote it.
- Batch 2 will run them unmodified, and will add one new test proving that no M10 code path rewrites `account_status` behind a raw write unless a store mutation for that account occurs.

**2. One authoritative recomputation path.**
- **Function:** `recomputeAccountStatusInTx(store, account, nowMs)` in `src/store/db.ts`. It is the only writer of `account_status` for fixture-v10, and it uses the existing `deriveAccountStatus` precedence: suspension > temporary_risk > ops_simulated, then the latest.
- **Callers:**
  - `setAccountStatus`, the OPS ledger write (its body becomes ledger change + recompute);
  - every M10 enforcement mutation (impose, lift, appeal reversal);
  - the sweep and the demo-clock advance (expiry);
  - `GET /api/me`, which writes **only** when the derived status differs from the stored one (an actual expiry transition). A GET with no change writes nothing, so the accepted N62 "100 GETs leave the database unchanged" holds.
- **Overlapping restrictions:** each action is lifted or expires on its own row. The status is restricted while **any** action is active. An inherited migration action is cleared only by `ops_clear`, never by an M10 lift.
- **Reason codes:** the stored `reason_code` and `since` come from the winning action. The single exception is the inherited case, where the stored row already equals the request; it keeps the accepted upsert unchanged, as Batch 1 does.
- **Mixed time sources (review item I1), reconciled:**
  - Every M10 write takes its time as `effective = max(candidate, persisted high_water)` inside its transaction. The candidate is the route's demo `now()`, which is derived from the injected wall clock; for the direct store call `setAccountStatus` it is `demoNowMs(db)`.
  - Whenever a recomputation turns a restriction into `active` because an action expired, the high-water mark is persisted to that effective time in the same transaction. The SQL coherence clock, `max(wall + offset, high_water)`, can therefore never see as still active an action the store treated as expired.
  - No other path persists high-water, so the accepted clock tests are unaffected.

**3. The legacy OPS endpoint** `POST /api/ops/account-status`:
- After the asynchronous body read, the route re-resolves the session by id and re-checks `canOperate`. A replaced, logged-out or no-longer-operator session gets **403 `forbidden`** before any write (the router middleware's own answer).
- The response becomes `{ ok, personaId, status: <effective>, still_restricted }`:
  - `status` is the effective stored status after recomputation;
  - `still_restricted` is true only when `active` was requested and another active action keeps the account restricted.
  - In every accepted scenario the effective status equals the request, and no accepted test asserts the whole success body. The accepted contract is therefore unchanged for accepted inputs, and no accepted-test edit is needed.
- The inherited lack of generation binding stays a **classroom-only** limitation (L-M10-B1-1). New OPS enforcement controls use `operatorGeneration`.

**4. OD-M10-28 (published-order reporting) against the M03 case schema: INCOMPATIBLE → returned for a targeted decision (T0-B2-Q1).**
- `moderation_cases` requires a `screening_id` whose `order_screenings` row has outcome `hold_review` or `hold_prohibited` (trigger `case_severity_matches_screening`).
- `order_screenings` is `UNIQUE (order_id, order_revision)` and immutable. A published order's current revision already has its `pass` screening, so no case can be attached without a fabricated screening or a new revision.
- The case row has no reporter, no report reason and no report source.
- A takedown of a `published` order with a report basis has no recorded transition: `held` and `rejected` are reached only through screening and moderation.
- Option A therefore needs **new state**: an order-report table, and a report-based takedown record or transition. That is a fixture-v10 schema change, and it would also change the accepted 63-table count assertions (accepted-test edits).

**5. Recurring offers: lapse before the next offer; no duplicate outstanding instance; no consent inheritance.** Verified, with one product-visible narrowing that is returned for a decision (T0-B2-Q2).
- *Lapse first:*
  - `createFromProfile` lapses every expired live proposal of the same (profile, recipient), as `expired`, before it inserts the new one.
  - The plan's previous instance has that same pair, so an expired offer is lapsed in the same transaction **before** the instance row is written. The SQL outstanding-sibling guard (`ri_insert_guard`/`ri_update_guard`) then sees it as terminal.
  - `bk_freeze_proposal` explicitly permits the `expired` lapse of a proposal whose booking is confirmed.
- *No duplicate outstanding instances:* this is enforced three times: the plan `version` lock in `BEGIN IMMEDIATE`; the SQL sibling guard; and the accepted M05 index `one_live_direct_request` on (profile, recipient) over live profile proposals.
- *No consent inheritance:* each instance gets its own proposal, its own `createBooking` and its own M06 recipient consent, keyed by booking. Nothing is copied from the plan or from a sibling. This will be shown by test (AT-04).
- **The narrowing:**
  - The M05 index keeps an `agreed` proposal **live until its start time**, even when its booking is confirmed.
  - So while instance *n* is booked for a future slot, `createFromProfile` refuses instance *n+1* with `duplicate_proposal`.
  - OD-M10-6 says the next instance can be offered once the current one is "booked, skipped, refused, cancelled or expired". Under the accepted M05 rule, "booked" holds only **once the booked slot's start has passed**.
  - Changing this would mean altering the accepted M05 index and rule I7: a schema change to an accepted table, and an M05 rule change that §I.1 excludes.

**6. `account_notices` projections, booking-reader authority, list/count consistency, deduplication.** Compatible; no schema change.
- *One projection:* account notices join the **services** category through one projection function, used by both `listCategory('services')` and `centerSummary` (the N85 pattern). `markRead` handles the `an-` prefix through `account_notices.read_at`; `notice_reads` is untouched.
- *Booking-reader authority:* review kinds (`review_open`, `review_released`, `review_removed`, `review_restored`) are shown only while the viewer is a live reader of that booking under `bookingViewFor`. A revoked manager loses them from both the list and the count.
- *Hidden notices:* plan kinds are hidden when the plan's recipient is no longer one the viewer may act for. Restriction and appeal kinds carry category and time only.
- *Accepted outputs unchanged:* `mock_notifications`, `NOTIFICATION_TYPES` and the M07 `GET /api/me/notifications` are unchanged (T0-Q2 = B), and every accepted services result is unchanged, because accepted flows create no account notice.
- *Deduplication:* `dedup_key` is UNIQUE, and `an_insert_guard` refuses an existing key **before** the UNIQUE constraint, so `ON CONFLICT DO NOTHING` cannot be used. The store therefore checks for the key first, inside the same transaction; a duplicate event writes nothing.

**7. Incident attribution, emergency non-stacking, evidence, historical conflicts and appeal revalidation.** Compatible with the Batch 1 schema.
- *Attribution:* the store imposes an emergency `temporary_risk` only under all §Q.5 conditions: urgent and blocking; `safety_concern` or `conduct_concern`; a client-side reporter role; the subject is the booking's companion. `ea_insert_guard` independently refuses an emergency action whose subject is not that booking's companion. Every other incident creates an `incident_review` item only.
- *Non-stacking:*
  - `ea_insert_guard` refuses an emergency action while an unlifted, unexpired `temporary_risk` exists. The store then **links** instead: it raises the open item's priority (`er_update_guard` permits only increases) and opens an `incident_review` item for the new incident.
  - `one_emergency_action_per_booking` caps one emergency per booking.
  - The 30-day cooldown applies to `report_threshold` only.
- *Evidence:* `confirm_suspension` requires a substantiated item, enforced in SQL by `ea_insert_guard`'s evidence cases plus `er_update_guard`'s link check.
- *Historical moderator conflicts:* checked in the store before existence (`isPartyTo`, `contentInvolved`, review parties) and again in SQL. The SQL checks are `REVIEW_PARTY` in `rd_insert_guard` and `rr_update_guard`, decider independence in `ap_update_guard`, and `decided_by <> subject` throughout.
- *Appeal revalidation:* the eight §Q.6 checks run in the store in one transaction, using M09 `decide(... restore ...)` and the review `restore` decision, which SQL permits only after a reversed appeal decided by the same moderator. A failure records `reversed_restore_blocked` with the reason category.

### 0.4 Targeted owner decisions (STOP)

**T0-B2-Q1 — OD-M10-28 order reporting (incompatible with the M03 case schema).**
- **Option B (recommended):** record order reporting and takedown as **not delivered in M10**, placed explicitly in the controlled-deployment or M11 scope, with no requirement cancelled. N131–N134 are not delivered.
- **Option A′:** add a fixture-v10 order-report table plus a report-based takedown record. This is a schema change, with accepted-test count edits (63 → 64 managed tables) and new migration and coherence objects. It would need its own enumerated edits and approval.

**T0-B2-Q2 — Recurrence and the accepted M05 one-live-direct-request rule.**
- **Option A (recommended):** keep the accepted M05 index and rule unchanged. The next instance can be offered once the current instance's proposal is no longer live: its slot start has passed (the proposal then lapses `expired`, even with a confirmed booking), or it was refused, withdrawn, skipped, cancelled or expired.
  - Recorded as deviation D-M10-B2-1 from the OD-M10-6 wording "booked".
  - Effect: a weekly plan offers each next instance after the previous visit's start. There is no change to safety, consent or payment.
- **Option B:** relax the M05 index for plan instances. This changes an accepted M05 schema object and rule (not recommended).

Neither question needs an accepted-test edit or any other schema change. Under Option B for Q1 and Option A for Q2, Batch 2 proceeds entirely within the reconciled allowlist.

### 0.5 Evidence

- Typecheck passed and Vitest 2437/2437 (132 files) on `5fbbed6`, locally. The T0 commit changes documentation only.

### 0.6 Not authorized until the decisions

Batch 2 implementation; schema, fixture or accepted-test changes; Batch 3; rewards; visual integration; external integrations; deployment; a PR, a merge or any change to `main`. All inherited limitations, the Windows payment HTTP 500 (FC-B2-1), L-M9-5, L-M8-17 and L-B2-2 OPEN, and CR-012 remain binding.
