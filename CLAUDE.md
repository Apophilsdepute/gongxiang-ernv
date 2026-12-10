# 共享儿女 — Claude Code project instructions

**CURRENT STATUS — FINAL RELEASE AUTHORIZATION APPLIED (2026-12-10, Beijing time); FINAL CANDIDATE `f275280` ON `claude/funny-mendel-seigo3`; PUSH AUTHORIZED AFTER PRE-PUSH CHECKS; NOT MERGED, NOT DEPLOYED; FEATURES AND VISUALS FROZEN.**

- **Cooking-class photograph:** its own new media asset `ma-b4c5d6e7f8091a2b`.
  - Its depiction note is accurate: AI-generated fictional people, no real person or dataset recipient.
  - The old id `ma-6f708192a3b4c5d6` keeps its SVG.
  - One seed `post_media` row now points at the new asset.
  - The swap rule and all authorization, privacy, screening and access rules are unchanged.
- **Evidence:** focused Vitest 253/253 in 19 files (one amended unit test, `m09-domain`); Playwright `vi4-photos` 12/12 and `m09` 44/44; the presenter package runs offline (loopback only).
  - The full regression was not repeated (owner instruction). The pre-existing intermittent `vi3c-rewards.spec.ts:211` remains, so the full suite is not called green.
- **Attribution:** `NOTICE.md` now credits the owner's AI asset pack v1, a gap found in the pre-push audit.
- **Packages** from `f275280` (`release-packages/`, not committed):
  - presenter `ce914a74…21dd1d6b`;
  - audience `fec0cee2…c2f2f26`;
  - evidence `90bf5c20…99c46b1`.
  - Report `docs/release/FINAL_POLISH_REPORT.md` §10.
- **Untouched:** earlier packages (including the `eacce7f` and `a3c2a84` builds), `C:\qzz-classroom` and `1b98db6`.
- **NOT authorized:** a merge into `main`, deployment, purchases, features, visual changes or refactoring.

The status paragraphs below are historical snapshots and are superseded where they conflict with this one.

**CURRENT STATUS — AUTH-DEMO-FINAL-POLISH IMPLEMENTED AND VERIFIED LOCALLY (2026-12-10, Beijing time); FINAL CANDIDATE `a3c2a84` ON `claude/funny-mendel-seigo3`; COMMITTED LOCALLY, NOT PUSHED, NOT DEPLOYED.**

- **Owner AI asset pack integrated** (`assets-source/ai-pack-v1/`; manifest `docs/release/ASSET_MANIFEST.md`):
  - portraits for 王阿姨 and 李女士; 李奶奶's portrait is registered but rendered nowhere (no account surface);
  - the cooking-class photograph through the SHA-pinned media route;
  - six cosmetic illustrations in the shop, wardrobe slots, owned items, exclusives and preview.
- **Wardrobe stage:** the artist's original mascot through the approved rig.
  - Only the flower and the lv5 medal are drawn on it, and only when worn. The cap, scarf, shell and lv7 hat would cover the original design, so they show in their slots.
  - D-VI-3C-1 amended narrowly, as authorized.
- **小陈:** 331 earned points, growth 531, level 2, the flower worn. The enrichment no longer buys her the scarf.
- **Deviations for ratification** (report §2): asset-inventory counts; `m09-media-auth` (the still-SVG example); `vi4-photos:36` (王阿姨's portrait); the cooking item's internal depiction note; the medal position.
- **Evidence:**
  - Vitest 2696/2696, after the one correction.
  - Playwright 979/1006 in one run, plus the 4 corrected `vi4-photos` tests passing 12/12 on rerun, 22 skipped by design. **One pre-existing intermittent test-harness race** in `vi3c-rewards.spec.ts:211`: 1/20 here, 3/20 on `cca4d19`. Not edited.
  - Load test 60 visitors × 10 min, 0 × 5xx. Audit 0.
- **Packages** from `a3c2a84` (not committed):
  - presenter `459a379e…fc128c24` (3.2 MB);
  - audience `3aef505a…8a93eb` (2.8 MB);
  - evidence `5f338ebe…dbe6e9` (33 MB).
  - Report: `docs/release/FINAL_POLISH_REPORT.md`.
- **Fallbacks untouched:** `1b98db6`, `cca4d19` and `C:\qzz-classroom`.
- **NOT authorized:** push, deployment, purchase.

The status paragraphs below are historical snapshots and are superseded where they conflict with this one.

**CURRENT STATUS — AUTH-DEMO-POLISH IMPLEMENTED AND VERIFIED LOCALLY (2026-12-09, Beijing time); COMMITTED ON `claude/funny-mendel-seigo3`, NOT PUSHED, NOT DEPLOYED.**

- A separate demonstration enrichment layer (`src/demo/`), built through the public API after the accepted dataset: 38 fictional NPC accounts, 16 published student companions, 24 open requests dated from the demo clock (12 in Haidian), 64 posts, 252 likes, 113 comments, 35 social conversations, 213 messages; 小陈 owns and wears an earned scarf. `presentation:build` and `audience:build` include it; `presentation:build-plain` is the accepted dataset alone. Fixture-v11, schema and accepted tests unchanged.
- Polish: the desktop messaging scrollbar fixed; wardrobe slot symbols and accurate artwork copy; a labelled stylized district schematic; tinted initials where no portrait exists.
- Blocked and documented (report §3, §6): no approved portraits for 王阿姨 and 李女士 or a cooking photograph; the wardrobe mascot preview conflicts with accepted D-VI-3C-1 tests (owner decision); the Tianditu standard map was unreachable from this environment.
- Evidence: Vitest 2696/2696; Playwright 984 passed, 22 skipped by design; audit 0. Report `docs/release/DEMO_POLISH_REPORT.md`; screenshots `docs/release/polish/`. Packages from `b4f9ba2`: presenter `1d6bd171…6017289`, audience `d57d86d0…ff1d85` (not committed).
- Fallbacks untouched: `1b98db6`, its archive and `C:\qzz-classroom`. NOT authorized: push, deployment, purchase.

The status paragraphs below are historical snapshots and are superseded where they conflict with this one.

**CURRENT STATUS — AUTH-AUDIENCE-MVP IMPLEMENTED AND VERIFIED LOCALLY (2026-12-09, Beijing time); COMMITTED LOCALLY ON `claude/funny-mendel-seigo3` (from exactly `1b98db6`), NOT PUSHED, NOT DEPLOYED; HOSTING RECOMMENDATION PRESENTED FOR OWNER APPROVAL.**

- A separate multiplayer audience instance: server-generated temporary fictional visitor accounts (student, family, older adult); no operator or moderator routes; event code, owner admission CLI, global cap; no schema change. Report `docs/release/AUDIENCE_REPORT.md`; runbook `docs/release/AUDIENCE_RUNBOOK.md`.
- Evidence (local): Vitest 2692/2692 (2668 accepted + 24 new); Playwright 970 passed, 20 skipped (954 accepted + 16 new); load test 60 visitors from one IP for 10 min, 0 × 5xx.
- The presenter release `1b98db6`, `C:\qzz-classroom` and the presenter dataset are untouched.
- NOT authorized: push, purchase, deployment, public exposure (owner decision on hosting first). Every earlier finding stays binding.

The status paragraphs below are historical snapshots and are superseded where they conflict with this one.

**CURRENT STATUS — AUTH-CLASSROOM-RELEASE-FINAL-PUSH (2026-12-09, Beijing time): THE RELEASE-GUIDE CORRECTION ACCEPTED; A SECOND CONSOLIDATED PUSH AUTHORIZED, WITH ONE NORMAL HOSTED CI RUN.**

- **Preserved:** the failure of `48336386260` (the hygiene failure and all three Windows timeouts). The sixteenth hosted Windows failure is recorded; its cause is not resolved.
- **Unchanged:** accepted tests, timeout budgets, worker counts and database settings. Another historical timing failure is recorded and reported, with no rerun cycle.
- **In parallel:**
  - the offline package is rebuilt from the corrected release commit, including the guide and the walkthrough media;
  - its SHA-256 is recalculated;
  - Windows commands; Node 24 for the owner's verification; the checklist.
- **Rollback:** prefer the offline package. `87f449a` contains the publishing-dialog defect and is a last resort only.
- **Final release acceptance:** subject to the final verification results and the owner's physical laptop checks.
- **NOT authorized:** cosmetic work, features or refactoring; a merge or any change to `main`; public deployment.

The status paragraphs below are historical snapshots and are superseded where they conflict with this one.

**CURRENT STATUS — FINAL CONSOLIDATED PUSH DONE (`87f449a..6d6157b`); HOSTED CI `48336386260` FAILED (LINUX VITEST 2667/2668, PLAYWRIGHT NOT RUN; WINDOWS 2664/2668, THE SIXTEENTH HOSTED WINDOWS FAILURE); CLASSROOM RELEASE PREPARED, NOT ACCEPTED; STOPPED FOR OWNER DECISION (2026-12-09, Beijing time).**

- **Push (the one authorized):** `a4060f0`, `6b10eed`, `d342edc`, `c24230d`, `d79c27a`, `6d6157b`.
  - Checked before pushing: ancestry, a clean tree, asset integrity 22/22 and the changed-file inventory (no server, store, schema, fixture or CI change).
- **Hosted CI `48336386260`** (push, head `6d6157b`, attempt 1): **failure.** Not rerun or dispatched.
  - **A genuine documentation defect on both operating systems:** the accepted `repo-hygiene.test.ts` rejected a passcode placeholder in `docs/release/CLASSROOM_RELEASE.md` §3.
    - Corrected locally: the passcode is read with `Read-Host`. Local Vitest 2668/2668.
    - **Not pushed.** The application is unaffected.
  - linux: audit 0; Vitest 2667/2668. Playwright did not run.
  - windows-unit: 2664/2668 (1045 s). The hygiene failure plus three timeouts in accepted, unchanged tests (L-B2-2 class): RW-B3 part-way rebuild 103 954 ms against 60 s; MIG-10 68 761 ms against 30 s; M07 N33 62 850 ms against 30 s.
    - Recorded as the **sixteenth hosted Windows failure** (`WINDOWS_CI_STABILIZATION_1.md` §6.3 item 16).
    - VI-5 is not the cause: the RW-B3 test takes about 1.1 s locally with and without S7.
- **Release prepared** (`docs/release/`):
  - `CLASSROOM_RELEASE.md`, `OWNER_CHECKLIST.md`, the walkthrough (18 + 18 screenshots, two 72 s slideshows) and `FINAL_RELEASE_REPORT.md`;
  - the offline package `qzz-classroom-6d6157b.zip` (SHA-256 `b5cb05d5…576a7c`), verified from a fresh extraction without `npm ci`. Delivered, not committed.
- **Physical checks:** none performed or claimed.
- **Still binding:** the sixteen hosted Windows failures and every unresolved finding; OD-M9-42; FC-B2-1, N51, L-M8-16, L-B2-2, the M05 exception; CR-012 open; every agreement below.
- **NOT authorized:** a second push (the documentation correction and its records); reruns or dispatches; a merge or any change to `main`; new features or design work.
- **Next (owner):** authorize the correction push and its one hosted CI run; then the owner's checklist and final release acceptance.

The status paragraphs below are historical snapshots and are superseded where they conflict with this one.

**CURRENT STATUS — VI-5 ACCEPTED (ACC-VI-5, 2026-12-09, Beijing time); VISUAL DEVELOPMENT CLOSED, FEATURES AND DESIGN FROZEN; ONE FINAL CONSOLIDATED PUSH AUTHORIZED; CLASSROOM RELEASE PREPARATION AUTHORIZED (AUTH-CLASSROOM-RELEASE).**

- **ACC-VI-5:** accepted for the fictional classroom prototype.
  - Preserved: `a4060f0`, `6b10eed`, `d342edc`, `c24230d`, `d79c27a`.
  - Approved: the publishing-dialog correction, the sidebar branding, the populated conversation, the localization fixes and the final visual polish.
- **Visual development CLOSED.** Features and design are frozen; no further cosmetic expansion.
- **Historical findings:** the fifteen hosted Windows failure runs are accepted as documented limitations **for the controlled classroom demonstration only**.
  - Every unresolved finding and all historical evidence are preserved.
  - Not a concurrency-resolution claim, a general CI waiver or a public-release approval.
- **Final consolidated push (authorized once):** the accepted VI-5 implementation and the release records.
  - Checked before pushing: ancestry, working-tree status, asset integrity and the changed-file inventory.
  - Normal hosted CI once. Expected: Vitest 2668/2668 on both operating systems; Playwright 954 passed, 20 intentional skips; audit 0.
  - Preserved: the earlier hosted Linux publishing-dialog failure (`48317812901`) and all local regression evidence.
  - A genuine application defect is corrected and verified, never waived.
- **AUTH-CLASSROOM-RELEASE:** prepare the final classroom release without further intermediate approvals:
  - a reproducible installation and an isolated classroom installation;
  - the populated presentation dataset;
  - start, stop, reset and rebuild procedures;
  - an offline recovery package;
  - the backup walkthrough (videos and screenshots);
  - exact Windows commands and the owner checklist.
  - Records: `docs/release/` (`CLASSROOM_RELEASE.md`, `OWNER_CHECKLIST.md`, `FINAL_RELEASE_REPORT.md`, `walkthrough/`).
  - Scope: one operator-controlled laptop, loopback only, fictional data, simulated transactions.
- **Final release acceptance** requires successful hosted verification and the owner's physical-device checks. Physical checks are not claimed.
- **Still binding:** OD-M9-42; FC-B2-1, N51, L-M8-16, L-B2-2, the M05 exception; CR-012 open; every agreement below.
- **NOT authorized:** new features, fixture migrations, refactoring or design batches; public hosting, real payments or real users; reruns or dispatches; a merge or any change to `main`.
- **Next:** the hosted CI result, the final release report, then the owner's checklist and final release acceptance.

The status paragraphs below are historical snapshots and are superseded where they conflict with this one.

**CURRENT STATUS — HOSTED CI `48317812901` (THE AUTHORIZED PUSH `ed2ecff..87f449a`) FAILED IN LINUX PLAYWRIGHT ONLY (946/948, A GENUINE VI-4R DIALOG DEFECT, NOW CORRECTED); VI-5 FINAL POLISH AND CONSOLIDATED QA IMPLEMENTED AND VERIFIED LOCALLY (AUTH-VI-5, 2026-12-09, Beijing time); COMMITTED LOCALLY, NOT PUSHED; STOPPED FOR ACC-VI-5 AND THE CLASSROOM DEPLOYMENT AUTHORIZATION.**

- **Hosted CI `48317812901`** (push, head `87f449a`, attempt 1): **failure.** Not rerun or dispatched.
  - linux: audit 0; Vitest 2664/2664; Playwright **946/948**. Both failures were `vi4r-responsive.spec.ts:88` (zh and en, desktop): the 发布 dialog stayed open after Escape.
  - windows-unit: Vitest 2664/2664. windows-e2e-smoke: skipped on push.
  - **Cause, reproduced:** focus moved into the dialog in a deferred effect, and Escape was handled only inside the dialog.
  - **Corrected in `d342edc`:** focus now moves in a layout effect, and Escape is handled at document level while the dialog is open. A new test fails on the old code. No accepted test changed.
  - Distinct from the fifteen hosted Windows failures.
- **VI-5** (report and release-readiness review: `docs/engineering/VI_5_REPORT.md`; device checklist: `VI_5_DEVICE_CHECKLIST.md`; screenshots: `docs/engineering/vi5-screenshots/`):
  - English plural agreement (`{n|one|other}`, 14 strings);
  - stale milestone wording removed from rendered copy;
  - the approved app icon in the desktop sidebar;
  - the 我的 verification card across the desktop width;
  - reasons shown for disabled controls (media authorization; the 奖励 chip);
  - 13 px level badges; media-authorization lines separated;
  - presentation dataset S7: an active conversation through the ordinary messaging API, with the summary and rewards unchanged.
  - No server, store, schema, fixture, migration, authorization, consent, payment or moderation change; no accepted test edited.
- **Evidence (local, final code):**
  - typecheck, build and audit 0; Vitest **2668/2668**; presentation dataset 20/20;
  - Playwright **954 passed, 0 failed, 20 skipped by design** (974), plus a focused 50/50 after one final CSS rule.
  - Kept in the record: the first full run (4 failures in the accepted `rw.spec.ts:165`, caused by the new icon's `<img>`, corrected in code); one transient local publishing failure; the QA sweep (no overflow, no broken image).
- **Not performed:** physical-device, projector, screen-reader and mascot-playback checks (the owner's checklist).
- **Proposed for owner decision:** the classroom-release disposition of the historical Windows findings (report §7).
- **Still binding:** the fifteen hosted Windows failures and every unresolved concurrency finding; OD-M9-42; FC-B2-1, N51, L-M8-16, L-B2-2, the M05 exception; CR-012 open; every agreement below.
- **NOT authorized:** a push of VI-5; reruns or dispatches; a merge or any change to `main`; deployment.
- **Next:** ACC-VI-5 and the classroom deployment authorization (owner).

The status paragraphs below are historical snapshots and are superseded where they conflict with this one.

**CURRENT STATUS — VI-4R ACCEPTED (ACC-VI-4R, 2026-12-09, Beijing time); ONE CONSOLIDATED PUSH AUTHORIZED; VI-5 FINAL POLISH AND CONSOLIDATED QA AUTHORIZED FOR IMPLEMENTATION (AUTH-VI-5; no separate T0).**

- **ACC-VI-4R:** accepted for the classroom prototype.
  - Preserved: the local commits `6ff668f`, `02619ef` and `cb3a8d1`.
  - **D-VI-4R-1 ratified:** the two bounded responsive adaptations of the accepted tests (`vi2a-community.spec.ts` operator strip; `vi2b-chip-focus.spec.ts` at 375 px). The mobile assertions and the equivalent desktop coverage are preserved.
- **Evidence preserved:**
  - Hosted CI `48280300338` (independently verified by the owner): Linux and Windows Vitest 2664/2664; Linux Playwright 934/934; audit 0.
  - VI-4R local: Playwright 948 passed, 0 failed, 14 intentionally skipped; the five earlier desktop failures and their corrections.
- **Consolidated push (authorized once):** the accepted VI-4R work and the acceptance records. Normal hosted CI once; no automatic rerun.
- **AUTH-VI-5:** final polish and consolidated QA, implemented directly:
  - usability at every width; keyboard focus; scrolling, fixed navigation, dialogs and the composer; zh/en wrapping; readability for elderly users; disabled-button explanations; consistent spacing, icons and photographs; obsolete milestone references removed from user-facing text; natural fictional dialogue where safe; mascot motion and reduced motion; a complete presentation walkthrough;
  - micro-interactions: only useful, low-risk refinements;
  - consent, emergency, payment, restriction and moderation language kept precise; no fixture migration for copy; the wardrobe artwork and higher-resolution avatars are optional, with honest placeholders.
  - Deliverables: one consolidated full regression; a physical-device checklist for the owner (physical-device verification is not claimed); a release-readiness report.
- **Still binding:** the fifteen hosted Windows failures and every unresolved concurrency finding; OD-M9-42; FC-B2-1, N51, L-M8-16, L-B2-2, the M05 exception; CR-012 open; every agreement below.
- **NOT authorized:** new features, speculative architecture or refactoring; a push of VI-5; reruns or dispatches; a merge or any change to `main`; deployment.
- **Next:** the hosted CI result, VI-5, then one consolidated ACC-VI-5 and the classroom deployment authorization.

The status paragraphs below are historical snapshots and are superseded where they conflict with this one.

**CURRENT STATUS — CONSOLIDATED ACC-VI-4 PUSH DONE (`de36743..ed2ecff`); HOSTED CI `48280300338` PASSED (THE FIRST CLEAN FULL 934/934); VI-4R RESPONSIVE DESKTOP AND TABLET INTEGRATION IMPLEMENTED AND VERIFIED LOCALLY (AUTH-VI-4R, 2026-12-09, Beijing time); COMMITTED LOCALLY, NOT PUSHED; STOPPED FOR ACC-VI-4R.**

- **Hosted CI `48280300338`** (push, head `ed2ecff`, attempt 1): **success.**
  - linux: audit 0; Vitest 2664/2664; Playwright **934/934** (21.2 min).
  - windows-unit: Vitest 2664/2664 (725.09 s). windows-e2e-smoke: skipped on push.
  - No rerun or dispatch. The local 911/934 run and its corrections stay on record. The fifteen hosted Windows failures and the concurrency findings are unresolved.
- **VI-4R** (report `docs/engineering/VI_4R_REPORT.md`; screenshots `docs/engineering/vi4r-screenshots/`):
  - **Layout:** below 768 px unchanged. 768–1023 px: no phone frame; centred content; the bottom tab bar. From 1024 px: a sidebar (the same tab-bar DOM, restyled), with the operator strip docked above the tabs and the banner across the top.
  - **Screens:** a 2- or 3-column feed; discovery cards in columns, the map beside its selection and wrapping chips; a messaging split pane that reuses the existing screen; a 2-column 我的; reward tiles; 720 px forms and 880 px detail pages.
  - **Unchanged:** one set of business logic. No server, store, schema, fixture, media-route, authorization or consent change.
  - **D-VI-4R-1 (for ratification):** bounded desktop-width adaptations in `vi2a-community.spec.ts` (operator strip) and `vi2b-chip-focus.spec.ts` (run at 375 px). Nothing was weakened at mobile width.
  - **Evidence:** typecheck, build and audit 0; Vitest **2664/2664**; Playwright **948 passed, 14 skipped by design** (962; the new spec runs in the desktop project only), in one consolidated run. Earlier focused failures and their corrections are in the report §2–§3.
- **Recorded for final polish:** the frozen fixture dialogue; the low-resolution avatar sources; the six wardrobe artworks; the motion-playback review (VI5-3-1…6).
- **Still binding:** the fifteen hosted Windows failures and every unresolved concurrency finding; OD-M9-42; FC-B2-1, N51, L-M8-16, L-B2-2, the M05 exception; CR-012 open; every agreement below.
- **NOT authorized:** a push; VI-5; reruns or dispatches; a merge or any change to `main`; deployment.
- **Next:** ACC-VI-4R (owner).

The status paragraphs below are historical snapshots and are superseded where they conflict with this one.

**CURRENT STATUS — VI-4 ACCEPTED (ACC-VI-4, through `c346113`, 2026-12-09, Beijing time); ONE CONSOLIDATED PUSH AUTHORIZED; VI-4R RESPONSIVE INTEGRATION AUTHORIZED FOR IMPLEMENTATION (AUTH-VI-4R; no separate T0).**

- **ACC-VI-4:** accepted for the classroom prototype.
  - Approved: the unified public identity, the photographic integration, the refreshed NPC content, the avatar selection and the remaining SVG fallbacks.
  - Preserved: the ten local commits `f1fea9f`, `7e1525f`, `cf4583b`, `0b491bf`, `62b9949`, `0aedc59`, `1e29843`, `30f3658`, `d94c106` and `c346113`.
- **Actual verification (as recorded, no clean full run claimed):**
  - Vitest 2664/2664; audit 0.
  - Playwright: the full run ended **911/934**; its 23 failures, in three VI-4-affected specs, were corrected and those specs rerun 144/144; a later focused rerun passed 128/128.
  - **No clean full 934/934 run has occurred yet.**
- **Consolidated push (authorized once):** after checking ancestry, asset integrity, the changed files and the working-tree status. Expected hosted results: Vitest 2664, Playwright 934, audit 0. No automatic rerun and no test-budget change.
- **AUTH-VI-4R:** responsive desktop and tablet integration, implemented directly:
  - a sidebar instead of the 430 px frame;
  - adaptive community, discovery, messaging, dashboard, rewards and form layouts;
  - mobile patterns preserved;
  - one set of business logic.
  - A genuine application regression shown by hosted CI is corrected within this batch, with its evidence kept.
- **Recorded for final polish:** the frozen fixture dialogue; the low-resolution avatar sources; the six wardrobe artworks; the motion-playback review (VI5-3-1…6).
- **Still binding:** the fifteen hosted Windows failures and every unresolved concurrency finding; OD-M9-42; FC-B2-1, N51, L-M8-16, L-B2-2, the M05 exception; CR-012 open; every agreement below.
- **NOT authorized:** a further push; VI-5; reruns or dispatches; a merge or any change to `main`; deployment.
- **Next:** the hosted CI result, VI-4R, then ACC-VI-4R.

The status paragraphs below are historical snapshots and are superseded where they conflict with this one.

**CURRENT STATUS — VI-4 IMPLEMENTED AND VERIFIED LOCALLY AS ONE INTEGRATED BATCH (OWNER FINAL DECISION "SIMPLIFICATION AND ACCELERATION", 2026-12-09, Beijing time): UNIFIED PUBLIC IDENTITY, PHOTOGRAPHY, NATURAL FICTIONAL CONTENT; COMMITTED LOCALLY, NOT PUSHED; STOPPED FOR ACC-VI-4.**

- **Owner decision (binding):**
  - The separate companion alias is revoked: one public display name per persona on every surface.
  - Portraits are allowed where suitable assets exist.
  - Complete VI-4 as one batch, with media-format and serving changes authorized.
  - Natural NPC content.
  - Accelerated workflow: inspect, implement, verify, one consolidated report.
  - Supersedes D4, D7 and the CR-VI-4-CREATIVE-REFRESH questions.
- **Report:** `docs/engineering/VI_4_REPORT.md`; screenshots in `docs/engineering/vi4-screenshots/`.
- **Identity:** `parseProfileRow` outputs the owner's display name. Contract field names, the stored column, the fixture and the migrations are unchanged. No other privacy, authorization or consent rule changed.
- **Photography:**
  - Six v2 activity photographs.
  - Six catalogue photographs through the authorized media route: server-only, SHA-pinned, failing closed.
  - Four SVG fallbacks.
  - Portraits for 小陈, 小周 and 小林. Initials for 王阿姨 and 李奶奶 (their face references are restricted to identity continuity), for 李女士 and for staff.
  - AI-generated label on every photograph.
- **Content:** the 29 presentation posts, comments and reviews rewritten, and five bios set through the own-bio API. Reward outcomes unchanged (rw-b3 20/20). The frozen fixture copy is deferred: changing it is checksum-bound and would break persisted v11 databases.
- **Evidence:** Vitest 2664/2664; Playwright 934 (911 in the full run, plus the 23 failures in three VI-4-affected specs, corrected and rerun 144/144); presentation 20/20; typecheck, build and audit 0.
- **Still binding:** the fifteen hosted Windows failures and every unresolved concurrency finding; OD-M9-42; FC-B2-1, N51, L-M8-16, L-B2-2, the M05 exception; CR-012 open; every agreement below.
- **NOT authorized:** a push; VI-4R and VI-5 before ACC-VI-4; reruns or dispatches; a merge or any change to `main`; deployment.
- **Next:** ACC-VI-4 (owner), then VI-4R, VI-5 and controlled classroom deployment.

The status paragraphs below are historical snapshots and are superseded where they conflict with this one.

**CURRENT STATUS — CR-VI-4-CREATIVE-REFRESH T0 PRESENTED (`docs/engineering/VI_4_CONTENT_REFRESH_T0.md`): PHOTO BANK V2 VERIFIED (15/15) AND PROPOSED TO SUPERSEDE THE V1 ACTIVITY SET; 29 PRESENTATION-DATASET COPY REPLACEMENTS DRAFTED AND DRY-RUN VERIFIED; STOPPED FOR OWNER APPROVAL (2026-12-09, Beijing time).**

- **VI-4A:** not started; nothing to preserve.
- **Photo bank v2:**
  - SHA-256 `919b2a46…7831`; extracted privately; nothing copied into the repository.
  - 15/15 files match the manifest; no metadata.
  - Proposed runtime set: six activity photographs (chat, mahjong, park walk, smartphone, reading; grocery for errand).
  - The eight lifestyle images are candidates only. `lake` is deferred (a raster would need a media-route change). The five identifiable catalogue items are unchanged. OD-M9-42 stays open.
  - Required test amendments (NOT authorized): `source-assets.ts` +6 entries; `vi3d-fix1-assets` items 1–2, 22 → 28.
- **Copy:**
  - `qingzhuzhu_npc_copy_v2.csv` was not received; the 29 replacements are drafts.
  - All 29 pass screening, length and uniqueness. A disposable-worktree run of `rw-b3-presentation.test.ts` passed 20/20 with the persona summaries unchanged.
  - **D4 finding:** three accepted dataset strings name 晨光同学 in community content; the drafts remove them.
  - Fixture copy is checksum-frozen: deferral is recommended (decision C). Account bios can be changed through the existing `PATCH /api/me/bio` (decision P-B).
- **NOT authorized:** implementation; asset publication; accepted-test amendments; backend, fixture or policy changes; a push; a merge; deployment.
- **Next:** owner answers to T0 §7.

The status paragraphs below are historical snapshots and are superseded where they conflict with this one.

**CURRENT STATUS — AUTH-VI-3-PORTABILITY-FIX-1 IMPLEMENTED AND VERIFIED LOCALLY (`cf4583b`); VI-4 PRELIMINARY T0 REVIEW RECORDED; THE DEDICATED PHOTO BANK `qingzhuzhu_photo_bank_v1.zip` INVENTORIED READ-ONLY (53/53 FILES MATCH THEIR MANIFEST); STOPPED FOR AUTH-VI-4 (2026-12-09, Beijing time).**

- **Baseline:**
  - remote `de36743`;
  - local `f1fea9f` (the VI-4 T0; the earlier `f1fd0f1` reference was a reporting error, and no such commit exists) and `7e1525f` (the CI record).
  - CI `48259157413` is preserved as recorded. The fifteenth hosted Windows failure is **a deterministic test-portability defect, distinct from the earlier timing and concurrency findings**. Every earlier unresolved finding stays open.
- **PORTABILITY-FIX-1** (`cf4583b`, `tests/unit/vi3-assets.test.ts` only):
  - The `path.relative()` output is normalized to forward slashes before the existing assertions. An inline assertion shows that the Windows forms normalize to exactly the expected values.
  - Every expected path, hash and prohibition is unchanged.
  - Focused asset tests 24/24; typecheck, build and audit 0. No full regression (not required).
  - The Windows run itself awaits the next authorized push.
- **Owner decisions (`VI_4_T0.md` §10.3):**
  - D1: prefer the dedicated fictional AI-generated bank, verified first.
  - D2: selection deferred.
  - D3: initials and image-free fallbacks where approved assets are missing.
  - **D4 approved:** no public mapping between community identities and companion aliases; booking-thread calendar avatars kept.
  - **D5 approved:** circular avatar masking, cropped in the presentation layer, with the source bytes preserved.
  - D6: all ten catalogue illustrations kept; no static bypass of media authorization.
  - D7: exact-path and hash amendments acceptable in principle; **no further accepted-test amendment authorized.**
  - The 28 design-reference images are an older collection: not interchangeable with the bank and not to be published.
- **Photo bank (`VI_4_T0.md` §11):**
  - SHA-256 `6bf9b3a9…0ba8`; extracted privately, outside the repository; nothing copied in.
  - 53/53 files match their hash, size and dimensions; none carries metadata. The manifest records AI-generated fictional crops from four composite generations. It contains no generation terms and does not formally close OD-M9-42.
  - **Catalogue:** P01–P05 are semantically equivalent candidates for 5 identified items. The lake and cooking images are low-resolution, and the cooking image does not match "two dishes". 3 items have no candidate.
  - **Every catalogue item stays SVG in VI-4:** a swap needs a backend media-authorization change and two accepted-test amendments, neither authorized.
  - **Proposed minimal set:** 5 activity illustrations (chat, mahjong, park walk, smartphone, reading; errand image-free); no persona avatars. The affected assertions are `vi1-assets` and `vi3d-fix1-assets` items 1–2.
  - Questions for AUTH-VI-4: §11.8.
- **Local, not pushed:** `f1fea9f`, `7e1525f`, `cf4583b` and this record.
- **Still binding:**
  - OD-VI-ASSETS closed (the artist permission is unchanged; photography provenance is separate); OD-M9-42 open;
  - D-VI-3-1…9; the six wardrobe artworks outstanding; VI5-2D-1…5, VI5-2E-1…6, VI5-3-1…6;
  - the fifteen hosted Windows failures and every unresolved concurrency finding;
  - FC-B2-1, N51, L-M8-16, L-B2-2, the M05 exception; CR-012 open; every agreement below.
- **NOT authorized:**
  - asset publication; VI-4 implementation; further accepted-test amendments;
  - backend, store, database, consent, privacy, media-authorization or moderation changes; dependency or CI changes;
  - artwork generation or photography sourcing;
  - a push; VI-4R and VI-5; reruns or dispatches; a merge or any change to `main`; deployment.
- **Next:** AUTH-VI-4 (owner), with the answers to §11.8.

The status paragraphs below are historical snapshots and are superseded where they conflict with this one.

**CURRENT STATUS — CONSOLIDATED ACC-VI-3 PUSH DONE (`73944a1..de36743`); HOSTED CI `48259157413` FAILED IN WINDOWS-UNIT ONLY (THE FIFTEENTH HOSTED WINDOWS FAILURE: A DETERMINISTIC PATH-SEPARATOR DEFECT IN THE ACCEPTED VI-3A ASSET TEST); VI-4 T0 PRESENTED (`docs/engineering/VI_4_T0.md`); STOPPED FOR AUTH-VI-4 (2026-12-09, Beijing time).**

- **Push (the one authorized):** `7e1ea38`, `f09cb03`, `2b483bb`, `91d0f18`, `1a4dc1f`, `50dc254`, `7aa7dc5`, `00e812c`, `de36743`, after checking ancestry, a clean tree, the changed-file inventory, the 18 asset hashes and the absence of PSDs, studio HTML, handoff archives or other private creative files.
- **Hosted CI `48259157413`** (push, head `de36743`, attempt 1): **failure.** Not rerun or dispatched.
  - linux: audit 0; Vitest 2659/2659; Playwright **922/922** (19.6 min).
  - windows-unit: **2658/2659**. The accepted VI-3A `vi3-assets.test.ts:73` compares `path.relative()` output with forward-slash paths and receives backslashes on Windows. A deterministic test defect, not a timeout or a concurrency finding; the application is unaffected. Recorded as the **fifteenth hosted Windows failure** (`WINDOWS_CI_STABILIZATION_1.md` §6.3 item 15). A one-line separator normalization is proposed for owner decision (`VI_4_T0.md` §9); not applied.
  - windows-e2e-smoke: skipped on push.
- **VI-4 T0:**
  - The only photo bank found is the 28 images embedded in the private design reference (3 obsolete brand variants, 25 photographs; hashes and dimensions recorded; nothing copied into the repository).
  - **No provenance, licence or model-consent record exists; OD-M9-42 and BRAND_LOCK §4 block publication.**
  - Also: none of the 10 consent-governed catalogue items has a substantively equivalent photograph; portraits on companion surfaces would link public aliases to persona names; 小周 and mahjong have no image.
  - Owner decisions D1–D7.
- **Local, not pushed:** the T0 commit and this record.
- **Still binding:** OD-VI-ASSETS closed; D-VI-3-1…9; the six wardrobe artworks outstanding; VI5-2D-1…5; VI5-2E-1…6; VI5-3-1…6; the fifteen hosted Windows failures and every unresolved concurrency finding; FC-B2-1, N51, L-M8-16, L-B2-2, the M05 exception; CR-012 open; every agreement below.
- **NOT authorized:** VI-4 implementation or asset publication; the `vi3-assets.test.ts` correction; a further push; VI-4R and VI-5; reruns or dispatches; a merge or any change to `main`; deployment.
- **Next:** AUTH-VI-4 with D1–D7, and a decision on the fifteenth failure (owner).

The status paragraphs below are historical snapshots and are superseded where they conflict with this one.

**CURRENT STATUS — VI-3 ACCEPTED (ACC-VI-3) AND THE ASSET-TEST CORRECTION ACCEPTED (ACC-VI-3D-FIX-1, at `7aa7dc5`); ONE CONSOLIDATED PUSH AUTHORIZED; VI-4 T0 (PHOTOGRAPHY, AVATARS AND MEDIA) AUTHORIZED (AUTH-VI-4-T0, 2026-12-09, Beijing time).**

- **ACC-VI-3:** accepted for the fictional classroom prototype.
  - Preserved: `7e1ea38` (VI-3A runtime), `f09cb03` (VI-3A report), `2b483bb` (lifecycle correction), `91d0f18` (VI-3B), `1a4dc1f` (VI-3C), `50dc254` (VI-3D report and materials), `7aa7dc5` (asset-test amendment), `00e812c` (supplementary records).
  - The Chinese mobile and English desktop visual composition is accepted. Every previously approved deviation stays approved.
  - The wardrobe presentation is accepted **temporarily**; the six accessory artworks remain outstanding creative deliverables.
  - **The owner received static previews, not playable motion files. Actual motion-playback review has NOT occurred** and is a mandatory VI-5 item (VI5-3-1…6, `08_ROADMAP_OPEN_ITEMS.md` §8.11).
  - No further VI-3 application change is authorized.
- **ACC-VI-3D-FIX-1** at `7aa7dc5`: exact normalized-path exemptions, the 18 artist hashes, the four brand-icon hashes, every unauthorized-asset prohibition, Windows and Linux normalization and the seven new tests are preserved. It is the only accepted-test amendment in VI-3 and authorizes no broad relaxation during VI-4.
- **Evidence preserved:** Vitest 2659/2659; Playwright 922/922; focused 24/24, 440/440, 188/188; the runtime fidelity and lifecycle evidence; the original 2651/2652; every mutation result and correction; the fourteen hosted Windows failures; every unresolved concurrency finding. OD-VI-ASSETS stays closed. No general CI waiver or final-release approval.
- **Consolidated push (authorized once):** the eight local commits plus this record, after verifying ancestry, a clean tree, the changed-file inventory, the asset hashes and the absence of private creative material. Normal hosted CI once; expected Vitest 2659, Playwright 922, audit 0. No rerun, dispatch, timeout, worker or database-policy change; no merge or deployment.
- **AUTH-VI-4-T0:** a T0 for photography, avatars and media: an inventory of the actual files, mappings, placement, the media-authorization analysis, the allowlist and verification. No implementation, asset generation or asset publication.
- **Still binding:** OD-VI-ASSETS closed; D-VI-3-1…9; the six wardrobe artworks outstanding; VI5-2D-1…5; VI5-2E-1…6; VI5-3-1…6; the fourteen hosted Windows failures and every unresolved concurrency finding; FC-B2-1, N51, L-M8-16, L-B2-2, the M05 exception; CR-012 open; every agreement below.
- **NOT authorized:** VI-4 implementation or asset publication; a further push; accepted-test edits; VI-4R and VI-5; reruns or dispatches; a merge or any change to `main`; deployment.
- **Next:** the hosted CI result, the VI-4 T0, then AUTH-VI-4.

The status paragraphs below are historical snapshots and are superseded where they conflict with this one.

**CURRENT STATUS — VI-3 PRELIMINARY ENGINEERING REVIEW AND INTEGRATED CHINESE MOBILE VISUAL REVIEW RECORDED; AUTH-VI-3D-FIX-1 IMPLEMENTED AND VERIFIED (`7aa7dc5`); FULL VITEST 2659/2659 (2026-12-09, Beijing time); COMMITTED LOCALLY, NOT PUSHED; STOPPED FOR ACC-VI-3.**

- **Preserved:** `7e1ea38`, `f09cb03`, `2b483bb`, `91d0f18`, `1a4dc1f`, `50dc254`. The remote checkpoint stays at `73944a1`.
- **Deviations (owner):**
  - D-VI-3B-1 approved; D-VI-3B-2 approved.
  - D-VI-3C-1 approved **temporarily**: the neutral placeholders, the ownership and equipment labels and the text equip confirmation stay. The six wardrobe artworks remain outstanding; the visual wardrobe is not complete.
  - D-VI-3C-2 approved subject to motion review: the static ending after Greeting; no unapproved transition.
- **AUTH-VI-3D-FIX-1** (`7aa7dc5`; an explicit, single exception to the accepted-test prohibition):
  - `tests/unit/vi1-assets.test.ts` now exempts, by exact normalized path, only the 18 approved mascot images (each while its SHA-256 matches), `client/mascot/Mascot.tsx`, `client/mascot/rig.ts` and their two directories. Every other VI-1 prohibition and the four brand-icon hashes are unchanged.
  - New `tests/support/source-assets.ts` and `tests/unit/vi3d-fix1-assets.test.ts` (7 tests): the original predicate flags exactly the 22 paths; the amendment exempts exactly them; other mascot, WebP, PSD, archive and studio paths stay forbidden; a changed byte is detected; Windows and Linux path forms agree.
  - Evidence: focused asset tests 24/24; **Vitest 2659/2659** (2652 + 7); typecheck, build and audit 0. Playwright 922/922 kept (no new browser run).
  - Preserved as recorded: the original Vitest 2651/2652; focused 440/440 and 188/188; the mutation results; the detached-canvas defect and its correction; every failed run.
- **Integrated visual review (owner):** the Chinese mobile design is approved: the community hero, the 我的 mascot placement, the rewards overview, progression, shop, wallet, temporary wardrobe, friendly empty states and the restricted-account exclusion. The original artwork is preserved.
  - Static screenshots establish composition approval only, not motion playback. The motion review and the English desktop review stay outstanding.
  - **Deferred refinements (not authorized):** greater mascot prominence on the rewards screen where appropriate; removing the temporary missing-artwork copy once accessories are integrated; rendering equipped accessories after their artwork is approved.
- **Still binding:** OD-VI-ASSETS closed; D-VI-3-1…9; the six wardrobe artworks outstanding; VI5-2D-1…5; VI5-2E-1…6; the fourteen hosted Windows failures and every unresolved concurrency finding; FC-B2-1, N51, L-M8-16, L-B2-2, the M05 exception; CR-012 open; every agreement below.
- **NOT authorized:** a push; further accepted-test edits; application changes; wardrobe artwork; the deferred refinements; VI-4, VI-4R and VI-5; reruns or dispatches; a merge or any change to `main`; deployment.
- **Next:** formal ACC-VI-3 (owner).

The status paragraphs below are historical snapshots and are superseded where they conflict with this one.

**CURRENT STATUS — ACC-VI-2E-FIX-1 AND ACC-VI-3A-VISUAL RECORDED; VI-3B PLACEMENTS AND VI-3C REWARDS PRESENTATION IMPLEMENTED; VI-3D INTEGRATED VERIFICATION DONE (AUTH-VI-3B/C/D, 2026-12-09, Beijing time); COMMITTED LOCALLY, NOT PUSHED; STOPPED FOR ACC-VI-3. FULL VITEST IS 2651/2652: ONE ACCEPTED TEST CONFLICTS WITH ACCEPTED VI-3A (OWNER DECISION D-VI-3D-1).**

- **Accepted (owner):**
  - ACC-VI-2E-FIX-1 at `da11bd4` (record `73944a1`);
  - VI-3A preliminary review, then **ACC-VI-3A-VISUAL** at `7e1ea38` (materials `f09cb03`): D-VI-3A-1…4; the padding differences and the relaxed-arm clip edge; the original artwork unretouched; the once ending kept; all eight animations kept, with no automatic Laugh.
  - The padded component is not described as pixel-identical to the studio.
- **Commits (local):**
  - `2b483bb`: a runtime lifecycle guard (D-VI-3B-2, below);
  - `91d0f18`: VI-3B;
  - `1a4dc1f`: VI-3C;
  - the VI-3D documentation commit.
  - Report: `docs/engineering/VI_3_REPORT.md`; review materials: `docs/engineering/vi3-screenshots/` (screens zh/en × 375/1280 and motion GIFs, from the accepted presentation dataset).
- **VI-3B:**
  - the community hero (Idle);
  - 我的 rewards card (static, only for a confirmed active account);
  - Think on discovery no-results and on empty favourites;
  - exclusions tested on safety, consent, payment, moderation, enforcement and OPS screens.
- **VI-3C:**
  - the rewards hero: the server's level and worn items as text; no item is drawn; shown only for a confirmed active account;
  - Greeting once per identity per page session, then Idle;
  - Celebrate only after the confirmed 2xx of a purchase;
  - Walk only while the first read is genuinely pending beyond 400 ms;
  - the level ladder; a text-only preview that never equips;
  - no character in the wardrobe (D-VI-3C-1).
- **VI-3D evidence (at `1a4dc1f`):**
  - typecheck, build and audit 0;
  - **Vitest 2651/2652**: the accepted `vi1-assets.test.ts:29` forbids mascot files under `src/`, and **it already fails at accepted `7e1ea38`** (VI-3A ran no full Vitest). It is not edited.
  - **Playwright 922/922** (846 + 24 VI-3A + 24 VI-3B + 28 VI-3C);
  - focused 440/440 and 188/188; 3 mutation checks detected; failed runs kept (report §3.5).
- **Deviations and decisions:**
  - D-VI-3B-1: one line in `Me.tsx`, outside the allowlist.
  - **D-VI-3B-2:** Preact 11 defers effect cleanup after paint, so the accepted runtime painted one frame onto a detached canvas. Fixed with a connectedness guard.
  - D-VI-3C-1: no wardrobe hero or equip Celebrate; the accepted `rw.spec.ts:165` requires no images in the wardrobe.
  - D-VI-3C-2: Greeting ends on the static original.
  - **D-VI-3D-1:** the accepted-test conflict; a narrowed assertion is proposed.
- **Still binding:** OD-VI-ASSETS closed; D-VI-3-1…9; the six wardrobe artworks outstanding (the temporary wardrobe is not the completed visual wardrobe); VI5-2D-1…5; VI5-2E-1…6; the fourteen hosted Windows failures and every unresolved concurrency finding; FC-B2-1, N51, L-M8-16, L-B2-2, the M05 exception; CR-012 open; every agreement below.
- **NOT authorized:** a push; accepted-test edits (including `vi1-assets.test.ts`); wardrobe artwork; VI-4, VI-4R and VI-5; reruns or dispatches; a merge or any change to `main`; deployment.
- **Next:** ACC-VI-3 and a decision on D-VI-3D-1 (owner).

The status paragraphs below are historical snapshots and are superseded where they conflict with this one.

**CURRENT STATUS — HOSTED CI `48241046093` (PUSH `5e3efc6..73944a1`, FIX-1) PASSED; VI-3A MASCOT RUNTIME IMPLEMENTED AND VERIFIED LOCALLY (AUTH-VI-3A, 2026-12-09, Beijing time); COMMITTED LOCALLY, NOT PUSHED; STOPPED FOR ACC-VI-3A-VISUAL.**

- **Hosted CI `48241046093`** (push, head `73944a1`, attempt 1): **success.**
  - linux: audit 0; Vitest 2642/2642 (139.33 s); Playwright **846/846** (826 + 20 FIX-1), 17.8 min.
  - windows-unit: Vitest 2642/2642 (697.42 s). windows-e2e-smoke: skipped on push.
  - No rerun or dispatch. It resolves none of the fourteen hosted Windows failures or the concurrency findings.
- **VI-3A** (implementation `7e1ea38`; report `docs/engineering/VI_3A_REPORT.md`; review materials `docs/engineering/vi3a-review/`):
  - `rig.ts`: a line-by-line port of Mascot Studio v0.3, composed with DOMMatrix as in the studio; drawn bit-identical to the studio at 600 × 617 (9 presets × 48 phases);
  - `Mascot.tsx`: decorative Canvas 2D component; static originals while loading, under reduced motion, on error and after `once`; one loop, stopped when hidden, offscreen or unmounted; DPR capped at 2; one animated mascot per screen;
  - the 18 artist WebPs, byte-identical (hashes tested); `NOTICE.md` lists them under the existing notice;
  - a private review harness under `tests/` (no application route or control); not placed in any screen.
  - Evidence: typecheck, build, audit 0; unit 10/10; e2e 24/24 twice; 2 mutation checks detected. Failed runs and their corrections are kept (report §3.1).
- **For owner decision (ACC-VI-3A-VISUAL):** D-VI-3A-1…4 and observations O-1…O-5 (report §7), including the 12-unit padding that keeps Greeting unclipped and the `once` ending.
- **Still binding:** OD-VI-ASSETS closed; D-VI-3-1…9; VI5-2D-1…5; VI5-2E-1…6; the fourteen hosted Windows failures and every unresolved concurrency finding; FC-B2-1, N51, L-M8-16, L-B2-2, the M05 exception; CR-012 open; every agreement below.
- **NOT authorized:** a push of VI-3A; VI-3B placements; VI-3C; wardrobe artwork; VI-4, VI-4R and VI-5; reruns or dispatches; a merge or any change to `main`; deployment.
- **Next:** ACC-VI-3A-VISUAL (a separate owner decision).

The status paragraphs below are historical snapshots and are superseded where they conflict with this one.

**CURRENT STATUS — AUTH-VI-2E-FIX-1 (HEADER BADGE) IMPLEMENTED AND VERIFIED; ACC-VI-3-T0 (D-VI-3-1…9 APPROVED); AUTH-VI-3A (MASCOT RUNTIME ONLY) GRANTED (2026-12-09, Beijing time).**

- **AUTH-VI-2E-FIX-1:** one scoped rule in `styles.css` (`.vi2e-head .badge { white-space: normal; max-width: 100%; }`) and the new `tests/e2e/vi2e-fix1-badge.spec.ts` (20 tests).
  - Detection: 6/20 fail on the uncorrected code; 20/20 pass with the correction.
  - The accepted E8 and `vi2e-me:99` reproduce the hosted "400 > 375" under DejaVu Sans and pass after the correction (100/100).
  - Focused 156/156 with the default fonts; typecheck, build and audit 0.
  - Report `VI_2E_REPORT.md` §11.
- **Hosted CI `48159033740`:** recorded as it is (Linux 824/826; the fourteenth hosted Windows failure). No general CI waiver; no rerun, dispatch, timeout, worker or database-policy change.
- **One consolidated push (authorized once):** `795416c` plus the FIX-1 commit and its documentation; normal hosted CI once. No VI-3 work is pushed.
- **ACC-VI-3-T0:**
  - D-VI-3-1: the studio pivots, layer order and motion are reproduced exactly.
  - D-VI-3-2: temporary; the six wardrobe artworks remain outstanding deliverables.
  - D-VI-3-3: the split-foot walk is reproduced; its placement is subject to review.
  - D-VI-3-4: "HA!" is kept.
  - D-VI-3-5: no automatic Laugh placement.
  - D-VI-3-6: Greeting frequency (applies after VI-3B).
  - D-VI-3-7: the group order.
  - D-VI-3-8: a static mascot on 我的.
  - D-VI-3-9: FIX-1 first.
- **AUTH-VI-3A:** the runtime only, with the 18 verified artist images, Canvas 2D and no dependency, plus a private review harness. Committed locally, not pushed. STOP for ACC-VI-3A-VISUAL.
- **Still binding:** OD-VI-ASSETS closed; VI5-2D-1…5; VI5-2E-1…6; the fourteen hosted Windows failures and every unresolved concurrency finding; FC-B2-1, N51, L-M8-16, L-B2-2, the M05 exception; CR-012 open; every agreement below.
- **NOT authorized:** VI-3B placements; the VI-3C rewards redesign; wardrobe artwork generation; VI-4, VI-4R and VI-5; a further push; reruns or dispatches; a merge or any change to `main`; deployment.

The status paragraphs below are historical snapshots and are superseded where they conflict with this one.

**CURRENT STATUS — HOSTED CI `48159033740` (PUSH `c0bf0b3..5e3efc6`) FAILED: A VI-2E HEADER-BADGE OVERFLOW ON LINUX AND THE FOURTEENTH HOSTED WINDOWS FAILURE; VI-3 T0 (MASCOT, ANIMATION AND REWARDS INTEGRATION) PRESENTED (`docs/engineering/VI_3_T0.md`); STOPPED FOR AUTH-VI-3 (2026-12-08, Beijing time).**

- **Hosted CI `48159033740`** (push, head `5e3efc6`, attempt 1): **failure.** Not rerun or dispatched.
  - **linux** (job `147806224260`): audit 0; Vitest 2642/2642 (142.87 s).
    - Playwright **824/826** (17.8 min): the accepted `m10.spec.ts:252` E8 and the new `vi2e-me.spec.ts:99`, both English mobile, "horizontal overflow 400 > 375".
    - Diagnosed read-only (`VI_2E_REPORT.md` §10): the VI-2E header status badge does not wrap. It is reproduced with DejaVu Sans (400 px); it is hidden by the local Inter font (375 px).
    - A genuine VI-2E regression. Not fixed. Proposed one-rule CSS correction: AUTH-VI-2E-FIX-1, for owner decision.
  - **windows-unit** (job `147806224805`): 2640/2642 (146/148 files, 659.15 s). Two timeouts against explicit 20 000 ms budgets:
    - the accepted `m08-migration.test.ts:162` (27 312 ms);
    - the accepted `rw-watermark.test.ts:121` (24 510 ms).
    - Recorded as the **fourteenth hosted Windows failure** (`WINDOWS_CI_STABILIZATION_1.md` §6.3 item 14; L-B2-2 class); the cause is not established.
  - windows-e2e-smoke: skipped on push.
- **VI-3 T0:**
  - inventory: the 18 artist WebPs, 600 × 617 RGBA, hashes verified; the v0.3 studio rig, with layers, pivots, durations, motion, poses and accents; the motion sheet; BRAND_LOCK usage rules;
  - missing assets: no wardrobe artwork for any of the six cosmetics; the pivots are studio estimates;
  - a Canvas 2D runtime ported line by line from the studio, with no dependency, and static originals under reduced motion;
  - the 8-animation mapping; the placement and exclusion matrix; rewards and wardrobe proposals; contracts and invariants;
  - allowlists VI-3A…D; verification; the ACC-VI-3A-VISUAL gate; owner decisions D-VI-3-1…9.
- **Local, not pushed:** the T0 and CI-record commit. No asset is copied into the repository.
- **Still binding:** OD-VI-ASSETS closed; VI5-2D-1…5; VI5-2E-1…6; the fourteen hosted Windows failures and every unresolved concurrency finding; FC-B2-1, N51, L-M8-16, L-B2-2, the M05 exception; CR-012 open; every agreement below.
- **NOT authorized:** AUTH-VI-2E-FIX-1 (the badge correction); VI-3 implementation or asset publication; VI-4, VI-4R and VI-5; a further push; reruns or dispatches; a merge or any change to `main`; deployment.
- **Next:** AUTH-VI-3 and a decision on AUTH-VI-2E-FIX-1 (separate owner decisions).

The status paragraphs below are historical snapshots and are superseded where they conflict with this one.

**CURRENT STATUS — VI-2E ACCEPTED (ACC-VI-2E, 2026-12-08, Beijing time); ONE CONSOLIDATED PUSH AUTHORIZED; VI-3 T0 (MASCOT, ANIMATION AND REWARDS INTEGRATION) AUTHORIZED (AUTH-VI-3-T0).**

- **ACC-VI-2E:** accepted for the fictional classroom prototype.
  - Commits preserved: `6946613` (T0), `41cbe5b` (implementation), `3153e27` (report and screenshots), `9f31cbd` (preliminary-review record).
  - The Chinese mobile and English desktop visual review is satisfactory.
  - Approved: D-VI-2E-R1, R2 and R3; the dashboard, header, rewards entry, family section, restriction warning and secondary screens.
  - Capability conditions and VI5-2E-1…6 preserved. No further VI-2E implementation or local regression cycle.
- **Evidence preserved:**
  - Vitest 2642/2642; Playwright 826/826; focused 538/538; the 36 new tests; 8 mutation detections;
  - the two original failed tests and their locator correction;
  - the thirteen hosted Windows failures and every unresolved concurrency finding.
- OD-VI-ASSETS stays closed.
- **Consolidated push (authorized once):** the local commits plus this record. Normal hosted CI once; expected Vitest 2642, Playwright 826, audit 0. No rerun, dispatch, timeout, worker or database-policy change; no merge or deployment.
- **AUTH-VI-3-T0:** a T0 for mascot, animation and rewards integration (the approved artist assets and Mascot Studio v0.3). No implementation or asset publication.
- **Still binding:** FC-B2-1, N51, L-M8-16, L-B2-2, the M05 exception; CR-012 open; VI5-2D-1…5; every agreement below.
- **NOT authorized:** VI-3 implementation or asset publication; VI-4, VI-4R and VI-5; a further push; reruns or dispatches; a merge or any change to `main`; deployment.
- **Next:** the hosted CI result, the VI-3 T0, then AUTH-VI-3.

The status paragraphs below are historical snapshots and are superseded where they conflict with this one.

**CURRENT STATUS — ACC-VI-2E-T0 AND AUTH-VI-2E GRANTED; VI-2E PERSONAL DASHBOARD AND SECONDARY SCREENS IMPLEMENTED AND VERIFIED LOCALLY (2026-12-08, Beijing time); COMMITTED LOCALLY, NOT PUSHED; PRESENTED FOR ACC-VI-2E; NOT ACCEPTED.**

- **Baseline:** remote `c0bf0b3`; T0 `6946613`; hosted CI `48143446158` accepted as recorded.
- **Owner decisions applied:**
  - D-VI-2E-1: first-character avatars from the display name;
  - D-VI-2E-2: no derived verification mark; the served status is shown;
  - D-VI-2E-3: 我的陪伴主页 to the existing read-only own profile;
  - D-VI-2E-4: option A, a rewards card with no figures and no rewards request, with a VI-3 mascot slot;
  - D-VI-2E-5: the section order, with the banner directly below the header;
  - D-VI-2E-6: Family, Policy and restriction presentation in scope; the rest deferred;
  - D-VI-2E-7: one group;
  - D-VI-2E-8: compared with the supplied reference (no material conflict; the sample statistics, income, verification chip, view switch and unsupported settings are not copied).
- **Commits (local):**
  - implementation `41cbe5b` (client only, within the T0 allowlist, plus the new `tests/e2e/vi2e-me.spec.ts`);
  - the documentation commit that adds this paragraph.
  - Report: `docs/engineering/VI_2E_REPORT.md`; screenshots: `docs/engineering/vi2e-screenshots/`.
- **Evidence (local):**
  - typecheck and build pass; audit 0; Vitest **2642/2642**;
  - focused Playwright 538/538; full Playwright **826/826** (790 + 36 new) in one run; accepted tests unchanged;
  - mutation checks 8/8 detected;
  - one failed first run of the new spec (2 of 36; a test-design locator error, corrected) is recorded in report §3.1.
- **VI-2E preliminary engineering review (2026-12-08):** satisfactory pending visual review; D-VI-2E-R1, R2 and R3 approved; 小周's own-profile shortcut approved under the existing capability condition, never implying eligibility for paid requests; Notices.tsx unchanged; VI5-2E-1…6 preserved (report §8). Still local, not pushed; STOP for ACC-VI-2E.
- **For owner decision (ACC-VI-2E):** D-VI-2E-R1…R3 and observations O-1, O-2 (report §5).
- **VI-5 checklist:** VI5-2E-1…6 (recurring plans, reviews, appeals, media authorization, operator and moderator screens, stale copy) in `08_ROADMAP_OPEN_ITEMS.md` §8.10.
- **Still binding:** OD-VI-ASSETS closed; VI5-2D-1…5; the thirteen hosted Windows failures and every unresolved concurrency finding; FC-B2-1, N51, L-M8-16, L-B2-2, the M05 exception; CR-012 open; every agreement below.
- **NOT authorized:** a push; VI-3–VI-5 and VI-4R; reruns or dispatches; a merge or any change to `main`; deployment.
- **Next:** ACC-VI-2E (a separate owner decision).

The status paragraphs below are historical snapshots and are superseded where they conflict with this one.

**CURRENT STATUS — VI-2D ACCEPTED AND PUSHED (`26e0b27..c0bf0b3`); HOSTED CI `48143446158` PASSED; VI-2E T0 (PERSONAL DASHBOARD AND SECONDARY SCREENS) PRESENTED (`docs/engineering/VI_2E_T0.md`); STOPPED FOR AUTH-VI-2E (2026-12-08, Beijing time).**

- **Push (the one authorized):** `4e89284`, `82bcc8e`, `3e09147`, `3d94a7f`, `6af4ea1` and `c0bf0b3` (the ACC-VI-2D record), after checking ancestry, a clean tree and the changed-file inventory (no server, store, domain, schema, fixture, package or CI file).
- **Hosted CI `48143446158`** (push, head `c0bf0b3`, attempt 1): **success.**
  - linux (job `147750965595`): audit 0; Vitest 2642/2642 (148 files, 134.53 s); Playwright **790/790**, 17.0 min.
  - windows-unit (job `147750964974`): Vitest 2642/2642 (148 files, 667.81 s).
  - windows-e2e-smoke: skipped on push.
  - No rerun or dispatch. It resolves none of the thirteen hosted Windows failures or the concurrency findings.
- **VI-2E T0:** inventory, role and capability mapping, dashboard layout, secondary-screen scope, micro-interactions, the exact allowlist, invariants and verification criteria; owner decisions D-VI-2E-1…8.
  - The recurring-plan, review, appeal, media-authorization and operator screens are proposed for VI-5; rewards for VI-3.
  - Nothing invented: no balances, levels, counts, settings or capabilities.
- **Local, not pushed:** the T0 commit that adds this paragraph.
- **Still binding:** OD-VI-ASSETS closed; VI5-2D-1…5; the thirteen hosted Windows failures; FC-B2-1, N51, L-M8-16, L-B2-2, the M05 exception; CR-012 open; every agreement below.
- **NOT authorized:** VI-2E implementation; VI-3–VI-5 and VI-4R; a further push; reruns or dispatches; a merge or any change to `main`; deployment.
- **Next:** AUTH-VI-2E (a separate owner decision), with D-VI-2E-1…8.

The status paragraphs below are historical snapshots and are superseded where they conflict with this one.

**CURRENT STATUS — VI-2D ACCEPTED (ACC-VI-2D, 2026-12-08, Beijing time); ONE CONSOLIDATED PUSH AUTHORIZED; VI-2E T0 (PERSONAL DASHBOARD AND SECONDARY SCREENS) AUTHORIZED (AUTH-VI-2E-T0).**

- **ACC-VI-2D:** accepted for the fictional classroom prototype.
  - Commits preserved: `4e89284` (T0), `82bcc8e` (Group 1), `3e09147` (Group 2), `3d94a7f` (report and screenshots), `6af4ea1` (supplementary visual evidence).
  - The visual review is complete. Approved: the ordinary order, negotiation, booking and visit interfaces, and the pending-payment, pending-acceptance, uncertain-outcome, family-manager and emergency-warning screenshots.
  - D-VI-2D-R1 and R2 stay approved. Functional, financial, consent and safety contracts preserved.
  - No further VI-2D implementation or local regression cycle.
- **VI-5 visual QA items** VI5-2D-1…5 (`VI_2D_REPORT.md` §9.1; `08_ROADMAP_OPEN_ITEMS.md` §8.9): reviewed before the final classroom release. They are not authorization, and none may change actions, confirmations, transitions or authorization.
- **Evidence preserved:**
  - Vitest 2642/2642; Playwright 790/790; focused 338/338 and 248/248; the 50 new browser tests;
  - the eight initial focused failures and their corrections; the screenshot-only method;
  - the thirteen hosted Windows failures and every unresolved concurrency finding.
- OD-VI-ASSETS stays closed. This is not a general CI waiver or a final-release approval.
- **Consolidated push (authorized once):** the five commits plus this record. Normal hosted CI once; expected Vitest 2642, Playwright 790, audit 0. No rerun, dispatch, timeout, worker or database-policy change; no merge or deployment.
- **AUTH-VI-2E-T0:** a T0 for the personal dashboard and secondary screens (DESIGN-007F with the approved brand). No implementation.
- **Still binding:** FC-B2-1, N51, L-M8-16, L-B2-2, the M05 exception; CR-012 open; every agreement below.
- **NOT authorized:** VI-2E implementation; VI-3–VI-5 and VI-4R; a further push; reruns or dispatches; a merge or any change to `main`; deployment.
- **Next:** the hosted CI result, the VI-2E T0, then AUTH-VI-2E.

The status paragraphs below are historical snapshots and are superseded where they conflict with this one.

**CURRENT STATUS — ACC-VI-2D-T0 AND AUTH-VI-2D GRANTED; VI-2D ORDERS, NEGOTIATIONS AND BOOKINGS IMPLEMENTED AND VERIFIED LOCALLY (2026-12-08, Beijing time); COMMITTED LOCALLY, NOT PUSHED; PRESENTED FOR ACC-VI-2D; NOT ACCEPTED.**

- **Owner decisions applied:**
  - D-VI-2D-1: DESIGN-007G is the current order-detail reference, not claimed as the historical Option A (007I/J/K standards).
  - D-VI-2D-2: operator screens, recurring plans and the review panel are not restyled.
  - D-VI-2D-3: the shared terms form is restyled, with VI-2B regressions verified.
  - D-VI-2D-4: a one-page order form in three titled sections.
  - D-VI-2D-5 and 6: no slide-to-confirm; no status tabs.
  - D-VI-2D-7: no cover imagery (VI-4).
  - D-VI-2D-8: two groups.
- **Commits (local):**
  - T0 `4e89284` (preserved);
  - Group 1, orders and negotiations: `82bcc8e`;
  - Group 2, bookings and the visit: `3e09147`;
  - the documentation commit that adds this paragraph.
  - Client only, within the T0 allowlist, plus two new specs. Report: `docs/engineering/VI_2D_REPORT.md`; screenshots: `docs/engineering/vi2d-screenshots/`.
- **Evidence (local):**
  - Typecheck and build pass; audit 0.
  - Vitest **2642/2642**.
  - Focused Playwright: Group 1 338/338; Group 2 248/248.
  - Full Playwright **790/790** (740 + 50 new) in one run.
  - Accepted tests unchanged.
  - One failed first run of the new orders spec (8 of 30; two test-design errors, corrected) is recorded in report §5.
- **VI-2D preliminary engineering review (2026-12-08):** satisfactory pending visual review; D-VI-2D-R1 and R2 approved; review screenshots in `docs/engineering/vi2d-screenshots/review/` (report §8). Still local, not pushed; STOP for ACC-VI-2D.
- **For owner decision (ACC-VI-2D):** D-VI-2D-R1 (the accepted card order on the booking screen is kept) and D-VI-2D-R2 (the self-labelled status rows), report §4.
- **Still binding:** OD-VI-ASSETS closed; the thirteen hosted Windows failures and every unresolved concurrency finding; FC-B2-1, N51, L-M8-16, L-B2-2, the M05 exception; CR-012 open; every agreement below.
- **NOT authorized:** VI-2E; VI-3–VI-5 and VI-4R; a push; reruns or dispatches; a merge or any change to `main`; deployment.
- **Next:** ACC-VI-2D (a separate owner decision).

The status paragraphs below are historical snapshots and are superseded where they conflict with this one.

**CURRENT STATUS — HOSTED CI `48120143157` PASSED (PUSH `536966d..26e0b27`); VI-2D T0 (ORDERS, NEGOTIATIONS AND BOOKINGS) PRESENTED (`docs/engineering/VI_2D_T0.md`); STOPPED FOR AUTH-VI-2D (2026-12-08, Beijing time).**

- **Push (the one authorized):** `1cd568c`, `39d5be3`, `d8df9bd`, `26e0b27` on `claude/nice-wright-j9l9zl`. Checked before pushing: ancestry, a clean tree and the changed-file inventory (no server, store, domain, schema, fixture, package or CI file).
- **Hosted CI `48120143157`** (push, head `26e0b27`, attempt 1): **success.**
  - linux (job `147668179197`): audit 0; Vitest 2642/2642 (148 files, 117.87 s); Playwright **740/740** (728 + 12), 15.3 min.
  - windows-unit (job `147668178884`): Vitest 2642/2642 (148 files), 917.77 s.
  - windows-e2e-smoke: skipped on push.
  - No rerun or dispatch. This passing run resolves none of the thirteen hosted Windows failures or the concurrency findings; they stay as recorded.
- **VI-2D T0:** reference status, the screen and route inventory, proposed layouts, contracts, micro-interaction placement, the exact allowlist, verification criteria, the split recommendation, and owner decisions D-VI-2D-1…8.
  - **Gap reported:** Order Detail Option A is not identifiable. The private reference has no "Option A" label; its only order-detail screen is DESIGN-007G 需求详情, and the handoff names Option A without containing it. No approval is reconstructed (D-VI-2D-1).
  - Not adopted: the reference's linear six-step visit tracker, its success screen and mascot, its photographs and sample identities, its status filter tabs, and chat bubbles inside the negotiation.
  - Proposed: one AUTH-VI-2D, two implementation groups (orders and negotiations; bookings and the visit), one full suite and one ACC-VI-2D.
- **Local, not pushed:** the T0 commit that adds this paragraph. A further push is not authorized.
- **Still binding:** OD-VI-ASSETS closed; the thirteen hosted Windows failures; FC-B2-1, N51, L-M8-16, L-B2-2, the M05 exception; CR-012 open; every agreement below.
- **NOT authorized:** VI-2D implementation; VI-3–VI-5 and VI-4R; a further push; reruns or dispatches; a merge or any change to `main`; deployment.
- **Next:** AUTH-VI-2D (a separate owner decision), with D-VI-2D-1…8.

The status paragraphs below are historical snapshots and are superseded where they conflict with this one.

**CURRENT STATUS — VI-2C ACCEPTED (ACC-VI-2C, at `39d5be3`); NOTIFICATION READ CORRECTION ACCEPTED (ACC-VI-2C-FIX-1, at `d8df9bd`); ONE CONSOLIDATED PUSH AUTHORIZED; VI-2D T0 (ORDERS, NEGOTIATIONS AND BOOKINGS) AUTHORIZED (AUTH-VI-2D-T0, 2026-12-08, Beijing time).**

- **ACC-VI-2C:** accepted at `39d5be3` (`39d5be3673ce932dc17b6109a0e00068de61a93d`).
  - Visual review: the Chinese mobile review is complete and satisfactory. The remaining English desktop visual evidence is collected during subsequent review or VI-5.
  - Approved: the inbox, conversation layout, bubbles, date separators, composer, notification centre, booking-chat warnings and send-outcome presentation.
  - D-VI-2C-1…5 approved; D-VI-2C-4 is resolved by FIX-1.
  - The shared `refused` outcome is approved for definite local refusals and authoritative server rejections, with their distinct explanations kept. Uncertain-outcome handling and exact manual retry are preserved.
- **ACC-VI-2C-FIX-1:** accepted at `d8df9bd` (`d8df9bd8242e642a10734b14b77eb4d5172f2431`).
- **No further VI-2C implementation and no local full-suite rerun.**
- **Evidence preserved:**
  - Vitest 2642/2642; the original Playwright 728/728; the 40 VI-2C tests; 6 mutation detections;
  - FIX-1: 12/12 new tests, 236/236 focused, 8 pre-fix detections;
  - every documented failed run and test-harness correction;
  - the thirteen hosted Windows failures and every unresolved concurrency finding. No concurrency problem is claimed resolved.
- OD-VI-ASSETS stays closed.
- **Consolidated push (authorized once):** `1cd568c`, `39d5be3`, `d8df9bd` and this record, after verifying ancestry, the changed-file inventory and a clean tree.
  - Normal hosted CI once; expected Vitest 2642, Playwright 740 (728 + 12), audit 0. Every result is recorded as it is.
  - No rerun, dispatch, timeout, worker or database-policy change; no merge or deployment.
- **AUTH-VI-2D-T0:** a T0 for orders, negotiations and bookings, with Order Detail Option A as the preferred visual reference. No implementation.
- **Still binding:** the thirteen hosted Windows failures; FC-B2-1, N51, L-M8-16, L-B2-2, the M05 exception; CR-012 open; every agreement below.
- **NOT authorized:** VI-2D implementation; VI-3–VI-5 and VI-4R; a further push; reruns or dispatches; a merge or any change to `main`; deployment.
- **Next:** the hosted CI result, the VI-2D T0, then AUTH-VI-2D.

The status paragraphs below are historical snapshots and are superseded where they conflict with this one.

**CURRENT STATUS — VI-2C PRELIMINARY ENGINEERING REVIEW RECORDED; NOTIFICATION READ CORRECTION IMPLEMENTED AND VERIFIED LOCALLY (AUTH-VI-2C-FIX-1, 2026-12-08, Beijing time); COMMITTED SEPARATELY, LOCALLY, NOT PUSHED; `39d5be3` PRESERVED; ACC-VI-2C PENDING.**

- **Decisions:**
  - D-VI-2C-1, 2 and 3 approved.
  - D-VI-2C-5 approved subject to visual review (the localized accessible name and the 48 px target are kept).
  - **D-VI-2C-4: correction required.**
  - Deferred: the raw booking-title timestamp to VI-5 (no reinterpretation of server titles, no new booking request); composer docking to VI-5; the desktop split pane to VI-4R. OD-VI-ASSETS closed.
- **Correction:** the local commit that adds this paragraph, in `NotificationCenter.tsx` only.
  - One synchronous guard per operation (`id:<id>` or `all`), so a pending read of A no longer suppresses the read of a different notification B. A repeat of the same pending read is still ignored.
  - Request, cursor, category and identity binding, error note and authoritative counts are unchanged. No backend or contract change.
  - Report `VI_2C_REPORT.md` §10.
- **Test:** new `tests/e2e/vi2c-fix1-notifications.spec.ts`, 3 tests × zh/en × mobile/desktop = 12 (A pending then B; 全部已读 while a read is pending; an identity change while a read is pending).
- **Detection:** on `39d5be3`, 8/12 fail (B's read lost; read-all disabled); with the correction, 12/12 pass. Three runs of the new spec are kept: two failed test-design runs, corrected, then 12/12.
- **Evidence (local):** typecheck, build and audit 0; focused Playwright 236/236 (the new spec, `vi2c-messaging`, `m08`, `m09`, `m10`, `rw`). No accepted test modified. No full suite rerun (not required).
  - Preserved: Vitest 2642/2642, Playwright 728/728, the 40 VI-2C tests, 6/6 detections, the earlier failed runs, the thirteen hosted Windows failures and every unresolved concurrency finding.
- **Message-send contract:** confirmed unchanged (report §10.3); status −1 is uncertain, never a rejection.
- **NOT authorized:** a push; VI-2D or other screen families; VI-3–VI-5 and VI-4R; reruns or dispatches; a merge or any change to `main`; deployment.
- **Next:** ACC-VI-2C (a separate owner decision).

The status paragraphs below are historical snapshots and are superseded where they conflict with this one.

**CURRENT STATUS — VI-2C T0 ACCEPTED (ACC-VI-2C-T0); HOSTED CI `48075738115` DISPOSITIONED; VI-2C MESSAGING AND NOTIFICATIONS IMPLEMENTED AND VERIFIED LOCALLY (AUTH-VI-2C, 2026-12-08, Beijing time); COMMITTED LOCALLY, NOT PUSHED; PRESENTED FOR ACC-VI-2C; NOT ACCEPTED.**

- **Baseline preserved:** remote checkpoint `536966d`; local T0 record `1cd568c`.
- **Hosted CI `48075738115` disposition (owner):**
  - Linux Vitest 2642/2642, Playwright 688/688, audit 0. Windows 2641/2642 (893.97 s); smoke skipped as expected.
  - The thirteenth hosted Windows failure (`rw-b3-presentation.test.ts:125`, a timeout of 64 351 ms against 60 000 ms, no result assertion failure): a narrowly scoped disposition permitting continued fictional classroom visual integration. The cause is not established.
  - All thirteen failures and the concurrency findings stay on record. No general CI waiver or final-release approval; no rerun, dispatch, timeout, worker or database-policy change.
- **Reference:** `Design_Reference_v0.7.html` (DESIGN-007D) was compared privately, outside the repository. No material conflict; no previews, invented times, sample identities, filters or booking card adopted. Report `docs/engineering/VI_2C_REPORT.md` §2.
- **Owner decisions applied:** O1 (the reference, with the approved brand); O2 (inline composer; docking in VI-5); O3 (badge unchanged, no dot); O4 (banner, link and rules only); O5 (day separators from message timestamps, Beijing time); calendar-icon booking avatars; single-line scrolling segments with the VI-2B focus reveal; shared `messagingViews.tsx` for VI-4R.
- **Implementation:** client only, within the T0 allowlist (`Messages.tsx`, `Conversation.tsx`, `NotificationCenter.tsx`, `Notices.tsx`, new `messagingViews.tsx`, `Icon.tsx`, `i18n.ts` `vi2c.*`, `styles.css`) plus the new `tests/e2e/vi2c-messaging.spec.ts`. The messaging, identity and notification logic, `App.tsx`, the server and every accepted test are unchanged.
- **Send feedback:** synchronous duplicate guards; "sending" until the server confirms; refused and uncertain failures kept distinct (an uncertain outcome is never shown as a rejection); manual exact replay with the same client id; no automatic retry; stale completions discarded on identity change.
- **Evidence (local):**
  - Typecheck, build and audit 0. Vitest **2642/2642**. Playwright **728/728** (688 + 40 new) in one full run.
  - 6/6 mutation and baseline detections.
  - Two failed runs of the new spec kept: a genuine tab-wrap finding, fixed in CSS; and a line-count artefact in the new test, corrected.
- **Screenshots:** `docs/engineering/vi2c-screenshots/` (isolated fixture data; zh/en × 375/1280; before and after; contact sheets).
- **For owner decision (ACC-VI-2C):** deviations D-VI-2C-1…5 (report §8); the companion's booking-thread title observation (§9).
- **Still binding:** OD-VI-ASSETS closed; the thirteen hosted Windows failures; FC-B2-1, N51, L-M8-16, L-B2-2, the M05 exception; CR-012 open; every agreement below.
- **NOT authorized:** a push; VI-2D or other screen families; VI-3–VI-5 and VI-4R; reruns or dispatches; a merge or any change to `main`; deployment.
- **Next:** ACC-VI-2C (a separate owner decision).

The status paragraphs below are historical snapshots and are superseded where they conflict with this one.

**CURRENT STATUS — CONSOLIDATED PUSH DONE (`24462bf..536966d`); HOSTED CI `48075738115` FAILED IN WINDOWS-UNIT ONLY (THE THIRTEENTH HOSTED WINDOWS FAILURE, A TIMEOUT); VI-2C T0 (MESSAGING AND NOTIFICATIONS) PRESENTED (`docs/engineering/VI_2C_T0.md`); STOPPED FOR AUTH-VI-2C (2026-12-08, Beijing time).**

- **Push (the one authorized):** `66150f5`, `6ea7684`, `c4e5e9e`, `2120bef`, `8080f94`, `536966d` on `claude/nice-wright-j9l9zl`. Checked before pushing: ancestry, a clean tree, and the changed-file inventory (no server, store, domain, schema, fixture, package or CI file).
- **Hosted CI `48075738115`** (push, head `536966d`, attempt 1): **failure.**
  - linux (job `147510112757`): **success**. Audit 0; Vitest 2642/2642 (148 files, 143.67 s); Playwright **688/688** (676 + 12), 15.9 min.
  - windows-unit (job `147510111981`): **failure**, 2641/2642 (147/148 files), 893.97 s. The sole failure is the accepted RW-B3 `rw-b3-presentation.test.ts:125` (in-place rebuild): a **timeout**, 64 351 ms against its unchanged 60 000 ms budget. No functional assertion failed.
  - windows-e2e-smoke: skipped on push.
  - Recorded as the **thirteenth hosted Windows failure** (`WINDOWS_CI_STABILIZATION_1.md` §6.3 item 13; `CONCURRENCY_INVENTORY.md`; L-B2-2 class); the cause is not established.
  - No rerun, dispatch, budget, worker or database-policy change. Disposition is the owner's.
- **VI-2C T0:** inventory, layouts, existing contracts, micro-interaction placement, the exact allowlist and verification criteria; owner decisions O1–O5.
  - `Design_Reference_v0.7.html` was not available in this session (O1).
  - Nothing from the historical reference is reused.
- **Local, not pushed:** the T0 commit that adds this paragraph. A further push is not authorized.
- **Still binding:** OD-VI-ASSETS closed; the thirteen hosted Windows failures; FC-B2-1, N51, L-M8-16, L-B2-2, the M05 exception; CR-012 open; no general CI waiver; every agreement below.
- **NOT authorized:** VI-2C implementation; VI-3–VI-5 and VI-4R; a further push; reruns or dispatches; a merge or any change to `main`; deployment.
- **Next:** AUTH-VI-2C (a separate owner decision) and a disposition of the thirteenth failure.

The status paragraphs below are historical snapshots and are superseded where they conflict with this one.

**CURRENT STATUS — VI-2B ACCEPTED (ACC-VI-2B, at `c4e5e9e`); KEYBOARD CORRECTION ACCEPTED (ACC-VI-2B-FIX-1, at `8080f94`); ONE CONSOLIDATED PUSH AUTHORIZED; VI-2C T0 (MESSAGING AND NOTIFICATIONS) AUTHORIZED (AUTH-VI-2C-T0, 2026-12-08, Beijing time).**

- **ACC-VI-2B:** accepted at `c4e5e9e` (`c4e5e9e70cd024b0aa0a858f8addfb714a1fd683`); the visual review is complete. Preserved decisions: horizontal category scrolling; the full eligibility badge on profiles and the short mark on cards; district-map refinement deferred to VI-5. Evidence preserved: Vitest 2642/2642; Playwright 676/676; the 64 new tests; 4/4 mutation detections; the 11 focused failures and their corrections.
- **ACC-VI-2B-FIX-1:** accepted at `8080f94`: 12/12 new accessibility tests; focused Playwright 306/306; all 8 keyboard tests detected the original defects; the ring-only intermediate still detected the horizontal clipping; touch scrolling and filter behaviour preserved; typecheck, build and audit pass; no accepted test modified. Physical-device and cross-browser verification stay with VI-5. No further VI-2B implementation or local full-suite run.
- **Consolidated push (authorized once):** `66150f5`, `6ea7684`, `c4e5e9e`, `2120bef`, `8080f94` and this record, after verifying ancestry, a clean tree and the changed-file inventory. Normal hosted CI once; expected Vitest 2642, Playwright 688 (676 + 12), audit 0; every result recorded as it is. No rerun, dispatch, timeout, worker or database-policy change; no merge or deployment.
- **AUTH-VI-2C-T0:** a compact T0 for messaging and notifications (DESIGN-007D, hybrid messaging interface); no implementation.
- **Still binding:** OD-VI-ASSETS closed; the twelve hosted Windows failures; FC-B2-1, N51, L-M8-16, L-B2-2, the M05 exception; CR-012 open; no general CI waiver; every agreement below.
- **NOT authorized:** VI-2C implementation; VI-3–VI-5 and VI-4R; a further push; reruns or dispatches; a merge or any change to `main`; deployment.
- **Next:** the hosted CI result, the VI-2C T0, then AUTH-VI-2C.

The status paragraphs below are historical snapshots and are superseded where they conflict with this one.

**CURRENT STATUS — AUTH-VI-2B-FIX-1 (CATEGORY-CHIP KEYBOARD FOCUS) IMPLEMENTED AND VERIFIED LOCALLY (2026-12-08, Beijing time); COMMITTED SEPARATELY, LOCALLY, NOT PUSHED; `c4e5e9e` AND `2120bef` PRESERVED; ACC-VI-2B PENDING.**

- **Correction:** the local commit that adds this paragraph. `Discover.tsx`: a chip that receives keyboard focus (`:focus-visible`) is scrolled fully inside its row, inside the row's padding; only the row scrolls; nothing is selected; pointer and touch focus are left alone; instant under reduced motion. `styles.css`: the chip focus ring offset is 1 px, so the 3 px ring fits inside the row's 4 px padding (the 2 px offset had clipped it by 1 px). Report `VI_2B_REPORT.md` §11.
- **New test:** `tests/e2e/vi2b-chip-focus.spec.ts`, 3 tests × zh/en × mobile/desktop = 12 (Tab and Shift+Tab with full visibility of the chip and its ring, no selection or request on focus, no page scroll, Enter selects; reduced motion; a real touch swipe and a tap).
- **Detection:** on `2120bef` the 8 keyboard tests fail (first at 聊天陪伴 / chat, the 1 px ring clip); with the ring change alone they still fail at 公园散步 / park_walk (zh) and mahjong (en), the §9 defect; with the correction 12/12 pass. The 4 touch tests pass before and after.
- **Evidence (local):** typecheck, build and audit 0; focused Playwright 306/306 (the new spec, `vi2b-discovery`, `vi1-foundation`, `m04`, `m05`, `demo`, `vi2a-community`). No full suite run (not required for this correction); full hosted verification stays with the next authorized consolidated push. No accepted test edited.
- **NOT authorized:** a push; VI-2C or other screen families; VI-3–VI-5 and VI-4R; reruns or dispatches; a merge or any change to `main`; deployment.
- **Next:** ACC-VI-2B (a separate owner decision).

The status paragraphs below are historical snapshots and are superseded where they conflict with this one.

**CURRENT STATUS — VI-2B PRELIMINARY ENGINEERING REVIEW RECORDED (2026-12-08, Beijing time); IMPLEMENTATION `c4e5e9e` PRESERVED EXACTLY; COMMITTED LOCALLY, NOT PUSHED; ACC-VI-2B PENDING; VI-4R RECORDED AS A PLANNED BATCH (NOT AUTHORIZED).**

- **Preserved exactly:** implementation `c4e5e9e` (`c4e5e9e70cd024b0aa0a858f8addfb714a1fd683`); no application or test change since.
- **Owner design decisions (no additional implementation authorized by them):**
  - chips: horizontal scrolling at 375 px approved, on condition of a visible continuation cue, every category reachable by touch and keyboard, and no page-level horizontal overflow;
  - English district-map label refinement deferred to VI-5;
  - the complete eligibility badge kept on profiles and the shorter verification mark on cards.
- **Condition check (one-off script on a throwaway fixture server, not a regression run):** cue present; no page overflow; every chip reached and selected by touch and by Tab + Enter (zh/en). **Finding:** headless Chromium does not scroll a keyboard-focused chip that is already partly visible, so some focused chips stay mostly outside the row (zh 公园散步 11 of 120 px visible; en three chips 75–157 px of 185–278 px visible). Not a timing artefact (unchanged after a 600 ms wait). Not fixed (not authorized); report `VI_2B_REPORT.md` §9 for owner decision.
- **Evidence preserved:** Vitest 2642/2642; Playwright 676/676; the 64 new tests; the 4/4 mutation detections; the first focused run's 11 test-side failures and their exact corrections; the twelve hosted Windows failures; every unresolved concurrency finding. No regression run repeated; no accepted test changed. OD-VI-ASSETS closed.
- **VI-4R — Responsive desktop and tablet integration:** a planned batch after VI-4 and before VI-5 (`08_ROADMAP_OPEN_ITEMS.md` §8.8). Planning targets only; it needs its own T0.
- **NOT authorized:** a push; the chip-focus correction; VI-2C or other screen families; VI-3–VI-5 and VI-4R; reruns or dispatches; a merge or any change to `main`; deployment.
- **Next:** ACC-VI-2B (a separate owner decision).

The status paragraphs below are historical snapshots and are superseded where they conflict with this one.

**CURRENT STATUS — VI-2B T0 APPROVED (ACC-VI-2B-T0, D-VI-2B-1…5); VI-2B DISCOVERY AND COMPANION PROFILES IMPLEMENTED AND VERIFIED LOCALLY (AUTH-VI-2B, 2026-12-08, Beijing time); COMMITTED LOCALLY, NOT PUSHED; PRESENTED FOR ACC-VI-2B; NOT ACCEPTED.**

- **Baseline:** remote checkpoint `24462bf`; hosted CI `48057243226` accepted as recorded (no rerun); local `66150f5` (T0) and `6ea7684` (CI record) preserved.
- **Owner decisions applied:** D-VI-2B-1 (a chip for every supported category, including empty ones; no counts; one filter state with the existing selects; other filters kept; the panel starts closed); D-VI-2B-2 (first-character avatars from the public alias only); D-VI-2B-3 (placeholders only while genuinely loading; loading, empty, unavailable and error distinct; reduced motion); D-VI-2B-4 (the favourite heart directly below the profile header); D-VI-2B-5 (no sticky action bar; VI-5).
- **Implementation:** the local commit that adds this paragraph; client only, within the T0 allowlist (`Discover.tsx`, `discoverViews.tsx`, `Listing.tsx`, `Companion.tsx`, `Favorites.tsx`, `Icon.tsx`, `i18n.ts` new `vi2b.*` keys, `styles.css`) plus the new `tests/e2e/vi2b-discovery.spec.ts`. Report: `docs/engineering/VI_2B_REPORT.md`; screenshots, gallery and contact sheets: `docs/engineering/vi2b-screenshots/`.
- **Favourite heart (VI-MICRO-1):** a synchronous in-flight guard; the pop only after a server-confirmed add; no celebration on removal; the authoritative state on failure; `aria-pressed` and a localized status line; completions after navigation, an identity change, a reset or unmount discarded; reduced motion.
- **Evidence (local):** typecheck, build and audit 0; Vitest **2642/2642**; Playwright **676/676** (612 accepted + 64 new) in one full run. The mutation check (guard removed → 2 requests, 4/4 failures; restored) passed. The first focused run's 11 test-side failures (three timing assertions in the new spec) are recorded in the report §5. No accepted test edited; no server, store, domain, schema, fixture, dataset, dependency or CI change.
- **For owner decision (ACC-VI-2B):** report §8 (chip-row scrolling, the map labels in the unchanged schematic, the long eligibility badge).
- **Still binding:** OD-VI-ASSETS closed; the twelve hosted Windows failures; FC-B2-1, N51, L-M8-16, L-B2-2, the M05 exception; CR-012 open; every agreement below.
- **NOT authorized:** a push; VI-2C or other screen families; VI-3–VI-5; reruns or dispatches; a merge or any change to `main`; deployment.
- **Next:** ACC-VI-2B (a separate owner decision).

The status paragraphs below are historical snapshots and are superseded where they conflict with this one.

**CURRENT STATUS — CONSOLIDATED VI-2A PUSH DONE (`24462bf`); HOSTED CI `48057243226` PASSED ON ATTEMPT 1; VI-2B T0 PRESENTED (`docs/engineering/VI_2B_T0.md`), STOPPED FOR AUTH-VI-2B (2026-12-08, Beijing time).**

- **Push (the one authorized):** `234e731..24462bf` on `claude/nice-wright-j9l9zl` (`c9b83c1`, `410f3e3`, `055fe99`, `c634e1e`, `24462bf`), after verifying ancestry, the changed-file inventory (no server, store, schema, fixture, package or CI file) and a clean tree.
- **Hosted CI `48057243226`** (push, head `24462bf`, attempt 1): **success.**
  - linux (job `147445816968`): audit 0; Vitest 2642/2642 (148 files, 95.12 s); Playwright **612/612** (604 + the 8 tests of `c634e1e`), 13.6 min.
  - windows-unit (job `147445817312`): Vitest 2642/2642 (148 files, 696.23 s).
  - windows-e2e-smoke: skipped on push, as configured.
  - No rerun or dispatch. This passing run does not resolve any of the twelve hosted Windows failures, FC-B2-1, N51, L-M8-16, L-B2-2 or the M05 finding; they stay as recorded.
- **VI-2B T0:** inventory, layouts, functional mapping (category chips set only the existing `category` / `activity` filter values), micro-interaction placement, the exact allowlist, verification criteria and owner decisions D-VI-2B-1…5. No implementation.
- **Local, not pushed:** the T0 commit `66150f5` and this record. A further push is not authorized.
- **NOT authorized:** VI-2B implementation; other screen families; VI-3–VI-5; a further push; reruns or dispatches; a merge or any change to `main`; deployment.
- **Next:** AUTH-VI-2B (a separate owner decision).

The status paragraphs below are historical snapshots and are superseded where they conflict with this one.

**CURRENT STATUS — VI-2A ACCEPTED (ACC-VI-2A, at `410f3e3`, 2026-12-08, Beijing time), WITH THE BOUNDED ENGLISH-SLOGAN CORRECTION `c634e1e`; ONE CONSOLIDATED PUSH AUTHORIZED; VI-2B T0 (DISCOVERY AND COMPANION PROFILES) AUTHORIZED (AUTH-VI-2B-T0).**

- **ACC-VI-2A (visual):** accepted at `410f3e3` (`410f3e3b5dab8ae984b12a1789bbe23fd0c76477`):
  - the five-item navigation composition with four functional routes; the central publishing action and sheet;
  - the community hero and editorial feed; the post detail and comment layout; the member profile header;
  - natural media aspect ratios; temporary first-character avatars; the docked operator strip; the demo banner kept visible above the sheet backdrop.
  - VI-2A is not reopened for general aesthetic refinement.
- **Correction `c634e1e`** (`c634e1e08d5b0cfa6c9a990bc99beb178cb56a9d`, recorded separately from the implementation evidence): the English hero shows "Two generations, one bond."; 两代一带 stays the official Chinese slogan.
  - Focused verification: typecheck and build; Vitest `i18n` + `client-shell` 21/21; Playwright `vi2a-community` + `m09` + `vi1-foundation` 140/140, including 8 new tests.
  - The new tests check that an ordinary (non-operator) persona gets no strip, and reachability with a viewport-shrinking keyboard (focused fields visible; every composer control can be scrolled clear of the dock).
  - Real-device keyboard, safe-area and assistive-technology verification are carried into VI-5. Report `VI_2A_REPORT.md` §10.
- **ACC-VI-2A (engineering), preserved:**
  - Vitest 2642/2642; Playwright 604/604; the 64 new browser tests; the successful duplicate-submission mutation checks;
  - both earlier local Vitest timeouts of `m08-social-privacy.test.ts:31`: the cause is not established, and container load is **not** a proven explanation;
  - the intentionally interrupted Playwright run; all twelve hosted Windows failures and the unresolved concurrency findings.
  - This scoped classroom-development disposition is not a general CI waiver or final release approval.
- **Consolidated push (authorized once):** `c9b83c1`, `410f3e3`, `055fe99`, `c634e1e` and this record, after verifying ancestry, the changed-file inventory and a clean tree. Normal hosted CI once, results recorded as they are. No automatic rerun, manual dispatch, timeout, worker or database-policy change; no merge or deployment.
- **Deferred:** fictional profile photography and prepared media (VI-4); mascot and brand personality (VI-3); media-picker thumbnails (VI-4, under the existing authorization semantics); real-device keyboard, safe-area and accessibility verification (VI-5).
- **AUTH-VI-2B-T0:** a compact T0 for discovery and companion profiles; no implementation.
- **Still binding:** OD-VI-ASSETS closed; FC-B2-1, N51, L-M8-16, L-B2-2, the M05 exception; CR-012 open; every agreement below.
- **NOT authorized:** VI-2B implementation or other screen families; VI-3–VI-5; a further push; reruns or dispatches; a merge or any change to `main`; deployment.
- **Next:** the VI-2B T0, then AUTH-VI-2B.

**CURRENT STATUS — VI-2A T0 APPROVED (ACC-VI-2A-T0); VI-2A NAVIGATION AND COMMUNITY IMPLEMENTED AND VERIFIED LOCALLY (AUTH-VI-2A, 2026-12-08, Beijing time); COMMITTED LOCALLY AS `410f3e3`, NOT PUSHED; PRESENTED FOR ACC-VI-2A; NOT ACCEPTED.**

- **Implementation:** `410f3e3` (`410f3e3b5dab8ae984b12a1789bbe23fd0c76477`), client only, within the T0 allowlist. Report: `docs/engineering/VI_2A_REPORT.md`; screenshots, gallery and contact sheets in `docs/engineering/vi2a-screenshots/` (zh/en × 375/1280, before and after, real app, the accepted presentation dataset used read-only), including the VI-1 Chinese mobile and English desktop contact sheets.
- **Owner decisions applied (ACC-VI-2A-T0):**
  - D-VI-2A-1 (tab labels 16 px zh / 13 px en, scoped exception) and D-VI-2A-2 (社区 / Community; the four routes and `TABS` unchanged);
  - the central 发布 / Post button (not a route) and its accessible sheet, linking only to the existing compose and order-creation screens, from authoritative session and capability information, with generic reasons;
  - 两代一带 in the community hero; in-repository generic line icons; the single-column editorial feed with uncropped authorized media and no placeholder for text-only posts; the docked operator strip; the 430 px frame.
- **Micro-interactions (VI-MICRO-1):**
  - likes: a synchronous in-flight guard; the pop only after a confirmed like; a restrained unlike; no optimistic state;
  - publishing: a spinner on the real request; the notice derived from the returned post state (published, held for review, saved), scoped to the post, operation and identity generation;
  - stale completions discarded after identity changes, resets or navigation; reduced motion; keyboard, focus and localized status announcements.
- **Evidence (local):** typecheck, build and audit 0; Vitest **2642/2642** on the final code; Playwright **604/604** (540 accepted + 64 new) in one clean run. No accepted test edited.
  - Two intermediate full Vitest runs each timed out one accepted server test, `m08-social-privacy.test.ts:31` (5535 ms against 5000 ms). It imports no client code; it takes the same time with and without VI-2A; the baseline and the next two VI-2A runs passed. Recorded in the report §6; the cause is not established (container load is not a proven explanation); no test or timeout change.
- **Preserved:** VI-1 `afc1bcd`; remote checkpoint `234e731`; the local record `c9b83c1` (with `410f3e3` and this record, kept for the next consolidated authorized push); the twelve hosted Windows failures and the concurrency inventory (the twelfth: diagnostic evidence, not a complete root-cause determination; the eighth is not inferred to share its cause); OD-VI-ASSETS closed, not reopened.
- **Still binding:** FC-B2-1, N51, L-M8-16, L-B2-2, the M05 exception; CR-012 open; every agreement in the paragraphs below. Hosted CI for VI-2A has not run.
- **For owner decision (ACC-VI-2A):** report §9 (the English slogan line, the banner above the sheet backdrop, the docked footer while scrolling, initial avatars).
- **NOT authorized:** a push; VI-2B onward; VI-3–VI-5; mascot, animation or lockup integration; reruns; a merge or any change to `main`; deployment.
- **Next:** ACC-VI-2A (a separate owner decision).

**CURRENT STATUS — VI-1 ACCEPTED (ACC-VI-1, at `afc1bcd`); VI-MICRO-1 ACCEPTED (ACC-VI-MICRO-1, at `dca327d`); ASSET-PUBLICATION GATE CLOSED (OD-VI-ASSETS); ONE CONSOLIDATED PUSH AUTHORIZED; VI-2A T0 PRESENTED, STOPPED FOR OWNER VISUAL APPROVAL (AUTH-VI-2A-T0, 2026-12-08, Beijing time).**

- **ACC-VI-1:** local implementation and visual-foundation acceptance of `afc1bcd` (`afc1bcdcb627b1351b08bdecacbe934d9d9365ca`). **D-VI-1-1 approved:** 20 px nav-bar titles are a scoped exception to the 22 px page-title token.
  - Preserved: Vitest 2642/2642; Playwright 540/540 on the clean second run; the first run's port-conflict failure (`demo.spec.ts:157`, a side server held port 8790) and its explanation; the asset hashes.
  - No further VI-1 implementation or regression cycle. The Chinese mobile and English desktop contact sheets go into the next visual review package.
- **ACC-VI-MICRO-1:** `docs/engineering/VI_INTERACTION_GUIDELINES.md` accepted at `dca327d`; section D is nonbinding planning guidance.
- **OD-VI-ASSETS (owner, final):** the artist has repeatedly and explicitly granted permission to use the approved artwork. The asset-publication and attribution confirmation gate is **closed** for the approved runtime assets and their authorized derivatives. Existing attribution notices are preserved; no attribution wording is invented; the permission is not to be re-requested; the owner will report any change.
  - Still binding: the artist's original design is preserved; no unauthorized redraws or stylistic changes; the private PSD and the complete private handoff package are never published; no unauthorized third-party assets.
- **Consolidated push (authorized once):** the accepted functional-development records, VI-1, VI-MICRO-1 and the acceptance documentation, after verifying the branch and ancestry. Pushed as `234e731`. **Hosted CI `48016335870` (attempt 1) FAILED** in windows-unit only: 2641/2642, the accepted M05 `proposals-concurrency.test.ts:150`, 9 of 10 workers `database is locked` at `BEGIN` acquisition (the **twelfth hosted Windows failure**, recorded in `WINDOWS_CI_STABILIZATION_1.md` §6.3 item 12). Linux passed (Vitest 2642/2642, Playwright 540/540, audit 0); smoke skipped on push. Not rerun; no merge or deployment.
- **VI-2A T0:** `docs/engineering/VI_2A_T0.md` (navigation and community). **VI-2A implementation not authorized**; other VI-2 families not started.
- **Still binding:** the twelve hosted Windows failures; FC-B2-1, N51, L-M8-16, L-B2-2, the M05 exception; CR-012 open; every agreement in the paragraphs below.
- **NOT authorized:** VI-2A implementation; VI-2B onward; VI-3–VI-5; mascot, animation or lockup integration; a further push; reruns; a merge or any change to `main`; deployment.
- **Next:** the owner's visual approval of the VI-2A T0.

**CURRENT STATUS — VI-1 GLOBAL VISUAL FOUNDATION IMPLEMENTED AND VERIFIED LOCALLY (AUTH-VI-1, 2026-12-08, Beijing time); COMMITTED LOCALLY, NOT PUSHED; PRESENTED FOR ACC-VI-1; NOT ACCEPTED.**

- **Report:** `docs/engineering/VI_1_REPORT.md`; screenshots and gallery in `docs/engineering/vi1-screenshots/` (zh/en × 375/1280, before and after, real app).
- **Delivered:** the supplied tokens with the approved semantic mapping; restyled shared primitives, shell, banner, nav and tab bars; a global focus ring; safe-area padding; reduced motion; the title `[演示] 青助助 · 虚构数据` / `[Demo] Qingzhuzhu · Fictional data`; `theme-color` `#1F7A4E`; four local icons, byte-identical to the manifest. 18 px body, inputs and instructions; 48 px shell targets; four tabs, routes, the 430 px frame and every disclaimer unchanged.
- **Evidence (local):** typecheck and build pass; audit 0; Vitest **2642/2642** (2635 accepted + 7 new); Playwright **540/540** (516 accepted + 24 new) on a clean second full run. No accepted test edited. Rendered contrast: all text pairs 4.57 or more, boundaries and the focus ring 4.75 or more.
- **For owner decision (ACC-VI-1):** D-VI-1-1 (20 px nav-bar title); the pre-existing screen items proposed for VI-2 (report §6).
- **Publication blocker:** closed by OD-VI-ASSETS (2026-12-08); see the paragraph above.
- **Still binding:** everything in the paragraphs below; the eleven hosted Windows failures; FC-B2-1, N51, L-M8-16, L-B2-2, the M05 exception; CR-012 open.
- **NOT authorized:** a push; VI-2–VI-5; mascot, animation, lockup or slogan integration; a merge or any change to `main`; deployment; automatic CI reruns.
- **Supplementary guidelines (VI-MICRO-1, owner-approved 2026-12-08):** `docs/engineering/VI_INTERACTION_GUIDELINES.md`, the approved micro-interaction patterns and their engineering guardrails for VI-2 onward. Not implementation authorization; VI-1 is not reopened.
- **Next:** ACC-VI-1 (a separate owner decision).

**CURRENT STATUS — VI-1 T0 APPROVED (ACC-VI-1-T0, 2026-12-07, Beijing time); STOPPED FOR AUTH-VI-1 IMPLEMENTATION. ACC-RW-B3 RECORDED (below).**

- **T0:** `docs/engineering/VI_1_T0.md`. Visual source of truth: the owner's private handoff package (SHA-256 `d628a600…7ac68`, 40/40 manifest entries verified), kept outside the repository.
- **Owner dispositions:**
  - 青助助 / Qingzhuzhu; the demo and fictional-data labels keep their meaning;
  - native system fonts; **18 px primary body, instructions and inputs (owner override of the delegated 16 px default)**; 16 px secondary; 13 px metadata selectively;
  - lockup and slogan placement deferred to VI-2; the four accepted tabs, routes and the 430 px frame kept;
  - the four contrast usage rules approved; the palette is preserved and never silently changed.
- **Publication blocker:** closed by OD-VI-ASSETS (2026-12-08); see the paragraph above.
- **Baseline:** local HEAD descends from `7889dd1`; application code identical to the accepted `7c05659`. Eleven historical hosted Windows failures preserved.
- **NOT authorized:**
  - VI-1 implementation (pending AUTH-VI-1); VI-2–VI-5; mascot or animation integration;
  - committing the mascot, PSD, Brand Lab or Mascot Studio HTML, or the handoff archive;
  - accepted-test edits; a push, a merge or any change to `main`; deployment.

**CURRENT STATUS — RW-B3 FORMALLY ACCEPTED (ACC-RW-B3, 2026-12-07, Beijing time), for the fictional classroom prototype. RECORDS RECONSTRUCTED FROM THE OWNER'S EVIDENCE. VISUAL INTEGRATION VI-1 AT T0.**

- **Provenance of this record:** reconstructed in a new session from the owner's explicit evidence of 2026-12-07 (Beijing time). The previous context's own local acceptance and failure-record commits were not reachable from this session. They are **not** recovered here and are not shown to be lost; if they surface, they take precedence where they differ.
- **Accepted:** RW-B3 at exactly `7c05659` (`7c05659f2aa5388c0e74ad09c6702abec7b90e20`); checkpoint `7889dd1` (`7889dd11043ae2b08d65304fb4226a3b5a8bb655`). OD-RW-B3-1…3 and L-RW-B3-1…7 accepted.
- **Physical Windows evidence (owner-executed and owner-reported; each PASS explicitly confirmed by the owner):**
  - sandbox `C:\gx-rwb3-present`, exact HEAD `7c05659`;
  - Vitest 147/147 files, 2635/2635 tests, 110.10 s; typecheck PASS; production build PASS (94 modules, 130 ms);
  - dataset generation: the exact expected summary;
  - step 4: 15/15 populated-application checks; step 5: 8/8 rebuild and reset checks; step 6: 6/6 filesystem-isolation checks, including real Windows junction protection; step 7: 4/4 presentation-only label checks. **Total 33/33 manual checks.**
  - Original installations and earlier sandboxes untouched (owner statement). Not executed or independently verified by the implementing agent.
- **Eleventh hosted Windows failure** (push CI `47694504147` on `7889dd1`, job `146224300861`):
  - Windows unit 2634/2635, 146/147 files, 705.86 s. All 20 RW-B3 tests passed.
  - The sole failure is the accepted `m08-migration.test.ts:232` ("an incoherent fixture-v7 database is refused before any backup"): a **timeout**, 20 811 ms against its unchanged 20 000 ms budget (L-B2-2 class).
  - Linux Vitest 2635/2635 and Playwright 516/516 passed; Windows smoke skipped on push, as expected.
  - Recorded: `WINDOWS_CI_STABILIZATION_1.md` §6.3 item 11; `CONCURRENCY_INVENTORY.md`. Not rerun; no budget, worker or database-policy change.
- **Exception (owner):** a narrowly scoped timing exception, based on the physical Windows evidence, for continued fictional classroom development only. **Not a general CI waiver**, and not authorization for a final merge, deployment or public operation.
- **Still binding:** all eleven historical hosted Windows failures; FC-B2-1, N51, L-M8-16, L-B2-2 and the M05 (eighth-failure) exception, all open; CR-012 and CR-013; L-RW-1…8; L-RW-B3-1…7; every inherited limitation in the paragraphs below.
- **INDEPENDENT HUMAN REVIEW NOT PERFORMED — CR-012 OPEN; OPTIONAL FOR THE CLASSROOM REWARDS PROTOTYPE UNDER CR-013 — REQUIRED BEFORE REAL PUBLIC OPERATION.**
- **NOT authorized:** a final merge or any change to `main`; deployment; public operation; reruns; a standalone documentation push; any access to the owner's Windows installations, databases or backups.
- **Next:** visual integration under ROADMAP-SEQ-1, starting with the VI-1 T0 (AUTH-VI-1). These records stay local until the next authorized consolidated implementation push.

The status paragraphs below are historical snapshots and are superseded where they conflict with this one.

**CURRENT STATUS — RW-B3 CHECKPOINT REVIEW: BOUNDED FINAL CORRECTIONS IMPLEMENTED AND VERIFIED (2026-12-06, Beijing time); PRESENTED FOR ACC-RW-B3; NOT ACCEPTED. ACC-RW-B2 remains valid.**

- **Corrected tested code:** `7c05659` (`7c05659f2aa5388c0e74ad09c6702abec7b90e20`). The earlier RW-B3 code `8017baa` and the checkpoint `232fd4f` stay in the record. Report: `docs/engineering/RW_B3_REPORT.md` §7.
- **Tenth hosted Windows failure** (push CI `47682222928` on `232fd4f`, job `146185678056`): Windows 2624/2626, 145/147 files, 804.77 s. Linux passed (Vitest 2626, Playwright 516).
  - Two failed tests, **both timeouts; no functional assertion failure:**
    - the accepted `m08-migration.test.ts:213`: 21 870 ms against 20 s (L-B2-2 class);
    - the new RW-B3 part-way-failure test: 63 948 ms against 60 s (a partial plus a full build).
  - Recorded: `WINDOWS_CI_STABILIZATION_1.md` §6.3 item 10; `CONCURRENCY_INVENTORY.md`. Every earlier finding stays separate.
  - No rerun; no timeout, worker or database-policy change. The new test's design was corrected (one full build); its budget is unchanged.
- **Directory safety:** checked before a build, again once the folder exists, and before serving.
  - The folder must be the fixed `data-presentation`, not a link or junction, at its canonical path.
  - Only the marker and `demo.sqlite` files are allowed, as regular files.
  - The marker must be valid, with the builder's kind and status `building` or `complete`; `serve` needs `complete`.
  - Interrupted builds can still be rebuilt. Races and concurrent processes are not covered (L-RW-B3-6).
- **Owner decisions applied:** OD-RW-B3-1 (M10 reviews and favourites through the existing APIs: 8 reviews released, 4 public, 2 favourites); OD-RW-B3-2 (no expired coupon); OD-RW-B3-3 (proportionate physical Windows verification, report §4).
  - 小陈 reaches **level 2**: one ordinary post in a third Beijing week. **302 points, 502 growth.** No grant, threshold or cap change.
- **Evidence (local):** typecheck, build and audit 0; Vitest **2635/2635** (2615 + 20); Playwright **516/516** (508 + 8).
- **Unchanged:** the ordinary configuration, fixture-v11, schema, migrations, reset, rules and guards, the client, and every accepted test.
- **Still binding:** everything in the paragraph below, plus L-RW-B3-1…7 and the tenth failure.
- **INDEPENDENT HUMAN REVIEW NOT PERFORMED — CR-012 OPEN; OPTIONAL FOR THE CLASSROOM REWARDS PROTOTYPE UNDER CR-013 — REQUIRED BEFORE REAL PUBLIC OPERATION.**
- **NOT authorized:** comprehensive visual integration; a final merge; deployment; reruns or new exceptions; committing the source documents; any access to the owner's Windows installations, databases or backups.
- **Next:** the owner's physical Windows verification (report §4) and ACC-RW-B3.

The status paragraphs below are historical snapshots and are superseded where they conflict with this one.

**CURRENT STATUS — RW-B2 ACCEPTED (ACC-RW-B2, at `788f6c7`, with an explicit hosted-Windows exception); RW-B3 PRESENTATION DATASET IMPLEMENTED AND VERIFIED (AUTH-RW-B3, 2026-12-06, Beijing time); PRESENTED FOR ACC-RW-B3; NOT ACCEPTED.**

- **ACC-RW-B2:** accepted at exactly `788f6c7` (`788f6c7aaa384c0067b1be657a84520b4bb32468`), for continued development of the fictional classroom prototype.
  - **WIN-RW-B2-EVID** (owner-executed and owner-reported): Windows 11 Pro; Node v24.22.3; `C:\gx-rwb2-sandbox`; port 8802. `npm ci` 0 vulnerabilities; Vitest 2615/2615 (121.30 s); typecheck and build pass.
  - V1–V10 all PASS. V3 had a procedural deviation; the observed values are recorded as observed: V3 260/260 with 21 unread; V4 10/260 with 22 unread and every purchase disabled; V6 22 → 0. They are not replaced by the expected 257/7/21.
  - Recorded separately from the rehearsal: `RW_B2_OWNER_CHECKLIST.md` §4; `RW_B2_REPORT.md` §4.
  - **Explicit, narrow exception:** the failed hosted Windows unit gate (dispatch `47674624042`) does not block ACC-RW-B2 or RW-B3 development.
    - Basis: the owner's physical Windows suite, typecheck and build passed; hosted Linux passed; hosted smoke 46/46; owner V1–V10 passed.
    - It is not green hosted CI, not a resolution of any concurrency defect and not a blanket exception. The final merge and deployment stay separately gated; no real public operation.
- **Ninth hosted Windows failure** (two failed tests in `bookings-http-concurrency.test.ts`): renewed FC-B2-1 evidence, not a timeout; the exceptions are unknown.
  - No proven connection to L-M8-16 or the M05 failure.
  - The failed tests neither show that duplicate charges or corrupted data occurred nor prove their absence. Not rerun.
- **Consolidated records:** the eighth and ninth failures, and the verified M05 diagnostic-only worker instrumentation (test support only).
  - No busy-timeout, journal, transaction-policy, retry, budget, assertion, worker, isolation or CI change.
  - Inventory: `docs/engineering/CONCURRENCY_INVENTORY.md`.
- **RW-B3 (EXT-003 under OD-RW-22):** tested code `8017baa` (`8017baa891c126f12f5a46528b20b859a2bef752`). T0 `docs/engineering/RW_B3_T0.md` (recorded before implementation); report `docs/engineering/RW_B3_REPORT.md`.
  - **Builder:** it uses the public HTTP API only and imports nothing from the store. It starts with the ordinary OPS reset. The dataset: ten completed visits with 小陈 (5 by 王阿姨, 5 by 李女士 for 李奶奶), 9 posts, 15 comments, 3 likes, the ordinary rewards sync, and purchases with earned points (two ¥5 coupons; 小陈's flower and goal; 小周's badge hidden).
  - **Isolation:** `<project>/data-presentation` only (never `data/`); port 8803; loopback only. Foreign directories are refused; a two-phase marker is used.
  - **Labels** (presentation mode only, via `GET /api/demo-info`): a banner on 演示入口 and 演示控制台; the S1-b referral journey as a labelled static panel, not a function.
  - **Unchanged:** fixture-v11; the schema; migrations; the reset; all rules and guards; checkout, payment and referral registration; the mascot art. No accepted test edited.
- **Evidence (local):** typecheck, build and audit 0; Vitest **2626/2626** (2615 + 11 new); Playwright **516/516** (508 + 8 new).
  - The dataset is coherent (it reopens through every integrity and coherence check) and repeatable (identical summaries). The ordinary reset returns it to fixture-v11.
  - A refused purchase changes nothing.
  - The accepted i18n test caught Chinese text in an English string; the string was corrected.
- **For owner decision (ACC-RW-B3):** OD-RW-B3-1 (M10 reviews and favourites), OD-RW-B3-2 (an expired coupon), OD-RW-B3-3 (an owner Windows run of the demonstration procedure, report §4). Limitations L-RW-B3-1…5.
- **Still binding:**
  - FC-B2-1; N51; L-M8-16; the eighth failure; L-M8-17 OPEN; L-B2-2; B1-L10; B1-L11; CR-012 open; CR-013 classroom-only;
  - D-RW-B2-1…3; L-RW-1…8; REWARD-001…013; I-21; OD-M9-42; D-M10-B2-2, L-M10-B3-3 and L-M10-B3-4 conditional; N131–N134 deferred; L-M9-5 OPEN; O-05/O-06 OPEN; O-07; M01 AC8 PENDING;
  - OD-R05, OD-R10 and the P1 review pending;
  - all inherited limitations; the 30 s Windows default.
- **INDEPENDENT HUMAN REVIEW NOT PERFORMED — CR-012 OPEN; OPTIONAL FOR THE CLASSROOM REWARDS PROTOTYPE UNDER CR-013 — REQUIRED BEFORE REAL PUBLIC OPERATION.**
- **NOT authorized:**
  - comprehensive visual integration; replacement mascot art; checkout redemption; functional referral registration; EXT-002; real money;
  - reruns, further manual dispatches or new exceptions; a final merge; deployment; committing the source documents;
  - any access to the owner's Windows installations, databases or backups.
- **Next:** ACC-RW-B3 (a separate owner decision).

The status paragraphs below are historical snapshots and are superseded where they conflict with this one.

**CURRENT STATUS — RW-B2 FINAL CORRECTIONS AND CONCURRENCY DIAGNOSTICS (AUTH-RW-B2-FINAL-CORRECTIONS-AND-CONCURRENCY-DIAGNOSTICS, 2026-12-06, Beijing time); ACC-RW-B2 PENDING.**

- **Acknowledged:** the RW-B2 implementation at `20ff0ac` (`20ff0acf6f90b61ed104da64545c1d5174d1696a`). Report: `docs/engineering/RW_B2_REPORT.md` §3.
- **Owner dispositions:**
  - D-RW-B2-1 accepted: the notification-centre link is acceptable for the classroom prototype; revisit the disabled rewards category in visual integration; the M09 assertion is unchanged.
  - D-RW-B2-2 accepted as amended: the opt-out is in memory only and identity-bound, and resets on reload or identity change. It is not a saved preference.
  - D-RW-B2-3 accepted: one generation-bound sync on opening; GET stays read-only; no sync loop.
  - The Info 1 interpretation is accepted. F6 and F10 are accepted as display-only limitations. Every fixed finding and its tests are preserved.
- **Coupon suggestion corrected:**
  - the order is: available and unexpired only, then the largest face value, then the earliest expiry, then the coupon id;
  - it is shown as an informational wallet suggestion with its minimum spend, not a guaranteed checkout discount;
  - no checkout, payment, settlement, ledger, schema or redemption change.
- **Seventh Windows failure** (push run `47667800998` on `20ff0ac`, job `146139676136`; Windows 2610/2611; `m08-concurrency.test.ts:121:176`; workers 0, 1, 2, 3, 6 and 7 threw `database is locked`; Linux passed; smoke skipped):
  - a recurrent assertion failure under **L-M8-16**, not a timeout; N51 and FC-B2-1 stay distinct;
  - not rerun; the local record `c11ee0e` is preserved.
- **Diagnostics (test support only):**
  - `tests/support/m08-race-worker.ts` reports the error code, type, stage (acquisition at `BEGIN IMMEDIATE`, or commit), the first application frame and the elapsed time from the barrier release;
  - the eight-sender failure message prints them; the assertion is unchanged.
  - Verified by a disposable probe: acquisition at 2009 ms; commit at 2016 ms; the control passed.
  - No database policy, busy-timeout, journal, messaging, racer, barrier, budget, worker, retry, dependency or workflow change. The hypothesis is **not** a confirmed diagnosis.
- **Evidence (local):** typecheck, build and audit 0; Vitest **2615/2615**; Playwright **508/508** (476 accepted + 32 RW-B2).
- **Owner procedure:** `docs/engineering/RW_B2_OWNER_CHECKLIST.md` (V1–V10; `C:\gx-rwb2-sandbox`, port 8802; the rewards screens on a fresh fixture-v11). WIN-RW-B2-EVID is pending.
- **Hosted CI on `788f6c7`:** push run `47672528493`, attempt 1, **failed** in windows-unit only (2614/2615); Linux passed; smoke skipped.
  - The **eighth Windows failure** is a different test: `proposals-concurrency.test.ts:148` (M05), an assertion that no worker threw. The error was not captured, because that worker is not instrumented.
  - The instrumented m08 test passed.
  - Not rerun; no dispatch; recorded in a local commit (`RW_B2_REPORT.md` §3.3b).
- **The single manual dispatch on `788f6c7` (AUTH-RW-B2-FINAL-EVIDENCE §C):** run `47674624042`, attempt 1, head_sha verified; **failed** overall. Each job:
  - **windows-e2e-smoke: passed, 46/46** (42 accepted + 4 RW-B2; the RW-B2 smoke tests ran on Windows for the first time);
  - **linux: passed** (Vitest 2615/2615, audit 0, Playwright 508/508);
  - **windows-unit: failed, 2613/2615** (the **ninth Windows failure**): both in the accepted `bookings-http-concurrency.test.ts` (FC-B2-1): create vs create, run 0, `[201, 500]` instead of `[201, 409]` (`:58:60`); same-key double payment, run 1, HTTP 500 `server_error` instead of 200 (`:91:67`). A recurrence of the FC-B2-1 payment/booking HTTP 500, not a timeout; the server error is not logged.
  - No rerun. A passing job does not resolve any concurrency finding. Recorded locally (`RW_B2_REPORT.md` §3.3d); not pushed.
- **Local, not pushed (AUTH-RW-B2-FINAL-EVIDENCE §B, §D):** the M05 worker instrumentation (`RW_B2_REPORT.md` §3.3c; Vitest 2615/2615 locally) and the owner checklist update (code under test `788f6c7`; the owner's full Windows Vitest, typecheck and build; the V6 pagination clarification; keep the sandbox until acceptance).
- **Still binding:**
  - FC-B2-1; N51; L-M8-16 (sixth, seventh and eighth failures open; the ninth is an FC-B2-1 recurrence); L-M8-17 OPEN; L-B2-2; B1-L10; CR-012 open; CR-013 classroom-only;
  - L-RW-1…8; REWARD-001…013; I-21; OD-M9-42; D-M10-B2-2, L-M10-B3-3 and L-M10-B3-4 conditional; N131–N134 deferred; L-M9-5 OPEN; O-05/O-06 OPEN; O-07; M01 AC8 PENDING;
  - OD-R05, OD-R10 and the P1 review pending;
  - all inherited limitations; the 30 s Windows default.
- **INDEPENDENT HUMAN REVIEW NOT PERFORMED — CR-012 OPEN; OPTIONAL FOR THE CLASSROOM REWARDS PROTOTYPE UNDER CR-013 — REQUIRED BEFORE REAL PUBLIC OPERATION.**
- **NOT authorized:**
  - RW-B3; comprehensive visual integration; replacement mascot art; checkout redemption; functional referral registration;
  - a further manual dispatch or any rerun (the single authorized dispatch is used); pushing the local records; a merge; deployment; committing the source documents;
  - any access to the owner's Windows installations, databases or backups.
- **Next:** ACC-RW-B2 (a separate owner decision), with the owner's V1–V10 and a disposition of L-M8-16.

The status paragraphs below are historical snapshots and are superseded where they conflict with this one.

**CURRENT STATUS — RW-B1 ACCEPTED (ACC-RW-B1, owner verification complete, at `1fe6fdc`); RW-B2 BILINGUAL REWARDS CLIENT IMPLEMENTED AND VERIFIED (AUTH-RW-B2, 2026-12-06, Beijing time); PRESENTED FOR ACC-RW-B2; NOT ACCEPTED.**

- **ACC-RW-B1:** accepted at exactly `1fe6fdc2b671d4e5c0c40ea6403308831b019e02`, for the fictional classroom prototype.
  - Evidence: push CI `47635474169`; dispatch `47639980052` (Vitest 2591/2591 on Linux and Windows, Playwright 476/476, Windows smoke 42/42); the owner's R1–R10.
  - **WIN-RW-B1-EVID** (owner-executed and owner-reported; `C:\gx-rwb1-sandbox`, port 8801; Node v24.22.3): **83 helper assertions, 0 failures**, plus R1 and R10 PASS. Originals untouched (owner statement). Record: `docs/engineering/RW_B1_WINDOWS_RUNBOOK.md` §6.
  - The earlier "99" aggregate was wrong; the correct total is 83. The Linux rehearsal is not owner evidence.
  - Not production-security approval or deployment authorization.
- **Sixth Windows failure (open):** run `47644313637`, job `146065608313`, on `a452e3e`. Windows 2590/2591; `m08-concurrency.test.ts:121:176`; six workers threw `database is locked` (an assertion failure, not a timeout).
  - Recorded under **L-M8-16**, distinct from N51 and FC-B2-1. Not rerun.
  - Bounded read-only investigation: `docs/engineering/RW_B2_REPORT.md` §2. Proposed: a diagnostic in the test worker first, then an owner choice. **Nothing was changed.**
  - It needs a disposition before any final merge or deployment.
- **Seventh Windows failure (open):** the push run `47667800998` on the RW-B2 commit `20ff0ac` failed only in windows-unit (2610/2611). It was the **same** test, and six workers threw `database is locked`.
  - Linux passed; smoke was skipped on push, so the four new smoke tests have not run on Windows.
  - L-M8-16; not rerun; no manual dispatch. This record is a local commit, not pushed.
- **RW-B2 (report `docs/engineering/RW_B2_REPORT.md`):**
  - Delivered: the overview (points versus growth; localized level names and progress; goal; referral code; badge preference), the points shop, the coupon wallet with individual expiry and the informational suggestion with its opt-out, the wardrobe with neutral placeholders, social level badges, and the rewards notices and read state.
  - Info 1 fixed in `src/store/rewards.ts`. Backend authority and identity-generation safeguards preserved. No checkout, payment, schema or mascot-art change.
  - Decisions: D-RW-B2-1 (the accepted disabled 奖励 chip kept; a link is used instead); D-RW-B2-2 as amended (the opt-out is held in memory per identity); D-RW-B2-3 (a sync on open). The Info 1 interpretation (review F2) needs owner confirmation.
  - Evidence (local): typecheck, build and audit 0; Vitest **2611/2611**; Playwright **508/508** (476 accepted + 32 new); Windows smoke subset 46 (hosted dispatch only).
  - Review: one independent AI review, with no Critical, High or Medium findings. F1, F3, F4, F5, F7, F8, F9 and F11 were fixed; F2, F6, F10 and F12 are recorded.
- **Still binding:**
  - FC-B2-1; N51; L-M8-16 (sixth failure open); L-M8-17 OPEN; L-B2-2; B1-L10; CR-012 open; CR-013 classroom-only;
  - L-RW-1…8; REWARD-001…013; I-21; OD-M9-42; D-M10-B2-2, L-M10-B3-3 and L-M10-B3-4 conditional; N131–N134 deferred; L-M9-5 OPEN; O-05/O-06 OPEN; O-07; M01 AC8 PENDING;
  - OD-R05, OD-R10 and the P1 review pending;
  - all inherited limitations; the 30 s Windows default.
- **INDEPENDENT HUMAN REVIEW NOT PERFORMED — CR-012 OPEN; OPTIONAL FOR THE CLASSROOM REWARDS PROTOTYPE UNDER CR-013 — REQUIRED BEFORE REAL PUBLIC OPERATION.**
- **NOT authorized:**
  - RW-B3; comprehensive visual integration; functional referral registration; cash rewards; checkout redemption; payment changes;
  - messaging, database-concurrency, test, timeout or worker changes for the sixth failure;
  - a merge; deployment; reruns; committing the source documents;
  - any access to the owner's Windows installations, databases or backups.
- **Next:** ACC-RW-B2 (a separate owner decision), and a disposition of the sixth Windows failure.

The status paragraphs below are historical snapshots and are superseded where they conflict with this one.

**CURRENT STATUS — RW-B1 DISPOSITIONS ACCEPTED WITH CONDITIONS; FINAL VERIFICATION (AUTH-RW-B1-FINAL-VERIFICATION, 2026-12-06, Beijing time): MANUAL DISPATCH PASSED; OWNER WINDOWS RUNBOOK PREPARED. FINAL ACC-RW-B1 PENDING.**

- **Implementation unchanged:** `1fe6fdc` (`1fe6fdc2b671d4e5c0c40ea6403308831b019e02`). Report: `docs/engineering/RW_B1_IMPLEMENTATION_REPORT.md`. The commit that adds this paragraph is documentation only (it also adds the owner helper script, which the application never loads).
- **Owner dispositions (report §2):**
  - D-RW-B1-1: moderator approval must correspond to the eligible current post revision.
  - D-RW-B1-2: the level number is an internal API representation; RW-B2 must render the approved localized level names.
  - D-RW-B1-3: `effective_at` stays informational only.
  - D-RW-B1-4: reset is not a recovery mechanism for an incoherent database.
  - Info 2: guest badge visibility accepted, subject to all six V1 constraints.
  - **Info 1:** a bounded RW-B2 follow-up. An ungranted comment reward must require an eligible, visible parent post at grant time; granted points are not reversed. Not authorization to change RW-B1.
  - **L-RW-8:** a classroom-only runtime dependency; the watermark regression tests are preserved on both operating systems; no general SQLite rowid-preservation guarantee is claimed.
- **Hosted CI on `1fe6fdc`:**
  - push `47635474169`, attempt 1, success (smoke skipped on push);
  - the single authorized manual dispatch `47639980052`, attempt 1, success: Linux Vitest 2591/2591, audit 0, Playwright 476/476; Windows unit 2591/2591; **Windows smoke 42/42**. No rerun.
  - These passes do **not** resolve N51, FC-B2-1 or the earlier Windows timing instability; every earlier failure stays in the record.
- **Owner runbook:** `docs/engineering/RW_B1_WINDOWS_RUNBOOK.md` (R1–R10). It uses a new sandbox `C:\gx-rwb1-sandbox` on port 8801, upgrades a genuine fixture-v10 database (`main` `f3c80e0`) to fixture-v11, and uses the helper `docs/engineering/rw-b1-owner-check.mjs` (authorized API calls; read-only database checks). Rehearsed end to end on Linux by the implementing agent; not owner evidence. WIN-RW-B1-EVID is pending.
- **Still binding:**
  - FC-B2-1; N51; L-M8-16; B1-L10; L-B2-2; CR-012 open; CR-013 classroom-only;
  - L-RW-1…8; REWARD-001…013; I-21; OD-M9-42; D-M10-B2-2, L-M10-B3-3 and L-M10-B3-4 conditional; N131–N134 deferred; L-M9-5 and L-M8-17 OPEN; O-05/O-06 OPEN; O-07; M01 AC8 PENDING;
  - OD-R05, OD-R10 and the P1 review pending;
  - all inherited limitations; the 30 s Windows default.
- **INDEPENDENT HUMAN REVIEW NOT PERFORMED — CR-012 OPEN; OPTIONAL FOR THE CLASSROOM REWARDS PROTOTYPE UNDER CR-013 — REQUIRED BEFORE REAL PUBLIC OPERATION.**
- **NOT authorized:**
  - RW-B2 frontend (including the Info 1 follow-up); RW-B3 enrichment; visual integration; checkout redemption; payment changes; functional referral registration;
  - any change to the RW-B1 implementation; deployment; a PR or merge; reruns;
  - committing the source documents;
  - any access to the owner's Windows installations, databases or backups.
- **Next:** the owner runs R1–R10; then final ACC-RW-B1 (a separate owner decision).

The status paragraphs below are historical snapshots and are superseded where they conflict with this one.

**CURRENT STATUS — RW-B1 IMPLEMENTED AND VERIFIED (AUTH-RW-B1, 2026-12-06, Beijing time); PRESENTED FOR ACC-RW-B1; NOT ACCEPTED.**

- **Implementation:** the RW-B1 commit on `claude/lucid-ramanujan-fy4zfd`, after the separate stabilization-disposition commit `864ad64` (both pushed together). Report: `docs/engineering/RW_B1_IMPLEMENTATION_REPORT.md`.
- **Delivered (finalized `RW_B1_T0.md`):**
  - fixture-v11: 8 tables (71 managed, 75 database tables); the verified v10 → v11 migration, backup, rollback and reset; the append-only journal; separate points and growth; the earning schedule and seven levels;
  - the objective community caps; C5 visit-start eligibility plus an eligible payout settlement; atomic spending and issuance; individual coupon validity; opaque referral codes (journey presentation-only);
  - generation-bound sync and writes; the badge with immediate hide; the `seq` read cursor; OPS reconcile-all behind the operator generation.
- **Watermark verified** under `VACUUM INTO` backup, restoration, migration (including re-upgrade from the restored pre-upgrade backup), reopen and reset, with gaps and post-activation rows. No correction needed. Residual runtime dependency recorded under L-RW-8.
- **Evidence:** local typecheck and build pass; Vitest **2591/2591** (2512 accepted + 79 new); audit 0; Playwright **476/476** (local Chromium 1243 via `PW_CHROMIUM_PATH`). Hosted CI on the push: reported separately (no rerun on failure; `WINDOWS_CI_STABILIZATION_1.md` §6.5).
- **Accepted tests:** exactly the 104 Appendix A lines in 23 files, the 10 support-helper lines and the four reset strings (identical to the T0 dry run).
- **Review:** one focused AI code and security review: no Critical, High or Medium; Low 1 (duplicate text after an edit) fixed with a regression test; Info 1 and Info 2 recorded.
- **For owner decision (ACC-RW-B1):** D-RW-B1-1…4 (report §2).
- **Still binding:**
  - FC-B2-1; N51; L-M8-16; B1-L10; L-B2-2; CR-012 open; CR-013 classroom-only;
  - L-RW-1…8; REWARD-001…013; I-21; OD-M9-42; D-M10-B2-2, L-M10-B3-3 and L-M10-B3-4 conditional; N131–N134 deferred; L-M9-5 and L-M8-17 OPEN; O-05/O-06 OPEN; O-07; M01 AC8 PENDING;
  - OD-R05, OD-R10 and the P1 review pending;
  - all inherited limitations; the 30 s Windows default.
- **INDEPENDENT HUMAN REVIEW NOT PERFORMED — CR-012 OPEN; OPTIONAL FOR THE CLASSROOM REWARDS PROTOTYPE UNDER CR-013 — REQUIRED BEFORE REAL PUBLIC OPERATION.**
- **NOT authorized:**
  - RW-B2 frontend; RW-B3 enrichment; visual integration; checkout redemption; payment changes; functional referral registration;
  - deployment; a PR or merge; reruns;
  - committing the source documents;
  - any access to the owner's Windows installations, databases or backups.
- **Next:** ACC-RW-B1 (a separate owner decision).

The status paragraphs below are historical snapshots and are superseded where they conflict with this one.

**CURRENT STATUS — WINDOWS CI STABILIZATION EXPERIMENT CLOSED AS UNSUCCESSFUL (ACC-WINDOWS-CI-STABILIZATION-1); RW-B1 IMPLEMENTATION AUTHORIZED (AUTH-RW-B1, 2026-12-06, Beijing time) — IN PROGRESS, NOT ACCEPTED.**

- **Experiment closed, unsuccessful:**
  - evidence: `f13c403`, run `47628107150`; Windows 2511/2512 (`m07-revocation.test.ts:133` case 7 timed out at its explicit 20 s budget, 25 651 ms), Windows build not executed;
  - Linux 2512/2512 and Playwright 476/476; smoke skipped.
  - Five historical Windows failures preserved. No root cause established or excluded. N51 is distinct and unresolved; FC-B2-1 is open.
- **Workflow restored:** `npm test -- --testTimeout=30000` with the Vitest default workers; the runner-resource step is retained. No further standalone CI experiment. Record: `docs/engineering/WINDOWS_CI_STABILIZATION_1.md` §6.
- **Development-start exception:** RW-B1 starts despite the failed pre-implementation checkpoints. This does not declare any failed run successful, call the Windows instability harmless, accept RW-B1, waive regression requirements, or authorize a merge or deployment.
- **AUTH-RW-B1 scope:** the finalized `docs/engineering/RW_B1_T0.md`.
  - The data: 8 tables; fixture-v11 (71 managed, 75 database tables); a verified v10 → v11 migration, backup, rollback and reset; the append-only journal; separate points and growth; the earning schedule and seven levels.
  - The rules: objective community caps; visit-start eligibility plus an eligible payout settlement; atomic spending and issuance; individual coupon validity; opaque referral codes (journey presentation-only).
  - The API: generation-bound sync; the authorized badge projection with immediate hide; the sequence read cursor.
  - Limits: the approved test adaptations and allowlist only; CR-013 boundaries.
  - **Watermark:** verified under backup (`VACUUM INTO`), restoration, migration, reopen and reset; stop and propose a correction if implicit rowid changes break it; no silent source-schema change.
- **Hosted Windows failure procedure:** `WINDOWS_CI_STABILIZATION_1.md` §6.5.
- **Still binding:**
  - FC-B2-1; N51; L-M8-16; B1-L10; L-B2-2; CR-012 open; CR-013 classroom-only;
  - L-RW-6/7/8; REWARD-001…013; I-21; OD-M9-42; D-M10-B2-2, L-M10-B3-3 and L-M10-B3-4 conditional; N131–N134 deferred; L-M9-5 and L-M8-17 OPEN; O-05/O-06 OPEN; O-07; M01 AC8 PENDING;
  - OD-R05, OD-R10 and the P1 review pending;
  - all inherited limitations; the 30 s Windows default.
- **INDEPENDENT HUMAN REVIEW NOT PERFORMED — CR-012 OPEN; OPTIONAL FOR THE CLASSROOM REWARDS PROTOTYPE UNDER CR-013 — REQUIRED BEFORE REAL PUBLIC OPERATION.**
- **NOT authorized:**
  - RW-B2 frontend; RW-B3 enrichment; visual integration; checkout redemption; payment changes; functional referral registration;
  - deployment; a PR or merge; reruns;
  - committing the source documents;
  - any access to the owner's Windows installations, databases or backups.
- **Next:** RW-B1 implementation and verification, then ACC-RW-B1.

The status paragraphs below are historical snapshots and are superseded where they conflict with this one.

**CURRENT STATUS — RW-B1 DESIGN FINALLY ACCEPTED (ACC-RW-B1-T0, design at `7d34e97`); WINDOWS CI STABILIZATION EXPERIMENT AUTHORIZED (AUTH-WINDOWS-CI-STABILIZATION-1, 2026-12-06, Beijing time) — DIAGNOSTIC CHECKPOINT. NO RW-B1 IMPLEMENTATION.**

- **Design accepted**, subject to the RW-B1 verification requirements. The `7d34e97` checkpoint itself stays **CI-failed**; no failure is waived. No further general rewards planning is required.
  - **C5 approved:** the historical check-in evidence:
    - the protected `checked_in_at`;
    - the matching append-only `visit_checked_in` audit;
    - the correct booking and companion identity;
    - a final eligible payout settlement.
    Both participants earn independently.
  - **Activation watermark: approved in principle, NOT YET VERIFIED.**
    - RW-B1 must verify it under every supported backup, restoration, migration, reopen and reset procedure, including `VACUUM INTO`.
    - The three source tables have implicit rowids, so the in-place `VACUUM` prohibition alone does not establish backup or restore safety.
    - If a supported operation breaks it: stop and propose the smallest robust correction. No silent source-schema change.
  - L-RW-6, L-RW-7 and L-RW-8 preserved. Record: `docs/engineering/RW_B1_T0.md` §3.2, §7.1, §12, §13.
- **Windows CI: four failures preserved, no reruns:**
  - `47618932775`: N51, a wrong outcome; an unresolved concurrency finding;
  - `47620891166` attempt 1: migration-test timeout;
  - `47620891166` attempt 2: M07 notifications-test timeout;
  - `47625624188` on `7d34e97`: `m07-incidents.test.ts:167` timed out (40 431 ms against 30 000 ms); Linux passed; smoke skipped.
- **Experiment (not a diagnosis; N51 remains distinct):**
  - the windows-unit job only now runs `npm test -- --testTimeout=30000 --maxWorkers=2`, plus a non-sensitive runner-resource step;
  - in-test concurrency (worker threads released from a barrier) is verified as unaffected;
  - no application, schema, fixture, test, timeout, assertion, Linux or smoke change.
  - Record: `docs/engineering/WINDOWS_CI_STABILIZATION_1.md`.
  - On any failure: preserve the evidence and stop; no other worker count, no rerun.
- **Still binding:**
  - FC-B2-1; N51; L-M8-16; B1-L10; L-B2-2; CR-012 open; CR-013 classroom-only;
  - I-21; OD-M9-42; D-M10-B2-2, L-M10-B3-3 and L-M10-B3-4 conditional; N131–N134 deferred; L-M9-5, L-M8-17 OPEN; O-05/O-06 OPEN; O-07; M01 AC8 PENDING;
  - OD-R05, OD-R10 and the P1 review pending;
  - all inherited limitations; the 30 s Windows default.
- **INDEPENDENT HUMAN REVIEW NOT PERFORMED — CR-012 OPEN; OPTIONAL FOR THE CLASSROOM REWARDS PROTOTYPE UNDER CR-013 — REQUIRED BEFORE REAL PUBLIC OPERATION.**
- **NOT authorized:**
  - RW-B1 application implementation; visual integration; deployment; a PR or merge;
  - reruns or manual dispatches;
  - committing the source documents;
  - any access to the owner's Windows installations, databases or backups.
- **Next:** AUTH-RW-B1, if the experiment succeeds.

The status paragraphs below are historical snapshots and are superseded where they conflict with this one.

**CURRENT STATUS — RW-B1 T0 FINAL DISPOSITIONS ACCEPTED (ACC-RW-B1-T0); DOCUMENTATION CHECKPOINT AUTH-RW-B1-T0-CHECKPOINT (2026-12-06, Beijing time) — STOPPED AT THE AUTHORIZATION GATE. NO REWARDS IMPLEMENTATION.**

- **Accepted as preliminary engineering evidence:** the 8-table disposable verification and the ten clarification responses. Record: `docs/engineering/RW_B1_T0.md` (FINAL).
- **Final decisions** (RW-B1-Q1…Q14, C1…C10):
  - **Schema:** exactly 8 tables (71 managed fixture tables, 75 database tables); S1-b.
  - **Reconciliation:** pure GET endpoints, plus a generation-bound `POST /api/rewards/sync` that revalidates the session and reset epoch inside the transaction; OPS reconcile-all behind the operator-generation guard.
  - **Purchases:** atomic single-debit / single-item issuance.
  - **Notifications:** a journal-sequence read cursor.
  - **Badge:** the V1 level badge is visible by default, with immediate hide.
  - **Effective time:** data-derived, plus a rowid activation watermark, so no valid new event is excluded by clock or timestamp equality.
  - **C5 (visit-start proof):** a guarded check-in plus a final positive payout settlement rewards both participants, under all three payout bases.
  - **Accepted-test edits:** the 104 adaptations with the count 71.
- **CR-013 approved:** independent human review is optional for the isolated classroom rewards prototype only; required before real public operation. CR-012 is unchanged and open.
- **New limitations:** L-RW-6 (visit-start eligibility only); L-RW-7 (cap outcomes depend on the reconciliation sequence); L-RW-8 (rowid watermark).
- **Runbook:** the M10 runbook W1/W10 wording is corrected with a dated note; WIN-M10-EVID is unchanged.
- **Disposable evidence:** typecheck pass; Vitest 2512/2512; 39/39 probes. **Playwright was not run.**
- **Windows CI** (three distinct failures on documentation-only commits; all preserved; cause unconfirmed):
  - `47618932775`: N51 concurrency exception, an unresolved finding;
  - `47620891166` attempt 1: migration-test timeout;
  - `47620891166` attempt 2: M07 notification-test timeout.
  - The authorized rerun is **closed as FAILED**. No further reruns.
- **Still binding:**
  - I-21; CR-012 open; OD-M9-42; **FC-B2-1 unresolved**; D-M10-B2-2, L-M10-B3-3 and L-M10-B3-4 conditional; N131–N134 deferred; L-M9-5, L-M8-17 and L-B2-2 OPEN; O-05/O-06 OPEN; O-07; M01 AC8 PENDING;
  - OD-R05, OD-R10 and the P1 review pending;
  - all inherited limitations; the 30 s Windows default.
- **INDEPENDENT HUMAN REVIEW NOT PERFORMED — CR-012 OPEN; OPTIONAL FOR THE CLASSROOM REWARDS PROTOTYPE UNDER CR-013 — REQUIRED BEFORE REAL PUBLIC OPERATION.**
- **NOT authorized:** RW-B1 implementation; application, test, schema, fixture or payment changes; visual integration; deployment; a PR or merge; reruns or manual dispatches; committing the source documents; any access to the owner's Windows installations, databases or backups.
- **Next:** a separate AUTH-RW-B1.

The status paragraphs below are historical snapshots and are superseded where they conflict with this one.

**CURRENT STATUS — REWARDS PLAN CONDITIONALLY ACCEPTED (ACC-REWARDS-T0-REV1-COND); RW-B1 T0 PROPOSAL COMPLETE (2026-12-06, Beijing time) — STOPPED AT THE AUTHORIZATION GATE. NO REWARDS IMPLEMENTATION.**

- **Accepted (conditional, classroom scope only):**
  - The revised reconciliation is accepted. DESIGN-015A v0.7 and DESIGN-015B v0.8 stay authoritative for the approved register REWARD-001…013.
  - The owner's dispositions of OD-R01…15 and OD-RW-1…24 are in `docs/master/09_DECISION_LOG.md`. **Still pending:** OD-R05, OD-R10, OD-R12 prices and the P1 review.
  - This is not implementation authorization or production approval.
- **Schedule (planning targets, not gate waivers):**
  - rewards by 12-10; visual integration 12-11–12-14; controlled deployment 12-15; M11 verification 12-16; **presentation 12-17 (hard)**;
  - the cut order protects visual integration, final verification and the presentation dataset.
- **RW-B1 T0:** `docs/engineering/RW_B1_T0.md`.
  - **Schema:** the 8-table schema recommended (S1-b).
  - **Disposable fixture-v11 dry run** (detached worktree, discarded): rollback byte-identical, data preserved, guards and reset verified. Findings F1 (trigger-name collision) and F2 (the earlier closed-world predicates must skip rewards objects).
  - **Accepted tests:** exactly 104 single-line edits in 23 files, plus 10 support-helper lines in 5 files and 4 reset strings; Vitest 2512/2512 in the dry run.
  - **Rules and structure:** objective criteria and deterministic reconciliation; catalogue and campaign proposals; invariants; batches RW-B1…B3 with RW-B2 as the viable stopping point; RW-B1-Q1…Q14 (including draft CR-013, not adopted); the proposed M10 W1 runbook correction (not applied; WIN-M10-EVID unchanged).
- **Documentation CI `47618932775` on `b8edd1f`:** linux passed; **windows-unit failed** 2511/2512 (`m08-concurrency.test.ts` N51, `'thrown'` instead of `'incoming_request_pending'`) on code identical to `f3c80e0`. This is a recurrence under L-M8-16 / B1-L10 / L-B2-2, cause unconfirmed. **No rerun.**
- **Still binding:**
  - I-21; CR-012 open; OD-M9-42; **FC-B2-1 unresolved**; D-M10-B2-2, L-M10-B3-3 and L-M10-B3-4 conditional; N131–N134 deferred; L-M9-5, L-M8-17 and L-B2-2 OPEN; O-05/O-06 OPEN; O-07; M01 AC8 PENDING;
  - all inherited limitations; the 30 s Windows default.
- **INDEPENDENT HUMAN REVIEW NOT PERFORMED — CR-012 OPEN; REQUIRED BEFORE REAL PUBLIC OPERATION.**
- **NOT authorized:** RW-B1 implementation; application, test, schema, fixture or payment changes; the runbook correction; visual integration; deployment; a PR or merge; committing the source documents; any access to the owner's Windows installations, databases or backups.
- **Next:** the owner's RW-B1-Q1…Q14, then a separate AUTH-RW-B1.

The status paragraphs below are historical snapshots and are superseded where they conflict with this one.

**CURRENT STATUS — REWARDS-T0 REVISED (REWARDS-T0-REV1, 2026-12-06, Beijing time) — STOPPED AT THE APPROVAL GATE. NO REWARDS IMPLEMENTATION.**

- **Revision basis:** the owner did not accept the first T0 plan or its OD-RW-1…14; the T0 investigation is kept as baseline evidence. The owner supplied DESIGN-015A v0.7 (approved conceptual register **REWARD-001…013**, 2026-11-30), DESIGN-015B v0.8 (proposed engineering design), OD-R01…15 (pending) and RA-001…060 (proposed tests). **These source documents are held outside this public repository** and are cited by identifier only.
- **Correction:** the first T0 wrongly said rewards had no approved conceptual design. Its R-A recommendation and illustrative values (10 points per visit; levels 0/30/100) are withdrawn. The approved values apply: 50 points = ¥1 coupon face value, never cash; levels 0/500/1500/3500/7500/15000/30000; the REWARD-010 earning schedule; ¥25/¥75 single-level referral.
- **Revised report:** `docs/engineering/REWARDS_PLAN.md`. Contents:
  - the six-category reconciliation;
  - escalated conflicts X1–X10, including X1: the coupon versus the accepted ledger guards — **payment invariants not weakened**;
  - options A/B/C compared on every factor. **Proposed:** B (a persisted rewards subsystem fed by reconciliation, no payment change), plus C's simulated redemption as a separate increment (P1 adjacent subsidy: the mock ledger stays gross; a labelled subsidy record);
  - the REWARD-009 badge reconciled with OD-M10-12 and O-07: social projections only, never an input;
  - referral stage 1 needs EXT-002, because every seeded account is verified and no registration flow exists;
  - the classroom subset (functional vs presentation-only); presentation-dataset isolation; the RA mapping; batches RW-B1…B4.
- **Consolidated register (nothing closed):**
  - REWARD-001…013 APPROVED (conceptual, preserved);
  - OD-R01…15 PENDING;
  - OD-RW-1…14 revised and OD-RW-15…24 new, all open; they include the architecture, the payment approach, the badge default, the referral mechanism, the independent-human-review basis, the owner Windows check and the RW-B1 authorization.
- **Still binding:**
  - I-21; CR-012 open; OD-M9-42; **FC-B2-1 unresolved**; D-M10-B2-2, L-M10-B3-3 and L-M10-B3-4 conditional; N131–N134 deferred; L-M9-5, L-M8-17 and L-B2-2 OPEN; O-05/O-06 OPEN; O-07; M01 AC8 PENDING;
  - OD-M10-27/32 open; the runbook W1 finding; the screenshot inspection limitation; all inherited limitations; the 30 s Windows default.
- **INDEPENDENT HUMAN REVIEW NOT PERFORMED — CR-012 OPEN; REQUIRED BEFORE REAL PUBLIC OPERATION.** Public visibility is not deployment authorization.
- **NOT authorized:** rewards implementation; application, schema, migration, fixture, test or payment changes; visual integration; deployment; a PR or merge; committing the source documents; any access to the owner's Windows installations, databases or backups.
- **Next:** the owner's decisions on Parts B and C of the register, then a separate AUTH-RW-B1.

The status paragraphs below are historical snapshots and are superseded where they conflict with this one.

**CURRENT STATUS — PUBLIC VERIFICATION ACCEPTED (ACC-PUBLIC-VERIFICATION); REWARDS FOUNDATIONS T0 COMPLETE (AUTH-REWARDS-T0, 2026-12-06, Beijing time) — STOPPED AT THE APPROVAL GATE. NO REWARDS IMPLEMENTATION.**

- **ACC-PUBLIC-VERIFICATION:**
  - Repository public. Verified commit `f3c80e0` (`f3c80e0deda21db22b3345293f39fdad4456bc0b`) = `main`.
  - Manual CI `47561029886`, attempt 1: Linux Vitest 2512/2512 and Playwright 476/476; Windows unit 2512/2512; Windows smoke 42/42. No failures, reruns or implementation changes.
  - The accepted M10 implementation is intact; the public-release notices are accessible.
  - **The one-time pre-publication CI exception is closed; the normal CI procedure applies.**
- **T0 (report `docs/engineering/REWARDS_PLAN.md`):**
  - Rewards are not in the PR-001…049 baseline. What exists is the reserved notification contract (OD-M9-30), I-21 and OD-M10-27 (dedup keys; enforcement never a reward input) and ROADMAP-SEQ-1.
  - "User codes" are undefined.
  - OD-M10-27 and OD-M10-32 were approved at ACC-M10-PLAN but later listed as open. Proposed reading: the M10 contract is delivered; the rewards-side decisions are open.
  - Proposed smallest design **R-A**: points and levels derived read-only from final payout settlements. No schema, fixture, migration, ledger or money change; private to the owner; no coupons, referrals or redemption.
  - Proposed batches RW-B1 (domain and API) and RW-B2 (bilingual client); RW-B3 (demo enrichment, EXT-002/003/005) to be decided separately.
- **Decisions required:** OD-RW-1…14 (architecture, earning events, values, ownership, visibility, coupons, user codes, notification-centre chip with one accepted-test line, enrichment scope, I-21 confirmation, review basis, owner Windows check, RW-B1 authorization). The runbook W1 wording finding still awaits disposition.
- **Still binding:**
  - **FC-B2-1 unresolved** (L-B2-2, B1-L10, L-M8-16); **D-M10-B2-2 conditional**; **L-M10-B3-3 and L-M10-B3-4 conditional**; **N131–N134 deferred**; all M10 deviations and limitations as accepted;
  - L-M9-1…9 (**L-M9-5 OPEN**); L3; **L-M8-17 OPEN**; **L-B2-2 OPEN**; B1-L10/B1-L11; O-05/O-06 OPEN; O-07 open for real operation; M01 AC8 PENDING;
  - OD-M9-42, OD-M10-27 and OD-M10-32 open; DR-M9-1…6 deferred; the historical screenshot inspection limitation; the failed CI `47511382899`; all inherited limitations; the 30 s Windows default.
- **INDEPENDENT HUMAN REVIEW NOT PERFORMED — CR-012 OPEN; REQUIRED BEFORE REAL PUBLIC OPERATION. AI REVIEW DOES NOT SUBSTITUTE FOR IT.** Public source visibility is not deployment authorization or real-world operation.
- **NOT authorized:** rewards implementation; application, schema, fixture or test changes; visual integration; mascot integration; external integrations; deployment; a PR or merge; any access to the owner's Windows installations, databases or backups.
- **Next:** the owner's OD-RW-1…14, then a separate AUTH-RW-B1.

The status paragraphs below are historical snapshots and are superseded where they conflict with this one.

**CURRENT STATUS — M10 COMPLETE — FORMALLY ACCEPTED (ACC-M10), MERGED INTO `main` AND POST-MERGE VERIFIED (MERGE-M10, 2026-12-06, Beijing time).**

- **Accepted:** ACC-M10-B1, ACC-M10-B2, ACC-M10-B3 and final ACC-M10. WIN-M10-EVID: owner W1–W10 10/10 PASS, owner-reported. Accepted implementation `28e3fc1` (`28e3fc1867faed592d798536d0ec489a496c50f0`); fixture-v10.
- **Merged:**
  - **PR #14** (`claude/clever-wozniak-xqrc94` → `main`; 23 commits, 111 files, +14,322 / −208). Normal merge commit, guarded on head `123c62b`, under AUTH-MERGE-M10.
  - Merge commit `8f0a8e8` (`8f0a8e865d0023def2982e9b1a9e9ded7a7148e4`), parents `5c97471` and `123c62b`.
  - Merged tree `e044bfb` = the PR head tree. Every non-documentation file is identical to `28e3fc1`. The branch is kept.
- **CI (all passed on attempt 1):** PR `47549999330`, `main` push `47552045910` (smoke skipped on push), `main` manual dispatch `47554134651`. Vitest 2512/2512; Playwright 476/476; Windows unit 2512; Windows smoke 42/42.
- **Isolated post-merge verification** (by the implementing agent, on disposable databases; distinct from the owner's W1–W10): fixture-v9 → v10 upgrade, backup, data preservation, conversion of an inherited OPS restriction, the second moderator, reset and loopback-only operation all PASS. No owner installation, sandbox, database or backup was accessed. Record: `docs/engineering/M10_IMPLEMENTATION_REPORT.md` §8.
- **Finding for owner disposition:** runbook W1 says 小周 is restricted in the fixture, but a fresh fixture-v9 has no restricted account (§8.2). WIN-M10-EVID is unchanged.
- **Still binding:**
  - **FC-B2-1 unresolved** (L-B2-2, B1-L10, L-M8-16);
  - **D-M10-B2-2 conditional**; **L-M10-B3-3 and L-M10-B3-4 conditional** (before real public operation); **N131–N134 deferred**;
  - all M10 deviations and limitations as accepted;
  - L-M9-1…9 (**L-M9-5 OPEN**); L3; **L-M8-17 OPEN**; **L-B2-2 OPEN**; B1-L10/B1-L11; O-05/O-06 OPEN; O-07 open for real operation; M01 AC8 PENDING;
  - OD-M9-42, OD-M10-27 and OD-M10-32 open; DR-M9-1…6 deferred;
  - the failed CI `47511382899`, the local browser-build substitution and all inherited limitations; the 30 s Windows default.
- **INDEPENDENT HUMAN REVIEW NOT PERFORMED — CR-012 OPEN; OPTIONAL FOR THE M10 CLASSROOM PROTOTYPE — REQUIRED BEFORE REAL PUBLIC OPERATION. AI REVIEW DOES NOT SUBSTITUTE FOR IT.** Not production readiness or deployment authorization.
- **NOT authorized:** rewards planning or implementation; comprehensive visual integration; mascot integration; external integrations; deployment; unrelated changes; any access to the owner's Windows installations, databases or backups.
- **Next (ROADMAP-SEQ-1):** a separate authorization for rewards foundations; then visual integration; controlled classroom deployment; the M11 freeze.

The status paragraphs below are historical snapshots and are superseded where they conflict with this one.

**CURRENT STATUS — M10 FORMALLY ACCEPTED (ACC-M10, 2026-12-05, Beijing time); OWNER WINDOWS W1–W10 ALL PASS (WIN-M10-EVID, owner-reported). NOT MERGED — AWAITING A SEPARATE PR AND MERGE AUTHORIZATION.**

- **Accepted (classroom-demo scope):** ACC-M10-B1, ACC-M10-B2, ACC-M10-B3 and final ACC-M10. Accepted implementation `28e3fc1` (`28e3fc1867faed592d798536d0ec489a496c50f0`); fixture-v10; branch `claude/clever-wozniak-xqrc94`. Vitest 2512/2512; Playwright 476/476; Windows smoke 42/42; owner W1–W10 10/10. `main` = `5c97471` (unchanged). The commit that adds this paragraph is documentation only.
- **WIN-M10-EVID:** W1–W10 all PASS, **executed and reported by the owner** in `C:\gx-m10-sandbox`, port 8800, W1 from `5c97471` (fixture-v9) to `28e3fc1` (fixture-v10), with the runbook corrected at `09c357e`. Not executed or independently verified by the implementing agent. W10 rests on the owner's explicit PASS and main checklist. Original installations, previous sandboxes, databases and backups untouched (owner statement). Record: `docs/engineering/M10_WINDOWS_RUNBOOK.md` §5; `docs/engineering/M10_IMPLEMENTATION_REPORT.md` §5–§7.
- **Still binding (all Batch 1–3 dispositions):**
  - **FC-B2-1 unresolved**: the passing runs do not show that the Windows payment HTTP 500 is fixed (L-B2-2, B1-L10, L-M8-16);
  - **D-M10-B2-2 conditional**; **L-M10-B3-3 and L-M10-B3-4 conditional** (pre-public-operation items); **N131–N134 deferred**;
  - D-M10-B3-1…5 and L-M10-B3-1, 2, 5 as accepted; L-M10-B1-1, L-M10-3, L-M10-B2-1…6;
  - L-M9-1…9 (**L-M9-5 OPEN**); L3; **L-M8-17 OPEN**; **L-B2-2 OPEN**; B1-L10/B1-L11; O-05/O-06 OPEN; O-07 open for real operation; M01 AC8 PENDING;
  - OD-M9-42 unresolved; OD-M10-27 and OD-M10-32 (rewards) open; DR-M9-1…6 deferred;
  - the failed CI `47511382899`, the local browser-build substitution, all inherited limitations; the 30 s Windows default.
- **INDEPENDENT HUMAN REVIEW NOT PERFORMED — CR-012 OPEN; OPTIONAL FOR THE M10 CLASSROOM PROTOTYPE — REQUIRED BEFORE REAL PUBLIC OPERATION. AI REVIEW DOES NOT SUBSTITUTE FOR IT.** Not production readiness or deployment authorization.
- **NOT authorized:** a PR, a merge or any change to `main`; rewards foundations; comprehensive visual integration; external integrations; deployment; application, test, schema, fixture or dependency changes; any access to the owner's Windows installations, databases or backups.
- **Next (ROADMAP-SEQ-1):** a separately authorized PR and merge (procedure proposed in `M10_IMPLEMENTATION_REPORT.md` §7); then rewards foundations; visual integration; controlled classroom deployment; the M11 freeze.

The status paragraphs below are historical snapshots and are superseded where they conflict with this one.

**CURRENT STATUS — M10 BATCH 3 FORMALLY ACCEPTED (ACC-M10-B3, 2026-12-05, Beijing time); W2 RUNBOOK CORRECTED (AUTH-M10-WIN-RUNBOOK-CORRECTION). ACC-M10-B1, ACC-M10-B2 AND ACC-M10-B3 ACCEPTED; M10 AS A WHOLE NOT ACCEPTED — AWAITING THE OWNER'S WINDOWS W1–W10.**

- **Accepted (ACC-M10-B3, classroom-demo scope):** implementation `28e3fc1` (`28e3fc1867faed592d798536d0ec489a496c50f0`), documentation checkpoint `2180b1a`. Vitest 2512/2512; Playwright 476/476; **Windows smoke 42/42**. Push CI `47514514581`, manual dispatch `47516289816` and documentation CI `47517954840` passed on attempt 1. The failed push CI `47511382899` and the local browser-build substitution stay in the record. `main` = `5c97471` (unchanged). Record: `docs/engineering/M10_BATCH3_REPORT.md` §2. The commit that adds this paragraph is documentation only.
- **Deviations:**
  - D-M10-B3-1: retrospectively accepted; no precedent for unauthorized allowlist expansion.
  - D-M10-B3-2: accepted; restriction refusals must keep appropriate explanations; restriction communication is revisited in visual integration.
  - D-M10-B3-3: accepted.
  - D-M10-B3-4: accepted; no standalone plan-creation flow required.
  - D-M10-B3-5: accepted; the M07 reporting mechanism is preserved.
- **Limitations (accepted does not mean fixed or closed):**
  - L-M10-B3-1, 2 and 5: accepted for the classroom scope.
  - **L-M10-B3-3 and L-M10-B3-4: conditionally accepted**, recorded as pre-public-operation items.
- **OPS:** the Q3 mapping is accepted. No OPS enforcement screen, endpoint or bypass. L-M10-B1-1 is preserved.
- **Runbook:** W2 step 4 now uses 李女士's chat booking: eligibility checked first, the restriction-specific refusal, nothing created, a positive control after the lift. A re-entry note covers L-M10-B3-5. Documentation only.
- **Still binding:**
  - the unresolved Windows payment HTTP 500 (FC-B2-1; L-B2-2, B1-L10, L-M8-16);
  - **D-M10-B2-2 conditional**; **N131–N134 deferred**; L-M10-B1-1, L-M10-3, L-M10-B2-1…6;
  - L-M9-1…9 (**L-M9-5 OPEN**); L3; **L-M8-17 OPEN**; **L-B2-2 OPEN**; B1-L10/B1-L11;
  - O-05/O-06 OPEN; O-07 open for real operation; M01 AC8 PENDING;
  - OD-M9-42 unresolved; OD-M10-27 and OD-M10-32 (rewards) open; DR-M9-1…6 deferred;
  - all inherited limitations; the 30 s Windows default.
- **INDEPENDENT HUMAN REVIEW NOT PERFORMED — CR-012 OPEN; OPTIONAL FOR THE M10 CLASSROOM PROTOTYPE — REQUIRED BEFORE REAL PUBLIC OPERATION. AI REVIEW DOES NOT SUBSTITUTE FOR IT.**
- **NOT authorized:**
  - final ACC-M10;
  - a PR, a merge or any change to `main`;
  - rewards; visual integration; new feature work;
  - schema or fixture changes; deployment;
  - any access to the owner's Windows installations, databases or backups.
- **Next:**
  1. The owner runs W1–W10 (`docs/engineering/M10_WINDOWS_RUNBOOK.md`, `C:\gx-m10-sandbox`, port 8800, `main` `5c97471` fixture-v9 → `28e3fc1` fixture-v10). WIN-M10-EVID is pending.
  2. Final ACC-M10, a separate decision.
  3. Then, under ROADMAP-SEQ-1: the separately authorized PR and merge; rewards foundations; visual integration; controlled classroom deployment; the M11 freeze.

The status paragraphs below are historical snapshots and are superseded where they conflict with this one.

**CURRENT STATUS — M10 BATCH 3 IMPLEMENTED AND VERIFIED (AUTH-M10-B3-T0-RESOLUTION, AUTH-M10-B3, 2026-12-05, Beijing time); PRESENTED FOR ACC-M10-B3; NOT ACCEPTED. ACC-M10-B1 and ACC-M10-B2 remain valid.**

- **Tested code:** `28e3fc1` (`28e3fc1867faed592d798536d0ec489a496c50f0`) on `claude/clever-wozniak-xqrc94` (backend `a8f28c6`; T0 rollback point `4af101f`); `main` = `5c97471` (unchanged). Report: `docs/engineering/M10_BATCH3_REPORT.md` §1. The commit that adds this paragraph is documentation only.
- **Decisions applied:**
  - Q1: one shared appeal-eligibility predicate, revalidated in the `fileAppeal` transaction; superseded or overturned removals are not eligible.
  - Q2 = B: companion-only `GET /api/recurring-plans/offers`; Leave from any entry point, revalidated on the server.
  - Q3: no OPS enforcement screen; plan references classified.
  - Q4: `data-testid`s and scoped markup; no accepted test edited.
- **Delivered:**
  - G1–G5;
  - the bilingual client: favorites, Book again, recurring plans with the companion's Leave, double-blind reviews and review reports, public reputation, the restriction banner and account status, appeals, the three moderator screens, the platform rules page, entry points and notices;
  - E1–E11; the guided demo walked through.
- **Evidence:**
  - Typecheck and build passed.
  - Vitest **2512/2512** (2495 + 17).
  - Playwright **476/476** (432 accepted + 44 new). Local runs used a browser-build substitution (headless shell 1243 for the pinned 1255), so they are not exact pinned-browser verification.
  - CI:
    - Push `47511382899` on `a30a3d4` **failed** (E8 [en] mobile, overflow 397 > 375; Playwright 475/476). It stays in the record. Fixed by one scoped style (`28e3fc1`), with no test change.
    - Push `47514514581` and the single manual dispatch `47516289816` on `28e3fc1` passed on attempt 1: Linux Vitest 2512 and Playwright 476; Windows unit 2512; **Windows smoke 42/42**.
    - The payment HTTP 500 did not recur in these runs. It is still unresolved.
- **Review:** one focused independent AI code and security review. H1 (moderator Lift), M1 (selection race), M2 (plan first date), L1, L2 and L4 fixed with tests or mutation checks; L3 and two Info items recorded.
- **For owner decision (ACC-M10-B3):** deviations D-M10-B3-1…5 (D-M10-B3-1: additive `putBound`/`deleteBound` in `src/client/api.ts`, outside the §0.4 allowlist); limitations L-M10-B3-1…5. Owner runbook `docs/engineering/M10_WINDOWS_RUNBOOK.md` (`C:\gx-m10-sandbox`, port 8800, W1–W10); not executed by the implementing agent.
- **Still binding:**
  - the unresolved Windows payment HTTP 500 (FC-B2-1; L-B2-2, B1-L10, L-M8-16);
  - L-M9-1…9 (**L-M9-5 OPEN**); L3; **L-M8-17 OPEN**; **L-B2-2 OPEN**; B1-L10/B1-L11;
  - O-05/O-06 OPEN; O-07 open for real operation; M01 AC8 PENDING; OD-M9-42 unresolved; DR-M9-1…6 deferred;
  - L-M10-B1-1, L-M10-3, L-M10-B2-1…6; N131–N134 deferred; D-M10-B2-2 conditional;
  - all inherited limitations; the 30 s Windows default.
- **INDEPENDENT HUMAN REVIEW NOT PERFORMED — CR-012 OPEN; OPTIONAL FOR THE M10 CLASSROOM PROTOTYPE — REQUIRED BEFORE REAL PUBLIC OPERATION. AI REVIEW DOES NOT SUBSTITUTE FOR IT.**
- **NOT authorized:**
  - visual integration, mascot or photographic assets; rewards;
  - new seeded records; schema, fixture or accepted-test changes;
  - external integrations; deployment;
  - a PR, a merge or any change to `main`;
  - any access to the owner's Windows installations, databases or backups.
- **Next:** ACC-M10-B3 (a separate owner decision); then owner W1–W10 and final ACC-M10.

The status paragraphs below are historical snapshots and are superseded where they conflict with this one.

**CURRENT STATUS — M10 BATCH 2 FORMALLY ACCEPTED (ACC-M10-B2); BATCH 3 T0 COMPLETE (AUTH-M10-B3-T0, 2026-12-05, Beijing time) — STOPPED AT THE T0 GATE. NO BATCH 3 IMPLEMENTATION.**

- **Accepted (ACC-M10-B2):** implementation `7eb2023`, documentation head `0dfb27f`; Vitest 2495, Playwright 432; CI `47491667892` and `47493392851` passed on attempt 1. D-M10-B2-1 accepted; **D-M10-B2-2 conditional**; D-M10-B2-3 accepted under its earlier authorization; L-M10-B2-2 and all inherited limitations keep their dispositions; N131–N134 deferred (not satisfied, not cancelled). The Batch 2 local-Playwright exception and the follow-up's environment-only browser-build link (headless shell build 1243 vs 1255) are recorded as they happened. **Windows smoke has not run on any M10 code; it is not reported as passed.** `main` = `5c97471` (unchanged).
- **G1–G5 approved in principle** for the Batch 3 scope, subject to T0 verification.
- **T0 (report `docs/engineering/M10_BATCH3_REPORT.md` §0):** G1–G5 verified against the repository with exact contracts; backend and frontend allowlists; a requirement → API → screen → authorization → test map; the verification plan (Playwright expected 476, Windows smoke 42 from the manual dispatch only); the guided-demo path on the accepted demo mechanisms. The commit that adds this paragraph is documentation only and is the Batch 3 rollback point.
- **Decisions required:**
  - **T0-B3-Q1:** a superseded removal can still be appealed; recommend one shared eligibility predicate for `fileAppeal`, G2 and G3 (a store correction).
  - **T0-B3-Q2:** where the companion finds Leave; recommend B (a companion-only `GET /api/recurring-plans/offers` returning plan references and proposal ids only).
  - **T0-B3-Q3:** confirm no OPS enforcement screen in M10.
  - **T0-B3-Q4:** acknowledge the accepted-Playwright locator risk and the stop-not-edit rule.
- **Still binding:** the unresolved Windows payment HTTP 500 (FC-B2-1; L-B2-2, B1-L10, L-M8-16); L-M9-1…9 (**L-M9-5 OPEN**); L3; **L-M8-17 OPEN**; **L-B2-2 OPEN**; B1-L10/B1-L11; O-05/O-06 OPEN; O-07 open for real operation; M01 AC8 PENDING; OD-M9-42 unresolved; DR-M9-1…6 deferred; L-M10-B1-1, L-M10-3; all inherited limitations; the 30 s Windows default.
- **INDEPENDENT HUMAN REVIEW NOT PERFORMED — CR-012 OPEN; OPTIONAL FOR THE M10 CLASSROOM PROTOTYPE — REQUIRED BEFORE REAL PUBLIC OPERATION. AI REVIEW DOES NOT SUBSTITUTE FOR IT.**
- **NOT authorized:** Batch 3 implementation; schema, fixture or accepted-test changes; visual, mascot or photographic integration; rewards; external integrations; deployment; a PR, a merge or any change to `main`; any access to the owner's Windows installations, databases or backups.
- **Next:** the owner's Batch 3 implementation authorization with Q1–Q4.

The status paragraphs below are historical snapshots and are superseded where they conflict with this one.

**CURRENT STATUS — M10 BATCH 2 CONDITIONALLY ACCEPTED (ACC-M10-B2-CONDITIONAL); FOLLOW-UP COMPLETE (AUTH-M10-B2-FOLLOWUP, 2026-12-05, Beijing time); AWAITING FINAL ACC-M10-B2 AND AUTH-M10-B3.**

- **Accepted (conditional):** the engineering evidence, D-M10-B2-1, D-M10-B2-3; L-M10-B2-1, 3, 4, 5 and 6 (classroom scope). **D-M10-B2-2 and L-M10-B2-2 remain conditional.** Recorded exception: the final Batch 2 local Playwright run preceded the review fixes; final-code CI supplied the browser verification (not a change to the sequential gate procedure).
- **Follow-up tested code:** `7eb2023` on `claude/clever-wozniak-xqrc94`; `main` = `5c97471` (unchanged). Report: `docs/engineering/M10_BATCH2_REPORT.md` §2. The commit that adds this paragraph is documentation only.
- **Item 1:** a held review is no longer suspension evidence (only a human removal that is still effective is); a cited M09 removal must still be effective; the cited evidence's own historical conflict rule applies to the deciding moderator.
- **Item 2:** derived message-report signals qualify only through a booking created no later than the report, or a conversation whose current acceptance was decided no later than the report; the reporter's own state is still current-state (L-M10-B2-2).
- **Evidence:** typecheck and build passed; Vitest **2495/2495** (2491 + 4 new); Playwright **432/432**; push CI `47491667892` passed on attempt 1. No schema, fixture or accepted-test change.
- **Batch 3 contract preflight (§2.5):** gaps G1–G5 with exact proposed allowlists (review id for the subject companion, own removal decisions, eligible-appeal listing, moderator evidence candidates, the companion's recurring-offer navigation); public reviews stay anonymous.
- **Still binding:** the unresolved Windows payment HTTP 500 (FC-B2-1; L-B2-2, B1-L10, L-M8-16); L-M9-1…9 (**L-M9-5 OPEN**); L3; **L-M8-17 OPEN**; **L-B2-2 OPEN**; B1-L10/B1-L11; O-05/O-06 OPEN; O-07 open for real operation; M01 AC8 PENDING; OD-M9-42 unresolved; DR-M9-1…6 deferred; L-M10-B1-1, L-M10-3; N131–N134 deferred; all inherited limitations; the 30 s Windows default.
- **INDEPENDENT HUMAN REVIEW NOT PERFORMED — OPTIONAL FOR THE M10 CLASSROOM PROTOTYPE UNDER CR-012 — REQUIRED BEFORE REAL PUBLIC OPERATION.**
- **NOT authorized:** Batch 3 (including G1–G5); rewards; redesign; external integrations; deployment; a PR, a merge or any change to `main`; any access to the owner's Windows installations, databases or backups.
- **Next:** final ACC-M10-B2 and AUTH-M10-B3 (separate owner decisions).

The status paragraphs below are historical snapshots and are superseded where they conflict with this one.

**CURRENT STATUS — M10 BATCH 2 IMPLEMENTED AND VERIFIED (AUTH-M10-B2, AUTH-M10-B2-T0-RESOLUTION, 2026-12-05, Beijing time); PRESENTED FOR ACC-M10-B2; NOT ACCEPTED. ACC-M10-B1 remains valid.**

- **Tested code:** `d0aab1d` on `claude/clever-wozniak-xqrc94` (T0 rollback point `70ea71c`); `main` = `5c97471` (unchanged). Report: `docs/engineering/M10_BATCH2_REPORT.md` §1. The commit that adds this paragraph is documentation only.
- **Decisions applied:** T0-B2-Q1 = Option B (order reporting and report-based takedown deferred to the pre-deployment safety backlog; N131–N134 deferred, not cancelled or satisfied); T0-B2-Q2 = Option A (D-M10-B2-1: next recurring offer only when the previous proposal is no longer live under the M05 rules; actionable `offer_not_yet_available` reasons). **D-M10-B2-3 (owner-approved 2026-12-05):** the accepted fixture-v10 `rv_insert_guard` failed on every insert (`row value misused`); corrected with two side-specific tag checks, no accepted test changed. D-M10-B2-2: message-report signals derived read-side (N88 preserved).
- **Delivered:** enforcement recomputation and ledger, signals, emergency attribution and non-stacking, moderator enforcement, favorites, rebook, recurring plans, double-blind reviews with the privacy hold, appeals with revalidated restoration, account notices in the notification centre, the legacy OPS route with operator recheck and `still_restricted`, `GET /api/me/enforcement`.
- **Evidence:** typecheck and build passed; Vitest **2491/2491** (2437 accepted + 54 new); Playwright **432/432**; push CI `47484461420` passed on attempt 1 (Linux, Windows unit; smoke skipped on push).
- **Review:** one focused independent AI code/security review: no Critical or High; M1 (defensive), M2 and L1 fixed with tests; L2–L4 recorded as limitations.
- **For owner decision (ACC-M10-B2):** deviations D-M10-B2-1…3; limitations L-M10-B2-1…6.
- **Still binding:** the unresolved Windows payment HTTP 500 (FC-B2-1; L-B2-2, B1-L10, L-M8-16); L-M9-1…9 (**L-M9-5 OPEN**); L3; **L-M8-17 OPEN**; **L-B2-2 OPEN**; B1-L10/B1-L11; O-05/O-06 OPEN; O-07 open for real operation; M01 AC8 PENDING; OD-M9-42 unresolved; DR-M9-1…6 deferred; L-M10-B1-1, L-M10-3; all inherited limitations; the 30 s Windows default.
- **INDEPENDENT HUMAN REVIEW NOT PERFORMED — OPTIONAL FOR THE M10 CLASSROOM PROTOTYPE UNDER CR-012 — REQUIRED BEFORE REAL PUBLIC OPERATION.**
- **NOT authorized:** Batch 3; rewards; visual integration; external integrations; deployment; a PR, a merge or any change to `main`; any access to the owner's Windows installations, databases or backups.
- **Next:** ACC-M10-B2 is a separate owner decision.

The status paragraphs below are historical snapshots and are superseded where they conflict with this one.

**CURRENT STATUS — M10 BATCH 1 ACCEPTED (ACC-M10-B1); BATCH 2 T0 COMPLETE (AUTH-M10-B2, 2026-12-04, Beijing time) — STOPPED AT THE T0 GATE FOR TWO TARGETED OWNER DECISIONS. NO BATCH 2 IMPLEMENTATION.**

- **Accepted (ACC-M10-B1):** tested code `5b3174b` (`5b3174ba294d53366022cf09fad5c631f6ce08a3`), documentation head `5fbbed6`; CI `47332418980` and `47335060421` passed on attempt 1; Vitest 2437, Playwright 432; fixture-v10 (63 managed tables, 13 M10). D-M10-B1-1…5, review dispositions and limitations accepted; **D-M10-B1-2 conditional:** every new runtime restriction takes effect immediately on the demo-clock basis, no future-scheduled restrictions, inherited migration timestamps preserved. `main` = `5c97471` (unchanged).
- **T0 (report `docs/engineering/M10_BATCH2_REPORT.md` §0):** items 1–3, 6, 7 compatible (raw `account_status` guard tests unchanged in meaning; one recomputation path with high-water time reconciliation; OPS route operator recheck and effective status with `still_restricted`). No accepted-test edit needed. The commit that adds this paragraph is documentation only and is the Batch 2 rollback point.
- **Decisions required:** **T0-B2-Q1** OD-M10-28 is incompatible with the M03 case schema (needs new state); recommendation Option B, not delivered in M10. **T0-B2-Q2** the accepted M05 `one_live_direct_request` index keeps an agreed proposal live until its start, so the next recurring instance can be offered only after the current slot start (or a terminal outcome); recommendation Option A, accept as D-M10-B2-1.
- **Still binding:** the unresolved Windows payment HTTP 500 (FC-B2-1; L-B2-2, B1-L10, L-M8-16); L-M9-1…9 (**L-M9-5 OPEN**); L3; **L-M8-17 OPEN**; **L-B2-2 OPEN**; B1-L10/B1-L11; O-05/O-06 OPEN; O-07 open for real operation; M01 AC8 PENDING; OD-M9-42 unresolved; DR-M9-1…6 deferred; L-M10-B1-1, L-M10-3; all inherited limitations; the 30 s Windows default.
- **INDEPENDENT HUMAN REVIEW NOT PERFORMED — OPTIONAL FOR THE M10 CLASSROOM PROTOTYPE UNDER CR-012 — REQUIRED BEFORE REAL PUBLIC OPERATION.**
- **NOT authorized:** Batch 2 implementation before the two decisions; schema, fixture or accepted-test changes; Batch 3; rewards; visual integration; external integrations; deployment; a PR, a merge or any change to `main`; any access to the owner's Windows installations, databases or backups.
- **Next:** the owner's T0-B2-Q1 and T0-B2-Q2 decisions; then Batch 2 implementation and ACC-M10-B2.

The status paragraphs below are historical snapshots and are superseded where they conflict with this one.

**CURRENT STATUS — M10 BATCH 1 IMPLEMENTED AND VERIFIED (AUTH-M10-B1, 2026-12-04, Beijing time); PRESENTED FOR ACC-M10-B1; NOT ACCEPTED.**

- **Tested code:** `5b3174b` (`5b3174ba294d53366022cf09fad5c631f6ce08a3`) on `claude/clever-wozniak-xqrc94` (T0 rollback point `c682c3a`); `main` = `5c97471` (unchanged). Report: `docs/engineering/M10_BATCH1_REPORT.md` §1. The commit that adds this paragraph is documentation only.
- **T0 decisions (AUTH-M10-B1):** Q1 inherited OPS account-status contract preserved, classroom scope (L-M10-B1-1); Q2 = Option B (review notices in `account_notices`; `mock_notifications` unchanged; OD-M10-26 amended); Q3 second moderator seeded at migration, fresh install and reset; Q4 frozen persona lists; Q5 ledger-backed `setAccountStatus` (clearing OPS never lifts another restriction); Q6 support-helper edits and `tests/support/m10-fixture-v9.ts`.
- **Delivered:** pure M10 domain (enforcement, reviews, favorites and recurrence); fixture-v10 with 13 STRICT tables (63 fixture tables; 67 database tables), 4 partial unique indexes, 39 guard triggers; verified atomic v9→v10 migration converting inherited restrictions; reset; M10 coherence on open, reset and migration.
- **Accepted tests:** exactly the 161 approved edits (counts 63) and the four support-helper edits; `exceptV10Additions` verifies the exact seeded rows before excluding them, with negative tests; historical v1–v9 fixtures, schemas and checksums unchanged; no accepted Playwright edit.
- **Evidence:** typecheck and build passed; Vitest **2437/2437** (2365 accepted + 72 new); Playwright **432/432**; push CI `47332418980` passed on attempt 1 (Linux, Windows unit; smoke skipped on push).
- **Review:** one focused independent AI code/security review: no Critical, High or Medium; L1–L5 fixed with tests; I1/I2 carried to Batch 2 T0.
- **For owner decision (ACC-M10-B1):** deviations D-M10-B1-1…5; limitations L-M10-B1-1, L-M10-3.
- **Still binding:** the unresolved Windows payment HTTP 500 (FC-B2-1; L-B2-2, B1-L10, L-M8-16); L-M9-1…9 (**L-M9-5 OPEN**); L3; **L-M8-17 OPEN**; **L-B2-2 OPEN**; B1-L10/B1-L11; O-05/O-06 OPEN; O-07 open for real operation; M01 AC8 PENDING; OD-M9-42 unresolved; DR-M9-1…6 deferred; all inherited limitations; the 30 s Windows default.
- **INDEPENDENT HUMAN REVIEW NOT PERFORMED — OPTIONAL FOR THE M10 CLASSROOM PROTOTYPE UNDER CR-012 — REQUIRED BEFORE REAL PUBLIC OPERATION.**
- **NOT authorized:** Batch 2 or 3; rewards; redesign; external integration; deployment; a PR, a merge or any change to `main`; any access to the owner's Windows installations, databases or backups.
- **Next:** ACC-M10-B1 is a separate owner decision.

The status paragraphs below are historical snapshots and are superseded where they conflict with this one.

**CURRENT STATUS — M10 PLAN ACCEPTED (ACC-M10-PLAN, 2026-12-04, Beijing time); BATCH 1 T0 COMPLETE (AUTH-M10-B1-T0) — STOPPED AT THE T0 GATE FOR AUTH-M10-B1. NO BATCH 1 IMPLEMENTATION.**

- **Accepted:** `docs/engineering/M10_PLAN.md` (planning checkpoint `22245a0`, plan CI `47286008839` passed on attempt 1) with OD-M10-1…33 as recommended. OD-M10-9 = A (O-13 availability not in M10); OD-M10-12 = no public client reputation, **O-07 stays open for real operation**; OD-M10-28 = A, conditional on Batch 2 T0 compatibility; OD-M10-32 = OD-M9-46 closed (ROADMAP-SEQ-1). Binding clarifications: plan §Q (favorites, recurrence, reviews, public reputation and review-text privacy, enforcement, appeals, integration, corrections). `main` = `5c97471` (unchanged).
- **CR-012 (OD-M10-30):** independent human review optional for the isolated, fictional M10 classroom prototype only; every automated, AI-review, adversarial, migration, regression, CI, owner-Windows and acceptance gate mandatory; mandatory before real public operation; not extended to multi-device, public or later operation.
- **T0 (report `docs/engineering/M10_BATCH1_REPORT.md` §0):** disposable fixture-v10 dry run (discarded, nothing committed). **161 single-line accepted-test edits on 160 lines in 26 files** (categories (a) 47, (b) 35, (c) 6, (d) 47; outside the categories: G chain preservation 24, F frozen-list import 2, and four support-helper files × 2 lines); Vitest 2365/2365 after them; Playwright 432/432 and the `@smoke` mobile subset 36/36 with no end-to-end adaptation. Questions T0-Q1…Q6 for the owner. The commit that adds this paragraph is documentation only and is the Batch 1 rollback point.
- **Still binding:** the unresolved Windows payment HTTP 500 (FC-B2-1; L-B2-2, B1-L10, L-M8-16); L-M9-1…9 (**L-M9-5 OPEN**); L3; **L-M8-17 OPEN**; **L-B2-2 OPEN**; B1-L10/B1-L11; O-05/O-06 OPEN; M01 AC8 PENDING; OD-M9-42 unresolved; DR-M9-1…6 deferred; all inherited limitations; the 30 s Windows default. CR-011 is M09-only.
- **INDEPENDENT HUMAN REVIEW NOT PERFORMED — OPTIONAL FOR THE M10 CLASSROOM PROTOTYPE UNDER CR-012 — REQUIRED BEFORE REAL PUBLIC OPERATION.**
- **NOT authorized:** permanent Batch 1 implementation; application, schema, fixture, dependency, workflow or timeout changes; accepted-test edits (pending approval of the T0 list); a PR, a merge or any change to `main`; rewards; visual integration; deployment; external integrations; EXT-001…005 implementation; any access to the owner's Windows installations, databases or backups.
- **Next:** AUTH-M10-B1 approving the adaptation list and T0-Q1…Q6; preserve Vitest 2365, Playwright 432 and Windows smoke 36.

The status paragraphs below are historical snapshots and are superseded where they conflict with this one.

**CURRENT STATUS — M10 PLAN PRESENTED FOR ACCEPTANCE (AUTH-M10-PLAN, AUTH-M10-PLAN-DOC, 2026-12-04, Beijing time). NO M10 IMPLEMENTATION IS AUTHORIZED.**

- **Baseline:** `main` = `5c97471` (`5c97471d4ea3a1b4796a8ca95f7c413a187dcac2`); M09 finally closed (corrective PR #13 merged as `402384e`; final CI `47280436306` passed on attempt 1); fixture-v9; Vitest 2365, Playwright 432, Windows smoke 36. Planning branch `claude/clever-wozniak-xqrc94`.
- **Plan:** `docs/engineering/M10_PLAN.md`. It covers favorites and direct rebooking, recurring plans with individually consented, paid and cancellable instances, bilateral double-blind reviews with a selective public companion projection, confidential complaints through the M07 incident channel, composable temporary and human restrictions on an append-only ledger, qualified risk signals, appeals with revalidated restores, the booking policy, and notifications. It records reuse, invariants I-1…I-21, batches with file allowlists, tests, the v9→v10 migration and owner Windows W1–W10 (`C:\gx-m10-sandbox`, port 8800). **Every domain choice is a recommendation** (OD-M10-1…33), including **OD-M10-30 = proposed CR-012** (not adopted), O-07 (OD-M10-12), order reporting (OD-M10-28) and O-13 availability (OD-M10-9).
- **Recorded:** EXT-001…005 are approved future requirements, **not implementation authorization**. OD-M9-46 is superseded by ROADMAP-SEQ-1 (OD-M10-32); detailed rewards decisions remain separate.
- **Still binding:** the unresolved Windows payment HTTP 500 (FC-B2-1; L-B2-2, B1-L10, L-M8-16); L-M9-1…9 (**L-M9-5 OPEN**); L3; **L-M8-17 OPEN**; **L-B2-2 OPEN**; B1-L10/B1-L11; O-05/O-06 OPEN; M01 AC8 PENDING; OD-M9-42 unresolved; DR-M9-1…6 deferred; all inherited limitations; the 30 s Windows default. CR-011 is M09-only and is not extended.
- **INDEPENDENT HUMAN REVIEW NOT PERFORMED — REQUIRED BEFORE REAL PUBLIC OPERATION. THE M10 REVIEW BASIS (PROPOSED CR-012) IS AN OPEN OWNER DECISION.**
- **NOT authorized:** M10 implementation (any batch); application, test, schema, fixture, dependency, workflow or timeout changes; accepted-test edits; a PR, a merge or any change to `main`; rewards; visual integration; deployment; EXT-001…005 implementation; any access to the owner's Windows installations, databases or backups.
- **Next:** acceptance of the M10 plan with dispositions of OD-M10-1…33; then a separate AUTH-M10-B1.

The status paragraphs below are historical snapshots and are superseded where they conflict with this one.

**CURRENT STATUS — M09 COMPLETE AND FINALLY CLOSED (MERGE-M09 + MERGE-M09-FIX-1, 2026-12-04, Beijing time). NEXT: A SEPARATE M10 PLANNING AUTHORIZATION.**

- **Corrective merge:** ACC-M09-POSTMERGE-FIX-1 accepted the moderation correction `130ebd7` (`130ebd7b2ba8073b3beaccac2097284749aad665`), with review findings **L1** (suppressed feedback from an abandoned selection; accepted within classroom scope; revisit the UX during visual integration) and **L2** (one localized 10 s assertion budget; global timeouts unchanged). Under AUTH-M09-CORRECTIVE-MERGE, **PR #13** merged with a normal merge commit, guarded on the head: `402384e` (`402384e6fd0422f17ce358479cf4e9a3bd42ea0c`), parents `a25591d` and `130ebd7`; merged tree `cf8663e` = the accepted head. Only `ModCommunity.tsx`, the new `m09-mod-race.spec.ts` and documentation changed against `a25591d`.
- **CI (all attempt 1):** push `47273001408` on `130ebd7`; PR CI `47275929268` (Linux Vitest 2365 and Playwright 432; Windows unit 2365; Windows smoke 36/36); `main` push CI `47277980615` (Linux Vitest 2365 and Playwright 432; Windows unit 2365; smoke skipped on push) on `402384e`. The earlier `main` CI `47209597191` (attempt 1 failed, attempt 2 passed) stays in the record.
- **M09 overall:** ACC-M09 (2026-12-04), MERGE-M09 (PR #12, `0183a3d`) and the corrective merge above. Vitest 2365, Playwright 432 (420 accepted + 12), Windows smoke 36.
- **Still binding:**
  - the Windows payment 500 (FC-B2-1): cause and failed-iteration invariants unverified, recorded under L-B2-2, B1-L10 and L-M8-16; revisit before multi-user deployment and real operation;
  - M09 deviations; L-M9-1…9 (**L-M9-5 OPEN**); L3; **L-M8-17 OPEN**; L-M8-16; **L-B2-2 OPEN**; B1-L10/B1-L11; O-05/O-06 OPEN; M01 AC8 PENDING;
  - OD-M9-42 unresolved; OD-M9-46 open until 12-08; DR-M9-1…6 deferred; all inherited limitations; the 30 s Windows default.
- **ROADMAP-SEQ-1 confirmed:** M10 → rewards foundations and demo enrichment → comprehensive visual integration → controlled classroom deployment → M11 final verification and presentation freeze.
- **INDEPENDENT HUMAN REVIEW NOT PERFORMED — OPTIONAL FOR THE M09 CLASSROOM PROTOTYPE UNDER CR-011 — REQUIRED BEFORE REAL PUBLIC OPERATION.**
- **NOT authorized:** M10 planning or implementation; rewards; visual integration; deployment; application, test, workflow, dependency or timeout changes; any access to the owner's Windows installations, databases or backups.

The status paragraphs below are historical snapshots and are superseded where they conflict with this one.

**CURRENT STATUS — M09 MERGED (MERGE-M09, PR #12, `0183a3d`); FINAL MERGE CLOSURE PENDING. POST-MERGE MODERATION FIX IMPLEMENTED AND VERIFIED (AUTH-M09-POSTMERGE-FIX-1, 2026-12-04, Beijing time); PRESENTED FOR TARGETED FIX ACCEPTANCE; NOT ACCEPTED, NO CORRECTIVE PR OR MERGE.**

- **Final `main` CI `47209597191` on the close-out `a25591d` (documentation only):** attempt 1 **failed** — Linux Playwright 419/420 (new M09 test `m09.spec.ts:199`, moderator) and Windows unit 2364/2365 (accepted `bookings-http-concurrency.test.ts:107`, FC-B2-1 different-key payment: HTTP 500 `server_error` instead of 409). Both failures stay in the record. Under AUTH-M09-MERGE-CI-1 exactly one rerun of both failed jobs, attempt 2, **passed** (Linux Vitest 2365, Playwright 420; Windows unit 2365).
- **Moderation finding (confirmed, AUTH-M09-MERGE-CI-1):** a genuine client selection race. A decision's completion closed whatever evidence was open (`setOpen(null)`) and the identical success note persisted, so a later completion check could pass early. Reproduced deterministically by delayed-response tests, including the exact CI symptom.
- **Fix (AUTH-M09-POSTMERGE-FIX-1):** branch `claude/m09-mod-race-fix` from `main` `a25591d`; `src/client/screens/ModCommunity.tsx` only. Each selection is a distinct instance (selection generation, A → B → A included); notes clear on selection and when a decision starts; a completion closes and reports only on the instance it started from; the queue still refreshes. Identity-generation protections, server authorization, versions and moderation semantics unchanged. New regression spec `tests/e2e/m09-mod-race.spec.ts` (3 tests × zh/en × 2 projects = 12; all 12 fail on the previous code). No accepted test changed.
- **Evidence (local):** typecheck and build passed; Vitest 2365/2365; Playwright 432/432 (420 accepted + 12 new). One focused AI review: no Critical, High or Medium; L1 (a late failure of a decision the moderator has moved away from is not shown in the newer selection, by the required no-overwrite rule; the item stays in the queue) and L2 (one step relies on the 3 s live poll, explicit 10 s budget) for owner disposition.
- **Windows payment finding (accepted):** recorded as a recurrence under the existing Windows concurrency limitations (L-B2-2, B1-L10, L-M8-16). Cause and failed-iteration invariants **unverified**. A lock wait beyond the 2 s busy timeout was shown to produce exactly this 500 with nothing written; this is a possible explanation, not a confirmed diagnosis (not reproduced in 360 local racers under CPU saturation). No payment, SQLite, busy-timeout or diagnostic change. Revisit before multi-user deployment and real operation.
- **Confirmed roadmap sequencing (owner, 2026-12-04):** 1 complete M09 closure; 2 M10 functional implementation and acceptance; 3 rewards foundations and demo enrichment; 4 comprehensive visual integration; 5 controlled classroom deployment; 6 M11 final verification and presentation freeze. Sequencing only; **M10 is not authorized.**
- **Still binding:** CR-011 (independent human review not performed; required before real public operation); all M09 deviations and limitations (L-M9-5, L-M8-17, L-B2-2 OPEN; L3); OD-M9-42; OD-M9-46; DR-M9-1…6; all inherited limitations; the 30 s Windows default.
- **NOT authorized:** the corrective PR or merge before targeted fix acceptance; M10, rewards, redesign, deployment; any other application, test, dependency, workflow, timeout or SQLite change; any access to the owner's Windows installations, databases or backups.

The status paragraphs below are historical snapshots and are superseded where they conflict with this one.

**CURRENT STATUS — M09 COMPLETE — FORMALLY ACCEPTED, MERGED INTO MAIN AND POST-MERGE VERIFIED (MERGE-M09, 2026-12-04, Beijing time).**

- **Accepted:** ACC-M09-B1, ACC-M09-B2, ACC-M09-B3 and final ACC-M09 (**2026-12-04**, Beijing time; first recorded as 2026-12-03 and corrected under AUTH-M09-MERGE); WIN-M09-EVID (owner-executed and owner-reported W1–W10, all PASS). Accepted tested code `bcdbfb6` (`bcdbfb6f375f7568d3f6bf8edf2af7db840a1f7d`); fixture-v9.
- **Merged:** PR #12 (`claude/focused-pasteur-d3l5iw` → `main`; 17 feature commits, 90 files, +13,740 / −132), merged 2026-12-03 21:07:56 UTC (2026-12-04 05:07:56 Beijing time) with a normal merge commit under AUTH-M09-MERGE (head-SHA guarded).
  - Merge commit `0183a3d` (`0183a3d322fcd354d0527c9688696202ec0f3727`): first parent `614c7d1` (previous `main`), second parent `ae86de5` (accepted feature head); full feature history preserved; feature branch kept at `ae86de5`.
  - Merged tree `fa911eb01e8b5c9e86a204ea89c11f11a02a47cd` = the accepted feature head. Every non-documentation file is identical to `bcdbfb6`; no dependency, lockfile or workflow change.
  - The MERGE-M09 commit that adds this paragraph is documentation only.
- **CI (all attempt 1):** PR CI `47200026754` (all three jobs), `main` push CI `47203349576` (Linux and Windows unit; smoke skipped on push) and `main` manual dispatch `47206282812` (all three jobs) passed, both post-merge runs on `0183a3d`. Vitest 2365/2365; Playwright 420/420; Windows smoke 36/36.
- **Isolated post-merge verification (executed by Claude in temporary directories on disposable databases; distinct from the owner's W1–W10):** fixture-v8 → fixture-v9 upgrade, backup with logically identical content, profile preservation, community feed and notification summary after upgrade, reset, loopback-only operation: all PASS. No owner Windows installation, database, sandbox or backup was accessed.
- **Deviations (binding):** D-M9-B1-1…3, D-M9-B2-1…4, D-M9-B3-1…4.
- **Limitations (all binding):** L-M9-1…9 (**L-M9-5 OPEN**); L3 (abuse-control; revisit before real operation); **L-M8-17 OPEN**; L-M8-16 unresolved; **L-B2-2 OPEN**; B1-L10/B1-L11 unresolved; O-05/O-06 OPEN; M01 AC8 PENDING; OD-M9-42 unresolved; OD-M9-46 open until 12-08; DR-M9-1…6 deferred, not cancelled; all other inherited limitations; the 30 s Windows default.
- **INDEPENDENT HUMAN REVIEW NOT PERFORMED — OPTIONAL FOR THE M09 CLASSROOM PROTOTYPE UNDER CR-011 — REQUIRED BEFORE REAL PUBLIC OPERATION.** Not production readiness, security certification or deployment authorization.
- **NOT authorized:** M10 planning or implementation; visual integration and the comprehensive redesign; rewards; deployment; real data or external notifications; any access to the owner's Windows installations, databases, sandboxes or backups.
- **Next:** a separate owner authorization.

The status paragraphs below are historical snapshots and are superseded where they conflict with this one.

**CURRENT STATUS — M09 FORMALLY ACCEPTED IN ITS ENTIRETY (ACC-M09, 2026-12-04, Beijing time; date corrected under AUTH-M09-MERGE); OWNER WINDOWS W1–W10 ALL PASS (WIN-M09-EVID, owner-reported). NOT MERGED — NO PR OR MERGE AUTHORIZED.**

- **Accepted:** M09 as a whole, for the isolated, fictional classroom prototype: ACC-M09-B1, ACC-M09-B2, ACC-M09-B3 and final ACC-M09.
  - Tested code `bcdbfb6` (`bcdbfb6f375f7568d3f6bf8edf2af7db840a1f7d`); ACC-M09-B3 record `9c08954` (`9c08954a145a2b13d2a14ef9c90a37f8bad89700`, CI `47192467670` passed on attempt 1); fixture-v9; branch `claude/focused-pasteur-d3l5iw`; `main` = `614c7d1` (unchanged). The commit that adds this paragraph is documentation only.
  - Automated evidence: Vitest 2365/2365, Playwright 420/420, Windows smoke 36/36; push CI `47178096350` and manual dispatch `47182512235` passed on attempt 1; documentation CI `47186024274` attempt 1 Windows unit timeout (kept in the record, L-B2-2 recurrence), attempt 2 passed under AUTH-M09-B3-CI-1.
- **WIN-M09-EVID:** W1–W10 all PASS, **executed and reported by the owner** in `C:\gx-m09-sandbox` (port 8799), W1 from `614c7d1` (fixture-v8) to `bcdbfb6` (fixture-v9). Not executed, observed or independently verified by the implementing agent. Original installations untouched (owner statement). Record: `docs/engineering/M09_WINDOWS_RUNBOOK.md` §5.
- **Deviations (accepted, binding):** D-M9-B1-1…3, D-M9-B2-1…4, D-M9-B3-1…4.
- **Limitations (all binding):** L-M9-1…9 (**L-M9-5 OPEN**); L3 (abuse-control: prohibited submission attempts can produce audit records beyond the publication rate limits; revisit before real operation); **L-M8-17 OPEN**; L-M8-16 unresolved; **L-B2-2 OPEN** (recurred in `47186024274` attempt 1); B1-L10/B1-L11 unresolved; O-05/O-06 OPEN; M01 AC8 PENDING; OD-M9-42 unresolved; OD-M9-46 open until 12-08; DR-M9-1…6 deferred, not cancelled; all other inherited limitations; the 30 s Windows default.
- **INDEPENDENT HUMAN REVIEW NOT PERFORMED — OPTIONAL FOR THE M09 CLASSROOM PROTOTYPE UNDER CR-011 — REQUIRED BEFORE REAL PUBLIC OPERATION.** Not production readiness, security certification or deployment authorization.
- **NOT authorized:** a PR, a merge or any change to `main`; visual integration; M10; rewards; the redesign; deployment; application, test, dependency, workflow, timeout or SQLite changes; any access to the owner's Windows installations, databases or backups.
- **Next:** a separate owner decision on the M09 PR and merge.

The status paragraphs below are historical snapshots and are superseded where they conflict with this one.

**CURRENT STATUS — M09 BATCH 3 FORMALLY ACCEPTED (ACC-M09-B3, conditional on documentation CI, 2026-12-03, Beijing time). ACC-M09-B1, ACC-M09-B2 and ACC-M09-B3 accepted; M09 AS A WHOLE NOT ACCEPTED — AWAITING THE OWNER'S WINDOWS W1–W10.**

- **Accepted (ACC-M09-B3):** tested code `bcdbfb6` (`bcdbfb6f375f7568d3f6bf8edf2af7db840a1f7d`); documentation head at acceptance `a6e16f1` (`a6e16f15d19bfdda39f0c26f51f64d5d436010bb`); T0 CI `47170865747`, push CI `47178096350` and manual dispatch `47182512235` passed; documentation CI `47186024274`: attempt 1 Windows unit **failed** (one timeout: accepted `bookings-privacy.test.ts` leak scan, about 35.2 s against the 30 s default; Linux passed; the failure stays in the record); under AUTH-M09-B3-CI-1 exactly one rerun of that job, attempt 2, **passed** (2365/2365; the same test 374 ms) before the acceptance record was pushed. Recorded as a recurrence under L-B2-2 and the inherited Windows timing limitations; cause unconfirmed (runner contention is not claimed). Vitest 2365/2365, Playwright 420/420, Windows smoke 36/36. D-M9-B3-1…4 and the review dispositions accepted within classroom scope. `main` = `614c7d1` (unchanged).
- **Runbook corrections (ACC-M09-B3):** `docs/engineering/M09_WINDOWS_RUNBOOK.md` W4 now uses the plan's two distinct seeded moderation cases (remove 小周's genuinely private post with reason `private_information`; approve 李女士's public community-centre post with the genuine false-positive finding and acknowledgement; check both authors' notices; the prohibited-edit refusal kept; no instruction to approve privacy-violating content). Before W6 the acting person is cleared only by operator logout and login without choosing a person; reset is reserved for W10, so W3–W5 state survives W6. The commit that adds this paragraph is documentation only; the tested code is unchanged.
- **NOT authorized:** final ACC-M09; a PR, a merge or any change to `main`; M10, redesign, rewards, deployment; application, test, dependency, workflow, timeout or SQLite changes; accepted-test edits; any access to the owner's Windows installations, databases or backups.
- **Still binding:** CR-011 (independent human review not performed); L3 (abuse-control); L-M9-1…9 (**L-M9-5 OPEN**); **L-M8-17 OPEN**; L-M8-16 unresolved; **L-B2-2 OPEN**; B1-L10/B1-L11 unresolved; O-05/O-06 OPEN; M01 AC8 PENDING; OD-M9-42 unresolved; OD-M9-46 open until 12-08; DR-M9-1…6; all other inherited limitations; the 30 s Windows default.
- **Next:** the owner runs W1–W10 (`C:\gx-m09-sandbox`, port 8799, `main` `614c7d1` fixture-v8 → `bcdbfb6` fixture-v9); final ACC-M09 is a separate owner decision.

The status paragraphs below are historical snapshots and are superseded where they conflict with this one.

**CURRENT STATUS — M09 BATCH 3 IMPLEMENTED AND VERIFIED (OD-M9-B3-T0 approved; AUTH-M09-B3, 2026-12-03, Beijing time); PRESENTED FOR ACC-M09-B3; NOT ACCEPTED. ACC-M09-B1 and ACC-M09-B2 remain valid.**

- **Tested code:** `bcdbfb6` (`bcdbfb6f375f7568d3f6bf8edf2af7db840a1f7d`) on `claude/focused-pasteur-d3l5iw` (T0 `b5df0bb`); `main` = `614c7d1` (unchanged). Report: `docs/engineering/M09_BATCH3_REPORT.md` §1. The commit that adds this paragraph is documentation only.
- **OD-M9-B3-T0:** G1–G4 approved with safeguards; G1/G2 implemented as additive read-only listing fields in `src/store/media-auth.ts` only, G3 as a single-use identity-bound prefill, G4 as the OPS entry link only.
- **Scope delivered:** the bilingual §H client — community feed, detail, comments, replies, likes, reports, composer and edit with authorized media, profiles and follow, the M08 request entry, own posts, recipient media authorization and protective manager withdrawal, OPS simulated authorization, community moderation, 消息 → 通知 (social, services, messaging counts, reserved rewards). The M08 messaging badge is unchanged.
- **Evidence:** Vitest **2365/2365** (2340 accepted + 25 new) and Playwright **420/420** (376 accepted + 44 new), locally and in CI. Push CI `47178096350` passed on attempt 1 (smoke skipped on push). Single manual dispatch `47182512235` on the unchanged `bcdbfb6` passed all three jobs on attempt 1 (Linux Vitest 2365 and Playwright 420; Windows unit 2365; Windows smoke 36/36 = 30 accepted + 6 new). No accepted test changed.
- **Review:** one independent AI review (code and adversarial security): no Critical, High or Medium; L1, L2, L3, L5 fixed; L4 accepted (unreachable with the fixture).
- **For owner decision (ACC-M09-B3):** deviations D-M9-B3-1…4 (report §1.5). Owner runbook: `docs/engineering/M09_WINDOWS_RUNBOOK.md` (`C:\gx-m09-sandbox`, port 8799, W1–W10), not executed by the implementing agent.
- **NOT authorized:** final ACC-M09; a PR, a merge or any change to `main`; M10, redesign, rewards, deployment; dependency, workflow, timeout or SQLite changes; accepted-test edits; any access to the owner's Windows installations, databases or backups.
- **Still binding:** CR-011 (independent human review not performed); L3 (abuse-control); L-M9-1…9 (**L-M9-5 OPEN**); **L-M8-17 OPEN**; L-M8-16 unresolved; **L-B2-2 OPEN**; B1-L10/B1-L11 unresolved; O-05/O-06 OPEN; M01 AC8 PENDING; OD-M9-42 unresolved; OD-M9-46 open until 12-08; DR-M9-1…6; all other inherited limitations; the 30 s Windows default.
- **Next:** ACC-M09-B3 is a separate owner decision; then owner W1–W10 and final ACC-M09.

The status paragraphs below are historical snapshots and are superseded where they conflict with this one.

**CURRENT STATUS — M09 BATCH 2 FORMALLY ACCEPTED (ACC-M09-B2); M09 BATCH 3 AUTHORIZED (AUTH-M09-B3, 2026-12-03, Beijing time); T0 COMPLETE — STOPPED AT THE T0 GATE FOR OD-M9-B3-T0. NO BATCH 3 IMPLEMENTATION. NOT ACCEPTED.**

- **Accepted (ACC-M09-B2):**
  - tested code `2c641e3` (`2c641e3ba8c19647eab733fd523387e64ce7b51f`); documentation head `a3a5dd0` (`a3a5dd0ae143ea09a08ce2342bf12d4c21502192`);
  - CI `47162782936` and `47165794043` passed on attempt 1; Vitest 2340/2340; Playwright 376/376;
  - D-M9-B2-1…4 accepted within classroom scope.
  - **L3 retained as an abuse-control limitation:** prohibited submission attempts can generate audit records beyond ordinary publication rate limits. Revisit before real operation.
  - `main` = `614c7d1` (unchanged).
- **T0 (report `docs/engineering/M09_BATCH3_REPORT.md` §0):** baseline verified; no accepted-test modification needed. Four gaps need targeted approval (OD-M9-B3-T0):
  - G1 and G2 are additive, read-only backend listing fields: the assets of each grantable recipient, and the OPS publisher list;
  - G3 (`Messages.tsx` request-target prefill) and G4 (`OPS.tsx` entry link) are client allowlist additions.
  - The T0 commit is documentation only.
- **NOT authorized:** Batch 3 implementation before OD-M9-B3-T0; final ACC-M09; M10, redesign, rewards, deployment; a PR, a merge or any change to `main`; dependency, workflow, timeout or SQLite changes; accepted-test edits; any access to the owner's Windows installations, databases or backups.
- **Still binding:** CR-011 (independent human review not performed); L3 (abuse-control); L-M9-1…9 (**L-M9-5 OPEN**); **L-M8-17 OPEN**; L-M8-16 unresolved; **L-B2-2 OPEN**; B1-L10/B1-L11 unresolved; O-05/O-06 OPEN; M01 AC8 PENDING; OD-M9-42 unresolved; OD-M9-46 open until 12-08; DR-M9-1…6; all other inherited limitations; the 30 s Windows default.
- **Next:** OD-M9-B3-T0, then Batch 3 implementation and ACC-M09-B3.

The status paragraphs below are historical snapshots and are superseded where they conflict with this one.

**CURRENT STATUS — M09 BATCH 2 IMPLEMENTED AND VERIFIED (AUTH-M09-B2, 2026-12-03, Beijing time); PRESENTED FOR ACC-M09-B2; NOT ACCEPTED. ACC-M09-B1 remains valid.**

- **Tested code:** `2c641e3` (`2c641e3ba8c19647eab733fd523387e64ce7b51f`) on `claude/focused-pasteur-d3l5iw` (T0 `f674d58`, implementation `4946aa0`); `main` = `614c7d1` (unchanged). Report: `docs/engineering/M09_BATCH2_REPORT.md` §1. The commit that adds this paragraph is documentation only.
- **Scope delivered:** the M09 server: community API, live-authorized media route, media authorization (self, protective manager withdrawal, OPS simulation behind the operator-generation guard), moderation with historical conflict of interest and approval preconditions, notification centre (social, services read state, summary).
- **Evidence:** Vitest **2340/2340** (2272 accepted + 68 new), typecheck and build passed; push CI `47162782936` passed on attempt 1 (Linux Vitest 2340 and Playwright 376/376; Windows unit 2340; smoke skipped on push). No accepted test changed.
- **Review:** one independent AI review (code and security): no Critical or High; M1–M4 and L1, L2, L4–L6 fixed with regression tests; L3 accepted under the error precedence.
- **For owner decision (ACC-M09-B2):** deviations D-M9-B2-1…4 (report §1.5).
- **NOT authorized:** Batch 3; M10, redesign, rewards, deployment; a PR, a merge or any change to `main`; dependency, workflow, timeout or SQLite changes; accepted-test edits; any access to the owner's Windows installations, databases or backups.
- **Still binding:** CR-011 (independent human review not performed); L-M9-1…9 (**L-M9-5 OPEN**); **L-M8-17 OPEN**; L-M8-16 unresolved; **L-B2-2 OPEN**; B1-L10/B1-L11 unresolved; O-05/O-06 OPEN; M01 AC8 PENDING; OD-M9-42 unresolved; OD-M9-46 open until 12-08; DR-M9-1…6; all other inherited limitations; the 30 s Windows default.
- **Next:** ACC-M09-B2 is a separate owner decision.

The status paragraphs below are historical snapshots and are superseded where they conflict with this one.

**CURRENT STATUS — M09 BATCH 1 FORMALLY ACCEPTED (ACC-M09-B1); M09 BATCH 2 AUTHORIZED (AUTH-M09-B2, 2026-12-03, Beijing time); T0 COMPLETE, IMPLEMENTATION IN PROGRESS. NOT ACCEPTED.**

- **Accepted (ACC-M09-B1):** tested code `be83aff` (`be83aff8749df285411e1dbbc60e7f48c7c618fa`); documentation head `c623ac4` (`c623ac4fa0ec87ea243f6288f009e5b058559ef2`); fixture-v9; Vitest 2272/2272, Playwright 376/376; implementation CI `47109360125`, documentation CI `47111856454`. D-M9-B1-1…3 and the review dispositions accepted; notification target-state enforcement is required in Batch 2. The 87 approved accepted-test adaptations (21 files) are preserved. Runs `47109103895` and `47107865648` were cancelled by the concurrency rule (superseded, not failed). `main` = `614c7d1` (unchanged).
- **T0 (report `docs/engineering/M09_BATCH2_REPORT.md` §0):** baseline verified (typecheck passed; Vitest 2272/2272 on `c623ac4`); Batch 2 allowlist fixed (`M09_PLAN.md` §I.1); **no accepted-test adaptation and no unresolved architectural decision is required**, so implementation proceeds without a further owner confirmation. The T0 commit is documentation only.
- **CI rule:** no commit is pushed while a preceding mandatory CI run is active.
- **NOT authorized:** Batch 3; M10, redesign, rewards, deployment; a PR, a merge or any change to `main`; dependency, workflow, timeout or SQLite changes; accepted-test edits; any access to the owner's Windows installations, databases or backups.
- **Still binding:** CR-011 (independent human review not performed); L-M9-1…9 (**L-M9-5 OPEN**); **L-M8-17 OPEN**; L-M8-16 unresolved; **L-B2-2 OPEN**; B1-L10/B1-L11 unresolved; O-05/O-06 OPEN; M01 AC8 PENDING; OD-M9-42 unresolved; OD-M9-46 open until 12-08; DR-M9-1…6; all other inherited limitations; the 30 s Windows default.
- **Next:** Batch 2 implementation, verification and review, then ACC-M09-B2 (a separate owner decision).

The status paragraphs below are historical snapshots and are superseded where they conflict with this one.

**CURRENT STATUS — M09 BATCH 1 T1–T3 IMPLEMENTED AND VERIFIED (OD-M9-37 approved; AUTH-M09-B1-T1–T3, 2026-12-03, Beijing time); PRESENTED FOR ACC-M09-B1; NOT ACCEPTED.**

- **Tested code:** `be83aff` (`be83aff8749df285411e1dbbc60e7f48c7c618fa`) on `claude/focused-pasteur-d3l5iw`. T0 rollback point `a3f863d`; `main` = `614c7d1` (unchanged). Report: `docs/engineering/M09_BATCH1_REPORT.md` §1. The commit that adds this paragraph is documentation only.
- **OD-M9-37:** the 87 accepted-test edits approved: a 41, b 32 (including the 28 chain consequences), c 2, e 2, f 6 and the new category h 4. They span **21 distinct files**; the T0 text said 22, now corrected.
- **Scope delivered:**
  - T1: the M09 pure domain, community screening (the additive `screenFreeText` only) and the synthetic SVG catalogue.
  - T2: fixture-v9 (15 STRICT guarded tables, seeds, verified v8→v9 migration, rollback, reset, M09 checksum and coherence; the unchanged v8 check runs before the v9 check).
  - T3: 76 new tests.
- **Evidence:**
  - Local typecheck and build passed; Vitest **2272/2272** (2196 accepted + 76 new).
  - Accepted-test diff verified line by line: exactly the 87 approved edits, nothing else.
  - N109: 143 + 816 corpus cases equal and both digests match.
  - CI: push run `47109360125` on `fb38984` (documentation only on top of `be83aff`; code identical) passed on attempt 1 — Linux Vitest 2272/2272 and Playwright 376/376, Windows unit 2272/2272, smoke skipped on push. Runs `47109103895` (`be83aff`) and `47107865648` were cancelled by the concurrency rule (superseded, not failed).
- **Review:** one focused AI review (code and security): no Critical or High. Both Mediums (authorization pin widening; media appended to a published revision) fixed with regression tests; Lows fixed or dispositioned.
- **For owner decision (ACC-M09-B1):** proposed deviations D-M9-B1-1…3 (report §1.7).
- **NOT authorized:** Batch 2 or 3; M10, redesign, rewards, deployment; a PR, a merge or any change to `main`; any access to the owner's Windows installations, databases or backups.
- **Still binding:** L-M9-1…9 (**L-M9-5 OPEN**); **L-M8-17 OPEN**; L-M8-16 unresolved; **L-B2-2 OPEN**; B1-L10/B1-L11 unresolved; O-05/O-06 OPEN; M01 AC8 PENDING; OD-M9-42 unresolved; OD-M9-46 open until 12-08; DR-M9-1…6; CR-011 (independent human review not performed); all other inherited limitations; the 30 s Windows default.
- **Next:** ACC-M09-B1 is a separate owner decision.

The status paragraphs below are historical snapshots and are superseded where they conflict with this one.

**CURRENT STATUS — M09 PLANNING CHECKPOINT ACCEPTED (ACC-M09-PLAN-DOC); M09 BATCH 1 AUTHORIZED (AUTH-M09-B1, 2026-12-03, Beijing time); T0 COMPLETE — STOPPED AT THE T0 GATE FOR OD-M9-37. NO T1 WORK. NOT ACCEPTED.**

- **Accepted:** ACC-M09-PLAN-DOC — planning checkpoint `5b5c7b3` (`5b5c7b3054ad026cbbf86c8cdf0c2113b7f9dd0d`), push CI `47073760534` passed on attempt 1; OD-M9-ALL, CR-011 and the review corrections. `main` = `614c7d1` (unchanged).
- **T0 (`M09_PLAN.md` §P; report `docs/engineering/M09_BATCH1_REPORT.md` §0):**
  - Preflight: npm ci, typecheck, build and audit (0) passed; Vitest 2196/2196.
  - Local fixture-v9 skeleton dry run, plus a seeded probe: **87 proposed single-line accepted-test edits in 22 files**, which bring the suite back to 2196/2196. The dry-run changes were discarded.
  - Two items are outside the pre-approved scope and need explicit approval: 28 chain-consequence lines beyond the four §I.4(b) lists, and 4 unknown-version sentinel lines (new category h).
  - Screening equality corpus pinned in `docs/engineering/M09_SCREENING_CORPUS.json` (143 recorded items + an 816-item cross-product).
  - The T0 commit that adds this paragraph is documentation only. It is the Batch 1 rollback point.
- **NOT authorized:**
  - T1 before OD-M9-37; any application, test, schema, fixture, dependency, workflow, timeout or SQLite change before it;
  - weakening assertions, removing regression coverage or broadly changing historical fixture expectations;
  - Batch 2 or 3; M10, redesign, rewards, deployment; a PR, a merge or any change to `main`;
  - any access to the owner's Windows installations, databases or backups.
- **Schedule:** an additional usage reset is available; Batch 3 is not postponed to 12-08. 12-09 stays the provisional fallback acceptance target. No gate is weakened.
- **Still binding:** L-M9-1…9 (**L-M9-5 OPEN**); **L-M8-17 OPEN**; L-M8-16 unresolved; **L-B2-2 OPEN**; B1-L10/B1-L11 unresolved; O-05/O-06 OPEN; M01 AC8 PENDING; OD-M9-42 unresolved; OD-M9-46 open until 12-08; DR-M9-1…6; CR-011 (independent human review not performed); all other inherited limitations; the 30 s Windows default.
- **Next:** OD-M9-37, then T1–T3 and ACC-M09-B1.

The status paragraphs below are historical snapshots and are superseded where they conflict with this one.

**CURRENT STATUS — M09 DESIGN FORMALLY APPROVED (OD-M9-ALL, 2026-12-03, Beijing time); DOCUMENTATION CHECKPOINT AUTH-M09-PLAN-DOC. NO M09 IMPLEMENTATION IS AUTHORIZED. M08 remains COMPLETE (MERGE-M08).**

- **Approved design:** `docs/engineering/M09_PLAN.md` (REV1 under AUTH-M09-PLAN-REV1, with the owner dispositions in §K.1 and the six final clarifications in §O).
  - Scope: community feed, posts, comments, replies, likes and follows; scoped standing mock media authorization with withdrawal and takedown; deterministic screening and human-review moderation; an in-app notification centre (social implemented; services read state; messaging counts; rewards contract only); OPS simulated authorization for accountless recipients behind a new operator-generation guard.
  - Media stays local, synthetic and fictional. There are no uploads and no external fetches. OD-M9-42 (photographic rights and model consent) is UNRESOLVED and nothing is assumed.
  - DR-M9-1…6 are deferred, not cancelled (bookmarks and saved posts go to visual integration). OD-M9-46 (M10 and rewards sequencing) is open until 12-08; no requirement is cancelled.
- **CR-011 (OD-M9-40 Option B):** for the isolated, fictional M09 classroom prototype only, independent human review is optional for classroom acceptance. It is mandatory before real public operation. All automated, AI-review, adversarial, migration, regression, CI and owner-acceptance gates stay mandatory. CR-010 remains M08-only.
- **Baseline:** `main` = `614c7d1` (`614c7d159b7413500b6be8fc5b458038d6d249d3`), unchanged. Accepted M08 tested code `7640f50`; fixture-v8; Vitest 2196, Playwright 376, Windows smoke 30.
  - M09 branch `claude/focused-pasteur-d3l5iw` (from `614c7d1`). The checkpoint commit that adds this paragraph is documentation only.
- **Targets:** 12-09 is a provisional M09 acceptance target, not a guaranteed deadline (OD-M9-38).
- **Limitations (all binding):**
  - new: L-M9-1…9 accepted within classroom scope, with **L-M9-5 OPEN** (community block-inference channels);
  - inherited: **L-M8-17 OPEN**; L-M8-16 unresolved; L-M8-15 (M08 scope); L-M8-18; L-B3-1…4; L-B4-2; **L-B2-2 OPEN**; B1-L10/B1-L11 unresolved; B1-L3/B1-L4; O-05/O-06 OPEN; M01 AC8 PENDING; all other inherited limitations; the 30 s Windows default.
- **INDEPENDENT HUMAN REVIEW NOT PERFORMED — OPTIONAL FOR THE M09 CLASSROOM PROTOTYPE UNDER CR-011 — REQUIRED BEFORE REAL PUBLIC OPERATION.**
- **NOT authorized:**
  - M09 Batch 1 or any implementation;
  - application, test, schema, fixture, dependency, workflow, timeout or SQLite changes; accepted-test edits (the exact list needs approval at the Batch 1 T0, OD-M9-37);
  - a PR, a merge or any change to `main`;
  - M10 implementation, redesign, rewards, deployment, real data or integrations;
  - any access to the owner's Windows installations, databases or backups.
- **Next:** ACC-M09-PLAN-DOC, then a separate AUTH-M09-B1 (T0 procedure in `M09_PLAN.md` §P).

The status paragraphs below are historical snapshots and are superseded where they conflict with this one.

**CURRENT STATUS — M08 COMPLETE — FORMALLY ACCEPTED, MERGED INTO MAIN AND POST-MERGE VERIFIED (MERGE-M08, 2026-12-03, Beijing time).**

- **Accepted:** ACC-M08-B1, ACC-M08-B2, ACC-M08-B3 and final ACC-M08; WIN-M08-EVID (owner-executed and owner-reported W1–W10, all PASS). Accepted tested code `7640f50` (`7640f50b3ba5e3619334e050b5f713bc4cbc1e62`); fixture-v8.
- **Merged:** PR #11 (`claude/determined-bohr-b2931m` → `main`; 30 feature commits, 95 files, +11,945 / −124), merged 2026-12-03 07:12:04 UTC with a normal merge commit under AUTH-M08-MERGE (head-SHA guarded).
  - Merge commit `91b2210` (`91b221093c7d3ac57f15efda58f084cf9663ec97`): first parent `a4a6f87` (previous `main`), second parent `21e75b5` (accepted feature head); full feature history preserved; feature branch kept at `21e75b5`.
  - Merged tree `27cab7f09b9e72651edf4fd79795ea7b18811541` = the accepted feature head. Every non-documentation file is identical to `7640f50`; no dependency, lockfile or workflow change.
  - The MERGE-M08 commit that adds this paragraph is documentation only.
- **CI (all attempt 1):** PR CI `47053718794` (all three jobs), `main` push CI `47055995813` (Linux and Windows unit; smoke skipped on push) and `main` manual dispatch `47058223099` (all three jobs) passed, both post-merge runs on `91b2210`. Vitest 2196/2196; Playwright 376/376; Windows smoke 30/30; audit 0.
- **Isolated post-merge verification (executed by Claude in temporary directories on disposable databases; distinct from the owner's W1–W10):** fixture-v7 → fixture-v8 migration, backup with logically identical content, booking and profile preservation, messaging after upgrade, reset and demo-clock restoration, loopback-only operation and no observed outbound effects: all PASS. No owner Windows installation, database, sandbox or backup was accessed.
- **Limitations (all binding):** L-M8-15 remediated within the demonstrated M08 server-side scope; L-M8-16 unresolved; **L-M8-17 OPEN** (temporary classroom-only); L-M8-18; L-B3-1…4 (classroom scope); L-B4-2; **L-B2-2 OPEN**; B1-L10/B1-L11 unresolved; B1-L3/B1-L4; O-05/O-06 OPEN; M01 AC8 PENDING; all other inherited limitations; the 30 s Windows default.
- **INDEPENDENT HUMAN REVIEW NOT PERFORMED — OPTIONAL FOR THE M08 CLASSROOM PROTOTYPE UNDER CR-010 — REQUIRED BEFORE REAL PUBLIC LAUNCH.** Not production readiness, security certification, public-launch or multi-device deployment authorization.
- **NOT authorized:** M09 planning or implementation (separate AUTH-M09-PLAN); the comprehensive redesign, rewards, deployment; real data or external notifications; any access to the owner's Windows installations, databases, sandboxes or backups.
- **Next:** a separate AUTH-M09-PLAN.

The status paragraphs below are historical snapshots and are superseded where they conflict with this one.

**CURRENT STATUS — M08 FORMALLY ACCEPTED IN ITS ENTIRETY (ACC-M08, 2026-12-02, Beijing time); OWNER WINDOWS W1–W10 ALL PASS (WIN-M08-EVID, owner-reported). NOT MERGED — AWAITING A SEPARATE AUTH-M08-MERGE.**

- **Accepted:** M08 as a whole, for the isolated, fictional classroom prototype: ACC-M08-B1, ACC-M08-B2, ACC-M08-B3 and final ACC-M08.
  - Tested code `7640f50` (`7640f50b3ba5e3619334e050b5f713bc4cbc1e62`); documentation close-out `845033d` (`845033d9274cdaf90d8ed81305f5ab41b9f901ac`); ACC-M08-B3 checkpoint `02be8f0` (`02be8f0020e62499d6db632a01ec97fb129770b1`, push CI `46953639439` passed on attempt 1); fixture-v8; branch `claude/determined-bohr-b2931m`; `main` = `a4a6f87` (unchanged). The commit that adds this paragraph is documentation only.
  - Automated evidence: Vitest 2196/2196, Playwright 376/376, Windows smoke 30/30; typecheck, build, audit passed; push CI `46940217005`, manual dispatch `46943600134` and documentation CI `46948915376` passed on attempt 1.
- **WIN-M08-EVID:** W1–W10 all PASS, **executed and reported by the owner** in `C:\gx-m08-sandbox` (port 8798), W1 from `a4a6f87` (fixture-v7) to `7640f50` (fixture-v8). Not executed, observed or independently verified by the implementing agent; no screenshots or logs claimed. Previous installations, databases and backups untouched (owner statement). Record: `docs/engineering/M08_WINDOWS_RUNBOOK.md` §5, `docs/engineering/M08_IMPLEMENTATION_REPORT.md` §5–§6.
- **Limitations (all binding):** L-M8-15 remediated within the demonstrated M08 server-side scope; L-M8-16 unresolved; **L-M8-17 OPEN** (temporary classroom-only); L-M8-18; L-B3-1…4 (classroom scope); **L-B2-2 OPEN**; B1-L10/B1-L11 unresolved; B1-L3/B1-L4; O-05/O-06 OPEN; M01 AC8 PENDING; all other inherited limitations; the 30 s Windows default.
- **INDEPENDENT HUMAN REVIEW NOT PERFORMED — OPTIONAL FOR THE M08 CLASSROOM PROTOTYPE UNDER CR-010 — REQUIRED BEFORE REAL PUBLIC LAUNCH.** Not production readiness, security certification, public-launch or multi-device deployment authorization.
- **NOT authorized:** a PR, a merge or any change to `main` (separate AUTH-M08-MERGE); M09 planning or implementation; the comprehensive redesign, rewards, deployment; application, test, schema, fixture, dependency or workflow changes; real data or integrations; any access to the owner's Windows installations, databases or backups.
- **Next:** a separate AUTH-M08-MERGE.

The status paragraphs below are historical snapshots and are superseded where they conflict with this one.

**CURRENT STATUS — M08 BATCH 3 FORMALLY ACCEPTED (ACC-M08-B3, 2026-12-02, Beijing time). ALL THREE M08 ENGINEERING BATCHES ACCEPTED (ACC-M08-B1, ACC-M08-B2, ACC-M08-B3). FINAL ACC-M08 PENDING THE OWNER'S WINDOWS W1–W10.**

- **Accepted:** ACC-M08-B3 — tested code `7640f50` (`7640f50b3ba5e3619334e050b5f713bc4cbc1e62`), documentation head `845033d` (`845033d9274cdaf90d8ed81305f5ab41b9f901ac`) on `claude/determined-bohr-b2931m`; fixture-v8; `main` = `a4a6f87` (unchanged). The commit that adds this paragraph is documentation only.
  - Evidence: Vitest 2196/2196, Playwright 376/376, Windows smoke 30/30; typecheck, build, audit passed. Push CI `46940217005`, manual dispatch `46943600134` and documentation CI `46948915376` passed on attempt 1.
  - Scope: T1–T4; Proposal S; mandatory Option B generation binding; Proposal C; the approved test adaptations; the minimal bilingual messaging UI; the review corrections; AUTH-M08-B3-FIX-1 (route-entry identity synchronization, single-flight session retry, identity-bound badge validation, out-of-order badge protection, 5 unit tests, 16 browser executions) and the bounded `route.fetch({ maxRetries: 3 })` test-proxy network retry (not permission to retry assertions, weaken accepted tests or change application networking behaviour; the historical failed local runs and the connection-reset diagnosis stay in the record).
  - Decisions: D-B3-1 and D-B3-2 as amended (`M08_BATCH3_REPORT.md` §9.5) and D-B3-3 accepted. D-B3-2 precisely: before the viewer is established, the badge relies on the matching authoritative session-generation token; once the viewer is known, it additionally requires the exact viewer match; the badge never adopts the viewer itself. L-B3-1…4 accepted within classroom scope. L-M8-15 remediated within the demonstrated M08 server-side scope (this does not establish generation binding for M01–M07 mutations or instantaneous cross-tab display clearing).
- **Owner Windows W1–W10:** PENDING. The owner runs `docs/engineering/M08_WINDOWS_RUNBOOK.md` against `7640f50` in the new isolated `C:\gx-m08-sandbox`, port 8798.
- **NOT authorized:** final ACC-M08; a PR, a merge or any change to `main`; M09; the comprehensive redesign, rewards, deployment; application, test, schema, fixture, dependency, workflow or runbook-procedure changes; real data or integrations; any access to the owner's Windows installations, databases or backups.
- **Still binding:** CR-010 (no independent human review performed); L-M8-16 unresolved; **L-M8-17 OPEN**; L-M8-18; L-B4-2; **L-B2-2 OPEN**; B1-L10/B1-L11 unresolved; B1-L3/B1-L4; O-05/O-06 OPEN; M01 AC8 PENDING; all inherited limitations; the 30 s Windows default.
- **Next:** the owner's W1–W10 results, then a separate final ACC-M08 decision.

The status paragraphs below are historical snapshots and are superseded where they conflict with this one.

**CURRENT STATUS — M08 BATCH 3 CORRECTED UNDER AUTH-M08-B3-FIX-1 (2026-12-02, Beijing time); PRESENTED FOR ACC-M08-B3; NOT ACCEPTED. ACC-M08-B1 and ACC-M08-B2 remain valid. M08 AS A WHOLE NOT ACCEPTED.**

- **Tested code:** `7640f50` (`7640f50b3ba5e3619334e050b5f713bc4cbc1e62`) on `claude/determined-bohr-b2931m`; earlier Batch 3 tested code `81ed219` stays in the record; `main` = `a4a6f87` (unchanged). Record: `docs/engineering/M08_BATCH3_REPORT.md` §9; runbook `docs/engineering/M08_WINDOWS_RUNBOOK.md` updated to `7640f50`. The commit that adds this paragraph is documentation only.
- **FIX-1:** both client findings were confirmed by reproduction on `81ed219` (16 new browser executions fail there, pass after) and corrected in `src/client/{App.tsx,identity.ts,messaging.ts}` only:
  - entering messaging after a cross-tab identity change re-establishes the session first (A → B, A → B → A, logout);
  - the unread badge applies a count only for the established generation and viewer, stays side-effect free and ignores out-of-order answers.
  - Non-messaging screens still perform no proactive session refresh; the accepted cross-tab reset behaviour is unchanged.
- **Evidence:** Vitest 2196/2196, Playwright 376/376, Windows smoke 30/30; push CI `46940217005` and the single manual dispatch `46943600134` passed on attempt 1. Targeted fresh review: no Critical or High; the Medium and every Low fixed.
- **For owner decision (ACC-M08-B3):** D-B3-1…3 (D-B3-1/2 amended), L-B3-1…4 (L-B3-4 new, Low, fail-closed), L-M8-15 remediated within the demonstrated M08 server-side scope (report §9.5).
- **NOT authorized:** final ACC-M08; a PR, a merge or any change to `main`; M09; the redesign, rewards, deployment; schema, migration, fixture, dependency, workflow, timeout or SQLite changes; real data or integrations; any access to the owner's Windows installations, databases or backups.
- **Still binding:** CR-010; L-M8-16 unresolved; **L-M8-17 OPEN**; L-M8-18; L-B4-2; **L-B2-2 OPEN**; B1-L10/B1-L11 unresolved; B1-L3/B1-L4; O-05/O-06 OPEN; M01 AC8 PENDING; all inherited limitations; the 30 s Windows default. Owner Windows W1–W10 mandatory before final ACC-M08.
- **Next:** ACC-M08-B3 is a separate owner decision. It is not recorded here.

The status paragraphs below are historical snapshots and are superseded where they conflict with this one.

**CURRENT STATUS — M08 BATCH 3 IMPLEMENTED AND VERIFIED (AUTH-M08-B3, AUTH-M08-B3-T0-DECISIONS); PRESENTED FOR ACC-M08-B3 (2026-12-02, Beijing time); NOT ACCEPTED. ACC-M08-B1 and ACC-M08-B2 remain valid. M08 AS A WHOLE NOT ACCEPTED.**

- **Tested code:** `81ed219` (`81ed21972081a9b77e3905f24b18a4a77d27838a`) on `claude/determined-bohr-b2931m` (T0 `2208bb1`); `main` = `a4a6f87` (unchanged). Reports: `docs/engineering/M08_BATCH3_REPORT.md`, `docs/engineering/M08_IMPLEMENTATION_REPORT.md`; owner runbook `docs/engineering/M08_WINDOWS_RUNBOOK.md`. The commit that adds this paragraph is documentation only.
- **AUTH-M08-B3-T0-DECISIONS (owner):** Proposal S, Option B with the strengthened contract, Proposal C, the `m08-stale-session.test.ts:166–178` adaptation, the header-only support and harness updates and the updated allowlist approved.
- **Scope delivered:**
  - server session generation (opaque per-session token, never the cookie); `X-Expected-Generation` mandatory on every `/api/messages/*` and `/api/mod/message-reports/*` mutation (missing or malformed → 400 before any lookup; stale → 409 `viewer_changed`; deleted session → 401 without a stamped token) — **L-M8-15 remediated within the tested scope**;
  - client identity generation, ordered session reads, generation-bound sends and retries, stale-response discard, generic-only BroadcastChannel signal after server success (never re-broadcast);
  - the minimal bilingual UI (消息, conversations, booking chat, 消息举报审核; entry links in 预约, 我的, 审核); two M08 Windows smoke scenarios.
- **Evidence:** local and CI Vitest 2191/2191 (2166 accepted + 25 new), Playwright 360/360 (312 accepted + 48 new), Windows smoke 30/30 (26 accepted + 4 new); push CI `46919389646` and the single manual dispatch `46922070615` passed on attempt 1. Fresh AI code review and adversarial security review: no Critical or High; every Medium fixed. A regression of the accepted `demo.spec.ts:129` cross-tab reset smoke test found by the full run was corrected in code (`81ed219`), not in the test.
- **For owner decision (ACC-M08-B3):** the Batch 3 deliverables and dispositions in `M08_BATCH3_REPORT.md` §5–§8.
- **NOT authorized:** final ACC-M08; a PR, a merge or any change to `main`; M09; the comprehensive redesign, rewards, deployment; schema, migration, fixture, dependency, workflow, timeout or SQLite busy-timeout changes; real data or integrations; any access to the owner's Windows installations, databases or backups.
- **Still binding:** CR-010; L-M8-1…18 as dispositioned (L-M8-16 unresolved; L-M8-17 OPEN); L-B4-2; **L-B2-2 OPEN**; B1-L10/B1-L11 unresolved; B1-L3/B1-L4; O-05/O-06 OPEN; M01 AC8 PENDING; all inherited limitations; the 30 s Windows default. Owner Windows W1–W10 are mandatory before final ACC-M08.
- **Next:** ACC-M08-B3 is a separate owner decision. It is not recorded here.

The status paragraphs below are historical snapshots and are superseded where they conflict with this one.

**CURRENT STATUS — M08 BATCH 2 FORMALLY ACCEPTED (ACC-M08-B2); M08 BATCH 3 AUTHORIZED FOR T0 (AUTH-M08-B3, 2026-12-02, Beijing time) — T0 STOP GATE OPEN. M08 AS A WHOLE NOT ACCEPTED.**

- **Accepted:** ACC-M08-B2 — tested code `d06433e` (`d06433e415eddc4492ea131d9632a556755ce5bc`), documentation head `ec3e78f` (`ec3e78f37d8226b3bc19bbb3e0ef882811bcf150`) on `claude/determined-bohr-b2931m`; `main` = `a4a6f87` (unchanged). Vitest 2166, Playwright 312; push CI `46859202307` and documentation CI `46861741877` passed on attempt 1; no Batch 2 dispatch. D-B2-1…7 accepted; **L-M8-17 temporarily accepted (classroom only; Medium, OPEN, unresolved; no blocking-policy change authorized)**; L-M8-18 accepted (classroom scale). ACC-M08-B1 remains valid.
- **Authorized (T0 only):** Batch 3 investigation, governance and the technical proposals in `docs/engineering/M08_BATCH3_REPORT.md` §0: the server session-generation design (L-M8-15), the accepted identity-handler changes (OD-M8-30, IC-M8-4), the allowlist, checkpoints and test matrix. The T0 commit that adds this paragraph is documentation only.
- **Awaiting owner decision (T0 stop gate):** Proposal S; Option B (header-based request-generation binding); Proposal C handler changes; the `m08-stale-session.test.ts:166–178` adaptation; the updated allowlist.
- **NOT authorized:**
  - any application change before the T0 stop gate is resolved; session-infrastructure or accepted identity-handler changes;
  - schema, migration, fixture, dependency, workflow, timeout or SQLite busy-timeout changes; accepted-test edits;
  - M09; the comprehensive visual redesign, rewards, mascot or branding work, deployment; a PR, a merge or any change to `main`;
  - real data or integrations; any access to the owner's Windows installations, databases or backups.
- **Still binding:** CR-010; L-M8-1…18 as dispositioned (L-M8-15 temporarily accepted pending Batch 3 remediation; L-M8-16 unresolved; L-M8-17 OPEN); L-B4-2; **L-B2-2 OPEN**; B1-L10/B1-L11 unresolved; B1-L3/B1-L4; O-05/O-06 OPEN; M01 AC8 PENDING; all inherited limitations; the 30 s Windows default. Owner Windows verification is mandatory before final ACC-M08.
- **Next:** the owner's T0 decisions, then T1–T4 under AUTH-M08-B3.

The status paragraphs below are historical snapshots and are superseded where they conflict with this one.

**CURRENT STATUS — M08 BATCH 2 IMPLEMENTED AND VERIFIED; PRESENTED FOR ACC-M08-B2 (2026-12-02, Beijing time); NOT ACCEPTED. ACC-M08-B1 remains valid. M08 AS A WHOLE NOT ACCEPTED.**

- **Tested code:** `d06433e` (`d06433e415eddc4492ea131d9632a556755ce5bc`) on `claude/determined-bohr-b2931m` (T0 `379d9d7`); `main` = `a4a6f87` (unchanged). Report: `docs/engineering/M08_BATCH2_REPORT.md`; security notes: `docs/engineering/M08_SECURITY_NOTES.md`. The commit that adds this paragraph is documentation only.
- **Scope delivered:** booking-thread readers (companion; recipient self-account; requester only while REL_ACTOR; ∩ `bookingViewFor`) and senders (active, sendable phase from the accepted enums, no block with another reader); GET never creates, creation needs send eligibility; role labels only; the unified inbox; multi-party blocks; message reports; `/api/mod/message-reports` list, detail and close with the historical-involvement conflict of interest; the FIX-1 live identity on every new write.
- **AUTH-M08-B2-ADAPT-1:** the approved adaptation of the accepted `m08-social-privacy.test.ts:48–61` (Batch 1-only expectation) applied in `5166fa1`; exact diff in report §6.
- **Evidence:** local and CI Vitest 2166/2166 (2095 accepted + 71 new), Playwright 312/312; push CI `46859202307` passed on attempt 1; no manual dispatch for Batch 2 (§I.3). Fresh AI code review and adversarial security review: no Critical or High; the code-review Medium (conflict-of-interest test gap) fixed and mutation-checked.
- **For owner decision (ACC-M08-B2):** deviations D-B2-1…7; **L-M8-17** (Medium: identity correlation through block probing; temporary classroom-only acceptance proposed; not resolved); **L-M8-18** (per-request query cost; classroom scale only).
- **NOT authorized:** Batch 3, messaging UI; session-infrastructure, schema, migration or fixture changes; accepted M06/M07 application changes; blocking-policy changes; other accepted-test edits; dependencies, CI, timeout or SQLite busy-timeout changes; M09; the visual redesign, rewards, deployment; a PR, a merge or any change to `main`; real data or integrations; any access to the owner's Windows installations, databases or backups.
- **Still binding:** CR-010; L-M8-1…16 as dispositioned (L-M8-15 temporarily accepted, session-generation proposal due at Batch 3 T0; L-M8-16 unresolved); L-B4-2; **L-B2-2 OPEN**; B1-L10/B1-L11 unresolved; B1-L3/B1-L4; O-05/O-06 OPEN; M01 AC8 PENDING; all inherited limitations; the 30 s Windows default.
- **Next:** ACC-M08-B2 is a separate owner decision. It is not recorded here.

The status paragraphs below are historical snapshots and are superseded where they conflict with this one.

**CURRENT STATUS — M08 BATCH 1 FORMALLY ACCEPTED (ACC-M08-B1); M08 BATCH 2 AUTHORIZED (AUTH-M08-B2, 2026-12-02, Beijing time); NOT ACCEPTED. M08 AS A WHOLE NOT ACCEPTED.**

- **Accepted:** ACC-M08-B1 — tested code `6b5037e` (`6b5037ee8cb89e375b5d5d0a58abe89df7d658b6`), documentation head `b41c113` (`b41c11320764beafd25ad201fd6ba8fc892fc282`) on `claude/determined-bohr-b2931m`; `main` = `a4a6f87` (unchanged). Vitest 2095, Playwright 312, Windows smoke 26; push CI `46821805152`; dispatch `46823382733` (attempt 1 failed, attempt 2 rerun passed; the failure stays recorded); documentation CI `46830371485`. Record: `docs/master/09_DECISION_LOG.md` (ACC-M08-B1).
  - L-M8-11…14 accepted (L-M8-14 with mandatory Batch 3 fail-closed handling); **L-M8-15 temporarily accepted, classroom only — a server-side session-generation proposal is mandatory at Batch 3 T0**; **L-M8-16 unresolved**; the five Batch 1 deviations accepted.
- **Authorized:** M08 Batch 2 (T0–T3) — booking-thread reader/sender sets, creation, send and read; the unified inbox; multi-party blocks; reports and `/api/mod/message-reports` with the historical-involvement conflict of interest; FIX-1 protection on every new mutation route; the single L-M8-16 diagnostic assertion message. Report: `docs/engineering/M08_BATCH2_REPORT.md` (allowlist §0.2). The T0 commit that adds this paragraph is governance plus that one test line.
- **NOT authorized:**
  - Batch 3, messaging UI; session-infrastructure changes; schema, migration or fixture changes; changes to accepted M06/M07 application files; other accepted-test edits;
  - new dependencies, CI, timeout or SQLite busy-timeout changes; a manual dispatch without reported evidence;
  - M09; the visual redesign, rewards, deployment; a PR, a merge or any change to `main`;
  - real messages, data, payments or integrations; any access to the owner's Windows installations, databases or backups.
- **Still binding:** CR-010; L-M8-1…16 as dispositioned; L-B4-2; **L-B2-2 OPEN**; B1-L10/B1-L11 unresolved; B1-L3/B1-L4; O-05/O-06 OPEN; M01 AC8 PENDING; all inherited limitations; the 30 s Windows default.
- **Next:** ACC-M08-B2 is a separate owner decision.

The status paragraphs below are historical snapshots and are superseded where they conflict with this one.

**CURRENT STATUS — M08 BATCH 1 STALE-SESSION DEFECT REMEDIATED (AUTH-M08-B1-FIX-1, AUTH-M08-B1-FIX-1-CI, 2026-12-02, Beijing time); PRESENTED FOR ACC-M08-B1; NOT ACCEPTED. ACC-M08-PLAN-DOC remains valid.**

- **Corrected tested code:** `6b5037e` (`6b5037ee8cb89e375b5d5d0a58abe89df7d658b6`) on `claude/determined-bohr-b2931m`; earlier tested code `f7897de` stays in the record; `main` = `a4a6f87` (unchanged). Record: `docs/engineering/M08_BATCH1_REPORT.md` §11. The commit that adds this paragraph is documentation only.
- **FIX-1:** a confirmed High (classroom scope) stale-session defect in the messaging mutation routes — a persona switch, logout, reset or restriction change while the request body was being read could commit a stale write.
  - Deterministic reproduction (gated request stream with a declared `content-length`; the first harness without it never opened the window and was corrected): 7 of 9 new tests failed before the fix, 9/9 after.
  - Correction in `src/server/routes/messages.ts` and `src/store/messaging.ts` only: fresh session, account, handle and reset-epoch resolution after the body read; deleted session → 401; account or epoch change → 409 `viewer_changed`; restriction read inside the creation transaction.
  - Targeted fresh code and security review: no Critical, High or Medium.
- **Evidence:** local Vitest 2095/2095 and Playwright 312/312; push CI `46821805152` passed. Single manual dispatch `46823382733`: attempt 1 failed (Windows unit 2094/2095, `m08-concurrency.test.ts:121`; cause **unconfirmed**, contention a hypothesis only); attempt 2, the one authorized rerun of the failed job, passed 2095/2095; Linux and Windows smoke 26/26 passed in attempt 1.
- **For owner decision (ACC-M08-B1):** proposed L-M8-11…14, the five implementation deviations, and the new L-M8-15 (A → B → A stale operation; session-generation design due at Batch 3 T0, separately authorized) and L-M8-16 (unconfirmed Windows concurrency failure).
- **NOT authorized:**
  - Batch 2 or 3; session-infrastructure changes; the proposed diagnostic test change; further CI retries;
  - booking-chat, report or moderator runtime; messaging UI; M09; the visual redesign, rewards, deployment;
  - a PR, a merge or any change to `main`; new dependencies, CI, timeout or SQLite busy-timeout changes;
  - real messages or integrations; any access to the owner's Windows installations, databases or backups.
- **Still binding:** CR-010; L-B4-2; **L-B2-2 OPEN**; B1-L10/B1-L11 unresolved; B1-L3/B1-L4; O-05/O-06 OPEN; M01 AC8 PENDING; L-M8-1…10; all inherited limitations; the 30 s Windows default.
- **Next:** ACC-M08-B1 is a separate owner decision. It is not recorded here.

The status paragraphs below are historical snapshots and are superseded where they conflict with this one.

**CURRENT STATUS — M08 BATCH 1 IMPLEMENTED AND VERIFIED; PRESENTED FOR ACC-M08-B1 (2026-12-02, Beijing time); NOT ACCEPTED. ACC-M08-PLAN-DOC remains valid.**

- **Tested code:** `f7897de` (`f7897debbd5c0ae088528e0c5f0b6da2d3c75850`) on `claude/determined-bohr-b2931m` (T0 `8ecc29d`); `main` = `a4a6f87` (unchanged). Report: `docs/engineering/M08_BATCH1_REPORT.md`. The commit that adds this paragraph is documentation only.
- **Scope delivered:** M08 Batch 1 (T0–T3):
  - pure messaging domain;
  - fixture-v8 (six STRICT tables with NULL-safe structural guards, a deferred request-message key and a closed-world v8 check including views);
  - verified v7→v8 migration with backup and rollback; reset;
  - the social messaging store and `/api/messages/*` API: requests (R2-S), accept, decline and reconsider, accepted conversations, unread counts and social read receipts, directional blocks, exact replay, rate limits, and a caller-only `viewer` on every response.
  - Booking-thread, report and moderator runtime remain unavailable (structural tables only; booking threads answer 404).
- **Evidence:**
  - Local and CI Vitest 2086/2086 (1941 accepted + 145 new), Playwright 312/312.
  - Push CI `46814060242` and the single manual dispatch `46815593742` (Windows smoke 26/26) passed on attempt 1.
  - Fresh AI code review and adversarial security review (about 330 probes): no Critical or High open; every Medium and Low finding fixed with regression tests, or recorded.
- **Accepted-test adaptations:** only §I.4(a)–(e), AUTH-M08-B1-T0-ADAPT and AUTH-M08-B1-ADAPT-2 (22 migration-chain lines).
- **For owner decision:** ACC-M08-B1, including the proposed L-M8-11…14 and the five implementation deviations (report §9–§10).
- **NOT authorized:**
  - Batch 2 or 3; booking-chat, report or moderator runtime; messaging UI; BroadcastChannel handler changes;
  - M09; the visual redesign, rewards, deployment;
  - a PR, a merge or any change to `main`;
  - new dependencies, CI, timeout or SQLite busy-timeout changes;
  - real messages or integrations;
  - any access to the owner's Windows installations, databases or backups.
- **Still binding:** CR-010; L-B4-2; **L-B2-2 OPEN**; B1-L10/B1-L11 unresolved; B1-L3/B1-L4; O-05/O-06 OPEN; M01 AC8 PENDING; L-M8-1…10; all inherited limitations; the 30 s Windows default.
- **Next:** ACC-M08-B1 is a separate owner decision. It is not recorded here.

The status paragraphs below are historical snapshots and are superseded where they conflict with this one.

**CURRENT STATUS — M08 BATCH 1 AUTHORIZED (AUTH-M08-B1, 2026-12-02, Beijing time); NOT ACCEPTED. M08 PLANNING CHECKPOINT ACCEPTED (ACC-M08-PLAN-DOC).**

- **Accepted:** ACC-M08-PLAN-DOC — planning checkpoint `b5c1f99` (`b5c1f99c65840520ff31e064ef115fde93356bd9`) on `claude/determined-bohr-b2931m`; push CI `46703368565` passed (Linux and Windows unit; smoke skipped on push). OD-M8-ALL, CR-010 and IC-M8-1…8 are binding. `main` = `a4a6f87` (unchanged).
- **Authorized:** M08 Batch 1 (T0–T3) only — T0 governance and preparation; T1 pure messaging domain; T2 fixture-v8, verified v7→v8 migration, integrity and reset; T3 social messaging store and HTTP API. File allowlist exactly `docs/engineering/M08_PLAN.md` §I.1 Batch 1.
  - Accepted-test adaptations: only `M08_PLAN.md` §I.4(a)–(d), and §I.4(e) where the database under test is genuinely fixture-v8. The §I.4(f) test-support helper edits need separate approval at T0. Any other adaptation is reported, not edited.
  - Booking-thread and report tables exist structurally only; no Batch 1 runtime activates them.
- **NOT authorized:**
  - Batch 2 or 3; booking-chat runtime; reports and moderator runtime; messaging UI; BroadcastChannel handler changes;
  - M09 planning or implementation; the visual redesign, rewards, deployment;
  - new dependencies, CI, timeout or SQLite busy-timeout changes;
  - a PR, a merge or any change to `main`;
  - real messages, payments or external integrations;
  - any access to the owner's Windows installations, databases or backups.
- **Still binding:** CR-010 (independent human review optional for the M08 classroom prototype only; mandatory before real public launch); L-B4-2; **L-B2-2 OPEN**; B1-L10/B1-L11 unresolved; B1-L3/B1-L4; O-05/O-06 OPEN; M01 AC8 PENDING; all inherited limitations; the 30 s Windows default.
- **Next:** the T0 stop gate (approval of the two test-support helper edits), then T1–T3 and a separate ACC-M08-B1.

The status paragraphs below are historical snapshots and are superseded where they conflict with this one.

**CURRENT STATUS — M08 DESIGN FORMALLY APPROVED (OD-M8-ALL, 2026-12-02, Beijing time); DOCUMENTATION CHECKPOINT AUTH-M08-PLAN-DOC. NO M08 IMPLEMENTATION IS AUTHORIZED. M07 remains COMPLETE (MERGE-M07).**

- **Approved design:** `docs/engineering/M08_PLAN.md` — the consolidated planning Revision 1 and Revision 2, owner decisions OD-M8-1…34 and binding engineering clarifications IC-M8-1…8.
  - Two thread kinds (social, booking) in shared messaging infrastructure with one unified inbox.
  - Social identity and protected booking identity stay separate.
  - Free text never acts as price acceptance, consent, payment authorization or any structured action.
  - No automated message surveillance; no external communication of any kind.
- **CR-010 (OD-M8-27 Option B):** for the isolated, fictional M08 classroom prototype only, independent human security and privacy review is recommended but not mandatory for ACC-M08-B1/B2/B3 and final ACC-M08.
  - All automated, CI, AI-review, adversarial, SQL-integrity, migration, concurrency, owner-Windows and explicit-acceptance gates stay mandatory.
  - A qualified independent human review of the actual release candidate is mandatory before any genuine public operation, real users, real payments or genuine sensitive data.
  - CR-010 does not extend to M09+ or to multi-device deployment; CR-008 and CR-009 keep their original scopes.
- **Baseline:** `main` = `a4a6f87` (`a4a6f87027f4aeb3ccc36db3c36c9060eb09b097`), unchanged. Accepted tested code `8c867ac`; fixture-v7; Vitest 1941, Playwright 312, Windows smoke 26; the 30 s Windows CI default.
  - Session branch `claude/determined-bohr-b2931m`. The checkpoint commit that adds this paragraph is documentation only.
- **Planned batches** (each needs its own AUTH and ACC):
  - B1: data foundations, fixture-v8, migration, social messaging and permissions;
  - B2: booking communication, live authorization, reports and moderation;
  - B3: minimal bilingual UI, client identity safeguards and integration.
  - The accelerated schedule in `M08_PLAN.md` §L is a target, not a guarantee. No M08 feature deferral is approved.
- **Limitations (all binding):** L-B4-2 (classroom only); **L-B2-2 OPEN**; B1-L10/B1-L11 unresolved; B1-L3/B1-L4 (remediation before real operation); O-05/O-06 OPEN; M01 AC8 PENDING; A1; all other inherited limitations and deviations.
- **INDEPENDENT HUMAN REVIEW NOT PERFORMED — OPTIONAL FOR THE M08 CLASSROOM PROTOTYPE UNDER CR-010 — REQUIRED BEFORE REAL PUBLIC LAUNCH.**
- **NOT authorized:**
  - M08 Batch 1 or any implementation;
  - schema, migration, fixture, test, dependency or workflow changes; accepted-test edits;
  - a PR, a merge or any change to `main`;
  - M09 planning (needs a separate AUTH-M09-PLAN) or implementation; the visual redesign, rewards, deployment;
  - any access to the owner's Windows installations, databases or backups.
- **Next:** ACC-M08-PLAN-DOC, then a separate AUTH-M08-B1.

The status paragraphs below are historical snapshots and are superseded where they conflict with this one.

**CURRENT STATUS — M07 COMPLETE — FORMALLY ACCEPTED, MERGED INTO MAIN AND POST-MERGE VERIFIED (MERGE-M07, 2026-12-01, Beijing time).**

- **Accepted:** ACC-M07-B1, ACC-M07-B2, ACC-M07-B3, ACC-M07-B4 and final ACC-M07; WIN-M07-EVID (owner-reported W1–W10, all PASS). Accepted tested code `8c867ac` (`8c867acfb7a8452d0885908a796d7a13f83b74da`).
- **Merged:** PR #10 (`claude/upbeat-allen-6d3vq4` → `main`; 39 feature commits, 102 files, +15,719 / −145), merged 2026-12-01 15:39:49 UTC with a normal merge commit.
  - Merge commit `e5e8656` (`e5e865675e55b098a740626f21fe39ff67e7d5b9`): first parent `0d49d62` (previous `main`), second parent `19bfeaf` (accepted feature head); full feature history preserved.
  - Merged tree `7eefe37e2270c10d250fa9365e1ddf5cff52de24` = the accepted feature head = PR test merge `85cc00f`. Every non-documentation file is identical to `8c867ac`.
  - Feature branch kept at `19bfeaf`. The MERGE-M07 commit that adds this paragraph is documentation only.
- **CI:** PR CI `46655595409` (all three jobs), `main` push CI `46681794361` (Linux and Windows unit; smoke skipped on push) and `main` manual dispatch `46684370297` (all three jobs) passed on attempt 1, on `e5e8656` for both post-merge runs. Vitest 1941/1941; Playwright 312/312; Windows smoke 26/26.
- **Isolated post-merge verification (executed by Claude on disposable databases; distinct from the owner's W1–W10):** fresh fixture-v7 initialization, fixture-v6 → fixture-v7 migration, SQLite backup with logically identical content, booking and profile preservation, reset and demo-clock restoration, loopback-only operation and no observed outbound effects: all PASS. No owner Windows installation, database or backup was accessed; no further owner W1–W10 is required.
- **Limitations (all binding):** L-B4-2 (classroom environment only; reconsider before multi-device or remote deployment); L-B4-6/L-B4-7 (accepted visual limitations); L-B4-8 (owner W10 satisfied); **L-B2-2 OPEN**; B1-L10/B1-L11 unresolved; B1-L3/B1-L4 (remediation required before real operation); O-05/O-06 OPEN; M01 AC8 PENDING; all other inherited limitations and accepted deviations.
- **INDEPENDENT HUMAN REVIEW NOT PERFORMED — OPTIONAL FOR M07 CLASSROOM PROTOTYPE UNDER CR-009 — REQUIRED BEFORE REAL PUBLIC LAUNCH.** This is not production certification or approval for real-world operation.
- **Next milestone:** M08. **NOT authorized:** M08 planning or implementation, branch creation, design integration, loyalty work, deployment, real-world integrations, and any access to the owner's Windows installations or databases.

The status paragraphs below are historical snapshots and are superseded where they conflict with this one.

**CURRENT STATUS — M07 MILESTONE FORMALLY ACCEPTED (ACC-M07, 2026-12-01, Beijing time). ACC-M07-B1, ACC-M07-B2, ACC-M07-B3 and ACC-M07-B4 remain valid.**

- **Accepted:** M07 as a whole, within the isolated, fictional classroom prototype scope.
  - Branch `claude/upbeat-allen-6d3vq4`. Tested code `8c867ac` (`8c867acfb7a8452d0885908a796d7a13f83b74da`); documentation close-out `cb65896` (`cb65896d9035054c1dd572d4588fa3e027de4e30`); Batch 4 acceptance record `9dc4163` (`9dc41639b5c3502409f5276ee33e6a13e5f1afc3`); `main` = `0d49d62` (unchanged). The commit recording ACC-M07 is documentation only.
  - Record: `docs/engineering/M07_IMPLEMENTATION_REPORT.md` §5–§6.
- **Owner Windows W1–W10: all PASS (owner-reported, WIN-M07-EVID).**
  - Executed by the owner in `C:\gx-m07-sandbox` on `8c867ac`, W1 starting from `0d49d62` (fixture-v6).
  - Owner notes: in W2 the wrong application version was opened briefly (no defect); in W3 an extra check-in after arrival consent succeeded.
  - The original M02 installation, database and backups, and the M05/M06 sandboxes, remained untouched (owner statement). No independent execution or screenshot evidence is claimed.
- **Automated evidence:**
  - Vitest 1941/1941; Playwright 312/312; Windows smoke 26/26; typecheck and build passed; 0 reported vulnerabilities.
  - Push CI `46302994752` attempt 2, manual dispatch `46582380889`, documentation CI `46583968629` and Batch 4 acceptance CI `46586120836` passed. Historical failed runs stay recorded with their causes.
- **Limitations (all binding):**
  - L-B4-8: the owner's W10 requirement is satisfied. L-B4-2: classroom environment only; reconsider before any multi-device or remote deployment. L-B4-6/L-B4-7: accepted visual limitations.
  - **L-B2-2 OPEN**; B1-L10 and B1-L11 unresolved; O-05/O-06 OPEN; M01 AC8 PENDING.
  - All other accepted limitations, deviations, unresolved issues and restrictions; the 30 s Windows default.
- **INDEPENDENT HUMAN REVIEW NOT PERFORMED — OPTIONAL FOR M07 CLASSROOM PROTOTYPE UNDER CR-009 — REQUIRED BEFORE REAL PUBLIC LAUNCH.** This acceptance is not production security certification, approval for real transactions or authorization for public deployment.
- **NOT authorized:**
  - a PR, a merge, any change to `main` (a separate authorization will be issued);
  - M08 planning or implementation, M09 or later;
  - the visual redesign, rewards implementation, deployment;
  - application, test, schema, fixture, migration, dependency or workflow changes;
  - any access to the owner's Windows installations or databases;
  - any real-world payment, verification, notification or emergency integration.
- **Next:** a separate owner authorization for the M07 PR and merge into `main`.

The status paragraphs below are historical snapshots and are superseded where they conflict with this one.

**CURRENT STATUS — M07 BATCH 4 FORMALLY ACCEPTED (ACC-M07-B4, 2026-12-01, Beijing time; conditional owner acceptance). M07 AS A WHOLE NOT ACCEPTED. ACC-M07-B1, ACC-M07-B2 and ACC-M07-B3 remain valid.**

- **Accepted:** M07 Batch 4 (T0–T4, with AUTH-M07-B4-FIX-1, AUTH-M07-B4-FIX-2 and AUTH-M07-B4-CI-1) on `claude/upbeat-allen-6d3vq4`.
  - Tested code `8c867ac` (`8c867acfb7a8452d0885908a796d7a13f83b74da`); documentation close-out `cb65896` (`cb65896d9035054c1dd572d4588fa3e027de4e30`); `main` = `0d49d62` (unchanged). The commit recording this acceptance is documentation only.
  - Report: `docs/engineering/M07_BATCH4_REPORT.md` §12.
- **Evidence (independently verified by the owner):**
  - Vitest 1941/1941; Playwright 312/312; Windows smoke 26/26; typecheck and build passed; audit 0 vulnerabilities; no accepted test modified.
  - Push CI `46302994752` attempt 2, manual dispatch `46582380889` attempt 1 (all three jobs) and documentation CI `46583968629` attempt 1 passed. Attempt 1 of `46302994752` (no runner) and the failed runs `46292331992` and `46297201252` remain in the record.
- **Owner decisions:** L-B4-1…8 accepted within the isolated, fictional classroom prototype only.
  - **L-B4-2:** accepted only in the existing isolated classroom environment; cross-tab identity and data isolation must be reconsidered before any multi-device or remotely accessible deployment.
  - **L-B4-6 and L-B4-7:** accepted visual limitations; they may be reconsidered in the separately authorized comprehensive visual redesign.
  - **L-B4-8:** remains subject to the owner's W10.
- **Still binding:**
  - All inherited limitations, unresolved issues, deviations and restrictions: L-B3-1…4, L-B2-1, **L-B2-2 OPEN**, B1-L3/B1-L4, B1-L10 and B1-L11 unresolved, L-M7-1…12, A1, inherited M02–M06, PD-B2-1/PD-B2-2.
  - O-05/O-06 OPEN; M01 AC8 PENDING; the 30 s Windows default.
- **INDEPENDENT HUMAN REVIEW NOT PERFORMED — OPTIONAL FOR M07 CLASSROOM PROTOTYPE UNDER CR-009 — REQUIRED BEFORE REAL PUBLIC LAUNCH.** Classroom acceptance is not production security approval.
- **NOT authorized:**
  - final ACC-M07; recording W1–W10 as passed;
  - application, test, schema, fixture, dependency or workflow changes;
  - a PR, a merge, `main`;
  - M08, M09 or later milestones; the visual redesign, rewards implementation, deployment;
  - any access to the original M02 installation or the previous Windows sandboxes.
- **Next:** the owner personally runs W1–W10 (`docs/engineering/M07_WINDOWS_RUNBOOK.md`, tested code `8c867ac`, new sandbox `C:\gx-m07-sandbox`); final ACC-M07 is a separate owner decision.

The status paragraphs below are historical snapshots and are superseded where they conflict with this one.

**CURRENT STATUS — M07 BATCH 4 IMPLEMENTED AND VERIFIED; PRESENTED FOR ACC-M07-B4 (2026-12-01, Beijing time); NOT ACCEPTED. ACC-M07-B1, ACC-M07-B2 and ACC-M07-B3 remain valid. M07 AS A WHOLE NOT ACCEPTED.**

- **Tested code:** `8c867ac` (`8c867acfb7a8452d0885908a796d7a13f83b74da`) on `claude/upbeat-allen-6d3vq4` (baseline `fbeda0b`); `main` = `0d49d62` (unchanged). The documentation close-out commit that adds this paragraph is not tested code. Report: `docs/engineering/M07_BATCH4_REPORT.md`.
- **Scope delivered:** the minimum bilingual UI (visit sheet, arrival consent, completion and dispute, STOP and emergency, OPS clock, sweep and arrival channel, moderator queue, simulated notices); the read-only `GET /api/me/notifications`; browser verification zh/en × 375/1280; the owner runbook `docs/engineering/M07_WINDOWS_RUNBOOK.md`.
- **Corrections under separate authorization:**
  - **AUTH-M07-B4-FIX-1** (`47fbd0d`): scoped CSS for the accepted M03 moderator case rows after push CI `46292331992` failed (English 375 px, 420 > 375).
  - **AUTH-M07-B4-FIX-2** (`8c867ac`): scoped CSS for the M07 moderator decision buttons after push CI `46297201252` failed (font-stress test, English 375 px, 393 > 375), plus the deterministic, strengthened font-stress test.
  - **AUTH-M07-B4-CI-1:** push CI `46302994752` attempt 1 failed with no runner assigned (infrastructure); its failed jobs were re-run once on the same SHA.
- **Evidence:**
  - Local Vitest 1941/1941 and Playwright 312/312.
  - Push CI `46302994752` attempt 2 passed (Linux incl. Playwright 312/312; Windows unit 1941/1941 with the unchanged 30 s default).
  - Manual dispatch `46582380889` passed (all three jobs; Windows smoke 26/26).
  - Fresh code review, adversarial security review and two targeted CSS reviews (AI agents): no Critical/High open.
- **For owner decision:** the new limitations L-B4-1…8, including the two visual side effects (L-B4-6, L-B4-7). L-B2-2 stays OPEN; B1-L10 and B1-L11 stay unresolved.
- **NOT authorized:**
  - M08+, the visual redesign, loyalty work;
  - new financial or moderator policies;
  - schema, migration, fixture, dependency or CI changes;
  - a PR, a merge, `main`, deployment;
  - real-world effects;
  - any access to the original Windows M02 installation, database or backups.
- **Still binding:** CR-009 (independent human review not performed; mandatory before a real public launch), all accepted limitations, O-05/O-06 OPEN, M01 AC8 PENDING, the 30 s Windows default.
- **Owner W1–W10:** PENDING. They remain mandatory for final ACC-M07.
- **Next:** ACC-M07-B4 is a separate owner decision. It is not recorded here.

The status paragraphs below are historical snapshots and are superseded where they conflict with this one.

**CURRENT STATUS — M07 BATCH 4 AUTHORIZED (AUTH-M07-B4, 2026-11-29, Beijing time); NOT ACCEPTED. ACC-M07-B1, ACC-M07-B2 and ACC-M07-B3 remain valid.**

- **Baseline:** `fbeda0b` (ACC-M07-B3 recorded; its acceptance push CI `46285196670` passed); Batch 3 tested code `0487af3`; `main` = `0d49d62` (unchanged).
- **Authorized:** M07 Batch 4 (T0–T4):
  - the minimum bilingual UI: visit sheet, arrival consent, completion and dispute, STOP and emergency, OPS clock, sweep and arrival channel, moderator queue, and simulated notices;
  - exactly one new read-only backend endpoint, `GET /api/me/notifications`;
  - Playwright zh/en × 375/1280;
  - reviews, reports, security notes and the owner runbook `docs/engineering/M07_WINDOWS_RUNBOOK.md`.
- **NOT authorized:**
  - visual redesign; M08+;
  - new financial or moderator policies;
  - schema, migration, fixture, dependency or CI changes; accepted-test changes;
  - a PR, a merge, `main`, deployment;
  - real-world effects;
  - any access to the original Windows M02 installation, database or backups.
- **Still binding:**
  - CR-009: independent human review not performed; mandatory before a real public launch.
  - All accepted limitations: L-B3-1…4, L-B2-1, L-B2-2 OPEN, B1-L3/L4, B1-L10/L11, L-M7-1…12, A1, inherited M02–M06, PD-B2-1/2.
  - O-05/O-06 OPEN; M01 AC8 PENDING; the 30 s Windows default.
- **Owner W1–W10** remain mandatory for final ACC-M07.
- **Next:** ACC-M07-B4 is a separate owner decision.

The status paragraphs below are historical snapshots and are superseded where they conflict with this one.

**CURRENT STATUS — M07 BATCH 3 FORMALLY ACCEPTED (ACC-M07-B3, 2026-11-29, Beijing time; conditional owner acceptance). M07 AS A WHOLE NOT ACCEPTED. ACC-M07-B1 and ACC-M07-B2 remain valid.**

- **Accepted:** M07 Batch 3 (T0–T3) on `claude/upbeat-allen-6d3vq4`.
  - Tested code `0487af3` (`0487af33058d8f62e842e473d9411032e8c43c20`); documentation close-out `8496d4c` (`8496d4c888187f1f3947b8c9111c305a7494b3c5`); `main` = `0d49d62` (unchanged).
  - Report: `docs/engineering/M07_BATCH3_REPORT.md` §13.
- **Evidence:**
  - Vitest 1929/1929: the 1881 accepted tests plus 48 new.
  - Playwright 266/266; Windows smoke 24/24.
  - Push CI `46241191837`, manual dispatch `46241999281` and documentation CI `46243247027` all passed on attempt 1.
- **Owner decisions:**
  - **L-B3-1:** the narrow conflict-of-interest policy is retained and not widened in M07. It covers booking parties, plus the reporter for V15. Classroom only; a comprehensive policy with recusal and reassignment is required before any public launch.
  - **L-B3-2** (platform-wide queue), **L-B3-3** (incident transition contract) and **L-B3-4** (Windows verification exposure) are accepted.
- **Carried forward:**
  - L-B2-1; **L-B2-2 OPEN**.
  - B1-L3/B1-L4 (preproduction remediation); B1-L10 and B1-L11 unresolved.
  - L-M7-1…12; inherited M02–M06 limitations; A1 (classroom only); PD-B2-1/PD-B2-2.
  - O-05/O-06 OPEN; M01 AC8 PENDING.
- **INDEPENDENT HUMAN REVIEW NOT PERFORMED — OPTIONAL FOR M07 CLASSROOM PROTOTYPE UNDER CR-009 — REQUIRED BEFORE REAL PUBLIC LAUNCH.**
- **NOT authorized:**
  - Batch 4 planning or implementation, and client or UI changes;
  - M08+;
  - schema, fixture, migration or dependency changes, and further moderator-policy implementation;
  - a PR, a merge, `main`, deployment;
  - real payments, notifications or emergency integrations;
  - any access to the original Windows M02 installation, database or backups.
- W1–W10 remain mandatory before final ACC-M07.
- **Next:** a separate AUTH-M07-B4.

The status paragraphs below are historical snapshots and are superseded where they conflict with this one.

**CURRENT STATUS — M07 BATCH 3 IMPLEMENTED AND VERIFIED; PRESENTED FOR ACC-M07-B3 (2026-11-29, Beijing time); NOT ACCEPTED. ACC-M07-B1 and ACC-M07-B2 remain valid.**

- **Tested code:** `0487af3` on `claude/upbeat-allen-6d3vq4` (baseline `e5b8740`); `main` = `0d49d62` (unchanged). Report: `docs/engineering/M07_BATCH3_REPORT.md`.
- **Scope delivered:** V8p moderator payout, V8r moderator release, V15 incident triage/close, the read-only moderator queue and `/api/mod` routes; N35–N40 and N56 covered (N99 not moved; N78–N87 unassigned).
- **Evidence:** local Vitest 1929/1929 (1881 accepted + 48 new) and Playwright 266/266; push CI `46241191837` and manual dispatch `46241999281` (all three jobs, Windows smoke 24/24) passed on attempt 1. Fresh code review and adversarial security review (AI agents; ~1,020 probe checks): no Critical/High/Medium.
- **For owner decision:** L-B3-1 (conflict-of-interest scope: booking parties and, for V15, the reporter) and the new limitations L-B3-2…4. L-B2-2 stays OPEN; B1-L10 and B1-L11 stay unresolved.
- **NOT authorized:** Batch 4, UI, visual redesign, M08+, appeals/penalties/clawbacks/partial settlements, moderator holds, real-world effects, schema/fixture/migration/dependency/CI changes, a PR, a merge, `main`, deployment, and any access to the original Windows M02 installation, database or backups.
- **Still binding:** CR-009 (independent human review not performed; mandatory before a real public launch), all accepted limitations, O-05/O-06 OPEN, M01 AC8 PENDING. W1–W10 remain mandatory for final ACC-M07.
- **Next:** ACC-M07-B3 is a separate owner decision. It is not recorded here.

The status paragraphs below are historical snapshots and are superseded where they conflict with this one.

**CURRENT STATUS — M07 BATCH 3 AUTHORIZED (AUTH-M07-B3, 2026-11-29, Beijing time); NOT ACCEPTED. ACC-M07-B1 and ACC-M07-B2 remain valid.**

- **Baseline:** `e5b8740` (ACC-M07-B2 recorded; its acceptance push CI `46236068336` passed); accepted application/configuration checkpoint `f6f1fd0`; `main` = `0d49d62` (unchanged).
- **Authorized:** M07 Batch 3, checkpoints T0–T3: V8p moderator payout, V8r moderator release, V15 incident triage/close, a read-only moderator queue (urgent incidents first), the necessary `/api/mod` routes and projections, and the required tests and documentation. V7 and V14 stay as accepted in Batch 2 (C-1).
- **File allowlist:** `src/store/visits.ts`, `src/domain/visits.ts`, `src/server/routes/mod.ts`, `src/server/routes/orders.ts` (STATUS only), `src/server/app.ts` (mount only), new `src/server/routes/mod-visits.ts`; the new Batch 3 test and support files; the governance files and `docs/engineering/M07_BATCH3_REPORT.md`. No accepted-test modification.
- **NOT authorized:** Batch 4 UI, visual redesign, M08+, appeals, penalties, clawbacks, partial settlements, moderator holds for non-blocking incidents, real-world effects, schema/fixture/migration/dependency/CI changes, a PR, a merge, `main`, deployment, and any access to the original Windows M02 installation, database or backups.
- **Still binding:** CR-009 (independent human review not performed; mandatory before a real public launch), all accepted limitations (L-B2-1, L-B2-2 OPEN, B1-L3/L4, B1-L10/L11, L-M7-1…12, A1, inherited M02–M06), PD-B2-1/PD-B2-2, O-05/O-06 OPEN, M01 AC8 PENDING. The 30 s Windows CI default and existing explicit budgets are unchanged. W1–W10 remain mandatory for final ACC-M07.
- **Next:** ACC-M07-B3 is a separate owner decision.

The status paragraphs below are historical snapshots and are superseded where they conflict with this one.

**CURRENT STATUS — M07 BATCH 2 FORMALLY ACCEPTED (ACC-M07-B2, 2026-11-29, Beijing time; conditional owner acceptance). M07 AS A WHOLE NOT ACCEPTED.**

- **Accepted:** M07 Batch 2 (CP-0 to CP-7) on `claude/upbeat-allen-6d3vq4`. Tested code/configuration `f6f1fd0`; documentation close-out `eab189b`; `main` = `0d49d62` (unchanged). Report: `docs/engineering/M07_BATCH2_REPORT.md` §12.
- **Evidence:** local Vitest 1881/1881 and Playwright 266/266; push CI `46179122749`, manual dispatch `46180166427` (all three jobs, Windows smoke 24/24) and documentation CI `46181259290` passed.
- **Ratified:** OD-B2-1…5, D-1…D-6, the N64 clarification, the qualified N69 verification, five accepted-test edits (the `m07-m06-compat` edit stays unused), and AUTH-M07-B2-CI-1/2/3 as executed. The 30 s Windows CI default stays approved; no further change to test budgets or scheduling is authorized.
- **Carried forward:** L-B2-1; **L-B2-2 OPEN** (Windows timing variability not diagnosed or eliminated); B1-L3/B1-L4 (mandatory preproduction remediation); B1-L10 and B1-L11 unresolved; L-M7-1…12; inherited M02–M06 limitations and deviations; A1 (classroom only); the narrow `requester_restricted` disclosure; append-only incident replay; the pre-start STOP/V10 replay asymmetry; the inherited audit-timestamp limitation. O-05/O-06 OPEN; M01 AC8 PENDING.
- **INDEPENDENT HUMAN REVIEW NOT PERFORMED — OPTIONAL FOR M07 CLASSROOM PROTOTYPE UNDER CR-009 — REQUIRED BEFORE REAL PUBLIC LAUNCH.**
- **NOT authorized:** Batch 3 planning or implementation, Batch 4, the moderator queue, moderator settlement and incident triage, UI changes, M08+, a PR, a merge, `main`, deployment, real payments, notifications or emergency calls, and any access to the original Windows M02 installation, database or backups. W1–W10 remain mandatory before final ACC-M07.
- **Next:** a separate AUTH-M07-B3.

The status paragraphs below are historical snapshots and are superseded where they conflict with this one.

**CURRENT STATUS — M07 BATCH 2 IMPLEMENTED AND VERIFIED; PRESENTED FOR ACC-M07-B2 (2026-11-28, Beijing time); NOT ACCEPTED. ACC-M07-B1 remains valid.**

- **Tested code:** `f6f1fd0` on `claude/upbeat-allen-6d3vq4` (baseline `a63319f`); `main` = `0d49d62` (unchanged). Report: `docs/engineering/M07_BATCH2_REPORT.md`.
- **CI at `f6f1fd0`:** push `46179122749` (Linux incl. Playwright; Windows unit) and manual dispatch `46180166427` (all three jobs) passed on attempt 1. The failed runs `46148180781` (attempt 1), `46151979879`, `46162140922` and the not-adopted diagnostic `46174193811` remain in the record.
- **AUTH-M07-B2-CI-1/2/3:** one no-edit rerun (passed); a split-suite diagnostic (failed, not adopted); a bounded deviation: the Windows CI unit step runs with a 30 s default per-test budget, and the race harness was corrected. **L-B2-2 stays open: the Windows timing issue is not claimed fixed.** B1-L10 and B1-L11 stay unresolved.
- **Accepted-test edits:** five of the six authorized (the `m07-m06-compat` edit was not needed).
- **NOT authorized:** Batch 3 and 4, visual redesign, M08+, schema/fixture/migration/dependency changes, further CI changes, real-world effects, a PR, a merge, `main`, deployment, and any access to the original Windows M02 installation, database or backups.
- **Still binding:** CR-009 (independent human review not performed; mandatory before a real public launch), A1, the D3 cutoff, all approved deviations and limitations, O-05/O-06 OPEN, M01 AC8 PENDING. W1–W10 remain mandatory for final ACC-M07.
- **Next:** ACC-M07-B2 is a separate owner decision. It is not recorded here.

The status paragraphs below are historical snapshots and are superseded where they conflict with this one.

**CURRENT STATUS — M07 BATCH 2 AUTHORIZED (AUTH-M07-B2, 2026-11-28, Beijing time); NOT ACCEPTED. ACC-M07-B1 remains valid.**

- **Baseline:** `a63319f` (ACC-M07-B1 plus AUTH-M07-B1-CI-2, push CI `45877137172` passed); `main` = `0d49d62` (unchanged).
- **Authorized:** M07 Batch 2 checkpoints CP-0 to CP-7 (Execution plan Revision 2 plus the AUTH-M07-B2 corrections):
  - visit lifecycle V1–V7, V5L, V10–V14, STOP and RV;
  - the settlement engine, arrival consent, dispute and incident filing;
  - state-dependent revocation, generation binding, DV-2, the D3 narrowing and projections;
  - the demo clock (G1-D, G2, G3) and the OPS clock and sweep;
  - mock notifications and HTTP routes.
- **Exactly six accepted-test edits:** three setup-only (`bookings-api.test.ts` ×2, `bookings-privacy.test.ts` ×1) and three superseded expectations (`bookings-revocation.test.ts` T9, T9b; one `m07-m06-compat.test.ts` test).
- **NOT authorized:**
  - Batch 3 (V8p, V8r, V15, moderator queue) and Batch 4 (UI);
  - visual redesign; M08+;
  - schema, fixture, migration, dependency or CI changes;
  - any other accepted-test or timeout change;
  - real-world effects;
  - a PR, a merge, any change to `main`, deployment;
  - any access to the original Windows M02 installation, database or backups.
- **Still binding:** CR-009 (independent human review not performed), A1, the D3 scheduled-end cutoff, every approved deviation and limitation (including B1-L3/L4/L10/L11 and L-M7-1…12), O-05/O-06 OPEN, M01 AC8 PENDING. W1–W10 remain mandatory for final ACC-M07.
- **Next:** ACC-M07-B2 is a separate owner decision.

The status paragraphs below are historical snapshots and are superseded where they conflict with this one.

**CURRENT STATUS — M07 BATCH 1 FORMALLY ACCEPTED (ACC-M07-B1, 2026-11-26, Beijing time; conditional owner acceptance). M07 AS A WHOLE NOT ACCEPTED.**

- **Accepted:** M07 Batch 1 (T0–T2) on `claude/upbeat-allen-6d3vq4`.
  - Tested code `8078334`; latest application-code change `5a7d644`; documentation evidence head `a24769d`; approved design `5474b9f`; `main` = `0d49d62` (unchanged).
  - CI: push `45865104696` (Linux incl. Playwright and Windows unit passed; smoke skipped on push); manual dispatch `45867663920` (all three jobs passed, attempt 1); docs push `45869426742` (Linux and Windows unit passed).
  - The earlier cancelled run `45851460130` and failed run `45851973490` remain in the historical record.
- **Owner dispositions:**
  - **B1-L3:** accepted as a classroom-only residual limitation. No new M02 authorization trigger is authorized. Remediation and verification are mandatory before any real public launch.
  - **B1-L4:** accepted as a classroom-only residual limitation. The inherited M05 reset-lock architecture is not to be modified. Remediation and verification are mandatory before a public launch or real financial operations.
  - **B1-L10:** acknowledged as an **unresolved** reliability finding. Its cause is unconfirmed; lock contention is a hypothesis only. Any recurrence must be reported and investigated without weakening tests or silently changing timeouts, API contracts or database settings.
  - These dispositions are not production security acceptance.
- **Owner Windows W1–W10:** not a Batch 1 gate. The runbook is a B4 deliverable (`M07_PLAN.md` §F/§G), and it stays mandatory for final ACC-M07 (CR-009).
- **INDEPENDENT HUMAN REVIEW NOT PERFORMED** (optional under CR-009 for the classroom prototype; mandatory before any real public launch).
- **NOT authorized:**
  - Batch 2 or later, and visit routes or APIs;
  - application, schema or test changes;
  - dependency or CI changes;
  - a PR, a merge, or any change to `main`;
  - deployment;
  - M08+;
  - visual-design implementation;
  - any access to the original Windows M02 installation, database or backups.
- **Still binding:** CR-009, A1, the M06 D3 scheduled-end cutoff, every approved deviation and limitation, O-05/O-06 OPEN, and M01 AC8 PENDING.
- **Next:** a separate AUTH-M07-B2.

The status paragraphs below are historical snapshots and are superseded where they conflict with this one.

**CURRENT STATUS — M07 BATCH 1 AUTHORIZED (AUTH-M07-B1, 2026-11-26, Beijing time); NOT ACCEPTED.**

- **Accepted:** ACC-M07-PLAN-DOC (docs checkpoint `5474b9f`, CI `45457400971`). C-1 and the separate `emergency_prestart` / `emergency_pre_checkin` bases are ratified.
- **Authorized:** M07 Batch 1 (T0–T2) only, on `claude/upbeat-allen-6d3vq4` from `5474b9f`:
  - T0 governance record;
  - T1 pure domain logic (`src/domain/visits.ts`);
  - T2 fixture-v7 schema, hybrid settlement SQL, v6→v7 migration and the IC-M7-1 M06 write-path compatibility;
  - B1-D1: four reset strings in `src/client/i18n.ts` (fixture-v6 → fixture-v7);
  - the exact DV-5 test allowlist.
  - DV-9 (AUTH-M07-B1-DV-9): three setup-only corrections in `bookings-sql-guards.test.ts`.
- **Batch 1 state:** implemented and verified; report `docs/engineering/M07_BATCH1_REPORT.md`. **Awaiting ACC-M07-B1** (not accepted).
  - `M07_PLAN.md` remains the authoritative design.
- **NOT authorized:**
  - Batch 2 or later;
  - visit routes or APIs;
  - clock wiring or OPS clock controls;
  - live visit actions, moderator interfaces or UI (beyond B1-D1);
  - dependency or CI changes;
  - a PR, a merge, or any change to `main`;
  - deployment;
  - M08+;
  - visual-design implementation;
  - any access to the original Windows M02 installation, database or backups.
- **Still binding:** CR-009, A1, the M06 D3 scheduled-end cutoff, every approved deviation and limitation, O-05/O-06 OPEN, and M01 AC8 PENDING.
- **Next:** ACC-M07-B1 is a separate owner decision.

The status paragraphs below are historical snapshots and are superseded where they conflict with this one.

**CURRENT STATUS — M06 MERGED; M07 DESIGN APPROVED (2026-11-24, Beijing time; MERGE-M06, OD-M7-ALL, CR-009, AUTH-M07-PLAN-DOC).**

- **MERGE-M06:** M06 (ACC-M06) was merged into `main` via PR #9 with a normal merge commit, so `main` = `0d49d62`. PR CI run `45443395524` passed all three jobs on the first attempt.
- **OD-M7-ALL:** the M07 design (visit lifecycle, cancellation, dispute and simulated settlement) is **formally approved**:
  - decisions OD-M7-1…32;
  - deviations DV-1, DV-2 and DV-4…DV-8, each within its limits; DV-3 is withdrawn;
  - limitations L-M7-1…12, accepted for the classroom prototype only.
  - The authoritative design is `docs/engineering/M07_PLAN.md`.
- **CR-009:** for the isolated, fictional M07 classroom prototype only, independent human security and privacy review is recommended but not mandatory.
  - All automated, CI, AI-review, adversarial, owner-Windows and explicit-approval gates stay mandatory.
  - Independent human review of the actual release candidate remains **mandatory before any real public operation, real users, real payments or genuine sensitive data**.
  - CR-008 remains M06-only.
- **Still binding:** the M06 D3 scheduled-end cutoff, A1 (a Medium limitation for the classroom only), and all inherited limitations and deviations.
- **Still open or pending:**
  - O-05 and O-06 remain OPEN: the M07 timing and cancellation values are illustrative only.
  - M01 AC8 (the physical projector check) remains PENDING.
- **Visual design:** deferred until the functional milestones are stable, and not authorized.
- **Authorized:** only the documentation checkpoint AUTH-M07-PLAN-DOC.
- **NOT authorized:**
  - M07 Batch 1 or any other implementation;
  - application, test, schema, fixture or migration changes;
  - dependency or CI changes;
  - a PR, a merge, or any change to `main`;
  - deployment;
  - M08 or later;
  - visual-design implementation;
  - any access to the original Windows M02 installation, database or backups.
- **Next:** ACC-M07-PLAN-DOC, then a separate AUTH-M07-B1.

The status paragraphs below are historical snapshots and are superseded where they conflict with this one.

**INDEPENDENT HUMAN REVIEW NOT PERFORMED — OPTIONAL FOR M07 CLASSROOM PROTOTYPE UNDER CR-009 — REQUIRED BEFORE REAL PUBLIC LAUNCH.**

**CURRENT STATUS — M06 MILESTONE FORMALLY ACCEPTED (ACC-M06, 2026-11-24, Beijing time; AUTH-M06-CLOSEOUT-DOC).** ACC-M06-B1 (tested `23b84ad`), ACC-M06-B2 (tested `640d966`) and ACC-M06-B3 (tested `a2ae6c7`) were granted, and then overall **ACC-M06**. **Final accepted application code: `a2ae6c7`.** Branch `claude/m06-b2-booking-api` (head before this record: `1f87f00`; base `main` `92d2d7b`). Owner-operated isolated Windows **W1–W10 all PASSED** (`C:\gx-m06-sandbox`, `docs/engineering/M06_WINDOWS_RUNBOOK.md`). The original Windows M02 installation, database and backups were **untouched**. Automated evidence at `a2ae6c7`: **1594/1594 Vitest and 266/266 Playwright**. CI: push `45359269389` (Linux and Windows unit) passed; manual dispatch `45360864698` passed 3/3 (Linux including Playwright, Windows browser smoke, and Windows unit on its **second attempt**, after a known intermittent Windows timeout in the accepted Batch 1 `bookings-concurrency` test; that flake is tracked and unfixed). Documentation pushes `45364496395` and `45366609167` passed. All approved deviations remain binding (D-M6B1-1, D-M6B3-1, D-M6B3-2), as do the limitations (R1–R10, B1/B2/B3 limitations including B3-L1–L4) and all inherited restrictions. **A1 remains a Medium limitation accepted for the classroom prototype only**: re-authorizing a revoked manager can restore read and in-window D3 access. It is not approved for real public operation. **CR-008 remains in force. M01 AC8 (physical projector check) remains PENDING.** This is a fictional, local-only classroom acceptance, not production readiness or security certification. **NOT authorized:** a PR, a merge, deployment, changes to `main`, M07+ implementation, visual-design implementation, and any access to the original Windows M02 installation, database or backups. Paragraphs below are historical snapshots, superseded where inconsistent.

**INDEPENDENT HUMAN REVIEW NOT PERFORMED — OPTIONAL FOR CLASSROOM PROTOTYPE UNDER CR-008 — REQUIRED BEFORE REAL PUBLIC LAUNCH.**

**CURRENT STATUS — M06 / CR-008 (2026-11-24, Beijing time):** M06 Batch 1 (T0–T2) **FORMALLY ACCEPTED** (ACC-M06-B1, tested code `23b84ad`, report `f7cd1e5`, CI `45237319681`). Batch 2 (T3–T4) **AUTHORIZED** (AUTH-M06-B2) and implemented/tested at `640d966`; Batch 2 report `03f1e43` and CI runs `45336297559` (code) and `45338060284` (report) passed (Linux including Playwright, Windows unit; Windows smoke skipped on push). **ACC-M06-B2 remains PENDING separate owner approval. Batch 3 NOT AUTHORIZED.** CR-008 supersedes OD-M6-13's mandatory human-review gate **only for M06 fictional, isolated, local-only classroom acceptance**; automated tests, CI, AI code/security reviews, all approved authorization/consent/privacy/SQL/transaction safeguards and explicit owner gates remain mandatory. CR-007 was NOT triggered. Before genuine public operations, onboarding real users, processing real payments, or holding genuine sensitive participant data, an independent human security and privacy review of the actual release candidate is mandatory. This is not production/security certification. No PR, merge, deployment, `main` modification, M07+, or access to the original Windows M02 installation/database/backups is authorized. Older status paragraphs below are preserved as historical snapshots and superseded where inconsistent.

**INDEPENDENT HUMAN REVIEW NOT PERFORMED — OPTIONAL FOR CLASSROOM PROTOTYPE UNDER CR-008 — REQUIRED BEFORE REAL PUBLIC LAUNCH.**


**CURRENT STATUS — M06 (2026-11-23, Beijing time): OD-M6-ALL APPROVED; M06 Batch 1 (T0–T2) AUTHORIZED (AUTH-M06-B1), NOT accepted.** M05 accepted (ACC-M05) and merged via PR #8 (`main` = `92d2d7b`, MERGE-M05). Approved design: `docs/engineering/M06_PLAN.md` (Revision 2 + Final Addendum + corrections C1–C4; OD-M6-9 Option B amends M05 limitation B2-L4; OD-M6-4 Option D: no re-request on a declined revision, one start/duration rescheduling, no price-only workaround, second recipient refusal ends the proposal). Batch 1 branch: `claude/m06-b1-booking-core` from `92d2d7b`. Mandatory independent human review after Batch 2 (OD-M6-13); CR-006 does not apply. **NOT authorized:** Batch 2/3 (HTTP routes beyond the M02 revoke hook, any UI), PR, merge, deployment, changes to `main`, new dependencies, CI changes, M07+, and any access to the original Windows M02 installation, database or backups. ACC-M06-B1 requires separate owner approval. M01 AC8 pending. Earlier paragraphs are historical and superseded where inconsistent.

**CURRENT STATUS — M05 (2026-11-23, Beijing time): WHOLE MILESTONE FORMALLY ACCEPTED (ACC-M05).** The owner completed isolated Windows W1–W10 at `C:\gx-m05-sandbox` on `d3764c9` (fixture-v5), reporting 10/10 PASS. Prior batches ACC-M05-B1/B2/B3 stand. Tested application code `a8fa1f5` passed 1317/1317 unit/integration, 226/226 browser and CI `45034269924` (Linux, Windows-unit, Windows-e2e-smoke all green, both attempts). Branch head `d3764c9` passed CI `45043544454` Linux/Windows-unit; Windows smoke was skipped for the push. Known deviations/limitations stay acknowledged and applicable; M01 AC8 physical-projector check remains pending. Local fictional classroom-demo acceptance only, not production/security certification. **Still NOT authorized:** PR, merge, deployment, changes to `main`, M06+ implementation, application/schema/fixture/dependency/CI changes, or access to original Windows M02 installation/database/backups. Earlier paragraphs below are historical and superseded where inconsistent.

**State (2026-11-20, Beijing time):**

**CURRENT STATUS — M05 (2026-11-22, Beijing time): M05 Batch 3 (T0, T5, T6, T7) FORMALLY ACCEPTED by the owner (ACC-M05-B3); M05 milestone NOT accepted.** Baseline `334cb1b4807886f3d7d8b81bdc280c622c0bc1bc`; final tested code `a8fa1f552b5594ac10ebe938705c9771756dae84`; documentation head at acceptance `6eda308639dfa36f97a9e8e07ffbdd41dbaf7c36`; branch `claude/wonderful-galileo-jt7l4w`. Evidence: 1317/1317 unit/integration, 226/226 browser, push CI `45033488339`, manual dispatch `45034269924` (Linux, Windows unit, Windows browser smoke; both attempts) and docs CI `45035917433` PASSED. Deviations D-B3-1…D-B3-8 APPROVED; limitations B3-L1–B3-L10 ACKNOWLEDGED (B3-L6 resolved; B3-L10 reduced, unresolved; not a relaxation of future requirements); the M01 AC8 projector check is not waived. **Final M05 gate:** the owner's isolated-sandbox Windows W1–W10 (runbook `docs/engineering/M05_WINDOWS_RUNBOOK.md`, target 2026-12-16) and a separate ACC-M05 decision. **NOT authorized:** further application-code changes, ACC-M05, PR, merge, deployment, `main`, M06+, fixture changes, and any access to the owner's original Windows M02 installation, database or external backups. The paragraph below records the earlier Batch 3 authorization.

**CURRENT STATUS — M05 (2026-11-22, Beijing time): M05 Batch 3 (T0, T5, T6, T7) AUTHORIZED (AUTH-M05-B3), NOT accepted.** Starting HEAD `334cb1b4807886f3d7d8b81bdc280c622c0bc1bc` (Batches 1 and 2 accepted). Approved B3-D1 (`#/proposal/<id>`, `#/negotiations` from the 我 tab), B3-D2 (bounded M04 browser-test edits only for the superseded disabled-M05-button expectations), B3-D3 (uncertain-write simulation by Playwright route interception, no production server change), B3-D4 (owner Windows W1–W10 targeted by 2026-12-16 Beijing time; fixtures unchanged). Binding clarifications B3-IC1–IC5. Authorized client scope = the approved Batch 3 file list plus `src/client/App.tsx` (no `api.ts`/`live.ts` changes). **Still NOT authorized:** M06+, schema/fixture/server-route/store/domain changes, new dependencies, CI workflow changes, PR, merge, deployment, changes to `main`, and any access to the owner's original Windows M02 installation, database or external backups. Batch 3 completion is not ACC-M05-B3 or ACC-M05; owner W1–W10 remain required.

**CURRENT STATUS — M05 (2026-11-22, Beijing time): M05 Batch 2 (T0, T3, T4) FORMALLY ACCEPTED (ACC-M05-B2).** Starting baseline `9472a7ac120485038c6176ac0cecae45005aca2c`; tested code `856c230905f3dc4cae9c520b6f957454c3324d3e`; documented branch head at acceptance `ef5bde9e30d891c3390e24f77715bd2896d72886`; branch `claude/wonderful-galileo-jt7l4w`. Evidence: 1283/1283 unit/integration, 158/158 browser, push CI `45000108782`, manual dispatch `45012434188` (Linux, Windows unit, Windows browser smoke all PASSED), docs CI `45013011060` PASSED. Deviations D-B2-1 (M03 recipient-read rule authoritative; a revoked manager cannot read or withdraw; the companion may still withdraw), D-B2-2 and D-B2-3 APPROVED; limitations B2-L1–B2-L8 ACKNOWLEDGED (not a relaxation of future acceptance criteria). **M05 as a whole is NOT accepted. Batch 3 (T5–T7) requires a separate AUTH-M05-B3**; client changes, PR, merge, deployment, M06+, schema/fixture changes and any access to the owner's original Windows M02 installation, database or external backups remain NOT AUTHORIZED. The paragraph below records the earlier Batch 2 authorization.

**CURRENT STATUS — M05 (2026-11-22, Beijing time): M05 Batch 2 (T0, T3, T4) AUTHORIZED (AUTH-M05-B2), NOT accepted.** Starting HEAD `9472a7ac120485038c6176ac0cecae45005aca2c` on `claude/wonderful-galileo-jt7l4w` (Batch 1 accepted, ACC-M05-B1). Approved B2-D1 (E03 at `GET /api/orders/:id/proposals`, exact M03 `canReadOrder` gate) and B2-D2 (an order with a live, unexpired reservation is hidden from all discovery including C03; negotiations continue via proposal routes; release re-lists only if all M04 conditions hold); binding safeguards B2-IC1–IC4. **Still NOT authorized:** Batch 3/M05 UI, schema or fixture changes, new dependencies, M06+, PR, merge, deployment, changes to `main`, and any access to the owner's original Windows M02 installation, database or external backups.

**CURRENT STATUS — M05 (2026-11-22, Beijing time): M05 Batch 1 (T0–T2) FORMALLY ACCEPTED (ACC-M05-B1).** Baseline `afd929963b22d190d7ed2b0aad938111f5b45f6f`; corrected, tested code `b0247c57319e7c005d8ad0368eaaa7e3ac984d1f`; documented branch head at acceptance `326878105d05c7f4b0a4f6fd4f5057f2d12a13b9`; branch `claude/wonderful-galileo-jt7l4w`. Evidence: 1255/1255 unit/integration, 158/158 browser, manual CI run `44986247738` (Linux, Windows unit, Windows browser smoke all PASSED), docs CI run `44986926057` PASSED; B1-L7 privacy correction implemented and tested. Deviations D1–D5 APPROVED; limitations B1-L1–B1-L11 ACKNOWLEDGED (not a relaxation of future acceptance criteria). CR-006 remains M05-only. **M05 as a whole is NOT accepted. Batch 2 (T3–T4), Batch 3, any PR/merge/deployment, M06+, new dependencies, and any access to the owner's original Windows M02 installation, database or external backups remain NOT AUTHORIZED** (Batch 2 needs a separate AUTH-M05-B2). The paragraph below records the earlier Batch 1 authorization state.

**CURRENT STATUS — M05 (2026-11-20, Beijing time):** M04 is formally accepted (ACC-M04) and **MERGED into `main` via PR #7**, merge `afd929963b22d190d7ed2b0aad938111f5b45f6f` (MERGE-M04; PR CI `44706934023` 3/3 PASS). This supersedes every "M04 unmerged / not accepted / M05 not authorized" statement below, all of which are kept unchanged as history. **The M05 design is APPROVED (OD-M5-ALL; `docs/engineering/M05_PLAN.md` Revision 2; CR-006 applies to M05 only; binding clarifications BC-1/BC-2). M05 Batch 1 (T0–T2) is AUTHORIZED (AUTH-M05-B1) against baseline `afd9299` on branch `claude/wonderful-galileo-jt7l4w`; it is NOT accepted.** Still NOT authorized: Batch 2/3, HTTP routes or UI for M05, the M04 discovery reservation wiring, M06+, new dependencies, any PR or merge, deployment, and any access to the owner's original Windows M02 installation, database or external backups. M01 AC8 (physical projector check) is still pending.

**CURRENT M04 ACCEPTANCE (2026-11-20, Beijing time):** Owner formally accepted Batch 3 (ACC-M04-B3) and whole M04 (ACC-M04) at **tested code `6e2b922`**. Owner-operated isolated Windows **W1–W10 all PASSED (owner-reported)**, CI `44597265641` at tested code **3/3 green** (847 unit/integration, 158 browser); B3-O1 requester indicator resolved. Historical authorization/acceptance paragraphs below remain as originally recorded, but their former "not accepted" status is superseded. All documented B1/B2/B3 and inherited earlier limitations acknowledged; M01 AC8 physical projector test pending; optional M04-only independent human review not performed (CR-005). **Only acceptance documentation authorized—no PR, merge, deployment, M05+, or original Windows M02 installation/database/external-backup operation.**

Historical status snapshot:
- M00 COMPLETE (`docs/M00_DECISION_SHEET.md`).
- **M01 implementation COMPLETE:** merged into `main` via PR #3 (merge `ba2a96b`). Owner's Windows functional testing and automated Linux/Windows testing PASSED.
- **M01 AC8 is not fully passed:** the physical classroom projector check is PENDING (`docs/engineering/M01_IMPLEMENTATION_REPORT.md`).
- **M02 FORMALLY ACCEPTED (2026-11-19):** PR #5 merged into `main` (merge `7de46b49`). Owner Windows acceptance W1–W10 PASSED (owner-reported); automated Linux/Windows CI PASSED. Independent human review made **optional** by CR-003 and **not performed**.
- **M03:** all 14 design decisions APPROVED (OD-11: presentation Thursday 2026-12-17, Beijing time). **Batch 1 (T0–T3) FORMALLY ACCEPTED by the owner on 2026-11-19 (Beijing time)**, checkpoint `df11fc6` on branch `claude/exciting-knuth-8z3v7p` (unmerged at Batch 1 acceptance; report `docs/engineering/M03_BATCH1_REPORT.md`). **Batch 2 (T4–T5) FORMALLY ACCEPTED by the owner on 2026-11-19 (Beijing time)**, checkpoint `25e8268` (report `docs/engineering/M03_BATCH2_REPORT.md`). M03 Windows owner tests **W1–W13 PASSED** (owner-operated and owner-reported, 2026-11-19 Beijing time, in an owner-authorized isolated M03 sandbox plus a disposable scratch migration rehearsal; WIN-M03-EVID, `docs/engineering/M03_IMPLEMENTATION_REPORT.md` §11a); bilingual 375/1280 px visual coverage PASSED (owner-confirmed). **Batch 3 (T6–T8) FORMALLY ACCEPTED by the owner on 2026-11-19 (Beijing time)**, checkpoint `519886f` (tested application code `4b0142d`; T6 `189f2aa`, T7 `cc782e6`, review fix `0a06629`, T8 `1a372d4`, owner-review correction `cc5d808`/`4b0142d`; report `docs/engineering/M03_IMPLEMENTATION_REPORT.md`; ACC-M03-B3). Accepted limitations L1–L11 remain unresolved/as documented. The original Windows M02 installation and its safety backup are preserved and NOT migrated; upgrading it to fixture-v3 remains PENDING SEPARATE OWNER AUTHORIZATION. Independent human review NOT PERFORMED (optional under CR-004). **M03 FORMALLY ACCEPTED by the project owner on 2026-11-19 (Beijing time)**, accepted documentation checkpoint `98c370a`, tested code `4b0142d` (ACC-M03). This is not production readiness or security certification; limitations L1–L11 remain accepted and unresolved; M03 MERGED into `main` via PR #6 (merge `0de9318`; MERGE-M03). **M04 design decisions OD-M4-1…16 APPROVED** by owner (2026-11-19; OD-M4-ALL; `docs/engineering/M04_PLAN.md` Revision 2; CR-005 M04-only). **M04 Batch 1 (T0–T2) FORMALLY ACCEPTED by the project owner 2026-11-20 (Beijing time)** (ACC-M04-B1; tested code `f0b42e4`, original report `df96abf`; D1–D4 explicitly approved; unresolved B1-L1–B1-L5 acknowledged and accepted; CI `44566976848` all three jobs passed, 795 unit/integration and 114 browser tests). **M04 Batch 2 (T3–T4) FORMALLY ACCEPTED by the owner 2026-11-20 (Beijing time)** (`ACC-M04-B2`; tested code `ccebaf8`, report `43ce611`, CI `44574663852` all three jobs PASS; B2-C1–B2-C4 approved, unresolved B2-L1–B2-L4 acknowledged). **M04 milestone as a whole NOT YET ACCEPTED. Batch 3 (T5–T7), PR, merge, deployment, M05+ and any original Windows M02 installation/database/external-backup operation NOT AUTHORIZED.** Separate owner approval required before any further implementation. Plan: `docs/engineering/M03_PLAN.md`. do not start merged M03 code against the owner's original fixture-v2 M02 database without a separately authorized upgrade; do not start M04 implementation, open new PRs, deploy, or upgrade any Windows database without separate explicit owner authorization; acceptance of one batch never authorizes the next or any database operation. Never touch the owner's Windows database. Do not write or change code beyond explicitly authorized tasks.
- D4 independent human review: CR-003 is M02-only (not performed), CR-004 is M03-only (not performed), and **CR-005 is independently approved for M04 only**: human review recommended but optional, without weakening automated security/privacy/negative tests, Linux/Windows CI, AI-assisted reviews with limitations, isolated owner Windows W1–W10 or final explicit owner acceptance. None applies automatically to M05+. **M06: CR-006 does not apply; OD-M6-13 makes a targeted independent human review mandatory after Batch 2.**
- **D4 / M06 update (CR-008, 2026-11-24):** The immediately preceding historical D4 bullet records the earlier OD-M6-13 gate. For **M06 classroom acceptance only**, CR-008 now makes independent human review recommended rather than mandatory; **no such review occurred**. Human security/privacy review remains mandatory before any real public release, real users, real payments or genuine sensitive data. CR-007 was not activated. **INDEPENDENT HUMAN REVIEW NOT PERFORMED — OPTIONAL FOR CLASSROOM PROTOTYPE UNDER CR-008 — REQUIRED BEFORE REAL PUBLIC LAUNCH.**

## M04 Batches 1 and 2 formally accepted — Batch 3 (T5–T7) authorized only (AUTH-M04-B3)

**AUTH-M04-B3 (2026-11-20, Beijing time): following ACC-M04-B2, the owner explicitly AUTHORIZED M04 Batch 3 (T5–T7) ONLY** against accepted Batch 2 code `ccebaf8` (M04_PLAN.md Revision 2, OD-M4-1…16 unchanged): T5 C01/C02/C03/C05 frontend, role-aware 发现, bilingual copy, responsive layouts, static SVG district schematic, safe states, read-only profiles, genuinely disabled M05 controls; T6 Playwright tests (both languages, 375/1280 px) and reviewable screenshots; T7 implementation report, security notes, AI-assisted code and security reviews, limitations, Linux/Windows CI evidence and the isolated Windows W1–W10 checklist for later owner execution. **Batch 3 is authorized, NOT accepted; M04 is NOT accepted.** Schema, fixture, domain-permission and backend-API changes without owner approval, new dependencies, PR, merge, deployment, M05, and any access to the original Windows M02 installation, database or backups remain NOT AUTHORIZED.

**AUTH-M04-B2 (2026-11-20, Beijing time): following ACC-M04-B1, the owner explicitly AUTHORIZED M04 Batch 2 (T3–T4) ONLY** against accepted documentation checkpoint `91a3d53` and accepted Batch 1 code `f0b42e4` (M04_PLAN.md Revision 2; D1–D4 approved; B1-L1–B1-L5 accepted, unresolved): T3 restricted discovery APIs `GET /api/discover/orders` and `GET /api/discover/orders/:ref`; T4 read-only profile APIs `GET /api/companions`, `GET /api/companions/:profileId`, `GET /api/me/companion-profile` and server-derived `discovery` on `GET /api/me`; with integration, negative and privacy tests and a Batch 2 report. **Batch 2 is formally accepted by the owner on 2026-11-20 (ACC-M04-B2), following its earlier authorization. Batch 3 (T5–T7: C01/C02/C03/C05 UI, navigation, new Playwright tests, close-out), M05+, schema/fixture changes (absent a documented blocker), any PR/merge/deployment, migrations of persistent user databases, and any access to the original Windows M02 installation, database or backups remain NOT AUTHORIZED.**

**AUTH-M04-B1 (2026-11-19, Beijing time): the owner explicitly AUTHORIZED M04 Batch 1 (T0–T2) ONLY** against approved design checkpoint `9948a8a` (M04_PLAN.md Revision 2): T0 authorization docs; T1 pure domain logic (discovery eligibility, structured-only order projections, read-only profile projections with distinct public aliases, filters, expiry) with unit tests; T2 fixture-v4 (`companion_profiles`, opaque `order_refs`, exactly three vetted published orders), verified v3→v4 backup/migration, reset/rollback/preservation tests, bounded regression-test edits. **Batch 2 (T3–T4), Batch 3 (T5–T7), M05+, any PR/merge/deployment, and any access to or migration of the original Windows M02 installation or its backups remain NOT AUTHORIZED.** Batch 1 was completed, independently reviewed, and FORMALLY ACCEPTED on 2026-11-20 (ACC-M04-B1); this historical AUTH-M04-B1 paragraph records the earlier authorization.

Read `docs/engineering/M04_PLAN.md` Revision 2 and `OD-M4-ALL` / `CR-005` in `docs/master/09_DECISION_LOG.md`. Key binding choices: structured-only discovery with **no raw order descriptions even C03**; read-only companion profiles with curated public aliases distinct from persona names; three new vetted fictitious published fixture orders only when separately authorized to code; flexible-window expiry at morning/afternoon band end; genuinely disabled, labelled M05 buttons; independent human review optional **for M04 only**. The design sign-off itself authorized nothing; Batch 1 is authorized only by AUTH-M04-B1 (migration code and tests on disposable databases only). Do not touch original Windows M02 installation or backups.

## Read order
1. `docs/CURRENT_DECISIONS_2026-11-17.md` (newest approved platform/scope clarification)
2. `docs/master/00_README.md`, `docs/master/01_CHARTER_SCOPE.md`, `docs/master/02_REQUIREMENTS.md`
3. `docs/master/09_DECISION_LOG.md`, `docs/master/05_ACCEPTANCE_TESTS.md`, `docs/master/06_GUARDRAILS.md`
4. `docs/design/` and `docs/engineering/` as relevant (M01 status: `docs/engineering/M01_IMPLEMENTATION_REPORT.md`, `M01_SECURITY_NOTES.md`)

## Authority and safety
- Explicit approved PRs and later user-confirmed clarifications outrank design/architecture proposals. Preserve PR-001..PR-049.
- Goal is a mobile-first **browser-based classroom demo**, not a native WeChat Mini Program; a WeChat Mini Program is the intended first commercial distribution channel (whether it increases consumer trust is a research hypothesis).
- Synthetic data only; no public deployment, actual users, real identities, visits, SMS/email, live payments, or emergency alerts.
- Never implement role-based access solely by hiding UI elements. Separate manager authorization, recipient's visit consent and photo consent.
- Mark hypotheses / draft parameters as PROPOSED rather than quietly adopting them.
- For planning, identify exact PR references, unresolved decisions and proposed acceptance checks.
- Keep work small, reviewable and reversible. Tests and version control will be mandatory once coding is approved.

## Skills
User says installed: Karpathy, Octopus, Superpowers, I Have ADHD. First inspect `/skills` or local skill manifests and report their actual names/versions; do not guess which Octopus or activate every skill. Use planning-oriented skill(s) selectively, subject to the no-code gate.

## M00 deliverable
Return a compact M00 decision sheet listing already-confirmed items, unresolved design gates, recommended choices (clearly labeled), consequences for M01, and a concrete testable M01 proposal. Do not write any app code, run installs or start a server.
