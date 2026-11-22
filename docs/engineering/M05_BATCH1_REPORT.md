# 共享儿女 — M05 Batch 1 (T0–T2) Implementation Report

**Status (2026-11-22, Beijing time): FORMALLY ACCEPTED by the owner (ACC-M05-B1)** at corrected, tested code `b0247c5`, with deviations D1–D5 approved and limitations B1-L1–B1-L11 acknowledged. Batch 2 is not authorized by this acceptance.

*Historical status before acceptance:* Batch 1 was COMPLETED but NOT accepted; acceptance required a separate owner decision, ACC-M05-B1.

**Authorization:** AUTH-M05-B1 (2026-11-20, Beijing time).
- Baseline: `afd929963b22d190d7ed2b0aad938111f5b45f6f`, the PR #7 merge on `main`.
- Branch: `claude/wonderful-galileo-jt7l4w`.
- Design: `docs/engineering/M05_PLAN.md` Revision 2, covering OD-M5-ALL, CR-006 (M05 only) and the binding clarifications BC-1/BC-2.

**Still NOT authorized:**
- Batch 2 and Batch 3;
- HTTP routes or UI for M05;
- the M04 discovery reservation wiring (T4);
- M06 or later;
- new dependencies;
- any PR or merge;
- deployment;
- any access to the owner's original Windows M02 installation, its database or its backups.

**Tested code:** `b0247c57319e7c005d8ad0368eaaa7e3ac984d1f`, after the owner-authorized Batch 1 review correction (§7.5). The pre-correction tested code was `6d3fdc3`. See §6 for CI.

## 1. Commits

| Task | Commit | Content |
|---|---|---|
| T0 | `e5534c1` | `M05_PLAN.md` (approved Revision 2 with the §9 corrections and the Batch 1 checklist). Decision-log rows MERGE-M04, OD-M5-ALL, CR-006 and AUTH-M05-B1. A current-status paragraph in `CLAUDE.md`, `START_HERE.md`, `02_MILESTONES_ACCEPTANCE_v1.md` and `08_ROADMAP_OPEN_ITEMS.md`. Historical paragraphs are unchanged. |
| T1 | `4bcf8e3` | `src/domain/negotiation.ts` plus `tests/unit/negotiation.test.ts`, written TDD (red first, then green). |
| T2 | `cbfc0c4` | fixture-v5 schema, invariants, guarded reset, v4→v5 migration, `src/store/proposals.ts`, the bounded M03 hook, and the integrity, concurrency, migration and privacy tests. |
| Review fix | `690f04e` | `/code-review` findings 1–3 (§7.1). |
| Review fix | `6d3fdc3` | CR-006 adversarial review hardening, F1–F5 and F8 (§7.3) |
| Report | `17e5355`, `de8edad` | This report (docs only) |
| **Review correction** | **`b0247c5`** | Owner-authorized B1-L7 correction: no cross-requester proposal id in the Path B duplicate refusal (§7.5) |

## 2. Files changed

| Kind | Files |
|---|---|
| **New source** | `src/domain/negotiation.ts`, `src/store/proposals.ts` |
| **Changed source** | `src/domain/fixture.ts` (`FIXTURE_VERSION = fixture-v5`, `V5_TABLES`, `fixtureV5()` = v4 plus three empty tables, `FixtureV4Data`) |
| | `src/store/schema.ts` (`V5_SCHEMA`, `V5_OBJECTS`, delete/insert order, column lists) |
| | `src/store/db.ts` (v5 open chain, `assertV5Structure`, `assertNoMaintenanceLock`, proposal read helpers, dump, `EXCLUDED_TABLES += maintenance_lock`) |
| | `src/store/upgrade.ts` (`upgradeFixtureV4ToV5`, `V5_BACKUP_META`; v3→v4 now explicitly targets `fixture-v4`) |
| | `src/store/reset.ts` (lock inside the existing transaction) |
| | `src/store/orders.ts` (**bounded M03 hook**, OD-M5-7: `editOrder` on a submitted order and `closeOrder` call `lapseLiveProposalsForOrder` in their own transaction) |
| **New tests** | `tests/unit/negotiation.test.ts`, `tests/integration/proposals-store.test.ts`, `proposals-sql-guards.test.ts`, `proposals-concurrency.test.ts`, `migration-v5.test.ts`, `tests/support/snapshot.ts`, `tests/support/race-worker.ts` |
| **Extended test** | `tests/unit/repo-hygiene.test.ts`: only the approved store files may reference `maintenance_lock`, and only `reset.ts` may insert it |
| **Bounded baseline edits** | §5 |
| **Docs** | the T0 files and this report |

**Not touched:**
- routes, `app.ts` and the client;
- `src/domain/discovery.ts`, so M04 discovery behaviour is unchanged;
- the e2e specs, CI workflow, `package.json` and lockfile.

No dependency was added.

## 3. What was built

### T1: pure domain (`negotiation.ts`)

**Terms validators:**
- **Path A** (OD-M5-3, OD-M5-17):
  - a fixed order keeps its slot exactly;
  - a flexible order needs a date inside its window, with start and end inside the order's band;
  - the 30-minute grid, 08:00–19:30 starts, an end time no later than 20:00 and the 60-day horizon all apply;
  - the start must be later than now (OD-M5-14);
  - the companion's profile is ignored.
- **Path B:**
  - category must be one of the profile's activities, area one of its service areas;
  - `park_walk` is public only;
  - the start and end must fall inside one band of an available weekday/weekend slot (OD-M5-12).
- **Default price (OD-M5-11):** rate × hours, rounded to whole yuan, clamped to ¥20–¥500.

**Strict body parsers:**
- Key allowlists only; any forged or extra key returns `invalid_field: body`. There is no free text anywhere (OD-M5-10).
- A counter must change at least one material term.

**State machine** (plan §1.1, T1–T9):
- `nextAfterCounter`: a counter on an agreed proposal **reopens** it and **keeps the reservation**.
- `nextAfterAccept`: an agreement needs both parties' acceptances of the **current** revision.
- Exits and lapses clear `agreed_revision` and `reserved` (§9.3).

**`checkAction`** (§3.4 table, exhaustively unit-tested):

| Rule | Result |
|---|---|
| Terminal proposal | `invalid_transition` |
| Repeating one's own acceptance of the current revision | idempotent no-op |
| Reject by anyone except the awaiting party | `invalid_transition` |
| Proposal expired | `proposal_unavailable` (no action at all) |
| Exit (reject/withdraw) while live and not expired | always allowed |
| Progress by an actor without their own capability | 403 |
| Progress while the counterparty, the requester's authority or the source is unavailable | 409 `proposal_unavailable` |
| Counter beyond revision 20 | `revision_limit` |

Actionability **never** looks at discoverability.

**Other helpers:**
- `holdsLiveReservation`: an expired reservation is ignored by derived listing (§9.4).
- Projections:
  - The companion view has no order id, account ids, requester or recipient identity, or description.
  - The requester view names the companion only by public alias.
  - Both projections have exact key sets.

### T2: store

**fixture-v5:**
- STRICT tables `proposals`, `proposal_revisions`, `proposal_acceptances` and `maintenance_lock`.
- Invariants I1–I12 and I9a–c exactly as in plan §3.2/§9.1/§9.3 (comment block at the top of `V5_SCHEMA`).
- The deferred composite foreign key (I12) requires the current revision to exist at COMMIT.

**`proposals.ts`:**
- Operations: `createFromOrder`, `createFromProfile`, `counterProposal`, `acceptProposal`, `rejectProposal`, `withdrawProposal`, and `lapseLiveProposalsForOrder` (for the M03 hook).
- Each one is a single `store.transaction` (BEGIN IMMEDIATE).
- **P1–P5 only read; every refusal is decided before the first write** (BC-1).
- **P6:** the scoped expiry sweep (OD-M5-18) runs only after authorization and validation, and commits only together with the successful write.

**Guarded reset (§9.1):**
- The lock row is inserted and removed inside the existing reset transaction.
- A rollback removes it along with everything else.
- Opening a database with a committed lock row is refused.

## 4. Tests and results (local, Node 24.22.3, Linux)

| Suite | Result |
|---|---|
| Baseline at `afd9299` before any change | typecheck, build, **847 / 847** unit/integration |
| Unit/integration at the tested code `6d3fdc3` | **1255 / 1255** (48 files), typecheck clean, build OK |
| Playwright full suite (mobile 375 + desktop 1280, zh/en), at `6d3fdc3` | **158 / 158** on the rerun. The first run gave 157/158: one M03 reset test (mobile, zh-CN) failed once. It then passed **256 / 256** in a 4× repeat of the M03 browser suite on both viewports, It is recorded as an **intermittent failure whose cause has not been established** (B1-L9). |
| Unit/integration at `b0247c5` | **1255 / 1255** (48 files; the B1-L7 test is extended, not added), typecheck clean, build OK |
| Playwright full suite at `b0247c5` | **158 / 158** on the first run |

New tests by file:

| File | Tests | Covers |
|---|---|---|
| `tests/unit/negotiation.test.ts` | 325 | Validators, parsers, state builders. An **exhaustive §3.4 table: 6 states × 6 conditions × 2 parties × 4 actions** checked against an independent oracle. Projection key sets. |
| `proposals-store.test.ts` | 30 | **AT-07/AT-14** (¥80 → ¥100, stale accept refused, agreement on rev 2 with both acceptances). **Path B convergence** (identical agreed shape). **P-07** (a reopen keeps the reservation; the old revision is refused). Flexible bounds. Fixed slot kept. Reservation exclusivity and release. Lapse at the first agreement. M03 edit/close hooks. Path B binding constraints. Create refusals. Non-party identical `not_found`. Forged bodies. Exit vs progress under restriction, revocation and loss of companion eligibility. Expiry: positive flexible case and negative fixed case (§9.4). Rollback of a sweep on a fault after the sweep. Audit privacy. Reset. **Every refusal is checked by `refusedWithoutMutation`: an independent read-only-connection fingerprint of every table plus audit count and max seq (BC-2; no `data_version`).** |
| `proposals-sql-guards.test.ts` | 30 | Direct-SQL negatives for **I1** (the full NULL-safe truth table, also with the guard triggers dropped, to prove the CHECK/STRICT layer alone) and **I2–I12, I9a–c**. Reset fault rollback. Committed-lock refusal on open. Adversarial regressions: REPLACE / INSERT OR REPLACE attacks, revision gap, reservation without agreement, extra or weakened objects refused on open, hook outside a transaction. |
| `proposals-concurrency.test.ts` | 6 | **Worker threads, each with its own SQLite connection**, released together by a shared barrier (real BEGIN IMMEDIATE contention): two competing agreements give exactly one agreed and one lapsed; accept vs counter never agrees on a revision the requester did not accept; a reopened reservation racing a competitor's create makes the competitor fail; 10× create gives 1 row; 6× accept gives 1 acceptance and 1 agreement; withdraw vs accept stays coherent. Invariants are re-checked after each race. |
| `migration-v5.test.ts` | 16 | v4→v5 with a verified backup (fingerprint, integrity, sha, meta), exact row preservation, one audit event. A no-op reopen. Fault hooks. Changed-after-backup refusal. The v1→v5 chain (4 backups, 4 events). Fresh seed. Unknown version. Missing M05 object refused. Relabelled database with empty leftovers. Tampered or case-variant leftover object refused before COMMIT. Leftover rows refused. **RB5 rollback rehearsal** (restore the verified v4 backup). |
| `repo-hygiene.test.ts` | +1 | The lock is referenced only in the approved files. |

### 4.1 One-time rollback rehearsal with the real baseline code

Run on scratch copies in the session scratchpad only, using a `git worktree` of `afd9299`:

1. A fixture-v5 database created by the new code, containing one proposal, was opened by **baseline `afd9299` code**. It was refused with `Refusing to open: unknown fixture version "fixture-v5"`. The file SHA-256 was unchanged (`8f4d2d05…` before and after).
2. A fixture-v4 database seeded by baseline code was upgraded by the new code, which wrote the backup `demo-fixture-v4-…sqlite`. That backup was restored over the live file, with a copy of the v5 file kept first. Baseline code then opened it normally as `fixture-v4`.

## 5. Bounded baseline test edits (M01–M04 tests)

Every edited line carries the comment `// M05 baseline (OD-M5-13)` (60 lines in 13 files). The edits are of only these kinds:
- the current-version constant and labels: `'fixture-v4'` → `'fixture-v5'` where a test asserts the current or chain-end version;
- `fixtureV4()` → `fixtureV5()` where a test compares with the current baseline;
- fixture table count 11 → 14;
- upgrade-chain audit/backup counts +1, with an added assertion for the v4→v5 event (the v3→v4 assertions are kept, at shifted positions);
- one "unknown version" test relabelled from `'fixture-v5'` (now a real version) to `'fixture-v9'`;
- removal of `fixtureV4` imports that became unused.

Files edited: `ops-m02`, `server`, `store-v4`, `migration`, `store-v3`, `migration-v4`, `migration-v3`, `rollback-compat`, `store`, `ops`, `store-v2`, `reset` (all in `tests/integration`) and `tests/unit/domain`.

**No authorization, privacy or negative assertion was removed or weakened.** The e2e specs are untouched; two of their comments still say "fixture-v4", which is accurate for the data they use, because v5 adds only empty tables.

## 6. CI

| Run | Commit | Event | linux (unit, build, audit, full Playwright) | windows-unit | windows-e2e-smoke |
|---|---|---|---|---|---|
| [44757824529](https://github.com/Apophilsdepute/gongxiang-ernv/actions/runs/44757824529) | `690f04e` | push | success | success | skipped (push) |
| [44762852793](https://github.com/Apophilsdepute/gongxiang-ernv/actions/runs/44762852793) | `6d3fdc3` | push | success | success | skipped (push) |
| [44802832925](https://github.com/Apophilsdepute/gongxiang-ernv/actions/runs/44802832925) | `6d3fdc3` | workflow_dispatch | cancelled (superseded) | cancelled (superseded) | **success** (`@smoke`, mobile) |
| [44803141642](https://github.com/Apophilsdepute/gongxiang-ernv/actions/runs/44803141642) | `17e5355` (this report; docs only) | push | success | success | skipped (push) |
| [44807215901](https://github.com/Apophilsdepute/gongxiang-ernv/actions/runs/44807215901) | **`b0247c5`** (B1-L7 correction) | push | **success** | **success** | skipped (push) |
| [44986247738](https://github.com/Apophilsdepute/gongxiang-ernv/actions/runs/44986247738) | **`b0247c5`** | workflow_dispatch | **success** | **success** | **success** (`@smoke`, mobile) |

**Evidence at the corrected tested code `b0247c5` (current):** all three jobs passed in one dispatch run, **44986247738**:
- `linux`: typecheck, unit/integration, build, audit and the full Playwright suite on both viewports;
- `windows-unit`;
- `windows-e2e-smoke`.

`linux` and `windows-unit` also passed in push run **44807215901**. No commit was pushed while the dispatch run was active.

**Earlier evidence at the pre-correction code `6d3fdc3`:**
- `linux` (unit/integration, build, audit, full Playwright) and `windows-unit` passed in push run **44762852793**.
- `windows-e2e-smoke` passed in dispatch run **44802832925**.

The `linux` and `windows-unit` jobs of the dispatch run were cancelled by the workflow's per-branch concurrency rule when this report was pushed. They had already passed for the same commit in 44762852793.

The `windows-e2e-smoke` job runs only on a PR into `main` or on a manual dispatch. It was therefore started by dispatching the CI workflow on the development branch. No PR was opened.

## 7. Reviews (AI-assisted; limitations in §7.4)

### 7.1 `/code-review` (high effort) on `afd9299..cbfc0c4`

| # | Severity | Finding | Disposition |
|---|---|---|---|
| 1 | important | Path B duplicate check and expiry sweep covered only the actor's own proposals, while index I7 is keyed on (profile, recipient). A second requester for the same recipient (a self account plus a manager) would get a raw UNIQUE error, or be blocked by an expired row. | **Fixed** in `690f04e`: added `listProposalsForProfileRecipient` and a regression test |
| 2 | nit | The v4→v5 upgrade accepted empty leftover M05 objects without checking their definitions. | **Fixed**: leftover M05 objects must match `V5_SCHEMA` SQL exactly; a tampered same-name trigger aborts the upgrade (test added) |
| 3 | nit | `closeOrder` wrote the lapse audit events before `order_closed`. | **Fixed**: cause before effect (test added) |

### 7.2 `/security-review` on `afd9299..690f04e`

- **No finding at confidence ≥ 8**, and none at confidence ≥ 7.
- Reviewed: SQL injection (all values bound; identifiers are constants), non-party access, acting as the other party, eligibility bypass, agreement-invariant bypass, mutation on refusal, data exposure in projections and audit, upgrade path handling.
- One sub-threshold observation (about 4/10; **since corrected in `b0247c5`, see §7.5**): a duplicate refusal for the same recipient returns the existing proposal id even when another authorized requester created it. That id is opaque, and the caller cannot act on it (`not_found`).

### 7.3 CR-006 adversarial AI review of `V5_SCHEMA` and `store/proposals.ts`

An independent AI agent was given the I1–I12, I9a–c, P1–P6 and BC-1/BC-2 checklist. It tried to break the schema and the transactions with direct-SQL experiments on in-memory databases built from `V5_SCHEMA` and `fixtureV5()`.

**Checklist result (§9 of the plan):** I1, I2, I3–I6, I7, I10–I12, P1–P6/BC-1/BC-2, authorization and concurrency **PASS**. I8 and I9a–b **FAIL** (F1), and the upgrade had concerns (F3, F4).

| # | Severity | Finding | Disposition |
|---|---|---|---|
| F1 | **medium** | `INSERT OR REPLACE` / `REPLACE INTO` bypassed I8, I9a and I9b. REPLACE's implicit delete fires no trigger while `recursive_triggers` is off, so it could rewrite an immutable revision or acceptance and revive a withdrawn proposal with a new companion. The application never issues REPLACE. | **Fixed (`6d3fdc3`):** every M05 insert guard also rejects an existing key. Regression tests added. |
| F2 | low | Two +1 revision steps in one transaction left a gap in the revision history. | **Fixed:** a step is refused unless the old current revision has a row. |
| F3 | low | The structure check compared names only: an extra hostile trigger, or a weakened same-name trigger, in a fixture-v5 file was accepted. | **Fixed:** `v5SchemaProblems` compares `(name, sql)` of every M05 object, and of every trigger reaching into M05 tables, with `V5_SCHEMA`. It runs on every open, so an extra or weakened object is refused. |
| F4 | low | Case-variant leftover names slipped past the upgrade's checks; the upgrade committed and the database was then refused. | **Fixed:** the full schema check now runs inside the upgrade **before COMMIT** and is case-insensitive. |
| F5 | info | The I3 CHECK allowed `reserved=1` on an open proposal that was never agreed. | **Fixed:** new trigger `proposal_reserve_on_agreement`. |
| F6 | info | Accepting an agreed proposal again is an idempotent no-op, where the §3.4 table says `invalid_transition`. | Kept; presented as deviation **D1** for owner approval. |
| F7 | info | The refusal order differs from §9.2. | Kept; presented as deviation **D2**; no mutation impact. |
| F8 | info | The exported lapse hook did not check that it runs inside a transaction. | **Fixed:** it throws outside a transaction. |
| F9 | info | The hygiene allowlist includes `upgrade.ts`, and the insert regex was narrow. | **Fixed:** the regex now also matches `INSERT OR ...`, `REPLACE` and quoted forms. `upgrade.ts` stays allowed because it only reads the table name in its leftover check. |
| F10 | info | The planned `store-v5.test.ts` does not exist. | The same coverage is in `proposals-store`, `proposals-sql-guards` and `migration-v5` (deviation **D5**). |
| F11 | info | The database does not bind a proposal's parties to its order or profile row; only the domain does. Moderator decisions do not lapse proposals (none can be live on a held order). | Accepted as limitation **B1-L10**. |
| F12 | info, pre-existing | If SQLite auto-rolls back on SQLITE_FULL, IOERR or NOMEM, the `ROLLBACK` in `store.transaction` can throw and mask the original error. Data stays consistent. | Pre-existing since M01; recorded as **B1-L11**. |

The reviewer reported these limitations of its own work:
- it ran read-only experiments on in-memory databases;
- it checked store-level authorization and BC-2 by reading the code rather than by running them;
- it did not run a multi-process or Windows file-locking test.

### 7.4 Limitations of the reviews

- All three reviews were run by AI models in this same session's tooling. They are not independent human review: under CR-006 that is optional for M05, and it was **not performed**.
- They are not a security certification and cannot prove the absence of defects.
- The concurrency tests run in one process, with worker threads and separate connections. They exercise real SQLite lock contention but cannot enumerate every interleaving.

### 7.5 Owner-authorized Batch 1 review correction (`b0247c5`)

**Change:** `createFromProfile` returns `duplicate_proposal` **with** `existingId` only when the existing live proposal for the (profile, recipient) pair belongs to the **same requester account**. Any other authorized requester for that recipient, for example the recipient's own account against their active manager, receives `{ ok: false, error: 'duplicate_proposal' }` with no id or other metadata. Unauthorized requesters keep the earlier refusals: `requester_not_eligible`, or `not_found` for a recipient they may not act for, such as a revoked manager. Path A needed no change, because its duplicate check already covers only the companion's own applications.

**Regression test** (`proposals-store.test.ts`, the B1-L7 case), with every refusal BC-2-checked:
- 王阿姨 (self account) creates a direct request.
- 李女士, set up as an active manager of r-wang for the test, gets the generic refusal. The test asserts its exact shape and that the response does not contain 王阿姨's proposal id.
- 王阿姨's own retry still receives `existingId`.
- An unrelated account gets `requester_not_eligible`.
- After the test manager link is revoked, 李女士 gets `not_found`.

The test fails against the previous code (verified by temporarily restoring the old `proposals.ts`) and passes with the fix.

## 8. Limitations and open items (Batch 1)

| # | Limitation |
|---|---|
| B1-L1 | **No HTTP routes and no UI** (Batch 2/3). The negotiation engine is reachable only from the store layer and the tests. |
| B1-L2 | **M04 discovery does not yet hide reserved orders.** `isListable` wiring is T4 (Batch 2). Until then, create-A on a reserved order returns `not_found`, but the M04 list and C03 still show the order. There is no user impact because no M05 UI exists yet. |
| B1-L3 | Expiry is derived on read and persisted only by a later authorized write on the same order or (profile, recipient) pair (OD-M5-18). An untouched expired row stays live in storage until reset; all logic ignores it. |
| B1-L4 | Real-clock dates (OD-M5-13): the last seeded order leaves discovery after 2026-12-22 18:00 Beijing time (as M04 B1-L1). `o-wang-1` cannot be applied to after 2026-12-19 10:00. The owner's Windows checks should be done by about 12-18. |
| B1-L5 | No time-overlap check between a companion's agreements: they are not bookings. Overlap belongs to M06. |
| B1-L6 | Companion profiles are read-only (M04 trigger), so "paused profile" is covered only through owner ineligibility. A `paused` value cannot be written outside the fixture. |
| B1-L7 | **Resolved in `b0247c5`** (§7.5): a different authorized requester now receives a generic `duplicate_proposal` without the existing id. |
| B1-L8 | Pre-existing limitations of M01–M04 are unchanged, including M01 AC8: the physical projector check is still pending. |
| B1-L9 | **Intermittent; cause not established.** One M03 browser test (operator reset, mobile, zh-CN) failed once locally on the first full run at `6d3fdc3`. The immediate full rerun passed 158/158, a 4× repeat of the M03 browser suite on both viewports passed 256/256, and the full run at `b0247c5` passed 158/158. The failure details of the first run were not captured, so no root cause is claimed. No M05 code reaches the browser in Batch 1. |
| B1-L10 | The database does not bind a proposal's parties or fixed terms to its order or profile row; only the domain code does, at creation (adversarial F11). |
| B1-L11 | Pre-existing M01 `store.transaction` behaviour: after an auto-rollback (SQLITE_FULL, IOERR or NOMEM), the explicit ROLLBACK can mask the original error (adversarial F12). |

**Deviations from the approved plan, presented for approval:**
- **D1, idempotent accept on an agreed proposal.** The §3.4 table lists "accept on agreed → `invalid_transition`". The implementation instead treats a party re-accepting a revision it already accepted (open **or** agreed) as an **idempotent 200 no-op**, as §3.2 item 4 and §3.3 prescribe. This keeps double-clicks harmless. No state change is possible either way.
- **D2, order of checks for party actions.** The implemented order is P1 → P2 → body (400) → `expectedRevision` (409 `stale_revision`) → `checkAction` (transition 409 / capability 403 / actionability 409 / expiry 409 / revision limit 409). This differs from §9.2, which puts capability before the body and revision checks and expiry last. All of these are read-only steps before any write, so BC-1/BC-2 are unaffected. Only which error is shown first can differ.
- **D3, own profile and own-side direct requests.** A direct request to one's own profile, or to a companion who is on the recipient's requesting side, returns `not_found`, the same as an unknown profile.
- **D4, profile required for applications.** A companion-eligible account without a companion profile receives `companion_profile_required` (403-class) when applying. This is the OD-M5-9 "applicant needs a profile" rule; the plan did not name the code.
- **D5, test file naming.** The planned `store-v5.test.ts` was not created. Its coverage is in `proposals-store.test.ts`, `proposals-sql-guards.test.ts` and `migration-v5.test.ts`.

## 9. Isolated Windows checks

There are no owner-facing screens in Batch 1, so the owner Windows checks W1–W10 (plan §7) belong to Batch 3. The Windows CI unit job runs the full unit/integration suite, including migration, concurrency and SQL-guard tests, on `windows-latest`.

No Windows database was touched.

## 10. Owner decision requested

Please review this report and decide **ACC-M05-B1**, including approval of deviations D1–D5 and acknowledgement of B1-L1–B1-L11.

Batch 2 (T3–T4) remains NOT authorized until you separately authorize it.
