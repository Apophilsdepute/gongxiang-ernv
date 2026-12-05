# M10 Batch 1 report

## 0. T0 report (AUTH-M10-B1-T0, 2026-12-04, Beijing time)

**Status: T0 COMPLETE — STOPPED AT THE T0 GATE FOR AUTH-M10-B1. NO BATCH 1 IMPLEMENTATION. NOTHING FROM THE DRY RUN IS COMMITTED.** This section is documentation only. The commit that adds it is the proposed Batch 1 rollback point.

### 0.1 Baseline

- Plan accepted: ACC-M10-PLAN on the planning checkpoint `22245a0` (`22245a0887b84da3454aca0809d9f4ffa87209df`); plan CI `47286008839` **passed on attempt 1** (Linux Vitest and Playwright; Windows unit; smoke skipped on push). `main` = `5c97471` (unchanged).
- Local preflight on `22245a0` in a disposable worktree: `npm ci`, typecheck passed; Vitest **2365/2365** (128 files).
- Dispositions and the eight clarifications are recorded in `M10_PLAN.md` §K and §Q.

### 0.2 Dry-run method (disposable; discarded)

A detached worktree of `22245a0` in the session scratch directory received a minimal but realistic fixture-v10 skeleton:
- `FIXTURE_V10_VERSION` current; three skeleton STRICT M10 tables with guards (`favorites` with the §Q.1 partial unique indexes, `enforcement_actions`, `account_notices`); `V10_TABLES`; `FIXTURE_TABLES` 50 → 53 (skeleton count; the real count is fixed by the Batch 1 table list);
- a **frozen** `PERSONAS_BASE` (the seven fixture-v1…v9 personas) plus `p-moderator-2` with its seed rows (`personas`, `account_status`, `mock_verifications` phone and identity, `role_grants` moderator, one `member_handles` row);
- the v9→v10 step in `upgrade.ts` (verified backup, closed-world `v10SchemaProblems`, unchanged-rows check, audit), `VERSION_ORDER`, `assertV10Structure`, `dumpM10Tables`, the M10 reset checksum set, the four i18n reset strings;
- `M10_OWNED` exclusions in the v7 and v8 closed-world checks; a new `fixtureV10Core()` (the fixture-v6 table set of the current fixture);
- `NOTIFICATION_TYPES`, `V7_SCHEMA` and `mock_notifications` **unchanged** (T0-Q2 Option B).

Verified in the skeleton: every historical fixture function, the M01 checksum and the v1…v9 schemas are unchanged (frozen persona list). Separately probed: an in-place `mock_notifications` CHECK rebuild (T0-Q2).

Then the full suites were run, every failing accepted assertion was recorded with file:line, and the suite was restored to green **using only the edits below** (applied bottom-up to clean files by a script; 0 mismatches).

### 0.3 Results

| Suite | Skeleton, before adaptations | After the enumerated adaptations |
|---|---|---|
| Typecheck | — | passed |
| Vitest | failures in the files listed in §0.5 | **2365/2365** |
| Playwright (mobile + desktop) | **432/432** (no e2e file edited) | **432/432** (unchanged) |
| Windows smoke subset (`@smoke`, mobile) | **36/36** (no impact) | 36/36 |

A first Playwright attempt failed all 432 before any test ran (the pinned Playwright version found no matching browser in the container); it was re-run with the container's preinstalled Chromium through the existing `PW_CHROMIUM_PATH` option. No repository file was changed for this. The Linux-only dry run does not exercise Windows; the smoke count is the `@smoke` mobile subset.

### 0.4 Totals

- **161 single-line edits on 160 lines in 26 accepted test files** (Vitest only).
- By category (`M10_PLAN.md` §I.4): **A = (a)** fixture-version constants 47; **B = (b)** migration-chain additions 35; **C = (c)** persona, handle and grant counts 6; **D = (d)** checksum and closed-world lists 47; **(e)** none (T0-Q2 Option B).
- **Outside the categories (need explicit approval):**
  - **G** chain preservation, 24: tests that compare all earlier rows exactly after opening a database through the chain now see the second moderator added by v9→v10. Each such comparison goes through `exceptV10Additions`, which removes exactly the second-moderator rows and **throws unless they equal `v10Seeds()`**, so every other row is still compared exactly (T0-Q3 removes these).
  - **F** frozen-list import, 2: the D5 fixture-v1 and fixture-v2 tests import `PERSONAS_BASE as PERSONAS` (T0-Q4).
  - **Support-helper edits, 4 files × 2 lines** (`tests/support/fixture-v5.ts`, `fixture-v6.ts`, `m08-fixture-v7.ts`, `m09-fixture-v8.ts`): an import and one `stripV10Additions(db)` call right after `BEGIN`, so the accepted strip-to-vN helpers also remove the M10 tables and the second-moderator rows (T0-Q6). New helper file `tests/support/m10-fixture-v9.ts` (already in the plan's allowlist).
- No assertion is weakened, no test removed, no timeout changed.

Legend for the table: **A (legend)** = current fixture label after the v9→v10 step. **B-index (legend)** = the audited upgrade events each move one position back after the added v9→v10 event. **D-core (legend)** = the current baseline of the fixture-v6 table set now includes the second moderator's rows (`fixtureV10Core()` = the fixture-v6 set of `fixtureV10()`). **G-chain (legend)** = chain preservation through the added v9→v10 step; only the exact second-moderator rows are excluded, checked against `v10Seeds()`. `⏎` marks an added line. Line numbers are those of `22245a0`.

### 0.5 Adaptation table

**`tests/integration/m07-migration.test.ts`** (8)

| # | Line | Old | New | Cat. | Justification |
|---|---|---|---|---|---|
| 1 | 85 | `'fixture-v9'` | `'fixture-v10'` | A | A (legend) |
| 2 | 203 | `'fixture-v9'` | `'fixture-v10'` | A | A (legend) |
| 3 | 144 | `.at(-3)` | `.at(-4)` | B | the v7 upgrade event is one position further back after the added v10 event |
| 4 | 90 | `expect(after[t], t).toEqual(r)` | `expect(exceptV10Additions(after)[t], t).toEqual(r)` | G | G-chain (legend) |
| 5 | 18 | `import { stripToFixtureV6 } from '../support/fixture-v6.ts';` | `import { stripToFixtureV6 } from '../support/fixture-v6.ts'; ⏎ import { exceptV10Additions } from '../support/m10-fixture-v9.ts';` | G | helper import (one added line) |
| 6 | 105 | `!f.startsWith('demo-fixture-v8-'))` | `!f.startsWith('demo-fixture-v8-') && !f.startsWith('demo-fixture-v9-'))` | B | the chain also writes the fixture-v9 backup of the v9→v10 step |
| 7 | 112 | `+ 3)` | `+ 4)` | B | one more audited upgrade event (v9→v10) |
| 8 | 113 | `events.at(-3)` | `events.at(-4)` | B | B-index (legend) |

**`tests/integration/m08-migration.test.ts`** (18)

| # | Line | Old | New | Cat. | Justification |
|---|---|---|---|---|---|
| 9 | 91 | `'fixture-v9'` | `'fixture-v10'` | A | A (legend) |
| 10 | 123 | `'fixture-v9'` | `'fixture-v10'` | A | A (legend) |
| 11 | 128 | `'fixture-v9'` | `'fixture-v10'` | A | A (legend) |
| 12 | 140 | `'fixture-v9'` | `'fixture-v10'` | A | A (legend) |
| 13 | 169 | `'fixture-v9'` | `'fixture-v10'` | A | A (legend) |
| 14 | 93 | `expect(earlierTables(dbFile())).toEqual(earlier)` | `expect(exceptV10Additions(earlierTables(dbFile()))).toEqual(earlier)` | G | G-chain (legend) |
| 15 | 95 | `expect(checksum(s.dumpM08Tables()))` | `expect(checksum(exceptV10Additions(s.dumpM08Tables())))` | G | M08 table checksum: the v10 step adds exactly one member handle (p-moderator-2) |
| 16 | 130 | `expect(checksum(s.dumpM08Tables()))` | `expect(checksum(exceptV10Additions(s.dumpM08Tables())))` | G | same as m08-migration:95 |
| 17 | 145 | `toHaveLength(3)` | `toHaveLength(4)` | B | a v6 database now also gets the fixture-v9 backup of the v9→v10 step |
| 18 | 146 | `'demo-fixture-v8']` | `'demo-fixture-v8', 'demo-fixture-v9']` | B | same as m08-migration:145 |
| 19 | 19 | `import { arrive, confirmedA } from '../support/visits.ts';` | `import { arrive, confirmedA } from '../support/visits.ts'; ⏎ import { exceptV10Additions } from '../support/m10-fixture-v9.ts';` | G | helper import (one added line) |
| 20 | 60 | `[...V8_TABLES, ...V9_TABLES]` | `[...V8_TABLES, ...V9_TABLES, ...V10_TABLES]` | D | the earlier-table set excludes the new M10 tables (closed-world list) |
| 21 | 12 | `V9_TABLES, v8MessagingSeeds }` | `V9_TABLES, V10_TABLES, v8MessagingSeeds }` | D | import |
| 22 | 152 | `'fixture-v9']` | `'fixture-v9', 'fixture-v10']` | B | one more audited step |
| 23 | 109 | `auditBefore + 2)` | `auditBefore + 3)` | B | one more audited upgrade event (v9→v10) |
| 24 | 154 | `ups.at(-2)` | `ups.at(-3)` | B | the v7→v8 event is one position further back |
| 25 | 110 | `events.at(-2)` | `events.at(-3)` | B | B-index (legend) |
| 26 | 111 | `events.at(-2)` | `events.at(-3)` | B | B-index (legend) |

**`tests/integration/m09-migration.test.ts`** (15)

| # | Line | Old | New | Cat. | Justification |
|---|---|---|---|---|---|
| 27 | 92 | `'fixture-v9'` | `'fixture-v10'` | A | A (legend) |
| 28 | 144 | `'fixture-v9'` | `'fixture-v10'` | A | A (legend) |
| 29 | 187 | `'fixture-v9'` | `'fixture-v10'` | A | A (legend) |
| 30 | 203 | `'fixture-v9'` | `'fixture-v10'` | A | A (legend) |
| 31 | 229 | `'fixture-v10', ` | `'fixture-v11', ` | A | unknown-version sentinel: fixture-v10 is now a known version; the next unknown one replaces it (no loss of coverage) |
| 32 | 194 | `['fixture-v8', 'fixture-v9']` | `['fixture-v8', 'fixture-v9', 'fixture-v10']` | B | the chain gains the v9→v10 audited step |
| 33 | 20 | `import { stripToFixtureV8 } from '../support/m09-fixture-v8.ts';` | `import { stripToFixtureV8 } from '../support/m09-fixture-v8.ts'; ⏎ import { exceptV10Additions } from '../support/m10-fixture-v9.ts';` | G | helper import (one added line) |
| 34 | 55 | `const earlierTables = (file: string) =>` | `const earlierTables = (file: string, v10 = false) =>` | G | opt-in flag for the post-chain comparison only (the before-snapshot stays exact) |
| 35 | 59 | `.filter((n) => !(V9_TABLES as readonly string[]).includes(n));` | `.filter((n) => !([...V9_TABLES, ...V10_TABLES] as readonly string[]).includes(n));` | D | earlier-table set excludes the M10 tables |
| 36 | 60 | `checksum({ [n]: db.prepare(`SELECT * FROM "${n}"`).all() })` | `checksum({ [n]: (v10 ? exceptV10Additions({ [n]: db.prepare(`SELECT * FROM "${n}"`).all() })[n] : db.prepare(`SELECT * FROM "${n}"`).all()) as never })` | G | G-chain (legend) |
| 37 | 13 | `import { V9_TABLES, v9CommunitySeeds }` | `import { V9_TABLES, V10_TABLES, v9CommunitySeeds }` | D | import |
| 38 | 93 | `expect(earlierTables(dbFile())).toEqual(before)` | `expect(earlierTables(dbFile(), true)).toEqual(before)` | G | G-chain (legend) |
| 39 | 102 | `toHaveLength(1)` | `toHaveLength(2)` | B | the chain also writes the fixture-v9 backup (files[0] stays the fixture-v8 backup) |
| 40 | 112 | `audits.at(-1)` | `audits.at(-2)` | B | B-index (legend) |
| 41 | 121 | `toHaveLength(1)` | `toHaveLength(2)` | B | the chain also writes the fixture-v9 backup on the next-open check of this scenario |

**`tests/integration/migration-v3.test.ts`** (17)

| # | Line | Old | New | Cat. | Justification |
|---|---|---|---|---|---|
| 42 | 97 | `'fixture-v9'` | `'fixture-v10'` | A | A (legend) |
| 43 | 156 | `'fixture-v9'` | `'fixture-v10'` | A | A (legend) |
| 44 | 223 | `'fixture-v9'` | `'fixture-v10'` | A | A (legend) |
| 45 | 242 | `'fixture-v9'` | `'fixture-v10'` | A | A (legend) |
| 46 | 292 | `fixtureV6()` | `fixtureV10Core()` | D | D-core (legend) |
| 47 | 11 | `fixtureV6, ` | `fixtureV6, fixtureV10Core, ` | D | import for the adapted baseline line(s) |
| 48 | 42 | `const m02DataOf = (file: string) =>` | `const m02DataOf = (file: string, v10 = false) =>` | G | opt-in flag for the post-chain comparison only |
| 49 | 44 | `checksum(Object.fromEntries(['personas', ...V2_TABLES].map((t) => [t, db.prepare(`SELECT * FROM ${t}`).all()]))),` | `checksum(((x) => (v10 ? exceptV10Additions(x) : x))(Object.fromEntries(['personas', ...V2_TABLES].map((t) => [t, db.prepare(`SELECT * FROM ${t}`).all()])))),` | G | G-chain (legend) |
| 50 | 98 | `expect(m02DataOf(dbFile())).toBe(m02Before)` | `expect(m02DataOf(dbFile(), true)).toBe(m02Before)` | G | G-chain (legend) |
| 51 | 17 | `import { createM01Database } from '../support/m01-frozen.ts';` | `import { createM01Database } from '../support/m01-frozen.ts'; ⏎ import { exceptV10Additions } from '../support/m10-fixture-v9.ts';` | G | helper import |
| 52 | 232 | `'fixture-v9']` | `'fixture-v9', 'fixture-v10']` | B | one more audited step |
| 53 | 101 | `checksum({ [t]: dump[t] })` | `checksum({ [t]: exceptV10Additions(dump)[t] })` | G | G-chain (legend) |
| 54 | 116 | `auditBefore.n + 7)` | `auditBefore.n + 8)` | B | one more audited upgrade event |
| 55 | 117 | `events.at(-7)` | `events.at(-8)` | B | B-index (legend) |
| 56 | 118 | `events.at(-6)` | `events.at(-7)` | B | B-index (legend) |
| 57 | 119 | `events.at(-5)` | `events.at(-6)` | B | B-index (legend) |
| 58 | 120 | `events.at(-7)` | `events.at(-8)` | B | B-index (legend) |

**`tests/integration/migration-v4.test.ts`** (15)

| # | Line | Old | New | Cat. | Justification |
|---|---|---|---|---|---|
| 59 | 123 | `'fixture-v9'` | `'fixture-v10'` | A | A (legend) |
| 60 | 212 | `'fixture-v9'` | `'fixture-v10'` | A | A (legend) |
| 61 | 300 | `'fixture-v9'` | `'fixture-v10'` | A | A (legend) |
| 62 | 319 | `'fixture-v9'` | `'fixture-v10'` | A | A (legend) |
| 63 | 328 | `'fixture-v9'` | `'fixture-v10'` | A | A (legend) |
| 64 | 194 | `fixtureV6()` | `fixtureV10Core()` | D | D-core (legend) |
| 65 | 13 | `fixtureV6, ` | `fixtureV6, fixtureV10Core, ` | D | import for the adapted baseline line(s) |
| 66 | 307 | `'fixture-v9']` | `'fixture-v9', 'fixture-v10']` | B | one more audited step |
| 67 | 132 | `if (t === 'audit_events') now = now.slice(0, rows.length);` | `if (t === 'audit_events') now = now.slice(0, rows.length); ⏎       now = exceptV10Additions({ [t]: now })[t]!;` | G | G-chain (legend) (one added line) |
| 68 | 27 | `import { createM01Database } from '../support/m01-frozen.ts';` | `import { createM01Database } from '../support/m01-frozen.ts'; ⏎ import { exceptV10Additions } from '../support/m10-fixture-v9.ts';` | G | helper import |
| 69 | 309 | `fixtureV6()` | `fixtureV10Core()` | D | current baseline (account_status etc. include the second moderator) |
| 70 | 329 | `fixtureV6()` | `fixtureV10Core()` | D | D-core (legend) |
| 71 | 172 | `+ 6)` | `+ 7)` | B | one more audited upgrade event (v9→v10) |
| 72 | 174 | `events.at(-6)` | `events.at(-7)` | B | B-index (legend) |
| 73 | 175 | `events.at(-5)` | `events.at(-6)` | B | B-index (legend) |

**`tests/integration/migration-v6.test.ts`** (7)

| # | Line | Old | New | Cat. | Justification |
|---|---|---|---|---|---|
| 74 | 70 | `'fixture-v9'` | `'fixture-v10'` | A | A (legend) |
| 75 | 115 | `'fixture-v9'` | `'fixture-v10'` | A | A (legend) |
| 76 | 102 | `fixtureV6()` | `fixtureV10Core()` | D | D-core (legend) |
| 77 | 11 | `fixtureV6, ` | `fixtureV6, fixtureV10Core, ` | D | import for the adapted baseline line(s) |
| 78 | 77 | `!f.startsWith('demo-fixture-v8-'))` | `!f.startsWith('demo-fixture-v8-') && !f.startsWith('demo-fixture-v9-'))` | B | the chain also writes the fixture-v9 backup |
| 79 | 84 | `+ 4)` | `+ 5)` | B | one more audited upgrade event (v9→v10) |
| 80 | 85 | `events.at(-4)` | `events.at(-5)` | B | B-index (legend) |

**`tests/integration/migration.test.ts`** (10)

| # | Line | Old | New | Cat. | Justification |
|---|---|---|---|---|---|
| 81 | 69 | `'fixture-v9'` | `'fixture-v10'` | A | A (legend) |
| 82 | 124 | `'fixture-v9'` | `'fixture-v10'` | A | A (legend) |
| 83 | 309 | `'fixture-v9'` | `'fixture-v10'` | A | A (legend) |
| 84 | 101 | `toHaveLength(8)` | `toHaveLength(9)` | B | one more audited upgrade step (v9→v10) |
| 85 | 328 | `fixtureV6()` | `fixtureV10Core()` | D | D-core (legend) |
| 86 | 10 | `fixtureV6, ` | `fixtureV6, fixtureV10Core, ` | D | import for the adapted baseline line(s) |
| 87 | 72 | `expect(checksum({ [t]: tables[t] }), t)` | `expect(checksum({ [t]: exceptV10Additions(tables)[t] }), t)` | G | G-chain (legend) |
| 88 | 311 | `expect(checksum({ [t]: tables[t] }), t)` | `expect(checksum({ [t]: exceptV10Additions(tables)[t] }), t)` | G | G-chain (legend) |
| 89 | 16 | `import { stripToFixtureV5 } from '../support/fixture-v5.ts';` | `import { stripToFixtureV5 } from '../support/fixture-v5.ts'; ⏎ import { exceptV10Additions } from '../support/m10-fixture-v9.ts';` | G | helper import |
| 90 | 85 | `'fixture_upgrade', 'fixture_upgrade']` | `'fixture_upgrade', 'fixture_upgrade', 'fixture_upgrade']` | B | one more audited upgrade event (nine steps v1→v10) |

**`tests/integration/rollback-compat.test.ts`** (3)

| # | Line | Old | New | Cat. | Justification |
|---|---|---|---|---|---|
| 91 | 116 | `'fixture-v9'` | `'fixture-v10'` | A | A (legend) |
| 92 | 119 | `fixtureV6()` | `fixtureV10Core()` | D | D-core (legend) |
| 93 | 10 | `fixtureV6 }` | `fixtureV6, fixtureV10Core }` | D | import |

**`tests/integration/server.test.ts`** (1)

| # | Line | Old | New | Cat. | Justification |
|---|---|---|---|---|---|
| 94 | 37 | `'fixture-v9'` | `'fixture-v10'` | A | A (legend) |

**`tests/integration/ops.test.ts`** (5)

| # | Line | Old | New | Cat. | Justification |
|---|---|---|---|---|---|
| 95 | 70 | `'fixture-v9'` | `'fixture-v10'` | A | A (legend) |
| 96 | 148 | `'fixture-v9'` | `'fixture-v10'` | A | A (legend) |
| 97 | 73 | `toHaveLength(7)` | `toHaveLength(8)` | C | OPS lists eight personas (OD-M10-21; predicted in M10_PLAN §E.2) |
| 98 | 149 | `fixtureV6()` | `fixtureV10Core()` | D | D-core (legend) |
| 99 | 4 | `import { fixtureV6 }` | `import { fixtureV10Core }` | D | import (fixtureV6 no longer used in this file) |

**`tests/integration/store-v2.test.ts`** (5)

| # | Line | Old | New | Cat. | Justification |
|---|---|---|---|---|---|
| 100 | 188 | `'fixture-v9'` | `'fixture-v10'` | A | A (legend) |
| 101 | 29 | `fixtureV6()` | `fixtureV10Core()` | D | D-core (legend) |
| 102 | 7 | `fixtureV6, ` | `fixtureV6, fixtureV10Core, ` | D | import for the adapted baseline line(s) |
| 103 | 30 | `'fixture-v9'` | `'fixture-v10'` | A | A (legend) |
| 104 | 189 | `fixtureV6()` | `fixtureV10Core()` | D | D-core (legend) |

**`tests/integration/store-v3.test.ts`** (8)

| # | Line | Old | New | Cat. | Justification |
|---|---|---|---|---|---|
| 105 | 185 | `'fixture-v9'` | `'fixture-v10'` | A | A (legend) |
| 106 | 31 | `toHaveLength(50)` | `toHaveLength(53)` | D | three M10 tables join FIXTURE_TABLES (dry-run skeleton count; the real count is fixed by the Batch 1 table list) |
| 107 | 195 | `fixtureV6()` | `fixtureV10Core()` | D | D-core (legend) |
| 108 | 8 | `fixtureV6, ` | `fixtureV6, fixtureV10Core, ` | D | import for the adapted baseline line(s) |
| 109 | 76 | `granted_at: FIXTURE_TIME }]` | `granted_at: FIXTURE_TIME }, { persona_id: 'p-moderator-2', role: 'moderator', origin: 'fixture_seed', granted_at: FIXTURE_TIME }]` | C | one more seeded moderator grant (OD-M10-21); p-moderator unchanged |
| 110 | 32 | `fixtureV6()` | `fixtureV10Core()` | D | D-core (legend) |
| 111 | 186 | `fixtureV6()` | `fixtureV10Core()` | D | D-core (legend) |
| 112 | 33 | `'fixture-v9'` | `'fixture-v10'` | A | A (legend) |

**`tests/integration/store-v4.test.ts`** (7)

| # | Line | Old | New | Cat. | Justification |
|---|---|---|---|---|---|
| 113 | 310 | `'fixture-v9'` | `'fixture-v10'` | A | A (legend) |
| 114 | 61 | `toHaveLength(50)` | `toHaveLength(53)` | D | same as store-v3:31 |
| 115 | 336 | `t === 'orders' ? added.orders : t === 'order_screenings' ? added.order_screenings : []` | `t === 'orders' ? added.orders : t === 'order_screenings' ? added.order_screenings : t === 'role_grants' ? fixtureV10Core().role_grants.slice(1) : []` | C | v10 adds one role grant on top of the frozen v3 rows |
| 116 | 15 | `fixtureV4, fixtureV6,` | `fixtureV4, fixtureV6, fixtureV10Core,` | D | import for the adapted line 336 |
| 117 | 62 | `fixtureV6()` | `fixtureV10Core()` | D | D-core (legend) |
| 118 | 63 | `'fixture-v9'` | `'fixture-v10'` | A | A (legend) |
| 119 | 311 | `fixtureV6()` | `fixtureV10Core()` | D | D-core (legend) |

**`tests/integration/m08-reset.test.ts`** (6)

| # | Line | Old | New | Cat. | Justification |
|---|---|---|---|---|---|
| 120 | 45 | `'fixture-v9'` | `'fixture-v10'` | A | A (legend) |
| 121 | 46 | `expect(checksum(store.dumpM08Tables()))` | `expect(checksum(exceptV10Additions(store.dumpM08Tables())))` | G | reset restores the v10 handle too; compare the M08 seeds exactly plus the checked addition |
| 122 | 47 | `fixtureV6()` | `fixtureV10Core()` | D | D-core (legend) |
| 123 | 10 | `import { fixtureV6, ` | `import { fixtureV6, fixtureV10Core, ` | D | import |
| 124 | 10 | `} from '../../src/domain/fixture.ts';` | `} from '../../src/domain/fixture.ts'; ⏎ import { exceptV10Additions } from '../support/m10-fixture-v9.ts';` | G | helper import (one added line) |
| 125 | 54 | `'fixture-v9'` | `'fixture-v10'` | A | A (legend) |

**`tests/integration/m09-reset.test.ts`** (2)

| # | Line | Old | New | Cat. | Justification |
|---|---|---|---|---|---|
| 126 | 33 | `'fixture-v9'` | `'fixture-v10'` | A | A (legend) |
| 127 | 38 | `'fixture-v9'` | `'fixture-v10'` | A | reset audit detail names the current fixture |

**`tests/unit/domain.test.ts`** (4)

| # | Line | Old | New | Cat. | Justification |
|---|---|---|---|---|---|
| 128 | 30 | `'fixture-v9'` | `'fixture-v10'` | A | A (legend) |
| 129 | 7 | `import { PERSONAS } from` | `import { PERSONAS_BASE as PERSONAS } from` | F | the D5 test is about the frozen fixture-v1 personas; it now reads the frozen list (alternative: bump 7→8 and 6→7 and rename the describe) |
| 130 | 32 | `Object.keys(fixtureV9())` | `Object.keys(fixtureV10())` | D | the current fixture function lists every FIXTURE_TABLES key, the M10 tables included |
| 131 | 6 | `fixtureV9 }` | `fixtureV9, fixtureV10 }` | D | import |

**`tests/unit/m09-domain.test.ts`** (2)

| # | Line | Old | New | Cat. | Justification |
|---|---|---|---|---|---|
| 132 | 25 | `'fixture-v9'` | `'fixture-v10'` | A | A (legend) |
| 133 | 27 | `toHaveLength(50)` | `toHaveLength(53)` | D | three M10 tables (skeleton count) |

**`tests/unit/m04-client.test.ts`** (2)

| # | Line | Old | New | Cat. | Justification |
|---|---|---|---|---|---|
| 134 | 83 | `'fixture-v9'` | `'fixture-v10'` | A | A (legend) |
| 135 | 84 | `'fixture-v9'` | `'fixture-v10'` | A | English reset notice names the current fixture |

**`tests/integration/migration-v5.test.ts`** (11)

| # | Line | Old | New | Cat. | Justification |
|---|---|---|---|---|---|
| 136 | 209 | `'fixture-v9']` | `'fixture-v9', 'fixture-v10']` | B | the chain gains one audited step (v9→v10) |
| 137 | 166 | `fixtureV6()` | `fixtureV10Core()` | D | D-core (legend) |
| 138 | 264 | `fixtureV6()` | `fixtureV10Core()` | D | D-core (legend) |
| 139 | 11 | `fixtureV6, ` | `fixtureV6, fixtureV10Core, ` | D | import for the adapted baseline line(s) |
| 140 | 120 | `expect(rowsAfter[t], t)` | `expect(exceptV10Additions(rowsAfter)[t], t)` | G | G-chain (legend) |
| 141 | 27 | `import { createM01Database } from '../support/m01-frozen.ts';` | `import { createM01Database } from '../support/m01-frozen.ts'; ⏎ import { exceptV10Additions } from '../support/m10-fixture-v9.ts';` | G | helper import |
| 142 | 210 | `fixtureV6()` | `fixtureV10Core()` | D | D-core (legend) |
| 143 | 128 | `!f.startsWith('demo-fixture-v8-'))` | `!f.startsWith('demo-fixture-v8-') && !f.startsWith('demo-fixture-v9-'))` | B | the chain also writes the fixture-v9 backup |
| 144 | 138 | `+ 5)` | `+ 6)` | B | one more audited upgrade event |
| 145 | 139 | `events.at(-5)` | `events.at(-6)` | B | B-index (legend) |
| 146 | 140 | `events.at(-5)` | `events.at(-6)` | B | B-index (legend) |

**`tests/integration/m08-social-api.test.ts`** (1)

| # | Line | Old | New | Cat. | Justification |
|---|---|---|---|---|---|
| 147 | 164 | `toHaveLength(5)` | `toHaveLength(6)` | C | one more member handle (p-moderator-2) in the directory |

**`tests/integration/m08-sql-guards.test.ts`** (1)

| # | Line | Old | New | Cat. | Justification |
|---|---|---|---|---|---|
| 148 | 86 | `.toBe(6)` | `.toBe(7)` | C | one handle per account; one more account |

**`tests/integration/bookings-store.test.ts`** (2)

| # | Line | Old | New | Cat. | Justification |
|---|---|---|---|---|---|
| 149 | 413 | `fixtureV6()` | `fixtureV10Core()` | D | D-core (legend) |
| 150 | 409 | `{ fixtureV6 }` | `{ fixtureV6, fixtureV10Core }` | D | import for the adapted baseline line(s) |

**`tests/integration/ops-m02.test.ts`** (3)

| # | Line | Old | New | Cat. | Justification |
|---|---|---|---|---|---|
| 151 | 343 | `fixtureV6()` | `fixtureV10Core()` | D | D-core (legend) |
| 152 | 4 | `fixtureV6 }` | `fixtureV6, fixtureV10Core }` | D | import for the adapted baseline line(s) |
| 153 | 86 | `fixtureV2().personas` | `fixtureV10Core().personas` | C | the OPS account list is the current persona list (one more account) |

**`tests/integration/store.test.ts`** (3)

| # | Line | Old | New | Cat. | Justification |
|---|---|---|---|---|---|
| 154 | 25 | `fixtureV6()` | `fixtureV10Core()` | D | D-core (legend) |
| 155 | 7 | `fixtureV6 }` | `fixtureV6, fixtureV10Core }` | D | import for the adapted baseline line(s) |
| 156 | 27 | `'fixture-v9'` | `'fixture-v10'` | A | A (legend) |

**`tests/integration/reset.test.ts`** (4)

| # | Line | Old | New | Cat. | Justification |
|---|---|---|---|---|---|
| 157 | 12 | `fixtureV6()` | `fixtureV10Core()` | D | D-core (legend) |
| 158 | 6 | `{ fixtureV6 }` | `{ fixtureV10Core }` | D | import for the adapted baseline line |
| 159 | 35 | `'fixture-v9'` | `'fixture-v10'` | A | A (legend) |
| 160 | 41 | `'fixture-v9'` | `'fixture-v10'` | A | reset audit detail |

**`tests/unit/fixture-v2.test.ts`** (1)

| # | Line | Old | New | Cat. | Justification |
|---|---|---|---|---|---|
| 161 | 12 | `import { PERSONAS } from` | `import { PERSONAS_BASE as PERSONAS } from` | F | the frozen fixture-v2 test derives its account list from the frozen persona list |

### 0.6 Findings and questions for AUTH-M10-B1

- **T0-Q1 — accepted OPS account-status route.** `POST /api/ops/account-status` (`src/server/routes/ops-m02.ts:70`) has no generation binding (inherited M02 contract). **Recommendation:** keep its contract; it writes through the ledger (§Q.5). New M10 OPS enforcement controls use `operatorGeneration`. Owner confirmation needed.
- **T0-Q2 — review notices and `mock_notifications`.** Extending the type CHECK needs a table rebuild that, measured in the dry run, fails at COMMIT with foreign keys on (the deferred FK counter from the implicit delete of `DROP TABLE`), works only with `PRAGMA foreign_keys=OFF` before `BEGIN` plus `legacy_alter_table=ON`, changes the stored table SQL to a quoted name, and moves the table out of the v7 closed-world check into the v10 check. `V7_SCHEMA` would also need a frozen `V7_NOTIFICATION_TYPES`. **Recommendation, Option B:** booking-bound review notices go into `account_notices` with a nullable booking reference, projected into the services category; `NOTIFICATION_TYPES`, `V7_SCHEMA` and `mock_notifications` stay untouched; category (e) is unused; `src/domain/visits.ts` leaves the Batch 1 allowlist. This amends OD-M10-26. Option A (as planned) needs another dry run of its (e) and closed-world edits before approval.
- **T0-Q3 — second moderator in upgraded databases.** Adding `p-moderator-2` in the v9→v10 migration causes the 24 G edits. Alternative: seed it only in fresh and reset databases; an upgraded database then lacks the second moderator until reset, and appeals stay pending in it. Not measured. **Recommendation:** keep the migration seed (W1 upgrade path behaves like a fresh database) and approve the G edits.
- **T0-Q4 — frozen persona list in the D5 tests.** **Recommendation:** F (import `PERSONAS_BASE`; the tests are about the frozen fixture-v1/v2 personas). Alternative: bump 7→8 and 6→7 and rename the describe.
- **T0-Q5 — `store.setAccountStatus` and raw `account_status` writes.** 29 call sites (OPS route, `db.ts`, 16 test files, the `bookings-http.ts`/`visits-http.ts` support helpers) and three raw `UPDATE account_status` lines in `m07-sql-guards.test.ts` (123, 125, 413). **Recommendation:** `setAccountStatus` keeps its signature and writes through the ledger (`ops_simulated` impose; `active` lifts only `ops_simulated`), so these callers stay unchanged. The raw updates bypass the ledger; whether recomputation must tolerate them is a Batch 2 T0 item, reported then. The v3/v4/v5 migration tests restrict `p-community` in older databases; the v9→v10 step converts an existing `restricted` row into an `ops_simulated` ledger action (not in the skeleton; Batch 1 adds it with a test).
- **T0-Q6 — support-helper edits** (§0.4), outside the pre-approved categories.
- **Production additions found by the dry run (inside the Batch 1 allowlist):** `fixtureV10Core()`, `PERSONAS_BASE`, the `M10_OWNED` exclusions in `upgrade.ts`; the routes `ops.ts`, `ops-m02.ts` and `access.ts` list the second moderator automatically through `PERSONAS` (no route change).
- **Invariant reference** corrected in the plan: §C.6 "(I-18)" → "(I-12)".

### 0.7 Rollback point and next gate

- Rollback point: the commit that adds this section.
- **Next:** AUTH-M10-B1 approves (or amends) the 161 edits, the G, F and support-helper edits, and T0-Q1…Q6. Batch 1 T1 starts only then. The dry-run worktree has been discarded.
- **Still binding:** all inherited limitations, including the unresolved Windows payment HTTP 500 (FC-B2-1; L-B2-2, B1-L10, L-M8-16), L-M9-5, L-M8-17, L-B2-2 OPEN, O-05/O-06 OPEN, M01 AC8 PENDING and the 30 s Windows default. CR-011 is not extended; CR-012 is classroom-only.
- **INDEPENDENT HUMAN REVIEW NOT PERFORMED — OPTIONAL FOR THE M10 CLASSROOM PROTOTYPE UNDER CR-012 — REQUIRED BEFORE REAL PUBLIC OPERATION.**

## 1. Batch 1 implementation report (AUTH-M10-B1, 2026-12-04, Beijing time)

### 1.1 Authorization and dispositions

- AUTH-M10-B1 accepted the T0 evidence (rollback point `c682c3a`, CI `47296252309` passed on attempt 1) and decided:
  - **T0-Q1:** the inherited M02 `POST /api/ops/account-status` contract is preserved within isolated classroom scope, with no extension of its authority. New M10 OPS operations require `operatorGeneration`. When the legacy endpoint writes through the ledger in Batch 2, its response must reflect the effective restriction (including `still_restricted`), and operator authority is rechecked after asynchronous body parsing. The inherited generation-binding limitation is recorded as **L-M10-B1-1**.
  - **T0-Q2 = Option B:** review notices use `account_notices`. `NOTIFICATION_TYPES`, `mock_notifications`, `V7_SCHEMA` and the historical checks are unchanged, `src/domain/visits.ts` is not modified, and OD-M10-26 is amended (`M10_PLAN.md` §F.2, §K, §I.1, §Q.7).
  - **T0-Q3:** the second moderator `p-moderator-2` (复核员 孙老师) is seeded at migration, fresh installation and reset.
  - **T0-Q4:** the frozen historical persona list is preserved as `PERSONAS_BASE`.
  - **T0-Q5:** `setAccountStatus` keeps its signature and is ledger-backed. The three raw `UPDATE account_status` lines in `m07-sql-guards.test.ts` are a Batch 2 T0 item.
  - **T0-Q6:** the four support-helper edits and the new `tests/support/m10-fixture-v9.ts`.

### 1.2 Delivered (allowlist: `M10_PLAN.md` §I.1 Batch 1 as reconciled in §Q.7 and amended by T0-Q2)

| File | Change |
|---|---|
| `src/domain/enforcement.ts` (new) | Ledger vocabulary. Composition (`deriveAccountStatus`: restricted iff any active action; reported by precedence suspension > temporary > OPS, then latest). Activity, appeal window and deadline, temporary bound, incident subject attribution, 7-day deduplication, qualification, relationship clusters, threshold and 30-day cooldown, emergency non-stacking, reversal outcome. Account-notice kinds. |
| `src/domain/reviews.ts` (new) | Review vocabulary and tags, validation, the exact transition graph, the review-privacy screen `review-privacy-v1`, screening precedence (prohibited → refused; privacy → held), window and pause, double-blind release, the public threshold (≥ 3). |
| `src/domain/repeat.ts` (new) | Favorite scope and visibility, plan vocabulary and validation, the derived instance state (one source of truth), the outstanding rule, plan-end effect, slot dates, automatic end. |
| `src/domain/personas.ts` | `PERSONAS_BASE` (frozen, v1–v9) + `V10_PERSONAS`. |
| `src/domain/fixture.ts` | `fixture-v10`, `V10_TABLES` (13), `V10_EXTENDED_TABLES`, `v10Seeds`, `v10EmptyTables`, `fixtureV10`, `fixtureV10Core`. `fixtureV1`…`fixtureV9` unchanged. |
| `src/store/schema.ts` | `V10_SCHEMA`, as described below, plus `DELETE_ORDER`, `insertFixture` (M10 rows refused unless empty) and `M10_COHERENCE_SQL`. |
| `src/store/upgrade.ts` | `upgradeFixtureV9ToV10`, `v10SchemaProblems` (closed world) and the M10 exclusion in the v7/v8/v9 checks. |
| `src/store/db.ts` | `VERSION_ORDER`, the v9→v10 step, `assertV10Structure`, M10 coherence on every open, fresh seed at v10, `dumpM10Tables`, and the ledger-backed `setAccountStatus`. |
| `src/store/reset.ts` | M10 tables restored empty; M10 checksum and coherence verified. |
| `src/client/i18n.ts` | The four reset strings (`fixture-v9` → `fixture-v10`). |

`V10_SCHEMA` contains:
- 13 STRICT tables;
- 4 partial unique indexes: `fv_active_self`, `fv_active_mgr`, `one_open_review_report`, `one_emergency_action_per_booking`;
- 39 guard triggers.

**Final table inventory:**
- **63 fixture tables** (`FIXTURE_TABLES`; 50 inherited + 13 new). The three count assertions approved as `53` at T0 use **63** (`store-v3.test.ts:31`, `store-v4.test.ts:61`, `m09-domain.test.ts:27`).
- **67 tables** in a fixture-v10 database: the 63 plus `meta`, `audit_events`, `maintenance_lock` and `sqlite_sequence`.
- The new tables, parents first: `favorites`, `rebook_links`, `recurring_plans`, `recurring_instances`, `booking_reviews`, `review_decisions`, `review_reports`, `risk_signals`, `enforcement_actions`, `enforcement_reviews`, `appeals`, `enforcement_lifts`, `account_notices`.

**Migration v9→v10:**
1. The unchanged v7, v8 and v9 checks run, then the M07–M09 coherence check.
2. A verified backup is written; then `BEGIN IMMEDIATE` and a fingerprint re-check.
3. The upgrade refuses leftover M10 rows and a pre-existing `p-moderator-2`.
4. Schema creation, then an early closed-world check.
5. The seeds are inserted. Every inherited `account_status = 'restricted'` row is converted into an `ops_simulated` action with origin `migration`, keeping its reason code and `since`; `account_status` itself is unchanged.
6. Final checks: exact preservation of every earlier row (extended tables = before + the exact seeds), exact M10 counts, foreign keys, M07–M10 coherence.
7. Version, backup metadata and one audit event (`inherited_restrictions_converted`), then `COMMIT`.

**Ledger-backed `setAccountStatus` (T0-Q5):**
- `restricted` appends one `ops_simulated` action at demo time (`starts_at = created_at`).
- `active` writes `ops_clear` lifts for that subject's unlifted `ops_simulated` actions only.
- The stored row is then derived: when nothing else is active it equals the inherited upsert exactly (status, reason, `since`); otherwise it stays `restricted` with the winning action's reason and start.
- The write is atomic: it runs in a SAVEPOINT, so it also nests in a caller's transaction.

### 1.3 Accepted tests (exact dispositions)

- **The 161 approved edits** were applied verbatim from §0.5, with exactly two mechanical substitutions:
  - the helper path became `../support/m10-fixture-v9.ts` (the plan's allowlisted name);
  - the three skeleton counts became `63`.
- **Verification:** every one of the 26 files was reproduced byte for byte from `c682c3a` plus the listed edits.
- **The four support-helper edits** (§0.4) are applied: each adds +2 lines (an import, and `stripV10Additions(db)` after `BEGIN`).
- No other accepted test, and no Playwright spec, is changed.

`exceptV10Additions`:
- identifies the second moderator's rows in the five extended tables;
- **throws unless they equal `v10Seeds()` exactly**, once each (missing, duplicated, modified or extra rows refused);
- removes only them.

`stripV10Additions` is idempotent on an already-stripped file (accepted tests strip the same file twice) and refuses a partial state.

### 1.4 New tests (72)

| File | Tests | Covers |
|---|---:|---|
| `tests/unit/m10-domain.test.ts` | 16 | composition and non-interference, appeal window, attribution, deduplication, clusters, cooldown, emergency non-stacking; review validation, privacy screen and precedence, transitions, release; favorite visibility; every derived instance state; plan rules |
| `tests/integration/m10-sql-guards.test.ts` | 14 | nullable favorite uniqueness (self vs manager scope), tombstones, authority, delete guard; ledger CHECKs (72 h bound, appeal deadline, suspension evidence, origin), append-only, insert-once lifts and lift bases; `setAccountStatus` composition (clearing OPS never lifts a temporary restriction), atomicity (failure and caller rollback), demo-clock basis, non-account refusal |
| `tests/integration/m10-migration.test.ts` | 39 | see below |
| `tests/integration/m10-reset.test.ts` | 3 | M10 tables restored empty, second moderator kept, coherence and checksum; a leftover M10 row and an incoherent restore abort, unchanged |

`m10-migration.test.ts` covers:
- preservation, the exact seed, conversion (including a non-ISO inherited `since`), the backup and the audit event;
- injected faults at three points, a corrupt backup, leftover tables, a pre-existing second moderator, an over-long inherited reason code (review L2), and a future-dated inherited `since` cleared with a lift dated now (review L3);
- tampered and incoherent fixture-v9 databases refused before any backup;
- the v8→v9→v10 chain;
- a fresh database, eight fixture-v10 tamper and coherence refusals, unknown versions, a mislabelled file and a non-demo file;
- the negative tests of `exceptV10Additions` and the strip helper (missing, duplicated, modified or extra seeded rows; changed, missing or added historical rows still detected; partial strip refused).

**Historical preservation, checked directly against `c682c3a`:**
- `fixtureV1()`…`fixtureV9()` checksums are identical.
- `BASE_SCHEMA` and `V2_SCHEMA`…`V9_SCHEMA` are identical strings.
- The first 50 `FIXTURE_TABLES` are identical.
- `src/domain/visits.ts`, `mock_notifications` and every route are unchanged.

### 1.5 Deviations (for ACC-M10-B1)

- **D-M10-B1-1:** `setAccountStatus` is ledger-backed in Batch 1, not Batch 2 (§Q.7 listed it under Batch 2). The M10 coherence rule is checked on every fixture-v10 open, and accepted tests restrict accounts through this function. Without the ledger write, a restricted account would have no action and the database would be refused. `db.ts` is in the Batch 1 allowlist.
- **D-M10-B1-2:** action activity is not gated on `starts_at`. No action is future-dated, and an inherited migration action keeps its historical `since` text, which need not parse. The SQL `starts_at` CHECK accepts any text only for origin `migration`.
- **D-M10-B1-3:** the appeal deadline of an M09 `content_decisions` removal is computed as `created_at + 14 days` in the guard. The accepted M09 table gains no column.
- **D-M10-B1-4:** the SQL outstanding-sibling guard of recurring instances ignores slot passage (fail-closed: an expired-but-open offer still blocks the next one until its proposal lapses).
- **D-M10-B1-5:** the helper negative tests live in `m10-migration.test.ts`, so that no test file outside the allowlist is added.

### 1.6 Limitations

- **L-M10-B1-1 (T0-Q1):** the inherited OPS account-status route has no generation binding (M02 contract, L-M8-15 scope). Classroom only.
- **L-M10-3:** an expired temporary action keeps `account_status = 'restricted'` until recomputation (Batch 2 sweep). This is fail-closed and tolerated by the coherence rule.
- **Batch 2 T0 item:** the raw `UPDATE account_status` lines in `m07-sql-guards.test.ts` bypass the ledger (T0-Q5). They pass in Batch 1 because the M10 coherence rule runs at open, reset and migration, and these tests never reopen the database after the raw write.
- All inherited limitations remain binding.

### 1.7 Independent AI code/security review (one focused review, CR-012)

The review was read-only, with scratch experiments on disposable databases. **No Critical, High or Medium findings.** All Lows were fixed with regression tests:

| Finding | Disposition |
|---|---|
| **L1:** the coherence rule's demo "now" ignored the persisted high-water mark, unlike the store's writes. | **Fixed.** `DEMO_NOW_SQL` = max(wall + offset, high-water). Test in `m10-sql-guards`. |
| **L2:** an inherited reason code longer than 200 characters failed the upgrade on a bare CHECK. | **Fixed.** Explicit refusal before any write; the database is unchanged and the verified backup kept. Test. |
| **L3:** clearing a converted restriction whose inherited `since` lies in the future wrote a future-dated lift. | **Fixed.** A migration action's lift is dated now. Test. |
| **L4:** `origin = 'migration'` was not limited to the upgrade. | **Fixed.** `ea_insert_guard` refuses it unless the database is still labelled `fixture-v9` (only inside the conversion). Test. |
| **L5:** a savepoint cleanup error could hide the original error after a full-transaction rollback. | **Fixed.** Cleanup only while a transaction is open; the original error is always rethrown. |
| **I1:** mixed time sources (migration `created_at` is wall time; the OPS route's injected `now()` versus `demoNowMs`). | Display only; no guard compares them. Carried to Batch 2 T0. |
| **I2:** the stored reason and the OPS response can differ from the ledger when another action is active. | Not reachable in Batch 1, where only OPS actions exist. Batch 2 implements T0-Q1 (`still_restricted`) and recomputation. |

### 1.8 Evidence and next gate

- Tested code `5b3174b`. Local: typecheck and build passed; Vitest 2437/2437 (2365 accepted + 72 new); Playwright 432/432 (both projects; no accepted Playwright edit).
- Push CI `47332418980` on `5b3174b`: **passed on attempt 1** (Linux Vitest and Playwright; Windows unit; Windows smoke skipped on push).
- `main` = `5c97471` (unchanged). No PR, no merge.
- **STOP for ACC-M10-B1.** Batch 2 and 3, rewards, redesign, external integration and deployment are not authorized. All inherited limitations and CR-012 remain binding.
- **INDEPENDENT HUMAN REVIEW NOT PERFORMED — OPTIONAL FOR THE M10 CLASSROOM PROTOTYPE UNDER CR-012 — REQUIRED BEFORE REAL PUBLIC OPERATION.**
