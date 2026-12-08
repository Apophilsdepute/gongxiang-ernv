# VI-2C T0: messaging and notifications (AUTH-VI-2C-T0)

Date: 2026-12-08 (Beijing time). Branch `claude/nice-wright-j9l9zl`, after the consolidated push `24462bf..536966d`. Proposal only; **no implementation** until AUTH-VI-2C.

Direction: **DESIGN-007D, the hybrid messaging interface**, as the owner restated it in AUTH-VI-2C-T0:
- WeChat-inspired conversation (list, bubbles, composer);
- Xiaohongshu-inspired organization of social notifications;
- Airbnb-inspired contextual service information.

**Reference not available:** `Design_Reference_v0.7.html` is not in this session. The only upload is the brand handoff archive, which does not contain it, and DESIGN-007D is not recorded anywhere in the repository. This T0 therefore follows the three principles above, the approved brand handoff, VI-1, VI-2A, VI-2B and the current code. Owner decision O1 (§7) covers this. Nothing from any historical reference is reused: no obsolete branding, mascot, sample identities, invented counts or unsupported controls.

## 0. Hosted CI of the consolidated push (recorded as it is)

Push `24462bf..536966d` (`66150f5`, `6ea7684`, `c4e5e9e`, `2120bef`, `8080f94`, `536966d`). Before it I verified ancestry (fast-forward), a clean tree and the changed-file inventory: no server, store, domain, schema, fixture, package or CI file.

Run `48075738115` (push, head `536966d`, attempt 1): **failure**.

| Job | Result |
|---|---|
| linux (`147510112757`) | **success**: audit 0; Vitest **2642/2642** (148 files, 143.67 s); Playwright **688/688** (676 + the 12 FIX-1 tests), 15.9 min |
| windows-unit (`147510111981`) | **failure**: Vitest **2641/2642** (147/148 files), 893.97 s |
| windows-e2e-smoke | skipped on push, as configured |

- The Windows failure is the accepted RW-B3 test `rw-b3-presentation.test.ts:125` ("rebuilds in place through the OPS reset first, with the same outcome"). It is a **timeout**: 64 351 ms against its unchanged 60 000 ms budget, with no functional assertion failure.
- On the same runner each single full build took 31–34 s, and those tests passed. On Linux this test took 1 095 ms.
- It is recorded as the **thirteenth hosted Windows failure** (`WINDOWS_CI_STABILIZATION_1.md` §6.3 item 13; `CONCURRENCY_INVENTORY.md`; L-B2-2 class). Its cause is not established.
- Since the accepted RW-B3 code, no server, store, domain or integration-test file has changed.
- No rerun or dispatch; no budget, worker or database-policy change.
- This does not resolve any earlier failure or finding. Disposition: the owner's.

## 1. Screen and route inventory

| Route | Screen (file) | Who | What it shows today |
|---|---|---|---|
| `#/messages` | `Messages` (`Messages.tsx`) | an acting persona; otherwise the sign-in card | The top 对话 \| 通知 segment (links). A second segment row: 聊天 \| 消息请求 \| 成员 \| 屏蔽列表 (buttons with `aria-pressed`). |
| ↳ 聊天 | `Chats` | | The unified inbox: social and booking conversations, each with its title, kind, unread count and read-only reason. No previews and no times (§C.1). |
| ↳ 消息请求 | `Requests` | | Incoming (name), outgoing (name, status) and declined (name, 重新考虑). |
| ↳ 成员 | `MemberDirectory` | | Member rows (radio, name, 屏蔽 / 解除屏蔽); request text and 发送请求; the community-profile prefill (G3). |
| ↳ 屏蔽列表 | `Blocked` | | Blocked members with 解除屏蔽. |
| `#/conversation/<th-id>` | `Conversation` (`Conversation.tsx`) | thread readers only | Header (title, kind, booking roles); the booking banner and its link; request states (accept, decline, reconsider); older messages; bubbles (sender, body, time, 已读 for social own messages, 举报); the outbox (发送中 / 未发送 + 重试); the composer or the read-only reason; 屏蔽 (social); the rules link (booking). |
| `#/booking-chat/<bk-id>` | `BookingChat` | booking readers | Opening, read-only, error, unavailable; it redirects to the conversation. |
| `#/notifications` | `NotificationCenter` (`NotificationCenter.tsx`) | an acting persona | The top segment; the unread total; category chips 社交 / 服务 / 消息 / 奖励 (奖励 disabled, D-RW-B2-1) with server counts; the social and service lists with unread dots, 全部已读 and 标为已读; the messaging counts card; the rewards link with its count. |
| `#/notices` | `Notices` (`Notices.tsx`) | an acting persona | The M07 simulated notices (no read state). |
| tab bar | `TabBar` / `App` | | The 消息 badge: unread messages plus incoming requests (DR-M9-4 unchanged). |

Out of scope: the moderator message reports (`ModMessages.tsx`, moderator tools); the member profile's request entry (`Member.tsx`, accepted in VI-2A); the tab bar and badge (DR-M9-4; see O3).

## 2. Proposed layouts (375 px frame; components ready for VI-4R)

Shared rules:
- 18 px primary text, 16 px secondary, 13 px metadata; 48 px targets; the existing tokens; reduced motion.
- First-character avatars (the VI-2A `.m9-avatar`), only from a name the projection already shows. **Booking threads get a neutral calendar-icon avatar, never an initial**: a booking title is the companion's public alias for a party and the visit start time for the companion.
- Each part is its own component in a new `messagingViews.tsx` (`InboxRow`, `RequestRow`, `MemberRow`, `ThreadHeader`, `Bubble`, `OutboxBubble`, `Composer`, `NoticeRow`). VI-4R can then place the list and the thread side by side without a rewrite. No desktop layout is built now.

**2.1 Top navigation (对话 | 通知).** The VI-2A underline tabs replace the boxed pair; they stay links with `aria-current`.

**2.2 Second-level segments, and the English word-breaking fix.**
- Measured at 375 px: every second-level item is 3 lines tall, and English breaks words mid-word ("Reques|ts", "Membe|rs", "Blocke|d", "Messag|es", "Service|s").
- The cause is `.seg-item { flex: 1 1 0; min-width: 0; overflow-wrap: anywhere }`.
- **Proposal:** these rows become the VI-2B pill row:
  - one line, no word breaking (`white-space: nowrap`), horizontal scrolling when needed;
  - the visible continuation cue and the FIX-1 keyboard-focus reveal (reused);
  - buttons with `aria-pressed` and the same `data-testid`s.
- Applies to the 聊天 / 消息请求 / 成员 / 屏蔽列表 row and to the notification category chips.

**2.3 Inbox (聊天).**
- WeChat-style rows: avatar (initial, or the booking icon); title; under it the kind (私信 / 预约沟通) and, when the thread is read-only, its reason.
- On the right, the unread count as a jade pill (the server's `unread`; 99+ above 99), with a visually hidden "n 条未读".
- **No preview and no time** (§C.1, and the inbox contract has no last-message time).
- Empty: an icon and the accepted text.

**2.4 Requests (消息请求).**
- Three grouped lists (收到的 / 发出的 / 已拒绝) with avatars.
- Incoming rows show their time (`at`).
- Outgoing rows show their status as a pill: 等待回复 / 未被接受.
- Declined rows keep the 重新考虑 button.

**2.5 Members and blocked members.**
- Member rows become selectable rows (the radio stays, visually a selected row), with an avatar.
- 屏蔽 / 解除屏蔽 becomes a quiet secondary button.
- The request composer sits below and states the selected recipient ("发给：小林").
- Blocked rows: avatar, name and one 解除屏蔽 button (the accepted test needs exactly one button).

**2.6 Conversation detail.**
- **Header:** a compact row with the avatar and `h2[data-testid=conv-title]` (text only; the avatar stays outside it), and the kind as metadata. Booking threads keep the role line.
- **Contextual service card (Airbnb-style):** the existing booking banner restyled as a callout. It carries the non-binding text, 查看预约 (the existing link), the accountless explanation and the rules link. Further booking facts: O4.
- **Request states:** the 接受 / 拒绝 / 重新考虑 cards as callouts, with the buttons side by side.
- **Bubbles:**
  - Mine: right-aligned, jade-soft. Theirs: left-aligned, paper with a border.
  - A small sender label: role labels in booking threads (required); the other party's name in social threads.
  - The time below each bubble (Beijing time, `beijingTime(at)`).
  - Optional day separators derived from `at` (presentation only).
  - 已读 only on my own social messages, exactly as now (`counterpart_read_seq`). No delivered or sent ticks.
- **举报:** a separate 48 px text button under the other party's bubble, no longer jammed against the time (as seen today). It opens the existing report sheet, restyled as a sheet with its categories. Unchanged: the test id, categories and endpoint.
- **Older messages:** a quiet 查看更早消息 button at the top.

**2.7 Composer and pending send.**
- **Layout:** an auto-growing textarea (at least 48 px) with the send button beside it, and a character count against the existing 500-character limit (`bodyLength` / `BODY_MAX`).
- **Placement:** inline at the end of the thread, as now. A docked composer is O2.
- **Pending:**
  - The outbox bubble shows a small spinner and 发送中…. It becomes the real message only after the server's 201/200 and the reread.
  - A failure shows 未发送 with the 重试 button (a user action, exact replay with the same `client_msg_id`). **No automatic retry, no fabricated "sent" state.**
  - A visually hidden `role=status` announces 已发送 / 未发送.

**2.8 Notification centre (社交 / 服务 / 消息 / 奖励).**
- **Rows (Xiaohongshu-style):**
  - the actor's initial avatar for social items (actor name from the item), and a type icon for service and account notices;
  - a bold line: actor and action; the excerpt as a quoted second line; then the reason and outcome; the time;
  - the unread dot (`center-unread`).
- **Category chips:** the scrolling pill row with the server counts.
- **Unchanged:** 全部已读 and the per-item 标为已读; the messaging counts card (counts only, no per-message items); the disabled 奖励 chip; the rewards link and its count.

**2.9 Simulated notices (`#/notices`).** List rows with a type icon and the time; no read state, as accepted.

**2.10 States.** Loading, empty, unavailable (`conv-unavailable`, sign-in), neutral error and refusal stay distinct, using the VI-2B placeholder and empty patterns. Placeholders appear only while a first read is pending.

## 3. Existing contracts (unchanged)

| Area | Contract (client file → endpoint) | Preserved |
|---|---|---|
| Inbox | `messaging.ts` `useMsgLive('/api/messages/inbox')` → `conversations[]` (thread_id, kind, title, unread, last_seq, can_send, read_only_reason; social: counterpart_handle; booking: booking_id), `requests.incoming[]` (from_name, at), `requests.outgoing[]` (to_name, status) | No previews; the union of two authorized lists; booking items carry no handle or name |
| Requests | POST `/api/messages/requests` (to, body, client_msg_id); POST `threads/:id/accept \| decline \| reconsider` (expected_version); GET `requests?status=declined` | Acceptance and rejection semantics; versions |
| Thread | GET `threads/:id` (+ `before_seq`): thread, members (labels), messages (id, seq, mine, sender_label, body, at), has_more, can_send, read_only_reason, counterpart_read_seq | Membership and permissions; role labels only in booking threads |
| Send | POST `threads/:id/messages` (body, client_msg_id), with the identity capture from `identity.ts` | Idempotency (exact replay), session generation, expected viewer, stale-identity drop |
| Read | POST `threads/:id/read` (seq), only while visible, recorded after a 200 | Read and unread semantics; social read receipts only |
| Blocks | POST `/api/messages/blocks` (handle); POST `blocks/:handle/lift`; GET `/blocks`, `/members` | Blocking semantics (L-M8-17 open) |
| Reports | POST `threads/:id/messages/:mid/report` (category from `REPORT_CATEGORIES`) | Reporting and moderation |
| Booking chat | GET/POST `/api/messages/bookings/:bk/thread` | Creation only for a reader who may send |
| Notifications | `useM9Live('/api/me/notification-center?category=…')`, `/summary`, POST `/read` (ids or through) | Aggregation, read state, DR-M9-4 |
| Badge | `useUnread` in `App.tsx` | Unchanged (O3) |

Nothing new is added: no search, filters, notification categories, message types, read receipts, previews, typing indicators, attachments, reactions or delivery states.

## 4. Micro-interaction placement (VI-MICRO-1)

| Pattern | Where | Rule |
|---|---|---|
| Asynchronous feedback | the outbox bubble (spinner → removed on server confirmation); 发送请求, 接受 / 拒绝 / 重新考虑, 屏蔽 / 解除屏蔽, 全部已读 | A synchronous in-flight guard per control; success only after the server's 200/201; failures keep the existing error text; no automatic retry |
| Disabled-action explanations | the read-only composer (the server's `read_only_reason`); 发送请求 without a selected recipient | Server reasons only |
| Unread pop | none | No celebration for messages |
| Reduced motion | spinners, the pill-row scroll | Text carries every state |

Identity changes (a persona switch, reset or logout) still remount these screens (App), so pending states and drafts are dropped, as accepted.

## 5. Exact file allowlist (for AUTH-VI-2C)

- `src/client/screens/Messages.tsx`, `Conversation.tsx`, `NotificationCenter.tsx`, `Notices.tsx` (markup and classes; the same reads, writes and test ids);
- new `src/client/screens/messagingViews.tsx` (the presentational components of §2);
- `src/client/components/Icon.tsx` (new line icons only: send, calendar-chat, bell, block, flag);
- `src/client/i18n.ts` (new `vi2c.*` keys only);
- `src/client/styles.css` (one VI-2C block; the shared `.seg-item` rule changes only through a scoped class on these rows);
- new `tests/e2e/vi2c-messaging.spec.ts`;
- docs: `VI_2C_REPORT.md`, `vi2c-screenshots/`, the status records.

**Not touched:** `messaging.ts`, `identity.ts`, `messages.ts`, `notification-center.ts`, `community.ts`, `App.tsx`, `TabBar.tsx`, `router.ts`, `api.ts`, `live.ts`, `ModMessages.tsx`, `Member.tsx`; the server, store, domain, schema, fixture and presentation dataset; dependencies and CI; every accepted test.

**Accepted-test constraints checked** (`m08`, `m09`, `m10`, `rw`, `demo`, `vi1`, `vi2a` specs):
- the test ids stay;
- `conv-title` keeps exactly the title text, and the title stays a heading;
- `blocked-item` keeps one button;
- `msg` keeps its role label text;
- `seg-*` keep `aria-pressed`, and `top-seg-*` stay links;
- the `tab-badge-messages` count is unchanged.

## 6. Verification criteria

- Typecheck, build, audit 0. Full Vitest 2642; full Playwright 688 plus the new tests; no accepted test edited.
- New tests (zh/en × 375/1280):
  - no mid-word breaking and single-line segments;
  - keyboard reach to every segment and focus reveal;
  - no page overflow;
  - 48 px targets; avatars `aria-hidden` and booking threads with no initial;
  - unread pill from the server count;
  - the pending bubble until confirmation, with no "sent" before the 201;
  - one request per click (guard) and a refused send keeping 未发送 + 重试 with no automatic retry;
  - a persona switch during a pending send discards it;
  - the read mark unchanged;
  - 举报 reachable and separate from the time;
  - the notification rows, the unread dot and 全部已读;
  - reduced motion.
- A mutation check on the send guard.
- Real-app screenshots, zh/en × 375/1280, before and after, with contact sheets (fixture threads: 小林 ↔ 王阿姨 and the 小林 → 小陈 request; a booking thread from the presentation dataset, read-only).

## 7. Genuine owner decisions

- **O1 — Reference.** Supply `Design_Reference_v0.7.html` for a comparison pass before implementation, or approve this T0 on the stated principles alone.
- **O2 — Composer placement.** Recommended: inline at the end of the thread now, docked in VI-5 with the real-device keyboard and safe-area checks (consistent with D-VI-2B-5). Alternative: docked now, above the tab bar and the operator strip.
- **O3 — DR-M9-4 (combined indicator).** Recommended: keep the 消息 badge unchanged in VI-2C. A combined count would change the accepted `tab-badge-messages` values. Alternatives:
  - a text-free dot on 通知 when the summary reports unread notifications;
  - defer to VI-4R or VI-5.
- **O4 — Booking context in the chat.** Recommended: the existing banner, 查看预约 link and rules only. Alternative: also show the booking's status and start time from the existing, viewer-authorized booking read. That adds one read per opened booking chat and shows only what the booking page already shows that reader.
- **O5 — Day separators.** Recommended: yes (derived from `at`, presentation only). Alternative: per-message times only.
