# VI-1 implementation report: global visual foundation (AUTH-VI-1)

**Status: ACCEPTED (ACC-VI-1, 2026-12-08, Beijing time)** at implementation SHA `afc1bcdcb627b1351b08bdecacbe934d9d9365ca`, as local implementation and visual-foundation acceptance. **D-VI-1-1 approved:** 20 px navigation-bar titles are an accepted scoped exception to the 22 px page-title token. No further VI-1 implementation or regression cycle is required. **Hosted CI is pending: it has not run, and is not claimed as passed.** Not pushed. The evidence below is preserved as recorded (Vitest 2642/2642; Playwright 540/540 on the clean second full run; the first run's port-conflict failure and its explanation; the asset hashes).

*Original status at presentation:* VI-1 is implemented and verified locally, and committed locally. It is not pushed and not accepted: it is presented for ACC-VI-1. Date: 2026-12-08 (Beijing time).

- **Branch:** `claude/nice-wright-j9l9zl`.
- **Baseline:** `9599221` (VI-1 T0). Application code before VI-1 is identical to the accepted RW-B3 code `7c05659`.
- **Implementation SHA:** the local commit that adds this report. The SHA is given in the hand-off message, since a commit cannot contain its own hash.
- **T0:** `docs/engineering/VI_1_T0.md` (ACC-VI-1-T0).

## 1. What changed

Every changed file is on the T0 allowlist (§6). No screen, component, server, store, domain, schema, fixture, migration, rule, dependency, workflow, test budget, worker or isolation setting was touched. No accepted test was edited.

| File | Change |
|---|---|
| `src/client/styles.css` | The token layer (the supplied `--qzz-*` tokens, unchanged) and the semantic mapping onto the existing variable names, so about 50 screens restyle without edits. Restyled shared primitives: the shell, banner, nav bar, tab bar, cards, notices, button variants, fields, choices, segmented items, badges, dialog, persona rows, floating OPS link and language switch. A global `:focus-visible` ring; safe-area padding; a `prefers-reduced-motion` block; the milestone hard-coded colours mapped to tokens with no layout-behaviour change. The 430 px desktop frame is kept. |
| `src/client/index.html` | The title `[演示] 青助助 · 虚构数据`; `theme-color` `#1F7A4E`; links to the four local icons (`favicon.ico`, 32, 192 and 512 px; the 192 px file is also the `apple-touch-icon`). |
| `src/client/i18n.ts` | `app.title` only: zh `[演示] 青助助 · 虚构数据`, en `[Demo] Qingzhuzhu · Fictional data`. No other string changed; the banner text `演示环境 · 虚构数据 · 不涉及真实交易` and every disclaimer are unchanged. |
| `src/client/assets/brand/` (new) | The four approved runtime icon derivatives, byte for byte (§2). |
| `NOTICE.md` | An "App icon (VI-1)" entry: the approved generated adaptation; attribution pending in the owner's own words; the publication gate. No credit invented. |
| `tests/unit/vi1-assets.test.ts` (new) | The icons match the manifest hashes; the brand folder holds exactly those four; no mascot, PSD, lockup, studio, archive or extra HTML is present under `src/`; the icon links are local relative paths. 7 tests. |
| `tests/e2e/vi1-foundation.spec.ts` (new) | zh/en × mobile/desktop: the title, theme colour, rendered token values, 18 px body and same-origin icons served with status 200; contrast of the shell pairs; contrast of the primary, secondary and danger buttons in their default, hover and focus states; a visible keyboard focus ring on the language switch and the tabs; reduced motion; no horizontal overflow on the shell screens; 48 px shell targets. 6 tests × 4 = 24 executions. |
| `docs/engineering/vi1-screenshots/` (new) | 80 screenshots of the real app (40 before, 40 after) and `index.html`, a local gallery that pairs them. |
| Status files | `CLAUDE.md`, `START_HERE.md`, `docs/master/08_ROADMAP_OPEN_ITEMS.md`, `docs/master/09_DECISION_LOG.md`. |

**Not committed:** the handoff archive, the master icon, the mascot (18 WebP), the animations, the lockups and wordmarks, the PSD, the Brand Lab and Mascot Studio HTML. The unit test guards `src/` against most of these.

### 1.1 Typography and scale
- Font: the supplied native system-font stack. No external font and no font dependency.
- **18 px** primary body, instructions and inputs, per the owner's override.
- **16 px** secondary text (`.muted`, small labels, the banner, the language switch).
- **13 px** metadata (`--fs-meta`) is used only where text was already smaller (the tab badge and the M09 media captions, raised from 12 px). It is never used for instructions or safety information. The former 15 px secondary text (`.muted`, persona, list and timeline labels, inline notices) is now 16 px.
- **Pre-existing small sizes kept** (milestone components; VI-2): the dashed simulated-status label, such as "演示需求 · 虚构数据 · 不会产生真实上门或付款" (14 px, action text at 5.05 or more; proposed for 16 px in VI-2, because it carries a demo disclaimer), the status badges (15 px), `.btn.small` (14 px), the SVG district labels (15 px), `.link-button` (13 px), the rewards level badge (12 px) and the wardrobe placeholder glyph (11 px).
- Headings: page title 22/700 in content; card titles 20/700; the hero figure 28/700.
- **D-VI-1-1 (for owner decision):** the title in the compact nav bar is **20 px**, not the 22 px page-title size. At 22 px, long English titles (for example "Create a companionship request") wrapped to three lines at 375 px and pushed the content down. At 20 px they fit in at most two lines. The token stays 22 px for page titles elsewhere.
- Spacing `4–40 px`; radii: small 8, control 12, card 16, hero 24, pill. Elevation: one card shadow and one raised shadow.
- Motion: 180 ms colour, shadow and background transitions only. No movement and no animation. Under `prefers-reduced-motion: reduce`, every transition and animation duration is 0.

### 1.2 Interaction states
- **Hover:** a light card shadow on buttons; secondary buttons take the soft jade background (action text stays 4.57 or more).
- **Active:** an inset shadow.
- **Focus:** `:focus-visible` gives a 3 px solid deep-jade outline offset by 2 px, drawn inside the bar for the tabs.
- **Disabled:** the inherited 50 % opacity is unchanged. WCAG exempts disabled controls from the contrast minimum, so these are not measured as passes.
- **Selected:** choices and segmented items use soft jade with a deep-jade inset ring and deep-jade text. The active tab is deep jade, 700 weight, with a 3 px vibrant-jade indicator (decorative).

## 2. Asset hashes (verified)

Copied byte for byte from `brand/icons/` in the private handoff (package SHA-256 `d628a6006d6fd8c1fee1e1f0c46f78cf5b685ca05d8af1d8f1694ba95447ac68`; 40/40 manifest entries verified). The build emits them as hashed files with identical bytes.

| File | SHA-256 |
|---|---|
| `favicon.ico` | `c0c8d5ff1d620f05549897fd61946a152a733c976275ea348fc6b067f0078b4e` |
| `icon-32.png` | `15d60d79095ff6d919e98147609d136bdc5993081b549cf4e878fc15373f16fc` |
| `icon-192.png` | `42f3cc7b2adfb8c026a5519f2d5706477fd79c18ab0f730924354ae27a01caa4` |
| `icon-512.png` | `0ec3bc8faa4c9ce55f2bbf69e393e980d599d740087d1831e1ef1a3019bee6cf` |

## 3. Verification (local)

All local, in this container (Node v22; Playwright through the container's Chromium build 1243, set with `PW_CHROMIUM_PATH`).

| Check | Result |
|---|---|
| Typecheck (`npm run typecheck`) | pass |
| Production build (`npm run build`) | pass; the four icons are emitted byte-identical |
| Dependency audit (`npm audit`) | 0 vulnerabilities |
| Vitest, full | **148/148 files, 2642/2642 tests** (2635 accepted + 7 new) |
| Playwright, full (first run) | 539 passed, **1 failed**: accepted `demo.spec.ts:157` "bio survives a full server restart (AC1)" [mobile], `server exited 1` |
| The same test, rerun alone and unchanged | 2/2 passed (mobile and desktop) |
| Playwright, full (second run) | **540/540** (516 accepted + 24 new) |

**About the first-run failure.** It was caused by the test environment, not by VI-1:
- That accepted test starts its own server on the fixed port 8790.
- My screenshot server for this review was also running on 8790, so the test's server could not bind and exited.
- I stopped my server during the run. The desktop execution of the same test, later in that run, passed.
- The test passed alone, and the whole suite passed in a second full run.
- The failure stays in this record. No accepted test, budget, worker or isolation setting was changed.

The new tests are additive only (§1). No accepted test was edited.

## 4. Contrast (rendered, from computed styles in the running app)

The palette is unchanged; only the approved usage rules are applied. Ratios are WCAG 2.x, measured in Chromium from `getComputedStyle` against the first opaque ancestor background, at 375 px. Requirement: 4.5 for normal text, 3 for large text, boundaries and the focus indicator.

| Screen | Pair | Foreground | Background | Ratio |
|---|---|---|---|---|
| 我的 (guest) | body text on canvas | ink | canvas | 14.15 |
| 我的 | demo banner | action | soft | 4.57 |
| 我的 | nav title | ink | paper | 14.63 |
| 我的 | active tab | action | paper | 5.24 |
| 我的 | inactive tab | muted | paper | 4.75 |
| 我的 | language switch text | action | paper | 5.24 |
| 我的 | language switch boundary | muted | paper | 4.75 |
| 我的 | keyboard focus ring | action | paper | 5.24 |
| 我的 (persona) | muted in a card | muted | paper | 4.75 |
| OPS | primary button (default, hover) | white | action | 5.31 |
| OPS | primary button focus ring | action | canvas | 5.07 |
| OPS | secondary button (default) | action | paper | 5.24 |
| OPS | secondary button (hover) | action | soft | 4.57 |
| OPS | secondary boundary | action | paper | 5.16 or more |
| OPS | danger button (default, hover) | white | danger | 7.21 |
| Order form | unselected choice text | ink | paper | 14.63 |
| Order form | unselected choice and input boundaries | muted | paper | 4.75 |
| Order form | selected choice | action | soft | 4.57 |
| Order form | back button, link | action | paper / canvas | 5.24 / 5.07 |
| Order form | floating OPS link | white | action | 5.31 |
| 消息 | tab badge | white | danger | 7.21 |
| 消息 | segmented item (active / inactive) | action on soft / ink on paper | | 4.57 / 14.63 |
| Rewards | large figure | action | paper | 5.24 |

Palette pairs that the usage rules rule out (not used for text): vibrant jade on paper 3.15 (the decorative tab indicator and progress bar only); muted on soft 4.15 and muted on divider 4.03 (avoided); peach on paper 2.16 (the warning-panel borders only, alongside 6.50 warning text); divider on paper 1.18 (separators only). Notice text is ink on soft (12.76); warning text is warning ink on the warning background (6.50); danger text on the danger background is 6.74.

## 5. Screenshots (owner review)

- **Gallery:** `docs/engineering/vi1-screenshots/index.html` pairs each before and after image. Open it locally.
- **Individual images:** `docs/engineering/vi1-screenshots/{before,after}/{mobile,desktop}-{zh-CN,en}-NN-name.png`.
- **Contents:** the real running app on the e2e server with fictional data, after a baseline reset. Before is `9599221`; after is the VI-1 tree. Mobile is 375×812 at 2× (viewport only); desktop is 1280×800 at 1×.
- **Ten screens in each language and viewport:** 01 我的 guest; 02 演示入口 personas; 03 我的 王阿姨; 04 发现 小陈; 05 社区 小陈; 06 消息 王阿姨; 07 order form 王阿姨; 08 rewards 小陈; 09 OPS; 10 the OPS reset confirm dialog.
- No mockups.

## 6. Limitations and items for the owner

**For decision:**
- **D-VI-1-1:** the 20 px nav-bar title (§1.1).

**Pre-existing, seen in the before screenshots, left unchanged** (screen-specific; proposed for VI-2):
- **Targets below 48 px:** the rewards select (`.rw-select`, about 40 px), `.btn.small` and `.link-button`. The VI-1 shell targets (tabs, language switch, back button, floating OPS link) are all 48 px or more, and tested.
- **Segmented control word breaks:** in English at 375 px, the 消息 segmented control breaks words ("Reques/ts").
- **The English tab label "Community"** reaches the edge of its cell at 375 px. There is no overflow, but it is tight.
- **Inline styles in screens** that bypass the tokens. VI-2 screen work.
- **The order-form route has no active tab:** routing is unchanged in VI-1.

**Carried forward:**
- **The publication gate:** the four icons must not be pushed publicly until the owner records the exact attribution and the publication permission. This report names no artist. *Closed by OD-VI-ASSETS (2026-12-08): the owner confirmed the artist's permission; the existing attribution notices are kept and no wording is added.*
- **Hosted CI not run:** a consolidated push is not authorized. All eleven historical hosted Windows failures and FC-B2-1, N51, L-M8-16, L-B2-2 and the M05 exception stay open. VI-1 neither resolves nor waives them.
- **Local browser:** the Playwright runs used the container's Chromium build 1243 through `PW_CHROMIUM_PATH` (the same substitution as earlier batches). They are not pinned-browser verification.
- **Independent human review:** not performed. CR-012 is open; it is optional for the classroom prototype under CR-013 and required before real public operation.

## 7. Not done (out of scope)

- VI-2 to VI-5;
- lockup and slogan placement;
- the mascot and animations;
- screen redesigns;
- tab or route changes;
- a push, a merge into `main`, or deployment.
