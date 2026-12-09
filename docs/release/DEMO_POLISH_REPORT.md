# AUTH-DEMO-POLISH — demonstration quality pass (candidate report)

**Status: implemented and verified locally; committed on `claude/funny-mendel-seigo3`; NOT pushed, NOT deployed.** The accepted presenter release `1b98db6`, its offline package and `C:\qzz-classroom` are untouched; the new packages install into **new** folders only.

Candidate commit: see §9 (the packages carry it in `RELEASE.txt`).

## 1. What changed, in one paragraph

A separate **demonstration enrichment layer** (`src/demo/`) now runs after the unchanged presentation dataset, in both the presenter build (`npm run presentation:build`) and the audience build (`npm run audience:build`). It provisions 38 fictional NPC accounts with exactly the row shapes the fixture already uses (no schema change), then drives every post, comment, like, follow, message request, conversation, open request and rewards purchase through the app's own public API, one ordinary session per person, with every authorization, screening, coherence, rate and rewards rule in force. The demo clock moves forward only, through the ordinary OPS clock, so activity is spread over about 41 simulated hours. The accepted dataset alone is still available as `node src/presentation/cli.ts build-plain`. Visual corrections: the desktop messaging scrollbar, the wardrobe copy and slot symbols, the district schematic, and tinted initial avatars.

## 2. Dataset counts (presenter build; reopened through every integrity and coherence check)

| | Before (accepted dataset) | After (enriched) | Target |
|---|---:|---:|---|
| Ordinary accounts (no role grant) | 5 | 43 | 35–45 |
| Listed student companion profiles | 2 | 18 | 15–20 |
| Recipients (elders and relatives) | 2 | 19 | varied |
| Open requests visible in 发现 (as 小陈) | 0 (all dated before the demo clock) | 24 | 20–25 |
| Posts (all states; visible) | 19 (fixture incl. held/removed) | 64 | 50–60 visible |
| Comments | 20 | 113 | 100–150 |
| Likes | 9 | 252 | 200–300 |
| Follows | 4 | 24 | — |
| Social conversations (accepted + pending) | 2 | 35 (33 + 2 pending) | 25–35 |
| Messages | 9 | 213 | 200–300 |
| Bookings / settlements / released reviews | 10 / 10 / 8 | 10 / 10 / 8 (identical states) | preserved |

The audience build has the same population plus its own 7 requests and welcome post (31 open requests).

Discovery (after build and again after a restart): 24 open requests; area counts 海淀 12, 西城 4, 东城 2, 朝阳 3, 丰台 3; the list, every district filter and the map bubbles agree; dates 3–24 days after the demo time at build. 18 companions are listed by display name (the internal alias never appears).

## 3. Issues and status

| # | Issue (owner inspection) | Status |
|---|---|---|
| 1 | Community underpopulated | **Done.** 38 NPCs; 45 new posts with uneven engagement, replies and likes from distinct people. |
| 2 | NPC personalities | **Done.** Retired teachers, a postman, a mahjong regular, a Peking-opera fan, busy family members, students into chess, photography, calligraphy, cooking, volunteering. Natural Chinese, no marketing language; nothing describes a real person or event. |
| 3 | Missing avatars (李女士, 王阿姨) | **Not possible with approved assets.** No approved portrait exists for either (VI-4: 王阿姨's face reference is restricted to identity continuity; none exists for 李女士). The private photo banks are not in this environment, and no unlicensed or generated face was introduced. **Mitigation:** every initial avatar now has a stable per-name tint (colour only). Shortage recorded (§6). |
| 4 | Geometric post illustrations (cooking class) | **Not possible with approved assets.** No approved photograph exists for the cooking, ginkgo, calligraphy or square-dance catalogue items; they keep their labelled SVG. The approved lakeside photograph is used naturally on two NPC posts. Shortage recorded (§6). |
| 5 | Messages | **Done.** 33 conversations (204 messages) unfolding a quarter-hour per line; every principal persona has 2–6 conversations; 2 pending requests (to 小陈 and an NPC). NPCs never reply after the build; no chatbot. |
| 6 | Desktop messaging horizontal scrollbar | **Fixed.** Cause: the chip row's −4 px side margins inside the scrolling list column (scrollWidth 384 > 380). One scoped CSS rule. |
| 7 | Discovery empty in the presenter | **Fixed.** 24 open requests from NPC elders and family members, Haidian-heavy, varied categories (all six), prices ¥50–150, fixed and flexible schedules; student service areas cover them. |
| 8 | Wardrobe | **Partly done.** Obsolete "visual integration later" copy replaced in both languages; slot symbols (occupied slots solid, empty faded); 小陈 owns and wears the flower and the scarf, bought with earned points through the ordinary shop. **Blocked:** a mascot preview *inside* the wardrobe contradicts the accepted D-VI-3C-1 assertions (`vi3c-rewards.spec.ts:153–154, 174`, `rw.spec.ts:165`: no character or image in the wardrobe). Editing accepted tests needs explicit owner authorization, so it was not done. The animated mascot stays on the rewards overview. No accessory artwork exists, so nothing is drawn on the character. |
| 9 | Map | **Fallback.** `beijing.tianditu.gov.cn` and `bzdt.ch.mnr.gov.cn` are unreachable from this environment (DNS refused by the network policy), so the terms could not be verified and no standard map was used. The rectangles are replaced by simplified district outlines in roughly the right relative positions, with a north marker and the caption 「北京城区示意图 · 仅示意相对位置，非真实边界或比例，非标准地图」. Filtering and dynamic counts unchanged. 高德 not prepared (needs credentials; not authorized). |

## 4. Safeguards (unchanged and tested)

- **NPCs:** no `role_grants` row; simulated verification only (`demo-enrichment-simulated`); manager authorizations `demo_simulation`; deterministic ids `p-n-…`. They never act after the build.
- **Audience instance:** visitor provisioning, admission, the account cap and session isolation are unchanged. The audience gate admits only `p-v-` visitor accounts, so nobody can act as an NPC. Visitor names avoid NPC names (`namesInUse`).
- **Paths:** every write goes through the public API with the bound-write generation and viewer checks. Screening never held a post, every request published, and every outcome is checked; the build stops on any refusal.
- **Unchanged:** schema, fixture-v11, migrations, prices, thresholds, ownership and equip logic, discovery eligibility, the mascot artwork and runtime.

## 5. Verification

See §8 for the final numbers.

## 6. Remaining limitations and asset shortages

- No approved portraits for 王阿姨, 李女士, 李奶奶, the staff or any NPC: all use tinted initials.
- No approved photographs for the cooking, ginkgo, calligraphy and square-dance items, or for the six wardrobe accessories.
- The wardrobe mascot preview needs an owner decision to amend the D-VI-3C-1 assertions (listed in §3, item 8).
- Standard map: blocked by network access; owner decision on hosts or a manually supplied, licence-verified image.
- Open requests are dated 3–24 days after the build's demo time. **Rebuild no earlier than 2 days before the presentation.** The audience seed's own requests are 1–7 days ahead.
- Seeded content is frozen; the walkthrough figures for 小陈 differ from the accepted dataset (he has earned more points, then bought the scarf: balance 31, growth 531).

## 7. Installation and rollback

**Presenter (Windows):** use the offline package `qzz-classroom-polish-<SHA>.zip`. Check its SHA-256 (§9), then extract it into a **new** folder:

```powershell
Test-Path C:\qzz-classroom-polish                     # must print False
Get-FileHash .\qzz-classroom-polish-<SHA>.zip -Algorithm SHA256
Expand-Archive .\qzz-classroom-polish-<SHA>.zip -DestinationPath C:\qzz-classroom-polish
```

Then follow `CLASSROOM_RELEASE.md` §3–§4 inside that folder. Use a different port (`PORT=8804` in `.env.local`) if the accepted release may run at the same time.

**Audience (VM):** use `qzz-audience-polish-<SHA>.zip` in place of the git checkout, and follow `AUDIENCE_RUNBOOK.md`.

**Rollback:** stop the candidate and start `C:\qzz-classroom` (accepted release `1b98db6`, untouched), or reinstall the accepted offline package. No schema changed and nothing migrates.

## 8. Test results

Focused, during the work:

- Vitest `audience` + `audience-interactions` 24/24; `demo-enrichment` + `rw-b3-presentation` 24/24.
- Playwright `rw`, `vi3c-rewards`, `vi2c-messaging`, `vi4r-responsive`: 114 passed, 14 skipped by design.
- Playwright `m04`, `vi2b-discovery`, `vi4-photos`, `vi4r-responsive`, `vi5-polish`, `vi2c-messaging`, `m09`: 224 passed, 20 skipped by design.
- New `demo-polish.spec.ts`: 14 passed, 2 skipped (single-project checks).
- Mutation check: removing the messaging split-list rule makes the scrollbar test fail (384 > 380, 2 failures); the rule was restored.

Consolidated regression (one run on the final code, after a container restart interrupted the first attempt):

- typecheck OK; production build OK; `npm audit --omit=dev` 0 vulnerabilities;
- Vitest **2696/2696** (156 files; 2692 accepted + 4 new);
- Playwright **984 passed, 22 skipped by design** (1006; 970 accepted + 14 new), 22.5 min.

No accepted test was edited. Physical-device, projector and Beijing-network checks are not claimed.

## 9. Candidate and packages

- Branch `claude/funny-mendel-seigo3`, local only (not pushed). Application code as of `2660561`; the packages are built from the documentation commit that adds this section, and their SHA-256 values are recorded in the next commit and in `CLAUDE.md`.
- Packages (in `release-packages/`, not committed): `qzz-classroom-polish-<sha>.zip` (presenter) and `qzz-audience-polish-<sha>.zip` (audience), each with `RELEASE.txt` and production dependencies; no data folder and no secrets.
- Fallbacks unchanged: presenter release `1b98db6`, its archive `qzz-classroom-6d6157b.zip` lineage, and `C:\qzz-classroom`.

**Packages built from `b4f9ba2`** (verified from a fresh extraction without `npm ci`: dataset build, serve, discovery 24 open requests with area counts summing to the total and matching the filters, 18 companions, populated inboxes, 小陈 with scarf and flower equipped):

| Package | SHA-256 |
|---|---|
| `qzz-classroom-polish-b4f9ba2.zip` (presenter) | `1d6bd171703c04cf47b3aa972c0148af52b897d6fd3a8735a60f042dc6017289` |
| `qzz-audience-polish-b4f9ba2.zip` (audience) | `d57d86d05cb38b7e814e434e6e413ddc3d16d98e5f3813533621840f05ff1d85` |

About 300 MB each, almost entirely the walkthrough media under `docs/`.
