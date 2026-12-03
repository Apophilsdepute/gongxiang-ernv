# M09 Batch 1 report

**Status (2026-12-03, Beijing time): §0 = BATCH 1 T0 (AUTH-M09-B1) COMPLETE — STOPPED AT THE T0 GATE FOR OD-M9-37. NO T1 WORK. NOT ACCEPTED.**
The T0 commit that adds this file is documentation only. Every application and test change described below was made in a local, uncommitted dry run and then discarded (§0.6).

## 0. T0 (M09_PLAN.md §P)

### 0.1 Preflight (§P.1)

| Check | Result |
|---|---|
| `main` | `614c7d159b7413500b6be8fc5b458038d6d249d3` (unchanged) |
| Branch head | `5b5c7b3054ad026cbbf86c8cdf0c2113b7f9dd0d` = accepted ACC-M09-PLAN-DOC checkpoint; push CI `47073760534` passed (attempt 1) |
| Working tree | Clean |
| Toolchain | Node 24.22.3 (`.nvmrc`), downloaded with SHA-256 verification into a scratch directory; the container default Node 22 was not used |
| `npm ci` | Passed; no lockfile or tree change |
| Typecheck, build | Passed |
| `npm audit --omit=dev --audit-level=high` | 0 vulnerabilities |
| Full Vitest | **2196/2196** (116 files) |

Playwright was not run locally at T0 (§L token-economy rule: CI carries Playwright for Batches 1–2). A static search found no fixture-version string in `tests/e2e`.

### 0.2 Fixture-bump dry run (§P.3)

**Skeleton (local only, never committed)**
- `fixture.ts`: `FIXTURE_V9_VERSION`, `FIXTURE_VERSION = fixture-v9`, `V9_TABLES` (15), `FIXTURE_TABLES` 35 → 50, `FixtureV8Data`/`FixtureData` split, `fixtureV9()`, empty `v9CommunitySeeds()`.
- `schema.ts`: 15 STRICT table definitions with no triggers, `applyV9Schema`, `DELETE_ORDER` (M09 tables first, children first).
- `upgrade.ts`: `M09_OWNED` excluded from the v7 and v8 checks; closed-world `v9SchemaProblems`; `upgradeFixtureV8ToV9` stub (verified backup, create, seed, version, `V9_BACKUP_META`, audit).
- `db.ts`: `VERSION_ORDER` with explicit v8; the v8→v9 step; `assertV9Structure` **after** the unchanged `assertV8Structure`; fresh seed at v9.
- `reset.ts`: `fixtureV9()`; M09 keys excluded from the audited checksum.
- `i18n.ts`: the four reset strings `fixture-v8` → `fixture-v9`.

**Runs (full suite each time)**

| Run | Result |
|---|---|
| Skeleton, no test edits | 50 failed / 2146 passed (18 files). Each failure was the first failing assertion in its test only, so the list was refined iteratively |
| Skeleton + the 87 edits in §0.3 | **2196/2196**; typecheck passed |
| **Seeded probe** (added beyond §P to expose what empty seeds hide): one seed row each in `media_assets` and `member_follows`, plus the planned leftover-rows refusal in `upgradeFixtureV8ToV9` | Without the (e)/(f) edits: 22 failures, all `unexpected rows in leftover table media_assets` (older-fixture helpers keep v9 rows) plus one `earlierTables` difference. With all 87 edits: **2196/2196** |

Every failure is explained by the version bump. No failure was due to a behaviour change.

### 0.3 Exact accepted-test adaptation inventory (for OD-M9-37)

There are **87 single-line edits in 21 distinct files** (corrected under OD-M9-37; the T0 text said 22). Each replaces one fragment on one line; no assertion is removed or weakened, and no line count changes. The full dry-run diff is kept outside the repository and can be supplied on request.

**(a) Current-version assertions — 41 lines.** The value asserted is "the current fixture", which becomes `fixture-v9`. Historical labels (backup file versions, `from`/`to` of earlier steps) are untouched. Includes `domain.test.ts:6,32`: the "current fixture keys = FIXTURE_TABLES" check moves from `fixtureV8()` to `fixtureV9()`, with `fixtureV8()` kept unchanged as the v8 shape.

| Cat. | File:line | Before → after |
|---|---|---|
| a | `integration/m07-migration.test.ts:85` | `'fixture-v8'` → `'fixture-v9'` |
| a | `integration/m07-migration.test.ts:203` | `'fixture-v8'` → `'fixture-v9'` |
| a | `integration/m08-migration.test.ts:91` | `'fixture-v8'` → `'fixture-v9'` |
| a | `integration/m08-migration.test.ts:123` | `'fixture-v8'` → `'fixture-v9'` |
| a | `integration/m08-migration.test.ts:128` | `'fixture-v8'` → `'fixture-v9'` |
| a | `integration/m08-migration.test.ts:140` | `'fixture-v8'` → `'fixture-v9'` |
| a | `integration/m08-migration.test.ts:169` | `'fixture-v8'` → `'fixture-v9'` |
| a | `integration/m08-reset.test.ts:45` | `'fixture-v8'` → `'fixture-v9'` |
| a | `integration/m08-reset.test.ts:54` | `'fixture-v8'` → `'fixture-v9'` |
| a | `integration/migration-v3.test.ts:97` | `'fixture-v8'` → `'fixture-v9'` |
| a | `integration/migration-v3.test.ts:156` | `'fixture-v8'` → `'fixture-v9'` |
| a | `integration/migration-v3.test.ts:223` | `'fixture-v8'` → `'fixture-v9'` |
| a | `integration/migration-v3.test.ts:242` | `'fixture-v8'` → `'fixture-v9'` |
| a | `integration/migration-v4.test.ts:123` | `'fixture-v8'` → `'fixture-v9'` |
| a | `integration/migration-v4.test.ts:212` | `'fixture-v8'` → `'fixture-v9'` |
| a | `integration/migration-v4.test.ts:300` | `'fixture-v8'` → `'fixture-v9'` |
| a | `integration/migration-v4.test.ts:319` | `'fixture-v8'` → `'fixture-v9'` |
| a | `integration/migration-v4.test.ts:328` | `'fixture-v8'` → `'fixture-v9'` |
| a | `integration/migration-v6.test.ts:70` | `'fixture-v8'` → `'fixture-v9'` |
| a | `integration/migration-v6.test.ts:115` | `'fixture-v8'` → `'fixture-v9'` |
| a | `integration/migration.test.ts:69` | `'fixture-v8'` → `'fixture-v9'` |
| a | `integration/migration.test.ts:124` | `'fixture-v8'` → `'fixture-v9'` |
| a | `integration/migration.test.ts:309` | `'fixture-v8'` → `'fixture-v9'` |
| a | `integration/ops.test.ts:70` | `'fixture-v8'` → `'fixture-v9'` |
| a | `integration/ops.test.ts:148` | `'fixture-v8'` → `'fixture-v9'` |
| a | `integration/reset.test.ts:35` | `'fixture-v8'` → `'fixture-v9'` |
| a | `integration/reset.test.ts:41` | `'fixture-v8'` → `'fixture-v9'` |
| a | `integration/rollback-compat.test.ts:116` | `'fixture-v8'` → `'fixture-v9'` |
| a | `integration/server.test.ts:37` | `'fixture-v8'` → `'fixture-v9'` |
| a | `integration/store-v2.test.ts:30` | `'fixture-v8'` → `'fixture-v9'` |
| a | `integration/store-v2.test.ts:188` | `'fixture-v8'` → `'fixture-v9'` |
| a | `integration/store-v3.test.ts:33` | `'fixture-v8'` → `'fixture-v9'` |
| a | `integration/store-v3.test.ts:185` | `'fixture-v8'` → `'fixture-v9'` |
| a | `integration/store-v4.test.ts:63` | `'fixture-v8'` → `'fixture-v9'` |
| a | `integration/store-v4.test.ts:310` | `'fixture-v8'` → `'fixture-v9'` |
| a | `integration/store.test.ts:27` | `'fixture-v8'` → `'fixture-v9'` |
| a | `unit/domain.test.ts:6` | `fixtureV8` → `fixtureV9` |
| a | `unit/domain.test.ts:30` | `'fixture-v8'` → `'fixture-v9'` |
| a | `unit/domain.test.ts:32` | `fixtureV8(` → `fixtureV9(` |
| a | `unit/m04-client.test.ts:83` | `'fixture-v8'` → `'fixture-v9'` |
| a | `unit/m04-client.test.ts:84` | `'fixture-v8'` → `'fixture-v9'` |

**(b) Upgrade-chain consequences — 32 lines.** Each upgrade step adds exactly one verified backup and one `fixture_upgrade` audit event (same nature as AUTH-M08-B1-ADAPT-2). Counts grow by one; positions of earlier steps' events shift by one (`at(-n)` → `at(-n-1)`); chain lists gain `'fixture-v9'`; backup filters also skip the new `demo-fixture-v8-` backup. Every original detail (`from`, `to`, file, SHA-256) is still asserted on the same event as before.
- **Wider than §I.4(b), which named only the four chain lists (`migration-v3:232`, `migration-v4:307`, `migration-v5:209`, `m08-migration:152`).** The other 28 lines are the count, position and backup-filter consequences. They are approved only if OD-M9-37 approves them explicitly.
- Three of these lines pass even unadapted (`migration-v3:117`, `migration-v4:173`, `m08-migration:110`): the shifted index still lands on *a* `fixture_upgrade` event. They are adapted so they keep checking the *same* event as the detail assertion on the next line; leaving them would silently change what they verify.

| Cat. | File:line | Before → after |
|---|---|---|
| b | `integration/m07-migration.test.ts:105` | `'demo-fixture-v7-')` → `'demo-fixture-v7-') && !f.startsWith('demo-fixture-v8-')` |
| b | `integration/m07-migration.test.ts:112` | `2` → `3` |
| b | `integration/m07-migration.test.ts:113` | `-2` → `-3` |
| b | `integration/m07-migration.test.ts:144` | `-2` → `-3` |
| b | `integration/m08-migration.test.ts:109` | `1` → `2` |
| b | `integration/m08-migration.test.ts:110` | `-1` → `-2` |
| b | `integration/m08-migration.test.ts:111` | `-1` → `-2` |
| b | `integration/m08-migration.test.ts:145` | `2` → `3` |
| b | `integration/m08-migration.test.ts:146` | `'demo-fixture-v7'` → `'demo-fixture-v7', 'demo-fixture-v8'` |
| b | `integration/m08-migration.test.ts:152` | `'fixture-v8'` → `'fixture-v8', 'fixture-v9'` |
| b | `integration/m08-migration.test.ts:154` | `-1` → `-2` |
| b | `integration/migration-v3.test.ts:116` | `6` → `7` |
| b | `integration/migration-v3.test.ts:117` | `-6` → `-7` |
| b | `integration/migration-v3.test.ts:118` | `-5` → `-6` |
| b | `integration/migration-v3.test.ts:119` | `-4` → `-5` |
| b | `integration/migration-v3.test.ts:120` | `-6` → `-7` |
| b | `integration/migration-v3.test.ts:232` | `'fixture-v8'` → `'fixture-v8', 'fixture-v9'` |
| b | `integration/migration-v4.test.ts:172` | `5` → `6` |
| b | `integration/migration-v4.test.ts:173` | `-5` → `-6` |
| b | `integration/migration-v4.test.ts:174` | `-5` → `-6` |
| b | `integration/migration-v4.test.ts:175` | `-4` → `-5` |
| b | `integration/migration-v4.test.ts:307` | `'fixture-v8'` → `'fixture-v8', 'fixture-v9'` |
| b | `integration/migration-v5.test.ts:128` | `'demo-fixture-v7-')` → `'demo-fixture-v7-') && !f.startsWith('demo-fixture-v8-')` |
| b | `integration/migration-v5.test.ts:138` | `4` → `5` |
| b | `integration/migration-v5.test.ts:139` | `-4` → `-5` |
| b | `integration/migration-v5.test.ts:140` | `-4` → `-5` |
| b | `integration/migration-v5.test.ts:209` | `'fixture-v8'` → `'fixture-v8', 'fixture-v9'` |
| b | `integration/migration-v6.test.ts:77` | `'demo-fixture-v7-')` → `'demo-fixture-v7-') && !f.startsWith('demo-fixture-v8-')` |
| b | `integration/migration-v6.test.ts:84` | `3` → `4` |
| b | `integration/migration-v6.test.ts:85` | `-3` → `-4` |
| b | `integration/migration.test.ts:85` | `'fixture_upgrade'` → `'fixture_upgrade', 'fixture_upgrade'` |
| b | `integration/migration.test.ts:101` | `7` → `8` |

**(c) Table count 35 → 50 — 2 lines; (e) earlier-table exclusion — 2 lines.**

| Cat. | File:line | Before → after |
|---|---|---|
| c | `integration/store-v3.test.ts:31` | `toHaveLength(35)` → `toHaveLength(50)` |
| c | `integration/store-v4.test.ts:61` | `toHaveLength(35)` → `toHaveLength(50)` |
| e | `integration/m08-migration.test.ts:12` | `import { V8_TABLES, v8MessagingSeeds }` → `import { V8_TABLES, V9_TABLES, v8MessagingSeeds }` |
| e | `integration/m08-migration.test.ts:60` | `.filter((n) => !(V8_TABLES as readonly string[]).includes(n))` → `.filter((n) => ![...V8_TABLES, ...V9_TABLES].includes(n as never))` |

**(f) Older-fixture support helpers — 6 lines.** `stripToFixtureV5/V6` and the M08 v7 helper drop the M09 tables (children first, before the M08 tables). Without this, a "genuine" older database keeps seeded v9 rows and the v8→v9 upgrade correctly refuses it (seeded probe).

| Cat. | File:line | Before → after |
|---|---|---|
| f | `support/fixture-v5.ts:11` | `V8_TABLES` → `V8_TABLES, V9_TABLES` |
| f | `support/fixture-v5.ts:18` | `...V8_TABLES` → `...V8_TABLES, ...V9_TABLES` |
| f | `support/fixture-v6.ts:10` | `V8_TABLES` → `V8_TABLES, V9_TABLES` |
| f | `support/fixture-v6.ts:18` | `...V8_TABLES` → `...V8_TABLES, ...V9_TABLES` |
| f | `support/m08-fixture-v7.ts:6` | `V8_TABLES` → `V8_TABLES, V9_TABLES` |
| f | `support/m08-fixture-v7.ts:13` | `...V8_TABLES` → `...V8_TABLES, ...V9_TABLES` |

**(h) NEW — outside categories (a)–(g): unknown-version sentinel — 4 lines.** These four refusal tests use `'fixture-v9'` as an *unknown* version; it becomes known. The proposal replaces it with `'fixture-v99'`, a value that is never assigned, so the refusal (`/unknown fixture version/`, no backup, no change) is still tested exactly. The same adaptation was made at M04 and M05 (see the existing comments on these lines). **Reported, not edited; it needs explicit approval.**

| Cat. | File:line | Before → after |
|---|---|---|
| h | `integration/migration-v3.test.ts:249` | `'fixture-v9'` → `'fixture-v99'` |
| h | `integration/migration-v4.test.ts:337` | `'fixture-v9'` → `'fixture-v99'` |
| h | `integration/migration-v5.test.ts:236` | `'fixture-v9'` → `'fixture-v99'` |
| h | `integration/migration.test.ts:287` | `'fixture-v9'` → `'fixture-v99'` |

### 0.4 Plan inventory items not needed (§I.4 corrections)

| §I.4 item | Dry-run result |
|---|---|
| (d) `/fixture-v8 schema mismatch/` regexes (`m07-sql-guards`, `proposals-sql-guards`, `migration-v6`, `m08-sql-guards`, `m08-migration:216`) | **No edit.** They pass unchanged *provided* T2 keeps the unchanged `assertV8Structure` running before `assertV9Structure` (a binding T2 design constraint, see below) |
| (e) `m08-isolation:24-26`, `m07-migration:54`, `migration:43`, `migration-v4:51` | **No edit.** Only `m08-migration:12,60` is needed |
| (g) placeholder text | **No edit** |
| `m08-migration:111,154` listed under (a) | Correction: these are **historical** v7→v8 details. Their values stay; only the event index shifts (b) |
| `store.test.ts:48` coverage, `m08-no-network` | Unaffected |

**T2 design constraints found by the dry run**
1. `assertV8Structure` (and its exact error text) stays first on every open; the v9 check is added after it.
2. M09-owned objects are excluded from the v7 and v8 checks by `tbl_name`.
3. `fixtureV8()` keeps the v8 shape (`FixtureV8Data`), and `dumpM08Tables` is typed on it.

### 0.5 Order-screening equality corpus (§P.5, N109)

The corpus is pinned in `docs/engineering/M09_SCREENING_CORPUS.json` (documentation artifact; no code). How it was built:
- Every `screenOrder` call made by the **full accepted Vitest suite** at `5b5c7b3` was recorded through a scratch-only module alias. The suite passed 2196/2196 under the recorder, and no repository file was touched.
- 167 calls; **143 unique inputs**: 105 `hold_prohibited`, 17 `hold_review`, 21 `pass`; all six categories; all nine rule ids exercised. The recording is deterministic: no input gave two outputs.
- Digest `667fd5d97427111ebbaf658dbdfc2307a33476febea4805feef3453712d0eb07`.
- **Cross-product:** the 136 distinct descriptions × the 6 categories = **816 items**, outputs computed on the baseline code. Digest `db3334fdbd23edb63666363869487e068809065d7af014828e448d418b3754ff`.
- **T1 use:** the N109 test asserts that `screenOrder` on every item equals the pinned output, and that both digests match. The file is copied verbatim into the test allowlist at T1, with its digest checked.

### 0.6 Restoration

`git checkout -- src tests`, then a check that `git status` is clean before writing this documentation. The T0 commit contains only:
- `docs/engineering/M09_BATCH1_REPORT.md`
- `docs/engineering/M09_SCREENING_CORPUS.json`
- `docs/master/09_DECISION_LOG.md`
- `CLAUDE.md`
- `START_HERE.md`
- `docs/master/08_ROADMAP_OPEN_ITEMS.md`

### 0.7 Open questions for the owner (OD-M9-37)

1. Approve the exact 87 edits in §0.3, including the **28 additional (b) chain lines** and the **4 category-(h) sentinel lines**, which are outside the pre-approved categories.
2. Note the residual dry-run risk: the skeleton has no M09 triggers or guards and only probe seeds. Any further accepted-test failure that appears at T2 will be reported, not edited.

**Still binding:** L-M9-1…9 (**L-M9-5 OPEN**); **L-M8-17 OPEN**; L-M8-16 unresolved; **L-B2-2 OPEN**; B1-L10/B1-L11 unresolved; O-05/O-06 OPEN; M01 AC8 PENDING; OD-M9-42 unresolved; OD-M9-46 open until 12-08; DR-M9-1…6; CR-011 (independent human review not performed); all other inherited limitations; the 30 s Windows default.
