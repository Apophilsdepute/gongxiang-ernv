# M01 runbook — running the classroom demo on Windows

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
5. The data is back to fixture-v1 and no persona is selected.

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

- **Normal way:** the reset button in 演示控制台.
- **If the app will not start because of the database:** stop the server, delete the `data` folder, start again. A new fixture-v1 database is created.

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
