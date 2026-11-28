# M07 Batch 1 Report — domain, fixture-v7, settlement SQL and M06 compatibility (AUTH-M07-B1)

**Status (2026-11-26, Beijing time): FORMALLY ACCEPTED (ACC-M07-B1, conditional owner acceptance; see §11a).** M07 as a whole is not accepted. Batch 2 needs a separate AUTH-M07-B2.

*Status when this report was presented:* **Status (2026-11-26, Beijing time): IMPLEMENTED AND VERIFIED; NOT ACCEPTED.** This report presents Batch 1 for the separate owner decision **ACC-M07-B1**. It is not an acceptance. Batch 2 and later stay **not authorized**, as do a PR, a merge, `main`, deployment, M08+ and any access to the original Windows M02 installation, database or backups.

**INDEPENDENT HUMAN REVIEW NOT PERFORMED — OPTIONAL FOR M07 CLASSROOM PROTOTYPE UNDER CR-009 — REQUIRED BEFORE REAL PUBLIC LAUNCH.**

Scope: fictional, isolated, local-only classroom prototype. No real payment, notification, emergency call, user or personal data is involved. The authoritative design is `docs/engineering/M07_PLAN.md` (accepted under ACC-M07-PLAN-DOC, `5474b9f`).

## 1. Commits and parent chain (branch `claude/upbeat-allen-6d3vq4`)

| Commit | Parent | Checkpoint |
|---|---|---|
| `cbaf7e5` | `5474b9f` | **T0**: ACC-M07-PLAN-DOC and AUTH-M07-B1 governance records |
| `ed26192` | `cbaf7e5` | **T1**: `src/domain/visits.ts` pure rules plus 39 unit tests |
| `e90eee0` | `ed26192` | **T2**: fixture-v7 schema, hybrid settlement SQL, v6→v7 migration, IC-M7-1 compatibility, DV-5, DV-9, B1-D1, new tests |
| `5a7d644` | `e90eee0` | **T2 fixes**: findings from the fresh code and security reviews, and the Windows CI slowdown |
| `68169ec` | `5a7d644` | T3 docs: this report (first version) and the DV-9 governance record |
| `8078334` | `68169ec` | AUTH-M07-B1-CI-1: explicit 20 s timeouts for two new compat tests, plus its decision-log record |
| `a24769d` | `8078334` | docs only: CI evidence finalized |
| `7020a8c` | `a24769d` | docs only: ACC-M07-B1 acceptance record and owner dispositions |
| (AUTH-M07-B1-CI-2 commit) | `7020a8c` | AUTH-M07-B1-CI-2: explicit 20 s timeout for the parameterized `m07-migration` fault-hook test, plus its records |

**Tested code at acceptance:** `8078334`. Application code is unchanged since `5a7d644`. `68169ec`, `a24769d` and `7020a8c` are documentation-only. `8078334` and the AUTH-M07-B1-CI-2 commit change only test timeouts and documentation.

- `5474b9f` descends from `main` `0d49d62`.
- `main` is unchanged.
- No rebase, reset, PR or merge took place.

**Preflight (verified before T0):**
- HEAD = remote = `5474b9f`;
- clean tree;
- no unexpected commits;
- baseline Vitest on Node 24: **1594/1594**.

## 2. Changed files (`git diff --stat 5474b9f..5a7d644`: 40 files, +3747 / −102)

**Application**
- `src/domain/visits.ts` (new);
- `src/domain/fixture.ts`;
- `src/store/schema.ts`, `upgrade.ts`, `db.ts`, `reset.ts` and `bookings.ts` (the five IC-M7-1 functions only);
- `src/client/i18n.ts` (B1-D1, four strings).

**New tests**
- `tests/unit/visits.test.ts`;
- `tests/integration/m07-sql-guards`, `m07-cascade`, `m07-migration`, `m07-m06-compat` and `m07-concurrency` (`.test.ts`).

**Test support**
- new: `tests/support/fixture-v6.ts`, `visits.ts` and `m07-race-worker.ts`;
- narrowly updated: `tests/support/fixture-v5.ts`;
- `tests/support/bookings.ts` was **not** changed.

**Existing tests**
- only the DV-5 allowlisted files (§6) and `bookings-sql-guards.test.ts` (DV-9, §7).

**Documentation**
- `CLAUDE.md`, `START_HERE.md`, `08_ROADMAP_OPEN_ITEMS.md`, `09_DECISION_LOG.md`, `02_MILESTONES_ACCEPTANCE_v1.md` (status entries only; historical text unchanged);
- this report.

**Untouched**
- every file under `src/server/**`, and every other client, domain and store file;
- `package*.json` and the lockfile; `.github/**`; the Playwright, Vite and Vitest configs; `tsconfig.json`;
- `M07_PLAN.md`;
- the accepted `tests/integration/bookings-concurrency.test.ts` and `tests/support/booking-race-worker.ts`.

## 3. What Batch 1 implements

**T1: `src/domain/visits.ts`** (pure; nothing calls it at runtime in Batch 1)
- visit states, close and review reasons;
- settlement bases (pre-visit / `m06_legacy` / visit-bound) and the basis→close-reason map;
- `DEMO_POLICY` (illustrative values; O-05/O-06 OPEN);
- half-open time gates and the §C.4 transition matrix;
- sweep and revocation outcomes;
- REL, REL_ACTOR, START, DISPUTE, CONFIRM, AUTO, RCPT, `canFile` and `canBlock`;
- replay vs stale version; `effective_status`; the money indicator; the D3 state rule;
- the deterministic binding back-fill.

**T2: fixture-v7** (`src/store/schema.ts` `V7_SCHEMA` / `V7_OBJECTS` / `applyV7Schema`)
- **Tables:** eleven STRICT tables: `booking_authority`, `visits`, `arrival_consents`, `visit_settlements`, `mock_payouts`, `booking_closures`, `disputes`, `incidents`, `visit_late_records`, `mock_notifications` and `demo_clock`.
- **Guards:** insert, update and delete guards on every new table. Every insert guard refuses an existing key, so REPLACE and upsert are refused.
- **The four replaced M06 triggers (DV-1):**
  - `bk_update_guard`: U5 additionally needs a pre-visit marker matching the end reason, and no `visits` row;
  - `ml_insert_guard`: a release needs its marker; no release once a payout exists;
  - `vc_insert_guard`: no prior-stage consent row once a visit exists;
  - `bk_freeze_order`: the exact §D.6 system-close exception, with the unchanged-column list generated from `ORDER_COLUMNS`.
- **`vst_cascade` (OD-M7-27):** visit-bound settlements write the money row and the terminal visit in the same statement.
- **`M07_COHERENCE_SQL`:** coherence rules, checked at open, after the upgrade and after reset (OD-M7-26).
- **Closed-world `v7SchemaProblems`:** compares every M05/M06/M07 object byte for byte, and also watches triggers on the dependency tables the M07 guards read.
- **`PRAGMA integrity_check` at open.**
- **Verified upgrade** `upgradeFixtureV6ToV7` (§D.7). The v6 check, the backup and the fingerprint come first; the exact v7 schema is checked **before** any back-fill statement is compiled. Then:
  - `m06_legacy` markers;
  - self / manager / `unbound` bindings;
  - the demo-clock row (0, 0);
  - checksums of every existing table;
  - exact new-table row counts;
  - coherence, meta and audit.
- **Reset** restores fixture-v7. It verifies the fixture-v6 table set (whose audited checksums keep their accepted meaning) and the M07 tables separately.
- **`demo_clock`** storage is forward-only with no runtime wiring.

**T2: IC-M7-1 / DV-8** (`src/store/bookings.ts`). The API contracts and visible behaviour are unchanged.
- `insertLedger` requires the pre-visit basis for a release and writes the marker first.
- `cancelBooking` adds the `booking_closures` timing row.
- `applyConsentDecision` (confirmed withdrawal) and `applyManagerRevocationInTx` (pre-start) pass their bases.
- `createBooking` writes the binding.
- **Revocation inside or after the window keeps the accepted M06 behaviour** (audit only; proven in `m07-m06-compat`).

**Implementation choice inside the allowlist:** `store.dumpFixtureTables()` keeps its accepted fixture-v6 shape, and the M07 tables are dumped by the new `dumpM07Tables()`. This keeps the many accepted `fixtureV6()` comparisons meaningful and unchanged, including two files outside the DV-5 allowlist (`bookings-store.test.ts` and `ops-m02.test.ts`), which therefore needed no edit.

## 4. T2 atomicity proof (mandatory first step)

A disposable `node:sqlite` spike (SQLite 3.54.1, scratch only) ran before any schema work.
- **Success:** an `AFTER INSERT` cascade commits settlement + payout + closed visit in one autocommit statement.
- **Failure inside the cascade:** the whole statement is rolled back (0 settlement rows, 0 payout rows, visit unchanged) and no transaction stays open.
- **Inside an explicit transaction:** the failed statement rolls back; `transactionStrict` rolls back the transaction.
- **Supporting facts:** `randomblob` ids satisfy the GLOB checks, and `strftime('%s')` parses ISO `Z` times.

The proof is preserved as tests N72–N75 (`m07-cascade.test.ts`, raw autocommit connection).

## 5. Test evidence

| Suite | Result |
|---|---|
| Vitest, full (`npx vitest run`, Node 24.22.3) | **1727/1727** (73 files) = 1594 accepted + 133 new (40 T1 unit in `visits.test.ts`, of which 39 at `ed26192` plus the sub-second boundary regression; 93 M07 integration) |
| Playwright, full (`npx playwright test --trace off`) | **266/266** on `e90eee0` and on the review-fix code. Local runs use the installed Chromium 1243 through the config's `PW_CHROMIUM_PATH` (B1-L1) |
| Typecheck / build | clean / passes |
| `npm audit` / `npm audit --omit=dev --audit-level=high` | **0 vulnerabilities** / **0 vulnerabilities**. No dependency changed |
| `m07-concurrency` repeated locally | 3/3 runs green |

**New M07 tests by plan ID** (all Batch 1 IDs are implemented; N78–N87 stay unassigned):

| File | Plan IDs covered |
|---|---|
| `m07-sql-guards` | N1–N20, N54, N56 (SQL part), N59, N66–N68, N71, N95 (generation B), and regressions for security F1/F2/F4 |
| `m07-cascade` | N72–N77, plus every visit-bound basis closing with its mapped reason and exactly one money row |
| `m07-migration` | backup, preservation, back-fill (self / manager / no-interval → `unbound` / ambiguous → `unbound`), N95 (unbound), N92, fault rollback, refusals, no-op reopen |
| `m07-m06-compat` | N89, N90, N91, the sub-second 24 h boundary |
| `m07-concurrency` | N93 |
| (the full accepted suite) | N88 |

**N88:** all 1594 accepted tests pass with only the DV-5 and DV-9 edits.

**N89 parity** (exact observed M07 record delta; matches `M07_PLAN.md` §D.8):

| M06 path | Observed M07 delta |
|---|---|
| `createBooking` (Path A self, Path B manager) | +1 `booking_authority` (`self` / `manager` + `ma-li-1`, `at_creation`) |
| venue accept, consent grant, pay (U1/U2/U4) | none |
| void: venue declined, consent refused, withdrawn while pending, party cancel while pending (requester and companion), stale lazy void, revocation of pending | **none**: no settlement, no timing row. The stale case shows only the new booking's binding |
| party cancel of a confirmed booking ≥ 24 h before | +1 `party_cancel_early` marker, +1 `early` / `requester` timing row |
| companion cancel < 24 h before | +1 `party_cancel_late` marker, +1 `late` / `companion` timing row |
| recipient withdrawal of a confirmed booking (before and inside the window) | +1 `consent_withdrawn_prior` marker, **no** timing row |
| revocation of a confirmed booking before the start | +1 `authority_revoked_prestart` marker, **no** timing row |
| revocation inside or after the window | **none**: audit only, charge still held (M06 behaviour) |
| v6→v7 back-fill | +1 `m06_legacy` per existing release, +1 binding per booking |

## 6. DV-5: every edit to an existing test (expectations only)

- Fifty-nine single-line edits, each marked `// M07 baseline (DV-5)` in the source. The count of added lines in the DV-5 files equals the number of edits: no other line changed.
- No assertion was removed, skipped or weakened; each edit changes only an expected fixture version, table count, upgrade-chain length or position, backup filter or message label.
- `tests/unit/domain.test.ts:6` only adds `fixtureV7` to the import, which the line-32 expectation needs.
- `tests/unit/m04-client.test.ts:83-84` is the B1-D1 assertion.

| File | Line | Before (fragment) | After (fragment) | Why |
|---|---|---|---|---|
| `integration/migration-v3.test.ts` | 116 | `veLength(auditBefore.n + 4);` | `veLength(auditBefore.n + 5);` | one more upgrade event (v6→v7) |
| `integration/migration-v3.test.ts` | 117 | `expect(events.at(-4)).toMatch` | `expect(events.at(-5)).toMatch` | one more upgrade step (v6→v7) shifts the earlier upgrade events by one position |
| `integration/migration-v3.test.ts` | 118 | `ct(JSON.parse(events.at(-3)!.detail)` | `ct(JSON.parse(events.at(-4)!.detail)` | one more upgrade step (v6→v7) shifts the earlier upgrade events by one position |
| `integration/migration-v3.test.ts` | 119 | `ct(JSON.parse(events.at(-2)!.detail)` | `ct(JSON.parse(events.at(-3)!.detail)` | one more upgrade step (v6→v7) shifts the earlier upgrade events by one position |
| `integration/migration-v3.test.ts` | 120 | `ct(JSON.parse(events.at(-4)!.detail)` | `ct(JSON.parse(events.at(-5)!.detail)` | one more upgrade step (v6→v7) shifts the earlier upgrade events by one position |
| `integration/migration-v3.test.ts` | 156 | `ersion')).toBe('fixture-v6');` | `ersion')).toBe('fixture-v7');` | chain end state / current baseline is fixture-v7 |
| `integration/migration-v3.test.ts` | 223 | `ersion')).toBe('fixture-v6');` | `ersion')).toBe('fixture-v7');` | chain end state / current baseline is fixture-v7 |
| `integration/migration-v3.test.ts` | 232 | `fixture-v5', 'fixture-v6']);` | `fixture-v5', 'fixture-v6', 'fixture-v7']);` | the chain adds the v6→v7 upgrade event |
| `integration/migration-v3.test.ts` | 242 | `ersion')).toBe('fixture-v6');` | `ersion')).toBe('fixture-v7');` | chain end state / current baseline is fixture-v7 |
| `integration/migration-v3.test.ts` | 97 | `ersion')).toBe('fixture-v6');` | `ersion')).toBe('fixture-v7');` | chain end state / current baseline is fixture-v7 |
| `integration/migration-v4.test.ts` | 123 | `ersion')).toBe('fixture-v6');` | `ersion')).toBe('fixture-v7');` | chain end state / current baseline is fixture-v7 |
| `integration/migration-v4.test.ts` | 172 | `e.audit_events!.length + 3);` | `e.audit_events!.length + 4);` | one more upgrade event (v6→v7) |
| `integration/migration-v4.test.ts` | 173 | `expect(events.at(-3)).toMatch` | `expect(events.at(-4)).toMatch` | one more upgrade step (v6→v7) shifts the earlier upgrade events by one position |
| `integration/migration-v4.test.ts` | 174 | `ct(JSON.parse(events.at(-3)!.detail)` | `ct(JSON.parse(events.at(-4)!.detail)` | one more upgrade step (v6→v7) shifts the earlier upgrade events by one position |
| `integration/migration-v4.test.ts` | 175 | `ct(JSON.parse(events.at(-2)!.detail)` | `ct(JSON.parse(events.at(-3)!.detail)` | one more upgrade step (v6→v7) shifts the earlier upgrade events by one position |
| `integration/migration-v4.test.ts` | 212 | `ersion')).toBe('fixture-v6');` | `ersion')).toBe('fixture-v7');` | chain end state / current baseline is fixture-v7 |
| `integration/migration-v4.test.ts` | 300 | `ersion')).toBe('fixture-v6');` | `ersion')).toBe('fixture-v7');` | chain end state / current baseline is fixture-v7 |
| `integration/migration-v4.test.ts` | 307 | `fixture-v5', 'fixture-v6']);` | `fixture-v5', 'fixture-v6', 'fixture-v7']);` | the chain adds the v6→v7 upgrade event |
| `integration/migration-v4.test.ts` | 319 | `ersion')).toBe('fixture-v6');` | `ersion')).toBe('fixture-v7');` | chain end state / current baseline is fixture-v7 |
| `integration/migration-v4.test.ts` | 328 | `ersion')).toBe('fixture-v6');` | `ersion')).toBe('fixture-v7');` | chain end state / current baseline is fixture-v7 |
| `integration/migration-v5.test.ts` | 128 | `sWith('demo-fixture-v5-'))).toEqual` | `sWith('demo-fixture-v5-') && !f.startsWith('demo-fixture-v6-'))).toEqual` | the chain also writes the v6→v7 step's backup |
| `integration/migration-v5.test.ts` | 138 | `e.audit_events!.length + 2);` | `e.audit_events!.length + 3);` | one more upgrade event (v6→v7) |
| `integration/migration-v5.test.ts` | 139 | `expect(events.at(-2)).toMatch` | `expect(events.at(-3)).toMatch` | one more upgrade step (v6→v7) shifts the earlier upgrade events by one position |
| `integration/migration-v5.test.ts` | 140 | `ct(JSON.parse(events.at(-2)!.detail)` | `ct(JSON.parse(events.at(-3)!.detail)` | one more upgrade step (v6→v7) shifts the earlier upgrade events by one position |
| `integration/migration-v5.test.ts` | 209 | `fixture-v5', 'fixture-v6']);` | `fixture-v5', 'fixture-v6', 'fixture-v7']);` | the chain adds the v6→v7 upgrade event |
| `integration/migration-v6.test.ts` | 115 | `ersion')).toBe('fixture-v6');` | `ersion')).toBe('fixture-v7');` | the next start upgrades through v6→v7 |
| `integration/migration-v6.test.ts` | 167 | `LECT 1; END'], /fixture-v6 schema mi` | `LECT 1; END'], /fixture-v7 schema mi` | a fresh database is fixture-v7; the closed-world message names the current version |
| `integration/migration-v6.test.ts` | 170 | `LECT 1; END"], /fixture-v6 schema mi` | `LECT 1; END"], /fixture-v7 schema mi` | a fresh database is fixture-v7; the closed-world message names the current version |
| `integration/migration-v6.test.ts` | 172 | `LECT 1; END'], /fixture-v6 (schema m` | `LECT 1; END'], /fixture-v7 (schema m` | a fresh database is fixture-v7; the closed-world message names the current version |
| `integration/migration-v6.test.ts` | 70 | `ersion')).toBe('fixture-v6');` | `ersion')).toBe('fixture-v7');` | the v5→v6 upgrade now continues v6→v7 |
| `integration/migration-v6.test.ts` | 77 | `expect(backups()).toEqual(` | `expect(backups().filter((f) => !f.startsWith('demo-fixture-v6-'))).toEqual(` | the chain also writes the v6→v7 step's backup |
| `integration/migration-v6.test.ts` | 84 | `veLength(audits.length + 1);` | `veLength(audits.length + 2);` | one more upgrade event (v6→v7) |
| `integration/migration-v6.test.ts` | 85 | `ct(JSON.parse(events.at(-1)!.detail)` | `ct(JSON.parse(events.at(-2)!.detail)` | the v5→v6 event is now followed by the v6→v7 event |
| `integration/migration.test.ts` | 101 | `itEvents()).toHaveLength(5);` | `itEvents()).toHaveLength(6);` | one more upgrade step (v6→v7) writes one more upgrade audit event |
| `integration/migration.test.ts` | 124 | `ersion')).toBe('fixture-v6');` | `ersion')).toBe('fixture-v7');` | chain end state / current baseline is fixture-v7 |
| `integration/migration.test.ts` | 309 | `ersion')).toBe('fixture-v6');` | `ersion')).toBe('fixture-v7');` | chain end state / current baseline is fixture-v7 |
| `integration/migration.test.ts` | 69 | `ersion')).toBe('fixture-v6');` | `ersion')).toBe('fixture-v7');` | chain end state / current baseline is fixture-v7 |
| `integration/migration.test.ts` | 85 | `grade', 'fixture_upgrade']);` | `grade', 'fixture_upgrade', 'fixture_upgrade']);` | one more upgrade event (v6→v7) |
| `integration/ops.test.ts` | 148 | `ixtureVersion: 'fixture-v6', resetEp` | `ixtureVersion: 'fixture-v7', resetEp` | current fixture version is fixture-v7 |
| `integration/ops.test.ts` | 70 | `eVersion).toBe('fixture-v6');` | `eVersion).toBe('fixture-v7');` | current fixture version is fixture-v7 |
| `integration/proposals-sql-guards.test.ts` | 478 | `, sql).toThrow(/fixture-v6 schema mi` | `, sql).toThrow(/fixture-v7 schema mi` | a fresh database is fixture-v7 (v7SchemaProblems keeps the exact V5 comparison) |
| `integration/reset.test.ts` | 35 | `ixtureVersion: 'fixture-v6', resetEp` | `ixtureVersion: 'fixture-v7', resetEp` | current fixture version is fixture-v7 |
| `integration/reset.test.ts` | 41 | `xture_version: 'fixture-v6',` | `xture_version: 'fixture-v7',` | the reset audit names the current fixture-v7 |
| `integration/rollback-compat.test.ts` | 116 | `ersion')).toBe('fixture-v6');` | `ersion')).toBe('fixture-v7');` | current fixture version is fixture-v7 |
| `integration/server.test.ts` | 37 | `ixtureVersion: 'fixture-v6',` | `ixtureVersion: 'fixture-v7',` | current fixture version is fixture-v7 |
| `integration/store-v2.test.ts` | 188 | `ixtureVersion: 'fixture-v6', resetEp` | `ixtureVersion: 'fixture-v7', resetEp` | current fixture version is fixture-v7 |
| `integration/store-v2.test.ts` | 30 | `ersion')).toBe('fixture-v6');` | `ersion')).toBe('fixture-v7');` | current fixture version is fixture-v7 |
| `integration/store-v3.test.ts` | 185 | `ixtureVersion: 'fixture-v6', resetEp` | `ixtureVersion: 'fixture-v7', resetEp` | current fixture version is fixture-v7 |
| `integration/store-v3.test.ts` | 31 | `URE_TABLES).toHaveLength(18);` | `URE_TABLES).toHaveLength(29);` | FIXTURE_TABLES gains the 11 M07 tables (18 → 29) |
| `integration/store-v3.test.ts` | 33 | `ersion')).toBe('fixture-v6');` | `ersion')).toBe('fixture-v7');` | current fixture version is fixture-v7 |
| `integration/store-v4.test.ts` | 310 | `ixtureVersion: 'fixture-v6', resetEp` | `ixtureVersion: 'fixture-v7', resetEp` | current fixture version is fixture-v7 |
| `integration/store-v4.test.ts` | 61 | `URE_TABLES).toHaveLength(18);` | `URE_TABLES).toHaveLength(29);` | FIXTURE_TABLES gains the 11 M07 tables (18 → 29) |
| `integration/store-v4.test.ts` | 63 | `ersion')).toBe('fixture-v6');` | `ersion')).toBe('fixture-v7');` | current fixture version is fixture-v7 |
| `integration/store.test.ts` | 27 | `ersion')).toBe('fixture-v6');` | `ersion')).toBe('fixture-v7');` | current fixture version is fixture-v7 |
| `unit/domain.test.ts` | 30 | `_VERSION).toBe('fixture-v6');` | `_VERSION).toBe('fixture-v7');` | current fixture version is fixture-v7 |
| `unit/domain.test.ts` | 32 | `pect(Object.keys(fixtureV6()).sort()` | `pect(Object.keys(fixtureV7()).sort()` | the current fixture (fixture-v7) covers every FIXTURE_TABLES entry |
| `unit/domain.test.ts` | 6 | `ION, fixtureV1, fixtureV6 } from '.` | `ION, fixtureV1, fixtureV6, fixtureV7 } from '.` | import the current fixture for the expectation below |
| `unit/m04-client.test.ts` | 83 | `t']).toContain('fixture-v6');` | `t']).toContain('fixture-v7');` | B1-D1: the reset notice names fixture-v7 |
| `unit/m04-client.test.ts` | 84 | `t']).toContain('fixture-v6');` | `t']).toContain('fixture-v7');` | B1-D1: the reset notice names fixture-v7 |

**Narrow helper update** `tests/support/fixture-v5.ts`: it first drops the M07 tables, adding one import and one loop line, so pre-M07 tests can still derive a genuine fixture-v5 database from a fresh fixture-v7 one. Nothing else changed.

## 7. DV-9 (AUTH-M07-B1-DV-9): `tests/integration/bookings-sql-guards.test.ts`

The v7 invariant is unchanged: a pre-visit release requires its `visit_settlements` marker, written first. The edits only add setup; **every original assertion is intact**, and no line was removed (`+8 / −0`).

| Site | Test | Original setup | Revised setup |
|---|---|---|---|
| 1 (≈222) | "18–22: cancel needs a release" | raw `insertLedger(b.id, 'release')` then the U5 update | one `INSERT INTO visit_settlements … 'party_cancel_early'` immediately before the same release; U5 and every assertion unchanged |
| 2 (≈293→299) | B16 "allowed again after cancellation" | raw release then U5, then the order update | the same marker immediately before the release; frozen/unfrozen assertions unchanged |
| 3 (≈267→269) | B9 duplicate release | two raw releases inside `refused(...)` | inside the same rolled-back `refused` transaction: marker → first release → **`expect(count of releases).toBe(1)`** → second release |

At site 3 the count assertion sits inside the function that `refused` expects to throw `invalid mock ledger entry`. If the first release had failed, the error would be a different one and the test would fail. So the rejection really comes from the **second** release. Under v7 without the marker, the old test would have "passed" for the wrong reason (the first release refused). Markers use timestamp `T = 2026-12-01T09:00Z`, more than 24 h before the 12-19 start, which is valid for `party_cancel_early` per §D.2. All 23 tests in the file pass.

## 8. Trigger diff review (v6 → v7, the four replaced triggers)

Each v7 body is the accepted v6 body with **only added restrictions**:
- **`bk_update_guard`:** U1–U4 are byte-identical; U5 gains `NOT EXISTS visits` plus the matching pre-visit marker for the end reason.
- **`vc_insert_guard`:** gains `OR EXISTS visits` (no prior consent once a visit exists).
- **`ml_insert_guard`:** the charge branch is identical; the release branch gains "no payout" plus "a matching `release` settlement (pre-visit with no visit row, or visit-bound with the visit not yet closed)".
- **`bk_freeze_order`:** gains only the §D.6 system-close exception (exact close, revision + 1, every other column unchanged, every confirmed booking's visit closed).

Independently confirmed by the fresh code review, which normalised and diffed all four.

## 9. Fresh AI reviews (CR-009: automated, AI and adversarial gates stay mandatory)

Two fresh agents ran after implementation. They were outside planning mode, inspected the actual diff, tests and SQL, and ran executable direct-SQL probes on disposable databases. Their scratch work is under the session scratchpad.

**Code review: findings and dispositions**

| # | Severity | Finding | Disposition |
|---|---|---|---|
| 1 | Medium | A party cancellation in the sub-second window at exactly 24 h threw: the domain used ms, SQL `strftime('%s')` uses whole seconds | **Fixed** (`cancelTiming` uses whole seconds); unit and store regression tests |
| 2 | Low/Med | The closed-world check ignored triggers on the dependency tables the M07 guards read | **Fixed** (watched-trigger set); regression test |
| 3 | Low | DV-9 not recorded in governance | **Recorded** in this report and the decision log |
| 4 | Low | N11's U5-after-visit clause can't be the refusing clause by data alone | Documented as unreachable **defence in depth** (B1-L6) |
| 5 | Low | N18 skipped empty tables | **Fixed**: every M07 table is seeded; each delete guard really fires |
| 6 | Low | N16 didn't isolate "another recipient" | **Fixed** (an active authorization for another recipient is refused) |
| 7 | Info | `v7_backfill` binding usable at runtime | **Fixed** together with security F4 |
| 8–9 | Info | Guards check less than their names suggest (tier-2 trust); minor ordering and dead code | Documented under L-M7-1 / L-M7-11; no change |
| 10 | Info | Some v6-only tamper coverage moved to v7 by DV-5 | Documented (B1-L7) |

**Adversarial security review: 47 probes.** All plain-DML attacks on single disposition, release XOR payout, cascade atomicity (all conflict modes × autocommit / BEGIN / SAVEPOINT), generation-B authority, incident forgery and the M06 invariants were blocked. L-M7-2 behaved exactly as documented.

| # | Severity | Finding | Disposition |
|---|---|---|---|
| F1 | High | `PRAGMA ignore_check_constraints` let an outcome contradict its basis, so money could go to the wrong party; also a forged `start_min` | **Fixed**: both guards re-check the mapping; new coherence rules; `integrity_check` at open refuses any CHECK-bypassed row; regression tests |
| F2 | Medium | "Sticky" triggers on `account_status` / `manager_authorizations` were not caught at open | **Fixed** (watched-trigger set); regression test |
| F3 | Low | Raw SQL can re-activate a revoked authorization or swap ids (FK off) | **Open, for owner decision**: a terminal-revoked guard would be a new trigger on an M02 table (new design). Recorded as B1-L3 under L-M7-11 |
| F4 | Low | `v7_backfill` binding usable at runtime | **Fixed** (fixture-v6 only, i.e. during the upgrade); regression test |
| F5 | Low | Any direct-SQL writer can take the reset lock (inherited M05 design) and re-dispose a settled booking | **Open, inherited**: B1-L4 (narrows L-M7-8 finality against direct SQL) |
| F6 | Info | Restoring a dropped guard hides the tamper; forged timestamps; tier-2 gaps | Documented (L-M7-1, L-M7-9, L-M7-11) |

Independence caveat (as M06 B3-L4 / D-M6B3-2): the reviewers were fresh agents started by the implementing session, not humans. **Independent human review was not performed** (optional under CR-009, mandatory before any real launch).

## 10. CI evidence (GitHub Actions; reported exactly as GitHub shows)

| Run | Commit | Event | Linux | Windows unit | Windows browser smoke |
|---|---|---|---|---|---|
| `45804241556` | `cbaf7e5` (T0) | push | cancelled (superseded by the next push) | cancelled | skipped |
| `45804740429` | `ed26192` (T1) | push | success | success | skipped (push) |
| `45810124806` | `e90eee0` (T2) | push | **success** (incl. Playwright) | **failure**: four 5 s timeouts (see below) | skipped (push) |
| `45851460130` | `5a7d644` | push | **cancelled**: my own docs push of `68169ec` superseded it (`cancel-in-progress: true`) | cancelled | skipped (push) |
| `45851973490` | `68169ec` (docs-only on `5a7d644`) | push, attempt 1 | **success** (incl. Playwright) | **failure**: 3 tests (see below) | skipped (push) |
| `45865104696` | `8078334` | push, attempt 1 (the single AUTH-M07-B1-CI-1 diagnostic attempt) | **success** (incl. Playwright) | **success** (`npm test` 4.5 min) | skipped (push) |
| `45867663920` | `8078334` | workflow_dispatch, attempt 1 | **success** (incl. Playwright) | **success** (`npm test` 4.0 min) | **success** |
| `45869426742` | `a24769d` (docs-only) | push, attempt 1 | **success** (incl. Playwright) | **success** | skipped (push) |
| `45873119619` | `7020a8c` (docs-only; ACC-M07-B1 record) | push, attempt 1 | **success** (incl. Playwright) | **failure**: 1726/1727 (see below) | skipped (push) |
| `45877137172` | `a63319f` (AUTH-M07-B1-CI-2) | push, attempt 1 | **success** (incl. Playwright) | **success**: 1727/1727, Vitest 314.88 s (`afterCreateTables` 784 ms, `afterSeedNewTables` 857 ms) | skipped (push) |

*Row added at Batch 2 CP-0 (AUTH-M07-B2), as the owner directed; no other part of this report was changed.*

No authorized no-edit retry (the known-flake exception) was used in any run.

`45810124806` Windows unit had four failures:
- one with the known tracked signature (`bookings-concurrency` "6 parallel pays with the SAME key", 5 s timeout + EPERM cleanup);
- three **new** 5 s timeouts (`migration-v3` fault hook; two `store-v3` reset tests).

The suite took 544 s against about 384 s on T1. The cause was found and fixed in `5a7d644`: every open rebuilt the in-memory v7 reference schema (≈5 ms of ≈8 ms). It is now cached per dependency DDL (reopen ≈3.9 ms locally). No accepted test was changed and no timeout was added.

**`45851973490` (Windows unit, attempt 1; 509 s) had three failures:**
- **`bookings-http-concurrency` (accepted M06 test, unchanged), "create vs create ×10".** In repetition 4 the statuses were `[201, 500]` instead of `[201, 409]`. This is not the known-flake signature, so no retry was used.
- **Two new `m07-m06-compat` tests** (the sub-second 24 h regression and the in/after-window revocation regression) hit the 5 s default timeout.

**AUTH-M07-B1-CI-1 (owner, Option A):**
- **Change:** explicit 20 s per-test timeouts for exactly those two new tests in `8078334`, with no logic, setup or assertion change.
- **Diagnostic attempt:** one push-CI attempt. In `45865104696`, Windows unit passed on attempt 1 and **the HTTP-concurrency 500 did not recur.**
- **Cause:** remains **unconfirmed**. Lock contention (`SQLITE_BUSY` after the unchanged 2,000 ms busy timeout) is a hypothesis, not a diagnosis.
- **Local diagnostics** (scratch databases and uncommitted test files, deleted afterwards; nothing committed):
  - The same create-vs-create race, run directly against the store with the accepted `booking-race-worker.ts` unchanged, gave **80/80 clean outcomes** (one `ok` plus one `booking_exists`, no exception) under heavy CPU load (12 busy processes on 4 cores). That is no sign of a deterministic M07 binding or transaction error on this path.
  - With another connection holding the write lock for more than 2 s, `createBooking` throws `database is locked`, which the unchanged M06 error handler maps to its generic 500. Lock contention can therefore produce exactly `[201, 500]`, but this proves only that the mechanism exists, not that it caused the CI failure.
- **What was not changed:** the busy timeout, M06 error handling, booking API contracts, `bookings-http-concurrency.test.ts` and `booking-http-worker.ts`. The original failure is **not claimed fixed** (B1-L10).

**`45873119619` (Windows unit, attempt 1; Vitest duration 334.64 s) had one failure:**
- **The failing test:** `tests/integration/m07-migration.test.ts` › "faults and refusals leave fixture-v6 untouched" › "fault at afterCreateTables: live database identical, verified backup kept, next start upgrades". It timed out at the 5 s default.
- **Observed durations:** **6,848 ms** for `afterCreateTables` (failed) and **3,945 ms** for `afterSeedNewTables` (passed, and close to the limit). The file took 21,070 ms in that run.
- **Same code passed before:** the code is identical to `8078334`, which passed Windows unit in `45865104696`, `45867663920` and `45869426742`.
- **Not the B1-L10 issue:** the HTTP-concurrency 500 did not recur. This is not the known-flake signature, so no retry was used.

**AUTH-M07-B1-CI-2 (owner):**
- **Change:** one explicit 20,000 ms per-test timeout on the parameterized `fault at ${hook}` test body, so it covers both generated instances (`afterCreateTables` and `afterSeedNewTables`).
- **Why both instances:** both run the same costly sequence of v6 fixture build, fingerprint, faulted upgrade with rollback, backup check and recovery upgrade. One of them failed and the other came within about 1 s of the limit.
- **Unchanged:** every assertion, setup step, fault-injection point and cleanup step. No other timeout, global setting, busy timeout or runner-concurrency setting was changed.
- **Cause:** the cause of the longer duration is **unconfirmed**. Windows runner resource contention is not an established diagnosis. No migration defect was found or fixed (B1-L11).

## 11. Limitations

**Inherited and unchanged:** L-M7-1 … L-M7-12; R1–R10; the M06 B1/B2/B3 limitations; A1 (classroom-only Medium); D-M6B1-1, D-M6B3-1, D-M6B3-2; CR-009; M01 AC8 PENDING; O-05/O-06 OPEN.

**New Batch 1 limitations** (for owner acknowledgement):
- **B1-L1:** local browser runs use Chromium 1243 instead of the pinned 1255 (as M06 B3-L3). CI uses its pinned build.
- **B1-L2:** the reviews were fresh AI agents launched by the implementing session (independence caveat, §9). No human review.
- **B1-L3 (security F3):** `manager_authorizations` is not guarded in SQL, so direct SQL can re-activate a revoked generation. REL then holds again. This is an L-M7-11-class gap; a fix needs a new M02-table trigger and is left for an owner decision.
- **B1-L4 (security F5):** the inherited M05 reset-lock design lets a direct-SQL writer delete and re-dispose a settlement in the isolated-demo database. This narrows L-M7-8 against direct SQL.
- **B1-L5:** the structured catalogues (dispute reasons, incident categories, notification types) are PROPOSED values pending owner vetting, as M06 R7 was.
- **B1-L6:** the U5 "no visit row" clause cannot be the refusing clause by data alone (other guards already make that state unreachable). It is retained as defence in depth.
- **B1-L7:** after DV-5, several older tamper tests exercise the v7 closed-world check instead of the v6 one. The v6 check is still exercised in `migration-v6` (v5→v6 path) and `m07-migration` (tampered v6 refused before backup).
- **B1-L8:** `PRAGMA integrity_check` runs on every open (≈0.5 ms locally on the fixture database). Cost grows with database size; acceptable for the classroom database.
- **B1-L9:** the reset-time and coherence checks rely on trusted code; temp triggers and views are not part of the closed-world check (no persistent effect).
- **B1-L10:** the `bookings-http-concurrency` `[201, 500]` failure (Windows unit, `45851973490` attempt 1) did not recur in the single authorized diagnostic run (`45865104696`). Its cause is unconfirmed (lock-contention hypothesis, §10), so it may be an intermittent Windows timing issue. No M06 behaviour was changed to mask it.
- **B1-L11 (Windows migration-test timing limitation; distinct from B1-L10):**
  - **What happened:** in `45873119619` (Windows unit, attempt 1), the `m07-migration` parameterized fault-hook test took 6,848 ms (`afterCreateTables`, timed out at the 5 s default) and 3,945 ms (`afterSeedNewTables`). The same code passed earlier Windows runs.
  - **What was done:** AUTH-M07-B1-CI-2 gave both instances an explicit 20 s per-test timeout, with no logic, assertion or setup change.
  - **Cause:** unconfirmed. Neither a migration defect nor runner resource contention is established.
  - **Any recurrence** must be reported and investigated without weakening tests or silently changing timeouts, API contracts or database settings.

**Owner-disposition items still open at the acceptance gate:** **B1-L3** (direct SQL can re-activate a revoked manager authorization) and **B1-L4** (direct-SQL use of the inherited M05 reset lock). No authorization trigger was added and the M02 reset-lock semantics were not modified (AUTH-M07-B1; AUTH-M07-B1-CI-1).

## 11a. Owner dispositions (ACC-M07-B1, 2026-11-26, Beijing time)

- **B1-L3: ACCEPTED AS A CLASSROOM-ONLY RESIDUAL LIMITATION.** No new M02 authorization trigger is authorized. The finding stays documented. Remediation and verification are mandatory before any real public launch.
- **B1-L4: ACCEPTED AS A CLASSROOM-ONLY RESIDUAL LIMITATION.** The inherited M05 reset-lock architecture is not modified. The finding stays documented. Remediation and verification are mandatory before a public launch or real financial operations.
- **B1-L10: ACKNOWLEDGED AS AN UNRESOLVED RELIABILITY FINDING.**
  - Its cause is unconfirmed; lock contention is a hypothesis, not a diagnosis. It is not classified as fixed or resolved.
  - Any recurrence must be reported and investigated without weakening tests or silently changing timeouts, API contracts or database settings.
- These dispositions are **not** production security acceptance.
- **Owner Windows W1–W10** is not a Batch 1 gate: the runbook is a B4 deliverable, and the scenarios need B2–B4 routes and UI. It stays mandatory for final ACC-M07 (CR-009).
- **Independent human review was not performed** (CR-009).

## 12. Stop conditions

- **DV-9:** one stop was raised (accepted M06 direct-SQL tests conflicting with the v7 release invariant) and resolved by the owner's DV-9 (Option A).
- **Cascade proof:** passed.
- **Migrations:** no data loss; every fault rolls back; the backups verify.
- **Invariants:** no invariant was weakened.
- **Scope:** no file outside the allowlist; no dependency, CI or schema deviation beyond the approved design.
- **External effects and Windows data:** no real users, payments or notifications; no access to the original Windows M02 data.

**Batch 1 is presented for ACC-M07-B1. Then STOP.**
