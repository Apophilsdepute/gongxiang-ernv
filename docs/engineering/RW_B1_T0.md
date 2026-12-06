# Rewards Batch RW-B1 — T0 proposal (REWARDS-RW-B1-T0)

**Status:** RW-B1 T0 proposal, 2026-12-06 (Beijing time), following the owner's **conditional plan acceptance of REWARDS-T0-REV1**.

- **Planning plus explicitly isolated, disposable experiments only.**
  - No tracked application code, test, schema, fixture or payment path is changed by this proposal.
  - The fixture-v11 dry run (§2) ran in a detached, disposable git worktree outside the repository working tree. It was discarded and is not committed.
- **Not begun:** RW-B1 implementation, visual integration, deployment.
- **Stop at the authorization gate:** AUTH-RW-B1 is a separate owner decision (OD-RW-14).
- **Authoritative concepts:** DESIGN-015A v0.7 (REWARD-001…013) and DESIGN-015B v0.8. The source documents stay outside this public repository (OD-RW-23).
- **Scope:** the classroom subset approved in the conditional acceptance (OD-R15). No real money, withdrawals, real identity collection, partner commerce or public operation.

The plan of record is `docs/engineering/REWARDS_PLAN.md` (REWARDS-T0-REV1). The owner's dispositions of OD-R01…15 and OD-RW-1…24 are recorded in `docs/master/09_DECISION_LOG.md` (ACC-REWARDS-T0-REV1-COND) and summarized in §0.

---

## 0. Dispositions applied (from the conditional acceptance)

| Item | Disposition | Effect on RW-B1 |
|---|---|---|
| OD-RW-2 | **B**; C (checkout redemption) is a separately gated optional increment | No reservation or redemption tables; no checkout change |
| OD-RW-7 | **P0 baseline**; P1 pending a separate review; a gross ledger charge is never labelled a discounted payment | The coupon wallet shows coupons and an informational eligible-coupon suggestion only (OD-R09) |
| OD-R02 | Replacement first-event semantics; additive milestones; ordinary repeat-booking awards | §4.1–§4.2 |
| OD-R03 | Beijing time; authoritative demo clock; late-event and clock-reset semantics to be specified | §4.3 |
| OD-R04 | Approved schedule preserved; objective post and comment criteria to be proposed; subjective, engagement, exceptional and event bonuses deferred | §4.1–§4.2 |
| OD-R05 | **Pending**; exact numbers to be proposed | §5.3 |
| OD-R06 / OD-RW-16 | Expiry deferrable | **Deferred** in RW-B1 (REWARD-007 preserved; labelled) |
| OD-R07 / OD-R13 / OD-RW-21 | Fraud reversal, recovery, moderation and appeal deferred; no new administrative authority; pending claims never spendable without authorized approval | No pending-producing rule in RW-B1 (§4.3); no reviewer role |
| OD-R08 | Classroom denominations, minimum spends and validity approved | §5.1 |
| OD-R09 | Deterministic suggestion and opt-out approved; zero-pay and checkout gated | Suggestion is a read-only quote (§6) |
| OD-R10 | Pending | Not used (no redemption) |
| OD-R11 | Verified fictional parties; legitimate payout settlement; positive customer-funded consideration | §4.2 |
| OD-R12 | Coupons and digital cosmetics only; cosmetic prices and inventory pending | §5.2 proposes them |
| OD-RW-6 | V1 with all six social visibility constraints | §6 |
| OD-RW-8 | Referral codes confirmed; S1-a only if EXT-002 is safe within the schedule, otherwise labelled S1-b | Recommended **S1-b** (§5.4) |
| OD-RW-9 | Rewards category enabled with genuine read state | §6 |
| OD-RW-10 | EXT-003 immediately after core rewards; EXT-002 separate; EXT-005 deferred | Batch RW-B3 (§8) |
| OD-RW-11 | I-21 confirmed | §7 item 6 |
| OD-RW-12 | Propose a separate classroom-only review CR; CR-012 binding | Draft CR-013 in §9 (Q10) |
| OD-RW-13 | Full owner Windows verification including migration | §8 |
| OD-RW-15 | No retroactive awards | §3.1 (`rw_policy`), §4.3 |
| OD-RW-17 | Entitlements with neutral placeholders; art waits | §5.2 |
| OD-RW-18 | Random opaque codes | §3.1 (`rw_referral_codes`) |
| OD-RW-19 | No automatic reversal of granted community points; content already ineligible or removed before the grant never earns; fraud limitation recorded | §4.3, L-RW-1 |
| OD-RW-20 | Scope-cut policy protects visual integration and the presentation dataset | §8 |
| OD-RW-24 | Exact accepted-test adaptation approval at this T0 | §2.4 |

**Schedule (planning targets, not gate waivers):**

| Date (Beijing time) | Planned work |
|---|---|
| 12-10 | Rewards complete |
| 12-11–12-14 | Comprehensive visual integration |
| 12-15 | Controlled deployment |
| 12-16 | M11 verification |
| **12-17** | **Presentation (hard constraint)** |

## 1. Baseline

- **Branch and code:** `claude/lucid-ramanujan-fy4zfd`. Application code identical to `main` `f3c80e0` (every later commit on the branch is documentation only).
- **Fixture:** fixture-v10. 63 managed fixture tables (13 M10); 67 database tables.
- **Suites:** Vitest 2512, Playwright 476, Windows smoke 42.
- **Documentation CI for `b8edd1f` (REWARDS-T0-REV1):** see §12.

## 2. Disposable fixture-v11 dry run

### 2.1 Method

- **Worktree:** a detached `git worktree` of `b8edd1f` under the session scratchpad, outside the repository working tree. Dependencies installed there with `npm ci`; Node.js **24.22.3** (`.nvmrc`).
- **Skeleton:** a minimal fixture-v11 skeleton was written there only. It has the §3 tables with structural guards, the `fixtureV11()` baseline with one policy row, the verified `upgradeFixtureV10ToV11`, the closed-world `v11SchemaProblems`, the open chain, the fresh seed and the reset V11 set.
- **Probe:** two disposable scripts.
  - The first built a real fixture-v10 database with the **unmodified accepted code**, adding an OPS restriction (an M10 enforcement row) and a changed verification.
  - The second opened that database with the skeleton.
- **Discarded:** the worktree, the skeleton and the probes are discarded after this report. Nothing in the repository's tracked files changed.

### 2.2 Dry-run evidence

**Migration and rollback** (disposable fixture-v10 → fixture-v11):

| Check | Result |
|---|---|
| Fault injected after the new tables were seeded (`afterSeedNewTables` throws) | Open refused with the injected error. **The v10 file is byte-identical** (SHA-256 before = after). The verified fixture-v10 backup was kept |
| Upgrade | `fixture_version` = fixture-v11; 67 → 77 tables; a verified `backups/demo-fixture-v10-…sqlite` and meta keys `upgrade_v11_backup_file` / `_sha256` |
| Policy row | `rw_policy` = one row, `effective_at` = **the migration time** (no retroactive awards) |
| Earlier data | Preserved: 小周's restriction and its enforcement action, and the changed 小陈 verification. Every earlier table was checksum-compared inside the upgrade |
| Guards | Spending below zero refused; delete outside the reset lock refused; a recipient profile as a reward account refused; journal update refused (append-only); a duplicate effect key refused (UNIQUE) |
| Reset | Reset epoch 1; rewards rows cleared; the policy row restored to the fixture constant; M11 checksum and coherence verified; reopen = fixture-v11 |

**Accepted suite results:** see §2.4.

### 2.3 Findings the dry run exposed (now part of the proposal)

- **F1 — trigger-name collision.**
  - The first skeleton named two rewards triggers `rs_insert_guard` and `rp_update_guard`. Triggers with those names **already exist** on earlier tables.
  - `CREATE TRIGGER IF NOT EXISTS` silently skipped them, and the closed-world check then refused the upgrade (`missing rs_insert_guard; missing rp_update_guard`). The database stayed unchanged, as designed.
  - **Rule:** every rewards object is prefixed `rw_` (tables) or `rwg_` / `rw_` (triggers), and a new unit test asserts that no rewards object name exists before v11.
- **F2 — earlier closed-world checks must skip rewards objects.**
  - The rewards delete guards mention `maintenance_lock`, so the unchanged v7 closed-world check reported them as unexpected v7 triggers.
  - Exactly as M10 did for its tables (`M10_OWNED`), the `v7Relevant`, `v8Relevant`, `v9Relevant` and `v10Relevant` predicates in `src/store/upgrade.ts` must exclude the rewards-owned tables. These are one-line additive predicate edits. They need the allowlist (§11) and explicit approval, because they are inside accepted migration code. The v7–v10 checks keep their meaning for every non-rewards object.

### 2.4 Accepted-test impact

**Full-suite result after the adaptations (disposable worktree):** typecheck passed; Vitest **2512/2512**. Playwright was **not run** in the dry run. No end-to-end test names a fixture version (searched: `tests/e2e` has no `fixture-v1x` text and no reset-notice text), so no Playwright adaptation is expected. RW-B1 must still confirm this with the full Playwright run.

**How the list was derived:**
- First full run on the skeleton: 2401/2512, 111 failures. Of these, 79 were caused by two defects in the skeleton itself, not by accepted tests: an early `insertM11Rows` during earlier upgrades, and test helpers that did not yet remove the rewards tables. Both are fixed in the skeleton or the support helpers.
- Second run: 2449/2512, 63 failures. All are genuine expectations of "the current fixture is v10", or consequences of one more upgrade step. One extra failure (`m08-social-privacy.test.ts`, a 5 s timeout under full-suite load) passed on its own rerun and needed no edit. It is reported, not adapted.
- I applied the edits in passes and reran after each until the suite was green. Each edit changes one line.

#### 2.4.1 Accepted-test adaptations (exact)

**104 single-line edits on 104 lines in 23 accepted test files.** The exact before and after of every line is in Appendix A.

| Category | Lines | What changes | Meaning preserved |
|---|---:|---|---|
| (a) current-fixture label | 54 | `'fixture-v10'` → `'fixture-v11'` where the test asserts the **current** fixture: `meta('fixture_version')` after a chain, reset results, `/api/health`, OPS state, `FIXTURE_VERSION`, the two reset-notice strings (`m04-client.test.ts:83–84`); `domain.test.ts:32` compares `fixtureV11()` keys with `FIXTURE_TABLES` (+1 import line) | Every assertion still checks that the chain ends at, and reset restores, the current fixture |
| (b) managed-table count | 3 | `toHaveLength(63)` → `73` (`store-v3:31`, `store-v4:61`, `m09-domain:27`) | Exact count kept. **With the recommended 8-table set (§3), the value is `71`** |
| (c) one more upgrade step | 39 | audit-event lengths +1 (6); `.at(-N)` → `.at(-N-1)` for earlier upgrade events (16); chain arrays gain `'fixture-v11'` (6); backup filters also skip `demo-fixture-v10-` backups (5); backup counts +1 (3); `migration.test.ts:86` operations list +1 (1); `m08-migration.test.ts:147` sorted backup prefixes with `demo-fixture-v10` first, which is lexical order (1); `migration.test.ts:102` audit count 9 → 10 (1). Exact tally: 6 + 16 + 6 + 5 + 3 + 1 + 1 + 1 = 39 | Each assertion still pins the exact step it was written for (its own from/to, backup file and SHA-256) |
| (g) earlier-table snapshots | 6 | the `earlierTables` filters in `m08-/m09-/m10-migration.test.ts` also exclude `V11_TABLES` (3), plus the import line (3) | The same pattern M09/M10 used for their own tables. Every earlier row is still compared |
| (h) future-version sentinel | 2 | `'fixture-v11'` → `'fixture-v12'` in the "unknown or future fixture version is refused" lists (`m09-migration:230`, `m10-migration:340`) | fixture-v11 is no longer "future". The refusal is still tested with a future label |

- **Not edited:** no assertion is removed or weakened, no expected value is widened, and no timeout changes.
- **Historical fixtures:** v1–v10 fixtures, schemas and checksums are unchanged. The v10 closed-world check runs unchanged before the v11 check.

#### 2.4.2 Test-support helpers (outside the accepted tests; need approval as in M10 T0-Q6)

- **New:** `tests/support/m11-fixture-v10.ts`. `stripV11Additions(db)` drops the rewards tables, children first. `stripToFixtureV10(file)` builds a genuine fixture-v10 database.
- **Two lines each** (an import and one call to `stripV11Additions` before the existing strip) in `tests/support/fixture-v5.ts`, `fixture-v6.ts`, `m08-fixture-v7.ts`, `m09-fixture-v8.ts` and `m10-fixture-v9.ts`. Total: **10 lines in 5 files.**
- Without them, every helper that rebuilds an earlier fixture would leave rewards tables behind, and the unchanged closed-world checks would correctly refuse those databases.

#### 2.4.3 Application string change (B1-D1 precedent)

- `src/client/i18n.ts`: the four reset strings (`notice.reset` and `reset.body`, zh and en) name `fixture-v10`. They become `fixture-v11`, as in M07 B1-D1.
- This is the only client change in RW-B1.

---

## 3. Minimal schema and the fixture-v11 migration plan

### 3.1 Tables

**Recommended: 8 tables (S1-b).** Referral attribution and simulated cash (`rw_attributions`, `rw_cash_entries`) are created only if S1-a is chosen (RW-B1-Q2). The dry run used all 10 tables; dropping two changes only the (b) count from 73 to 71.

| Table | Purpose | Key constraints |
|---|---|---|
| `rw_policy` | The policy version and its **effective time** | One row per version. Fresh install and reset: the constant `2026-11-30T00:00:00.000Z`, which is later than every seeded M09 post (2026-11-20/21) and the fixture time. Upgrade: the migration time. Effective time is update-guarded |
| `rw_journal` | Append-only points journal (REWARD-008) | `effect_key` UNIQUE (idempotency). `entry_type` earn / spend. Earn: points = growth > 0. Spend: points < 0, growth = 0. Account must be a login account. **A spend that would make the balance negative is refused by a trigger.** No update; delete only under the reset lock |
| `rw_coupons` | Coupons (REWARD-011) | `face_fen` a multiple of 100; `min_spend_fen ≥ face_fen`; `source` = `points` (plus `welcome` / `referral` only with S1-a); a points coupon must reference a spend journal row of exactly `face_fen / 2` points (50 points = ¥1). Append-only. No redemption or reservation columns (OD-RW-2 B) |
| `rw_entitlements` | Owned cosmetics (REWARD-012) | `UNIQUE(owner, item)`; references the spend row; append-only |
| `rw_equipped` | One item per wardrobe slot | PK (account, slot); the item must be owned or a level exclusive the account has reached |
| `rw_settings` | Badge visibility (OD-RW-6 V1) and the goal item | `revision` +1 per change |
| `rw_reads` | Rewards-category read state (OD-RW-9) | Moves forward only |
| `rw_referral_codes` | Random opaque codes (OD-RW-18) | 10 characters from `23456789ABCDEFGHJKMNPQRSTUVWXYZ`; UNIQUE; one per account; created lazily on first view |

- **Not tables:** the earning policy, catalogue and levels are code constants (`src/domain/rewards.ts`), versioned by `rw_policy.version`.
- **Balances and growth** are derived from the journal. They are never stored.
- **Naming (finding F1):** every object uses the `rw_` / `rwg_` prefix. A unit test asserts that no such name existed before v11.

### 3.2 Migration (v10 → v11)

- **Pattern:** the accepted pattern, unchanged: verified backup and fingerprint, `BEGIN IMMEDIATE`, create, early closed-world check, seed `rw_policy`, verify, row checksums of every earlier table, coherence, meta and audit. Fault-injection hooks: `beforeLock`, `afterCreateTables`, `afterSeedNewTables`.
- **Earlier predicates (F2):** `v7Relevant`…`v10Relevant` in `src/store/upgrade.ts` exclude the rewards-owned tables. This is one additive predicate change.
- **Reset:** a V11 set with checksum and coherence (`negative_points`, `policy_missing`). Reset clears every rewards row and restores the policy constant.
- **Proven in the dry run (§2.2):** rollback is byte-identical, every earlier row is preserved, the guards refuse invalid writes, and reset works.

---

## 4. Objective earning criteria and deterministic reconciliation

### 4.1 Community sources (REWARD-010; OD-R04 objective criteria)

| Source | Points | Eligible when (all objective) | Limit |
|---|---:|---|---|
| First post | 30 (replaces the ordinary 10; OD-R02) | As an ordinary post, and the author has no earlier community grant | Once per account; counts toward the daily 2 |
| Ordinary post | 10 | `status = visible`; screening outcome `pass`; `published_at` strictly after the policy effective time; ≥ 10 non-whitespace characters **or** ≥ 1 media item; its text is not identical (after whitespace normalization) to a post of the same author that already earned | 2 per Beijing day of `published_at` |
| Meaningful comment | 3 | `status = visible`; not on the author's own post; ≥ 6 non-whitespace characters; created after the effective time; only the first eligible comment per (author, post) | 5 per Beijing day |
| Weekly participation (optional, RW-B1-Q4) | 20 | At least one community grant in a Beijing week (Monday 00:00) | Once per week |

- **Deferred (OD-R04):** engagement, quality, exceptional and event bonuses.
- **Reviews, consent, complaints and private disclosures never earn** (REWARD-010, I-21).

### 4.2 Economic sources (OD-R11)

| Source | Points | Eligible when |
|---|---:|---|
| First settled booking | 50 (replaces 20) | The booking has a `visit_settlements` row with `outcome = 'payout'` (a legitimate payout settlement, positive customer-funded consideration: `amount_fen > 0`), settled after the effective time; both parties are verified login accounts at settlement time |
| Ordinary settled booking | 20 | Same |
| Milestones 5 / 10 / 25 / 50 | 50 / 100 / 250 / 500 (additive) | The participant's count of eligible settlements reaches the threshold |

- **Who earns:** the requester account and the companion each earn independently (`settled:<booking>:requester` and `settled:<booking>:companion`).
- **Not an account:** a recipient without an account earns nothing.
- **Releases** (`outcome = 'release'`) earn nothing.

### 4.3 Reconciliation

- **Where:** per account inside one `BEGIN IMMEDIATE` transaction. It runs on reads of the rewards summary and the notification centre (the M10 recompute-on-read precedent), plus an OPS "reconcile all" action. It writes only when something is new.
- **Effect keys:** `post:<id>`, `comment:<id>`, `week:<acct>:<yyyy-ww>`, `settled:<booking>:<role>`, `milestone:<acct>:<n>`, `shop:<acct>:<client_id>`. The UNIQUE key makes every grant idempotent.
- **Order:** candidates sorted by (`source_at`, id); caps are applied in that order.
- **Late events:** a source counts against **its own** Beijing day, even if reconciled later. A candidate refused because its cap was full stays refused, so a later re-read cannot reorder it.
- **Demo clock:** "Beijing day" uses source timestamps, which come from the authoritative demo clock. The clock is monotonic (high-water), so there is no backwards case. Reset wipes all rewards and restores the policy.
- **No reversal (OD-RW-19):** content that is removed or ineligible **before** its grant never earns. A grant already made is not reversed automatically. This is recorded as limitation L-RW-1.
- **No pending state in RW-B1:** no rule produces a pending claim (OD-RW-21).

---

## 5. Classroom catalogue and campaign

### 5.1 Points coupons (OD-R08 approved)

| Coupon | Points | Minimum spend | Validity |
|---|---:|---|---|
| ¥5 | 250 | ¥5 | 90 days |
| ¥10 | 500 | ¥10 | 90 days |
| ¥20 | 1000 | ¥20 | 90 days |
| ¥50 | 2500 | ¥50 | 90 days |

- **Validity:** measured on the demo clock. Expiry is shown but **not swept** (OD-R06 deferred).
- **No checkout effect:** coupons are never applied at checkout in RW-B1 (OD-RW-7 P0). The wallet's "best coupon" is an informational quote with opt-out. **A gross ledger charge is never labelled a discounted payment.**
- **Welcome and referral coupons:** only with S1-a.

### 5.2 Placeholder cosmetics (OD-R12 prices proposed)

| Item | Slot | Price |
|---|---|---:|
| `cos-flower-01` 小花 | hand | 200 |
| `cos-scarf-01` 围巾 | neck | 300 |
| `cos-cap-01` 小帽 | head | 400 |
| `cos-shell-01` 壳纹 | shell | 600 |
| `lvl-medal-5` (Lv5 exclusive) | neck | not purchasable |
| `lvl-hat-7` (Lv7 exclusive) | head | not purchasable |

- **Presentation:** neutral text or shape placeholders labelled "临时占位 / provisional". No AI mascot art; art waits for visual integration (OD-RW-17, AUTH-PUBLIC-ARTWORK).
- **Level exclusives** are derived from growth, never purchased.

### 5.3 Campaign (OD-R05 remains pending; these values apply only with S1-a)

| Parameter | Proposed value |
|---|---|
| Campaign | `camp-classroom-1`, the whole classroom period |
| Attributions per referrer | at most 5 |
| Cash budget | ¥500 |
| Coupon-face budget | ¥500 |
| Reservation per confirmed attribution | ¥100 |
| Stage-2 window | 60 days on the demo clock |
| Budget exhaustion | Stops new attributions only; existing ones complete |
| Single level | No multi-level referrals |

### 5.4 Referral recommendation: S1-b

- EXT-002 (instant fictional accounts) has no approved design, and OD-RW-20 places functional referral registration in the cut order.
- **Recommendation:** each account sees its real random code. The two-stage referral journey appears only in the presentation dataset, labelled "演示 / demonstration".
- S1-a remains possible later as a separate increment.

---

## 6. API and client surface (for RW-B1/RW-B2 scope; illustrative)

- **Server (RW-B1):**
  - `GET /api/rewards/me`: balance, growth, level, next threshold, goal, the coupon wallet, owned items, equipped slots, own code, recent journal with source labels.
  - `POST /api/rewards/shop`: `{ client_id, item }`. Replay returns the earlier result; a different payload with the same id → 409. A balance shortfall → 409 `insufficient_points`, with no write.
  - `POST /api/rewards/equip`.
  - `PUT /api/rewards/settings`: badge visibility and goal, with `expected_revision`.
  - `POST /api/ops/rewards/reconcile`.
  - The notification-centre rewards category gains genuine read state.
- **Every write** carries the M08 generation header and `expected_viewer`, as M10 writes do.
- **Badge (OD-RW-6 V1, six constraints):** the level name only, never points or history; shown only when the owner has made it visible; default hidden; no ranking; not shown to a blocked viewer; never an input to discovery, booking, moderation or enforcement (I-21). The delivery route is RW-B1-Q6.
- **Field names:** no field name contains the substring `age` (the M09 privacy scan): for example `stage` and `page` are avoided.

## 7. Invariants (RW-I, binding for RW-B1)

1. **Idempotency:** every grant and purchase has a UNIQUE effect key; replays are no-ops.
2. **Concurrency:** reconciliation and purchases run in `BEGIN IMMEDIATE`; the balance check is a trigger inside the same transaction, so two concurrent purchases cannot overdraw.
3. **Append-only:** journal, coupons and entitlements are never updated, and deleted only by reset under the maintenance lock.
4. **No retroactive awards:** nothing at or before the policy effective time earns (OD-RW-15).
5. **Privacy:** rewards responses contain only the caller's own data. The badge exposes a level name under V1 only. No points, history, codes or coupons of others are ever exposed.
6. **I-21:** rewards are never an input to enforcement, matching, discovery or moderation.
7. **No payment change:** no file in the payment, settlement or ledger path changes. The mock ledger stays gross.
8. **Reset:** reset restores the V11 set exactly, verified by checksum.
9. **Verified parties:** only verified login accounts earn from settlements; a recipient profile never holds rewards.
10. **Labelled demonstration:** anything presentation-only is visibly labelled.

## 8. Batches, schedule and the stopping point

| Batch | Target (Beijing) | Content | Gate |
|---|---|---|---|
| **RW-B1** | 12-07–12-08 | Schema and migration; domain (criteria, levels, catalogue); store (reconciliation, shop, equip, settings, codes, reads); API; OPS reconcile; the approved test adaptations; new unit, integration, concurrency, privacy and migration tests | ACC-RW-B1 |
| **RW-B2** | 12-08–12-09 | Bilingual client (rewards page, wallet, shop, wardrobe with placeholders, goal, own code, badge setting, centre category); Playwright zh/en × 375/1280; Windows smoke additions | ACC-RW-B2. **Viable stopping point for the presentation** |
| **RW-B3** | 12-09–12-10 | EXT-003 presentation dataset builder: isolated and API-driven (OD-RW-22), never the regression fixture; labelled demonstration items (referral journey under S1-b) | ACC-RW-B3 (**essential**) |
| Owner W-series | 12-10 | A full Windows runbook including the v10 → v11 migration (OD-RW-13) | WIN-RW-EVID, final ACC |

**Cut order (OD-RW-20)**, applied before visual integration or final verification is reduced:
1. Already deferred: checkout redemption, expiry sweep, advanced quality bonuses, functional referral registration (S1-a).
2. Next: weekly participation (Q4).
3. Then: the wardrobe and equip (keep entitlements only).
4. Then: the badge on others' views (keep the owner's own level).

The presentation dataset is never cut.

## 9. Decisions requiring explicit approval (RW-B1-Q1…Q14)

| ID | Decision | Recommendation |
|---|---|---|
| Q1 | Table set | 8 tables (§3.1) |
| Q2 | Referral stage 1 | **S1-b** (labelled demonstration); S1-a later and separately |
| Q3 | Objective criteria and thresholds (§4.1–4.2) | As proposed |
| Q4 | Weekly participation (objective form) | Include, first in the cut order |
| Q5 | Reconcile on read plus an OPS action (§4.3) | Approve |
| Q6 | Badge delivery | An additive `level_badge` field in the M09 author projection, shown only under V1; alternative: a separate endpoint the client calls |
| Q7 | Catalogue prices and placeholders (§5.1–5.2) | As proposed |
| Q8 | Policy effective-time constant `2026-11-30T00:00:00.000Z` for fresh install and reset | Approve |
| Q9 | Idempotency (`client_id`; replay → same result; different payload → 409) | Approve |
| Q10 | **Draft CR-013:** a classroom-only review basis for rewards like CR-012. Independent human review optional for the isolated, fictional classroom prototype only; mandatory before real public operation; every automated, AI-review, migration, regression, CI, owner-Windows and acceptance gate mandatory. **CR-012 stays binding** | Owner decision; not adopted by this proposal |
| Q11 | The exact adaptation list (§2.4.1, Appendix A), the support helpers (§2.4.2) and the i18n strings (§2.4.3) | Approve as listed |
| Q12 | The upgrade predicate edits (F2) in accepted migration code | Approve |
| Q13 | The M10 W1 runbook correction (§10) | Approve the text |
| Q14 | RW-B1 file allowlist (§11) and AUTH-RW-B1 | A separate owner authorization |

**OD-R05, OD-R10 and the P1 review remain pending.** They do not block RW-B1 under S1-b.

## 10. Proposed correction to the historical M10 W1 runbook wording

- **Finding:** `M10_IMPLEMENTATION_REPORT.md` §8.2. A fresh fixture-v9 has no restricted account. The same is true of fixture-v10: every `account_status` row is `active`, verified in the dry run.
- **The recorded owner evidence WIN-M10-EVID (W1–W10 PASS) is not changed.** The correction adds a dated note. It does not rewrite history.

| Place in `M10_WINDOWS_RUNBOOK.md` | Current text | Proposed text |
|---|---|---|
| Fictional people (line 44) | 小周 (restricted in the fixture) | 小周 (restricted by the operator in W1 step 1) |
| W1 step 1 (line 56) | Note that 小周 is restricted (OPS console account status). | As the operator: OPS console → 模拟核验与风险限制 → under 小周, 施加模拟风险限制; confirm that 小周 shows as restricted. (This inherited OPS restriction is what W1 step 3 checks is converted.) |
| W10 step 3 (line 155) | no restrictions other than 小周's | no restrictions (reset returns every account, including 小周, to active) |
| New note under §5 | — | "Correction (2026-12-06, RW-B1 T0 Q13): W1 and W10 wording aligned with the fixture, which seeds no restricted account. The owner's recorded results above are unchanged." |

Not applied in this commit; it awaits approval (Q13).

## 11. Proposed RW-B1 file allowlist

- **Modify:**
  - `src/domain/fixture.ts` (v11 additions only); `src/store/schema.ts` (V11 schema only);
  - `src/store/db.ts` (V11 chain, seed, structure and coherence); `src/store/upgrade.ts` (v10 → v11 and the F2 predicate edits); `src/store/reset.ts` (V11 set);
  - `src/server/app.ts` (mount only); `src/server/routes/ops.ts` (reconcile action only);
  - `src/store/notification-center.ts` and its route (rewards category read state only);
  - `src/store/community.ts` (the badge field only, if Q6 = projection);
  - `src/client/i18n.ts` (the four reset strings in RW-B1; the RW-B2 strings later).
- **New:** `src/domain/rewards.ts`, `src/store/rewards.ts`, `src/server/routes/rewards.ts`, new tests, `tests/support/m11-fixture-v10.ts`.
- **Tests:** the 23 accepted test files of Appendix A (listed lines only) and the 5 support helpers (2 lines each).
- **Never:** payment, settlement, ledger, booking or enforcement files; workflows; dependencies; timeouts.

## 12. Documentation CI for `b8edd1f` (REWARDS-T0-REV1)

Run `47618932775` (push, documentation only):

| Job | Result |
|---|---|
| linux | **passed** (Vitest and Playwright) |
| windows-unit | **failed:** 2511/2512 |
| windows-e2e-smoke | skipped (push) |

- **Failing test:** `tests/integration/m08-concurrency.test.ts` › N51 "reciprocal requests between the same pair: exactly one thread; the loser is told about the incoming request" (`:58`): `expected 'thrown' to be 'incoming_request_pending'`. The racing worker threw instead of returning the typed refusal.
- **The commit changes no code.** The application code is identical to the accepted `f3c80e0`, so this is a recurrence of the existing Windows concurrency class (L-M8-16, B1-L10, L-B2-2). **Cause unconfirmed.** It is consistent with the documented lock-wait hypothesis (FC-B2-1), which is not a diagnosis.
- **No rerun was performed.** None is authorized under the normal CI procedure, and none is requested here. The failure stays in the record.

## 13. Limitations proposed for RW-B1

- **L-RW-1:** no automatic reversal of granted community points; fraud recovery deferred (OD-RW-19, OD-R07).
- **L-RW-2:** no expiry sweep; validity is shown only (OD-R06).
- **L-RW-3:** no checkout redemption (OD-RW-2 C gated; OD-RW-7 P1 pending).
- **L-RW-4:** referral journey presentation-only under S1-b.
- **L-RW-5:** placeholder cosmetics until visual integration.
- **Inherited:** all limitations stay binding: FC-B2-1, L-M8-16, L-B2-2, L-M9-5, L-M8-17, O-05/O-06, O-07, M01 AC8 PENDING, CR-012 open, and the rest.

## 14. Stop

**STOPPED AT THE AUTHORIZATION GATE.**
- No RW-B1 implementation, visual integration or deployment.
- No tracked application code, test, schema, fixture or payment path was changed. The disposable worktree, skeleton and probes were discarded after this report.
- REWARD-001…013 are preserved.
- **INDEPENDENT HUMAN REVIEW NOT PERFORMED — CR-012 OPEN; REQUIRED BEFORE REAL PUBLIC OPERATION.**
- **Next:** the owner's RW-B1-Q1…Q14, then a separate AUTH-RW-B1.

---

## Appendix A — exact accepted-test line edits (dry run, `git diff -U0`, context lines omitted)

Generated from the disposable worktree after the full suite passed. Values shown use the 10-table dry run; with the recommended 8 tables, the three `toHaveLength(73)` lines read `toHaveLength(71)`.

```diff
### tests/integration/m07-migration.test.ts
@@ -86 +86 @@ describe('successful v6→v7 upgrade preserves all M06 data', () => {
-    expect(s.meta('fixture_version')).toBe('fixture-v10');
+    expect(s.meta('fixture_version')).toBe('fixture-v11');
@@ -106 +106 @@ describe('successful v6→v7 upgrade preserves all M06 data', () => {
-    expect(backups().filter((f) => !f.startsWith('demo-fixture-v7-') && !f.startsWith('demo-fixture-v8-') && !f.startsWith('demo-fixture-v9-'))).toEqual([name]);
+    expect(backups().filter((f) => !f.startsWith('demo-fixture-v7-') && !f.startsWith('demo-fixture-v8-') && !f.startsWith('demo-fixture-v9-') && !f.startsWith('demo-fixture-v10-'))).toEqual([name]);
@@ -113,2 +113,2 @@ describe('successful v6→v7 upgrade preserves all M06 data', () => {
-    expect(events).toHaveLength(rows.audit_events!.length + 4);
-    expect(JSON.parse(events.at(-4)!.detail)).toEqual({
+    expect(events).toHaveLength(rows.audit_events!.length + 5);
+    expect(JSON.parse(events.at(-5)!.detail)).toEqual({
@@ -145 +145 @@ describe('deterministic binding back-fill (OD-M7-19): ambiguity and gaps fail sa
-    expect(JSON.parse(s.auditEvents().at(-4)!.detail).bindings).toEqual({ self: 1, manager: 0, unbound: 1 });
+    expect(JSON.parse(s.auditEvents().at(-5)!.detail).bindings).toEqual({ self: 1, manager: 0, unbound: 1 });
@@ -204 +204 @@ describe('faults and refusals leave fixture-v6 untouched', () => {
-      expect(openV7().meta('fixture_version')).toBe('fixture-v10');
+      expect(openV7().meta('fixture_version')).toBe('fixture-v11');
### tests/integration/m08-migration.test.ts
@@ -12 +12 @@ import { checksum } from '../../src/domain/checksum.ts';
-import { V8_TABLES, V9_TABLES, V10_TABLES, v8MessagingSeeds } from '../../src/domain/fixture.ts';
+import { V8_TABLES, V9_TABLES, V10_TABLES, V11_TABLES, v8MessagingSeeds } from '../../src/domain/fixture.ts';
@@ -61 +61 @@ const earlierTables = (file: string) =>
-      .filter((n) => ![...V8_TABLES, ...V9_TABLES, ...V10_TABLES].includes(n as never));
+      .filter((n) => ![...V8_TABLES, ...V9_TABLES, ...V10_TABLES, ...V11_TABLES].includes(n as never));
@@ -92 +92 @@ describe('fixture-v7 → fixture-v8 upgrade', () => {
-    expect(s.meta('fixture_version')).toBe('fixture-v10');
+    expect(s.meta('fixture_version')).toBe('fixture-v11');
@@ -110,3 +110,3 @@ describe('fixture-v7 → fixture-v8 upgrade', () => {
-    expect(events).toHaveLength(auditBefore + 3);
-    expect(events.at(-3)!.operation).toBe('fixture_upgrade');
-    expect(JSON.parse(events.at(-3)!.detail)).toEqual({ from: 'fixture-v7', to: 'fixture-v8', backup_file: `backups/${v7Backups()[0]}`, backup_sha256: sha256(file) });
+    expect(events).toHaveLength(auditBefore + 4);
+    expect(events.at(-4)!.operation).toBe('fixture_upgrade');
+    expect(JSON.parse(events.at(-4)!.detail)).toEqual({ from: 'fixture-v7', to: 'fixture-v8', backup_file: `backups/${v7Backups()[0]}`, backup_sha256: sha256(file) });
@@ -124 +124 @@ describe('fixture-v7 → fixture-v8 upgrade', () => {
-    expect(s.meta('fixture_version')).toBe('fixture-v10');
+    expect(s.meta('fixture_version')).toBe('fixture-v11');
@@ -129 +129 @@ describe('fixture-v7 → fixture-v8 upgrade', () => {
-    expect(s.meta('fixture_version')).toBe('fixture-v10');
+    expect(s.meta('fixture_version')).toBe('fixture-v11');
@@ -141 +141 @@ describe('fixture-v7 → fixture-v8 upgrade', () => {
-    expect(t.meta('fixture_version')).toBe('fixture-v10');
+    expect(t.meta('fixture_version')).toBe('fixture-v11');
@@ -146,2 +146,2 @@ describe('fixture-v7 → fixture-v8 upgrade', () => {
-    expect(all).toHaveLength(4);
-    expect(all.map((f) => f.split('-').slice(0, 3).join('-'))).toEqual(['demo-fixture-v6', 'demo-fixture-v7', 'demo-fixture-v8', 'demo-fixture-v9']);
+    expect(all).toHaveLength(5);
+    expect(all.map((f) => f.split('-').slice(0, 3).join('-'))).toEqual(['demo-fixture-v10', 'demo-fixture-v6', 'demo-fixture-v7', 'demo-fixture-v8', 'demo-fixture-v9']);
@@ -153 +153 @@ describe('fixture-v7 → fixture-v8 upgrade', () => {
-    expect(ups.map((e) => JSON.parse(e.detail).to)).toEqual(['fixture-v7', 'fixture-v8', 'fixture-v9', 'fixture-v10']);
+    expect(ups.map((e) => JSON.parse(e.detail).to)).toEqual(['fixture-v7', 'fixture-v8', 'fixture-v9', 'fixture-v10', 'fixture-v11']);
@@ -155 +155 @@ describe('fixture-v7 → fixture-v8 upgrade', () => {
-    expect(JSON.parse(ups.at(-3)!.detail)).toEqual({ from: 'fixture-v7', to: 'fixture-v8', backup_file: `backups/${v7Backups()[0]}`, backup_sha256: sha256(v7file) });
+    expect(JSON.parse(ups.at(-4)!.detail)).toEqual({ from: 'fixture-v7', to: 'fixture-v8', backup_file: `backups/${v7Backups()[0]}`, backup_sha256: sha256(v7file) });
@@ -170 +170 @@ describe('faults and refusals leave fixture-v7 untouched (rollback and restart r
-      expect(openV8().meta('fixture_version')).toBe('fixture-v10');
+      expect(openV8().meta('fixture_version')).toBe('fixture-v11');
### tests/integration/m08-reset.test.ts
@@ -46 +46 @@ describe('N49: reset restores the messaging fixture', () => {
-    expect(result).toEqual({ fixtureVersion: 'fixture-v10', resetEpoch: 1 });
+    expect(result).toEqual({ fixtureVersion: 'fixture-v11', resetEpoch: 1 });
@@ -55 +55 @@ describe('N49: reset restores the messaging fixture', () => {
-    expect(store.meta('fixture_version')).toBe('fixture-v10');
+    expect(store.meta('fixture_version')).toBe('fixture-v11');
### tests/integration/m09-migration.test.ts
@@ -13 +13 @@ import { checksum } from '../../src/domain/checksum.ts';
-import { V9_TABLES, V10_TABLES, v9CommunitySeeds } from '../../src/domain/fixture.ts';
+import { V9_TABLES, V10_TABLES, V11_TABLES, v9CommunitySeeds } from '../../src/domain/fixture.ts';
@@ -60 +60 @@ const earlierTables = (file: string, v10 = false) =>
-      .filter((n) => !([...V9_TABLES, ...V10_TABLES] as readonly string[]).includes(n));
+      .filter((n) => !([...V9_TABLES, ...V10_TABLES, ...V11_TABLES] as readonly string[]).includes(n));
@@ -93 +93 @@ describe('fixture-v8 → fixture-v9 upgrade', () => {
-      expect(open.meta('fixture_version')).toBe('fixture-v10');
+      expect(open.meta('fixture_version')).toBe('fixture-v11');
@@ -102 +102 @@ describe('fixture-v8 → fixture-v9 upgrade', () => {
-      const files = backups();
+      const files = backups().filter((f) => !f.startsWith('demo-fixture-v10-'));
@@ -113 +113 @@ describe('fixture-v8 → fixture-v9 upgrade', () => {
-      const last = JSON.parse(audits.at(-2)!.detail);
+      const last = JSON.parse(audits.at(-3)!.detail);
@@ -122 +122 @@ describe('fixture-v8 → fixture-v9 upgrade', () => {
-      expect(backups()).toHaveLength(2);
+      expect(backups()).toHaveLength(3);
@@ -145 +145 @@ describe('fixture-v8 → fixture-v9 upgrade', () => {
-        expect(open.meta('fixture_version')).toBe('fixture-v10');
+        expect(open.meta('fixture_version')).toBe('fixture-v11');
@@ -188 +188 @@ describe('fixture-v8 → fixture-v9 upgrade', () => {
-      expect(open.meta('fixture_version')).toBe('fixture-v10');
+      expect(open.meta('fixture_version')).toBe('fixture-v11');
@@ -195 +195 @@ describe('fixture-v8 → fixture-v9 upgrade', () => {
-      expect(tos).toEqual(['fixture-v8', 'fixture-v9', 'fixture-v10']);
+      expect(tos).toEqual(['fixture-v8', 'fixture-v9', 'fixture-v10', 'fixture-v11']);
@@ -204 +204 @@ describe('fresh fixture-v9 and refusals', () => {
-    expect(open.meta('fixture_version')).toBe('fixture-v10');
+    expect(open.meta('fixture_version')).toBe('fixture-v11');
@@ -230 +230 @@ describe('fresh fixture-v9 and refusals', () => {
-    for (const v of ['fixture-v11', 'fixture-v99', 'fixture-v9 ']) {
+    for (const v of ['fixture-v12', 'fixture-v99', 'fixture-v9 ']) {
### tests/integration/m09-reset.test.ts
@@ -33 +33 @@ describe('reset with the M09 tables', () => {
-    expect(r.fixtureVersion).toBe('fixture-v10');
+    expect(r.fixtureVersion).toBe('fixture-v11');
@@ -38 +38 @@ describe('reset with the M09 tables', () => {
-    expect(detail.fixture_version).toBe('fixture-v10');
+    expect(detail.fixture_version).toBe('fixture-v11');
### tests/integration/m10-migration.test.ts
@@ -15 +15 @@ import { checksum } from '../../src/domain/checksum.ts';
-import { fixtureV9, fixtureV10, V10_TABLES, v10EmptyTables, v10Seeds } from '../../src/domain/fixture.ts';
+import { fixtureV9, fixtureV10, V10_TABLES, V11_TABLES, v10EmptyTables, v10Seeds } from '../../src/domain/fixture.ts';
@@ -67 +67 @@ const earlierTables = (file: string) =>
-      .filter((n) => !(V10_TABLES as readonly string[]).includes(n));
+      .filter((n) => !([...V10_TABLES, ...V11_TABLES] as readonly string[]).includes(n));
@@ -99 +99 @@ describe('fixture-v9 → fixture-v10 upgrade', () => {
-      expect(open.meta('fixture_version')).toBe('fixture-v10');
+      expect(open.meta('fixture_version')).toBe('fixture-v11');
@@ -120 +120 @@ describe('fixture-v9 → fixture-v10 upgrade', () => {
-      const files = backups();
+      const files = backups().filter((f) => !f.startsWith('demo-fixture-v10-'));
@@ -153 +153 @@ describe('fixture-v9 → fixture-v10 upgrade', () => {
-      expect(backups()).toHaveLength(1);
+      expect(backups()).toHaveLength(2);
@@ -175 +175 @@ describe('fixture-v9 → fixture-v10 upgrade', () => {
-        expect(open.meta('fixture_version')).toBe('fixture-v10');
+        expect(open.meta('fixture_version')).toBe('fixture-v11');
@@ -286 +286 @@ describe('fixture-v9 → fixture-v10 upgrade', () => {
-      expect(open.meta('fixture_version')).toBe('fixture-v10');
+      expect(open.meta('fixture_version')).toBe('fixture-v11');
@@ -293 +293 @@ describe('fixture-v9 → fixture-v10 upgrade', () => {
-      expect(tos).toEqual(['fixture-v9', 'fixture-v10']);
+      expect(tos).toEqual(['fixture-v9', 'fixture-v10', 'fixture-v11']);
@@ -303 +303 @@ describe('fresh fixture-v10 and refusals', () => {
-    expect(open.meta('fixture_version')).toBe('fixture-v10');
+    expect(open.meta('fixture_version')).toBe('fixture-v11');
@@ -340 +340 @@ describe('fresh fixture-v10 and refusals', () => {
-    for (const v of ['fixture-v11', 'fixture-v99', 'fixture-v10 ', 'Fixture-v10']) {
+    for (const v of ['fixture-v12', 'fixture-v99', 'fixture-v10 ', 'Fixture-v10']) {
### tests/integration/m10-reset.test.ts
@@ -44 +44 @@ describe('fixture reset with the M10 tables', () => {
-    expect(resetToFixture(s, { actor: 'operator' })).toEqual({ fixtureVersion: 'fixture-v10', resetEpoch: 1 });
+    expect(resetToFixture(s, { actor: 'operator' })).toEqual({ fixtureVersion: 'fixture-v11', resetEpoch: 1 });
@@ -52 +52 @@ describe('fixture reset with the M10 tables', () => {
-    expect(detail.fixture_version).toBe('fixture-v10');
+    expect(detail.fixture_version).toBe('fixture-v11');
### tests/integration/migration-v3.test.ts
@@ -98 +98 @@ describe('successful v2→v3 upgrade (MIG3-7, MIG3-8)', () => {
-    expect(s.meta('fixture_version')).toBe('fixture-v10'); // M04 baseline (OD-M4-2/OD-M4-13): chain end state // M05 baseline (OD-M5-13) // M06 baseline (OD-M6-12) // M07 baseline (DV-5)
+    expect(s.meta('fixture_version')).toBe('fixture-v11'); // M04 baseline (OD-M4-2/OD-M4-13): chain end state // M05 baseline (OD-M5-13) // M06 baseline (OD-M6-12) // M07 baseline (DV-5)
@@ -117,5 +117,5 @@ describe('successful v2→v3 upgrade (MIG3-7, MIG3-8)', () => {
-    expect(events).toHaveLength(auditBefore.n + 8); // M04 baseline (OD-M4-2/OD-M4-13): v2→v3, then v3→v4; // M05 baseline (OD-M5-13): then v4→v5 // M07 baseline (DV-5)
-    expect(events.at(-8)).toMatchObject({ actor: 'system', operation: 'fixture_upgrade' }); // M05 baseline (OD-M5-13) // M06 baseline (OD-M6-12): + v5→v6 // M07 baseline (DV-5)
-    expect(JSON.parse(events.at(-7)!.detail)).toMatchObject({ from: 'fixture-v3', to: 'fixture-v4' }); // M04 baseline (OD-M4-2/OD-M4-13); // M05 baseline (OD-M5-13) // M07 baseline (DV-5)
-    expect(JSON.parse(events.at(-6)!.detail)).toMatchObject({ from: 'fixture-v4', to: 'fixture-v5' }); // M05 baseline (OD-M5-13) // M07 baseline (DV-5)
-    expect(JSON.parse(events.at(-8)!.detail)).toEqual({ // M05 baseline (OD-M5-13) // M06 baseline (OD-M6-12): + v5→v6 // M07 baseline (DV-5)
+    expect(events).toHaveLength(auditBefore.n + 9); // M04 baseline (OD-M4-2/OD-M4-13): v2→v3, then v3→v4; // M05 baseline (OD-M5-13): then v4→v5 // M07 baseline (DV-5)
+    expect(events.at(-9)).toMatchObject({ actor: 'system', operation: 'fixture_upgrade' }); // M05 baseline (OD-M5-13) // M06 baseline (OD-M6-12): + v5→v6 // M07 baseline (DV-5)
+    expect(JSON.parse(events.at(-8)!.detail)).toMatchObject({ from: 'fixture-v3', to: 'fixture-v4' }); // M04 baseline (OD-M4-2/OD-M4-13); // M05 baseline (OD-M5-13) // M07 baseline (DV-5)
+    expect(JSON.parse(events.at(-7)!.detail)).toMatchObject({ from: 'fixture-v4', to: 'fixture-v5' }); // M05 baseline (OD-M5-13) // M07 baseline (DV-5)
+    expect(JSON.parse(events.at(-9)!.detail)).toEqual({ // M05 baseline (OD-M5-13) // M06 baseline (OD-M6-12): + v5→v6 // M07 baseline (DV-5)
@@ -157 +157 @@ describe('failure inside the v3 upgrade transaction leaves fixture-v2 untouched
-      expect(s.meta('fixture_version')).toBe('fixture-v10'); // M04 baseline (OD-M4-2/OD-M4-13): chain end state // M05 baseline (OD-M5-13) // M06 baseline (OD-M6-12) // M07 baseline (DV-5)
+      expect(s.meta('fixture_version')).toBe('fixture-v11'); // M04 baseline (OD-M4-2/OD-M4-13): chain end state // M05 baseline (OD-M5-13) // M06 baseline (OD-M6-12) // M07 baseline (DV-5)
@@ -224 +224 @@ describe('the v1→v2→v3 chain (OD-12, MIG3-9)', () => {
-    expect(s.meta('fixture_version')).toBe('fixture-v10'); // M04 baseline (OD-M4-2/OD-M4-13): chain end state // M05 baseline (OD-M5-13) // M06 baseline (OD-M6-12) // M07 baseline (DV-5)
+    expect(s.meta('fixture_version')).toBe('fixture-v11'); // M04 baseline (OD-M4-2/OD-M4-13): chain end state // M05 baseline (OD-M5-13) // M06 baseline (OD-M6-12) // M07 baseline (DV-5)
@@ -233 +233 @@ describe('the v1→v2→v3 chain (OD-12, MIG3-9)', () => {
-    expect(s.auditEvents().map((e) => JSON.parse(e.detail).to)).toEqual(['fixture-v2', 'fixture-v3', 'fixture-v4', 'fixture-v5', 'fixture-v6', 'fixture-v7', 'fixture-v8', 'fixture-v9', 'fixture-v10']); // M04 baseline (OD-M4-2/OD-M4-13); // M05 baseline (OD-M5-13) // M07 baseline (DV-5)
+    expect(s.auditEvents().map((e) => JSON.parse(e.detail).to)).toEqual(['fixture-v2', 'fixture-v3', 'fixture-v4', 'fixture-v5', 'fixture-v6', 'fixture-v7', 'fixture-v8', 'fixture-v9', 'fixture-v10', 'fixture-v11']); // M04 baseline (OD-M4-2/OD-M4-13); // M05 baseline (OD-M5-13) // M07 baseline (DV-5)
@@ -243 +243 @@ describe('the v1→v2→v3 chain (OD-12, MIG3-9)', () => {
-    expect(openV3().meta('fixture_version')).toBe('fixture-v10'); // M04 baseline (OD-M4-2/OD-M4-13): chain end state // M05 baseline (OD-M5-13) // M06 baseline (OD-M6-12) // M07 baseline (DV-5)
+    expect(openV3().meta('fixture_version')).toBe('fixture-v11'); // M04 baseline (OD-M4-2/OD-M4-13): chain end state // M05 baseline (OD-M5-13) // M06 baseline (OD-M6-12) // M07 baseline (DV-5)
### tests/integration/migration-v4.test.ts
@@ -124 +124 @@ describe('successful v3→v4 upgrade preserves all M03 data (MIG4-1)', () => {
-    expect(s.meta('fixture_version')).toBe('fixture-v10'); // M05 baseline (OD-M5-13): the chain continues v4→v5 // M06 baseline (OD-M6-12) // M07 baseline (DV-5)
+    expect(s.meta('fixture_version')).toBe('fixture-v11'); // M05 baseline (OD-M5-13): the chain continues v4→v5 // M06 baseline (OD-M6-12) // M07 baseline (DV-5)
@@ -174,4 +174,4 @@ describe('successful v3→v4 upgrade preserves all M03 data (MIG4-1)', () => {
-    expect(events).toHaveLength(rowsBefore.audit_events!.length + 7); // M05 baseline (OD-M5-13): v3→v4, then v4→v5 // M07 baseline (DV-5)
-    expect(events.at(-6)).toMatchObject({ actor: 'system', operation: 'fixture_upgrade' }); // M05 baseline (OD-M5-13) // M06 baseline (OD-M6-12): + v5→v6 // M07 baseline (DV-5)
-    expect(JSON.parse(events.at(-7)!.detail)).toEqual({ from: 'fixture-v3', to: 'fixture-v4', backup_file: `backups/${name}`, backup_sha256: sha256(file) }); // M05 baseline (OD-M5-13) // M07 baseline (DV-5)
-    expect(JSON.parse(events.at(-6)!.detail)).toMatchObject({ from: 'fixture-v4', to: 'fixture-v5' }); // M05 baseline (OD-M5-13) // M07 baseline (DV-5)
+    expect(events).toHaveLength(rowsBefore.audit_events!.length + 8); // M05 baseline (OD-M5-13): v3→v4, then v4→v5 // M07 baseline (DV-5)
+    expect(events.at(-7)).toMatchObject({ actor: 'system', operation: 'fixture_upgrade' }); // M05 baseline (OD-M5-13) // M06 baseline (OD-M6-12): + v5→v6 // M07 baseline (DV-5)
+    expect(JSON.parse(events.at(-8)!.detail)).toEqual({ from: 'fixture-v3', to: 'fixture-v4', backup_file: `backups/${name}`, backup_sha256: sha256(file) }); // M05 baseline (OD-M5-13) // M07 baseline (DV-5)
+    expect(JSON.parse(events.at(-7)!.detail)).toMatchObject({ from: 'fixture-v4', to: 'fixture-v5' }); // M05 baseline (OD-M5-13) // M07 baseline (DV-5)
@@ -214 +214 @@ describe('failure inside the v4 upgrade transaction leaves fixture-v3 untouched
-      expect(openV4().meta('fixture_version')).toBe('fixture-v10'); // M05 baseline (OD-M5-13) // M06 baseline (OD-M6-12) // M07 baseline (DV-5)
+      expect(openV4().meta('fixture_version')).toBe('fixture-v11'); // M05 baseline (OD-M5-13) // M06 baseline (OD-M6-12) // M07 baseline (DV-5)
@@ -302 +302 @@ describe('the v1→v2→v3→v4 chain (MIG4-4)', () => {
-    expect(s.meta('fixture_version')).toBe('fixture-v10'); // M05 baseline (OD-M5-13) // M06 baseline (OD-M6-12) // M07 baseline (DV-5)
+    expect(s.meta('fixture_version')).toBe('fixture-v11'); // M05 baseline (OD-M5-13) // M06 baseline (OD-M6-12) // M07 baseline (DV-5)
@@ -309 +309 @@ describe('the v1→v2→v3→v4 chain (MIG4-4)', () => {
-    expect(s.auditEvents().map((e) => JSON.parse(e.detail).to)).toEqual(['fixture-v2', 'fixture-v3', 'fixture-v4', 'fixture-v5', 'fixture-v6', 'fixture-v7', 'fixture-v8', 'fixture-v9', 'fixture-v10']); // M05 baseline (OD-M5-13) // M07 baseline (DV-5)
+    expect(s.auditEvents().map((e) => JSON.parse(e.detail).to)).toEqual(['fixture-v2', 'fixture-v3', 'fixture-v4', 'fixture-v5', 'fixture-v6', 'fixture-v7', 'fixture-v8', 'fixture-v9', 'fixture-v10', 'fixture-v11']); // M05 baseline (OD-M5-13) // M07 baseline (DV-5)
@@ -321 +321 @@ describe('the v1→v2→v3→v4 chain (MIG4-4)', () => {
-    expect(openV4().meta('fixture_version')).toBe('fixture-v10'); // M05 baseline (OD-M5-13) // M06 baseline (OD-M6-12) // M07 baseline (DV-5)
+    expect(openV4().meta('fixture_version')).toBe('fixture-v11'); // M05 baseline (OD-M5-13) // M06 baseline (OD-M6-12) // M07 baseline (DV-5)
@@ -330 +330 @@ describe('the v1→v2→v3→v4 chain (MIG4-4)', () => {
-    expect(s.meta('fixture_version')).toBe('fixture-v10'); // M05 baseline (OD-M5-13) // M06 baseline (OD-M6-12) // M07 baseline (DV-5)
+    expect(s.meta('fixture_version')).toBe('fixture-v11'); // M05 baseline (OD-M5-13) // M06 baseline (OD-M6-12) // M07 baseline (DV-5)
### tests/integration/migration-v5.test.ts
@@ -129 +129 @@ describe('successful v4→v5 upgrade preserves all M04 data (MIG5-1)', () => {
-    expect(backups().filter((f) => !f.startsWith('demo-fixture-v5-') && !f.startsWith('demo-fixture-v6-') && !f.startsWith('demo-fixture-v7-') && !f.startsWith('demo-fixture-v8-') && !f.startsWith('demo-fixture-v9-'))).toEqual([name]); // M06: + the v5→v6 step's backup // M07 baseline (DV-5)
+    expect(backups().filter((f) => !f.startsWith('demo-fixture-v5-') && !f.startsWith('demo-fixture-v6-') && !f.startsWith('demo-fixture-v7-') && !f.startsWith('demo-fixture-v8-') && !f.startsWith('demo-fixture-v9-') && !f.startsWith('demo-fixture-v10-'))).toEqual([name]); // M06: + the v5→v6 step's backup // M07 baseline (DV-5)
@@ -139,3 +139,3 @@ describe('successful v4→v5 upgrade preserves all M04 data (MIG5-1)', () => {
-    expect(events).toHaveLength(rowsBefore.audit_events!.length + 6); // M06: + the v5→v6 upgrade event // M07 baseline (DV-5)
-    expect(events.at(-6)).toMatchObject({ actor: 'system', operation: 'fixture_upgrade' }); // M07 baseline (DV-5)
-    expect(JSON.parse(events.at(-6)!.detail)).toEqual({ from: 'fixture-v4', to: 'fixture-v5', backup_file: `backups/${name}`, backup_sha256: sha256(file) }); // M07 baseline (DV-5)
+    expect(events).toHaveLength(rowsBefore.audit_events!.length + 7); // M06: + the v5→v6 upgrade event // M07 baseline (DV-5)
+    expect(events.at(-7)).toMatchObject({ actor: 'system', operation: 'fixture_upgrade' }); // M07 baseline (DV-5)
+    expect(JSON.parse(events.at(-7)!.detail)).toEqual({ from: 'fixture-v4', to: 'fixture-v5', backup_file: `backups/${name}`, backup_sha256: sha256(file) }); // M07 baseline (DV-5)
@@ -210 +210 @@ describe('the v1→…→v5 chain (MIG5-3)', () => {
-    expect(s.auditEvents().map((e) => JSON.parse(e.detail).to)).toEqual(['fixture-v2', 'fixture-v3', 'fixture-v4', 'fixture-v5', 'fixture-v6', 'fixture-v7', 'fixture-v8', 'fixture-v9', 'fixture-v10']); // M07 baseline (DV-5)
+    expect(s.auditEvents().map((e) => JSON.parse(e.detail).to)).toEqual(['fixture-v2', 'fixture-v3', 'fixture-v4', 'fixture-v5', 'fixture-v6', 'fixture-v7', 'fixture-v8', 'fixture-v9', 'fixture-v10', 'fixture-v11']); // M07 baseline (DV-5)
### tests/integration/migration-v6.test.ts
@@ -70 +70 @@ describe('successful v5→v6 upgrade preserves all M05 data', () => {
-    expect(s.meta('fixture_version')).toBe('fixture-v10'); // M07 baseline (DV-5)
+    expect(s.meta('fixture_version')).toBe('fixture-v11'); // M07 baseline (DV-5)
@@ -77 +77 @@ describe('successful v5→v6 upgrade preserves all M05 data', () => {
-    expect(backups().filter((f) => !f.startsWith('demo-fixture-v6-') && !f.startsWith('demo-fixture-v7-') && !f.startsWith('demo-fixture-v8-') && !f.startsWith('demo-fixture-v9-'))).toEqual([name]); // M07 baseline (DV-5)
+    expect(backups().filter((f) => !f.startsWith('demo-fixture-v6-') && !f.startsWith('demo-fixture-v7-') && !f.startsWith('demo-fixture-v8-') && !f.startsWith('demo-fixture-v9-') && !f.startsWith('demo-fixture-v10-'))).toEqual([name]); // M07 baseline (DV-5)
@@ -84,2 +84,2 @@ describe('successful v5→v6 upgrade preserves all M05 data', () => {
-    expect(events).toHaveLength(audits.length + 5); // M07 baseline (DV-5)
-    expect(JSON.parse(events.at(-5)!.detail)).toEqual({ from: 'fixture-v5', to: 'fixture-v6', backup_file: `backups/${name}`, backup_sha256: sha256(file) }); // M07 baseline (DV-5)
+    expect(events).toHaveLength(audits.length + 6); // M07 baseline (DV-5)
+    expect(JSON.parse(events.at(-6)!.detail)).toEqual({ from: 'fixture-v5', to: 'fixture-v6', backup_file: `backups/${name}`, backup_sha256: sha256(file) }); // M07 baseline (DV-5)
@@ -115 +115 @@ describe('faults and refusals leave fixture-v5 untouched', () => {
-      expect(openV6().meta('fixture_version')).toBe('fixture-v10'); // M07 baseline (DV-5)
+      expect(openV6().meta('fixture_version')).toBe('fixture-v11'); // M07 baseline (DV-5)
### tests/integration/migration.test.ts
@@ -70 +70 @@ describe('successful upgrade (MIG-8)', () => {
-    expect(s.meta('fixture_version')).toBe('fixture-v10'); // OD-14: chain end state; // M04 baseline (OD-M4-2/OD-M4-13) // M05 baseline (OD-M5-13) // M06 baseline (OD-M6-12) // M07 baseline (DV-5)
+    expect(s.meta('fixture_version')).toBe('fixture-v11'); // OD-14: chain end state; // M04 baseline (OD-M4-2/OD-M4-13) // M05 baseline (OD-M5-13) // M06 baseline (OD-M6-12) // M07 baseline (DV-5)
@@ -86 +86 @@ describe('successful upgrade (MIG-8)', () => {
-    expect(audit.map((e) => e.operation)).toEqual(['fixture_upgrade', 'fixture_upgrade', 'fixture_upgrade', 'fixture_upgrade', 'fixture_upgrade', 'fixture_upgrade', 'fixture_upgrade', 'fixture_upgrade', 'fixture_upgrade']); // OD-14: v1→v2, then v2→v3; // M04 baseline (OD-M4-2/OD-M4-13): then v3→v4; // M05 baseline (OD-M5-13): then v4→v5 // M06 baseline (OD-M6-12): + v5→v6 // M07 baseline (DV-5)
+    expect(audit.map((e) => e.operation)).toEqual(['fixture_upgrade', 'fixture_upgrade', 'fixture_upgrade', 'fixture_upgrade', 'fixture_upgrade', 'fixture_upgrade', 'fixture_upgrade', 'fixture_upgrade', 'fixture_upgrade', 'fixture_upgrade']); // OD-14: v1→v2, then v2→v3; // M04 baseline (OD-M4-2/OD-M4-13): then v3→v4; // M05 baseline (OD-M5-13): then v4→v5 // M06 baseline (OD-M6-12): + v5→v6 // M07 baseline (DV-5)
@@ -102 +102 @@ describe('successful upgrade (MIG-8)', () => {
-    expect(s.auditEvents()).toHaveLength(9); // OD-14: the upgrade events, nothing new; // M04 baseline (OD-M4-2/OD-M4-13): three steps; // M05 baseline (OD-M5-13): four steps // M07 baseline (DV-5)
+    expect(s.auditEvents()).toHaveLength(10); // OD-14: the upgrade events, nothing new; // M04 baseline (OD-M4-2/OD-M4-13): three steps; // M05 baseline (OD-M5-13): four steps // M07 baseline (DV-5)
@@ -125 +125 @@ describe('failure inside the upgrade transaction leaves fixture-v1 untouched (MI
-      expect(s.meta('fixture_version')).toBe('fixture-v10'); // OD-14: chain end state; // M04 baseline (OD-M4-2/OD-M4-13) // M05 baseline (OD-M5-13) // M06 baseline (OD-M6-12) // M07 baseline (DV-5)
+      expect(s.meta('fixture_version')).toBe('fixture-v11'); // OD-14: chain end state; // M04 baseline (OD-M4-2/OD-M4-13) // M05 baseline (OD-M5-13) // M06 baseline (OD-M6-12) // M07 baseline (DV-5)
@@ -310 +310 @@ describe('refusals and edge cases (MIG-9, MIG-10, MIG-11)', () => {
-    expect(s.meta('fixture_version')).toBe('fixture-v10'); // OD-14: chain end state; // M04 baseline (OD-M4-2/OD-M4-13) // M05 baseline (OD-M5-13) // M06 baseline (OD-M6-12) // M07 baseline (DV-5)
+    expect(s.meta('fixture_version')).toBe('fixture-v11'); // OD-14: chain end state; // M04 baseline (OD-M4-2/OD-M4-13) // M05 baseline (OD-M5-13) // M06 baseline (OD-M6-12) // M07 baseline (DV-5)
### tests/integration/ops.test.ts
@@ -70 +70 @@ describe('state and persona switch', () => {
-    expect(state.fixtureVersion).toBe('fixture-v10'); // OD-14; // M04 baseline (OD-M4-2/OD-M4-13) // M05 baseline (OD-M5-13) // M06 baseline (OD-M6-12) // M07 baseline (DV-5)
+    expect(state.fixtureVersion).toBe('fixture-v11'); // OD-14; // M04 baseline (OD-M4-2/OD-M4-13) // M05 baseline (OD-M5-13) // M06 baseline (OD-M6-12) // M07 baseline (DV-5)
@@ -148 +148 @@ describe('guarded reset', () => {
-    expect(await res.json()).toEqual({ fixtureVersion: 'fixture-v10', resetEpoch: 1, start: 'ops' }); // OD-14; // M04 baseline (OD-M4-2/OD-M4-13) // M05 baseline (OD-M5-13) // M06 baseline (OD-M6-12) // M07 baseline (DV-5)
+    expect(await res.json()).toEqual({ fixtureVersion: 'fixture-v11', resetEpoch: 1, start: 'ops' }); // OD-14; // M04 baseline (OD-M4-2/OD-M4-13) // M05 baseline (OD-M5-13) // M06 baseline (OD-M6-12) // M07 baseline (DV-5)
### tests/integration/reset.test.ts
@@ -35 +35 @@ describe('resetToFixture', () => {
-    expect(result).toEqual({ fixtureVersion: 'fixture-v10', resetEpoch: 1 }); // M04 baseline (OD-M4-2/OD-M4-13) // M05 baseline (OD-M5-13) // M06 baseline (OD-M6-12) // M07 baseline (DV-5)
+    expect(result).toEqual({ fixtureVersion: 'fixture-v11', resetEpoch: 1 }); // M04 baseline (OD-M4-2/OD-M4-13) // M05 baseline (OD-M5-13) // M06 baseline (OD-M6-12) // M07 baseline (DV-5)
@@ -41 +41 @@ describe('resetToFixture', () => {
-      fixture_version: 'fixture-v10', // M04 baseline (OD-M4-2/OD-M4-13) // M05 baseline (OD-M5-13) // M06 baseline (OD-M6-12) // M07 baseline (DV-5)
+      fixture_version: 'fixture-v11', // M04 baseline (OD-M4-2/OD-M4-13) // M05 baseline (OD-M5-13) // M06 baseline (OD-M6-12) // M07 baseline (DV-5)
### tests/integration/rollback-compat.test.ts
@@ -116 +116 @@ describe('M01 code on a fixture-v2 database', () => {
-      expect(s.meta('fixture_version')).toBe('fixture-v10'); // OD-14: reopening now upgrades v2→v3; // M04 baseline (OD-M4-2/OD-M4-13): →v4 // M05 baseline (OD-M5-13) // M06 baseline (OD-M6-12) // M07 baseline (DV-5)
+      expect(s.meta('fixture_version')).toBe('fixture-v11'); // OD-14: reopening now upgrades v2→v3; // M04 baseline (OD-M4-2/OD-M4-13): →v4 // M05 baseline (OD-M5-13) // M06 baseline (OD-M6-12) // M07 baseline (DV-5)
### tests/integration/server.test.ts
@@ -37 +37 @@ describe('app skeleton', () => {
-      fixtureVersion: 'fixture-v10', // OD-14; // M04 baseline (OD-M4-2/OD-M4-13) // M05 baseline (OD-M5-13) // M06 baseline (OD-M6-12) // M07 baseline (DV-5)
+      fixtureVersion: 'fixture-v11', // OD-14; // M04 baseline (OD-M4-2/OD-M4-13) // M05 baseline (OD-M5-13) // M06 baseline (OD-M6-12) // M07 baseline (DV-5)
### tests/integration/store-v2.test.ts
@@ -30 +30 @@ describe('fixture-v2 seed', () => {
-    expect(store.meta('fixture_version')).toBe('fixture-v10'); // M04 baseline (OD-M4-2/OD-M4-13) // M05 baseline (OD-M5-13) // M06 baseline (OD-M6-12) // M07 baseline (DV-5)
+    expect(store.meta('fixture_version')).toBe('fixture-v11'); // M04 baseline (OD-M4-2/OD-M4-13) // M05 baseline (OD-M5-13) // M06 baseline (OD-M6-12) // M07 baseline (DV-5)
@@ -188 +188 @@ describe('reset over fixture-v2 (AC9, P-17)', () => {
-    expect(result).toEqual({ fixtureVersion: 'fixture-v10', resetEpoch: 1 }); // OD-14: current baseline; // M04 baseline (OD-M4-2/OD-M4-13) // M05 baseline (OD-M5-13) // M06 baseline (OD-M6-12) // M07 baseline (DV-5)
+    expect(result).toEqual({ fixtureVersion: 'fixture-v11', resetEpoch: 1 }); // OD-14: current baseline; // M04 baseline (OD-M4-2/OD-M4-13) // M05 baseline (OD-M5-13) // M06 baseline (OD-M6-12) // M07 baseline (DV-5)
### tests/integration/store-v3.test.ts
@@ -31 +31 @@ describe('fixture-v3 seed', () => {
-    expect(FIXTURE_TABLES).toHaveLength(63); // M04 baseline (OD-M4-2/OD-M4-13): 9 M03 tables + 2 M04 tables; // M05 baseline (OD-M5-13): + 3 M05 tables // M06 baseline (OD-M6-12): + 4 M06 tables // M07 baseline (DV-5)
+    expect(FIXTURE_TABLES).toHaveLength(73); // M04 baseline (OD-M4-2/OD-M4-13): 9 M03 tables + 2 M04 tables; // M05 baseline (OD-M5-13): + 3 M05 tables // M06 baseline (OD-M6-12): + 4 M06 tables // M07 baseline (DV-5)
@@ -33 +33 @@ describe('fixture-v3 seed', () => {
-    expect(store.meta('fixture_version')).toBe('fixture-v10'); // M04 baseline (OD-M4-2/OD-M4-13) // M05 baseline (OD-M5-13) // M06 baseline (OD-M6-12) // M07 baseline (DV-5)
+    expect(store.meta('fixture_version')).toBe('fixture-v11'); // M04 baseline (OD-M4-2/OD-M4-13) // M05 baseline (OD-M5-13) // M06 baseline (OD-M6-12) // M07 baseline (DV-5)
@@ -185 +185 @@ describe('reset over fixture-v3 (AC9, P-17)', () => {
-    expect(resetToFixture(store, { actor: 'operator' })).toEqual({ fixtureVersion: 'fixture-v10', resetEpoch: 1 }); // M04 baseline (OD-M4-2/OD-M4-13) // M05 baseline (OD-M5-13) // M06 baseline (OD-M6-12) // M07 baseline (DV-5)
+    expect(resetToFixture(store, { actor: 'operator' })).toEqual({ fixtureVersion: 'fixture-v11', resetEpoch: 1 }); // M04 baseline (OD-M4-2/OD-M4-13) // M05 baseline (OD-M5-13) // M06 baseline (OD-M6-12) // M07 baseline (DV-5)
### tests/integration/store-v4.test.ts
@@ -61 +61 @@ describe('fixture-v4 seed', () => {
-    expect(FIXTURE_TABLES).toHaveLength(63); // M05 baseline (OD-M5-13): + 3 M05 tables // M06 baseline (OD-M6-12): + 4 M06 tables // M07 baseline (DV-5)
+    expect(FIXTURE_TABLES).toHaveLength(73); // M05 baseline (OD-M5-13): + 3 M05 tables // M06 baseline (OD-M6-12): + 4 M06 tables // M07 baseline (DV-5)
@@ -63 +63 @@ describe('fixture-v4 seed', () => {
-    expect(store.meta('fixture_version')).toBe('fixture-v10'); // M05 baseline (OD-M5-13) // M06 baseline (OD-M6-12) // M07 baseline (DV-5)
+    expect(store.meta('fixture_version')).toBe('fixture-v11'); // M05 baseline (OD-M5-13) // M06 baseline (OD-M6-12) // M07 baseline (DV-5)
@@ -310 +310 @@ describe('reset over fixture-v4 (AC8, P-17)', () => {
-    expect(resetToFixture(store, { actor: 'operator' })).toEqual({ fixtureVersion: 'fixture-v10', resetEpoch: 1 }); // M05 baseline (OD-M5-13) // M06 baseline (OD-M6-12) // M07 baseline (DV-5)
+    expect(resetToFixture(store, { actor: 'operator' })).toEqual({ fixtureVersion: 'fixture-v11', resetEpoch: 1 }); // M05 baseline (OD-M5-13) // M06 baseline (OD-M6-12) // M07 baseline (DV-5)
### tests/integration/store.test.ts
@@ -27 +27 @@ describe('store', () => {
-    expect(store.meta('fixture_version')).toBe('fixture-v10'); // M04 baseline (OD-M4-2/OD-M4-13) // M05 baseline (OD-M5-13) // M06 baseline (OD-M6-12) // M07 baseline (DV-5)
+    expect(store.meta('fixture_version')).toBe('fixture-v11'); // M04 baseline (OD-M4-2/OD-M4-13) // M05 baseline (OD-M5-13) // M06 baseline (OD-M6-12) // M07 baseline (DV-5)
### tests/unit/domain.test.ts
@@ -6 +6 @@ import { checksum } from '../../src/domain/checksum.ts';
-import { FIXTURE_TABLES, FIXTURE_VERSION, fixtureV1, fixtureV6, fixtureV9, fixtureV10 } from '../../src/domain/fixture.ts';
+import { FIXTURE_TABLES, FIXTURE_VERSION, fixtureV1, fixtureV6, fixtureV9, fixtureV10, fixtureV11 } from '../../src/domain/fixture.ts';
@@ -30 +30 @@ describe('fixture v1 personas (D5)', () => {
-    expect(FIXTURE_VERSION).toBe('fixture-v10'); // OD-14; // M04 baseline (OD-M4-2/OD-M4-13) // M05 baseline (OD-M5-13) // M06 baseline (OD-M6-12) // M07 baseline (DV-5)
+    expect(FIXTURE_VERSION).toBe('fixture-v11'); // OD-14; // M04 baseline (OD-M4-2/OD-M4-13) // M05 baseline (OD-M5-13) // M06 baseline (OD-M6-12) // M07 baseline (DV-5)
@@ -32 +32 @@ describe('fixture v1 personas (D5)', () => {
-    expect(Object.keys(fixtureV10()).sort()).toEqual([...FIXTURE_TABLES].sort()); // M04 baseline (OD-M4-2/OD-M4-13) // M05 baseline (OD-M5-13) // M06 baseline (OD-M6-12) // M07 baseline (DV-5)
+    expect(Object.keys(fixtureV11()).sort()).toEqual([...FIXTURE_TABLES].sort()); // M04 baseline (OD-M4-2/OD-M4-13) // M05 baseline (OD-M5-13) // M06 baseline (OD-M6-12) // M07 baseline (DV-5)
### tests/unit/m04-client.test.ts
@@ -83,2 +83,2 @@ describe('privacy of the discovery views (source checks)', () => {
-    expect(dictionaries['zh-CN']['notice.reset']).toContain('fixture-v10'); // M07 baseline (DV-5, B1-D1)
-    expect(dictionaries.en['notice.reset']).toContain('fixture-v10'); // M07 baseline (DV-5, B1-D1)
+    expect(dictionaries['zh-CN']['notice.reset']).toContain('fixture-v11'); // M07 baseline (DV-5, B1-D1)
+    expect(dictionaries.en['notice.reset']).toContain('fixture-v11'); // M07 baseline (DV-5, B1-D1)
### tests/unit/m09-domain.test.ts
@@ -25 +25 @@ describe('fixture-v9 constants', () => {
-    expect(FIXTURE_VERSION).toBe('fixture-v10');
+    expect(FIXTURE_VERSION).toBe('fixture-v11');
@@ -27 +27 @@ describe('fixture-v9 constants', () => {
-    expect(FIXTURE_TABLES).toHaveLength(63);
+    expect(FIXTURE_TABLES).toHaveLength(73);
```
