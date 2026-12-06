# RW-B1 implementation report (AUTH-RW-B1)

2026-12-06 (Beijing time).

**Status: ACCEPTED (ACC-RW-B1, 2026-12-06, Beijing time)** at exactly `1fe6fdc2b671d4e5c0c40ea6403308831b019e02`, for the fictional classroom prototype only. The earlier status line, "implemented and verified; presented for ACC-RW-B1; NOT ACCEPTED", is superseded.
- **Evidence:**
  - push CI `47635474169`;
  - the manual dispatch `47639980052`, all three jobs on attempt 1: Vitest 2591/2591 on Linux and Windows, Playwright 476/476, Windows smoke 42/42;
  - the owner's R1–R10, **83 helper assertions, 0 failures**, plus R1 and R10 PASS (WIN-RW-B1-EVID; `RW_B1_WINDOWS_RUNBOOK.md` §6).
- **Preserved:**
  - CR-012 (open) and CR-013 (classroom-only); L-RW-1…8; every inherited limitation;
  - the accepted D-RW-B1-1…4 dispositions, Info 1 (RW-B2 follow-up) and Info 2 (§2).
- **Not** production-security approval or deployment authorization.
- **After acceptance:** the documentation checkpoint `a452e3e` (push run `47644313637`) failed in windows-unit. This is the sixth Windows failure, recorded under L-M8-16 (`WINDOWS_CI_STABILIZATION_1.md` §6.3 item 6; `RW_B2_REPORT.md` §2). It is open and was not rerun. The run changed no application code.

- Branch: `claude/lucid-ramanujan-fy4zfd`. The stabilization disposition is the separate local commit `864ad64`; the RW-B1 implementation follows it.
- Design: `docs/engineering/RW_B1_T0.md` (finalized; ACC-RW-B1-T0).
- **Development-start exception:** RW-B1 started despite the failed pre-implementation checkpoints. This report does not declare any failed run successful, does not call the Windows instability harmless, and waives no regression requirement.
- **INDEPENDENT HUMAN REVIEW NOT PERFORMED — CR-012 OPEN; OPTIONAL FOR THE CLASSROOM REWARDS PROTOTYPE UNDER CR-013 — REQUIRED BEFORE REAL PUBLIC OPERATION.**

## 1. What was delivered

### 1.1 Data (fixture-v11)
- **Tables:** the 8 rewards tables of T0 §3.1:
  - `rw_policy`, `rw_journal`, `rw_coupons`, `rw_entitlements`;
  - `rw_equipped`, `rw_settings`, `rw_reads`, `rw_referral_codes`.
  - Counts: **71 managed fixture tables** and **75 database tables**; 24 named rewards indexes and triggers. All rewards objects carry the `rw_`/`rwg_` prefix (F1).
- **Journal:** append-only.
  - `seq` is contiguous (max + 1).
  - Every grant and spend has a UNIQUE effect key.
  - Earn rows carry growth = points; spend rows carry growth 0.
  - Balance and growth are separate sums. The balance can never go negative: a trigger checks it inside the same transaction.
  - Recipient profiles never hold rows.
- **Activation watermark (§3.2):** `rw_policy` carries `post_rowid_mark`, `comment_rowid_mark` and `settlement_rowid_mark`. A source row is eligible only if its rowid exceeds the mark.
  - On a fresh install and on reset, the marks are the seeded maxima (9, 5, 0).
  - On upgrade, they are the live maxima at migration.
  - `effective_at` is informational only:
    - fresh: `2026-11-20T17:00:00.000Z`;
    - upgrade: max(latest pre-existing source timestamp, demo-clock now); it is also recorded in the upgrade audit event.
  - `m11PolicyMarkProblems` checks the marks at seed, reset and upgrade.
- **Migration v10 → v11** (`upgradeFixtureV10ToV11`):
  - a verified `VACUUM INTO` backup, recorded in `meta` (`upgrade_v11_backup_*`);
  - leftover rewards tables refused;
  - every earlier row verified unchanged;
  - exactly one policy row;
  - coherence and mark checks;
  - rollback on any fault.
- **F2:** the four earlier closed-world predicates (v7–v10) skip exactly the objects owned by the rewards tables. The skip is by owning table, not by name: an `rw_`-named trigger on an earlier table is still reported (tested).
- **Reset:** restores the V11 set exactly (an empty rewards state, plus the policy row with the seeded marks).

### 1.2 Rules
- **Earning schedule (REWARD-010):** first post +30 (replaces the ordinary post award; one per account); post +10; comment +3; weekly participation +20 once per Beijing week; first settled visit +50 (replaces the ordinary award); settled visit +20; additive milestones at 5/10/25/50 eligible settlements (+50/+100/+250/+500).
- **Seven levels (REWARD-004):** at growth 0, 500, 1500, 3500, 7500, 15000 and 30000.
- **Objective community criteria (§4.1, C4):**
  - **Posts:** visible; screening passed; a minimum of 10 non-whitespace characters, or at least one media item; distinct normalized text.
  - **Comments:** visible; a minimum of 6 non-whitespace characters; not on one's own post; only the first eligible comment per (author, post).
  - **Daily caps:** 2 posts (the first post included) and 5 comments per account and Beijing day of `source_at`.
  - **Ordering:** a stable (source_at, kind, id) order; immutable grants; late-visible content competes only for the remaining capacity of its own day (L-RW-7).
- **Settlement awards (C5):** an award requires all of the following:
  - a payout settlement under `requester_confirmed`, `auto_window` or `moderator_payout`, with rowid past the mark;
  - `mock_payouts.amount_fen > 0`;
  - `visits.checked_in_at` set;
  - an append-only `visit_checked_in` audit event whose actor is the booking companion and whose detail names the booking.

  Both the requester login account and the companion earn independently. Nothing is inferred: a payout lacking evidence is excluded with a reason (`no_positive_payout`, `no_check_in`, `no_check_in_audit`). A release, a party cancellation (early or late), a moderator release, an unsettled visit and a check-in alone earn nothing. An accountless recipient earns nothing (L-RW-6).
- **Shop (C7, REWARD-002):**
  - **Atomic purchase:** one debit and exactly one coupon or entitlement in one `BEGIN IMMEDIATE` transaction, idempotent by `client_id`. The refusals are `insufficient_points`, `already_owned` and `idempotency_key_reused`, with no write.
  - **Coupons:** face value = 2 × points in fen (50 points = ¥1); never cash.
  - **Expiry (C3):** each coupon is individually valid for 90 days on the demo clock. Expiry is projected, not swept, and never changes the points balance.
- **Equip:** an owned cosmetic, or a reached level exclusive (`lv5_medal` neck, growth ≥ 7500; `lv7_hat` head, growth ≥ 30000); the slot must match; unequip deletes.
- **Referral codes:**
  - 10 characters from a 31-character alphabet with no ambiguous characters, generated by rejection sampling;
  - unique and immutable, created once by the first sync;
  - **S1-b:** the referral journey stays presentation-only (L-RW-4). Nothing is fabricated.

### 1.3 API
- **`GET /api/rewards/me`:** writes nothing. It returns:
  - balance, growth, level, the next threshold and the goal;
  - the coupon wallet, with the expired projection;
  - owned and equipped items;
  - the caller's own code (null until the first sync);
  - recent journal entries.
- **Write routes:** `POST /api/rewards/sync`, `/shop` (201, or 200 on replay), `/equip` and `/read`; `PUT /api/rewards/settings` (`expected_revision`).
  - Each is generation-bound: a missing or malformed `X-Expected-Generation` gives 400 before any read; a stale one gives 409 `viewer_changed`.
  - Each body has exact keys, including `expected_viewer`.
  - Inside the write transaction, the store first calls a synchronous revalidator. It compares the live session object, the reset epoch, the generation token and the acting account against the identity resolved after the body read. Any change gives 409 and no row.
- **`POST /api/ops/rewards/reconcile`:** reconcile-all behind the unchanged `operatorGeneration` guard; the body must be exactly `expected_context`.
- **Notification centre:** `category=rewards` lists the caller's journal with a `seq` cursor, and the summary carries `rewards_unread`. The `/read` cursor never moves backwards, never moves past `through_seq` or the caller's own highest entry, and leaves concurrently created entries unread (C8).
- **Badge (OD-RW-6 V1, C1):** additive `level_badge` in the M09 author projection (`authorOf`), read live.
  - It is visible by default and hidden on the next read after `badge_visible = false`.
  - It is absent wherever M09 already hides the author (blocks, both ways).
  - It never carries points, history or codes, and is never an input to discovery, booking, moderation or enforcement (I-21).

## 2. Interpretations and deviations for owner decision

| Id | Item | Reason |
|---|---|---|
| D-RW-B1-1 | A post **held** by screening and then **approved** by a moderator counts as having passed screening. Criterion: `outcome = 'pass'`, or an `approve` content decision at or after the revision. Its source time stays the post's `published_at`, so it competes only for its own day's remaining capacity. | The T0 late-approval case (C4) is otherwise unreachable: an approved held revision keeps its `hold_review` outcome |
| D-RW-B1-2 | `level_badge` is the **level number** (1–7) or `null`, not a localized name string. | A 1:1 index into the fixed level-name list; it discloses no more than the name. The bilingual name is rendered by the RW-B2 client. Owner may require the name string instead |
| D-RW-B1-3 | The `effective_at` at upgrade can be later than the demo-clock now. With live data dated in the future (the M07 demo clock), it equals the latest source timestamp. | Informational only (§3.2); eligibility is decided solely by the rowid marks |
| D-RW-B1-4 | Reset has **no pre-check of rewards coherence**. A committed orphan debit already refuses open, so the application, and therefore its reset, cannot start on such a database. | The same pattern as M07–M10 |

No source-table schema was changed. No payment, settlement, ledger, booking, visit or enforcement file was changed.

**Owner dispositions (AUTH-RW-B1-FINAL-VERIFICATION, 2026-12-06, Beijing time).** D-RW-B1-1…4 are accepted with these conditions. This is not final ACC-RW-B1.
- **D-RW-B1-1:** moderator approval must correspond to the eligible **current** post revision. The implemented criterion joins the current revision (`r.rev = p.current_rev`) and requires an `approve` decision at or after that revision's creation.
- **D-RW-B1-2:** the numerical level identifier is an **internal API representation**. RW-B2 must render the approved localized level names.
- **D-RW-B1-3:** `effective_at` remains **informational only**. Eligibility is decided solely by the rowid marks.
- **D-RW-B1-4:** reset is **not** represented as a recovery mechanism for an incoherent database.
- **Info 2:** the recorded guest badge visibility is accepted, subject to all six V1 constraints (C1).
- **Info 1:** a bounded follow-up is recorded for RW-B2 (§6). It is not authorization to modify the RW-B1 checkpoint.
- **L-RW-8:** accepted as a **classroom-only runtime dependency**. The watermark regression tests are preserved on both operating systems (Linux and the hosted Windows unit job). No general SQLite rowid-preservation guarantee is claimed.

## 3. Watermark verification (mandatory; L-RW-8)

**Result: the watermark holds under every supported procedure; no correction is needed.**
- **Runtime:** Node.js 24.22.3 with its bundled SQLite 3.54.1 (Linux). Hosted Windows CI runs the same tests on the `.nvmrc` runtime.
- **Tests:** `tests/integration/rw-watermark.test.ts` (5 tests). Each case uses rows created after activation, a rowid gap left by a deleted row, and rows that follow the gap.

| Procedure | Check |
|---|---|
| `VACUUM INTO` backup | The backup file itself carries the same marks and classifies every source row identically |
| Restoration | The backup file is copied over `demo.sqlite` while the server is stopped, then opened: identical classification, and a new post is still eligible and earns |
| Close and reopen | Identical classification |
| Reset | Marks 9/5/0; every seeded row pre-activation; new rows past the marks, even with the host clock before the seed watermark; the classification survives `VACUUM INTO` and reopen after the reset |
| Deleted seed row (gap) | The gap is preserved by `VACUUM INTO` and reopen; the next row takes the next rowid |
| Migration v10 → v11 | Marks = the live maxima (11/7/1). Rows existing at migration never earn, including a completed payout settlement. Later rows earn whatever their timestamp. The pre-upgrade `VACUUM INTO` backup holds the same rowids. Restoring that backup and upgrading again yields the same marks |

**Residual dependency (L-RW-8, updated):**
- SQLite documents that `VACUUM` may change the rowids of tables without an explicit `INTEGER PRIMARY KEY`. The observed preservation is therefore a property of the pinned runtime, verified by these tests, not a documented guarantee.
- These tests run in every Linux and hosted Windows CI run, so a runtime change that broke the preservation would fail them before acceptance.
- The application still never vacuums in place.

## 4. Accepted tests and allowlist

- **Accepted-test edits:**
  - exactly the **104 Appendix A lines in 23 files** (count 71), plus the **10 support-helper lines in 5 files** and the **four i18n reset strings**;
  - compared file by file with the approved T0 dry-run diff: **identical in all 29 files**.
- **Allowlist (§11):** every changed file is on it.
  - `src/server/routes/messages.ts`, `src/server/operator-generation.ts`, workflows, `package.json` and the lockfile: unchanged.
- **New tests (79):**

| File | Tests |
|---|---|
| `tests/unit/rw-domain.test.ts` | 15 |
| `tests/integration/rw-earning.test.ts` | 22 |
| `tests/integration/rw-schema.test.ts` | 15 |
| `tests/integration/rw-api.test.ts` | 16 |
| `tests/integration/rw-watermark.test.ts` | 5 |
| `tests/integration/rw-migration.test.ts` | 6 |

- **New support:** `tests/support/rw.ts`, `tests/support/rw-race-worker.ts`, `tests/support/m11-fixture-v10.ts`.
- **Coverage of T0 §7.1:**
  - C2, C3, C4 (caps, Beijing boundary, stable order, late approval, weekly late reconciliation);
  - C5 (all three bases; restriction and verification changes; accountless recipient; release, cancellation, moderator release, unsettled, check-in alone; missing audit evidence; milestones);
  - C6 (header 400/409; persona switch, A → B → A, logout, login and reset during the body read; an in-transaction epoch change; GETs leave `total_changes` unchanged; OPS reconcile refused without the operator generation);
  - C7 (worker-thread race, fault injection after the debit and after the issue, cross-table reuse, orphan debit refuses open);
  - C8; Q8 (host clock before and at the seed watermark);
  - watermark persistence; migration (live data, byte-identical rollback at each hook, backup, leftovers, F1, F2); the §2.5 probes as permanent tests.

## 5. Verification evidence

| Check | Result |
|---|---|
| Typecheck (`tsc --noEmit`) | **pass** |
| Vitest (full) | **2591/2591** (2512 accepted, including the 104 adapted lines, + 79 new) |
| Build | **pass** |
| `npm audit --omit=dev --audit-level=high` | **0 vulnerabilities** |
| Playwright (full, local; Chromium 1243 through `PW_CHROMIUM_PATH`, the B1-L1 precedent, not the exact pinned browser) | **476/476** (14.2 min) on the final code, after the review fix. An earlier run was stopped at about 150/476 because it started before the fix; it is not counted |
| Hosted CI, push | Run `47635474169` on `1fe6fdc`, attempt 1, **success**: Linux Vitest 2591/2591, build, audit 0, Playwright 476/476; Windows unit 2591/2591 and build; smoke skipped (push) |
| Hosted CI, manual dispatch (AUTH-RW-B1-FINAL-VERIFICATION, exactly one) | Run `47639980052` on `1fe6fdc` (`head_sha` verified), attempt 1, **success**, all three jobs: Linux Vitest 2591/2591, audit 0, Playwright 476/476 (13.0 min); Windows unit 2591/2591 and build; **Windows smoke 42/42**. No rerun |

**Hosted CI note (AUTH-RW-B1-FINAL-VERIFICATION).** The passing push and dispatch runs on `1fe6fdc` do **not** resolve N51, FC-B2-1 or the earlier Windows timing instability. All five earlier Windows failures and every unresolved finding stay in the record.

No client file other than the four reset strings changed. The M09 notification-centre rewards chip stays as accepted; RW-B2 is not authorized.

## 6. Review

One focused independent AI code and security review, performed by an AI agent and read-only. It does not substitute for the independent human review (CR-012).
- **Scope:**
  - the domain, store and routes;
  - the V11 schema, triggers and coherence;
  - the upgrade, F2 predicates, reset and seed;
  - the OPS reconcile, the badge projection and the notification centre;
  - checked against T0 §3.2 and §4.
- **Result: no Critical, High or Medium finding.** Verified correct:
  - the generation-bound write path, with in-transaction revalidation;
  - no account taken from the body (no IDOR);
  - GETs free of writes;
  - the journal, balance and single-debit guards;
  - idempotent replay;
  - rowid-only eligibility;
  - the C5 evidence;
  - I-21 (no `rw_*` read by enforcement, and no enforcement table read by rewards);
  - the badge only inside already-authorized projections;
  - the forward-only, clamped cursor;
  - no SQL injection;
  - no forbidden file changed.

| Id | Finding | Disposition |
|---|---|---|
| Low 1 | The duplicate-text rule compared against the *current* revision of earned posts. An author could edit an earned post and then post its original text again for +10 (within the daily cap) | **Fixed:** the comparison includes every revision of each earned post. Regression test `review Low 1` (fails on the previous code, passes after) |
| Info 1 | A comment keeps its award eligibility if its parent post is later deleted or removed, while the comment row stays `visible` | Recorded; matches §4.1, which sets no parent-post condition. **Owner disposition (AUTH-RW-B1-FINAL-VERIFICATION): a bounded RW-B2 follow-up.** An ungranted comment reward must require an eligible, visible parent post at grant time. Points already granted are not reversed. This is not authorization to modify the RW-B1 checkpoint, which stays unchanged |
| Info 2 | `level_badge` is also projected to guests where M09 lets a guest read the post | Recorded; consistent with V1 "visible by default" (OD-RW-6); the owner's hide applies to every viewer |

## 7. Limitations

- **L-RW-1 … L-RW-7:** unchanged (T0 §13).
- **L-RW-8:** verified as in §3, with the residual runtime dependency recorded there.
- **Inherited and still binding:**
  - FC-B2-1; N51; L-M8-16; L-B2-2; B1-L10/B1-L11; L-M9-5; L-M8-17;
  - O-05/O-06; O-07; M01 AC8 PENDING; OD-M9-42;
  - D-M10-B2-2, L-M10-B3-3 and L-M10-B3-4 conditional; N131–N134 deferred;
  - OD-R05, OD-R10 and the P1 review pending; REWARD-001…013 preserved;
  - CR-012 open; the 30 s Windows default; all others.

## 8. Not done (not authorized)

- RW-B2 frontend; RW-B3 enrichment; visual integration;
- checkout redemption; payment changes; functional referral registration;
- deployment; a PR or merge; reruns;
- owner Windows verification of the v10 → v11 migration (a separate owner step): runbook `RW_B1_WINDOWS_RUNBOOK.md` (R1–R10), with the helper script `rw-b1-owner-check.mjs`. Neither changes the RW-B1 implementation.

No owner Windows installation, database or backup was accessed. **STOP for ACC-RW-B1.**
