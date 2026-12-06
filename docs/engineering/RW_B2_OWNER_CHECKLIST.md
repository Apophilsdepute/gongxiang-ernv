# RW-B2 owner verification: the rewards screens (V1–V10)

| | |
|---|---|
| Who runs it | The project owner, personally |
| Authorization | AUTH-RW-B2-FINAL-CORRECTIONS-AND-CONCURRENCY-DIAGNOSTICS §E (2026-12-06, Beijing time) |
| Code under test | **`788f6c7aaa384c0067b1be657a84520b4bb32468`** (the RW-B2 implementation checkpoint; AUTH-RW-B2-FINAL-EVIDENCE) |
| Sandbox | **`C:\gx-rwb2-sandbox`** (new), port **8802** (new) |
| Database | A **fresh** fixture-v11 database created by this code. The v10 → v11 upgrade is **not** repeated: RW-B1's R1–R10 (83 assertions) already covered it |
| Time | About 30–40 minutes, mostly in V3 |

**Purpose.** This checks what RW-B2 adds: the rewards screens, in a real browser, as a person would use them. It needs no helper script; everything is done in the app. Automated tests (Vitest and Playwright in both languages at 375 and 1280 px) do not replace it. CR-013: independent human review was not performed; it is optional for this classroom prototype and required before any real public operation (CR-012 open).

**Not covered here, deliberately** (covered by RW-B1's R1–R10 and by the automated RW-B2 tests):
- the upgrade, backup and watermark;
- visit-based points;
- coupon expiry after 90 demo days (91 clicks);
- buying and wearing a wardrobe item (it needs about 18 weeks of activity).

## 0. Safety rules

- Use the new folder `C:\gx-rwb2-sandbox` only. Do not open, start, upgrade or reset any original installation, any earlier sandbox (`C:\gx-m07-sandbox` … `C:\gx-rwb1-sandbox`), their `data\` folders or any backup.
- The sandbox listens on 127.0.0.1 only. Everything is fictional. Points are never cash; coupons are never applied at checkout in this demo.
- If a step does not show what is expected, write down what you saw (a screenshot helps) and stop. Do not work around it.

## 1. Setup

1. PowerShell: `Test-Path C:\gx-rwb2-sandbox` must print `False`.
2. `git clone https://github.com/Apophilsdepute/gongxiang-ernv.git C:\gx-rwb2-sandbox`, then `cd C:\gx-rwb2-sandbox`.
3. `git fetch origin claude/lucid-ramanujan-fy4zfd`, then `git checkout --detach 788f6c7aaa384c0067b1be657a84520b4bb32468`, then `git rev-parse HEAD`, which must print exactly that hash.
4. Create `.env.local` with a sandbox-only passcode (12+ characters, never a real password):
   ```bash
   $passcode = Read-Host "Choose a sandbox-only passcode (12+ characters)"
   if ($passcode.Length -lt 12) { throw "Passcode must be at least 12 characters" }
   @("DEMO_MODE=1", ("OPERATOR_PASSCODE" + "=" + $passcode), "PORT=8802") | Set-Content -Path .\.env.local -Encoding ascii
   ```
5. `npm ci`.
6. **Automated checks on this machine (AUTH-RW-B2-FINAL-EVIDENCE §D):**
   - `npm.cmd run typecheck`;
   - `npm.cmd test -- --testTimeout=30000` (the full Vitest suite, with the unchanged Windows CI budget);
   - `npm.cmd run build`.

   Record each result line: the Vitest `Tests` and `Duration` lines, and any failing test **in full, with its message**. Run each command **once**: a failure is recorded, not repeated. This is additional evidence, not a waiver of the failed hosted CI.
7. `npm start`. It prints `http://127.0.0.1:8802`. Open that address in your browser.

**Switching people:** 我的 → 演示入口 → 操作员登录 (the passcode), then 切换虚构角色. The demo clock is under 演示控制台 → 到访与演示时间（模拟） → **+1 天**. The language button is at the top right.

## 2. Checks

### V1 — entry and empty states (as 小周)
Switch to **小周**. 我的 → **我的奖励**.

**Expected:**
- 概览 shows 可用积分 **0** and 成长值 **0**, shown separately; the level name 「初遇助助」 with **no level number** (no "Lv1"); and the next level 「社区探索家」.
- 积分商城: every 兑换 button reads 积分不足 and is disabled.
- 卡包, 装扮 and 通知 each show their empty message. 装扮 shows four dashed placeholders (头部, 颈部, 手持, 外壳) and two locked level items.
- Switch to English once: every label is in English, with no Chinese left over and no text cut off. Switch back.

### V2 — the first post (as 小周)
社区 → 发布动态. Post a sentence of at least 10 characters, for example 「第一次在社区分享：周末去公园散步了」. Then 我的 → 我的奖励.

**Expected:** points **50**, growth **50**. 最近记录 shows 首次发帖 +30 and 每周参与 +20. The 通知 tab shows **2**.

### V3 — nine weeks of comments
1. **Prepare posts by others:** as **王阿姨**, publish 3 short posts; as **小陈**, publish 1. With the seeded posts, 小周 then sees 9 posts by other people. (The app allows at most 3 posts per person per 10 minutes.)
2. **Repeat 9 times:**
   - 演示控制台 → 到访与演示时间 → press **+1 天** 7 times (one week);
   - as 小周, open a **different** post by another person each time and leave one comment.
3. 我的 → 我的奖励 → **更新奖励**.

**Expected:** points **257**, growth **257** (50 + 9 × 23). The level is still 「初遇助助」, with 243 growth to go. The 通知 tab shows **20**.

### V4 — buy a coupon (as 小周)
积分商城 → the row **¥5 优惠券** (250 积分) → 兑换.

**Expected:**
- A success message appears. 可用积分 falls to **7**; 成长值 stays **257**.
- Every other 兑换 button reads 积分不足.
- The 通知 count becomes **21**.

### V5 — wallet and suggestion (as 小周)
卡包.

**Expected:**
- 我的优惠券 lists one ¥5 coupon, 可用, expiring **90 demo days** after today's demo date.
- 优惠券建议 reads 「卡包建议：¥5 优惠券，满 ¥5 可用，… 到期。这只是卡包里的参考，不保证结账时的实际优惠。」, followed by the note that the demo never applies coupons at checkout.
- Press **不再显示建议**: it says the suggestions are off. **Reload the page** (F5): the suggestion is shown again. The opt-out is held in memory only (D-RW-B2-2). This is expected.

### V6 — notices, pagination and read state (as 小周)
*(Clarified under AUTH-RW-B2-FINAL-EVIDENCE §D.)* There are **21** unread rewards entries in total, but a page shows at most **20**. Do not expect all 21 rows on one screen.

1. 消息 → 通知 (the notification centre). The 奖励 chip is still disabled (D-RW-B2-1). Below it, a link shows the rewards unread count, **21**.
2. Follow the link: it opens 我的奖励 → 通知. The tab shows **21**, and the page shows the **20 newest** entries, all marked unread.
3. Press **更早的通知**: the remaining **1** entry (the oldest, from V2) is shown, marked unread. Press **回到最新**.
4. Press **全部标为已读**.

**Expected:**
- In step 4, the markers disappear and the 通知 tab count disappears.
- **更早的通知** now shows the oldest entry as read as well. 全部标为已读 marks everything up to the newest entry shown.
- Back in the notification centre, the rewards count is **0** or gone.

### V7 — the social badge
1. As **王阿姨**, open 社区: 小周's post shows the badge 「初遇助助」 next to his name. Open it (post detail): the badge is there too.
2. As **小周**, 我的奖励 → 概览 → 社区等级徽章 → **隐藏徽章**.
3. As **王阿姨**, reload 社区.

**Expected:**
- In step 3, 小周 has **no** badge; other people still show theirs.
- Turn it back on as 小周 (显示徽章): 王阿姨 sees it again after a reload.

### V8 — identity change in a second tab
1. As 小周, keep 我的奖励 open. Note his 我的推荐码.
2. Open a **second tab** at the same address and switch to **王阿姨** there.
3. Return to the first tab.

**Expected:** the first tab now shows 王阿姨's own rewards (points 0 or her own numbers, her own code). 小周's code and balance are nowhere on screen.

### V9 — narrow screen
Make the browser window narrow (about phone width, or use the browser's device mode at 375 px). Visit 概览, 积分商城, 卡包, 装扮 and 通知 in both languages.

**Expected:** nothing overflows sideways, and no word is split across lines in the section tabs.

### V10 — reset; originals untouched
1. 演示控制台 → **重置为初始测试数据**, and type 「重置」 to confirm. Then switch to 小周 and open 我的奖励.
   **Expected:** points **0**, growth **0**, an empty wallet.
2. Confirm that you did not open, start, copy, upgrade or reset any original installation, any earlier sandbox, their `data\` folders or any backup.

**Keep the sandbox** `C:\gx-rwb2-sandbox` until ACC-RW-B2 is decided (AUTH-RW-B2-FINAL-EVIDENCE §D). Stop the server with Ctrl+C. It contains only fictional data.

## 3. Evidence template (WIN-RW-B2-EVID)

- Windows version, `node -v`, `git --version`: ………
- `git rev-parse HEAD` (setup step 3): ……… (must be `788f6c7aaa384c0067b1be657a84520b4bb32468`)
- typecheck: ………
- `npm.cmd test -- --testTimeout=30000`: Tests ……… / Duration ……… (any failure in full: ………)
- build: ………

| Check | PASS / FAIL | Observations |
|---|---|---|
| V1 entry and empty states (zh and en) | | |
| V2 first post: 50 / 50, 2 notices | | |
| V3 nine weeks: 257 / 257, 20 notices | | |
| V4 coupon: 7 / 257, 21 notices | | |
| V5 wallet, suggestion with minimum spend, opt-out resets on reload | | |
| V6 notices: 21 unread in total, 20 per page, the older page, mark all read | | |
| V7 badge shown, hidden, shown | | |
| V8 identity change in a second tab | | |
| V9 narrow screen, both languages | | |
| V10 reset; originals untouched | | |

Original installations, earlier sandboxes, databases and backups untouched: ☐ yes ☐ no

**Rehearsal (not owner evidence):** the implementing agent ran the V2–V4 earning path through the same API on a disposable Linux server. Results: 50 and 2 notices; 257, level 1, 20 notices; then 7 and 257 with 21 notices, the coupon available for 90 days. The browser steps are covered by the automated Playwright tests B1–B8. Neither replaces this run.

## 4. Recorded owner evidence (WIN-RW-B2-EVID, 2026-12-06, Beijing time)

Executed and reported by the owner (ACC-RW-B2). It is recorded as observed and kept separate from the rehearsal above.

- **Environment:**
  - Windows 11 Pro; Node.js v24.22.3; Git 2.56.1.windows.1;
  - a fresh `C:\gx-rwb2-sandbox`; port 8802;
  - `npm ci`: 113 packages, 0 reported vulnerabilities.
- **Commit:** `git rev-parse HEAD` = `788f6c7aaa384c0067b1be657a84520b4bb32468`. The intermediate `git fetch` failed with a network error; the clone already contained the commit, and the detached checkout and SHA check succeeded.
- **Automated checks:**
  - typecheck: PASS (`tsc --noEmit`, no errors);
  - `npm.cmd test -- --testTimeout=30000`: 146/146 files, **2615/2615** tests, Duration 121.30 s;
  - build: PASS.

| Check | Result | Observations (owner) |
|---|---|---|
| V1 | PASS | Initial empty states; both languages |
| V2 | PASS | 50 points and 50 growth (first post +30, week +20); 2 unread notices |
| V3 | PASS, with a documented procedural deviation | One comment was posted before advancing the clock a week, earning a further legitimate 3 points. An additional post by 小林 gave the ninth weekly comment a distinct parent. Observed: **balance and growth 260; 21 unread**. Consistent with the accepted earning rules |
| V4 | PASS | ¥5 coupon for 250 points. Balance **10**, growth **260**, **22** unread; every remaining purchase button disabled |
| V5 | PASS | All six wallet and suggestion checks |
| V6 | PASS | Pagination and mark-all-read: unread **22 → 0**; balance 10 and growth 260 unchanged |
| V7 | PASS | Badge shown, hidden, shown |
| V8 | PASS | Cross-tab identity isolation |
| V9 | PASS | All five sections at 375 px, Chinese and English |
| V10 | PASS | Reset and isolation |

Owner statement: "V10 PASS. All five reset and isolation checks passed. Original installations, earlier sandboxes, databases and backups untouched: yes."

The procedure's expected values (257/7/21) are not replaced by the observed ones, nor the reverse. The sandbox is kept until it is no longer needed.
