# M08 Batch 1 report — social messaging foundations

**Status (2026-12-02, Beijing time): IMPLEMENTED AND VERIFIED; STALE-SESSION DEFECT REMEDIATED (AUTH-M08-B1-FIX-1, AUTH-M08-B1-FIX-1-CI); PRESENTED FOR ACC-M08-B1; NOT ACCEPTED.** Corrected tested code `6b5037e` (`6b5037ee8cb89e375b5d5d0a58abe89df7d658b6`); the earlier tested code `f7897de` (`f7897debbd5c0ae088528e0c5f0b6da2d3c75850`) and its evidence (§7, §8) stay in the record. `main` = `a4a6f87` (unchanged). The FIX-1 record is §11.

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

---

## 1. Checkpoints (local commits; pushed once, as tested code, after every gate)

| Step | Commit | Content | Rollback point |
|---|---|---|---|
| T0 | `8ecc29d` | Governance and preparation (pushed; CI `46708959794` passed) | `b5c1f99` |
| T1 | `b41bad6` | Pure messaging domain and its unit tests | `8ecc29d` |
| T2 | `9956ba3` | fixture-v8 schema, verified v7→v8 migration, coherence, reset; approved test adaptations (a)–(e), (f) and the `domain.test.ts` adaptation | `b41bad6` |
| T3 | `c1eeb2e` | Social messaging store and HTTP API; integration suites | `9956ba3` |
| Review fixes | `25c1bab` | Fresh AI code-review findings 1–7 | `c1eeb2e` |
| Security fixes | `4c75e67` | Adversarial security-review findings 3 and 4 | `25c1bab` |
| Report draft | `73bf580` | Documentation only (local) | `4c75e67` |
| **Tested code** | **`f7897de`** | AUTH-M08-B1-ADAPT-2 adaptations and the m08-migration complement; pushed once | `73bf580` |

## 2. Changed-file inventory (`git diff --name-only 8ecc29d HEAD`)

**Application (within the §0.2 allowlist):**
- New: `src/domain/messaging.ts`, `src/domain/messaging-text.ts`, `src/store/messaging.ts`, `src/server/routes/messages.ts`.
- Modified: `src/store/schema.ts`, `src/store/upgrade.ts`, `src/store/db.ts`, `src/store/reset.ts`, `src/domain/fixture.ts`, `src/server/app.ts` (mount only), `src/client/i18n.ts` (the four reset strings only).
- **Not changed:** `src/server/routes/orders.ts`. The messaging routes keep their own status map, because every messaging error carries the caller's `viewer` (IC-M8-3). This is narrower than the allowlist permits.

**New tests and support:**
- `tests/unit/messaging.test.ts`, `tests/unit/messaging-text.test.ts`;
- `tests/integration/m08-{migration,sql-guards,request-matrix,social-api,social-privacy,blocks,rate-limits,concurrency,isolation,reset,no-network}.test.ts`;
- `tests/support/m08.ts`, `tests/support/m08-fixture-v7.ts`, `tests/support/m08-race-worker.ts`.
- The allowlisted `m08-projections.test.ts` was not created: the projection-contract tests (N92–N93) live in `m08-social-privacy.test.ts`.

**Accepted tests and support (approved adaptations only, §3):** the §I.4(a)–(e), T0-ADAPT and ADAPT-2 lines across 18 accepted test files, and the two approved helpers. No other accepted test changed.

## 3. Accepted-test adaptation inventory

| Approval | Files and lines | Change |
|---|---|---|
| §I.4(a) | as listed in §0.4(a) (35 lines) | `'fixture-v7'` → `'fixture-v8'` (end state) |
| §I.4(b) | `migration-v3:232`, `migration-v4:307`, `migration-v5:209` | `'fixture-v8'` appended to the chain list |
| §I.4(c) | `store-v3:31`, `store-v4:61` | `toHaveLength(29)` → `35` |
| §I.4(d) | `m04-client:83–84` | reset string `fixture-v8` |
| §I.4(e) | `m07-sql-guards:378,379,381,383,553`; `proposals-sql-guards:478`; `migration-v6:167,170,172` | Message pattern `fixture-v7` → `fixture-v8` only (the database under test is genuinely v8); tamper SQL and refusal reasons unchanged. `m07-migration:233` (historical v6→v7 step) keeps v7; `m07-cascade:115` unchanged and passing |
| §I.4(f) | `tests/support/fixture-v6.ts`, `tests/support/fixture-v5.ts` | Exactly as approved: comment, `V8_TABLES` import, reversed drop loop before the V7 loop |
| T0-ADAPT | `tests/unit/domain.test.ts:6, 32` | `fixtureV7` → `fixtureV8` |
| ADAPT-2 | 6 migration suites, 22 lines (§3.1, Appendix A) | One more chained backup and audit event: counts +1, `at(-k)` shifted, backup filters extended |

### 3.1 Migration-chain adaptations — APPROVED (AUTH-M08-B1-ADAPT-2, 2026-12-02) and APPLIED in `f7897de`

The v7→v8 step writes one more verified backup (`demo-fixture-v7-…`) and one more `fixture_upgrade` audit event in every chained upgrade. Eight accepted migration tests count those exactly. Their failures are the only failures in the full suite.

The proposed change is the M07 precedent pattern (the same lines carry `// M07 baseline (DV-5)`):
- each "count + n" grows by one;
- each `at(-k)` audit index shifts by one;
- each backup-name filter also excludes `demo-fixture-v7-`.

That is 22 single-line edits across 6 files:

| File | Lines | Change |
|---|---|---|
| `migration.test.ts` | 85 | One more `'fixture_upgrade'` in the operations list |
| `migration.test.ts` | 101 | `toHaveLength(6)` → `7` |
| `migration-v3.test.ts` | 116 | `+ 5` → `+ 6` |
| `migration-v3.test.ts` | 117, 120 | `at(-5)` → `at(-6)` |
| `migration-v3.test.ts` | 118 | `at(-4)` → `at(-5)` |
| `migration-v3.test.ts` | 119 | `at(-3)` → `at(-4)` |
| `migration-v4.test.ts` | 172 | `+ 4` → `+ 5` |
| `migration-v4.test.ts` | 173, 174 | `at(-4)` → `at(-5)` |
| `migration-v4.test.ts` | 175 | `at(-3)` → `at(-4)` |
| `migration-v5.test.ts` | 128 | Filter also excludes `demo-fixture-v7-` |
| `migration-v5.test.ts` | 138 | `+ 3` → `+ 4` |
| `migration-v5.test.ts` | 139, 140 | `at(-3)` → `at(-4)` |
| `migration-v6.test.ts` | 77 | Filter also excludes `demo-fixture-v7-` |
| `migration-v6.test.ts` | 84 | `+ 2` → `+ 3` |
| `migration-v6.test.ts` | 85 | `at(-2)` → `at(-3)` |
| `m07-migration.test.ts` | 105 | `backups()` → `backups().filter((f) => !f.startsWith('demo-fixture-v7-'))` |
| `m07-migration.test.ts` | 112 | `+ 1` → `+ 2` |
| `m07-migration.test.ts` | 113, 144 | `at(-1)` → `at(-2)` |

Every assertion keeps its meaning: the same upgrade step's event is checked, with the same expected content. The edits were first validated in a scratch copy of the repository (all 92 migration tests passed there).

**Applying them:**
- The applied diff was verified line by line against the approved semantic inventory before it was applied: exactly 22 lines in the 6 files.
- The six files were unchanged since `c1eeb2e`, the commit the scratch copy was built from.
- The exact diff is in Appendix A.

**Complement for `m07-migration:105`:** the new `m08-migration` v6 → v8 chain test asserts:
- the exact backup inventory: exactly two files, one `demo-fixture-v6-*` and one `demo-fixture-v7-*`;
- that the v7 backup is labelled `fixture-v7`;
- that its file and SHA-256 are recorded in the v8 meta;
- the exact v7 → v8 audit detail and its position.

The first `m08-migration` test also verifies the v7 backup's fingerprint against the live database before the upgrade. All eight previously failing historical tests pass.

## 4. Implemented scope

**Domain (T1):**
- canonical pairs;
- the R2-S state machine (create, accept, decline, reconsider; replay only for the edge that produced the state);
- block read and send rules;
- action-specific restriction (IC-M8-1);
- strict bodies with `expected_viewer`;
- message text validation (Unicode refusals, smuggling and stacking limits);
- strict pagination;
- the account-keyed `MessagingLimiter` (IC-M8-7).

**Schema (T2):** the six tables of `M08_PLAN.md` §E.1:
- NULL-safe `coalesce`/`CASE` checks;
- account-only principals;
- every insert guard refuses a conflict on any unique key (no REPLACE);
- the deferred threads → seq-1 request-message key;
- legal edges only;
- append-only messages and forward-only read markers;
- directional block history and structural report guards;
- deletion only under the reset lock.

Every M08 index and trigger lives on an M08 table. `v8SchemaProblems` is closed-world over M08 tables, triggers naming them, views naming them, and triggers on `role_grants`. The v7 check skips only objects attached to M08 tables. M08 coherence is checked on every open and every reset.

**Migration (T2):**
- a verified fixture-v7 backup;
- `BEGIN IMMEDIATE`, then a fingerprint re-check;
- leftover rows abort;
- the exact v7 and v8 schema is verified before the seeds are inserted (through the ordinary guards);
- foreign keys, the M07 and M08 coherence rules, and preservation of every earlier row are verified;
- meta and audit are written;
- rollback on any fault.

**Reset (T2):** restores the seeds through the guards and verifies the M08 checksum and coherence separately. The audited checksum keeps its accepted meaning.

**API (T3):** `/api/messages/*` as in plan §E.4. `GET /threads/:id` returns `{viewer, thread, members, messages, has_more, can_send, read_only_reason, counterpart_read_seq}`. Booking-thread, report and moderator runtime are not mounted; booking threads answer 404.

**Codes beyond the §D.4 list (caller-own facts only):**
- `blocked_by_you` (409, not counted): the caller requests someone they have blocked;
- `self_request` and `self_block` (400);
- `invalid_query` (400).

## 5. Review findings and dispositions

**Fresh AI code review** (independent agent; read-only; probes on scratch databases): no Critical or High.

| # | Severity | Finding | Disposition |
|---|---|---|---|
| 1 | Medium | REPLACE through a secondary unique key deleted guarded rows | **Fixed** (`25c1bab`), with tests |
| 2 | Medium | A decided thread could hold `decided_by` NULL; an open report could carry an outcome | **Fixed** (`25c1bab`), with tests |
| 3 | Low | A transition replay was recognised for an edge that never happened | **Fixed** (`25c1bab`), with tests |
| 4 | Low | Response shapes differed from §E.4 / IC-M8-2 | **Fixed** (`25c1bab`), tests updated |
| 5 | Low | Invisible-only bodies accepted; BOM silently trimmed | **Fixed** (`25c1bab`), with tests |
| 6 | Low | An isolation-test step was not status-checked | **Fixed** (`25c1bab`) |
| 7 | Low | Probes during a lockout extended it | **Fixed** (`25c1bab`), with tests |
| 8 | Info | Extra codes; middleware errors carry no `viewer`; a v6 leftover is now refused at v7→v8 | **Recorded** (§4, §7) |

**Adversarial security review** (independent agent; about 330 probes, each run on the commit and on the working tree): no Critical or High.

| # | Severity | Finding | Disposition |
|---|---|---|---|
| 1 | Medium | Same as code-review finding 1 | **Fixed** (`25c1bab`) |
| 2 | Low | Same as code-review finding 2 | **Fixed** (`25c1bab`) |
| 3 | Low | A view could read message bodies past the closed-world check | **Fixed** (`4c75e67`): views naming an M08 table are refused; test reproduces the exploit |
| 4 | Low | Braille blank, private-use characters, variation-selector smuggling, mark floods | **Fixed** (`4c75e67`), with tests |
| 5 | Low/Info | A blocked requester can tell block from decline by the inbox (the thread disappears) | **Limitation L-M8-11**: a consequence of the approved §C.6 read rule; `POST /requests` stays uniform |
| 6 | Info | Same as code-review finding 3 | **Fixed** (`25c1bab`) |
| 7 | Info | The lockout is checked after the handle lookup | **Kept as planned** (§D.4 order: 404 at step 4, lockout at step 6); `/members` lists every handle anyway |
| 8 | Info | Read receipts reveal reading a request before acceptance; the directory lists the moderator account | **Limitations L-M8-12 and L-M8-13**: consequences of OD-M8-21 and D1 |

## 6. New limitations (classroom only; in addition to `M08_PLAN.md` §L.3)
- **L-M8-11:** a requester whom the recipient blocked can infer the block, because the thread disappears from their inbox. A plain decline leaves it visible as "not accepted". Request creation answers both identically.
- **L-M8-12:** a recipient who opens and marks a pending request as read reveals that through the read receipt once the request is accepted.
- **L-M8-13:** the D1 directory lists every fictional account, including the moderator persona, by display name.
- **L-M8-14:** the API error envelopes of the accepted middleware (403 `cross_origin_rejected`, 415, 413, unmatched routes) carry no `viewer`. This is accepted infrastructure, unchanged.

## 7a. Earlier local verification on `4c75e67` (before AUTH-M08-B1-ADAPT-2) (Node 24.22.3; Chromium 1243 via `PW_CHROMIUM_PATH`, B1-L1 precedent)
- `npm run typecheck`: passed.
- `npx vitest run`: **2078 passed, 8 failed of 2086** (105 files).
  - The 8 failures are exactly the §3.1 migration-chain assertions awaiting approval; nothing else fails.
  - 2086 = the 1941 accepted tests + 145 new M08 tests (unit 47, integration 98).
- `npm run build`: passed. `npm audit --omit=dev --audit-level=high`: 0 vulnerabilities.
- `npx playwright test --trace off`: **312/312** (8.4 min). The guest `#/messages` smoke check (`demo.spec.ts`) passes unchanged.
- No dependency, workflow, timeout, SQLite busy-timeout or accepted-test change beyond §3. New worker races and migration tests carry explicit per-test budgets (60 s and 20 s), like the accepted M07 suites.

## 7. Final local verification on the tested code `f7897de` (Node 24.22.3; Chromium 1243 via `PW_CHROMIUM_PATH`)
- `npm run typecheck`: passed.
- `npx vitest run`: **2086/2086** (105 files) — all 1941 accepted tests plus 145 new M08 tests; the eight formerly failing migration-chain tests pass.
- `npm run build`: passed. `npm audit --omit=dev --audit-level=high`: 0 vulnerabilities.
- `npx playwright test --trace off`: **312/312** (8.4 min).
- The new SQL-integrity, migration, reset, concurrency, isolation and no-network suites are all included and pass.

## 8. CI (strictly sequential; `ci-<ref>` cancels in-progress runs)

| Run | Event | SHA | Attempt | Jobs | Result |
|---|---|---|---|---|---|
| `46708959794` | push (T0 documentation) | `8ecc29d` | 1 | Linux `142862830758`, Windows unit `142862830330`, Windows smoke `142862832974` (skipped) | **success** |
| `46814060242` | push (tested code) | `f7897de` | 1 | Linux `143231142952`: Vitest 2086/2086 and Playwright 312/312; Windows unit `143231143392`: 2086/2086 (30 s default unchanged); Windows smoke `143231144849`: skipped on push, as expected | **success** |
| `46815593742` | workflow_dispatch (the single manual dispatch) | `f7897de` (unchanged) | 1 | Linux `143236305058`: 2086/2086 and 312/312; Windows unit `143236304731`: 2086/2086; Windows smoke `143236305095`: **26/26** | **success** |

- No run failed, was cancelled or was re-run.
- The local commits before `f7897de` were never pushed individually: `b41bad6`, `9956ba3`, `c1eeb2e`, `25c1bab`, `4c75e67` and `73bf580` reached the remote only together, as the history of the single tested-code push.
- The documentation push of this report (`d49433d` and the close-out commit) follows the dispatch; its CI is recorded in the final handover and the decision log.

## 9. Clarifications requested by AUTH-M08-B1-ADAPT-2 §4

1. **Pre-acceptance read receipts (L-M8-12).**
   - The only thing disclosed is the recipient's `last_read_seq` number, as `counterpart_read_seq`.
   - It is null until the conversation is accepted.
   - The marker's `updated_at` time, the moment of reading and any other read detail are never returned.
   - After acceptance, a value of 1 tells the requester that the recipient had marked the request message read; nothing more.
2. **Identical refusals vs inbox inference (L-M8-11).**
   - Every HTTP refusal a blocked or declined requester can trigger is byte-identical: `POST /requests` → 403 `{error: 'request_not_allowed', viewer}`, and thread routes → 404 `{error: 'not_found', viewer}`.
   - What differs is state the approved §C.6 read rule makes visible to the requester:
     - after a plain decline, the requester can still read their own request and sees it in the outbox as `not_accepted`;
     - after a block, they lose read access, so the thread disappears from their inbox.
   - That inference follows from the approved policy, not from a response difference. It is recorded, not removed.
3. **Moderator in the directory (L-M8-13).**
   - The directory returns only `{handle, display_name, blocked_by_me}` for every fictional account (D1).
   - Being listed grants nothing: every thread read and write requires live membership (`readableSocial`), and the moderator role is not consulted anywhere in the messaging store.
   - `m08-social-privacy` verifies that the moderator persona gets the identical 404 on a seeded thread and sees an empty inbox.
   - The moderator can message only as an ordinary member (OD-M8-25).
4. **Inherited responses without `viewer` (L-M8-14).** Exactly:
   - 421 `host_not_allowed` (`guards.ts:78`);
   - 403 `cross_origin_rejected` and 415 `json_required` (`guards.ts:12, 15`);
   - 413 `payload_too_large` and 500 `server_error` (`app.ts:129–130`);
   - 404 `not_found` for unmatched paths (`app.ts:124`);
   - by design, 401 `no_persona`;
   - also the messaging route's own 500 `server_error` for an unmapped code.

   **Batch 3 obligation:** the client must treat any response without `viewer` as not confirming identity. It applies no data from it, keeps no draft or pending send bound to it, and shows only a generic, neutral error; on 401 it clears messaging state. A missing `viewer` must never be read as a match.
5. **Refused-request limits after lockout.**
   - While an account is locked, every request attempt that reaches the lockout check answers 429 `rate_limited`, with nothing written.
   - Attempts during the lockout are not counted and do not extend it (code-review finding 7, with a unit test).
   - Following the approved §D.4 order, an unknown handle (404) and a self-request (400) are answered before the lockout check, and an exact replay is answered as a replay. None of them writes or reveals anything beyond the public directory.
   - The lockout ends exactly 10 minutes after it began, unaffected by attempts during it.
6. **Local status map.** The accepted `sendError` in `orders.ts` builds `{error[, field]}` and cannot add `viewer`. IC-M8-3 requires `viewer` on every messaging error except 401, and `thread_id` on the approved refusals. Extending or exporting the shared map would have changed `orders.ts` beyond a STATUS-only edit. A local map in the new route file keeps every accepted route's behaviour unchanged.

## 10. Remaining limitations and unresolved issues
- **Added by AUTH-M08-B1-FIX-1 (§11):** the stale-session defect is remediated in `6b5037e`; proposed L-M8-15 (A → B → A) and L-M8-16 (unconfirmed Windows concurrency failure) join the items below.
- **For decision at ACC-M08-B1:** proposed L-M8-11…14 (§6) and the five implementation deviations:
  1. the local status map;
  2. response shapes aligned with §E.4 after review;
  3. the caller-own codes `blocked_by_you`, `self_request`, `self_block` and `invalid_query`;
  4. the lockout checked after the handle lookup, as the §D.4 order specifies;
  5. the projection tests living in `m08-social-privacy` instead of a separate `m08-projections` file.
- **Still binding:** L-M8-1…10 (`M08_PLAN.md` §L.3), L-B4-2, **L-B2-2 OPEN**, B1-L10/B1-L11 unresolved, B1-L3/B1-L4, O-05/O-06 OPEN, M01 AC8 PENDING, CR-010, and all inherited limitations.
- **Unavailable by design in Batch 1:** booking-thread, message-report and moderator runtime. Their tables exist only structurally, and booking threads answer 404 to everyone.

## 11. AUTH-M08-B1-FIX-1 and AUTH-M08-B1-FIX-1-CI — stale-session defect (2026-12-02, Beijing time)

### 11.1 Finding (supervisor) and classification
- **Finding:** in `src/server/routes/messages.ts`, every mutation handler resolved the acting account with `who(c)` **before** awaiting the request body (`writeBody`) and then mutated with that captured account. The session object held by the request context is a shared, mutable reference (`src/server/session.ts`):
  - `/api/ops/switch` changes `actingPersonaId` in place;
  - login and logout delete the session, but an in-flight request still holds the deleted object, with its persona;
  - reset clears every persona in place and increments `reset_epoch`.
  - Separately, `callerActive` (the restriction state) was read before the request-creation transaction.
- **Severity: High** (classroom scope): a write could commit under an identity that was no longer current, through a deleted session, or after a reset. **Status: remediated in `6b5037e`, subject to the remaining acceptance gates.** This historical High finding stays in the record.

### 11.2 Deterministic reproduction
- New suite `tests/integration/m08-stale-session.test.ts`. Each test parks a real mutation request at the handler's own body read with a gated request stream (no timing sleeps), changes the session or account through the real routes, then releases the body.
- **Harness issue found and corrected before any claim was made:** the first version sent the stream without `content-length`. In that case Hono's `bodyLimit` buffers the whole body **before** the session middleware runs, so the window was never opened and 8 of 9 tests passed against the uncorrected code. With a declared `content-length` (as browsers and `@hono/node-server` send it), `bodyLimit` passes the stream through and the handler's own read is the window.
- **Before FIX-1, 7 of 9 tests failed** (every stale mutation committed, 200/201). **After FIX-1, 9/9 pass.**

| Case | Before FIX-1 | After FIX-1 |
|---|---|---|
| A → B switch while a send is pending | committed as A (201) | 409 `viewer_changed`, with B's own viewer; nothing written |
| Logout (session deleted) | committed (201) | 401 `no_persona` (no viewer); nothing written |
| Reset while pending | committed into the reset fixture (201) | 401; only the seeds remain |
| Reset, then the same persona selected again | committed (201) | 409 (reset epoch changed); nothing written |
| Account restricted before request creation | created (201) | 403 `account_restricted`; no thread |
| accept, decline, read, block, lift after A → B | committed | 409; M08 tables and audit count unchanged |
| Rate budget of a refused stale send | consumed | neither account's budget used |
| A → B → A (documented residual, L-M8-15) | commits as A | commits as A (unchanged) |
| Operator-only session | 401 | 401 |

### 11.3 Correction (`6b5037e`; only the two allowlisted files)
- **`src/server/routes/messages.ts`:** after the asynchronous body read, `writeBody` re-resolves the identity from the **live** session store and returns it; each handler then uses only this fresh identity for authorization, limiter keys, `viewer` and store calls. In order:
  1. the request's session is no longer the live one for its cookie (deleted by login or logout), or has no acting persona → 401;
  2. the acting account or the reset epoch differs from when the request began → 409 `viewer_changed`;
  3. a malformed `expected_viewer` → 400; one that differs from the fresh handle → 409 `viewer_changed`.
  All precede any lookup; responses carry only the caller's own fresh `viewer` (none on 401). Body validation is unchanged.
- **`src/store/messaging.ts`:** `createRequest` reads the caller's restriction state **inside** its transaction; `callerActive` is no longer passed in. In Batch 1 the restriction gates only request creation (IC-M8-1), so no other write needed it.
- Unchanged: read routes; block, membership, replay and error-precedence rules; every M01–M07 route; the session infrastructure.
- Effects of a refused stale mutation: none — no message, thread, read marker, block, audit event, sequence number or rate-counter change.

### 11.4 Review and verification
- **Targeted fresh code and security review** (independent AI agent; read-only): no Critical, High or Medium. It independently re-ran the suite against the pre-fix code (7 of 9 failed) and confirmed with a probe that the race window is really exercised. Low/Info notes, none requiring a change: a malformed body that races with a switch answers 409 rather than 400; the harness relies on the request stream being read lazily; `tests/support/m08-race-worker.ts` still passes an unused `callerActive` field (harmless).
- **Local (Node 24.22.3; Chromium 1243 via `PW_CHROMIUM_PATH`):** typecheck and build passed; audit 0 vulnerabilities; Vitest **2095/2095** (106 files: the 1941 accepted tests, 145 Batch 1 tests and 9 FIX-1 tests); Playwright **312/312**. No accepted test, dependency, workflow, timeout or SQLite setting changed.

### 11.5 CI on `6b5037e` (strictly sequential)

| Run | Event | Attempt | Jobs | Result |
|---|---|---|---|---|
| `46821805152` | push | 1 | Linux `143257111091`: Vitest 2095/2095, Playwright 312/312 (06:04–06:15 UTC); Windows unit `143257111350`: 2095/2095 (06:04–06:11); Windows smoke `143257113520`: skipped on push | **success** |
| `46823382733` | workflow_dispatch (the single manual dispatch) | 1 | Linux `143262354586`: 2095/2095, 312/312 (06:16–06:28); Windows smoke `143262354872`: **26/26** (06:16–06:18); Windows unit `143262355097`: **1 failed, 2094 passed** (Vitest duration 651.8 s; 06:16–06:28) | **failure** |
| `46823382733` | rerun of failed jobs only (AUTH-M08-B1-FIX-1-CI; the one authorized rerun) | 2 | Windows unit `143280947148`: **2095/2095** (Vitest duration 452.4 s; `m08-concurrency` 6/6; 06:59–07:07); Linux and Windows smoke carried over from attempt 1 as `143280949015` and `143280992742` | **success** |

- **Attempt-1 failure (preserved):** `tests/integration/m08-concurrency.test.ts:121`, "eight parallel sends to one thread get contiguous, unique sequence numbers" — `expect(rs.every((r) => r.ok)).toBe(true)` received `false`: one of eight worker-thread sends returned a non-ok result.
- **Facts:** FIX-1 did not modify `sendMessage`; the test calls the store directly from worker threads (each with its own connection) and bypasses the HTTP handlers; the same SHA passed this test in the Windows push CI; it passed 25/25 local repetitions.
- **Cause: unconfirmed.** The worker captures the refusal or exception but the test does not print it. SQLite lock contention is a **hypothesis only**, not a diagnosis. The passing rerun does not establish the failure as harmless or purely infrastructural. Recorded as limitation **L-M8-16** and as a reported recurrence of the B1-L10 / L-B2-2 class.
- **Bounded diagnostic proposal (NOT authorized; for a later decision):** in `tests/integration/m08-concurrency.test.ts`, attach the workers' already captured results to the failing assertions (e.g. `expect(rs.filter((r) => !r.ok), JSON.stringify(rs)).toEqual([])`), without changing any assertion's meaning, worker count, barrier, busy timeout or test budget.

### 11.6 New proposed limitations (classroom only; for ACC-M08-B1)
- **L-M8-15 (A → B → A stale operation):** a mutation pending at its body read still commits if the operator switches the same session from A to B and back to A before it resumes. A is the session's genuine identity at commit time, so this is not the original wrong-current-identity defect, but it remains a stale-operation concern. A reset in between is refused (epoch check). Preferred remediation: a bounded server-side **session-generation** mechanism, considered with the Batch 3 identity safeguards. **At Batch 3 T0** the following will be submitted for separate authorization: the exact session-generation design; the required accepted-file changes (e.g. `src/server/session.ts`, `src/server/routes/ops.ts`); its interaction with login, logout, switch and reset; regression and compatibility tests; and the distinction between server-side mutation protection and client-side response invalidation (IC-M8-4). No session-infrastructure change is authorized now. No genuine sensitive data or multi-device deployment is permitted under this limitation.
- **L-M8-16 (unconfirmed Windows concurrency failure):** the attempt-1 failure in §11.5 remains undiagnosed; any recurrence must be reported and investigated without weakening tests or changing timeouts, API contracts or database settings.

### 11.7 Status
- Still pending formal ACC-M08-B1: L-M8-11…14 and the five implementation deviations (§10), and the new L-M8-15 and L-M8-16.
- The documentation close-out commit that adds this section is documentation only; its push CI is recorded in the final handover.

## Appendix A — exact AUTH-M08-B1-ADAPT-2 diff (`git diff -U0 73bf580 f7897de`, trailing provenance comments elided)

```diff
diff --git a/tests/integration/m07-migration.test.ts b/tests/integration/m07-migration.test.ts
index f0f5b41..e10e515 100644
--- a/tests/integration/m07-migration.test.ts
+++ b/tests/integration/m07-migration.test.ts
@@ -105 +105 @@ describe('successful v6→v7 upgrade preserves all M06 data', () => {
-    expect(backups()).toEqual([name]);
+    expect(backups().filter((f) => !f.startsWith('demo-fixture-v7-'))).toEqual([name]);
@@ -112,2 +112,2 @@ describe('successful v6→v7 upgrade preserves all M06 data', () => {
-    expect(events).toHaveLength(rows.audit_events!.length + 1);
-    expect(JSON.parse(events.at(-1)!.detail)).toEqual({
+    expect(events).toHaveLength(rows.audit_events!.length + 2);
+    expect(JSON.parse(events.at(-2)!.detail)).toEqual({
@@ -144 +144 @@ describe('deterministic binding back-fill (OD-M7-19): ambiguity and gaps fail sa
-    expect(JSON.parse(s.auditEvents().at(-1)!.detail).bindings).toEqual({ self: 1, manager: 0, unbound: 1 });
+    expect(JSON.parse(s.auditEvents().at(-2)!.detail).bindings).toEqual({ self: 1, manager: 0, unbound: 1 });
diff --git a/tests/integration/migration-v3.test.ts b/tests/integration/migration-v3.test.ts
index 4fc693a..19d9bcd 100644
--- a/tests/integration/migration-v3.test.ts
+++ b/tests/integration/migration-v3.test.ts
@@ -116,5 +116,5 @@ describe('successful v2→v3 upgrade (MIG3-7, MIG3-8)', () => {
-    expect(events).toHaveLength(auditBefore.n + 5);
-    expect(events.at(-5)).toMatchObject({ actor: 'system', operation: 'fixture_upgrade' });
-    expect(JSON.parse(events.at(-4)!.detail)).toMatchObject({ from: 'fixture-v3', to: 'fixture-v4' });
-    expect(JSON.parse(events.at(-3)!.detail)).toMatchObject({ from: 'fixture-v4', to: 'fixture-v5' });
-    expect(JSON.parse(events.at(-5)!.detail)).toEqual({
+    expect(events).toHaveLength(auditBefore.n + 6);
+    expect(events.at(-6)).toMatchObject({ actor: 'system', operation: 'fixture_upgrade' });
+    expect(JSON.parse(events.at(-5)!.detail)).toMatchObject({ from: 'fixture-v3', to: 'fixture-v4' });
+    expect(JSON.parse(events.at(-4)!.detail)).toMatchObject({ from: 'fixture-v4', to: 'fixture-v5' });
+    expect(JSON.parse(events.at(-6)!.detail)).toEqual({
diff --git a/tests/integration/migration-v4.test.ts b/tests/integration/migration-v4.test.ts
index 572de94..a1fd13f 100644
--- a/tests/integration/migration-v4.test.ts
+++ b/tests/integration/migration-v4.test.ts
@@ -172,4 +172,4 @@ describe('successful v3→v4 upgrade preserves all M03 data (MIG4-1)', () => {
-    expect(events).toHaveLength(rowsBefore.audit_events!.length + 4);
-    expect(events.at(-4)).toMatchObject({ actor: 'system', operation: 'fixture_upgrade' });
-    expect(JSON.parse(events.at(-4)!.detail)).toEqual({ from: 'fixture-v3', to: 'fixture-v4', backup_file: `backups/${name}`, backup_sha256: sha256(file) });
-    expect(JSON.parse(events.at(-3)!.detail)).toMatchObject({ from: 'fixture-v4', to: 'fixture-v5' });
+    expect(events).toHaveLength(rowsBefore.audit_events!.length + 5);
+    expect(events.at(-5)).toMatchObject({ actor: 'system', operation: 'fixture_upgrade' });
+    expect(JSON.parse(events.at(-5)!.detail)).toEqual({ from: 'fixture-v3', to: 'fixture-v4', backup_file: `backups/${name}`, backup_sha256: sha256(file) });
+    expect(JSON.parse(events.at(-4)!.detail)).toMatchObject({ from: 'fixture-v4', to: 'fixture-v5' });
diff --git a/tests/integration/migration-v5.test.ts b/tests/integration/migration-v5.test.ts
index 41d11d4..2782a58 100644
--- a/tests/integration/migration-v5.test.ts
+++ b/tests/integration/migration-v5.test.ts
@@ -128 +128 @@ describe('successful v4→v5 upgrade preserves all M04 data (MIG5-1)', () => {
-    expect(backups().filter((f) => !f.startsWith('demo-fixture-v5-') && !f.startsWith('demo-fixture-v6-'))).toEqual([name]);
+    expect(backups().filter((f) => !f.startsWith('demo-fixture-v5-') && !f.startsWith('demo-fixture-v6-') && !f.startsWith('demo-fixture-v7-'))).toEqual([name]);
@@ -138,3 +138,3 @@ describe('successful v4→v5 upgrade preserves all M04 data (MIG5-1)', () => {
-    expect(events).toHaveLength(rowsBefore.audit_events!.length + 3);
-    expect(events.at(-3)).toMatchObject({ actor: 'system', operation: 'fixture_upgrade' });
-    expect(JSON.parse(events.at(-3)!.detail)).toEqual({ from: 'fixture-v4', to: 'fixture-v5', backup_file: `backups/${name}`, backup_sha256: sha256(file) });
+    expect(events).toHaveLength(rowsBefore.audit_events!.length + 4);
+    expect(events.at(-4)).toMatchObject({ actor: 'system', operation: 'fixture_upgrade' });
+    expect(JSON.parse(events.at(-4)!.detail)).toEqual({ from: 'fixture-v4', to: 'fixture-v5', backup_file: `backups/${name}`, backup_sha256: sha256(file) });
diff --git a/tests/integration/migration-v6.test.ts b/tests/integration/migration-v6.test.ts
index 4cd454c..41172f8 100644
--- a/tests/integration/migration-v6.test.ts
+++ b/tests/integration/migration-v6.test.ts
@@ -77 +77 @@ describe('successful v5→v6 upgrade preserves all M05 data', () => {
-    expect(backups().filter((f) => !f.startsWith('demo-fixture-v6-'))).toEqual([name]);
+    expect(backups().filter((f) => !f.startsWith('demo-fixture-v6-') && !f.startsWith('demo-fixture-v7-'))).toEqual([name]);
@@ -84,2 +84,2 @@ describe('successful v5→v6 upgrade preserves all M05 data', () => {
-    expect(events).toHaveLength(audits.length + 2);
-    expect(JSON.parse(events.at(-2)!.detail)).toEqual({ from: 'fixture-v5', to: 'fixture-v6', backup_file: `backups/${name}`, backup_sha256: sha256(file) });
+    expect(events).toHaveLength(audits.length + 3);
+    expect(JSON.parse(events.at(-3)!.detail)).toEqual({ from: 'fixture-v5', to: 'fixture-v6', backup_file: `backups/${name}`, backup_sha256: sha256(file) });
diff --git a/tests/integration/migration.test.ts b/tests/integration/migration.test.ts
index ad9d27c..fd14d09 100644
--- a/tests/integration/migration.test.ts
+++ b/tests/integration/migration.test.ts
@@ -85 +85 @@ describe('successful upgrade (MIG-8)', () => {
-    expect(audit.map((e) => e.operation)).toEqual(['fixture_upgrade', 'fixture_upgrade', 'fixture_upgrade', 'fixture_upgrade', 'fixture_upgrade', 'fixture_upgrade']);
+    expect(audit.map((e) => e.operation)).toEqual(['fixture_upgrade', 'fixture_upgrade', 'fixture_upgrade', 'fixture_upgrade', 'fixture_upgrade', 'fixture_upgrade', 'fixture_upgrade']);
@@ -101 +101 @@ describe('successful upgrade (MIG-8)', () => {
-    expect(s.auditEvents()).toHaveLength(6);
+    expect(s.auditEvents()).toHaveLength(7);
```
