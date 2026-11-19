# 共享儿女 — M03 Batch 2 Report (T4–T5)

**Status: Batch 2 (T4–T5) FORMALLY ACCEPTED by the project owner on 2026-11-19 (Beijing time).**

**Accepted checkpoint:** `25e8268` on branch `claude/exciting-knuth-8z3v7p`. It is **not merged**.

**Accepted scope:**
- **T4 requester HTTP APIs** (`a8852ff`):
  - create, edit, submit, close, list and retrieve orders
  - server-side requester and recipient authorization
  - immediate rescreening, privacy safeguards and revision control
  - explicit requester projections
  - server-derived `roles` on `GET /api/me`
- **T5 moderator HTTP APIs** (`5403ff9`):
  - case list, case detail and decisions
  - moderator role verification and conflict-of-interest protection
  - prohibited cases reject-only
  - privacy-restricted moderator projections
  - transactional decisions and audit integrity
- **Owner-review correction** (`ba40470`): oversized requests answer `413 {"error":"payload_too_large"}`. The 16 KB limit and the other middleware protections are unchanged, and unexpected exceptions remain a sanitized 500.

**Acceptance evidence:**
- GitHub Actions run `44508062550` on `ba40470`, which has the same application code as `25e8268`:
  - linux PASS
  - windows-unit PASS
  - windows-e2e-smoke PASS
- 682 unit and integration tests passing.
- 50 browser regression tests passing.
- Typecheck, build and dependency audit passing.

**Accepted limitations:** the documented limitations are accepted for the fictional, local-only classroom prototype:
- labels returned as codes, awaiting rendering by the bilingual UI
- bounded moderator case visibility
- the Batch 1 heuristic screening and privacy limitations

**Review basis:** the owner's acceptance followed an independent AI-assisted technical review. Under CR-004, independent human review is recommended but optional for M03. **No independent human review was performed.**

**Not done and not authorized by this acceptance:**
- **The M03 Windows owner tests W1–W13 have NOT been performed.**
- This acceptance does **not** authorize Batch 3 or any Windows database upgrade, reset, restore or other database operation.

**Other statuses:**
- Batch 1 (T0–T3) is **FORMALLY ACCEPTED** (2026-11-19, checkpoint `df11fc6`).
- Batch 3 (T6–T8) is **NOT AUTHORIZED**.
- **The M03 milestone as a whole is NOT YET ACCEPTED.**
- M01 AC8 (the physical projector check) is still **PENDING**.
- M04 and later are **NOT AUTHORIZED**.

**Specification:**
- `M03_PLAN.md` §5–§7, §9 and §11.
- The approved Batch 2 implementation plan, with the owner's three clarifications:
  1. The requester's moderation view follows the order's current lifecycle.
  2. The moderator's `self`/`manager` relation comes from the order's own attribution.
  3. `allowed_decisions` is consistent with case status, revision, severity and conflict of interest, and is informational only.

**Independent review:** under CR-004, independent human review is optional for M03. **None has been performed.** The checks in this report were run by the implementing agent.

**The owner's Windows database was not touched.** All tests used temporary scratch databases created by `makeTestApp`. The repository has no `data/` folder. Nothing was started against, upgraded, reset, restored over or copied into any real demo database.

## 0. Owner-review correction: HTTP 413 for oversized requests (commit `ba40470`)

**Pre-existing issue (from M01):**
- The established 16 KB API body limit (Hono `bodyLimit`) raises `HTTPException(413)`.
- The app's generic `onError` in `src/server/app.ts` turned it into `500 {"error":"server_error"}` on every route.
- It was first reported in §11 below; the owner decided to fix it before Batch 2 acceptance.

**Narrowly scoped correction:** an explicitly owner-approved exception allowed a change to the shared M01-origin error handler.
- **Change:** one import (`HTTPException`) and the `onError` callback. An `HTTPException` with status 413 now answers `413 {"error":"payload_too_large"}`. Every other exception still answers the existing sanitized `500 {"error":"server_error"}`.
- **Unchanged:**
  - the 16 KB limit
  - middleware order and contents (host allowlist, CSP and secure headers, `no-store`, `X-Demo-Epoch`, `sameOriginJson`, session cookie)
  - `notFound`
  - every other error path

**Files:**
- `src/server/app.ts` (+8 / −1).
- `tests/integration/orders-api.test.ts`: the Batch 2 oversized-body test now expects 413, for both POST and PATCH. This test was written in Batch 2; no M01 or M02 test was changed.
- New `tests/integration/error-handling.test.ts` (5 tests):
  1. M01 operator login, oversized → 413 `payload_too_large`. CSP, `nosniff`, `no-store` and `X-Demo-Epoch` headers are present. The database, audit log and reset epoch are unchanged, and the session stays logged out.
  2. M01 bio edit and M02 operator verification, oversized → 413. Nothing changes; the bio is not updated.
  3. The limit is unchanged: a body just under 16 KB takes the normal path (401 for a wrong passcode), and a body over it gives 413.
  4. Origin and content-type guards are unchanged: cross-origin → 403 `cross_origin_rejected`, non-JSON → 415.
  5. An injected internal error with SQLite-style text in the message → sanitized `500 {"error":"server_error"}`. The security headers are present, the body contains no message, path or stack text, and nothing is written.

**Tests first:**
- 4 tests failed before the change: the updated Batch 2 test and new tests 1–3.
- Tests 4 and 5 already passed, confirming the existing behaviour that must stay.
- All pass after the change.

**Post-fix results (Node 24.22.3):**
- `npm run typecheck`: exit 0
- `npm test`: **34 files, 682 passed**
- `npm run build`: OK
- `npm audit --omit=dev`: 0 vulnerabilities
- Playwright: **50 passed** (temporary, uncommitted container browser override, deleted afterwards)
- Dependencies unchanged
- CI: manual run [44508062550](https://github.com/Apophilsdepute/gongxiang-ernv/actions/runs/44508062550) on `ba40470`: linux ✅ (typecheck, test, build, audit, all browser tests), windows-unit ✅, windows-e2e-smoke ✅. Push run 44508019955 was cancelled by it (same concurrency group).

## 1. Commits and changed files

Baseline: `6b71fe6` (the Batch 1 acceptance record; code `df11fc6`).

| Task | Commit | Files |
|---|---|---|
| T4 | `a8852ff` | new `src/server/routes/orders.ts`; `src/server/app.ts` (+2 lines: mount); `src/server/routes/me.ts` (+3 lines: `roles`); new `tests/integration/orders-api.test.ts` |
| T5 | `5403ff9` | new `src/server/routes/mod.ts`; `src/server/app.ts` (+2 lines: mount); new `tests/integration/mod-api.test.ts` |
| 413 correction (owner-approved) | `ba40470` | `src/server/app.ts` (`onError`); `tests/integration/orders-api.test.ts` (Batch 2 test); new `tests/integration/error-handling.test.ts` (§0) |
| Report and status | `ebae425`, `eb72f49` | this report; status lines in `CLAUDE.md`, `START_HERE.md`, `08_ROADMAP_OPEN_ITEMS.md`, `02_MILESTONES_ACCEPTANCE_v1.md`, `M03_PLAN.md`, `09_DECISION_LOG.md` |

**Unchanged:**
- No Batch 1 domain or store code was modified: `orders.ts`, `screening.ts`, `order-rules.ts`, `store/*`, `fixture.ts`.
- The security middleware in `app.ts` is unchanged.
- No dependency, schema, migration or fixture changes.

## 2. HTTP endpoint coverage and status codes

| Route | Success | Denials |
|---|---|---|
| `GET /api/me` (adds `roles`) | 200; `roles: ['moderator']` only when `canModerate` | 401 `no_persona` |
| `GET /api/orders` | 200: own orders where `canReadOrder` | 401 |
| `GET /api/orders/:id` | 200 projection | 401; 404 `not_found` (unrelated and nonexistent byte-identical) |
| `POST /api/orders` | **201** draft projection | 401; 403 `requester_not_eligible`; 404 `not_found` (recipient); 400 `invalid_field`/`contact_info_not_allowed` |
| `PATCH /api/orders/:id` | 200 (rescreened in the same transaction when submitted) | 401, 403, 404, 400, 409 `stale_revision`/`invalid_transition` |
| `POST /api/orders/:id/submit` | 200 projection | 401, 403, 404, 400 `incomplete_order`/`schedule_out_of_range`, 409 |
| `POST /api/orders/:id/close` | 200 projection | 401, 403, 404, 409 |
| `GET /api/mod/cases` | 200 `{open, recent_decisions}` (last 10 of the acting moderator) | 401; 403 `not_moderator` |
| `GET /api/mod/cases/:id` | 200 moderator projection | 401, 403, 404 |
| `POST /api/mod/cases/:id/decision` | 200 moderator projection | 401; 403 `not_moderator`/`conflict_of_interest`; 404; 400 `invalid_decision`/`invalid_reason`/`invalid_field`; 409 `case_not_open`/`stale_revision`/`prohibited_not_approvable` |

**Error mapping** is in one table (`sendError` in `routes/orders.ts`), and the body is always `{error[, field]}`:

| Status | Codes |
|---|---|
| 401 | `no_persona` |
| 403 | `requester_not_eligible`, `not_moderator`, `conflict_of_interest` |
| 404 | `not_found` |
| 400 | `invalid_field`, `incomplete_order`, `schedule_out_of_range`, `contact_info_not_allowed`, `invalid_decision`, `invalid_reason` |
| 409 | `stale_revision`, `invalid_transition`, `case_not_open`, `prohibited_not_approvable` |

- Oversized bodies (over 16 KB) give `413 {"error":"payload_too_large"}` (§0). Unknown codes, and every other exception, give `500 {"error":"server_error"}`. No stack trace or SQLite text is ever returned.
- Malformed, absent or non-object JSON gives `400 {error:'invalid_field', field:'body'}`.

**Deviations from the letter of plan §9 (documented, no policy change):**
- `conflict_of_interest` maps to 403. It is not listed in §9; it is the authority refusal for deciding one's own order.
- `submit` returns the full projection instead of the shorthand `{status, rule_labels}`. The projection contains `status` and `screening.rule_ids`, so the contract's information is preserved.

## 3. Authorization results

**Requester (T4).** The actor comes only from the session (`actingAccount`).

| Scenario | Result | Test |
|---|---|---|
| 王阿姨 creates and submits Mahjong for herself | 201 → published, `relation:'self'` | `orders-api` |
| 李女士 for 李奶奶 | 201 → published, `relation:'manager'` | `orders-api` |
| 李女士 → `r-wang`; 小陈, 小林, 赵老师 → `r-li`; nonexistent recipient | 404 `not_found`; nothing written | `orders-api` |
| Unrelated vs nonexistent order on GET, PATCH, submit, close (小陈 / 李女士 / 赵老师) | 404 with **byte-identical body and headers** (except `date`); nothing written | `orders-api` |
| Restricted 王阿姨 | reads own orders (`can_modify:false`); create, edit, submit and close → 403 `requester_not_eligible`; nothing written | `orders-api` |
| 李女士 revoked through the simulated recipient confirmation (`/api/ops`) | next GET, list, PATCH and create → 404 or empty; nothing written (OD-9) | `orders-api` |
| 李女士 identity pending, then restored | 404, then 200 (I1) | `orders-api` |
| Operator with no persona; forced recipient-only session (`p-li-recipient`) | 401 `no_persona` on all 6 order routes | `orders-api` |
| Forged `requester_account_id`, `requesterId`, `status`, `revision`, `outcome`, `screening`, `role`, `roles`, `city_code`, plus query, headers and cookies | ignored: draft for the session actor, `city_code:'beijing'`, `roles: []` | `orders-api` |

**Moderator (T5).** Authority means a stored grant plus an active account with phone and identity passed. The operator flag is never consulted. Everything is recomputed on every request.

| Scenario | Result |
|---|---|
| 王阿姨, 李女士, 小陈, 小周, 小林 on all three routes (including unknown case ids) | 403 `not_moderator` before any lookup, so case existence is not revealed; nothing written |
| Operator with no persona (with forged `x-role` / `role` cookie) | 401 `no_persona` |
| Session with no operator and no persona | `/api/mod` 401; `/api/ops/state` stays 403. The two areas stay separate. |
| Restricted 赵老师; identity-pending 赵老师; restored | 403, 403, then 200; no moderation write |
| 赵老师 deciding a case on an order she requested (demo authorization for r-li) | `allowed_decisions: []`; POST → 403 `conflict_of_interest`; nothing written |

## 4. Privacy projections and non-disclosure evidence

**Requester projection** (exact key set asserted):
- `id`, `status`, `revision`
- `recipient {id, display_name, relation}`
- `category`, `description`, `duration_min`, `price_fen`, `schedule_kind`, `fixed_start`, `window_from`, `window_to`, `window_band`, `place_type`, `city_code`, `area_code`
- `created_at`, `updated_at`, `submitted_at`
- `can_modify`, `screening`, `moderation`

A recursive key scan finds no requester, `decided_by`, evidence, authorization, session, operator, address, phone, coordinate, `persona_id` or `screening_id` key. The response text contains no `mock-ev`, `ma-li-1` or persona ids. 李女士's responses contain nothing of 王阿姨.

**Requester moderation view (owner clarification 1).** It follows the order's current lifecycle:

| Order state | `moderation` value | How it is found |
|---|---|---|
| held | `{state:'pending_review', severity}` | from the **open** case only |
| rejected | `{state:'rejected', reason_code}` | from the rejecting decision, **not by revision equality**: a decision increments the order revision |
| published right after an approval | `approved` | — |
| draft, closed, or published after a later edit | `null` | — |

`screening` is the latest screening, shown only for screened states. Tests cover a superseded prohibited case under a still-held review edit, a rejection after the revision increment, approval then edit, and draft/closed.

**Moderator projection (O7; owner clarifications 2–3)** (exact key sets asserted):
- Always: `case_id`, `case_status`, `severity`, `allowed_decisions`, `reason_codes {approve, reject}`, `order_revision`, `rule_ids`, `rules_version`, `relation`.
- Open cases add the order content: category, description, duration, price, schedule, place type, city and area.
- Decided or superseded cases add only `category`, `decision`, `reason_code` and `decided_at`. No description.
- **Never:** order id, requester or recipient ids or names, `decided_by`, screening id, evidence, address or phone. The scan finds no `王阿姨`, `李女士`, `李奶奶`, `赵老师`, `"p-…"`, `"r-…"`, `o-wang`, `o-li`, `ma-li` or `mock-ev` in any moderator response.
- `relation` comes from the order's own attribution (does the recipient's own account equal the requester?), not from the moderator or a current authorization.
- `allowed_decisions` is `[]` unless the case is open, the order is held, the case revision equals the order revision and the moderator is not the requester. Then it is `['approve','reject']` for review and `['reject']` for prohibited. It is informational; the store and domain checks remain authoritative.

**Response contract for the T6 UI.** The API returns stable codes, never translated text. T6 receives everything it needs to display the approved bilingual labels:
- screening `rule_ids` (`R-MED`, `R-INTIMATE`, `R-LIFT`, `R-OVERNIGHT`, `R-FINANCE`, `R-MED-ACCOMPANY`, `R-OFFPLATFORM-PAY`, `R-MEDICAL-MENTION`, `R-PAYMENT-MENTION`, `R-CATEGORY-REVIEW`)
- `severity` (`review` / `prohibited`) and `moderation.state` (`pending_review`, `rejected`, `approved`)
- `reason_code` (`within_scope` and the eight reject codes in `REJECT_REASONS`)
- category, area, band and place codes
- every error code

This follows the existing convention: the server sends codes and the client maps them to zh/en in `src/client/i18n.ts`.

## 5. Prohibited-approval and forged-input negative tests

**Approving `mc-li-2`:** every attempt returns `409 prohibited_not_approvable`, the database and audit log are unchanged (checksum over all fixture tables plus `audit_events`), and the order stays `held`. Attempts covered:
- a plain approval
- `severity:'review'`
- `force` / `override`
- `outcome:'pass'` with empty `rule_ids`
- nested `case` / `kase` objects
- plus query `?severity=review&force=true`, header `x-severity` and cookie `severity=review`

**End to end through the T4 API:**
- "想找人陪同就医" and "线下付款，别走平台" give prohibited cases: `allowed_decisions:['reject']`, approval → 409 with no change, rejection → 200.
- "医生朋友推荐去公园散步" (park walk) and "奶奶喜欢聊以前用现金买菜的故事" give review cases, and approval → 200 published.
- Revising `o-li-2` into "陪奶奶在公园散步聊天" publishes it, and deciding `mc-li-2` → 409 `case_not_open`.
- Editing `o-wang-3` to add "陪同就医" supersedes the review case. The new case is prohibited, and approval → 409.

The accepted Batch 1 protections stay in force underneath: the domain rule, the store operation and the database CHECK and triggers.

## 6. Revisions and concurrency

- **Double submit:** two parallel requests with the same `expectedRevision` give exactly one 200 and one 409 `stale_revision`, and one screening row.
- **Concurrent decisions:** approve and reject in parallel on `mc-wang-3` give exactly one 200 and one 409 `case_not_open`, and exactly one `moderation_decided` audit event.
- **Stale decisions:**
  - after a requester edit, the old case gives 409 `case_not_open`
  - the new case with the old revision gives 409 `stale_revision`
  - a decided case decided again gives 409
  - none of these change anything
- **Bad revision values:** a stale `expectedRevision` gives 409; a missing one gives 400 `invalid_field/expectedRevision`.
- **Audit:** every decision event has actor `p-moderator` and detail keys exactly `{case_id, order_id, revision, decision, reason_code}`, with no description text. Requester writes keep the Batch 1 id/enum-only audit.

## 7. Preservation of M01/M02 behavior

- **No pre-existing test file was modified** in Batch 2.
- `/api/me` gains an additive `roles` key; no existing test asserts its exact shape.
- All 628 tests that existed before Batch 2 still pass, and all 50 browser tests (M01 and M02 flows, 2 languages × 375/1280) pass.
- The middleware chain (host allowlist, CSP, `no-store`, epoch, 16 KB body limit, `sameOriginJson`, session cookie) is unchanged and applies to the new routes. Tests confirm cross-origin → 403 `cross_origin_rejected` and non-JSON → 415.

## 8. Commands executed and exact results (Node 24.22.3)

| Command | Result |
|---|---|
| `npm run typecheck` | exit 0 |
| `npm test` | **33 files, 677 passed, 0 failed** (628 before; +24 `orders-api`, +25 `mod-api`); after §0: **34 files, 682 passed** |
| `npm run build` | success |
| `npm audit --omit=dev` | 0 vulnerabilities |
| Playwright full suite | **50 passed** (temporary, uncommitted config pointing at the container's preinstalled Chromium, as in Batch 1; deleted afterwards) |
| `package.json` / `package-lock.json` | unchanged since `6b71fe6` |

**Mutation checks** (each safeguard removed on purpose, tests failed, then restored):

| Safeguard removed | Failing tests |
|---|---|
| List read filter | 1 |
| Detail read check | 3 |
| Raw `requester_account_id` leaked into the projection | 1 |
| Superseded case preferred over the open case | 1. The first variant survived, so a test was added for a held order with a superseded earlier case. |
| Rejection matched by revision equality | 1 |
| Moderator route authority check | 3 |
| `allowed_decisions` ignoring severity | 4 |
| `allowed_decisions` ignoring conflict of interest | 1 |
| Order id leaked | 1 |
| Content shown for non-open cases | 3 |
| Relation not from attribution | 1 |

## 9. CI (GitHub Actions)

| Commit | Run | linux | windows-unit | windows-e2e-smoke |
|---|---|---|---|---|
| `5403ff9` (T5, final code) | manual [44391324984](https://github.com/Apophilsdepute/gongxiang-ernv/actions/runs/44391324984) | ✅ (typecheck, test, build, audit, all browser tests) | ✅ | ✅ (`@smoke`, mobile) |
| `ebae425` (same code + this report) | manual [44391670973](https://github.com/Apophilsdepute/gongxiang-ernv/actions/runs/44391670973) | ✅ | ✅ | ✅ |
| `ba40470` (413 correction) | manual [44508062550](https://github.com/Apophilsdepute/gongxiang-ernv/actions/runs/44508062550) | ✅ | ✅ | ✅ |

Push runs 44391187144 (`5403ff9`) and 44391649304 (`ebae425`) were cancelled by the manual runs (same concurrency group), as in Batch 1.

## 10. Changes to existing tests

No pre-existing M01, M02 or Batch 1 test was changed. Batch 2 adds three new test files (`orders-api`, `mod-api`, `error-handling`). The §0 correction changed one Batch 2 test's expected status from 500 to 413, as the owner directed.

## 11. Known limitations and findings

1. **RESOLVED in §0 (`ba40470`).** ~~Oversized bodies return 500, not 413 (pre-existing, M01).~~ Hono's 16 KB `bodyLimit` raises a 413 exception, which the app's generic `onError` turns into `500 {"error":"server_error"}`. This was probed directly on the unchanged M01 and M02 routes (operator login, bio edit, operator verification), which all return the same 500, so this is established behaviour rather than something Batch 2 introduced. The request is still refused before any write (asserted). Changing this means editing M01's error handler and is outside T4–T5. The owner decided to fix it before Batch 2 acceptance; see §0.
2. **Labels are codes.** The bilingual screening, severity and reason labels are rendered by the T6 UI, which is not authorized yet (§4).
3. **Moderator case detail for any case id.** A moderator can open a decided or superseded case by id, including cases they did not decide. It shows codes and category only, never content or identities. This is case-scoped review data and is within O7.
4. **`recent_decisions`** lists only the acting moderator's own decisions (last 10 by `decided_at`). There is no paging; with one moderator in the fixture, none is needed.
5. Batch 1 limitations still apply: keyword screening, the contact-guard heuristics, the seeded-order edit window up to 2026-12-18, and NTFS for backups.

## 12. Statement on the owner's database

The owner's Windows database was not opened, started against, upgraded, reset, restored over, copied or deleted. No operational instruction was given to run the unmerged M03 application against the working M02 database. A Windows fixture-v2 → fixture-v3 upgrade still needs a separate owner authorization.

## 13. Rollback checkpoints

| Checkpoint | Meaning |
|---|---|
| `6b71fe6` | Batch 1 accepted (no HTTP order API) |
| `a8852ff` | + T4 requester API |
| `5403ff9` | + T5 moderator API |
| `ba40470` | + 413 correction to the shared error handler |

- **Code rollback:** `git revert <commit>` per task, or abandon the branch (`main` stays at `d11d803`). Never force-push.
- **Reminder: reverting code does NOT downgrade fixture-v3 data.** Batch 2 adds no schema; fixture-v3 comes from Batch 1. M02 code refuses a fixture-v3 database (Batch 1 RB3-1). Returning to M02 needs procedure C, restoring the verified `demo-fixture-v2-*` backup, which needs the owner's explicit approval every time.
