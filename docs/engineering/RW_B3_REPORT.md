# RW-B3 report — EXT-003 presentation dataset (AUTH-RW-B3, 2026-12-06, Beijing time)

**Status: implemented at `8017baa` (`8017baa891c126f12f5a46528b20b859a2bef752`) and corrected under the RW-B3 checkpoint review (§7) at `7c05659` (`7c05659f2aa5388c0e74ad09c6702abec7b90e20`); presented for ACC-RW-B3; NOT accepted.** Scope and plan: `docs/engineering/RW_B3_T0.md` (recorded before implementation). Fictional classroom prototype only. Where this report and §7 differ, §7 and the tables below (updated for it) apply.

## 1. What was delivered

- **The builder** (`src/presentation/dataset.ts`):
  - It drives the application **only through its public HTTP API**, with one session per persona (OPS login and persona switch), the ordinary generation and viewer binding, and the OPS demo clock (forward only).
  - It imports nothing from the store or `node:sqlite`; a test checks this. It therefore cannot write rows, fabricate journal grants, change balances or bypass a guard.
  - Every step's HTTP status is checked, and any refusal stops the build.
- **The command** (`src/presentation/cli.ts`; a two-phase marker, `building` then `complete`; `npm run presentation:build` and `npm run presentation:serve`):
  - Both use only `<project>/data-presentation`.
  - `build` refuses an ordinary configuration and any directory that fails the safety check (§7.2). It runs in-process with no listening socket and a one-time operator passcode of its own.
  - A rebuild starts with the **ordinary OPS reset**.
  - `serve` runs the same safety check and needs a `complete` marker; it is then the ordinary server, loopback only, on port 8803 by default.
- **Labels, in presentation mode only** (`GET /api/demo-info`, a public boolean that the ordinary server answers `false`):
  - a banner on 演示入口 and 演示控制台: what the database is, and which parts are simulated;
  - on the referral card, the **S1-b journey** as a static, labelled illustration: "演示 · 推荐流程示意（不是真实功能）", three steps, and the statement that nothing happens and nothing is paid. It contains no control.
- **No change** to fixture-v11, the schema, migrations, the reset, any rule or guard, checkout, payment, referral registration or the mascot art. No accepted test was edited.

## 2. The dataset (two Beijing weeks after the build day)

| Scenario | Content |
|---|---|
| S1 | **Ten completed visits** with 晨光同学 (小陈), weekdays at 15:00 for 90 minutes. Five by 王阿姨 for herself (public park, Haidian); five by 李女士 for the accountless 李奶奶 (home, Xicheng; her consents through the OPS simulated channel). Every visit is closed by the requester's confirmation; ten `payout` settlements |
| S2 | 9 posts, 15 comments and 3 likes by 王阿姨, 李女士, 小陈, 小周 and 小林, on visit days |
| S2b | The operator moves the demo clock forward one day at a time into a **third** Beijing week; 小陈 posts once (an ordinary post, and that week's participation) |
| S6 | **M10:** double-blind reviews by both sides of four second-week visits (all released; the public projection shows 4 reviews: 5, 5, 5, 4 stars); 王阿姨 favourites 晨光同学, and 李女士 does so for 李奶奶 |
| S3 | The ordinary `/api/rewards/sync` per persona |
| S4 | 王阿姨 and 李女士 each buy a ¥5 coupon (shown with its minimum spend and its own expiry). 小陈 buys and wears the flower and sets the shell as his goal. 小周 hides his level badge |
| S5 | The S1-b referral journey: a labelled panel, no data |

**Outcomes** (identical on every build; the test pins them):

| Persona | Points | Growth | Level | Items |
|---|---|---|---|---|
| 王阿姨 | 22 | 272 | 1 | one ¥5 coupon |
| 李女士 | 19 | 269 | 1 | one ¥5 coupon |
| 小陈 | 302 | 502 | **2** (社区探索家) | the flower, worn; goal: shell |
| 小周 | 86 | 86 | 1 | badge hidden |
| 小林 | 76 | 76 | 1 | — |

- 小陈's journal: `first_settled` + 9 × `settled`, the 5 and 10 milestones, 3 weeks, `first_post` + 2 `post`, 4 comments, 1 cosmetic purchase. The third-week post adds 10 (post) + 20 (week) under the accepted schedule: no special grant, threshold or cap change.
- Totals: 10 visits, 10 posts, 15 comments, 3 likes, 8 reviews (4 public), 2 favourites. Reviews and favourites earn nothing under the accepted rules.
- Every balance equals its journal sum. The builder checks this through the API; the test also checks it in the database.

**Functional vs simulated** (also in the builder's summary and on the banner):

- **Functional:** bookings, visits and settlements; community content; M10 reviews and favourites; points earned by reconciliation; purchases with earned points.
- **Simulated:** payments (mock ledger); 李奶奶's consents (OPS channel); the demo clock; the referral journey.

## 3. Verification

| Check | Result |
|---|---|
| Typecheck, build, `npm audit` | pass; 0 vulnerabilities |
| New dataset tests (`tests/integration/rw-b3-presentation.test.ts`) | **20/20** (11 at `8017baa`; 9 directory-safety tests added in §7) |
| New label tests (`tests/e2e/rw-b3.spec.ts`; zh and en × 375 and 1280) | **8/8** |
| Full Vitest | **2635/2635** (147 files: the accepted 2615 + 20 new) |
| Full Playwright | **516/516** (the accepted 508 + 8 new) |

What the dataset tests show:

- **Isolation:** the build creates only `<root>/data-presentation`; `<root>/data` is never created.
- **Refusals:** a foreign non-empty directory, an ordinary configuration, and every unsafe directory in §7.2 are refused, and nothing changes.
- **Coherence:** the database reopens, which runs the integrity check and every coherence check (M07–rewards). There are ten payout settlements and ten positive payouts. Every journal row traces to its real source row and the right party; balances and growth equal the journal sums; no account outside the seeded personas appears.
- **Safeguards:** a purchase beyond the balance is refused with `insufficient_points`, and every table is unchanged.
- **Failed build:** a request refused part-way (an injected HTTP 500 at the first proposal, after the reset and logins) stops the build and leaves the marker `building`; `serve` refuses it. The next build of that directory resets first and completes, and `serve` then accepts it.
- **M10:** eight reviews, all released; two active favourites (in the database and through the API).
- **Repeatability:** a second build in another root, and an in-place rebuild, give the identical summary.
- **Reset:** the ordinary OPS reset makes every managed table equal to a fresh fixture-v11 (checked as different first) and returns the demo clock to 0/0.
- **Labels:** `/api/demo-info` is false on the ordinary server and true only in the presentation configuration (port 8803, `<root>/data-presentation`, loopback).
- **Migration:** no migration code changed; the accepted migration tests run unchanged in the full suite.

**Finding during verification:** the accepted `i18n.test.ts` caught Chinese text (李奶奶) in the English banner. The **string** was corrected; the test was not changed.

**Real commands** (in this container, not the owner's machine): `npm run presentation:build` created `data-presentation/` (`demo.sqlite` and the marker) in about 1.2 s. `presentation:serve` answered `{"presentation_dataset":true}` and fixture-v11 on 127.0.0.1:8803. An in-place rebuild succeeded. `data/` did not exist before and was not created. The directory was then deleted. After §7: `serve` with no dataset refused; the build printed 小陈 302 / 502 / level 2 and the public reviews; with `data-presentation` replaced by a link to another folder, `build` and `serve` both refused ("is a symbolic link or junction; nothing was changed") and the folder was unchanged.

### 3.1 Full suites and hosted CI

- The full suites in §3 ran on the corrected code `7c05659`.
- **Hosted push CI `47682222928` on `232fd4f` (code `8017baa`): failed.** Linux passed (Vitest 2626/2626, Playwright 516/516); smoke was skipped on push. Windows unit (job `146185678056`): **2624/2626**, 145/147 files, 804.77 s — the **tenth hosted Windows failure**, with two failed tests, **both timeouts, neither a functional assertion failure**:
  - the accepted `m08-migration.test.ts:213` ("a leftover, empty but differently shaped M08 table aborts the upgrade unchanged"): 21 870 ms against its 20 s budget (L-B2-2 class);
  - the new `rw-b3-presentation.test.ts:156` (the part-way failure test): 63 948 ms against its 60 s budget. It held a partial and a full build; single builds took 22–28 s on that runner.
- Recorded in `WINDOWS_CI_STABILIZATION_1.md` §6.3 item 10 and `CONCURRENCY_INVENTORY.md` §2. Every earlier concurrency finding stays separate. **No rerun; no timeout, worker or database-policy change.** The correction of the new test's design is in §7.4.

## 4. Physical Windows verification (owner; OD-RW-B3-3)

Proportionate: no repetition of the RW-B1 migration runbook or the RW-B2 browser checklist. Use a **new** folder. Do not touch any original installation, earlier sandbox, `data\` folder or backup. PowerShell; Node 24.

1. **Setup.** `Test-Path C:\gx-rwb3-present` prints `False`. Then:
   - `git clone https://github.com/Apophilsdepute/gongxiang-ernv.git C:\gx-rwb3-present`; `cd C:\gx-rwb3-present`;
   - `git fetch origin claude/lucid-ramanujan-fy4zfd`; `git checkout --detach 7c05659f2aa5388c0e74ad09c6702abec7b90e20`; `git rev-parse HEAD` prints that SHA;
   - create `.env.local` as in the RW-B2 checklist (step 4), with `PORT=8803` and a new sandbox-only passcode; `npm ci`.
2. **Suites.** `npm.cmd test` (the full Vitest suite, with the existing budgets): record the totals line. `npm.cmd run typecheck`; `npm.cmd run build`. Expected: Vitest 2635/2635; typecheck and build pass.
3. **Generation.** `npm.cmd run presentation:build`. Expected: it prints the summary and creates `C:\gx-rwb3-present\data-presentation` with exactly `demo.sqlite` and `PRESENTATION_DATASET.json`; `Test-Path C:\gx-rwb3-present\data` prints `False`.
4. **Populated states.** `npm.cmd run presentation:serve`; open `http://127.0.0.1:8803`.
   - 演示入口 and 演示控制台 show the presentation banner.
   - As 小陈: 我的 → 奖励 shows **302 points, 502 growth, level 2 (社区探索家)**, the flower worn, the shell goal, and the referral card with the labelled journey (no control in it).
   - As 王阿姨: the wallet shows one ¥5 coupon with its minimum spend; 预约 lists five completed visits; the favourites list shows 晨光同学. As 李女士: the same for 李奶奶.
   - 晨光同学's profile shows 4 public reviews. 社区 shows the 10 posts.
5. **Rebuild and ordinary reset.** Stop the server (Ctrl+C). Run step 3 again: it resets first and prints the same outcomes. Serve again; in 演示控制台 perform the ordinary reset: 小陈's rewards return to the fixture state (no flower, no goal, level 1), the presentation visits and posts are gone, and the banner remains (it is still the presentation folder). Rebuild with step 3 if the dataset is needed again.
6. **Directory isolation.** Stop the server. Then:
   - `Rename-Item data-presentation dp-moved`; `New-Item -ItemType Junction -Path data-presentation -Target C:\gx-rwb3-present\dp-moved`;
   - `npm.cmd run presentation:build` and `npm.cmd run presentation:serve` both print "symbolic link or junction; nothing was changed";
   - `Remove-Item data-presentation` (removes the junction only); `Rename-Item dp-moved data-presentation`.
   - `Set-Content data-presentation\notes.txt x`; `npm.cmd run presentation:build` refuses ("which a presentation dataset never contains"); `Remove-Item data-presentation\notes.txt`.
7. **Labels only in presentation mode.** `npm.cmd start` (the ordinary server, `data\`, port 8803 from `.env.local`): no banner on 演示入口 or 演示控制台, no journey panel on 小陈's referral card. Stop it.
8. Report each step PASS or FAIL with what was seen. The folder may be deleted after ACC-RW-B3.

## 5. Limitations

- **L-RW-B3-1:** the population is the seeded personas only. A wider population needs EXT-002 account creation, which is not authorized.
- **L-RW-B3-2:** calendar dates depend on the build day (two weeks from the next Monday). After a build the demo clock stays about two weeks ahead of the real date, and moves on with real time.
- **L-RW-B3-3:** the builder relies on the in-memory community rate limits, which use real time. Each persona's volume stays far below them, so a build cannot hit them, but a second build immediately in the same server process is not supported. The command line always starts a new process.
- **L-RW-B3-4:** the label tests answer `/api/demo-info` on the browser side. The server flag itself is tested in Vitest.
- **L-RW-B3-5:** no expired coupon is included (OD-RW-B3-2: not added).
- **L-RW-B3-6 (filesystem):** the directory checks hold at the moment they run. They do not protect against another process changing the folder between the check and the use (a race), and two builds or a build and a `serve` of the same folder at the same time are not prevented. The check sees links and junctions on the folder and its entries; it does not inspect the project folder above it, which is the owner's chosen installation.
- **L-RW-B3-7:** on a Windows machine without the symlink privilege, the test that a database file linked out of the folder is refused cannot create such a link, so it checks nothing there; the folder junction test runs everywhere.

## 6. Decisions

- **Owner dispositions (RW-B3 checkpoint review):** OD-RW-B3-1 approved and delivered (§2, S6); OD-RW-B3-2: no expired coupon; OD-RW-B3-3: a proportionate physical Windows verification is required (§4); 小陈 reaching level 2 through an ordinary community action in a third week: delivered (S2b).
- **For the owner (ACC-RW-B3):** accept or reject RW-B3 as delivered and corrected (§1–§3, §7), with the tenth Windows failure (§3.1) and L-RW-B3-1…7; the owner's §4 results.

Still binding and unchanged: FC-B2-1, N51, L-M8-16, L-B2-2, the eighth, ninth and tenth failures, CR-012, CR-013, L-RW-1…8, REWARD-001…013 and all inherited limitations (`CONCURRENCY_INVENTORY.md`). **Not authorized:** comprehensive visual integration, a final merge, deployment.

## 7. Checkpoint review corrections (2026-12-06, Beijing time)

### 7.1 Scope

Only the bounded corrections the owner authorized after inspecting `8017baa`, `232fd4f` and push CI `47682222928`: the tenth failure record; directory safety; the M10 enrichment and level 2; the final verification. Changed files: `src/presentation/dataset.ts`, `src/presentation/cli.ts`, `tests/integration/rw-b3-presentation.test.ts`, and documentation. **No change** to the ordinary configuration, fixture-v11, the schema, migrations, reset semantics, any rule, cap, threshold or guard, the client, or any accepted test.

### 7.2 Directory safety (`checkPresentationDir`, run before a build, again once the folder exists, and before serving)

- The folder must be named `data-presentation`, must not be a symbolic link or Windows junction (Node's `lstat` reports both as links), and its canonical path must be exactly `<canonical parent>\data-presentation`.
- It may hold only `PRESENTATION_DATASET.json` and `demo.sqlite` (with `-wal`, `-shm`, `-journal`), each a regular file: no link, no subfolder.
- A non-empty folder needs a marker that is a regular file, at most 1 MiB, valid JSON, with the builder's `kind` and status `building` or `complete`. Malformed, foreign or unrecognized markers are refused before any change.
- `serve` additionally needs the folder to exist and the status to be `complete`.
- A valid interrupted build (`building`) is still rebuilt.
- Not claimed: protection against filesystem races or concurrent processes (L-RW-B3-6).

Tests (9 new): the fixed name; malformed, foreign, unrecognized-status and non-object markers (build and serve; the folder byte-for-byte unchanged); an extra file or subfolder; a folder junction to a look-alike dataset in another installation (refused, target unchanged); a database or marker file linked out of the folder; `serve` on a missing, empty, interrupted and complete build. A mutation check (the link and canonical-path checks disabled) made the junction test fail.

### 7.3 Enrichment

- **M10 (OD-RW-B3-1):** reviews through `POST /api/bookings/:id/review` (both sides, inside the 7-day window, privacy-screen-clean texts without names) and favourites through `PUT /api/favorites/:profileId` (李女士 with `?recipient=r-li`). No rule change was needed.
- **Level 2:** after the reviews, the operator advances the demo clock by `{"advance":"1d"}` three times (forward only, audited) to the third week's Monday, and 小陈 posts once. The ordinary reconciliation grants `post` 10 and `week` 20: growth 472 → 502 ≥ 500.

### 7.4 The tenth failure and the part-way test

The new test exceeded its 60 s budget on hosted Windows because it held a partial build (to the third check-in) and a full build. Its **budget is unchanged**. Its design was corrected: the injected refusal now comes at the first proposal (after the reset and the logins), so the test holds one full build like the other build tests (22–28 s on that runner). It still proves the `building` marker, the `serve` refusal, the reset-first rebuild and the `complete` marker. The accepted `m08-migration.test.ts:213` timeout is recorded only (L-B2-2); nothing about it was changed.

## 8. ACC-RW-B3 (2026-12-07, Beijing time)

**Provenance:** this section was reconstructed in a new session from the owner's explicit evidence of 2026-12-07. The previous context's own local acceptance and failure-record commits were not reachable from this session and are not claimed to be recovered. If they surface, they take precedence where they differ.

**Decision:** RW-B3 is accepted at exactly `7c05659` (`7c05659f2aa5388c0e74ad09c6702abec7b90e20`; checkpoint `7889dd1`) for the fictional classroom prototype. OD-RW-B3-1…3 and L-RW-B3-1…7 are accepted.

### 8.1 Physical Windows verification (§4; owner-executed and owner-reported)

| Item | Result |
|---|---|
| Sandbox; HEAD | `C:\gx-rwb3-present`; `7c05659f2aa5388c0e74ad09c6702abec7b90e20` |
| Vitest | 147/147 files, 2635/2635 tests, 110.10 s |
| Typecheck | PASS |
| Production build | PASS, 94 modules, 130 ms |
| Dataset generation (step 3) | the exact expected summary |
| Step 4, populated states | 15/15 |
| Step 5, rebuild and ordinary reset | 8/8 |
| Step 6, directory isolation | 6/6, including real Windows junction protection |
| Step 7, labels only in presentation mode | 4/4 |
| **Manual total** | **33/33** |

The owner explicitly confirmed each PASS. Original installations and earlier sandboxes were untouched (owner statement). The implementing agent did not execute or independently verify these steps.

### 8.2 The eleventh hosted Windows failure

Push CI `47694504147` on `7889dd1` (job `146224300861`): Windows unit **2634/2635**, 146/147 files, 705.86 s. All 20 RW-B3 tests passed. The sole failure is the accepted `m08-migration.test.ts:232` ("an incoherent fixture-v7 database is refused before any backup"): a **timeout**, 20 811 ms against its unchanged 20 000 ms budget (L-B2-2 class). Linux Vitest 2635/2635 and Playwright 516/516 passed; Windows smoke was skipped on push, as expected. Not rerun; no budget, worker or database-policy change. Recorded in `WINDOWS_CI_STABILIZATION_1.md` §6.3 item 11.

### 8.3 Exception and what stays binding

The owner accepted a narrowly scoped timing exception for continued fictional classroom development, based on the physical Windows evidence. It is **not** a general CI waiver and authorizes no final merge, deployment or public operation. All eleven hosted Windows failures, FC-B2-1, N51, L-M8-16, L-B2-2, the M05 (eighth-failure) exception, CR-012, CR-013, L-RW-1…8, L-RW-B3-1…7 and all inherited limitations remain open and binding.
