# Rewards Batch RW-B1 — T0 (REWARDS-RW-B1-T0) — FINAL

**Status:** **FINAL — T0 dispositions accepted (ACC-RW-B1-T0, 2026-12-06, Beijing time); documentation checkpoint AUTH-RW-B1-T0-CHECKPOINT.** History:
- the T0 proposal, after the conditional acceptance of REWARDS-T0-REV1;
- RW-B1-T0-COND, the conditional acceptance with ten clarifications;
- ACC-RW-B1-T0, the final dispositions recorded in §0.1.
- ACC-RW-B1-T0 final design acceptance (with AUTH-WINDOWS-CI-STABILIZATION-1): the design at `7d34e97` is accepted, subject to the RW-B1 verification requirements. The C5 historical check-in evidence is approved, and the activation watermark is approved in principle and not yet verified (§3.2). The `7d34e97` checkpoint itself stays CI-failed (§12); no failure is waived. No further general rewards planning is required.

- **Planning plus explicitly isolated, disposable experiments only.**
  - No tracked application code, test, schema, fixture or payment path is changed by this document.
  - Two disposable runs, each in a detached git worktree outside the repository working tree, discarded and not committed:
    - the 10-table dry run (§2);
    - the 8-table verification (§2.5).
- **Not begun:** RW-B1 implementation, visual integration, deployment.
- **Stop at the authorization gate:** AUTH-RW-B1 is a separate owner decision (OD-RW-14). This checkpoint authorizes documentation only.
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
| OD-R12 | Coupons and digital cosmetics only | Cosmetic prices approved under Q7 (§5.2) |
| OD-RW-6 | V1 with all six social visibility constraints | §6 |
| OD-RW-8 | Referral codes confirmed; S1-a only if EXT-002 is safe within the schedule, otherwise labelled S1-b | **S1-b decided** (Q2, §5.4) |
| OD-RW-9 | Rewards category enabled with genuine read state | §6 |
| OD-RW-10 | EXT-003 immediately after core rewards; EXT-002 separate; EXT-005 deferred | Batch RW-B3 (§8) |
| OD-RW-11 | I-21 confirmed | §7 item 6 |
| OD-RW-12 | Propose a separate classroom-only review CR; CR-012 binding | **CR-013 approved** (§0.2) |
| OD-RW-13 | Full owner Windows verification including migration | §8 |
| OD-RW-15 | No retroactive awards | §3.1 (`rw_policy`), §4.3 |
| OD-RW-17 | Entitlements with neutral placeholders; art waits | §5.2 |
| OD-RW-18 | Random opaque codes | §3.1 (`rw_referral_codes`) |
| OD-RW-19 | No automatic reversal of granted community points; content already ineligible or removed before the grant never earns; fraud limitation recorded | §4.3, L-RW-1 |
| OD-RW-20 | Scope-cut policy protects visual integration and the presentation dataset | §8 |
| OD-RW-24 | Exact accepted-test adaptation approval at this T0 | §2.4 |

### 0.1 Final decisions (RW-B1-T0-COND and ACC-RW-B1-T0)

| ID | Final decision | Where |
|---|---|---|
| Q1 / C9 | **Exactly 8 tables**; no attribution or simulated-cash tables. **71 managed fixture tables, 75 database tables** | §3.1, §2.5 |
| Q2 | **S1-b.** Real opaque, owner-controlled referral codes are functional; the two-stage journey is presentation-only; no fabricated backend grants, balances or referral verification. S1-a and EXT-002 are future work | §5.4 |
| Q3 | Objective criteria approved, with the corrections C2, C4 and C5 | §4 |
| Q4 | Weekly participation included if straightforward; **first to defer** | §4.1, §8 |
| Q5 / C6 | Reconciliation approved through **explicit, generation-bound `POST /api/rewards/sync`**; GET endpoints are pure reads; OPS reconcile-all behind the operator-generation guard | §4.3, §6 |
| Q6 / C1 | Additive `level_badge` in authorized M09 social author projections only. **V1 = visible by default, immediate hide**, all six constraints | §6 |
| Q7 | Catalogue: coupons ¥5/10/20/50 at 250/500/1000/2500 points; flower 200, scarf 300, cap 400, shell 600; Lv5 medal and Lv7 hat as automatic level exclusives. Art and visual equipment deferred | §5 |
| Q8 | **Data-derived effective time** (§3.2), with an activation watermark so that **no valid post-activation event is excluded** by timestamp equality or clock mismatch; explicit tests at and before the seed watermark | §3.2, §7.1 |
| Q9 | Idempotency approved | §6, §7 |
| Q10 | **CR-013 approved** (classroom-only boundary below) | §0.2 |
| Q11 | Only the Appendix A lines (**count 71**), the support helpers and the four reset strings. No weakened assertion, removed test, timeout change or unrelated change | §2.4 |
| Q12 | F2 predicate additions approved, narrowly scoped (exactly four predicates) | §2.3 |
| Q13 | M10 runbook W1/W10 correction with a dated note **approved and applied** in this checkpoint; the owner's evidence is unchanged | §10 |
| Q14 | Allowlist accepted as corrected (§11), subject to a final separate **AUTH-RW-B1** | §11 |
| C2 | First-post bonus depends only on an earlier **first-post grant**, not on any community award | §4.1 |
| C3 | Coupon validity projected per coupon (expired = never available or suggested); points inactivity expiry deferred | §5.1, L-RW-2 |
| C4 | **L-RW-7 accepted** for the classroom prototype | §4.3, §13 |
| C5 | **Visit-start eligibility proof**: a guarded check-in establishes both participants' eligibility; a later eligible payout settlement then rewards both, under all three payout bases. **L-RW-6** | §4.2, §13 |
| C7 | Atomic single-debit / single-item issuance with cross-table protection | §3.1, §6 |
| C8 | Monotonic journal-sequence read cursor; it advances only through entries the viewer acknowledged | §3.1, §6 |
| C10 | Outside RW-B1: coupon checkout, payment paths, functional referral registration, the points inactivity sweep, advanced fraud recovery, all official art | §8 |
| CI | All three Windows failures recorded (§12). The authorized rerun is **closed as FAILED**; no further reruns of those runs | §12 |

**Still pending:** OD-R05, OD-R10, the OD-R12 prices of the campaign (cosmetic prices are now approved under Q7) and the P1 review. None blocks RW-B1 under S1-b.

### 0.2 CR-013 (approved, Q10)

- **Scope:** the isolated, fictional **classroom rewards prototype** (RW-B1…RW-B3 and their acceptance) only.
- **Optional:** independent human security and privacy review is optional for classroom acceptance.
- **Mandatory, unchanged:** every automated, AI-review, adversarial, migration, regression, CI, owner-Windows and acceptance gate.
- **Before real public operation:** a qualified independent human review is **mandatory** before real public operation, real users, real payments or genuine sensitive data.
- **Not extended:** CR-013 does not extend to multi-device deployment, public operation or later work.
- **CR-012 is unchanged** and stays open.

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
| Policy row | `rw_policy` = one row, `effective_at` = **the migration time** (no retroactive awards). *Superseded by §3.2: data-derived time plus an activation watermark* |
| Earlier data | Preserved: 小周's restriction and its enforcement action, and the changed 小陈 verification. Every earlier table was checksum-compared inside the upgrade |
| Guards | Spending below zero refused; delete outside the reset lock refused; a recipient profile as a reward account refused; journal update refused (append-only); a duplicate effect key refused (UNIQUE) |
| Reset | Reset epoch 1; rewards rows cleared; the policy row restored to the fixture value; M11 checksum and coherence verified; reopen = fixture-v11 |

**Accepted suite results:** see §2.4.

### 2.3 Findings the dry run exposed (now part of the design)

- **F1 — trigger-name collision.**
  - The first skeleton named two rewards triggers `rs_insert_guard` and `rp_update_guard`. Triggers with those names **already exist** on earlier tables.
  - `CREATE TRIGGER IF NOT EXISTS` silently skipped them, and the closed-world check then refused the upgrade (`missing rs_insert_guard; missing rp_update_guard`). The database stayed unchanged, as designed.
  - **Rule:** every rewards object is prefixed `rw_` (tables) or `rwg_` / `rw_` (triggers), and a new unit test asserts that no rewards object name exists before v11.
- **F2 — earlier closed-world checks must skip rewards objects.**
  - The rewards delete guards mention `maintenance_lock`, so the unchanged v7 closed-world check reported them as unexpected v7 triggers.
  - Exactly as M10 did for its tables (`M10_OWNED`), the `v7Relevant`, `v8Relevant`, `v9Relevant` and `v10Relevant` predicates in `src/store/upgrade.ts` must exclude the rewards-owned tables. These are one-line additive predicate edits inside accepted migration code, **approved under Q12** (exactly four predicates; §11). The v7–v10 checks keep their meaning for every non-rewards object.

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
| (b) managed-table count | 3 | `toHaveLength(63)` → **`71`** (`store-v3:31`, `store-v4:61`, `m09-domain:27`). The 10-table dry run used 73; the authorized value for the final 8 tables is 71, verified in §2.5 | Exact count kept |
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

### 2.5 Final 8-table verification (disposable, RW-B1-T0-COND item 9)

- **Method:**
  - a new detached worktree of `25c1317` under the session scratchpad, outside the repository; `npm ci`; Node.js 24.22.3;
  - a skeleton of the exact 8 tables of §3.1, including journal `seq`, the read cursor, the single-debit links and the coherence rules;
  - `fixtureV11()`, the verified `upgradeFixtureV10ToV11`, `v11SchemaProblems`, the open chain, the fresh seed and the reset V11 set;
  - the F2 exclusions in exactly the four predicates.
- **Accepted tests:** Appendix A applied verbatim with the count **71** (104 lines in 23 files), plus the 10 support-helper lines and `tests/support/m11-fixture-v10.ts`, plus the four i18n reset strings.
- **Discarded** after the run. Nothing tracked changed.

| Check | Result |
|---|---|
| Typecheck (`tsc --noEmit`) | **pass** |
| Vitest | **2512/2512** |
| Playwright | **not run** in the disposable experiment. RW-B1 must run the full Playwright suite |
| Structure | 8 rewards tables; 24 named rewards indexes and triggers; 71 managed fixture tables; 75 database tables |
| Probes | **39/39 pass**: <ul><li>fresh fixture-v11 and closed world;</li><li>journal guards (sequence, recipient-only persona, duplicate effect key, second first-post grant, update, delete);</li><li>C7: one debit authorizes exactly one item, including the cross-table case; a second debit for the same target; a face-value mismatch; overdraw; rollback leaves no debit; a committed orphan debit is flagged and open is refused;</li><li>concurrency: two connections, balance for one, so exactly one purchase and one coupon;</li><li>C8 cursor: a late older entry with an equal timestamp stays unread; no backwards move; no passing the journal;</li><li>settings revision, the referral-code alphabet and uniqueness, and the equip guards;</li><li>reset;</li><li>v10 → v11 upgrade: injected fault, **byte-identical rollback**, verified backup, effective time = demo-clock now</li></ul> |

The activation watermark of §3.2 (added after this run, in response to the host-clock requirement) is a policy-row column and an eligibility predicate. It was **not** part of the disposable skeleton; RW-B1 must prove it with the §7.1 tests.

## 3. Minimal schema and the fixture-v11 migration plan

### 3.1 Tables (final, 8; RW-B1-Q1 and C9)

Exactly 8 tables, verified in §2.5: **71 managed fixture tables, 75 database tables.** There are no attribution, simulated-cash, rejection or pending tables.

| Table | Columns | Constraints and guards |
|---|---|---|
| `rw_policy` | `version` PK (≥ 1); `effective_at`; `post_rowid_mark`, `comment_rowid_mark`, `settlement_rowid_mark` (§3.2); `created_at` | Immutable (update refused); deleted only under the reset lock |
| `rw_journal` | **`seq` INTEGER PK**; `id` UNIQUE (`rj-` + 16 hex); `account_id` → personas; `entry_type` (earn, spend); `source_kind` (first_post, post, comment, week, first_settled, settled, milestone, shop_coupon, shop_cosmetic); `source_ref`; `effect_key` UNIQUE; `points`; `growth`; `policy_version` → rw_policy; `source_at`; `created_at` | <ul><li>**Rows:** earn means points = growth > 0 and a non-shop kind; spend means points < 0, growth = 0 and a shop kind.</li><li>**Insert trigger:** a login account only (never a recipient profile); `seq` = max + 1 (contiguous); an existing policy version; a spend may not make the balance negative.</li><li>**Partial UNIQUE indexes:**<ul><li>one `first_post` per account;</li><li>one `first_settled` per account;</li><li>**one spend per target** (`source_ref`, spend only).</li></ul></li><li>Append-only; deleted only under the reset lock.</li></ul> |
| `rw_coupons` | `id` (`rc-`); `owner_account_id`; `source` = `points`; `face_fen` ∈ {500, 1000, 2000, 5000}; `min_spend_fen` ≥ `face_fen`; **`journal_seq` UNIQUE** → rw_journal; `issued_at`; `expires_at` > `issued_at` | The insert trigger requires **its own** debit: spend, `shop_coupon`, `source_ref` = `NEW.id`, same owner, points = −`face_fen`/2. Append-only; reset-only delete |
| `rw_entitlements` | `id` (`re-`); `owner_account_id`; `item_id` ∈ {flower, scarf, cap, shell}; **`journal_seq` UNIQUE**; `acquired_at`; UNIQUE(owner, item) | The insert trigger requires its own debit: `shop_cosmetic`, `source_ref` = `NEW.id`, same owner, points = −price (200/300/400/600). Append-only; reset-only delete |
| `rw_equipped` | PK(`account_id`, `slot`); `slot` ∈ {head, neck, hand, shell}; `item_id`, including `lv5_medal` and `lv7_hat`; `updated_at` | The slot must match the item. Insert and update require an owned entitlement or the reached level (growth ≥ 7500 for Lv5, ≥ 30000 for Lv7). Unequip = delete |
| `rw_settings` | `account_id` PK; `badge_visible` (0/1); `goal_item_id` (nullable); `revision`; `updated_at` | Revision +1 per change. **No row means the badge is visible (V1 default)**. Reset-only delete |
| `rw_reads` | `account_id` PK; **`read_through_seq`**; `updated_at` | Forward-only; never past the journal's max `seq`. Reset-only delete |
| `rw_referral_codes` | `account_id` PK; `code` UNIQUE (10 characters from `23456789ABCDEFGHJKMNPQRSTUVWXYZ`); `created_at` | Login account only; immutable; reset-only delete |

- **Coherence (on open, migration and reset):**
  - `policy_missing`;
  - `negative_points`;
  - `sequence_gap` (max `seq` ≠ count);
  - `spend_without_issue` (a committed debit with no coupon or entitlement);
  - `issue_debit_mismatch`;
  - `read_past_journal`;
  - plus, in RW-B1, `policy_mark_mismatch` on fresh install and reset (the stored marks equal the seeded maxima).
- **Not tables:** the earning policy, caps, catalogue and levels are code constants (`src/domain/rewards.ts`), versioned by `rw_policy.version`. Balances and growth are derived from the journal and never stored.
- **Naming (F1):** every object uses the `rw_` / `rwg_` prefix. A unit test asserts that no such name exists before v11.

### 3.2 Activation, effective time and migration (Q8, corrected)

**Time domain (verified).** Every source is stamped by the same authoritative demo clock. Nothing uses an independent wall-clock constant.
- Posts and comments use `services.now()` = `readDemoNow`: wall time plus the forward-only offset, never below the persisted high-water.
- Settlements use `effectiveTimeInTx`, which is at least that.

**Effective time (data-derived).**
- **Fresh install and reset:** `effective_at` = the latest seeded source timestamp = **`2026-11-20T17:00:00.000Z`** (a seeded comment; seeded posts end at 09:00Z; the fixture has no settlements).
- **Upgrade:** `effective_at` = max(the latest pre-existing source timestamp, the demo-clock now at migration).
- The superseded 2026-11-30 constant could have excluded valid actions on a host clock between 11-20 and 11-30.

**Activation watermark (the eligibility rule; owner requirement "no valid new event silently ineligible").**
- **Rule:** a source is **post-activation iff its SQLite `rowid` > the policy mark** for its table.
- **Marks** (`post_rowid_mark`, `comment_rowid_mark`, `settlement_rowid_mark`) are the maximum rowids of `community_posts`, `post_comments` and `visit_settlements` at activation:
  - fresh install and reset: the seeded maxima (deterministic: 9, 5, 0);
  - upgrade: the live maxima at migration.
- **Why it is sound** (verified against the code):
  - the three tables are ordinary rowid tables (no `WITHOUT ROWID`);
  - their rows are deleted only under the reset lock (`cp_delete_guard`, `pc_delete_guard`, `vst_delete_guard`);
  - the application never runs an in-place `VACUUM` (only `VACUUM INTO` for backups);
  - so every row inserted after activation gets a larger rowid.
- **Timestamps** (`source_at`) decide **only** the Beijing cap and week windows and the display. They never decide whether a source is pre- or post-activation.
- **Consequence:** an event created with a host clock at or before the seed watermark, or with a timestamp equal to `effective_at`, is still eligible. Tests in §7.1.

**ACC-RW-B1-T0 final design acceptance (2026-12-06): approved in principle, NOT YET VERIFIED.**
- The row-order activation watermark is approved in principle, within the 8 tables. The final watermark design was **not** exercised in the disposable skeleton (§2.5), and is not described as verified.
- **Mandatory in RW-B1:** verify watermark correctness under every supported procedure:
  - database backup, including `VACUUM INTO` (`src/store/upgrade.ts`);
  - restoration from such a backup;
  - every migration path into fixture-v11;
  - reopen;
  - reset.
- **Why this is a real risk (code observation, not a test result):**
  - `community_posts`, `post_comments` and `visit_settlements` all have TEXT primary keys, so their rowids are implicit.
  - SQLite documents that `VACUUM` may change the rowids of tables without an explicit `INTEGER PRIMARY KEY`.
  - The prohibition on in-place `VACUUM` alone therefore does **not** establish backup or restore safety.
- **If a supported operation invalidates the watermark semantics:** stop, and propose the smallest robust correction for an owner decision. Accepted source-table schemas are never altered silently.

**Migration (v10 → v11).**
- **Pattern:** the accepted pattern, unchanged:
  - verified backup and fingerprint;
  - `BEGIN IMMEDIATE`;
  - create the 8 tables, then an early closed-world check;
  - insert the single policy row (effective time and marks);
  - verify the schema, foreign keys, row checksums of every earlier table and coherence (M07–M11);
  - meta, backup keys and audit (`rewards_effective_at`).
- **Fault-injection hooks:** `beforeLock`, `afterCreateTables`, `afterSeedNewTables`.
- **Earlier predicates (F2):** exactly `v7Relevant`, `v8Relevant`, `v9Relevant` and `v10Relevant` exclude the rewards-owned tables.
- **Reset:** a V11 set with checksum and coherence. Reset clears every rewards row and restores the policy row.
- **Proven in §2.5:**
  - byte-identical rollback;
  - preserved earlier rows;
  - guards;
  - reset;
  - backup;
  - effective time = demo-clock now on upgrade.

---

## 4. Objective earning criteria and deterministic reconciliation

**Pre/post-activation** is always decided by the rowid watermark (§3.2), never by a timestamp.

### 4.1 Community sources (REWARD-010; OD-R04 objective criteria)

| Source | Points | Eligible when (all objective) | Limit |
|---|---:|---|---|
| First post | 30 (replaces the ordinary 10; OD-R02) | As an ordinary post, and the account has **no earlier `first_post` grant** (C2). Earlier comment awards, or any other community award, do not matter. Enforced by the partial UNIQUE index | Once per account; counts toward the daily 2 |
| Ordinary post | 10 | `status = visible`; screening outcome `pass`; post-activation; ≥ 10 non-whitespace characters **or** ≥ 1 media item; its text not identical (after whitespace normalization) to a post of the same author that already earned | 2 per Beijing day of `published_at` |
| Meaningful comment | 3 | `status = visible`; not on the author's own post; ≥ 6 non-whitespace characters; post-activation; only the first eligible comment per (author, post) | 5 per Beijing day of `created_at` |
| Weekly participation (Q4; first to defer) | 20 | At least one first-post, post or comment **grant** whose `source_at` falls in the Beijing week | Once per week |

- **Weekly:**
  - the week is Monday 00:00 to next Monday 00:00, Beijing time (+08:00); the effect key is `week:<acct>:<Monday date>`;
  - `source_at` = the earliest qualifying grant's `source_at`;
  - it is granted at the reconciliation that first sees a qualifying grant, even later, for that grant's own week;
  - it is outside the daily caps.
- **Deferred (OD-R04):** engagement, quality, exceptional and event bonuses.
- **Reviews, consent, complaints and private disclosures never earn** (REWARD-010, I-21).

### 4.2 Economic sources (OD-R11; C5 = visit-start eligibility proof)

| Source | Points | Each participant earns independently |
|---|---:|---|
| First settled booking | 50 (replaces 20) | `first_settled:<acct>` (one per account) |
| Ordinary settled booking | 20 | `settled:<booking>:requester`, `settled:<booking>:companion` |
| Milestones 5 / 10 / 25 / 50 | 50 / 100 / 250 / 500 (additive) | `milestone:<acct>:<n>`, when the account's count of eligible settlements reaches n |

**A booking is eligible only if all of these hold.** Otherwise it is excluded, the reason is recorded in the OPS reconciliation summary, and **no evidence is ever invented**.
1. **Final payout settlement.**
   - `visit_settlements.outcome = 'payout'`, with basis `requester_confirmed`, `auto_window` or `moderator_payout`. **All three bases follow the same rule.**
   - The settlement row is post-activation (rowid > `settlement_rowid_mark`).
2. **Positive customer-funded consideration:** a `mock_payouts` row for the booking with `amount_fen > 0`.
3. **Visit-start eligibility proof (accepted M07 check-in evidence).**
   - **Visit row:** `visits.checked_in_at IS NOT NULL`. This is write-once (`vs_update_guard`) and can be set only on the `arrival_confirmed → in_progress` transition.
   - **Audit event:** an append-only audit event `visit_checked_in` with `detail.booking_id` = the booking and `actor` = `bookings.companion_account_id`.
   - **What it proves:** that event is written only by `checkInVisit` after its guards passed (`src/store/visits.ts` ~385–408):
     - REL;
     - `companionCapable` for `bookings.companion_account_id`;
     - `requesterCapable` for `bookings.requester_account_id`;
     - the time gate.
     - The capabilities are computed from those exact accounts in `loadVisitCtx`.
     - This establishes **both participants' eligibility at visit start**.
   - **Why both:** the SQL trigger alone does not check capabilities, so the visit row is required together with the audit event.
4. **Participants:** the requester = `bookings.requester_account_id` and the companion = `bookings.companion_account_id`, each a login account. A recipient profile without an account never earns.

**Never inputs:**
- check-in alone;
- a release, cancellation, void or unsettled visit;
- **current** verification or restriction status (a later verification change does not add or remove an award);
- enforcement, signal or appeal events, as either reward or penalty (I-21).

A legitimate dispute ending in `moderator_payout` earns under the same rule.

### 4.3 Reconciliation (C4, C6; L-RW-7)

- **Where:** `POST /api/rewards/sync` for the acting account (§6), and the OPS reconcile-all. **GET endpoints never write.** Each run is one `BEGIN IMMEDIATE` transaction that writes only new grants.
- **Effect keys:** `first_post` / `post:<id>`, `comment:<id>`, `week:<acct>:<monday>`, `first_settled:<acct>`, `settled:<booking>:<role>`, `milestone:<acct>:<n>`, `shop:<acct>:<client_id>`. UNIQUE keys make every grant idempotent.
- **Stable order:** within one reconciliation, the account's **currently eligible** candidates are sorted by (`source_at`, kind rank, id).
- **Caps:**
  - counted from existing grants per (account, kind, Beijing day of `source_at`);
  - grants are immutable, so the counts only grow, and **previously granted points are never displaced**.
- **No rejection records:**
  - The architecture stores no rejected candidates, so **permanent rejection records are not claimed**.
  - A candidate refused because its day is full is simply re-evaluated at each later reconciliation, and refused again because that day stays full.
  - A candidate ineligible for a non-cap reason (for example, held) can earn later if it becomes eligible.
- **Late-visible content** competes for the **remaining** capacity of its **original** source window.
  - Outcomes therefore depend on when sources become eligible and are reconciled. They are deterministic given that sequence, but they are **not** a pure function of the final source state.
  - **L-RW-7**, accepted for the classroom prototype; revisit fairness before real operation.
- **No retroactive change:** caps and values are constants of the policy version. A new version applies only to later sources, and existing grants are never re-evaluated.
- **No reversal (OD-RW-19):** content removed or ineligible **before** its grant never earns. A grant already made is not reversed (L-RW-1).
- **No pending state** in RW-B1 (OD-RW-21).
- **Reset** wipes all rewards and restores the policy row.

---

## 5. Classroom catalogue and campaign

### 5.1 Points coupons (OD-R08 approved)

| Coupon | Points | Minimum spend | Validity |
|---|---:|---|---|
| ¥5 | 250 | ¥5 | 90 days |
| ¥10 | 500 | ¥10 | 90 days |
| ¥20 | 1000 | ¥20 | 90 days |
| ¥50 | 2500 | ¥50 | 90 days |

- **Validity (C3):**
  - each coupon stores `expires_at` = `issued_at` + 90 days on the demo clock;
  - the projection marks it **expired** when demo-now ≥ `expires_at`;
  - an expired coupon is listed as expired, is **never** counted as available, and is **never suggested**.
  - There is no sweep and no row change (append-only).
- **Points inactivity expiry** (REWARD-007, 12 months) is a different rule. It stays **deferred** (L-RW-2): balances do not expire in RW-B1.
- **No checkout effect:** coupons are never applied at checkout in RW-B1 (OD-RW-7 P0). The wallet's "best coupon" is an informational quote with opt-out. **A gross ledger charge is never labelled a discounted payment.**
- **Welcome and referral coupons:** only with S1-a.

### 5.2 Placeholder cosmetics (prices approved under Q7)

| Item | Slot | Price |
|---|---|---:|
| `flower` 小花 | hand | 200 |
| `scarf` 围巾 | neck | 300 |
| `cap` 小帽 | head | 400 |
| `shell` 壳纹 | shell | 600 |
| `lv5_medal` (Lv5 exclusive, growth ≥ 7500) | neck | not purchasable |
| `lv7_hat` (Lv7 exclusive, growth ≥ 30000) | head | not purchasable |

- **Presentation:** neutral text or shape placeholders labelled "临时占位 / provisional". No AI mascot art; art waits for visual integration (OD-RW-17, AUTH-PUBLIC-ARTWORK).
- **Level exclusives** are automatic: derived from growth, never purchased and never an entitlement row.
- **Deferred:** official art and visual equipment wait for visual integration.

### 5.3 Campaign (OD-R05 remains pending; these values apply only with S1-a, which is future work)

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

### 5.4 Referral: S1-b (decided, Q2)

- **Functional:** each account has a real, random, opaque, owner-controlled code, created by the generation-bound sync (§6).
- **Presentation-only:** the two-stage referral journey appears only in the presentation dataset, labelled "演示 / demonstration". There are **no fabricated backend grants, balances or referral verification**.
- **Future work:** S1-a and EXT-002 (functional referral registration).

---

## 6. API and client surface (RW-B1 server; RW-B2 client)

- **Pure reads (no write of any kind, `total_changes` unchanged):**
  - `GET /api/rewards/me`: balance, growth, level, next threshold, goal, the coupon wallet (with its expired projection), owned items, equipped slots, own code (null until the first sync), and the recent journal with source labels.
  - The notification-centre rewards category, which lists the caller's journal entries with their `seq`.
- **`POST /api/rewards/sync` (C6):**
  - **Identity:** it goes through the accepted `liveIdentity`:
    - the `X-Expected-Generation` header and `expected_viewer` are mandatory (400 before any lookup);
    - the session, account, reset epoch and generation are re-resolved after the body read; a change gives 409 `viewer_changed` and nothing is written.
  - **Inside the `BEGIN IMMEDIATE` transaction,** it **revalidates again** that:
    - the session object is still the current one for its id;
    - `meta.reset_epoch` equals the epoch seen at the start of the request;
    - the fresh account is unchanged.
  - It then reconciles that account and lazily creates its referral code. There is no `await` between the check and the transaction.
- **`POST /api/rewards/shop`:**
  - **Body:** `{ client_id, item }`; the identity binding is the same as for sync.
  - **Single-debit issue (C7):** one transaction inserts the debit (`source_ref` = the new coupon or entitlement id), then that row. Any failure rolls back both, leaving **no debit and no partial item**.
  - **Idempotency (Q9):** a replay returns the earlier result; a different payload with the same `client_id` gives 409.
  - **Shortfall:** an insufficient balance gives 409 `insufficient_points` with no write.
- **`POST /api/rewards/equip`, `PUT /api/rewards/settings`:** the same identity binding. Settings changes carry `expected_revision`.
- **`POST /api/rewards/read` (C8):**
  - **Body:** `{ through_seq }`, the highest `seq` the viewer actually received in the list it displayed.
  - **Bound:** the server never moves the cursor past `through_seq`, nor past the caller's own highest entry, and never backwards. An entry created concurrently (a higher `seq`) **stays unread**.
  - **Unread** = the caller's entries with `seq` > `read_through_seq`. Because `seq` is assigned in serialized transactions, a late-reconciled older source, or one with an equal timestamp, gets a higher `seq` and is unread.
- **`POST /api/ops/rewards/reconcile`:** reconcile-all behind the accepted `operatorGeneration` guard (an operator session with no acting persona).
- **Badge (OD-RW-6 V1, C1):**
  - **Default:** **visible by default** in authorized M09 social author projections (no settings row, or `badge_visible = 1`); hidden immediately when the owner sets `badge_visible = 0`, effective on the next read with no caching.
  - **The six constraints:**
    - the level name only, never points or history;
    - no ranking;
    - not shown to a viewer the owner blocked, or blocked by;
    - authorized social projections only;
    - immediate hide;
    - never an input to discovery, booking, moderation or enforcement (I-21).
- **Field names:** no field name contains the substring `age` (the M09 privacy scan): for example `stage` and `page` are avoided.

## 7. Invariants (RW-I, binding for RW-B1)

1. **Idempotency:** every grant and purchase has a UNIQUE effect key; replays are no-ops.
2. **Concurrency:** sync, reconciliation and purchases run in `BEGIN IMMEDIATE`. The balance check is a trigger inside the same transaction, so two concurrent purchases cannot overdraw.
3. **Append-only:** the journal, coupons and entitlements are never updated, and are deleted only by reset under the maintenance lock.
4. **One debit, one item:** a debit authorizes exactly one coupon or entitlement, in one table. This is enforced by the spend-target index, `journal_seq` UNIQUE and the insert triggers. Coherence refuses an orphan debit.
5. **No retroactive awards and no silent exclusion:** activation is decided by the rowid watermark (§3.2). Nothing existing at activation earns, and every later source is eligible whatever its timestamp.
6. **Privacy:** rewards responses contain only the caller's own data. The badge exposes a level name under V1 only. No points, history, codes or coupons of others are ever exposed.
7. **I-21:** rewards are never an input to enforcement, matching, discovery or moderation. Enforcement, signal and appeal events are never reward or penalty inputs.
8. **No payment change:** no file in the payment, settlement or ledger path changes. The mock ledger stays gross.
9. **Reset:** reset restores the V11 set exactly, verified by checksum.
10. **Eligible parties:** only the booking's requester and companion login accounts earn from settlements, under §4.2. A recipient profile never holds rewards.
11. **GET writes nothing;** every rewards write is generation-bound.
12. **Labelled demonstration:** anything presentation-only is visibly labelled.

### 7.1 Tests required in RW-B1 (in addition to the §2.5 probes as permanent tests)

- **C5:**
  - for each of `requester_confirmed`, `auto_window` and `moderator_payout`: both participants earn independently;
  - the first-settled replacement and the milestones;
  - a later verification or restriction change of either party does not change the award;
  - a legitimate dispute resolved as `moderator_payout` earns;
  - no award for check-in alone, release, cancellation, void or an unsettled visit;
  - a booking without the check-in audit evidence is excluded, and its reason recorded;
  - an accountless recipient earns nothing;
  - no enforcement, signal or appeal event affects rewards.
- **C2:** a comment (+3), then the first post (+30, `first_post`), then a second post (+10); a second `first_post` is refused.
- **C3:** coupon expiry on the demo clock. Once expired, it is not available and not suggested; the points balance is unaffected.
- **C4:**
  - the daily caps at Beijing day boundaries;
  - stable ordering;
  - an earlier post approved late competes only for the remaining capacity of its own day, and no granted points are displaced;
  - weekly once per week, including late reconciliation for an earlier week.
- **C6:**
  - a persona switch, logout, reset or session replacement during the body read, and a reset epoch change detected inside the transaction: 409 and no row;
  - a missing or malformed header: 400;
  - every GET leaves `total_changes` unchanged;
  - OPS reconcile-all refused without the operator generation.
- **C7:**
  - two concurrent purchases with balance for one: exactly one succeeds;
  - fault injection after the debit and after the issue: no debit and no partial item;
  - cross-table reuse refused;
  - an orphan debit refuses open and reset.
- **C8:**
  - equal timestamps;
  - a late-reconciled older entry stays unread;
  - an entry created between the list and the acknowledgement stays unread;
  - the cursor never moves backwards or past `through_seq`.
- **Q8 (clock):**
  - with the host wall clock **before** and **exactly at** the seed watermark (`2026-11-20T17:00:00.000Z`) after a reset, a newly created post and comment are eligible (rowid > mark) and fall into their own `source_at` Beijing day;
  - a seeded row is never eligible;
  - after an upgrade, rows existing at migration never earn and new rows always do.
- **Watermark persistence (ACC-RW-B1-T0 final design acceptance; mandatory):** the pre/post-activation classification of every source row is identical before and after each supported procedure, including source rows created after activation, rows that follow a reset's deletions, and a gap left by deleted seed rows. The procedures are:
  - the `VACUUM INTO` backup, examined in the backup file itself;
  - restoration from that backup;
  - each migration path into fixture-v11;
  - close and reopen;
  - reset.

  A failure stops RW-B1 and leads to a proposed correction (§3.2). Accepted source-table schemas are not altered silently.
- **Migration:** v10 → v11 with live M01–M10 data, byte-identical rollback at each hook, backup, reset; F1 name uniqueness; F2 predicates.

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

## 9. Decisions (final)

RW-B1-Q1…Q14 and the clarifications C1…C10 are **decided**. The record is §0.1, and `docs/master/09_DECISION_LOG.md` (ACC-RW-B1-T0).
- **Still pending:** OD-R05, OD-R10 and the P1 review. None blocks RW-B1 under S1-b.

## 10. Historical M10 runbook correction (Q13, applied)

- **Finding:** `M10_IMPLEMENTATION_REPORT.md` §8.2. A fresh fixture-v9 (and fixture-v10) seeds no restricted account: every `account_status` row is `active`.
- **Applied in this checkpoint** to `docs/engineering/M10_WINDOWS_RUNBOOK.md`, with a dated note under §5.
- **The owner's recorded evidence WIN-M10-EVID is not changed.** The note does not imply that the corrected procedure was itself executed or independently observed.

| Place | Previous text | Corrected text |
|---|---|---|
| Fictional people | 小周 (restricted in the fixture) | 小周 (restricted by the operator in W1 step 1) |
| W1 step 1 | Note that 小周 is restricted (OPS console account status). | As the operator: OPS console → 模拟核验与风险限制 → under 小周, 施加模拟风险限制; confirm that 小周 shows as restricted. (This inherited OPS restriction is what W1 step 3 checks is converted.) |
| W10 step 3 | (no favorites, plans, reviews, restrictions other than 小周's, or appeals) | (no favorites, plans, reviews, restrictions — reset returns every account, including 小周, to active — or appeals) |

## 11. RW-B1 file allowlist (corrected; subject to AUTH-RW-B1)

- **Modify:**
  - **Fixture and store:**
    - `src/domain/fixture.ts` (v11 additions only);
    - `src/store/schema.ts` (V11 schema, coherence, insert and delete order only);
    - `src/store/db.ts` (V11 chain, seed, structure, coherence, dump);
    - `src/store/upgrade.ts` (v10 → v11 and **exactly the four F2 predicate exclusions**);
    - `src/store/reset.ts` (V11 set).
  - **Server:**
    - `src/server/app.ts` (mount only);
    - `src/server/routes/ops.ts` (the reconcile action only, using `src/server/operator-generation.ts` **unchanged**, by import);
    - `src/server/routes/messages.ts`: **unchanged**; `liveIdentity` is imported only.
  - **Notification centre:** `src/store/notification-center.ts` and `src/server/routes/notification-center.ts` (the rewards category, `seq` cursor and read acknowledgement only).
  - **Badge:** the M09 author-projection builder(s) in `src/store/community.ts` (the `level_badge` field only, Q6).
  - **Client:** `src/client/i18n.ts` (the four reset strings in RW-B1; the RW-B2 strings later).
- **New:**
  - `src/domain/rewards.ts`, `src/store/rewards.ts`, `src/server/routes/rewards.ts` (including `POST /api/rewards/sync` and `/read`);
  - new test files;
  - `tests/support/m11-fixture-v10.ts`.
- **Accepted tests:** only the 104 Appendix A lines in 23 files (count **71**), and the 5 support helpers (2 lines each).
- **Never:**
  - payment, settlement, ledger, booking, visit or enforcement files;
  - the `visits` and `audit_events` schema (read only);
  - workflows, dependencies and timeouts.

## 12. Windows CI record (all failures preserved)

| Run / job | Commit (documentation only) | Result |
|---|---|---|
| `47618932775` windows-unit | `b8edd1f` | **Failed**, 2511/2512. `m08-concurrency.test.ts:58` N51, "reciprocal requests between the same pair…": `expected 'thrown' to be 'incoming_request_pending'`. **Unresolved concurrency finding**: not fixed, not harmless, not diagnosed |
| `47620891166` windows-unit, attempt 1 (job `145991482319`) | `25c1317` | **Failed**, 2511/2512. `m08-migration.test.ts:232` "an incoherent fixture-v7 database is refused before any backup (OD-M7-26 unchanged)": timed out at its 20 000 ms budget (ran 24 426 ms) |
| `47620891166` windows-unit, **attempt 2** (job `145998500141`; the single rerun under AUTH-RW-T0-WINDOWS-RERUN) | `25c1317` | **Failed**, 2511/2512. `m07-notifications.test.ts` › "original-binding restriction…" › "after revocation the manager's notices for that booking disappear; a re-authorization (generation B) does not bring them back": **test timed out in 30000ms** (reported 37 002 ms) |
| `47625624188` windows-unit, attempt 1 (job `146006323493`; normal push CI of the ACC-RW-B1-T0 checkpoint) | `7d34e97` | **Failed**, 2511/2512. `m07-incidents.test.ts:167` "awaiting_review: an urgent safety_concern incident that blocks; disputed: likewise; closed: post-settlement and inert": **test timed out in 30000ms** (40 431 ms). Linux passed; Windows smoke skipped as expected |

- **Attempt 2's other results:** the attempt-1 test passed (3 428 ms), and so did N51.
- **Linux:** passed in both runs. It was not re-executed in attempt 2; the attempt-2 entry carries attempt 1's timestamps.
- **Windows smoke:** skipped (push).
- **Status:**
  - the authorized rerun is **closed as FAILED**, and no further reruns of these runs are authorized;
  - the four failures are distinct, and their cause is **unconfirmed**; no further reruns of any of the four failed workflows are authorized;
  - the controlled experiment AUTH-WINDOWS-CI-STABILIZATION-1 (`docs/engineering/WINDOWS_CI_STABILIZATION_1.md`) limits the Windows unit run to 2 workers. It is not a diagnosis, and N51 stays a distinct unresolved concurrency finding; they are recorded with the existing Windows class (L-M8-16, B1-L10, L-B2-2, FC-B2-1);
  - normal implementation CI, regression, Windows verification and acceptance requirements stay binding.

## 13. Limitations for RW-B1

- **L-RW-1:** no automatic reversal of granted community points; fraud recovery deferred (OD-RW-19, OD-R07).
- **L-RW-2:** no points inactivity expiry and no sweep (REWARD-007 deferred). Coupon validity is projected (C3).
- **L-RW-3:** no checkout redemption (OD-RW-2 C gated; OD-RW-7 P1 pending).
- **L-RW-4:** the referral journey is presentation-only under S1-b.
- **L-RW-5:** placeholder cosmetics until visual integration.
- **L-RW-6 (classroom):** settlement awards rest on eligibility proven **at visit start** (the guarded check-in). Continuous verification, or verification at settlement time, cannot be proven from the current historical model (`mock_verifications` holds the current state only). A booking without the check-in evidence is excluded, never inferred.
- **L-RW-7 (classroom):** award outcomes under the daily caps may depend on when sources become eligible and are reconciled. Late-visible content competes only for remaining capacity, and no rejection records exist. Revisit fairness before real operation.
- **L-RW-8:** the activation watermark relies on SQLite rowid order. The application never vacuums in place, and a manual in-place `VACUUM` of a fixture-v11 file by an operator is outside the supported procedure. That prohibition alone does **not** establish backup or restore safety. The three source tables have implicit rowids, and backups use `VACUUM INTO`. RW-B1 must verify the watermark under backup (`VACUUM INTO`), restoration, migration, reopen and reset (§3.2), and stop with a proposed correction if any supported procedure breaks it. **Not yet verified.**
- **Inherited:** all limitations stay binding:
  - FC-B2-1; L-M8-16; L-B2-2; B1-L10/B1-L11; L-M9-5; L-M8-17;
  - O-05/O-06; O-07; M01 AC8 PENDING; OD-M9-42;
  - D-M10-B2-2, L-M10-B3-3 and L-M10-B3-4 conditional; N131–N134 deferred;
  - CR-012 open; the 30 s Windows default; and the rest.

## 14. Stop and readiness

**STOPPED AT THE AUTHORIZATION GATE (AUTH-RW-B1).**
- **Done:**
  - every T0 decision is final;
  - the schema, rules, allowlist, test adaptations and required tests are specified;
  - the 8-table design is verified in a disposable run (typecheck, Vitest 2512/2512, 39/39 probes; Playwright not run).
- **Not done:** no RW-B1 implementation, visual integration or deployment. No tracked application code, test, schema, fixture or payment path changed.
- **Open for implementation (not decisions):**
  - the activation watermark (approved in principle, **not yet verified**; including backup with `VACUUM INTO`, restoration, migration, reopen and reset, §3.2) and the visit-start rule are to be proven by the §7.1 tests;
  - the full Playwright suite and Windows verification are required in RW-B1.
- REWARD-001…013 are preserved.
- **INDEPENDENT HUMAN REVIEW NOT PERFORMED — CR-012 OPEN; CR-013 MAKES IT OPTIONAL FOR THE CLASSROOM REWARDS PROTOTYPE ONLY; REQUIRED BEFORE REAL PUBLIC OPERATION.**
- **Next:** a separate AUTH-RW-B1.

---

## Appendix A — exact accepted-test line edits (`git diff -U0`, context lines omitted; the three counts are the authorized **71**, verified in §2.5)

Generated from the 10-table dry-run worktree after the full suite passed, with the three table-count lines set to the authorized `71`. Applied verbatim in the final 8-table verification (§2.5): 23 files, +104 / −104, Vitest 2512/2512.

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
+    expect(FIXTURE_TABLES).toHaveLength(71); // M04 baseline (OD-M4-2/OD-M4-13): 9 M03 tables + 2 M04 tables; // M05 baseline (OD-M5-13): + 3 M05 tables // M06 baseline (OD-M6-12): + 4 M06 tables // M07 baseline (DV-5)
@@ -33 +33 @@ describe('fixture-v3 seed', () => {
-    expect(store.meta('fixture_version')).toBe('fixture-v10'); // M04 baseline (OD-M4-2/OD-M4-13) // M05 baseline (OD-M5-13) // M06 baseline (OD-M6-12) // M07 baseline (DV-5)
+    expect(store.meta('fixture_version')).toBe('fixture-v11'); // M04 baseline (OD-M4-2/OD-M4-13) // M05 baseline (OD-M5-13) // M06 baseline (OD-M6-12) // M07 baseline (DV-5)
@@ -185 +185 @@ describe('reset over fixture-v3 (AC9, P-17)', () => {
-    expect(resetToFixture(store, { actor: 'operator' })).toEqual({ fixtureVersion: 'fixture-v10', resetEpoch: 1 }); // M04 baseline (OD-M4-2/OD-M4-13) // M05 baseline (OD-M5-13) // M06 baseline (OD-M6-12) // M07 baseline (DV-5)
+    expect(resetToFixture(store, { actor: 'operator' })).toEqual({ fixtureVersion: 'fixture-v11', resetEpoch: 1 }); // M04 baseline (OD-M4-2/OD-M4-13) // M05 baseline (OD-M5-13) // M06 baseline (OD-M6-12) // M07 baseline (DV-5)
### tests/integration/store-v4.test.ts
@@ -61 +61 @@ describe('fixture-v4 seed', () => {
-    expect(FIXTURE_TABLES).toHaveLength(63); // M05 baseline (OD-M5-13): + 3 M05 tables // M06 baseline (OD-M6-12): + 4 M06 tables // M07 baseline (DV-5)
+    expect(FIXTURE_TABLES).toHaveLength(71); // M05 baseline (OD-M5-13): + 3 M05 tables // M06 baseline (OD-M6-12): + 4 M06 tables // M07 baseline (DV-5)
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
+    expect(FIXTURE_TABLES).toHaveLength(71);
```
