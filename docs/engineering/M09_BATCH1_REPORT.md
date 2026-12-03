# M09 Batch 1 report

**Status (2026-12-03, Beijing time): §0 = T0 COMPLETE (OD-M9-37 approved); §1 = T1–T3 IMPLEMENTED AND VERIFIED, tested code `be83aff`; PRESENTED FOR ACC-M09-B1; NOT ACCEPTED.**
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

## 1. T1–T3 (OD-M9-37, AUTH-M09-B1-T1–T3)

**Status (2026-12-03, Beijing time): IMPLEMENTED AND VERIFIED; PRESENTED FOR ACC-M09-B1; NOT ACCEPTED.**

### 1.1 Commits and evidence

| Item | Value |
|---|---|
| Rollback point | T0 `a3f863d` |
| Implementation | `62390bf` |
| Report correction (21 files) | `036876d` (documentation only) |
| **Tested code** | **`be83aff`** (`be83aff8749df285411e1dbbc60e7f48c7c618fa`): implementation plus the review fixes |
| Local gates on `be83aff` | Typecheck and build passed; **Vitest 2272/2272** = 2196 accepted + 76 new M09 tests. Playwright was not run locally; CI runs it. |
| CI | Push run `47109103895` on `be83aff` and `47107865648` on `036876d` were **cancelled** by the workflow's concurrency rule when the next commit was pushed (no failure). Push run **`47109360125`** on `fb38984` (documentation only on top of `be83aff`; `src`, `tests`, package files and workflows identical) **passed on attempt 1**: Linux Vitest 2272/2272 and Playwright 376/376; Windows unit 2272/2272; Windows smoke skipped on push |
| `main` | `614c7d1`, unchanged |

No dependency, lockfile, workflow, default-timeout or SQLite busy-timeout change was made.

### 1.2 Scope delivered (allowlist `M09_PLAN.md` §I.1, Batch 1)

- **T1, pure domain:**
  - `src/domain/community.ts`: post and comment states and transitions, text normalization, the strict feed cursor and moderation acknowledgements.
  - `community-screening.ts`: the community rules composed with the reused M03 tables.
  - `media-auth.ts`: who may grant and revoke, pinned scope, eligibility and the revocation plan.
  - `notification-center.ts`: kind shapes, deduplication, live projection and services pagination within S.
  - `media-catalog.ts`: 10 original synthetic SVG illustrations, with the consistency and replacement checks.
  - `screening.ts`: the additive `screenFreeText` export only, append-only, so `screenOrder` is unchanged.
- **T2, fixture-v9 schema, migration and reset:**
  - 15 STRICT tables with insert, update and delete guards.
  - Seeds (§E.2) inserted through the guards (`insertCommunityRows`).
  - `upgradeFixtureV8ToV9`: verified fixture-v8 backup, one transaction, early and final closed-world checks, preservation checksums, seed counts, M07, M08 and M09 coherence, and an audit record.
  - `v9SchemaProblems`. M09-owned objects are excluded from the v7 and v8 checks, and on open the unchanged v8 check and its error run before the v9 check.
  - Reset: separate M09 checksum and M09 coherence.
  - The four reset strings in `i18n.ts` now name fixture-v9.
  - The historical `fixtureV8()` shape is unchanged; it is now typed `FixtureV8Data`.
- **T3, tests (76):**
  - `tests/unit/m09-domain.test.ts` (20);
  - `tests/unit/m09-screening.test.ts` (19, including N109);
  - `tests/integration/m09-sql-guards.test.ts` (18);
  - `tests/integration/m09-migration.test.ts` (16);
  - `tests/integration/m09-reset.test.ts` (3).
  - Support files: `tests/support/m09.ts` and `m09-fixture-v8.ts`. The corpus is copied verbatim to `tests/fixtures/m09-screening-corpus.json`.

### 1.3 Accepted-test diff verification

The diff from T0 `a3f863d` to `be83aff` was compared line by line with the §0.3 inventory. It contains **exactly 87 changed lines in 21 files**:

| Category | Lines |
|---|---|
| (a) | 41 |
| (b) | 32 |
| (c) | 2 |
| (e) | 2 |
| (f) | 6 |
| (h) | 4 |

- Every changed line is an approved edit, and every approved edit is applied. No unapproved line was changed, and no line count changed.
- Before the edits, the full suite had 65 failures. All of them were expected consequences of the fixture bump and were cleared by the approved edits.
- No other accepted test failed, so nothing was adapted beyond OD-M9-37.

**One accepted test constrained the design.** `repo-hygiene.test.ts:43` allows only the guarded reset to insert the maintenance lock. The first design took the lock in `schema.ts` to seed the catalogue, and that test failed. The code was changed, not the test:
- During a fresh seed or a migration, the catalogue accepts rows only while a temporary `meta` marker (`m09_catalogue_seed`) exists inside the caller's transaction.
- A committed marker is refused on open and aborts a reset (coherence rule `catalogue_seed_marker_left`).

### 1.4 Migration evidence (`m09-migration.test.ts`, scratch databases)

- **Genuine seeded migration.** A real accepted conversation, a message and a block were created through the M08 API; the database was converted to a genuine fixture-v8 (`stripToFixtureV8`, which passes the unchanged v7 and v8 checks) and then opened:
  - every earlier table is unchanged by checksum, including every message and block;
  - the 15 M09 tables equal the seeds;
  - there is exactly one `demo-fixture-v8-*` backup, its SHA-256 is recorded in `meta`, and its fingerprint equals the pre-upgrade database. It still passes the v7 and v8 checks;
  - exactly one `fixture_upgrade` audit record (v8 → v9);
  - all schema, foreign-key and coherence checks are clean;
  - the next open is a no-op.
- **Rollback.** Faults at `beforeLock`, `afterCreateTables` and `afterSeedNewTables` leave the fixture-v8 file byte-identical, keep the backup, and the next start upgrades.
- **Historical chain.** v7 → v8 → v9, with one verified backup per step; the earlier chains are covered by the approved (b) edits.
- **Fresh initialization** seeds fixture-v9 directly, with no backup.
- **Refusals, each leaving the file unchanged:**
  - leftover M09 tables, with rows or with a different shape;
  - a tampered fixture-v8 database, refused by the unchanged v8 check before any backup;
  - an extra trigger or view reaching into M09 tables;
  - a dropped M09 guard or a dropped M08 trigger;
  - a committed catalogue marker;
  - unknown versions (`fixture-v10`, `fixture-v99`, `fixture-v9 `);
  - a fixture-v8 label on a database that already holds the M09 tables.
- **Reset** (`m09-reset.test.ts`): runtime rows are removed and the seeds restored. An M09 checksum or coherence failure inside the transaction aborts and changes nothing.

### 1.5 N109 screening equality

`tests/fixtures/m09-screening-corpus.json` is asserted byte-identical to the pinned `docs/engineering/M09_SCREENING_CORPUS.json`.
- **Recorded inputs:** 143, digest `667fd5d9…eb07`, recomputed with the documented canonicalization.
- **Cross-product cases:** 816, digest `db3334fd…54ff`.
- Every recorded and every cross-product case re-screens exactly to its pinned output.
- `screenFreeText` equals `screenOrder` without the category rule on every corpus description.

### 1.6 Independent review (one focused AI review: code quality and adversarial security)

No Critical or High finding. Verdict: no blocking finding. The reviewer ran probe scripts on scratch databases. All 12 closed-world injection attempts were refused with the file unchanged; they included case variants, quoted names, moved trigger names, permissive same-name guards and views.

| # | Severity | Finding | Disposition |
|---|---|---|---|
| 1 | Medium | An authorization's pinned assets could be widened after the grant (and a video pinned to a photo-only grant) | **Fixed.** `asset_count` is declared at grant and is immutable; pins beyond it, or of a kind not covered, are refused; new coherence rule `authorization_pin_count_mismatch`. Regression test; reviewer probe re-run: refused |
| 2 | Medium | Media could be appended to an already-published revision or to a deleted post (breaks N125 with a re-grant) | **Fixed.** `media_count` is declared per revision; `post_media` is refused beyond it and on a deleted post; new coherence rule `revision_media_count_mismatch`. Regression test; probes re-run: refused |
| 3 | Medium | The guard tests did not cover findings 1 and 2 | **Fixed.** Two new tests. A test that passed for the wrong reason (nested transaction) was also corrected |
| 4 | Low | A phone number directly followed by other digits was missed | **Fixed.** Phone pattern also applied to the NFKC raw text with digit-group separators; tests added |
| 5 | Low | Harassment list false positives | "closer" → "loser" **fixed** (English words match whole words only). 废物利用 / 傻瓜相机 **accepted** under L-M9-4: approvable with a recorded false-positive finding |
| 6 | Low | The feed cursor accepted impossible dates | **Fixed** (round-trip check); test added |
| 7 | Low | Notification target-state checks and replies to non-visible parents were looser than the plan | Replies to a non-visible parent **fixed**; test added. The notification target-state preconditions are **deferred to the Batch 2 store**, which writes notices in the event's own transaction. The structural kind-shape and deduplication guards remain |
| 8 | Low | The `demo_reset` audit does not record an M09 checksum (§E.3) | **Deviation D-M9-B1-1, proposed.** The accepted `m08-reset.test.ts:83` pins the exact audit keys, and changing it is not authorized. The M09 checksum is verified inside the reset transaction; it is not recorded |

### 1.7 Proposed deviations and limitations (for ACC-M09-B1)

**Proposed deviations:**
- **D-M9-B1-1:** the reset audit records no M09 checksum (finding 8).
- **D-M9-B1-2:** catalogue seeding uses a transaction-scoped `meta` marker instead of the maintenance lock outside reset (§1.3).
- **D-M9-B1-3:** two declared-count columns (`media_authorizations.asset_count`, `post_revisions.media_count`) were added to the §E.1 table shapes to make the pin set and the revision media structural.

**Limitations:** no new limitation. L-M9-4 covers the residual false positives and evasion.

**Still binding:** L-M9-1…9 (**L-M9-5 OPEN**); **L-M8-17 OPEN**; L-M8-16 unresolved; **L-B2-2 OPEN**; B1-L10/B1-L11 unresolved; O-05/O-06 OPEN; M01 AC8 PENDING; OD-M9-42 unresolved; OD-M9-46 open until 12-08; CR-011 (independent human review not performed).

**NOT authorized:** Batch 2 or 3; M10, redesign, rewards, deployment; a PR, a merge or any change to `main`; any access to the owner's Windows installations, databases or backups.

**STOP for ACC-M09-B1.**
