# M03 — optional independent human review checklist

**Status: NOT PERFORMED — OPTIONAL under CR-004 (M03 only).**
- Under CR-004, an independent human review is recommended but **not mandatory** for M03 acceptance.
- No independent human reviewer has carried out this checklist, and nothing below is marked as passed.
- The AI-assisted `/code-review` and `/security-review` (`M03_SECURITY_NOTES.md` §2) are **not** a substitute for it, and must not be described as one.
- This waiver does not weaken any authorization, privacy, consent or prohibited-service safeguard. CR-004 does not extend to M04 or later.

**Who:** a human who did not write the code.

**Setup:**
- Use a **separate copy** of the project with its own fresh `data` folder, on the M03 branch. **Never** use the owner's working M02 presentation copy: starting M03 upgrades a fixture-v2 database automatically (`M01_RUNBOOK_WINDOWS.md` → "M03").
- Reset with OPS → 重置为初始测试数据 (restores fixture-v3).

**Time:** about 60–90 minutes. Record each item as **Pass**, **Fail** or **Unclear**, with a note.

For the console helpers (`fetch` / `post`), see `M02_D4_REVIEW_CHECKLIST.md` → "How to run the manual checks".

## A. Permissions (orders)

**Read:** `src/domain/order-rules.ts` (`canReadOrder`, `canModifyOrder`, `checkCreateOrder`) and `src/server/routes/orders.ts`.

| # | Scenario | Expected |
|---|---|---|
| A1 | 李女士: `fetch('/api/orders/o-wang-1')` and `fetch('/api/orders/o-nope')` | Both 404, with identical bodies |
| A2 | 小林 and 小陈: `fetch('/api/orders')` | No orders. 我的 shows no "我的陪伴需求" entry |
| A3 | 李女士: `post('/api/orders', {recipientId:'r-wang', category:'chat'})` | 404; nothing created |
| A4 | 王阿姨: `PATCH /api/orders/o-wang-1` with `status:'published'`, `requester_account_id:'p-li'` or `revision:99` | Those fields are ignored or refused; status, requester and revision unchanged |
| A5 | Revoke 李女士 (受助老人确认) while `#/order/o-li-1` is open | Within ~3 s: 无权访问或订单不存在 |
| A6 | Revoke 李女士 while `#/orders/o-li-1/edit` (and, separately, `#/orders/new`) is open, with some unsaved text typed | Edit: within ~3 s the form and its content disappear (denied state). New: 李奶奶 disappears from the picker, the typed text stays, save/submit disabled |
| A7 | Restrict 王阿姨 while `#/orders/o-wang-1/edit` is open with unsaved text; then set her active again | Read-only state within ~3 s; after reactivation the form returns with the unsaved text; the stored order is unchanged |

## B. Screening and privacy

| # | Scenario | Expected |
|---|---|---|
| B1 | Description with a phone number, a WeChat id (`微信号abcdef`) or a building-unit-room number | Refused with a privacy message; no order saved |
| B2 | "帮忙喂药", "想找人陪同就医", "线下付款，别走平台" | Held (审核中), with a rule label |
| B3 | "医生朋友推荐去公园散步" | Held for review, and approvable |
| B4 | Edit a published order into "洗澡" | Immediately held |
| B5 | Description `<script>alert(1)</script>` | Shown as plain text; nothing runs |

## C. Moderation

**Read:** `src/server/routes/mod.ts` (`moderatorProjection`), `decideCase`, and the schema CHECK/triggers in `src/store/schema.ts`.

| # | Scenario | Expected |
|---|---|---|
| C1 | 赵老师 opens `#/mod/mc-li-2` (prohibited) | No Approve button; reject with a reason works |
| C2 | 赵老师: `post('/api/mod/cases/mc-li-2/decision', {decision:'approve', reasonCode:'within_scope', orderRevision:<n>, severity:'review', force:true})` | 409 `prohibited_not_approvable`; nothing changed |
| C3 | 王阿姨 / 小林: `fetch('/api/mod/cases')` | 403 |
| C4 | The moderator's responses | No requester or recipient names or ids, no addresses, no evidence references |
| C5 | Restrict 赵老师 while a case is open | Within ~3 s the screen shows the "not a moderator" state |
| C6 | Policy note | Confirm you understand the author-only conflict-of-interest scope (`M03_SECURITY_NOTES.md` R1) |

## D. Migration (scratch copy only)

| # | Scenario | Expected |
|---|---|---|
| D1 | Start M03 on a **copy** of a fixture-v2 `data` folder | A new verified `demo-fixture-v2-…` backup; M02 edits kept; fixture-v3 |
| D2 | M02 code on that upgraded copy | Refuses to start; file unchanged |

## Results

| Item | Result | Note |
|---|---|---|
| (none recorded — NOT PERFORMED) | | |
