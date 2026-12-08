# VI-2B T0: discovery and companion profiles (AUTH-VI-2B-T0)

**Status:** T0 proposal only, 2026-12-08 (Beijing time). **No VI-2B implementation is authorized.** Stopped for AUTH-VI-2B.

- **Baseline:** VI-2A accepted (ACC-VI-2A, `410f3e3`), with the slogan correction `c634e1e`; record `24462bf`. VI-1 (`afc1bcd`) and VI-MICRO-1 (`dca327d`) accepted.
- **Scope:** discovery and companion browsing only. Orders and bookings, messages, 我的, rewards and moderation are not started.
- **Hard limits (owner, AUTH-VI-2B-T0 §D and §F):**
  - no new search, ranking, recommendation, filtering or matching;
  - a visual category shortcut must set an existing supported filter value, and nothing else;
  - approximate location, privacy, profile visibility, student verification and authorization are unchanged;
  - no backend, database, schema, fixture, presentation-dataset, business-rule, privacy, consent or authorization change;
  - no accepted-test edit without explicit approval; no new dependency or CI change.
- **Deferred:** photography and prepared media, including real profile photos (VI-4); the mascot (VI-3); real-device keyboard, safe-area and assistive-technology checks (VI-5).

## 1. Screen and route inventory

| Route | Screen | What it does today | Accepted locators that pin it |
|---|---|---|---|
| `#/discover` | `Discover.tsx` → `Discover` | Role-aware content from `GET /api/me` `discovery {orders, companions}`. Companion → order list; requester → companion directory; both → a 订单 / 陪伴者 segmented control; neither → a locked card. No discovery request at all for the locked state | `discover-segments`, `discover-locked` (text), the zero-request check (m04.spec) |
| (same) | `OrderDiscovery` + `OrderResults` | Sim line; a collapsed `<details>` with five filters (category, area, place, from, to) and 清除; a 列表 / 地图 segmented control; the result count and cards; the map with one bubble per district and the selection list | `order-filters` **`summary` click** (the details must start closed), `filter-category`/`-area`/`-place`/`-from`/`-to` (`selectOption`, `fill`), `filter-clear`, `range-invalid` (text), `[data-view=list\|map]`, `listing-list[data-total]`, `listing-card[data-ref]` scoped under the list, `listing-empty` (text), `district-map [data-area][data-count]` (click), `map-selection[data-area]`, `getByText(disc.sim)`, `getByText(map.title)`, the private-text scan of `main` |
| (same) | `CompanionDirectory` + `ProfileResults` | Sim line; a collapsed `<details>` with activity and area; the count and cards | `companion-filters` `summary` click, `filter-activity`, `filter-companion-area`, `profile-list[data-total]`, `list.getByText('晨光同学')` (strict: the alias text once per card), `[data-profile]` click |
| `#/listing/<ref>` | `Listing.tsx` | Label/value rows (category, duration, schedule, area, place, price), the privacy line, the apply panel (C04 form), back | `listing-detail[data-ref]`, `listing-privacy` (exact text), `listing-apply` (exact text; enabled), `c04-form`, `listing-denied`, `listing-own-negotiation` |
| `#/companion/<id>` | `Companion.tsx` → `CompanionProfile` | Profile body, the favourite toggles, public reviews, the request panel (C05 form), back | `profile-detail[data-profile]`, `profile-alias` (**once inside the detail**), `profile-rate` (**exact text**), `[data-eligibility]`, `profile-request` (enabled), `c05-form`, `profile-denied` |
| `#/companion-profile` | `OwnCompanionProfile` | The owner's read-only view: body, listing status, visibility, read-only note | `own-profile`, `[data-listing]` (text), `own-profile-visibility[data-visible]`, `own-profile-readonly` (text), **no `input`/`textarea`/`select` and no enabled `button` inside `main`** |
| `#/favorites` | `Favorites.tsx` | One list per scope (self, plus each live-authorized managed recipient); remove | `fav-list[data-scope]`, `fav-item[data-profile]`, `fav-open`, `fav-remove`, `fav-empty` |
| (on the profile) | `FavoriteToggles` / `Toggle` | One toggle row per scope; ♥ 已收藏 / ♡ 收藏 text buttons | `fav-toggle-row[data-scope]`, `fav-toggle[data-on][aria-pressed]` |
| (component) | `DistrictMap.tsx` | Static inline SVG schematic, fixed boxes, count bubbles; no tiles, geocoding or network | `district-map`, bubble `data-area`/`data-count` |

Also pinned by source checks (`tests/unit/m04-client.test.ts`):
- `Discover.tsx`, `Listing.tsx`, `Companion.tsx` and `discoverViews.tsx` must never reference `.description`, `.recipient`, `.requester`, `.persona_id`, `.address` or `.display_name_private`;
- `discoverViews.tsx` must keep `DisabledFutureAction` with no handler or link.

**Observed problems (VI-1 screenshots):**
- Cards are stacked label lines of equal weight; the price, which matters most to a requester or companion, is the last small line.
- Filters hide behind an unstyled disclosure, and nothing shows that a filter is active.
- The list/map control and the role control look the same as each other.
- The profile is a list of label/value rows with no header; the favourite control is a text button with ♥/♡ characters.
- Loading is a plain "正在加载…" line; the layout jumps when data arrives.

## 2. Proposed layouts

All on the VI-1 tokens (jade action `#1F7A4E`, soft `#DDF3E7`, paper cards, 16 px card radius, 18 px body, 48 px targets) and the VI-2A icon set.

**Discover root (375 px), top to bottom:**
1. The role control (only when both are available): unchanged buttons, restyled as the VI-2A underline tabs (订单 / 陪伴者), so it reads as a section switch, unlike the list/map control.
2. The sim line (`disc.sim` / `comp.sim`), as a small outlined pill, text unchanged.
3. **Category shortcut chips** (§3.1): one horizontally scrollable row, 全部 plus each supported value.
4. A toolbar row:
   - the existing `<details>` disclosure restyled as a 筛选 button with a filter icon and an active-filter count (for example 筛选 · 2), **closed by default** as today; when open, the existing selects and date fields in a paper panel below;
   - on the order side, the existing 列表 / 地图 control as a compact two-segment pill (icons plus text).
5. The count heading (`disc.count` / `comp.count`), unchanged text.
6. Cards (§2.1), 12 px gap.
7. On the order side, the 我的陪伴者资料（只读） link (`own-profile-link`) as a secondary button at the end, unchanged.

**2.1 Order card (`listing-card`, still one `<a>` with `data-ref`):**

```
┌──────────────────────────────────────────┐
│ [icon] 聊天陪伴                 ¥ 120    │  category 18/600; price 20/700 deep jade, right-aligned
│ ⏱ 90 分钟 · 12月21日 上午                 │  duration · schedule, 16 px ink
│ ⌖ 西城区 · 公共场所                       │  approximate area · place type, 16 px muted
│                                  查看 ›  │
└──────────────────────────────────────────┘
```

- The same fields as today, from the same projection, only reordered and weighted. "未定价" when there is no price, as today.
- The area stays the district label (approximate location); no new field.

**2.2 Companion card (`profile-card`, still one `<a>` with `data-profile`):**

```
┌──────────────────────────────────────────┐
│ (晨)  晨光同学  ✓ 模拟认证      ¥ 45/小时 │  avatar 44 px; alias 18/600; badge; rate 18/700 jade
│       一句话简介…                          │  headline, 16 px, 2-line clamp
│       [聊天] [麻将/棋牌] [公园散步]          │  activity chips (soft background, 16 px)
│                                  查看 ›  │
└──────────────────────────────────────────┘
```

- The avatar is the first character of the **public alias** (the VI-2A initial avatar), never the private name. Decision D-VI-2B-2.
- The eligibility badge is shown only if the card's projection already carries it (it does: `eligibility`).

**2.3 Listing detail (`listing-detail`):**
- A header block: the category with its icon (22/700), the price as the largest figure (24/700 deep jade), then duration and schedule.
- A facts list with icons: area (approximate), place type. The existing rows keep their text.
- The privacy line (`listing-privacy`) as a soft info callout, exact text unchanged; the structured-only note below it.
- The primary action `listing-apply` full width; back as a secondary link button.

**2.4 Companion profile (`profile-detail`):**
- A header card: a 64 px initial avatar, the alias (`profile-alias`, 22/700, still once), the eligibility badge, the headline.
- Three chip groups with labels: activities, service areas (district names only), availability slots.
- The rate (`profile-rate`, exact text unchanged) as a highlighted line, then the illustrative-price note.
- **Favourite**: the toggle rows become a heart button with a text label (§4), placed directly under the header card, not in a separate titled card.
- Public reviews unchanged in content, restyled as cards.
- The primary action `profile-request` full width at the end of the page (not sticky: a sticky bar would compete with the docked tab bar and the operator strip; VI-5 reconsiders it on real devices). Back as a secondary link button.

**2.5 Own profile (`own-profile`):** the same header and chips, the listing status as a badge, the visibility line and the read-only note as a soft callout. **No button and no form control is added** (the accepted test counts them).

**2.6 Favourites (`#/favorites`):** each scope as a card; each item an avatar + alias row linking to the profile, with 移除 as a compact secondary button; the empty state with a heart outline icon and the existing 去发现 link.

**2.7 Map (`DistrictMap`):** styling only: district fills in mist/soft, strokes in the divider colour, bubbles in jade with white counts, the selected district in deep jade with a focus ring; the legend and hint as today. Same shapes, anchors, counts and handlers.

**2.8 Loading, empty, error, locked:**
- Loading: two or three skeleton cards with the card's shape, with the existing `disc.loading` text kept as a visually hidden `role="status"` line. No shimmer under reduced motion. Decision D-VI-2B-3.
- Empty: the existing text with a small line icon; for the order list, a "清除筛选" secondary button **only when a filter is active**, calling the existing clear (the same as `filter-clear`).
- Error, offline and locked: the existing texts and test ids, restyled as callouts.

## 3. Functional mapping

### 3.1 Category shortcuts

| Side | Chips | Sets | Values |
|---|---|---|---|
| Orders | 全部 + 6 | `filter.category` (the same state as `filter-category`) | `ORDER_CATEGORIES` = chat, mahjong, park_walk, smartphone, reading, errand |
| Companions | 全部 + 5 | `filter.activity` (the same state as `filter-activity`) | `PROFILE_ACTIVITIES` = chat, mahjong, park_walk, smartphone, reading |

- A chip is a `button` with `aria-pressed`; 全部 sets the empty value. Choosing a chip and choosing the same value in the select are the same state change, so the request (`orderQuery` / `companionQuery`) is byte-identical either way.
- Labels come from the existing `category.*` codes. No count is shown on a chip (counting per category would need a new query).
- Every supported value gets a chip, including `errand` (which may give an empty result): showing only populated ones would be inferred client-side ranking. Decision D-VI-2B-1.

### 3.2 Everything else

| Element | Existing behaviour it maps to |
|---|---|
| 筛选 button + count | the existing `<details>`; the count is the number of non-empty fields in the current filter state, computed from state the client already holds |
| Active-filter state | nothing new is sent; the request path is unchanged |
| 列表 / 地图 | the existing `view` state over **one** response (list = map) |
| Map bubble | the existing `setDistrict`; the selection list is the existing `cardsOfBucket` |
| Cards | the existing `ListingView` / `ProfileView` fields only |
| Favourite heart | the existing `PUT`/`DELETE /api/favorites/:profileId[?recipient=]` via `write`; the state shown is the server's after `live.reload()` |
| Request / apply | unchanged panels and flows (`useCreateFlow`, B3-IC1) |
| Role control | the existing `mode` state over the server's `discovery` flags |

## 4. Micro-interaction placement (VI-MICRO-1)

| Pattern | Where | Contract |
|---|---|---|
| Heart feedback | `fav-toggle` on the profile | A line heart icon plus the existing text (收藏 / 已收藏). A **synchronous in-flight guard** (a ref, so a double click sends one request) in addition to the existing `pending` state; the button is disabled while pending and keeps its width. The fill and a short pop play **only after** the server's confirmed state arrives (`data-on` turns true after the reload), never optimistically. Unsaving gets no pop, only the outline. A localized `role="status"` line announces 已收藏 / 已取消收藏. A completion after unmounting, navigation or an identity change is discarded (`write` already returns `stale`). Reduced motion: no scale, the fill and text carry the state |
| Loading | list, profile and listing first loads; the favourite button while pending; 移除 while pending | Skeleton cards (§2.8); a spinner inside the pending button with the label kept |
| Disabled-action explanations | the locked state; the request and apply panels when the server refuses; 移除 / heart while pending | Existing generic texts only; no new reason that would reveal hidden state |
| Chips | category shortcuts | Selected state in jade with `aria-pressed`; no animation beyond the 180 ms colour transition |
| Not used | slide to confirm, shake, haptics, mascot, sticky action bars | |

## 5. Exact file allowlist (for AUTH-VI-2B)

- `src/client/screens/Discover.tsx`: markup and classes; the chip rows; the filter count; skeletons. Data flow, endpoints, query builders, the `useLive` handling and the denied/locked logic unchanged.
- `src/client/screens/discoverViews.tsx`: `ListingCard`, `ProfileCard`, `ProfileBody`, `EligibilityBadge`, `DiscoverDenied` markup and classes. `DisabledFutureAction` byte-for-byte unchanged.
- `src/client/screens/Listing.tsx`: detail markup and classes; `ApplyPanel` and `OwnNegotiationLink` logic unchanged.
- `src/client/screens/Companion.tsx`: profile and own-profile markup and classes; `RequestPanel` logic unchanged.
- `src/client/screens/Favorites.tsx`: `Toggle` (heart, ref guard, confirmed feedback, status line) and the list markup; `useScopes`, paths and `write` calls unchanged.
- `src/client/screens/Review.tsx`: classes only on `PublicReviews` (no logic), if CSS cannot reach it.
- `src/client/components/DistrictMap.tsx`: classes and fill attributes only; shapes, anchors, counts and handlers unchanged.
- `src/client/components/Icon.tsx`: new icons (filter, list, map, clock, pin, check, plus the category icons chat, mahjong, walk, phone, book, bag).
- New `src/client/components/Avatar.tsx` only if the VI-2A initial avatar is better shared than duplicated.
- `src/client/styles.css`: a VI-2B block, with its own reduced-motion rules.
- `src/client/i18n.ts`: new `vi2b.*` keys only (filter count, chip "all", favourite status lines, empty-state clear). No existing string changes.
- New tests: `tests/e2e/vi2b-discovery.spec.ts` (zh/en × mobile/desktop).
- Docs: this T0, `VI_2B_REPORT.md`, `docs/engineering/vi2b-screenshots/` and the status files.
- **Excluded:** the server, store, domain, database, schema, fixture, migrations and the presentation dataset; `discover.ts` (query builders and catalogues), `m10.ts`, `api.ts`, `live.ts`, `router.ts`, `negotiation*`; every accepted test; dependencies and CI; other screen families.

## 6. Verification criteria

- Typecheck, build and audit 0.
- Vitest 2642 plus any new tests, and Playwright 604 plus the new tests, with **no accepted-test edit**. If an accepted locator breaks (for example the `summary` click, the exact `profile-rate` text, the own-profile button count), stop and report.
- **New e2e checks (zh/en × 375/1280):**
  - each chip sends exactly the request the matching select sends (compared request URLs), and the chip and the select show the same state both ways; 全部 clears only that field;
  - the filter count matches the fields set; the disclosure still starts closed;
  - list and map show the same refs after chip use;
  - the heart: a double click sends one request; no fill or pop before the confirmed state; no pop on a refused write (route-intercepted 4xx); an identity change while pending leaves no stale state; reduced motion means no animation; the status line is announced;
  - the private-text scan of `main` on every new layout; the avatar uses the alias's first character only;
  - the own profile still has no form control and no enabled button;
  - no horizontal overflow (including the font-stress test), targets of at least 48 px, a visible focus ring, contrast measured as in VI-1, the docked bar never covers the last card or the primary action.
- **Screenshots of the real app** (presentation dataset, read-only): the order list, filters open, the map with a selection, the companion directory, a listing detail, a companion profile (favourite off and on), the own profile, favourites, loading and empty states; zh/en × 375/1280, before and after, with contact sheets.
- Hosted CI only through a separately authorized push; earlier Windows failures and concurrency findings stay as recorded.

## 7. Genuine owner decisions

1. **D-VI-2B-1, chips for every supported value.** Show 全部 plus every catalogue value, including those with no current results (`errand`), with no counts. The alternative (only populated values, or counts) needs a per-category query or client-side inference: not proposed.
2. **D-VI-2B-2, initial avatars for companion aliases.** Extend the approved VI-2A initial avatar to companion cards and profiles, from the **public alias** only. Real profile photos stay in VI-4.
3. **D-VI-2B-3, skeleton loading.** Skeleton cards with a hidden status line, instead of the plain loading line.
4. **D-VI-2B-4, favourite control on the profile.** A heart button with text per scope, directly under the header, replacing the separate titled favourites card. The scopes, their labels and the test ids stay.
5. **D-VI-2B-5, no sticky action bar.** The request and apply buttons stay at the end of the page in VI-2B; a sticky bar is reconsidered with real devices in VI-5.
