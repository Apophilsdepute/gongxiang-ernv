# M08 owner Windows runbook: W1–W10 (isolated sandbox)

| | |
|---|---|
| Who runs it | The project owner, personally. Nobody else's result counts. |
| Starting code (W1 only) | `main` = `a4a6f87027f4aeb3ccc36db3c36c9060eb09b097` (accepted M07, **fixture-v7**) |
| M08 code under test | Branch `claude/determined-bohr-b2931m`, commit **`7640f50`** (`7640f50b3ba5e3619334e050b5f713bc4cbc1e62`) (the Batch 3 tested commit after AUTH-M08-B3-FIX-1; see `M08_BATCH3_REPORT.md` §9) |
| Expected fixture after W1 | **fixture-v8** |
| Source | `M08_PLAN.md` §M (W1–W10) plus the Batch 3 identity checks; this file is the practical version |

**Final ACC-M08 needs these results plus your separate decision.** Automated tests, CI and the implementing agent's checks do not replace them. CR-010: independent human review was not performed; it is required before any real public launch.

## 0. Safety rules (read first)

- Use a **brand-new folder**: `C:\gx-m08-sandbox`. Do not reuse any earlier sandbox, and do not open, copy, start, upgrade or reset your **original installations**, their `data\` folders or any external backup.
- The fixture-v7 starting database is created **inside the sandbox** by the accepted M07 code (`main`).
- The app keeps its database in `<project folder>\data`, so this clone has its own, separate database.
- Run nothing else on port **8798**. The sandbox listens on **127.0.0.1 only**.
- Everything is fictional and simulated. No SMS, WeChat, e-mail, payment, emergency service or contact is ever contacted; chat messages never leave the computer.
- At the end of every check, note **"original installations untouched: yes/no"**.

## 1. Requirements
| Item | Requirement |
|---|---|
| Git for Windows | Any recent version (`git --version`) |
| Node.js | **24.15 or newer, below 25** (`node -v`) |
| Browser | Chrome or Edge, with a private/InPrivate window for a second person and the ability to open **two tabs** in one window |

**PowerShell:** if `npm` fails with "running scripts is disabled", type `npm.cmd` instead of `npm`. Do not change the execution policy or any security setting.

## 2. Sandbox setup (PowerShell)
1. `Test-Path C:\gx-m08-sandbox` must print `False`.
2. `git clone https://github.com/Apophilsdepute/gongxiang-ernv.git C:\gx-m08-sandbox`
3. `cd C:\gx-m08-sandbox`
4. `Test-Path .\data` must print `False`.
5. Create `.env.local` with a **sandbox-only** passcode (12+ characters, never a real password):
   ```bash
   $passcode = Read-Host "Choose a sandbox-only passcode (12+ characters)"
   if ($passcode.Length -lt 12) { throw "Passcode must be at least 12 characters" }
   @("DEMO_MODE=1", ("OPERATOR_PASSCODE" + "=" + $passcode), "PORT=8798") | Set-Content -Path .\.env.local -Encoding ascii
   ```
6. `Get-Content .\.env.local` shows `DEMO_MODE=1`, your passcode and `PORT=8798`.

**App address:** `http://127.0.0.1:8798/`. **Stop the server** with Ctrl+C. **Acting as someone:** 我的 → 演示入口 → 操作员登录 → 切换虚构角色. **Fictional people:** 王阿姨 (own account), 李女士 (manager of 李奶奶, who has no account), 小陈 (companion, alias 晨光同学), 小林, 小周, 审核员 (moderator).

## 3. Checks

### W1 — v7 → v8 upgrade with a verified backup; existing data preserved
1. `git checkout a4a6f87027f4aeb3ccc36db3c36c9060eb09b097`, `npm ci`, `npm run build`, `npm start`. Open the app; OPS console shows **fixture-v7**. Book Path A as in the M07 runbook (王阿姨 + 小陈, through 预约已确认). Stop the server.
2. `git fetch origin claude/determined-bohr-b2931m`, `git checkout 7640f50b3ba5e3619334e050b5f713bc4cbc1e62`, `npm ci`, `npm run build`, `npm start`.
3. **Expected:** the server starts; OPS console shows **fixture-v8**; `data\backups` contains a new `demo-fixture-v7-…` file; the Path A booking is unchanged; 消息 shows the seeded conversation 王阿姨 ↔ 小林.

### W2 — seeded request: one message until accepted
As 小陈: 消息 → 消息请求 → 小林's request → no composer is shown → 接受 → send a reply → reload: it is still there. **Expected:** before accepting, only the request message is visible and no reply is possible.

### W3 — a new request is limited to one message; decline; no re-request; reconsider
As 小周: 消息 → 成员 → pick 王阿姨 → write one message → 发送请求. As 王阿姨: open it → 拒绝. As 小周: try another request to 王阿姨 → a neutral refusal. As 王阿姨: 消息请求 → 我已拒绝的请求 → 重新考虑并接受 → both can now chat.

### W4 — block and unblock
As 王阿姨: 成员 → 屏蔽 小林. As 小林 (second window): the conversation is unavailable, with neutral copy (no "you were blocked"). As 王阿姨: 屏蔽列表 → 取消屏蔽 → the conversation is back.

### W5 — booking chat on Path A
As 王阿姨: open the Path A booking → 预约会话 → the yellow banner says chat is not an agreement, with a link back to the booking's formal actions → send a message that "agrees to a new price". **Expected:** the booking's price, consent and payment are unchanged. Messages show role labels (预约人本人 / 陪伴同学), never names. As 小周 (unselected): `#/booking-chat/<that id>` shows 该会话不可用.

### W6 — family path; revocation removes the manager's chat
Book Path B (李女士 for 李奶奶). As 李女士: 预约会话 → the note says 李奶奶 does not use the app → send a message. OPS: revoke 李女士's authorization (as in the M07 runbook). **Expected:** within a few seconds 李女士's open chat shows 该会话不可用; 小陈 still sees the history, read-only.

### W7 — cancelled or closed booking is read-only
Cancel a confirmed booking (or complete one as in the M07 runbook). **Expected:** the chat shows the history and a read-only reason; there is no composer.

### W8 — report and close-only moderation
As 小陈: in a conversation, 举报 one of 小林's messages (category 骚扰). As 审核员: 我的 → 审核 → 消息举报审核 → open it. **Expected:** only that one message and its sender role are shown (no names, no reporter). Close it (已审核，已记录). Then confirm that 小陈 cannot open `#/mod-messages` (仅审核员可以查看), and that the 审核员's open evidence disappears when a second tab of the same window switches to another persona.

### W9 — restriction is action-specific
OPS → 账户状态: restrict 小林. As 小林: existing conversations still open and can be read; sending a **new** request is refused with neutral copy; replying in an accepted conversation still works. Lift the restriction afterwards.

### W10 — identity safeguards, offline operation, reset, layout
1. **Second tab:** as 王阿姨, open the conversation with 小林 and type a draft (do not send). In a **second tab of the same window**, switch to 小林 and then back to 王阿姨. **Expected:** the first tab leaves the conversation for the inbox and the draft is gone.
2. **Logout:** with 消息 open in tab 1, log out in tab 2 (OPS console → 退出). **Expected:** tab 1 shows the sign-in prompt within a few seconds.
3. **Offline:** disconnect the network; the app keeps working on 127.0.0.1.
4. **Reset:** OPS → 重置为初始测试数据. **Expected:** the seeded conversations return exactly; fixture-v8.
5. **Entering 消息 after a change made in another tab:** in tab 1, as 王阿姨, stay on 我的. In tab 2, switch to 小林. Back in tab 1, **without reloading**, tap the 消息 tab and open the conversation with 王阿姨, then send a message. **Expected:** the message is sent on the first try (no 发送失败), and 我的 now shows 小林. Repeat with tab 2 switching to 小林 **and back** to 王阿姨 (the first send in tab 1 works), and with tab 2 logging out (tab 1's 消息 shows only the sign-in prompt).
6. **Layout:** in both 中文 and English at a narrow (≈375 px) window: 消息, a conversation and 消息举报审核 have no sideways scrolling; long messages wrap and keep their line breaks; text such as `<b>x</b>` is shown literally.

## 4. Reporting
For each check: PASS / FAIL, what you saw, a screenshot for any FAIL, and "original installations untouched: yes/no". A FAIL is reported, not worked around; nothing is retried or edited without a decision.

## 5. Owner results record (WIN-M08-EVID, 2026-12-02, Beijing time)
**Owner-executed and owner-reported.** The implementing agent did not execute, observe or independently verify these checks; no screenshots or logs are claimed. Executed personally by the owner in the isolated sandbox `C:\gx-m08-sandbox`, port 8798. W1 started from accepted M07 code `a4a6f87` (fixture-v7) and upgraded to accepted M08 tested code `7640f50` (fixture-v8).

| Check | Result |
|---|---|
| W1 — Migration, backup and existing data preservation | PASS |
| W2 — Seeded message request and acceptance | PASS |
| W3 — New request, decline and reconsideration | PASS |
| W4 — Block and unblock | PASS |
| W5 — Path A booking conversation and non-binding chat | PASS |
| W6 — Family booking and authorization revocation | PASS |
| W7 — Cancelled booking and read-only conversation | PASS |
| W8 — Message reporting, moderation and evidence clearing | PASS |
| W9 — Action-specific account restriction | PASS |
| W10 — Identity safeguards, offline operation, reset and responsive layout | PASS |

W10 included: cross-tab draft invalidation; cross-tab logout; local messaging without internet; reset to fixture-v8 seeded data; messaging entry following A → B, A → B → A and logout; Chinese and English mobile layout; literal HTML rendering, line breaks and long-message wrapping.

All ten checks PASS. All previous installations, databases and backups remained untouched (owner statement). The procedure in §0–§4 is unchanged.
