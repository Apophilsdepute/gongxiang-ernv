# VI-2B report: discovery and companion profiles (AUTH-VI-2B)

Date: 2026-12-08 (Beijing time). Branch `claude/nice-wright-j9l9zl`. Remote checkpoint `24462bf`; local, not pushed: `66150f5` (T0), `6ea7684` (CI record) and the implementation commit that adds this report.
Scope: the T0 `docs/engineering/VI_2B_T0.md`, approved with D-VI-2B-1…5 (ACC-VI-2B-T0). Client only; presentation only.

## 1. What changed

| File | Change |
|---|---|
| `src/client/screens/Discover.tsx` | Category shortcut chips (orders: `category`; companions: `activity`) bound to the same filter state as the accepted selects; the filter disclosure as a pill with the number of active filters; a toolbar with the list/map pill; the role tabs as the VI-2A underline tabs; skeletons while a list or `/api/me` is genuinely pending; the empty state with a clear-filters action; the error line as a callout. Data flow, endpoints, query builders, `useLive`, the denied and locked logic unchanged. |
| `src/client/screens/discoverViews.tsx` | `ListingCard` (category icon and label, the proposed price with its "proposed · illustrative" note, duration/schedule and area/place rows), `ProfileCard` (alias avatar, alias, simulated-verification mark, reference rate with its note, headline, activity chips), `ProfileBody` (header with avatar, alias and eligibility; a slot directly below; chip groups; the rate box with the accepted text), `AliasAvatar`, `DiscoverSkeleton`, an icon in `DiscoverDenied`. `DisabledFutureAction` and `EligibilityBadge` unchanged. |
| `src/client/screens/Listing.tsx` | The detail: category header, the price box (figure plus the proposed/illustrative note), a fact list with icons (duration, schedule, area, place), the privacy line as a callout; skeleton while loading. `ApplyPanel` and `OwnNegotiationLink` unchanged. |
| `src/client/screens/Companion.tsx` | The favourite control moves into the profile directly below the header (D-VI-2B-4); skeleton while loading; the own profile shows the listing status as a badge and the visibility with an icon, the read-only note as a callout. `RequestPanel` unchanged. |
| `src/client/screens/Favorites.tsx` | `Toggle`: the heart button (§3); `FavoriteToggles` without the separate titled card (a visually hidden heading keeps the structure); the list items with alias avatars, a synchronous guard on 移除, the empty state with an outline heart. `useScopes`, the paths and the `write` calls unchanged. |
| `src/client/components/Icon.tsx` | New in-repository line icons: filter, list, map, clock, calendar, pin, check, and the category icons (tiles, leaf, phone, book, bag; chat reused). |
| `src/client/i18n.ts` | New `vi2b.*` keys only (chips, filter count, proposed price, reference rate, simulated verification, clear filters, favourite status lines). No existing string changed. |
| `src/client/styles.css` | One VI-2B block with its own reduced-motion rule. |
| `tests/e2e/vi2b-discovery.spec.ts` | New: 16 tests × zh/en × mobile/desktop = 64. |

Not touched: the server, store, domain, database, schema, fixture, migrations and the presentation dataset; `discover.ts`, `m10.ts`, `api.ts`, `live.ts`, `router.ts`, `negotiation*`, `DistrictMap.tsx`, `Review.tsx`; every accepted test; dependencies and CI. Of the T0 allowlist, `Review.tsx`, `DistrictMap.tsx` and a new `Avatar.tsx` were not needed (the map polish is a background in CSS; `AliasAvatar` lives in `discoverViews.tsx` and reuses the VI-2A `.m9-avatar` style).

## 2. Owner decisions applied

- **D-VI-2B-1:** 全部 plus every catalogue value (orders: chat, mahjong, park_walk, smartphone, reading, errand; companions: the five profile activities), including values with no current result. No counts, no ranking, no invented category. A chip calls the same setter as the select (`set('category')` / `set('activity')`), so there is one state, one request and every other filter is kept; 全部 clears only that field; 清除筛选 and the accepted clear button keep their meaning. The disclosure still starts closed.
- **D-VI-2B-2:** the first character of the already-public alias (`display_name` of the profile projection, `public_alias` of a favourite), `aria-hidden`; nothing from a private or verified identity.
- **D-VI-2B-3:** placeholders only while `useLive` has no answer yet; plain blocks shaped like cards (no text, price, link or button), a visually hidden `role="status"` with the existing loading text; no added delay; the gentle tint is removed under reduced motion. Loading, empty (`listing-empty`, `profile-empty`), unavailable (`listing-denied`, `profile-denied`, the locked state) and error (`discover-error`) stay distinct.
- **D-VI-2B-4:** the hearts sit in the profile card directly below the header (`ProfileBody` slot), one per scope; the scope label is shown when there is more than one scope.
- **D-VI-2B-5:** no sticky action bar; the request and apply buttons stay at the end of the page.

## 3. The favourite heart (VI-MICRO-1)

- `busy` is a ref checked and set synchronously, so a second click in the same task sends nothing; `pending` disables the button (`aria-busy`) and shows a spinner in place of the heart.
- Nothing is optimistic: `data-on`, `aria-pressed`, the fill and the text come from the authoritative favourites read. After a confirmed 200 add, a counter is set and the heart pops when the reread shows the favourite; a removal gets no pop.
- A localized `role="status"` line (`fav-status`) says 已收藏。/ 已取消收藏。 after a confirmed change; a refusal keeps the existing `fav-toggle-error` text and reloads the state.
- A completion after unmount (navigation, a persona switch, a reset or a session change remounts the screen) returns before any state change; a `stale` result from `write` shows nothing.
- Under reduced motion the pop does not animate; the fill and text carry the state.
- 移除 in the favourites list has the same synchronous guard.

## 4. Privacy and boundaries

- Only fields of the existing projections are shown; the accepted source checks in `tests/unit/m04-client.test.ts` (no description, recipient, requester, persona id, address or private name in these files) pass unchanged.
- The map is unchanged (district buckets only); no coordinates, addresses or extra inference.
- The own profile has no input and no enabled button (accepted test and a new one); no favourite control there.
- Guests and basic members get the locked state and no discovery request (accepted test and a new one).
- The proposed price is labelled 需求方报价 · 示例金额 / Requester’s proposed price · illustrative on cards and the detail; the accepted `profile-rate` text is unchanged.

## 5. Verification (local)

- Typecheck (`tsc --noEmit`) passes; production build passes; `npm audit` 0 vulnerabilities.
- **Vitest 2642/2642** (148 files, 113.50 s) on the final code. No new unit test; the new checks are browser tests.
- **Playwright 676/676** in one full run (17.1 min, one worker, local Chromium 1243 via `PW_CHROMIUM_PATH`): the 612 accepted tests plus the **64 new** (`vi2b-discovery.spec.ts`, 16 tests × zh/en × mobile/desktop). No accepted test edited; the accepted `m04`, `m05` and `m10` discovery, profile and favourite tests pass on the new layouts (including the `summary` click, the exact `profile-rate`, `listing-empty` and `own-profile-readonly` texts, the own-profile control counts and the private-text scans).
- **Focused runs before the full run:** the first focused run of the new spec had 11 failures in three tests, all test-side:
  - a request-URL check read the last recorded query before the new request had been sent (now `expect.poll`);
  - the reduced-motion check read a placeholder at the moment the root placeholder was replaced (now waits for the held list request);
  - the identity-change check expected a status line that is not mounted until the new persona's favourites load (now: no non-empty status line, no pop, no error).
  No application change was made for them; the next focused run passed 64/64.
- **Mutation check:** with the favourite's synchronous guard (`if (busy.current) return;`) removed, the duplicate-click test failed in all four project/language combinations (2 requests instead of 1); the guard was restored from a saved copy and the file checked.
- **New browser checks:** chip set and order; chip ↔ select one state (identical request strings, both directions); other filters kept; 全部 clears only that field; the clear button; the active-filter count; the closed disclosure; list = map after a chip; card content and the proposed-price note; the detail facts and privacy line; the empty state and its clear action; placeholders only while pending, with no link, price, button or text; error and unavailable states distinct; guest and basic member locked with no discovery request; activity chips; alias-initial avatars (`aria-hidden`); the verified mark; the heart directly below the header and the unchanged rate text; the heart (one request while pending, spinner, no pop before confirmation, the confirmed pop and status, a quiet removal, a refused request, an identity change while pending); reduced motion (pop and placeholders); the favourites list (avatars, one removal request, the empty state); keyboard focus ring; 48 px targets (chips, view pill, filter summary, empty clear, heart); no horizontal overflow; the own profile read-only.
- **Contrast** (WCAG 2.x, the tokens in use; no token changed): muted on mist 4.58; action on mist 5.05; ink on mist 14.09; white on action 5.31; action on paper 5.24; muted on paper 4.75; action on soft 4.57; danger on its background 6.74; chip borders 4.75 / 4.60. The decorative empty-state icon (brand on paper, 3.15) is a graphic, not text.

## 6. Screenshots

`docs/engineering/vi2b-screenshots/` (open `index.html`): real application, before (at `6ea7684`) and after, zh/en × 375/1280.

- Order side (小陈, companion): the throwaway e2e fixture server (`tests/e2e/server.ts`, its own port 8813), because the presentation dataset has no open order at its clock.
- Requester side (王阿姨): the accepted presentation dataset (`data-presentation/`, port 8812), read-only navigation. Its two files were checked against their SHA-256 values before and after and restored from the backup (logins write session rows).
- Shots: 01 order list (+ full page), 02 filters open, 02b a chip selected (after only), 03 empty result, 04 map with Xicheng selected, 05 listing detail (+ full page), 06 companion directory, 07 profile favourited (+ full page), 08 profile not favourited, 09 own profile, 10 favourites, 11 loading placeholders (after only; the screenshot tool holds the request, the application adds no delay).
- Contact sheets per language and width, before and after. Full-page captures show the docked bar part-way down the page; that is an artefact of full-page capture.
- The screenshot servers were stopped before the full suites and never run during them.

## 7. Preserved

- ACC-VI-2A and its records; VI-1; OD-VI-ASSETS closed; hosted CI `48057243226` as recorded; the twelve hosted Windows failures and the concurrency findings (FC-B2-1, N51, L-M8-16, L-B2-2, the M05 exception) unchanged; CR-012 open.
- No accepted test edited; no new dependency; no CI, timeout, worker or database-policy change.

## 8. For owner decision (ACC-VI-2B)

1. **Chip row overflow:** on 375 px the row scrolls horizontally (the cut-off chip at the edge is the scroll cue). Alternative: wrap onto two lines.
2. **Map labels:** the accepted schematic's Chaoyang and Dongcheng labels sit close to their box edges in English; `DistrictMap.tsx` was left unchanged (it was in the allowlist for classes only). Revisit in VI-5 or allow a label-size tweak.
3. **Profile eligibility badge:** the long accepted text (已完成模拟认证（身份 · 学生 · 安全培训）) stays as the badge under the alias; cards show the shorter 模拟认证 mark. Confirm or shorten in a later copy pass.
4. Real-device keyboard, safe-area and assistive-technology checks stay with VI-5.

### 8.1 Owner dispositions (VI-2B preliminary engineering review, 2026-12-08)

Implementation `c4e5e9e` (`c4e5e9e70cd024b0aa0a858f8addfb714a1fd683`) is preserved exactly. No additional implementation is authorized by these decisions.

1. **Chip row:** horizontal scrolling at 375 px approved, on condition of a visible continuation cue, every category reachable by touch and keyboard, and no page-level horizontal overflow. See §9.
2. **Map labels:** the English label refinement is deferred to VI-5.
3. **Badges:** the complete eligibility badge stays on profiles; the shorter verification mark stays on cards.
4. Preserved as recorded: Vitest 2642/2642; Playwright 676/676; the 64 new tests; the 4/4 mutation detections; the first focused run's 11 failures and their exact assertion corrections (§5); the twelve hosted Windows failures; every unresolved concurrency finding. No accepted test changed; no further regression run. OD-VI-ASSETS stays closed.

## 9. Chip-row condition check (2026-12-08)

A one-off script (not a test, not committed) against a throwaway fixture server (`tests/e2e/server.ts`, port 8813; stopped afterwards), 375 × 812, local Chromium 1243, 小陈 on 发现, zh and en.

| Condition | Result |
|---|---|
| Visible continuation cue | Met: the row overflows and a chip is cut at the right edge in both languages |
| Touch reach | Met: after scrolling the row, tapping the last chip (errand: 陪同买菜/跑腿 / Accompanied grocery errand) selects it |
| Keyboard reach | Met for reach: Tab moves through all seven chips; Enter on the last selects it |
| No page-level horizontal overflow | Met (zh and en, keyboard and touch) |

**Finding (open, not fixed):** the browser does not scroll a keyboard-focused chip into the row when that chip is already partly visible, so it can stay mostly outside the row with its focus ring clipped. Visible width of the focused chip:

- zh: park_walk (公园散步) 11 of 120 px; reading 91 of 120 px; the others fully visible.
- en: mahjong 157 of 240 px; smartphone 76 of 185 px; errand 75 of 278 px; the others fully visible.

The result is unchanged after a 600 ms wait after each Tab, so it is not a timing artefact. Focus is never wholly hidden in these measurements, but the focused chip can be mostly out of view, which weakens the keyboard condition. Observed in headless Chromium only; other browsers and real devices not checked (VI-5).

A bounded correction would be confined to `Discover.tsx` / `styles.css` (for example, scrolling the focused chip into the row on focus, or row scroll padding), with a new browser test. **Not implemented:** no implementation is authorized for these decisions. For owner decision at ACC-VI-2B.

## 10. Roadmap note

VI-4R (responsive desktop and tablet integration) is recorded as a planned batch after VI-4 and before VI-5 (`docs/master/08_ROADMAP_OPEN_ITEMS.md` §8.8). It is not authorized and needs its own T0.

## 11. AUTH-VI-2B-FIX-1: category-chip keyboard focus (2026-12-08)

Corrects the §9 finding. Committed separately and locally; `c4e5e9e` and `2120bef` preserved; not pushed.

**Change (allowlist: `Discover.tsx`, `styles.css`, one new test, these records):**

- `Discover.tsx`: `revealFocusedChip`, on each chip's focus (category and activity rows share `CategoryChips`):
  - acts only when the chip matches `:focus-visible`, so pointer and touch focus never move a chip under the finger;
  - computes the distance from the chip to the row's padded box and scrolls **only the row** (`row.scrollTo`), never the page and never vertically; a chip wider than the row is aligned to its start;
  - `behavior: 'auto'` under `prefers-reduced-motion: reduce`, otherwise `'smooth'`;
  - no state change: focus selects nothing and sends nothing; Enter and click still call the same setter.
- `styles.css`: `.chip-row .filter-chip:focus-visible { outline-offset: 1px; }`. The global 3 px ring with a 2 px offset reached 5 px past the chip and the row's 4 px padding clipped 1 px of it; with a 1 px offset the whole ring fits. No other visual change.

**Test:** `tests/e2e/vi2b-chip-focus.spec.ts`, 3 tests × zh/en × mobile (375 px) / desktop = 12:

1. Tab through all seven chips and Shift+Tab back: each focused chip and its whole ring inside the row, the ring drawn, `aria-pressed` unchanged, no discovery request, page `scrollX` 0 and `scrollY` unchanged, no page overflow; then Enter on the last chip selects it and sends the `category=errand` request.
2. Reduced motion: each focused chip is fully visible immediately after the key press (no waiting).
3. Touch (`hasTouch`): real touch-event swipes scroll the row to its end, a touch tap selects the last chip and sends its request, and the page does not move.

**Detection:**

| Code | Keyboard tests (8) | Touch tests (4) |
|---|---|---|
| `2120bef` (original) | 8 failed (first failure at chat: the 1 px ring clip) | 4 passed |
| Ring change only | mobile: 4 failed, at park_walk (zh) and mahjong (en), the §9 horizontal defect | 2 passed (mobile) |
| Correction | 8 passed | 4 passed |

**Verification (local):** typecheck, build and `npm audit` 0. Focused Playwright **306/306**: `vi2b-chip-focus` (12), `vi2b-discovery` (64), `vi1-foundation`, `m04`, `m05`, `demo` and `vi2a-community` (the discovery, focus-ring and shell suites). No full Vitest or Playwright run (not required for this bounded correction); full hosted verification remains part of the next authorized consolidated push. No accepted test edited; no server, store, schema, fixture, dependency or CI change.

Limits: checked in headless Chromium only; other browsers, real devices and assistive technology remain with VI-5.

## 12. Acceptance (2026-12-08)

- **ACC-VI-2B:** VI-2B accepted at `c4e5e9e` (`c4e5e9e70cd024b0aa0a858f8addfb714a1fd683`). The visual review is complete. Horizontal category scrolling, the full profile eligibility badge and the deferred district-map refinement are preserved.
- **ACC-VI-2B-FIX-1:** the keyboard correction accepted at `8080f94`, with the §11 evidence as recorded.
- Physical-device and cross-browser verification remain with VI-5. No further VI-2B implementation or local full-suite run is required.
- One consolidated push of the five local commits and this record is authorized; hosted CI runs once and is recorded as it is.
