# VI-2A report: navigation and community (AUTH-VI-2A)

**Status:** **accepted (ACC-VI-2A, 2026-12-08, Beijing time)** at `410f3e3`, with the bounded English-slogan correction recorded separately in §10. Originally presented for ACC-VI-2A as implemented and verified locally.
**Authorization:** ACC-VI-2A-T0 / AUTH-VI-2A (2026-12-08, Beijing time), on the T0 `docs/engineering/VI_2A_T0.md`.
**Base:** local `c9b83c1` (the twelfth-failure record, kept for the next consolidated authorized push), on the remote checkpoint `234e731`; VI-1 `afc1bcd`.

## 1. What changed

Only the T0 allowlist (§6) was touched. No server, store, domain, database, schema, migration, fixture or presentation-dataset change; no router destination, `TABS`, dependency or CI change; **no accepted test edited**.

| File | Change |
|---|---|
| `src/client/components/Icon.tsx` (new) | Ten generic inline SVG line icons drawn in the repository (home, compass, chat, person, plus, heart, comment, pen, close, chevron). Always `aria-hidden`; not brand artwork; nothing loaded externally. |
| `src/client/components/PublishSheet.tsx` (new) | The 发布 / Post sheet (§2). |
| `src/client/components/TabBar.tsx` | Icons above the four accepted tab labels; the central 发布 / Post **button** (not a route); D-VI-2A-1 label sizes; the sheet. `TABS`, hrefs, `aria-current` and the badge unchanged. |
| `src/client/components/NavBar.tsx` | An optional `brand` title: the heading keeps the page title as its accessible name (visually hidden) and shows 青助助 / Qingzhuzhu. |
| `src/client/App.tsx` | The docked footer (operator strip + tab bar); the brand title on `community`; the TabBar keyed on the identity generation, session and reset generation; the `route-in` class. |
| `src/client/screens/Community.tsx` | The hero with 两代一带 and the unchanged simulation label; 全部 / 关注 as underline tabs; compact member actions; editorial single-column cards. |
| `src/client/screens/PostDetail.tsx` | The like contract (§3); the comment-send spinner; the one-time publication notice; the editorial header. |
| `src/client/screens/Compose.tsx` | The publishing contract (§4) and the notice handoff. |
| `src/client/screens/Member.tsx` | The profile header card. |
| `src/client/i18n.ts` | New `vi2a.*` keys only; no existing string changed. |
| `src/client/styles.css` | The VI-2A block, including its reduced-motion rules. |
| `tests/e2e/vi2a-community.spec.ts` (new) | 16 tests × zh/en × mobile/desktop = 64. |

## 2. Navigation and the 发布 / Post sheet

- **Tabs (D-VI-2A-1, D-VI-2A-2):** 社区 / 发现 / 消息 / 我的 and their routes unchanged. Each has a 24 px line icon above its label. The labels are 16 px in Chinese and 13 px in English (the scoped exception), with the icon, `aria-current`, the active weight and colour, and the indicator as redundant cues. Every tab is at least 48 px.
- **发布 / Post:** a `<button>` between 发现 and 消息 (a 52 px deep-jade circle, a white plus and a label), with `aria-haspopup="dialog"` and `aria-expanded`. It is not a link, not a tab and not a route.
- **The sheet** (`role="dialog"`, `aria-modal`, labelled by its title):
  - It offers only links to the existing screens: 发布动态 → `#/compose` and 发布陪伴需求 → `#/orders/new`. Those screens and the server re-check everything, as before; the sheet grants nothing.
  - What it offers comes from authoritative information only: the session (guest or acting persona) and `GET /api/me` `capabilities.requester`. There is no client-side eligibility rule.
  - Unavailable options stay visible, `aria-disabled`, with a generic reason: 选择模拟身份后才能发布。/ Choose a persona before posting. (guest); 当前身份不能发布陪伴需求。/ This persona can't create companionship requests. (no requester capability). No verification, restriction or enforcement detail is disclosed. A failed or mismatched capabilities answer shows a neutral "unavailable" line.
  - **Identity:** the capabilities answer is applied only if the identity generation it was requested under is still current, the sheet is still open and the answer names the session's acting persona. The TabBar (and so the sheet) remounts on every identity, session or reset change; the sheet also closes on any route change.
  - **Focus:** focus moves to the close button; Tab and Shift+Tab stay inside; Escape, the close button and a backdrop click dismiss it and return focus to 发布; choosing an option navigates and closes it.
- **Operator strip:** the floating pill is now a full-width strip (at least 48 px, at most 64 px measured) docked directly above the tab bar, in normal flow after the content. The neutral mist background with deep-jade text replaces the jade fill, and a chevron is added. The link role, `href="#/ops"`, accessible name (`ops.floating`), `.floating-ops` class and operator-only, non-console visibility are unchanged. At the end of a page it covers nothing (bounding boxes tested). While scrolling, the dock stays at the bottom, as the accepted tab bar always did.
- **Brand title:** on 社区, the nav bar shows 青助助 / Qingzhuzhu; the `h1` accessible name stays 社区 / Community.
- **Transitions:** on a route change, `.content` children fade in over 140 ms (opacity only). The sheet slides up over 180 ms. All of it is removed under reduced motion.

## 3. Likes (VI-MICRO-1 heart pop)

- A synchronous in-flight guard (`useRef`) plus the visual disabled state and `aria-busy`: a second click before the next render sends nothing. **Mutation check:** with the guard removed, the new test receives 2 requests instead of 1 and fails.
- The pop plays only after the server confirmed a transition **into** the liked state (HTTP 200, `liked: true`, previously not liked). Unliking gets only the quiet status line, no pop.
- `aria-pressed`, the filled heart and the count always come from the authoritative post read (reloaded after every outcome). Nothing is optimistic.
- A visually hidden `role="status"` announces 已点赞。/ Liked. or 已取消点赞。/ Like removed.
- On failure: the existing localized `post-note`, the authoritative state reloaded, no pop and no announcement.
- A completion after unmounting (navigation away, or the identity-keyed remount on a persona switch, logout or reset) changes nothing; `mutate` also discards a stale identity itself.
- Reduced motion: no scale animation; the text 点赞 → 取消点赞 and the filled heart carry the state.

## 4. Publishing (VI-MICRO-1 loading and success)

- **Pending:** a spinner inside `compose-submit` (the label kept; `aria-busy`; disabled) and a visually hidden 正在发布… / Publishing… (正在保存… / Saving… for an edit). The spinner exists only while the real request is pending. A synchronous in-flight guard was added beside the existing `pending` state; with it removed, the new test receives 2 requests and fails. Nothing is retried.
- **Success is read from the returned post, not from the status code.** The notice is derived from the returned `own_status`:

  | Operation | `visible` | `held_review` | anything else |
  |---|---|---|---|
  | create | 已发布。/ Published. | 已提交，正在审核中。/ Submitted and held for review. | no notice; the post screen's own status line stays authoritative |
  | edit | 修改已保存。/ Changes saved. | 修改已提交，正在审核中。/ Changes submitted and held for review. | no notice |

- **Scope of the notice:** in memory only, for exactly one post id, one operation and one identity generation. Any identity change (persona switch, logout, session invalidation, reset) drops it; the first matching post screen consumes it; a reload shows nothing.
- **Navigation guard:** after the answer, the editor acts only if it is still mounted, the hash is unchanged and the identity generation is the same, so a stale completion never navigates the new persona and never leaves a notice.
- **Failure:** the existing `compose-note`, the button re-enabled, no notice, no navigation.
- The comment composer's existing pending guard gains the same in-button spinner.

## 5. Community screens

- **Hero:** 两代一带, the official slogan (20/700, deep jade; marked `lang="zh-CN"`), shown in both languages. In English it is followed by the owner-approved English rendering, "Two generations, one bond." (16/600, deep jade). This replaced an earlier pinyin line after the preliminary review (§10). Then the welcome line, and the unchanged `community-label` simulation pill.
- **Filters:** 全部 / 关注 as underline tabs (the same buttons, test ids and `aria-pressed`); 关注 is members only, as before. The member actions 我的动态 and 发布动态 (`compose-link`, a pen icon) sit in the same row, at least 48 px. Guests keep the guest hint and have no `compose-link`.
- **Cards:** one chronological column (no ranking is implied or added). Header: an initial avatar (a decorative letter, no image), the name, the level badge and the time. Then the authorized media, then the excerpt (clamped to four lines; the full text is on the detail page), then the like and comment counts with icons.
  - **Media keep their own aspect ratio and are never cropped** (`height: auto`, `object-fit: contain`; tested: rendered ratio = natural ratio). Several media share a two-column grid, each still uncropped. Every image keeps the same authorized same-origin media route and caption; no new image source.
  - **Text-only posts get no placeholder image** (tested).
- **Post detail:** the same header; the action row at 48 px (点赞 / 取消点赞, 举报, 编辑, 删除); the comments and composer unchanged in behaviour.
- **Member profile:** a centred header card (initial avatar, name, follower and following counts, follow and 发起私信请求 at 48 px).

## 6. Verification (local)

All in this container (Linux, 4 CPUs; local Chromium 1243 via `PW_CHROMIUM_PATH`). Hosted CI has not run (no push).

| Check | Result |
|---|---|
| Typecheck | pass |
| Production build | pass |
| `npm audit` | 0 vulnerabilities |
| Vitest (full) | **2642/2642** on the final code. No accepted test edited; VI-2A adds no unit test (its behaviour is browser behaviour). |
| Playwright (full) | **604/604** in one clean run, 16.6 min: **540 accepted + 64 new** (`vi2a-community.spec.ts`, 16 tests × zh/en × mobile/desktop). No accepted test edited. |
| Mutation checks | Removing the like guard or the publish guard makes the "one request while pending" tests fail (2 requests received instead of 1) on both; restored afterwards. |

**Vitest timing record (kept, not hidden):** during development, two full Vitest runs on an intermediate VI-2A tree each failed one accepted test, `tests/integration/m08-social-privacy.test.ts:31` ("every thread route answers the identical 404…"), by **timeout**: 5535 ms against the unchanged 5000 ms default; 2641/2642. Findings:
- the test imports nothing under `src/client`, and VI-2A changes no server, store or domain code;
- run alone it takes 3669 ms with VI-2A and 3637 ms with VI-2A stashed;
- a full run on the baseline `c9b83c1` in the same container passed 2642/2642, and the next two full runs with VI-2A (including the final code) passed 2642/2642.

**The cause is not established.** No dependence on VI-2A was found. Load in this 4-CPU container is a possible factor, not a proven explanation. No timeout, worker or test change was made. It is distinct from the hosted Windows findings.

**What the 64 new tests cover (each in zh/en at 375 and 1280):**
- the tab bar: four tab links plus a 发布 `<button>` with `aria-haspopup` and `aria-expanded`, the 16 px / 13 px labels, decorative icons, 48 px targets, no overflow;
- the sheet:
  - guest (both options unavailable with the generic reason; focus starts inside; Escape closes and returns focus);
  - requester 王阿姨 (both links; Tab stays inside; the request link opens `#/orders/new` and closes the sheet);
  - non-requester 小林 (post link only; the generic reason; the post link opens compose);
  - a capabilities answer held until after a persona switch in another tab: the sheet closes, the answer is never applied, and reopening shows the new persona's options;
- likes:
  - a double click sends one request, disabled and `aria-busy` while pending, no pop before the confirmation;
  - the confirmed pop, the status text and the count of 2;
  - unlike with no pop and the count back to 1;
  - a refused request shows the existing note, no pop and `aria-pressed` false;
  - an answer arriving after a persona switch shows nothing;
- reduced motion: no pop animation, no sheet entrance;
- publishing:
  - a double click sends one request; the in-button spinner and the localized pending status;
  - the 已发布 / Published notice once, with `role="status"`, and gone after a reload;
  - held for review gives 已提交，正在审核中 (never "published");
  - an edit gives 修改已保存;
  - a failure shows the existing error with no notice and no navigation;
  - a completion after a persona switch neither navigates nor shows a notice;
- the community screen: the brand title with the 社区 / Community heading name; the hero with 两代一带 and the unchanged label; rendered media ratio equal to the natural ratio and no `cover`; a text-only post has no image or media element;
- the operator strip: the same link and name; at the scroll end it sits above the tab bar and below the last content (bounding boxes); 48–64 px high; operator-only; absent on console routes with no tab bar.

The accepted suites that pin the shell and community (`client-shell`, `i18n`, `vi1-foundation`, `demo`, `m09`, `m09-mod-race`, `m10` and the others) pass unchanged: the tab names, `ops.floating`, `community-label`, `guest-hint`, `compose-link` absence for guests, `aria-pressed`, the held-post status, and VI-1 contrast, focus, reduced motion and 48 px.

**Contrast of the new text pairs (WCAG 2.x, computed from the tokens):**

| Pair | Ratio |
|---|---|
| hero slogan and English rendering: deep jade on mist | 5.05 |
| hero welcome: ink on mist | 14.09 |
| operator strip: deep jade on mist | 5.05 |
| inactive tab label: muted on paper | 4.75 |
| active tab label, 发布 label: deep jade on paper | 5.24 |
| 发布 plus: white on deep jade | 5.31 |
| inactive feed tab: muted on canvas | 4.60 |
| active feed tab: deep jade on canvas | 5.07 |
| sheet hint: muted on paper | 4.75 |
| sheet reason (unavailable): ink on canvas | 14.15 |
| avatar initial: deep jade on soft jade | 4.57 |
| card time: muted on paper | 4.75 |

Vibrant jade is used only for the decorative underline and indicator marks; peach is not used.

## 7. Screenshots

`docs/engineering/vi2a-screenshots/` (open `index.html`):
- `after/` (44) and `before/` (32): the real app serving the accepted **RW-B3 presentation dataset**, built with its unchanged builder into the git-ignored `data-presentation/` and served on ports 8812 (after) and 8813 (before, a throwaway worktree of `c9b83c1`). The ports are away from 8788, 8790 and 8803. The dataset was used read-only: nothing was sent, posted or liked, and no imagery was added.
- States, zh/en × 375/1280: 01 guest feed; 02 member feed (小林); 03 a text-only post; 04 post detail with a photo; 05 the comment composer; 06 compose; 07 a member profile (小陈); 08–10 the sheet for a guest, a requester (王阿姨) and a non-requester (小林); 11 the operator strip at the end of the feed. The sheet states have no "before".
- `contact/`: VI-2A before and after for each language and device, plus **the VI-1 Chinese mobile and English desktop contact sheets** requested for this review package.

## 8. Preserved

- VI-1 `afc1bcd`; the remote checkpoint `234e731`; the local record `c9b83c1` (kept for the next consolidated authorized push).
- **All twelve hosted Windows failures** and the concurrency inventory, as recorded. On the twelfth: the instrumented message is diagnostic evidence, not a complete root-cause determination, and it is not inferred that the eighth failure had the same cause. No rerun; no timeout, worker or database-policy change.
- OD-VI-ASSETS stays closed. VI-2A adds no artist asset: no mascot, lockup or PSD; the icons are generic UI symbols.
- FC-B2-1, N51, L-M8-16, L-B2-2, the M05 exception and CR-012 stay open. No local pass is presented as resolving any of them; hosted CI for this commit has not run (no push).

## 9. For owner decision (ACC-VI-2A)

1. **ACC-VI-2A**: accept the implementation at the commit named in the status records.
2. **The English hero slogan:** decided at the preliminary review: "Two generations, one bond." replaces the pinyin (§10).
3. **The sheet's backdrop and the banner:** the sheet dims the page below the demo banner, while the banner itself stays undimmed and readable (the sheet sits in the docked footer's layer). Proposed: keep it, since the disclaimer stays visible. A click on the banner while the sheet is open does not close the sheet; Escape and the close button do.
4. **The docked footer while scrolling:** at the end of a page the strip covers nothing (tested). While scrolling, the dock (strip + tab bar, about 113 px for an operator) stays at the bottom over the scrolling content, as the accepted tab bar always did. Proposed: keep it.
5. **Initial avatars:** a decorative first character on soft jade in place of a photo (no image, no new data). Proposed: keep it until the mascot or avatar work in a later batch.
6. **Departures from the T0's proposed values, by owner instruction:** media are not cropped to 16:10 (the T0 suggested 16:10; AUTH-VI-2A requires no cropping of meaningful content), so they keep their natural ratio. The liked heart uses deep jade, as the T0 proposed.

## 10. After the preliminary review: the English-slogan correction and footer checks

**Owner decisions (preliminary engineering review, then ACC-VI-2A, 2026-12-08):**
- English slogan "Two generations, one bond." (with 两代一带 kept as the official Chinese slogan);
- the demo banner stays visible above the sheet backdrop;
- the docked footer is accepted subject to access checks;
- temporary initial-character avatars;
- natural media aspect ratios, with media authorization, withdrawal and visibility semantics unchanged.
- OD-VI-ASSETS remains closed.

**The correction** (a bounded copy change; no other redesign). Commit: `c634e1e` (`c634e1e08d5b0cfa6c9a990bc99beb178cb56a9d`).
- `src/client/i18n.ts`: the English value of the VI-2A key `vi2a.hero.slogan` is now "Two generations, one bond." instead of the pinyin; the Chinese value 两代一带 is unchanged.
- `src/client/screens/Community.tsx`: the English line gains `data-testid="hero-slogan-en"`. `src/client/styles.css`: that line is upright 600 instead of italic.
- `tests/e2e/vi2a-community.spec.ts` (new VI-2A tests only; no accepted test edited):
  - the hero test now checks the English line, and its absence in Chinese;
  - two new tests (× zh/en × mobile/desktop = 8):
    - **no operator strip for an ordinary persona.** In this prototype a persona can act only through an operator session (`/api/ops/switch` requires operator rights), so the only real non-operator session is a guest, already covered. The test answers the session read as a persona without operator rights and checks every tab, a post and compose: no strip. The visibility condition (`session.operator`, non-console routes) is unchanged from before VI-2A.
    - **reachability with a viewport-shrinking on-screen keyboard** (the worst case; 375 × 460, as an operator, so the strip is docked):
      - the focused compose and comment text areas keep at least 48 px visible between the banner and the dock;
      - the compose text area, media choices and submit, and the comment text area, send, like and report controls can each be scrolled clear of the dock (hit-tested);
      - at the end of the page the last content sits above the dock.
- Screenshots: the English `after` images and contact sheets retaken (the Chinese images are byte-identical).

**Focused verification of the correction** (no full regression rerun, as instructed):
- typecheck and build pass;
- Vitest `i18n` and `client-shell`: 21/21;
- Playwright `vi2a-community`, `m09` and `vi1-foundation`: **140/140**, which includes the 72 VI-2A tests (the original 64 plus the 8 new).
- **The original implementation evidence stands unchanged and separate:** Vitest 2642/2642 and Playwright 604/604 at `410f3e3`.

**Not established here, carried into VI-5:**
- real-device on-screen keyboard behaviour (default Chrome Android and iOS Safari overlay the keyboard without shrinking the layout viewport, which this container cannot reproduce);
- safe-area insets on notched devices;
- assistive-technology checks on devices.
