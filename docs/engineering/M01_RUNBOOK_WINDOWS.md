# Windows runbook — running the classroom demo (M01–M03; original M02 database upgrade remains owner-only)

Everything runs on your own laptop only (`127.0.0.1`). It is never reachable from the internet or the Wi-Fi network. All people and data are fictional.

## One-time setup (about 15 minutes)

1. Install **Node.js 24 LTS** (24.15 or newer) from nodejs.org. Keep the default options.
2. Install **Git for Windows** from git-scm.com. Keep the default options.
3. Open **PowerShell** and run each command, one at a time:

```bash
git clone https://github.com/apophilsdepute/gongxiang-ernv.git
```

```bash
cd gongxiang-ernv
```

```bash
git checkout claude/sharp-einstein-yp3z0d
```

After M01 is merged, use `git checkout main` instead.

```bash
npm ci
```

4. Create your local settings file (never committed to Git):

```bash
Copy-Item .env.example .env.local
```

```bash
notepad .env.local
```

In Notepad, keep `DEMO_MODE=1`. Type your own operator passcode (12+ characters, no spaces) directly after `OPERATOR_PASSCODE=` on the same line. Save and close. Never share or commit this file.

**If PowerShell says "running scripts is disabled":** run this once, then retry.

```bash
Set-ExecutionPolicy -Scope CurrentUser RemoteSigned
```

## Classroom mode (use this for the presentation)

```bash
npm run build
```

```bash
npm start
```

Then open **http://127.0.0.1:8787** in Chrome or Edge.

- **Phone view:** press F12, then Ctrl+Shift+M, and pick a 375px-wide device.
- **Projector:** a normal browser window. The app shows as a centered phone-width column.
- **English:** click **English** in the top-right corner. The address becomes `…/?lang=en#/…` and stays English after a reload.
- **Stop:** press Ctrl+C in PowerShell.

## Demo walkthrough (2 minutes)

1. Open 我的 → 演示入口. Enter your passcode and log in.
2. Pick 王阿姨, then click 进入模拟场景.
3. On 我的, click 编辑简介, change the text and save. Reload the page: the text is still there.
4. Click 返回演示控制台 → 重置为初始测试数据. Type `重置` (or `RESET` in English) → 确认重置.
5. The data is back to the initial test data (fixture-v1 on M01; fixture-v2 on the M02 branch) and no persona is selected.

## Development mode (for changing code)

```bash
npm run dev
```

Open **http://localhost:5173**. Code changes reload automatically.

## Tests

Unit and integration tests (about 10 seconds):

```bash
npm test
```

Browser tests: first install the test browser once (this downloads Chromium; it is the only setup download):

```bash
npx playwright install chromium
```

```bash
npm run test:e2e
```

The browser tests start their own throwaway server and database on port 8788. They never touch your `data\demo.sqlite`.

## Fresh data

- **Normal way:** the reset button in 演示控制台 (restores fixture-v2 with M02; fixture-v1 with M01).
- **If the app will not start because of the database:** stop the server and read the message it printed; nothing was changed. Do **not** delete the `data` folder as a routine fix: see "M02 → Rollback" below (procedure D needs your explicit decision and a copy first).

## Common problems

| Problem | Fix |
|---|---|
| `Invalid PORT` or "address in use" | Another program uses port 8787. Close it, or start with `$env:PORT=8790; npm start`. |
| Login says the passcode is not configured | `.env.local` is missing or the passcode is under 12 characters. |
| Login says demo mode is off | `.env.local` must contain `DEMO_MODE=1`. |
| Locked for 15 minutes | 5 wrong passcodes. Wait, or stop and restart the server. |
| "Refusing to open: database is not an isolated-demo database" | `data\demo.sqlite` is not a demo database. Move it away; a fresh one is created on start. |
| `npm ci` fails | Check `node --version` shows v24. |

## Backup plan for the presentation (PR-045)

Screenshots of every main screen in both languages are in `docs/engineering/m01-screenshots/`. A screen recording should be made on the presentation laptop after the final rehearsal (not done in M01).

---

## M02 (mock verification, family authorization) — owner testing

M02 was merged into `main` via PR #5. The following M02 steps describe the existing older Windows M02-era installation; current `main` now also includes M03. Everything below stays on your laptop and uses fictional data only. Nothing contacts a real identity, consent, payment or messaging service.

### 1. Before switching to M02 (2 minutes)

1. Stop the server (Ctrl+C).
2. **Your own safety copy:** copy the whole `data` folder to a place outside the project (for example your Desktop). This is extra; M02 itself never deletes or overwrites your data.

### 2. Get and start the M02 branch

```bash
git fetch origin
```

```bash
git checkout claude/relaxed-noether-pu6m0r
```

```bash
npm ci
```

```bash
npm run build
```

```bash
npm start
```

**First start on an existing M01 database (fixture-v1):** the server upgrades it automatically.

- It first writes a new verified backup: `data\backups\demo-fixture-v1-<UTC time>-<8 letters/digits>.sqlite`. It never reuses or overwrites an older backup.
- It then adds the M02 tables in one step. Your edited bios are kept. Nothing is reset or deleted.
- If anything goes wrong, the server prints a message (Chinese and English), stops, and your database is exactly as before.
- Later starts do nothing extra (no new backup).
- The upgrade needs the project on a normal Windows (NTFS) drive. On a USB stick formatted FAT32/exFAT it refuses safely.

### 3. M02 walkthrough (about 5 minutes)

1. 演示入口 → log in → choose **李女士** → 进入模拟场景.
2. 我的: see **认证状态（模拟）** (phone and identity passed, simulated) and **服务对象** → 李奶奶 with "管理授权：演示初始数据（模拟）".
3. Tap 李奶奶 → **家属代办 (F02)**: recipient 李奶奶 (无账号), sole manager 李女士, 北京, and "家属授权 ≠ 单次来访同意".
4. Open a **second window in InPrivate mode** (a separate session), log in as operator, then 返回演示控制台 → **受助老人确认（模拟）**. The page says it is a simulation and that no persona is active. Tap **模拟撤销授权** on 李奶奶 / 李女士.
5. Back in the first window: within about 3 seconds F02 shows **无权访问或授权已被撤销**.
6. In 受助老人确认（模拟）: choose 申请人 王阿姨 → 提交申请（待确认） → 模拟确认授权. 王阿姨 is now the manager ("已在演示中模拟确认"). (While 李女士 was still active this would be refused: "已有一位有效管理人".)
7. 演示控制台 → **模拟核验与风险限制**: set 小陈 → 安全培训 → 待核验. Enter as 小陈: 担任陪伴者 shows 不可用.
8. Enter as **小林**: all checks 未提交, only 社区互动 可用, no 服务对象.
9. 演示控制台 → 重置为初始测试数据: everything returns to **fixture-v2**.
10. Repeat a few steps in English (top-right **English**) at phone width and laptop width.

The complete checklist with expected results is in `M02_IMPLEMENTATION_REPORT.md` §8.

### 4. Rollback (code and data are separate)

| Procedure | When | What to do | Destructive? |
|---|---|---|---|
| **A. Back to M01 code** | M02 code is not wanted (historical guidance) | **Do not use `git checkout main` as an M01 rollback:** `main` now includes M02 and M03. Any rollback requires a separately reviewed plan; no data restoration without owner approval. | No automatic data action |
| **B. Keep the fixture-v2 database** | Normal M02 use | OPS reset returns to fixture-v2. **Warning:** if you run M01 code (A) on this database, M01 starts and bio edits work, but **M01's reset is unsupported**: it fails ("重置失败，数据未改变") and changes nothing. | No |
| **C. Restore the pre-upgrade backup** | You are back on M01 code and need a working M01 reset | 1. Stop the server. 2. Copy `data\demo.sqlite` to a safe place (keep it). 3. Check the backup name in `data\backups\` matches the one M02 recorded (ask Claude to verify the SHA-256 recorded in the database if unsure). 4. **Only if you decide to**, copy that backup over `data\demo.sqlite`. 5. Start M01 and run one OPS reset. | **Yes** — overwrites the live file. Your decision each time; keep the copy from step 2. |
| **D. Start completely fresh** | Last resort only | Only with your explicit decision, after copying the `data` folder elsewhere: stop the server, move `data` out of the project, start again. | **Yes** — your decision each time. |

Never run procedures C or D just because a guide or a tool suggested it; they are always the owner's explicit choice.


---

## M03 (companionship requests, screening, simulated moderation) — upgrade of the original installation PENDING SEPARATE OWNER AUTHORIZATION

> **Recorded result (2026-11-19, Beijing time; owner-operated and owner-reported):**
> - **W1–W13 PASSED** in an owner-authorized **isolated M03 sandbox**, plus a fixture-v2 → fixture-v3 migration-preservation rehearsal in a **disposable scratch installation** (W1 data preservation PASSED).
> - Bilingual 375/1280 px visual coverage PASSED.
> - The **original Windows M02 installation was not upgraded**; it and its M02 safety backup are preserved.
> - Evidence: `M03_IMPLEMENTATION_REPORT.md` §11a.
>
> **⚠ Still do not upgrade your original M02 installation.**
> - **M03 is formally accepted as a whole** (2026-11-19, ACC-M03) and **merged into `main`** via PR #6 (`0de9318`, MERGE-M03). The merge does **not** authorize upgrading your original Windows installation.
> - **Do not update or start M03 code against your original working M02 `data` folder without separately authorizing its migration.** Simply starting M03 code on a fixture-v2 database **upgrades it automatically** to fixture-v3. After that, M02 code refuses to start on that database until you restore a backup (procedure C).
> - This section *documents* the procedure for upgrading the original installation. That upgrade is **PENDING SEPARATE OWNER AUTHORIZATION**.
> - W1–W13 have already been run in the isolated sandbox (above); they do not need to be repeated on the original installation unless you decide so.
> - Claude has not touched, and will not touch, your Windows database.

### 1. Preconditions (all must be true before step 2)

1. The owner has separately and explicitly authorized upgrading the original Windows installation. Normally this means M03 has been merged into `main` first.
2. Your current M02 demo works. Run M02 as today (`main`). Open `http://127.0.0.1:8787/api/health` and check it shows `"fixtureVersion":"fixture-v2"`. Then stop the server (Ctrl+C).
3. **Your own safety copy:** copy the whole `data` folder to a place outside the project, for example `Desktop\gongxiang-data-M02-<date>`. Do not edit that copy afterwards.
4. The project is on a normal NTFS drive (not FAT32/exFAT). Otherwise the upgrade refuses safely and nothing changes.

### 2. Upgrade (future, once authorized)

1. Get the authorized code (for example `git checkout main` and `git pull` only after approval to upgrade the original installation), then run `npm ci` and `npm run build`.
2. Run `npm start`. On the first start, the server:
   - writes a **new verified backup** `data\backups\demo-fixture-v2-<UTC time>-<8 letters/digits>.sqlite`. It never reuses or overwrites a file and records the backup's SHA-256 in the database.
   - adds the M03 tables in one atomic step and seeds the fixture-v3 requests and moderation cases. **Every M02 row is kept as is**: bios, verification edits, restrictions and manager changes.
   - if anything fails, prints a bilingual message and stops. The database stays **fixture-v2**, unchanged, and the backup is kept.
3. Later starts do nothing extra (no new backup).
4. Check `/api/health` shows `"fixtureVersion":"fixture-v3"`, and that the new `demo-fixture-v2-…` file exists in `data\backups\`.

### 3. Post-upgrade tests

The owner checklist **W1–W13** (`M03_PLAN.md` §14) already **PASSED** on 2026-11-19 in the isolated sandbox (owner-reported; `M03_IMPLEMENTATION_REPORT.md` §11a). After a future authorized upgrade of the original installation, rerun whichever checks you choose and report the results for the record.

The seeded requests can be edited on Beijing dates 2026-10-23…2026-12-18 (`M03_PLAN.md` §8.1). OPS → 重置为初始测试数据 restores **fixture-v3**, including the two seeded moderation cases, so you can repeat a moderation step.

### 4. Rollback (code and data are separate)

| Procedure | When | What to do | Destructive? |
|---|---|---|---|
| **A. Back to M02 code** | M03 code not wanted | M03 is merged; a code rollback, if separately approved, may use `git revert -m 1 0de9318` (never force-push). This does not roll back a fixture-v3 database. | No |
| **B. Keep the fixture-v3 database** | Normal M03 use | OPS reset returns to fixture-v3. | No |
| — | M02 code on a fixture-v3 database | **M02 refuses to start and leaves the file unchanged** (rehearsed on scratch copies, `M03_BATCH1_REPORT.md` §6 RB3-1). The demo stays down until you use C. | No |
| **C. Restore the pre-upgrade backup** | Back on M02 code and need its data | 1. Stop the server. 2. Copy `data\demo.sqlite` to a safe place, without overwriting anything (keep it). 3. Check that the `demo-fixture-v2-…` backup's SHA-256 matches the value M03 recorded (`meta.upgrade_v3_backup_sha256`; ask Claude to help verify). 4. **Only if you decide to**, copy that backup over `data\demo.sqlite`. 5. Start M02 and check `/api/health` shows fixture-v2. | **Yes**: overwrites the live file. **Owner-approval-only**, every time. Keep the copy from step 2. |
| **D. Start completely fresh** | Last resort only | Only with your explicit decision, after copying the `data` folder elsewhere: stop the server, move `data` out of the project, start again. | **Yes**: **owner-approval-only**, every time. |

Never run procedures C or D just because a guide or a tool suggested it. They are always the owner's explicit choice.
