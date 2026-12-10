# AUTH-DEMO-FINAL-POLISH — final visual integration and release preparation (2026-12-10, Beijing time)

**Status:** implemented and verified locally on `claude/funny-mendel-seigo3`. Committed locally. **Not pushed, not deployed, nothing purchased.** `C:\qzz-classroom`, the presenter release `1b98db6` and its offline archive are untouched.

- Final candidate: the commit named in each package's `RELEASE.txt` (§9 in the repository copy of this report).
- Earlier candidate: `cca4d19`, provisionally accepted. Its report is `DEMO_POLISH_REPORT.md`.

## 1. Corrections, one by one

| # | Item | Status |
|---|---|---|
| 1 | Portraits: 王阿姨, 李女士, 李奶奶 | **Done.** The three owner-supplied AI portraits are cropped for the circle. 王阿姨 and 李女士 appear on the community feed, post detail, member page, 我的 and messages. 小陈, 小周 and 小林 keep their portraits; no face is reused. Every other name keeps the tinted initial. **李奶奶** has no account, so no surface renders a recipient avatar: her portrait is registered but shown nowhere. No surface was added and no privacy rule changed. |
| 1 | Cooking class | **Done.** The AI photograph is its own new catalogue asset with an accurate depiction note, served through the existing SHA-pinned media route (corrected under the final release authorization, §10). The caption 「做了两道家常菜」 matches the two dishes shown. |
| 1 | Asset processing | **Done.** ASCII names, WebP (transparency kept for cosmetics), sources byte-identical in `assets-source/ai-pack-v1/`. Manifest: `ASSET_MANIFEST.md`. |
| 2 | Cosmetic artwork | **Done.** The six illustrations map to the catalogue ids `flower`, `scarf`, `cap`, `shell`, `lv5_medal` and `lv7_hat` (`src/domain/rewards.ts`). They appear in 积分商城, 我的装扮, the 装扮栏位 tiles, 等级专属 (locked items greyed out) and the preview. Prices, slots, ownership, level requirements and thresholds are unchanged. |
| 3 | Wardrobe mascot preview | **Done, with a documented limit.** A large, centred stage shows the artist's original mascot through the approved rig (Idle; the static original under reduced motion). It redraws as soon as an equip or unequip is confirmed. The flower (in the fist, following the arm layer) and the level 5 medal (on the strap) are drawn on the character. **Not drawn:** the cap, scarf, shell and level 7 hat. The mascot already wears its own cap, bandana and shell, so drawing these would cover or alter the original design. They show in their slot tiles, and the stage note says so. A preview is never drawn as worn. No artist layer is changed. |
| 3 | D-VI-3C-1 test amendment | **Done, narrow.** `vi3c-rewards.spec.ts` (wardrobe test): no hero, exactly one stage mascot, which draws nothing for a preview and the flower right after the confirmed equip. `rw.spec.ts` B5: every image is an approved mascot or item illustration, and nothing is drawn after unequip. Every functional rewards, security and accepted assertion is unchanged. |
| 4 | 小陈's rewards | **Done.** 331 spendable points, 531 growth, level 2 (社区探索家). She owns and wears the flower, and her booking and review history is unchanged. Everything was earned through the accepted reconciliation; the only change is that the enrichment no longer buys her the scarf. No balance was set, no price changed and no earning rule was touched. The ¥5 coupon (250) and the scarf (300) are redeemable live. |
| 5 | Visual sweep | **Done.** Screens checked at 375 px (zh) and 1280 px (en): community, discovery list and map, messages, rewards overview, shop, wardrobe (worn, preview, removed, re-equipped), 我的 (小陈, 王阿姨), audience welcome, character creation and tutorial. No horizontal overflow and no broken image. **Fixed:** the exclusive rows' art width; the obsolete 「装扮（临时占位）」/"(provisional)" heading; the "artwork in progress" copy, in both languages. |
| 6 | Map | **Unchanged.** The labelled schematic fallback, with dynamic counts and agreement between list and map. No external API. |
| 7 | Multiplayer | **Verified** (§4). |
| 8 | Packaging | **Done** (§5). |

Screenshots: `final-polish/` (presenter) and `final-polish/audience/`. The "before" state is `polish/` from `cca4d19`.

## 2. Deviations for owner ratification

1. **Accepted asset-inventory tests.** Updated mechanically for the authorized files: `vi3d-fix1-assets.test.ts` (37 → 47 approved runtime images), `vi4-photos.test.ts` (rasters 6 → 7; six portrait names), `m09-domain.test.ts` (`PHOTO_ASSET_IDS` 6 → 7). Every hash, prohibition and fail-closed rule is kept.
2. **The cooking item's internal depiction note** — *superseded by §10:* the photograph now has its own new asset id and an accurate note; the old id keeps its SVG.
3. **`m09-media-auth.test.ts` (accepted M09 media test).** The test used the cooking item as its example of "an asset without an approved photograph keeps its inline SVG". The authorized photo swap made that example obsolete.
   - Found by the consolidated regression: Vitest 2695/2696, `expected 'image/webp' to be 'image/svg+xml'`.
   - The example now uses another still-SVG, non-identifiable catalogue item (`ma-708192a3b4c5d6e7`, ginkgo leaves). Every header, MIME, CSP and no-script assertion is unchanged; the file passes 16/16.
4. **The medal is drawn on the chest strap,** not around the neck: the bandana occupies the neck.
5. **`vi4-photos.spec.ts:36` (accepted VI-4 browser test).** It asserted that 王阿姨's post shows no portrait, "her face reference is never bundled". The owner has now supplied and authorized an AI portrait for her, so the line expects a portrait. The initial-text assertion and every other check are kept.

## 3. Datasets

- **Presenter** (`presentation:build`, accepted dataset plus enrichment):
  - 38 NPC accounts, 45 posts, 93 comments, 243 likes, 20 follows, 33 conversations, 204 messages, 24 open requests.
  - Principals' points: 小陈 331, 小周 129, 社区 122, 王阿姨 71, 李女士 61.
  - The enrichment buys no cosmetic: 王阿姨's balance is below the flower's price.
- **Audience** (`audience:build`): the same world, plus fresh requests and the welcome post.

## 4. Multiplayer verification

- **Automated (consolidated regression):** the audience suites cover:
  - unique server-generated accounts and sessions; NPCs and moderators cannot be impersonated;
  - the cap counts visitors only; event code and admission are enforced;
  - no OPS or moderator routes; the exact public origin and Secure cookies;
  - visitor-to-visitor posts, likes, comments and messages;
  - visitors' rewards and wardrobe; fresh requests discoverable; presenter and audience isolated.
- **Load rehearsal** (`scripts/audience-load.mjs`, enriched audience dataset, 60 visitors from one IP, 10 minutes):
  - 60/60 joined in 0.4 s; 32 651 requests; **0 × 5xx or network errors**; 5 of 5 booking journeys reached `confirmed`.
  - 2 946 × 429 and 143 × 409 are the existing per-account limits and duplicate refusals.
  - p95 below 250 ms for every operation except the one-off order creation (328 ms).
  - Record: `final-polish/load-test-60x10min.txt`.
  - A first attempt sent the wrong `Origin` (127.0.0.1 against the configured localhost origin) and every join was correctly refused (403). It is kept in the record and was not a defect.

## 5. Packages

`scripts/package-release.sh` builds from the committed candidate (a clean tree is required). The runtime packages contain:
- `dist/` and the server-side source;
- production dependencies (pure JavaScript, so they run on Windows too);
- `NOTICE.md`, `THIRD_PARTY_NOTICES.md` and five operational documents.

They **exclude** tests, historical documents, recordings, `assets-source/`, data folders and databases, `.env` files, secrets and event codes. Sizes and SHA-256 are in §9.

### Windows presenter (owner, on the laptop; a NEW folder, never `C:\qzz-classroom`)
**Internet versus offline.**
- **Needs the internet once:** installing Node.js 24 LTS (24.15 or later, below 25), if the laptop doesn't have it.
- **Needs nothing else installed:** the package holds the built client (`dist\`) and the production runtime packages (`node_modules\`: hono, @hono/node-server and preact, all pure JavaScript). SQLite is Node's built-in `node:sqlite`. Don't run `npm ci` or any build.
- **Runs fully offline after that:** build, serve and use all work on loopback (`127.0.0.1`), with no network connection.
- The earlier offline archive `qzz-classroom-6d6157b.zip` and `C:\qzz-classroom` are separate and untouched.

1. Install Node 24 LTS (if absent). Copy `qzz-presenter-final-<sha>.zip` to the laptop and verify it:
   ```powershell
   Get-FileHash .\qzz-presenter-final-<sha>.zip -Algorithm SHA256
   ```
   The hash must equal §9.
2. Extract to `C:\qzz-final` (it creates `C:\qzz-final\qzz-presenter`), then `cd C:\qzz-final\qzz-presenter`.
3. Set the passcode:
   ```powershell
   $passcode = Read-Host "New classroom operator passcode (12+ characters, no spaces)"
   @("DEMO_MODE=1", ("OPERATOR_PASSCODE" + "=" + $passcode)) | Set-Content -Path .\.env.local -Encoding ascii
   ```
4. Build the data:
   ```powershell
   npm run presentation:build
   ```
   It creates `data-presentation\` (about 2 s).
5. Start the server:
   ```powershell
   npm run presentation:serve
   ```
   Then open Chrome at http://127.0.0.1:8803.
6. If PowerShell refuses `npm`, use `npm.cmd`. No `npm ci` and no build are needed: `dist/` and `node_modules/` are included.

### Linux audience (only after the owner authorizes hosting)
1. Copy the archive to the server, check it, then unpack it:
   ```bash
   sha256sum qzz-audience-final-<sha>.tar.gz
   ```
   ```bash
   tar -xzf qzz-audience-final-<sha>.tar.gz
   ```
   ```bash
   cd qzz-audience
   ```
2. Create `.env.audience` with `AUDIENCE_ORIGIN`, `AUDIENCE_EVENT_CODE` (chosen on the day) and optionally `AUDIENCE_MAX_ACCOUNTS`. Never commit or package it.
3. Build the audience data and open admission:
   ```bash
   npm run audience:build
   ```
   ```bash
   npm run audience:admission -- open
   ```
4. Start it under systemd with `npm run audience:serve`, behind Caddy, as in `AUDIENCE_RUNBOOK.md`.

### Rollback
- **Presenter:** stop the server and start the untouched `C:\qzz-classroom` exactly as before. Delete `C:\qzz-final` if it is no longer wanted. Data never crosses between the folders.
- **Audience:** close admission:
  ```bash
  npm run audience:admission -- closed
  ```
  Then stop the service. Either restore the previous unpacked folder, or delete `data-audience/` and the instance (runbook §cleanup).

### Smoke tests performed
Both runtime packages were extracted fresh on Linux. The presenter build and serve, and the audience build, admission, join and serve, were run on loopback (§9).

**Not performed:** a Windows extraction and run (no Windows machine here; the owner's checklist covers it); any hosted or Beijing-network check.

## 6. Limitations

- Only the flower and the level 5 medal are drawn on the mascot (§1, item 3).
- 李奶奶's portrait is not shown anywhere: she has no account surface.
- The Tianditu map is still unreachable from this environment; the schematic stays.
- No physical-device, projector, Windows or Beijing-network check was performed by the implementing agent.
- Every earlier binding finding and limitation stands.

## 7. Regression

One consolidated run on `81f772b` (2026-12-10), then targeted reruns of only the failing files after their corrections:

- **Typecheck:** passed. **Production audit:** 0 vulnerabilities.
- **Vitest:** 2695/2696. The one failure was `m09-media-auth.test.ts`; it was corrected (deviation 3) and its file reruns 16/16. **Result: 2696/2696.**
- **Playwright** (1006 tests): **979 passed, 22 skipped by design, 5 failed.**
  - **4 × `vi4-photos.spec.ts:17`.** The accepted test asserted that 王阿姨 has *no* portrait, which the owner's portrait instruction supersedes. The amendment is one line: her post now expects a portrait, and the initial stays in the DOM. The spec reruns 12/12. Deviation 5 below.
  - **1 × `vi3c-rewards.spec.ts:211`** (loading Walk, mobile en). A route-handling race in the test harness (`fixtures.ts:33`: "Route is already handled"); no application assertion failed.
    - **Pre-existing:** repeated 20 times, it fails 1/20 on this candidate and **3/20 on the previous candidate `cca4d19`**.
    - Recorded as a known intermittent test-harness finding. Not edited, not waived.
  - **Result after the amendment:** 983 confirmed passing, 22 skipped, 1 pre-existing intermittent.
- **Focused runs during the work:** rewards, mascot and polish specs 118/118 (after the avatar-test correction); asset and i18n unit tests; the enrichment integration tests 24/24.

## 8. Boundaries kept

No push, merge, deployment, hosting purchase or LAN exposure. No schema change, fixture change or other accepted-test change.

## 9. Final candidate and archives

**Final candidate:** `a3c2a845200980263b9c8ad1ca0d32f9449b060f` (`a3c2a84`). The packages are built from it by `scripts/package-release.sh`; this record is the next, documentation-only commit.

| File | Bytes | SHA-256 |
|---|---|---|
| `qzz-presenter-final-a3c2a84.zip` (Windows presenter runtime) | 3 185 812 | `459a379ed25801db6db0346b048a857c2d7312177f3e1adbcc18e2e7fc128c24` |
| `qzz-audience-final-a3c2a84.tar.gz` (Linux audience runtime) | 2 812 210 | `3aef505ae88e98adc57e8a4e2d51601b18bad4dce70885fb082f3de7ce8a93eb` |
| `qzz-evidence-final-a3c2a84.zip` (engineering evidence: `docs/release/` with screenshots, recordings and reports) | 33 431 275 | `5f338ebefd5514cb840addb0810339b441695eea0d8d8061f49cf2dbf2dbe6e9` |

The packages are in `release-packages/`, which is gitignored and not committed.

**Fresh-extraction smoke tests (Linux, loopback):**
- **Presenter.** `presentation:build`, then `presentation:serve`. The operator logs in and switches persona; feed, companions and inboxes load. 小陈 has balance 331, growth 531, level 2 and the flower equipped. The page title is labelled as a demo.
- **Audience.** `audience:build`, `audience:admission -- open`, `audience:serve`.
  - A student joins with a server-generated id (`p-v-…`).
  - `/api/ops/login`, `/api/ops/switch` and `/api/mod/queue` answer **404**.
  - Discovery shows 31 open requests; the visitor's rewards read works; a malformed second join is refused.
  - A first attempt sent the event code under the wrong field name and was correctly refused (`event_code_invalid`).
- **Contents audit.** No `.env` file, database, `data-*` folder, `assets-source/`, test, recording, event code or passcode. The only PNGs are the approved app icons.

## 10. Final release correction: the cooking-class photograph (2026-12-10)

Under the owner's final release authorization.

**Preflight finding.** The depiction note is not stored in the database, and no authorization, screening or privacy code reads it. It is, however, the input to the swap rule (final clarification 3): a changed depiction under an existing id needs a new id and a fresh authorization. With an accurate note, the swap under `ma-6f708192a3b4c5d6` was refused. The stale note was the only reason it passed, so it was a contract, not a description.

**Correction:**
- **New asset.** `ma-b4c5d6e7f8091a2b` (`PHOTO_ORIGINALS` in `src/domain/media-catalog.ts`): photo, identifiability 0, no subjects, approved-asset-bank WebP pinned by SHA-256 (`6f649543…5b1f9`, 89 344 B, file unchanged).
  - Title: 社区烹饪课（AI生成，人物均为虚构） / "Community cooking class (AI-generated; all people fictional)".
  - The depiction note states that the depicted people are AI-generated and fictional, and that no real person or dataset recipient is shown.
- **Old id.** `ma-6f708192a3b4c5d6` keeps its SVG and its accurate "no person" note.
- **Seed data.** The minimum amendment: a new `media_assets` row (from the catalogue) and the one `post_media` row of 小林's cooking post, which now points at the new id (`V9_SEED.assets.cookingPhoto`).
- **Client.** The new id replaces the old one in the client's AI-label list (`src/client/photos.ts`).
- **Fresh authorization.** The asset depicts no fictional recipient, so the media rules require no per-recipient `pa-` authorization. Under the unchanged rule (d) of the media route, an asset that depicts nobody is servable. Its approval is this owner authorization, recorded in the catalogue entry.
- **Unchanged:** the swap rule, authorization, privacy, screening and access-control rules, the schema and every other seed row. No general exception was added.

**Tests:**
- **One amended unit test,** `tests/unit/m09-domain.test.ts`:
  - the catalogue is 11 entries;
  - a photo original shares no SVG id and is an approved WebP with the accurate note;
  - a new test shows the swap rule refuses the photograph under the old id.
- **Focused Vitest, 253/253**, in 19 files: m09 domain, media authorization, community API, listings, migration, reset, SQL guards and moderation; m10 and rewards migration, reset and schema; fixture reset; asset and photo units; the demo enrichment and the presentation dataset. Before the amendment, the only failure was the expected catalogue size (10 → 11).
- **Focused Playwright:** `vi4-photos` 12/12; `m09` 44/44.
- **Served check** on a fresh presentation build: the post projects `ma-b4c5d6e7f8091a2b` with its new title, and the media route serves `image/webp` with the pinned SHA-256.
- **Compatibility:** a database built by the earlier `a3c2a84` package still opens. Its cooking post keeps the SVG until `presentation:build` is run again.
- **Not repeated:** the full regression, as the owner instructed. The earlier result (§7) stands, including the pre-existing intermittent `vi3c-rewards.spec.ts:211` harness race. **The full suite is not described as green.**

### Attribution correction during the pre-push checks

The asset audit found that `NOTICE.md`, which ships in the packages, attributed the VI-4 photo banks but not the owner's AI asset pack v1. That covers the three new portraits, the cooking photograph, the six cosmetics and the source copies. A section for the pack was added, and it points to the manifest. This was a documentation-only change, and the asset and hygiene unit tests pass (17/17). The packages were rebuilt so that they carry it.

### Final candidate and packages (supersede §9)

**Final candidate:** `f275280e4db5c6bd1204c51cd5eb8c37e354129d` (`f275280`): the media correction `eacce7f` plus the attribution. The packages are built from it by `scripts/package-release.sh`. The `eacce7f` and `a3c2a84` packages, and every earlier package, are kept unchanged.

| File | Bytes | SHA-256 |
|---|---|---|
| `qzz-presenter-final-f275280.zip` (Windows presenter runtime) | 3 189 490 | `ce914a744c320f5b228c4e43d3010a0eb97d689287307342f54ac38721dd1d6b` |
| `qzz-audience-final-f275280.tar.gz` (Linux audience runtime) | 2 813 084 | `fec0cee2b3db39dd8699af43b385ba4349d4fb2409d479e75bd10b065c2f2f26` |
| `qzz-evidence-final-f275280.zip` (engineering evidence) | 33 434 139 | `90bf5c209e98e97ccd2f83214a251530a2b98196f95db402abf945cc599c46b1` |

**Package verification** (fresh extraction):
- Both runtime packages name `f275280` in `RELEASE.txt`. Their 107 source, package, notice and documentation files are byte-identical to `git archive f275280`.
- Neither contains a `.env` file, database, `data-*` folder, PSD, `assets-source/` or test files.
- The presenter's `node_modules` holds only hono, @hono/node-server and preact.
- **Presenter, run in a network namespace with only loopback,** with no `npm ci` and no build: `presentation:build` and `presentation:serve` work; `/` answers 200; the cooking post projects `ma-b4c5d6e7f8091a2b`; the media route serves `image/webp` with the pinned SHA-256. No external host was reachable.
