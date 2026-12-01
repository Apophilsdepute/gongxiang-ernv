# M08 Batch 1 report — social messaging foundations

**Status (2026-12-02, Beijing time): T0 CHECKPOINT — AUTHORIZED (AUTH-M08-B1), NOT ACCEPTED.** This report grows with each checkpoint. It is presented for ACC-M08-B1 only after T3 and every gate are complete.

**INDEPENDENT HUMAN REVIEW NOT PERFORMED — OPTIONAL FOR THE M08 CLASSROOM PROTOTYPE UNDER CR-010 — REQUIRED BEFORE REAL PUBLIC LAUNCH.**

---

## 0. T0 — governance and implementation preparation

### 0.1 Preflight (2026-12-02)

| Check | Expected | Observed |
|---|---|---|
| Remote `main` | `a4a6f87` | `a4a6f87027f4aeb3ccc36db3c36c9060eb09b097` ✔ |
| Feature branch head (local and remote) | `b5c1f99` | `b5c1f99c65840520ff31e064ef115fde93356bd9` ✔ |
| Working tree | clean | clean ✔ |
| Accepted plan present | `docs/engineering/M08_PLAN.md` | present ✔; OD-M8-ALL, CR-010 and IC-M8-1…8 in the decision log ✔ |
| Unexpected application changes | none | `git diff --name-only a4a6f87 b5c1f99` lists only the six documentation files ✔ |
| Toolchain | Node per `.nvmrc` (24.22.3) | The container default was Node 22.23.5. Node 24.22.3 was installed with the preinstalled nvm and dependencies with `npm ci` from the unchanged lockfile. No dependency change. |
| Local baseline | 1941 Vitest / 312 Playwright | typecheck ✔; Vitest **1941/1941** ✔; Playwright **312/312** ✔ (§0.7) |

**ACC-M08-PLAN-DOC** and **AUTH-M08-B1** are recorded in `docs/master/09_DECISION_LOG.md` and the four status documents in this T0 commit.

### 0.2 Final Batch 1 file allowlist (`M08_PLAN.md` §I.1)

**New application files:**
- `src/domain/messaging.ts`
- `src/domain/messaging-text.ts`
- `src/store/messaging.ts`
- `src/server/routes/messages.ts`

**Existing application files (bounded):**

| File | Bound |
|---|---|
| `src/store/schema.ts` | V8 schema, objects, fixture columns, delete order |
| `src/store/upgrade.ts` | `upgradeFixtureV7ToV8`, `v8SchemaProblems`; the v7 check taught to treat the exact M08 objects as expected |
| `src/store/db.ts` | Version order, open path, M08 dump and coherence |
| `src/store/reset.ts` | fixture-v8 and the M08 checksum |
| `src/domain/fixture.ts` | `FIXTURE_V8_VERSION`, `V8_TABLES`, `fixtureV8()` and seeds |
| `src/server/app.ts` | Route mount only |
| `src/server/routes/orders.ts` | `STATUS` map only |
| `src/client/i18n.ts` | Exactly the four reset-version strings |

**New tests and support files:**
- `tests/unit/messaging.test.ts`, `tests/unit/messaging-text.test.ts`;
- `tests/integration/m08-{migration,sql-guards,request-matrix,social-api,social-privacy,blocks,rate-limits,projections,concurrency,isolation,reset,no-network}.test.ts`;
- `tests/support/m08*.ts` (including `m08-fixture-v7.ts`, which builds a genuine fixture-v7 database from a fresh v8 one for the v7→v8 migration tests, and an `m08` race worker).

**Existing tests:** only the adaptations in §0.4. **Documentation:** the governance files and this report.

**Structural rule carried into T2:** every M08 index and trigger is defined **on an M08 table**. No M08 object is attached to an M01–M07 table, so dropping the six M08 tables removes every M08 object.

### 0.3 Checkpoint sequence and rollback points

| Step | Content | Rollback point |
|---|---|---|
| T0 | This governance commit; one push; its CI | `b5c1f99` |
| — | **Stop gate:** owner approval of the §0.5 helper edits | — |
| T1 | Pure domain plus unit tests (commit) | T0 commit |
| T2 | fixture-v8 schema, seeds, migration, closed world, coherence, reset; approved test adaptations (commit) | T1 commit |
| T3 | Social store plus HTTP API and integration suites (commit) | T2 commit |
| Reviews | Fresh AI code review and adversarial security review; fixes as separate commits | T3 commit |
| Gates | Local typecheck, full Vitest and Playwright, build, audit | — |
| CI | One push of the tested code → wait for completion → exactly one manual dispatch on the same SHA → wait → documentation push of this report | Tested code SHA |

Sequencing is strict because `ci.yml` uses `concurrency: ci-<ref>` with `cancel-in-progress: true`: a later push or dispatch on the branch would cancel an outstanding tested-code run.

### 0.4 Accepted-test adaptations, confirmed against the baseline (`b5c1f99` = `a4a6f87` for `tests/`)
Line numbers were verified at the baseline. Only the expected literal changes; every other expectation, setup and cleanup step is preserved.

**(a) End-state `'fixture-v7'` → `'fixture-v8'` (approved):**

| File | Lines |
|---|---|
| `tests/unit/domain.test.ts` | 30 |
| `tests/integration/server.test.ts` | 37 |
| `tests/integration/store.test.ts` | 27 |
| `tests/integration/store-v2.test.ts` | 30, 188 |
| `tests/integration/store-v3.test.ts` | 33, 185 |
| `tests/integration/store-v4.test.ts` | 63, 310 |
| `tests/integration/reset.test.ts` | 35, 41 |
| `tests/integration/ops.test.ts` | 70, 148 |
| `tests/integration/migration.test.ts` | 69, 124, 309 |
| `tests/integration/migration-v3.test.ts` | 97, 156, 223, 242 |
| `tests/integration/migration-v4.test.ts` | 123, 212, 300, 319, 328 |
| `tests/integration/migration-v6.test.ts` | 70, 115 |
| `tests/integration/rollback-compat.test.ts` | 116 |
| `tests/integration/m07-migration.test.ts` | 85, 203 |

**(b) Append `'fixture-v8'` to the complete upgrade-chain audit lists (approved):**

| File | Line |
|---|---|
| `tests/integration/migration-v3.test.ts` | 232 |
| `tests/integration/migration-v4.test.ts` | 307 |
| `tests/integration/migration-v5.test.ts` | 209 |

**(c) `FIXTURE_TABLES` count 29 → 35 (approved):** `tests/integration/store-v3.test.ts:31`, `tests/integration/store-v4.test.ts:61`.

**(d) Reset string `'fixture-v7'` → `'fixture-v8'` (approved):** `tests/unit/m04-client.test.ts:83`, `:84`.

**(e) Schema-mismatch messages — classification against the baseline (approved in principle; edited only if the T2 run confirms):**

| Test | Database under test | Planned action |
|---|---|---|
| `m07-sql-guards.test.ts:378, 379, 381, 383` (N19 table) | Fresh `openStore(dir)` → **genuinely v8** after M08 | `fixture-v7` → `fixture-v8` in the message pattern only; tamper SQL and refusal reason (`unexpected trigger sneaky`, `vst_cascade differs`, `ml_insert_guard differs`, `missing vs_update_guard`) unchanged |
| `m07-sql-guards.test.ts:553` | Fresh store → **v8** | Same |
| `proposals-sql-guards.test.ts:478` | Fresh store → **v8** | Same |
| `migration-v6.test.ts:167, 170, 172` | `openV6()` reopens a store upgraded to the latest version → **v8** | Same; `differs` / `missing` reasons unchanged |
| `m07-migration.test.ts:233` | A genuine v6 database whose **v6→v7 step** aborts | **Keeps `fixture-v7`** (historical construction) |
| `m07-cascade.test.ts:115` | Fresh → v8 | **No edit expected:** the pattern already accepts `missing vst_cascade`, which the v8 check keeps reporting |

**Additional adaptation discovered at T0 (reported, NOT edited; approval requested):**

`tests/unit/domain.test.ts:32` — `expect(Object.keys(fixtureV7()).sort()).toEqual([...FIXTURE_TABLES].sort())`.
- **Rationale:** the test asserts that *the current fixture* covers exactly `FIXTURE_TABLES`. With six M08 tables, `fixtureV7()` (frozen) no longer equals the current fixture.
- **Proposed change:** `fixtureV7()` → `fixtureV8()` in that one expression, plus the matching name in the line-6 import. The intent is preserved: the current fixture covers exactly the table list.

Any further failure found in the T2/T3 full runs is reported with exact lines, rationale and intent before any edit.

**Design choice that avoids further edits:** following the M07 precedent, `dumpFixtureTables()` keeps returning the accepted v6 table set (M07 tables are dumped by `dumpM07Tables()`). M08 tables get a separate `dumpM08Tables()`, so the many accepted checksum tests against `fixtureV6()` stay untouched.

### 0.5 §I.4(f) — test-support helper edits (APPROVED: AUTH-M08-B1-T0-ADAPT, 2026-12-02)

**Decision:** the owner approved exactly the two helper edits below and the additional `tests/unit/domain.test.ts` lines 6 and 32 adaptation (`fixtureV7` → `fixtureV8`), confirmed the §0.4 (a)–(e) classifications, kept `m07-migration.test.ts:233` at fixture-v7 and `m07-cascade.test.ts:115` unchanged, and lifted the T0 stop gate. No other accepted-test change is authorized.

**`tests/support/fixture-v6.ts`** (builds a genuine fixture-v6 database from a fresh one):
```diff
 // … (existing header unchanged)
+// M08 (AUTH-M08-B1, narrow helper update): fresh databases are now seeded at fixture-v8, so the six
+// M08 tables (and with them every M08 index and trigger, all of which live on M08 tables) are dropped
+// first, child tables before parents; the rest is unchanged.
 import { DatabaseSync } from 'node:sqlite';
-import { FIXTURE_V6_VERSION, V7_TABLES } from '../../src/domain/fixture.ts';
+import { FIXTURE_V6_VERSION, V7_TABLES, V8_TABLES } from '../../src/domain/fixture.ts';
 …
     db.exec('BEGIN');
+    for (const t of [...V8_TABLES].reverse()) db.exec(`DROP TABLE IF EXISTS "${t}"`);
     for (const t of [...V7_TABLES].reverse()) db.exec(`DROP TABLE IF EXISTS "${t}"`);
```

**`tests/support/fixture-v5.ts`** (builds a genuine fixture-v5 database from a fresh one):
```diff
 // … (existing header unchanged)
+// M08 (AUTH-M08-B1, narrow helper update): the six M08 tables (and every M08 object on them) are
+// dropped first, before the M07 tables; the rest is unchanged.
 import { DatabaseSync } from 'node:sqlite';
-import { FIXTURE_V5_VERSION, V6_TABLES, V7_TABLES } from '../../src/domain/fixture.ts';
+import { FIXTURE_V5_VERSION, V6_TABLES, V7_TABLES, V8_TABLES } from '../../src/domain/fixture.ts';
 …
     db.exec('BEGIN');
+    for (const t of [...V8_TABLES].reverse()) db.exec(`DROP TABLE IF EXISTS "${t}"`);
     for (const t of [...V7_TABLES].reverse()) db.exec(`DROP TABLE IF EXISTS "${t}"`);
```

**Properties:**
- **Genuine historical schemas and data.** Only M08 objects and the M08 seed rows (which live only in M08 tables) are removed. Existing M01–M07 rows, the restore of the four M06 trigger bodies, the relabelling and `v6SchemaProblems` validation in `fixture-v6.ts` are unchanged. `fixture-v5.ts` drops the same objects as before.
- **Order and foreign keys.** `V8_TABLES` will be declared parents-first (`member_handles, threads, messages, thread_reads, blocks, message_reports`), so the reversed loop drops children first. The single `threads ↔ messages` cycle is a **deferred** foreign key, so the implicit deletes inside the helper's transaction leave no violation at COMMIT. SQLite drops a table's triggers before its implicit `DELETE`, so no M08 guard fires.
- **No M08 object on an older table** (§0.2 rule), so nothing M08-specific survives the drop.

### 0.6 Batch 1 test matrix (`M08_PLAN.md` §I.2, Batch 1 scope)

| Suite | IDs | Content |
|---|---|---|
| `unit/messaging.test.ts` | N61–N72 (domain level) | Canonical pairs; every R2-S transition; action-specific restriction; block read/send rules; precedence; limits |
| `unit/messaging-text.test.ts` | N19, N105, N106 | Normalization; the Unicode refusal set; well-formedness; length and lines; cursor and sequence validation |
| `m08-sql-guards` | N73–N87, N115–N117 | Direct SQL against all six tables (booking-thread and report tables included); deferred-FK failure at COMMIT; NULL handling; malformed ids and timestamps; REPLACE; accountless principals; closed-world tamper |
| `m08-migration` | N45, N50 | Verified backup; v7→v8; data preservation; fault injection before COMMIT; restart recovery; full chain v1→v8 |
| `m08-reset` | N49 | Reset restores seeds and removes runtime rows; checksum; coherence |
| `m08-request-matrix` | N61–N72 (store and HTTP) | Every §C.2 cell |
| `m08-social-api` / `m08-social-privacy` | N1–N15, N22–N26 | Quarantine, P-11, P-12, identical 404s, strict bodies, viewer contract, pagination, unread, receipts |
| `m08-blocks` | N8–N12, N102 (social part) | Directional, mutual, pending in either direction, lift, history |
| `m08-rate-limits` | N16–N18, N91 | Three counters; replay exemption; account-keyed; reset clears |
| `m08-projections` | N92–N93 | Key allowlists; no booking data; caller-only `viewer` |
| `m08-concurrency` | N51–N53, N55 | Worker races: reciprocal requests, accept vs decline, block vs send, reset vs send |
| `m08-isolation` | N48, N88 | M01–M07 tables and `demo_clock` checksum-identical; audit ids only, no bodies |
| `m08-no-network` | N45 | No outbound attempt |
| Replay | N89, N90, N107–N114 (social) | Replay after acceptance, decline, block, restriction; viewer mismatch |

### 0.7 Local baseline (before any M08 change)
- `npm run typecheck`: passed.
- `npx vitest run`: **1941/1941** (92 files, 58 s).
- `npx playwright test --trace off` (Chromium 1243 via `PW_CHROMIUM_PATH`, B1-L1 precedent): **312/312** (8.8 min).
