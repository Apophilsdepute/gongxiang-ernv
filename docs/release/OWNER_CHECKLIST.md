# Owner verification checklist — classroom release

**Physical checks have NOT been performed by the implementing agent. Final release acceptance requires your results.**

- **How to record:** mark each step **PASS** or **FAIL** and note what you saw. Record the laptop, Windows version, Chrome version and projector.
- **Timing:** about 30 minutes.
- **Tested in advance:** every step below ran automatically on the same presentation dataset in Chromium. The backup screenshots in `walkthrough/` show the expected screens, step by step.

## 1. Start (`CLASSROOM_RELEASE.md` §1–§4)

1.0 `node --version` prints `v24.` followed by 15 or later (the supported runtime; record it). Install from the offline package (`CLASSROOM_RELEASE.md` §2) into a new folder; Windows compatibility has not been checked by the implementing agent.
1.1 `npm run presentation:build` prints the summary; 小陈 shows `"points": 302` and `"level": 2`.
1.2 `npm run presentation:serve` prints `http://127.0.0.1:8803`.
1.3 `Test-Path C:\qzz-classroom\data` prints `False`.

## 2. Open in Chrome

2.1 Open `http://127.0.0.1:8803`. The green banner at the top reads 演示环境 · 虚构数据 · 不涉及真实交易.
2.2 The browser tab reads `[演示] 青助助 · 虚构数据`. The left sidebar shows the app icon, 青助助 and 两代一带.
2.3 Narrow the window to about phone width: the tab bar moves to the bottom, and nothing scrolls sideways.

## 3. Switch personas

3.1 Open 演示入口 → 操作员口令 (the passcode from `.env.local`) → 登录.
3.2 Choose 小陈 → 进入模拟场景: 我的 shows 小陈.
3.3 From the sidebar, choose 返回演示控制台 → 切换虚构角色 → 王阿姨 → 进入模拟场景: 我的 shows 王阿姨.
3.4 李奶奶 is listed as 无账号 · 不可切换: she cannot be chosen.

## 4. Booking and consent journey (as 王阿姨, then 小陈)

| Step | Persona | Do | Expect |
|---|---|---|---|
| 4.1 | 王阿姨 | 我的 → 我的预约 → the first 已完成 visit → **再次预约**. Choose the date and time, then 发送请求 | "请求已发送，等待陪伴者回复。" |
| 4.2 | 小陈 | 我的 → 我的协商 → the new request → **接受此版本** → confirm | The banner reads 意向已达成 · 尚未确认预约 |
| 4.3 | 王阿姨 | 我的协商 → the request → choose the meeting place → **发起预约** → confirm | A booking page opens |
| 4.4 | 小陈 | 我的预约 → the new booking → **确认见面地点** → confirm | The place is confirmed |
| 4.5 | 王阿姨 | The booking → **我同意此次到访** → confirm, then **模拟支付** → confirm | 预约已确认（模拟） (no real money) |
| 4.6 | 王阿姨 | Under 演示控制（操作员） on the same page: **跳至可到达时间** | The demo time moves forward |
| 4.7 | 小陈 | The booking → **我已到达** → confirm | Waiting for the recipient's confirmation |
| 4.8 | 王阿姨 | **我确认陪伴者到访** → confirm | Arrival confirmed |
| 4.9 | 小陈 | **签到，开始陪伴** → confirm; then 跳至结束时间; then **签退** → confirm | Awaiting the requester's confirmation; the money is held |
| 4.10 | 王阿姨 | **确认完成** → confirm | 已完成：委托方确认完成，已模拟付款给陪伴者 |

## 5. Messaging (as 小陈)

5.1 Open 消息 → the conversation with 小林. On desktop it opens beside the list and shows four messages.
5.2 Type a short message and press 发送. It appears once, on the right.

## 6. Rewards and wardrobe (as 小陈)

6.1 Open 我的 → 我的奖励. The screen shows 社区探索家 (level 2), points 302 and growth 502.
6.2 Open 装扮. The flower (小花) is worn in the hand slot. The other slots show honest placeholders, with no artwork yet.
6.3 Open 积分商城. Items can be bought with points only, never with money.

## 7. Mascot playback (`VI_5_DEVICE_CHECKLIST.md` §B for detail)

7.1 The first time 我的奖励 opens, the mascot plays Greeting once, then holds still without a jump.
7.2 Open 我的奖励 again in the same session: Idle, not Greeting.
7.3 社区: the mascot moves gently (Idle). With Windows *Animation effects* off, every mascot is still.
7.4 Buy an item in 积分商城: Celebrate plays once after the purchase is confirmed.

## 8. Projector readability (classroom, back row)

8.1 The banner, the sidebar labels and the body text are readable.
8.2 The small grey dates and labels are readable, or acceptable (M01 AC8).
8.3 Press 「English」: the text wraps cleanly; counts read "1 like" and "2 likes".

## 9. Reset and recovery

9.1 Press Ctrl+C. The server stops (answer `Y` if asked).
9.2 Run `npm run presentation:serve` again. Step 4's booking is still there.
9.3 Ctrl+C, `npm run presentation:build`, then serve again. The dataset is fresh: step 4's booking is gone, and 小陈 is back at 302 points.
9.4 演示控制台 → 重置为初始测试数据 → type the word → 确认重置. The plain fixture returns, with no presentation posts. Then rebuild as in 9.3.
9.5 **Offline package** (once, on a second folder or laptop, Wi-Fi off):
   - follow `CLASSROOM_RELEASE.md` §2–§4;
   - steps 1.1, 1.2 and 2.1 pass.
9.6 The backup videos play: `walkthrough-zh.mp4` and `walkthrough-en.mp4`.

Report the results in one message. A FAIL is reported with what was seen; no step is retried silently.
