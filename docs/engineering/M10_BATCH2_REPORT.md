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

## 1. Batch 2 implementation (AUTH-M10-B2, AUTH-M10-B2-T0-RESOLUTION, 2026-12-05, Beijing time)

### 1.1 Decisions applied

- **T0-B2-Q1 = Option B.** Published-order reporting and report-based takedown (OD-M10-28) are deferred to the pre-deployment safety backlog. N131–N134 stay deferred: neither cancelled nor satisfied. The existing M03 screening and moderation are unchanged. Reassess before controlled classroom deployment; implementing it needs a separate authorization.
- **T0-B2-Q2 = Option A; D-M10-B2-1.** The accepted M05 one-live-direct-request rule and schema are preserved.
  - The next recurring offer becomes available only when the preceding proposal is no longer live under the existing M05 rules.
  - Instance states are derived from the **actual** proposal, booking and visit rows, never a stored status.
  - Expired live proposals are lapsed atomically inside the creation transaction (the accepted `createFromProfile`) before the new proposal is inserted. The plan link re-checks the plan version and the siblings' actual states in that same transaction; a refusal rolls back the whole creation.
  - A refused offer answers `409 offer_not_yet_available` with `reason` `previous_offer_live` (the plan's own instance) or `live_request_exists` (another live request for the same pair). Batch 3 must explain both reasons in the bilingual UI.
  - There is no premature lapse, no overlapping outstanding proposal, no automatic booking, no inherited consent and no automatic payment.
- **D-M10-B2-3 (owner-approved schema correction, 2026-12-05).** The accepted fixture-v10 `rv_insert_guard` failed with `row value misused` on **every** insert. A `CASE` returned an `IN` list, and no Batch 1 test inserted a review. Probing every trigger of all 66 database tables confirmed it was the only compile-level defect.
  - The correction replaces the `CASE` with two side-specific `NOT IN` tests, preserving the guard's meaning.
  - No accepted test changed, and the data checksums are unaffected.
  - Consequence: the closed-world check refuses a fixture-v10 database created before the correction. Only scratch and test databases are known; fixture-v10 was never released to the owner's Windows sandbox.
- **D-M10-B2-2.** A message report is never materialized as a `risk_signals` row. The accepted N88 invariant holds: an M08 mutation writes no non-M08 row.
  - Message-report signals are derived on the read side (`signalEvents`) from `message_reports` joined to `messages`, with the same qualification and 7-day deduplication.
  - Only a threshold effect writes (an enforcement action, review item and notice).
  - Derived qualification uses the reporter's **current** state and the relationship at the report time (L-M10-B2-2).

### 1.2 Delivered (reconciled allowlist only)

**New stores:**
- `src/store/enforcement.ts`: recomputation; signals and the report hook; the incident hook with emergency attribution and non-stacking; the reliability scan; the moderator queue, decisions and lifts; the own view.
- `src/store/repeat.ts`: favorites, rebook and recurring plans.
- `src/store/reviews.ts`: the window, mutual release, the privacy-screen hold, audiences, reports, moderation and the revalidated restore.
- `src/store/appeals.ts`: filing, independence and decisions with revalidated restoration.
- `src/store/account-notices.ts`: one projection for list, count and mark-read.

**New routes:**
- `favorites.ts`, `recurring.ts`, `reviews.ts`, `appeals.ts`;
- `mod-enforcement.ts`, `mod-reviews.ts`, `mod-appeals.ts`.

Every M10 read resolves the account through `liveIdentity`. Every write also requires `X-Expected-Generation` and `expected_viewer`.

**Modified files:**
- `app.ts`: mounts.
- `ops-m02.ts`: operator recheck after the body read; effective `status` and `still_restricted`.
- `proposals.ts`: the optional in-transaction `link`.
- `visits.ts`: the closure hook (review window) and the sweep and clock-advance hook (release, reliability, orphan plans, recompute).
- `messaging.ts` and `community.ts`: report hooks and the restore export.
- `db.ts`: ledger-backed `setAccountStatus` and `recomputeAccountStatus`.
- `notification-center.ts`: account notices merged into services with a stable merge, so the accepted order is unchanged when no account notice exists.
- `routes/me.ts`: read-time recompute and `GET /api/me/enforcement`.
- `schema.ts`: D-M10-B2-3 only.

`routes/companions.ts`, booking rules, settlement, payments and fixtures are unchanged.

### 1.3 Owner focus points (verified by tests)

- **Recomputation and precedence:** suspension > temporary_risk > ops_simulated.
  - Clearing OPS never lifts another restriction (HTTP: `still_restricted: true`).
  - Expiry restores access with one `restriction_expired` notice; repeated reads write nothing.
  - A raw restriction with no ledger entry is never turned into access (fail-closed).
- **No future-dated runtime restrictions:** `starts_at = created_at = t`, with `t` ≥ the high-water time.
- **Legacy OPS route:** a session that is no longer the operator writes nothing.
- **Account notices:** the list, `services_unread` and mark-read agree. Another account can neither see nor mark a notice.
- **Emergency attribution:**
  - Only a client-side reporter's urgent, blocking `safety_concern`/`conduct_concern` incident restricts that booking's companion. The reporter is never restricted.
  - Companion-filed, routine and other-category incidents go to human review only.
  - Non-stacking holds across bookings and under three parallel filers (one action).
- **Substantiated evidence:** an open incident, an unknown id or the subject's own complaint is refused (`422 evidence_required`). An incident attributed to the subject is accepted (review M2).
- **Historical conflicts:** reporters, booking parties, the deciding moderator and every moderator who decided the matter (review L1) are excluded from queue reads and decisions.
- **Appeal restoration safeguards:**
  - Superseded, version, eligibility, current screening (privacy included) and author-suspension checks run before any restore.
  - A blocked restore is recorded as `reversed_restore_blocked`.
  - An expired action is reversed record-only (`overturned`).
  - The window closes at imposition + 14 days.
- **D-M10-B2-1:** one live proposal under four parallel offer-next racers; atomic lapse; the two refusal reasons.

### 1.4 Evidence

- Typecheck and build passed.
- Vitest **2491/2491**: 2437 accepted plus 54 new, in 5 new files (`m10-b2-enforcement`, `m10-b2-reviews-appeals`, `m10-b2-repeat`, `m10-b2-http`, `m10-b2-race`) and 2 new support files (`tests/support/m10.ts`, `tests/support/m10-race-worker.ts`). No accepted test changed.
- Playwright **432/432** locally on `5879e47`. The later review fixes (`d0aab1d`) change server stores only; Linux CI reruns the full suite.
- Push CI `47484461420` on `d0aab1d` passed on attempt 1 (§1.7).

### 1.5 Independent AI review (one focused code and security review)

No Critical or High findings.

**M1 — fixed defensively (not reachable today).** A review restored on appeal could be published one-sidedly inside the window. Restoring a never-released review now requires that no dispute is open and that either the window has ended or the counterpart holds a sealed review; in the counterpart case both release together. Otherwise the restore is blocked as `not_eligible` (L-M10-B2-4). With the deterministic screen, a held review stays held under current screening, so its restoration is already blocked as `screening`; no test can reach this path today.

**M2 — fixed (store).** Incident evidence must be attributed to the subject and never be their own report. The SQL guard stays the looser backstop (L-M10-B2-5).

**L1 — fixed with a test.** Appeal independence now excludes every moderator who decided the matter.

**Recorded, not fixed:**
- **L2:** derived qualification uses the reporter's current state (L-M10-B2-2).
- **L3:** a companion leaving a plan withdraws, rather than declines, its open offer. The audit shows a system end with reason `recurring_plan_ended` (L-M10-B2-3).
- **L4:** per-request query cost of moderator reads and report filing; classroom scale only (L-M10-B2-6).
- **I1:** a reporter's restriction status is read as stored (fresh after recomputation).

### 1.6 Deviations and limitations for owner decision (ACC-M10-B2)

**Deviations:** D-M10-B2-1, D-M10-B2-2, D-M10-B2-3 (above).

**Limitations:**
- **L-M10-B2-1:** published-order reporting deferred (N131–N134; Q1 = B).
- **L-M10-B2-2:** derived message-signal qualification uses the reporter's current state.
- **L-M10-B2-3:** a companion leaving a plan withdraws (not declines) the open offer.
- **L-M10-B2-4:** a never-released review whose removal is reversed before release is due is not restored (`not_eligible`); double-blind takes precedence.
- **L-M10-B2-5:** the SQL evidence guard is looser than the store rule.
- **L-M10-B2-6:** classroom-scale query cost.

**Inherited, still binding:** L-M10-B1-1 and L-M10-3; the Windows payment HTTP 500 (FC-B2-1); L-M9-5, L-M8-17 and L-B2-2 OPEN; CR-012.

### 1.7 CI

- Push CI `47484461420` on tested code `d0aab1d` (`d0aab1d` = the code head): **passed on attempt 1**: Linux (typecheck, build, Vitest 2491, Playwright 432) and Windows unit (Vitest 2491); Windows smoke skipped on push.

### 1.8 Not authorized

ACC-M10-B2 is a separate owner decision. Also not authorized: Batch 3, rewards, redesign, external integrations, deployment; a PR, a merge or any change to `main`; any access to the owner's Windows installations, databases or backups.

## 2. Follow-up (ACC-M10-B2-CONDITIONAL, AUTH-M10-B2-FOLLOWUP, 2026-12-05, Beijing time)

### 2.1 Conditional acceptance recorded
- Supervisor verified: tested code `d0aab1d` (`d0aab1df5bbc4fd90e704faadd5b193cd1324a73`), documentation head `20cb72d` (`20cb72dbe45c849d7d48913ec8e1394c717aa157`), `main` `5c97471` unchanged, CI `47484461420` and `47486194314` passed on attempt 1, Vitest 2491, Playwright 432.
- Accepted: the engineering evidence, D-M10-B2-1, D-M10-B2-3, and L-M10-B2-1, 3, 4, 5 and 6 within classroom scope. **D-M10-B2-2 and L-M10-B2-2 remain conditional.**
- **Recorded exception:** the final local Playwright run for Batch 2 (432/432) ran on `5879e47`, before the review fixes in `d0aab1d`. The full browser verification of the final code came from CI `47484461420`. The owner accepted this as a specific exception; it does not change the sequential gate procedure. The follow-up below ran its full local Playwright suite on its own final code.

### 2.2 Item 1: suspension evidence (store correction, `src/store/enforcement.ts`)
- **Review evidence:** a `held` review (a pending screening hold) no longer qualifies. Only a review whose status is `removed` qualifies, and the latest decision on it must be a human `reject_held` or `remove` with a reason.
- **Content evidence:** a cited M09 removal must still be the effective decision on its target. A later decision (for example a restore after an appeal) disqualifies it.
- **Evidence conflicts:** the deciding moderator is also checked against the historical involvement in the cited record, by that record's own domain rule. A conflict refuses with `conflict_of_interest`.
  - Incident: the booking parties and the reporter.
  - Content: `contentInvolved` of the target (author, reporters, commenters, media subjects and grantors).
  - Message report: the thread involvement (`involvedIn`).
  - Review: `reviewInvolved` (author, booking parties, bound manager, review reporters).
  - The moderator who made the cited decision is not treated as conflicted: citing one's own removal is escalation, not party involvement.
- New exports, additive only: `contentEvidenceInvolved` (community.ts), `messageReportInvolved` (messaging.ts), `reviewEvidenceInvolved` (reviews.ts). The SQL guard is unchanged (no schema change; L-M10-B2-5).

### 2.3 Item 2: historical qualification of derived message-report signals
- **Booking:** a shared booking now counts only if it was created after the relationship lower bound **and no later than the report**. A booking made after the report no longer qualifies it retroactively. Clustering links stay any-time, because merging more reporters into one cluster is the conservative direction.
- **Conversation:** the `threads` row keeps only its latest decision, so the only historical fact on record is: the conversation is accepted now and that acceptance was decided no later than the report. A conversation accepted (or re-accepted) after the report, or no longer accepted, does not qualify. No relationship is assumed without such a record.
- **Still current-state (unchanged, still L-M10-B2-2):** the reporter's own verification and restriction state. No historical record of these is consulted.

### 2.4 Tests and gates
- New `tests/integration/m10-b2-followup.test.ts` (4 tests):
  - a held review is refused as evidence, and its later human removal is accepted;
  - a moderator who commented on the post cannot cite its removal; another moderator can;
  - a conversation accepted, or a booking made, after the report does not qualify it;
  - positive control: a report filed during an accepted conversation qualifies and counts.
- Three of the four fail on `d0aab1d`; the positive control passes on both. The booking assertion was also checked on its own, by removing only the upper bound: it then fails.
- No accepted test, schema or fixture change.
- Local gates on tested code `7eb2023`: typecheck and build passed; Vitest **2495/2495** (2491 + 4); Playwright **432/432** (full suite, both projects) on the same code.
- Environment note: the first local Playwright attempt could not start a browser. The container's pre-installed headless shell was build 1243, while the project's Playwright 1.65.1 expects build 1255, so all 432 tests failed at browser launch, before running any test code. Only in the session container, the expected path was linked to the installed shell; no repository, configuration or test change. The rerun passed 432/432.

### 2.5 Batch 3 API contract preflight (item 3): findings, no code
Already reachable:
- Restrictions: `GET /api/me/enforcement` gives action ids, `appealable`, the deadline and any appeal; `POST /api/appeals` with kind `enforcement`.
- Moderator lifts: the item view carries `action.id`, used by `POST /api/mod/enforcement/:id/lift`.
- Notices to the restricted account: `restriction_*` notices lead to `enforcement`, `appeal_*` notices to `GET /api/appeals/:id`, review notices to `GET /api/bookings/:id/review`.
- Plan owners: plan notices lead to `GET /api/recurring-plans/:id`.
- Public reputation: items carry no id, author, booking or exact time (month only). This stays unchanged.

Gaps (proposed for AUTH-M10-B3; no client-side identifiers, nothing private exposed):

| # | Gap | Proposed contract | Proposed allowlist |
|---|---|---|---|
| G1 | The companion cannot get the id of the released client review about them, which `POST /api/reviews/:id/report` needs. | Add `counterpart.review.id` in `GET /api/bookings/:id/review`, **only** for the subject companion of a released client→companion review. | `src/store/reviews.ts` (`reviewViewFor`) |
| G2 | A review author cannot get the removal decision id needed to appeal (`review_decision`). | Add `own.removal: { decision_id, reason_code, appeal_deadline, appealable, appeal }` when the author's own review is removed. | `src/store/reviews.ts` (`reviewViewFor`) |
| G3 | An M09 author cannot get the `content_decision` id of a removed post or comment. | New owner-only `GET /api/appeals/eligible`: the caller's own appealable removal decisions (M09 post or comment, M10 review), each with decision id, target kind, reason code, decided time, deadline and appeal state. No other person's data. Alternatively, add `removal.decision_id` to `ownPost`, but that leaves comments uncovered. | `src/store/appeals.ts`, `src/server/routes/appeals.ts` |
| G4 | A moderator sees only the item's own incident id. There is no conflict-checked way to find the other evidence ids about the subject: content decision ids are exposed nowhere. | Add `evidence_candidates: [{ kind, id, category, at }]` to the moderator item view. It lists only records that pass `evidenceOk` and whose involvement excludes the viewing moderator; category terms only (no text, no reporter). Content candidates also carry the target kind and id, for the conflict-checked M09 moderator view. | `src/store/enforcement.ts` (`itemView`, `modEnforcementItem`) |
| G5 | The companion's `recurring_offer` notice leads to `recurring_plan`, whose `GET` is owner-only and answers 404 to the companion. No companion projection links the offered proposal to the plan reference that `leave` needs. | For the companion, project `recurring_offer` as `{ route: 'recurring_offer', proposal_id, plan_ref }`. `proposal_id` is taken from the stored instance named by the notice's dedup key (`recurring_offer:<instance>`), and the notice is shown only while the viewer is that proposal's companion. Plan data stays undisclosed. | `src/store/account-notices.ts` |
| G6 | Review complaints: reachable for the subject companion only after G1. No other gap. | None beyond G1. | — |

The Batch 3 client files (`src/client/**` for the review, appeal, enforcement, recurring and notification screens) are a separate Batch 3 allowlist, not proposed here.

### 2.6 CI
- Push CI `47491667892` on `63e746d` (code identical to `7eb2023`; documentation only on top) **passed on attempt 1**: Linux (typecheck, build, Vitest 2495, Playwright 432) and Windows unit; Windows smoke skipped on push.
