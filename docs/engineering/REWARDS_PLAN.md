# Rewards foundations and demo enrichment — T0 report and proposed plan

**Status:** T0 under AUTH-REWARDS-T0 (2026-12-06, Beijing time). **Planning only. Every rule, value, schema and batch below is a PROPOSAL awaiting owner decision (§16).** No rewards implementation, application, schema, fixture or test change is authorized. This file and the governance records are documentation only.

ROADMAP-SEQ-1 step 3 ("rewards foundations and demo enrichment") follows M10 (complete, MERGE-M10) and comes before comprehensive visual integration, controlled classroom deployment and the M11 freeze.

---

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

## 4. Previously approved requirements and decisions

**Rewards are not part of the approved PR baseline.** PR-001…PR-049 contain no points, loyalty, coupon, referral or user-code requirement (`docs/master/01_…`–`07_…` and `10_…` searched). `M09_PLAN.md` §L: "Rewards: not part of the approved PR baseline. Build only under a separate authorization". Everything that exists is a contract, an invariant or a sequencing decision:

| ID | Source | Approved content | Status |
|---|---|---|---|
| AUTH-M09-PLAN (owner requirement) | Decision log 2026-12-03 | In-app notifications in four categories, including **rewards**, with a forward-compatible contract | Approved; rewards producer not built |
| OD-M9-30 | `M09_PLAN.md` §F.1, §K | Rewards category contract only; reserved kinds points, level, referral, coupon, expiry | Approved (ACC-M09) |
| OD-M9-46 | `M09_PLAN.md` §L | Post-M09 sequencing; no rewards requirement cancelled | Closed as superseded by ROADMAP-SEQ-1 (OD-M10-32) |
| ROADMAP-SEQ-1 | Decision log 2026-12-04 | M10 → **rewards foundations and demo enrichment** → visual integration → controlled classroom deployment → M11 | Binding |
| OD-M10-27 | `M10_PLAN.md` §F.3, §K | Rewards compatibility through stable dedup keys only; **enforcement, signal and appeal events are never reward or penalty inputs** (I-21) | Approved as recommended at ACC-M10-PLAN; "detailed rewards decisions remain separate". Later status records list it as **open** (§5.1) |
| OD-M10-32 | `M10_PLAN.md` §K | OD-M9-46 closed as superseded by ROADMAP-SEQ-1; no M10 or rewards requirement cancelled | Approved at ACC-M10-PLAN; later listed as **open** (§5.1) |
| I-21 | `M10_PLAN.md` §D | Enforcement, signal and appeal events never earn or deduct rewards; "to be confirmed by the rewards milestone"; test N130 | Approved invariant; confirmation pending (OD-RW-11) |
| M10 §L.2 | `M10_PLAN.md:698` | Rewards foundations consume the §F.3 event keys and the reserved category; **decide whether reviews or completed recurring visits earn anything** | Open question (OD-RW-3) |
| EXT-001…005 | `08_ROADMAP_OPEN_ITEMS.md` §8.6 | Approved future requirements, not implementation authorization. The demo-enrichment candidates are EXT-002 (instant demo accounts), EXT-003 (expanded population, **a separate presentation dataset never loaded by tests**) and EXT-005 (notification banners) | Each needs its own authorization |
| OD-M10-12 / O-07 | `M10_PLAN.md` | No public or companion-facing client reputation; O-07 open for real operation | Binding (constrains level visibility) |
| PR-037 / O-01 | Requirements | Platform fee payer and rate unresolved; no hard-coded margin in the mock ledger | Binding (constrains monetary coupons) |
| L-M7-8 | `M07_PLAN.md` (line 320; L-M7-8) | Settlement is final in the demo: no clawback, no reopening | Binding (constrains reward reversal) |
| AUTH-PUBLIC-ARTWORK | Decision log 2026-12-06 | Approved artwork only, added during visual integration; obsolete AI-generated logos and mascots prohibited | Binding (constrains badges) |

**"User codes":** no approved or recorded requirement defines them. The nearest artefacts are the reserved `referral` kind and the M08 opaque member handle (`mb-<16hex>`, social projections only), which is **not** a shareable user code. The meaning needs an owner decision (OD-RW-8).

## 5. Unresolved requirements

### 5.1 OD-M10-27 and OD-M10-32: status discrepancy

`M10_PLAN.md` §K records both as approved as recommended at ACC-M10-PLAN (2026-12-04). Every later status record (ACC-M10-B3, ACC-M10, MERGE-M10) lists them as **open**. The consistent reading is:

- the **M10-side contract** is approved and delivered (dedup keys; enforcement excluded; the sequence);
- the **rewards-side decisions** it defers are open.

Those deferred decisions are: what earns, how much, who owns points, visibility, coupons, referrals, expiry, and confirming I-21. This plan proposes them as OD-RW-1…14. **Recommendation (OD-RW-1):** record OD-M10-27 and OD-M10-32 as closed once the owner disposes of OD-RW-2…7 and OD-RW-11.

### 5.2 Other open items

Rule set and values; owner of points for manager-acted bookings; visibility; coupons (monetary or not); referral and user codes; expiry; the review incentive; enforcement interaction; the scope of "demo enrichment"; the review basis (the CR-012 analogue); the owner Windows verification.

## 6. Dependency assessment

| System | Relevant fact (repository) | Consequence for rewards |
|---|---|---|
| **Mock payment / ledger (M06–M07)** | `ml_insert_guard` requires `amount_fen = bookings.amount_fen` for both charge and release. `mpo_insert_guard` requires the payout amount to equal the booking amount and the payee to be the companion. All money tables are append-only. Price is 2000–50000 fen in multiples of 100 | **Any monetary discount or coupon changes accepted M06/M07 triggers** and the payment path where the Windows payment HTTP 500 (**FC-B2-1**) is unresolved. PR-037 (fee payer) is also unresolved. → **Recommend no monetary effect in this phase** |
| **Booking** | `bookings.status` ∈ pending/confirmed/void/cancelled; `requester_account_id` is the payer (self or manager) | The requester account is the natural owner of requester-side points (OD-RW-5) |
| **Visit and settlement (M07)** | `visit_settlements.outcome` ∈ release/payout. `PAYOUT_BASES = requester_confirmed, auto_window, moderator_payout`. One settlement per booking, final, append-only. No clawbacks | **A payout settlement is a final, idempotent "visit completed" fact.** Earning only on it means **no reward reversal is ever needed** |
| **Cancellation / refund** | Cancellation and pre-visit outcomes settle as `release` (the mock refund equivalent) | `release` never earns. Rewards need no cancellation or refund hook |
| **Dispute / moderation (M07, M10)** | A disputed visit settles only after a moderator decision (payout or release) | Earning waits for final settlement automatically. Moderators gain no reward power |
| **Enforcement (M10)** | Restrictions, signals and appeals; I-21 | Never an input. Restrictions neither earn nor deduct (OD-RW-11) |
| **Reviews (M10)** | Double-blind; sealed until release; held or removed by moderation; I-18 forbids notices revealing a sealed review | Rewarding reviews risks incentivized or biased reviews and seal inference. **Recommend: reviews earn nothing** (OD-RW-3) |
| **Recurring plans (M10)** | Each instance is a normal booking | Covered by the completed-visit rule; no bonus recommended |
| **Notifications (M09/M10)** | Four categories; services and account notices have read state; rewards reserved | Under architecture R-A, rewards items are projected read-only with **no read state** (`rewards_unread` stays 0) |
| **Identity / session (M08 Option B)** | Every account read and write goes through `liveIdentity`; writes need `X-Expected-Generation` and `expected_viewer` | The rewards read uses `liveIdentity` and echoes `viewer`. R-A adds no write |
| **Demo clock** | Settlement times use the demo clock | Item dates follow the demo clock. Expiry is excluded |
| **Demo reset / migration** | Reset restores fixture-v10 with per-set checksums; v9→v10 upgrade path | **R-A: no reset, migration or checksum change** (derived data). R-B: fixture-v11, a new table set, a v10→v11 migration |
| **Accepted tests** | 80 `fixture-v10` occurrences in 25 test files; M10's comparable change needed 161 accepted-test edits | R-B would need a large approved adaptation list (dry run at its T0). R-A needs at most one (`m09.spec.ts:246`, OD-RW-9) |
| **Windows** | FC-B2-1 open; 30 s default; L-B2-2 | R-A avoids the payment path entirely |

## 7. Proposed smallest coherent implementation

### 7.1 Architecture options (OD-RW-2)

| | **R-A: read-side projection (recommended)** | R-B: persisted rewards ledger |
|---|---|---|
| Storage | None. Points and level are **derived** from final payout settlements | New append-only `reward_entries` and a per-account read cursor; fixture-v11 |
| Migration / reset | None; fixture-v10 unchanged | v10→v11 migration with backup and rollback; new reset set and checksum |
| Accepted-test impact | 0–1 line (OD-RW-9) | Large (estimated tens to over a hundred; exact list from a T0 dry run) |
| Supports | Points, levels, rewards history, the rewards category in the centre | Also unread state, redemption, coupons, referral codes, expiry |
| Idempotency | By construction (a pure function of append-only facts) | `dedup_key UNIQUE` consuming the §F.3 keys |
| Risk | Low; read-only | Higher; new write paths, migration, Windows runbook |

**Recommendation: R-A for this phase.** R-B is described in §9.2 only so that the owner can choose it. It would get its own T0.

### 7.2 Proposed rules (R-A; all values PROPOSED, illustrative)

| Rule | Proposal |
|---|---|
| Earning event | A booking whose `visit_settlements.outcome = 'payout'` (any payout basis) |
| Earners | (a) `bookings.requester_account_id` as `requester`; (b) `bookings.companion_account_id` as `companion`. Each earns once per booking |
| Points | `RW_POINTS_PER_VISIT = 10` (PROPOSED) |
| Nothing earns | release, void, cancelled, pending or unsettled bookings; reviews; messages; community activity; favorites; plan creation; enforcement, signals and appeals (I-21) |
| Deductions | None. Points never decrease (no clawbacks; I-21) |
| Levels | Derived from the total. PROPOSED thresholds 0 / 30 / 100 → L1 / L2 / L3, with neutral bilingual labels (for example 起步 / 常伴 / 守望; Starter / Regular / Steadfast). No artwork (visual integration) |
| Redemption, coupons, referrals, expiry | **None in this phase** (designed, not built; OD-RW-7, OD-RW-8) |
| Effect on the product | **None.** Rewards never change price, the ledger, payouts, discovery order, matching, eligibility, enforcement, review visibility or any permission |

### 7.3 Proposed API (R-A)

`GET /api/me/rewards` (account only; a guest gets 401 `login_required`; identity through `liveIdentity`):

```
{ viewer, rules_version: 'rw-1', total_points, level: { id, threshold, next_threshold|null },
  items: [ { kind: 'visit_completed', role: 'requester'|'companion', points, date_local, booking_ref|null } ]  // newest first, ≤ 100
}
```

- `booking_ref` is present only while `bookingViewFor(actor, booking)` currently allows the viewer to read the booking (the I-4 pattern). Otherwise it is null. A revoked manager keeps the points but loses the link.
- Items carry **no** recipient, companion, counterpart, handle, price, address, review or settlement-basis field.
- The endpoint takes no target parameter. Nobody can read another account's rewards: no OPS, moderator or public projection.

Notification centre (if OD-RW-9 = enable): the rewards category lists the same items via the same projection (I-18 pattern: one projection for list and count). `rewards_unread` stays `0` under R-A.

## 8. Proposed client (R-A, current visual system)

- 我 → **奖励 / Rewards** screen: total, level, progress to the next level, history list and a plain-language rules note ("仅为课堂演示，无现金价值 / classroom demo only, no cash value").
- The notification centre's 奖励 chip is enabled per OD-RW-9.
- Bilingual; 375 and 1280 px; `data-testid`s; scoped styles; no restyle of accepted screens; no badge artwork.

## 9. Schema and migration

### 9.1 R-A (recommended)

**No schema, fixture, migration or reset change.** Fixture-v10, its checksums and the v9→v10 path are unchanged. The rules live in `src/domain/rewards.ts` as constants with `rules_version`.

### 9.2 R-B (only if chosen; sketch for decision)

- `reward_entries`:
  - `id rw-<hex16>`; `account_id` (an account persona); `kind` ∈ (`visit_completed`);
  - `booking_id`; `role`; `points > 0`; `dedup_key UNIQUE` (`visit_completed:<booking>:<role>`); `rules_version`; `at`;
  - STRICT, append-only, deleted only under the reset lock;
  - insert guard: a payout settlement exists, the account matches the role, and the points match the rules version.
- `reward_reads (account_id PK, read_through_at)`.
- Later kinds (coupon, referral, expiry) need their own decisions.
- Migration v10→v11: the seven-step pattern of `upgradeFixtureV9ToV10` (backup, fingerprint, checksums, apply, backfill from existing payout settlements, closed-world verification, audit). Reset set V11. An accepted-test adaptation list from a disposable dry run at its T0. An owner Windows migration rehearsal.

## 10. Affected interfaces and proposed file allowlist (R-A)

| Batch | Files |
|---|---|
| RW-B1 | new `src/domain/rewards.ts`, `src/store/rewards.ts`, `src/server/routes/rewards.ts`; `src/server/app.ts` (mount only); `src/store/notification-center.ts` and `src/server/routes/notification-center.ts` (rewards item listing only, if OD-RW-9 = enable); new tests `tests/unit/rw-domain.test.ts`, `tests/integration/rw-*.test.ts`; governance docs and `docs/engineering/REWARDS_B1_REPORT.md` |
| RW-B2 | new `src/client/screens/Rewards.tsx`, `src/client/rewards.ts`; `src/client/App.tsx` and `src/client/router.ts` (route only); `src/client/screens/Me.tsx` (entry link); `src/client/screens/NotificationCenter.tsx` (chip, if enabled); `src/client/i18n.ts` (new keys; the `m9.n.rewardsSoon` text retained or retired per OD-RW-9); `src/client/styles.css` (scoped); new `tests/e2e/rw.spec.ts` (with `@smoke` tags); the single approved line in `tests/e2e/m09.spec.ts:246` if OD-RW-9 = enable; runbook and report |

**Excluded from every batch:** `schema.ts`, `fixture.ts`, `db.ts`, `upgrade.ts`, `reset.ts`, `bookings.ts`, `visits.ts`, `enforcement.ts`, `reviews.ts`, every money path, dependencies and the CI workflow.

## 11. Security and privacy invariants (proposed)

| ID | Invariant | Test |
|---|---|---|
| RW-I-1 | Rewards are derived only from final payout settlements; never from release, void, cancel, pending or unsettled states | N-RW-1…4 |
| RW-I-2 | Each (booking, role) contributes exactly once; repeated reads are identical (idempotent by construction) | N-RW-5 |
| RW-I-3 | Enforcement, signal, appeal, review, message and community events never earn or deduct (confirms I-21) | N-RW-6, 7 |
| RW-I-4 | Rewards never change any money row, price, payout, discovery order, eligibility, enforcement or permission. Every M06/M07 money-table and fixture checksum is unchanged across a rewards read | N-RW-8 |
| RW-I-5 | Own account only. A guest gets 401; no target parameter; no OPS, moderator, public, companion-profile or discovery projection exposes points or levels | N-RW-9…11 |
| RW-I-6 | Items carry no counterpart identity, recipient, handle, price, address, review or settlement basis. `booking_ref` only while `bookingViewFor` allows it now | N-RW-12, 13 |
| RW-I-7 | Identity: `liveIdentity` with reset-epoch and generation checks; the response echoes `viewer`; a persona switch or reset never shows another account's rewards (the client discards stale responses) | N-RW-14; E-RW |
| RW-I-8 | No sealed-review, report, reporter or signal inference through rewards (I-18): reviews never earn | N-RW-7 |
| RW-I-9 | The UI states "classroom demo only, no cash value". No real currency, payment or external effect | E-RW |

## 12. Test strategy

- **Unit (domain):** rules table, level thresholds and boundaries, the rules version, pure-function determinism, exclusion of every non-payout outcome and basis combination.
- **Integration (API):**
  - Full chains through the existing API with the OPS demo clock: confirm → visit → settlement, for each payout basis (requester-confirmed, auto-window, moderator payout after dispute) and each release path (cancel, pre-visit, moderator release).
  - Manager-acted bookings, including after revocation (points kept, `booking_ref` null).
  - A restricted account (earning unchanged; I-21).
  - Guest 401; the identity-change and reset-epoch paths; the money-table checksums unchanged; the notification-centre projection consistency.
- **Negative and privacy:** N-RW-1…14 above, plus a static leak scan of the response for forbidden keys (the existing privacy-test pattern).
- **Browser:** zh/en × 375/1280. The rewards screen in empty and earned states; the centre chip; the stale-identity discard; no layout overflow (the E8 lesson).
- **Regression gates:** typecheck and build; the full Vitest suite (2512 plus new); the full Playwright suite (476 plus new); Windows unit, plus Windows smoke on the single manual dispatch. **Accepted tests are not edited** except the one line approved under OD-RW-9, if chosen.
- **CI procedure (normal):** push CI on every push; one manual dispatch per implementation batch for Windows smoke; no push while a mandatory run is active.

## 13. Approved versus proposed

| Item | Status |
|---|---|
| A rewards category exists in the notification centre; reserved kinds | **Approved** (OD-M9-30) |
| Rewards follow M10 and precede visual integration | **Approved** (ROADMAP-SEQ-1, OD-M10-32) |
| Enforcement, signal and appeal events are never reward inputs | **Approved** (I-21, OD-M10-27), confirmation proposed (OD-RW-11) |
| Consume stable dedup keys / idempotent consumption | **Approved** (OD-M10-27); R-A satisfies it by derivation |
| EXT-002/003/005 as demo-enrichment candidates | **Approved future requirements**, not authorization |
| Everything in §7–§12 and §14 (architecture, rules, values, levels, API, screens, invariants, batches) | **PROPOSED** |
| Coupons, referrals, user codes, expiry, redemption | **Not approved and not proposed for this phase** (OD-RW-7, OD-RW-8) |

## 14. Proposed batches, acceptance criteria and exclusions

**RW-B1: domain, projection and API (no UI).**

- AC: the §7.2 rules and the §7.3 API exactly; RW-I-1…8 tested; no schema, fixture or migration change (fixture checksums identical); Vitest all pass (2512 accepted unchanged); push CI passes.
- Stop for ACC-RW-B1.

**RW-B2: bilingual client and verification.**

- AC: the §8 screens; the centre per OD-RW-9; E2E zh/en × 375/1280; full Playwright passes with accepted tests unchanged (except the OD-RW-9 line); Windows smoke passes on one dispatch; a focused AI code and security review; an owner runbook (OD-RW-13); a guided demo path in which one visit is completed live with the OPS demo clock and the rewards screen updates.
- Stop for ACC-RW-B2, then the owner Windows check and final ACC-RW.

**RW-B3: demo enrichment (optional; separately decided, its own T0).** Candidates:

- EXT-003: a presentation-only dataset or scenario builder, operator-only and isolated-demo-only, **never loaded by tests**, driving the existing API so that completed visits and rewards exist for the presentation;
- EXT-002: instant demo accounts;
- EXT-005: in-app banners.

Each is a separate owner choice (OD-RW-10).

**Explicit exclusions (all batches):**

- monetary coupons or discounts; any change to the ledger, payouts or price;
- redemption; referral or user codes; expiry;
- points for reviews, community activity or messages;
- public or counterpart-visible levels or badges; any ranking or matching effect;
- badge or mascot artwork;
- schema, fixture or migration changes (under R-A);
- comprehensive visual integration; deployment; external integrations; real currency;
- access to the owner's Windows installations, databases or backups.

## 15. Dependencies on comprehensive visual integration

- The rewards screen and the centre chip are built in the current visual system. Visual integration restyles them; no API or authorization change is expected.
- Level badges, mascot and illustration use **only the approved artist artwork** (AUTH-PUBLIC-ARTWORK) and are deferred to visual integration. The obsolete AI-generated logos and mascots are prohibited.
- Level names and the "no cash value" wording are copy decisions that visual integration may refine.
- Banners (EXT-005), if built, follow the visual integration design.
- The D-M10-B3-2 and L-M10-B3-2 visual items stay with visual integration; rewards add nothing to them.

## 16. Owner decisions required (recommendations in bold)

| ID | Decision | Options | Recommendation |
|---|---|---|---|
| OD-RW-1 | Status of OD-M10-27 and OD-M10-32 (§5.1) | Close once OD-RW-2…7 and 11 are disposed / keep open | **Close on disposition** |
| OD-RW-2 | Architecture | R-A derived projection / R-B persisted ledger, fixture-v11 | **R-A** |
| OD-RW-3 | What earns | (a) final payout settlements only / (b) plus released reviews / (c) plus a recurring bonus | **(a)**; reviews earn nothing |
| OD-RW-4 | Values and levels | 10 per visit; L1/L2/L3 at 0/30/100; neutral labels (§7.2) | **Approve as PROPOSED illustrative values** |
| OD-RW-5 | Owner of requester-side points | Requester (payer) account, aggregated across recipients / per (manager, recipient) | **Requester account** |
| OD-RW-6 | Visibility | Private to the owner only / visible to counterparts / public | **Private only** (OD-M10-12, O-07) |
| OD-RW-7 | Coupons | Designed, not built / non-monetary demo coupons (needs R-B) / monetary discount (changes M06/M07 ledger triggers; PR-037; FC-B2-1) | **Designed, not built** |
| OD-RW-8 | "User codes" | Define the meaning (referral or invite code? shareable member code?) / designed, not built / build (needs R-B and a privacy review: identity correlation, L-M8-17) | **Owner defines the meaning; designed, not built this phase** |
| OD-RW-9 | Notification centre rewards category | Enable the listing (one approved accepted-test line, `m09.spec.ts:246`) / keep reserved (zero edits; rewards only on the 我 screen) | **Enable, with that single approved adaptation** |
| OD-RW-10 | Demo-enrichment scope | (a) none beyond a live guided completion / (b) EXT-003 presentation scenario builder in RW-B3 / (c) EXT-002 / (d) EXT-005 | **(a) for RW-B1/B2; decide RW-B3 separately** |
| OD-RW-11 | Enforcement interaction (I-21 confirmation) | Earning unaffected by restrictions, no penalty points, screen visible while restricted / suspend earning while restricted | **Unaffected; confirm I-21** |
| OD-RW-12 | Review basis | A CR-012-style classroom-only basis (independent human review optional for the classroom prototype, mandatory before real operation) / mandatory now | **Classroom-only basis, as a new CR, never extended** |
| OD-RW-13 | Owner Windows verification | A reduced owner runbook (no migration under R-A; about 5 steps in a new sandbox) / full W1–W10 / none | **Reduced owner runbook** |
| OD-RW-14 | Authorization of RW-B1 | Separate AUTH-RW-B1 after these decisions | **Separate authorization** |

Also still awaiting owner disposition, unchanged by this plan: the runbook W1 wording finding (M10 report §8.2).

## 17. Risks and limitations (proposed)

- **R-A has no unread state:** `rewards_unread` stays 0 and items do not mark read. Accept for the classroom, or choose R-B.
- **Rules changes are retroactive under R-A** (derived). This is mitigated by `rules_version` and by fixing the rules for the classroom.
- **Incentive ethics:** points tied to completed visits could pressure companions or requesters in real operation. Classroom only; revisit before any real operation together with CR-012 and O-07.
- **An empty state in a fresh demo** (the fixture has no visits) until a visit is completed live or RW-B3 is built.
- **Still binding:** FC-B2-1 unresolved (L-B2-2, B1-L10, L-M8-16); D-M10-B2-2 conditional; L-M10-B3-3 and L-M10-B3-4 conditional; N131–N134 deferred; L-M9-1…9 (L-M9-5 OPEN); L3; L-M8-17 OPEN; L-B2-2 OPEN; B1-L10/B1-L11; O-05/O-06 OPEN; O-07; M01 AC8 PENDING; OD-M9-42; DR-M9-1…6; the historical screenshot inspection limitation; the runbook W1 wording finding; CR-012 open; the 30 s Windows default; every inherited limitation and deviation.

## 18. Stop gate

T0 is complete. **STOP for the owner's decisions OD-RW-1…14.** Not authorized:

- rewards implementation; application, schema, fixture or test changes;
- visual integration; deployment; external integrations;
- a PR or merge;
- any access to the owner's Windows installations, databases or backups.
