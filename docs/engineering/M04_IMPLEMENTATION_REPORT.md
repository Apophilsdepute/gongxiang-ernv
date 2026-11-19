# M04 implementation report — restricted discovery and companion profiles (FORMALLY ACCEPTED)

**Status (2026-11-20, Beijing time):**
- **Batch 1 (T0–T2):** FORMALLY ACCEPTED (ACC-M04-B1).
- **Batch 2 (T3–T4):** FORMALLY ACCEPTED (ACC-M04-B2).
- **Batch 3 (T5–T7):** FORMALLY ACCEPTED (ACC-M04-B3; B3-O1 included) by the owner on 2026-11-20 (Beijing time).
- **M04 as a whole FORMALLY ACCEPTED (ACC-M04)** by the owner on 2026-11-20 (Beijing time), classroom-demo scope only.
- Owner-operated isolated Windows checks **W1–W10 PASSED (owner-reported)**; the checklist and evidence summary are in §10 and §12.
- Not authorized: PR, merge, deployment and M05.
- The original Windows M02 installation, its database and its external backups were **not accessed**.
- Independent human review: **not performed** (optional for M04 only, CR-005).

**Design:**
- `M04_PLAN.md` Revision 2 (OD-M4-1…16, unchanged).
- Earlier reports: `M04_BATCH1_REPORT.md`, `M04_BATCH2_REPORT.md`.
- Security: `M04_SECURITY_NOTES.md`.

## 1. Code checkpoint and commits (Batch 3)

| Task | Commit | Content |
|---|---|---|
| Authorization | `4c1e921` | AUTH-M04-B3 record and status lines |
| T5 | `df8d631` | Frontend: C01/C02/C03/C05, role-aware 发现, SVG schematic, bilingual copy, read-only profiles, disabled M05 buttons; unit tests |
| T6 | `99991ef` | `tests/e2e/m04.spec.ts` (40 browser tests) and 36 screenshots |
| T7 review fixes | `0c79c95` | Fixes for code-review findings 1, 5, 6 and 7 (§6) |
| T7 docs | this commit | This report and `M04_SECURITY_NOTES.md` (documentation only) |

| B3-O1 correction | `6e2b922` | Owner-approved OD-M4-15 requester visibility indicator (§7) |

**Tested application code: `6e2b922ac0efbbe02f26da4ce06ff36d589e45b3`** (supersedes the earlier Batch 3 test checkpoint `0c79c95`, CI `44587175447`, all three jobs passed).

**Earlier M04 checkpoints:**
- Batch 1 code `f0b42e4`
- Batch 2 code `ccebaf8`

## 2. Changed files in Batch 3 (`99ed4c9..0c79c95`)

- **Docs (authorization):** `CLAUDE.md`, `START_HERE.md`, `docs/engineering/02_MILESTONES_ACCEPTANCE_v1.md`, `docs/engineering/M04_PLAN.md`, `docs/master/08_ROADMAP_OPEN_ITEMS.md`, `docs/master/09_DECISION_LOG.md`.
- **Client, new files:** `src/client/discover.ts`, `src/client/components/DistrictMap.tsx`, `src/client/screens/Discover.tsx`, `src/client/screens/Listing.tsx`, `src/client/screens/Companion.tsx`, `src/client/screens/discoverViews.tsx`.
- **Client, modified:**
  - `src/client/App.tsx`: routes, titles and back targets.
  - `src/client/router.ts`: `#/listing/<ref>`, `#/companion/<id>`, `#/companion-profile`.
  - `src/client/components/TabBar.tsx`: the 发现 tab stays active on its sub-screens.
  - `src/client/i18n.ts`: new zh/en keys. The reset notice and reset dialog text now say fixture-v4 instead of the stale fixture-v3.
  - `src/client/messages.ts`: three code kinds.
  - `src/client/styles.css`
- **Tests:** `tests/unit/m04-client.test.ts`, `tests/e2e/m04.spec.ts`.
- **Screenshots:** `docs/engineering/m04-screenshots/` (36 PNGs).
- **Untouched:** server code, domain rules, store, schema, fixtures, dependencies and every previously accepted test file.

## 3. What the frontend does (T5)

**发现 tab, role-aware.** The content is chosen from the server-derived `discovery` flags on `GET /api/me`, re-polled every ~3 s:

| Viewer | What 发现 shows |
|---|---|
| Companion | C01 list with a 列表/地图 toggle |
| Requester | C05 directory |
| Both | A segmented control |
| Neither, or no persona | A locked explanation; **no discovery or profile request is made at all** |

The server re-checks every request. A 401/403 from a list ends that view.

**C01 (order list):**
- Filters: category, area, place, from/to dates (OD-M4-16).
- Only catalog values are ever sent. An inverted date range shows a notice and is never sent.
- Cards show structured fields and "需求方报价 ¥… · 示例金额".

**C02 (map):**
- An inline static SVG schematic with five district boxes and fixed bubble anchors, labelled "北京城区示意图 · 非真实地图". No tiles, no network.
- Counts and the selected district's cards come from the **same response** as the list.

**C03 (order detail):**
- Structured fields only, with the line "接受预约前不会显示长者姓名与地址". No description, name or address field exists in the view.
- "申请陪伴" is a `<button disabled>` labelled "将在 M05 阶段开放", with no handler.

**C05 (companion profiles):**
- Shown by public alias (晨光同学 / 星河同学) with: the simulated-check badge, headline, activities, areas, availability, and "参考价 ¥…/小时 · 示例金额 · 非确认预约".
- "发起预约请求" is disabled (M05).
- The owner's view (`#/companion-profile`) is read-only: listing status and derived visibility, with no input or enabled control.

**States:** loading, empty, offline and generic "no longer available / not available" states that never reveal whether a hidden record exists. All C03/C05 screens re-poll, and 401/403/404 are final.

**Layout:** usable at 375 px and 1280 px (the existing centred phone column). No horizontal scrolling, which is browser-tested.

## 4. Tests (T6) and CI

| Check | Result |
|---|---|
| `npm run typecheck` | clean |
| Vitest unit + integration | **847 passed** in 43 files: the 828 accepted after Batch 2, 8 new client unit tests (`m04-client.test.ts`) and 11 B3-O1 integration tests (`order-discoverable.test.ts`) |
| Playwright full suite (mobile 375 px + desktop 1280 px; zh-CN/en) | **158 passed** on `6e2b922`: 114 accepted M01–M03 tests unchanged, plus 44 new M04 tests (40 at `0c79c95` plus 4 for B3-O1). Run locally three times on the final code; all passed |
| `@smoke` subset (Windows job) | 20 tests (16 accepted + 4 new) |
| `npm run build`, `npm audit --omit=dev` | success; 0 vulnerabilities; no new dependencies |

**The M04 browser tests** (`m04.spec.ts`: 10 scenarios × 2 languages × 2 viewports):
1. C01 list and C02 map: each district's map cards equal the API's refs for that district, and the counts sum to 5. No external request is made.
2. Filters (category, place, area, from date) narrow the list exactly. An inverted range shows a notice and is never sent. Clearing restores the list. The empty state is shown.
3. C03: structured fields, the privacy line, the disabled apply button (a dispatched click sends nothing and does not navigate), and a page-text privacy scan.
4. An open C03 shows "no longer available", and the list drops the order, within one poll after 王阿姨 edits it into review in another session.
5. A companion whose orientation is set to pending (operator mock) loses the open list at once.
6. C05 directory by alias, activity filter, profile detail with rate and badge, disabled booking request, privacy scan.
7. The owner's own profile is read-only: no input, select or enabled button.
8. A basic member, the moderator and a guest get the locked state and make **no** discovery or profile request. Direct URLs show the generic denied state.
9. A companion cannot open profiles and a requester cannot open listings, even by URL.
10. Banner, simulated labels and the language switch appear on every M04 screen, with no horizontal scroll at 375 or 1280 px.

**CI on the exact tested code `6e2b922`:** manual `workflow_dispatch` run **`44597265641`**. Every job passed (an earlier run, `44587175447` on `0c79c95`, also passed):
- `linux` (typecheck, test, build, audit, full Playwright)
- `windows-unit`
- `windows-e2e-smoke`

Link: https://github.com/Apophilsdepute/gongxiang-ernv/actions/runs/44597265641

**Regressions:** none. No accepted test file was modified in Batch 3.

## 5. Screenshots

36 real Playwright full-page captures are in `docs/engineering/m04-screenshots/`, named `<viewport>-<lang>-m04-NN-….png`, for mobile/desktop × zh-CN/en:

| # | Screen |
|---|---|
| 01 | C01 list |
| 02 | C02 map with Xicheng selected |
| 03 | Filters with the inverted-range notice |
| 04 | C03 detail with the disabled apply button |
| 05 | C03 after the order was withdrawn |
| 06 | C05 directory |
| 07 | C05 profile |
| 08 | Own read-only profile |
| 09 | Locked state |

As in M03 L5, the sticky tab bar and the floating operator pill appear mid-image in full-page captures; this is a screenshot artifact only.

## 6. Reviews and findings (T7)

Both reviews were AI-assisted. Full details are in `M04_SECURITY_NOTES.md` §2.

**`/code-review` (high effort, Batch 3):** 7 findings.
- **Fixed in `0c79c95`:**
  - Finding 1 (important): stale results were shown after a filter change.
  - Finding 5: the tab highlight on C03/C05.
  - Finding 6: a list 401 did not refresh the session.
  - Finding 7: a misleading test comment.
- **Not fixed:**
  - Finding 2 → B3-L2: a short-lived 403 can leave a list locked.
  - Finding 4 → B3-L3: filters reset after visiting C03.
- **Finding 3** (the OD-M4-15 indicator) → **B3-O1**, implemented after owner approval in `6e2b922` (§7).

**`/security-review` (all of M04 against `main`):** **no findings at confidence ≥ 8.** The skill's own threshold applies; this is not a guarantee.

## 7. Deviations and open item

- **B3-O1: OD-M4-15 — RESOLVED by the owner-approved limited correction (DEC-M04-B3-O1, commit `6e2b922`).**
  - **Server:** the requester projection (`requesterProjection`, used by `GET /api/orders`, `GET /api/orders/:id` and the write responses that reuse it) gains a server-computed boolean `discoverable`. It is computed by `discoverableNow()` with the **unchanged** `isListable()` rule (published, requester still authorized, schedule still open). It says nothing about whether any companion viewed the order.
  - **UI:** E01 and the order detail show "对已认证陪伴者可见（仅大致区域）" / "Visible to verified companions (approximate area only)" when true, and the neutral "当前未在“发现”中展示" / "Not currently shown in Discover" when false.
  - **Not changed:** no database field, no new endpoint, no dependency, no change to companion discovery projections (`DISCOVERY_CARD_KEYS` unchanged and tested).
  - **One bounded edit to an accepted test:** `PROJECTION_KEYS` in `orders-api.test.ts` gains `'discoverable'` (the approved additive key). No assertion was weakened.
  - **Tests:** `order-discoverable.test.ts` (11 integration tests) covers published, draft and held orders; reject and close; an edit into review; approval; requester restriction; manager revocation; boundary times (fixed 09:59/10:00; afternoon band 17:59/18:00; morning band 11:59/12:00); parity with what a companion sees; unchanged companion projections; and identical 404s for everyone else. Plus 4 browser tests and 4 screenshots (`m04-10-e01-indicator`). A mutation that replaced the rule with `status === 'published'` failed 4 tests.
- **Copy fix (not a product change):** the reset notice and reset dialog said "fixture-v3"; they now say "fixture-v4". Tests use the dictionary, so no test changed.
- **Short map labels:** the schematic uses short district names (海淀 / Haidian …), because the full "海淀区附近 / Near Haidian" labels do not fit the boxes. Cards and filters keep the full labels.

## 8. Limitations

**Unresolved, new in Batch 3:**

| # | Limitation |
|---|---|
| B3-L1 | Re-logging in through the API while a screen polls can lose the new operator session (pre-existing M01 session rotation; test-helper workaround) |
| B3-L2 | A short-lived 403 can leave an open list locked until the user navigates |
| B3-L3 | Filters and the list/map choice reset after visiting C03 |
| B3-L4 | Up to ~3 s of already-received data after access is lost (server refuses at once; as M03 L7) |
| B3-L5 | Screenshot artifact (as M03 L5) |
| B3-L6 | No real-phone keyboard or projector check (M01 AC8 pending) |

**Still applicable:**
- B1-L1…B1-L4: real-clock expiry, so every seeded order leaves discovery after 2026-12-22 18:00 Beijing time. The presentation on 2026-12-17 is unaffected.
- B2-L1…B2-L3.
- M03 L1–L11.

## 9. Rollback

Code and data are separate.

**Code:**
- To return to the accepted Batch 2 state, check out `ccebaf8`. The UI then shows the old 发现 placeholder; the APIs, data and fixture-v4 are unchanged.
- To go back further, use the Batch 1/Batch 2 checkpoints, or M03 `main` (`0adb0dc`) **together with** the data step below.

**Data:**
- Batch 3 made **no data or schema change**, so no data rollback is needed for Batch 3 itself.
- Leaving fixture-v4 (Batch 1) means restoring the verified `demo-fixture-v3-…sqlite` backup on a scratch or sandbox copy only, following `M04_BATCH1_REPORT.md` §5 (procedure C). M03 code refuses fixture-v4 databases unchanged.

## 10. Windows acceptance checklist W1–W10 (owner-operated; ALL PASSED, owner-reported)

**Before you start:**
- **Isolated sandbox only.** Do **not** use or open your original M02 installation, its `data\` folder or its external backups.
- Work in a **new** folder, e.g. `C:\gx-m04-sandbox`, with its own `data\`.
- Node 24.15+.

**Setup (PowerShell):**
1. Clone into the sandbox folder:
   ```bash
   git clone https://github.com/Apophilsdepute/gongxiang-ernv.git C:\gx-m04-sandbox
   ```
   Then `cd C:\gx-m04-sandbox`.
2. Copy `.env.example` to `.env.local`. Keep `DEMO_MODE=1`, set a sandbox-only `OPERATOR_PASSCODE`, and confirm that `data\` does **not** exist yet.

| Check | Steps | Pass when |
|---|---|---|
| **W1 Migration preserves data** | 1. `git checkout main` (M03, `0adb0dc`), `npm ci`, `npm run build`, `npm start`: a fresh **fixture-v3** sandbox database is created. 2. In the browser, as 王阿姨, create and submit one request. Note its category. Stop the server (Ctrl+C). 3. `git checkout claude/vigilant-cannon-lsqm0s` (at or after `6e2b922`), `npm ci`, `npm run build`, `npm start`. | `/api/health` shows `fixture-v4`. A new `data\backups\demo-fixture-v3-….sqlite` exists. 王阿姨's E01 still shows the request from step 2, with the same content, plus the seeded ones. |
| **W2 Companion list and map** | D00 → operator login → switch to 小陈 → 发现. Toggle 列表/地图. Tap each district bubble. | The list shows 5 requests. The map counts sum to 5, and each district shows the same cards as the list for that area. The title says 示意图 · 非真实地图. |
| **W3 Filters** (each scenario on its own: tap 清除筛选 **before every scenario**, so filters are never combined) | As 小陈 → 发现 → 筛选. (a) Only 类别 = 麻将/棋牌. Clear. (b) Only 场所 = 在家. Clear. (c) Only 区域 = 丰台区附近. Clear. (d) Only 最早日期 = 2026-12-21. (e) Keeping (d), also set 最晚日期 = 2026-12-20 (earlier than 最早日期). Clear. | (a) 1 result (麻将/棋牌, 海淀). (b) 1 result (聊天陪伴, 西城, 在家). (c) 1 result (智能手机教学, 丰台). (d) 3 results. (e) "筛选条件无效，请调整后重试。" is shown. After the final clear: 5 results. |
| **W4 C03 masking** | Open a card. As 王阿姨 in another browser (or a private window), edit `o-wang-1`'s description to include a made-up name (e.g. 我母亲姓张). As 小陈, open the 麻将 card. | Only structured fields and "接受预约前不会显示长者姓名与地址". No description, name or address anywhere. "申请陪伴" is greyed out and nothing happens on click. Note: an edit that rescreens to 审核中 removes the card instead, which is also a pass. |
| **W5 Requester directory and visibility indicator** | Switch to 王阿姨 → 发现. Open each profile. Then 我的 → 我的陪伴需求, and open 麻将/棋牌. | Only 晨光同学 / 星河同学 appear, never 小陈 / 小周. Each shows a rate with 示例金额 · 非确认预约. "发起预约请求" is disabled. On E01, the three 已发布 requests show "对已认证陪伴者可见（仅大致区域）"; the 草稿 and 审核中 requests show "当前未在“发现”中展示". The detail shows the same label (OD-M4-15). |
| **W6 Basic member and moderator denied** | Switch to 小林, then 赵老师 → 发现. Also paste `#/listing/l-3c9e1a7b5d20f846` into the address bar. | The locked explanation, then "该需求已不可查看". No request data is shown. |
| **W7 Ineligible companion** | With 小陈 on 发现, open the operator console in another window → 模拟核验与风险限制 → set 小陈's safety orientation to pending. | Within a few seconds 小陈's list is replaced by the locked state. Set it back to passed; returning to 发现 shows the list again. |
| **W8 Manager revocation** | As 小周, open 发现. In the operator console, revoke 李女士's authorization via 受助老人确认（模拟）. | 李奶奶's two requests (西城 聊天陪伴, 东城 公园散步) disappear from 小周's list. 3 remain. |
| **W9 Reset** | Operator console → 重置为初始测试数据 (type 重置). | The notice mentions fixture-v4. 发现 for 小陈 shows 5 requests again. |
| **W10 Language and viewport** | Repeat W2 and W5 with **English** (language button). Check the window at phone width (or browser device mode at 375 px) and at full desktop width. | All interface text is in the chosen language (fictional names and aliases are not translated). No sideways scrolling. Buttons readable. |

**After testing:**
- Stop the server.
- The sandbox folder can be kept for evidence, or deleted.
- Report the W1–W10 results to Claude for the record. Do not copy any sandbox file into your original installation.

## 11. Statement

**M04 Batch 3 and M04 as a complete milestone were FORMALLY ACCEPTED by the project owner on 2026-11-20 (Beijing time): ACC-M04-B3 and ACC-M04.** The accepted **tested application code** remains `6e2b922ac0efbbe02f26da4ce06ff36d589e45b3`; earlier pre-acceptance documentation checkpoint `b736bda`. Acceptance-documentation commits are not a new application test or a new CI run.

**Still NOT authorized:** PR, merge into `main`, deployment, M05+, public/real services, or any access to/change of the owner's original Windows M02 installation, database or external backups. M01 AC8 physical projector check remains pending. All documented limitations remain acknowledged; independent human review was optional for M04 only (CR-005) and was not performed.

## 12. Final owner acceptance and Windows evidence (2026-11-20, Beijing time)

- **Owner decision:** explicitly and separately **FORMALLY ACCEPTED M04 Batch 3 (T5–T7) and complete M04 milestone**, including the owner-approved OD-M4-15 correction (DEC-M04-B3-O1), at tested code `6e2b922`. Records: `ACC-M04-B3` and `ACC-M04` in `docs/master/09_DECISION_LOG.md`.
- **Windows environment:** isolated `C:\gx-m04-sandbox`, separate from the original Windows M02 working installation and external backups. Owner reported successful use of the local GitHub proxy to clone and `npm.cmd` under PowerShell's script execution restrictions. These are owner reports, not remotely instrumented test logs.
- **Owner-reported W1–W10 results:** **ALL TEN PASSED**, sequentially confirmed: W1 fresh M03 fixture-v3 → M04 fixture-v4 with preserved newly created request and verified sandbox backup; W2 list/map five orders and matching district counts; W3 standalone category/place/area/date and inverted-date filters, clearing between scenarios; W4 privacy masking with identifying fictional text; W5 vetted alias-only companion profiles and requester discoverability indicator; W6 basic/moderator denial and direct-link refusal; W7 eligibility withdrawal and restored access; W8 manager authorization revocation removes both affected orders; W9 reset restores fixture-v4 and five discoverable orders; W10 English/Chinese and 375px/1280px layouts.
- **Sandbox handling:** owner performed test-only resets after preserving W1 and W4 observations; the original Windows M02 installation/database/backup was not part of any authorized procedure. No claim of direct filesystem verification by the documentation writer.
- **Automated baseline:** CI run [44597265641](https://github.com/Apophilsdepute/gongxiang-ernv/actions/runs/44597265641) at `6e2b922` passed `linux`, `windows-unit`, `windows-e2e-smoke`; **847 unit/integration**, **158 browser** passing, typecheck/build/audit clean. This acceptance record does not re-run CI.
- **Reviewed remaining limits:** B1-L1…B1-L4, B2-L1…B2-L3, B3-L1…B3-L6 and inherited M01–M03 limitations remain documented/acknowledged. B1-L5/B2-L4 were resolved by the M04 UI; B3-O1 was resolved by the approved requester indicator. Physical projector (M01 AC8) and real-device keyboard test remain pending; fixture-based sample orders are date-limited. These are classroom-demo acceptance decisions, **not** security certification, production readiness or authority to serve real users.
- **Review disclosure:** AI-assisted code/security reviews completed, no high-confidence security findings under the review threshold; **independent human review NOT PERFORMED** under M04-only CR-005 exception.
- **Authorization boundary:** owner authorized **acceptance documentation only**. **Do NOT** open a PR, merge, deploy, start M05, migrate/reset/access the original Windows M02 installation or its backups without a fresh, explicit instruction.
