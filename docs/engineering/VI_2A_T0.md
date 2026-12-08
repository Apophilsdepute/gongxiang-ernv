# VI-2A T0: navigation and community (AUTH-VI-2A-T0)

**Status:** T0 proposal only, 2026-12-08 (Beijing time). **No VI-2A implementation is authorized.** Stopped for the owner's visual approval.

- **Baseline:** VI-1 accepted (ACC-VI-1, `afc1bcd`); VI-MICRO-1 accepted (`dca327d`).
- **Scope:** VI-2A only. The other VI-2 screen families (discovery, orders and bookings, messages, 我的, rewards, moderation) are not started.
- **References:**
  - Brand Lab v1.2 §04 "Social home": an illustrative mood study, not a screen contract (handoff §6);
  - handoff §3, "Visual integration direction";
  - `VI_INTERACTION_GUIDELINES.md`;
  - the VI-1 foundation.

## 1. Current inventory (this batch)

| Route | Screen | What it does today | Key accepted locators |
|---|---|---|---|
| `#/community` | `Community.tsx` → `Community` | Sim label; 全部 / 关注 segmented filter (关注 only for members); 发布动态 and 我的动态 buttons (members) or the guest hint; text-first post cards; "load more" | `community-label` (exact text), `feed-all`, `feed-following`, `compose-link` (**count 0 for guests**, m09.spec.ts:29), `me-posts-link`, `guest-hint`, `feed-list`, `post-card`, `post-open`, `post-author`, `post-likes`, `post-comments` |
| `#/post/<id>` | `PostDetail.tsx` | Post, media, like / report / edit / delete, comments and replies, comment composer | `post-detail`, `post-like` (aria-pressed), `post-report`, `post-edit`, `post-delete`, `post-note`, `comment-*`, `reply-list` |
| `#/compose`, `#/post-edit/<id>` | `Compose.tsx` | Text, server-authorized media picker, submit; success goes to the new post | `composer`, `compose-text`, `media-choice`, `compose-submit`, `compose-note` |
| `#/member/<handle>` | `Member.tsx` | Public profile, follow, M08 request entry | as accepted |
| `#/me-posts` | `Community.tsx` → `MyPosts` | Own posts with status | `me-posts-*`, `own-post` |
| Shell | `App.tsx`, `TabBar.tsx`, `NavBar.tsx` | Four tabs; floating "返回演示控制台" pill over the content (operators) | `TABS` = 社区/发现/消息/我的 (client-shell.test.ts); link name `ops.floating` (demo.spec.ts:81, :119); `.floating-ops` and `.tab` (vi1-foundation.spec.ts) |

**Observed problems (from the VI-1 screenshots):**
- The feed reads as an engineering list.
- The two primary actions sit above the feed as full-width buttons.
- The floating operator pill covers post content at 375 px.
- The tab bar is text-only.
- The like control is a plain secondary button.
- Nothing confirms a publish while it is pending.

## 2. Mapping to the design references

| Reference (Brand Lab social home) | VI-2A proposal | Note |
|---|---|---|
| Header "青助助 · 北京 · 中文" | The 社区 root shows the brand name 青助助 / Qingzhuzhu as text in the nav bar; the language switch stays | Text, not the PNG lockup. The page heading stays "社区" for screen readers (visually hidden) |
| Hero "陪伴，从今天开始。两代一带" with the mascot | A compact hero card on the soft background: the slogan 两代一带 (owner-approved), one line of welcome copy and the `community-label` sim label inside it. **No mascot** (VI-3); the space is not reserved visually | Placing the slogan here fulfils the "slogan placement deferred to VI-2" item for this screen only |
| 推荐 / 关注 tabs | 全部 / 关注, restyled as underline tabs, same buttons and test ids | Kept as **全部**: the server has no recommendation ranking, and "推荐" would imply one |
| Two-column image cards | **Single-column editorial cards**: media first and full width when present; author row with level badge; text excerpt; ♡ and comment counts in the footer | One column keeps the 18 px body readable at 375 px and in English. Text-only posts get **no** placeholder image |
| Five-item bar 首页 发现 [+发布] 消息 我的 | Four existing tab links + a central **发布** action button (§4) | No new route |
| Photos | Only the existing synthetic catalogue media, through the existing authorized media route | OD-M9-42 stays open; no invented imagery |

## 3. Proposed layouts

**Community root, 375 px, top to bottom:**
1. The banner (unchanged text).
2. The nav bar with the brand name.
3. The hero card (16 px radius, soft background, slogan 20/700 in deep jade, welcome line 16 px ink, the sim label as a small outlined pill).
4. The 全部 / 关注 underline tabs.
5. For members, one compact row with the 我的动态 link (secondary, right-aligned). 发布动态 (`compose-link`) moves into that row as a secondary button with a pen icon. For guests, the guest hint as an info line.
6. The feed cards: 16 px gap, 24 px card radius, media 16:10 with 12 px radius, the author row as 16/600, the excerpt as 18 px clamped to four lines with the full text on the detail page, and the footer meta at 16 px muted with icons (♡ n, 💬 n drawn as SVG line icons, not emoji), plus "已赞" when liked.
7. "Load more" as a full-width secondary button.

**Post detail:**
- The same card, unclamped.
- The action row becomes icon + text buttons, all at least 48 px:
  - ♡ 点赞 / 取消点赞 (heart filled in deep jade when liked);
  - 举报 (neutral, never jade);
  - 编辑;
  - 删除 (danger).
- Comments are a list with author / time / body, and the replies are indented 16 px with a divider rail.
- The composer is pinned to the end of the list, not the viewport.

**Compose:**
- The text area at 18 px.
- The media picker as selectable tiles with the authorized / not-authorized badges unchanged.
- The submit button gets a loading state (§5).

**Member profile:** a header card (display name, level badge, follow button), then the posts as on the feed.

**Desktop (1280 px):** the same 430 px frame, as in VI-1.

## 4. Navigation proposal

- **Tabs:** the four accepted tab links (社区 发现 消息 我的) and their routes, hrefs, `aria-current` and badge stay as they are. The `TABS` constant is unchanged.
- **Icons:** each tab gets a 24 px line icon above its label. The icons are drawn in-repo as simple generic inline SVG (home, compass, chat bubble, person, plus). They are not artist artwork, not copied from the Brand Lab file, and not loaded externally.
- **Central 发布 button:**
  - A 52 px deep-jade circle with a white "+" and the label 发布 / Post below it, sitting between 发现 and 消息.
  - It is a `<button>`, not a link and not a tab. It opens an accessible action sheet (`role="dialog"`, `aria-modal`; focus moves in and returns to the button; Esc and a close button dismiss it). It never has the `compose-link` test id.
  - The sheet reads the existing `GET /api/me` when it opens. Its options are links to **existing** routes, shown by the server's own capabilities:
    - 发布动态 → `#/compose`, for an acting persona;
    - 发布陪伴需求 → `#/orders/new`, when `capabilities.requester` is true.
  - **Unavailable options stay visible, with a reason** (VI-MICRO-1 §6). The texts are generic and reveal no private or enforcement detail:
    - for a guest: 选择模拟身份后才能发布;
    - for a persona without the requester capability: 当前身份不能发布陪伴需求.
  - The target screens and the server re-check everything, as they do today. The sheet grants nothing.
  - The sheet closes on any route change, identity-generation change or reset. It never shows stale options.
- **Operator access:** the floating pill becomes a **docked strip** just above the tab bar. It no longer overlays content; the content gets matching bottom padding.
  - It keeps a neutral style (OPS is utilitarian; no jade fill), and stays at least 48 px high.
  - It keeps the same link role, `href="#/ops"`, accessible name (`ops.floating`) and `.floating-ops` class, so the accepted locators keep working.
  - Operators only, hidden on console routes, as today.
- **Transitions:** on a route change, `.content` fades in over 140 ms (opacity only, no slide). Tab colour changes use the existing 180 ms transition. Under reduced motion both are removed by the VI-1 block.

## 5. Micro-interaction placement (VI-MICRO-1)

| Pattern | Where | Contract |
|---|---|---|
| Heart pop | the `post-like` button on the post detail page | The pop plays only after the server confirms the change (HTTP 200). The button is disabled while the request is in flight, which also removes the current double-click window. The state shown is always the server's (`liked_by_me` after reload). On an error, no pop, and the existing localized note. No haptics in VI-2A. Under reduced motion the text 点赞 → 取消点赞 and the filled heart convey the state with no scale animation |
| Publishing loading and success | `compose-submit` | While pending: a spinner inside the button, with the label kept and the width fixed. The existing `pending` guard prevents duplicates and nothing is retried. On a confirmed 201 or 200 the app navigates to the post as today, and the post page shows a one-time 已发布 / Published notice in a `role="status"` live region. It is held in memory for that post id and identity generation only, and dropped on a persona switch, reset or reload. On an error: the existing `compose-note`, with no success state |
| Disabled-action explanations | the 发布 sheet options; the guest hint on the feed | Generic texts from the session and the server's capabilities only |
| Navigation transitions | `.content` | As in §4; decorative only |
| Comment send | `comment-send` | The spinner while pending (it already has a `pending` guard). Nothing else |
| Not used in VI-2A | slide to confirm, shake, copy feedback, haptics, mascot animations | VI-MICRO-1 §A; VI-3 |

## 6. File allowlist (for AUTH-VI-2A)

- `src/client/styles.css`: the community, post, compose, member, tab-bar, sheet, operator-strip and transition styles.
- `src/client/components/TabBar.tsx`: the icons and the central 发布 button; `TABS` and the tab links unchanged.
- `src/client/components/NavBar.tsx`: an optional `brand` title variant with a visually hidden heading text.
- New: `src/client/components/Icon.tsx` (inline SVG icon set) and `src/client/components/PublishSheet.tsx`.
- `src/client/App.tsx`:
  - the operator strip in place of the floating pill;
  - the brand title on `community`;
  - the route-change fade class;
  - closing the sheet on route, identity or reset.
- Markup, classes and client-only state in four screens; their data flow, endpoints, payloads and authorization handling are unchanged:
  - `Community.tsx`;
  - `PostDetail.tsx`: the like pending guard, the confirmed pop and the one-time publish notice;
  - `Compose.tsx`: the spinner and the publish-notice handoff;
  - `Member.tsx`.
- `src/client/i18n.ts`: new keys only (the sheet options and reasons, the hero copy, the publish notice, and the icon-free accessible labels). No existing string changes.
- New tests: `tests/e2e/vi2a-community.spec.ts` (zh/en × mobile/desktop) and, if useful, `tests/unit/vi2a-publish-sheet.test.ts`.
- Docs: this T0, `VI_2A_REPORT.md`, `docs/engineering/vi2a-screenshots/` and the status files.
- **Excluded:**
  - the server, store, database, schema, migrations, fixture and the presentation dataset;
  - business rules, access control, privacy, consent, payment and safety;
  - `router.ts` (no new route);
  - `TABS`;
  - accepted tests;
  - dependencies and CI;
  - the mascot and lockup PNGs;
  - every other screen family.

## 7. Functional invariants

- Every route and its authorization boundary are unchanged. The sheet links only to `#/compose` and `#/orders/new`, which re-check on the server as today.
- The guest feed has no `compose-link`. Members keep it, and the members-only 关注 filter and like controls stay members-only.
- Every accepted `data-testid`, role and accessible name listed in §1 is kept, and so is the exact text of `community-label` and `banner.text`.
- The like, comment and publish requests, their payloads, client ids, idempotency, versions and generation binding are unchanged. The added pending guards only prevent duplicate clicks.
- No success state is shown without a confirmed server answer, and none survives a persona switch, reset or navigation.
- Media keep the authorized same-origin route. No new image source.

## 8. Verification criteria

- Typecheck, build and audit 0.
- Vitest 2642 plus the new tests, and Playwright 540 plus the new tests, with **no accepted-test edit**. If an accepted locator breaks, stop and report.
- **New e2e checks (zh/en × 375/1280):**
  - the sheet (open and close, Esc, focus return; guest reasons; a requester sees both options; a non-requester sees the reason; the links go to the existing routes);
  - the like (disabled while pending; a double click sends one request; no pop on a rejected request; a persona switch while pending leaves no stale state; reduced motion means no animation);
  - publishing (spinner while pending; one request for a double click; the notice appears once and not after a reload or persona switch; the error path shows no success);
  - the operator strip does not overlap the content (bounding boxes);
  - no overflow, including the font-stress test; targets of at least 48 px; a visible focus ring; contrast measured as in VI-1.
- **Screenshots of the real app:**
  - the feed as a guest and as a member, post detail, compose, member profile, the open sheet (guest / requester / non-requester) and the operator strip;
  - zh/en × 375/1280, before and after, with a contact sheet.
- **The next visual review package** includes the VI-1 Chinese mobile and English desktop contact sheets, as the owner requested.
- The eleven hosted Windows failures and the concurrency findings stay as recorded. No passing local run is presented as resolving them, and hosted CI is reported as pending.

## 9. Owner decisions

1. **D-VI-2A-1, tab-label size (measured).**
   - With five items, a tab cell is about 76 px at 375 px.
   - Measured in this container: "Community" needs 87 px at 16 px and 81 px at 15 px, but only 70 px at 13 px. The Chinese labels fit at 16 px.
   - **Proposal:** 16 px labels in Chinese and 13 px in English, always with an icon, `aria-current` and the active weight. This is a scoped exception to "13 px never for essential content", justified by the redundant icon and the state cues.
   - The alternative, renaming the English tab to "Home", needs one accepted-test edit (`client-shell.test.ts`), so it is not proposed.
2. **D-VI-2A-2, keep 社区 rather than the reference's 首页.** Renaming would need the same accepted-test edit. Proposal: keep it.
3. **The slogan 两代一带 in the community hero:** the placement proposed for this screen.
4. **The in-repo generic line icons** (§4): confirm they are acceptable as UI icons, distinct from brand artwork.
5. **Assets:** the publication gate is closed (OD-VI-ASSETS). VI-2A still adds no artist asset: the mascot and lockups stay for VI-3 and later batches.
