# M06 Batch 1 implementation report (T0, T1, T2)

**Status: IMPLEMENTED, NOT ACCEPTED.** Authorized by AUTH-M06-B1 (2026-11-23, Beijing time). ACC-M06-B1 needs a separate, explicit decision by the owner. This report does not presume acceptance.

**Scope:** classroom demo, fictional data only. This is not production readiness or a security certification. No real payment, consent, address, notification or identity is involved.

| Item | Value |
|---|---|
| Baseline | `main` = `92d2d7bf0c58455dbde9a0f389bd95147f83e8f3` (MERGE-M05) |
| Branch | `claude/m06-b1-booking-core` (pushed; **no PR**) |
| Design | `docs/engineering/M06_PLAN.md`: approved baseline (Revision 2, Final Addendum, OD-M6-9 Option B, OD-M6-4 Option D, corrections C1–C4) |
| Last tested code | `aa09777` |

**Not done (not authorized):**
- Batch 2 or Batch 3 work: routes other than the M02 revoke hook, projection endpoints, or any client/UI change.
- A PR, a merge, a deployment, or any change to `main`.
- A new dependency or a CI change.
- Any access to the owner's original Windows M02 installation, its database or its backups.

## 1. Commits

| SHA | Content |
|---|---|
| `403f49c` | T0: docs. Approved `M06_PLAN.md` with C1–C4; decision-log rows MERGE-M05, OD-M6-ALL and AUTH-M06-B1; status paragraphs in `START_HERE.md`, `CLAUDE.md`, the roadmap and the milestones file |
| `7fcdb57` | T1: pure booking domain `src/domain/booking.ts`, plus `tests/unit/booking.test.ts` |
| `6e8f342` | T2a: V6 schema and triggers, fixture-v6, verified v5→v6 upgrade, reset to v6, `transactionStrict`, `v6SchemaProblems` |
| `2a5c33c` | T2b/T2c: booking store `src/store/bookings.ts`; bounded M02/M03/M05 hooks; 9 new integration suites; bounded fixture-version test edits |
| `f15bdb7` | Deviation D-M6B1-1: bounded correction of one M05 browser test (owner-directed; §6) |
| `2546e2e` | Review fixes: lazy idempotency-key lookup (C1); real assertions in the create-vs-counter race test |
| `aa09777` | Adds the create-vs-revocation race test (plan T10) |
| *(this commit)* | This report |

## 2. Test results (actual)

| Run | Typecheck | Unit + integration (Vitest) | Browser (Playwright, 375/1280 px, zh/en) |
|---|---|---|---|
| Baseline `92d2d7b` | clean | **1317/1317** | **226/226** |
| `2a5c33c` (before D-M6B1-1) | clean | 1472/1472 (62 files) | 222/226: the 4 variants of `m05.spec.ts:222` failed (§6) |
| `f15bdb7` | clean | 1472/1472 | **226/226** (6.2 min) |
| `aa09777` (final code) | clean | **1474/1474** (62 files) | **226/226** locally at `f15bdb7` (`2546e2e` and `aa09777` changed no client code or e2e test); full Playwright suite also green in CI run 45193565984 (Linux) |

Concurrency is tested with worker threads, each holding its own connection and all released together by an `Atomics` barrier. `bookings-concurrency` (10 tests) passed 10 of 10 consecutive runs at `aa09777`.

New tests:

| Suite | Tests |
|---|---|
| `unit/booking` | 39 |
| `bookings-store` | 24 |
| `bookings-sql-guards` | 23 (holding the 23 U-pattern direct-SQL negatives) |
| `bookings-revocation` | 12 (through the real M02 route) |
| `bookings-concurrency` | 10 |
| `bookings-atomicity` | 14 cases from 8 definitions |
| `bookings-reschedule` | 8 |
| `bookings-lifecycle` | 7 |
| `bookings-stale` | 6 |
| `migration-v6` | 14 cases from 8 definitions |

**Local environment.** The container has Node 22, so Node 24.22.3 (`.nvmrc`) was unpacked into the scratchpad. The installed Playwright expects Chromium build 1255, but only build 1243 is preinstalled, so a scratchpad `PLAYWRIGHT_BROWSERS_PATH` with symlinks to 1243 was used. Nothing was installed into the project, and `package.json`/`package-lock.json` are unchanged. The browser runs in CI use CI's own pinned Chromium.

## 3. Evidence per invariant (B1-AC2, correction C2)

Evidence types:
- **SQL**: direct-SQL negative tests against the trigger or index.
- **Domain**: unit or store behavioural tests.
- **Schema**: inspection of the schema.
- **Fault**: rollback and fault-injection tests.

| Inv. | Rule | Evidence type | Tests |
|---|---|---|---|
| B1 | Identity immutable (13 columns) | SQL + domain | sql-guards "B1: every identity column refuses a direct UPDATE…"; unit `nextBookingWrite` copies identity. Note: `proposal_id`/`revision_no` hit `bk_update_guard` first, so the test accepts either trigger message and asserts that `bk_identity_immutable` lists all 13 columns |
| B2–B5 | Parties, agreed terms, venue, initial state | SQL + domain | sql-guards "swapped parties, wrong terms, stale revision, wrong venue, non-initial state"; store "create: refusals write nothing" |
| B4 | Venue catalogue: anonymous, unique, read-only | SQL + domain | sql-guards "venue catalogue (B4, F2)…"; store "public venue must be in the proposal area…" |
| B6 | Venue accepted by the companion only | SQL + domain | sql-guards "5–7"; store "venue: only the companion…" |
| B7 | Consent channel and actor; channels mutually exclusive | SQL + domain | sql-guards "B7/B8: manager, companion, wrong method or wrong actor…" and "own-account recipient: OPS method refused…"; store "consent channel (OD-M6-2; channels mutually exclusive per recipient)" (owner clarification 1) |
| B8 | Consent sequence | SQL | sql-guards "8–11", "23", "consents are append-only" |
| B9 | One charge, one release; unique keys | SQL + domain | sql-guards "B9: mock ledger"; store "pay (C1)…"; concurrency "6 parallel pays…" |
| B10 | U1–U5 are the only updates | SQL | sql-guards "B10/B11 (23 direct-SQL negatives)": all 23 pass |
| B11 | Gates rechecked | SQL + domain | sql-guards "14–17"; stale "a restricted requester blocks progress…" |
| B12 | A cancellation needs a release | SQL + domain + fault | sql-guards "18–22"; store "confirmed before start: one matching release…"; atomicity "withdrawal of a confirmed visit: a fault after the release…" |
| B13 | One live booking per proposal | SQL + concurrency | sql-guards "B13"; concurrency "two creates on a proposal with a stale row…" |
| B14 | No overlap | SQL + domain + concurrency | sql-guards "17: confirm is refused when it would overlap…"; store "overlapping confirmed booking…"; concurrency "overlapping pays across Path A and Path B…" |
| B15 | Booked proposal frozen; expiry allowed | SQL + domain | sql-guards "B15/B16 proposal…"; lifecycle "booked proposals refuse counter and withdraw…", "Path B: after the start… lapses" |
| B16 | Booked order frozen | SQL + domain | sql-guards "order: every column update on a booked order is refused…"; lifecycle "B16: edit and close…", "submit and moderation are unreachable…" |
| B17 | No fee | Schema | sql-guards "B17: no M06 table has a fee, commission or margin column" |
| B18 | Deletes only during reset | SQL | sql-guards "B18"; store "reset clears bookings…" |
| B19 | Refusals never commit | Fault + source scan | atomicity "transactionStrict (B19)": late refusal rolled back, nesting refused, source scan; every `refusedUnchanged` helper in the store, stale and lifecycle suites |
| B20 (a) | SQL guard against further bookings | SQL | sql-guards "B20 layer (a)" conditions (1)–(4) |
| B20 (b) | Atomic termination on the second decline | Domain + fault + concurrency | reschedule "D-3 (layer b)…", "D-3 Path A…"; atomicity "second recipient decline (Option D layer b)…" (3 fault points); concurrency "concurrent second declines through the SAME channel" |

## 4. Acceptance criteria B1-AC1 … B1-AC12

| AC | Result | Evidence |
|---|---|---|
| AC1 | **Met**, with the listed edits | 1474/1474. Edits to existing tests are limited to fixture-version and baseline changes (§5). The M05 `proposals-sql-guards` file changes by one regex (F3 now expects `fixture-v6 schema mismatch`). The M03 order tests are unchanged. One M05 browser test changed under D-M6B1-1 (§6) |
| AC2 | **Met** | §3. All 23 U-pattern negatives pass |
| AC3 | **Met** | `bookings-reschedule`: D-1, D-2, D-2b (price-only change of any amount refused), D-2c (one reschedule only; venue decline doesn't count), D-3 Path B and Path A, venue-decline exclusion, no revival, no second transition. Plus the B20(a) SQL tests and the same-channel concurrent decline. Each claim is tested at its layer (C4) |
| AC4 | **Met** | `bookings-revocation` T1–T9, T9b and T11, through the real M02 route. T6: the replacement comes only from a new authorized requester. T7: `isListable` unchanged. T10 is in `bookings-concurrency` (pay vs revocation, create vs revocation) |
| AC5 | **Met** | `bookings-atomicity`: faults in create, pay, confirmed withdrawal, the 3 second-decline points and the 5 revocation steps (including after the M02 authorization write). Each restores the snapshot through a separate connection: checksum, audit count, authorization, bookings, ledger, proposals and reservation. Both guards are tested: `transactionStrict` refuses to nest, and `applyManagerRevocationInTx` refuses to run outside a transaction |
| AC6 | **Met** | Every store-level refusal test uses `refusedUnchanged` (snapshot plus audit count unchanged) |
| AC7 | **Met** | `bookings-concurrency` covers 10 races: 6 same-key pays; 6 different-key pays; pay vs counter; pay vs revocation; create vs revocation; pay vs withdrawal; cross-path overlap; double create; create vs counter; same-channel double decline. The plan's invariants hold in every race: exactly one charge; a release with every pre-start cancellation; no confirmed booking left for a revoked manager before the start |
| AC8 | **Met** | `migration-v6`, 14 cases: verified backup and preserved rows; idempotent reopen; faults; tamper refusals; v5 checked by the unchanged `v5SchemaProblems`; `foreign_key_check` empty. The v1→v6 chain runs in the existing migration suites (bounded edits). Rollback rehearsal: §8 |
| AC9 | **Met, pending owner vetting of the texts** | `reset` and store "reset clears bookings…" restore fixture-v6 with a matching checksum. The catalogue in §9 needs the owner's vetting (R7) |
| AC10 | **Met** | No network code in `src/domain/booking.ts` or `src/store/bookings.ts`. The mock adapter is a pure synchronous function. `git diff 92d2d7b..HEAD -- package.json package-lock.json .github` is empty. The source scan passes (atomicity suite) |
| AC11 | **Met** | This report. AI `/code-review` (3 findings: 2 fixed, 1 recorded as R5) and AI `/security-review` (no findings) in §7 |
| AC12 | **Met** | CI run 45193565984 at `aa09777`: Linux ✅, Windows unit ✅, Windows smoke skipped on push (§10). No PR |

## 5. Bounded edits to existing tests (OD-M6-12)

Each edit is tagged `M06 baseline (OD-M6-12)` and changes only the fixture version or baseline. The patterns are:
- the expected current version is now `FIXTURE_VERSION` (fixture-v6);
- the canonical fixture is now `fixtureV6()`;
- upgrade chains expect one more step (`fixture-v6`), one more audit event and one more backup;
- tests that relabel a fresh database first turn it into a genuine v5 database with `stripToFixtureV5`;
- audit-index offsets shift by one.

Files edited:
- `migration.test.ts`, `migration-v3.test.ts`, `migration-v4.test.ts`, `migration-v5.test.ts`
- `ops-m02.test.ts`, `ops.test.ts`
- `reset.test.ts`, `rollback-compat.test.ts`, `server.test.ts`
- `store.test.ts`, `store-v2.test.ts`, `store-v3.test.ts`, `store-v4.test.ts`
- `unit/domain.test.ts`
- `proposals-sql-guards.test.ts` (F3: one regex)

No assertion about behaviour was weakened, except the one M05 browser expectation covered by D-M6B1-1.

## 6. Deviations (for the owner's decision at ACC-M06-B1)

**D-M6B1-1: one M05 browser test corrected (owner-directed).** The test is `tests/e2e/m05.spec.ts`, "revocation: a revoked manager loses the screen for good…". It expected the companion to see `data-banner='blocked'` with a visible withdraw button. Under approved OD-M6-9 Option B, revocation now withdraws the manager's live proposals for that recipient. That amends M05 limitation B2-L4, so the companion correctly sees the terminal `withdrawn` banner.

The independent reviewer confirmed the cause. The owner then directed a bounded correction:
- expect `withdrawn` and the `neg.banner.withdrawn` translation;
- assert that counter, withdraw and accept are absent;
- keep the revoked-manager denial (rechecked after a reload);
- rename the screenshot to `m05-09-withdrawn-by-revocation`.

No application code changed. The `blocked` banner logic is unchanged and still covered at unit level (`tests/unit/m05-client.test.ts`).

No other deviations from the approved plan.

## 7. AI reviews

**Code review** (`/code-review`, high effort, `92d2d7b..HEAD`). Three findings, all nits:

| # | Finding | Outcome |
|---|---|---|
| 1 | `payBooking` ran the ledger lookup by idempotency key before the P2–P4 authority checks. The result was unused for unauthorized callers, so nothing leaked, but this did not literally follow C1 | **Fixed** (`2546e2e`). `payDecision` now accepts a lazy lookup that runs only after P2–P5; a unit test proves it is never called on a refusal |
| 2 | The create-vs-counter race test asserted almost nothing | **Fixed** (`2546e2e`). Both serialized outcomes are now asserted |
| 3 | A booked order can never be edited or closed, even after the visit ends | **Not changed** (approved OD-M6-16, "hidden and frozen, no new order status"). Recorded as R5 (§11) |

A self-check against the plan's test list also found that T10 lacked the create race. It was added in `aa09777`.

**Security review** (`/security-review`). The first attempt failed with `fatal: ambiguous argument 'origin/HEAD...'`, because this checkout had no local `origin/HEAD` ref. The fix was local only: `git remote set-head origin main`, which points the ref at `92d2d7b`. No tracked file changed. The retry ran the command on `92d2d7b..aa09777`. Its result: **no high-confidence vulnerabilities found** (threshold 8/10; nothing reached it).

What it checked:

| Area | Result |
|---|---|
| SQL injection | All values are bound. Only constant or `sqlite_master` table and column names are interpolated. IDs and keys are regex-validated, and body parsers reject unknown keys |
| Authorization | Every entry point checks actor and party before reading the body, and non-parties get the identical `not_found` |
| Venue choice | The venue must match the proposal's place type, and a home venue must belong to the proposal's recipient |
| Consent channels | Own-account consent comes only from the recipient's own account. A manager or requester can never record it. OPS consent needs an operator session in demo mode with no acting persona and works only for accountless recipients (owner clarification 1) |
| Pay | Authority (P2–P4) is checked before the key lookup. A key on another booking or payer gets the generic `idempotency_key_reused` (owner clarification 2). A replay works only with this booking's own key, while it is confirmed and the payer is still authorized (C1) |
| D3 gate (`meetingDetail`) | Companion only, while confirmed, before the end, and while both parties are still eligible. Every refusal is the same `not_found` |
| Revocation hook | Reachable only through the existing operator-only M02 route. Its inputs come from the stored authorization row. It runs inside that route's transaction |
| Data exposure | Audit events carry ids and enums only. Projections are allowlists. The detail text appears only in `meetingDetail` |
| Randomness and paths | IDs come from `crypto.randomBytes`. The upgrade reuses the existing fixed-path backup writer, so no new user-controlled path exists |

An earlier manual review reached the same conclusion; this AI review supersedes it as the record. Caveat for Batch 2: the routes must pass the authenticated persona as `actorId` and must never take it from the request.

## 8. Rollback rehearsal (disposable databases only)

The rehearsal used a temporary git worktree of `92d2d7b` (M05 code), since removed.

1. M05 code refuses a fixture-v6 database (`unknown fixture version`), leaving it unchanged.
2. M05 code creates a fresh fixture-v5 database. M06 code upgrades it, writing the verified `backups/demo-fixture-v5-*.sqlite` backup whose SHA-256 is recorded in meta.
3. Restoring that backup and opening it with M05 code works as fixture-v5.

The owner's Windows installation, database and backups were not touched.

## 9. Fictional venue catalogue (owner vetting needed: R7, AC9)

All entries are fictional, and every public label carries 虚构 / Fictional (enforced by CHECK). The public labels of homes contain no persona name (enforced by trigger `mp_public_label_anonymous`); the recipient's fictional name appears only in the party label. The D3 detail is shown only to the confirmed companion until the scheduled end.

| id | Kind | For | Public label (zh / en) |
|---|---|---|---|
| `mp-6a1f0c3d9b2e4801` | home | r-wang (王阿姨), 海淀区 | 【虚构】海淀区 · 住宅地点 H1 / [Fictional] Haidian · Residence H1 |
| `mp-6a1f0c3d9b2e4802` | home | r-li (李奶奶), 西城区 | 【虚构】西城区 · 住宅地点 H2 / [Fictional] Xicheng · Residence H2 |
| `mp-6a1f0c3d9b2e4811` | public | bj-haidian | 【虚构】海淀示例公园 · 南门广场 · 海淀区 / [Fictional] Haidian Example Park · South Gate Plaza · Haidian |
| `mp-6a1f0c3d9b2e4812` | public | bj-chaoyang | 【虚构】朝阳示例社区活动中心 · 一层大厅 · 朝阳区 / [Fictional] Chaoyang Example Community Centre · Ground-floor Hall · Chaoyang |
| `mp-6a1f0c3d9b2e4813` | public | bj-dongcheng | 【虚构】东城示例公园 · 东门广场 · 东城区 / [Fictional] Dongcheng Example Park · East Gate Plaza · Dongcheng |
| `mp-6a1f0c3d9b2e4814` | public | bj-fengtai | 【虚构】丰台示例图书馆 · 阅览区入口 · 丰台区 / [Fictional] Fengtai Example Library · Reading Area Entrance · Fengtai |
| `mp-6a1f0c3d9b2e4815` | public | bj-xicheng | 【虚构】西城示例茶室 · 大堂 · 西城区 / [Fictional] Xicheng Example Tea House · Lobby · Xicheng |

The party labels and D3 details are in `v6MeetingPlaces()`, in `src/domain/fixture.ts`. Home details read 【虚构·演示】示例社区 · 住宅地点 Hn · 非真实地址，仅供课堂演示 · 联系方式（虚构）：仅限应用内模拟消息.

## 10. Branch CI (B1-AC12)

Workflow `ci` (unchanged) runs on push to `claude/m06-b1-booking-core`, with no PR.

| Run | Head | Linux | Windows unit | Windows e2e smoke |
|---|---|---|---|---|
| [45192584992](https://github.com/Apophilsdepute/gongxiang-ernv/actions/runs/45192584992) | `f15bdb7` | typecheck, test, build and audit ✅; then **cancelled** during Playwright install, superseded by the next push | ✅ success | skipped (push) |
| [45193236003](https://github.com/Apophilsdepute/gongxiang-ernv/actions/runs/45193236003) | `2546e2e` | typecheck, test, build and audit ✅; then **cancelled** during `test:e2e`, superseded by the next push | **cancelled** during `npm test` (superseded) | skipped (push) |
| [45193565984](https://github.com/Apophilsdepute/gongxiang-ernv/actions/runs/45193565984) | **`aa09777` (final code)** | ✅ success: typecheck, 1474 tests, build, `npm audit`, full `test:e2e` (Playwright) | ✅ success | skipped (push) |

**B1-AC12: met.** The final tested code `aa09777` passed both the Linux and Windows unit jobs. Run 45193236003 (`2546e2e`) was superseded by the `aa09777` push. The run triggered by this documentation-only report commit is recorded in the final completion message, not here.

## 11. Limitations

From the plan (§15), still in force:
- **R1:** recipient independence is procedural only.
- **R2:** schedule pressure; M05 is the fallback demo.
- **R3:** fixture-version test edits (§5).
- **R5:** a confirmed booking past its end keeps its order frozen and hidden, with no close path, until M07 (code-review finding 3).
- **R6:** the release after a withdrawal during the visit window is illustrative (O-05, PR-016).
- **R7:** the catalogue texts need owner vetting (§9).
- **R8:** a revocation during or after the window leaves a held charge for M07.
- **R9:** `transactionStrict` is a new primitive.
- **R10:** Option D is a classroom-demo policy, not a validated consent protocol (O-04).

Batch 1 specific:
- **B1-L1:** the client copy in `src/client/i18n.ts` (`notice.reset`, `reset.body`) still says "fixture-v5". Client changes are outside Batch 1; fix it in Batch 3.
- **B1-L2:** the new error codes (`booking_confirmed`, `order_booked`, booking errors) are not yet in the HTTP error map. Booking states cannot be reached over HTTP in Batch 1, except through the revoke hook, which returns the existing M02 responses. The mapping belongs to Batch 2.
- **B1-L3:** local browser runs used Chromium 1243 instead of the pinned 1255 (§2).
- **B1-L4:** `/security-review` first failed on a missing local `origin/HEAD` ref. The local ref was repaired and the review rerun successfully (§7). Nothing remains open.
- **B1-L5:** a stale pending booking keeps `status = 'pending'` in the database until the next successful booking write on that proposal. This is derived staleness, by design (BC-1). Every decision refuses it, and Batch 2 projections must use `effectivelyLive`.

All M01–M05 limitations stay in force, except B2-L4, which OD-M6-9 Option B amends. **M01 AC8 (physical projector check) is still pending.** OD-M6-13 makes an independent human review mandatory after Batch 2; CR-006 does not apply.

## 12. Stop point

Batch 1 is complete and waiting for independent review. Nothing further has been started. ACC-M06-B1, Batch 2, any PR or merge, and any operation on a Windows database all need separate owner decisions.

## Addendum A: pre-acceptance correction (independent review, 2026-11-23)

**Finding (independent Batch 1 review).** `createBooking` parsed the request body before it checked that the proposal exists and that the actor is its authorized requester. A non-party sending a malformed body therefore got `400 invalid_field` instead of the uniform `404 not_found`.

**Correction (`23b84ad`, `src/store/bookings.ts` only).** The proposal lookup and the requester identity, relation (`not_found`) and capability (`403 requester_not_eligible`) checks now run before `parseCreateBookingBody`. Every later check, the apply phase, the booking transitions and all other entry points are unchanged. The refusal order is now: `no_persona` → `not_found` → `requester_not_eligible` → body `400` → `stale_revision` → …

**Regression tests** (`tests/integration/bookings-store.test.ts`, +2):

| Test | What it proves |
|---|---|
| "non-parties get the identical not_found…" | Five non-party personas, each sending a valid body and seven malformed ones, against an existing proposal, an unknown proposal id and a malformed id, get exactly `{ok:false, error:'not_found'}` every time. The same holds for the requester on an unknown proposal and for the requester after manager revocation. The database snapshot and audit count are unchanged after each call |
| "the authorized requester still gets 400…" | The authorized requester still gets `invalid_field` with field `body`, `expectedRevision` or `meetingPlaceId` as before, with the snapshot unchanged. A restricted requester gets `403` before any body check |

Both tests **fail on the previous ordering**: stashing the source fix makes both fail.

**Results at `23b84ad`:** typecheck clean; unit/integration **1476/1476** (62 files; previously 1474 plus the 2 new tests). No client or browser-test code changed, so the Playwright result (226/226) carries over.

**New tested SHA: `23b84ad6bb1609ea8147146256852bc0a97e7b4b`.** Its branch CI run is recorded in the commit that follows this addendum and in the completion message. No PR. `main` is unchanged. ACC-M06-B1 is still pending.
