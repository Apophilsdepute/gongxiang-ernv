# VI-4 — Unified identity, photography and natural fictional content (consolidated report)

**Status:** implemented and verified locally (2026-12-09, Beijing time); committed locally, not pushed. Presented for ACC-VI-4.
**Authority:** the owner's final decision "Simplification and acceleration": unified public identity; complete VI-4; natural fictional content; an accelerated workflow.
**Supersedes:**
- the earlier VI-4 T0 questions (`VI_4_T0.md` §11.8);
- the CR-VI-4-CREATIVE-REFRESH T0 decisions (`VI_4_CONTENT_REFRESH_T0.md` §7);
- D4 (alias separation), D7 (no further asset-test amendment), and the "every catalogue item stays SVG" recommendation.

## 1. What changed

### 1.1 Unified public identity (no migration)

- Every companion projection now shows the persona's existing public display name (小陈, 小周) instead of the separate alias (晨光同学, 星河同学). The surfaces:
  - the directory, profiles and discovery;
  - proposals and negotiations, bookings and the booking-thread title;
  - favourites and the owner's own profile.
- **Mechanism:** one line in `parseProfileRow` (`src/domain/companions.ts`). It still validates the stored row and fails closed on a malformed one, then outputs the owner's display name as the public name. The raw booking view (`src/store/bookings.ts`) uses the same name.
- **Contracts:**
  - field names (`display_name`, `public_alias`, `companion_alias`) and key allowlists are unchanged;
  - the stored `public_alias` column, its schema trigger, the fixture and every migration are untouched;
  - no persona id, legal identity, age, verification or evidence data is added to any projection.
- **Unchanged:** authentication, authorization, consent, visibility and the booking privacy rules.

### 1.2 Photography

- **Activity photographs (photo bank v2):** chat, mahjong, park walk, smartphone, reading, and grocery for errands.
  - Placement: the selected discovery category, the order detail header, and the end of a companion profile.
  - Natural aspect ratio; every one labelled AI生成 · 虚构示意图.
- **Catalogue photographs** through the existing authorized media route (`GET /api/media/:assetId`), under the same ids, with the same live authorization:
  - 王阿姨 in the park, at mahjong, and doing tai chi (the video poster);
  - 李奶奶 at the tea table and in the garden;
  - the lake (bank v2).
  - Each is a server-only WebP under `src/server/media-assets/`, pinned by SHA-256 and size; a missing or altered file answers 404 (fails closed). It is never in the client bundle (checked in `dist/`).
  - Kind, identifiability, depicted recipients and depiction note are unchanged for every swap (`replacementProblems` = none).
  - The caption adds the AI-generated label.
- **Kept as SVG (fallback):**
  - cooking: the only candidate is 147 px and shows far more than the post's "two dishes";
  - calligraphy: every candidate shows people, which would change this "depicts nobody" asset;
  - ginkgo and square dance: no candidate.
- **Portraits (bank v1 generic avatars):** 小陈, 小周 and 小林, on every avatar: community, post detail, member profile, discovery cards, the companion profile, messaging rows and the 我的 header.
  - The portrait is a CSS background on the existing initial avatar. The initial stays in the DOM, so no `img` count changes.
  - **Kept as initials:**
    - 王阿姨 and 李奶奶: their bank face references are recorded as "identity continuity only; do not bundle into a public route or bypass consent";
    - 李女士: no portrait of a suitable age exists;
    - the staff accounts.
  - Booking threads keep the calendar avatar.
- **Provenance:** `NOTICE.md`, the VI-4 section. 15 files, byte-identical to the banks; hashes in `tests/support/source-assets.ts`.

### 1.3 Natural fictional content

- **Presentation dataset** (`src/presentation/dataset.ts`):
  - all 29 posts, comments and reviews rewritten in distinct persona voices. Before and after, with English glosses, in `VI_4_CONTENT_REFRESH_T0.md` §3, plus two lines that now name 小陈;
  - five account biographies set through the ordinary own-bio API, with （虚构人物） kept.
  - Counts, authors, links, days, ratings, tags, moderation outcomes and every reward figure are unchanged.
- **Frozen fixture copy** (order descriptions, companion headlines, social messages, seeded community posts, 李奶奶's bio): **not changed.**
  - Each seeded row is verified by checksum when an existing database is upgraded or opened. Editing them would break every persisted v11 database, including the owner's Windows sandboxes, unless a fixture-v12 migration and its test chain were added. That is disproportionate, so they are deferred.
  - Deliberate moderation-test content is never changed.

## 2. Tests changed, and why

Every change follows from the owner's requirement changes; no assertion was weakened beyond them.

| File | Change |
|---|---|
| `tests/unit/companions.test.ts`, `tests/integration/companions-api.test.ts`, `store-v4.test.ts`, `proposals-api.test.ts`, `proposals-privacy.test.ts`, `m08-booking-chat.test.ts`, `tests/e2e/m04.spec.ts`, `m05.spec.ts` | The expected public name is now the display name. The companion's own name is allowed where it is the subject; every other persona name, persona id, evidence, description and area label stays forbidden, and the retired aliases are asserted absent. |
| `tests/unit/m09-domain.test.ts`, `tests/integration/m09-media-auth.test.ts` | SVG safety is asserted on the SVG catalogue. Each photo swap is asserted compatible. The route serves the pinned WebP for an authorized photo, and still serves an SVG unchanged. |
| `tests/support/source-assets.ts`, `tests/unit/vi3d-fix1-assets.test.ts` | +15 exact paths with SHA-256 (inventory 22 → 37). Every other prohibition is unchanged. |
| New `tests/unit/vi4-photos.test.ts` (5) | Pins verified; fails closed on a wrong pin, a wrong size or an unsafe name; the client photo-id list equals the server's; one activity photo per category; portraits only for 小陈, 小周 and 小林; no retired alias in the dataset; bio disclosures kept. |
| New `tests/e2e/vi4-photos.spec.ts` (3 × zh/en × mobile/desktop = 12) | WebP through the media route at natural ratio with the AI label; portraits where they exist and initials elsewhere; discovery photos; one public name on the profile. |

The rule "no Chinese literals in client code" caught the portrait keys. They are written as escapes, because they are data, not interface text.

## 3. Verification

- Typecheck, build: pass. Audit: 0 vulnerabilities.
- **Vitest:** 2664/2664 (152 files): the earlier 2659 plus 5 new.
- **Playwright:** the full run finished at 911/934, with 23 failures in three specs (`m04` 8, `vi2b-discovery` 12, `vi3b-placement` 3). Every failure followed from VI-4:
  - `m04` and `vi2b-discovery` expected the retired aliases or their initials. They were updated to the unified display name; every other privacy assertion is kept.
  - `vi3b-placement:139`: the discovery activity photo pushed the no-results clear button below the mobile fold, so the accepted reachability check failed. This was corrected in the application, not the test: the photo now sits below the results.
  - Those three specs plus `vi4-photos` were then rerun: 144/144. So all 934 browser tests have passed, but not in one single run.
  - After the caption change below, `vi4-photos`, `m09` and `vi2a-community` were rerun: 128/128.
- **Caption:** community photos first read "虚构示意图 · AI生成 · 虚构示意图", repeating "fictional illustration". Community captions now add only "AI生成" / "AI-generated"; discovery photos keep the full label.
- **Presentation dataset:** `rw-b3-presentation.test.ts` 20/20 with the unchanged expected summary for every persona (points, growth, level, journal, coupons, items, goal, badge; posts 10, comments 15, likes 3, public reviews `[4, 5, 5, 5]`).
- **Failed runs kept:**
  - The first run of the new browser spec failed 12/12 at launch: the pinned Chromium build is absent in this container. It was rerun with the preinstalled headless shell 1243 (as in earlier batches), 12/12.
  - The first screenshot run failed: the operator passcode was shorter than the 12-character minimum. It was retaken with a valid one. Lazily loaded photos further down came out blank in full-page screenshots, so the page is now scrolled through before each capture.
  - The first full Vitest run failed 1/2664: the CJK-literal rule, on the portrait keys. Corrected as above.
- **Screenshots:** `docs/engineering/vi4-screenshots/`, from the real app with the presentation dataset; zh/en × 375/1280.
  - Screens: community, post detail, discovery with the chat photograph, the companion directory, profile, messages, 我的, member profile.
  - Contact sheets: `contact-*.png`.

## 4. For the owner (ACC-VI-4)

- **Aesthetic decisions taken autonomously:**
  - portrait mapping: 小陈 a young man with glasses, 小周 a young woman in a cap, 小林 a young woman;
  - where activity photos appear: none on 全部, to keep the first screen calm;
  - the SVG fallbacks above.
- **Residual items:**
  - Portraits are 81×90 px sources: sharp at 36 px, slightly soft in the 64–72 px profile and header avatars.
  - The frozen fixture copy is deferred (§1.3).
  - The disclosure for 李奶奶 and 王阿姨 photographs still depends on their existing media authorizations; nothing about consent changed.
- **Still binding:** the fifteen hosted Windows failures and every unresolved concurrency finding; OD-M9-42; CR-012; every inherited limitation.
- **Next:** VI-4R (responsive desktop and tablet), then VI-5, after ACC-VI-4. No push until it is authorized.

## 5. ACC-VI-4 (owner, 2026-12-09)

- **Accepted** for the classroom prototype: the unified public identity, the photographic integration, the refreshed NPC content, the avatar selection and the remaining SVG fallbacks.
- **Preserved:** the ten local commits through `c346113`.
- **Verification record:**
  - Playwright: the original full run was 911/934. The focused reruns that followed passed 144/144 and 128/128. **A clean full 934/934 run has not yet occurred.**
  - Vitest 2664/2664; audit 0.
- **Push:** one consolidated push is authorized. Expected hosted results: Vitest 2664, Playwright 934, audit 0. No automatic rerun.
- **Recorded for final polish:** the frozen fixture dialogue; the low-resolution avatars; the wardrobe artwork; the motion-playback review.

## 6. Consolidated push and hosted CI (2026-12-09)

- **Push (the one authorized):** `de36743..ed2ecff`, 11 commits (the ten VI-4 commits and the ACC-VI-4 record). Checked first: ancestry, the asset hashes, the changed-file inventory and a clean working tree.
- **Hosted CI `48280300338`** (push, head `ed2ecff`, attempt 1): **success.**
  - linux (job `148220767918`): audit 0; Vitest **2664/2664** (152 files, 134.31 s); Playwright **934/934** (21.2 min). **This is the first clean full 934/934 run of VI-4.**
  - windows-unit (job `148220767389`): Vitest **2664/2664** (152 files, 725.09 s).
  - windows-e2e-smoke: skipped on push, as configured.
- No rerun or dispatch. This run resolves none of the fifteen hosted Windows failures or the unresolved concurrency findings; the local 911/934 run and its corrections stay on record.
