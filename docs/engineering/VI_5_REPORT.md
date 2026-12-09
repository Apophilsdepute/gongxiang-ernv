# VI-5 report and release-readiness review — final polish and consolidated QA (AUTH-VI-5, 2026-12-09, Beijing time)

**Status: implemented and verified locally (commits after `87f449a`, listed in §11); committed locally, NOT pushed; stopped for ACC-VI-5 and the classroom deployment authorization.** Fictional classroom prototype only. No merge, no deployment, no rerun or dispatch. Physical-device verification has **not** been performed (checklist: `VI_5_DEVICE_CHECKLIST.md`).

## 1. What changed

All changes are client presentation, the presentation builder's ordinary-API steps, and new tests. No server, store, schema, fixture, migration, media-route, authorization, consent, payment, moderation or restriction rule changed. No accepted test was edited.

| Area | Change |
|---|---|
| English number agreement | `translate` understands `{n\|one\|other}`; 14 English strings corrected ("1 like", "2 likes", "1 day", "1 pt"). Chinese unchanged |
| Stale milestone wording (VI5-2E-6) | `rcp.canAct`, `comp.own.readOnly`, `family.distinct` no longer name M03/M04/M07. Four unused keys still contain milestone names; they are never rendered (a test lists them) |
| Desktop sidebar | The approved app icon (`icon-192.png`, already committed and hash-tested) beside 青助助 · 两代一带, as a decorative background |
| Desktop whitespace | 我的: the closing verification card spans the width with its rows in two columns, instead of a half-empty row |
| Media authorization list | Each detail of an authorization on its own line (the name, the types and scope, the status had run together) |
| Disabled-control explanations | Media authorization: a visible reason, linked by `aria-describedby`, while 授权（模拟） is disabled. The reserved 奖励 notification chip: a tooltip (the visible link below it already explains) |
| Readability | Level badges 12 → 13 px (the metadata minimum) |
| Dialog (a VI-4R defect shown by hosted CI) | The 发布 dialog moves focus in before its first paint and closes on Escape wherever focus is (§3) |
| Presentation dataset | S7: 小陈 accepts 小林's seeded message request; six short fictional messages in two social threads, sent through the ordinary messaging API. The summary and every reward outcome are unchanged (messages earn nothing) |

## 2. Tests

- `tests/unit/vi5-plural.test.ts` (4): singular and plural selection; unknown variables untouched; every plural form also substitutes its number; no rendered string names a development milestone.
- `tests/e2e/vi5-polish.spec.ts` (3 × zh/en, desktop project, own viewports): the sidebar icon (loaded, beside the name, absent from the mobile bar, not an image element); the 我的 verification card; Escape closes the publishing dialog with focus outside it and returns focus to 发布.
- **Detection:** the Escape test fails on the previous dialog code (the dialog stays open, the CI symptom) and passes after the correction; 40/40 across five repeats with the accepted VI-4R publishing test.

## 3. Findings and corrections during VI-5 (kept in the record)

1. **Hosted CI `48317812901`** (the authorized push of `87f449a`, attempt 1): **failure.** Windows unit 2664/2664 passed; smoke skipped on push; Linux audit 0 and Vitest 2664/2664, but **Playwright 946/948**: `vi4r-responsive.spec.ts:88` (zh and en, desktop), "Escape closes and returns focus": the dialog stayed open.
   - **Cause (reproduced):** focus moved into the dialog in a deferred effect, and Escape was handled only inside the dialog. An Escape before the effect ran never reached the handler. Locally the same test failed once in a focused run and passed on repetition.
   - **Correction:** `PublishSheet.tsx` only (§1). No test changed. Not rerun on CI.
   - This is a genuine VI-4R regression, distinct from the fifteen hosted Windows failures.
2. **First full local Playwright run (VI-5 code before the corrections): 948 passed, 4 failed, 18 skipped.** The accepted `rw.spec.ts:165` (B5 wardrobe, zh/en × mobile/desktop) requires no `<img>` on the wardrobe screen; the new sidebar icon was an `<img>` (hidden by CSS on mobile, but present). Corrected in the code (a decorative background), not in the test.
3. **QA sweep** (a read-only script over 60 routes per width, zh at 320/375/768/1280 px, then zh at 320/375 again on the rebuilt dataset): **no horizontal overflow, no broken image** on any route. Findings and their disposition:
   - 12 px level badges → corrected;
   - disabled 授权（模拟） without a reason → corrected; disabled 奖励 chip → tooltip;
   - disabled 发表评论 while the comment box is empty: kept (the placeholder says what to do; it enables on the first character);
   - "未读" reported as clipped: the screen-reader-only label, hidden on purpose;
   - a 404 on a companion's booking page: the M10 rebook read answers 404 to anyone but the requester by design, and the client then hides the entry. Not changed (a backend contract).
   - The sweep was stopped before the English pass; English layouts are covered by the full suite at 375 and 1280 px and by the VI-4R spec at 320–1920 px.

## 4. Verification (local, on the final code)

| Check | Result |
|---|---|
| Typecheck, build, `npm audit` | pass; 0 vulnerabilities |
| Vitest | **2668/2668** (153 files: the accepted 2664 + 4 new) |
| Playwright (consolidated full run, at `d342edc`) | **954 passed, 0 failed, 20 skipped by design** (974: the accepted 962 + 12 new; 14 + 6 desktop-only tests skip in the mobile project) |
| After the full run: one CSS rule separating the lines of a media authorization (§1) | `m09.spec.ts` + `vi5-polish.spec.ts` **50 passed**, 6 skipped |
| Presentation dataset (`rw-b3-presentation.test.ts`) | 20/20; outcomes unchanged (小陈 302 / 502 / level 2) |

## 5. VI-5 review items

| Item | Disposition |
|---|---|
| VI5-2D-1 neutral status icons | Unchanged from ACC-VI-2D (reviewed; no change made) |
| VI5-2D-2 payment processing feedback | Unchanged: while the simulated payment is pending, the confirm button reads the pending text and both dialog buttons are disabled (reviewed; adequate) |
| VI5-2D-3 uncertain outcomes | Distinct: the warning style (`notice warn`), never the green confirmation |
| VI5-2D-4 safety and emergency reachability | Unchanged; on desktop the booking page is a single 880 px column |
| VI5-2D-5 operator control order | Unchanged (D-VI-2D-R1) |
| VI5-2E-1…5 secondary screens | Swept at four widths: no overflow; the media-authorization explanation added |
| VI5-2E-6 stale wording | Corrected (§1) |
| VI5-3-1…6 mascot | Automated: once-mode endings, frequency, reduced motion and small screens are covered by the accepted VI-3 specs, which pass. **Playback on physical devices: NOT performed** (checklist §B) |
| Deferred: English map labels; booking-title timestamp; booking card order | Not changed (no data or contract change authorized) |
| Wardrobe artwork; higher-resolution avatars | Optional; not supplied. The honest placeholders stay |

## 6. Remaining limitations

- **Physical devices:** no phone, tablet, projector, screen-reader or virtual-keyboard check has been made (checklist).
- **Cross-browser:** only Chromium (headless shell 1243) locally and in CI.
- **Loopback only:** the server listens on 127.0.0.1 (fixed in code). A phone cannot reach it without a change that is not authorized; the classroom demonstration runs on one laptop.
- **Frozen fixture copy:** the fixture's own messages keep their （虚构） markers and older wording (checksum-bound).
- **Photography:** AI-generated and labelled; OD-M9-42 stays open.
- Every earlier limitation and decision stays as recorded (FC-B2-1, N51, L-M8-16, L-B2-2, the M05 exception, CR-012 open, OD-M9-42).

## 7. Historical Windows concurrency and timing findings — proposed classroom-release disposition

- **Record:** fifteen hosted Windows failures (`WINDOWS_CI_STABILIZATION_1.md` §6.3). Eleven are timeouts against explicit budgets, with no functional assertion failing. Three are concurrency assertion or exception findings: N51; L-M8-16 (×2); the M05 lock and FC-B2-1 payment HTTP 500. One is the path-separator defect, corrected in `cf4583b`. Since that correction, hosted Windows unit has passed on both pushes: `48280300338` and `48317812901`.
- **What they concern:** many parallel writers on one SQLite file under a slow, shared Windows runner. None has produced a wrong result in a single-user, sequential session. Their causes are not established.
- **Proposed disposition (for the owner; not decided here):**
  1. Accept them as known limitations **for the classroom release only**, on these conditions: one laptop; one operator at a time; loopback only; the presentation dataset rebuilt before class.
  2. Keep every finding open, and keep the requirement to resolve them before any multi-user, multi-device or real operation.
  3. No CI waiver: the next hosted run is recorded as it is.

## 8. Deployment requirements (classroom laptop)

- Windows 10/11 or macOS; **Node 24** (`engines`: ≥24.15 <25; the owner's verified version is 24.22.3); about 500 MB free; Chrome or Edge (current).
- A fresh clone of the accepted commit in a **new** folder. Do not reuse the earlier sandboxes or any original installation.
- `npm ci`, then `npm run build`.
- `.env.local`, created by the owner and never committed: `DEMO_MODE=1`, a new `OPERATOR_PASSCODE`, and optionally `PORT`.
- `npm run presentation:build`: it prints the summary and creates `data-presentation\` only.
- `npm run presentation:serve`: it serves on `http://127.0.0.1:8803`, loopback only.
- No internet is needed at runtime: no fonts, images or scripts are fetched from outside.

## 9. Recovery and rollback

- **During class:**
  - 演示控制台 → reset returns the database to fixture-v11. Then rebuild the dataset (`presentation:build`, about 2 s), and the walkthrough starts again.
  - If the page misbehaves, reload it. If the server stops, run `presentation:serve` again.
- **A damaged presentation folder:** stop the server and delete `data-presentation\` (it holds only `demo.sqlite` and the marker). Then run `presentation:build`. The ordinary `data\` folder is never touched.
- **Code rollback:** check out the previously accepted commit (`87f449a`, ACC-VI-4R, pushed) in the same folder, then run `npm ci`, `npm run build` and `presentation:build`. VI-5 changes no schema, so no database migration is involved either way.

## 10. Presentation walkthrough (about 10 minutes; 1280 px; zh, then 「English」)

1. **演示入口:** the fictional-data banner and the 演示 labels. Choose 小陈.
2. **社区:** the hero with 两代一带 and the mascot. The feed in columns.
   - The photo posts: tap 小陈's name on any of his posts. His profile lists only his five posts; the last two have photographs (the park walk with 王阿姨; tea with 李奶奶). The feed order is unchanged; on the feed itself they are near the end.
   - Like a post (the pop follows the server's confirmation).
3. **消息:** the inbox beside the open conversation with 小林 (the seeded request, accepted; four messages). Send a short message.
4. **我的 → 我的奖励:** Greeting plays once; then the level (社区探索家, level 2), 302 points, the flower worn and the shell goal. 积分商城 and 卡包.
5. Switch to **王阿姨** (演示控制台 → 切换虚拟角色):
   - 发现: 小陈's companion profile, with 4 public reviews and the 已收藏 heart;
   - 预约: five completed visits; a booking detail with the simulated payment and settlement labels.
6. **李女士:** 家属 → 李奶奶 (an accountless recipient; consents through the OPS simulated channel); her favourites for 李奶奶.
7. **Moderation:** 审核员 → 审核台: the queues and the restriction screens (empty is expected).
8. **English:** the language switch on the same screen. The text wraps; plurals read "1 like" and "2 likes".
9. **Reset** (optional, at the end): 演示控制台 → reset, then `presentation:build` before the next class.

## 11. Screenshots and commits

- Screenshots (`docs/engineering/vi5-screenshots/`, from the presentation dataset, zh and en): the desktop conversation split pane, 社区 with the sidebar icon, 我的 (full page), 小陈's profile, the 发布 dialog, and media authorization at 375 px (full page; the fixed bars appear once, mid-page, in a full-page capture).
- Local commits (not pushed): `a4060f0` (polish), `6b10eed` (the icon as a background), `d342edc` (the dialog correction), `c24230d` (the report draft), and the closing commit with this report, the screenshots and the status records.

## 12. ACC-VI-5 (owner, 2026-12-09)

- VI-5 accepted for the fictional classroom prototype. Preserved: `a4060f0`, `6b10eed`, `d342edc`, `c24230d`, `d79c27a`.
- Approved: the publishing-dialog correction, the sidebar branding, the populated conversation, the localization fixes and the final polish.
- Visual development is closed; features and design are frozen.
- The §7 disposition is adopted for the controlled classroom demonstration only. Every finding stays open.
- **Recorded, not changed (design freeze):** the wardrobe's temporary-placeholder note still says the final artwork comes "in the visual integration phase" (`rw.wear.placeholderNote`). It is accurate that no artwork exists. Its wording can be corrected if the owner asks.
- The classroom release continues in `docs/release/` (AUTH-CLASSROOM-RELEASE).
