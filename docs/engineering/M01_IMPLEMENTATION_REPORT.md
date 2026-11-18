# M01 implementation report — Demo foundation and environment

**Status (2026-11-18): M01 implementation COMPLETE.** Merged into `main` through PR #3 (merge commit `ba2a96b`), including the Host-header security patch.
- Owner's Windows functional testing: **PASSED**.
- Automated Linux and Windows testing: **PASSED**.
- **AC8 is not fully passed:** the physical classroom projector check and formal demonstration-hardware verification are **PENDING**.
- The acceptance criteria are unchanged and none are waived.
- **Next milestone:** M02, **NOT AUTHORIZED**.
**Plan:** M01 implementation plan Rev 2 (approved 2026-11-17), plus T9.5 bilingual interface (CR-002).
**Product decisions:** PR-001..PR-049 unchanged. PR-037 and PR-047 still deferred.

## 1. What M01 delivers

| Area | Result |
|---|---|
| Shell | Mobile-first web app, WeChat-Mini-Program-inspired (no WeChat branding). Banner `演示环境 · 虚构数据 · 不涉及真实交易` on every screen. Tabs 社区/发现/消息/我的; the first three are placeholders for M03–M09. |
| Languages (T9.5) | Simplified Chinese by default, English via the switch on every screen. Language kept in the URL; switching keeps session, persona and unsaved text. Fictional content not translated. |
| Personas | Seven fictional personas (fixture v1, D5). 李奶奶 has no account and cannot be selected (PR-012). |
| Persistence | `node:sqlite` file `data/demo.sqlite`; a bio edit survives reload and server restart. |
| Operator | Passcode login (local `.env.local`, never committed), server-side session, persona switching (D00), console (OPS). |
| Reset | Typed confirmation (`重置` / `RESET`), single-use token, one transaction with checksum check, one audit event. Afterwards all sessions drop their persona and pending tokens are void; open tabs return to their start screen. |
| Isolation | Listens on 127.0.0.1 only; CSP `connect-src 'self'`; no outbound code; tests fail on any external request. |

## 2. Acceptance criteria (M00 decision sheet §5)

| AC | Requirement | Evidence | Result |
|---|---|---|---|
| AC1 | Edited record survives reload and server restart | `tests/integration/me.test.ts` (real restart), e2e "bio survives a full server restart" + reload check | Pass |
| AC2 | Reset restores fixture (checksum), one audit event; failed reset changes nothing | `tests/integration/reset.test.ts`, `ops.test.ts`, e2e reset flow | Pass |
| AC3 | Non-operator switch/reset → 403, incl. forged IDs and tampered cookies | `tests/integration/auth.test.ts`, `ops.test.ts`, e2e guest test | Pass |
| AC4 | Operator routes refused without `DEMO_MODE=1` | `ops.test.ts` (404 for every ops route) | Pass |
| AC5 | Tests fail on outbound calls; no credentials in repo | `tests/unit/no-network.test.ts`, `repo-hygiene.test.ts`, e2e network fixture (probe-verified) | Pass |
| AC6 | Banner on every screen at 375px and 1280px | e2e "banner, language and title on every screen", both languages | Pass |
| AC7 | Reset needs confirmation; double-click → exactly one reset | `ops.test.ts` (parallel 200 + 409), e2e double-click (epoch +1) | Pass |
| AC8 | Owner click-through on phone-sized browser and projector laptop | Owner's Windows laptop tests, 2026-11-18, before and after merge (see §2a); automated 375px/1280px browser tests | **Partial.** Phone width and laptop width passed (owner). **Physical classroom projector and formal demonstration-hardware verification: PENDING.** |

Also covered: P-15, P-16, P-17, P-18; AT-22, AT-24; AT-30 (shell, both widths).

### 2a. Owner's hands-on tests (Windows laptop, 2026-11-18)

**Second test, after merge.** The owner synced `main` (merge `ba2a96b`), rebuilt and ran the security-patched version. All of these passed:
- operator login
- persona selection and switching
- bio editing and saving
- persistence across reloads and full server restarts
- Chinese / English switching
- reset to the original fictional data
- mobile-width and laptop-width layouts

Still **pending:** physical classroom projector testing and formal demonstration-hardware verification.

**First test, before merge (PR #3 review):**

| Check | Result |
|---|---|
| Operator login | Passed |
| Switching fictional personas | Passed |
| Editing and saving a bio | Passed |
| Bio kept after page reload | Passed |
| Bio kept after a full server restart | Passed |
| Chinese / English switching | Passed |
| Reset restores the original fictional data | Passed |
| 375px phone layout | Passed |
| 1024px laptop layout | Passed |
| 1280px layout (owner's own check) | Pending; covered by automated browser tests |
| Physical classroom projector | **Pending presentation-hardware verification** |

## 3. Tests

| Suite | Count | Result (local, Node 24.22.3) |
|---|---|---|
| Unit + integration (Vitest) | 125 tests, 15 files (incl. 6 Host-header tests) | 125 passed |
| Browser (Playwright, Chromium) | 22 tests: 5 per language × 2 widths + restart test × 2 widths | 22 passed |
| Typecheck (`tsc`), build (`vite build`), `npm audit --omit=dev` | — | Clean; 0 vulnerabilities |

**Proving the tests can fail:**
- Disabling post-reset session clearing made 4 browser tests fail.
- An external navigation made the network fixture fail the test.

CI results are listed in section 6.

## 4. Commits

| Commit | Task |
|---|---|
| `074e44b` | T0 toolchain, pinned dependencies, node:sqlite check, CI |
| `26f88ad` | T1 domain personas, fixture, checksum, access rules |
| `39078f4` | T2 SQLite store |
| `4d85a20` | T3 atomic reset |
| `b46f9cc` | T2 fix: refuse foreign or mis-marked databases |
| `aaea812` | T4 server skeleton, localhost binding, network safeguards |
| `cadb701` | T4 fix: secret scan matched its own pattern |
| `ec4c11a` | T5 sessions, operator login, CSRF guard |
| `cb54fd3` | T6 persona switch, guarded reset, post-reset invalidation |
| `45843ca` | T7 bio API, restart persistence |
| `e303974` | T8 Preact shell, Vite proxy, static serving |
| `7c540ae` | T9 D00, OPS, 我的 |
| `05b382b` | T9.5 bilingual interface |
| `ce4c2fe` | T10 Playwright tests |
| `6172668` | T11 runbook, report, screenshots |
| `c25c2ca` | Docs: owner's first Windows test results |
| `24e4eec` | Security: Host-header allowlist (DNS-rebinding protection) |
| `04d8279` | Docs: security notes (Host patch, picomatch advisory) |
| `ba2a96b` | Merge of PR #3 into `main` |

## 5. Screenshots

All from the browser tests (fictional data). Mobile 375px, Chinese and English:

| Screen | 中文 | English |
|---|---|---|
| Guest 我的 | ![](m01-screenshots/mobile-zh-CN-01-guest-me.png) | ![](m01-screenshots/mobile-en-01-guest-me.png) |
| D00 persona picker | ![](m01-screenshots/mobile-zh-CN-03-d00-personas.png) | ![](m01-screenshots/mobile-en-03-d00-personas.png) |
| 我的 profile | ![](m01-screenshots/mobile-zh-CN-04-me-profile.png) | ![](m01-screenshots/mobile-en-04-me-profile.png) |
| OPS console | ![](m01-screenshots/mobile-zh-CN-05-ops.png) | ![](m01-screenshots/mobile-en-05-ops.png) |
| Reset dialog | ![](m01-screenshots/mobile-zh-CN-06-reset-dialog.png) | ![](m01-screenshots/mobile-en-06-reset-dialog.png) |
| After reset | ![](m01-screenshots/mobile-zh-CN-07-ops-after-reset.png) | ![](m01-screenshots/mobile-en-07-ops-after-reset.png) |

Desktop / projector 1280px: `m01-screenshots/desktop-*-04-me-profile.png` and `desktop-*-05-ops.png`.

## 6. CI (GitHub Actions)

- **linux** (every push): typecheck, unit + integration, build, audit, full Playwright suite.
- **windows-unit** (every push): typecheck, unit + integration, build.
- **windows-e2e-smoke** (PRs into main, or manual): Playwright `@smoke` tests at 375px.

Final commit `6172668`: push run 44124560706 passed (Linux incl. 22 browser tests; Windows unit + build). Manual run 44125031948 passed all three jobs, including **windows-e2e-smoke** (browser tests on Windows). Every task commit was checked before the next task; the only red run (`aaea812`) was fixed in `cadb701`.

`npm audit --omit=dev` (production dependencies): 0 vulnerabilities. Full `npm audit` on 2026-11-18 reports a high-severity ReDoS advisory in `picomatch` (GHSA-fc5q-39xc-vjpf), reached only through **dev build tools**. Versions, dependency chains and risk assessment: `M01_SECURITY_NOTES.md` §2.

Final PR commit `04d8279` (identical content to merge `ba2a96b`): [PR run 44270408336](https://github.com/Apophilsdepute/gongxiang-ernv/actions/runs/44270408336) passed linux (incl. 22 browser tests), windows-unit and **windows-e2e-smoke**; push run 44270400331 passed linux and windows-unit. Final local results: 125/125 unit + integration, 22/22 browser.

## 7. Security and privacy summary

- **Operator status:** lives only in server memory. The cookie is a random 256-bit ID (HttpOnly, SameSite=Strict).
- **Ignored client claims:** forged cookies, headers, query and body fields give no rights.
- **Login:** passcode compared in constant time; 5 failures lock login for 15 minutes; the passcode is never logged.
- **Cross-site requests:** every state-changing call needs same-origin JSON.
- **Database:** only `<project>/data/demo.sqlite` is opened. A database without the `isolated-demo` marker is refused, unchanged.
- **Data:** fictional only. Tests reject phone, ID-number and email patterns in the fixture.
- **Host allowlist (DNS-rebinding protection):** every request must be addressed to `127.0.0.1` or `localhost` on the server's port (or the dev proxy port 5173); anything else gets 421 before sessions or login run. See `M01_SECURITY_NOTES.md` §1.
- **Exposure:** no external network use and no public deployment.

## 8. Known limitations

1. **Sessions:** in memory, so a server restart logs everyone out.
2. **Login lock:** one shared lock for everyone. A person on the same machine could lock the operator out for 15 minutes; a rebinding web page no longer can (Host allowlist). A restart clears it.
3. **First-visit login:** creates one orphan guest session (harmless).
4. **Audit:** persona switches are not written to the audit log; only resets are.
5. **English mode:** persona names, role labels and bios stay in Chinese (fixture content, by design).
6. **Placeholder names:** 小林 and 审核员 赵老师 still need confirmation.
7. **Missing tag:** the `m00-complete` tag could not be pushed from the cloud session. Rollback uses commit `9e99127` instead.
8. **Backup recording:** the presentation backup video (PR-045) is not part of M01.
9. **Dev-only advisory:** `picomatch` ReDoS ([GHSA-fc5q-39xc-vjpf](https://github.com/advisories/GHSA-fc5q-39xc-vjpf); `picomatch@4.0.7` and `@2.3.2`, reached only through Vite, Vitest and `@preact/preset-vite`). It is not in the production dependency tree or the built app; risk is low; no dependency changes made. Details and risk assessment: `M01_SECURITY_NOTES.md` §2. Recheck when upstream releases a fix.

## 9. Rollback

- **One task:** `git revert <commit>` (commits above).
- **All of M01:** `git revert -m 1 ba2a96b` (the PR #3 merge). The pre-M01 baseline is `9e99127`.
- **Data:** OPS reset, or stop the server and delete `data/`.
- **Never** force-push `main`.

## 10. Open decisions (not blocking acceptance)

- Confirm or rename 小林 / 审核员 赵老师.
- Name the D4 independent reviewer.
- Consent mechanism (M06), mock clock values (O-05/06), map (G6).

## 11. Acceptance checklist for the owner

1. ✅ Follow `M01_RUNBOOK_WINDOWS.md` on the Windows laptop (done 2026-11-18).
2. ✅ Do the 2-minute walkthrough in Chinese, then in English (done).
3. ✅ Phone width and laptop width (done). ⏳ **Physical classroom projector: PENDING.**
4. ⏳ After the projector check passes, the owner states "M01 accepted"; only then the `m01-accepted` tag is created. PR #3 was merged by the owner on 2026-11-18 before that check.
