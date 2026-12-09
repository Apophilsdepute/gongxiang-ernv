# 青助助 classroom release — installation and operation (Windows laptop)

**Scope (AUTH-CLASSROOM-RELEASE):**
- one operator-controlled laptop, listening on loopback only (`127.0.0.1`);
- fictional data and simulated transactions only;
- no public hosting, no real payments, no real users.

The release commit, its hosted CI result and the offline package's SHA-256 are recorded in `FINAL_RELEASE_REPORT.md`. It is written after hosted CI and delivered with the release; it is not in the release commit itself.

Commands are for **PowerShell**. Paths are examples: use a **new** folder, and do not reuse an earlier sandbox or any original installation.

## 0. Before class (once, with internet)

1. **Node.js 24** (LTS, 64-bit). Check with:
   ```powershell
   node --version
   ```
   It must print `v24.x` (24.15 or later). Keep the Node 24 installer on a USB stick as part of the recovery kit (§6).
2. **Chrome** (or Edge), current version.
3. **Choose one installation path:**
   - **A. From GitHub** (§1). Needs internet once, for `npm ci`.
   - **B. From the offline package** (§2). Needs no internet. This is the recovery path.

## 1. Installation A — from GitHub

```powershell
Test-Path C:\qzz-classroom          # must print False
git clone https://github.com/Apophilsdepute/gongxiang-ernv.git C:\qzz-classroom
cd C:\qzz-classroom
git fetch origin claude/nice-wright-j9l9zl
git checkout --detach <RELEASE_SHA>  # the SHA in FINAL_RELEASE_REPORT.md
git rev-parse HEAD                   # must print that SHA
npm ci
npm run build
```

Expected: `npm ci` ends with `found 0 vulnerabilities`, and `npm run build` ends with `built in …`.

## 2. Installation B — from the offline package

```powershell
Test-Path C:\qzz-classroom                            # must print False
Get-FileHash .\qzz-classroom-<SHORT_SHA>.zip -Algorithm SHA256
#   compare with the SHA-256 in FINAL_RELEASE_REPORT.md; stop if it differs
Expand-Archive .\qzz-classroom-<SHORT_SHA>.zip -DestinationPath C:\qzz-classroom
cd C:\qzz-classroom
Get-Content RELEASE.txt                               # shows the release commit
```

The package already contains:
- the built client (`dist\client`);
- the runtime dependencies (`node_modules`: `hono`, `@hono/node-server`, `preact`; all pure JavaScript).

It contains **no** data folder. Do not run `npm ci` or `npm run build` for this path.

## 3. Configuration (both paths, once)

Create `C:\qzz-classroom\.env.local`. It is never committed or shared.

```powershell
$passcode = Read-Host "New classroom operator passcode (12+ characters, no spaces)"
@("DEMO_MODE=1", ("OPERATOR_PASSCODE" + "=" + $passcode)) | Set-Content -Path .\.env.local -Encoding ascii
Remove-Variable passcode
(Get-Content .env.local).Count                        # must print 2
```

The passcode is typed at the prompt, so it never appears in the command history or in this guide.

The presentation server uses port **8803** by default. To use another port, add a line `PORT=8804`.

## 4. Build the presentation dataset, start and stop

```powershell
cd C:\qzz-classroom
npm run presentation:build
#   prints the summary (小陈 points 302, growth 502, level 2) and creates data-presentation\ only
npm run presentation:serve
#   prints: 演示数据集 · 虚构数据 / Presentation dataset · fictional data — http://127.0.0.1:8803
```

- **Open** Chrome at **http://127.0.0.1:8803**. Choose 演示入口, enter the passcode from `.env.local`, pick a persona, then 进入模拟场景.
- **Stop:** press **Ctrl+C** in the PowerShell window. Under `npm` it may ask `Terminate batch job (Y/N)?`: answer `Y`. The server stops within about two seconds, even with Chrome still open.
- **Restart:** run `npm run presentation:serve` again. The data stays as it was.

Optional, for slow machines: `serve` does not need npm. Run it directly with Node:

```powershell
node --env-file=.env.local src/presentation/cli.ts serve
```

## 5. Reset and rebuild

| Situation | Action |
|---|---|
| Start the walkthrough from the beginning | Stop the server (Ctrl+C), run `npm run presentation:build` (about 2 s; it resets first, then rebuilds), then `npm run presentation:serve` |
| Return to the plain fixture during class | 演示控制台 → 重置为初始测试数据, then type the word shown and 确认重置. The presentation banner stays. Rebuild as above to get the dataset back |
| `serve` says the dataset is incomplete | Run `npm run presentation:build` again |
| `build` or `serve` refuses the folder (a link, or an unexpected file) | Stop. `Remove-Item -Recurse C:\qzz-classroom\data-presentation`, then build again. It contains only `demo.sqlite` and `PRESENTATION_DATASET.json` |

The ordinary `data\` folder is never used by these commands.

## 6. Recovery kit (prepare before class; keep it on a USB stick)

1. The **Node 24 installer**.
2. The **offline package** `qzz-classroom-<SHORT_SHA>.zip`, with its SHA-256 written down.
3. The **backup walkthrough**:
   - videos: `docs\release\walkthrough-zh.mp4`, `walkthrough-en.mp4` (72 s each, 18 steps);
   - screenshots: `docs\release\walkthrough\zh\` and `\en\`.
4. **If the laptop fails:** on any Windows laptop with Chrome, install Node 24 (2 min), then follow §2, §3 and §4 (about 3 min). No internet is needed.
5. **If nothing can run:** play the backup video, or step through the screenshots.

## 7. Rollback

Each release is a separate folder. To fall back:
- stop the server;
- start the previous folder's `presentation:serve` instead;
- or install the previous accepted commit (`87f449a`) by §1 into a new folder.

No step changes the database format, so no migration is involved.
