# 共享儿女 — M05 Batch 2 (T0, T3, T4) Implementation Report

**Status (2026-11-22, Beijing time): FORMALLY ACCEPTED by the owner (ACC-M05-B2)** at tested code `856c230`, with D-B2-1, D-B2-2 and D-B2-3 approved and B2-L1–B2-L8 acknowledged. Batch 3 is not authorized by this acceptance.

*Historical status before acceptance:* Batch 2 was COMPLETED and NOT accepted; acceptance required a separate owner decision, ACC-M05-B2.

**Authorization:** AUTH-M05-B2 (2026-11-22, Beijing time).
- Starting HEAD: `9472a7ac120485038c6176ac0cecae45005aca2c`.
- Branch: `claude/wonderful-galileo-jt7l4w`.
- Batch 1 is accepted (ACC-M05-B1).
- Binding rules: B2-D1 and B2-D2, safeguards B2-IC1–IC4, plus OD-M5-1…18, BC-1, BC-2 and the M05-only CR-006.

**Tested code:** `856c230905f3dc4cae9c520b6f957454c3324d3e` (see §5).

**Not authorized:** Batch 3 / M05 UI, schema or fixture changes, new dependencies, M06 or later, PR, merge, deployment, changes to `main`, and any access to the owner's original Windows M02 installation, database or backups.

## 1. Commits

| Task | Commit | Content |
|---|---|---|
| T0 | `ec82738` | AUTH-M05-B2 decision-log row and status paragraphs (history kept) |
| T3 | `c7e765e` | Negotiation HTTP API and its tests |
| T4 | `4b87c1c` | Discovery that hides reserved orders, and its tests |
| Review fix | `856c230` | `/code-review` findings 1–3 (§6.1) |
| Report | this commit | `docs/engineering/M05_BATCH2_REPORT.md` |

## 2. Files changed (`9472a7a..856c230`, `src` and `tests`)

| Kind | Files |
|---|---|
| New source | `src/server/routes/proposals.ts` |
| Changed source | `src/server/app.ts`: mounts `/api/proposals` and the E03 route `GET /api/orders/:id/proposals`, both after the existing `/api/*` middleware. |
| | `src/server/routes/orders.ts`: new error codes; `sendError` passes `existing_id` on only for `duplicate_proposal`; the E01 indicator now accounts for reservations. |
| | `src/server/routes/discover.ts`: Path A create route; the listing context includes `reserved`. |
| | `src/server/routes/companions.ts`: Path B create route. |
| | `src/domain/discovery.ts`: `ListingContext.reserved` is **required**; `isListable` fails closed unless it is exactly `false`. |
| | `src/store/proposals.ts`: exports the read-only helpers `partyOf`, `actionContext` and `loadProfile`; create-A now gets the reservation flag through the listing context. **The Batch 1 state machine, validators, schema and fixtures are unchanged.** |
| New tests | `tests/integration/proposals-api.test.ts`, `proposals-privacy.test.ts`, `discovery-reservation.test.ts` |
| Extended tests | `tests/unit/discovery.test.ts` (reserved truth table, fail-closed check), `tests/unit/repo-hygiene.test.ts` (B2-IC1 call-site audit) |
| Bounded edits | `tests/unit/discovery.test.ts` and `tests/integration/store-v4.test.ts`: one line each adding `reserved: false` to a test listing context, annotated `// M05 baseline (OD-M5-6)`. No assertion was changed or weakened. |

**Not touched:** client, e2e specs, CI workflow, `package.json` and lockfile, schema, fixtures. No dependency was added.

## 3. What was built

### T3: routes

**Endpoints:**

| Method and path | Use |
|---|---|
| `POST /api/discover/orders/:ref/proposals` | Path A: apply to a listing |
| `POST /api/companions/:profileId/proposals` | Path B: direct request |
| `GET /api/proposals` | own proposals |
| `GET /api/proposals/:id` | one proposal |
| `POST /api/proposals/:id/{counter,accept,reject,withdraw}` | party actions |
| `GET /api/orders/:id/proposals` | E03 applicant list, behind exactly the M03 `canReadOrder` rule (B2-D1) |

**How the routes behave:**
- **Thin layer.** The acting account comes only from the server session. Every write is one store operation, and its checks run inside that operation's `BEGIN IMMEDIATE` transaction (BC-1). The route layer makes no authorization decision of its own.
- **Reads never write.** GETs use only read-only helpers: no expiry sweep, no audit event (BC-2).
- **Fixed projections.** Responses are the allowlisted Batch 1 views for each side.
- **Identical 404s.** Non-party, unknown and malformed ids give identical responses, headers included (B2-IC3). Malformed bodies are passed to the store, which checks the party first, so a non-party never sees a 400 or 409.
- **`existing_id`.** It is returned only on a duplicate refusal of the caller's own proposal (B2-IC2).
- **Strict query strings.** Any query string on GET is refused. On E03 this check runs after the access check, so a non-owner still gets the identical 404.

**New error codes:**

| Code | HTTP status |
|---|---|
| `companion_profile_required` | 403 |
| `duplicate_proposal` | 409 |
| `proposal_unavailable` | 409 |
| `revision_limit` | 409 |

### T4: reservation-aware discovery

`reserved` is required in `ListingContext`, so the compiler lists every production place that builds one. There are exactly three, and each computes `reserved` from `orderReservedLive` (a live, unexpired reservation):

| Call site | Covers |
|---|---|
| `discover.ts` listing context | list, map buckets and C03 (one shared context) |
| `orders.ts` `discoverableNow` | the E01 requester indicator |
| `store/proposals.ts` create-A | applying to a listing |

The B2-IC1 hygiene test pins these builders and listing-rule consumers, and forbids a hard-coded `reserved: false` in production code.

## 4. Tests and results (local, Node 24.22.3, Linux)

| Suite | Result |
|---|---|
| Baseline at `9472a7a` | typecheck clean, **1255 / 1255** |
| Unit/integration at the tested code `856c230` | **1283 / 1283** (51 files), typecheck clean, build OK |
| Playwright full suite (375 + 1280, zh/en) at `4b87c1c` | **158 / 158**. The later `856c230` changes no client code, so it is covered by CI (§5). |

**New tests:**

| File | Tests | Covers |
|---|---|---|
| `proposals-api.test.ts` | 12 | **AT-07/AT-14** over HTTP (¥80 → ¥100; stale accept 409; rev 2 agreed, accepted by both, rev 1 never accepted by the requester). **Convergence** (Path B agreed shape equals Path A key sets for each side). **P-07** (agree, counter the time, reopen, old revision 409, re-agree; flexible bounds 400). **Who-can-do-what matrix** (guest and operator-only get 401 on every route; 小林, 赵老师, 小陈 and 李女士 as non-parties get 404 on every proposal route; create gates; E03 owner-only, revoked manager 404, query strings refused for the owner and still 404 for non-owners). Exit vs progress (restricted companion; requester who lost authority). **Every GET writes nothing**, including with an expired agreement present. Repeated simultaneous requests (one row; one agreement; idempotent accepts). |
| `proposals-privacy.test.ts` | 6 | **Leak scans** of every companion-side response (create, counter, accept, list, detail, both paths) against all persona ids and names, order ids, descriptions, recipient ids, `approx_area` and account keys; the requester side shows the alias only. **Identical 404 fingerprints** (status, body, headers) for non-party, random and malformed ids on GET and all four actions, and E03 for someone else's order vs a nonexistent order. no-store/CSP present. **B1-L7 over HTTP** (own retry gets `existing_id`; another authorized requester gets `{error:'duplicate_proposal'}` only; unauthorized gets 403). **Forged input** (party, status, reserved, wrong types, empty, array, note text, malformed JSON, cross-origin 403, text/plain 415, query on GET 400, PUT/PATCH/DELETE 404). |
| `discovery-reservation.test.ts` | 7 | **Hidden while reserved**: list, buckets and C03 for 小周 and for the reserving 晨光 (404 byte-identical to an unknown ref); indicator false; create-A 404; the negotiation stays readable and actionable; other orders unaffected. **Reopen** keeps it hidden. **Open applications and Path B agreements hide nothing**: the discovery response is byte-identical. **Withdrawal re-lists** it everywhere, and create-A works again. **A release does not re-list** when the requester's authority is revoked. **Flexible expiry** re-lists without any write; **expired fixed `o-wang-1`** never re-lists. |
| `discovery.test.ts` | +2 | `reserved=true` is never listable or discoverable; a missing or non-boolean `reserved` fails closed. |
| `repo-hygiene.test.ts` | +1 | B2-IC1 call-site audit. |

Every refusal and GET in these suites is wrapped in an independent-connection snapshot check (all-table fingerprint plus audit count and max seq; BC-2). The Batch 1 worker-thread concurrency tests and the direct-SQL guard tests pass unchanged.

## 5. CI

| Run | Commit | Event | linux (typecheck, unit/integration, build, audit, full Playwright) | windows-unit | windows-e2e-smoke |
|---|---|---|---|---|---|
| [45000108782](https://github.com/Apophilsdepute/gongxiang-ernv/actions/runs/45000108782) | `856c230` | push | **success** | **success** | skipped (push) |
| [45012434188](https://github.com/Apophilsdepute/gongxiang-ernv/actions/runs/45012434188) | `856c230` | workflow_dispatch | **success** | **success** | **success** (`@smoke`, mobile) |

- **All three jobs passed** on the exact tested code `856c230` in dispatch run **45012434188**.
- `linux` and `windows-unit` also passed in push run **45000108782**.
- No commit was pushed while the dispatch run was active.
- The report commit gets its own docs-only push run.

## 6. Reviews (AI-assisted; no independent human review, which CR-006 makes optional for M05)

### 6.1 `/code-review` (high effort) on `9472a7a..4b87c1c`

| # | Severity | Finding | Disposition |
|---|---|---|---|
| 1 | nit | E03 ignored query parameters, while the other negotiation reads refuse them. | **Fixed (`856c230`):** refused after the access check; tests cover the owner's 400 and a non-owner's identical 404. |
| 2 | nit | A committed write whose view could not be built was answered with 404. | **Fixed:** now answers 500 `server_error`, so a committed write is never reported as "not found". No path is known to trigger it. |
| 3 | nit | The HTTP "parallel" tests are serialized by the single store connection. | **Fixed:** renamed. Real contention is covered by the Batch 1 worker-thread tests. |
| 4 | nit | The companion view's `listing_ref` points at C03, which returns 404 while the order is reserved (B2-D2). | Not changed; recorded for **Batch 3 UI** (do not link to C03 while reserved). See B2-L3. |

### 6.2 `/security-review` on `9472a7a..856c230`

**No finding at confidence ≥ 8.** Checked:
- the new routes sit behind the `/api/*` guards (Host, body limit, same-origin JSON, session, no-store/CSP);
- the party is derived only from stored accounts;
- identical 404s, with the party check before body parsing;
- E03 uses exactly `canReadOrder`;
- the allowlisted projections;
- `existing_id` only for the caller's own duplicate;
- all three reservation builders;
- refusals are indistinguishable;
- GETs never write;
- bound SQL parameters.

Sub-threshold notes (confidence 1–3): the requester sees the companion's eligibility flag (by design); the generic duplicate refusal to another authorized requester (accepted B1-L7 behaviour); the alias stays visible to the counterparty after a profile becomes unlisted; the 500 fallback.

### 6.3 CR-006 adversarial AI review (routes and reservation wiring)

**Checklist items 1–10 PASS**, with no high or medium findings:
1. non-party read and act;
2. distinguishable 404s;
3. GET or refused-request writes;
4. projection leaks;
5. `existing_id` disclosure;
6. reservation wiring;
7. route mounting and methods;
8. input handling (encoded slashes, `__proto__`, `1e400`, bodies over 16 KB);
9. time-of-check vs time-of-use races at the HTTP boundary;
10. M03/M04 regressions.

| # | Severity | Finding | Disposition |
|---|---|---|---|
| F1 | low | E03 accepted query strings. | Same as §6.1 #1, **fixed in `856c230`** |
| F2 | low/info | 404 after a committed write. | Same as §6.1 #2, **fixed in `856c230`** |
| F3 | info | A **manager** requester who loses requester capability gets 404 and cannot withdraw. This follows the approved §9.2 P2 rule (`canReadRecipient`, matching M03), but the §3.4 matrix row "restricted requester: read-only, exit allowed" only holds for a recipient's own account. The companion can still exit. | **Owner decision requested: D-B2-1** (§8) |
| F4 | info | After a manager is revoked, their live Path B proposal still holds the one-per-profile-and-recipient slot. A new manager gets a generic 409 until the companion withdraws or it expires. | Limitation **B2-L4** |
| F5 | info | The Path A requester view shows the companion's `profile_id` and alias even when the profile is unlisted. | Permitted by §3.6; limitation **B2-L5** |
| F6 | info | No rate limiting on withdraw-and-reapply. | Local demo; limitation **B2-L6** |
| F7 | info | Query strings are ignored on POST routes but refused on GETs. | Harmless; limitation **B2-L7** |

**The reviewer's own limitations:**
- plan-mode restrictions meant no scratch scripts and no requests against a real app;
- routing was checked on a stand-in Hono app with the same mount order;
- the other results come from reading the code plus the author's tests;
- the working tree was changing during the review (the `856c230` fixes), and those changes were reviewed as a diff.

## 7. Limitations (Batch 2)

| # | Limitation |
|---|---|
| B2-L1 | **No M05 UI** (Batch 3). The M05 buttons stay disabled. |
| B2-L2 | Owner Windows checks W1–W10 belong to Batch 3. CI covers the Windows unit and Windows browser smoke jobs. |
| B2-L3 | The companion view's `listing_ref` points to C03, which returns 404 while the order is reserved (B2-D2). The Batch 3 UI must not link there while the order is reserved. |
| B2-L4 | After manager revocation, a live Path B proposal of the old manager keeps the (profile, recipient) slot until the companion withdraws or it expires (adversarial F4; follows from accepted I7 and B1-L7). |
| B2-L5 | The requester view may show the companion's alias and `profile_id` while the profile is unlisted (adversarial F5; permitted by §3.6). |
| B2-L6 | No rate limiting on proposal writes. This is acceptable for the isolated local demo. |
| B2-L7 | POST routes ignore query strings (harmless). |
| B2-L8 | Accepted B1-L1–B1-L11 remain as acknowledged. B1-L1 (no routes) is resolved by T3 and B1-L2 (discovery not hiding reserved orders) by T4. The fixture date limitation B1-L4 still applies: Windows checks should be done by about 2026-12-18. |

## 8. Deviations and owner decisions requested

- **D-B2-1: a manager requester who loses capability (adversarial F3).**
  - The implementation follows the approved §9.2 P2 rule and the M03 read rule. A manager who loses requester capability or authorization gets 404 and cannot act, so cannot withdraw either. A recipient's own account keeps read and exit.
  - This conflicts with the wording of the §3.4 matrix row for a restricted requester, which only holds for a recipient's own account.
  - **Recommendation:** treat §9.2 / M03 as governing and record the matrix row as self-account only. The companion can still exit in every case.
- **D-B2-2: `existing_id` field name.** The HTTP field is `existing_id` (snake_case, like every other API field). The store-internal name is `existingId`.
- **D-B2-3: the 500 fallback (§6.1 #2).** A committed write whose view cannot be built returns 500 `server_error`.

## 9. Owner decision requested

Please review this report and decide **ACC-M05-B2**:
- approve D-B2-1 to D-B2-3;
- acknowledge B2-L1 to B2-L8.

Batch 3 remains NOT authorized until you separately authorize it.
