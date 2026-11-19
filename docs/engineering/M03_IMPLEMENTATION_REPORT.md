# M03 implementation report: order authoring, deterministic screening, simulated moderation

**Status (2026-11-19, Beijing time)**

| Item | Status |
|---|---|
| Batch 1 (T0–T3) | **FORMALLY ACCEPTED** by the owner, checkpoint `df11fc6` (`M03_BATCH1_REPORT.md`) |
| Batch 2 (T4–T5) | **FORMALLY ACCEPTED** by the owner, checkpoint `25e8268` (`M03_BATCH2_REPORT.md`) |
| Batch 3 (T6–T8) | **FORMALLY ACCEPTED** by the owner on 2026-11-19 (Beijing time), checkpoint `519886f`, tested application code `4b0142d` (ACC-M03-B3). Limitations L1–L11 (§10) accepted for this fictional, local-only prototype; they are **not** resolved and not suitable for public operations. |
| M03 milestone as a whole | **FORMALLY ACCEPTED** by the project owner on 2026-11-19 (Beijing time), accepted documentation checkpoint `98c370a`, tested code `4b0142d` (ACC-M03). Not production readiness or security certification. Merged via PR #6 into `main` (merge `0de9318`; MERGE-M03) |
| M03 Windows owner checklist W1–W13 | **PASSED** 2026-11-19 (Beijing time), owner-operated, in an owner-authorized **isolated M03 sandbox** and a **disposable scratch installation** (§11a; owner-reported) |
| Bilingual / viewport visual coverage | **PASSED**, owner-confirmed: zh-CN and en at 375 px and 1280 px (§11a) |
| Original Windows M02 installation | **Preserved, NOT migrated** to fixture-v3; its M02 safety backup is preserved. Upgrading it remains **PENDING SEPARATE OWNER AUTHORIZATION**. Claude never accessed any Windows database. |
| M01 AC8 (physical projector) | **PENDING** |
| M02 | FORMALLY ACCEPTED and merged into `main` (PR #5, `7de46b49`) |
| M04 and later | **NOT AUTHORIZED** |
| Independent human review | **Not performed**. Optional under CR-004 (M03 only). |

Other facts:
- Development branch: `claude/exciting-knuth-8z3v7p`, merged into `main` via PR #6 (`0de9318`, 2026-11-19 Beijing time).
- This is a local-only mobile web prototype of a *proposed* future WeChat Mini Program. It is not a working WeChat Mini Program.
- All data is fictional.

**Tested code checkpoint: `4b0142d`.**
- It contains the owner-review correction for stale requester forms: fix `cc5d808`, regression tests `4b0142d` (§4.1).
- The earlier checkpoint `0a06629` (after the AI `/code-review` fix) is superseded. Its evidence is kept below as history.
- Commits after `4b0142d` are documentation only.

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
| `1a372d4` (T8), `1dc5876` | Documentation only (§12); CI record |
| `cc5d808` (owner review fix) | `src/client/live.ts` (`liveGate`: out-of-order and post-denial answers ignored); `src/client/screens/OrderForm.tsx` (E02 re-checks access with `useLive`) |
| `4b0142d` (owner review tests) | `tests/e2e/m03.spec.ts` (+4 tests × 4 = 16 browser tests); `tests/unit/m03-client.test.ts` (+5 `liveGate` tests) |
| (this commit) | Documentation of the owner review correction |

- Batch 3 code diff: `b5dc670..0a06629` was 18 files, +2300 / −17, plus 24 screenshots. The owner review correction `0a06629..4b0142d` added 4 files, +183 / −34 (2 source and 2 test files).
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
| `#/orders/new` | E02 create | E01 | Eligible recipients from `/api/me/recipients` (`can_act`). Category tiles; 60/90/120/180 min; fixed/flexible schedule (start times 08:00–19:30, window bands); district; public/home; ¥20–¥500 *示例金额*; description with counter and privacy guidance. Save draft, or create-then-submit using the returned id and revision. The eligible recipients are re-checked every ~3 s (§4.1). |
| `#/orders/:id/edit` | E02 edit | E01 | Saving a submitted order rescreens it, and the button says so (`order-save-rescreen`). Read-only when `can_modify` is false. Access is re-checked every ~3 s and when the tab becomes visible again (§4.1). |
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

### 4.1 Owner review finding: stale requester forms (corrected)

**Finding:** the owner's Batch 3 review found that `OrderForm.tsx` (E02) fetched the order, or the eligible recipients, **only once on mount**. Order detail and the moderator screens already re-checked access. As a result, a manager whose authorization was revoked, or a requester who lost eligibility, could keep a visible edit form, with the order's content, or a recipient picker indefinitely. The server was already refusing every write.

Neither AI review caught this. `/code-review` looked at stale *detail* and *moderator* screens; `/security-review` excludes client-side-only issues where the server enforces.

**Correction** (`cc5d808`, owner-authorized, client only):
- E02 now uses the existing `useLive` refresh: every ~3 s, and again when the tab becomes visible.
- **Edit form:**
  - 401, 403 or 404 drops the order data and shows the generic denied state (401: the no-persona state).
  - 200 with `can_modify: false` shows the approved read-only state.
- **New form:** recipients that are no longer `can_act` disappear from the picker. A selected one is cleared, and save/submit is disabled.
- A refresh **never changes the working draft** (`form`). Only the first answer fills it.
- A refresh never moves the revision the draft is based on, so stale edits still get 409. Stale-revision handling is unchanged (L2), and the server stays authoritative.
- A transient network failure shows the offline notice (`form-offline`) and keeps the draft. The next good answer clears the notice.
- **Out-of-order answers:** `useLive` gains `liveGate`. An answer older than the last one applied is ignored, and nothing is applied after a final 401/403/404, so a late 200 cannot bring refused data back. This shared helper also tightens E01, order detail, the MOD screens and the M02 family screen F02, which use the same hook.
- No server, schema, migration, screening/moderation policy or dependency change.

**Evidence** (`4b0142d`):
- 4 new browser tests (× 2 languages × 375/1280 px = **16**). Run against the uncorrected code (`1dc5876`), only on the mobile project, **all 8 runs failed** (4 tests × 2 languages); the desktop project was not run before the fix. **All 16 pass after the fix:**
  1. revoking 李女士 removes her open edit form and its data (the description and 李奶奶 are no longer in the page); her stale-session write → 404.
  2. revocation removes 李奶奶 from an open new-request form; the typed text stays; save/submit disabled; no order created.
  3. restricting 王阿姨 turns an open edit form read-only (her write → 403); restoring her brings the form back **with the unsaved draft**; the stored order is unchanged (revision 1, original description).
  4. a successful refresh keeps unsaved text; a forced network failure shows the offline notice and keeps the draft; recovery clears the notice.
- 5 new unit tests for `liveGate`: out-of-order answers, nothing applied after 401/403/404 even for a late or newer 200, transient failures not final.
- No existing assertion changed.
- Denied writes leaving the database and audit log unchanged is proven at the server level by the existing `orders-api.test.ts` snapshots: fixture tables plus audit, around revoked and restricted writes. The browser tests above check the observable side (refused status, no new order, stored order unchanged).
- All 24 committed screenshots are byte-identical when regenerated on the corrected code.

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

`tests/e2e/m03.spec.ts` has 16 tests. Each runs for zh-CN and en, and on the `mobile` (375 px) and `desktop` (1280 px) projects, giving **64 browser tests**.

| Required flow | Test |
|---|---|
| 1, 2 | `@smoke` 王阿姨 sees her entry and publishes a safe Mahjong request |
| 3, 4 | a medication request is held with the right rule label; contact details are refused unsaved |
| 5, 6 | 李女士 creates for 李奶奶 only; editing a published request into intimate care holds it at once |
| 7, 8, 9 | `@smoke` 赵老师 approves the borderline errand and can only reject the prohibited case (the requester sees 已发布 / 未通过 and the reason) |
| 13, 14 | explicit medical accompaniment and off-platform payment are reject-only; a contextual mention is approvable |
| 10, 16 | 小林 and 小陈 have no order entry; direct and malformed URLs reveal nothing |
| 11 | revoking 李女士 removes access from her already-open order screen |
| 11 (owner review) | revoking 李女士 removes her already-open edit form and its data; her write is refused |
| 5, 11 (owner review) | revoking 李女士 removes 李奶奶 from her already-open new-request form; typed text stays |
| (owner review) | requester eligibility follows the server on an open edit form; the draft survives |
| 17 (owner review) | a successful refresh keeps unsaved text; a network failure shows a notice and keeps the draft |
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
- They were captured at `cc782e6`. They were regenerated and compared on `0a06629` and again on the corrected code: all 24 are **byte-identical**.
- Visual check: no horizontal overflow and no clipped labels. The sticky form actions were hidden under the tab bar; this was found in a scratch screenshot and fixed in T6 (non-sticky `form-actions`). For the remaining full-page artifacts, see §10 L5.

## 7. Test counts and exact commands

All run locally on Node **v24.22.3** at **`4b0142d`**:

| Command | Result |
|---|---|
| `npm run typecheck` | clean (`tsc --noEmit`) |
| `npm test` | **35 files, 716 passed** (baseline 682 + 34 in `m03-client.test.ts`: 29 T6 + 5 `liveGate`) |
| `npm run build` | OK |
| `npm audit --omit=dev` | **0 vulnerabilities** |
| `PW_CHROMIUM_PATH=/opt/pw-browsers/chromium npx playwright test --trace off` | **114 passed** (baseline 50 + 64 M03) |
| `npx playwright test --grep "@smoke" --project=mobile --list` | 14 smoke tests (10 M01/M02 + 4 M03); unchanged |

**Browser count explained:**
- `cc782e6` had 11 M03 test declarations: 50 + 44 = 94.
- `0a06629` (AI `/code-review` fix) added a 12th declaration: + 4, total **98**.
- `4b0142d` (owner review correction) added 4 more declarations: + 16, total **114**.
- These are the executed counts; none was adjusted.

**History:** the earlier checkpoint `0a06629` had 711 unit/integration tests and 98 browser tests passing, with the same typecheck, build and audit results.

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
- **The rows above cover the superseded checkpoint `0a06629`.** CI for the corrected checkpoint `4b0142d` is in the table below, filled in only after the runs have finished.

| Commit | Run | linux | windows-unit | windows-e2e-smoke |
|---|---|---|---|---|
| `58590aa` (docs only on top of the corrected code checkpoint **`4b0142d`**) | manual [44521349408](https://github.com/Apophilsdepute/gongxiang-ernv/actions/runs/44521349408) | ✅ success (typecheck, test, build, audit, full e2e) | ✅ success | ✅ success (`@smoke`, mobile project) |

- Push run [44521326107](https://github.com/Apophilsdepute/gongxiang-ernv/actions/runs/44521326107) on `58590aa` was **cancelled** by the manual run (same concurrency group). This is expected and is not a failure.
- `cc5d808` and `4b0142d` were pushed together with `58590aa`, so there is no separate push run for them.
- `git diff 4b0142d 58590aa -- src tests package.json package-lock.json` is empty, so run 44521349408 covers the tested code checkpoint `4b0142d`.
- Test counts: locally on `4b0142d`, **716 unit/integration and 114 browser tests passed** (§7). The owner's independent review of the CI logs of run 44521349408 reported the same counts (716 and 114).
- This CI record was added in a follow-up documentation commit after all three jobs had finished.

## 9. Migration, backup and rollback evidence (Batch 1, accepted)

`M03_BATCH1_REPORT.md` §5–§6 covers this, and Batch 3 did not change it:
- MIG3-1…11: verified `demo-fixture-v2-…` backup, atomic upgrade that keeps every M02 row, fault and tamper refusals, v1→v2→v3 chain.
- RB3-2: procedure C on scratch copies.
- RB3-3: `NO ACTION` foreign keys.
- RB3-1: rehearsal against real M02 code. M02 refuses fixture-v3 with the file byte-identical; restore re-verifies the SHA; M02 runs again.

All of this was on **scratch databases only**.

The Windows procedure is documented in `M01_RUNBOOK_WINDOWS.md` → "M03" and labelled **PENDING SEPARATE OWNER AUTHORIZATION**. It warns not to start M03 against the original fixture-v2 Windows M02 database without a separately authorized upgrade.

## 10. Known limitations and remaining risks

| # | Limitation | Effect | Status |
|---|---|---|---|
| L1 | **Conflict of interest is author-only.** A moderator who is also an authorized manager of the same recipient could decide *another* manager's or the recipient's own order. | It does not arise in seeded fixture-v3 data. It can arise if operator tooling makes a moderator a manager. | Identified policy limitation. The approved M03 rule (no deciding one's own authored orders) was **not** expanded or weakened. Broader relationship conflicts need a **separate owner policy decision**. |
| L2 | After HTTP 409 `stale_revision`, the open form/detail keeps the stale revision. The §4.1 refresh deliberately does not change this. | Repeated attempts keep failing with "changed elsewhere — refresh" until the user reloads or navigates. No data is lost or overwritten. | **Unresolved** (review nit 3). Not fixed, because an automatic re-read could replace the user's unsaved edits with another tab's version without warning. |
| L3 | A non-numeric budget is reported as "please fill in". | Misleading message only. The server refuses and nothing is saved. | **Unresolved** (review nit 4). |
| L4 | Screening and the contact guard are deterministic keyword/pattern heuristics. | Possible false negatives and false positives. | Accepted in Batch 1. Not production-grade. |
| L5 | Full-page screenshots show the sticky tab bar and the floating ops pill in the middle of the image. | Screenshot artifact only (as in M02). In the live page they stay at the bottom. | Documented, not changed. |
| L6 | Seeded orders are editable only on Beijing dates 2026-10-23…2026-12-18 (OD-11). | After 2026-12-18, editing seeded orders is refused as out of range. | Approved design. |
| L7 | Live refresh polls every ~3 s. This now includes E02 (§4.1). | Up to ~3 s of already-received data after access is lost. The server refuses at once. | As in M02. |
| L10 | New-request form after a draft was already created (for example, submit failed after create): the picker is gone, so the screen shows only the user's own typed fields and hides the recipient name. It does not switch to the denied state until the next write, which the server refuses (404 → denied). | Shows only what the user typed. No recipient or order data from the server is shown, and nothing can be saved. | Documented. Within the correction's scope (no protected data shown). |
| L11 | The visibility re-check (tab becomes visible) comes from the shared `useLive` and is not separately browser-tested. The ~3 s interval is browser-tested. | — | Documented. |
| L8 | A real-device mobile keyboard was not tested. | Layout checked at 375 px in Chromium (automated) and by the owner at 375 px and 1280 px on Windows (§11a); no real phone keyboard. | Unchanged. |
| L9 | The AI reviews are not independent human review. The ≥ 8 security threshold is not a guarantee. | — | CR-004: optional; not performed. |

## 11. Outstanding owner acceptance checks

1. ~~Owner review of Batch 3~~ — done: Batch 3 FORMALLY ACCEPTED 2026-11-19 (ACC-M03-B3).
2. **Upgrade of the original Windows M02 installation** to fixture-v3: **PENDING SEPARATE OWNER AUTHORIZATION** (runbook → "M03"). The migration was exercised only in an isolated sandbox and a scratch rehearsal (§11a).
3. ~~**W1–W13**~~ — **PASSED** 2026-11-19, owner-operated and owner-reported (§11a).
4. **M01 AC8** physical projector check: **PENDING**.
5. Optional: `M03_REVIEW_CHECKLIST.md`, **NOT PERFORMED**.
6. ~~The owner's decision on M03 as a whole (AC11)~~ — done: **M03 FORMALLY ACCEPTED** 2026-11-19 (ACC-M03).
7. Optional policy decision on L1.

## 11a. Windows owner acceptance evidence (W1–W13, 2026-11-19, Beijing time)

**Nature of this evidence:**
- **Owner-operated and owner-reported.** The owner ran these checks on Windows and reported the results, including the W1 comparison output quoted below.
- **Claude did not observe any Windows screenshots, logs or databases.** Claude ran nothing on Windows and did not access or modify any Windows SQLite database.
- **No independent verification** has been performed, and none is claimed.
- The automated evidence is separate and unchanged: §7–§8, CI run 44521349408 on code `4b0142d`. **No new CI run** was made for this record.

**Environment (as reported by the owner):**
- The owner explicitly authorized migration and testing **exclusively in an isolated M03 sandbox**.
- A separate fixture-v2 → fixture-v3 **migration-preservation rehearsal** ran in a **disposable scratch installation**. Health returned `fixture-v3`, and a new fixture-v2 backup was generated.
- **The original Windows M02 installation was not upgraded.** It and its M02 safety backup are preserved.

**W1: data preservation (owner-reported read-only comparison output):**

```
PASS personas: 7 rows preserved
PASS account_status: 6 rows preserved
PASS mock_verifications: 14 rows preserved
PASS recipient_profiles: 2 rows preserved
PASS manager_authorizations: 1 rows preserved
PASS existing audit events: 22 preserved
PASS original metadata preserved
PASS migration backup SHA-256
PASS SQLite integrity and foreign keys
W1 DATA PRESERVATION PASSED
```

- Original verified fixture-v2 source database SHA-256 (owner-reported): `056ED727F9B22E4CCABDC2FFEBF2796E83C27408E66DB2353F0B4083916D851D`.
- The comparison covered all five preexisting M02 data tables, the original metadata and audit records, and verified the generated migration backup.

**W2–W13 (owner-reported, all PASSED):**

| Check | Result reported by the owner |
|---|---|
| W2 | 王阿姨 published a safe Mahjong request |
| W3 | A medication-related request was held for review |
| W4 | A phone number in the description was refused without saving |
| W5 | 李女士 created a request for 李奶奶; the unrelated 王阿姨 was absent from the recipient choices |
| W6 | Editing a published order to intimate-care content triggered immediate rescreening and a hold |
| W7 | 赵老师 approved the reviewable errand and rejected the prohibited medication case with a reason; the prohibited case had no Approve action; the requester-side outcomes were confirmed |
| W8 | 小林 and 小陈 had no order entry or access, including via direct URLs |
| W9 | Revoking 李女士's management authorization removed access to 李奶奶's orders |
| W10 | Reset restored the fixture-v3 baseline, the manager authorization and the two pending moderation cases; the temporary test request disappeared |
| W11 | Explicit medical accompaniment was held and reject-only |
| W12 | A harmless doctor-context mention was reviewable and approvable |
| W13 | Explicit off-platform payment was reject-only; after a reset, a historical cash mention was approvable |

**Visual coverage:** PASSED, owner-confirmed, for Simplified Chinese and English at 375 px and 1280 px.

**What this does not change:**
- Limitations L1–L11 are unchanged.
- M01 AC8 is still PENDING.
- Independent human review: NOT PERFORMED (optional under CR-004).
- This section is evidence (WIN-M03-EVID), not an acceptance. The separate acceptance decision is **ACC-M03**: M03 FORMALLY ACCEPTED by the project owner on 2026-11-19 (Beijing time), documentation checkpoint `98c370a`, tested code `4b0142d`.
- When WIN-M03-EVID was recorded the branch had not been merged; PR #6 subsequently merged it into `main` (MERGE-M03).

## 12. Implemented vs formally accepted

- **Implemented and verified by automated tests and CI:**
  - T0–T8 plus the owner review correction, with the tested code checkpoint **`4b0142d`**.
  - Unit/integration: 716.
  - Browser: 114.
  - CI on the corrected checkpoint: manual run 44521349408, linux, windows-unit and windows-e2e-smoke all success (§8).
- **Formally accepted by the owner:** Batch 1 (`df11fc6`), Batch 2 (`25e8268`) and **Batch 3 (`519886f`, tested code `4b0142d`; 2026-11-19, ACC-M03-B3)**, with limitations L1–L11 accepted as documented.
- **M03 milestone as a whole: FORMALLY ACCEPTED** by the project owner on 2026-11-19 (Beijing time) (ACC-M03), at documentation checkpoint `98c370a` with tested application code `4b0142d`, on the evidence of §7–§8 (automated tests and CI) and §11a (owner-operated W1–W13, migration-preservation rehearsal, bilingual 375/1280 px visual checks). Limitations L1–L11 remain accepted and unresolved. This is not production readiness or security certification, and acceptance itself did not authorize merging (subsequently separately authorized and completed via PR #6); it does not authorize migrating the original Windows M02 installation, deployment, or M04 implementation.
- T8 changed only these documents:
  - this report
  - `M03_SECURITY_NOTES.md`
  - `M03_REVIEW_CHECKLIST.md`
  - `M01_RUNBOOK_WINDOWS.md` (M03 section)
  - `CLAUDE.md`, `START_HERE.md`
  - `docs/master/08_ROADMAP_OPEN_ITEMS.md`, `docs/master/09_DECISION_LOG.md` (AUTH-M03-B3 row and the gate summary)
  - `docs/engineering/02_MILESTONES_ACCEPTANCE_v1.md`, `M03_PLAN.md`
