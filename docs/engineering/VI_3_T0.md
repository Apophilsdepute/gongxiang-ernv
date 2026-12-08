# VI-3 T0 — Mascot, animation and rewards integration

**Authorization:** AUTH-VI-3-T0 (owner, 2026-12-08, Beijing time). This T0 covers investigation and proposal only. Nothing below authorizes implementation, asset copying into the repository or asset publication. **STOP for AUTH-VI-3.**

**Baseline:** remote `5e3efc6` (the ACC-VI-2E record, from the one authorized consolidated push). The VI-2E commits `6946613`, `41cbe5b`, `3153e27` and `9f31cbd` are preserved.

**Nature of the work:** this integrates creative work the owner has already approved: the artist's mascot and the Mascot Studio v0.3 animations. It is not new mascot design. Nothing is redrawn, recoloured, reinterpreted or regenerated.

## 0. Hosted CI for the consolidated push

The result is recorded in §0.1 once the run has finished. It is not rerun or dispatched, and no timeout, worker or database policy changes.

## 0.1 Result

Run `48159033740` (push, head `5e3efc6`, attempt 1): **failure**. It was not rerun or dispatched.

- **linux:** audit 0; Vitest 2642/2642. Playwright **824/826**: two English mobile overflow failures, the accepted `m10.spec.ts:252` E8 and the new `vi2e-me.spec.ts:99`.
  - Diagnosed read-only: the VI-2E header status badge does not wrap with a wider font (DejaVu Sans gives 400 px at 375 px).
  - Recorded in `VI_2E_REPORT.md` §10, with a proposed one-rule CSS correction for a separate decision (AUTH-VI-2E-FIX-1).
- **windows-unit:** 2640/2642. Two timeouts against explicit 20 000 ms budgets: `m08-migration.test.ts:162` (27 312 ms) and `rw-watermark.test.ts:121` (24 510 ms).
  - This is the **fourteenth hosted Windows failure** (`WINDOWS_CI_STABILIZATION_1.md` §6.3 item 14). L-B2-2 class; the cause is not established.
- **windows-e2e-smoke:** skipped on push.

**Effect on VI-3:** VI-3 adds the mascot to the VI-2E rewards card, so its overflow checks inherit this defect until it is corrected. I recommend deciding AUTH-VI-2E-FIX-1 before or with AUTH-VI-3 (D-VI-3-9).

## 1. Asset and specification inventory (inspected)

**Source.** The owner's private handoff package (archive SHA-256 `d628a600…7ac68`). It is read from a private working copy in the session scratchpad, outside the repository. All 40 `SHA256SUMS.txt` entries verify; the PSD is not in the package (as the owner intended). None of these files is in the repository today, and the only brand files in the repository are the four VI-1 icons.

### 1.1 Mascot source artwork (`mascot/source/`, artist originals)

All 18 files are WebP, **600 × 617 px, RGBA** (transparent), and share one canvas coordinate system: every layer is drawn at (0, 0) at full canvas size.

| File | Bytes | SHA-256 (prefix) | Role in the v0.3 rig |
|---|---:|---|---|
| `tortue_full_body.webp` | 85 848 | `df57dca6…` | full static character, raised pose (reference/fallback) |
| `tortue_fullbod2.webp` | 80 718 | `3e50d679…` | full static character, relaxed pose (fallback; also the source of the relaxed right arm, clipped) |
| `tortue_shell.webp` | 9 130 | `9065e115…` | shell (back) |
| `tortue_queue.webp` | 4 356 | `9e4de13e…` | tail |
| `tortue_bd.webp` | 12 100 | `12eb1579…` | right arm, raised |
| `tortue_bg.webp` | 10 956 | `e18a6698…` | left arm, resting |
| `tortue_pd.webp` | 4 648 | `5ac55170…` | right foot (split-foot walk only) |
| `tortue_pg.webp` | 4 528 | `0673387c…` | left foot (split-foot walk only) |
| `tortue_ventre.webp` | 13 162 | `43e80ddf…` | torso, split (walk) |
| `tortue_ventre2.webp` | 15 960 | `40386d03…` | torso, intact (all other presets) |
| `tortue_sac.webp` | 15 364 | `01ee1ba8…` | bag |
| `tortue_bandeau.webp` | 15 946 | `41f06fc4…` | bandana (base character, not a cosmetic) |
| `tortue_tete.webp` | 12 356 | `40dca72d…` | head |
| `tortue_qcasquette.webp` | 12 974 | `cbeb94b1…` | cap (child of the head; base character, not a cosmetic) |
| `tortue_v1.webp` | 12 262 | `b3faaf15…` | face v1 |
| `tortue_v2.webp` | 10 680 | `8fa559cc…` | face v2 |
| `tortue_v3.webp` | 7 912 | `dc94c169…` | face v3 |
| `tortue_v4.webp` | 5 832 | `009a9f2c…` | face v4 |

The full hashes are in the handoff `SHA256SUMS.txt`. VI-3A would copy them verbatim into a unit test, as VI-1 did for the icons.

### 1.2 Approved specifications (`mascot/approved/`)

- **`qingzhuzhu_mascot_studio_v03.html`** (474 398 B, `c68ce268…`): the executable visual reference.
  - It embeds the 18 WebPs as data URIs, **byte-identical** to the source files (verified).
  - It is not shipped (BRAND_LOCK §1).
  - The rig, as read from the studio code:
    - **Canvas** `W=600, H=617`. Root transform `translate(300+dx, 580+dy) · rotate(lean) · scale(fit·sx, fit·scale) · translate(−300, −580)`.
    - **Layer order** (back to front) and pivots `[id, parent, pivotX, pivotY]`:
      1. shell (373,370)
      2. queue (420,506)
      3. bd (188,316)
      4. pd (224,517)
      5. pg (367,517)
      6. ventre / ventre2 (296,430)
      7. bg (414,299)
      8. sac (265,403)
      9. bandeau (304,330)
      10. tete (307,310), with its children qcasquette (307,139) and face (307,201)
    - **Durations (s):** static 1, idle 4.8, blink 3, greeting 2.8, celebrate 2.6, speaking 2.4, laugh 2.6, walk 1.4, think 3.6.
    - **Motion:** one `motion(preset, u)` function returns, per phase `u ∈ [0,1)`:
      - `dy`, `dx`, `scale`, `sx`, `fit` and `lean`;
      - angles for head, raised arm (`bd`), resting arm (`bg`), cap, tail and feet;
      - the face variant (v1–v4) by phase.
    - **Poses:** `recommendedPose` is raised for greeting and celebrate, relaxed for every other preset. In the relaxed pose the raised arm is replaced by `drawRelaxedArm`, which clips the rectangle (90,267)–(215,432) of `fullbod2`.
    - **Walk** uses the split torso and the two feet in place of `ventre2`.
    - **Accents** (`drawEffects`):
      - greeting: wave lines;
      - celebrate: stars;
      - laugh: the text "HA!";
      - think: a thought bubble;
      - walk: dust.
      - Each fades in and out as `min(1, 12u, 12(1−u))`.
- **`mascot_v03_motion_sheet.jpg`** (501 096 B, `b54cff09…`, 1000 × 1935): a storyboard of four sampled frames per animation. It is a frame reference for verification.

### 1.3 Usage rules (`docs/BRAND_LOCK_AND_HANDOFF.md`)

- **§1:** all eight v0.3 animations are approved. "Keep exact default amplitudes, durations, easing, accents, layer ordering, pivots, expressions and pose choices." Static originals are the fallbacks.
- **§3 Mascot use:**
  - Greeting: welcome.
  - Idle and Blink: occasional welcome and noncritical empty states.
  - Celebrate: only after a confirmed booking or reward redemption, never while pending.
  - Speak: guided demo.
  - Laugh: lighthearted contexts, never failures.
  - Walk: optional noncritical loading, with the experimental split-foot walk "to be checked at runtime"; never delay rendering.
  - Think: noncritical exploratory or empty states.
  - **No mascot** in emergency, STOP, consent, payment authorization, sanctions, moderation, appeals or disputes.
  - No constant or duplicate animation; one-shot where appropriate; reduced motion; pause offscreen; decorative mascot `aria-hidden`.
- **§4:** artist credit terms for real operation are unconfirmed. This package does not authorize rewards mechanics. Rewards were since accepted separately as RW-B1…B3; they are not changed here.

### 1.4 Publication status

- OD-VI-ASSETS (2026-12-08) closed the publication and attribution gate for the approved runtime assets and their authorized derivatives.
- `NOTICE.md` already allows approved mascot assets to be added during visual integration, under the existing attribution notice. No wording is invented.
- The studio HTML, the motion sheet, the Brand Lab, the PSD and the handoff archive stay outside the repository.
- The 18 WebPs would be published only after AUTH-VI-3, and only in the group that needs them (VI-3A).

## 2. Missing assets (genuine gaps)

| Gap | Purpose | Status |
|---|---|---|
| **Wardrobe artwork** for `flower` (hand), `scarf` (neck), `cap` (head), `shell` (shell), `lv5_medal` (neck) and `lv7_hat` (head) | Showing purchased or equipped cosmetics *on* the mascot, and in the shop and wardrobe | **Absent.** No file in the handoff depicts any rewards cosmetic. The character's own cap (`qcasquette`) and bandana (`bandeau`) are base layers, not cosmetics, and must not be relabelled as the `cap` item. Not generated or drawn (owner decision D-VI-3-2). |
| **Artist-approved rig coordinates** | The exact pivots | The studio itself labels its pivots "initial estimates, not artist-approved rig coordinates", while BRAND_LOCK §1 says to keep the exact pivots. The studio values would be reproduced as they are (D-VI-3-1). |
| Per-cosmetic anchor points (slot positions on the rig) | Placing accessory art on the head, neck, hand or shell | Absent; this depends on the wardrobe artwork. |
| Reduced-motion stills per context | A static alternative | **Not missing:** the static originals `full_body` (raised) and `fullbod2` (relaxed) are the approved fallbacks. |

## 3. Runtime architecture (proposed, VI-3A)

- **`src/client/mascot/rig.ts`:** a pure, framework-free module. It is a line-by-line port of the studio's data (layers, parents, pivots, durations, `recommendedPose`) and its `motion()` and `drawEffects()` math. There is no new formula and no tuning.
  - Unit-tested against values sampled from the studio. The sampler is a one-off scratchpad script that evaluates the studio's own functions; its outputs are committed as a JSON fixture.
- **`src/client/mascot/Mascot.tsx`:** a Preact component that draws onto a `<canvas>`, sized responsively by CSS. Its backing store is scaled by `devicePixelRatio`, capped at 2.
  - Props: `animation` (one of the 8), `mode` (`once` | `loop`), `size`, and an optional `equipped` (§6, VI-3C).
  - `aria-hidden="true"`, `pointer-events: none`, never focusable, never placed over controls.
  - One `requestAnimationFrame` loop per instance. It is stopped on unmount, on `document.hidden`, and when an `IntersectionObserver` reports the canvas offscreen.
  - **No new dependency** and no animation library: Canvas 2D is the studio's own technique, so composition and occlusion match it exactly.
- **Assets:** the 18 WebPs, byte-identical, in `src/client/assets/mascot/`, imported through Vite (hashed, local, offline). Images are decoded once and shared across instances. Until they have decoded, the static fallback `<img>` is shown, so rendering is never delayed.
- **Reduced motion** (`prefers-reduced-motion: reduce`): no canvas loop. The component renders the original static `<img>`: `fullbod2` (relaxed) or `full_body` (raised), following the preset's `recommendedPose`. No accent is shown.
- **Fallback on any error** (an image or decode failure, or no canvas): the same static `<img>`, or nothing. A mascot failure never surfaces as an error to the user.
- **Mutual exclusion:** at most one animated mascot per screen. A tiny registry keeps the first mounted instance; any later one renders static.

## 4. The eight animations (mapping)

| v0.3 preset | Duration | Pose | Layers / face | Accent | Proposed use | Mode |
|---|---:|---|---|---|---|---|
| Idle | 4.8 s | relaxed | intact torso; face by phase | — | community hero; rewards overview | loop, paused offscreen |
| Blink | 3 s | relaxed | face cycle | — | noncritical empty states (rewards notices, owned list) | loop, paused offscreen |
| Greeting | 2.8 s | **raised** | `bd` raised arm | wave lines | 演示入口 welcome; first open of the rewards screen per identity in a session | once, then rest on the static relaxed pose |
| Celebrate | 2.6 s | **raised** | `bd` | stars | after an **authoritative** 2xx for a shop purchase or an equip (§7) | once |
| Speak | 2.4 s | relaxed | mouth cycle v1–v4 | — | the guided-demo panel (presentation mode only) | loop while visible |
| Laugh | 2.6 s | relaxed | — | "HA!" (D-VI-3-4) | none proposed in VI-3 unless the owner names a context (D-VI-3-5) | — |
| Walk | 1.4 s | relaxed, split feet | `ventre` + `pd` + `pg` | dust | the noncritical rewards loading placeholder only, after a 400 ms delay; never blocks content (D-VI-3-3) | loop until loaded |
| Think | 3.6 s | relaxed | — | thought bubble | discovery "no results" and empty favourites | loop, paused offscreen |

Every transform value, duration, accent and pose choice comes from the studio unchanged. There are no new movements or expressions.

## 5. Placement and trigger matrix

**Allowed (proposed):**

| Context | Screen | Animation | Trigger |
|---|---|---|---|
| Rewards card (VI-2E slot `vi2e-mascot-slot`) | 我的 | static relaxed, or Idle | on render; no request (the D-VI-2E-4 card stays figure-free) |
| Rewards overview | `#/rewards` | Greeting once, then Idle | on first render after `/api/rewards/me` loads |
| Purchase or equip success | `#/rewards` | Celebrate once | only after the server's 2xx response for that operation, identity and generation |
| Rewards loading | `#/rewards` | Walk (delayed) | only while the first GET is pending and longer than 400 ms |
| Rewards empty states | owned, notices | Blink | on render |
| Community hero | 社区 | Idle (small, beside the slogan) | on render |
| Discovery empty result / favourites empty | 发现, 收藏 | Think | on render |
| Demo welcome | 演示入口 | Greeting once | on render |
| Guided-demo panel | presentation mode | Speak | while visible |

**Excluded (enforced by test):**
- emergency, STOP and the visit sheet's safety actions;
- arrival consent and media authorization;
- payment and checkout, and the order, booking and negotiation screens;
- restriction banners, enforcement, appeals and disputes;
- moderation (审核, 社区审核, 消息举报审核) and OPS;
- error and failure states, and any pending or uncertain outcome.

## 6. Rewards and wardrobe proposals (VI-3C)

- **Overview:**
  - the mascot (equipped cosmetics, §6.1) above the existing level name and progress, the points versus growth explanation, the goal and the referral code;
  - restyled cards on the VI-1 tokens;
  - every `rw-*` test ID, value and string kept.
- **Points and growth:** two labelled meters. Values come only from `RewardsMe` (`balance`, `growth`, `next_threshold`) via the existing `levelProgress`; nothing is computed or invented.
- **Level progression:** the seven localized level names (`LEVEL_NAMES`), with the current level highlighted. Thresholds come from `LEVEL_THRESHOLDS`, which is already exported. Display only.
- **Shop:** coupon and cosmetic cards with the existing prices and eligibility (`COUPONS`, `COSMETICS`, the disabled states). The buy button keeps its synchronous guard and its server-only confirmation.
- **Coupon wallet:**
  - individual expiry and status, unchanged;
  - the informational suggestion and its opt-out, unchanged;
  - no checkout redemption.
- **Wardrobe:** slot cards (head, neck, hand, shell). Equip and unequip work as today. A **preview** (selecting an owned item shows it on a separate "preview" mascot) is labelled 预览 / Preview, distinct from 已穿戴 / Equipped. The preview never calls equip and never changes `equipped`.
- **Notices and achievements:** the existing journal, read cursor and read-all; restyled rows with the existing kinds. No new achievement concept.

### 6.1 Cosmetics on the mascot without artwork

Until artist artwork exists (D-VI-3-2), the mascot is drawn **without** any cosmetic. Each equipped slot is shown as a text chip beside the figure (e.g. 已穿戴：小花 / Equipped: Flower), and the wardrobe keeps its existing neutral placeholders (`rw.placeholder`). Nothing is drawn onto the character.

## 7. Existing rewards contracts and invariants (preserved)

- **API:**
  - `GET /api/rewards/me` is a pure read.
  - `POST /api/rewards/sync | shop | equip | read` and `PUT /api/rewards/settings` go through `liveIdentity`: `X-Expected-Generation` plus `expected_viewer`, a UUIDv4 `client_id`, and revalidation inside the transaction. Errors are `{error, viewer[, field]}`.
- **Domain (`src/domain/rewards.ts`, unchanged):**
  - `EARN`; `DAILY_CAP`; milestones; `LEVEL_THRESHOLDS` [0, 500, 1500, 3500, 7500, 15000, 30000]; `LEVEL_NAMES`;
  - `COUPONS` (500/250 … 5000/2500, 90 days); `COSMETICS` (flower 200, scarf 300, cap 400, shell 600); `LEVEL_EXCLUSIVES` (lv5_medal, lv7_hat); `SLOTS`.
- **Client:**
  - one sync on open (D-RW-B2-3);
  - the opt-out held in memory per identity (D-RW-B2-2);
  - the poll through `useM9Live`;
  - stale completions discarded on an identity change.
- **Invariants for VI-3:**
  - the mascot reads `equipped` from the latest authoritative `RewardsMe` only;
  - no grant, purchase or equip is driven by animation or client state;
  - Celebrate fires only on the server's confirmed success for the same identity generation, never optimistically and never after an identity change;
  - no new earning or grant;
  - the referral journey stays a labelled static panel;
  - no coupon checkout redemption;
  - the social level badge (`LevelBadge`) and its visibility setting are unchanged;
  - the presentation dataset is unchanged.

## 8. Allowlists

**VI-3A (mascot runtime):**
- new `src/client/mascot/rig.ts`, `Mascot.tsx`, and `src/client/assets/mascot/*.webp` (the 18 originals, byte-identical);
- `src/client/styles.css` (a mascot block);
- `NOTICE.md` (list the mascot files under the existing artist section; no new wording);
- new `tests/unit/vi3-mascot-rig.test.ts` (studio-sampled fixture), `tests/unit/vi3-assets.test.ts` (hashes; no PSD, studio or sheet in `src/`) and `tests/e2e/vi3a-mascot.spec.ts`, which exercises the runtime on the rewards overview, the first placement (no test-only route is added);
- docs.

**VI-3B (application integration):**
- `Community.tsx` (hero), `meViews.tsx` (the slot), `Discover.tsx` and `Favorites.tsx` (empty states), `Demo.tsx` (the welcome), `styles.css`, `i18n.ts` (alternative-text keys only if a visible label is needed);
- new `tests/e2e/vi3b-placement.spec.ts`, including the exclusion checks over the screens in §5.

**VI-3C (rewards and wardrobe):**
- `Rewards.tsx`, `src/client/rewards.ts` (display helpers only), `styles.css`, `i18n.ts` (new `vi3.*` keys);
- new `tests/e2e/vi3c-rewards.spec.ts`.
- **Not** `src/domain/rewards.ts`, `src/store/rewards.ts` or `src/server/**`.

**VI-3D (verification):**
- docs: `VI_3_REPORT.md`, `vi3-screenshots/`, the status files.

**Excluded everywhere:**
- the server, store, domain, schema, migrations, fixtures and presentation dataset;
- dependencies, CI and accepted tests;
- VI-4, VI-4R and VI-5.

## 9. Verification and visual review criteria

- **Fidelity:**
  - per animation, render the component and the studio offscreen at the same phases (the motion sheet's four frames, plus eight evenly spaced phases);
  - compare pixels at 600 × 617, with a tolerance for canvas antialiasing only;
  - report every difference;
  - check the 18 asset hashes.
- **Animation correctness:** the rig unit fixture (durations, pose per preset, layer order, the split-foot swap for walk only, face variant per phase, accent fade).
- **Performance:**
  - one rAF loop per animated instance and at most one animated instance per screen;
  - the loop stops when hidden, offscreen or unmounted (checked through a frame counter in tests);
  - no layout shift (fixed aspect box 600:617).
- **Accessibility:**
  - `aria-hidden`; not focusable; no pointer interception;
  - reduced motion gives the static original with no rAF;
  - controls stay at 48 px and are never covered.
- **Identity isolation:** Celebrate and equipped state are discarded or refreshed on an identity change (a persona switch mid-purchase).
- **Rewards regression:**
  - `rw.spec.ts`, `rw-b3.spec.ts` and every accepted test pass unchanged;
  - the purchase stays idempotent (double tap → one request);
  - no celebration on failure or on a 409.
- **Exclusions:** no mascot element on any screen listed in §5.
- **Full gates:** typecheck, build, audit 0, Vitest 2642 plus new, Playwright 826 plus new. Screenshots zh/en × 375/1280.

### 9.1 VI-3A visual approval gate (proposed)

After VI-3A, I stop before VI-3B with:
- the side-by-side frame comparison sheet (studio versus component, all eight presets);
- a short recording or frame strip of each loop;
- the reduced-motion stills.

The owner approves fidelity (**ACC-VI-3A-VISUAL**) before any placement in application screens.

## 10. Owner decisions

1. **D-VI-3-1 (pivots):** the studio marks its pivots as estimates, while BRAND_LOCK says to keep them exact. **Proposal:** reproduce the studio values exactly, as the approved v0.3 behaviour, with no adjustment.
2. **D-VI-3-2 (wardrobe artwork gap):** there is no artwork for the six cosmetics. **Proposal:** text chips plus the existing neutral placeholders (§6.1) until the artist supplies artwork under a separate approval. Nothing is generated or drawn.
3. **D-VI-3-3 (split-foot walk):** it is approved visually, "check at runtime". **Proposal:** use it only for the delayed rewards loading state and include it in the ACC-VI-3A-VISUAL review; if it is rejected, omit Walk.
4. **D-VI-3-4 (accent text "HA!"):** it is part of the approved Laugh accent. **Proposal:** keep it exactly as drawn in both languages (decorative, `aria-hidden`).
5. **D-VI-3-5 (Laugh placement):** BRAND_LOCK names only "lighthearted community or promotional contexts". **Proposal:** no Laugh placement in VI-3 unless the owner names one.
6. **D-VI-3-6 (Greeting frequency):** **Proposal:** once per identity per session on the rewards screen, and once on the demo entry; never repeated on re-render.
7. **D-VI-3-7 (groups):** VI-3A, then the visual gate, then VI-3B and VI-3C (one group or two), then VI-3D with one full suite and one ACC-VI-3.
8. **D-VI-3-8 (mascot on 我的):** **Proposal:** the VI-2E rewards card slot gets the static relaxed figure (no loop), so 我的 stays calm and figure-free.

9. **D-VI-3-9 (the hosted overflow finding):** VI-3 placements on 我的 would sit next to the defective VI-2E badge. **Proposal:** authorize AUTH-VI-2E-FIX-1 (§0.1) first, or together with AUTH-VI-3. VI-3's new overflow tests also force a wide fallback font.

**STOP for AUTH-VI-3.** No mascot runtime, no asset copying or publication, and no VI-3 application change before approval.
