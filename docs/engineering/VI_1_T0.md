# VI-1 T0 — Global visual foundation (AUTH-VI-1; approved as ACC-VI-1-T0, 2026-12-07, Beijing time)

**Status:** the T0 inventory and integration plan are approved. **No VI-1 implementation is authorized yet.** It needs the separate AUTH-VI-1 implementation authorization. This document is local documentation only.

Phase sequence (only VI-1 is in scope): VI-1 global visual foundation → VI-2 individual screens → VI-3 mascot, animations and rewards wardrobe → VI-4 media and presentation polish → VI-5 visual QA.

## 1. Repository state

- Branch `claude/nice-wright-j9l9zl`.
  - It was fast-forwarded locally from `f3c80e0` to `7889dd11043ae2b08d65304fb4226a3b5a8bb655`, the RW-B3 checkpoint on `origin/claude/lucid-ramanujan-fy4zfd`.
  - The SHA and the ancestry were verified first.
  - No reset, history rewrite, merge into `main` or push took place.
- **Functional baseline preserved:** `src/`, `tests/`, `package.json` and `package-lock.json` are identical to the accepted RW-B3 implementation `7c05659f2aa5388c0e74ad09c6702abec7b90e20`. Every file that differs between them is Markdown.
- ACC-RW-B3 is recorded by the preceding local commit. That record was reconstructed from the owner's evidence (`RW_B3_REPORT.md` §8). The previous context's original records are not claimed to be recovered.
- Accepted baseline counts: Vitest 2635, Playwright 516.
- There are **eleven** historical hosted Windows failures, all preserved (`WINDOWS_CI_STABILIZATION_1.md` §6.3).

## 2. Creative handoff (private; never committed)

- **Package:** `qingzhuzhu_visual_integration_handoff.zip`, SHA-256 `d628a6006d6fd8c1fee1e1f0c46f78cf5b685ca05d8af1d8f1694ba95447ac68` (verified).
- **Manifest:** all 40 entries in `SHA256SUMS.txt` match byte for byte. The private PSD was excluded by the owner on purpose.
- **Storage:** the package is kept outside the repository. Neither the archive nor the full reference bundle is committed.

**Explicit owner approvals** (`BRAND_LOCK_AND_HANDOFF.md` §1, owner decisions D.1–D.10):
- Name 青助助; English name **Qingzhuzhu**; official slogan 两代一带.
- **App icon** `brand/app-icon-approved.png`:
  - the approved generated adaptation, which is the explicit exception to the original-artwork-only rule;
  - it may be resized proportionally, never redesigned.
  - The runtime derivatives in `brand/icons/` are used byte for byte.
- **The original mascot** (18 WebP exports) and **all eight Mascot Studio v0.3 animations**: VI-3 material only, not used in VI-1.
- **The prior approved screen designs** (messaging, Order Detail Option A) keep precedence. They will be supplied or recovered before VI-2.

**Delegated design defaults** (not independently owner-reviewed):
- the colour, type, spacing, radius and motion tokens (`design/tokens.json` and `tokens.css`);
- the PNG lockups and wordmarks;
- the five-tab visual target.

The owner's decisions below override these defaults where they conflict.

## 3. Owner dispositions (ACC-VI-1-T0)

1. **Attribution.** No artist credit is invented. The owner will confirm the exact wording. This does not block repository recovery, documentation or local implementation. **No artist-derived runtime asset is publicly pushed until the attribution and the publication permission are confirmed.**
2. **Typography: explicit owner override of the delegated 16 px body default.**
   - Font: the supplied native system-font stack. No external fonts or font dependencies.
   - **18 px** is the primary body size, and also the size for important instructions and form inputs.
   - **16 px** is for appropriate secondary content.
   - **13 px** metadata is used selectively, never for essential instructions or safety information.
   - 48 px minimum targets, the font-stress test and the responsive requirements are all preserved.
3. **Lockups and slogan.** Their placement is deferred to VI-2. VI-1 branding is the application title, the approved local icons, the theme colour and the design foundation.
4. **Contrast usage rules**, all approved, with the supplied palette preserved and no silent palette change:
   - deep jade `#1F7A4E` for normal-size action text and primary buttons (white on it: 5.31);
   - vibrant jade `#2FA36B` only for large text, icons and decorative accents that meet the applicable requirement (on paper: 3.15);
   - ink or deep jade on soft jade, never muted (muted on soft: 4.15);
   - peach decorative only, unless a specific use independently meets its requirement (on paper: 2.16);
   - input and checkbox boundaries in muted `#6B746F` or another compliant existing token (divider on paper: 1.18; muted: 4.75).
   - The rendered foreground/background pairs, interactive states included, are verified in the app.
5. **Name and labels.** The title becomes "[演示] 青助助 · 虚构数据" / "[Demo] Qingzhuzhu · Fictional data". Every fictional-data and demonstration label keeps its meaning. The banner text "演示环境 · 虚构数据 · 不涉及真实交易" is unchanged.
6. **The 430 px desktop phone frame** is kept.
7. **Navigation.** The four accepted tabs and all routes are kept. The five-tab target is not authorization to change routing.

## 4. Integration map (current client)

- **Shell:**
  - `App.tsx` → `DemoBanner` → `NavBar` (title, back button, language switch) → `.content` → `TabBar`;
  - the four tabs, from `router.ts` `TABS`, are 社区, 发现, 消息 and 我的, with badges and `aria-current`.
- **Styling:**
  - a single `src/client/styles.css` (421 lines) with 11 `:root` tokens (teal `#0a7f73`);
  - shared primitives `.card`, `.notice`, `.btn` (`.secondary`, `.danger`, `:disabled`), `.field`, `.muted`, `.error`, `.empty`, `.tab-badge`, `.visually-hidden` and the status badges;
  - per-milestone sections, some of which hard-code colours.
- **Screens:** about 50 in `src/client/screens/`. They are unchanged in VI-1 and handled in VI-2.
- **Accessibility today:**
  - 18 px base, 48 px targets, `visually-hidden`, `aria-current`;
  - `:focus-visible` only on the district map;
  - no reduced-motion block and no animations.
- **Accepted-test constraints, which VI-1 must respect without edits:**
  - `client-shell.test.ts`: the exact banner text, `<title>[演示]`, no external URLs, no client storage, no raw HTML injection;
  - page titles through `T(lang,'app.title')`;
  - no horizontal overflow at 375 px (M03, M04, M07, M08) and the `m07.spec.ts` font-stress test;
  - the `data-testid` and role/text locators.
- **Static assets:** Vite bundles imported files; Hono `serveStatic` serves `dist/client`. `client-shell` scans only `.ts`, `.tsx`, `.css` and `.html`.

## 5. Token mapping

The existing variable names are kept, so the screens restyle without edits. `--qzz-*` aliases come from `tokens.css`.

| Current | Supplied | Use |
|---|---|---|
| `--brand` #0a7f73 | action #1F7A4E | primary buttons, links, active tab, focus |
| new `--accent` | brand #2FA36B | large text, icons, decoration only |
| `--brand-dark` | action #1F7A4E / ink | text on soft backgrounds |
| `--brand-soft` | soft #DDF3E7 | notice and selected backgrounds |
| `--bg` | canvas #F8FAF8 | page |
| `--card` | paper #FFFDFB | cards, bars |
| `--text` | ink #1F2A24 | text |
| `--muted` | muted #6B746F | secondary text; input boundaries |
| `--line` | divider #E6ECE8 | separators only |
| `--danger` | danger #9E302C | errors, danger actions |
| new | dangerBackground, warningInk, warningBackground, peach, peachSoft, mist | semantic surfaces |
| `--radius` 14 | card 16, control 12, small 8, pill | |
| font | `tokens.font.family` | system fonts |
| type | body **18** (owner override), secondary 16, section 18/600, page title 22/700, metadata 13 (selective) | |
| motion | standard 180 ms; none under `prefers-reduced-motion` | |

## 6. VI-1 file allowlist (for AUTH-VI-1)

- `src/client/styles.css`: the token layer and mapping; the shared primitives; a global `:focus-visible`; safe-area padding; a `prefers-reduced-motion` block; milestone hard-coded colours mapped to tokens with no layout-behaviour change; the 430 px frame kept.
- `src/client/index.html`: the title (keeping "[演示]"); `theme-color` `#1F7A4E`; local icon links.
- `src/client/i18n.ts`: the `app.title` values only, plus any string that names the product, with its disclaimer meaning unchanged.
- `src/client/components/NavBar.tsx`, `TabBar.tsx` and `DemoBanner.tsx`: class hooks only, if CSS cannot do the job. Routes, `aria` and `data-testid` are unchanged, and so is the banner text.
- **New runtime assets** under `src/client/assets/brand/`: byte-identical copies of `brand/icons/favicon.ico`, `icon-32.png`, `icon-192.png` and `icon-512.png`, checked against the manifest SHA-256 values. They are committed locally and **not pushed until the attribution and publication permission are confirmed**.
- `NOTICE.md` / `THIRD_PARTY_NOTICES.md`: record the icon as the approved generated adaptation, and the attribution only with the owner's exact wording.
- **New, separately scoped tests** (accepted tests unchanged):
  - `tests/e2e/vi1-foundation.spec.ts` (zh/en × mobile/desktop): rendered token values and contrast pairs including interactive states; a visible keyboard focus ring; reduced motion; no overflow on the shell screens; local icons served; the title.
  - `tests/unit/vi1-assets.test.ts`: the brand files match the manifest hashes, and no mascot, PSD or HTML studio is present under `src/`.
- **Docs:** this T0, `VI_1_REPORT.md`, `docs/engineering/vi1-screenshots/`, and the status and governance files.
- **Never committed in VI-1:** the mascot files, the private PSD, the Brand Lab HTML, the Mascot Studio HTML, the master icon, the lockups and the handoff archive.

## 7. Scope boundaries

- **Out of scope:**
  - screen-specific redesigns (VI-2), including DR-M9-1…6, D-M10-B3-2, L-M10-B3-2/5, L-B4-6/7, the M09 L1 UX revisit and D-RW-B2-1;
  - lockup and slogan placement (VI-2);
  - mascot, animation and wardrobe (VI-3);
  - tab or route changes;
  - the server, store, domain, schema, fixture, migrations, rules, dependencies and CI;
  - any accepted-test edit.
- If a visual change breaks an accepted locator, I stop and report the exact locator, the reason and a proposed adaptation.
- Every engineering limitation and unresolved Windows concurrency finding stays as it is: FC-B2-1, N51, L-M8-16, L-B2-2, the M05 exception and all eleven failures. VI-1 neither resolves nor waives any of them.

## 8. Verification criteria

- Typecheck, build and `npm audit` 0.
- Vitest 2635 plus the new tests, and Playwright 516 plus the new tests, with every accepted test unchanged.
- Contrast re-measured from computed styles, including hover, focus, active and disabled states.
- No overflow at 375 px; targets of at least 48 px; a visible focus ring; reduced motion respected; font-stress passing.
- Screenshots of the real app, zh/en × 375/1280:
  - 我的 for a guest and a persona, 发现, 社区, 消息, and 订单 with a form;
  - a confirm dialog, OPS, and rewards.
- One consolidated push only when authorized: the ACC-RW-B3 records, this T0 and VI-1, with a single push CI run, no automatic reruns and no dispatch.

## 9. Remaining blocker

- **Publication:** the exact artist attribution and the publication permission for the icon derivatives. Until the owner confirms them, these assets stay local.
