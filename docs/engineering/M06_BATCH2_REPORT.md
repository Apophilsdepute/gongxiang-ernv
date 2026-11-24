# M06 Batch 2 implementation report (T3, T4)

**Status: IMPLEMENTED, NOT ACCEPTED.** This batch was authorized by AUTH-M06-B2 (2026-11-24, Beijing time). ACC-M06-B2 needs the mandatory independent human review under OD-M6-13 (§9) and a separate, explicit decision by the owner. This report does not presume acceptance.

**Scope of claims:** this is a fictional classroom demo. It does not establish production readiness or any security certification.

| Item | Value |
|---|---|
| Baseline | accepted Batch 1 commit `f7cd1e5a1f7e8aa725ae8ee7dfcb7e4aff7e5e8f` (ACC-M06-B1) |
| Branch | `claude/m06-b2-booking-api`, created from that commit (B2-Q3 Option B). No PR. `main` is unchanged. |
| Design | `docs/engineering/M06_PLAN.md` §9; Batch 2 execution plan Revision 1 (R1–R5); Final Addendum (F-A1–F-A4); binding clarifications FC-B2-1 and FC-B2-2 |
| Decisions | B2-Q1 Option A; B2-Q2 Option C; B2-Q3 Option B; B2-Q4 Option A; B2-Q5 (mandatory human review, no CR-007 exception) |

**Not done in this batch (not authorized):**
- any client or UI change, new browser test or screenshot;
- any schema, fixture or migration change, new dependency or CI change;
- a PR, a merge, a deployment, or any change to `main`;
- Batch 3, M07 or later;
- any access to the owner's original Windows M02 installation, its database or its backups.

The accepted Batch 1 state transitions, SQL schema and migrations are unchanged.

## 1. Commits

| SHA | Content |
|---|---|
| `8ee5375` | T3/T4: routes, OPS visit consent, role-aware actions, F02 summary, projections, the four new suites, and one bounded M05 test edit |
| `ed3905a` | Code-review fixes: same-key replay assertion, list pre-filter, comments |
| `a180244` | Explicit timeouts for the app-per-case tests (the Windows CI timeout, §8) |
| `640d966` | Adversarial-review fix: the companion view never reveals why the requester side ended a booking (§7a) |
| *(this commit)* | This report |

## 2. What was built

### T3: routes

Every write route makes exactly one call into the accepted Batch 1 store, inside one `transactionStrict`. Every GET is read-only.

| Route | Calls | Notes |
|---|---|---|
| `GET /api/bookings` | `listBookingViewsFor` | The caller's own bookings only. Pre-filtered in SQL, then each row is re-authorized. |
| `GET /api/bookings/:id` | `bookingViewFor` | R2: read access is separate from D3 |
| `GET /api/bookings/:id/meeting-detail` | `meetingDetail` | D3. Every refusal returns the identical 404 |
| `POST /api/bookings/:id/venue` | `decideVenue` | Companion only |
| `POST /api/bookings/:id/consent` | `recordConsentSelf` | The recipient's own account only |
| `POST /api/bookings/:id/pay` | `payBooking` | C1. A replay returns the normal projection with status 200 (FC-B2-2) |
| `POST /api/bookings/:id/cancel` | `cancelBooking` | |
| `GET /api/proposals/:id/booking-options` | `bookingOptionsFor` | Requester with authority only. The companion gets 404 |
| `POST /api/proposals/:id/booking` | `createBooking` | Keeps the Batch 1 authorization-first correction (`23b84ad`) |
| `POST /api/ops/visit-consent/open` | `opsVisitConsentItems` | Clears the acting persona (neutral context). R1 list: Option C |
| `POST /api/ops/visit-consent` | `recordConsentOps` | F-A2 refusal order: context 409, then body 400, then 404 |

- **R4:** routes pass a missing or malformed body through to the store as `null`. They never return a body error before the store's party check.
- **Error map:** new `STATUS` entries cover every Batch 1 booking code. `recipient_not_eligible` maps to 403. The other new codes map to 409, including `mock_payment_declined` (B2-Q4). An unknown code still returns 500. `existing_id` is echoed only for `booking_exists`, which the store returns only after the requester has been authorized. This closes B1-L2.
- **F-A4:** the existing `/api/*` middleware already sets `Cache-Control: no-store` on every response. A test asserts it on 200, 400, 403, 404 and 409 answers, including both the D3 success and the D3 refusal.

### T4: projections and access

- **R2 (read access versus D3):**
  - The requester can read only while still self or an **active** manager, so a revoked manager gets 404 at once. A restricted requester keeps read access.
  - The recipient's own account and the selected companion can read in every status, including cancelled, void and ended bookings.
  - `meeting_detail_available` is true only when `meetingDetail` itself would succeed.
- **R3 (`actionsFor`):** the allowed actions are the intersection of:
  - the caller's role;
  - the recipient's consent channel;
  - account eligibility and requester authority;
  - the booking's lifecycle and phase;
  - `bookingActionability`;
  - the `payDecision` preconditions, evaluated with a probe key that is never stored.

  OPS decisions are never included. The C1 replay is not advertised.
- **R1 / OPS:**
  - `opsDecisionsFor` and `opsBookingView` use an explicit allowlist with no amount or price, no D3, no decline count and no account ids.
  - The list contains only bookings of accountless recipients that have at least one actionable decision: grant or refuse on a pending booking, withdrawal after a grant, and withdrawal of a confirmed booking before or during the visit window.
- **R5 / F02 summary:** a `booking: {id, status, sub_stage} | null` field on the **requester-side** proposal projection only. Selection order: the confirmed booking; otherwise the live pending one; otherwise the latest by (`updated_at` DESC, `created_at` DESC, `id` DESC).
- **Shared create checks:** the existing `createBooking` checks were extracted into two read-only helpers that run in the same order, and `bookingOptionsFor` reuses them. No booking transition changed.

## 3. Test results (actual)

| Run | Typecheck | Unit + integration (Vitest) | Browser (Playwright, existing suite) |
|---|---|---|---|
| Baseline `f7cd1e5` | clean | **1476/1476** | 226/226 (Batch 1) |
| `8ee5375` | clean | **1578/1578** (66 files) | **226/226** (6.4 min, regression only) |
| `a180244` | clean | 1578/1578 | not rerun; no client or e2e change since `8ee5375` |
| **`640d966` (final code)** | clean | **1579/1579** (66 files) | not rerun locally; there is no client or e2e change, and the client never calls the booking API. The Linux CI job runs the full Playwright suite (§8). |

New suites (103 tests):

| Suite | Tests | Covers |
|---|---|---|
| `bookings-api` | 44 | Path A and Path B over HTTP; R4; the §9.2 matrix (30 cases); F-A2; error map; M05/M04 integration; F-A4; read-only GETs |
| `bookings-privacy` | 13 | Leak scans; R2; R5 |
| `bookings-actions` | 43 | R3 and F-A1, including the replay; R1 OPS decisions |
| `bookings-http-concurrency` | 3 scenarios × 10 isolated runs | FC-B2-1 |

A mutation check confirmed the R3 suite is not vacuous: when `cancel` was advertised unconditionally, 3 tests failed. The concurrency suites passed 3 further full repetitions.

## 4. Evidence for each requirement

| Requirement | Evidence |
|---|---|
| **R1** OPS list (Option C) | api "R1 (Option C): pending grant/refuse, granted withdraw, confirmed withdraw before and during the window…"; "a stale pending booking… and a terminal booking are not listed"; actions "OPS — B …": each advertised OPS decision returns 200, each other decision is refused and writes nothing |
| **R2** read access versus D3 | privacy R2: cancellation, restriction, after the scheduled end, revoked manager (404 and absent from the list; the companion keeps the history); restricted requester on a confirmed booking (D3 suspended) |
| **R3** role-aware actions | actions: 33 scenario × actor tests. Every advertised action returns 200 against an unchanged copy of the state; every other action is refused with nothing written. A role-boundary test with positive anchors |
| **R4** authorization before body errors | api R4: 4 non-party personas × 8 routes × 3 ids (real, unknown, malformed) × 4 bodies give byte-identical `{"error":"not_found"}` and no write. The companion gets 404 from the requester-only routes. Authorized parties get 400 (the `createBooking` correction, over HTTP) |
| **R5** F02 summary | privacy R5: null, pending, stale, reschedule, confirmed while the proposal has lapsed, cancelled; ties (unit test); read-only. The companion view never carries `booking`, including in the proposal list |
| **F-A1** valid actions and the replay | actions (R3) plus "F-A1 (c)/(d)": a replay returns 200 with the identical projection and no write; a new key gets 409; the replay gets 404 after revocation, 403 when restricted, 409 `booking_cancelled` after cancellation |
| **F-A2** OPS refusal order | api F-A2: acting as a persona → 409 whatever the body; neutral context → 400 for a bad body or `bookingId`; an unknown valid-format id and a recipient with an own account give the identical 404; then 409 `stale_version` |
| **F-A3 / FC-B2-1** HTTP concurrency | Worker threads, each with its own app instance and database connection, released together by a barrier. **Create vs create (Path A):** exactly [201, 409 `booking_exists` with `existing_id`]; one pending booking; zero ledger rows; one `booking_created` audit row; reservation count unchanged; FK check empty. **Pay with the same key (6 racers):** all 200 with identical projections and no `replay` field. **Pay with different keys (6 racers):** exactly one 200, five 409 `already_confirmed`. **Both pay races:** one confirmed booking, one charge, no release, one `mock_payment_charged` and one `booking_confirmed` audit row, version 3 → 4 (a single U4). Each scenario ran 10 times from isolated state |
| **F-A4** no-store | api F-A4 |
| **FC-B2-2** replay response | api "Path B over HTTP…" (the replay body equals the pay body, no `replay` field, no write); http-concurrency (same key) |
| Discovery and M05 | api "accepted M05/M04 integration": counter, reject and withdraw → 409 `booking_confirmed`; order edit and close → 409 `order_booked`, with nothing written; a booked flexible order stays hidden after the start and is listed again after a cancellation before the start |
| GET is read-only | api "every GET is read-only…" at NOW and after the start, on a stale booking; the row stays `pending` in the database |

## 5. Bounded edits to existing tests

- `tests/integration/proposals-api.test.ts`: `REQUESTER_KEYS` gains `'booking'`, tagged `M06 baseline (B2-Q1, R5)`. This is the approved requester-only F02 field. `proposals-privacy` passes unchanged, which confirms the companion projection does not change.

No other existing test changed.

## 6. Deviations

None from the authorized plan. One implementation note: F-A4 needed no route code, because the accepted `/api/*` middleware already sends `no-store` on every API response. It is tested as required.

## 7. AI reviews

### AI `/code-review` (high effort, `f7cd1e5..HEAD`): 5 findings, all minor

| # | Finding | Outcome |
|---|---|---|
| 1 | `CLAUDE.md` and the decision log do not yet record AUTH-M06-B2 | **Recorded, not changed.** AUTH-M06-B2's documentation scope names only this report. Updating `CLAUDE.md`, `START_HERE.md` and `09_DECISION_LOG.md` needs the owner's go-ahead (the same handling as ACC-M06-B1, recorded only in the conversation). |
| 2 | The same-key race also accepted `409 stale_version` | **Fixed** (`ed3905a`). Every same-key racer must now return 200 with an identical projection. |
| 3 | Store comments still said "Batch 2 not yet authorized" | **Fixed** (`ed3905a`) |
| 4 | The race helper's comment claimed the parent store was closed | **Fixed** (`ed3905a`) |
| 5 | The booking list built a view for every booking in the database | **Fixed** (`ed3905a`). SQL pre-filters to rows where the caller could be a party; each row is still re-authorized. |

### AI `/security-review` (branch against `main`, covering Batch 1 and Batch 2; AI-assisted, **not** independent human certification)

**No high-confidence vulnerabilities.** The review checked:
- identity comes only from the session;
- the identical 404s;
- revoked and restricted requesters;
- the companion projection and the D3 gate;
- the OPS context, channel and allowlist;
- the requester-only summary at all four places the proposal view is built;
- `existing_id` only after authorization;
- SQL parameters;
- read-only GETs.

Two observations fell below the reporting bar:
- A restricted manager gets 403 from `booking-options` but 404 from `GET /api/proposals/:id`. Both answers go only to that proposal's own requester and carry no data.
- The D3 payload includes `recipient_display_name`, as accepted in Batch 1.

### 7a. Fresh-session adversarial AI review

A new agent with no conversation context reviewed `f7cd1e5..HEAD -- src` against plan §9. It found **no Critical or High issue**.

It was asked to write throwaway probe tests, but its session was in read-only planning mode, so it traced the code instead. **No probe confirmed any finding.** It created no files, and `git status` was clean afterwards.

| # | Sev. | Finding | Outcome |
|---|---|---|---|
| 1 | Low | The companion view returned the raw `end_reason`. `manager_authority_revoked`, `consent_refused`, `consent_withdrawn` and `requester_cancelled` told the companion that the requester was a manager, or what the recipient decided. §9.3's companion list does not include this field. The projection was accepted in Batch 1; Batch 2 made it reachable over HTTP. | **Fixed** (`640d966`). The companion now sees those four reasons as one neutral value, `ended_by_requester_side`. Its own `venue_declined` and `companion_cancelled`, and the neutral `terms_changed`, `proposal_closed` and `expired`, are unchanged. The parties still see the true reason. New privacy test. |
| 2 | Low | A replay with the original key is refused (403 or 404) once the payer is restricted or no longer authorized. | **No change: intended.** C1 says the replay returns 200 only while the booking is confirmed and the payer is still authorized. F-A1(d) requires exactly this, it is tested, and nothing is written. |
| 3 | Low | `idempotency_key_reused` lets an authorized payer learn that a key exists somewhere. | **No change: accepted.** This is owner clarification 2 (a generic refusal that reveals nothing more). Keys are client-generated UUIDv4s that cannot be guessed, and nothing is charged. |
| 4 | Low | A committed write would answer 500 if the response view could not be built (for example, a missing profile or persona row). | **No change.** It cannot happen with the fixture, because those rows cannot be deleted. It fails closed and never pretends the write did not happen. This is the same accepted M05 `respondProposal` pattern. |
| 5 | Nit | A query string on `booking-options` gives 404, while on `GET /api/bookings` it gives 400. | **No change.** Each mirrors its accepted M05 counterpart (`GET /api/proposals/:id` and `GET /api/proposals`). Neither leaks anything. |

## 8. Branch CI

| Run | Head | Linux | Windows unit | Windows smoke |
|---|---|---|---|---|
| [45333861167](https://github.com/Apophilsdepute/gongxiang-ernv/actions/runs/45333861167) | `8ee5375` | ✅ including Playwright | ❌ one test timed out | skipped (push) |
| [45335619738](https://github.com/Apophilsdepute/gongxiang-ernv/actions/runs/45335619738) | `ed3905a` | cancelled (superseded by the next push) | cancelled | skipped |
| [45335986251](https://github.com/Apophilsdepute/gongxiang-ernv/actions/runs/45335986251) | `a180244` | cancelled (superseded by the next push) | cancelled | skipped |
| [**45336297559**](https://github.com/Apophilsdepute/gongxiang-ernv/actions/runs/45336297559) | **`640d966` (final code)** | ✅ typecheck, 1579 tests, build, `npm audit`, full Playwright | ✅ typecheck, 1579 tests, build | skipped (push) |

**Branch CI is green at the final tested code `640d966`**: Linux and Windows unit both passed, and the owner's independent reviewer also verified the result. The run for the commit containing this report changes documentation only; it is recorded in the final handoff message.

**About the Windows failure at `8ee5375`.** The test `bookings-actions › role boundaries` builds about 35 scratch apps in one test. It exceeded Vitest's default 5 s on the Windows runner; on Linux it takes 999 ms. All 1577 other tests passed. The fix in `a180244` is test-only: explicit timeouts on the heavy app-per-case tests, with no assertion or CI change.

## 9. Mandatory independent human review (OD-M6-13): NOT YET PERFORMED (historical; superseded by Addendum B / CR-008 for classroom only)

The review must be done by a person who did not implement the code, takes about 1–2 hours, and must happen before ACC-M06-B2. CR-007 has not been granted. An AI agent cannot satisfy it, so it is a **blocker** for ACC-M06-B2 until the owner arranges it.

**Status:** the owner has not yet named a reviewer or a date. This report does not claim the review took place.

**Scope (§14 plus AUTH-M06-B2):**
1. The V6 triggers against plan §8.1 and §4.2, and `v6SchemaProblems`.
2. `transactionStrict` and the check/apply split.
3. `src/store/bookings.ts`, including Option D, revocation, and the new read-only view helpers.
4. The Batch 2 HTTP boundaries: `src/server/routes/bookings.ts`, the additions in `proposals.ts` and `ops-m02.ts`, and the error map.
5. The bounded edits to accepted code.

**Suggested starting points:**
- the §9.2 matrix test in `bookings-api`;
- the R3 tests in `bookings-actions`;
- the leak scans in `bookings-privacy`;
- the worker-based race tests in `bookings-http-concurrency`.

**Exit criteria:** no open Critical or High finding, and every Medium either fixed or explicitly accepted by the owner. Record the reviewer's name, the date, the commit reviewed and each finding with its outcome in an addendum to this report.

## 10. Limitations

- **B2-L0:** the fresh-session adversarial review traced the code rather than running probes (§7a). A probe-based adversarial pass, if wanted, can be part of the human review.
- **B2-L1:** `CLAUDE.md`, `START_HERE.md` and `09_DECISION_LOG.md` do not yet record ACC-M06-B1 or AUTH-M06-B2; the owner asked for the acceptance to be recorded only in the conversation. Updating them is pending the owner's go-ahead.
- **B2-L2:** there is no UI yet (Batch 3). The client text still says "fixture-v5" (B1-L1, carried over).
- **B2-L3:** local browser runs used Chromium 1243 instead of the pinned 1255 (B1-L3, carried over). CI uses its own pinned build.
- **B2-L4:** a restricted manager gets 403 from `booking-options` but 404 from `GET /api/proposals/:id`, the accepted M05 `canReadRecipient` rule. Nothing leaks to non-parties.
- **B2-L5:** the HTTP concurrency tests run real routes in worker threads on one machine. They are not a multi-process server load test.
- **Carried over:** R1–R10 and B1-L1–B1-L5 stay as acknowledged (R5: the booked order stays frozen until M07). M01 AC8 (physical projector check) is still pending.

## 11. Stop point

Batch 2 is implemented and tested, and the AI reviews have run (the adversarial result is in §7a). The independent human review has **not** taken place yet. ACC-M06-B2, Batch 3, any PR or merge, and any operation on a Windows database each need a separate owner decision.

## Addendum B — CR-008 owner decision and current acceptance gate (2026-11-24)

**Owner-approved process amendment:** CR-008 supersedes OD-M6-13's mandatory independent human security-review gate **for the fictional, isolated, local-only classroom prototype only**, covering ACC-M06-B2, ACC-M06-B3 and ACC-M06. Human review is recommended but not required for those classroom acceptances. **No independent human review was performed.** The earlier §9 and §11 statements above are preserved as historical snapshots, not the current M06 classroom gate. The AI code, security and fresh-session adversarial reviews are **AI-assisted evidence, not an independent human review, security certification or production-readiness finding**. CR-007 was not triggered, granted or retrospectively satisfied.

**INDEPENDENT HUMAN REVIEW NOT PERFORMED — OPTIONAL FOR CLASSROOM PROTOTYPE UNDER CR-008 — REQUIRED BEFORE REAL PUBLIC LAUNCH.**

**Mandatory safeguards retained:** all existing automated/authorization/privacy/concurrency/rollback/Playwright tests, Linux and Windows CI, AI code/security reviews, server-side permissions, independent recipient-consent channels, mock-ledger idempotency, SQL constraints, transactions and audit controls, and the owner's explicit authorization and acceptance gates. Neither product requirements nor application behavior changes under CR-008.

**Mandatory future public-release review:** Before any genuine public operation, real-user onboarding, real payments or real sensitive information, a qualified independent human reviewer who did not implement the code must review the actual release candidate (including all later changes), real data processing and integrations. Critical/High findings must be resolved; Medium findings need documented disposition and explicit owner approval. CR-008 does not authorize deployment or a public launch.

**CI evidence:** final tested application code `640d966cbee150657c23a3755be42459a4897991`, run [45336297559](https://github.com/Apophilsdepute/gongxiang-ernv/actions/runs/45336297559) PASSED (Linux including full Playwright, Windows unit); documentation report checkpoint `03f1e438e85694ba9512bf5aaf7410542c9fa87b`, run [45338060284](https://github.com/Apophilsdepute/gongxiang-ernv/actions/runs/45338060284) PASSED (Linux including full Playwright, Windows unit). Windows browser smoke was skipped by the push workflow. Test evidence: 1579/1579 Vitest and 226/226 Playwright. This addendum introduces no code changes.

**B2-L1 RESOLVED by the documentation-only CR-008 commit:** `CLAUDE.md`, `START_HERE.md`, `docs/master/09_DECISION_LOG.md` and the relevant roadmap/acceptance documents now record ACC-M06-B1 and AUTH-M06-B2. Historical entries are retained as originally written. The outstanding B2 limitations other than B2-L1 remain documented; CR-008 does not waive them.

**Updated stop point:** Batch 2 remains **IMPLEMENTED AND TESTED, NOT FORMALLY ACCEPTED**. The former independent-human-review blocker is waived for classroom acceptance under CR-008; there is no remaining *review-process* blocker. **ACC-M06-B2 still requires the owner's separate explicit approval**. Batch 3 is not authorized; no PR, merge, deployment, `main` change, M07+ or access to original Windows M02 installation/database/backups is authorized.
