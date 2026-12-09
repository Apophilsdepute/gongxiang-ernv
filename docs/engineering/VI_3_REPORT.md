# VI-3 integrated report — mascot placements (VI-3B), rewards and wardrobe presentation (VI-3C), verification (VI-3D)

Authorization: **ACC-VI-3A-VISUAL; AUTH-VI-3B; AUTH-VI-3C; AUTH-VI-3D** (2026-12-09, Beijing time). T0: `VI_3_T0.md`. Runtime: `VI_3A_REPORT.md`.
Status: **committed locally, not pushed. STOP for ACC-VI-3.** Fictional classroom prototype only.

## 0. Baseline and owner decisions recorded

- Remote checkpoint `73944a1`; hosted CI `48241046093` passed (Linux and Windows Vitest 2642/2642; Playwright 846/846; audit 0).
- **ACC-VI-2E-FIX-1:** accepted at `da11bd4` (record `73944a1`). The wide-font reproduction, the detection and the correction evidence are preserved.
- **VI-3A preliminary engineering review:** satisfactory; D-VI-3A-1…4 approved; O-1…O-5 dispositioned.
- **ACC-VI-3A-VISUAL:** VI-3A accepted at `7e1ea38` (report and materials `f09cb03`).
  - The padding-related pixel differences and the relaxed-arm clip edge are accepted. The padded component is **not** described as pixel-identical to the studio.
  - The original artwork is kept without retouching. The current once-mode ending is kept, with no invented transition.
  - All eight animations are kept, including the experimental Walk and Laugh with "HA!". There is no automatic Laugh placement.
- Expected minimum integrated baseline before VI-3B/C coverage: **Vitest 2652, Playwright 870.**
- Still open: the fourteen hosted Windows failures and every unresolved concurrency finding. OD-VI-ASSETS stays closed. The six wardrobe artworks remain outstanding.

## 1. Commits (local, on `claude/nice-wright-j9l9zl`)

| SHA | Group | Files |
|---|---|---|
| `2b483bb` (`2b483bbe59a7e6a9bdebab7c7eed3ce920d0c6bd`) | runtime lifecycle correction (**D-VI-3B-2**, §4) | `src/client/mascot/Mascot.tsx` (+4 −2) |
| `91d0f18` (`91d0f184c0eceb33aa806ddfa029d1393f7dfa0d`) | **VI-3B** placements | `Community.tsx`, `Discover.tsx`, `Favorites.tsx`, `meViews.tsx`, `Me.tsx` (1 line, **D-VI-3B-1**), `styles.css`, new `tests/e2e/vi3b-placement.spec.ts` |
| `1a4dc1f` (`1a4dc1f495a39c1dbb30957666023634008a2cc0`) | **VI-3C** rewards and wardrobe | `Rewards.tsx`, `rewards.ts` (one display helper), `i18n.ts` (`vi3.*` only), `styles.css`, new `tests/e2e/vi3c-rewards.spec.ts` |
| this documentation commit | **VI-3D** | this report, `vi3-screenshots/`, status files |

Not touched: the server, store, domain, schema, migrations, fixtures and presentation dataset; dependencies and CI; any accepted test. The 18 artist assets, the studio motion definitions (`rig.ts`) and the VI-3A tests are unchanged.

## 2. What was implemented

### 2.1 VI-3B placements (T0 §5, within the approved matrix)

| Context | Animation | Condition |
|---|---|---|
| 社区 community hero, beside 两代一带 | Idle (loop) | always; it pauses offscreen and is static under reduced motion |
| 我的 rewards card slot (`vi2e-mascot-slot`) | **static** relaxed original (D-VI-3-8) | only when the served account status **and** the enforcement read are both `active`; otherwise the existing line icon (fail-closed while unknown) |
| 发现 no-results state | Think | only on a genuine empty result; not with results and not on errors |
| 收藏 empty favourites | Think | only on a genuine empty list |
| Rewards overview, loading and purchase | see §2.2 | — |

**Placements not used:**
- the demo-entry Greeting;
- Speak on the guided-demo panel;
- Blink on the rewards empty states (it would be a second figure on the same screen as the rewards hero).

These are approved in principle but left unused, to keep empty-state placements selective (owner: "Use Idle and Blink conservatively"). Laugh has no placement (D-VI-3-5).

**Excluded (tested, §3.3):**
- the visit sheet and booking detail;
- bookings, orders, the order form and negotiations;
- enforcement, appeals, media authorization and policy;
- all six moderation screens and all five OPS screens;
- the restricted 我的 presentation and the restricted rewards presentation;
- the discovery error state.

### 2.2 VI-3C rewards and wardrobe presentation

- **Rewards hero** (Overview, Shop, Wallet, Notices):
  - the decorative mascot beside the server's level name (`levelName(locale, me.level)`);
  - the **worn items as text chips** from the latest authoritative `RewardsMe.equipped` (e.g. 已穿戴（手持）：小花 / Wearing (Hand): Flower);
  - the note that no item artwork exists yet: the character is shown without items, and worn items are listed as text.
  - The mascot is shown only for a confirmed active account (`/api/me/enforcement` = `active`). It never appears for a restricted account, nor while the status is unknown.
- **Greeting** plays once per identity per page session (an in-memory set of viewer handles; never stored or sent; a reload forgets it). Later visits in the session open on **Idle**. Greeting ends on the accepted static relaxed original, with no switch to Idle mid-visit and no invented transition (O-1).
- **Celebrate** plays once only after the server's confirmed 2xx for a **shop purchase**, delivered through the accepted generation- and viewer-bound `mutate`. It never fires:
  - while the request is pending;
  - on a refusal (4xx);
  - on an uncertain outcome (no response or status −1);
  - after an identity change (the answer is discarded as stale, and the screen is re-keyed).

  A double tap still sends one request (the accepted synchronous guard). Offscreen, Celebrate pauses like any mascot (the accepted safeguard), and the existing text note carries the confirmation.
- **Walk** appears only while the first `/api/rewards/me` read is **genuinely** pending for longer than 400 ms. There is no artificial delay, and it never blocks content. Under reduced motion it is the static original.
- **Points and growth:** the existing separate figures (`rw-balance`, `rw-growth`) as two tiles.
- **Level ladder:** the seven localized names with their growth thresholds, from `LEVEL_NAMES` and `LEVEL_THRESHOLDS`. Display only; the server's `level` is the step marked current (`aria-current="step"`). Nothing is computed beyond the accepted `levelProgress`.
- **Shop, wallet and notices:** restyled on the jade tokens. Every accepted test ID, value, string, button state, guard, suggestion and opt-out is unchanged. The wallet still states that coupons are never applied at checkout.
- **Wardrobe:**
  - each owned item shows **Owned**, a **Preview** toggle and either **Wearing** or **Wear**;
  - the preview is a **text-only** panel: the item, whether it is worn, and a note that its artwork is unavailable, so nothing is drawn;
  - the preview never calls equip and never changes `equipped` (tested: no equip request, and the server state is unchanged);
  - **no character appears in the wardrobe** (D-VI-3C-1).

## 3. Verification

### 3.1 Integrated gates (VI-3D, one full run each, at `1a4dc1f`; no screenshot server running)

| Gate | Result |
|---|---|
| Typecheck | pass |
| Production build | pass (JS 491.46 kB, gzip 138.59 kB) |
| `npm audit` | 0 vulnerabilities |
| **Full Vitest** | **2651/2652** (150 files, 114.63 s). The one failure is the accepted `tests/unit/vi1-assets.test.ts:29`; see §3.4. **This is not a pass.** |
| **Full Playwright** | **922/922** in one run (23.7 min): 846 accepted + 24 VI-3A + 24 VI-3B + 28 VI-3C |

The Playwright total exceeds the expected minimum of 870 by the 52 new VI-3B/C tests. The Vitest total equals the expected 2652, but one accepted test fails.

### 3.2 Focused runs during the groups

- **VI-3B:** 440/440 (`vi3b-placement`, `vi3a-mascot`, `vi2a-community`, `vi2b-discovery`, `vi2b-chip-focus`, `vi2e-me`, `vi2e-fix1-badge`, `vi1-foundation`, `m04`, `m09`, `m10`, `rw`).
- **VI-3C:** 188/188 (`vi3c-rewards`, `rw`, `rw-b3`, `vi3b-placement`, `vi3a-mascot`, `vi2e-me`, `vi1-foundation`, `vi2c-fix1-notifications`).

### 3.3 New tests

**`vi3b-placement.spec.ts`:** 6 × zh/en × mobile/desktop = 24.
- The hero: Idle; the 600:617 aspect; no overlap with the slogan; inside the hero; controls uncovered; draws counted; no overflow.
- Offscreen pause (no draws), resume, and **unmount: no draws after leaving the screen**.
- Reduced motion: the static original, 0 draws.
- 我的: static for an active account; no mascot and the line icon for a restricted account.
- Think on discovery no-results and on empty favourites; none with results or on an error.
- The exclusion sweep (§2.1), with a check that each route really opened rather than falling back to 社区.

**`vi3c-rewards.spec.ts`:** 7 × zh/en × mobile/desktop = 28.
- Server values, the ladder, and Greeting once per identity, then Idle, then Greeting again after a reload.
- Celebrate only after the confirmed 2xx (not on an aborted request, a 409 or while pending; a double tap sends one request; the balance comes from the server).
- An identity change while a purchase is pending: no celebration, and nothing of the old person stays.
- The wardrobe: Owned, Preview and Wearing are distinct; the preview sends no equip request; the worn chip is never stale after a server-side removal; no mascot in the wardrobe.
- A restricted account: the values, no mascot in any section.
- Walk only while the read is genuinely pending beyond 400 ms, and none for a fast answer.
- Reduced motion in the hero and while loading.

**Mutation checks** (each applied temporarily, then reverted):

| Mutation | Detected by |
|---|---|
| The VI-3A runtime **without** the detached-canvas guard (§4) | the VI-3B unmount test: 3 of 4 runs failed (draws 70 → 90 after leaving the screen); a probe found 7 of 10 runs drawing onto a detached canvas |
| Celebrate fired **before** the server answers | the purchase tests, 2/2 failed. The identity-change test still passed under this mutation, because the screen is discarded on an identity change; that path is guarded by the re-key, not by this test. |
| The restriction gate removed (mascot always on) | the restricted tests, 2/2 failed |

### 3.4 Accepted-test conflict found: `vi1-assets.test.ts:29` (owner decision required)

- The accepted VI-1 test "has no mascot, PSD, lockup, studio or archive material under src/" forbids:
  - every `.webp` file under `src/`;
  - every path containing `mascot`.
- The authorized VI-3A allowlist **requires** `src/client/assets/mascot/*.webp` (the 18 originals) and `src/client/mascot/{rig.ts,Mascot.tsx}`. The test therefore lists 22 paths.
- **It fails at the accepted VI-3A commit `7e1ea38`** (checked by checking out `7e1ea38`: 1 failed, 6 passed in that file). VI-3B and VI-3C did not cause it.
- **Why it was not seen:**
  - VI-3A's evidence (`VI_3A_REPORT.md` §3) was its own unit tests (10/10) and e2e (24/24). VI-3A ran **no full Vitest**, and its report does not claim one.
  - The last full Vitest pass (hosted `48241046093`, 2642/2642) ran on `73944a1`, before VI-3A.
  - This is a gap in the VI-3A verification, recorded here rather than rewritten.
- **Not changed.** Making it pass needs an accepted-test edit, which is not authorized. Moving or renaming the approved assets would undo accepted VI-3A.
- **Proposed (for owner decision, D-VI-3D-1):** narrow the one assertion so that it allows exactly:
  - the 18 approved WebPs, by their hashes (already pinned in `vi3-assets.test.ts`);
  - the two runtime modules;

  while still forbidding PSDs, archives, studio, sheet, lockup and Brand Lab material.

  Until then, full Vitest is **2651/2652**, and a hosted run of these commits would fail on Linux and Windows unit.

### 3.5 Failed runs and test corrections (kept)

1. **VI-3B first run, 18/24.**
   - 2 exclusion tests failed: a readiness selector (`main h1`) matched nothing, because the page title `h1` is in the nav bar outside `main`. This was a test-design error, corrected to `main > *`.
   - Then `#/order-new` (not a real hash path) fell back to 社区 and showed the hero. The test now opens `#/orders/new` and **asserts that each route really opened**.
   - 3 lifecycle tests failed: genuine, see §4.
2. **VI-3C first run, 26/28.** Two English purchase tests expected Celebrate to finish, but the longer English page had scrolled the hero offscreen, where it correctly paused. The test now scrolls the hero into view.
3. **VI-3C second run.** The identity-change test failed 2/4. It assumed 王阿姨's balance was 0, but the earning helper had made 王阿姨 post, so her genuine balance was 60. The test now compares against her server balance (and that it is not 小周's). 8/8 over two repeats.

No application change was made to make a test pass, apart from the genuine runtime defect in §4.

## 4. Runtime lifecycle defect found and corrected (D-VI-3B-2)

- **Finding:** Preact 11 runs a removed component's `useEffect` cleanup **after paint**. Its source says so: "Passive cleanups run after paint".
- **Effect:** after leaving a screen, the accepted VI-3A runtime's frame callback (and potentially its resize callback) painted one more frame onto the **detached** canvas before the deferred cleanup cancelled the loop. It is bounded to about one frame (≈20 `drawImage` calls), but it contradicts "stopped on unmount".
- **Why VI-3A missed it:** the private harness did not exercise this path.
- **Correction (`2b483bb`):** `paint()` and the frame callback return when `canvas.isConnected` is false. If the element is reattached, the IntersectionObserver restarts the loop.
  - No other runtime change: no motion, timing, pose, layer, accent, padding or ending change.
  - VI-3A e2e stays 24/24 and the rig unit tests stay 10/10.
- It is a change to the accepted runtime **outside the VI-3B allowlist**, kept as its own commit for owner review.

## 5. Deviations and remaining decisions

| ID | What | Why |
|---|---|---|
| **D-VI-3B-1** | `Me.tsx` (not in the VI-3B allowlist): one line passes `mascot={me.status === 'active' && enforcement?.status === 'active'}` to `RewardsCard`. | The owner requires no mascot in restricted presentations; only `Me.tsx` holds the served status. |
| **D-VI-3B-2** | The `Mascot.tsx` lifecycle guard (§4). | A genuine defect against the "stopped on unmount" safeguard. |
| **D-VI-3C-1** | No rewards hero in the wardrobe section, and **no Celebrate for equips** (T0 §5 named "purchase or equip"). An equip is confirmed by the existing text note only. | The accepted RW-B2 test `rw.spec.ts:165` asserts that the wardrobe shows no image ("no mascot or artist assets on this screen"), and accepted tests may not be edited. It also avoids showing an unadorned character beside items whose artwork does not exist. To revisit when the wardrobe artwork exists. |
| **D-VI-3C-2** | A Greeting opening ends on the static original for that visit, rather than switching to Idle; Idle starts on later visits. | O-1 and the owner's "no invented transition": the accepted once-mode ending is kept, and nothing in the runtime is changed. |
| **D-VI-3D-1** | The accepted-test conflict in §3.4. | It needs an owner decision. |

**Observations:**
- **O-VI-3-1:** after a purchase lower on the page, the hero may be offscreen and its Celebrate pauses until scrolled into view. The text note always carries the confirmation, so the decorative animation conveys nothing that text does not.
- **O-VI-3-2:** in the captures, every rewards screenshot was taken in a new browser context, so each opens on Greeting (§6).
- **O-VI-3-3:** the restricted rewards screen shows the values without a mascot. The rewards screen has no restriction banner of its own (unchanged accepted design).

## 6. Visual review materials (`docs/engineering/vi3-screenshots/`)

- **Source data:** the accepted RW-B3 presentation dataset, built locally into the gitignored `data-presentation/` and served on 127.0.0.1:8803 with a one-time passcode. The captures used real application screens and genuine values:
  - 小陈: level 2 社区探索家, 302 points, 502 growth, Flower worn;
  - 王阿姨: level 1, 22 points;
  - 李女士: level 1, 19 points;
  - 小周: level 1, 86 points.
- The two mutating states ran last: a real ¥5 coupon purchase by 小陈 (once per view, the dataset rebuilt between the two purchases), then 小周 restricted through the accepted OPS route.
- The dataset was rebuilt clean afterwards. Nothing in `data/` was touched.

**Screens** (`screens/`, zh/en × 375/1280; `contact-*.png`):

| # | State |
|---|---|
| 01 | Community hero (Idle) |
| 02 | 我的 rewards card (static) |
| 03–06 | Rewards overview: 小陈 (level 2), 王阿姨, 李女士, 小周 |
| 07 | Shop |
| 08 | Coupon wallet |
| 09 | Wardrobe (owned and worn) |
| 10 | Wardrobe preview |
| 11 | Notices |
| 12 | Discovery no-results (Think) |
| 13 | Empty favourites (Think) |
| 14–15 | Reduced motion (community, rewards) |
| 16 | Confirmed purchase with Celebrate (mobile-zh, desktop-en) |
| 17–18 | Restricted 我的 and rewards, no mascot |

**Motion previews** (`motion/*.gif`, mobile-zh and desktop-en):
- `community-idle`;
- `rewards-greeting` (once, ending on the static original);
- `purchase-celebrate` (after the confirmed answer);
- `rewards-walk-loading` (the read was held by the capture script; the app adds no delay);
- `discover-think`.

These are screen captures at about 10 frames per second with real timing, so they are previews, not fidelity evidence; fidelity is VI-3A's.

**Temporary wardrobe-art limitation, stated explicitly:**
- the six item artworks do not exist;
- the character is never shown wearing an item;
- worn items are text chips;
- the preview is text only;
- the wardrobe keeps its existing neutral placeholders.

**This is not the completed visual wardrobe.**

## 8. Preliminary engineering review and AUTH-VI-3D-FIX-1 (2026-12-09)

**Owner decisions:** D-VI-3B-1 and D-VI-3B-2 approved; D-VI-3C-1 approved temporarily (the six wardrobe artworks remain outstanding; the visual wardrobe is not complete); D-VI-3C-2 approved subject to motion review.

**FIX-1 (`7aa7dc5`).** The accepted `vi1-assets.test.ts:29` (D-VI-3D-1) now exempts, by exact normalized relative path, only:

- the 18 approved images `client/assets/mascot/tortue_*.webp`, each only while its bytes match its verified SHA-256;
- `client/mascot/Mascot.tsx` and `client/mascot/rig.ts`;
- the directories `client/assets/mascot` and `client/mascot`.

There is no directory, prefix, extension or case exemption. The PSD, archive, studio, Brand Lab, lockup, wordmark, other-WebP and other-HTML prohibitions and the four brand-icon hash tests are unchanged. The policy is in `tests/support/source-assets.ts`.

| Item | Demonstration (`tests/unit/vi3d-fix1-assets.test.ts`) | Result |
|---|---|---|
| 1 | The original predicate, applied to the real `src/`, flags exactly the 22 inventory paths | pass |
| 2 | The amendment returns no forbidden path and exempts exactly the inventory; the image list equals the runtime's `IMAGE_IDS`; every image matches its hash | pass |
| 3 | Extra, nested, renamed and differently cased mascot paths stay forbidden | pass |
| 4 | WebP files elsewhere stay forbidden | pass |
| 5 | PSD, ZIP, studio HTML, motion sheet, Brand Lab, lockup, wordmark, master icon, other HTML, Lottie, MP4 stay forbidden; `client/index.html` stays allowed | pass |
| 6 | A real copy of the 18 images passes; flipping one byte of `tortue_tete.webp` flags exactly that file | pass |
| 7 | Backslash and slash forms give identical results, including the hash check | pass |

**Verification:** focused asset tests (`vi1-assets`, `vi3-assets`, `vi3-mascot-rig`, the new file) 24/24; **full Vitest 2659/2659** (151 files; 2652 + 7 new); typecheck, build and audit 0. One typecheck error in the first draft of the new test (an index access on a `Buffer`) was corrected before the full run. Playwright 922/922 is kept; no browser run was needed. The original 2651/2652 stays on record.

## 9. Integrated visual review (owner, 2026-12-09)

The integrated Chinese mobile visual design is approved: the community hero, the 我的 mascot placement, the rewards overview, progression, shop, wallet, temporary wardrobe, friendly empty states and the restricted-account exclusion. The original artwork is preserved. The static screenshots establish composition approval, not motion-playback verification; **the motion review and the English desktop review stay outstanding.**

Deferred refinements, not authorized:

- greater mascot prominence on the rewards screen where appropriate;
- removing the temporary missing-artwork copy once the accessories are integrated;
- rendering the equipped accessories after their artwork is approved.

## 10. Formal acceptance (ACC-VI-3, ACC-VI-3D-FIX-1; 2026-12-09)

VI-3 is accepted for the fictional classroom prototype at the commits listed in §1, `7aa7dc5` and `00e812c`. The Chinese mobile and English desktop composition is accepted; every approved deviation stays approved; the wardrobe is accepted temporarily and the six accessory artworks remain outstanding.

**The owner reviewed static previews, not playable motion. Motion playback has not been reviewed.** It is mandatory in VI-5 (VI5-3-1…6): the Greeting and Celebrate endings, the split-foot Walk, animation frequency, small-screen rendering, reduced motion and physical-device performance.

FIX-1 is accepted at `7aa7dc5` as the only accepted-test amendment of VI-3; it authorizes no broad relaxation of asset restrictions in VI-4.

## 7. Not done (not authorized)

- No push, merge or deployment.
- No VI-4, VI-4R or VI-5; no wardrobe artwork; no accepted-test edit.
- No new grants, earnings, referral function or checkout redemption.
- No CI rerun or dispatch.

**STOP for ACC-VI-3.**
