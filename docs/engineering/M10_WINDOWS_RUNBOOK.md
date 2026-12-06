# M10 owner Windows runbook: W1–W10 (isolated sandbox)

| | |
|---|---|
| Who runs it | The project owner, personally. Nobody else's result counts. |
| Starting code (W1 only) | `main` = `5c97471d4ea3a1b4796a8ca95f7c413a187dcac2` (merged M09, **fixture-v9**) |
| M10 code under test | Branch `claude/clever-wozniak-xqrc94`, the Batch 3 tested commit named in `M10_BATCH3_REPORT.md` §1 **`28e3fc1`** (`28e3fc1867faed592d798536d0ec489a496c50f0`) |
| Expected fixture after W1 | **fixture-v10** |
| Source | `M10_PLAN.md` §J (W1–W10) and §Q.8; this file is the practical version |

**Final ACC-M10 needs these results plus your separate decision.** Automated tests, CI and the implementing agent's checks do not replace them. CR-012: independent human review was not performed. It is optional for this classroom prototype only, and required before any real public operation.

## 0. Safety rules (read first)

- Use a **brand-new folder**: `C:\gx-m10-sandbox`. Do not reuse any earlier sandbox, and do not open, copy, start, upgrade or reset your **original installations**, their `data\` folders or any external backup.
- The fixture-v9 starting database is created **inside the sandbox** by the accepted M09 code (`main`).
- The app keeps its database in `<project folder>\data`, so this clone has its own, separate database.
- Run nothing else on port **8800**. The sandbox listens on **127.0.0.1 only**.
- Everything is fictional and simulated. Reviews, restrictions, appeals and notices exist only inside the app. No SMS, WeChat, e-mail, push, payment or emergency service is ever contacted; payments are 模拟支付.
- At the end of every check, note **"original installations untouched: yes/no"**.

## 1. Requirements
| Item | Requirement |
|---|---|
| Git for Windows | Any recent version (`git --version`) |
| Node.js | **24.15 or newer, below 25** (`node -v`) |
| Browser | Chrome or Edge, with a private/InPrivate window for a second person and the ability to open **two tabs** in one window |

**PowerShell:** if `npm` fails with "running scripts is disabled", type `npm.cmd` instead of `npm`. Do not change the execution policy or any security setting.

## 2. Sandbox setup (PowerShell)
1. `Test-Path C:\gx-m10-sandbox` must print `False`.
2. `git clone https://github.com/Apophilsdepute/gongxiang-ernv.git C:\gx-m10-sandbox`
3. `cd C:\gx-m10-sandbox`
4. `Test-Path .\data` must print `False`.
5. Create `.env.local` with a **sandbox-only** passcode (12+ characters, never a real password):
   ```bash
   $passcode = Read-Host "Choose a sandbox-only passcode (12+ characters)"
   if ($passcode.Length -lt 12) { throw "Passcode must be at least 12 characters" }
   @("DEMO_MODE=1", ("OPERATOR_PASSCODE" + "=" + $passcode), "PORT=8800") | Set-Content -Path .\.env.local -Encoding ascii
   ```
6. `Get-Content .\.env.local` shows `DEMO_MODE=1`, your passcode and `PORT=8800`.

**App address:** `http://127.0.0.1:8800/`. **Stop the server** with Ctrl+C. **Acting as someone:** 我的 → 演示入口 → 操作员登录 → 切换虚构角色. **Fictional people:** 王阿姨 (own account), 李女士 (manager of 李奶奶, who has no account), 小陈 (companion), 小周 (restricted by the operator in W1 step 1), 小林, 审核员 赵老师 and **复核员 孙老师** (the second moderator, new in M10).

**Switching people (L-M10-B3-5):** after 切换虚构角色, re-open the screen you need (for example, go back to 我的 and open the booking again). Some read-only panels inside existing screens stay blank after a switch until the screen is re-entered. This is deliberate fail-closed behaviour, not a failure.

**Booking recipes (as in the M07 runbook):**
- **Path A (王阿姨):** 小陈: 发现 → 王阿姨's mahjong order (Sat 12-19 10:00) → apply. 王阿姨: 我的 → 我的协商 → accept → 发起预约. 小陈: accept the place. 王阿姨: 我同意此次到访 → 模拟支付.
- **Path B (李女士 for 李奶奶):** 李女士: 发现 → 小陈's profile → direct request for 李奶奶 (home, Xicheng, **Mon 12-21 15:00**, 90 min). 小陈: accept. 李女士: 发起预约. 小陈: accept the place. OPS console → 长者本人到访同意（模拟，仅无账户长者） → 记录：长者同意. 李女士: 模拟支付.
- **Complete a visit:** on the booking, 演示控制 → 「跳至可到达时间」; 小陈 「我已到达」; arrival consent (王阿姨 「我同意此次到访」, or for 李奶奶 the OPS 到访与演示时间（模拟） → 「记录：长者同意到访」); 小陈 签到, then 签退; the client side 「确认完成」. Then 演示控制 → 「跳至结束时间」, so the visit's slot is over (an agreed request stays live until its start: M05 rule, D-M10-B2-1).

## 3. Checks

### W1 — v9 → v10 upgrade with a verified backup; data preserved; inherited restriction converted
1. `git checkout 5c97471d4ea3a1b4796a8ca95f7c413a187dcac2`, `npm ci`, `npm run build`, `npm start`. The OPS console shows **fixture-v9**. As the operator: OPS console → 模拟核验与风险限制 → under 小周, 施加模拟风险限制; confirm that 小周 shows as restricted. (This inherited OPS restriction is what W1 step 3 checks is converted.) As 王阿姨, send one message in the seeded conversation with 小林. Stop the server.
2. `git fetch origin claude/clever-wozniak-xqrc94`, `git checkout 28e3fc1867faed592d798536d0ec489a496c50f0`, `npm ci`, `npm run build`, `npm start`.
3. **Expected:** the OPS console shows **fixture-v10**; `data\backups` contains a new `demo-fixture-v9-…` file; 王阿姨's message is still there; 社区 shows the seeded posts; 切换虚构角色 now offers 复核员 孙老师; 小周 is **still restricted** (as 小周: 我的 shows 「你的账户目前受到限制。」 → 查看详情 → 账户状态 shows the restriction).

### W2 — favorites and book again, with live checks; a restricted companion is refused
*W2 step 4 was corrected under AUTH-M10-WIN-RUNBOOK-CORRECTION (2026-12-05). The earlier version restricted 小陈 and then retried 王阿姨's mahjong Book again, which is already refused for an unrelated reason (step 3), so it could not show the restriction. The corrected step uses 李女士's chat booking, the path of the automated E1.*

**Part A — 王阿姨: favorites and the live profile check**
1. As 王阿姨: 发现 → 小陈's profile → under 收藏, tap 收藏 for 我自己 → it shows 已收藏. 我的 → 我的收藏 lists 小陈.
2. Book and complete **Path A**. On the completed booking, 王阿姨 → 再次预约 → date **Mon 12-28** (only weekday afternoons are offered, as 小陈's profile says), 14:00 → 发送请求.
3. **Expected:** the request is checked live against 小陈's current profile. 小陈 does not offer mahjong, so it is refused with 「这位陪伴者目前不提供这类陪伴，不能再次预约。」 and nothing is created. *This shows the live profile check. It is not the restriction check: that is step 4.*

**Part B — 李女士: Book again refused because 小陈 is restricted (step 4, corrected)**

4a. **Clean start.** OPS → 重置为初始测试数据. (Part A's results are already recorded; the reset clears any restriction and any live request, and W3 starts with its own reset anyway.)

4b. **A booking that may be booked again.** Book and complete **Path B** (李女士 for 李奶奶, chat, Mon 12-21 15:00), **including the last step 「跳至结束时间」**. Without it, Book again is refused with 「你和这位陪伴者已有一个进行中的请求。」 (L-M10-B3-1), which is not the restriction.

4c. **Precondition check — the ordinary eligibility conditions hold. Do not send anything here.** As 李女士:
   - the completed booking shows the **再次预约** button, and tapping it shows the form (date, time, 发送请求). Leave the page **without** sending;
   - 发现 lists 小陈 under his public alias **晨光同学** (共 2 位), and his profile opens normally. Keep that profile open in a second tab;
   - 我的 → 我的协商 lists **no request dated 12-28**.
   If any of these fails, stop and report W2 as FAIL: the check would not be valid.

4d. **Apply the restriction** with the existing OPS control: OPS console → 模拟核验与风险限制 → 小陈 → **施加模拟风险限制**. **Expected:** 已更新, and 小陈's badge shows **账户受限（模拟）**.

4e. **Attempt Book again under the restriction.** As 李女士, open the completed booking again (go back to 我的 → 我的预约 and re-open it, so the page shows the current state). **Expected — a genuine enforcement pass:**
   - the **再次预约** button is **no longer shown**, so no request can be sent;
   - 发现 no longer lists **晨光同学** (共 1 位: only 星河同学);
   - reloading the profile tab from 4c shows 「该资料不可查看」 with 「该陪伴者可能已暂停展示，或当前身份没有权限。」.
   The requester is deliberately not told that the companion is restricted; the restriction is private to the companion and the moderators.

4f. **Nothing was created.** 我的 → 我的协商 still lists **no request dated 12-28**; no new booking exists.

4g. **Lift the restriction** with the same OPS control: 小陈 → **解除模拟限制**. **Expected:** 已更新, and 小陈's badge shows **账户正常** (no other restriction remains).

4h. **Positive control: the same request now succeeds.** As 李女士, re-open the completed booking → **再次预约** is back → date **Mon 12-28**, time **15:00** → 发送请求. **Expected:** 「请求已发送，等待陪伴者回复。」, and 我的协商 shows the 12-28 15:00 request as 等待对方回应. Because only the restriction changed between 4e and 4h, this shows that the refusal in 4e came from the restriction.

**How to read the result:**

| What you see | Meaning |
|---|---|
| 4e: no 再次预约, 晨光同学 gone from 发现 and the profile unavailable; 4f: nothing created; 4h: the same request succeeds | **PASS**: refused specifically because of the restriction |
| 「这位陪伴者目前不提供这类陪伴，不能再次预约。」 | Unrelated refusal (a booking whose terms 小陈 does not offer). Not a pass: report it |
| 「你和这位陪伴者已有一个进行中的请求。」 | Unrelated refusal (a live request; usually 「跳至结束时间」 was skipped in 4b). Not a pass: report it |
| A date or time message | Unrelated refusal (only weekday afternoons are offered). Not a pass: report it |
| 4e shows 再次预约, or 4h also fails | **FAIL**: report it with a screenshot |

Report any outcome other than PASS as it is; do not retry or work around it.

4i. **State for the next check.** 小陈 must show 账户正常 before you continue. W3 starts with a reset, which also removes the 12-28 request from 4h.

### W3 — recurring plan for 李奶奶 (李女士): per-instance consent and payment
1. Reset (OPS → 重置为初始测试数据). Book and complete **Path B**.
2. As 李女士 on the completed booking: **设为定期** → 每周哪一天 **每周一**, 开始时间 15:00, 次数上限 3 → 创建计划. The plan page shows the next date, **12-28** (the next Monday after the demo time). (Do not also send 再次预约 for the same day: only one live request per companion and recipient is allowed, and the plan's offer would then be refused with 「你和这位陪伴者已有一个进行中的请求。」.)
3. **Expected:** the plan page says the plan itself is **not** a booking; nothing is booked. 发出下一次邀约 → 「邀约已发出，等待陪伴者回复。」; the next one says it waits for the previous offer.
4. As 小陈: 消息 → 通知 → 服务 → the recurring offer → it opens the request; agree on the time. 李女士: 发起预约; 小陈 accepts the place; OPS records 李奶奶's consent (长者本人到访同意); 李女士 模拟支付. **Expected:** on the plan page instance 1 shows 已预约 and links to its booking; 发出下一次邀约 is still unavailable (the agreed instance stays live until its start).
5. On instance 1's booking: 演示控制 → 「跳至结束时间」. Back on the plan: 发出下一次邀约 is available → instance 2 (01-04) offered. Repeat step 4 for instance 2 (agree, book, consent, pay), then 李女士 cancels the instance-2 booking through the normal booking cancellation.
6. **Expected:** instance 2 shows 已取消 and the money is released (simulated); 发出下一次邀约 is available at once → instance 3 (01-11) is a **fresh** request that again needs 小陈's agreement, 李奶奶's consent and payment (nothing is carried over).

### W4 — reviews: sealed, then released; public threshold; no client text in public
1. Reset; complete **Path A**.
2. As 王阿姨: on the booking, 评价 → 5 stars, two tags, text `陪伴很耐心` → 提交评价. **Expected:** 我的评价 shows submitted; 「对方的评价还不可见。」.
3. As 小陈: 评价 → stars and a tag (no text box on this side) → 提交评价. **Expected:** both reviews are now published; each side sees the other's.
4. As 李女士 (any person), open 小陈's profile: **Expected:** 「评价还不够多，暂不显示。」 — no stars, no average and no review text below three reviews.

### W5 — review report → removal → appeal → reversal by the other moderator; text re-screened
1. After W4, as 小陈: on the review page, 举报此评价 → 虚假或误导 → 提交举报 → 「举报已提交，审核员会处理。」.
2. As 审核员 赵老师: 审核 → 评价审核 → the reported review shows the text and the report reason count, never the author or reporter → 移除, reason → 提交.
3. As 王阿姨: 评价 page shows 移除原因 and 提出申诉 → write a short statement → 提交申诉. 我的 → 我的申诉 lists it as 申诉处理中.
4. As 审核员 赵老师: 申诉审核 is **empty** (he made the decision). As **复核员 孙老师**: 申诉审核 shows the appeal → 撤销原决定.
5. **Expected:** 王阿姨's appeal shows the outcome; the text passes the current screen, so the review is restored. (W9 shows the blocked case.)

### W6 — urgent blocking incident: bounded temporary restriction and banner
1. Reset; book **Path A** and bring it to 已签到 (in progress).
2. As 王阿姨: 「报告问题」 → 类别 安全问题, 紧急程度 紧急 → confirm.
3. **Expected:** as 小陈: 我的 shows 「你的账户目前受到限制。」 → 查看详情 → 账户状态 账户受限, the action is temporary with an end time, and **no reporter name**. 消息 → 通知 → 服务 has the restriction notice. Protective actions on the current visit (STOP, 报告问题) are still available. As 审核员 赵老师: 审核 → 账户处置审核 shows the item at the top. 王阿姨 sees **no** banner.

### W7 — moderator suspension overlapping the temporary action; appeal reversed
1. After W6: as 审核员 赵老师, close the incident on the moderator desk (triage, then close).
2. 账户处置审核 → open the item → 处理决定 确认暂停, a reason, an **evidence** item from the list (the closed incident), 时长 7 天 → 提交. Without evidence the submit button stays disabled.
3. Use the OPS demo clock to move past the temporary action's end. **Expected:** as 小陈 the account is **still restricted** (the suspension remains).
4. As 小陈: 账户状态 → the suspension → 提出申诉 → statement → 提交申诉. 审核员 赵老师's 申诉审核 is empty; **复核员 孙老师** → 撤销原决定.
5. **Expected:** 小陈's 账户状态 shows 账户正常 and the appeal outcome; the banner is gone.

### W8 — unqualified and duplicate reports never restrict
1. Reset. As 小林, report one of 小陈's community posts twice (the second is refused as a duplicate); as 小陈, report a message from 小林.
2. **Expected:** nobody is restricted; 小陈's 账户状态 stays 账户正常; at most a review item appears for a moderator. The emergency path is W6. The qualified distinct-reporter threshold path is verified by automated tests only (N99–N110, `M10_PLAN.md` §Q.8). Nothing is ever permanent.

### W9 — M09 removal appeal with media authorization withdrawn: restore blocked
1. Reset. As 小林: report 小陈's tea post (李奶奶 illustration). As 审核员 赵老师: 社区内容审核 → 移除 it.
2. As 小陈: 我的 → 我的申诉 → the removed post → 提出申诉 → statement → 提交申诉.
3. As 李女士: 我的 → 媒体授权（模拟） → 撤回授权 for 李奶奶 → 小陈.
4. As **复核员 孙老师**: 申诉审核 → 撤销原决定.
5. **Expected:** 小陈's appeal shows that the decision was reversed **but the content cannot be restored**, with the category explanation (the media authorization is no longer in effect); the post stays hidden from 社区.

### W10 — policy, notices in both languages; reset; loopback; layout
1. **Policy:** 我的 → 平台规则, and the 平台规则 link on the order form and on a request: five sections (booking, reviews, restrictions, appeals, complaints), each labelled simulated/illustrative.
2. **Notices:** in 中文 and English, 消息 → 通知 → 服务 shows the M10 notices from W3–W9 with readable labels.
3. **Reset:** OPS → 重置为初始测试数据 → fixture-v10; no M10 records remain (no favorites, plans, reviews, restrictions — reset returns every account, including 小周, to active — or appeals).
4. **Offline:** disconnect the network; everything keeps working on 127.0.0.1.
5. **Layout:** in both languages at ≈375 px: 我的收藏, 定期陪伴, a plan, 评价, 账户状态, 我的申诉, 平台规则 and the three moderator screens have no sideways scrolling.

## 4. Reporting
For each check: PASS / FAIL, what you saw, a screenshot for any FAIL, and "original installations untouched: yes/no". A FAIL is reported, not worked around; nothing is retried or edited without a decision.

## 5. Owner results record (WIN-M10-EVID, 2026-12-05, Beijing time)
**Owner-executed and owner-reported.** The implementing agent did not execute, observe or independently verify these checks; no screenshots or logs are claimed. Executed personally by the owner in the isolated sandbox `C:\gx-m10-sandbox`, port 8800, with Node.js v24.22.3 and Git 2.56.1.windows.1, against tested code `28e3fc1` (`28e3fc1867faed592d798536d0ec489a496c50f0`), fixture-v10; W1 upgraded from accepted M09 `main` `5c97471` (`5c97471d4ea3a1b4796a8ca95f7c413a187dcac2`, fixture-v9). The procedure followed is the version corrected under AUTH-M10-WIN-RUNBOOK-CORRECTION (checkpoint `09c357e`).

| Check | Result | Owner observations |
|---|---|---|
| W1 — v9 → v10 upgrade, verified backup, data preserved | PASS | Fixture-v9 migrated to fixture-v10; the existing message preserved; backup created; seeded content preserved; the second moderator available; the inherited restriction retained |
| W2 — Favorites and book again; restricted companion refused | PASS | Favorites work; the incompatible rebooking is refused; the compatible rebooking becomes unavailable during the companion's restriction and succeeds after it is cleared |
| W3 — Recurring plan | PASS | Plan creation, sequential offers, independent consent and payment, cancellation, release of funds and fresh later requests correct |
| W4 — Reviews | PASS | Double-blind reviews released after mutual submission; public review privacy preserved |
| W5 — Review report, removal, appeal | PASS | Reporting, anonymous moderation, removal, independent appeal and restoration correct |
| W6 — Urgent incident | PASS | The temporary restriction applied to the correct account; reporter identity protected; essential safety controls still available |
| W7 — Suspension and appeal | PASS | Evidence-based suspension, independent expiry of the temporary action, moderator separation and a successful appeal |
| W8 — Unqualified and duplicate reports | PASS | Duplicate reports refused; non-qualifying reports trigger no restriction |
| W9 — Removal appeal with media authorization withdrawn | PASS | A successful appeal does not restore content whose media authorization was withdrawn |
| W10 — Policy, notices, reset, offline, layout | PASS | Policy access, bilingual notices, reset integrity, offline operation and responsive layout confirmed by the owner |

All ten checks PASS; no failures reported. Original installations, previous sandboxes, databases and backups untouched (owner statement).

Notes, as reported by the owner:
- W10 rests on the owner's explicit PASS confirmation and completed main checklist, not on separately recorded individual layout checkbox results.
- Service notifications were checked during the relevant earlier scenarios, before their intervening resets.

The procedure in §0–§4 is unchanged, except for the dated wording correction below.

**Correction (2026-12-06, RW-B1 T0 Q13, approved under ACC-RW-B1-T0):** the W1 and W10 wording is aligned with the fixture, which seeds no restricted account (`M10_IMPLEMENTATION_REPORT.md` §8.2). Three places changed:
- the fictional-people list;
- W1 step 1, where the operator now applies the 小周 restriction;
- W10 step 3, where reset returns every account to active.

The owner's recorded results above (WIN-M10-EVID) are unchanged. This correction does not imply that the corrected procedure was executed or independently observed.
