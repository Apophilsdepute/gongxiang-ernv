# VI-4 T0 — Photography, avatars and media

Status: **T0 only (AUTH-VI-4-T0, 2026-12-09, Beijing time). No implementation, no asset generation, no asset publication.** STOP for AUTH-VI-4.

Baseline: `de36743` (ACC-VI-3 record), pushed under the single authorized consolidated push. Every VI-1 and VI-3 asset protection is unchanged.

## 1. What actually exists (files inspected, not filenames)

I searched this session's whole container (the repository, the private handoff copy, the private design reference and the scratchpad) for JPEG, PNG, WebP, AVIF, MP4, SVG and archive files outside `node_modules` and the system directories.

| Source | Photographs or portraits? |
|---|---|
| Repository `src/` | **None.** Only the 4 brand icons (VI-1) and the 18 mascot WebPs (VI-3). |
| Repository media catalogue `src/domain/media-catalog.ts` | **10 original synthetic SVG illustrations**, served server-side only. No photographs. |
| Private brand handoff (`SHA256 d628a600…7ac68`) | **None.** Brand icons, lockups, Brand Lab, tokens, the mascot and its studio. `BRAND_LOCK_AND_HANDOFF.md` §4 says: *"OD-M9-42 remains open. Do not add third-party photos or portray real people as fictional demo users until rights, consent, provenance and allowed use are documented. Use neutral labelled placeholders meanwhile."* |
| Brand Lab v1.2 (inside the handoff) | 5 embedded images: the lockups and the master icon (already inventoried in VI-1), plus 2 decorative banner WebPs. No people. |
| **Private design reference `Design_Reference_v0.7.html` (DESIGN-007D)** | **28 embedded images in an `ASSETS` map: 3 old brand variants and 25 photographs.** This is the only photo bank found in the session. |

No other photo bank, persona portrait set, video poster set or provenance record was found. **In particular, no document records who made the 25 photographs, how, under what licence, or whether any depicts a real person.**

### 1.1 The 28 images in the design reference (decoded and hashed; contact sheet sent privately, not committed)

| Ref | Key in `ASSETS` | Pixels | Type | Bytes | SHA-256 |
|---|---|---|---|---|---|
| R00 | `logo` | 600×173 | jpg | 23,539 | `ccacd83f525f0633801fd09063efd3fdb4ccd47d004a9db74a6e9deaed9c6bb0` |
| R01 | `mascot` | 387×500 | jpg | 48,975 | `07df749b134de3e1dadf52b1cf7cdebe92a5ace12c31e193fa0f89109301d76a` |
| R02 | `icon` | 350×343 | jpg | 30,493 | `5ecb5f84e3bd5c1303faaad0225e70dd80492e4843b8bc4350d4efc69a473133` |
| R03 | `selfie` | 960×1200 | webp | 232,532 | `42f9f528c9f1f209dbc78e7e3122ff385c3af8657d155861cba12e8c3c8073b6` |
| R04 | `other` | 1200×900 | webp | 443,958 | `62b85f05a202b00b0ff509f5ef15535f966f3f3251c4ab8dff4445160f7c290d` |
| R05 | `cooking` | 1200×900 | webp | 177,282 | `67867eed29d6c938a1481bc2253a89493515aadd5697188b79d7051d08907def` |
| R06 | `walk` | 1200×800 | webp | 238,358 | `55ec165dcd41d91942b05b64827099b8b6f250f7b2be689881368e6f04a3b7be` |
| R07 | `event` | 1200×800 | webp | 255,656 | `938b620a3e89ff081dbf0d99726698c78aba50c23ba754db6dda478be6cda157` |
| R08 | `history` | 900×1200 | webp | 225,302 | `1d1e4bcfda1e78bd258ce2c58de66fddce4ebb0421b3848b5c2c31a27c2d6b2c` |
| R09 | `tablet` | 1200×800 | webp | 92,030 | `f289d3d7a2877d0508417ccf32154c47ca9fc587eb43025050d87f67535c0ae0` |
| R10 | `grocery_alt` | 1200×800 | webp | 197,522 | `fc443d0abc7ea3972b3f752870e44576a7cb89d9cd935e15b621b41227dfcfe8` |
| R11 | `chess` | 1200×675 | webp | 156,996 | `553401f507f198d359779e8f8b450852d5077908a6c5d2f87d5042fdf7bc29a4` |
| R12 | `park` | 1200×800 | webp | 450,134 | `93be3e8e4728b7b0f650f5b1016d8e9f42a819ed1cb6e67f2c60fc0a2ab3fcc7` |
| R13 | `taichi` | 1200×800 | webp | 240,192 | `75d32e5fb8d883eb570baa1fcab431598fdadfa29525974e866f3f052da65464` |
| R14 | `phone_story` | 900×1200 | webp | 185,008 | `0c35d6ea171799d014b8958cf3c3cd2f0740841186ac80c278f9ffffc48277ef` |
| R15 | `books` | 800×600 | webp | 112,830 | `95f3a316a1e7a20e4803fa873c8b09053c6c4a23da1afa4be5d8f4265cbb2ed2` |
| R16 | `tea` | 1200×901 | webp | 90,074 | `aeb48348c2fde27372433c331dbc8d4f72aebda23bae2ebdf3ed45bc317f7971` |
| R17 | `phone` | 1079×860 | webp | 128,702 | `677d56778f2f37dc0c9698f9f69ff1c0d8c4e8df3f8f5f6e4c3262c805aa5981` |
| R18 | `market` | 1200×796 | webp | 165,820 | `87004b2de978cde7ab7946f11c34208dabdfa5284ce60aded5444908d2ea5c86` |
| R19 | `board` | 1200×800 | webp | 129,704 | `a902ce763da97eb37677fdecf35dad69dd9efb19680bb9f13fac5a19fb47ba57` |
| R20 | `lin` | 640×427 | webp | 29,868 | `a762cccd7472b47e65ac9fdcf054aabbb23123c4280b41d1ba83bf0af65895b2` |
| R21 | `grocery` | 1200×800 | webp | 198,972 | `23ecfe41d9f7cfba05051d52c32052eea808c472678c1ad8d1a7c351b67e2247` |
| R22 | `chen` | 640×427 | webp | 43,980 | `587f826a13b685a861c498da09aedfbbfb9577e68e05e424c2b734813e4af44e` |
| R23 | `li` | 370×495 | webp | 14,108 | `6418b2a0d65a63cd06d27ac6822e79d1f78a9ef601ec937cf265113beb339ae1` |
| R24 | `grandma` | 640×427 | webp | 56,394 | `c8d54dafc3b70709557ac13cb71947ebd7a33802f6955b8ec3fbf51f7e681a81` |
| R25 | `wangayi` | 323×497 | webp | 37,580 | `1b27ee34f121655b41bdb8c89c786fe87721d8232fe6bcdfbef239d779710ecc` |
| R26 | `talk` | 368×508 | webp | 29,508 | `6713199df142eaf9169abd4d9089767971d6c6d738f69c4e65108614da4d1d1c` |
| R27 | `reading` | 461×508 | webp | 43,224 | `09ddbcd75be13e7bae16a5463ddd5e163e1f0f6a4f533fac910df9b34233c922` |

What the images show (from viewing them):

- **R00–R02:** an older logo, an older mascot variant and an older icon. **They are not the approved brand or the artist's mascot; excluded.**
- **R03, R05–R07, R09–R11, R13, R14, R18, R20–R27:** photorealistic people, most with clearly visible faces.
- **R04, R12, R15–R17, R19:** scenes or objects with no visible face.
- **Observations that bear on provenance:**
  - R05 (cooking) has a **pixelated face**, which suggests a real photograph.
  - R08 (history) looks like an **old studio portrait photograph**.
  - R03 (selfie) shows framed portraits of further people in the background.
  - R10 and R21 are the same scene in two versions.
  - R11 and R19 show **xiangqi (Chinese chess), not mahjong**.

## 2. Missing assets

| Need | Status |
|---|---|
| **Provenance, licence and consent record for any photograph** (OD-M9-42) | **Missing. This blocks every photograph and portrait below.** |
| Portrait for 小周 (`p-zhou`) | None. |
| Portraits for the two moderators | None. Not needed: the moderator and OPS screens stay neutral (BRAND_LOCK). |
| Mahjong cover (`mahjong` is an order and profile activity) | None. R11 and R19 are xiangqi. |
| Video posters | None. The catalogue's two video entries (square dance; tai chi with `r-wang`) have only synthetic SVGs. R13 (tai chi, black and white, two people) is a photo, not a poster. |
| Equivalents for catalogue scenes: calligraphy, autumn leaves, lakeside | None. Garden ≈ R04; tea ≈ R16; park walk ≈ R06/R12; mahjong missing. |
| The six wardrobe accessory artworks | Outstanding (VI-3; separate creative deliverable, not VI-4). |

## 3. Proposed mappings (contingent on §6 D1; nothing is wired)

### 3.1 Persona → avatar

| Persona | Kind | Candidate | Proposal |
|---|---|---|---|
| 王阿姨 `p-wang` | account (also recipient `r-wang`) | R25 | Community and own dashboard only. |
| 李女士 `p-li-daughter` | account (family manager) | R23 | Community and own dashboard only. |
| 李奶奶 `p-li-recipient` | **accountless recipient** | R24 | **Not shown anywhere new** (rule F: no portraits of accountless recipients on new public surfaces). |
| 小陈 `p-chen` | companion student | R22 | Community and own dashboard. **Not** on the companion profile (§4.2). |
| 小周 `p-zhou` | companion student | — | Missing: initial fallback. |
| 小林 `p-community` | community member | R20 | Community and own dashboard. |
| 赵老师 / 孙老师 (moderators) | account | — | Initial fallback; neutral screens. |

### 3.2 Activity → cover (decorative, never the actual visit)

| Activity | Candidate | Note |
|---|---|---|
| `chat` | R26 talk | |
| `mahjong` | — | Missing (R11 and R19 are xiangqi). |
| `park_walk` | R12 park (no people) | R06 shows people. |
| `smartphone` | R17 phone (no people) | R09 and R14 show people. |
| `reading` | R15 books (no people) | R27 shows people. |
| `errand` | R18 market (crowd, faces small) | R10 and R21 show people. |

For covers I recommend **people-free images** (R12, R17, R15, R16, R04, R19). A cover showing an older person next to a young person could be read as the actual requester, recipient or companion.

### 3.3 Existing media id → image (a variant swap under the same id; §5)

| Catalogue id | Kind | Depicts | Candidate |
|---|---|---|---|
| `ma-1a2b3c4d5e6f7081` park walk | photo | `r-wang` | R06 (two people) — **identity mismatch risk**: R06 shows a man, `r-wang` is 王阿姨 |
| `ma-2b3c4d5e6f708192` mahjong | photo | `r-wang` | — missing |
| `ma-3c4d5e6f708192a3` tea | photo | `r-li` | R16 shows no person, but the entry is flagged identifiable (`r-li`): **kind and depiction would disagree** |
| `ma-4d5e6f708192a3b4` garden | photo | `r-li` | R04 has no person: the same disagreement |
| `ma-5e6f708192a3b4c5` lakeside | photo | nobody | — missing (R12 is a park) |
| `ma-6f708192a3b4c5d6` cooking dishes | photo | nobody | R05 shows a person (pixelated face): **not substantively equivalent** |
| `ma-708192a3b4c5d6e7` autumn leaves | photo | nobody | — missing |
| `ma-8192a3b4c5d6e7f8` calligraphy | photo | nobody | — missing |
| `ma-92a3b4c5d6e7f809` square-dance poster | video | nobody | — missing |
| `ma-a3b4c5d6e7f8091a` tai chi poster | video | `r-wang` | R13 shows two other people: mismatch |

**Conclusion:** none of the 10 catalogue entries has a substantively equivalent photograph under the catalogue's own swap rule (same kind, same identifiability and subjects, same depicted scene). Final clarification 3 of M09 requires that equivalence, so **no catalogue swap is proposed with the available images.**

## 4. Screen placement and visual treatment (proposal)

### 4.1 Placement

| Screen | Proposal | Contract it relies on |
|---|---|---|
| Community feed and post detail | Author avatar (§3.1) in place of the initial disc. Post media unchanged (authorized catalogue SVGs). | The author projection already returns `handle` and `display_name`. |
| Community member profile | The same author avatar. | The same projection. |
| Discovery cards and companion profiles | Activity cover (§3.2), labelled 示意图 / Illustration. **No portrait** (§4.2). | Activities are already public. |
| Request details | Activity cover only; never a portrait of the requester or recipient. | `category` is already shown. |
| Personal dashboard (我的) | The viewer's own avatar. | The viewer's own session. |
| Conversation inbox and social conversations | The counterpart's avatar in **social** threads only. | Social threads show the member identity. |
| Booking threads | **Unchanged: calendar avatars** (no authorization contract discloses a portrait there). | — |
| Favourites | The same as companion cards: cover, no portrait. | — |
| Media selection and authorization | Unchanged (authorized catalogue items). | Unchanged consent semantics. |

**Treatment:**
- Avatars are 40–48 px circles with `object-fit: cover`. A portrait is the only exception to the no-cropping rule, because avatars are inherently cropped; I need your confirmation (D5).
- Covers keep their natural aspect ratio with no cropping, using a reserved `aspect-ratio` box.
- The initial disc is kept as the fallback whenever a portrait is missing, fails to load or is not permitted.

### 4.2 Identity-isolation finding

Companion profiles deliberately use **public aliases distinct from persona names** (OD-M4-8; D-VI-2B-2: avatars derived from the alias only). For example, 小陈 appears as 晨光同学.

If the same portrait appeared on 小陈's community posts and on 晨光同学's companion profile, the alias would be linked to the persona. **That would break an accepted privacy design.** So I propose no portraits on companion cards, companion profiles or favourites. Consistent identity applies only within the surfaces that already show the persona's display name.

## 5. Media authorization and serving analysis

| Class | Examples | Today | Serving in VI-4 |
|---|---|---|---|
| 1. Decorative static illustrations and activity covers | §3.2 | — | A client-bundled static file (Vite asset) is acceptable: it is not consent-governed, so it needs no access check. It must never depict, or be captioned as, a specific requester, recipient or visit. |
| 2. Fictional persona avatars | §3.1 | Initial discs | A client-bundled static file is acceptable **only** for account personas, and only on surfaces that already show that persona's display name (§4.2). **Never for `r-li` / 李奶奶.** |
| 3. Consent-governed community media | the 10 catalogue ids | Server-only inline SVG via `GET /api/media/:id`, with live authorization on every request | **Must stay server-only.** No frontend import, static URL or alternative route. A photographic variant needs a **bounded server change**: `MediaVariant.source` holds only `inline_svg`, and the route returns that string. Bundling a server-only file needs a `source.file` form plus a read in `media.ts`. **Not proposed now** (§3.3); not authorized. |
| 4. Simulated video posters | the 2 video ids | Synthetic SVG labelled 模拟视频 · 无真实播放 | Unchanged; never shown as playable. |

**Accepted tests that a class-3 swap would hit:**
- `tests/integration/m09-media-auth.test.ts:169` expects `content-type: image/svg+xml`.
- `tests/unit/m09-domain.test.ts:211` reads `variant.source.inline_svg`.

A swap would need exact amendments, separately approved. None is proposed.

**Asset-security tests that VI-4 files would hit:**
- `vi1-assets.test.ts` forbids every `.webp` under `src/`, except the 18 exact VI-3A paths.
- Any approved VI-4 WebP would need **an exact-path amendment** (each path and its SHA-256, as in FIX-1), proposed for separate approval. A JPEG is not caught by that predicate, but I would still add every file to the hash manifest.
- No directory or extension exemption.

## 6. Genuine owner decisions

1. **D1 — Provenance, rights and consent of the 25 photographs (OD-M9-42; BRAND_LOCK §4).**
   - No record exists in this session. R05's pixelated face and R08's archival look suggest that at least some could be real photographs of real people.
   - **Until you document their source, licence and model consent (or that they are wholly generated and depict no real person), none can be published**, and VI-4 can deliver only the fallback-preserving structure with the existing synthetic material.
   - Alternatively, choose a new photo source; I do not generate or source photographs without authorization.
2. **D2 — Which images, if D1 is resolved.** I propose:
   - avatars R25, R23, R22, R20;
   - people-free covers R12, R17, R15 and R18 (or R16 and R04).
   - Excluded: R00–R02, R03, R05, R08, R24, and duplicate R10.
3. **D3 — 小周 and mahjong.** Keep the initial fallback and no mahjong cover, or supply additional artwork.
4. **D4 — Companion surfaces.** Confirm no portraits on companion cards and profiles (§4.2), or decide to accept the alias linkage (not recommended).
5. **D5 — Avatar cropping.** Confirm circular `object-fit: cover` for portraits as the only exception to the no-cropping rule.
6. **D6 — Catalogue media.** Confirm that the 10 consent-governed catalogue items stay synthetic SVGs in VI-4, because no available image is substantively equivalent. Alternatively, commission equivalents and authorize the bounded `source.file` server change and the two exact test amendments.
7. **D7 — The exact-path amendment of `vi1-assets.test.ts`** for the approved VI-4 files, if any.

## 7. Exact proposed file allowlist for VI-4 (if D1–D7 allow photographs)

- New `src/client/assets/photos/<name>.webp`: only the files you approve in D2, byte-identical to the hashes in §1.1. No re-encoding without approval.
- `src/client/media.ts` (new): a static manifest (persona id → avatar import; activity → cover import) and the alt texts. It never imports or references catalogue media.
- Shared avatar component: replace the initial discs in `screens/messagingViews.tsx` (`ThreadAvatar`), `Community.tsx`, `PostDetail.tsx` and `meViews.tsx`, with the initial as the fallback.
- Covers: `discoverViews.tsx`, `Listing.tsx` (request detail) and `Companion.tsx` (cover only).
- `i18n.ts`: new `vi4.*` alt texts and the 示意图 / Illustration label.
- `styles.css`.
- Tests:
  - a new `tests/unit/vi4-assets.test.ts` (hash manifest);
  - a new `tests/e2e/vi4-media.spec.ts`;
  - the D7 exact-path amendment to `tests/unit/vi1-assets.test.ts`, if approved.
- Docs: `VI_4_REPORT.md`, screenshots, `NOTICE.md` (only with the attribution wording you supply), and the status files.
- **Excluded:**
  - the server, store, domain (including `media-catalog.ts`), schema, fixtures and the presentation dataset;
  - dependencies and CI;
  - booking-thread avatars;
  - the mascot.

## 8. Verification and performance criteria

- **Integrity:** every published file is byte-identical to an approved SHA-256. No file outside the manifest is under `src/`.
- **Loading:**
  - covers: `loading="lazy"` and `decoding="async"`, with explicit `width`/`height` or an `aspect-ratio` box so there is no layout shift;
  - avatars: fixed size;
  - files under 250 KB each, ideally smaller. The 1200 px images are about 2.8 times the 430 px frame at DPR 2 (860 px), so derivatives would be smaller but need approval because they are re-encodings.
- **Fallbacks:** the initial disc on a missing or failed avatar (`onError`); no cover rather than a broken image. Tested by blocking the image route in Playwright.
- **Privacy tests:**
  - no portrait on companion cards, companion profiles, favourites, booking threads, moderator and OPS screens, or anywhere for 李奶奶;
  - no catalogue asset is reachable except through `/api/media/:id`; the accepted M09 media tests stay unchanged;
  - an identity change discards stale avatars.
- **Accessibility:** avatars `alt=""` next to a visible name (decorative); covers labelled as illustrations; reduced motion unaffected.
- **Regression:** typecheck, build, audit 0; full Vitest and Playwright with every accepted test unchanged; zh/en × 375/1280 screenshots.
- **Performance:** the total photo payload on first load of each screen is under 300 KB at 375 px, measured from the network log.

## 9. Hosted CI for the consolidated ACC-VI-3 push

Run `48259157413` (push, head `de36743`, attempt 1): **failure.** Not rerun or dispatched.

- **linux** (job `148148310584`): **success.** Audit 0; Vitest 2659/2659 (101.36 s); Playwright **922/922** (19.6 min).
- **windows-unit** (job `148148310452`): **failure, 2658/2659** (150/151 files, 683.34 s): the **fifteenth hosted Windows failure** (`WINDOWS_CI_STABILIZATION_1.md` §6.3 item 15).
  - The only failure is the accepted VI-3A `tests/unit/vi3-assets.test.ts:73`: `expected [ 'src\client\index.html', … ] to deeply equal [ 'src/client/index.html', … ]`.
  - It is a **deterministic path-separator defect in the test** (`path.relative()` gives backslashes on Windows), not a timeout or a concurrency finding. The application is unaffected.
  - VI-3A was verified on Linux only, so this was not caught before the push. The FIX-1 tests, including the Windows-form path test, passed on Windows.
  - The FC-B2-1 concurrency tests printed their usual stderr and passed in this run, which resolves nothing.
- **windows-e2e-smoke:** skipped on push.

**Proposed correction (not applied; the test is accepted):** in `vi3-assets.test.ts:71`, normalize the separators before comparing: `.map((f) => relative(root, f).replace(/\\/g, '/'))`. That one line makes both assertions in the test platform-independent and changes nothing else. It needs a separate owner authorization (an accepted-test amendment).

STOP for AUTH-VI-4. Nothing in this T0 is implemented or published.
