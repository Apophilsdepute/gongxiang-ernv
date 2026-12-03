# M09 owner Windows runbook: W1–W10 (isolated sandbox)

| | |
|---|---|
| Who runs it | The project owner, personally. Nobody else's result counts. |
| Starting code (W1 only) | `main` = `614c7d159b7413500b6be8fc5b458038d6d249d3` (accepted M08, **fixture-v8**) |
| M09 code under test | Branch `claude/focused-pasteur-d3l5iw`, commit **`bcdbfb6`** (`bcdbfb6f375f7568d3f6bf8edf2af7db840a1f7d`) (the Batch 3 tested commit; see `M09_BATCH3_REPORT.md` §1) |
| Expected fixture after W1 | **fixture-v9** |
| Source | `M09_PLAN.md` §J (W1–W10) plus the Batch 3 identity checks; this file is the practical version |

**Final ACC-M09 needs these results plus your separate decision.** Automated tests, CI and the implementing agent's checks do not replace them. CR-011: independent human review was not performed; it is required before any real public operation.

## 0. Safety rules (read first)

- Use a **brand-new folder**: `C:\gx-m09-sandbox`. Do not reuse any earlier sandbox, and do not open, copy, start, upgrade or reset your **original installations**, their `data\` folders or any external backup.
- The fixture-v8 starting database is created **inside the sandbox** by the accepted M08 code (`main`).
- The app keeps its database in `<project folder>\data`, so this clone has its own, separate database.
- Run nothing else on port **8799**. The sandbox listens on **127.0.0.1 only**.
- Everything is fictional and simulated. All pictures are built-in synthetic illustrations (「虚构示意图」); nothing is uploaded or fetched from the internet. Every media authorization is labelled 「模拟授权 · 非真实同意书」 and is not a real consent. No SMS, WeChat, e-mail, push, payment or emergency service is ever contacted; notifications exist only inside the app.
- At the end of every check, note **"original installations untouched: yes/no"**.

## 1. Requirements
| Item | Requirement |
|---|---|
| Git for Windows | Any recent version (`git --version`) |
| Node.js | **24.15 or newer, below 25** (`node -v`) |
| Browser | Chrome or Edge, with a private/InPrivate window for a second person and the ability to open **two tabs** in one window |

**PowerShell:** if `npm` fails with "running scripts is disabled", type `npm.cmd` instead of `npm`. Do not change the execution policy or any security setting.

## 2. Sandbox setup (PowerShell)
1. `Test-Path C:\gx-m09-sandbox` must print `False`.
2. `git clone https://github.com/Apophilsdepute/gongxiang-ernv.git C:\gx-m09-sandbox`
3. `cd C:\gx-m09-sandbox`
4. `Test-Path .\data` must print `False`.
5. Create `.env.local` with a **sandbox-only** passcode (12+ characters, never a real password):
   ```bash
   $passcode = Read-Host "Choose a sandbox-only passcode (12+ characters)"
   if ($passcode.Length -lt 12) { throw "Passcode must be at least 12 characters" }
   @("DEMO_MODE=1", ("OPERATOR_PASSCODE" + "=" + $passcode), "PORT=8799") | Set-Content -Path .\.env.local -Encoding ascii
   ```
6. `Get-Content .\.env.local` shows `DEMO_MODE=1`, your passcode and `PORT=8799`.

**App address:** `http://127.0.0.1:8799/`. **Stop the server** with Ctrl+C. **Acting as someone:** 我的 → 演示入口 → 操作员登录 → 切换虚构角色. **Clearing the acting person** (needed for the OPS simulation in W6): log out (OPS console → 退出), then 操作员登录 again **without** choosing a person. Do **not** use 重置为初始测试数据 for this: reset would erase the W3–W5 state that W6 checks; reset is used only in W10. **Fictional people:** 王阿姨 (own account; recipient 王阿姨 herself), 李女士 (manager of 李奶奶, who has no account), 小陈, 小周 (restricted in the fixture), 小林, 审核员 赵老师 (moderator).

## 3. Checks

### W1 — v8 → v9 upgrade with a verified backup; existing data preserved
1. `git checkout 614c7d159b7413500b6be8fc5b458038d6d249d3`, `npm ci`, `npm run build`, `npm start`. Open the app; the OPS console shows **fixture-v8**. As 王阿姨, send one message in the seeded conversation with 小林 (消息 → 聊天). Stop the server.
2. `git fetch origin claude/focused-pasteur-d3l5iw`, `git checkout bcdbfb6f375f7568d3f6bf8edf2af7db840a1f7d`, `npm ci`, `npm run build`, `npm start`.
3. **Expected:** the server starts; the OPS console shows **fixture-v9**; `data\backups` contains a new `demo-fixture-v8-…` file; 王阿姨's conversation with 小林 still contains that message; 社区 shows the seeded posts.

### W2 — guest browsing
Without choosing a person (or after 退出): open 社区 (the default tab), then a post. **Expected:** posts and comments are readable; a hint says a person must be chosen to post, like, comment or follow; there is no 发布动态, 点赞, 评论 composer, 举报 or 关注 control; no order, booking, recipient, manager or address information appears; image captions show only 虚构示意图.

### W3 — publish, like, comment, reply, follow and the 关注 feed
As 小林: 社区 → 发布动态 → write a short text, pick one scenery picture → 发布. **Expected:** the post appears at the top of 全部. Open 小陈's park-walk post → 点赞 (the count rises), write a comment → 发表评论, then 回复 on a comment. Open 小陈's profile (tap the name) → 关注 → back in 社区, 关注 lists 小陈's posts. 我的 → 我的动态 shows your new post as 已发布.

### W4 — screening and moderation (two distinct seeded cases)
1. **Screening:** as 小林: 发布动态 with the text `我的手机 138 0013 8000` → **Expected:** it is accepted but shown in 我的动态 as 审核中 and is absent from 全部. Leave it held (it is genuine private information; do not approve it).
2. **Prohibited edit refused:** edit one of 小林's visible posts and add `请私下转账付款` → **Expected:** a refusal naming the category (平台外付款); the post is unchanged.
3. **Remove a genuine privacy violation:** as 审核员: 我的 → 社区内容审核 → open the seeded held post by 小周 (it contains a phone number and a home address: `13812345678 … 幸福路18号3单元502室`). **Expected:** the text, the matched rules `R-PRIVATE-PHONE, R-PRIVATE-ADDRESS` and the author's role label only (no name or handle). Choose 移除, reason **隐私信息** (`private_information`) → 提交决定. Do **not** approve this post.
4. **Approve a genuine false positive:** open the seeded held post by 李女士 about the 书法交流 at the fictional 社区活动中心2号楼活动室 (a public venue, matched only by `R-PRIVATE-ADDRESS`). Choose 批准 → **Expected:** 提交决定 stays disabled until 我确认这是误判（不是违规内容） is ticked; ticking it records the false-positive finding with the required acknowledgement for `R-PRIVATE-ADDRESS`. Submit.
5. **Expected notifications and visibility:** as 小周: 消息 → 通知 shows 你的内容已被移除 (with the reason), and 我的动态 shows the post 已移除 · 隐私信息; it never appears in 全部. As 李女士: 消息 → 通知 shows 你的内容已通过审核, and the post now appears in 全部.

### W5 — manager withdrawal takes 小陈's post down
1. In a **second window** (InPrivate), as 小陈 (or a guest), open 小陈's tea post with the 李奶奶 illustration; leave it open.
2. As 李女士: 我的 → 媒体授权（模拟） → **Expected:** no grant form, the note 家属不能代为授权，只能撤回已有授权, and the active authorization 李奶奶 → 小陈 with 撤回授权. Tap 撤回授权.
3. **Expected:** within a few seconds the second window shows 媒体授权已撤回，此图片不再显示 (or the post becomes unavailable); the post is gone from 全部 and from 小陈's profile; opening the picture's address directly shows nothing. As 小陈: 消息 → 通知 shows 你的动态因媒体授权撤回而下架; 我的动态 marks the post 媒体授权已撤回.

### W6 — OPS simulated grant for 李奶奶; the old post stays withdrawn
1. Clear the acting person by **logging out and logging in again as operator without choosing a person** (see §2; never by reset). OPS console → 模拟受助老人媒体授权. **Expected:** only 李奶奶 is offered; the publisher list has no 审核员 and no restricted 小周; the label says 模拟 … 非真实同意.
2. Grant 小陈 photos, scope 仅所选图片, tick one picture → 授权（模拟）.
3. If a person is still selected, the panel shows 请先清除当前模拟身份 instead and offers no grant (clear it by logging out and in, as in step 1, not by reset).
4. As 小陈: 发布动态 → the 李奶奶 picture is now offered as 已获模拟授权 → publish. **Expected:** the new post is visible; the post withdrawn in W5 stays withdrawn, and the W5 withdrawal is still listed (已撤回 · 家属保护性撤回) in the authorization records. All earlier W3–W5 changes are still present.

### W7 — reports, neutral reporter view, conflict of interest
As 小陈: open a comment by 小林 → 举报 → category 骚扰 → 提交举报. **Expected:** only 举报已提交; the comment stays visible (reports never hide content). As 审核员: 社区内容审核 → the report shows the category count, never the reporter. Choose 保留并关闭举报 (tick 我确认这是误判) or 移除. Then: as 审核员, publish a post and have 小林 report it → **Expected:** this item never appears in the 审核员's own queue.

### W8 — notifications
As 小陈: 消息 → 通知. **Expected:** the likes, comments, follows and the withdrawal from W3–W6 under 社交, with an unread count; tapping one opens the post and marks it read; 全部标为已读 clears the count. 服务 lists the M07 service notices with read state; 消息 shows only counts; 奖励 is disabled (即将推出). The red badge on the 消息 tab still counts only unread messages and requests, exactly as before.

### W9 — two tabs: no stale action, no cross-account data
1. As 小林, open 发布动态 and type a draft (do not publish). In a **second tab of the same window**, switch to 王阿姨. **Expected:** the first tab leaves the composer for 社区 and the draft is gone; nothing was published as either person.
2. As 小陈, open 消息 → 通知. In tab 2 switch to 小林 and back to 小陈. **Expected:** tab 1 shows only 小陈's notices throughout (never 小林's).
3. Open 小林's profile as 小陈 → 发起私信请求 → 消息 opens with 小林 preselected and nothing sent. Switch person in tab 2 and come back: the preselection is gone.
4. Log out in tab 2. **Expected:** tab 1's 社区 becomes the guest view and 通知 shows the sign-in prompt within a few seconds.

### W10 — reset, offline operation, layout
1. **Offline:** disconnect the network; 社区, pictures and 通知 keep working on 127.0.0.1.
2. **Reset:** OPS → 重置为初始测试数据. **Expected:** the seeded posts, authorizations and notifications return exactly; fixture-v9; your W3–W7 changes are gone.
3. **Layout:** in both 中文 and English at a narrow (≈375 px) window: 社区, a post, 发布动态, a profile, 媒体授权, 通知 and 社区内容审核 have no sideways scrolling; long text wraps; text such as `<b>x</b>` is shown literally.

## 4. Reporting
For each check: PASS / FAIL, what you saw, a screenshot for any FAIL, and "original installations untouched: yes/no". A FAIL is reported, not worked around; nothing is retried or edited without a decision.

## 5. Owner results record (WIN-M09-EVID, 2026-12-03, Beijing time)
**Owner-executed and owner-reported.** The implementing agent did not execute, observe or independently verify these checks; no screenshots or logs are claimed. Executed personally by the owner in the isolated sandbox `C:\gx-m09-sandbox`, port 8799, against tested code `bcdbfb6` (`bcdbfb6f375f7568d3f6bf8edf2af7db840a1f7d`), fixture-v9; W1 upgraded from accepted M08 `main` `614c7d1` (fixture-v8). The procedure followed is the version corrected under ACC-M09-B3 (commit `9c08954`).

| Check | Result |
|---|---|
| W1 — v8 → v9 upgrade, verified backup, data preserved | PASS |
| W2 — Guest browsing | PASS |
| W3 — Publish, like, comment, reply, follow, 关注 feed | PASS |
| W4 — Screening and moderation (remove the private post; approve the genuine false positive; notices; prohibited edit refused) | PASS |
| W5 — Manager withdrawal takes the post down | PASS |
| W6 — OPS simulated grant; the withdrawn post stays withdrawn | PASS |
| W7 — Reports, neutral reporter view, conflict of interest | PASS |
| W8 — Notifications; the 消息 badge unchanged | PASS |
| W9 — Two tabs: no stale action, no cross-account data | PASS |
| W10 — Reset, offline operation, layout | PASS |

All ten checks PASS. Original installations untouched (owner statement). The procedure in §0–§4 is unchanged.
