# RW-B1 owner Windows runbook: R1–R10 (isolated sandbox)

| | |
|---|---|
| Who runs it | The project owner, personally. Nobody else's result counts. |
| Authorization | AUTH-RW-B1-FINAL-VERIFICATION (2026-12-06, Beijing time) |
| Baseline (R2 only) | `main` = `f3c80e0deda21db22b3345293f39fdad4456bc0b` (accepted M10, **fixture-v10**) |
| RW-B1 code under test | Branch `claude/lucid-ramanujan-fy4zfd`, implementation commit **`1fe6fdc`** (`1fe6fdc2b671d4e5c0c40ea6403308831b019e02`) |
| Expected fixture after R3 | **fixture-v11** |
| Sandbox | **`C:\gx-rwb1-sandbox`** (new), port **8801** (new) |
| Helper script | `docs/engineering/rw-b1-owner-check.mjs`, copied to **`C:\gx-rwb1-tools\rw-check.mjs`** (§2) |
| Source | `RW_B1_T0.md` (finalized), `RW_B1_IMPLEMENTATION_REPORT.md` |

**Final ACC-RW-B1 needs these results plus your separate decision.** Automated tests, CI and the implementing agent's rehearsal do not replace them. CR-013: independent human review was not performed. It is optional for this classroom rewards prototype only, and required before any real public operation (CR-012 open).

**Why a script:** RW-B2 (the rewards screens) is not built, so rewards have no user interface yet. The helper script drives the app's own authorized API, exactly as the browser and the accepted tests do. Those calls are operator login, the fictional-person switch, the generation header and `expected_viewer`. While the server is **stopped**, it opens the sandbox database **read-only**. It prints **PASS** or **FAIL** for every check, with what it observed. It does not repeat the accepted M10 journeys; it uses them only to create the visits it needs.

**Rehearsal (not owner evidence):** the implementing agent ran R1–R9 end to end on Linux, on a disposable clone in its own scratch space (port 8812), with the same script. Every step gave the RESULT line stated below. This does not replace your run on Windows.

## 0. Safety rules (read first)

- Use a **brand-new folder**, `C:\gx-rwb1-sandbox`, and a new tools folder, `C:\gx-rwb1-tools`. Do not reuse any earlier sandbox (`C:\gx-m07-sandbox` … `C:\gx-m10-sandbox`). Do not open, copy, start, upgrade or reset your **original installations**, their `data\` folders or any external backup.
- The fixture-v10 starting database is created **inside the sandbox** by the accepted `main` code. The app keeps its database in `C:\gx-rwb1-sandbox\data`; nothing outside it is read or written.
- The helper script talks only to `http://127.0.0.1:8801`. It opens only databases inside `C:\gx-rwb1-sandbox\data`, read-only, and refuses any other path. It writes only one file, `C:\gx-rwb1-tools\rw-check-state.json`. It never prints your passcode.
- Run nothing else on port **8801**. The sandbox listens on **127.0.0.1 only**.
- Everything is fictional and simulated. Points, coupons and codes exist only in the app. A coupon is never cash and is never applied at checkout in RW-B1. No SMS, WeChat, e-mail, push, payment or emergency service is ever contacted; payments are 模拟支付.
- **Do not run a step twice.** Several steps create data, so a second run gives different numbers. If a step shows FAIL or stops, record it and stop (§4).
- At the end, note **"original installations untouched: yes/no"**.

## 1. Requirements

| Item | Requirement |
|---|---|
| Git for Windows | Any recent version (`git --version`) |
| Node.js | **24.15 or newer, below 25** (`node -v`) |
| PowerShell | Two windows: **window S** runs the server, **window T** runs the helper steps |
| Time | About 2 hours; R5 alone takes about 20–45 minutes, because it waits for the real-time community rate limit |

If `npm` fails with "running scripts is disabled", type `npm.cmd` instead of `npm`. Do not change the execution policy or any security setting.

## 2. Sandbox setup (window T)

1. `Test-Path C:\gx-rwb1-sandbox` and `Test-Path C:\gx-rwb1-tools` must both print `False`.
2. `git clone https://github.com/Apophilsdepute/gongxiang-ernv.git C:\gx-rwb1-sandbox`
3. `cd C:\gx-rwb1-sandbox`, then `Test-Path .\data` must print `False`.
4. Create `.env.local` with a **sandbox-only** passcode (12+ characters, never a real password):
   ```bash
   $passcode = Read-Host "Choose a sandbox-only passcode (12+ characters)"
   if ($passcode.Length -lt 12) { throw "Passcode must be at least 12 characters" }
   @("DEMO_MODE=1", ("OPERATOR_PASSCODE" + "=" + $passcode), "PORT=8801") | Set-Content -Path .\.env.local -Encoding ascii
   ```
5. **Copy the helper script** from the branch head that holds this runbook:
   ```bash
   git fetch origin claude/lucid-ramanujan-fy4zfd
   git checkout --detach FETCH_HEAD
   New-Item -ItemType Directory C:\gx-rwb1-tools | Out-Null
   Copy-Item .\docs\engineering\rw-b1-owner-check.mjs C:\gx-rwb1-tools\rw-check.mjs
   (Get-FileHash C:\gx-rwb1-tools\rw-check.mjs -Algorithm SHA256).Hash
   ```
   The hash must equal **`239A55535BA22544B6B1382CA8B60B704B2EA38F8CE9D38836A21C9C4EE114E7`**. If it differs, stop.
6. Every helper step is run from window T as:
   ```bash
   node C:\gx-rwb1-tools\rw-check.mjs <step> --dir C:\gx-rwb1-sandbox
   ```
   Each step ends with `RESULT <step>: n PASS, m FAIL`. Keep the whole output of every step (copy it into a text file) for §5.

**Start the server (window S):** `cd C:\gx-rwb1-sandbox`, then `npm start`. It prints `演示环境 · 虚构数据 — http://127.0.0.1:8801`. **Stop it** with Ctrl+C. Steps marked *server stopped* refuse to run while it answers.

**Fictional people used by the script:**
- 小陈 (companion; the person whose rewards are followed);
- 王阿姨 (own account) and 李女士 (manager of the accountless 李奶奶), the clients of the two visits;
- 小周 and 小林, community members who write the posts 小陈 comments on.

## 3. Checks

### R1 — exact commits and runtime
1. Window T, in `C:\gx-rwb1-sandbox`: `node -v` (24.15 or newer, below 25), `git --version`.
2. `git checkout f3c80e0deda21db22b3345293f39fdad4456bc0b`, then `git rev-parse HEAD`, which must print `f3c80e0deda21db22b3345293f39fdad4456bc0b`.
3. `git cat-file -t 1fe6fdc2b671d4e5c0c40ea6403308831b019e02` must print `commit` (the code under test is present).
4. `npm ci`, then `npm run build`. Both finish without errors.

**Expected:** the versions and hashes as stated. Record `node -v`, `git --version` and both commit hashes.

### R2 — a genuine fixture-v10 database with fictional pre-migration data
1. Window S: `npm start` (on `f3c80e0`). This creates `data\demo.sqlite` as fixture-v10.
2. Window T: `node C:\gx-rwb1-tools\rw-check.mjs v10-seed --dir C:\gx-rwb1-sandbox`

   **Expected: `RESULT v10-seed: 5 PASS, 0 FAIL`**:
   - the server runs fixture-v10;
   - there is no rewards API yet (404);
   - 小陈 publishes 2 posts and 3 comments on other members' posts, and 王阿姨 publishes 1 post;
   - Path A (王阿姨's mahjong order with 小陈) is booked, paid, visited (arrival, consent, check-in, check-out) and confirmed. This gives a final payout settlement with check-in evidence, **before** the rewards activation.

   All of this would earn points if it happened after the activation.
3. Optional, to see it yourself: in the browser at `http://127.0.0.1:8801/`, 社区 shows the new posts. As 王阿姨 (我的 → 演示入口 → 操作员登录 → 切换虚构角色), the Path A booking is 已完成. Do not change anything.
4. Window S: Ctrl+C. Window T: `node C:\gx-rwb1-tools\rw-check.mjs snapshot --dir C:\gx-rwb1-sandbox` (*server stopped*).

   **Expected: `RESULT snapshot: 4 PASS, 0 FAIL`.** The script records every table of the fixture-v10 database (a digest of each table's rows) and the maximum row ids of posts, comments and settlements. At this point there are 12 posts, 8 comments and 1 settlement.

### R3 — the upgrade to fixture-v11: verified backup, data preserved, watermark set
1. Window T: `git checkout 1fe6fdc2b671d4e5c0c40ea6403308831b019e02`, `git rev-parse HEAD` (must print it in full), `npm ci`, `npm run build`.
2. Window S: `npm start`. It starts normally and upgrades the database. Then **Ctrl+C**, at once.
3. Window T: `node C:\gx-rwb1-tools\rw-check.mjs after-upgrade --dir C:\gx-rwb1-sandbox` (*server stopped*).

   **Expected: `RESULT after-upgrade: 15 PASS, 0 FAIL`**:
   - fixture-v11, with exactly the 8 rewards tables added and none removed;
   - **every pre-existing table byte-for-byte unchanged**, except `meta`; the audit log only gained one `fixture_upgrade` event;
   - **the activation watermark equals the maximum row ids recorded in R2** (posts 12, comments 8, settlements 1);
   - `effective_at` is recorded, but only as information;
   - no rewards rows exist;
   - the upgrade recorded `backups/demo-fixture-v10-….sqlite` with its SHA-256. The file's SHA-256 matches, it is a fixture-v10 database, and **every table in it equals the R2 snapshot** (a verified `VACUUM INTO` backup of the pre-upgrade state);
   - exactly one such backup exists.
4. Optional, in File Explorer: `C:\gx-rwb1-sandbox\data\backups` holds the one `demo-fixture-v10-…` file.

### R4 — the activation watermark: nothing earlier is rewarded; the write guards
1. Window S: `npm start` (on `1fe6fdc`).
2. Window T: `node C:\gx-rwb1-tools\rw-check.mjs no-retro --dir C:\gx-rwb1-sandbox`

   **Expected: `RESULT no-retro: 11 PASS, 0 FAIL`**:
   - OPS reconcile-all (operator generation) grants **0**;
   - 小陈's sync grants **0**, with balance and growth 0, although his pre-migration posts, comments and visit meet every other rule;
   - 王阿姨's sync also grants 0;
   - each receives a different opaque 10-character code, and a second sync is a no-op;
   - a write without the generation header is refused (400), as is one with a stale generation (409) and one naming another person as `expected_viewer` (409 `viewer_changed`); none of them writes anything.

### R5 — earning: C5 for both participants, the schedule and the caps (server running)
`node C:\gx-rwb1-tools\rw-check.mjs earn --dir C:\gx-rwb1-sandbox`

This step **waits by itself** when the community rate limit applies ("waiting and retrying with the same key…"; real time, 3 posts per 10 minutes per person). Leave it running; it takes about 20–45 minutes. A retry reuses the same request key, so nothing is created twice.

**Expected: `RESULT earn: 12 PASS, 0 FAIL`:**
- **C5:** a new Path B visit (李女士 for 李奶奶, with 小陈) is completed after the activation. Reconcile-all grants it to **both** participants independently: 小陈 **first_settled 50**, because his pre-migration visit never counted, and 李女士 **first_settled 50**.
- **Week 1** (demo time Mon 12-21): 小陈 writes 3 posts and 6 comments on other members' posts. He earns first_post 30 + post 10 + 5 × comment 3 + the weekly 20 = **75**. The third post and the sixth comment exceed the daily caps (2 posts, 5 comments) and earn nothing. Balance 125.
- **Weeks 2–4** (the OPS demo clock moves 7 days each time): 2 posts + 5 comments + the weekly 20 = **55** each. Balances 180, 235, 290.
- At the end, balance **290**, growth **290** (points and growth kept separately), level **1**, next threshold **500**. A further sync grants nothing.
- **The helpers:** reconcile-all then grants 王阿姨, 李女士, 小周 and 小林 their own points for the posts they wrote, without changing 小陈's balance. A second reconcile-all grants nothing.

### R6 — spending, idempotency, account isolation, coupon, notification read state, badge (server running)
`node C:\gx-rwb1-tools\rw-check.mjs spend --dir C:\gx-rwb1-sandbox`

**Expected: `RESULT spend: 21 PASS, 0 FAIL`:**
- **Read state:** 小陈 has unread entries. The notification centre's rewards category lists them newest first. Marking read through the newest leaves **0 unread**, and the read cursor never moves backwards.
- **Spending:**
  - the ¥5 coupon costs **250** points (201), so the balance goes 290 → **40**;
  - the identical request again is a **replay** (200): no second charge, the same coupon;
  - the same key for another item is refused (409 `idempotency_key_reused`);
  - a second coupon with 40 points is refused (409 `insufficient_points`);
  - equipping an item not owned is refused (409 `not_owned`);
  - growth stays **290** (spending never lowers growth or level).
- **Coupon validity:** exactly one ¥5 coupon, available, valid for **exactly 90 days from its own issue time**. The purchase is the one new unread entry (−250).
- **Account isolation:** 王阿姨's rewards show only her own data: no coupon, her own code, and the balance from her own posts. Nothing of 小陈 appears in her response, and neither response contains an account id.
- **Badge:** 王阿姨 sees **level badge 1** on 小陈's post. 小陈 hides it, and 王阿姨 **immediately** sees none (null); a guest sees none either. A stale settings revision is refused (409 `stale_revision`). Showing it again restores badge 1.

### R7 — restart (stop and start)
1. Window S: Ctrl+C, then `npm start` again.
2. Window T: `node C:\gx-rwb1-tools\rw-check.mjs restart-check --dir C:\gx-rwb1-sandbox`

   **Expected: `RESULT restart-check: 4 PASS, 0 FAIL`.** 小陈's and 王阿姨's rewards are **identical** to before the restart: balance, growth, coupon, read state, settings and code. Sync and reconcile-all grant **nothing** (no duplicate award), and no second upgrade happens.

### R8 — the coupon's own expiry (server running)
`node C:\gx-rwb1-tools\rw-check.mjs expiry --dir C:\gx-rwb1-sandbox`

The OPS demo clock moves forward one day at a time to the day before the coupon's expiry, then past it.

**Expected: `RESULT expiry: 2 PASS, 0 FAIL`.** One day before its `expires_at` the coupon is **available**; after it, **expired**.

### R9 — reset (server running, then stopped)
1. Window T: `node C:\gx-rwb1-tools\rw-check.mjs reset-check --dir C:\gx-rwb1-sandbox`

   **Expected: `RESULT reset-check: 4 PASS, 0 FAIL`.** OPS reset returns the app to **fixture-v11**. 小陈 has no points, coupon, code or entries. A new post after the reset earns **first_post 30 + week 20** (the first community activity of a Beijing week). The reset watermark admits new rows even though the demo clock went back.
2. Window S: Ctrl+C. Window T: `node C:\gx-rwb1-tools\rw-check.mjs db-reset --dir C:\gx-rwb1-sandbox` (*server stopped*).

   **Expected: `RESULT db-reset: 5 PASS, 0 FAIL`.**
   - The reset watermark is the fixture's own: **posts 9, comments 5, settlements 0**.
   - The only journal entries are that first_post 30 and week 20.
   - No coupon or entitlement remains.
   - There is still exactly one fixture-v10 upgrade backup.

### R10 — originals untouched; loopback only
1. Confirm that during R1–R9 you did not open, start, copy, upgrade or reset any original installation, any earlier sandbox, their `data\` folders or any external backup.
2. Optional: repeat R7 with the network disconnected. Everything works on 127.0.0.1.

**Expected:** "original installations untouched: yes".

**Clean-up (optional, after reporting):** delete `C:\gx-rwb1-sandbox` and `C:\gx-rwb1-tools`. They contain only fictional data.

## 4. If something fails
- Record the full output of the step, including the FAIL line and its "observed" value, and stop. **Do not re-run the step** (it would create more data and different numbers), edit anything or work around it. A FAIL is reported, not retried.
- "the step stopped: …" is also a FAIL. The message names the request that was refused.
- "no server answers" or "the server is still running" means the server was in the wrong state for that step. Start or stop it as the step says, and run that same step once more. Such a step does nothing before this check, so this is the only allowed repeat.

## 5. Owner evidence template (WIN-RW-B1-EVID)

Environment:
- Windows version: ………
- Node.js (`node -v`): ………
- Git (`git --version`): ………
- Helper script SHA-256: ………
- Baseline commit (R1): `f3c80e0deda21db22b3345293f39fdad4456bc0b` ☐ confirmed
- Code under test (R3): `1fe6fdc2b671d4e5c0c40ea6403308831b019e02` ☐ confirmed
- Sandbox `C:\gx-rwb1-sandbox`, port 8801 ☐ confirmed

| Check | Expected RESULT line | Your RESULT line | PASS / FAIL | Observations |
|---|---|---|---|---|
| R1 — commits and runtime | (versions as stated) | — | | |
| R2 — v10-seed | 5 PASS, 0 FAIL | | | |
| R2 — snapshot | 4 PASS, 0 FAIL | | | |
| R3 — after-upgrade | 15 PASS, 0 FAIL | | | |
| R4 — no-retro | 11 PASS, 0 FAIL | | | |
| R5 — earn | 12 PASS, 0 FAIL | | | |
| R6 — spend | 21 PASS, 0 FAIL | | | |
| R7 — restart-check | 4 PASS, 0 FAIL | | | |
| R8 — expiry | 2 PASS, 0 FAIL | | | |
| R9 — reset-check | 4 PASS, 0 FAIL | | | |
| R9 — db-reset | 5 PASS, 0 FAIL | | | |
| R10 — originals untouched; loopback | yes | | | |

Original installations, earlier sandboxes, databases and backups untouched: ☐ yes ☐ no

Attach or paste the full output of every step.

## 6. Owner results (WIN-RW-B1-EVID, recorded under ACC-RW-B1, 2026-12-06, Beijing time)

**Executed and reported by the owner.** The implementing agent did not execute, observe or independently verify this run, and claims no screenshots or logs from it.

Environment (owner-reported):

- Node.js v24.22.3; Git 2.56.1.windows.1;
- sandbox `C:\gx-rwb1-sandbox`, tools `C:\gx-rwb1-tools`, port 8801;
- helper script SHA-256 `239A55535BA22544B6B1382CA8B60B704B2EA38F8CE9D38836A21C9C4EE114E7` (matches §2);
- baseline `f3c80e0deda21db22b3345293f39fdad4456bc0b`; code under test `1fe6fdc2b671d4e5c0c40ea6403308831b019e02`.

| Check | RESULT (owner) |
|---|---|
| R1 — commits and runtime | PASS |
| R2 — v10-seed | 5 PASS, 0 FAIL |
| R2 — snapshot | 4 PASS, 0 FAIL |
| R3 — after-upgrade | 15 PASS, 0 FAIL |
| R4 — no-retro | 11 PASS, 0 FAIL |
| R5 — earn | 12 PASS, 0 FAIL |
| R6 — spend | 21 PASS, 0 FAIL |
| R7 — restart-check | 4 PASS, 0 FAIL |
| R8 — expiry | 2 PASS, 0 FAIL |
| R9 — reset-check | 4 PASS, 0 FAIL |
| R9 — db-reset | 5 PASS, 0 FAIL |
| R10 — originals untouched; loopback | PASS |

**Total: 83 helper assertions, 0 failures**, plus R1 and R10 PASS.

Owner observations:

- watermark 12/8/1; digests preserved; backup SHA-256 verified;
- pre-activation activity earned nothing;
- balances 125/180/235/290; a coupon purchase took the balance from 290 to 40 while growth stayed 290;
- replay, isolation and authorization refusals passed;
- badge hide and show, and the notice read state, passed; a restart preserved rewards; coupon expiry passed;
- after reset the watermark was 9/5/0, and the first post plus the weekly bonus gave 50;
- exactly one fixture-v10 upgrade backup remains.

Owner statement: "R10 PASS. Original installations, earlier sandboxes, databases and backups untouched: yes."

**Correction (aggregate count).** The individual helper assertions in R2–R9 total **83** (5 + 4 + 15 + 11 + 12 + 21 + 4 + 2 + 4 + 5), not 99. The figure of 99 given by the implementing agent in a status message was wrong. It did not appear in this document. The rehearsal (above, Linux, port 8812, the agent's own disposable clone) ran the same steps, and its per-step RESULT lines are those listed in §3. **The rehearsal is not owner evidence**; this §6 is the owner evidence.
