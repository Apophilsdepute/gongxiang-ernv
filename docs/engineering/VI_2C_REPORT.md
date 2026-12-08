# VI-2C: messaging and notifications (AUTH-VI-2C)

Date: 2026-12-08 (Beijing time). Branch `claude/nice-wright-j9l9zl`. Baseline: remote checkpoint `536966d` and the local T0 record `1cd568c`, both preserved. Committed locally, **not pushed**. Presented for **ACC-VI-2C**; not accepted.

## 1. Hosted CI disposition (recorded)

The owner reviewed hosted CI run `48075738115` independently:
- Linux: Vitest 2642/2642, Playwright 688/688, audit 0.
- Windows: Vitest 2641/2642, 893.97 s. Smoke skipped, as expected.
- The thirteenth hosted Windows failure is `rw-b3-presentation.test.ts:125`: a timeout of 64 351 ms against the unchanged 60 000 ms limit, with no result assertion failure.

The owner accepted a narrowly scoped disposition that permits continued fictional classroom visual integration. The cause is not established. All thirteen historical hosted Windows failures and the unresolved concurrency findings stay on record. There is no general CI waiver and no final-release approval. Nothing was rerun, dispatched or adjusted.

## 2. The historical reference compared with the T0

`Design_Reference_v0.7.html` (DESIGN-007D) is kept privately outside the repository. I read its messaging screens (A 消息 · Inbox, B 聊天 · Conversation, C 协商 · Negotiation) at 375 px.

| Reference element | Disposition in VI-2C |
|---|---|
| Bordered, rounded inbox rows with a 48 px avatar and an unread count pill | **Adopted** (initial avatar from the authorized title; calendar icon for booking threads) |
| A last-message preview and a time on each inbox row | **Not adopted**: the inbox contract has neither (§C.1); nothing is invented |
| Four shortcut tiles (赞与收藏 / 评论 / 新关注 / 服务通知) and the 全部消息 / 服务相关 / 未读 tabs | **Not adopted**: unsupported categories and filters. The existing 对话 \| 通知 and the four segments stay |
| A 消息申请 · 2 row | Kept as the existing 消息请求 segment; no count invented |
| A centred date and time above the thread | **Adopted** as day separators (O5) |
| Bubbles: mine in mint with a 16/16/4/16 corner, theirs in paper with a border and a 16/16/16/4 corner | **Adopted** with the current tokens |
| An inline composer with a send icon | **Adopted** (O2) |
| A 当前预约 card with status, time and price; 查看协商方案 | **Not adopted** (O4): the existing banner, 查看预约 link and rules only |
| Sample identities, photographs, mascot, emoji, the old branding | **Not used** |

There was no material design or engineering conflict, so I proceeded directly as AUTH-VI-2C allows.

## 3. What changed (client only, within the T0 allowlist)

- **New `src/client/screens/messagingViews.tsx`:** the presentational pieces, shared so VI-4R can later place the list and the thread side by side:
  - `useInFlight` (a synchronous guard), `revealFocused`, `PillRow`, `ThreadAvatar`, `UnreadPill`, `EmptyState`, `Busy`;
  - `dayOf` / `clockOf` and `DaySeparator`;
  - `InboxRow`, `PersonRow`, `ThreadHeader`, `Bubble`.
- **`Messages.tsx`:**
  - 对话 \| 通知 as the VI-2A underline tabs (still links with `aria-current`);
  - the four segments as one line of scrolling pills (still buttons with `aria-pressed` and the same test ids), with the VI-2B keyboard-focus reveal;
  - avatar rows for the inbox, requests (incoming time and outgoing status pills), members (the radio kept; the selected row tinted; "发给：…" above the request field; a character count) and the block list (one button per row);
  - guards on 发送请求, 屏蔽 / 取消屏蔽 and 重新考虑并接受.
- **`Conversation.tsx`:**
  - the header with the avatar outside the `conv-title` heading;
  - the banner as a callout with its existing link and the accountless note;
  - the request and decline cards as callouts with paired buttons;
  - bubbles by side, with the time inside, 已读 unchanged (social, own messages only) and 举报 as a separate 48 px action under the other party's bubble;
  - day separators;
  - the inline composer: a growing field, a 48 px send button with the accessible name 发送 / Send, and a character count;
  - the send states (§5); guards on 接受 / 拒绝 / 重新考虑, 屏蔽, 举报 and 加载更早的消息; the report sheet with full-width choices.
- **`NotificationCenter.tsx`:**
  - category pills (the same counts, the leading-space count text unchanged, 奖励 still disabled);
  - rows with the actor's initial (a name the item already carries) or a type icon, the unread dot, unread rows tinted, the time last;
  - a guarded 全部已读 and 标为已读; the messaging counts card; the rewards link.
- **`Notices.tsx`:** list rows with a neutral calendar icon (still no read state).
- **`Icon.tsx`:** send, block, flag, bell, people, inbox (same drawing rules).
- **`i18n.ts`:** 11 new `vi2c.*` keys per language.
- **`styles.css`:** one scoped VI-2C block, plus one line making the top tabs nowrap. The shared `.seg-item` rule is unchanged; the other screens that use it are untouched.
- **New `tests/e2e/vi2c-messaging.spec.ts`:** 10 tests × zh/en × mobile/desktop = 40.

**Not touched:**
- the client modules: `messaging.ts`, `identity.ts`, `messages.ts`, `notification-center.ts`, `community.ts`, `App.tsx`, `TabBar.tsx`, `router.ts`, `api.ts`, `live.ts`, `ModMessages.tsx`, `Member.tsx`, `Discover.tsx`;
- the server, store, domain, schema, fixture and presentation dataset;
- dependencies and CI; every accepted test.

The 消息 tab badge is unchanged (O3).

## 4. Owner decisions applied

- **O1:** the reference was compared (§2), using the approved brand system only.
- **O2:** the composer stays inline. Docking and the virtual keyboard are VI-5.
- **O3:** the badge semantics are unchanged; no notification dot.
- **O4:** booking chats keep the existing banner, link and rules. No additional booking-data request or contextual field.
- **O5:** day separators are derived from each message's own `at`, by the existing Beijing convention (UTC+8, the same arithmetic as `beijingTime`). The label is "YYYY-MM-DD（北京时间）" / "YYYY-MM-DD (Beijing time)". Each bubble shows the Beijing HH:MM.
- **Also approved:** calendar-icon avatars for booking conversations; initials only from already-authorized names; single-line scrolling segments; the VI-2B focus reveal; shared components for VI-4R.

## 5. Message-send feedback (VI_INTERACTION_GUIDELINES.md)

- **Synchronous duplicate guard:**
  - The composer reads the draft from a ref and empties it in the same tick, so a second tap before the re-render finds nothing to send.
  - A later tap on the emptied field while a send is pending is ignored silently.
  - Each retry is single-flight per `client_msg_id`.
  - Every other write uses `useInFlight`, a ref checked and set synchronously; its control is disabled with `aria-busy` and a spinner.
- **Pending:** the outbox bubble shows a spinner and 发送中…. It becomes the stored message only after the server's 200/201 and the reread. A visually hidden `role=status` then says 已发送。. No delivery ticks; no read receipts beyond the existing social 已读.
- **Failure:** `data-state="failed"` is kept (the accepted test), and a new `data-outcome` marks the kind of failure:
  - `refused`: a definite 4xx answer, or nothing sent. It shows 发送失败 with the server's localized reason.
  - `uncertain`: a network loss, a missing body or a 5xx. It shows "可能没有送达。重试不会重复发送。", never as a rejection.
  - Either way the text stays in the failed bubble. 重试 is a manual exact replay with the same `client_msg_id` and the original identity capture; nothing is retried automatically.
- **Identity:**
  - Persona switch, reset, logout and session invalidation still remount the screen (App), so pending bubbles, drafts and notices of the old identity are discarded.
  - A completion for a stale capture is dropped, as before.
  - Navigation unmounts the screen, so its later completion has nothing to show.
- **Privacy:** error texts come from the existing `messagingErrorKey`; nothing new is disclosed. The logic in `messaging.ts` and `identity.ts` is unchanged, so no bounded exception was needed.

## 6. Verification (local, on the final code)

- **Typecheck, build, audit:** pass; build 0 errors; `npm audit` 0 vulnerabilities.
- **Vitest (full):** **2642/2642**, 148 files, 131.81 s. No unit test was added; the change is client presentation only.
- **Playwright (full, one run):** **728/728** (688 accepted + 40 new), 18.3 min. No accepted test edited.
- **Focused accepted specs before the full run:** `m08`, `m09`, `m09-mod-race`, `m10`, `rw`, `demo`, `vi1-foundation`, `vi2a-community`, `m07`: 360/360.
- **The new spec `vi2c-messaging.spec.ts`** (10 tests × zh/en × mobile/desktop = 40):
  - segments and categories: one line, no word breaks, 48 px; keyboard focus fully visible; no page scroll or overflow;
  - inbox: avatars, the server unread count, no preview or time, no booking initial;
  - day separators, bubble sides and 48 px actions;
  - pending send; refused send; uncertain send;
  - an identity change during a pending send;
  - guards (accept, member request, mark all read);
  - the notification centre;
  - reduced motion.
- **Failed and corrected runs (kept):**
  1. First run of the new spec: 36/40. The top 对话 / 通知 tabs could wrap (`white-space: normal`): **a genuine finding**, fixed in CSS (`.msg-top-tabs .feed-tab { white-space: nowrap }`).
  2. Second run: 36/40. "社交 1" was counted as two lines because the inline-block count sits a few pixels off the text baseline. The screenshots show one line, so this was **a measurement artefact in the new test**. The test now clusters text boxes by vertical centre within half a line.
  3. Third run: 40/40.
- **Regression detection (each mutation applied, the mobile tests run, then the file restored byte for byte):**

| Safeguard removed | Detected by | Result |
|---|---|---|
| the composer's draft ref (send reads the stale draft) | pending send: 2 requests for two taps | 2/2 failed |
| the `useInFlight` check | guards: "one accept request while the first is pending" | 2/2 failed |
| the per-`client_msg_id` single-flight retry | uncertain send: 3 requests instead of 2 | 2/2 failed |
| the uncertain classification | uncertain send: `refused` instead of `uncertain` | 2/2 failed |
| the keyboard-focus reveal on the segments | segments: `seg-blocked` not fully visible with its ring | 2/2 failed |
| (the whole pre-VI-2C presentation, `git stash`) | segments: "聊天" / "Chats" may wrap | 2/2 failed |

- **Servers:** the screenshot servers (8824, 8825) ran only after the full suites and were stopped. The accepted test port 8788 was never used for them.

## 7. Screenshots

`docs/engineering/vi2c-screenshots/` (open `index.html`): the real application, before (`1cd568c`) and after, zh/en × 375/1280, with contact sheets per language and width.

- **Data: isolated fixture data**, on a throwaway e2e fixture server per build (`tests/e2e/server.ts`, ports 8824 / 8825):
  - fixture-v11, plus two confirmed bookings (the accepted M07 test helpers) and three fictional booking-chat messages, created through the public API;
  - 小周 blocked by 王阿姨 through the API before 04b.
  - The presentation dataset was not used: its visits are closed, so it has no open booking chat.
- **Shots:**

| Shot | Persona and screen |
|---|---|
| 01 | inbox (王阿姨) |
| 02 | the companion's inbox (小陈; the booking title is the server's start-time title) |
| 02b | requests |
| 03 / 03b | members with a recipient chosen and a draft |
| 04 | an empty block list |
| 04b | a block list with one member |
| 05 | a social conversation |
| 06 | the composer with a draft |
| 07 / 07b | a booking conversation |
| 08 | the accountless booking chat (李女士) |
| 09 / 09b | notifications: social |
| 10 | notifications: services, empty |
| 10b | notifications: the messaging counts |
| 11 | an incoming request in its thread |
| 12 | an unavailable conversation |
| 12b | 小周's notifications (a held-content notice) |
| 13 / 13b / 13c | after only: pending, uncertain and refused sends |

- Shots 13, 13b and 13c were produced by the screenshot tool holding, dropping or refusing the request (route interception); nothing reached the server.
- "-full" captures show the docked bar part-way down, an artefact of full-page capture.

## 8. Deviations (for ACC-VI-2C)

- **D-VI-2C-1:** `revealFocused` is a copy of the accepted VI-2B function in `messagingViews.tsx`, because `Discover.tsx` is outside the VI-2C allowlist. The behaviour is identical. Consolidation is possible later.
- **D-VI-2C-2:** my own bubbles in social threads carry no sender name (WeChat convention). Booking threads keep the role label on every message, as required. Presentation only.
- **D-VI-2C-3:** the uncertain/refused distinction is presentation over the existing results (status 0, −1 or ≥ 500 → uncertain). The accepted `data-state` values are unchanged and `data-outcome` is added.
- **D-VI-2C-4 (as presented at `39d5be3`):** the new in-flight guards disable a control while its own request is pending. In the notification list, opening a second item while a read is still pending navigated without marking it read. **Not approved; corrected under AUTH-VI-2C-FIX-1 (§10):** the guard is now per notification, so a distinct read is never suppressed.
- **D-VI-2C-5:** the 发送 button is an icon button (accessible name 发送 / Send), and list chevrons are icons instead of the "›" glyph.

## 9. Remaining decisions and items carried forward

- Observation (not changed): for the companion, a booking thread's title is the server's start time as sent (for example `2026-12-19T10:00`). Formatting it would mean reinterpreting a server title on the client. Left as is; the owner may want it addressed with the contract owner.

- Real-device keyboard, safe-area and assistive-technology checks; composer docking (VI-5).
- The split pane (VI-4R, planned, not authorized).
- `ModMessages.tsx` (moderator) keeps its accepted look.

## 10. AUTH-VI-2C-FIX-1 — notification read semantics (2026-12-08, Beijing time)

Owner decisions recorded: D-VI-2C-1, D-VI-2C-2 and D-VI-2C-3 approved; D-VI-2C-5 approved subject to visual review (the localized accessible name 发送 / Send and the 48 px target are kept); **D-VI-2C-4 correction required**. The raw booking-title timestamp is deferred to VI-5 (no reinterpretation of server titles, no new booking request); composer docking stays with VI-5; the desktop split pane with VI-4R. OD-VI-ASSETS stays closed. The original implementation `39d5be3` (`39d5be3673ce932dc17b6109a0e00068de61a93d`) is preserved; the correction is a separate local commit.

### 10.1 Defect and correction

- **Defect (confirmed):** at `39d5be3` one `useInFlight` guard covered the whole list. While the read of notification A was pending, the read of a different notification B was dropped (the row still opened, unread), and 全部已读 was disabled. The accepted behaviour at `536966d` is that opening an unread notification marks THAT notification read.
- **Correction, `NotificationCenter.tsx` only:** one synchronous guard per operation, keyed `id:<notification id>` or `all`, held in a ref set (checked and set in the same tick) with a state copy for display.
  - A second activation of the SAME pending read is ignored; a read of a DIFFERENT notification, or 全部已读, is sent.
  - Each row's 标为已读 is disabled only while its own read is pending; 全部已读 only while its own request is pending.
  - Unchanged: the request (`POST /api/me/notification-center/read` with `ids` or the `through` cursor), category and identity binding (`mutate`), the error note, the reread of the list and the authoritative summary counts after each completion. No queue, no retry, no backend or contract change.

### 10.2 Focused verification

- New `tests/e2e/vi2c-fix1-notifications.spec.ts`: 3 tests × zh/en × mobile/desktop = 12. Items are opened without leaving the list (a link by Ctrl/⌘-click, as into a new tab; the list's handler still runs).
  1. **A pending, then B:** A's read is held; A again sends nothing; B's read is sent and B becomes read (authoritatively) while A is still unread; the social count drops by one; after release exactly one read per notification, the server count and the dots drop by two (小陈, the fixture persona with two unread social notices).
  2. **全部已读 while a single read is pending:** both requests are sent; read-all carries the `through` cursor; every dot clears; the server count is 0.
  3. **Identity change while a read is pending:** 王阿姨's read is held; 小陈 is chosen in a second tab; 王阿姨's items disappear; after release no 王阿姨 item reappears, no notice is shown, and 王阿姨's server unread count is unchanged (the read is not rebound to 小陈).
- **Detection:** with `NotificationCenter.tsx` from `39d5be3`, 8 of 12 fail: test 1 (B's read missing: `["sn-05a1…"]` instead of `["sn-05a1…", "sn-04a1…"]`) and test 2 (read-all disabled). Test 3 passes before and after, as expected (identity binding was not changed). Restored byte for byte; with the correction 12/12 pass.
- **Failed and corrected runs of the new spec (kept):**
  - run 1, 12/12 failed: the persona chosen first (王阿姨) has only one unread social notice; and the popup handler closed every new page of the context, including the second tab of test 3 (frame detached). Corrected in the test: 小陈 for tests 1–2; only popups of the page are closed.
  - run 2, 4 failed (test 3): the assertion that the screen leaves `#/notifications` on an identity change was wrong (it stays on its route and re-reads). Corrected to assert what it shows.
  - run 3: 12/12.
- **Duplicate activation of the same pending operation:** test 1 (A twice) and the accepted VI-2C test (全部已读 twice: one request).
- Typecheck pass; build pass; audit 0 vulnerabilities.
- Focused Playwright **236/236**: `vi2c-fix1-notifications` (12), `vi2c-messaging` (40), `m08`, `m09`, `m10`, `rw`. No accepted test modified. No full-suite rerun (not required for this bounded correction).
- **Preserved evidence:** Vitest 2642/2642; Playwright 728/728; the 40 VI-2C tests; the 6/6 mutation detections; both earlier failed focused runs and their corrections (§6); the thirteen hosted Windows failures and every unresolved concurrency finding.

### 10.3 Message-send contract (confirmed, unchanged)

From `Conversation.tsx` (`deliverOnce`) over the unchanged `mutate` contract in `messaging.ts`:

| Case | `mutate` result | Shown | `data-state` / `data-outcome` |
|---|---|---|---|
| Refused locally before sending (no current viewer or identity not mutable; nothing sent) | `unavailable` | 发送失败 / Not sent, with the neutral note; a resync is requested | `failed` / `refused` |
| Authoritative server rejection (a 4xx with the identity information) | `done`, status 4xx | 发送失败 / Not sent, with the server's localized reason | `failed` / `refused` |
| Transport failure or other uncertain outcome (network loss → 0; a body without the required `viewer` → −1; a 5xx) | `done`, status ≤ 0 or ≥ 500 | "可能没有送达。重试不会重复发送。", no rejection reason | `failed` / `uncertain` |
| Authoritative success (200/201) | `done`, 200/201 | the stored message after the reread; 已发送 for assistive technology | outbox item removed |
| Identity changed, 401, or 409 `viewer_changed` | `stale` | nothing: the item is dropped, never rebound to the new identity | — |

- Status −1 (a response without the required identity information) is **uncertain**, never a definitive rejection.
- A failed item keeps the original body, `client_msg_id` and identity capture; 重试 is a manual exact replay of the same three. No automatic retry, no fabricated delivery receipt; completions after navigation (unmount) or an identity change (remount, stale capture) show nothing.
- Observation (no change made): the two definite "not sent" cases share `data-outcome="refused"` and are told apart by their note (neutral versus the server's reason). Both are definite (nothing stored), so neither misreports an uncertain outcome. A separate value would be a contract addition, not a defect fix; left for the owner.

### 10.4 Screenshots for visual review

Unchanged from §7 (the correction does not alter the rendering). Prioritized sheets: `vi2c-screenshots/contact/after-mobile-zh-CN.png` and `after-desktop-en.png` (inbox, conversations, notifications, booking chat and the pending, uncertain and refused send states).

## 11. ACC-VI-2C and ACC-VI-2C-FIX-1 (owner, 2026-12-08, Beijing time)

- **Accepted:**
  - VI-2C at `39d5be3` (`39d5be3673ce932dc17b6109a0e00068de61a93d`);
  - FIX-1 at `d8df9bd` (`d8df9bd8242e642a10734b14b77eb4d5172f2431`).
- **Visual review:** the Chinese mobile review is complete and satisfactory. The English desktop visual evidence is collected during subsequent review or VI-5.
- **Approved:** the inbox, conversation layout, bubbles, date separators, composer, notification centre, booking-chat warnings and send-outcome presentation; D-VI-2C-1…5 (D-VI-2C-4 resolved by FIX-1).
- **Send outcomes:** the shared `refused` classification is approved for definite local refusals and authoritative server rejections (§10.3), with their distinct explanations kept. Uncertain-outcome handling and exact manual retry are preserved.
- **No further VI-2C implementation and no local full-suite rerun.**
- **Evidence preserved:**
  - Vitest 2642/2642; Playwright 728/728; the 40 VI-2C tests; 6 mutation detections;
  - FIX-1: 12/12, 236/236 focused, 8 pre-fix detections;
  - every documented failed run and test-harness correction;
  - the thirteen hosted Windows failures and every unresolved concurrency finding, none of which is claimed resolved.
- **Consolidated push:** one push of `1cd568c`, `39d5be3`, `d8df9bd` and this record. The hosted CI result is recorded in `VI_2D_T0.md` §0.

