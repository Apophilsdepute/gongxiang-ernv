# VI-3A report: mascot runtime

Status: **implemented and verified locally under AUTH-VI-3A (2026-12-09, Beijing time). Committed locally, not pushed. Stopped for ACC-VI-3A-VISUAL; not accepted.**

- **Baseline:** remote `73944a1` (`795416c` plus AUTH-VI-2E-FIX-1 `da11bd4` and its record), pushed once; hosted CI `48241046093` passed (§0).
- **Implementation commit:** `7e1ea38`.
- **Documentation commit:** the one that adds this report and `docs/engineering/vi3a-review/`.
- **Not placed anywhere:** no application screen imports the runtime. The production build is unchanged in behaviour and contains no mascot asset (VI-3B is not authorized).

## 0. Hosted CI for the consolidated push (FIX-1)

Run `48241046093`: push, head `73944a1`, attempt 1, **success**. No rerun or dispatch.

| Job | Result |
|---|---|
| linux `148087905930` | audit 0; Vitest **2642/2642** (148 files, 139.33 s); Playwright **846/846** (826 + the 20 FIX-1 tests), 17.8 min |
| windows-unit `148087905438` | Vitest **2642/2642** (148 files, 697.42 s) |
| windows-e2e-smoke `148087907296` | skipped on push |

- The accepted `m10.spec.ts:252` and `vi2e-me.spec.ts:99` passed on hosted Linux. No unresolved visual regression, so VI-3A continued.
- This passing run resolves none of the fourteen hosted Windows failures or the concurrency findings. They stay as recorded.

## 1. What was built (allowlist, VI_3_T0.md §8)

| File | Content |
|---|---|
| `src/client/mascot/rig.ts` | A line-by-line port of Mascot Studio v0.3. It carries the 13 layers back to front, their parents and pivots, the 9 preset durations and `recommendedPose`. It also ports `motion()` (every amplitude, envelope and expression threshold), the parent chain, `layerActive` (split feet for Walk only), `drawRelaxedArm` (the clip polygon on `fullbod2`) and `drawEffects` (wave lines, stars, "HA!"/"HA", thought bubble, dust). It runs at the studio defaults: speed 1, strength 1, automatic pose and expression, accents on. Nothing is tuned. |
| `src/client/mascot/Mascot.tsx` | The decorative Preact component (§2). |
| `src/client/assets/mascot/*.webp` | The 18 artist originals, byte-identical (§4). |
| `src/client/styles.css` | One mascot block: a fixed 600:617 box, inert. |
| `NOTICE.md` | Lists the 18 files under the existing artist section, with no new attribution wording. It also corrects the VI-1 "Not included" line, which named the mascot. |
| `tests/unit/vi3-mascot-rig.test.ts`, `tests/fixtures/vi3-studio-samples.json` | The rig against 216 samples taken from the studio itself. |
| `tests/unit/vi3-assets.test.ts` | Hashes, formats, no private source, NOTICE. |
| `tests/e2e/vi3a-mascot.spec.ts`, `tests/mascot-harness/` | The runtime in a private harness (§3). |

## 2. Runtime contract

- **Decorative:** `aria-hidden="true"`, no focusable content, `pointer-events: none`, `user-select: none`. It is never above controls: it lays out in place in a fixed box.
- **No state beyond itself:**
  - no application, identity or business state;
  - nothing persisted;
  - no per-frame state update (the time lives in refs; `data-state` changes only on transitions).
- **Assets:**
  - bundled by Vite (local, hashed, offline);
  - decoded once per page and shared;
  - each image's 600 × 617 size is checked.
  - No external request (tested: every non-harness request is refused and recorded; none occurred).
- **Never blank or delayed:** until the images have decoded, the unchanged static original is shown. There is no artificial delay (D-VI-3-3).
- **Static originals** are shown:
  - for `animation="static"` (relaxed `fullbod2` by default; raised `full_body` on request);
  - under `prefers-reduced-motion: reduce`, following the preset's `recommendedPose` with no accent, live-switching both ways;
  - on any image or decode failure (no error surfaces);
  - after `mode="once"` (T0 §4: the static relaxed pose).
- **Loop:**
  - one `requestAnimationFrame` per animated instance; `dt = min(0.05 s, elapsed)`, the studio's own rule;
  - stopped on `document.hidden`, when an `IntersectionObserver` reports the box offscreen, and on unmount, with callbacks cancelled;
  - repeated mounts do not accumulate loops.
- **Exclusion:** one animated mascot per screen; a later instance renders static. The slot is held only while its element is in the document (§3.2). `exclusive={false}` is used only by the review harness.
- **Sizing:**
  - `size` sets the box width in CSS pixels, never wider than its container (`max-width: 100%`), with the aspect fixed at 600:617, so there is no layout shift;
  - the backing store follows `devicePixelRatio`, capped at 2;
  - the drawing surface extends 12 studio units (2 %) beyond each side, unclipped. The full motion, measured unclipped, spans x −4…579 and y 16…600, so only Greeting needs it (§5, D-VI-3A-1).

## 3. Verification (focused; no full regression for this checkpoint)

| Gate | Result |
|---|---|
| Typecheck | pass |
| Build | pass |
| Audit | 0 vulnerabilities |
| `vi3-mascot-rig` + `vi3-assets` | **10/10** |
| `vi3a-mascot.spec.ts` (12 tests × mobile/desktop) | **24/24**, twice in a row |
| Mutation: no `cancelAnimationFrame` on unmount | detected (2 failures) |
| Mutation: reduced motion and visibility ignored | detected (2 failures) |
| Backend, dependencies, CI, accepted tests | unchanged |

The e2e tests cover:
- all 8 animations playing from the 18 originals with no external request;
- inertness and the 600:617 box with its 2 % overhang;
- the container cap and backing size;
- device pixel ratio 2, and 3 capped at 2;
- loop accounting across 20 remounts, with zero frames after unmount;
- offscreen pause and resume; hidden-document pause;
- reduced motion: the correct original for each animation, no frames, live toggle;
- asset failure → fallback, no page error, no frames;
- static originals; once → static relaxed after one 2.8 s Greeting cycle;
- exclusion and its release.

Frame activity is measured by counting `drawImage` calls and `requestAnimationFrame` registrations in the page.

### 3.1 Failed runs and corrections (kept)
- **Rig fixture tolerance:** the first unit run failed at 1e-6. The worst sampled difference was 5.8e-5 canvas units, from the studio's DOMMatrix arithmetic. The rig was then changed to use DOMMatrix where it exists (§5).
- **First e2e run, 6/24 failed:**
  - 4 were harness layout errors: the default `<figure>` margins pushed the eighth mascot offscreen, where it correctly paused, and shrank the container. Corrected in the harness CSS.
  - 2 were a real runtime defect in the remount test: a stale instance could keep the one-animated-mascot slot (`static` instead of `playing`). Corrected in `Mascot.tsx`: the slot counts only while its element is connected, and an effect for a detached root does nothing.
- **Second run, 2/24 failed:** the responsive test, again harness layout (a flex item sized to its content). Corrected with `max-width: 100%` on the harness figure.
- **Asset test:** the first version assumed the extended WebP header; the files are lossless (VP8L). The private-source pattern also matched the numeric fixture. Both are test corrections.

### 3.2 Hosted CI
Not run for VI-3A: it is not pushed.

## 4. Asset integrity
- All 18 files are byte-identical to the verified handoff manifest (SHA-256 below; tested).
- All are lossless WebP, 600 × 617, with alpha.
- No PSD, studio or Brand Lab HTML, motion sheet, archive or JPEG is in `src/` or `tests/` (tested). The only HTML files are `src/client/index.html` and the harness page.

| File | SHA-256 |
|---|---|
| `tortue_bandeau.webp` | `41f06fc46098b183864cd192f394c8cb494b7cca97ce17c0afcd0bb273ddbccb` |
| `tortue_bd.webp` | `12eb1579da7dcf96a478ee47035c2bc7777002ad0cd76f2b6c8fd9097b4a82eb` |
| `tortue_bg.webp` | `e18a6698f2897f9d392d7b99a90858c8a153fafaf3c0303513e93b84a8c55a3f` |
| `tortue_full_body.webp` | `df57dca60039573bcef8fca3189a841458b863477d2ea7868fc5120ec972be1d` |
| `tortue_fullbod2.webp` | `3e50d679bd209b4a6a00ffbef3516c40b5e32af107c917a02b6be521e384fcd9` |
| `tortue_pd.webp` | `5ac5517ffc809115b64e332d8305e0274153515623dc8bfba5b60b28ff842872` |
| `tortue_pg.webp` | `0673387c2a5657e4bc7a63d7f20c3f9c4197e3daf934f7950638674b8e37c85f` |
| `tortue_qcasquette.webp` | `cbeb94b13b4ed7fda8be6b48d1308a23bf0414d3e2624d38cc7fc36e80436e15` |
| `tortue_queue.webp` | `9e4de13e20deb830c53d424e504cb8e609204936f1b8cb83750905d8bbbf8879` |
| `tortue_sac.webp` | `01ee1ba89a03471061c994a8e60f724d0639c0a9bb3c9275c55d7f5513cc4d55` |
| `tortue_shell.webp` | `9065e115634affb00ede7880c2749a5071b35192974a381c4706a6c4c6b0b62b` |
| `tortue_tete.webp` | `40dca72d4e90b88bf6d33cf1ff42a62372b4f621fc79d7fbe141f1f97adc1315` |
| `tortue_v1.webp` | `b3faaf153bdb65d7a79ba81bcc1d5f7e365e111f5af99c291a2542cc923ec8ce` |
| `tortue_v2.webp` | `8fa559cc37f7c5e71c770f369336f410bcae81150e9b84c3c6715ad287670016` |
| `tortue_v3.webp` | `dc94c169ea037e35f148648a61ad0118783872ee4de5b8fb0fb38864f69ffe8c` |
| `tortue_v4.webp` | `009a9f2cc149c48fee32810a9d138b24e57ea33a1c202c875c54cfffa98b1e13` |
| `tortue_ventre.webp` | `43e80ddfebaf352340e3bd3ee3807844d0eeb0d9bf04b9ef5e345bccd9446fa5` |
| `tortue_ventre2.webp` | `40386d03fbd7d5f17eb3970999690837b21fb8ddb89192272d5e97023afce28a` |

## 5. Fidelity to the studio (evidence, not a claim of equivalence)

Measured in Chromium against the private studio file, opened in place; the studio is not committed.

1. **Rig math, sampled:** every layer matrix, face, pose and active-layer set at 216 points (9 presets × 24 phases) matches the studio. The worst matrix difference is 5.8e-5 canvas units, from the pure fallback that the Node tests use.
2. **Rig drawing, pixels:** drawn on a 600 × 617 canvas at the studio's own origin, the port is **bit-identical** to the studio: 9 presets × 48 phases, 0 differing pixels.
   - An earlier double-precision matrix version differed by up to 12–128 levels on a few edge pixels, because sub-1e-4 position differences flip Skia's sub-pixel sampling.
   - Hence the runtime composes with DOMMatrix, as the studio does.
3. **Component, end to end:**
   - the real component at 600 CSS px and device pixel ratio 1 (backing 624 × 617) is stepped frame by frame in 50 ms steps through a full cycle of each animation, with the studio stepped through the same time sequence;
   - frames are compared over the 600 × 617 artwork area (`vi3a-review/fidelity-stats.json`):

| Animation | Frames | Frames with any difference | Most differing pixels in one frame (of 370 200) | Max channel difference |
|---|---:|---:|---:|---:|
| Idle | 97 | 94 | 27 | 2 |
| Blink | 61 | 0 | 0 | 0 |
| Greeting | 57 | 55 | 87 | 25 |
| Celebrate | 53 | 53 | 1155 | 13 |
| Speak | 49 | 46 | 25 | 9 |
| Laugh | 53 | 50 | 81 | 7 |
| Walk | 29 | 26 | 74 | 64 |
| Think | 73 | 71 | 82 | 127 |

These residual differences come only from the 12-unit padding offset (D-VI-3A-1). Shifting every position by 12 changes the floating-point rounding of sub-pixel positions, so the bilinear resampling of the layers and the antialiasing of the accents differ on isolated pixels. The layer order, poses, faces, timing and accents are identical (see the comparison sheets).

At other sizes the browser resamples anyway, as it does when it displays the studio's own canvas scaled by CSS.

## 6. Review materials (`docs/engineering/vi3a-review/`)

| File | What it shows |
|---|---|
| `compare-<animation>.png` (8) | Studio, component and difference (red) at 8 evenly spaced phases of each animation, with per-frame counts. |
| `loop-<animation>.gif` (8) | One full cycle at 20 fps, studio on the left and component on the right, half size. |
| `fidelity-stats.json` | The per-animation figures in §5.3. |
| `reduced-motion.png` | All eight under reduced motion: the unchanged originals (raised for Greeting and Celebrate). |
| `statics.png` | The two originals as the component shows them. |
| `sizes-dpr1.png`, `sizes-dpr2.png` | Celebrate playing at 48, 80, 120, 200 and 360 px. |
| `narrow-375.png` | A 400 px request in a 343 px phone column: capped to the column. |
| `deviation-greeting-margin.png` | The 4-unit overhang that the studio clips, whole in the component. |
| `deviation-once-ending.png` | The last Greeting frame next to the static relaxed original that `once` rests on. |
| `observation-rest-vs-original.png`, `observation-relaxed-arm-seam-zoom.png` | The rig at rest compared with the artist's `fullbod2` (§7, O-2). |

## 7. Deviations and observations (for ACC-VI-3A-VISUAL)

- **D-VI-3A-1, padding (proposed):**
  - the studio clips Greeting's raised hand by 4 units at its left edge; the runtime adds a 12-unit margin on each side, so nothing is clipped (the authorization requires no clipping);
  - consequences: the residual pixel differences in §5.3, which are not visible in the sheets;
  - the T0's fixed 600:617 box is kept, and the drawing surface overhangs it by 2 % on each side.
- **D-VI-3A-2, DOMMatrix:** the rig uses the browser's DOMMatrix where it exists, as the studio does, and a pure equivalent elsewhere. This is a technique choice that gives bit-identical drawing; no formula changes.
- **D-VI-3A-3, private harness under `tests/`:**
  - the T0 allowlist proposed exercising the runtime on the rewards overview, but AUTH-VI-3A authorizes the runtime only, with no placement and no route;
  - the harness (`tests/mascot-harness/`) is built only by the spec, through Vite's API, and served by request interception;
  - it is not part of the application build.
- **D-VI-3A-4, studio-sampled fixture in `tests/fixtures/`:** the T0 named the fixture without a path; it follows the existing `tests/fixtures/` convention.
- **O-1, `once` ending:** per T0 §4, a once-mode Greeting or Celebrate rests on the static **relaxed** original. The raised arm therefore changes to the relaxed one in a single frame at the end (`deviation-once-ending.png`). This affects VI-3B placements; the owner may prefer the raised original or the last frame.
- **O-2, rest pose versus the original:**
  - the studio's relaxed arm is cut from `fullbod2` along a clip polygon;
  - at rest, the rig differs from `fullbod2` on 378 pixels (max 63 levels on white), all along that polygon's edge;
  - it is not visible at ×4 zoom; it is reproduced exactly, as D-VI-3-1 requires;
  - switching between reduced motion (the original) and animation (the rig) therefore changes only those edge pixels.
- **O-3, the artwork itself:**
  - `fullbod2` and `full_body` contain faint marks left of the body;
  - `full_body` has a pale area on the raised arm;
  - both are visible in `reduced-motion.png` and `statics.png`;
  - they are in the original files and were not introduced or altered.
- **O-4, Walk (D-VI-3-3):** reproduced, including the split torso and feet and the dust accents. Its placement is VI-3B and subject to this review.
- **O-5, Laugh and "HA!":** available and verified in the harness (D-VI-3-4, D-VI-3-5); no placement.
- **L-VI-3A-1:** fidelity was measured in Chromium only; other engines may resample differently (VI-5).
- **L-VI-3A-2:** the hidden-document test simulates `document.hidden`; a real tab switch was not exercised.
- **Wardrobe (D-VI-3-2):** nothing generated, drawn or approximated. The six artworks remain outstanding, and the runtime has no `equipped` prop yet (VI-3C).

## 8. Not done (not authorized)
- VI-3B placements;
- VI-3C rewards and wardrobe; wardrobe artwork;
- VI-4, VI-4R and VI-5;
- a push of VI-3A; reruns or dispatches; a merge or any change to `main`; deployment.

**STOP for ACC-VI-3A-VISUAL.**
