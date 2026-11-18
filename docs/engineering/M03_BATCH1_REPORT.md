# 共享儿女 — M03 Batch 1 Report (T0–T3)

**Status: Batch 1 (T0–T3) FORMALLY ACCEPTED by the project owner on 2026-11-19 (Beijing time).**

**Accepted scope:**
- T0: authorization and status documentation.
- T1: order validation, screening and contact/privacy safeguards, including both owner-review corrections (§0, §0.1).
- T2: order lifecycle, permissions and moderation domain logic.
- T3: the fixture-v3 database foundation, verified migrations, atomic reset, rollback safeguards and tests.

**Accepted checkpoint:** `df11fc6` on branch `claude/exciting-knuth-8z3v7p`. It is **not merged**.

**Acceptance evidence:**
- GitHub Actions run `44385087303` on `667b188`, which has the same application code as `df11fc6`:
  - linux PASS
  - windows-unit PASS
  - windows-e2e-smoke PASS
- 628 unit and integration tests passing.
- 50 browser tests passing.
- Typecheck and build passing.

**Accepted limitations:** the known limitations in this report, including the non-production-grade screening and contact detection, are accepted by the owner for this fictional, local-only classroom prototype.

**Independent review:** under CR-004, independent human review is optional for M03. **No independent human review was performed.**

**Still open:**
- **Batch 2 (T4–T5): NOT AUTHORIZED.**
- **Batch 3 (T6–T8): NOT AUTHORIZED.**
- **The M03 milestone as a whole is NOT YET ACCEPTED.**
- M01 AC8 (the physical projector check) is still **PENDING**.
- M04 and later are **NOT AUTHORIZED**.
- Acceptance of Batch 1 is not authorization for Batch 2.

**Authorization:** the owner authorized M03 Batch 1 (T0–T3) on 2026-11-19, Beijing time. Specification: `M03_PLAN.md` Revision 3, with all 14 owner decisions approved.

**The owner's Windows database was not touched.** Everything below ran in this cloud container, against temporary scratch databases and one scratch worktree, all deleted afterwards. The repository has no `data/` folder. No step opened, upgraded, reset, copied over or deleted any real demo database. Upgrading the owner's database needs a separate owner authorization.

**Independent review:** per CR-004, independent human review is recommended but not mandatory for M03. **No independent review has been performed.** The checks in this report were run by the implementing agent.

## 0. Owner review correction (after the first Batch 1 report)

**Review outcome:**
- The owner approved the `住家` / `密码` screening refinements and the narrowed `\d+号` rule as implementation refinements, not new policy.
- One correction was required under OD-5: the contact guard missed purely alphabetic WeChat ids without a colon or digit (`微信号abcdef`, `微信号 abcdef`, `wx abcdef`).
- The owner also asked for a check of address-context gaps. This was done within T1 scope only.

**Commit `0c7a200`** (`src/domain/orders.ts`, `tests/unit/orders.test.ts`, `tests/integration/order-ops.test.ts`) adds six narrow patterns:

| # | Pattern | Catches | Stays allowed |
|---|---|---|---|
| 1 | WeChat/QQ cue + explicit `号` or `id` (whole word) + id | `微信号abcdef`, `微信号 abcdef`, `wechat id ayiwang` | `wechat identity check` |
| 2 | Chinese WeChat cue (微信/威信/薇信/v信) + ASCII id | `加我微信 wangayi`, `微信abcdef` | `微信字体`, `加微信聊天…`, `微信video` (5 letters) |
| 3 | Stand-alone `vx` / `wx` + id | `wx abcdef`, `WX abcdefg` | `wechat friends and family` (bare `wechat` + plain word is not matched) |
| 4 | Residential context (小区/社区/大院/大厦/公寓/花园/家园/村) + number + 号 | `望京小区12号`, `幸福家园3号` | `12月19号下午`, `地铁10号线附近`, `公园3号门见` |
| 5 | Number + 号房 / 房间 | `302号房` | `我们住在3楼` |
| 6 | Building-unit-room numbering `1–3 digits - 1–2 digits - 3–4 digits` | `住在3-2-301` | `2026-12-19` |

- The id shape (a letter, then 5–19 letters, digits, `_` or `-`) is a **classroom detection heuristic**, not an exhaustive or authoritative validation of real WeChat ids.
- **Pre-existing false positive found by the new tests and fixed:** the phone check strips `-` and `.` before counting digits, so `2026-12-19` and `2026.12.19` read as 8 digits and were refused. Full year-month-day dates (`-`, `.` or `/`) are now ignored by the phone check only. A date followed by a real phone number is still refused (test `'2026-12-19 13800138000'`). *(Narrowed in §0.1: only real calendar dates are exempt.)*

**Tests first:**
- 13 new or extended cases failed before the change: the 10 expected blocks, `2026-12-19`, and the 2 store-level refusals.
- All pass after it.

**Mutation check:** removing each of the six patterns, or the date exclusion, made at least one test fail (3, 1, 2, 2, 1, 1 and 2 failures); all were restored.

**Results after the correction:**
- `npm run typecheck`: exit 0
- `npm test`: **31 files, 620 passed**
- `npm run build`: OK
- Browser tests: **50 passed** (same temporary container-only browser override as before, deleted afterwards)
- CI: §11

**Remaining contact-guard limitations (documented; not production-grade PII detection):**
- ids written with spaces or symbols between characters (`a b c d e f`)
- ids with no cue word at all (a bare `abcdef`)
- other messaging apps not named in the cue list
- spelled-out numbers in words other than 〇–九
- addresses without a number + context word (e.g. a building name alone)
- a 6+-letter English word directly after `微信` or `wx` is refused; the requester rewords
- phone numbers written with `/` between digit groups (`/` is not a phone separator)

### 0.1 Final-review correction: only real calendar dates are exempt (commit `d9e0ddc`)

**Issue (owner final review):** the date exclusion from `0c7a200` exempted any `YYYY-MM-DD` *shape*. Invalid 8-digit strings such as `9999-99-99` or `1380-01-38` therefore bypassed the 7+-digit phone check.

**Fix:**
- Date-shaped text with `-`, `.` or `/` separators is exempt from phone counting only when the existing `isDate()` accepts it.
- Month and day are zero-padded first, so `2026-2-3` is checked as `2026-02-03`.
- Invalid dates stay in the text and are counted like any other digits.
- Nothing else changed.

**Tests (tests first):**

| Case | Expected | Before fix | After fix |
|---|---|---|---|
| `9999-99-99`, `1380-01-38`, `2026-02-30`, `2026.13.01`, `2026.00.10` | refused | allowed (5 failed) | refused |
| `2026.12.19 13800138000` (valid date + phone) | refused | refused | refused |
| `2026-12-19`, `2026.12.19 下午`, `2026/12/19`, `2028-02-29` (leap day), `2026-2-3` | allowed | allowed | allowed |

- Mutation check: removing the `isDate()` condition makes the 5 invalid-date cases fail again.
- **Note on slashes:** `/` has never been a phone separator (only spaces, `-`, `.` and brackets are stripped). So an invalid slash date such as `2026/00/10` splits into 4+2+2 digits and never reaches the 7-digit threshold, before or after this fix. The slash case in the table is therefore a valid date (`2026/12/19`), and the invalid cases use `-` and `.`. A phone number written with slashes (`138/0013/8000`) is not caught; this is a documented, pre-existing limitation.

**Results:**
- `npm run typecheck`: exit 0
- `npm test`: **31 files, 628 passed**
- `npm run build`: OK
- Browser tests: **50 passed** (temporary container-only browser override, deleted afterwards)
- CI: §11

## 1. Commits, files and task summary

Baseline: `91bd774` (plan Revision 3), on top of `main` `d11d803`.

| Task | Commit | Files |
|---|---|---|
| T0 | `e434927` | `CLAUDE.md`, `START_HERE.md`, `02_MILESTONES_ACCEPTANCE_v1.md`, `M03_PLAN.md`, `08_ROADMAP_OPEN_ITEMS.md`, `09_DECISION_LOG.md` |
| T1 | `ed73f18` | new: `src/domain/orders.ts`, `src/domain/screening.ts`, `tests/unit/orders.test.ts`, `tests/unit/screening.test.ts` |
| T2 | `25e4d96` | new: `src/domain/order-rules.ts`, `tests/unit/order-rules.test.ts` |
| T3 | `44d27aa` | changed: `src/domain/fixture.ts`, `src/store/{db,schema,upgrade,reset}.ts`, `src/client/i18n.ts` (4 reset strings).<br>New: `src/store/orders.ts`, `tests/integration/{store-v3,order-ops,migration-v3}.test.ts`.<br>OD-14 edits in 10 existing test files (§7) |
| T1 fix (owner review) | `0c7a200` | `src/domain/orders.ts`, `tests/unit/orders.test.ts`, `tests/integration/order-ops.test.ts` (§0) |
| T1 fix (final review) | `d9e0ddc` | `src/domain/orders.ts`, `tests/unit/orders.test.ts` (§0.1) |
| Report | `f9cf8e8`, `5185e82`, `a2a13a2`, `b9b66f8`, and the §0.1 update | `docs/engineering/M03_BATCH1_REPORT.md` |

**T0: authorization checkpoint (documentation).**
- Status lines and the decision log record: Batch 1 authorized 2026-11-19 and in progress; T4–T8 not authorized; M03 not accepted; AC8 pending; M04 and later not authorized.
- The stale Revision 1 sentence about OD-11 being open is marked superseded.

**T1: order validation and deterministic screening.**
- `orders.ts`:
  - the six approved categories
  - durations 60/90/120/180
  - ¥20–¥500 in whole yuan, stored in fen, with no fee field
  - Beijing district areas only, and no address field
  - `parseOrderPatch`, which reads only the editable fields and ignores forged `status`, `requester`, `role`, `revision`, `outcome`, `severity` and `city` keys
  - completeness checks
  - fixed and flexible schedules against the **Asia/Shanghai date** (UTC+8, no DST), with an injected `now`
  - the contact guard `containsContactInfo`
- `screening.ts`:
  - `screening-rules-v1`, local and deterministic, with no external service
  - NFKC, lowercase, and removal of whitespace, zero-width characters and punctuation
  - two tiers; prohibited always wins
  - mention rules see only the text left after prohibited matches are removed, so "陪我去医院" counts once, as a request

**T2: lifecycle and authorization rules.** `order-rules.ts` contains:
- `canCreateOrderFor`, which is M02's `canActForRecipient`, and `checkCreateOrder`
- `canReadOrder` and `canModifyOrder`
- `checkRequesterAction`: access, then revision, then the transition table
- `statusAfterSubmit` and `statusAfterEdit`: every edit of a submitted order is rescreened
- `canModerate`: a stored role grant plus an active, verified account
- `decideCase`: severity is read **only** from the stored case

**T3: database, migration, reset and persistence.**
- Four tables with catalog CHECKs, NO ACTION foreign keys, and one open case per order.
- A database CHECK and triggers make approving a prohibited case impossible at the database level.
- fixture-v3.
- A verified, atomic v2→v3 upgrade.
- The v1→v2→v3 chain.
- Reset across all 9 tables.
- Transactional order operations with audit in `src/store/orders.ts`. No HTTP routes.

## 2. Requirement and acceptance-criterion coverage (Batch 1 scope)

| Plan item / AC | Evidence | Batch 1 status |
|---|---|---|
| OD-1 catalog; errand always `hold_review` | `orders.test.ts`, `screening.test.ts` | Implemented and tested |
| OD-2 / owner clarification A–D (two tiers; explicit medical accompaniment and off-platform payment prohibited; mentions under review) | `screening.test.ts`: all 11 worked examples, 84 evasion variants, mention negatives | Implemented and tested |
| OD-3 / **AC6b**: a prohibited case is never approvable | domain (`order-rules.test.ts`, 6 forged inputs); store operations (`order-ops.test.ts`); database CHECK and triggers (`store-v3.test.ts`) | Implemented and tested at three layers |
| AC6c: mentions are approvable | `order-ops.test.ts` (doctor mention approved), `screening.test.ts` | Implemented and tested |
| OD-4 / AC3: atomic rescreen of edits | `order-ops.test.ts`: published→held in the same transaction; fault injection rolls back screening, case and audit | Implemented and tested |
| OD-5 / AC4: contact text refused, not stored or logged | `orders.test.ts` (30 blocked, 19 allowed after the §0 correction); `order-ops.test.ts` (database and audit unchanged; text absent) | Implemented and tested |
| OD-6 / OD-11: schedules and the fixture date window | `orders.test.ts`: D+1…D+60, grid and end time, Beijing vs UTC date, seeded orders valid on 2026-10-23 … 12-18, refused from 12-19 | Implemented and tested |
| OD-7: prices and durations | `orders.test.ts`, `store-v3.test.ts` (database CHECKs) | Implemented and tested |
| OD-8: moderator role | `order-rules.test.ts`, `order-ops.test.ts` (restricted or identity-pending moderator refused; audit actor `p-moderator`) | Rules and persistence done; **routes are T5, not authorized** |
| OD-9 / O2: revoked or ineligible manager | `order-rules.test.ts`, `order-ops.test.ts` | Implemented and tested |
| O1–O5 (P-01, P-04, P-15) | `order-rules.test.ts`, `order-ops.test.ts` | Implemented at the domain and store level; HTTP-level checks (byte-identical 404s) are T4 |
| OD-12 / AC8a–d: upgrade, chain, backup, rollback | `migration-v3.test.ts` (15), RB3-1 rehearsal (§6) | Implemented and tested |
| AC9: 9-table atomic reset | `store-v3.test.ts` | Implemented and tested |
| AC7: audit holds ids and enums only | `order-ops.test.ts` | Implemented and tested |
| AC1, AC2, AC5, AC6 over HTTP; AC10 UI; AC11 | — | **Batches 2–3, not authorized** |

## 3. Tests executed and exact results

All runs use Node 24.22.3 (matches `.nvmrc`), after `npm ci` from the unchanged lockfile.

| Check | Command | Result |
|---|---|---|
| Baseline before any change | `npm test` | 25 files, **258 passed** |
| Typecheck | `npm run typecheck` | exit 0 |
| Unit + integration | `npm test` | **31 files, 599 passed, 0 failed**; after the §0 correction: **620 passed**; after §0.1: **628 passed** |
| Build | `npm run build` | success |
| Audit | `npm audit --omit=dev` | 0 vulnerabilities |
| Browser (all 50 M01/M02 tests, 2 languages × 375/1280) | `npx playwright test --trace off`, see note | **50 passed** |
| Dependencies | `package.json` / `package-lock.json` | unchanged |

New tests by file (341 in total):

| File | Tests |
|---|---|
| `screening.test.ts` | 123 |
| `orders.test.ts` | 96 (115 after §0; 123 after §0.1) |
| `order-rules.test.ts` | 47 |
| `store-v3.test.ts` | 21 |
| `order-ops.test.ts` | 39 |
| `migration-v3.test.ts` | 15 |

**Browser-test note:**
- The container's preinstalled Chromium is build 1243; the pinned Playwright 1.65.1 expects build 1255.
- The run used a **temporary, uncommitted** config that imported `playwright.config.ts` and only set `launchOptions.executablePath` to the preinstalled Chromium. The file was deleted afterwards.
- CI uses its own Playwright-installed browser.

**Failures during development, all fixed within scope:**
1. A T1 test case was itself inconsistent (it set `schedule_kind: null` but left a fixed start). The test was corrected and the consistency rule was given its own test.
2. In T3, `insertFixture` prepared an INSERT even for tables with no rows. During the v1→v2 step that touched `role_grants` before the table existed. Fix: skip parts with no rows.
3. `canonical()` comparisons sort rows by their JSON text, so fixture order rows now use the table's column order.
4. A redundant order-ops test tried to submit the intentionally incomplete seeded draft. It was removed; the duplicate-submit test that replaces it is correct.

**The tests can fail (mutation checks):** each safeguard was broken on purpose and the tests caught it; every file was restored afterwards.

| Safeguard removed | Failing tests |
|---|---|
| Prohibited wins | 3 |
| Span removal before mention matching | 7 |
| Contact guard | 2 |
| Beijing date (UTC used instead) | 2 |
| Domain prohibited-approval guard | 6 |
| Moderator verification | 2 |
| Revision check | 1 |
| Recipient-read check | 1 |
| v3 re-check after lock | 1 |
| Database prohibited-approval CHECK | 1 |
| v3 upgrade overwrites M02 manager rows | 1 |
| Severity-immutability trigger | 2 |
| Case supersede on edit | 3 |
| Authority-first check in store operations | 1 |

**CI (GitHub Actions):** see §11. Results are recorded only after the runs finished.

## 4. Fixture-v3 structure and verified seed

`FIXTURE_VERSION='fixture-v3'`; `FIXTURE_TABLES` lists 9 tables. fixture-v2 is unchanged and frozen; `fixtureV2()` still returns it.

| Table | Seed rows |
|---|---|
| `role_grants` | (p-moderator, moderator, fixture_seed) |
| `orders` | `o-wang-1` published (mahjong, 2026-12-19 10:00, 120 min, ¥80, public, 海淀)<br>`o-wang-2` draft (smartphone)<br>`o-wang-3` held (errand, 2026-12-21 15:00, 60 min, ¥50, public, 海淀)<br>`o-li-1` published (chat, flexible 2026-12-20→22, afternoon, 90 min, ¥60, home, 西城)<br>`o-li-2` held (chat, flexible 2026-12-22, afternoon, 120 min, ¥100, home, 西城; medication and lifting cues) |
| `order_screenings` | `os-wang-1` pass; `os-li-1` pass; `os-wang-3` hold_review [R-CATEGORY-REVIEW]; `os-li-2` hold_prohibited [R-MED, R-LIFT] |
| `moderation_cases` | `mc-li-2` open, prohibited (reject-only); `mc-wang-3` open, review (approvable) |

Verified by `store-v3.test.ts`:
- An exact seed of all 9 tables with no audit events, and the foreign-key check returns no rows.
- The approved schedule constants.
- The two independent cases. Approval of `mc-wang-3` and rejection of `mc-li-2` are each tested from a fresh baseline.
- Every seeded screening equals what the current rules produce.
- Every submitted seed is valid on 2026-12-17.
- Fixture ids never match the runtime format `^(o|os|mc)-[0-9a-f]{16}$`.
- No phone-, e-mail- or address-shaped text.
- No address, phone or coordinate column exists.

The plan values for `o-li-2` (duration, category, price, place, area) and `o-wang-3` (price) are as recorded in plan §8.1.

## 5. Migration and backup verification

`src/store/upgrade.ts`: the verified-backup step is shared, parameterized by source version, and its behaviour is unchanged. All M02 MIG and RB tests still pass.

**Open rules:**
- Empty file → seed v3.
- v3 → open, after checking the structure (tables, index, triggers).
- v2 → upgrade.
- v1 → v1→v2, then v2→v3.
- Anything else → refused, unchanged.
- A v3-labelled database missing an M03 table or trigger is refused and never re-seeded.

**v2→v3 steps:**
1. Write a new `backups/demo-fixture-v2-<UTC>-<8hex>.sqlite`: exclusive `.partial`, `VACUUM INTO`, then verify integrity, `isolated-demo`, `fixture-v2` and the whole-database fingerprint. Finalize with a no-overwrite hard link and record its SHA-256.
2. One `BEGIN IMMEDIATE` transaction:
   - re-check the version and fingerprint
   - create the tables
   - seed **only** the M03 tables
   - run the foreign-key check and per-table checksums
   - set `fixture_version='fixture-v3'` and the meta keys `upgrade_v3_backup_file` / `upgrade_v3_backup_sha256` (the M02 v1 backup keys are kept)
   - write one `fixture_upgrade` audit event (`system`, from v2 to v3, backup name and SHA)
3. Any error rolls back. The backup is kept, nothing is deleted, and the message says the database is "still fixture-v2".

**`migration-v3.test.ts` (15 tests, all passing):**

| Case | Result |
|---|---|
| MIG3-7: success on an **edited** v2 database (bio, pending orientation, restriction, revoked manager plus a new pending request) | personas and all M02 tables are byte-for-byte unchanged (checksum); M03 tables equal the fixture; the backup's fingerprint equals the pre-upgrade database; SHA recorded in meta and audit |
| MIG3-8: reopen | no new backup, no audit event, database unchanged |
| MIG3-1/2: fault after creating tables / after seeding | live database identical, backup kept, next start upgrades |
| MIG3-3: backup write fails | no final backup; only this attempt's own `.partial` removed |
| MIG3-4: tampered backup | fingerprint mismatch → abort |
| MIG3-5: name collision | abort; the existing file is byte-identical |
| MIG3-6: write between backup and lock | abort; no M03 tables; the backup matches the pre-write state |
| MIG3-9: v1→v2→v3 | two distinct backups (v1 and v2), two audit events, edited bio kept |
| Fault in v2→v3 after a successful v1→v2 | a consistent fixture-v2 database remains |
| MIG3-10: refusals | unknown version `fixture-v4` (no backup, unchanged); missing table or trigger refused, unchanged; non-demo database refused |
| MIG3-11 | foreign-key check returns no rows after fresh seed, upgrade and reset |

## 6. Reset, rollback and the scratch rehearsal

**Reset** (`store-v3.test.ts`):
- After edits to the M03 tables and `personas`, all 9 tables return to fixture-v3, with exactly one `demo_reset` audit event.
- Orders, screenings and cases created at runtime are removed, children first.
- A fault mid-reset leaves every table, the epoch and the audit log unchanged.

**RB3-2: procedure C on scratch copies** (automated):
1. Copy the live v3 file without overwriting (a second copy fails with `EEXIST`).
2. Re-verify the backup: integrity `ok`, `isolated-demo`, `fixture-v2`, SHA-256 equal to `meta.upgrade_v3_backup_sha256`.
3. Restore it over the scratch "live" file.

Result: the restored file's SHA equals the recorded value, the M02 edits are back exactly, and no M03 tables are present.

**RB3-3:** every M03 foreign key reports `NO ACTION`.

**RB3-1: one-time rehearsal against real M02 code** (2026-11-18 UTC, scratch only):
- A scratch worktree at `7de46b49` (the PR #5 merge), with `npm ci` from its own lockfile.
- A scratch fixture-v3 database built by M03 code from an edited v2 database, placed only in that worktree's `data/`.

| Step | Result |
|---|---|
| M02 `openStore` on the v3 copy | refused: `Refusing to open: unknown fixture version "fixture-v3"` |
| M02 server start (`node src/server/main.ts`) | exit code 1: "无法打开演示数据库，未做任何更改。/ Could not open the demo database; nothing was changed." |
| v3 file SHA-256 before and after | `bf6965bd…36bc` both times: **byte-identical** |
| Procedure C step 2 | pre-rollback copy created without overwriting |
| Procedure C step 3 | backup SHA `efc2a724…de4f` equals the recorded value; integrity `ok`; `isolated-demo`; `fixture-v2` |
| Procedure C step 4 | backup restored over the **scratch** file |
| M02 server on the restored file | `/api/health` → `{"ok":true,"environment":"isolated-demo","fixtureVersion":"fixture-v2"}` |
| M02 operator reset | operator login 200; reset → `{"fixtureVersion":"fixture-v2","resetEpoch":1,"start":"ops"}`, HTTP 200 |
| Cleanup | server stopped; worktree removed |

## 7. OD-14 exceptions applied to existing test files

The rule applied: only fixture-version constants, the "current baseline" fixture, table lists, or the v1-chain end state changed. **No authorization, privacy, negative or security assertion was removed or weakened.** Every changed line carries an `OD-14` comment or is a direct import or title consequence of one.

| File | Exact change | Why necessary |
|---|---|---|
| `tests/integration/migration.test.ts` | Added `v1Backups()`, which lists only `demo-fixture-v1-*` files. MIG-8, MIG-1/2, MIG-10: expected `fixture_version` v2 → v3. MIG-8: backup checks use `v1Backups()`; audit operations become `['fixture_upgrade','fixture_upgrade']`; reopen expects 2 audit events. MIG-6: `fresh` uses `v1Backups()`. MIG-11: baseline `fixtureV2()` → `fixtureV3()`. | Opening a v1 database now chains to v3 (OD-12) and writes a second, v2 backup. The v1-step assertions (name, fingerprint, SHA, meta keys, audit detail) are kept unchanged. |
| `tests/integration/rollback-compat.test.ts` | `makeUpgradedV2()` now runs the M02 `upgradeFixtureV1ToV2` step directly on a raw handle (and asserts the result is `fixture-v2`) instead of calling `openStore`. RB-3: title and expectations become "current code reopens → fixture-v3", baseline `fixtureV3()`. | Otherwise RB-1/2/4 would silently test a v3 database. This keeps them on a **genuine fixture-v2 database** exactly as in M02; RB-1, RB-2 and RB-4 assertions are unchanged. |
| `tests/integration/reset.test.ts` | Baseline checksum and title `fixtureV2` → `fixtureV3`; `fixture_version` in the result and audit detail v2 → v3 | Reset now restores fixture-v3 |
| `tests/integration/store.test.ts` | Seed checksum and version v2 → v3 (and title) | A fresh database seeds fixture-v3 |
| `tests/integration/store-v2.test.ts` | Seed test and reset test: baseline `fixtureV2()` → `fixtureV3()`, version v2 → v3, title. The per-table v2 checks, the NO ACTION check and the fault test are unchanged. | Current baseline |
| `tests/integration/ops-m02.test.ts` | Reset-through-API test: baseline → `fixtureV3()`; import adds `fixtureV3` | Current baseline |
| `tests/integration/ops.test.ts` | `/api/ops/state` and reset response `fixtureVersion` v2 → v3; reset checksum baseline → `fixtureV3()` | Current version |
| `tests/integration/server.test.ts` | `/api/health` `fixtureVersion` v2 → v3 | Current version |
| `tests/unit/domain.test.ts` | `FIXTURE_VERSION` v2 → v3; `Object.keys(fixtureV3())` equals `FIXTURE_TABLES` | Current version and table list |
| `tests/unit/fixture-v2.test.ts` | "Current version" test → `FIXTURE_V2_VERSION === 'fixture-v2'` and `fixtureV2()` covers `personas` plus `V2_TABLES` | fixture-v2 is no longer current; it is still frozen and tested |

**Not edited:**
- `tests/e2e/m02.spec.ts`: one comment still says "starts from fixture-v2". It is a comment only and left unchanged. Its tests passed, because reset strings are read from `i18n.ts`.
- `tests/support/m01-frozen.ts`: untouched.
- M01-era test files edited: `ops.test.ts`, `domain.test.ts`, `server.test.ts`, `store.test.ts`, `reset.test.ts`. Each edit is only a version constant or current-baseline change, as listed above.

**Related non-test change (precedent: M02 T3):** the four reset strings in `src/client/i18n.ts` (zh and en `notice.reset` and `reset.body`) now say fixture-v3 instead of fixture-v2, so the operator copy stays truthful. No other UI change.

## 8. Authorization and security findings

- **Prohibited-approval invariant:** enforced in the domain (`decideCase`, severity only from the stored case), in store operations (authority first, then the domain rule) and in the database. The database has a table CHECK `NOT (severity='prohibited' AND decision='approve')`, an insert trigger requiring the case severity to match its screening, and an update trigger making severity and identity immutable; screenings are immutable too. Forged input (`severity`, `force`, `override`, `outcome`, nested `kase`) has no effect at any layer.
- **Moderator vs operator:** moderation needs a stored `role_grants` row **and** an active account with phone and identity passed. The operator flag is not consulted anywhere in order or moderation code. A moderator cannot decide on their own order (`conflict_of_interest`). The audit actor is the moderator persona.
- **Requester access:** M02 `canReadRecipient` / `canActForRecipient` are reused unchanged. Unrelated and nonexistent recipients and orders both return `not_found`. A revoked or ineligible manager loses access on the next call; a restricted self-requester keeps read but cannot write.
- **Privacy:**
  - No address, contact or coordinate column exists.
  - Contact-like text is refused before any write; tests confirm the text appears nowhere in the database or audit log afterwards.
  - Audit details hold ids and enums only.
  - `rule_ids` stores rule ids, never matched text.
- **Concurrency and retries:** every operation runs in one `BEGIN IMMEDIATE` transaction. A double submit gives exactly one screening plus `stale_revision`. Two connections racing on the same submit, or on the same decision, give exactly one success, and the loser gets `stale_revision` / `case_not_open`. A fault mid-edit rolls back the order, screening, case and audit together.
- **Isolation:** no new dependencies and no network code. The repo-hygiene and no-network tests pass.
- **No `/code-review` or `/security-review` was run in Batch 1.** The plan schedules them for T8. The checks above are the implementing agent's own; no independent review was performed.

## 9. Known limitations and open issues

1. **Keyword screening is evadable** (synonyms, homophones, pinyin, misspellings). It is a documented classroom rulebook. Known false positives, which the requester fixes by rewording:
   - prohibited: "陪她去医院附近的公园", "不需要喂药"
   - review: "pay … directly in the app" counts as off-platform and is prohibited
   - review: English phrases that cross word boundaries after whitespace removal
2. **Refinements of the plan's example cue lists**, which plan §7.2 says are non-exhaustive and finalized in code:
   - `住家` is matched only as 住家陪护 / 住家看护 / 住家保姆, so "住家附近" (near home) passes.
   - `密码` is matched only with bank or payment words, so smartphone-help lessons about a lock-screen password pass.
   - English accompaniment verbs are limited to accompan…, escort, takeher/him/my, bringher/him.
   - All are listed in `screening.ts`. **Owner awareness requested.**
3. **Contact guard refinement** (approved by the owner as a refinement; extended in §0): plan §7.3 lists `\d+号` as an address cue. Alone, it would refuse ordinary dates such as "12月19号", so it is applied only after road words (路/街/道/巷/胡同/里 + number + 号). "门牌", 号楼, 栋, 单元 and 室 are applied as listed. **Owner awareness requested.**
4. **Edit window of seeded orders:** valid 2026-10-23 … 2026-12-18, Beijing time (OD-11). From 2026-12-19, editing `o-wang-1` without changing its date is refused.
5. **Ordering of screening and completeness:** a submitted order is fully validated (including its schedule) before rescreening on edit. An edit that also fixes the date must therefore supply a valid date.
6. **No HTTP routes or UI yet:** requester and moderator APIs (T4, T5), screens (T6) and browser flows (T7) are not authorized. The operations in `src/store/orders.ts` are reachable only from tests.
7. **The e2e comment** in `m02.spec.ts` still mentions fixture-v2 (§7).
8. **Hard links:** as in M02, the backup step needs NTFS on Windows; on FAT32/exFAT it refuses and nothing changes.

## 10. Rollback checkpoints

**Warning: rolling back code does NOT downgrade a fixture-v3 database.**
- M02 code refuses to start on a fixture-v3 database. RB3-1 confirmed this fails safely with no change, but the demo stays down.
- Going back to M02 with data needs **procedure C**: stop the server, make a non-overwriting copy of the live file, re-verify the `demo-fixture-v2-*` backup against `meta.upgrade_v3_backup_sha256`, and only then restore it. Restoring **overwrites the live file and needs the owner's explicit approval every time.**
- Deleting `data/` (procedure D) is a last resort, also owner-approved only.

| Checkpoint | Use |
|---|---|
| `91bd774` | Plan Revision 3; no M03 code |
| `e434927` | T0 (docs only) |
| `ed73f18` | T1 (pure domain, no storage) |
| `25e4d96` | T2 (pure domain, no storage) |
| `44d27aa` | T3 (fixture-v3 schema and upgrade). Databases opened from here on become v3. |

- **Code rollback:** `git revert <commit>` per task, or abandon the branch (`main` is untouched at `d11d803`). Never force-push.
- **Data:** this batch touched no real data. When the owner later upgrades, keep the new `demo-fixture-v2-*` backup.

## 11. CI (GitHub Actions)

| Commit | Run | linux | windows-unit | windows-e2e-smoke |
|---|---|---|---|---|
| `44d27aa` (T3, final code) | push [44379598718](https://github.com/Apophilsdepute/gongxiang-ernv/actions/runs/44379598718) | ✅ (typecheck, test, build, audit, full e2e) | ✅ | skipped (PR or manual runs only) |
| `f9cf8e8` (same code + this report) | push 44380014351 | cancelled by the manual run below (same concurrency group) | — | — |
| `f9cf8e8` | manual [44380059387](https://github.com/Apophilsdepute/gongxiang-ernv/actions/runs/44380059387) | ✅ (incl. all 50 browser tests) | ✅ | ✅ (`@smoke`, mobile) |
| `a2a13a2` (after the §0 contact-guard correction `0c7a200`) | manual [44382993656](https://github.com/Apophilsdepute/gongxiang-ernv/actions/runs/44382993656) (push run 44382795043 cancelled by it, same concurrency group) | ✅ (typecheck, test, build, audit, all 50 browser tests) | ✅ | ✅ (`@smoke`, mobile) |
| `667b188` (after the §0.1 real-calendar-date correction `d9e0ddc`) | manual [44385087303](https://github.com/Apophilsdepute/gongxiang-ernv/actions/runs/44385087303) | ✅ (typecheck, test, build, audit, all 50 browser tests) | ✅ | ✅ (`@smoke`, mobile) |

- Earlier pushes of this branch (`db734eb`, `c17a59e`, `91bd774`, docs only) all succeeded.

## 12. Statement

The owner's Windows database was not opened, upgraded, reset, copied, overwritten or deleted. Every migration, reset, fault-injection and rollback experiment used temporary scratch databases or a scratch worktree, all deleted afterwards. Nothing was merged into `main`, deployed or published. M03 is **not** accepted.
