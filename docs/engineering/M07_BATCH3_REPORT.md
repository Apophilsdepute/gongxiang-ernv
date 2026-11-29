# M07 Batch 3 Report — moderator queue, dispute resolution and incident management (AUTH-M07-B3)

**Status (2026-11-29, Beijing time): IN PROGRESS (T0 skeleton); NOT ACCEPTED.** This report will present Batch 3 for the separate owner decision **ACC-M07-B3**. It is not an acceptance. Batch 4, a PR, a merge, `main`, deployment, M08+ and any access to the original Windows M02 installation, database or backups stay **not authorized**.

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
*(to be completed)*

## 2. Changed-file register
*(to be completed)*

## 3. Route and projection contracts (final)
*(to be completed)*

## 4. Authorization and privacy evidence
*(to be completed)*

## 5. Transaction and settlement ordering
*(to be completed)*

## 6. Replay and concurrency results
*(to be completed)*

## 7. Negative-test traceability
*(to be completed)*

## 8. Incident lifecycle evidence
*(to be completed)*

## 9. Review findings and dispositions
*(to be completed)*

## 10. Local and CI evidence
*(to be completed)*

## 11. Limitations
*(to be completed)*

## 12. Excluded scope
*(to be completed)*
