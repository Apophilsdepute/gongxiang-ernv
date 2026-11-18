# M02 implementation report — Mock eligibility, role/record permissions and family authorization

**Status (2026-11-19):**
- **Implementation:** M02 (T0–T8) complete; PR #5 merged into `main` on 2026-11-19 (merge `7de46b49`). No public deployment authorized.
- **Owner Windows acceptance testing:** W1–W10 **PASSED** (owner-reported, §8).
- **Independent human review:** made **optional** for M02 by owner decision CR-003 (2026-11-19). It was **not performed** (§9).
- **Acceptance:** **FORMALLY ACCEPTED by the project owner on 2026-11-19**, under AC11 as revised by CR-003. M03 remains NOT AUTHORIZED.
- **M01 AC8** (physical classroom projector check) is still **PENDING**.
- **Next milestone:** M03 is **NOT AUTHORIZED**.

**Plan:** `M02_PLAN.md` (Rev 4, decisions Q1–Q4 and N1–N3 approved). Batch reports: `M02_BATCH1_REPORT.md`, `M02_BATCH2_REPORT.md`.
**Product decisions:** PR-001..PR-049 are unchanged. PR-037 and PR-047 are still deferred. No real verification, consent, payment, notification or external service is used anywhere.

## 1. What M02 delivers

| Area | Result |
|---|---|
| Data (fixture-v2) | The 7 fictional personas are unchanged. New tables: `account_status`, `mock_verifications`, `recipient_profiles`, `manager_authorizations`. 李女士 is seeded as the one active manager of 李奶奶. Foreign keys use `NO ACTION`, and a database index allows only one active manager per recipient. |
| Upgrade | An existing fixture-v1 database upgrades automatically and keeps edited bios:<br>• a new, verified backup is written first to `data/backups/`<br>• the upgrade runs as one atomic transaction<br>• nothing is ever reset or deleted automatically |
| Capabilities | Calculated by the server from simulated checks:<br>• **requester:** active account + phone + identity<br>• **companion:** requester + age ≥ 18 + student + orientation<br>• **restricted** accounts keep only social |
| Recipient access | A persona can read its own recipient profile. A manager can read a recipient only with an active authorization **and** requester eligibility. Unrelated and nonexistent recipients get identical 404s. Access ends on the next request after revocation, verification loss or restriction. |
| Operator tools (simulated) | • Verification results and risk restriction (`模拟核验与风险限制`)<br>• Manager requests, created as pending<br>• `受助老人确认（模拟）`, which clears the acting persona and confirms, declines or revokes<br>Every write is audited in the same transaction. |
| Interface (zh-CN + en) | • 我的: verification card and 服务对象 list<br>• F02 家属代办: refreshes every 3 s, so an open screen loses access within seconds<br>• two new OPS screens<br>All carry `模拟` / "simulated" labels. |

## 2. Acceptance criteria (`M02_PLAN.md` §12)

| AC | Requirement | Evidence | Result |
|---|---|---|---|
| AC1 | Companion eligibility needs age ≥ 18 and all four checks | `verification.test.ts`, `ops-m02.test.ts`, e2e "小陈 … orientation" | Pass (automated) |
| AC2 | A manager reads only an assigned recipient; unrelated = nonexistent 404 | `recipients-api.test.ts` (byte-identical 404 incl. headers), e2e "李女士 sees 李奶奶 …" | Pass (automated) |
| AC3 | No second active manager (API and database) | `store-v2.test.ts` (DB index), `ops-m02.test.ts` (409, parallel activations → exactly one), e2e "second-manager refusal" | Pass (automated) |
| AC4 | Activation and revocation only in the confirmation context; no acting persona; copy never claims real consent | `recipients.test.ts`, `ops-m02.test.ts` (P-06 for three personas), e2e "revocation …" | Pass (automated) |
| AC5 | Revocation or eligibility loss removes manager access on the next request | `recipients-api.test.ts`, `ops-m02.test.ts`, e2e "revocation …" and "losing requester eligibility …" (an already-open F02 turns to "no access") | Pass (automated) |
| AC6 | Forged role, capability, persona or actor input grants nothing; recipient-only record is never a principal | `recipients-api.test.ts` (P-15, forced 李奶奶 session → 401), `ops-m02.test.ts` | Pass (automated) |
| AC7 | Restricted accounts behave as plan §5.2 | `verification.test.ts`, `recipients-api.test.ts`, `ops-m02.test.ts` | Pass (automated) |
| AC8a | Atomic upgrade; bios kept; foreign keys consistent | `migration.test.ts` MIG-1, 2, 7, 8, 10, 11 | Pass (automated) |
| AC8b | New, uniquely named, verified backup with recorded SHA-256; never reused or overwritten; any backup failure stops the upgrade | MIG-3, 4, 5, 5b–e, 6, 9 | Pass (automated) |
| AC8c | M01 reset on a fixture-v2 database is unsupported and fails without change | `rollback-compat.test.ts` RB-1, 2, 3, 5; RB-6 real M01 rehearsal (`M02_BATCH1_REPORT.md` §5) | Pass (automated + rehearsal) |
| AC8d | Restore rehearsed on scratch copies only; destructive steps need owner approval | RB-4a, RB-4b, RB-6; runbook §M02-C/D wording | Pass (automated + docs) |
| AC9 | Reset restores all 5 tables with one audit event; a failed reset changes nothing | `store-v2.test.ts`, `reset.test.ts`, `ops-m02.test.ts` | Pass (automated) |
| AC10 | M01 tests unchanged except the 5 authorized edits; no outbound network; no new dependencies; bilingual; banner and `模拟` labels at 375/1280 | Full suite; `m02.spec.ts` "banner … on every new screen"; `package.json` unchanged | Pass (automated) |
| AC11 | Revised by CR-003: owner Windows acceptance + automated tests + Linux/Windows CI + AI-assisted reviews + **explicit final owner acceptance**; independent human review optional | Owner: W1–W10 (§8). Tests: §3. CI: §6. Reviews: §7. Independent review: not performed (§9) | **PASS — owner gave explicit final acceptance on 2026-11-19; PR #5 merged into `main`.** |

**AT-01** is partial by design: attribution only, order creation comes in M03. **AT-06** is partial: the eligibility rule exists, and "cannot apply" arrives with applying in M03–M05.

## 3. Tests

| Suite | Count | Result (local, Node 24.22.3) |
|---|---|---|
| Unit + integration (Vitest) | 258 tests, 25 files | 258 passed |
| Browser (Playwright) | 50 tests: 22 M01 + 28 M02 (7 scenarios × 2 languages × 2 widths) | 50 passed |
| `@smoke` subset (mobile, as in Windows CI) | 10 (6 M01 + 4 M02) | 10 passed |
| `tsc`, `vite build`, `npm audit --omit=dev` | — | clean; 0 vulnerabilities |

**Proving the tests can fail** (each check was broken on purpose):
- In T1–T5, the T3 hardening and T6, every removed safeguard made at least one test fail. Details are in the batch reports.
- Disabling F02's refresh made the 4 stale-screen browser tests fail.

CI results: §6.

## 4. Commits

| Commit | Task |
|---|---|
| `1df3318` | T0 plan and decisions recorded |
| `4aa9136` | T1 verification and capabilities (domain) |
| `8604972` | T2 recipient and manager-authorization rules (domain) |
| `12cb65e` | T3 fixture-v2, backup, atomic upgrade, FK-safe reset (+ 5 authorized M01 test edits, 4 reset strings) |
| `18fde80` | T3 hardening: no-overwrite hard-link finalization, own-file-only cleanup |
| `4240c09` | T4 persona APIs |
| `002ff66` | T5 operator APIs |
| `4d305aa` | Batch 2 report |
| `3e20d16` | T6 bilingual M02 screens |
| `40335e4` | T6 fix: badges on one line in English |
| `229bf64` | T7 browser tests + screenshots |
| `bd7abee` | T8 `/code-review` fixes |
| `8e8907d` | T8 docs: this report, runbook, security notes, status lines |

## 5. Screenshots

All screenshots come from the browser tests and show fictional data only. The folder is `m02-screenshots/`.

**Mobile (375 px), Chinese and English:**

| Screen | 中文 | English |
|---|---|---|
| 我的 (李女士: verification + 服务对象) | ![](m02-screenshots/mobile-zh-CN-m02-01-me-manager.png) | ![](m02-screenshots/mobile-en-m02-01-me-manager.png) |
| F02 家属代办 | ![](m02-screenshots/mobile-zh-CN-m02-02-f02.png) | ![](m02-screenshots/mobile-en-m02-02-f02.png) |
| 受助老人确认（模拟） | ![](m02-screenshots/mobile-zh-CN-m02-03-confirm.png) | ![](m02-screenshots/mobile-en-m02-03-confirm.png) |
| 模拟核验与风险限制 | ![](m02-screenshots/mobile-zh-CN-m02-04-ops-accounts.png) | ![](m02-screenshots/mobile-en-m02-04-ops-accounts.png) |
| 小陈, orientation pending | ![](m02-screenshots/mobile-zh-CN-m02-05-me-chen-pending.png) | ![](m02-screenshots/mobile-en-m02-05-me-chen-pending.png) |
| 小林, social only | ![](m02-screenshots/mobile-zh-CN-m02-06-me-lin.png) | ![](m02-screenshots/mobile-en-m02-06-me-lin.png) |

**Desktop / projector (1280 px):** `desktop-*-m02-01-me-manager.png` and `desktop-*-m02-03-confirm.png`.

## 6. CI (GitHub Actions)

| Commit | Run | linux | windows-unit | windows-e2e-smoke |
|---|---|---|---|---|
| `12cb65e` (T3) | push 44296597280 | ✅ | ✅ | skipped (PR or manual runs only) |
| `18fde80` (T3 hardening) | push 44297696260 | ✅ | ✅ | skipped |
| `4240c09` (T4) | push 44298261622 | ✅ | ✅ | skipped |
| `002ff66` (T5) | manual 44298764472 | ✅ | ✅ | ✅ |
| `229bf64` (T7) | push 44301929183 | ✅ | ✅ | skipped |
| `bd7abee` (T8 review fixes) | push 44302754725 | ✅ | ✅ | skipped |
| `8e8907d` (T8 docs; final code) | manual 44303124011 | ✅ (incl. 50 browser tests) | ✅ | ✅ (10 `@smoke` incl. 4 M02) |

The `8e8907d` push run (44303112923) was cancelled by the manual run on the same commit (same concurrency group).

## 7. Reviews and security

- **`/code-review` (high):** 7 findings, all fixed in `bd7abee`:
  - The store again re-creates missing base objects on open (as M01 did), and refuses a fixture-v2 database that is missing M02 tables.
  - F02 refresh stops after a final 401/404, and one failed request no longer blanks the screen.
  - "Persona cleared" appears only after the server confirms it.
  - The 服务对象 card refreshes the session on 401.
  - OPS writes have an in-flight guard against double submission.
  - The request form defaults to a server-listed recipient instead of a hard-coded id.
  - `/api/ops/accounts` was simplified.
- **`/security-review`:** no vulnerabilities at confidence ≥ 8. The 11 candidates that were checked and ruled out (authorization paths, persona spoofing, evidence leakage, SQL injection, backup paths, CSRF/rebinding, XSS, randomness) are listed in `M02_SECURITY_NOTES.md` §2.
- **Security notes:** `M02_SECURITY_NOTES.md`.

## 8. Owner Windows acceptance (W1–W10 PASSED, owner-reported)

**Result:** the owner reported W1–W10 **PASSED** on the actual Windows laptop on 2026-11-18. This was the owner's own test, not an automated or independent one. Confirmed by the owner:
- automatic fixture-v1 → fixture-v2 migration and backup
- correct verification and recipient information
- immediate access denial after a family-manager authorization was revoked
- a new manager authorization succeeding
- a second active manager being refused
- student eligibility changes shown correctly
- social-only restrictions for 小林
- Chinese and English layouts at phone, tablet and laptop widths
- atomic reset to fixture-v2 with the original data restored
- a restart that created no additional migration backup

**Owner observation (non-blocking):** the floating "返回演示控制台 / Back to demo console" button can overlap content while scrolling. It is recorded as a known UI improvement (§10). There was no redesign during close-out.

The checklist that was used:

The full steps are in `M01_RUNBOOK_WINDOWS.md`, section "M02". Before anything else, take the safety copy:
- If `data\demo.sqlite` exists, copy the whole `data` folder somewhere outside the project.
- The upgrade is non-destructive, but this copy is your own extra rollback point.

| # | Check | Expected |
|---|---|---|
| W1 | First start of the M02 branch on your existing database | Starts normally. `data\backups\demo-fixture-v1-<time>-<hex>.sqlite` appears. OPS shows `fixture-v2`. Your edited bio is still there. |
| W2 | 李女士 → 我的 | 认证状态（模拟） shows phone and identity passed. 服务对象 lists 李奶奶 with "管理授权：演示初始数据（模拟）". |
| W3 | 李女士 → 李奶奶 (F02) | Shows 李奶奶 (无账号), sole manager 李女士, 北京, the label, and "家属授权 ≠ 单次来访同意". |
| W4 | Two browser windows, one normal and one in private (InPrivate) mode: one acts as 李女士 on F02, the other as operator in 受助老人确认（模拟）. Revoke. | Within ~3 s, 李女士's F02 shows "无权访问或授权已被撤销". |
| W5 | Operator: request 王阿姨 as manager → confirm | Refused while 李女士 is active ("已有一位有效管理人"). After revoking 李女士, it is accepted, and 王阿姨 sees "已在演示中模拟确认". |
| W6 | 模拟核验与风险限制: 小陈 安全培训 → 待核验; check as 小陈 | 担任陪伴者: 不可用. After reset: 可用. |
| W7 | 小林 → 我的 | All checks 未提交. Only 社区互动 可用. 服务对象 empty. |
| W8 | Same in English (`English` button) at phone width and laptop width | All new text in English. Fictional names stay in Chinese. Banner visible. |
| W9 | Reset in OPS | Everything returns to fixture-v2. All M01 flows still work (login, switch, bio, reset). |
| W10 | (Optional, with care) a second start | No new backup is created. |

**Still pending from M01:** AC8, the physical classroom projector check.

## 9. Independent human review (optional for M02 — NOT PERFORMED)

**Policy (CR-003, owner decision 2026-11-19):** for this fictional, local-only classroom prototype, an independent human security/permissions review is recommended but **not mandatory** for M02 acceptance. Instead, M02 acceptance relies on:
- the owner's Windows acceptance tests W1–W10 (owner-reported, §8)
- automated unit, integration, authorization and rollback tests (§3)
- passing Linux and Windows CI (§6)
- AI-assisted `/code-review` and `/security-review` (§7)
- the owner's explicit final acceptance

**What this does not claim:**
- No independent human review took place.
- The AI-assisted reviews were run by the same agent that wrote the code; they are not independent. Their limits are in `M02_SECURITY_NOTES.md` §3.
- The owner's Windows tests check the visible behaviour; they are not a code review.

This revision changes no application behaviour. The simulated recipient confirmation, authorization controls and verification checks are exactly as tested.

The checklist **`M02_D4_REVIEW_CHECKLIST.md`** is kept as an optional reference, marked **NOT PERFORMED — OPTIONAL / WAIVED FOR M02**. It can still be used later, for example before any future step beyond a classroom demo. The summary below is kept for reference.

Steps a reviewer would follow, independent of the coding agent:

1. **Read the rules and the routes:**
   - `src/domain/recipients.ts` and `src/domain/verification.ts`
   - `src/server/routes/recipients.ts` and `src/server/routes/ops-m02.ts`
   - Check them against plan §5–§7.
2. **Try the negative cases by hand** in a browser on the demo (DevTools → Network/Console):
   - an unrelated recipient id
   - forged headers or query fields
   - activating while a persona is acting
   - a second active manager
3. **Read** the migration and rollback design (plan §8–§9) and the RB-6 record. Confirm that no step deletes or overwrites data without the owner.
4. **Record** pass/fail for AC2–AC6 and AC8c–AC8d.

## 10. Known limitations

1. **Refresh delay:** F02 checks again every 3 s. An already-open screen can show old details for up to about 3 s after revocation; the server refuses every request at once.
2. **我的 does not refresh while open** (M01 behaviour is kept). Its recipient links always fetch fresh data, and F02 enforces access.
3. **Hard links:** the upgrade needs NTFS (the Windows laptop). On FAT32/exFAT it refuses with a message and the database stays fixture-v1.
4. **Cleanup identity:** it cannot detect another process deleting the backup temp file and a new file reusing the same inode in that instant.
5. **Not audited:** persona switches (unchanged from M01).
6. **Moderator role** (赵老师) arrives with the M03 moderation queue.
7. **Placeholder names:** 小林 and 审核员 赵老师 still need confirmation.
8. **Not part of M02:** the backup video (PR-045).
9. **Floating console button** (owner observation during Windows testing): the operator-only "返回演示控制台 / Back to demo console" pill can overlap content while scrolling. Known UI improvement, not blocking; unchanged since M01; not redesigned in M02 close-out.
10. **No independent human review** of M02 (optional per CR-003; not performed). Code and security reviews were AI-assisted by the implementing agent.

## 11. Rollback

Code and data roll back separately. Full procedures are in plan §9 and the runbook "M02" section.

- **Code:**
  - One task: `git revert <commit>`.
  - All of M02 before merge: abandon the branch; `main` stays at `8bfcaf1`.
  - After merge: `git revert -m 1 <merge>`.
  - Never force-push.
- **Data, normal:** OPS reset → fixture-v2.
- **Data with M01 code:** running M01 on a fixture-v2 database is **unsupported**. Reset fails with 500 and changes nothing.
- **Restoring the v1 backup** (procedure C) or **deleting `data`** (procedure D) is destructive. Each needs your explicit approval at the time, after you have made a copy.
