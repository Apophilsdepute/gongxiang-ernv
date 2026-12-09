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

> **Superseded framing (owner, VI-4 preliminary T0 review, 2026-12-09):** these 28 images are an **older design-reference collection**. They are not the dedicated photo bank (§11), not interchangeable with it, and **not to be published** unless the individual provenance and permitted use of each one is established. The inventory below is kept as evidence.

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

> The owner's answers to D1–D7 are in §10.3; the revised questions for AUTH-VI-4 are in §11.8.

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

## 10. Preliminary T0 review (owner, 2026-12-09, Beijing time)

### 10.1 Baseline

- Remote checkpoint `de36743`. Local documentation commits: `f1fea9f` (this T0) and `7e1525f` (the CI record).
- **SHA correction:** the T0 commit is `f1fea9f` (`f1fea9fa1eed66c12b8221d99333ca727807d0c4`). An earlier report also gave `f1fd0f1`; that was a reporting error, and no such commit exists.
- CI `48259157413` is preserved as recorded (§9).
- The fifteenth hosted Windows failure is recorded as **a deterministic test-portability defect, distinct from the earlier timing and concurrency findings**. Every earlier unresolved finding stays open.

### 10.2 AUTH-VI-3-PORTABILITY-FIX-1 (implemented locally)

- Commit `cf4583b` (`cf4583b7aefa76ca27b2f8f3bcdc034fd1c27a57`), `tests/unit/vi3-assets.test.ts` only (+3 −1).
  - Line 72: `.map((f) => relative(root, f).replace(/\\/g, '/'))`, so the separators are normalized before the existing assertions.
  - An inline assertion in the same test: the Windows forms `src\client\index.html` and `tests\mascot-harness\index.html` normalize to exactly the expected values. The test count is unchanged.
  - Every expected path, asset hash, prohibition and unrelated assertion is unchanged; the safeguards are not relaxed.
- Demonstration with Node's path implementations: `path.win32.relative('C:\a\repo', 'C:\a\repo\src\client\index.html')` gives `src\client\index.html`, which normalizes to `src/client/index.html`, identical to the `path.posix` result.
- Focused verification:
  - `vi1-assets`, `vi3-assets`, `vi3d-fix1-assets` and `vi3-mascot-rig`: **24/24**;
  - typecheck 0; build passes; audit 0 vulnerabilities.
  - No full regression, as the authorization states. The Windows behaviour itself is verified only by the next hosted Windows run, which is not authorized yet.
- Local, not pushed.

### 10.3 Owner decisions

- **D1:** prefer the dedicated, fictional, AI-generated photo bank. Verify the delivered files and manifest before approving publication.
- **D2:** the exact selection is deferred until that inventory is available (now §11).
- **D3:** keep the initial-character avatar and the image-free activity presentation wherever approved assets are missing.
- **D4 — APPROVED:**
  - Companion alias separation is preserved.
  - No public mapping between community identities and companion aliases through shared portraits, asset filenames, client-side mappings or metadata.
  - The booking-thread calendar avatars stay.
- **D5 — APPROVED:**
  - Circular avatar masking is a bounded exception to the no-cropping rule.
  - The original source bytes are preserved, and the cropping is done in the presentation layer.
  - Every other photograph keeps its natural aspect ratio.
- **D6:**
  - All ten consent-governed catalogue illustrations stay until an explicitly authorized, semantically appropriate replacement exists.
  - The previously prepared catalogue mappings are investigated (§11.4).
  - Static assets never bypass media authorization.
- **D7:**
  - Exact-path and hash-based amendments are acceptable in principle.
  - The final proposed inventory and the affected assertions are presented before any implementation (§11.6–§11.7).
  - No broad directory or extension exemption.
  - **No further accepted-test amendment is authorized** beyond §10.2.
- **Boundaries:**
  - no backend, store, database, consent, privacy, media-authorization or moderation change;
  - no dependency or CI change.
  - OD-VI-ASSETS stays closed; the artist permission is unchanged. Photography provenance is a separate matter.
  - No new artwork generation or photography sourcing.

## 11. The dedicated photo bank `qingzhuzhu_photo_bank_v1.zip` (inventory, read-only)

### 11.1 Handling

- The archive was supplied by the owner in this session.
  - SHA-256 `6bf9b3a90c69a15f60ea34c1d046243787b3f68f3c9b1bc4cd32b6302c230ba8`; 794 984 bytes; 57 entries.
  - The entries are 53 WebP files plus `README.md`, `asset-index.csv`, `gallery.html` and `manifest.json`.
- It was extracted into a new, empty private scratch directory **outside the repository**, with no symlinks. The verification scripts were run in isolated mode from a separate directory.
- **Nothing from the archive is copied into the repository.** The contact sheets (one per category) are private review material and are not committed.
- `gallery.html` contains no script and references only the archive's own relative paths.

### 11.2 Verification against the manifest

- **53/53 files match** `manifest.json`: SHA-256, byte length, and pixel dimensions decoded from each WebP header.
  - There are no unlisted and no missing files.
  - `asset-index.csv` agrees (53 rows).
- **Formats:** every file is a simple lossy `VP8 ` WebP, with no `VP8X` container, so there are no EXIF, XMP or ICC chunks.
- **Hygiene:** the raw bytes contain none of the patterns the accepted client-hygiene tests forbid.
- **Manifest provenance, per file:**
  - origin "AI-generated fictional imagery; cropped from composite generation";
  - the source sheet filename and its SHA-256 (four composite generations), and the crop rectangle;
  - the proposed licence class `approved_asset_bank`;
  - the bilingual disclosure **AI生成 · 虚构示意图 / AI-generated · fictional illustration**.
- **Not in the package:**
  - the source sheets themselves;
  - the generation tool, its terms, or the date of generation;
  - any model-consent record. Being AI-generated, no real person is claimed to be depicted.
- **Its own scope statement:**
  - "design-only candidate bank";
  - "no OD-M9-42 formal closure";
  - "not a legal warranty of exclusive rights or a public-launch authorization";
  - "confirm applicable generation terms and public-use requirements before real operation".
- **Categories:** catalogue 7; restricted reference 2; avatars 12; activities 15; lifestyle 14; promotional 3.

| # | Path | Pixels | Bytes | Manifest status | Catalogue id / subjects | SHA-256 |
|---|---|---|---|---|---|---|
| P01 | `catalog/wang_park.webp` | 641×397 | 49472 | catalog_candidate | ma-1a2b3c4d5e6f7081 / r-wang | `94a08646ff5ec9c19d0637a4168b2a079cbec56be804d84958df0312f4e3ba61` |
| P02 | `catalog/wang_mahjong.webp` | 641×397 | 44396 | catalog_candidate | ma-2b3c4d5e6f708192 / r-wang | `c731d694e1652fbcf76e8cea71ef2cd61de9ef3730c6b202c923b3469ab6d7a5` |
| P03 | `catalog/li_tea.webp` | 641×400 | 34884 | catalog_candidate | ma-3c4d5e6f708192a3 / r-li | `e3bbc7dc31634fe4dced61ecbc98871f65c9d2150f3b00d8b290dcfe18cdc176` |
| P04 | `catalog/li_garden.webp` | 641×400 | 62702 | catalog_candidate | ma-4d5e6f708192a3b4 / r-li | `86d89a9c893b171cb9d825ccd159407273ed130ba5bece5858689f6f98948296` |
| P05 | `catalog/wang_taichi_poster.webp` | 641×401 | 52036 | catalog_candidate | ma-a3b4c5d6e7f8091a / r-wang | `9135264d9c35d1d866eb37a83dbcfd39feb09e99691adb3eb3ff9735b501059c` |
| P06 | `catalog/lake.webp` | 217×99 | 8182 | low_resolution_candidate | ma-5e6f708192a3b4c5 / — | `4ecdea12d38467989fbdbf35f997f88918e178775dc7212a9bbb0f296707fe18` |
| P07 | `catalog/cooking_dishes.webp` | 147×100 | 6890 | low_resolution_caption_review | ma-6f708192a3b4c5d6 / — | `94160b0f6611835f6ccd82186795ab069a1561e8e1d41aa92b24d03b15fda7b6` |
| P08 | `restricted_reference/wang_portrait.webp` | 388×388 | 33572 | restricted_reference_only | — / r-wang | `2da1e2999119b1fe05c4dcc05915c26ffd651a7b3772a6a8705832318100684f` |
| P09 | `restricted_reference/li_portrait.webp` | 396×396 | 25518 | restricted_reference_only | — / r-li | `0f4aae8dedf2739242624d0ca6661fd55c2d183675f3eace1be06f485c635650` |
| P10 | `avatars/avatar_01.webp` | 81×90 | 2662 | small_avatar_candidate | — / — | `2a99ed33c9a6acb946168462f27118a486b313258879af2946af06c8db584157` |
| P11 | `avatars/avatar_02.webp` | 81×90 | 2826 | small_avatar_candidate | — / — | `1bd8efcb6981394597f4918a0efdb7da627006ce407f9bb937fc5c4bed1c715c` |
| P12 | `avatars/avatar_03.webp` | 81×90 | 2718 | small_avatar_candidate | — / — | `b330c6b64a3207153cb31db07e6a0b760bd14ecfa5d026cfa7c8e4a4519500de` |
| P13 | `avatars/avatar_04.webp` | 81×90 | 2828 | small_avatar_candidate | — / — | `a9dd2405c63095b497e902b1d068705dd3b2e376664669a1e8e5ac3bf8621a25` |
| P14 | `avatars/avatar_05.webp` | 83×90 | 2922 | small_avatar_candidate | — / — | `58dff937ca6711e39f07c8f647c1920f9b01528edc46cb9b7a805383369a4819` |
| P15 | `avatars/avatar_06.webp` | 83×90 | 2972 | small_avatar_candidate | — / — | `73fc35f941540077b45f871b3bc823b263362b5099f3479b91a8d02736ff82f0` |
| P16 | `avatars/avatar_07.webp` | 83×90 | 2222 | small_avatar_candidate | — / — | `ea362f29f8732bbff2ee824e6b978bde856e7a3240676e40db861286ab7ab3bf` |
| P17 | `avatars/avatar_08.webp` | 83×90 | 2872 | small_avatar_candidate | — / — | `2c9bf05a070d90484cbc66364bbff73b1c01c1f77188cc7fbdd66f5dfe60ee99` |
| P18 | `avatars/avatar_09.webp` | 82×90 | 2814 | small_avatar_candidate | — / — | `a69f307cbbc7af5a69021e43d8771ded7254ac09b6d729d1730f07ca9e7d8ae8` |
| P19 | `avatars/avatar_10.webp` | 82×90 | 2794 | small_avatar_candidate | — / — | `ef0b3246b15972d47609e20809b9915b64caab926b0dc84a4912e262ff4724cc` |
| P20 | `avatars/avatar_11.webp` | 83×90 | 2680 | small_avatar_candidate | — / — | `9077ffcee6f1933012bb4659b7272d9206f4167f72089aa3f6533398d0f085dc` |
| P21 | `avatars/avatar_12.webp` | 82×90 | 2948 | small_avatar_candidate | — / — | `7356d01e3062f1b61ca3b92d3dff42c4551d65e4ce1b907b78a2f0c7b2b2c5f7` |
| P22 | `activities/phone_help.webp` | 287×178 | 17668 | candidate | — / — | `1670e3bc62fc3e28a02aeaa14f103ffc667a5a6ebf82eb5dd7f552be9d83337b` |
| P23 | `activities/park_walk.webp` | 277×178 | 19322 | candidate | — / — | `c610f8d81bb7c0b9ccedb17afa65bbaae63d58a8bda464c9012635c2a7f4c717` |
| P24 | `activities/mahjong.webp` | 274×178 | 17464 | candidate | — / — | `81570bb840dccf56ad0b4f46e506a441bd08887202a65ad3003023c782b3f325` |
| P25 | `activities/calligraphy.webp` | 288×178 | 16282 | candidate | — / — | `b809fdceaa0e91233de9b5c455e0abb61463b657b5ea683e1ea5e242f311bb9f` |
| P26 | `activities/cooking.webp` | 287×199 | 18650 | candidate | — / — | `82d2e364b59702a7eb65bf1b99ea7cf64b670493a2d9047c9bedcc9feacf4398` |
| P27 | `activities/conversation.webp` | 277×199 | 26164 | candidate | — / — | `e213c90d2fc27a4e3045400c37cfbbe2fb2d39149f1e3d5b80179061f929bc70` |
| P28 | `activities/reading.webp` | 274×199 | 15576 | candidate | — / — | `55190837d2f771f9d843ce74bf532cab805c2b1d1b0b190b3d5f5dbf54c9c68c` |
| P29 | `activities/tai_chi.webp` | 288×199 | 20500 | candidate | — / — | `f5e5be956d7094f83582d059367d56a7651cdcfa51fd69a757b30da43cb0fde1` |
| P30 | `activities/mahjong_group.webp` | 381×194 | 21110 | candidate | — / — | `e50f2ccd7809ad69a515740998810956c9b3d2f0b474d02fdb9d2184afc8a0ce` |
| P31 | `activities/walking_pair.webp` | 339×194 | 21036 | candidate | — / — | `fac0053ea60e0ed9db7af08b62a02273d722a2c6166ba500aaf04aece0bfe289` |
| P32 | `activities/dumpling_making.webp` | 305×194 | 17460 | candidate | — / — | `7ae8bc9e5791003fff7c7c233c20409038e2f744db332c4be7667a35bd70874e` |
| P33 | `activities/table_tennis.webp` | 191×128 | 9108 | candidate | — / — | `2ba2409670cd1f549ab688989d805aaca2e6957beefae3e8a522b4889c3ce08c` |
| P34 | `activities/brush_writing.webp` | 197×128 | 7740 | candidate | — / — | `867151391b7868ba420643a195d58ac0d790ef46db8f1aa66b5020f86edf171f` |
| P35 | `activities/book_reading.webp` | 198×128 | 7850 | candidate | — / — | `8387be9dfff9c3c8a5999562845303fc6609b0eacbe102e4e49b04a8f9e6f780` |
| P36 | `activities/chess.webp` | 214×128 | 9196 | candidate | — / — | `88de33681dfcec37ef0ad997affc114059e3a1ddae9945323ed5188067e94336` |
| P37 | `lifestyle/spring_blossom.webp` | 119×100 | 5854 | candidate | — / — | `a153eac790ca4ffcfb55627c1aca9848e0938b29147a7e49dca3f6b6024fdf42` |
| P38 | `lifestyle/chessboard.webp` | 119×100 | 5948 | candidate | — / — | `8327d76602fbf991e9714c0e4c0c848f75947e77c9a9cf49cffcc2eb97530d06` |
| P39 | `lifestyle/sleeping_cat.webp` | 142×100 | 5540 | candidate | — / — | `899c905f3fd5fe8b85c9c42105e75f271d50f1510c587d356499ee79e834fe36` |
| P40 | `lifestyle/temple.webp` | 134×100 | 4808 | candidate | — / — | `c5c2ab1992abf43b6c00d2414c9fd10cf72321e40e8a4dfa142f300e129acad9` |
| P41 | `lifestyle/sunset_lake.webp` | 177×128 | 4380 | candidate | — / — | `999a1252ff874d1a5e6cdb0dbf03eb91da5a7bcb48ea46b6011ee4141414f46a` |
| P42 | `lifestyle/dumplings.webp` | 146×97 | 5000 | candidate | — / — | `620d2cc659eeb839a0916e691e7aec949322d67460b90a7dd3a5984c5a73287a` |
| P43 | `lifestyle/tea_set.webp` | 155×97 | 4712 | candidate | — / — | `8f159df26be5dfb150bb50888b29cefeb2432020002898b139a753090c463d37` |
| P44 | `lifestyle/candied_fruit.webp` | 148×97 | 6808 | candidate | — / — | `157b23a11b13b4c67fffdce600b3332eccb3c33a5021eb328556d2edfe590a35` |
| P45 | `lifestyle/blossom_pavilion.webp` | 214×97 | 9684 | candidate | — / — | `7c5802e198942051034197cd5edca3eedc3e9c418f34bbf0339d08500a59a553` |
| P46 | `lifestyle/home_cooking.webp` | 106×113 | 5286 | candidate | — / — | `9d942c5a04d14e2628f2b2ea9ac4a976849f074e66b61ee91dd73db0c428e007` |
| P47 | `lifestyle/dumpling_table.webp` | 90×113 | 4456 | candidate | — / — | `d1a387af4b418867d203cecb07b7e48f66cc319cfc0c1fae34cc7eb548a71a8a` |
| P48 | `lifestyle/temple_at_dusk.webp` | 83×124 | 2982 | candidate | — / — | `e771c891a785219cc6c26aa57fb87b98c3b45efd1c729abee328a4387085be1a` |
| P49 | `lifestyle/evening_lake.webp` | 71×124 | 4236 | candidate | — / — | `aded9291aec4486346e4d5212d8b9ffabf8dec014dcc51410d9a0ef3aa0cae8c` |
| P50 | `lifestyle/book_and_tea.webp` | 69×124 | 3486 | candidate | — / — | `0389f8ac89163bc7112ba1b8572207e6dc2a21fc96e09b961626f0e596c895e4` |
| P51 | `promotional/phone_together.webp` | 610×380 | 53482 | candidate | — / — | `5d3e8e7fc39cdadf36a693c8435ba0b1b759c997f9c0304f3e2eab79f32edf70` |
| P52 | `promotional/autumn_walk.webp` | 465×186 | 24902 | candidate | — / — | `afc87bd4b3a9a486f81608bce013229f253917268a6f711aad655a98a95e9c95` |
| P53 | `promotional/mahjong_together.webp` | 465×171 | 20728 | candidate | — / — | `5546d751565b7cb814a7429a8e6e52a4f7069c25ec0992c839e5e705d422fb30` |

### 11.3 Visual review (contact sheets, private)

- **Catalogue identified scenes (P01–P05):** each image matches its catalogue title and the immutable `depiction_note` exactly: park walk, mahjong table, tea table, small garden, and the tai chi poster. The recipient's face is consistent across her images (王阿姨 in P01, P02 and P05; 李奶奶 in P03 and P04).
- **P06 `lake.webp`** (217×99): person-free and on-topic, but too small for the full-width card. The feed shows media at about 343 CSS px, roughly 686 px at DPR 2, and upscaling is excluded.
- **P07 `cooking_dishes.webp`** (147×100): person-free, but it shows about six dishes. The seeded post that uses `ma-6f708192a3b4c5d6` says 做了两道家常菜 ("made two home-style dishes"), so the image does not match. It is also too small.
- **Restricted references (P08, P09):** face-continuity references for 王阿姨 and 李奶奶. **Never to be bundled, exposed or used as avatars.**
- **Avatars (P10–P21):** 81–83 × 90 px generic portraits mapped to no persona. They are adequate only at about 40 CSS px or less.
- **Activities (P22–P36):** 191–381 px wide. They are thumbnail or card size, not full-width at DPR 2.
  - The generic elders are not 王阿姨 or 李奶奶. P29 (tai chi) and P22 (phone help) show grey-haired older women; an owner glance is advised so that no generic elder reads as 李奶奶.
- **Lifestyle (P37–P50):** 69–214 px wide; small decorative thumbnails only.
- **Promotional (P51–P53):** 465–610 px wide. P51 shows the same scene and people as P22 (the same generation).
- **Cross-category reuse of faces:**
  - Some generic young people recur in different crops (for example, the young man with headphones in P18 and P52).
  - Within the bank, a generic portrait may therefore show the same fictional person as an activity scene. This matters for D4 only if portraits and scenes are tied to specific personas or aliases (§11.5).

### 11.4 Catalogue mapping analysis (D6)

| Catalogue id | Current | Bank candidate | Assessment |
|---|---|---|---|
| `ma-1a2b…` park walk (r-wang) | SVG | P01 | Semantically equivalent; same kind, subject and depiction. |
| `ma-2b3c…` mahjong (r-wang) | SVG | P02 | Equivalent. |
| `ma-3c4d…` tea (r-li) | SVG | P03 | Equivalent. |
| `ma-4d5e…` garden (r-li) | SVG | P04 | Equivalent. |
| `ma-a3b4…` tai chi video poster (r-wang) | SVG, simulated video | P05 (still) | Equivalent as a poster only; the simulated-video label and disclosure must stay. |
| `ma-5e6f…` lakeside | SVG | P06 | Person-free, but too low-resolution. **Retain the SVG.** |
| `ma-6f70…` cooking dishes | SVG | P07 | Caption mismatch (two dishes) and low resolution. **Retain the SVG.** |
| `ma-7081…` ginkgo leaves | SVG | none | Retain (the manifest's `catalog_missing`). |
| `ma-8192…` calligraphy table | SVG | none | Retain (the generated scenes include people). |
| `ma-92a3…` square-dance poster | SVG | none | Retain. |

- **Why no swap can happen inside the current VI-4 boundaries:**
  - The consent-governed media is served only through `GET /api/media/:assetId`, with live authorization, from `MediaVariant.source.inline_svg`.
  - A photographic variant needs a server-only file source and a read in `src/server/routes/media.ts`. That is a media-authorization and backend change, which §10.3 excludes.
  - It would also need the accepted `m09-media-auth.test.ts:169` (`image/svg+xml`) and `m09-domain.test.ts:211` (`inline_svg`) to be amended.
  - Bundling P01–P05 into the client would **bypass consent and takedown**, which D6 forbids.
- **Recommendation:** all ten catalogue items stay SVG in VI-4. P01–P05 are recorded as semantically appropriate candidates for a **separate future authorization** (a server-only source, two exact test amendments, and the catalogue swap rule `checkVariantSwap`, which keeps the id, kind, identifiability, subjects and depiction note).

### 11.5 What VI-4 could use client-side (no backend change), and the D4 constraints

| Use | Candidates | Constraint |
|---|---|---|
| **Activity illustrations** (decorative, category-level) | chat → P27 `conversation`; mahjong → P24 `mahjong` (closes the T0 mahjong gap); park_walk → P23 `park_walk`; smartphone → P22 `phone_help`; reading → P28 `reading`; **errand → none (image-free, D3)** | Keyed by **activity type only**, never by persona, alias, order or companion. Always labelled AI生成 · 虚构示意图. Never presented as the actual companion, recipient or visit. **Not on companion cards, companion profiles or favourites** (a student's face beside an alias reads as that companion). Card or thumbnail size only (≤ about 140 CSS px wide at DPR 2). |
| **Generic avatars** | P10–P21 | **Recommend none in VI-4** (see below). |
| **Lifestyle / promotional** | P37–P53 | Optional decoration (for example the empty states or the guest 我的 screen), at their small natural sizes; labelled. Low priority. |
| **Catalogue P01–P07, restricted P08–P09** | — | **Never client-side.** |

**Why no persona avatars are recommended in VI-4:**
- Every avatar today is derived from a display name or alias: the initial discs (D3).
- Assigning a generic portrait to a persona needs a **client-side persona → file mapping**.
- On community surfaces alone that would not link an alias. But 王阿姨 is also the consent-governed recipient `r-wang`, whose own face appears in her catalogue media, so a different generic face would contradict it. And any portrait reused on a companion surface would violate D4.
- The safe options are therefore:
  - **(a) recommended:** keep the initials everywhere;
  - **(b)** generic portraits only for community-only account personas (小林, 李女士), never 王阿姨, never on companion, booking, moderator or OPS surfaces, and never a face that also appears in an activity illustration.
- Option (b) adds a client mapping for little benefit.

### 11.6 Proposed final inventory (for AUTH-VI-4; nothing is copied yet)

Recommended minimal set (option (a)): **5 files**, each byte-identical, never re-encoded.

| Bank | Proposed repository path | SHA-256 |
|---|---|---|
| P22 `activities/phone_help.webp` | `src/client/assets/photos/activity-smartphone.webp` | `1670e3bc62fc3e28a02aeaa14f103ffc667a5a6ebf82eb5dd7f552be9d83337b` |
| P23 `activities/park_walk.webp` | `src/client/assets/photos/activity-park-walk.webp` | `c610f8d81bb7c0b9ccedb17afa65bbaae63d58a8bda464c9012635c2a7f4c717` |
| P24 `activities/mahjong.webp` | `src/client/assets/photos/activity-mahjong.webp` | `81570bb840dccf56ad0b4f46e506a441bd08887202a65ad3003023c782b3f325` |
| P27 `activities/conversation.webp` | `src/client/assets/photos/activity-chat.webp` | `e213c90d2fc27a4e3045400c37cfbbe2fb2d39149f1e3d5b80179061f929bc70` |
| P28 `activities/reading.webp` | `src/client/assets/photos/activity-reading.webp` | `55190837d2f771f9d843ce74bf532cab805c2b1d1b0b190b3d5f5dbf54c9c68c` |

- The renamed paths carry no persona, alias or recipient information (D4).
- The file names are activity types, which are already public filter values.
- No avatar, catalogue, restricted, lifestyle or promotional file is included unless you add it.

### 11.7 Accepted assertions this inventory would affect (no amendment is authorized; D7)

- **`tests/unit/vi1-assets.test.ts`** (through `tests/support/source-assets.ts`): every `.webp` under `src/` outside the 22-entry mascot inventory is forbidden.
  - **Needed:** an exact path and hash list for the 5 files, added alongside (never replacing) `APPROVED_MASCOT_IMAGES`, with the same digest check.
- **`tests/unit/vi3d-fix1-assets.test.ts`:**
  - item 1 (the original predicate flags exactly the mascot inventory, `toHaveLength(22)`) and item 2 (the exempted set equals the mascot inventory) would fail with 5 more WebP files.
  - **Needed:** exact amendments to 27 (= 22 + 5) and the combined inventory. Items 3–7 stay unchanged and keep proving that any other WebP is forbidden.
- **`tests/unit/vi3-assets.test.ts`:** unaffected (no JPEG; the names match no private-material pattern; no new HTML).
- **Browser tests that constrain placement**, which the placement respects and which are not amended:
  - `rw.spec.ts:165`: no image on the wardrobe screen;
  - `vi2a-community.spec.ts:275` and `:283`: exactly one image on a media post card and none on text-only posts, so **no illustrations on community post cards**;
  - the VI-3B and VI-3C mascot locators (`img.mascot-static`), which are class-scoped and unaffected.
- `m09-media-auth.test.ts:169` and `m09-domain.test.ts:211`: unaffected, because the catalogue is unchanged.
- A new `tests/unit/vi4-assets.test.ts` would pin the 5 hashes, and a new `tests/e2e/vi4-media.spec.ts` would cover the label, the alt text, lazy loading, the fallback and the forbidden surfaces.

### 11.8 Questions for AUTH-VI-4

1. **Provenance (OD-M9-42, classroom scope):**
   - Is the manifest's record (AI-generated, fictional, crops from four composite generations, no scraping) sufficient for classroom publication of the selected files?
   - Do you want the generation tool and its terms recorded first?
   - What exact attribution or notice wording should go in `NOTICE.md`? I will not invent one.
2. **Selection:**
   - Option (a), the 5 activity illustrations in §11.6, with no persona avatars?
   - Or add option (b) avatars, or lifestyle and promotional files?
3. **Placement:** the discovery category chips or headers, and the request detail; never companion surfaces or community cards. Which do you approve?
4. **The exact test amendments in §11.7:** do you authorize them?
5. **Catalogue:** do you confirm that all ten stay SVG in VI-4, with P01–P05 recorded for a separate, future server-side authorization?
6. **An owner glance at P22 and P29** (grey-haired generic elders), so that neither reads as 李奶奶.

STOP for AUTH-VI-4. Nothing from the photo bank is in the repository; nothing is implemented or published; nothing is pushed.
