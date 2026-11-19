# M04 implementation report — restricted discovery and companion profiles (AWAITING OWNER REVIEW)

**Status (2026-11-20, Beijing time):**
- **Batch 1 (T0–T2):** FORMALLY ACCEPTED (ACC-M04-B1).
- **Batch 2 (T3–T4):** FORMALLY ACCEPTED (ACC-M04-B2).
- **Batch 3 (T5–T7):** implemented under **AUTH-M04-B3**, **awaiting owner review**.
- **M04 as a whole is NOT accepted.**
- Owner-operated Windows checks W1–W10 have **NOT been performed**; the checklist is in §9 for later execution in an isolated sandbox.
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

**Tested application code: `0c79c95023892944b3112295b47cd388eeef5afa`.**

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
| Vitest unit + integration | **836 passed** in 42 files. This is the 828 accepted after Batch 2, plus 8 new client unit tests (`m04-client.test.ts`) |
| Playwright full suite (mobile 375 px + desktop 1280 px; zh-CN/en) | **154 passed**: 114 accepted M01–M03 tests unchanged, plus 40 new M04 tests. Run locally three times on the final code; all passed |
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

**CI on the exact tested code `0c79c95`:** manual `workflow_dispatch` run **`44587175447`**. Every job passed:
- `linux` (typecheck, test, build, audit, full Playwright)
- `windows-unit`
- `windows-e2e-smoke`

Link: https://github.com/Apophilsdepute/gongxiang-ernv/actions/runs/44587175447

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
- **Not implemented:** finding 3, the OD-M4-15 indicator → **B3-O1**.

**`/security-review` (all of M04 against `main`):** **no findings at confidence ≥ 8.** The skill's own threshold applies; this is not a guarantee.

## 7. Deviations and open item

- **B3-O1: OD-M4-15 not implemented. Owner decision requested.**
  - The approved requester-side indicator "对已认证陪伴者可见（仅大致区域）" needs the server to tell the requester whether their order is currently discoverable.
  - The accepted requester projection has no such field, and requesters are, correctly, refused by the discovery API.
  - AUTH-M04-B3 forbids backend API changes without approval, so I stopped short of adding one.
  - **Proposed correction (for approval):** add a boolean `discoverable` to `GET /api/orders` and `GET /api/orders/:id` responses, computed with the accepted `isListable` rule, and render it on E01 and the order detail. Small, additive and testable. Alternatively, defer OD-M4-15.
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

## 10. Windows acceptance checklist W1–W10 (owner-operated; NOT PERFORMED)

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
| **W1 Migration preserves data** | 1. `git checkout main` (M03, `0adb0dc`), `npm ci`, `npm run build`, `npm start`: a fresh **fixture-v3** sandbox database is created. 2. In the browser, as 王阿姨, create and submit one request. Note its category. Stop the server (Ctrl+C). 3. `git checkout claude/vigilant-cannon-lsqm0s` (at or after `0c79c95`), `npm ci`, `npm run build`, `npm start`. | `/api/health` shows `fixture-v4`. A new `data\backups\demo-fixture-v3-….sqlite` exists. 王阿姨's E01 still shows the request from step 2, with the same content, plus the seeded ones. |
| **W2 Companion list and map** | D00 → operator login → switch to 小陈 → 发现. Toggle 列表/地图. Tap each district bubble. | The list shows 5 requests. The map counts sum to 5, and each district shows the same cards as the list for that area. The title says 示意图 · 非真实地图. |
| **W3 Filters** | Open 筛选. Choose 麻将/棋牌, then 在家, then a 最早日期 of 2026-12-21. Set 最晚日期 earlier than 最早日期. Then 清除筛选. | The list narrows each time (1, 1, 3). The inverted range shows "筛选条件无效…". Clear restores 5. |
| **W4 C03 masking** | Open a card. As 王阿姨 in another browser (or a private window), edit `o-wang-1`'s description to include a made-up name (e.g. 我母亲姓张). As 小陈, open the 麻将 card. | Only structured fields and "接受预约前不会显示长者姓名与地址". No description, name or address anywhere. "申请陪伴" is greyed out and nothing happens on click. Note: an edit that rescreens to 审核中 removes the card instead, which is also a pass. |
| **W5 Requester directory** | Switch to 王阿姨 → 发现. Open each profile. | Only 晨光同学 / 星河同学 appear, never 小陈 / 小周. Each shows a rate with 示例金额 · 非确认预约. "发起预约请求" is disabled. |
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

**M04 Batch 3 (T5–T7) is complete and awaits the owner's explicit review and acceptance. M04 as a whole is NOT accepted.**

Still required for M04 acceptance:
- The owner's decision on B3-O1 (OD-M4-15).
- Owner-operated W1–W10 in an isolated sandbox.
- Explicit final owner sign-off.

PR, merge, deployment, M05 and any operation on the original Windows installation remain **NOT AUTHORIZED**.
