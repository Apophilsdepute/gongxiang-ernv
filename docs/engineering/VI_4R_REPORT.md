# VI-4R — Responsive desktop and tablet integration (report)

AUTH-VI-4R (2026-12-09, Beijing time). Implemented directly, without a separate T0. Committed locally and **not pushed**; stopped for ACC-VI-4R.

## 1. What changed

- **Breakpoints:**
  - **below 768 px (mobile):** unchanged. The bottom tab bar, the bottom publishing sheet and every mobile pattern are kept.
  - **768–1023 px (tablet):** the 430 px phone frame is gone. The content is centred at up to 760 px; the bottom tab bar stays; the publishing sheet and dialogs are centred at up to 480 px.
  - **from 1024 px (desktop):** a sidebar on the left. It holds the wordmark and slogan, the operator strip (operators only, docked directly above the tabs as on mobile), the four accepted tabs and the 发布 / Post action. The demo banner stays across the top.
  - **from 1440 px:** wider content (1320 px), a three-column feed and a wider sidebar.
- **The sidebar is the same DOM element as the mobile tab bar, restyled by CSS.** Tabs, routes, the publishing sheet, `aria-current`, the badges and the accepted D-VI-2A-1 label sizes (16 px Chinese, 13 px English) are unchanged.
- **Screens:**
  - Community: a two-column feed (three from 1440 px).
  - Discovery: listing, companion and favourite cards in two columns; the map beside its selected district; the category chips wrap so every category is visible.
  - **Messaging:** from 1024 px the inbox stays beside the open conversation (a split pane), with a hint until one is chosen. It is the existing Messages screen rendered twice, with no new logic. Below 1024 px there is one screen at a time, as before.
  - 我的: a two-column dashboard with the header, rewards and alerts across both columns.
  - Rewards and wardrobe: tiles in an auto-fill grid.
  - Forms (compose, post edit, order new and edit, review, appeal): at most 720 px wide. Detail pages: at most 880 px.
  - The operator console keeps the full width.
- **Files:**
  - `src/client/layout.ts` (new: the `useWide()` media-query hook);
  - `src/client/App.tsx` (the `data-route` attribute, the split pane, the sidebar wordmark);
  - `src/client/i18n.ts` (2 keys);
  - `src/client/styles.css` (the VI-4R block; `.m9-pick` wraps, which fixes a 3 px overflow on the 320 px English compose screen);
  - the new `tests/e2e/vi4r-responsive.spec.ts`.
- **Unchanged:** one set of business logic; the server, store, domain, schema, fixture and media routes; authorization, consent, transactions, identity protection and media access.

## 2. Tests

- **New:** `vi4r-responsive.spec.ts`, with 7 tests × zh/en, run in the desktop project. They set their own widths: 320, 375, 768, 1024, 1280, 1440 and 1920 px. They cover:
  - the banner, navigation and 48 px targets, with no horizontal overflow, on six routes at every width;
  - sidebar keyboard use: the focus ring, Enter, `aria-current`, and every tab reached with Tab;
  - the publishing dialog versus the bottom sheet, with Escape and focus return;
  - feed columns 1/1/2/3; discovery cards, chips and map;
  - the messaging split pane, including exactly one send request;
  - the 我的 columns, the compose width, and a draft that survives a resize.
- **D-VI-4R-1, bounded adaptations of two accepted specs (for owner ratification).** They follow from removing the phone frame on desktop:
  - `vi2a-community.spec.ts` (operator strip): from 1024 px, "never over content" is checked horizontally, with the strip beside the content. The height check, the above-the-tab-bar check and the overflow check are unchanged. The original vertical check still applies below 1024 px.
  - `vi2b-chip-focus.spec.ts`: from 1024 px every chip fits, so the scrolling-row keyboard and touch tests run at 375 px in both projects. The new spec checks that every chip is visible at desktop width.
  - No assertion was removed or weakened at the mobile width.
- **Desktop regressions found and corrected in the application:**
  - the English sidebar label had been raised to 16 px; D-VI-2A-1 is restored;
  - the operator strip had been placed below the tabs; it is now above them, compact.

## 3. Verification (local)

- Typecheck, build and audit 0. Vitest **2664/2664** (152 files, 128.6 s).
- **Playwright 948 passed, 0 failed, 14 skipped** (962 total, 23.1 min, in one consolidated run). The 14 skipped tests are the desktop-only VI-4R spec in the mobile project.
- During implementation: the accepted desktop project first ran 462 passed and 5 failed (items above, corrected). The first focused rerun found 4 more failures: the en strip height, the new spec's keyboard walk (the strip is now first in the sidebar) and the en chips at 1280 px. These were corrected, and the second focused rerun passed 162 with 0 failures.
- Screenshots: no horizontal overflow at any captured width.

## 4. Screenshots

`docs/engineering/vi4r-screenshots/` (presentation dataset, read-only):
- `{zh,en}-{0375,0768,1280}-*.png`: community, discovery, map, messages, booking chat, 我的, rewards, wardrobe, compose and profile;
- `{zh,en}-{0320,1920}-*.png`: community, discovery, messages, chat and 我的;
- contact sheets `contact-{zh,en}-mobile-tablet-desktop.jpg` and `contact-{zh,en}-320-1920.jpg`.

## 5. Notes for the owner (ACC-VI-4R)

- **D-VI-4R-1:** the two bounded test adaptations above.
- **Keyboard order:** the sidebar follows the content in DOM order (banner, title bar, content, then navigation), as the tab bar did on mobile. Moving it first would change the accepted reading order. It is kept and recorded.
- **Recorded for final polish:** the frozen-fixture dialogue; the low-resolution avatar sources; the six wardrobe artworks; the motion-playback review (VI5-3-1…6).
- **Not done:** no push, merge or deployment.

## 6. ACC-VI-4R (owner, 2026-12-09)

- **Accepted** for the classroom prototype. Preserved: `6ff668f`, `02619ef`, `cb3a8d1`.
- **D-VI-4R-1 ratified:** the two bounded responsive-test adaptations. The mobile assertions and the equivalent desktop coverage are preserved.
- **Evidence preserved:**
  - Hosted CI `48280300338`: Vitest 2664/2664 on Linux and Windows; Playwright 934/934; audit 0.
  - VI-4R local: Playwright 948 passed, 0 failed, 14 skipped by design.
  - The five earlier desktop failures and their corrections.
- **Push:** one consolidated push authorized, with normal hosted CI once and no automatic rerun.
- **Next:** AUTH-VI-5 (final polish and consolidated QA).
