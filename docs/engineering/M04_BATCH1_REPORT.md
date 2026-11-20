# M04 Batch 1 report (T0–T2) — FORMALLY ACCEPTED

**Status (updated 2026-11-20, Beijing time):**
- Implemented under **AUTH-M04-B1** on 2026-11-19, against approved design checkpoint `9948a8a` (`M04_PLAN.md` Revision 2).
- **FORMALLY ACCEPTED by the project owner on 2026-11-20** (ACC-M04-B1), at tested code `f0b42e4e589c64d00f861bb9178f0f305bbe9d8f` and pre-acceptance report `df96abfdd15859a9c938c2050e5360852301d9ce`. Deviations D1–D4 expressly approved; limitations B1-L1–B1-L5 acknowledged and accepted, remaining unresolved.
- **M04 as a whole NOT YET ACCEPTED.** Batch 2 (T3–T4), Batch 3 (T5–T7), PR, merge, deployment, M05 and any original Windows M02 database or backup operation remain **NOT AUTHORIZED**.
- The original Windows M02 installation and its backups were **not** accessed. Every migration test used newly created, disposable temporary databases.
- Independent human review: **not performed** (optional for M04 under CR-005).

## 1. Commits (one per task)

| Task | Commit | Content |
|---|---|---|
| T0 | `41b7f32` | Records AUTH-M04-B1 in the decision log and updates the status lines in `CLAUDE.md`, `START_HERE.md`, `M04_PLAN.md`, the roadmap and the open items. |
| T1 | `fd26d99` | `src/domain/discovery.ts`, `src/domain/companions.ts`; 41 unit tests. |
| T2 | `f0b42e4` | fixture-v4, V4 schema, v3→v4 upgrade, opaque refs on order creation, reset; 38 new integration tests; bounded baseline edits. |
| Report | `df96abf` | Pre-acceptance implementation report (documentation only). |
| Acceptance record | later documentation-only commit | Owner sign-off `ACC-M04-B1`; accepted code unchanged. |

## 2. What was built

**T1: pure domain logic (no HTTP, no database).**

`discovery.ts`:
- **Viewer gate:** `canBrowseOrders` (currently eligible companion).
- **Listability:** `isListable` requires a published order, re-checks the requester's authority (M03 OD-9) and applies expiry through `scheduleStillOpen`:
  - fixed orders: open until the start instant (exclusive);
  - flexible orders: on the final day, open only until the end of the chosen morning or afternoon band (exclusive), in Beijing time.
- **Own-side exclusion:** `isOwnSide`.
- **Filters:** `parseDiscoveryFilter` accepts category, area, place and from/to only. Unknown or forged keys, repeated keys and bad values → `invalid_filter`.
- **Projections:** `discoveryCard` and `discoveryDetail` use one explicit field allowlist with **no description**, ids, names or timestamps.
- **List and map from one array:** `buildDiscoveryResult` / `discoverFor`.

`companions.ts`:
- **Row validation:** `parseProfileRow` checks that the alias differs from the persona name, that alias and headline contain no contact data, that `errand` is excluded and that the rate is ¥20–¥200/h.
- **Browse rule:** `canBrowseCompanions` (requester with an actable recipient).
- **Visibility:** `isProfilePublic` (listed **and** the owner is currently eligible).
- **Projections:** `profileView` shows the alias only; `ownProfileView` is read-only.
- **Filters** for activity and area.
- **No edit path.**

**T2: storage.**

New tables, plus a fixture data change:
- `order_refs`: CHECK `l-` + 16 hex, UNIQUE, immutable (trigger).
- `companion_profiles`: catalog CHECKs. An insert trigger checks the JSON arrays, that the owner is an account, and that the alias neither contains nor is contained in `personas.display_name`. **Every UPDATE is refused** (read-only in M04). No address, contact, eligibility or age column exists.
- `fixtureV3()` stays frozen. `fixtureV4()` = fixture-v3 + three published orders + their pass screenings + refs + two profiles.

| Added order | Area | Category / schedule | Requester → recipient |
|---|---|---|---|
| `o-wang-4` | Chaoyang | reading, fixed 12-20 10:00, 90 min, ¥60 | 王阿姨 → r-wang |
| `o-li-3` | Dongcheng | park_walk, flexible 12-19→12-21 morning, 60 min, ¥50 | 李女士 → r-li |
| `o-wang-5` | Fengtai | smartphone, fixed 12-22 14:00, 60 min, ¥40 | 王阿姨 → r-wang |

| Profile | Public alias | Underlying persona |
|---|---|---|
| `cp-7e2b9c4f1a08d653` | 晨光同学 | 小陈 |
| `cp-b40d6a1e93f7c285` | 星河同学 | 小周 |

**Upgrade (`upgradeFixtureV3ToV4`):**
- Writes a verified `VACUUM INTO` backup, then re-checks the fingerprint under `BEGIN IMMEDIATE`.
- Inserts only the approved rows. A conflicting id aborts the upgrade.
- Assigns every existing order a ref: the fixed constant for seeded ids, a random one for runtime orders.
- An **in-transaction preservation check** compares every pre-existing row of every pre-existing table and aborts if any changed.
- Records `upgrade_v4_backup_*` in meta and writes one audit event.

**Other store changes:**
- `openStore` chains v1→v2→v3→v4 with one verified backup per step and refuses v4 databases that are missing M04 objects.
- `createOrderDraft` inserts the order's ref in the same transaction.
- Reset restores all eleven tables.

**Accepted M03 code touched (minimal):**
- `createOrderDraft`: one added line.
- `upgradeFixtureV2ToV3`: its target is pinned to `FIXTURE_V3_VERSION`, because `FIXTURE_VERSION` is now v4. Its behaviour is unchanged.
- The v1→v2 and v2→v3 steps also clear *leftover* M04 rows, extending M03's existing leftover-clearing pattern.

M03 screening, moderation, transitions, authorization and projections are unchanged.

## 3. Bounded regression-test edits (M03 OD-14 style)

Every edited line is marked `M04 baseline (OD-M4-2/OD-M4-13)`. No authorization or negative assertion was removed or weakened.

| File | Edit |
|---|---|
| `tests/unit/domain.test.ts` | Version constant becomes `fixture-v4`; fixture keys come from `fixtureV4()`. |
| `store.test.ts`, `store-v2.test.ts`, `reset.test.ts`, `ops.test.ts`, `ops-m02.test.ts`, `server.test.ts`, `rollback-compat.test.ts` | Current baseline becomes `fixtureV4()` / `'fixture-v4'`; two test titles are made version-neutral. |
| `store-v3.test.ts` | `FIXTURE_TABLES` length 9 → 11; seed and reset comparisons use the current baseline. Frozen-v3 integrity tests are unchanged. |
| `migration.test.ts` | Chain end state becomes v4; three upgrade audit events instead of two. |
| `migration-v3.test.ts` | Chain end state becomes v4. The v2→v3 audit event is still checked exactly (now `at(-2)`), and the v3→v4 event is checked additionally. The "unknown version" probe changes from `fixture-v4` (now known) to `fixture-v9`. |
| `orders-api.test.ts` | 王阿姨's own-order list adds `o-wang-4` and `o-wang-5` (OD-M4-13). |

The end-to-end tests needed no changes.

## 4. Test evidence (local, Linux, Node 24.22.3)

| Suite | Result |
|---|---|
| Vitest unit + integration | **795 passed** in 39 files, including 79 new (T1: 41; T2: store-v4 21, migration-v4 17). Baseline before M04: 716 in 35 files. |
| Playwright, full (mobile 375 px + desktop 1280 px, zh-CN/en) | **114 passed**, unchanged M01–M03 suites |
| `tsc --noEmit` | clean |
| `npm audit --omit=dev` | 0 vulnerabilities; no dependency changes |

**Mutation checks (T1, run once, reverted):** each change below made at least one test fail.
- Making the band end inclusive.
- Leaking the description into the card.
- Removing the own-side exclusion.
- Leaking `persona_id` into the profile view.
- Removing the OD-9 requester-authority check.

**CI:** all three jobs passed (§7).

## 5. Migration and rollback verification

All on disposable temporary databases.

`migration-v4.test.ts`:
- **MIG4-1 (preservation):** an edited v3 database (edited bio and order, decided case, runtime published order, restricted account, extra audit event) upgrades with every pre-existing row unchanged, exactly the approved rows added, one ref per order, a verified v3 backup (fingerprint, integrity, SHA-256 recorded) and one audit event. Reopening is a no-op. A later reset restores the full fixture-v4 baseline.
- **MIG4-2 (faults and guards):** faults after table creation or after seeding leave the database byte-identical (still v3), and the next start succeeds. The preservation guard aborts if any existing row would change. A pre-existing `o-wang-4` aborts the upgrade.
- **MIG4-3 (backup failures):** a failed `VACUUM INTO`, a tampered backup, an existing target name and a write between snapshot and lock all abort before the live database is touched.
- **MIG4-4 (chain):** v1→v4 produces three backups and three audit events. A fault in the v3→v4 step leaves a consistent v3 database. A relabelled database with leftover M04 rows re-upgrades consistently.
- **MIG4-5 (refusals):** an unknown version, or a v4 database missing an M04 table or trigger, is refused and left unchanged.
- **RB4 (procedure C):** a non-overwriting pre-rollback copy, then restoring the verified v3 backup, returns every M03-era row exactly.

**Cross-version rehearsal (manual, scratch only)** using the real M03 code at `0adb0dc` in a temporary worktree:
1. M03 code created a fixture-v3 database.
2. The M04 code upgraded it (backup `demo-fixture-v3-…sqlite`).
3. M03 code then **refused** the v4 file with "unknown fixture version "fixture-v4"" and left it unchanged.
4. After restoring the v3 backup (SHA-256 identical), M03 code opened it normally (5 orders).

The worktree and data were deleted afterwards.

## 6. Security and privacy findings; unresolved limitations

**Findings:**
- **F1 (fixed during T2, test-only):** an alias-vetting test flagged `周末` in a seeded headline because 周 is also a persona surname. The headline was reworded to `休息日…`; the check was **not** weakened.
- **F2 (fixed during T2):** the M02/M03 chain steps would have failed closed on leftover M04 rows (MIG-10). They now clear those rows, in the same way M03 already clears its own leftovers.
- No other findings. **No AI `/code-review` or `/security-review` has been run for Batch 1 yet**; the plan schedules these for T7, and they can be run on request.

**Limitations (new, M04 Batch 1):**

| # | Limitation |
|---|---|
| B1-L1 | Expiry follows the real clock. After 2026-12-22 18:00 Beijing time, every seeded order drops out of discovery (analogous to M03 L6). Tests inject `now`. |
| B1-L2 | Descriptions are never disclosed by the M04 projections. They are still stored, and they are still visible to their own requester and to moderators exactly as in M03. The contact guard is only a pattern heuristic (M03 L4). |
| B1-L3 | District-level buckets with small counts can narrow down a fictional request. This is accepted design (synthetic data only). |
| B1-L4 | Protections at the database level are defence in depth. The trigger compares the alias with the persona name only as literal substrings; it is not a semantic or homophone check. |
| B1-L5 | Nothing is yet served over HTTP or shown in the UI. The role matrix (§8), the 404 identity and the leak scans over HTTP responses are Batch 2 work. |

M03 limitations L1–L11 remain unchanged and accepted.

## 7. CI

Manual `workflow_dispatch` run **`44566976848`** on the tested code `f0b42e4` (it covers all three jobs; the concurrency group cancelled the overlapping push run `44566909247`, which is expected):

| Job | Result | What it ran |
|---|---|---|
| `linux` | **success** | typecheck, `npm test`, build, `npm audit --omit=dev --audit-level=high`, full Playwright suite |
| `windows-unit` | **success** | typecheck, `npm test`, build (migration and backup tests on Windows/NTFS) |
| `windows-e2e-smoke` | **success** | Playwright `@smoke`, mobile project |

Link: https://github.com/Apophilsdepute/gongxiang-ernv/actions/runs/44566976848. The commit adding this report changes documentation only.

## 8. Deviations from Revision 2

| # | Plan text | Implemented | Why |
|---|---|---|---|
| D1 | §7: fixture profile ids `cp-<name>` | Opaque `cp-` + 16 hex (`cp-7e2b9c4f1a08d653`, `cp-b40d6a1e93f7c285`), also enforced by a CHECK | `cp-chen` / `cp-zhou` would put the underlying persona's name into a public `profile_id`, which conflicts with approved refinement (a). **Owner may reverse.** |
| D2 | §5: `ownProfile` includes `revision` | No `revision` field or column | §7 and OD-M4-8 say there is no owner-edit revision path. A revision with no writer would be dead data. |
| D3 | §4 rule 4: "`canReadRecipient(viewer, recipient)` is false" | `relationTo(viewer, recipient) === null` (any self or active-manager relation excludes the order) | Stricter. Identical for every companion-eligible viewer, because companion implies requester capability. |
| D4 | — | `discoveryDetail` returns exactly the card fields | OD-M4-4 approved structured-only C03, so there are no extra detail fields. |

## 9. How to review Batch 1 independently

1. Check out `claude/vigilant-cannon-lsqm0s` at the report commit and use Node 24.15+. Run `npm ci`, then `npm run typecheck` and `npm test` (expect 795 passed). Optionally run `npx playwright test --trace off` (expect 114 passed).
2. Read the scope and diffs:
   - `git diff 9948a8a..HEAD --stat`
   - `git show 41b7f32` (docs only)
   - `git show fd26d99` (two new domain files and their tests)
   - `git show f0b42e4` (storage)
3. Check the privacy core:
   - `DISCOVERY_CARD_KEYS` and `discoveryCard` in `src/domain/discovery.ts`: no description, built field by field.
   - `PROFILE_KEYS` and `profileView` in `src/domain/companions.ts`: alias only.
   - The AC5 test in `tests/integration/store-v4.test.ts`.
4. Check expiry: `scheduleStillOpen` and its boundary tests in `tests/unit/discovery.test.ts`.
5. Check data preservation: `upgradeFixtureV3ToV4` in `src/store/upgrade.ts` and MIG4-1/MIG4-2 in `tests/integration/migration-v4.test.ts`.
6. Check that no assertion was weakened: `git diff fd26d99 f0b42e4 -- tests ':!tests/integration/store-v4.test.ts' ':!tests/integration/migration-v4.test.ts'`. Every changed line should be a version, table-count, chain-end-state or current-baseline edit (§3).
7. **Do not** run anything against the original Windows M02 installation. An optional Windows check needs separate authorization and an isolated sandbox.

## 10. Formal Batch 1 owner acceptance — ACC-M04-B1

On **2026-11-20 (Beijing time)** the owner **FORMALLY ACCEPTED M04 Batch 1 (T0–T2)** at tested application checkpoint `f0b42e4e589c64d00f861bb9178f0f305bbe9d8f` and pre-acceptance report checkpoint `df96abfdd15859a9c938c2050e5360852301d9ce`. Reviewed CI `44566976848` completed successfully on `f0b42e4` (`linux`, `windows-unit`, `windows-e2e-smoke`; 795 unit/integration and 114 browser tests). This acceptance-documentation change claims **no new CI run**.

The owner **expressly APPROVED deviations D1–D4 (§8)**: opaque companion profile IDs, omission of unused revision, stricter own-side `relationTo` rule, and C03 returning only structured card fields. The owner **acknowledged and ACCEPTED unresolved limitations B1-L1–B1-L5 (§6)** without claiming they are fixed; accepted M03 limitations L1–L11 remain unchanged. No M04 HTTP/UI work, UI privacy acceptance, or owner-operated Windows W1–W10 has been performed. AI code/security reviews have not yet run (planned T7); independent human review has not been performed (optional only for M04 under CR-005). Not production readiness or whole-M04 milestone acceptance.

**Still NOT AUTHORIZED:** Batch 2 T3–T4, Batch 3 T5–T7, PR, merge into `main`, deployment, M05+, and any access to, upgrade of, reset of, or modification of the original Windows M02 installation, database or external backups. The original M02 installation is preserved. M01 AC8 projector check is pending. This administrative documentation change does not redefine the tested application checkpoint.
