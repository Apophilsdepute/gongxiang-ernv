# M06 owner Windows runbook: W1–W10 (isolated sandbox)

| | |
|---|---|
| Who runs it | The project owner, personally |
| Target | **2026-12-14 (Beijing time)** (B3-Q5), before the 2026-12-17 presentation |
| Must also be before | **Sat 2026-12-19 10:00 (Beijing time)**, the start of the fixture order used in W2 |
| Code | Branch `claude/m06-b2-booking-api`, the accepted Batch 3 code or later (see `M06_BATCH3_REPORT.md`) |
| Source | `M06_PLAN.md` §11 (W1–W10); this file is the practical version |

**ACC-M06 needs these W1–W10 results** plus your separate decision. CR-008 applies: the independent human review is optional for classroom acceptance and was not performed. It is required before any real public launch.

## 0. Safety rules (read first)

- Use a **brand-new folder**: `C:\gx-m06-sandbox`.
- Do **not** open, copy, start, upgrade or reset your original M02 installation, its `data\` folder, or any external backup. The fixture-v5 starting database for W1 is created **inside the sandbox** by the accepted M05 code (`main`, `92d2d7b`) (B3-Q5).
- The app always keeps its database in `<project folder>\data`, so a separate clone has its own, separate database.
- Don't run any other installation at the same time. The sandbox uses port **8798**.
- All data, payments, consents and addresses are fictional and simulated. Nothing leaves your computer: the server listens on 127.0.0.1 only.
- At the end of every check, note **"original M02 untouched: yes/no"**.

## 1. Requirements

| Item | Requirement |
|---|---|
| Git for Windows | Any recent version |
| Node.js | **24.15 or newer, below 25**. Check with `node -v` |
| Browser | Chrome or Edge, with one **private/InPrivate window** available for a second person |

**PowerShell:** if `npm` fails with "running scripts is disabled", type `npm.cmd` instead of `npm` (used below). **Do not change the execution policy.**

## 2. Sandbox setup (PowerShell)

1. Clone the repository into the sandbox folder:
   ```bash
   git clone https://github.com/Apophilsdepute/gongxiang-ernv.git C:\gx-m06-sandbox
   ```
2. Go into it:
   ```bash
   cd C:\gx-m06-sandbox
   ```
3. Check that `data\` does not exist yet. This must print `False`:
   ```bash
   Test-Path .\data
   ```
4. Create `.env.local` with your own sandbox-only passcode of **12 or more characters**:
   ```bash
   $passcode = Read-Host "Choose a sandbox-only passcode (12+ characters)"
   if ($passcode.Length -lt 12) { throw "Passcode must be at least 12 characters" }
   @("DEMO_MODE=1", ("OPERATOR_PASSCODE" + "=" + $passcode), "PORT=8798") | Set-Content -Path .\.env.local -Encoding ascii
   ```
5. Check it. It should show `DEMO_MODE=1`, your passcode and `PORT=8798`:
   ```bash
   Get-Content .\.env.local
   ```

**App address for every check:** `http://127.0.0.1:8798/`.

- **Switching persona:** D00 → operator login (your passcode) → switch persona.
- **Two people at once:** use a normal window plus a private window, each logged in separately.
- **Fictional people:**
  - 王阿姨: elderly recipient with her own account.
  - 李女士: family manager of 李奶奶.
  - 李奶奶: recipient with no account.
  - 小陈 (public alias 晨光同学) and 小周 (alias 星河同学): companions.

## 3. Checks

### W1: migration fixture-v5 → fixture-v6, with a verified backup

1. Switch to the accepted M05 code:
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
4. Start the server. It creates a fresh **fixture-v5** database in `C:\gx-m06-sandbox\data`:
   ```bash
   npm.cmd start
   ```
5. As **王阿姨**, open 我 → 我的协商. Note what is there, then edit her bio to `升级前`. Stop the server with **Ctrl+C**.
6. Switch to the M06 code:
   ```bash
   git checkout claude/m06-b2-booking-api
   ```
7. Reinstall:
   ```bash
   npm.cmd ci
   ```
8. Rebuild:
   ```bash
   npm.cmd run build
   ```
9. Start the server again:
   ```bash
   npm.cmd start
   ```
10. Open `http://127.0.0.1:8798/api/health`.

**Pass when:**
- the health page shows `"fixtureVersion":"fixture-v6"`;
- 王阿姨's bio still reads `升级前`;
- `C:\gx-m06-sandbox\data\backups\demo-fixture-v5-….sqlite` exists;
- the server log shows no error.

### W2: Path A, self-booking (王阿姨)

1. As **小陈**: 发现 → open 王阿姨's mahjong order → apply at the suggested time and price.
2. As **王阿姨** (private window): 我 → 我的协商 → open it → accept.
3. On the same proposal screen, the **booking panel** shows 「发起预约」. Choose the fictional Haidian venue and confirm.
4. As **小陈**, open 我 → 我的预约 → the booking → accept the meeting place.
5. As **王阿姨**, open the booking. The **consent card** says only she can decide. Choose 「我同意此次到访」.
6. Make the mock payment.

**Pass when:**
- the booking shows 「预约已确认（模拟）」 and 「模拟支付：已支付（模拟）」;
- every screen says it is a simulated payment with no real charge;
- 小陈 sees 「查看见面信息」, and the sheet shows fictional details only.

### W3: Path B, through the OPS simulation (李女士 for 李奶奶)

1. As **李女士**: 发现 → 晨光同学's profile → send a direct request for 李奶奶 (home visit, Xicheng).
2. As **小陈**, accept the request.
3. As **李女士**, book using the booking panel.
4. As **小陈**, accept the place.
5. In the OPS console, open 「长者本人到访同意（模拟，仅无账户长者）」. Record 「长者同意」 for the 李奶奶 booking.
6. As **李女士**, make the mock payment.

**Pass when:**
- the OPS screen shows no price;
- the booking is confirmed.

### W4: a manager can never consent

On a 李奶奶 booking awaiting consent, check 李女士's booking screen.

**Pass when:**
- 李女士's booking screen has **no consent card**;
- the OPS list never shows 王阿姨's bookings, because she has her own account.

### W5: Option D

1. Make a new 李奶奶 booking and record 「长者不同意」 in OPS.

   **Pass when:** the proposal screen explains that a new start time or duration is needed, and there is no 「发起预约」.
2. As **小陈**, counter with a **price-only** change; as **李女士**, accept it.

   **Pass when:** there is still no 「发起预约」.
3. Counter with a **new start time** and accept it.

   **Pass when:** 「发起预约」 appears.
4. Book again, have the place accepted, and record 「长者不同意」 again.

   **Pass when:** the request has ended (withdrawn) and the panel says it will not ask again.

A venue decline (小陈 「拒绝此地点」) never counts as a refusal.

### W6: double payment

1. On a booking awaiting payment, open the pay confirmation and **double-click** the confirm button.

**Pass when:**
- the booking is confirmed once;
- the screen shows paid (simulated);
- refreshing never shows a second payment.

### W7: meeting-detail privacy (D3)

1. Before confirmation, check 小陈's booking screen.

   **Pass when:** it shows no 李奶奶/王阿姨/李女士 name, only a fictional public label.
2. After confirmation, open 「查看见面信息」.

   **Pass when:** the sheet shows the fictional details. 李女士, 王阿姨 and 小周 never see this button.
3. Close the sheet.

   **Pass when:** the details are gone from the screen.

### W8: cancellation, OPS withdrawal, old link

1. As **小陈**, cancel a confirmed booking (before its start).

   **Pass when:**
   - the booking shows 「预约已取消」;
   - 李女士 sees 「模拟支付：已退回（模拟）」;
   - 小陈 no longer sees 「查看见面信息」.
2. On another confirmed 李奶奶 booking, record 「长者撤回同意」 in OPS.

   **Pass when:** the booking is cancelled and released.

### W9: revocation and restriction

1. Revoke 李女士's authorization in the OPS console (受助老人确认).

   **Pass when:**
   - 李女士's booking screen changes to 「无法查看此预约」;
   - 小陈 sees the cancelled booking with a neutral reason (「预约已由需求方结束」) and no meeting details.
2. In OPS accounts, set 王阿姨 to restricted.

   **Pass when:** she can still refuse or withdraw, but cannot give consent.

### W10: reset, English, both widths

1. Reset the demo from the OPS console.

   **Pass when:** 我的预约 is empty.
2. Switch to English and repeat a short Path A booking. Do it once at a phone width (or the browser's 375 px device mode) and once at a desktop width.

   **Pass when:** every screen is fully English and readable at both widths.

## 4. Result form

```
M06 W1–W10 owner results — sandbox C:\gx-m06-sandbox, commit ________
W1  Migration v5→v6, backup, data kept ............ PASS / FAIL  notes:
W2  Path A self-booking + own consent ............. PASS / FAIL  notes:
W3  Path B via OPS consent ........................ PASS / FAIL  notes:
W4  Manager cannot consent ........................ PASS / FAIL  notes:
W5  Option D (refusal, price-only, reschedule, end)  PASS / FAIL  notes:
W6  Double payment → one charge .................. PASS / FAIL  notes:
W7  D3 privacy .................................... PASS / FAIL  notes:
W8  Cancel, OPS withdraw, old link ................ PASS / FAIL  notes:
W9  Revocation and restriction .................... PASS / FAIL  notes:
W10 Reset, English, 375 / 1280 px ................. PASS / FAIL  notes:
Original M02 installation/database/backups untouched: yes / no
```
