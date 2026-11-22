# M05 owner Windows runbook: W1–W10 (isolated sandbox)

| | |
|---|---|
| Who runs it | The project owner, personally |
| Target | **2026-12-16 (Beijing time)**, before the 2026-12-17 presentation |
| Must also be before | **Sat 2026-12-19 10:00 (Beijing time)**, the first fixture order's start time |
| Code | Branch `claude/wonderful-galileo-jt7l4w`, accepted Batch 3 code `a8fa1f5` or later |
| Source | `M05_IMPLEMENTATION_REPORT.md` §9; this file is the practical version |

ACC-M05-B3 is recorded. **ACC-M05 needs these W1–W10 results** plus your separate decision.

## 0. Safety rules (read first)

- Use a **brand-new folder**: `C:\gx-m05-sandbox`.
- Do **not** open, copy, start, upgrade or reset your original M02 installation, its `data\` folder or any external backup.
- The app always keeps its database in `<project folder>\data`. A separate clone therefore has its own, separate database.
- Don't run the original installation at the same time. The sandbox uses port **8797** so the two are never confused.
- All data is fictional. Nothing leaves your computer: the server listens on 127.0.0.1 only.

## 1. Requirements

| Item | Requirement |
|---|---|
| Git for Windows | Any recent version |
| Node.js | **24.15 or newer, below 25**. Check with `node -v` |
| Browser | Chrome or Edge, with one **private/InPrivate window** available for a second person |

**About PowerShell:** if `npm` fails with "running scripts is disabled", type `npm.cmd` instead of `npm`. That is already used below. **Do not change the execution policy.**

## 2. Sandbox setup (PowerShell)

1. Clone the repository into the sandbox folder:
   ```bash
   git clone https://github.com/Apophilsdepute/gongxiang-ernv.git C:\gx-m05-sandbox
   ```
2. Go into it:
   ```bash
   cd C:\gx-m05-sandbox
   ```
3. Check that `data\` does not exist yet. This must print `False`:
   ```bash
   Test-Path .\data
   ```
4. Create `.env.local`. Replace the passcode with your own sandbox-only value of **12 or more characters**:
   ```bash
   
$passcode = Read-Host "Choose a sandbox-only passcode (12+ characters)"
if ($passcode.Length -lt 12) { throw "Passcode must be at least 12 characters" }

@(
  "DEMO_MODE=1"
  ("OPERATOR_PASSCODE" + "=" + $passcode)
  "PORT=8797"
) | Set-Content -Path .\.env.local -Encoding ascii

   ```
5. Check it. It should show three lines: `DEMO_MODE=1`, your passcode and `PORT=8797`:
   ```bash
   Get-Content .\.env.local
   ```

**App address for every check:** `http://127.0.0.1:8797/`. Persona switching: D00 → operator login (your passcode) → switch persona. To have two people at once, use a normal window plus a private window, each logged in separately.

## 3. Checks

Steps and expected results are from report §9. Tick each one in §4 as you go.

### W1: migration preserves data (fixture-v4 → fixture-v5)

1. Switch to the accepted M04 code:
   ```bash
   git checkout main
   ```
2. Install:
   ```bash
   npm.cmd ci
   ```
3. Build:
   ```bash
   npm.cmd run build
   ```
4. Start the server. It creates a fresh fixture-v4 database in `C:\gx-m05-sandbox\data`:
   ```bash
   npm.cmd start
   ```
5. In the browser, as **王阿姨**, create and submit one request. Note its category. Then stop the server with **Ctrl+C**.
6. Switch to the M05 code:
   ```bash
   git checkout claude/wonderful-galileo-jt7l4w
   ```
7. Confirm it is at `a8fa1f5` or a later commit:
   ```bash
   git log --oneline -1
   ```
8. Reinstall:
   ```bash
   npm.cmd ci
   ```
9. Rebuild:
   ```bash
   npm.cmd run build
   ```
10. Start the server again:
    ```bash
    npm.cmd start
    ```
11. Open `http://127.0.0.1:8797/api/health`.

**Pass when:**
- `/api/health` shows `fixture-v5`.
- `C:\gx-m05-sandbox\data\backups\demo-fixture-v4-….sqlite` exists.
- 王阿姨's 我的陪伴需求 still shows the request from step 5, unchanged.
- 我的 → 我的协商 shows 暂无协商.

### W2: Path A (AT-07)

1. As **小周** → 发现 → the 麻将/棋牌 (海淀) card → 申请陪伴.
2. Check that the form shows 固定时间：2026-12-19 10:00 and 报价 80. Tap 提交.
3. Tap 提出新条款, clear the price, **type 100 on the keyboard**, and tap 提交.
4. Switch to **王阿姨** → 我的 → 我的陪伴需求 → the 麻将 request → 申请与协商 → 星河同学 → 接受此版本 → confirm.
5. Switch to **小陈** → 发现.

**Pass when:**
- After step 3: 第 2 版, ¥100.
- After step 4, both sides show 意向已达成 · 尚未确认预约, with 第 2 版, 2026-12-19 10:00, 120 分钟 and ¥100.
- The four M06 buttons (长者本人同意 / 模拟支付 / 预约确认 / 见面地址) are greyed out and do nothing.
- 小周 never sees 王阿姨's name, a description or an order number.
- After step 5, the 麻将 request is gone from 小陈's 发现.

### W3: Path B (direct request) gives the same agreed summary

1. As **王阿姨** → 发现 → 星河同学 → 发起预约请求.
2. Check that 区域 offers only 朝阳区附近 and 东城区附近, and that date 2026-12-21 (Monday) shows 该日期没有可选时间.
3. Choose 麻将/棋牌, 朝阳区附近, 公共场所, 2026-12-19, 120 分钟, 14:00. The price shows 100. Tap 提交.
4. Switch to **小周** → 我的 → 我的协商 → open it → 接受此版本.

**Pass when:** step 2 holds, and both sides then show the same agreed layout as W2, plus 陪伴者参考价 ¥50/小时.

### W4: reopening an agreement (P-07)

1. As **小陈** → 发现 → 聊天陪伴 (西城) → 申请陪伴 → date 2026-12-21, time 14:30 → 提交.
2. As **李女士** → 我的陪伴需求 → the 西城 request → 申请与协商 → accept it.
3. As **小陈** → 我的协商 → open it → 提出新条款 → time 15:00 → 提交.
4. Switch to **小周** → 发现.

**Pass when:**
- The negotiation shows 条款修改中 · 需求已为本协商保留.
- In 条款记录, 第 1 版 is marked 已被新版本取代.
- After step 4, 西城 聊天陪伴 is not listed for 小周.

### W5: withdrawing releases the request

As **李女士**, open the W4 negotiation → 退出协商 → confirm.

**Pass when:** both sides show 已撤回, and 小周's 发现 lists 西城 聊天陪伴 again.

### W6: a change under an open dialog, and a double submit

1. As **小周**, apply to 西城 聊天陪伴 for 2026-12-20 at 15:00.
2. **Normal window:** 李女士 opens that negotiation and taps 接受此版本, but does **not** confirm.
3. **Private window:** 小周 opens it → 提出新条款 → price 70 → 提交.
4. **Private window:** 小周 opens 提出新条款 again, chooses another price, and **double-clicks** 提交.

**Pass when:**
- Within about 3 seconds of step 3, 李女士's dialog closes with 协商在您查看期间已更新，请先查看最新版本。 and 第 2 版 ¥70 is shown. Nothing was accepted.
- Step 4 adds exactly one version: 第 3 版, never 第 4 版.

### W7: refused inputs

On the W6 negotiation, as **小周**:
1. 提出新条款 → clear the price → type 5.
2. Change the price to 80, choose date 2026-12-23 → 提交.

**Pass when:**
- Step 1: 请输入 ¥20–¥500 之间的整数金额 is shown and 提交 is greyed out.
- Step 2: 所选时间不在允许范围内 is shown, the form stays open, and the version number does not change.

### W8: restriction, revocation and closing

1. Operator console → 模拟核验与风险限制 → 施加模拟风险限制 on **小周**. Open the W6 negotiation as 小周, then as 李女士. Then tap 解除模拟限制.
2. Keep 李女士's W6 negotiation open in one window. In the other window, operator console → 受助老人确认（模拟） → revoke 李女士's authorization.
3. As **王阿姨** → 我的陪伴需求 → the 麻将 request from W2 → 关闭需求. Then open the W2 negotiation as **小周**.

**Pass when:**
- Step 1: 小周 sees only 退出协商. 李女士 sees 暂不可推进…, with only 拒绝 and 退出协商.
- Step 2: within a few seconds 李女士's screen shows 无权限或不存在 and stays that way. 小周 sees 暂不可推进 with only 退出协商.
- Step 3: 小周 sees 已失效 · 需求已关闭.

### W9: privacy and outsiders

1. Copy the address of an open negotiation from 小周's window. It looks like `#/proposal/ng-…`.
2. Open that address as **小林**, as **赵老师**, and as the operator with no persona.

**Pass when:**
- Each gets 无权限或不存在, with no terms shown.
- In W2–W8, 小周's and 小陈's screens never showed 王阿姨, 李奶奶 or 李女士, an order description, or an order number.

### W10: reset, language and screen size

1. Operator console → 重置为初始测试数据 → type 重置.
2. Repeat W2 in **English** (language button), once at phone width (375 px, or browser device mode) and once at full desktop width.

**Pass when:**
- After reset, 我的协商 shows 暂无协商 for 小周 and 王阿姨.
- `/api/health` shows `fixture-v5`, and the reset notice names fixture-v5.
- In English the agreed banner reads "Terms agreed — not a confirmed booking", and all interface text is English. (Fictional names and aliases stay as they are.)
- No sideways scrolling, and buttons are readable.

## 4. Results checklist (copy, fill in, and send back)

```
M05 W1–W10 owner results — sandbox C:\gx-m05-sandbox
Date/time (Beijing): ____________   Commit (git log --oneline -1): ________
Node version (node -v): ________     Browser: ________

W1  Migration v4→v5, backup, data kept ............ PASS / FAIL  notes:
W2  Path A AT-07 (¥80 → ¥100, accept, not booking) . PASS / FAIL  notes:
W3  Path B convergence (星河同学) ..................... PASS / FAIL  notes:
W4  Reopen keeps reservation (P-07) ................. PASS / FAIL  notes:
W5  Withdraw re-lists the request ................... PASS / FAIL  notes:
W6  Dialog closes on change; double submit = 1 ...... PASS / FAIL  notes:
W7  Refused price / date, clear errors .............. PASS / FAIL  notes:
W8  Restriction, revocation, closing ................ PASS / FAIL  notes:
W9  Privacy; outsiders denied ....................... PASS / FAIL  notes:
W10 Reset, English, 375 px and desktop .............. PASS / FAIL  notes:

Original M02 installation, database and backups untouched: YES / NO
```

## 5. Afterwards

- Stop the server with **Ctrl+C**.
- Keep `C:\gx-m05-sandbox` as evidence, or delete it. Never copy anything from it into the original installation.
- If a check fails, note exactly what you saw (a screenshot helps) and the step. Don't repeat or work around the step.
