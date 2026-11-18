# M02 Batch 1 report — T0–T3 (domain rules, fixture-v2, migration, rollback)

> **Later change (CR-003, 2026-11-19):** the independent human (D4) review mentioned below was made optional for M02 and was not performed. This report is a historical snapshot; current status: `M02_IMPLEMENTATION_REPORT.md`.

**Date:** 2026-11-18 · **Branch:** `claude/relaxed-noether-pu6m0r` (not merged, not deployed)
**Authorization:** owner approved Q1–Q4, N1–N3 and Batch 1 (T0–T3). **T4–T8 NOT AUTHORIZED.**
**Unchanged gates:**
- M01 AC8 (physical projector check) is still **PENDING**.
- The D4 independent human review is required before M02 acceptance.
- PR-001..PR-049 unchanged.

**Plan:** `M02_PLAN.md`.

## 1. What Batch 1 delivers

| Task | Commit | Content |
|---|---|---|
| T0 | `1df3318` | Plan and approved decisions recorded; status lines updated. |
| T1 | `4aa9136` | `src/domain/verification.ts`: mock checks, two account statuses, `capabilitiesOf()`. Companion requires adult age (≥ 18, from the stored persona row), active status and all four checks. |
| T2 | `8604972` | `src/domain/recipients.ts` covers four rules:<br>• self/manager read and act<br>• manager-request and activation rules<br>• `pending → active → revoked` lifecycle<br>• confirmation context: operator, demo mode, no acting persona |
| T3 | this commit | fixture-v2; M02 schema with `NO ACTION` foreign keys; one-active-manager index; kind-checked store writes; FK-ordered reset; verified pre-upgrade backup with atomic v1 → v2 upgrade; bilingual startup error; 4 reset strings → fixture-v2. |

**Not built (T4+):**
- persona or operator API routes for the new data
- any UI beyond the 4 reset strings
- browser tests for M02 flows

The new rules are not yet reachable from the app.

## 2. Modified M01 tests (owner-authorized exception, 2026-11-18)

Only the 5 authorized files changed. No test was removed, skipped or weakened.

| File:line | Before → after | Why the original coverage remains |
|---|---|---|
| `tests/unit/domain.test.ts:30` | `FIXTURE_VERSION` `'fixture-v1'` → `'fixture-v2'` | Still pins the current version label to an explicit literal. |
| `tests/unit/domain.test.ts:32` | keys of `fixtureV1()` → keys of `fixtureV2()` vs `FIXTURE_TABLES` | Still proves the reset baseline covers exactly the registered fixture tables (P-17 guard), now 5 tables. |
| `tests/integration/store.test.ts:24–25` | seed checksum vs `fixtureV1()` → vs `fixtureV2()` (title updated) | Still proves a fresh database is seeded with exactly the baseline. |
| `tests/integration/store.test.ts:27` | `FIXTURE_VERSION` symbol → literal `'fixture-v2'` | Stronger: no longer compares the implementation symbol with itself. |
| `tests/integration/reset.test.ts:12` | `fixtureSum` from `fixtureV1()` → `fixtureV2()` | Every reset test (atomic fault, tamper, marker, epoch, reopen) still compares against the full baseline. |
| `tests/integration/reset.test.ts:28,35,41` | title; result and audit `fixture_version` symbol → literal `'fixture-v2'` | Same assertions, now explicit literals. |
| `tests/integration/ops.test.ts:4,70,148–149` | API `fixtureVersion` `'fixture-v1'` → `'fixture-v2'`; data checksum vs `fixtureV2()` | Still proves the API reports the version and the HTTP reset restores the full baseline (AC2). |
| `tests/integration/server.test.ts:37` | health `fixtureVersion` `'fixture-v1'` → `'fixture-v2'` | Same health contract. |

**Unchanged M01 guarantees:**
- `fixtureV1()` itself is unchanged and frozen. `tests/unit/fixture-v2.test.ts` pins its checksum to the value from M01 commit `8bfcaf1` (`59ad0f3f…`).
- All other M01 tests are untouched and pass, including the 22 browser tests. Those tests read the 4 changed strings by key.

## 3. New tests (T1–T3)

| File | Count | Covers |
|---|---|---|
| `tests/unit/verification.test.ts` | 13 | Underage (17) with all checks → not companion; age 18 → companion; each missing/pending/failed check; restricted → social only |
| `tests/unit/recipients.test.ts` | 24 | P-04, P-05, P-06, I1, I2, I3, lifecycle, self-link, recipient-only manager |
| `tests/unit/fixture-v2.test.ts` | 11 | Frozen v1 checksum; v2 content and derived capabilities; account-only references; fictional-data scan |
| `tests/unit/data-ignored.test.ts` | 1 | `data/` and `data/backups/` are git-ignored |
| `tests/integration/store-v2.test.ts` | 11 | Seed; NO ACTION foreign keys (RB-5); accessors; kind-checked writes; database-level CHECK and one-active index; reset over 5 tables; fault → unchanged |
| `tests/integration/migration.test.ts` | 15 | MIG-1 … MIG-11 (MIG-1/2, MIG-4, MIG-5, MIG-7 and MIG-8 each have two cases) |
| `tests/integration/rollback-compat.test.ts` | 5 | RB-1, RB-2, RB-3, RB-4a, RB-4b against a frozen replay of M01's store (`tests/support/m01-frozen.ts`) |

**Results (Node 24.22.3, Linux):**

| Check | Result |
|---|---|
| Vitest | **205/205** (125 M01 + 80 new) |
| Playwright | **22/22** (M01 suite, both languages, 375/1280) |
| `tsc` | clean |
| `vite build` | clean |
| `npm audit --omit=dev` | 0 vulnerabilities |
| Dependencies | none added |

**The tests catch real defects.** Each safeguard was broken on purpose and the suite turned red:
- CASCADE on a foreign key
- no re-check under the lock
- skipped backup verification
- allowing an existing backup name
- leaving a failed `.partial` behind
- not replacing leftover rows
- dropping the one-active index
- no kind check on writes
- accepting an unknown version

## 4. Migration and backup evidence

- **Fingerprint:** SHA-256 over every schema object (excluding page numbers) and every row of every table, including `meta` (`reset_epoch`, `fixture_version`), `personas` and `audit_events`.
- **Backup:**
  - New name every time: `data/backups/demo-fixture-v1-<UTC>-<8 hex>.sqlite`.
  - Written as `.partial`, then verified (integrity, marker, version, fingerprint), then renamed.
  - Its SHA-256 is stored in `meta` and in the `fixture_upgrade` audit event.
- **MIG-7 (write between snapshot and lock):** the upgrade aborts and applies no changes. The injected write itself remains, because it was not part of the upgrade. The kept backup matches the pre-write state.

## 5. RB-6 — rehearsal with the real M01 code (scratch only)

- **Setup:** M01 source exported from `8bfcaf1` into a scratch folder; `npm ci` from its lockfile. Every database was a scratch copy; the owner's laptop database was never accessed.

| Step | Result |
|---|---|
| M01 creates a v1 database; bio edited | fingerprint `78a8ea09…`, `fixture-v1` |
| M02 upgrades a copy | `fixture-v2`; bio kept; backup `demo-fixture-v1-20261118T113256Z-6e4e2a1d.sqlite`, SHA-256 `282c8fdd…` |
| **Real M01 server on the v2 copy** | Starts; operator login 200; **reset → `500 {"error":"reset_failed"}`**; fingerprint unchanged (`5b55b15c…` before and after) |
| Procedure C on the copy | Pre-rollback copy made; backup SHA-256 matches recorded; restored file fingerprint `78a8ea09…` (= original v1, edited bio present) |
| **Real M01 server on the restored copy** | Reset → `200 {"fixtureVersion":"fixture-v1","resetEpoch":1}`; bio back to the original fixture-v1 text |

**Conclusion:** running M01 code on a v2 database is unsupported for reset. It is safe: the reset fails without changing anything. Procedure C restores a working M01 (owner approval is required on real data).

## 6. Open points for owner review

1. **Startup on your laptop after M02 is merged:** the first start upgrades your existing `data/demo.sqlite` in place and writes a backup to `data/backups/`. Your bios are kept. Nothing happens until you pull the branch and start it.
2. **Fixture-upgrade audit actor:** `system`. The plan did not name an actor.
3. **Restriction default:** an account with no status row is treated as `restricted` (deny by default). Every fixture account has a row, so this only matters if the data is damaged.
4. **Backup rename (theoretical):** the rename could overwrite a file created at the same name in the instant between the existence check and the rename. Only a second process writing to `data/backups/` at that moment could cause it.
5. **Still pending:** naming the D4 reviewer (before acceptance); M01 AC8 projector check.

## 7. Remaining (NOT AUTHORIZED)

| Task | What remains |
|---|---|
| T4 | Persona routes (`actingAccount`, `/api/me` additions, `/api/me/recipients`, `/api/recipients/:id`) |
| T5 | Operator routes and audit |
| T6 | Bilingual UI |
| T7 | Playwright M02 flows |
| T8 | Report, runbook (incl. procedure C), security notes, `/code-review` and `/security-review`, D4 request |
