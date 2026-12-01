# M07 owner Windows runbook: W1–W10 (isolated sandbox)

| | |
|---|---|
| Who runs it | The project owner, personally. Nobody else's result counts. |
| Target | Before the presentation on **Thu 2026-12-17 (Beijing time)** |
| Must also be before | **Sat 2026-12-19 10:00 (Beijing time)** — the start of the fixture order 王阿姨 uses in W2 (an order whose start has passed can no longer be booked) |
| Starting code (W1 only) | `main` = `0d49d62d803cf48317cd8aa7a4f181fea8cad2c7` (accepted M06, **fixture-v6**) |
| M07 code under test | Branch `claude/upbeat-allen-6d3vq4`, commit **`8c867acfb7a8452d0885908a796d7a13f83b74da`** (the Batch 4 tested commit; see `M07_BATCH4_REPORT.md` §8) |
| Source | `M07_PLAN.md` §G (W1–W10); this file is the practical version |

**Final ACC-M07 needs these W1–W10 results plus your separate decision.** Automated tests, CI and the implementing agent's checks do **not** replace them. CR-009: independent human review was not performed; it is required before any real public launch.

## 0. Safety rules (read first)

- Use a **brand-new folder**: `C:\gx-m07-sandbox`. Do not reuse `C:\gx-m05-sandbox` or `C:\gx-m06-sandbox`, and do not open, copy, start, upgrade or reset your **original M02 installation**, its `data\` folder or any external backup.
- The fixture-v6 starting database for W1 is created **inside the sandbox** by the accepted M06 code (`main`).
- The app always keeps its database in `<project folder>\data`, so this clone has its own, separate database.
- Run nothing else on the same port. The sandbox uses port **8797** and listens on 127.0.0.1 only.
- All people, money, consents, places, notices and emergencies are fictional and simulated. No SMS, WeChat, payment, emergency service or contact is ever contacted.
- At the end of every check, note **"original M02 untouched: yes/no"**.

## 1. Requirements

| Item | Requirement |
|---|---|
| Git for Windows | Any recent version. Check: `git --version` |
| Node.js | **24.15 or newer, below 25**. Check: `node -v` |
| Browser | Chrome or Edge, with a **private/InPrivate window** available for a second person |

**PowerShell:** if `npm` fails with "running scripts is disabled", type `npm.cmd` instead of `npm` (used below). **Do not change the execution policy or any security setting.**

## 2. Sandbox setup (PowerShell)

1. Check the folder does not exist yet. This must print `False`:
   ```bash
   Test-Path C:\gx-m07-sandbox
   ```
2. Clone into it:
   ```bash
   git clone https://github.com/Apophilsdepute/gongxiang-ernv.git C:\gx-m07-sandbox
   ```
3. Go into it:
   ```bash
   cd C:\gx-m07-sandbox
   ```
4. Check there is no database yet. This must print `False`:
   ```bash
   Test-Path .\data
   ```
5. Create `.env.local` with a **sandbox-only** passcode of 12 or more characters (never reuse a real password):
   ```bash
   $passcode = Read-Host "Choose a sandbox-only passcode (12+ characters)"
   if ($passcode.Length -lt 12) { throw "Passcode must be at least 12 characters" }
   @("DEMO_MODE=1", ("OPERATOR_PASSCODE" + "=" + $passcode), "PORT=8797") | Set-Content -Path .\.env.local -Encoding ascii
   ```
6. Check it shows `DEMO_MODE=1`, your passcode and `PORT=8797`:
   ```bash
   Get-Content .\.env.local
   ```

**App address for every check:** `http://127.0.0.1:8797/`. **Stop the server** with **Ctrl+C** in its PowerShell window.

**How to act as someone:** 我的 → 演示入口 → 操作员登录 (your passcode) → 切换虚构角色 → pick the persona. The operator session stays logged in while you act as a persona.

**Fictional people:**
- 王阿姨: elderly recipient **with her own account** (she decides her own consents).
- 李女士: family manager of 李奶奶 (authorization `ma-li-1`).
- 李奶奶: recipient **without an account** (her decisions are simulated by the operator).
- 小陈 (public alias 晨光同学): companion.
- 审核员 (`p-moderator`): the moderator.

**Demo time:** the M07 rules are illustrative (O-05/O-06 open). Visits happen on 2026-12-19 / 2026-12-21, so you move **demo time forward** instead of waiting:
- on a booking screen, while logged in as operator and acting as a persona, the box **演示控制（操作员）** offers 「跳至可到达时间 / 开始时间 / 结束时间 / 签退截止 / 复核截止」, 「结算此预约（如已到期）」 and the desk records;
- OPS console → **到访与演示时间（模拟）** offers +15 分钟 / +1 小时 / +1 天, 「执行到期结算」 and, after 「打开到访模拟」, the arrival simulation for 李奶奶. Opening the arrival simulation clears the persona you were acting as (so no persona can be the actor); the clock and settlement buttons do not.
- Time only moves forward. **Moving time never settles anything by itself**; settlement is the separate 「执行到期结算」 / 「结算此预约」 button. 「重置为初始测试数据」 returns time to the real clock (and deletes all demo data).

**Two short flows used below** (all steps through the UI):
- **Book Path A (王阿姨):** 小陈: 发现 → 王阿姨's mahjong order (Sat 12-19 10:00) → apply at the suggested time and price. 王阿姨: 我的 → 我的协商 → accept → 发起预约 (Haidian venue). 小陈: 我的 → 我的预约 → accept the place. 王阿姨: 我同意此次到访 → 模拟支付 → booking shows 「预约已确认（模拟）」.
- **Book Path B (李女士 for 李奶奶):** 李女士: 发现 → 晨光同学 → direct request for 李奶奶 (home, Xicheng, **Mon 12-21 15:00**, 90 min). 小陈: accept. 李女士: 发起预约. 小陈: accept the place. OPS console → 长者本人到访同意（模拟，仅无账户长者） → 记录：长者同意. 李女士: 模拟支付.

## 3. Checks

### W1: upgrade fixture-v6 → fixture-v7, verified backup, binding back-fill

1. Switch to the accepted M06 code:
   ```bash
   git checkout 0d49d62d803cf48317cd8aa7a4f181fea8cad2c7
   ```
2. Install, build and start (this creates a fresh **fixture-v6** database in `C:\gx-m07-sandbox\data`):
   ```bash
   npm.cmd ci
   ```
   ```bash
   npm.cmd run build
   ```
   ```bash
   npm.cmd start
   ```
3. Open `http://127.0.0.1:8797/api/health`. It must show `"fixtureVersion":"fixture-v6"`.
4. Using the M06 UI, **book Path B** to the confirmed state (the M06 screens; no visit features yet). Then as 王阿姨 edit her bio to `升级前`. Note the booking's time and price.
5. Stop the server (**Ctrl+C**). Switch to the M07 code under test:
   ```bash
   git checkout 8c867acfb7a8452d0885908a796d7a13f83b74da
   ```
6. Reinstall, rebuild and start:
   ```bash
   npm.cmd ci
   ```
   ```bash
   npm.cmd run build
   ```
   ```bash
   npm.cmd start
   ```
7. Open `http://127.0.0.1:8797/api/health`, then list the backups:
   ```bash
   Get-ChildItem .\data\backups
   ```

**Pass when:**
- health shows `"fixtureVersion":"fixture-v7"`;
- `data\backups\demo-fixture-v6-….sqlite` exists (keep it; do not open it with the app);
- 王阿姨's bio still reads `升级前`;
- 李女士 and 小陈 still see the confirmed Path B booking with the same time and price, and now a **到访流程（演示）** card that says 「已预约，陪伴者尚未到达」 and 「模拟款项：已冻结，尚未结算」 (the binding back-fill to 李女士's authorization keeps her actions available);
- the server window shows no error.

**Recovery:** if W1 fails, stop, copy the PowerShell output, and do not continue; delete `C:\gx-m07-sandbox` only after recording the evidence.

### W2: normal visit with the demo clock (Path A)

1. **Book Path A.** Then, acting as 小陈 on the booking, use 演示控制 → 「跳至可到达时间」.
2. 小陈: 到访流程 → 「我已到达」 → confirm.
3. 王阿姨 (private window): open the booking. The card explains that arrival confirmation is separate from the booking consent. 「我确认陪伴者到访」 → confirm.
4. 小陈: 「签到，开始陪伴」, then 「签退」.
5. 王阿姨: the card says 签退并不等于结算. 「确认完成」 → confirm.

**Pass when:** the card ends at 「已完成：委托方确认完成，已模拟付款给陪伴者」 with 「模拟款项：已付给陪伴者」; before step 5 the money showed 「已冻结，尚未结算」; 王阿姨 → 我的 → 模拟通知 lists the visit notices with the label 「模拟通知 · 未发送短信/微信」.

### W3: OPS arrival for 李奶奶 (no account)

1. Reset (OPS → 重置为初始测试数据), then **book Path B**.
2. As 小陈 on the booking: 演示控制 → 「跳至可到达时间」, then 「我已到达」.
3. OPS console → 到访与演示时间（模拟） → 「打开到访模拟」. Find the booking (shown only by a short reference and time; no names or price) → 「记录：长者同意到访」 → confirm.

**Pass when:** the list shows no name, price or meeting detail; after recording, 小陈's card shows 「长者本人已确认到访，可签到开始」; 王阿姨's bookings never appear in this list; opening the simulation leaves no persona selected (the OPS console shows 「当前模拟身份：无」).

### W4: arrival refusal blocks check-in

1. Reset, **book Path A**, jump to 可到达时间, 小陈: 「我已到达」.
2. 王阿姨: 「我不同意此次到访」 → confirm.

**Pass when:** the card shows 「长者本人拒绝了到访，已模拟退还」 and 「长者本人拒绝了到访，不能签到。」, money 「已退还给委托方」; 小陈's card offers **no** 「签到」 button.

### W5: dispute → moderator

1. Reset, **book Path A**, and complete arrival, grant, check-in and check-out as in W2.
2. 王阿姨: 「提出争议」 → choose a reason (e.g. 时长少于约定) → confirm. The card shows 「已提出争议，等待审核员处理」 and no 「确认完成」.
3. Act as 审核员: 我的 → 审核台（模拟）. Under 待处理的到访, the booking shows the dispute reason, 「模拟款项：已冻结」 and two decisions.
4. Choose 「裁定：退还给委托方」 → confirm.

**Pass when:** the item leaves the queue; 王阿姨's card shows 「审核员裁定：已模拟退还给委托方」 and 「已退还给委托方」; the moderator screen never shows a name, address or meeting detail.

### W6: automatic settlement after D, only with the sweep

1. Reset, **book Path A**, and complete arrival, grant, check-in and check-out.
2. Acting as 王阿姨 on the booking: 演示控制 → 「跳至复核截止」. Reload. The card still says 「已签退，等待确认完成」 (moving time settled nothing).
3. 「结算此预约（如已到期）」.
4. Press it again.

**Pass when:** after step 3 the result line says 已结算 and the card shows 「已完成：复核截止后由演示结算处理，已模拟付款给陪伴者」; after step 4 the result says 无需处理 and the money is unchanged (paid once).

### W7: double check-out and replay

1. Reset, **book Path A**, arrival, grant and check-in.
2. Open the same booking as 小陈 in **two** windows (normal + private, both acting as 小陈).
3. Window 1: 「签退」 and **double-click** the confirm button.
4. Window 2 (still showing 「签退」): 「签退」 → confirm.

**Pass when:** window 1 shows 「已签退，等待确认完成」 once; window 2 explains 「显示的信息已过期：已刷新为最新状态，请重新确认后再操作。」 (or shows the same state) and **does not** check out again; the money stays 「已冻结，尚未结算」.

### W8: no-show, late cancellation and emergency

1. **No-show:** reset, **book Path A**. Acting as 王阿姨 on the booking: 「跳至开始时间」, then OPS console → 到访与演示时间 → **+15 分钟** twice. Back on the booking: 「报告陪伴者未到」 → confirm.
   **Pass when:** 「陪伴者未到，已模拟退还」, money 「已退还给委托方」.
2. **Late cancellation:** reset, **book Path A**, 「跳至可到达时间」 (30 minutes before the start). 王阿姨: 「取消预约」 → confirm.
   **Pass when:** the booking shows 「预约已取消」 and the card has no visit actions.
3. **Emergency:** reset, **book Path A**, arrival, grant, check-in. 王阿姨: 「紧急情况（模拟）」.
   **Pass when:** the confirmation shows exactly 「演示：未联系任何紧急服务或联系人」; after confirming, the card shows 「需要审核员复核」; nothing outside the app happens.

### W9: revocation in the window, then re-authorization

1. Reset, **book Path B**, 「跳至可到达时间」, 小陈: 「我已到达」.
2. OPS console → 受助老人确认（模拟） → 模拟撤销授权 for 李女士.
   **Pass when:** 李女士's booking screen changes to 「无法查看此预约」; 小陈's card shows 「家人授权已撤销，已模拟退还」.
3. On the same OPS screen, 模拟发起家属关联申请: 李奶奶 / 李女士 → 提交申请（待确认）, then 模拟确认授权 for the new request.
4. 李女士: 我的 → 我的预约 → the booking.

**Pass when:** the booking is readable again with 「家人授权已撤销，已模拟退还」; there is **no** 我已到达 / 签到 / 确认完成 / 提出争议 / 报告陪伴者未到 button. (The approved exception: 「报告问题」 may appear; a report filed here never blocks payment.) 李女士 → 模拟通知 shows **none** of the earlier notices for this booking.

### W10: reset, English, 375 / 1280 px

1. Reset. **Pass when:** 我的预约 is empty and the OPS clock shows 「未调整」.
2. Switch to **English**, **book Path A** and run W2 again at a phone width (Chrome/Edge device mode, 375 px), then reopen the booking at a desktop width.
3. Still in **English** at **375 px**: reset, **book Path A** and repeat W5 steps 1–3 (stop before deciding). Look at the moderator desk (Moderation desk (simulated)).

**Pass when:** every screen (visit card, operator tools, moderator desk, notices) is fully English, readable, with no sideways scrolling, at both widths. On the moderator desk, the two decisions **"Decide: pay out to the companion"** and **"Decide: release to the requester"** both show their full wording inside the visit card, stacked one above the other (FIX-2), and each opens its own confirmation (press **Cancel**). The open-case badge "Service not offered · reject only" and **View ›** stay fully visible (FIX-1).

## 4. Evidence to capture

For every check: a screenshot of the final screen (both windows where two are used), the commit (`git rev-parse HEAD`), and for W1 the `Get-ChildItem .\data\backups` output and the health page.

## 5. Result form

```
M07 W1–W10 owner results — sandbox C:\gx-m07-sandbox, M07 commit ________ (W1 start: 0d49d62)
Date / time (Beijing): ________
W1  Upgrade v6→v7, backup, back-fill .............. PASS / FAIL  notes:
W2  Normal visit with the demo clock .............. PASS / FAIL  notes:
W3  OPS arrival for 李奶奶 ......................... PASS / FAIL  notes:
W4  Refusal blocks check-in ....................... PASS / FAIL  notes:
W5  Dispute → moderator ........................... PASS / FAIL  notes:
W6  Auto-settle after D, only with the sweep ...... PASS / FAIL  notes:
W7  Double check-out / replay ..................... PASS / FAIL  notes:
W8  No-show, late cancel, emergency ............... PASS / FAIL  notes:
W9  Revoke in window + re-authorize ............... PASS / FAIL  notes:
W10 Reset, English, 375 / 1280 px ................. PASS / FAIL  notes:
Original M02 installation/database/backups untouched: yes / no
M05/M06 sandboxes untouched: yes / no
```

## 6. Recorded owner results (WIN-M07-EVID, 2026-12-01, Beijing time)

Recorded with ACC-M07; the blank form in §5 is kept unchanged for reference.

All ten checks are **owner-reported**: the project owner personally executed them on Windows in the isolated sandbox `C:\gx-m07-sandbox`, with W1 starting from the accepted M06 commit `0d49d62d803cf48317cd8aa7a4f181fea8cad2c7` (fixture-v6) and the M07 application at the tested code `8c867acfb7a8452d0885908a796d7a13f83b74da`. The implementing agent did not run, observe or independently verify any Windows step and holds no Windows screenshots, logs or databases; none is claimed here.

| Check | Scope | Owner-reported result | Owner note |
|---|---|---|---|
| W1 | Database migration (fixture-v6 → fixture-v7), backup and data preservation | **PASS** | — |
| W2 | Normal visit lifecycle, arrival consent, completion, settlement and simulated notifications | **PASS** | The owner temporarily opened the wrong application version; reopening the correct M07 sandbox resolved it. No application defect was identified. |
| W3 | Accountless elderly recipient arrival consent (OPS simulation) | **PASS** | The owner additionally performed check-in after the successful arrival consent; it succeeded and does not invalidate the check. |
| W4 | Arrival refusal and simulated refund | **PASS** | — |
| W5 | Dispute handling, moderator privacy and resolution | **PASS** | — |
| W6 | Deadline-based settlement and idempotency | **PASS** | — |
| W7 | Duplicate check-out and replay protection | **PASS** | — |
| W8 | No-show, late cancellation and emergency simulation | **PASS** | — |
| W9 | Family authorization revocation and restricted re-authorization | **PASS** | — |
| W10 | Reset, English interface, mobile and desktop layouts, FIX-1 and FIX-2 | **PASS** | — |

- **Owner statements:** the original M02 installation, its database and its backups remained untouched; the M05 and M06 sandboxes remained untouched.
- **L-B4-8:** the owner's W10 requirement is satisfied (owner-reported).
