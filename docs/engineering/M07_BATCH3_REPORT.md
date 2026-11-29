# M07 Batch 3 Report — moderator queue, dispute resolution and incident management (AUTH-M07-B3)

**Status (2026-11-29, Beijing time): FORMALLY ACCEPTED (ACC-M07-B3; conditional owner acceptance, §13). M07 AS A WHOLE NOT ACCEPTED.** Tested code `0487af33058d8f62e842e473d9411032e8c43c20` (push CI `46241191837` and manual dispatch `46241999281` passed, attempt 1); documentation close-out `8496d4c888187f1f3947b8c9111c305a7494b3c5` (docs CI `46243247027` passed). Historical status at presentation: implemented and verified; presented for owner decision; not accepted. Batch 4, a PR, a merge, `main`, deployment, M08+ and any access to the original Windows M02 installation, database or backups stay **not authorized**.

**INDEPENDENT HUMAN REVIEW NOT PERFORMED — OPTIONAL FOR M07 CLASSROOM PROTOTYPE UNDER CR-009 — REQUIRED BEFORE REAL PUBLIC LAUNCH.**

- **Scope:** a fictional, isolated, local-only classroom prototype.
- **Authoritative design:** `docs/engineering/M07_PLAN.md` (`5474b9f`), the accepted Batch 1 and Batch 2 implementations, and AUTH-M07-B3 (`docs/master/09_DECISION_LOG.md`).
- **Baseline:** `e5b874012636563e577a14b0c2f3bd12435432fc` (ACC-M07-B2 recorded; acceptance push CI `46236068336` passed); accepted application/configuration checkpoint `f6f1fd0`; `main` = `0d49d62` (unchanged). Baseline tests: 1881 Vitest in 86 files, 266 Playwright, Windows smoke 24/24.

## 0. Initial implementation checkpoint (T0 source inspection)

Recorded before any application-code change. The implementation below fits the approved requirements and the AUTH-M07-B3 allowlist; no design contradiction, new product decision, security-policy decision or unauthorized change was found. One existing precedent is **applied** (not invented) and is flagged for the owner in §0.2.

### 0.1 Findings

- **Moderator authority.** `canModerate(actor, grants)` (`src/domain/order-rules.ts`): a stored `moderator` role grant on an active, verified account (`capabilitiesOf(actor).requester`). Grants are fixture-seeded only (`role_grants.origin = 'fixture_seed'`); the fixture's only moderator is `p-moderator`, who is a party to no fixture booking. The acting account comes only from the server session (`actingAccount`). The operator flag is never consulted by `/api/mod` (M03).
- **M03 route conventions** (`src/server/routes/mod.ts`, unchanged): 401 `no_persona`, 403 `not_moderator` before any lookup; explicit allowlisted projections; untranslated codes for the bilingual UI; `conflict_of_interest` (403) when a moderator would decide their own order.
- **Settlement integration.** `closeVisitInTx` inserts the one `visit_settlements` row (the accepted `vst_cascade` writes the money row and the terminal visit in the same statement), then calls the private `systemCloseOrderForVisitInTx` (its sole caller), then notices and audit. The domain `transition()` already maps `disputed`/`needs_review` × `moderator_payout`/`moderator_release` to the matching close (Batch 1).
- **SQL guards (unchanged).** `vst_insert_guard` (moderator_payout: visit `disputed`/`needs_review` and no blocking `open` incident; moderator_release: visit `disputed`/`needs_review`); `mpo_insert_guard` (payee is the companion, amount equals the charge); `dp_update_guard` (`open → resolved` only, identity unchanged, and only when a `moderator_payout`/`moderator_release` settlement with the matching outcome already exists); `inc_update_guard` (identity immutable, `updated_at` non-decreasing, `open → triaged|closed`, `triaged → closed`).
- **Replay.** D-2's `CLOSING_ACTION_BASES` deliberately excludes moderator bases. Moderator replay therefore needs its own additive helper; participant replay is untouched.
- **Notifications.** `dispute_resolved`, `visit_settled` and `visit_released` already exist in `NOTIFICATION_TYPES`; recipients follow the accepted `notifyInTx` rules (the moderator is never a party).
- **Urgent demo warning.** No existing API string; following the M03 convention, the API returns a code (`demo_notice: 'demo_no_emergency_contacted'`) on urgent incident items, and Batch 4 renders 「演示：未联系任何紧急服务或联系人」 / "Demo: no emergency service or contact was notified" (M07_PLAN §B).

### 0.2 Decisions applied (within the approved design)

1. **N35 refusal.** Every new moderator visit/incident route answers **404 `not_found`** to any caller without current moderator authority (no acting persona, an operator-only session, a participant, a restricted or ungranted account), evaluated **before** the body, the identifier or any record is examined, so no record existence leaks. The M03 `/api/mod/cases*` routes keep 401/403 unchanged.
2. **Conflict of interest (applied M03 precedent, flagged for the owner).** A moderator who is a party to the booking (requester, companion, recipient's own account, bound manager) or the incident's reporter gets **403 `conflict_of_interest`** for V8p/V8r/V15 on it, as M03 does for a moderator's own order. Queue items for such bookings carry `conflict_of_interest: true` and no allowed actions. The fixture has no such case; tests create one by direct SQL.
3. **Dispute resolution ordering.** `closeVisitInTx` gains one optional, internal `afterSettlement` hook, run after the settlement insert (cascade done) and before the system order close; it marks an open dispute `resolved` with the settlement outcome (`dp_update_guard` requires the settlement first). `needs_review` without a dispute gets no dispute row. Incident statuses are never changed by a settlement.
4. **Notices.** A moderator resolution notifies the eligible parties with `dispute_resolved` (only when a dispute was resolved), then the accepted `visit_settled` / `visit_released`.
5. **Audit.** The accepted `visit_closed` audit row, plus one `moderator_resolution` row `{booking_id, outcome, basis, dispute, companion_restricted}`; `companion_restricted = 1` only for a payout to a restricted companion (OD-M7-28). V15 writes `incident_triaged` / `incident_closed` `{incident_id, booking_id, from, to}`. Ids and enums only.
6. **Incident lifecycle contract.** Application lifecycle `open → triaged → closed` only (the SQL guard's wider `open → closed` is not used). Triage requires `open`; close requires `triaged`; anything else (including a repeat, reverse or direct open→closed) is **409 `invalid_transition`** with no write. Body: exactly `{}`. Effective time floors include the incident's `updated_at` (never earlier). No money, no visit change.
7. **Moderator replay.** 200 read-only replay only for: current moderator authority, the same server-derived moderator as the settlement's `decided_by`, the same basis (outcome), the matching terminal `close_reason`, and `expectedVersion` exactly the predecessor version. Anything else on a settled visit: 409 `visit_settled`.

### 0.3 Frozen HTTP contracts (`/api/mod`, new module `src/server/routes/mod-visits.ts`)

| Method and path | Body (exact keys) | Success | Refusals |
|---|---|---|---|
| `GET /api/mod/queue` | — | `{ incidents: IncidentItem[], visits: VisitItem[] }` | 404 non-moderator |
| `POST /api/mod/visits/:bookingId/resolve` | `{ expectedVersion, outcome: 'payout' \| 'release' }` | `VisitItem` (re-read) | 404 non-moderator / unknown or malformed id; 400 `invalid_field`; 403 `conflict_of_interest`; 409 `stale_version`, `visit_settled`, `visit_closed`, `invalid_transition`, `incident_open` |
| `POST /api/mod/incidents/:incidentId/triage` | `{}` | `IncidentItem` (re-read) | 404 non-moderator / unknown or malformed id; 400 `invalid_field`; 403 `conflict_of_interest`; 409 `invalid_transition` |
| `POST /api/mod/incidents/:incidentId/close` | `{}` | `IncidentItem` (re-read) | as triage |

- **VisitItem** (allowlist): `booking_id`, `effective_status`, `visit_state`, `visit_version`, `review_reason`, `dispute` (`{reason_code, status, resolution}` or null), `blocking_incidents` (`{open, triaged}` counts), `settlement` (`none|payout|release`), `money` (`held|released|paid_out|none`), `allowed_actions` (`payout`, `release`), `payout_blocked_by` (`incident_open` or null), `conflict_of_interest`.
- **IncidentItem** (allowlist): `incident_id`, `booking_id`, `category`, `severity`, `status`, `blocking`, `post_settlement`, `reporter_role`, `created_at`, `updated_at`, `effective_status`, `settlement`, `allowed_actions` (`triage` | `close`), `demo_notice` (urgent only), `conflict_of_interest`.
- **Queue content and order.** Incidents with status `open` or `triaged`: urgent first, then `open` before `triaged`, then `created_at`, then id. Visits in `disputed` or `needs_review` on a confirmed booking: those with an open/triaged urgent incident first, then visit `updated_at`, then booking id. Never D3, addresses, names, account ids, contact data, consent text, verification data, manager authorization data, free text or audit payloads. GET writes nothing (demo_clock included).

### 0.4 Proposed changed-file register

- `src/domain/visits.ts` (additive: moderator outcomes, moderator replay, incident lifecycle, queue ordering and action hints).
- `src/store/visits.ts` (moderator operations, queue reads, the `afterSettlement` hook in `closeVisitInTx`).
- `src/server/routes/mod-visits.ts` (new) and `src/server/app.ts` (mount only).
- `src/server/routes/orders.ts` only if a new STATUS code is needed (none planned).
- Tests: `tests/unit/visits-b3.test.ts`, `tests/integration/m07-moderator.test.ts`, `tests/integration/m07-moderator-privacy.test.ts`, `tests/integration/m07-moderator-concurrency.test.ts`, `tests/support/mod-visit-race-worker.ts`.
- Docs: the five governance files and this report.

### 0.5 Test traceability plan

| ID | Planned evidence |
|---|---|
| N35 | OPS-only session, participants, restricted/ungranted accounts and no persona → 404 on every moderator route; no `/api/ops` resolution route |
| N36 | Only `payout`/`release`; amounts, payees, extra fields, other outcomes → 400 |
| N37 | Queue: urgent incidents before routine, deterministic within groups |
| N38 | Post-settlement incident filing, triage and close leave settlements, payouts and ledger unchanged |
| N39 | OPS incident filing for an accountless recipient succeeds; for a recipient with an account → 404 (Batch 2 path, moderator-visible evidence) |
| N40 | Moderator meeting detail → 404; no D3 or private field in any moderator response; no notice to the moderator |
| N56 | Domain-level moderator payout with an untriaged blocking incident → 409 `incident_open`; triage then payout succeeds; release always allowed |
| N99 (not moved) | Moderator-path release of a restricted companion's blocked visit (complements the B2 evidence) |

N78–N87 remain unassigned.

## 1. Commits and parent chain
Linear chain on `claude/upbeat-allen-6d3vq4` from `e5b8740` (oldest first):

| # | Commit | Checkpoint | Content |
|---|---|---|---|
| 1 | `77adbb5` | T0 | AUTH-M07-B3 and CI-EVID-ACC-M07-B2 records; status lines; this report with the T0 checkpoint (§0) |
| 2 | `dcefd6c` | T1 | Domain rules and store operations (V8p/V8r, V15, queue projections); `visits-b3` and `m07-moderator` tests |
| 3 | `12f1259` | T2 | `/api/mod` routes (`mod-visits.ts`), mount; `m07-moderator-privacy` tests; booked-proposal check |
| 4 | `864b3a6` | T3 | Moderator race worker and `m07-moderator-concurrency` tests |
| 5 | `0487af3` | T3 | Review dispositions (one queue-hint line; three test strengthenings) — **tested code** |

No intermediate push was made; `77adbb5…0487af3` were pushed once (§10). The docs-only close-out commit follows. Total `e5b8740..0487af3`: 15 files, +1,697 / −1.

## 2. Changed-file register
| File | +/− | Purpose |
|---|---|---|
| `src/domain/visits.ts` | +61 | Additive: `MODERATOR_OUTCOMES`, `MODERATOR_ACTION_OF`, `isModeratorReplay`, `moderatorVisitActions`, `INCIDENT_ACTIONS`, `incidentTransition`, `incidentActions`, `URGENT_DEMO_NOTICE`, `compareIncidentItems`, `compareReviewVisits` |
| `src/store/visits.ts` | +230 / −1 | `closeVisitInTx` optional `CloseOpts` (`afterSettlement`, `extraNotices`; the one changed line is its signature); `moderatorResolveVisit`, `moderatorIncidentAction`, `moderatorQueue`, `moderatorVisitItem`, `moderatorIncidentItem` |
| `src/server/routes/mod-visits.ts` (new) | +58 | `GET /api/mod/queue`, `POST /api/mod/visits/:id/resolve`, `POST /api/mod/incidents/:id/triage`, `…/close` |
| `src/server/app.ts` | +2 | Import and mount only |
| `tests/unit/visits-b3.test.ts` (new) | +113 | 7 domain tests |
| `tests/integration/m07-moderator.test.ts` (new) | +466 | 21 store-level tests |
| `tests/integration/m07-moderator-privacy.test.ts` (new) | +321 | 11 HTTP tests |
| `tests/integration/m07-moderator-concurrency.test.ts` (new) | +245 | 9 race tests |
| `tests/support/mod-visit-race-worker.ts` (new) | +45 | Bounded moderator race worker |
| Docs | — | `CLAUDE.md`, `START_HERE.md`, `docs/master/08_ROADMAP_OPEN_ITEMS.md`, `docs/master/09_DECISION_LOG.md`, `docs/engineering/02_MILESTONES_ACCEPTANCE_v1.md`, this report |

**Not changed** (verified with `git diff --name-only e5b8740`): `src/server/routes/mod.ts` (M03 logic), `src/server/routes/orders.ts` (no new STATUS code was needed), `tests/support/visits-http.ts`, every accepted test file and worker, schema, fixture, migrations, `package*.json`, `vitest.config.ts`, `playwright.config.ts`, `.github/`, client/UI.

## 3. Route and projection contracts (final)
The frozen contracts of §0.3 are implemented as written, with one clarification from the code review: for `resolve`, a closed visit always has a settlement, so it answers **409 `visit_settled`**; the listed `visit_closed` code is therefore unreachable on this route (no behaviour change).

**Refusal precedence, `resolve`:** 404 (no moderator authority) → 404 (unknown/malformed booking) → 403 `conflict_of_interest` → 400 `invalid_field` → 200 exact replay → 409 `invalid_transition` (booking not confirmed) → 409 `visit_settled` → 409 `stale_version` (older or future) → 409 `invalid_transition` (not `disputed`/`needs_review`) → 409 `incident_open` (payout only, open blocking incident).

**Refusal precedence, `triage`/`close`:** 404 (no authority) → 404 (malformed or unknown id) → 403 `conflict_of_interest` (booking party or the incident's reporter) → 400 `invalid_field` (body not exactly `{}`) → 409 `invalid_transition`.

**Middleware** (unchanged, app-wide): a wrong content type (415), a cross-origin request (403) or an oversized body (413) is answered before the 404; these answers never depend on an id or a record. Routes read the JSON body before the store's authority check; the security review confirmed byte-identical 404s for every body (not observable). **Authorization still precedes every record lookup:** HTTP body parsing and the app-wide middleware may run earlier, but each store entry point checks moderator authority first, before it reads any booking, visit, incident or dispute row, and before it validates the body or the identifier.

**Urgent demo notice:** `demo_notice: 'demo_no_emergency_contacted'` on urgent incident items (null otherwise). Batch 4 renders 「演示：未联系任何紧急服务或联系人」 / "Demo: no emergency service or contact was notified".

## 4. Authorization and privacy evidence
- **Authority** comes only from `canModerate` on the server-derived acting account; it is re-read as the first step of every mutation transaction and of every queue/item read. The operator flag is never consulted. In this demo, persona switching is an operator facility; an operator session acting as `p-moderator` has exactly that account's authority, and loses it when the grant is removed (test).
- **N35:** no session, operator-only, operator recipient context, requester, companion, ungranted verified account, restricted moderator and removed grant → identical 404 on every route, for known, unknown and malformed ids and any body, with no write (`m07-moderator-privacy`, `m07-moderator`). No resolution or triage route exists under `/api/ops` (404). The M03 `/api/mod/cases` routes still answer 401 `no_persona` / 403 `not_moderator` / 200.
- **Conflict of interest (applied M03 precedent):** booking parties (requester, companion, recipient's own account, bound manager, including a revoked bound manager) and, for V15, the incident's reporter → 403. Its scope is an owner policy item (§11, L-B3-1).
- **Privacy:** exact key allowlists for both item types; the queue JSON contains no CJK text (names, addresses, D3), no persona, authorization or place ids, no contact, consent, verification, description or free text (pattern test). The moderator gets 404 for `/api/bookings/:id` and `/meeting-detail` before, during and after review (N40). Notices go only to the eligible parties, never to the moderator, an accountless recipient or a revoked manager; rows hold only id, account, booking, type and time.
- **GET read-only:** every queue read is wrapped in an independent-connection snapshot plus audit check (`noWrite`), `demo_clock` included; the security review repeated this at three clock positions.

## 5. Transaction and settlement ordering
`moderatorResolveVisit` is one `transactionStrict` (BEGIN IMMEDIATE), never nested:

1. re-read moderator authority, booking, visit, binding, settlement, dispute and blocking incidents (`loadVisitCtx`); 2. ONE effective time (G1-D); 3. strict body, exact replay, settled, version, transition, blocking rule; 4. `INSERT visit_settlements` — the accepted `vst_cascade` writes the payout (to the booking companion, the booking amount) or the release (to the requester) and the terminal visit in the same statement; 5. `afterSettlement`: an **open** dispute → `resolved` with the matching resolution (`dp_update_guard` requires the settlement first); 6. the private `systemCloseOrderForVisitInTx` (still called only by `closeVisitInTx`; N69 passes); 7. notices: `dispute_resolved` (if resolved), then `visit_settled`/`visit_released`; 8. audit `visit_closed` and `moderator_resolution {booking_id, outcome, basis, dispute, companion_restricted}`; 9. high-water.

Evidence: a temporary trigger aborts the order close if the dispute is not yet resolved (passes; a mutation that swaps steps 5 and 6 fails); injected failures at the notices, audit and triage-audit steps roll back everything (database snapshot unchanged); `needs_review` without a dispute never gets a dispute row; incident statuses are untouched by a settlement; the booked proposal stays frozen; the order-origin order is system-closed.

## 6. Replay and concurrency results
- **Exact replay** (`isModeratorReplay`): current authority + the same moderator as `decided_by` + the same basis + the matching close reason + exactly the predecessor version → 200 read-only (no settlement, money, dispute, notice, audit or high-water write). A different moderator, the other outcome, the current, an older or a future version, and a participant confirmation → 409 (`visit_settled` / participant code). A restricted moderator's replay → 404.
- **Races** (`m07-moderator-concurrency`, 9 tests; controlled ordering in both orders plus genuine worker concurrency; barrier released only when every worker is ready; worker errors/exits propagate; 20 s completion deadline; cleanup on every path; explicit budgets 60 s, and 120 s for the three-repetition race):
  - M1 two simultaneous payouts: same moderator → one commit + one 200 replay; two moderators → one payout, the other 409 `visit_settled`;
  - M2 payout vs release → exactly one disposition, never both;
  - M3 payout vs blocking-incident filing (×3): incident first → 409 `incident_open`, nothing settled, incident blocking; payout first → incident post-settlement and inert;
  - M4 payout vs triage: triage always commits; payout either follows (settled once) or precedes (409 `incident_open`).
  - **After every race:** at most one settlement, never payout and release together, and a coherent database.
  - **Branches that end with a settlement** (M1, M2, and the settled branches of M3 and M4) additionally assert: exactly one money row matching the outcome; the visit `closed/moderator_<outcome>` at version 6; the dispute `resolved` with the matching resolution and moderator; exactly two `dispute_resolved` notices and two outcome notices (and none of the other outcome); exactly one `moderator_resolution` audit.
  - **Branches that end without a settlement** (M3 incident first; M4 payout first) assert instead: 409 `incident_open`; no settlement, payout or release; the dispute still `open`; no `moderator_resolution` audit; in M3 the incident stays blocking and not post-settlement; in M4 the triage commits (`triaged`, one `incident_triaged` audit).
  - The file passed three consecutive local runs.
- The accepted Batch 2 harness and workers are not modified.

## 7. Negative-test traceability
| ID | Evidence (file › test) |
|---|---|
| N35 | `m07-moderator-privacy` › "every moderator route … answers 404", "no resolution or triage route under /api/ops … M03 unchanged", "the operator flag adds nothing"; `m07-moderator` › "moderator authority (N35 at the store)" |
| N36 | `m07-moderator` › "only {expectedVersion, outcome ∈ payout\|release} …" (19 malformed bodies); `m07-moderator-privacy` › "resolve returns exactly the moderator visit item …"; `visits-b3` › "binary moderator outcomes" |
| N37 | `m07-moderator-privacy` › "urgent incidents first …"; `visits-b3` › "queue ordering"; `m07-moderator` › "queue ordering of review visits end to end" |
| N38 | `m07-moderator` › "N38: post-settlement incidents can be filed, triaged and closed …"; `m07-moderator-privacy` › "closed incidents and settled visits leave the queue …" |
| N39 | `m07-moderator-privacy` › "N39: OPS files an incident for an accountless recipient … for a recipient with an account → 404" |
| N40 | `m07-moderator-privacy` › "N40: the moderator never receives D3 …" |
| N56 (domain; B1 SQL evidence unchanged) | `m07-moderator` › "an open blocking routine/urgent incident → payout 409 incident_open …; release allowed; after triage the payout succeeds" |
| N99 (not moved) | `m07-moderator` › "N99 (moderator path): … the moderator RELEASE still succeeds" |

N78–N87 remain unassigned. **Additional mandatory coverage:** both review states × both outcomes; dispute resolved with the matching outcome; needs-review without a dispute; restricted-companion payout with the audit flag; open routine and urgent blocking incidents; a triaged blocking incident permits payout; a non-blocking incident is not a hold; incident forward and forbidden transitions; post-settlement triage/close; replay vs actor, outcome and version; revoked/restricted moderator authority; OPS and participant spoofing; queue allowlists and D3 denial; GET snapshots; rollback; order closure and booked-proposal preservation; notice recipients and content; no outbound network (static and runtime).

## 8. Incident lifecycle evidence
- Application lifecycle `open → triaged → closed` only (`incidentTransition`); repeats, reverse, reopen and direct `open → closed` → 409 `invalid_transition`, no write (store and HTTP tests; unit table over every status × action).
- Only `status` and `updated_at` change; every other column is byte-identical (store test); the SQL guard `inc_update_guard` additionally refuses identity edits and backwards timestamps (security direct-SQL probes).
- The effective time is floored at the incident's own timestamps: an incident stamped after every other floor, triaged with a backwards request clock, keeps `updated_at = created_at`.
- No money, visit or dispute change; post-settlement triage/close leaves settlements, payouts and the ledger identical (N38). A triaged blocking incident still blocks V6 and auto-settle; once closed it no longer blocks (§C.10).
- Audit `incident_triaged` / `incident_closed` `{incident_id, booking_id, from, to}`; no notice (no approved notice type for triage).

## 9. Review findings and dispositions
Both reviewers were **AI agents launched by this session** (CR-009 independence caveat). **No independent human review was performed.**

**Fresh code review** (no Critical/High/Medium; full suite 1928/1928 in its copy):

| # | Severity | Finding | Disposition |
|---|---|---|---|
| 1 | Low | Conflict-of-interest scope covers booking parties only (not, e.g., another current manager of the same recipient); the reporter check applies to V15 only | **Documented** as owner policy item L-B3-1; not widened silently (in practice every non-OPS reporter role is already a booking party) |
| 2 | Low | The timestamp-floor test passed without the incident floor | **Fixed** (`0487af3`): incident stamped after every other floor |
| 3 | Low/Info | `visit_closed` listed for `resolve` is unreachable | **Documented** (§3) |
| 4 | Info | "Dispute resolved before the order close" not observed by a test | **Fixed**: temporary-trigger evidence, mutation-checked |
| 5 | Info | `payout_blocked_by` shown to a conflicted moderator | **Fixed**: null when in conflict |
| 6 | Info | Review-visit ordering only unit-tested | **Fixed**: end-to-end test |
| 7 | Info | New worker races add Windows CI exposure under L-B2-2 | **Documented** (§11) |

**Adversarial security review** (no Critical/High/Medium; about 1,020 executable HTTP and direct-SQL probe checks, all blocked as expected: ~650 authorization/N35, ~6 conflict, ~60 financial/HTTP, ~22 direct-SQL guard, ~6 rollback, ~45 incident lifecycle, ~120 privacy and read-only):

| # | Severity | Finding | Disposition |
|---|---|---|---|
| 1 | Info | The route parses the JSON body before the store's authority check | **Documented**: responses byte-identical for every body; no write; the store remains the single authority layer |
| 2 | Info | App-wide middleware refusals (415/403/413) precede the 404 | **No change**: independent of ids and records |
| 3 | Low (uncertain) | Conflict-of-interest scope (as code review 1) | **Documented** (L-B3-1) |
| 4 | Info | The queue is platform-wide for any moderator | **By design** (§0.3); no private fields |

## 10. Local and CI evidence

**Local final gate at `0487af3`** (Linux container, Node 24, Vitest 5.1.0): typecheck PASS; **Vitest 1929/1929 in 90 files** (the 1881 accepted tests plus 48 new: `visits-b3` 7, `m07-moderator` 21, `m07-moderator-privacy` 11, `m07-moderator-concurrency` 9); **Playwright 266/266** (7.2 min); build PASS; `npm audit` 0 vulnerabilities; `git diff --check` clean. Every T0–T3 checkpoint passed typecheck, the full Vitest suite and `git diff --check` before its commit. The concurrency file passed three consecutive runs.

**Inventory:** `vitest list` at `e5b8740` vs `0487af3` (multiset of file × test name): **0 accepted tests missing**; all additions are in the four new files. **Changed files:** all inside the AUTH-M07-B3 allowlist (§2).

| Run | Event | Commit | Result |
|---|---|---|---|
| **`46241191837`** | push (the only Batch 3 code push) | **`0487af3`** | **All required jobs passed, attempt 1.** Linux: Vitest, build, audit, full Playwright. Windows unit (`--testTimeout=30000`): 1929/1929 in 90 files, **497.87 s**. Windows smoke skipped on push (by workflow design) |
| **`46241999281`** | manual dispatch on the exact SHA | **`0487af3`** | **All three jobs passed, attempt 1.** Linux (Vitest, full Playwright, audit); Windows unit 1929/1929, **372.98 s**; Windows browser smoke **24/24** in 55.9 s |

| **`46243247027`** | push (docs-only close-out) | **`8496d4c`** | **Passed, attempt 1** (Linux incl. Playwright; Windows unit; Windows smoke skipped on push) |

No retry, timeout change, runner change or workflow change. Runner (both): `windows-latest`, image windows-2025-vs2026 20261123.321.1, runner 2.338.2, Node 24.22.3.

**Windows tests over 5 s (push run, 7):** `bookings-http-concurrency` DIFFERENT keys 18,112 ms, SAME key 17,159 ms and 201/409 7,288 ms (explicit 180/180/120 s); **`migration-v4` "an existing order with an added fixture id aborts the upgrade" 11,737 ms (accepted test, default budget — passed only under the 30 s Windows default; an L-B2-2/B1-L11-type outlier)**; `m07-b2-concurrency` N58 ×6 7,408 ms (explicit 120 s) and PARTIAL readiness 5,351 ms (explicit 60 s); `bookings-actions` role boundaries 6,810 ms (explicit 240 s). Dispatch run: 7 tests over 5 s, all with explicit budgets. The Batch 3 files took 11.4 s (`m07-moderator`), 8.0 s (`m07-moderator-privacy`) and 8.9 s (`m07-moderator-concurrency`) in the push run; no Batch 3 test exceeded 5 s. B1-L10 did not recur. **The Windows timing variability (L-B2-2) is not resolved** (497.87 s vs 372.98 s on the same commit).

## 11. Limitations
**Carried forward, unchanged:** L-B2-1; **L-B2-2 OPEN** (Windows timing variability not diagnosed or eliminated); B1-L3 and B1-L4 (mandatory remediation before real public operations); B1-L10 and B1-L11 unresolved; L-M7-1…L-M7-12 (incl. L-M7-7 procedural operator/moderator independence, L-M7-8 settlement finality, L-M7-12 no moderator hold for non-blocking incidents, OD-M7-32); all inherited M02–M06 limitations and deviations; A1 (classroom only); the narrow `requester_restricted` disclosure; append-only incident replay; the pre-start STOP/V10 replay asymmetry; the inherited audit-timestamp limitation; PD-B2-1/PD-B2-2 (historical). O-05/O-06 OPEN; M01 AC8 PENDING.

**New (proposed for owner acknowledgement):**
- **L-B3-1 (policy item):** the moderator conflict-of-interest rule applies the M03 precedent in two parts: (a) **booking-party disqualification**, for V8p, V8r and V15 alike — the original requester, the selected companion, the recipient's own account and the originally bound manager (including a revoked bound manager); and (b) **an additional incident-reporter disqualification that applies to V15 only** (the moderator who filed the incident cannot triage or close it). Other relationships (e.g. another current manager of the same recipient who is not bound to the booking) are not checked. Not exploitable with the fixture (one moderator, no relationships); a wider rule is an owner decision.
- **L-B3-2:** the queue is platform-wide: every currently authorized moderator sees every review visit and every open/triaged incident, through the approved structured projection allowlists (§0.3): opaque ids and timestamps, plus structured states, categories, review and dispute reasons, severity, blocking/post-settlement/conflict flags, settlement and money indicators, counts and action hints. Never private fields. Moderator independence stays procedural (L-M7-7).
- **L-B3-3:** V15 has no notice to parties (no approved notice type) and no version field; repeated or stale incident requests are refused with 409 `invalid_transition` rather than replayed.
- **L-B3-4:** the new worker-thread races run under the approved Windows 30 s default with their own explicit budgets and add Windows CI exposure under the open L-B2-2.

## 12. Excluded scope
Not implemented and not authorized: Batch 4 (moderator UI and every other UI change, the W1–W10 runbook), visual redesign, M08–M10; appeals, penalties, reviews, clawbacks, partial settlements; moderator holds for non-blocking incidents; real payments, notifications or emergency services (all mock; no outbound network); schema, fixture, migration, dependency and CI changes; accepted-test changes; a PR, a merge, `main`, deployment; any access to the original Windows M02 installation, database or backups. **ACC-M07-B3 is not recorded here.** W1–W10 remain mandatory for final ACC-M07.

## 13. Owner acceptance (ACC-M07-B3, 2026-11-29, Beijing time)

**M07 Batch 3 is FORMALLY ACCEPTED** for the fictional, isolated, local-only classroom prototype, subject to the documented limitations and the owner policy dispositions below. **M07 as a whole is NOT accepted.** ACC-M07-B1 and ACC-M07-B2 remain valid.

- **Accepted baseline:** tested application checkpoint `0487af33058d8f62e842e473d9411032e8c43c20`; documentation close-out `8496d4c888187f1f3947b8c9111c305a7494b3c5`; branch `claude/upbeat-allen-6d3vq4`; `main` = `0d49d62d803cf48317cd8aa7a4f181fea8cad2c7` (unchanged).
- **Accepted evidence:**
  - Vitest 1929/1929 in 90 files: all 1881 accepted tests preserved, plus exactly 48 new.
  - Playwright 266/266; Windows browser smoke 24/24; typecheck, build, audit and diff checks.
  - All four moderator concurrency scenarios; the concurrency file passed three consecutive local runs.
  - Coverage: N35–N40 and the domain portion of N56; additional moderator-path N99 evidence (N99 not moved or renumbered); N78–N87 unassigned.
  - CI, each passed on its first attempt: push `46241191837`, manual dispatch `46241999281` on the exact tested SHA (all three jobs), and **documentation CI `46243247027`**.
- **Accepted implementation:**
  - V8p, V8r and V15; the structured urgent-first queue; the frozen route contracts.
  - Moderator-only authorization with N35 refusal parity; binary resolution; settlement-based exact moderator replay.
  - The sequence settlement → dispute resolution → order close → notices → audit.
  - Restricted-companion payout with the audit flag.
  - Incident rules: open blocking incidents block payout, triaged ones do not; release is never blocked by incidents (subject to every other settlement rule); the incident lifecycle `open → triaged → closed`.
  - The moderator privacy allowlists and the urgent demo-notice code for Batch 4.
  - The concurrency and rollback evidence, and the bounded review fixes in `0487af3`.
  - No further application implementation is authorized by this acceptance.
- **L-B3-1 (owner decision): the narrow conflict-of-interest policy is RETAINED.**
  - It disqualifies the original requester, the selected companion, the recipient's own account and the originally bound manager (including a revoked one), and for V15 also the incident reporter.
  - The 403 `conflict_of_interest` and the empty queue actions are preserved.
  - Not widened in M07: no relationship inference, family registries, reassignment infrastructure or broader authority changes.
  - Acknowledged: it does not capture every indirect conflict (for example, another manager of the same recipient who is not bound to the booking).
  - Accepted for the classroom prototype only. Before any real public launch, a comprehensive conflict-of-interest policy, with recusal and reassignment mechanisms, must be reviewed and approved. This classroom policy is **not** comprehensive production conflict-of-interest protection.
- **L-B3-2 (accepted, classroom):** the platform-wide queue for currently authorized moderators, through the approved allowlists. Before public launch: review least-privilege access, case assignment, conflicted-moderator visibility and access auditing.
- **L-B3-3 (accepted):** V15 sends no participant notice. Repeated, reverse, skipped or invalid transitions get 409 `invalid_transition` with no write. No incident version column or new notice type is required for M07.
- **L-B3-4 (accepted; verification infrastructure):** the moderator concurrency tests and their explicit budgets are preserved; the approved Windows-only 30 s default is unchanged; no timeout, worker, pool, scheduling or CI change is authorized.
- **Review dispositions:** the Batch 3 AI review findings and dispositions (§9) are accepted. The ~1,020 adversarial probe checks were reported by the reviewing AI agent; these reviews are not independent human review or production certification.
- **Carried forward:**
  - B1-L3 and B1-L4 (remediation before real public operations); B1-L10 and B1-L11 unresolved.
  - L-B2-1; **L-B2-2 OPEN**. The `migration-v4` 11,737 ms outlier reinforces the execution-time variability finding; it establishes neither a cause nor a resolution.
  - L-M7-1…12; all inherited M02–M06 limitations and deviations; A1 (classroom only).
  - The narrow privacy disclosure; append-only incident replay; the STOP/V10 pre-start replay asymmetry; the inherited audit-timestamp limitation; PD-B2-1/PD-B2-2 (historical).
  - O-05 and O-06 OPEN; M01 AC8 PENDING.
- **INDEPENDENT HUMAN REVIEW NOT PERFORMED — OPTIONAL FOR M07 CLASSROOM PROTOTYPE UNDER CR-009 — REQUIRED BEFORE REAL PUBLIC LAUNCH.**

### 13.1 Report corrections applied in the acceptance commit

1. §11 L-B3-1 now distinguishes the booking-party disqualification (V8p/V8r/V15) from the additional incident-reporter disqualification (V15 only).
2. §11 L-B3-2 now refers to the approved structured projection allowlists; the earlier "ids and timestamps only" wording was too narrow.
3. §6 race evidence now separates branches that end with a settlement from branches that end without one, and states their assertions conditionally.
4. §3 now states that authorization precedes every record lookup, although HTTP body parsing and app-wide middleware may run earlier.
5. §10 records the documentation CI `46243247027`.

### 13.2 Exclusions

ACC-M07-B3 accepts Batch 3 only. **Not authorized:**
- Batch 4 planning or implementation; client or UI changes; M08+.
- Schema, fixture, migration or dependency changes; further moderator-policy implementation.
- A PR, a merge, any change to `main`, deployment.
- Real payments, notifications or emergency integrations.
- Any access to the original Windows M02 installation, database or backups.

W1–W10 remain mandatory before final ACC-M07. The next gate is a separate AUTH-M07-B4.
