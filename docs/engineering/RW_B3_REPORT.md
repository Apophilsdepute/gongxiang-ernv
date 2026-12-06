# RW-B3 report — EXT-003 presentation dataset (AUTH-RW-B3, 2026-12-06, Beijing time)

**Status: implemented and verified at `8017baa` (`8017baa891c126f12f5a46528b20b859a2bef752`); presented for ACC-RW-B3; NOT accepted.** Scope and plan: `docs/engineering/RW_B3_T0.md` (recorded before implementation). Fictional classroom prototype only.

## 1. What was delivered

- **The builder** (`src/presentation/dataset.ts`):
  - It drives the application **only through its public HTTP API**, with one session per persona (OPS login and persona switch), the ordinary generation and viewer binding, and the OPS demo clock (forward only).
  - It imports nothing from the store or `node:sqlite`; a test checks this. It therefore cannot write rows, fabricate journal grants, change balances or bypass a guard.
  - Every step's HTTP status is checked, and any refusal stops the build.
- **The command** (`src/presentation/cli.ts`; a two-phase marker, `building` then `complete`; `npm run presentation:build` and `npm run presentation:serve`):
  - Both use only `<project>/data-presentation`.
  - `build` refuses a non-empty directory that lacks its marker file, and refuses an ordinary configuration. It runs in-process with no listening socket and a one-time operator passcode of its own.
  - A rebuild starts with the **ordinary OPS reset**.
  - `serve` is the ordinary server, loopback only, on port 8803 by default.
- **Labels, in presentation mode only** (`GET /api/demo-info`, a public boolean that the ordinary server answers `false`):
  - a banner on 演示入口 and 演示控制台: what the database is, and which parts are simulated;
  - on the referral card, the **S1-b journey** as a static, labelled illustration: "演示 · 推荐流程示意（不是真实功能）", three steps, and the statement that nothing happens and nothing is paid. It contains no control.
- **No change** to fixture-v11, the schema, migrations, the reset, any rule or guard, checkout, payment, referral registration or the mascot art. No accepted test was edited.

## 2. The dataset (two Beijing weeks after the build day)

| Scenario | Content |
|---|---|
| S1 | **Ten completed visits** with 晨光同学 (小陈), weekdays at 15:00 for 90 minutes. Five by 王阿姨 for herself (public park, Haidian); five by 李女士 for the accountless 李奶奶 (home, Xicheng; her consents through the OPS simulated channel). Every visit is closed by the requester's confirmation; ten `payout` settlements |
| S2 | 9 posts, 15 comments and 3 likes by 王阿姨, 李女士, 小陈, 小周 and 小林, on visit days |
| S3 | The ordinary `/api/rewards/sync` per persona |
| S4 | 王阿姨 and 李女士 each buy a ¥5 coupon (shown with its minimum spend and its own expiry). 小陈 buys and wears the flower and sets the shell as his goal. 小周 hides his level badge |
| S5 | The S1-b referral journey: a labelled panel, no data |

**Outcomes** (identical on every build; the test pins them):

| Persona | Points | Growth | Level | Items |
|---|---|---|---|---|
| 王阿姨 | 22 | 272 | 1 | one ¥5 coupon |
| 李女士 | 19 | 269 | 1 | one ¥5 coupon |
| 小陈 | 272 | 472 (28 short of level 2) | 1 | the flower, worn; goal: shell |
| 小周 | 86 | 86 | 1 | badge hidden |
| 小林 | 76 | 76 | 1 | — |

- 小陈's journal: `first_settled` + 9 × `settled`, the 5 and 10 milestones, 2 weeks, `first_post` + 1 `post`, 4 comments, 1 cosmetic purchase.
- Every balance equals its journal sum. The builder checks this through the API; the test also checks it in the database.

**Functional vs simulated** (also in the builder's summary and on the banner):

- **Functional:** bookings, visits and settlements; community content; points earned by reconciliation; purchases with earned points.
- **Simulated:** payments (mock ledger); 李奶奶's consents (OPS channel); the demo clock; the referral journey.

## 3. Verification

| Check | Result |
|---|---|
| Typecheck, build, `npm audit` | pass; 0 vulnerabilities |
| New dataset tests (`tests/integration/rw-b3-presentation.test.ts`) | **11/11** |
| New label tests (`tests/e2e/rw-b3.spec.ts`; zh and en × 375 and 1280) | **8/8** |
| Full Vitest | **2626/2626** (147 files: the accepted 2615 + 11 new) |
| Full Playwright | **516/516** (the accepted 508 + 8 new; 14.9 min) |

What the dataset tests show:

- **Isolation:** the build creates only `<root>/data-presentation`; `<root>/data` is never created.
- **Refusals:** a foreign non-empty directory and an ordinary configuration are refused, and nothing changes.
- **Coherence:** the database reopens, which runs the integrity check and every coherence check (M07–rewards). There are ten payout settlements and ten positive payouts. Every journal row traces to its real source row and the right party; balances and growth equal the journal sums; no account outside the seeded personas appears.
- **Safeguards:** a purchase beyond the balance is refused with `insufficient_points`, and every table is unchanged.
- **Failed build:** a request refused part-way (an injected HTTP 500 at the third check-in) stops the build and leaves the marker `building`. The next build of that directory resets first and completes; `serve` refuses anything but a `complete` marker.
- **Repeatability:** a second build in another root, and an in-place rebuild, give the identical summary.
- **Reset:** the ordinary OPS reset makes every managed table equal to a fresh fixture-v11 (checked as different first) and returns the demo clock to 0/0.
- **Labels:** `/api/demo-info` is false on the ordinary server and true only in the presentation configuration (port 8803, `<root>/data-presentation`, loopback).
- **Migration:** no migration code changed; the accepted migration tests run unchanged in the full suite.

**Finding during verification:** the accepted `i18n.test.ts` caught Chinese text (李奶奶) in the English banner. The **string** was corrected; the test was not changed.

**Real commands** (in this container, not the owner's machine): `npm run presentation:build` created `data-presentation/` (`demo.sqlite` and the marker) in about 1.2 s. `presentation:serve` answered `{"presentation_dataset":true}` and fixture-v11 on 127.0.0.1:8803. An in-place rebuild succeeded. `data/` did not exist before and was not created. The directory was then deleted.

### 3.1 Full suites

The full Playwright run preceded the two-phase marker change (the `building` → `complete` marker in `src/presentation/cli.ts` and its test). That change touches no client, server route or accepted code; the dataset tests and the full Vitest suite ran after it. The hosted CI result on the pushed commits is recorded separately and is not rerun.

## 4. Demonstration instructions (owner, Windows)

Use a **new** folder. Do not touch any original installation, any earlier sandbox, any `data\` folder or any backup.

1. `Test-Path C:\gx-rwb3-present` must print `False`.
2. Clone and check out the tested commit:
   - `git clone https://github.com/Apophilsdepute/gongxiang-ernv.git C:\gx-rwb3-present`, then `cd C:\gx-rwb3-present`;
   - `git fetch origin claude/lucid-ramanujan-fy4zfd`, then `git checkout --detach 8017baa891c126f12f5a46528b20b859a2bef752`, then `git rev-parse HEAD`.
3. Create `.env.local` as in the RW-B2 checklist (step 4), but with `PORT=8803` and a new sandbox-only passcode.
4. `npm ci`, then `npm.cmd run build`.
5. `npm.cmd run presentation:build`.
   - It prints the summary (§2) and creates `C:\gx-rwb3-present\data-presentation`.
   - It never creates or opens `data\`.
6. `npm.cmd run presentation:serve`. It prints `http://127.0.0.1:8803`; open that address.
7. What to show:
   - 演示入口 and 演示控制台 carry the presentation banner.
   - As 小陈: 我的 → 奖励 shows 272 points, 472 growth, "28 to level 2", the flower worn, the shell goal, and the referral card with the labelled journey.
   - As 王阿姨 or 李女士: the coupon wallet shows one ¥5 coupon with its minimum spend.
   - 社区 shows the posts and comments.
   - 预约 shows the completed visits.
8. **Rebuild** (for example the morning of the presentation): stop the server, then run step 5 again. It resets first. The dates move to the two weeks after that day; the content and outcomes are the same.
9. **Return to the standard demo:** the ordinary reset in 演示控制台, or stop `presentation:serve` and use `npm start` (it uses `data\`, untouched).

## 5. Limitations

- **L-RW-B3-1:** the population is the seeded personas only. A wider population needs EXT-002 account creation, which is not authorized.
- **L-RW-B3-2:** calendar dates depend on the build day (two weeks from the next Monday). After a build the demo clock stays about two weeks ahead of the real date, and moves on with real time.
- **L-RW-B3-3:** the builder relies on the in-memory community rate limits, which use real time. Each persona's volume stays far below them, so a build cannot hit them, but a second build immediately in the same server process is not supported. The command line always starts a new process.
- **L-RW-B3-4:** the label tests answer `/api/demo-info` on the browser side. The server flag itself is tested in Vitest.
- **L-RW-B3-5:** no expired coupon, M10 review or favourite is included (OD-RW-B3-1 and OD-RW-B3-2).

## 6. Decisions for the owner (ACC-RW-B3)

- Accept or reject RW-B3 as delivered (§1–§3).
- **OD-RW-B3-1:** add M10 reviews and favourites to the dataset? (Not built.)
- **OD-RW-B3-2:** show an expired coupon? It needs about 91 demo days.
- **OD-RW-B3-3:** run §4 on Windows before the presentation, as owner evidence? (Not required by AUTH-RW-B3.)

Still binding and unchanged: FC-B2-1, N51, L-M8-16, the eighth failure, CR-012, CR-013, L-RW-1…8, REWARD-001…013 and all inherited limitations (`CONCURRENCY_INVENTORY.md`). **Not authorized:** comprehensive visual integration, a final merge, deployment.
