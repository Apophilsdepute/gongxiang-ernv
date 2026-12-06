# Rewards foundations and demo enrichment — revised T0 report and consolidated decision register

**Status:** REWARDS-T0 **Revision 1** (REWARDS-T0-REV1, 2026-12-06, Beijing time), under AUTH-REWARDS-T0 and the owner's "REWARDS-T0 — REVISION REQUIRED" instruction.

- **Planning only. Documentation only.**
- No rewards implementation is authorized. Neither are application, schema, migration, fixture, test or payment changes, or visual integration.
- Every engineering choice, value mapping, schema sketch, batch and recommendation below is a **PROPOSAL**. It awaits the owner's decisions in the consolidated register (§19).
- **Superseded:**
  - the first T0's plan (architecture R-A, its rules and values, and the first-T0 wording of OD-RW-1…14), which was **not accepted**;
  - the first T0's statement that rewards had "no conceptual design" or approval. It was wrong; see §0.2.
- **Kept as baseline evidence:** the first T0's investigation, accepted by the owner (§1–§3, §5 and the dependency facts).

ROADMAP-SEQ-1 step 3 ("rewards foundations and demo enrichment") follows M10 (complete, MERGE-M10). It comes before comprehensive visual integration, controlled classroom deployment and the M11 freeze.

---

## 0. Source documents and correction

### 0.1 Sources (held outside the repository)

The owner supplied four original documents from the 2026-11-30 design work. They were read in full for this revision. As instructed, **they are not committed to this public repository**: this report cites them by identifier and version, summarizes the approved register and the values needed for planning, and does not copy the documents themselves.

| Document | Identifier / version | Status as stated in the document |
|---|---|---|
| Rewards design specification | **DESIGN-015A v0.7** (Loyalty & Rewards Edition) | Its register **REWARD-001…013** is the **approved conceptual register** (owner approval 2026-11-30). The v0.7 interactive mock-up is an owner-review visual reference with in-memory state; it is not an implementation and not authorization |
| Rewards engineering specification | **DESIGN-015B v0.8** (2026-11-30) | **Proposed** engineering design; "no implementation authorization"; its choices "require explicit approval" |
| Owner decision register | **OD-R01…OD-R15** | Proposed defaults, **NOT approved**; "Mark each decision APPROVED with date and owner instruction or retain PENDING" |
| Proposed acceptance tests | **RA-001…RA-060** | All "NOT RUN — proposed" |

### 0.2 Correction to the first T0

The first T0 (§4 of the previous version of this file) said that rewards had no approved conceptual design. The statement is **corrected**:

- The **core PR baseline** (PR-001…049) still contains no rewards requirement. That part was correct.
- **Rewards do, however, have an approved conceptual register**: REWARD-001…013, approved 2026-11-30 through DESIGN-015A v0.7 and handed over as DESIGN-015B v0.8. The repository did not record it because the documents were never committed.
- The first T0's illustrative rules contradicted the approved register and are **withdrawn**: 10 points per visit; three levels at 0/30/100; no referral, coupon or community earning.
- The first-T0 recommendation "coupons and user codes designed, not built" ignored REWARD-001 and REWARD-011 and is withdrawn. This revision treats both as approved concepts, and the remaining question is **how much of them the classroom build implements, and how**.

## 1. ACC-PUBLIC-VERIFICATION (recorded)

The owner accepted the post-publication verification:

| Item | Value |
|---|---|
| Repository visibility | public (rechecked by the implementing agent via the GitHub API: `visibility: public`) |
| Verified commit | `f3c80e0deda21db22b3345293f39fdad4456bc0b` (= `main`) |
| Manual CI run | `47561029886`, attempt 1, `workflow_dispatch` on `f3c80e0`; jobs `linux`, `windows-unit`, `windows-e2e-smoke` all success (rechecked via the API) |
| Linux Vitest / Playwright | 2512/2512 / 476/476 |
| Windows unit / E2E smoke | 2512/2512 / 42/42 |
| Failures, reruns, implementation changes | none |

- The accepted M10 implementation is intact: `git diff --name-only 28e3fc1 f3c80e0` lists only `.md` files.
- The public-release notices are accessible: `NOTICE.md`, `THIRD_PARTY_NOTICES.md` and the README pointer.
- The one-time pre-publication CI exception (AUTH-PUBLIC-PREPARATION) is **formally closed**. The normal CI procedure applies again: every pushed commit runs push CI, and a commit is not pushed while a preceding mandatory run is active.
- **Preserved:**
  - the historical screenshot-artifact inspection limitation (85 `e2e-screens` artifacts not inspected);
  - the runbook W1 wording finding (M10 report §8.2), still awaiting owner disposition;
  - OD-M10-27, OD-M10-32, OD-M9-42, CR-012 and FC-B2-1;
  - every other inherited limitation, deviation and outstanding decision.
- Public repository visibility does **not** authorize public application deployment or real-world operation.

## 2. Baseline verification

- Branch `claude/lucid-ramanujan-fy4zfd` = `origin/main` = `f3c80e0`. The working tree was clean at T0.
- Fixture-v10: 63 managed fixture tables (13 M10 tables), 67 database tables. Baseline suites: Vitest 2512, Playwright 476, Windows smoke 42.
- Notification centre: four categories, `social`, `services`, `messaging` and `rewards` (OD-M9-30). The rewards category is **contract only**: `rewards_unread: 0`.
- **The fixture seeds no bookings, visits or settlements** (`M10_PLAN.md` §E.2, OD-M10-22). Every completed visit is created through the API with the OPS demo clock.

## 3. Existing rewards-related implementation (inventory)

| Location | What exists | Behaviour |
|---|---|---|
| `src/domain/notification-center.ts:4,23-24` | `NOTIFICATION_CATEGORIES` includes `rewards`; `RESERVED_REWARD_KINDS = ['points','level','referral','coupon','expiry']` | Contract only; no producer |
| `src/store/notification-center.ts:175` | `centerSummary(...)` returns `rewards_unread: 0` | Constant |
| `src/client/notification-center.ts:29` | `CenterSummary.rewards_unread` type | Read only |
| `src/client/screens/NotificationCenter.tsx:17,112-125` | 奖励 chip rendered **disabled**; "即将推出" text | No data |
| `src/client/i18n.ts:1097-1098, 2539-2540` | `m9.n.cat.rewards`, `m9.n.rewardsSoon` (zh/en) | Copy only |
| `src/store/enforcement.ts:17` | Comment: nothing in enforcement is a reward or penalty input (I-21) | Invariant |
| M10 `account_notices.dedup_key` (UNIQUE) | Stable event keys (`review_released:<booking>:<side>`, `plan_instance_booked:<instance>`, …) | For future idempotent consumption (OD-M10-27) |

There is **no** points, level, coupon, referral, user-code or redemption table, route, store function or screen. No mock-ledger entry kind relates to rewards (`LEDGER_KINDS = ['charge','release']`).

**Accepted tests that touch the reserved contract:**

- `tests/e2e/m09.spec.ts:246`: expects `center-cat-rewards` to be **disabled** (zh/en × 2 projects).
- `tests/integration/m09-notifications.test.ts:26`: summary `toEqual` including `rewards_unread`.
- `tests/unit/m09-client.test.ts:154`: `centerCount` with `rewards_unread: 0`.


## 4. Requirements reconciliation (six categories)

### 4.1 Category map

| # | Category | Source | Status | Rule applied in this report |
|---|---|---|---|---|
| 1 | Accepted core PR requirements | PR-001…049 (`docs/master/02_REQUIREMENTS.md`) and every accepted milestone decision | **Binding** | These prevail where a rewards design would weaken them. Examples: payment and settlement invariants, PR-037/O-01 (fee), privacy and identity separation, authorization never by UI hiding, synthetic data only |
| 2 | Approved rewards concepts | REWARD-001…013 (DESIGN-015A v0.7) | **Approved 2026-11-30** | Preserved without simplification (§4.2). Where the classroom build cannot implement one yet, it is **deferred and labelled**, never replaced by a simpler rule |
| 3 | Proposed rewards engineering decisions | DESIGN-015B v0.8 | **Proposed** | Used as the engineering baseline for options B and C. Each choice needs approval (§4.3) |
| 4 | Outstanding rewards owner decisions | OD-R01…15 | **PENDING** (none approved) | Carried verbatim in intent, with the classroom relevance noted (§19 Part B) |
| 5 | T0 implementation decisions | OD-RW-1…14 (revised) and the new OD-RW-15…24 | **Open** | Repository-specific implementation choices (§19 Part C). The first-T0 wording is superseded, the numbering is kept |
| 6 | Classroom scope vs future commercial operation | DESIGN-015A/015B boundaries; CR-012; OD-R15; ROADMAP-SEQ-1 | — | The classroom build is fictional, local and simulated. Commercial terms, real funds, legal and accounting review and independent human review stay **outside** this phase (§4.6) |

### 4.2 The approved register, preserved (category 2)

| ID | Approved concept (summary; the source text is authoritative) | Preserved explicitly |
|---|---|---|
| REWARD-001 | Single-level referral. A referring companion receives **¥25** after genuine verified registration and **¥75** after the first eligible settled transaction; an elderly referrer receives the **equivalent coupon face value**. No purchase requirement for the registration stage. No self or duplicate referral. A limited launch campaign. Customer-family treatment proposed; dual capability pending (OD-R01) | Single level; 2500 / 7500 fen; simulated cash for companions; coupon value for elderly referrers; two ordered stages |
| REWARD-002 | **60% community / 40% economic** participation as a design emphasis, not an individual quota, spending split or guaranteed distribution | The emphasis is kept as a design and monitoring target; no per-person quota (RA-054) |
| REWARD-003 | Spendable points by default; selective cash incentives; ordinary companion compensation independent | Compensation never touched |
| REWARD-004 | Fixed base points plus quality bonuses; contribution rather than popularity alone | Quality bonuses are not replaced by like counts |
| REWARD-005 | **50 points = ¥1** of booking coupon face value, **never cash** | Exact conversion; no cash path |
| REWARD-006 | Optional reward goal, visible progress, mascot encouragement, contextual suggestions; no pressure to pay, disclose or accept visits | Goal and progress; no pressure copy |
| REWARD-007 | Points expire after **12 consecutive months of inactivity**; no purchase needed to reset; lifetime growth not lost | Balance-only expiry |
| REWARD-008 | **Lifetime growth separate from spendable points**; seven levels; no ordinary reduction after spending or inactivity | Two quantities in every option except A's limited form (§6) |
| REWARD-009 | Level beside **authorized social profile appearances by default, optional hide**; no leaderboards, separate achievement hierarchy or hall of fame; never implies verified identity, service quality, priority or safety | Reconciled with OD-M10-12 and O-07 in §9, without dropping the default |
| REWARD-010 | The approved **earning schedule** (§4.2.1) | Values unchanged |
| REWARD-011 | Points coupons: minimum spend = face value. Referral coupons: minimum normally 2×. **Welcome ¥10, minimum ¥50.** One coupon per booking; no transfer or cash conversion; platform-funded; compensation unaffected. Proposed validity: welcome 30 days, referral and points 90 days. Best eligible coupon suggested, with opt-out. Cancellation restoration to be defined | All rules; validity stays "proposed" (OD-R08) |
| REWARD-012 | Thresholds **0 / 500 / 1500 / 3500 / 7500 / 15000 / 30000**; a **personal turtle**; mostly points-bought cosmetics, some automatic level exclusives. No premium currency, trading, random rewards, daily maintenance or level multiplier | Seven thresholds and names; the turtle concept (art deferred, §17) |
| REWARD-013 | Risk-based validation: routine low-value points immediate; suspicious or exceptional awards pending. The referral registration stage after identity verification; transaction awards after settlement. Auditable, budgeted, **fraud reversal with appeal** | Pending state and audit; fraud reversal deferred only with a label (OD-RW-21) |

#### 4.2.1 Approved earning schedule (REWARD-010)

| Source | Points | Limit |
|---|---:|---|
| First post | 30 | once |
| Ordinary eligible original post | 10 | 2 per day |
| Meaningful comment | 3 | 5 per day |
| Engagement bonus | 5–30 | per eligible post |
| Weekly meaningful participation | 20 | once per week |
| Exceptional contribution | 50–200 | moderated |
| Approved event participation | 50 | per event |
| First settled booking | 50 | once |
| Ordinary settled booking | 20 | per eligible settled booking |
| Milestones: 5 / 10 / 25 / 50 settled bookings | 50 / 100 / 250 / 500 | once each |

- Both eligible booking participants earn independently.
- **Nothing is earned** for consent, positive reviews, complaint withdrawal or private disclosures.
- Additive versus replacement first-event semantics, repeat bookings, quality thresholds and cap windows are **production decisions** (OD-R02…R04). They are not settled here.

#### 4.2.2 Levels (REWARD-012)

| Level | Growth threshold | 中文 / English |
|---|---:|---|
| 1 | 0 | 初遇助助 / New Friend |
| 2 | 500 | 社区探索家 / Community Explorer |
| 3 | 1500 | 活力伙伴 / Active Friend |
| 4 | 3500 | 温暖同行者 / Warm-hearted Friend |
| 5 | 7500 | 跨代连接者 / Generation Connector |
| 6 | 15000 | 社区之星 / Community Star |
| 7 | 30000 | 助助传奇 / Zhuzhu Legend |

### 4.3 Proposed engineering decisions (category 3; DESIGN-015B v0.8, all PROPOSED)

The principal proposals, which this report adopts as the baseline for options B and C, subject to approval:

1. **Authority:**
   - no client-side minting, pricing, approval or referral verification;
   - server time and demo-clock semantics are authoritative;
   - integer points and integer fen.
2. **Accounts:** a recipient is **not** automatically a reward account. No identity is created merely to award points. **No retroactive awards** from historical bookings or posts without separate approval.
3. **Logical entities:**
   - policy version; source reward event; reward claim (pending / granted / rejected / reversed);
   - an append-only points journal with signed spendable and growth deltas; a balance projection reconcilable to the journal;
   - campaign and budget; referral attribution; coupon instance; catalogue item and version; ownership and equipment; review and appeal.
4. **Claims:**
   - caps, identity, moderation status, policy and eligibility are checked in the **same transaction** as the grant;
   - an outbox or reconciliation with **unique effect keys** ("never claim exactly-once delivery; enforce exactly-once effects");
   - **settlement stays independent**: a reward failure never undoes a valid settlement.
5. **Ledger semantics:**
   - redemption reduces spendable points only; expiry reduces spendable points only;
   - fraud is handled by compensating entries (recovery offset per OD-R07);
   - idempotency key plus payload hash; no double spend.
6. **Expiry:** an idempotent sweep plus read and write reconciliation. **No background scheduler** unless one is accepted.
7. **Coupons:**
   - lifecycle available → reserved → redeemed / released / expired, and redeemed → restored by policy;
   - the server recomputes the discount; the reservation is bound to the booking id and version;
   - money example: agreed 12000, discount 2500, customer pays 9500, platform subsidy 2500, **companion receives 12000**;
   - **"No change to booking settlement core without separate scoped review."**
8. **Badges:** honored on authorized social appearances; no public balances or growth; no ranking, priority or verification benefit.
9. **Operations:** the existing role and conflict-of-interest (COI) paths are reused, with no arbitrary grant button. Independent human security, privacy and legal review is required before any public launch or real funds.

### 4.4 Outstanding owner decisions (category 4)

**OD-R01…R15** stay **PENDING**. Their proposed defaults are not adopted by this report. §19 Part B lists each one with its classroom relevance, and states which option or batch is blocked until it is decided.

### 4.5 T0 implementation decisions (category 5)

**OD-RW-1…14** keep their numbers but are **rewritten** against the approved register. **OD-RW-15…24** are new. Each states the OD-R items it depends on. **Nothing in either set is closed by this report** (§19 Part C).

### 4.6 Classroom scope versus future commercial operation (category 6)

| Aspect | Classroom build (this phase, if authorized) | Future commercial operation (out of scope) |
|---|---|---|
| Money | Fictional fen values in rewards-subsystem records only. "Simulated cash" has no withdrawal and no ledger effect | Real accounting, tax, budgets, payouts, legal terms |
| Identity | Fictional personas and, if authorized, fictional instant demo accounts (EXT-002). No new real identity data | Real identity deduplication and verification |
| Campaign terms | Fixed demo values from REWARD-001/011 | Validated monetary terms (OD-R05, OD-R08, OD-R15) |
| Fraud | Deferred or minimal classroom review (OD-RW-21) | A full risk engine, reversal and appeal |
| Review | Owner decision (OD-RW-12) | Independent human security, privacy, legal and economic review mandatory |
| Deployment | None. Local only | Separate decisions |

### 4.7 Contradictions and escalations (not silently resolved)

| # | Conflict | Where | Treatment |
|---|---|---|---|
| X1 | REWARD-011 (a coupon lowers the customer's payment) versus the accepted mock ledger, where the charge must equal `bookings.amount_fen` (`ml_insert_guard`) and the payout must equal the booking amount (`mpo_insert_guard`). This is also the path of the unresolved FC-B2-1 | `src/store/schema.ts` M06/M07 guards | **Payment invariants not weakened.** Three paths are offered in §7 (P0, P1, P2). P2, a real payment-contract change, needs a separate proposal and authorization |
| X2 | REWARD-009 (default-on level badge) versus OD-M10-12 (no public client reputation) and O-07. Growth includes booking points, so a level partly reflects booking volume | M10 plan; §9 | §9: badge confined to social projections, never an input, never on any service surface. The owner confirms the default (OD-RW-6) |
| X3 | REWARD-001 "genuine verified registration" versus the repository: personas are fixed seeded rows, **every seeded account is already fully verified**, and **no registration flow exists** (`src/domain/fixture.ts` `fixtureV2`; the only verification write is the M02 OPS `POST /verification`) | M02 | §8: stage 1 needs EXT-002 instant demo accounts, a labelled presentation-only demonstration, or deferral (OD-RW-8) |
| X4 | REWARD-010 community earning versus seeded M09 community posts | M09 fixture | No retroactive awards (DESIGN-015B). The policy effective time excludes seeded and pre-activation content (OD-RW-15) |
| X5 | REWARD-013 "suspicious → pending" versus **I-21**: M10 enforcement, signal and appeal events are never reward inputs | M10 §D | Risk validation may use **rewards-domain facts only**: caps, duplicates, policy, source state. Never M10 signals, restrictions or appeals (OD-RW-11) |
| X6 | REWARD-013 fraud reversal versus L-M7-8 (settlement is final, no clawback) | M07 | Compatible: reversal is a rewards-journal compensating entry and never touches a settlement. The full engine is deferred (OD-RW-21) |
| X7 | The REWARD-010 economic sources versus the fixture, which seeds no bookings or settlements (OD-M10-22) | M10 | Economic points appear only after live completions or with the presentation dataset (§11) |
| X8 | Community moderation (M09 takedown) after a points grant | M09 | Whether takedown reverses points is a policy question (OD-RW-19; OD-R13). I-21 does not name M09 content moderation, so the owner decides |
| X9 | A recipient (accountless) as an "eligible participant" | M02/M06 | Not a reward account. The requester account (self or manager) earns the requester side (OD-RW-5) |
| X10 | The REWARD-012 turtle and cosmetics versus AUTH-PUBLIC-ARTWORK (approved artwork only, added during visual integration; obsolete AI-generated mascots prohibited) | Decision log 2026-12-06 | Entitlement logic can exist with neutral placeholders. **Official art and cosmetics wait for visual integration** (§17) |

## 5. Dependency assessment (repository facts; from the accepted first-T0 investigation, extended)

| System | Relevant fact | Consequence |
|---|---|---|
| **Mock payment / ledger (M06–M07)** | `LEDGER_KINDS = ['charge','release']`. `ml_insert_guard` requires `amount_fen = bookings.amount_fen`. `mpo_insert_guard` requires payout = booking amount and payee = companion. All money tables append-only. Price 2000–50000 fen in multiples of 100 | A true discounted charge changes accepted triggers on the FC-B2-1 path, and PR-037/O-01 (fee) is unresolved. → §7 |
| **Booking** | `bookings.version` (≥ 1), `status` (pending / confirmed / void / cancelled), `requester_account_id` (self or manager) | A coupon reservation can bind to (booking id, version) without touching booking code. Requester-side points belong to the requester account |
| **Visit settlement (M07)** | `visit_settlements.outcome` ∈ release / payout. Bases `requester_confirmed`, `auto_window`, `moderator_payout`. One per booking, final, append-only | **A payout settlement is the "eligible settled transaction" fact** for economic points, referral stage 2 and coupon redemption. A `release` never qualifies |
| **Community (M09)** | `community_posts` with `status`, `created_at`, `published_at`; comments; screening and moderation; seeded posts exist | Source facts for community points; seeded content excluded (X4) |
| **Verification (M02)** | `mock_verifications` (phone / identity / student / orientation; passed / pending / failed); `capabilitiesOf`; OPS `POST /verification`; all six seeded accounts passed | Stage-1 trigger for EXT-002 accounts only (X3) |
| **Enforcement (M10)** | I-21; restrictions, signals, appeals | Never a rewards input (X5) |
| **Reviews (M10)** | Double-blind, sealed; I-18 | **Reviews earn nothing** (REWARD-010 forbids incentivizing positive reviews, and any review reward risks bias and seal inference) |
| **Notifications (M09/M10)** | `rewards` category reserved; kinds points, level, referral, coupon, expiry; `rewards_unread: 0`; M10 `account_notices.dedup_key` UNIQUE | Options B and C can produce real rewards notices with read state |
| **Identity / session (M08)** | `liveIdentity`; `X-Expected-Generation` and `expected_viewer` on writes; M08 handle `mb-<16hex>` for social projections only | Every rewards write follows Option B binding. A referral code must **not** derive from the handle (L-M8-17 correlation) |
| **Demo clock / reset** | OPS demo clock; `resetToFixture` with per-set checksums (V7–V10) under the maintenance lock | Expiry and validity are demonstrable on the demo clock. B and C need a V11 set and checksum |
| **Migration** | `upgradeFixtureV9ToV10`, a seven-step verified pattern | B and C need v10 → v11 |
| **Accepted tests** | 80 `fixture-v10` occurrences in 25 test files; M10 needed 161 accepted-test edits; three tests touch the rewards contract (`m09.spec.ts:246`, `m09-notifications.test.ts:26`, `m09-client.test.ts:154`) | B and C need an approved adaptation list from a disposable dry run at the batch T0 |
| **Windows** | FC-B2-1 open; L-B2-2; 30 s default | Options that avoid payment-path changes avoid widening FC-B2-1 exposure |

## 6. Architecture options

### 6.1 Definitions

- **A — Derived read-only projection.** No storage. Points, growth and level are computed from committed source facts (payout settlements and, if added, published community content) under a fixed rules version.
- **B — Narrowly scoped persisted rewards subsystem.**
  - New append-only rewards tables: claims, journal, projection, attribution, coupons, catalogue, entitlements, campaign.
  - Fed by **reconciliation over committed source facts**, with unique effect keys and no hook into accepted bookings, visits or community write paths.
  - The core payment system is untouched: coupons can be issued, held, expired and shown, but **not redeemed against a booking**.
- **C — Fuller classroom implementation.** B plus **safe simulated coupon redemption** through the adjacent-subsidy approach P1 (§7), and a minimal pending-review path.

### 6.2 Comparison

| Factor | A: derived projection | B: persisted subsystem | C: B + simulated redemption |
|---|---|---|---|
| **REWARD requirements implemented** | 008 (growth only, which equals points because nothing is spent), 010 (economic rows; community rows if added), 012 (thresholds and names only), 009 (read-only badge possible) | 001 (both stages, if a stage-1 mechanism is approved, §8), 003, 004 (base points), 005 (points → coupon issuance), 006 (goal, progress), 007 (expiry via demo-clock sweep, if OD-RW-16), 008, 009, 010 (base rows), 011 (issuance, validity, wallet; best-coupon suggestion as a quote), 012 (levels; entitlement model with placeholder items), 013 (pending state, audit, budgets) | Everything in B, plus 011 **redemption at checkout** (reserve, redeem on payout settlement, release on release / cancel / void, restoration by policy) and 013 (a minimal moderator pending-review path, if OD-RW-21) |
| **Deferred** | 001, 003, 005, 006 (no spendable balance), 007, 011, most of 012, 013 | 011 redemption; engagement, exceptional, event and weekly bonuses until OD-R04; fraud reversal and appeal (OD-R07, R13); official art | Engagement, exceptional and event bonuses until OD-R04; full fraud recovery (OD-R07); official art; real money |
| **Fidelity to the approved register** | **Insufficient**: spendable points, coupons and referral are absent, and spending cannot be shown separate from growth | Substantial; redemption is the visible gap | Highest feasible without a payment-contract change |
| **Schema and migration** | None | fixture-v11: about 9–12 new STRICT append-only tables with guard triggers, partial unique indexes and a closed-world check; v10 → v11 migration (backup, fingerprint, checksums, apply, verify, audit); reset set V11. **No backfill** (no retroactive awards) | As B, plus a coupon-reservation table bound to (booking id, version) |
| **Accepted-test adaptations** | 0–1 line (`m09.spec.ts:246` only if the centre chip is enabled) | Large. The fixture-version and table-count assertions follow the M10 pattern (M10: 161 lines). Exact list from a disposable dry run at the batch T0; estimate tens to about 100+. Plus the three rewards-contract tests if the centre producer is enabled | As B. **No accepted payment or settlement test changes** under P1 |
| **Payment and settlement dependencies** | Read only (settlement facts) | Read only. No ledger, booking or settlement write | Read only for money. The reservation is a rewards-side row. Redemption state is **derived from** the settlement outcome. The mock charge and payout stay gross (§7) |
| **Privacy risks** | Low (own account only) | Moderate: referral attribution must not reveal the referee's name, bookings or identity; a code must not correlate with the M08 handle; badge leakage (RA-049) | As B, plus checkout projections must not expose coupon or subsidy data to the companion |
| **Fraud and abuse risks** | Minimal (no value) | Self-referral, duplicate accounts (EXT-002), cap racing, concurrent spending (RA-009, RA-023, RA-027) | As B, plus reservation races (RA-035), stale quote versions (RA-037), zero-pay fabrication of stage 2 (RA-043, OD-R11) |
| **Reset and demo isolation** | Nothing to reset | All rewards tables cleared under the reset lock; fixture-v11 seeds only the catalogue and campaign definitions (no balances); the presentation dataset is separate (§11) | As B |
| **Effort (relative)** | Small (about one batch) | Large (about M10 Batch 1 + 2 scale: domain, schema, migration, store, API, client) | Largest (B + checkout integration + E2E) |
| **Presentation value** | Low: a points total and a level only | High: hub, points vs growth, levels, goal, wallet, referral stages, history, notifications | Highest: adds a coupon applied at checkout with an honest subsidy display |
| **Schedule fit** (presentation Thursday 2026-12-17, with visual integration, deployment and M11 still to come) | Fits easily | Tight. Needs batching and possibly scope cuts (OD-RW-20) | Very tight. Redemption is the first candidate to cut |

### 6.3 Recommendation (for owner decision OD-RW-2)

**B as the foundation, with C's simulated redemption as a separately authorized increment** (RW-B3, §16). A is not recommended: it cannot represent REWARD-001, 003, 005, 006, 007 or 011, so it would silently replace approved concepts. If the schedule forces a cut, cut in this order:

1. redemption (P1);
2. expiry;
3. the wardrobe entitlement model;
4. the referral stage-1 mechanism (fall back to a labelled presentation-only demonstration).

Never cut the points-vs-growth separation or the approved values.

## 7. Coupons and the payment contract (X1)

**Payment invariants are not weakened under any path below.** Changing `ml_insert_guard`, `mpo_insert_guard`, the ledger kinds, the booking amount or any settlement rule is outside this report and needs its own proposal and authorization.

| Path | What happens at checkout | What the mock ledger shows | Honesty requirement | Requirements met | Risk |
|---|---|---|---|---|---|
| **P0 — No redemption** | Coupons are issued, held, expire and are listed. Checkout shows the best eligible coupon as an **informational quote only**, labelled "not applied in this demo" | Unchanged | The quote must say plainly that it is not applied | REWARD-011 except redemption | Lowest |
| **P1 — Adjacent simulated subsidy** (recommended if redemption is wanted) | Before paying, the requester may reserve one eligible coupon. The rewards subsystem binds it to (booking id, `version`), recomputes the discount server-side from `bookings.amount_fen` (min spend, one per booking, best-first suggestion with opt-out), and records **customer simulated payable** = amount − discount and **platform subsidy** = discount. The accepted payment call is unchanged | **Unchanged: the mock charge is the gross amount** and the companion payout is the gross amount, so the "compensation unaffected" rule holds by construction | The UI must show both truthfully. For example: "模拟扣款 ¥120（原价）· 平台优惠券补贴记录 ¥25 · 您的模拟应付 ¥95 — 课堂演示，补贴记录不改变模拟账本" / "Mock charge ¥120 (gross) · platform coupon subsidy record ¥25 · your simulated payable ¥95 — classroom demo; the subsidy record does not change the mock ledger". **It must never be presented as a discounted payment by the backend** | REWARD-011 including redemption semantics, RA-031…RA-042 in rewards-domain form | Reservation and version races; a dual display that could confuse. No payment-path change |
| **P2 — Payment-contract change** | A true discounted charge plus a platform-subsidy ledger kind | Changed: new ledger kinds and changed guards | — | Full | Touches accepted M06/M07 triggers and tests, the FC-B2-1 path and PR-037. **Not proposed here.** Only a separate proposal under separate authorization |

**P1 lifecycle (proposed, rewards side only):**

- **Reserve:** at the requester's confirmation step, while the booking is unpaid and its `version` matches. Bound to the account, the coupon and (booking, version). A partial unique index allows **one live reservation per coupon and one per booking** (RA-034, RA-035).
- **Redeem:** derived when that booking's settlement is `payout`.
- **Release:**
  - on a settlement `release`, or on booking `void` or `cancelled`, the coupon returns to available if it is still valid, otherwise it expires;
  - on a version change the reservation is invalidated and must be re-confirmed (RA-037).
- **After redemption:** restoration only per OD-R10.
- **Effects are reconciled, not hooked:** the rewards subsystem reads the booking and settlement state, so a rewards failure never blocks or alters a booking, payment, cancellation or settlement (DESIGN-015B; RA-040: safety cancellation never blocked).
- **Zero-pay (RA-043):** a P1 coupon cannot exceed its minimum-spend rule. Whether a 100% coupon may occur is OD-R09. **Referral stage 2 requires positive customer-funded consideration** (OD-R11 default): customer simulated payable > 0.
- **Fees and tax:** none modelled (PR-037/O-01 unresolved). The eligible subtotal is the agreed amount (OD-R09).

## 8. Referral codes ("user codes") and stage 1 (X3)

**Reading of "user codes" (proposed, OD-RW-8):** the REWARD-001 **referral / invite code**.

- Each eligible account has one **opaque random code**, shown only to its owner. It is **not derived** from the persona id or the M08 handle, which avoids correlation (L-M8-17).
- It is a different concept from the M08 handle and from any public member identifier.

**Attribution (DESIGN-015B §6; OD-R01 PENDING):**

- One referrer per newly registered account, fixed once. No self-referral, no reassignment, no second code (RA-023…RA-025).
- The referrer sees **coarse stages only**: invited / registered and verified / first eligible settlement. Never the referee's name, bookings, recipient or identity data (RA-030).

**Reward medium:**

- A referrer with verified companion capability **at attribution** receives simulated cash: 2500 + 7500 fen in a rewards-side promotional balance, with **no withdrawal and no ledger effect**.
- An elderly (customer) referrer receives coupons: ¥25 (minimum ¥50) and ¥75 (minimum ¥150), with the proposed 90-day validity (OD-R08).
- Family (manager) referrers receive coupons under the OD-R01 proposed default.
- Dual capability is decided by OD-R01.
- Campaign budgets track cash and coupon face exposure separately, with a reserve of ¥100 per confirmed attribution (OD-R05).

**Stage 2:** the referee's **first payout settlement** as requester or companion, with positive customer-funded consideration. Never on creation, acceptance, check-in, a release or a dispute still pending (RA-026, RA-028).

**Stage 1, which has no registration flow:**

| Option | Mechanism | Assessment |
|---|---|---|
| **S1-a** (recommended, conditional on EXT-002) | EXT-002 instant demo accounts (体验青助助): an operator- or user-created **fictional** account outside the regression fixture. It enters a referral code at creation and starts with **pending** mock verification. Stage 1 fires when its capability checks pass through the existing M02 OPS verification route. These accounts are created for the experience, not to award points, which respects DESIGN-015B ("no identity merely to award points") | Implements REWARD-001 functionally. Needs EXT-002 authorization, M08 handle and M10 enforcement compatibility (`M10_PLAN.md` §L.2), and duplicate controls (RA-023) |
| S1-b | A **presentation-only** referral walkthrough from the presentation dataset, explicitly labelled as a demonstration, never presented as a backend capability | Honest but not functional |
| S1-c | Defer stage 1; codes and attribution shown as "coming" | Leaves REWARD-001 unimplemented |

A **welcome coupon** (¥10, minimum ¥50, 30 days; REWARD-011) is likewise only meaningful for newly created accounts (S1-a). Seeded accounts receive none, because there are no retroactive awards.

## 9. Social level visibility (X2): REWARD-009 reconciled with OD-M10-12 and O-07

**Finding.** REWARD-009 already says that a level must never imply verified identity, service quality, priority or safety, and forbids leaderboards. OD-M10-12 forbids a public or companion-facing **client reputation**, and O-07 stays open for real operation. The residual risk is that **lifetime growth includes economic points**, so a high level partly reveals booking volume and could be read as a quasi-reputation.

**Proposed constraints** (both must hold under any default):

1. **Where a badge may appear:** only on M09/M10 **social** projections keyed by the M08 social handle (community posts, comments, the member profile), and only where that projection is already authorized for the viewer (including blocks and L-M9-5).
2. **Where it never appears:**
   - companion profiles and discovery (M04);
   - orders, proposals and bookings (M05/M06), visits (M07), reviews and public reputation (M10);
   - messaging booking threads (M08);
   - every moderator, OPS and enforcement view.
3. **Never an input:** a level never feeds sorting, filtering, matching, eligibility, pricing, moderation priority, enforcement or any authorization. Static tests and route-level tests enforce this (RA-050).
4. **No public balances, growth totals, history or monetary values.** Only the level number and name.
5. **Hide must take effect immediately** on every projection, with no stale cache (RA-049).
6. **The badge label is neutral:** "社区成长等级 / community growth level", with an accessible note that it is not verification or service quality.

**Default (owner decision OD-RW-6):**

- **V1 (preserves REWARD-009; recommended):** shown by default on social projections only, with a hide toggle, subject to constraints 1–6. The record notes that O-07 must be revisited before real operation.
- **V2:** hidden by default in the classroom (opt-in) until O-07 is resolved. **This is a deviation from REWARD-009** and is presented as such, not adopted silently.
- Option A could support V1 read-only. Options B and C support V1 or V2 with a persisted visibility setting.

## 10. Proposed classroom subset

**F** = functional (backend-authoritative). **P** = presentation-only (clearly labelled; never presented as a backend capability). **D** = deferred.

| Priority | Item | Under B | Under C | Notes |
|---|---|---|---|---|
| 1 | Rewards hub (我 → 奖励): available points, lifetime growth, level progress, goal | F | F | REWARD-006, 008; progress formulas per DESIGN-015B §8 |
| 2 | Points and growth journal: first post 30, ordinary post 10 (2/day), meaningful comment 3 (5/day), first settled booking 50, ordinary settled booking 20, milestones 5/10/25/50 | F | F | Values approved. Semantics need OD-R02 (stacking), OD-R03 (windows) and OD-R04 (the objective "meaningful comment" criterion) **before RW-B1** |
| 2 | Engagement bonus, weekly participation, exceptional contribution, events | D (or F for weekly if OD-R04 gives an objective criterion) | D / F as for B | No popularity-only or ML criteria (REWARD-004, OD-R04) |
| 3 | Referral codes and two-stage progress | F with S1-a; otherwise P (S1-b) | as B | §8 |
| 4 | Coupon wallet: welcome, referral and points coupons; available / reserved / used / expired | F (no redemption) | F | REWARD-011 |
| 4 | Points shop: coupon denominations (¥5/10/20/50 illustrative, OD-R08) at 50 points = ¥1 | F | F | Atomic debit and issue (RA-031, RA-009, RA-010) |
| 4 | Checkout coupon | Informational quote (P0) | F (P1) | §7 |
| 5 | Seven-level progression and names | F | F | REWARD-012 |
| 6 | Personal mascot interface: goal encouragement, eligible-opportunity hints, wardrobe slots | F logic with **neutral placeholder graphics**, or D until visual integration (OD-RW-17) | as B | No obsolete AI mascot. Official turtle art and cosmetics wait for visual integration |
| 6 | Cosmetics shop and level-exclusive entitlements | F data and entitlement model with placeholder item names (OD-R12), or D | as B | RA-045…RA-048 |
| 7 | History (granted, pending, expired, redeemed) | F | F | Role-scoped |
| 7 | Expiry (12 months of inactivity) on the demo clock | F (idempotent sweep on read/write and OPS) or D (OD-RW-16) | as B | OD-R06 |
| 7 | Rewards notification category with read state | F | F | Enables the reserved chip |
| 7 | Social level badge | F (§9) | F | OD-RW-6 |
| 8 | Pending review, fraud reversal, appeal | D, with the pending state labelled | Minimal F pending-review queue via the existing moderator role and COI, if OD-RW-21; reversal D | OD-R07, R13 |
| 9 | Presentation dataset enrichment (EXT-003) | P (data via the public API; §11) | P | Never loaded by tests |
| — | Real cash withdrawal, partner or physical items, real funds | Never | Never | OD-R12, R15 |

## 11. Presentation dataset isolation (EXT-003)

- **Separate from the accepted fixtures.** fixture-v10 (or v11) stays minimal and deterministic. The presentation dataset is **never loaded by any test** (`M10_PLAN.md` §L.2).
- **Created through the public API** by an operator-only scenario builder in the isolated demo, using the OPS demo clock. It never writes the database directly, so every accepted guard (payment, settlement, enforcement, privacy) and every rewards rule applies. All data is fictional.
- **Rewards in the dataset are earned, not seeded:** they result from the scenario's API actions, which respects "no retroactive awards" and avoids presenting a mock as backend capability.
- **Reset** returns to the fixture and removes the dataset. The dataset is clearly labelled in the OPS view.
- **Presentation-only items** (S1-b) are visibly marked "演示 / demonstration".
- **Separate authorization (OD-RW-10).** A disposable verification checks that the builder leaves every accepted test and checksum unchanged.

## 12. Schema, migration and ingestion (options B/C; sketch for decision, not DDL)

- **New tables** (names indicative; exact DDL at the batch T0):
  - `rw_policy` (versions);
  - `rw_claims` (unique account + effect key; pending / granted / rejected / reversed);
  - `rw_journal` (append-only; signed `spend_delta` and `growth_delta`; effect key UNIQUE);
  - `rw_balance` (projection with revision; reconcilable, RA-060);
  - `rw_campaigns`; `rw_referral_codes`; `rw_attributions`;
  - `rw_coupons` (+ `rw_coupon_reservations` under C);
  - `rw_catalogue`; `rw_entitlements` (one equipped item per slot);
  - `rw_settings` (badge visibility, goal);
  - `rw_notices` (if not reusing `account_notices`).
  - All STRICT, guard-triggered, append-only except projections, and cleared only under the reset lock.
- **Effect keys:** for example `post:<post_id>`, `comment:<comment_id>`, `settled:<booking_id>:<role>`, `milestone:<account>:<n>`, `referral:<attribution>:<stage>`, `coupon:<campaign>:<account>`.
- **Ingestion:**
  - reconciliation over committed source facts inside an IMMEDIATE rewards transaction, run on rewards reads and writes and on an OPS sweep;
  - caps are evaluated in source-time order with a stable tiebreak;
  - concurrent reconcilers converge through the unique keys (RA-002, RA-004, RA-005);
  - accepted M06, M07, M09 and M10 code is **not modified** to emit events.
- **Policy effective time:** source facts dated before the policy activation (the migration or reset time) are excluded. **No backfill** (the first T0's R-B backfill is withdrawn; OD-RW-15).
- **Migration v10 → v11:** the `upgradeFixtureV9ToV10` seven-step pattern, with verified rollback; reset set V11 with its checksum; an owner Windows rehearsal (OD-RW-13).
- **Seeds:** catalogue and campaign definitions only. No balances, codes or attributions are seeded.

## 13. Accepted-test impact

- **Option A:** none, or the single line `tests/e2e/m09.spec.ts:246` if the centre chip is enabled.
- **Options B and C:**
  - fixture-version, table-count, checksum and closed-world assertions across the suite, following the M10 categories;
  - the three rewards-contract tests if the centre producer is enabled;
  - **no** payment, settlement, booking or privacy assertion may change.
  - The exact list comes from a disposable dry run at the RW-B1 T0 and needs its own owner approval (the AUTH-M10-B1 precedent). Weakening assertions or removing coverage is not proposed.

## 14. Security and privacy invariants (revised, proposed)

| ID | Invariant | Acceptance |
|---|---|---|
| RW-I-1 | The server is the only authority for grants, prices, discounts, reviews and referral verification. No client minting | RA-046, static |
| RW-I-2 | Every effect occurs exactly once per unique effect key; replays return the prior result; same key with a different payload is rejected | RA-004, RA-005, RA-010 |
| RW-I-3 | Spendable and growth are separate. Redemption and expiry reduce spendable only. No negative balance; concurrent spending cannot overspend | RA-009, RA-011, RA-016 |
| RW-I-4 | Economic sources qualify only on a **payout** settlement. A release, void, cancellation, pending booking, unsettled booking or open dispute never qualifies | RA-017, RA-018, RA-028 |
| RW-I-5 | **No payment invariant changes.** Every M06/M07 money row, guard and checksum is unchanged by any rewards action. Compensation is never reduced (P1: the payout stays gross) | RA-041, RA-042 (rewards form), money-table checksums |
| RW-I-6 | **I-21:** enforcement, signal and appeal events never earn, deduct or gate rewards. Risk validation uses rewards-domain facts only | N130 extended; RA-055 |
| RW-I-7 | Nothing is earned for consent, reviews of any kind, complaint withdrawal, private disclosures or accepting assignments. No punitive withholding for refusals, reports or cancellations | RA-055 |
| RW-I-8 | Own account only for balances, history, codes, coupons and attribution. A referrer sees coarse stages only. No OPS or moderator view of individual balances beyond the authorized review path | RA-030 |
| RW-I-9 | Badge: social projections only (§9). Never an input. Hide is immediate. No public balances | RA-049, RA-050 |
| RW-I-10 | Identity: `liveIdentity`, reset epoch, `X-Expected-Generation` and `expected_viewer` on every write; stale responses discarded | RA-057 |
| RW-I-11 | A referral code is random and not derived from the persona id or handle. No self, duplicate or reassigned attribution | RA-023…RA-025 |
| RW-I-12 | Simulated cash and coupons have no cash-out, transfer or external effect. Every rewards screen states "课堂演示，无真实价值 / classroom demo, no real value" | RA-053 |
| RW-I-13 | A rewards failure never blocks or alters a booking, payment, cancellation, settlement or safety action | RA-040 |
| RW-I-14 | Reset clears all rewards state consistently. The presentation dataset never enters tests | RA-057 |

## 15. Acceptance mapping (RA-001…RA-060)

| RA range | Area | A | B | C | Blocking decisions |
|---|---|---|---|---|---|
| RA-001…RA-003 | Caps and windows | partial (economic only) | yes | yes | OD-R02, R03, R04 |
| RA-004, RA-005, RA-060 | Idempotency, reconciliation | n/a (derived) | yes | yes | — |
| RA-006…RA-008, RA-012, RA-013 | Pending, review, fraud, appeal | no | pending state only; review and reversal D | pending review if OD-RW-21; reversal D | OD-R07, R13, OD-RW-21 |
| RA-009…RA-011 | Spending | no | yes | yes | — |
| RA-014…RA-016 | Expiry | no | yes if OD-RW-16 | as B | OD-R06 |
| RA-017, RA-018 | Booking points and milestones | yes | yes | yes | OD-R02 |
| RA-019…RA-030 | Referral | no | yes with S1-a; P with S1-b | as B | OD-R01, R05, R11, OD-RW-8 |
| RA-031…RA-036 | Coupon issue, eligibility, stacking | no | yes (issue, eligibility as a quote) | yes | OD-R08, R09 |
| RA-037…RA-043 | Checkout, cancellation, money | no | quote only | yes in rewards-domain form (P1); RA-042 shows 95 + 25 = 120 as records, the ledger stays gross | OD-R09, R10, R11, OD-RW-7 |
| RA-044 | Fraud-funded coupon | no | D | D | OD-R07 |
| RA-045…RA-048 | Cosmetics and entitlements | no | yes with placeholders, or D | as B | OD-R12, OD-RW-17 |
| RA-049, RA-050 | Badge privacy, no ranking | partial | yes | yes | OD-RW-6 |
| RA-051, RA-052 | Goal and suggestions | no | yes | yes | — |
| RA-053…RA-056 | Disabled offers, no quota, no incentives, COI | partial | yes | yes | OD-R13 |
| RA-057 | Reset and persona switch | yes | yes | yes | — |
| RA-058 | Accessibility across screens | partial | yes (current visual system); final in visual integration | as B | — |
| RA-059 | Full regression and owner run | yes | yes | yes | OD-RW-13 |

## 16. Proposed batches (for the recommended B + C increment; each needs its own authorization and acceptance)

- **RW-B1 — domain, schema and server.**
  - T0: a disposable fixture-v11 dry run, the exact accepted-test adaptation list, and the file allowlist.
  - Then: the pure rewards domain; fixture-v11 and the verified v10 → v11 migration; reset V11; reconciliation ingestion; the journal and projection; levels; goal; campaign, referral codes and attribution (per OD-RW-8); coupon issuance and the wallet; shop debits; entitlements; notices; `GET`/`POST` routes under Option B identity binding.
  - Integration, negative and privacy tests; push CI.
  - Stop for ACC-RW-B1.
- **RW-B2 — bilingual client:** hub, points vs growth, levels, goal, wallet, shop, referral, history, badge setting and social badge projection, centre category, placeholder mascot slot (per OD-RW-17); zh/en × 375/1280; a focused AI review; one manual dispatch for Windows smoke. Stop for ACC-RW-B2.
- **RW-B3 — simulated redemption (C increment, only if OD-RW-7 = P1):** reservation, derived redemption, release and restoration, the checkout display; RA-031…RA-043 in rewards-domain form; no payment-file change. Stop for ACC-RW-B3.
- **RW-B4 — demo enrichment (separately decided):** the EXT-003 scenario builder; EXT-002 instant accounts (if S1-a); EXT-005 banners. Stop for ACC-RW-B4.
- **Final:** an owner Windows check (OD-RW-13) and final ACC-RW.
- **Excluded from every batch:**
  - any change to `ml_insert_guard`, `mpo_insert_guard`, the ledger kinds, the booking amount, settlements or payment routes;
  - official art; deployment; real money or identities;
  - access to the owner's Windows installations, databases or backups.

## 17. Dependencies on comprehensive visual integration

- **Official turtle mascot art, cosmetic illustrations and level medals:** approved artist artwork only (AUTH-PUBLIC-ARTWORK), added during visual integration. Until then: neutral placeholders or text, labelled provisional. Obsolete AI-generated logos and mascots are prohibited.
- **Restyling:** the rewards screens are built in the current visual system and restyled in visual integration. No API change expected. The DESIGN-015A v0.7 mock-up is a visual reference only.
- **Accessibility:** the full set (seven widths, 100–200% text, reduced motion, screen reader) is completed and verified in visual integration (RA-058).
- **Banners and copy:** EXT-005 banners follow the visual-integration design. Level names and "no real value" wording may be refined as copy.

## 18. Risks and limitations (proposed)

- **Schedule:** options B and C are large relative to the time before the 2026-12-17 presentation. The cut order is in §6.3 (OD-RW-20).
- **P1 dual display:** a gross mock charge beside a subsidy record could confuse. It is mitigated by mandatory explicit labels; the owner may prefer P0.
- **Badge (V1):** the quasi-reputation risk is reduced by the §9 constraints, not eliminated. O-07 must be revisited before real operation.
- **Incentive ethics:** points tied to completed visits could pressure participants in real operation. Classroom only; revisit with CR-012, O-07 and the OD-R15 public-launch review.
- **Fraud:** reversal and appeal are deferred, so the classroom build is not a fraud-resistant design (labelled).
- **Still binding:**
  - FC-B2-1 unresolved (L-B2-2, B1-L10, L-M8-16); D-M10-B2-2 conditional; L-M10-B3-3 and L-M10-B3-4 conditional; N131–N134 deferred;
  - L-M9-1…9 (L-M9-5 OPEN); L3; L-M8-17 OPEN; L-B2-2 OPEN; B1-L10/B1-L11; O-05/O-06 OPEN; O-07; M01 AC8 PENDING;
  - OD-M9-42; DR-M9-1…6; I-21; CR-012 open;
  - the historical screenshot inspection limitation; the runbook W1 wording finding; the failed CI `47511382899`; the 30 s Windows default; every inherited limitation and deviation.

## 19. Consolidated decision register

**Nothing in this register is closed by this report.** Part A is the approved conceptual baseline (unchanged). Parts B and C are open.

### Part A — Approved conceptual decisions (DESIGN-015A v0.7, approved 2026-11-30)

| ID | Status | This report |
|---|---|---|
| REWARD-001…REWARD-013 | **APPROVED** (conceptual) | Preserved in full (§4.2). Classroom deferrals are labelled, never substituted |

### Part B — Rewards owner decisions OD-R01…OD-R15 (all PENDING)

| ID | Matter | Proposed default (DESIGN-015B register, not approved) | Classroom relevance | Blocks |
|---|---|---|---|---|
| OD-R01 | Family / dual-capability medium; attribution timing | Family → coupons; verified companion capability at attribution locks cash; attribute before verification and confirm once after; no retroactive role switch; no extra identity data in the demo | Needed for referral | Referral (RW-B1) |
| OD-R02 | First-event stacking; milestones | First post 30 instead of 10 and counts toward 2/day; first booking 50 instead of 20; milestones additive on the exact settled count; repeat bookings ordinary 20 | Needed for the journal | RW-B1 |
| OD-R03 | Cap boundaries | Beijing time, calendar days, Monday-start weeks, server clock; clock jumps and reset defined | Demo clock applies | RW-B1 |
| OD-R04 | Quality / weekly / event definitions | Objective criteria; bounded engagement bands; no sentiment, raw counts, private messages or ML | Needed at least for "meaningful comment"; bonuses deferrable | RW-B1 (comment rule) |
| OD-R05 | Campaign limits | Caps per identity, campaign and referrer; ¥100 reservation per attribution; separate cash and coupon budgets | Demo values | Referral |
| OD-R06 | Inactivity and reminders | Qualifying activities list (owner selects); 30/7-day notices if supported; calendar-month arithmetic | Only if expiry is built | Expiry (OD-RW-16) |
| OD-R07 | Fraud after spending | Compensating reversal; recovery offset; no earnings debit; no auto-reprice | Deferral proposed | RA-012, RA-044 |
| OD-R08 | Coupon validity and denominations | Welcome ¥10 / min ¥50 / 30 days; referral ¥25 / min ¥50 and ¥75 / min ¥150 / 90 days; points coupons min = face, 90 days; menu ¥5/10/20/50 illustrative | Needed for the wallet | RW-B1 |
| OD-R09 | Eligible subtotal; best coupon; zero-pay | Agreed subtotal; largest discount, then earliest expiry, then stable id; opt-out; zero-pay only if the mock payment supports it | Needed for the quote (P0) and redemption (P1) | RW-B1/B3 |
| OD-R10 | Cancellation and reservation | Reserve at confirmation bound to booking and version; release before redemption; restore after redemption only on qualifying full cancellation if still valid | Needed for P1 | RW-B3 |
| OD-R11 | Qualifying first paid order | Positive customer-funded consideration; verified parties; minimum amount and late disputes defined | Referral stage 2 | Referral |
| OD-R12 | Catalogue and assets | Coupons and digital cosmetics only; prices and level exclusives approved before build; partner and physical disabled | Placeholders vs defer (OD-RW-17) | Shop and wardrobe |
| OD-R13 | Moderation and appeal | Reuse existing role, COI and review paths; reason codes; bounded reversals | With OD-RW-21 | Review path |
| OD-R14 | Baseline and sequencing | Accepted baseline, CI policy, reset and backups, allowlists confirmed at R0 (= this T0) | This report supplies the evidence (§1–§3, §5) | All |
| OD-R15 | Demo scope vs public launch | The owner decides whether rewards enter the classroom build at all; no real funds, withdrawal, real identities, partner commerce or rollout | **Gate for everything** | All |

### Part C — T0 implementation decisions (revised OD-RW-1…14; new OD-RW-15…24)

The recommendation is shown in bold.

| ID | Decision | Options | Recommendation | Depends on |
|---|---|---|---|---|
| OD-RW-1 | Status of OD-M10-27 and OD-M10-32 | Treat the M10-side contract as delivered and keep the rewards-side decisions open until Parts B and C are disposed / other | **Keep open; close only on disposition** | — |
| OD-RW-2 | Architecture | A / B / C | **B, with C's redemption as a separate increment (RW-B3)**; A not recommended (§6.3) | OD-R15 |
| OD-RW-3 | Classroom earning sources | (a) the REWARD-010 base rows (posts, comments, settled bookings, milestones) / (b) plus weekly participation / (c) plus engagement, exceptional and event bonuses | **(a)**, plus (b) only if OD-R04 gives an objective criterion. Reviews never earn | OD-R02, R03, R04 |
| OD-RW-4 | Values and levels | The first-T0 illustrative values (10/visit; 0/30/100) / the approved REWARD-005/010/012 values | **Withdraw the first-T0 values; the approved values apply** (owner to confirm the withdrawal) | — |
| OD-RW-5 | Owner of requester-side points | Requester account (self or manager) / per (manager, recipient) | **Requester account; a recipient is never a reward account** | OD-R01 (family) |
| OD-RW-6 | Level badge default (§9) | V1 default shown on social projections with hide / V2 hidden by default (deviation) | **V1 with constraints 1–6** | OD-M10-12, O-07 |
| OD-RW-7 | Coupon payment approach (§7) | P0 no redemption / P1 adjacent simulated subsidy / P2 a separate payment-contract proposal | **P1 in RW-B3 if the schedule allows, otherwise P0. P2 not proposed** | OD-R09, R10, R11 |
| OD-RW-8 | "User codes" and referral stage 1 (§8) | Confirm the reading as referral codes; S1-a (EXT-002) / S1-b (presentation-only, labelled) / S1-c (defer) | **Referral-code reading; S1-a if EXT-002 is authorized, otherwise S1-b** | OD-R01, R05, R11; EXT-002 |
| OD-RW-9 | Notification centre rewards category | Enable with a real producer and read state (adaptations listed at the T0) / keep reserved | **Enable** | OD-RW-2 |
| OD-RW-10 | Demo enrichment scope | EXT-003 scenario builder / EXT-002 / EXT-005; each separately | **EXT-003 and (if S1-a) EXT-002 in RW-B4; EXT-005 deferred to visual integration** | — |
| OD-RW-11 | I-21 confirmation | Confirm: no M10 enforcement, signal or appeal input; REWARD-013 risk validation uses rewards-domain facts only; earning unaffected by restriction status | **Confirm** | X5 |
| OD-RW-12 | Review basis for this phase | A CR-012-style classroom-only basis (independent human review optional for the classroom, mandatory before any real operation or funds) / mandatory now | **A new classroom-only CR, never extended**; an owner decision is required | CR-012, OD-R15 |
| OD-RW-13 | Owner Windows verification | A W1–W10-style runbook including the v10 → v11 migration in a new sandbox / reduced / none | **Full W-series with migration** (B/C change the schema) | OD-RW-2 |
| OD-RW-14 | Authorization of RW-B1 | Separate AUTH-RW-B1 after Parts B and C / other | **Separate authorization** | All |
| OD-RW-15 | Policy effective time / no retroactive awards | Exclude pre-activation sources (seeded posts, earlier settlements) / backfill | **Exclude; no backfill** (DESIGN-015B) | X4 |
| OD-RW-16 | Expiry in the classroom | Build (demo-clock sweep; idempotent) / defer, labelled | **Build if RW-B1 capacity allows, otherwise defer** | OD-R06 |
| OD-RW-17 | Mascot and cosmetics before art | Entitlement model with neutral placeholders / defer wardrobe and cosmetics to visual integration | **Placeholders for the model; all art deferred** | OD-R12, AUTH-PUBLIC-ARTWORK |
| OD-RW-18 | Referral-code privacy | Random opaque code, owner-only, not handle-derived / other | **Random opaque** | L-M8-17 |
| OD-RW-19 | Effect of M09 community takedown on granted points | No reversal in the classroom (labelled) / compensating reversal | **No automatic reversal in the classroom; decide with OD-R13** | OD-R13, X8 |
| OD-RW-20 | Schedule and scope-cut order | §6.3 order / other | **§6.3 order; never cut the points–growth separation or the approved values** | ROADMAP-SEQ-1 |
| OD-RW-21 | Pending review, fraud reversal and appeal in the classroom | Defer with a labelled pending state / minimal moderator pending-review queue via the existing role and COI | **Defer (B); minimal queue only under C** | OD-R07, R13 |
| OD-RW-22 | Presentation dataset rules (§11) | API-driven, operator-only, never in tests, removed by reset / other | **As §11** | EXT-003 |
| OD-RW-23 | Source documents | Keep outside the public repository, cited by identifier / commit a redacted copy | **Keep outside** (as instructed; any commit needs separate approval) | — |
| OD-RW-24 | Accepted-test adaptation approval (B/C) | Approve the exact list at the RW-B1 T0 (M10 precedent) / other | **Approve at T0, by exact list** | OD-RW-2 |

### Part D — Other open items carried unchanged

- The runbook W1 wording finding (M10 report §8.2).
- OD-M9-42; CR-012; FC-B2-1.
- Every item listed in §18.

## 20. Stop gate

The revised T0 is complete. **STOP for the owner's decisions** (Parts B and C). Not authorized:

- rewards implementation; application, schema, migration, fixture, test or payment changes;
- visual integration; deployment; external integrations;
- a PR or merge;
- committing the supplied source documents;
- any access to the owner's Windows installations, databases or backups.
