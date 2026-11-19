# M03 implementation report: order authoring, deterministic screening, simulated moderation

**Status (2026-11-19, Beijing time)**

| Item | Status |
|---|---|
| Batch 1 (T0–T3) | **FORMALLY ACCEPTED** by the owner, checkpoint `df11fc6` (`M03_BATCH1_REPORT.md`) |
| Batch 2 (T4–T5) | **FORMALLY ACCEPTED** by the owner, checkpoint `25e8268` (`M03_BATCH2_REPORT.md`) |
| Batch 3 (T6–T8) | **AUTHORIZED** 2026-11-19, **IMPLEMENTED**, **AWAITING OWNER REVIEW**. Not formally accepted. |
| M03 milestone as a whole | **NOT YET ACCEPTED** |
| M03 Windows owner checklist W1–W13 | **NOT PERFORMED** |
| Windows v2→v3 migration | **PENDING SEPARATE OWNER AUTHORIZATION**. The owner's Windows database was **not touched**. |
| M01 AC8 (physical projector) | **PENDING** |
| M02 | FORMALLY ACCEPTED and merged into `main` (PR #5, `7de46b49`) |
| M04 and later | **NOT AUTHORIZED** |
| Independent human review | **Not performed**. Optional under CR-004 (M03 only). |

Other facts:
- Branch: `claude/exciting-knuth-8z3v7p`, not merged; no PR opened.
- This is a local-only mobile web prototype of a *proposed* future WeChat Mini Program. It is not a working WeChat Mini Program.
- All data is fictional.

**Tested code checkpoint:** `0a06629`. No application code changes after it. T8 and any later commits are documentation only.

---

## 1. Implementation summary (T0–T8)

| Task | What was delivered | Batch |
|---|---|---|
| T0 | Recorded the Batch 1 authorization and status docs | 1 |
| T1 | Order field catalog and validation; two-tier deterministic screening (rules v1, `hold_review` / `hold_prohibited`); contact/private-data guard (OD-5), with two owner-review corrections | 1 |
| T2 | Order life cycle and transition table; `canReadOrder` / `canModifyOrder` / `checkCreateOrder`; `canModerate`; pure `decideCase` (prohibited is reject-only) | 1 |
| T3 | fixture-v3 schema: role grants, orders, screenings and moderation cases, with CHECKs and triggers that make a prohibited approval impossible. Verified v2→v3 upgrade with backup; 9-table atomic reset; transactional store operations with audit | 1 |
| T4 | Requester HTTP API `/api/orders…`; `/api/me` roles | 2 |
| T5 | Moderator HTTP API `/api/mod/cases…` with an explicit privacy projection. Plus the 413 correction | 2 |
| **T6** | Bilingual requester and moderator UI (§3) | **3** |
| **T7** | Playwright tests for the 19 required flows in zh-CN/en at 375/1280 px; test-only fixed clock; 24 real screenshots | **3** |
| **T8** | This report; the runbook M03 section (pending authorization); `M03_SECURITY_NOTES.md`; optional `M03_REVIEW_CHECKLIST.md` (NOT PERFORMED); AI-assisted `/code-review` and `/security-review`; status docs and decision log | **3** |

## 2. Commit inventory and changed files

**Batch 1:**
- T0 `e434927`, T1 `ed73f18`, T2 `25e4d96`, T3 `44d27aa`
- T1 corrections `0c7a200`, `d9e0ddc`
- Batch 1 documentation commits are listed in `M03_BATCH1_REPORT.md` §1 and §11.

**Batch 2:** T4 `a8852ff`, T5 `5403ff9`, 413 correction `ba40470`.

**Batch 3:**

| Commit | Content |
|---|---|
| `189f2aa` (T6) | `src/client/App.tsx`, `router.ts`, `i18n.ts` (+172 zh/en keys), `messages.ts` (`codeLabel`, `apiErrorMessage`), `order-form.ts` (new), `components/ActionConfirm.tsx` (new), `screens/Orders.tsx`, `OrderForm.tsx`, `OrderDetail.tsx`, `Mod.tsx`, `orderViews.tsx` (new), `screens/Me.tsx`, `styles.css`; `tests/unit/m03-client.test.ts` (29 tests) |
| `cc782e6` (T7) | `tests/e2e/m03.spec.ts` (11 tests × 2 languages × 2 viewports = 44); `tests/e2e/server.ts` (test-only clock); `src/server/main.ts` (optional `deps.now`, test-only); 24 PNGs in `docs/engineering/m03-screenshots/` |
| `0a06629` (review fix) | `src/client/live.ts` (403 is final); `OrderDetail.tsx` (close error not shown twice); `tests/e2e/m03.spec.ts` (+1 regression test × 4 = 4 browser tests) |
| T8 (this commit) | Documentation only (§12) |

- Batch 3 code diff `b5dc670..0a06629`: 18 files, +2300 / −17, plus 24 screenshots.
- **No new dependencies** (`package.json` and `package-lock.json` unchanged).
- **No existing M01/M02 or Batch 1/2 test was modified.**
- **No server route, store, schema, migration, screening or moderation policy change.** The only server-side change is the test-only `deps.now` passthrough in `startServer`.

## 3. Endpoint and UI behaviour, navigation

**APIs used (accepted in Batch 2, unchanged):**
- `GET /api/me` (`roles`)
- `GET /api/me/recipients` (`can_act`)
- `GET|POST /api/orders`
- `GET|PATCH /api/orders/:id`
- `POST /api/orders/:id/submit`
- `POST /api/orders/:id/close`
- `GET /api/mod/cases`
- `GET /api/mod/cases/:id`
- `POST /api/mod/cases/:id/decision`

**Routes (hash router, no new dependency):**

| Route | Screen | Back to | Notes |
|---|---|---|---|
| `#/orders` | E01 我的陪伴需求 / My companionship requests | 我的 | Own orders grouped 草稿 / 已发布 / 审核中 / 未通过 / 已关闭, with recipient name and relation, category, district, illustrative amount and status. Create action; live refresh; loading, empty, offline and denied states. |
| `#/orders/new` | E02 create | E01 | Eligible recipients from `/api/me/recipients` (`can_act`). Category tiles; 60/90/120/180 min; fixed/flexible schedule (start times 08:00–19:30, window bands); district; public/home; ¥20–¥500 *示例金额*; description with counter and privacy guidance. Save draft, or create-then-submit using the returned id and revision. |
| `#/orders/:id/edit` | E02 edit | E01 | Saving a submitted order rescreens it, and the button says so (`order-save-rescreen`). Read-only when `can_modify` is false. |
| `#/order/:id` | Order detail | E01 | Status, revision, fields, screening outcome and rule labels, moderation state and reason. Edit, submit and close only with `can_modify`. `useLive` ~3 s. |
| `#/mod` | MOD 审核台（模拟） | 我的 | Notice *模拟审核 · 非真实平台审核*. Open cases with category, relation, rule labels and severity; the acting moderator's recent decisions. |
| `#/mod/:caseId` | Case detail | MOD | Rules, severity, status, content (open cases only), reason picker, confirmation (`ActionConfirm`). **No Approve button for a prohibited case.** |

- **Entries under 我的:**
  - *我的陪伴需求* appears only when `/api/me/recipients` lists an entry with `can_act: true`.
  - *审核台（模拟）* appears only when `/api/me` `roles` contains `moderator`.
  - 小林 and 小陈 see neither entry.
  - The four main tabs are unchanged, and 发现 is still the placeholder.
- **Route safety:**
  - Ids must match `/^[a-z0-9-]{1,64}$/i`.
  - A malformed id shows the generic *无权访问或订单不存在 / No access or order not found* state and is never sent as typed.
  - Unknown route shapes fall back to 社区.
- **Codes to text:** every API code (status, category, area, place, schedule, band, outcome, rule, moderation state, severity, reason, case status, relation) has zh-CN and en labels. An unknown future code shows a neutral fallback that includes the code, for example *其他规则（R-FUTURE）*, *Other (new_code)* or *Unknown (archived)*. It never shows another code's explanation.
- The OPS `ConfirmDialog` (typed reset word) is unchanged. Moderation and close use the new `ActionConfirm`.

## 4. Security, authorization and privacy review

Details: `M03_SECURITY_NOTES.md`. Both reviews below are **AI-assisted** (Claude Code). **No independent human review was performed.**

| Review | Tool / performer | Scope | Result |
|---|---|---|---|
| `/code-review` (high effort) | Claude Code `code-review` skill, in session | `b5dc670..cc782e6` (T6 and T7) | 4 findings, listed below |
| `/security-review` | Claude Code `security-review` skill; one read-only general-purpose subagent | `origin/main...HEAD -- src` (all of M03) | **No findings at confidence ≥ 8**. 13 candidate areas examined and ruled out (security notes §2) |

**`/code-review` findings:**

| # | Severity | Finding | Outcome |
|---|---|---|---|
| 1 | important | `useLive` treated 403 as transient, so a moderator restricted or unverified while a case was open kept seeing cached case content | **FIXED** in `0a06629`. 403 is now final like 401/404. New browser test "a moderator who loses authority loses an already-open case screen" (×4); it failed before the fix and passes after. |
| 2 | nit | Order-detail error shown twice while the close dialog was open | **FIXED** in `0a06629` |
| 3 | nit | After 409 `stale_revision` the form/detail keeps its stale revision, so every retry fails with the same message until the user reloads or navigates | **NOT FIXED, unresolved** (§10 L2) |
| 4 | nit | Non-numeric budget input is sent as −1 and reported as "please fill in" instead of "invalid" | **NOT FIXED, unresolved** (§10 L3) |

**Policy note from the security review:** `conflict_of_interest` is author-only. This is recorded as an identified policy limitation (§10 L1). The approved rule was **not** changed.

**Limit of the security review:** the ≥ 8 confidence threshold is a filter. It is not a guarantee that no lower-confidence or unexamined risks exist.

## 5. Screening and prohibited-approval invariant evidence

| Layer | Evidence |
|---|---|
| Domain | `decideCase` takes severity only from the stored case; approve on non-review → `prohibited_not_approvable` (`order-rules.test.ts`) |
| API | Forged `severity`, `force`, `override`, `outcome` and nested objects → 409, no state or audit change (`mod-api.test.ts`) |
| Database | Table CHECK `NOT (severity='prohibited' AND decision='approve')`; severity-matches-screening and immutability triggers (`store-v3.test.ts`) |
| UI (T6) | `canShowApprove(k) = k.severity === 'review' && k.allowed_decisions.includes('approve')`; unit test: prohibited plus a wrongly supplied `approve` → hidden (`m03-client.test.ts`) |
| Browser (T7) | Seeded `mc-li-2` and fresh "想找人陪同就医" / "线下付款，别走平台" cases show no `case-approve`, and reject with a reason works. A contextual mention ("医生朋友推荐去公园散步") is approvable. |
| Mutation checks (T7) | Showing Approve for any open case made **2** browser tests fail. Disabling detail refresh made **1** test fail. Both mutations were reverted before commit. |

Screening outcomes seen in the browser:
- Medication text → 审核中 with the medication rule label.
- Phone number and WeChat id → privacy refusal, and the order count is unchanged.
- Editing a published order to intimate care → held at once.

## 6. Browser tests and screenshots

`tests/e2e/m03.spec.ts` has 12 tests. Each runs for zh-CN and en, and on the `mobile` (375 px) and `desktop` (1280 px) projects, giving **48 browser tests**.

| Required flow | Test |
|---|---|
| 1, 2 | `@smoke` 王阿姨 sees her entry and publishes a safe Mahjong request |
| 3, 4 | a medication request is held with the right rule label; contact details are refused unsaved |
| 5, 6 | 李女士 creates for 李奶奶 only; editing a published request into intimate care holds it at once |
| 7, 8, 9 | `@smoke` 赵老师 approves the borderline errand and can only reject the prohibited case (the requester sees 已发布 / 未通过 and the reason) |
| 13, 14 | explicit medical accompaniment and off-platform payment are reject-only; a contextual mention is approvable |
| 10, 16 | 小林 and 小陈 have no order entry; direct and malformed URLs reveal nothing |
| 11 | revoking 李女士 removes access from her already-open order screen |
| (review fix) | a moderator who loses authority loses an already-open case screen |
| 12 | operator reset returns requests and moderation cases to the fixture-v3 baseline (also the reset between moderation demos) |
| 15 | double clicks cannot duplicate a submission or a moderation decision |
| 17, 18 | switching language keeps an unsaved form; script-like text stays inert |
| 19 | banner and simulated labels on every new screen |

- **Test-only clock:** `tests/e2e/server.ts` passes `now = 2026-12-01T02:00:00Z (10:00 Beijing) + elapsed` to `startServer`. The real entry point (`npm start`) never passes it.
- **Isolation:** each server uses a scratch database. Reset runs before each test, and non-local requests are blocked, both unchanged from M01/M02.
- **Temporary configuration:** none committed or left over. `test-results/` is git-ignored.

**Screenshots:**
- 24 real Playwright full-page captures in `docs/engineering/m03-screenshots/`.
- Mobile zh-CN and en (9 each): `01-me-entry`, `02-orders`, `03-form`, `04-detail-published`, `06-held-medication`, `08-mod-desk`, `09-case-prohibited`, `10-requester-rejected`, `12-inert-markup`.
- Desktop zh-CN and en (3 each): `02-orders`, `08-mod-desk`, `09-case-prohibited`.
- File name pattern: `{mobile|desktop}-{zh-CN|en}-m03-NN-name.png`.
- They were captured at `cc782e6`. On `0a06629` all 24 were regenerated and compared, and they are **byte-identical**.
- Visual check: no horizontal overflow and no clipped labels. The sticky form actions were hidden under the tab bar; this was found in a scratch screenshot and fixed in T6 (non-sticky `form-actions`). For the remaining full-page artifacts, see §10 L5.

## 7. Test counts and exact commands

All run locally on Node **v24.22.3** at `0a06629`:

| Command | Result |
|---|---|
| `npm run typecheck` | clean (`tsc --noEmit`) |
| `npm test` | **35 files, 711 passed** (baseline 682 + 29 in `m03-client.test.ts`) |
| `npm run build` | OK |
| `npm audit --omit=dev` | **0 vulnerabilities** |
| `PW_CHROMIUM_PATH=/opt/pw-browsers/chromium npx playwright test --trace off` | **98 passed** (baseline 50 + 48 M03) |
| `npx playwright test --grep "@smoke" --project=mobile --list` | 14 smoke tests (10 M01/M02 + 4 M03) |

**Browser count explained:**
- `cc782e6` had 11 M03 test declarations: 50 + 44 = 94.
- The review fix `0a06629` added a 12th declaration (the moderator-authority regression test), giving 4 more tests (2 languages × 2 viewports).
- Total: 50 + 48 = **98**. That is the executed count; it was not adjusted.

## 8. Linux and Windows CI evidence

Workflow: `.github/workflows/ci.yml`.
- On push: linux (typecheck, test, build, audit, full e2e) and windows-unit (typecheck, test, build).
- `windows-e2e-smoke` runs only on PRs into `main` or manual runs.

| Commit | Run | linux | windows-unit | windows-e2e-smoke |
|---|---|---|---|---|
| `cc782e6` (T7) | push [44514222240](https://github.com/Apophilsdepute/gongxiang-ernv/actions/runs/44514222240) | ✅ success (all steps incl. full e2e) | ✅ success | skipped (push) |
| `0a06629` (review fix, **tested code checkpoint**) | push [44516290002](https://github.com/Apophilsdepute/gongxiang-ernv/actions/runs/44516290002) | ✅ success (typecheck, test, build, audit, full e2e) | ✅ success | skipped (push) |
| `1a372d4` (T8 docs; application code identical to `0a06629`) | manual [44517477052](https://github.com/Apophilsdepute/gongxiang-ernv/actions/runs/44517477052) | ✅ success (typecheck, test, build, audit, full e2e) | ✅ success | ✅ success (`@smoke`, mobile project) |

- The push run [44517444806](https://github.com/Apophilsdepute/gongxiang-ernv/actions/runs/44517444806) on `1a372d4` was **cancelled** by the manual run (same concurrency group). This is expected and is not a failure.
- `git diff 0a06629 1a372d4 -- src tests package.json package-lock.json` is empty, so the CI results above cover the tested code checkpoint `0a06629`.
- CI status is per job/step as reported by GitHub Actions. The per-test counts (711 / 98 / 14 smoke) are from the local runs in §7 on the same code; the CI logs were not separately tallied.
- This CI record was added in a follow-up documentation commit, after all three jobs had finished.

## 9. Migration, backup and rollback evidence (Batch 1, accepted)

`M03_BATCH1_REPORT.md` §5–§6 covers this, and Batch 3 did not change it:
- MIG3-1…11: verified `demo-fixture-v2-…` backup, atomic upgrade that keeps every M02 row, fault and tamper refusals, v1→v2→v3 chain.
- RB3-2: procedure C on scratch copies.
- RB3-3: `NO ACTION` foreign keys.
- RB3-1: rehearsal against real M02 code. M02 refuses fixture-v3 with the file byte-identical; restore re-verifies the SHA; M02 runs again.

All of this was on **scratch databases only**.

The Windows procedure is documented in `M01_RUNBOOK_WINDOWS.md` → "M03" and labelled **PENDING SEPARATE OWNER AUTHORIZATION**. It warns not to start unmerged M03 against the working M02 database.

## 10. Known limitations and remaining risks

| # | Limitation | Effect | Status |
|---|---|---|---|
| L1 | **Conflict of interest is author-only.** A moderator who is also an authorized manager of the same recipient could decide *another* manager's or the recipient's own order. | It does not arise in seeded fixture-v3 data. It can arise if operator tooling makes a moderator a manager. | Identified policy limitation. The approved M03 rule (no deciding one's own authored orders) was **not** expanded or weakened. Broader relationship conflicts need a **separate owner policy decision**. |
| L2 | After HTTP 409 `stale_revision`, the open form/detail keeps the stale revision. | Repeated attempts keep failing with "changed elsewhere — refresh" until the user reloads or navigates. No data is lost or overwritten. | **Unresolved** (review nit 3). Not fixed, because an automatic re-read could replace the user's unsaved edits with another tab's version without warning. |
| L3 | A non-numeric budget is reported as "please fill in". | Misleading message only. The server refuses and nothing is saved. | **Unresolved** (review nit 4). |
| L4 | Screening and the contact guard are deterministic keyword/pattern heuristics. | Possible false negatives and false positives. | Accepted in Batch 1. Not production-grade. |
| L5 | Full-page screenshots show the sticky tab bar and the floating ops pill in the middle of the image. | Screenshot artifact only (as in M02). In the live page they stay at the bottom. | Documented, not changed. |
| L6 | Seeded orders are editable only on Beijing dates 2026-10-23…2026-12-18 (OD-11). | After 2026-12-18, editing seeded orders is refused as out of range. | Approved design. |
| L7 | Live refresh polls every ~3 s. | Up to ~3 s of already-received data after access is lost. The server refuses at once. | As in M02. |
| L8 | A real-device mobile keyboard was not tested. | Layout checked at 375 px in Chromium only. | Owner W1–W13 pending. |
| L9 | The AI reviews are not independent human review. The ≥ 8 security threshold is not a guarantee. | — | CR-004: optional; not performed. |

## 11. Outstanding owner acceptance checks

1. Owner review of Batch 3: this report, the commits and the CI evidence.
2. **Windows migration** of the owner's database: **PENDING SEPARATE OWNER AUTHORIZATION** (runbook → "M03").
3. **W1–W13** (`M03_PLAN.md` §14): **NOT PERFORMED**.
4. **M01 AC8** physical projector check: **PENDING**.
5. Optional: `M03_REVIEW_CHECKLIST.md`, **NOT PERFORMED**.
6. The owner's explicit decision on formal acceptance of Batch 3 and of M03 as a whole (AC11).
7. Optional policy decision on L1.

## 12. Implemented vs formally accepted

- **Implemented and verified by automated tests and CI:**
  - T0–T8, with the tested code checkpoint `0a06629`.
  - Unit/integration: 711.
  - Browser: 98.
  - CI on `0a06629`: linux and windows-unit success.
- **Formally accepted by the owner:** Batch 1 (`df11fc6`) and Batch 2 (`25e8268`) **only**.
- **Not accepted:** Batch 3 (awaiting owner review) and the M03 milestone. Only the owner can accept them. This report does not record or imply acceptance.
- T8 changed only these documents:
  - this report
  - `M03_SECURITY_NOTES.md`
  - `M03_REVIEW_CHECKLIST.md`
  - `M01_RUNBOOK_WINDOWS.md` (M03 section)
  - `CLAUDE.md`, `START_HERE.md`
  - `docs/master/08_ROADMAP_OPEN_ITEMS.md`, `docs/master/09_DECISION_LOG.md` (AUTH-M03-B3 row and the gate summary)
  - `docs/engineering/02_MILESTONES_ACCEPTANCE_v1.md`, `M03_PLAN.md`
