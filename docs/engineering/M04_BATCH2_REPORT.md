# M04 Batch 2 report (T3–T4) — FORMALLY ACCEPTED

**Status (2026-11-20, Beijing time):**
- Implemented under **AUTH-M04-B2**. Baseline: accepted documentation checkpoint `91a3d53` and accepted Batch 1 code `f0b42e4` (ACC-M04-B1), using `M04_PLAN.md` Revision 2.
- **Batch 2 FORMALLY ACCEPTED by the owner on 2026-11-20** (ACC-M04-B2) at tested code `ccebaf83f7d0afa52a66561a4c0dd453c442dea3` and pre-acceptance report `43ce61190e6529e5c4647f43a89ec6c922e35ff4`. Clarifications B2-C1–B2-C4 approved; limitations B2-L1–B2-L4 accepted as unresolved. **M04 as a whole remains NOT YET ACCEPTED.**
- **Not authorized:** Batch 3 (T5–T7), M05+, PR, merge and deployment.
- No schema or fixture change was made. No migration was run on any persistent database. The original Windows M02 installation, its database and its external backups were **not** accessed. Every test used a newly created, disposable database.
- Independent human review: **not performed** (optional for M04 under CR-005). The AI `/code-review` and `/security-review` remain scheduled for T7 and **have not run**.

## 1. Commits

| Task | Commit | Content |
|---|---|---|
| Authorization docs | `3345f71` | AUTH-M04-B2 in `09_DECISION_LOG.md`; status lines updated, historical records kept |
| T3 | `5c09ab7` | Discovery APIs and 19 integration tests |
| T4 | `ccebaf8` | Companion-profile APIs, `discovery` on `/api/me`, 14 integration tests |
| Report | `43ce611` | Pre-acceptance report as reviewed (documentation only) |
| Acceptance record | documentation-only commit after `43ce611` | `ACC-M04-B2`; accepted tested application code remains `ccebaf8` |

**Tested application code: `ccebaf83f7d0afa52a66561a4c0dd453c442dea3`.**

## 2. Changed files (`91a3d53..ccebaf8`)

- **Documentation (authorization):** `CLAUDE.md`, `START_HERE.md`, `docs/engineering/02_MILESTONES_ACCEPTANCE_v1.md`, `docs/engineering/M04_PLAN.md`, `docs/master/08_ROADMAP_OPEN_ITEMS.md`, `docs/master/09_DECISION_LOG.md`.
- **New:**
  - `src/server/routes/discover.ts`: T3.
  - `src/server/routes/companions.ts`: T4.
  - `tests/integration/discover-api.test.ts`
  - `tests/integration/companions-api.test.ts`
- **Modified:**
  - `src/server/app.ts`: mounts `/api/discover` and `/api/companions`.
  - `src/server/routes/me.ts`: adds `discovery` to `GET /api/me` and adds `GET /api/me/companion-profile`.
  - `src/server/routes/orders.ts`: two error codes added to the shared `STATUS` map: `companion_not_eligible` → 403, `invalid_filter` → 400.
- **Not touched:**
  - Domain files.
  - Store, schema and fixture.
  - Every existing test file. No assertion was changed or removed.

## 3. Test totals and CI

| Check | Result |
|---|---|
| `npm run typecheck` | clean |
| Vitest unit + integration | **828 passed** in 41 files: 795 accepted Batch 1 tests, plus 19 (T3) and 14 (T4) |
| `npm run build` | success |
| Playwright full suite (mobile 375 px + desktop 1280 px, zh-CN/en) | **114 passed**, unchanged M01–M03 suites |
| `npm audit --omit=dev` | 0 vulnerabilities; no dependency change |

**GitHub CI on the exact tested code `ccebaf8`:** manual `workflow_dispatch` run **`44574663852`**. Every job passed:
- `linux` (typecheck, test, build, audit, full Playwright)
- `windows-unit` (typecheck, test, build)
- `windows-e2e-smoke` (Playwright `@smoke`, mobile)

Link: https://github.com/Apophilsdepute/gongxiang-ernv/actions/runs/44574663852

**Mutation checks (run once, then reverted):** each change below made the new tests fail.
- T3:
  - removing the companion gate (4 failures);
  - removing the C03 query refusal (1);
  - removing the per-order rule on the detail route (6);
  - adding the description to the detail (2).
- T4:
  - removing the browse gate (3);
  - removing detail visibility (2);
  - removing the owner id match (1);
  - removing list visibility (2).

## 4. Endpoint authorization matrix

**Order of checks on every endpoint:**
1. Session actor.
2. Viewer gate.
3. Strict query validation.
4. Record lookup and per-record rules, re-derived from the database.

**Discovery (T3):**

| Persona / state | `GET /api/discover/orders` | `GET /api/discover/orders/:ref` |
|---|---|---|
| No persona; operator flag without a persona | 401 `no_persona` | 401 |
| 小林 (basic), 王阿姨, 李女士, 赵老师 | 403 `companion_not_eligible` | 403, the same bytes for real, unknown and malformed refs |
| 小陈 / 小周 (eligible) | 200 `{items, areas, total}` | 200 structured detail, or the identical 404 |
| Companion with student/orientation/identity not passed, or restricted | 403 | 403 |

**Profiles (T4):**

| Persona / state | `GET /api/companions` | `GET /api/companions/:profileId` | `GET /api/me/companion-profile` | `discovery` on `/api/me` |
|---|---|---|---|---|
| No persona; operator flag without a persona | 401 | 401 | 401 | (401) |
| 小林 (basic) | 403 `requester_not_eligible` | 403 (same bytes for any id) | 404 | `{orders:false, companions:false}` |
| 王阿姨 / 李女士 | 200 | 200 for a public profile, otherwise the identical 404 | 404 | `{orders:false, companions:true}` |
| 李女士 after revocation; restricted or phone-pending requester | 403 | 403 | 404 | `{…, companions:false}` |
| 小陈 / 小周 | 403 (no actable recipient) | 200 for their **own** id only; 403 for others | 200 read-only owner view | `{orders:true, companions:false}` |
| 赵老师 (moderator) | 403 | 403 | 404 | `{orders:false, companions:false}` |

**Query parameters:**
- Unknown, forged, repeated, empty or out-of-catalog parameters → 400 `invalid_filter`. The `field` value names an approved key, or the generic `query` for an unknown key; client-supplied keys are never echoed.
- The C03 detail, the profile detail and the own-profile route accept **no** query parameters: any is refused with 400, before lookup.

**Writes:** every POST, PUT, PATCH or DELETE on any of these routes, and on probes such as `…/apply`, `…/request` and `…/book`, → `404 {"error":"not_found"}`. Nothing is written (database and audit snapshot unchanged).

## 5. Privacy and security results (negative tests)

All of these pass. Requirement numbers follow the AUTH-M04-B2 list.

1. **Revoked manager (OD-9):** revocation through the simulated recipient confirmation removes 李奶奶's two orders from the list and makes their details 404 on the next request. The order status stays `published`. An identity-pending manager also hides them, and restoring the identity returns them.
2. **Restricted or unverified companions:** a companion with orientation pending, student failed, identity pending, or a restricted account cannot browse (403). Restoring the checks restores access.
3. **Inaccessible orders:** draft, held (review and prohibited), rejected, closed, expired and authority-lost orders, own-side orders, raw order ids, case and length variants, encoded traversal, NUL-suffixed refs and profile-shaped ids all return the **byte-identical** 404 (status, body and every header except `date`/`set-cookie`). Extra path segments get the same 404.
4. **No private data in responses:** list (with filters), detail, profile list, profile detail and own-profile responses were scanned. They contain none of the following:
   - any stored order description, including an injected `我母亲姓张，小名阿芳`;
   - any persona display name, bio or area label;
   - any order, persona, recipient, authorization, screening or case id;
   - any address, contact, coordinate, status, moderation or timestamp key.
5. **Public aliases:** profiles show only 晨光同学 / 星河同学. Tests confirm neither alias contains, or is contained in, any persona name, and that `persona_id`, age and evidence are absent.
6. **List = map:** for 21 filter combinations, the bucket refs equal the item refs and the counts sum to the total, with one bucket per catalog district.
7. **Existing APIs still work:** the unchanged M03 tests pass, and the new tests use those APIs directly (PATCH into held, close, moderator approve and reject, create and submit).
8. **No writes:** see §4.
9. **Headers:** `Cache-Control: no-store`, `X-Demo-Epoch`, CSP and JSON content type are present on successes and errors. A foreign `Host` → 421 (the established M01 status).
10. **Server-side decisions only:** forged headers, cookies or query values (role, persona, capabilities, discovery) change nothing. The `/api/me.discovery` flags are advisory; every route re-checks on its own.

**Other results:**
- Live state changes take effect on the next request: an edit into held, a moderator approval of the errand case, closing an order, and the expiry boundaries (fixed start, final band end at 17:59 vs 18:00 Beijing).
- **Findings:** none requiring correction. The only test adjustment during development was one new test of my own that wrongly expected 403 for a foreign Host. The established M01 behaviour is 421, and the new test was aligned to it. No accepted test was modified.

## 6. Regression results

- The M01–M03 suites (unit, integration and 114 browser tests) and the 795 accepted Batch 1 tests all pass **unchanged**.
- The only edits to existing source are additive: two new error codes, two route mounts, and new fields and routes in `/api/me`. The existing `/api/me` fields are unchanged.

## 7. Deviations, proposed corrections and limitations

**Clarifications within Revision 2 (no change to approved behaviour; recorded for owner review):**

| # | Topic | Implemented |
|---|---|---|
| B2-C1 | Query parameters on single-record routes (plan §6 names filters only for the list routes) | C03 detail, profile detail and own profile refuse **any** query parameter with 400 `invalid_filter`, before lookup |
| B2-C2 | `invalid_filter.field` for unknown keys | Generic `query` instead of echoing the client key |
| B2-C3 | Profile detail for the owner (plan: "same 404 … except permitted owner") | The owner receives the **public-shape** view of their own profile through `/api/companions/:id`, even when it is paused or ineligible. The owner-only fields stay at `/api/me/companion-profile`. The owner is recognised from the viewer's own record, never from the requested id |
| B2-C4 | Profile list response shape (not fixed by the plan) | `{items, total}` |

**No proposed corrections.**

**Limitations (new, Batch 2):**

| # | Limitation |
|---|---|
| B2-L1 | An eligible companion can tell that a ref they saw has *stopped* being discoverable, but not why: held, closed, expired, revoked and nonexistent all look the same. This is inherent to a live listing. |
| B2-L2 | The list query recomputes every published order per request (O(n) over a small fictional fixture). Acceptable for the demo; not a scalability design. |
| B2-L3 | Paused profiles can only arise from fixture or database state. There is no pause API (read-only by design, OD-M4-8); the test sets the state with delete + insert. |
| B2-L4 | No UI yet: the C01/C02/C03/C05 screens, navigation and browser privacy checks are Batch 3. |

Batch 1 limitations B1-L1–B1-L4 still apply. **B1-L5** ("nothing served over HTTP") is now **addressed for the API layer**; its UI part continues as B2-L4. M03 L1–L11 are unchanged.

## 8. Independent review instructions

1. Check out `claude/vigilant-cannon-lsqm0s` and confirm that `git rev-parse ccebaf8` resolves. Use Node 24.15+. Run `npm ci`, then `npm run typecheck`, `npm test` (expect 828 passed) and `npm run build`. Optionally run `npx playwright test --trace off` (expect 114 passed).
2. Read the code:
   - `git show 5c09ab7 -- src`
   - `git show ccebaf8 -- src`
   - Both route files are short. Their header comments state the order of checks.
3. Confirm the gate runs before lookup:
   - `viewer()` in `discover.ts` and the first lines of each handler in `companions.ts`;
   - test "P-01: a refused viewer gets byte-identical answers…".
4. Confirm privacy:
   - responses are built only by `discoverFor` / `discoveryDetail` / `profileView` / `ownProfileView` (accepted T1 allowlists);
   - leak-scan tests in both new test files.
5. Confirm identical 404s: the `fingerprint()` comparisons in "identical 404 for every non-discoverable listing".
6. Confirm nothing existing was modified: `git diff 91a3d53 ccebaf8 --stat -- tests` lists only the two new test files.
7. Confirm CI: run `44574663852`, head SHA `ccebaf8`, all three jobs green.
8. **Do not** run anything against the original Windows M02 installation or its backups.

## 9. Statement

**M04 Batch 2 (T3–T4) was completed and formally accepted by the owner on 2026-11-20** (`ACC-M04-B2`). Acceptance applies only to T3–T4; M04 as a whole is NOT YET accepted. Batch 3 (T5–T7), M05, PR, merge, deployment and any original Windows database/backup operation remain **NOT AUTHORIZED**.

## 10. Formal owner acceptance — ACC-M04-B2 (documentation-only)

The owner **FORMALLY ACCEPTED Batch 2 (T3–T4)** on **2026-11-20 (Beijing time)** following independent review of GitHub code, route permissions, privacy/negative integration tests and CI evidence. The **accepted tested application checkpoint** is `ccebaf83f7d0afa52a66561a4c0dd453c442dea3`; the **pre-acceptance implementation report** is `43ce61190e6529e5c4647f43a89ec6c922e35ff4`. GitHub Actions **run `44574663852`** passed `linux`, `windows-unit`, `windows-e2e-smoke`, including **828 unit/integration and 114 browser tests** as evidenced by CI logs. This documentation-only acceptance does **not** claim a new CI run or any additional code execution.

**Owner-approved clarifications (not new implementation authorization):** B2-C1 detail/own-profile routes reject all query parameters; B2-C2 unknown keys are answered generically as `query`; B2-C3 a companion may view their *own* public-shaped profile even if paused/ineligible, while owner-only fields stay in the dedicated own-profile route; B2-C4 profile list returns `{items,total}`. **Owner-accepted unresolved limitations:** B2-L1 withdrawn listing existence can be inferred from a previously held reference, but not its reason; B2-L2 discovery recomputes for each request (demo-sized O(n)); B2-L3 no pause/edit API, only fixture/database state; B2-L4 C01/C02/C03/C05 UI and its browser privacy tests are still absent. Batch 1 B1-L5 is resolved for APIs only; its UI part continues as B2-L4. Other B1 and M03 limitations retain their existing status.

**Remaining gates:** new UI implementation and tests, AI `/code-review` and `/security-review` (not performed yet, intended T7), owner-operated M04 isolated Windows W1–W10 (not performed), and explicit *whole-milestone* owner acceptance. Independent human review **not performed**, optional for M04 only under CR-005. **Batch 3 T5–T7, PR, merge, M05+, deployment, original Windows M02 installation/database/external backup access or migration are NOT AUTHORIZED** by this acceptance. The M01 AC8 physical projector check remains pending. This administrative acceptance introduces no application code, tests, fixtures, schemas or database changes.
