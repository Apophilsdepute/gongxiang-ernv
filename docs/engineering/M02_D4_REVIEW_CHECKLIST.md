# M02 — D4 independent human review checklist (AC2–AC6, AC8c–AC8d)

**Status: NOT PERFORMED — OPTIONAL / WAIVED FOR M02.**
- By owner decision CR-003 (2026-11-19), an independent human review is recommended but not mandatory for M02 acceptance of this fictional, local-only classroom prototype.
- No independent reviewer has carried out this checklist, and nothing below has been marked as passed.
- It is kept as an optional reference, for example for later milestones or any step beyond a classroom demo.

**Who:** a human teammate who did not write the code. The coding agent's own tests and reviews are not a substitute.
**What you need:** the M02 branch running locally, per `M01_RUNBOOK_WINDOWS.md` → "M02".
- Use a **separate copy** of the project and its `data` folder, never the owner's presentation copy.
- To reset the data, use OPS → 重置为初始测试数据 (it restores fixture-v2).

**Time:** about 60–90 minutes.

## How to run the manual checks

1. Start the demo. Log in as operator in 演示入口 and choose the persona named in the check.
2. Open the browser DevTools (F12) → **Console**. GET checks can be typed directly, for example:
   ```js
   await (await fetch('/api/recipients/r-wang')).text()
   ```
3. For POST checks, use this helper. The browser adds the correct Origin header itself.
   ```js
   const post = async (p, b) => { const r = await fetch(p, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) }); return [r.status, await r.text()]; };
   ```
4. Record each check as **Pass**, **Fail** or **Unclear**, with a note, in the results table at the end.

## AC2 — A manager reads only an assigned recipient; unrelated = nonexistent

**Read:**
- `src/domain/recipients.ts` → `relationTo`, `canReadRecipient`
- `src/server/routes/recipients.ts` → `readableRecipients`, `GET /:id`
- `src/server/routes/me.ts` → `GET /recipients`

| # | Scenario (persona) | Expected |
|---|---|---|
| 2.1 | 李女士: `fetch('/api/recipients/r-li')` | 200 with 李奶奶, `relation: "manager"`, `authorization_label: "fixture_seed"` |
| 2.2 | 李女士: `fetch('/api/recipients/r-wang')` and `fetch('/api/recipients/r-nope')` | Both 404 `{"error":"not_found"}`, with identical bodies |
| 2.3 | 小陈, 小周, 小林 and 赵老师 in turn: `fetch('/api/recipients/r-li')` | 404 for each |
| 2.4 | 李女士: `fetch('/api/me/recipients')` | Only `r-li` listed |
| 2.5 | Code reading: both routes use the same rule | `readableRecipients` (→ `canReadRecipient`) is the only filter used by both |

## AC3 — No second active manager (API and database)

**Read:**
- `src/domain/recipients.ts` → `canActivateManager`
- `src/server/routes/ops-m02.ts` → `/recipient-confirmation`
- `src/store/schema.ts` → index `one_active_manager_per_recipient`

| # | Scenario | Expected |
|---|---|---|
| 3.1 | Operator, in the UI 受助老人确认（模拟）: request 王阿姨 for 李奶奶, then 模拟确认授权 | Refused: "该老人已有一位有效管理人…". 李女士 stays active. |
| 3.2 | Code reading: the activation path | Eligibility and uniqueness are checked inside one `store.transaction` (`BEGIN IMMEDIATE`) with no `await` inside, and a UNIQUE violation is mapped to 409 |
| 3.3 | Code reading: the schema | Partial unique index on `(recipient_id) WHERE status = 'active'` |

## AC4 — Activation and revocation only in the confirmation context; no real-consent claim

**Read:**
- `src/domain/recipients.ts` → `canUseConfirmationContext`
- `src/server/routes/ops-m02.ts` → `/recipient-confirmation/open`, `/recipient-confirmation` (checked before and inside the transaction)
- `src/client/screens/RecipientConfirm.tsx`

| # | Scenario | Expected |
|---|---|---|
| 4.1 | Operator acting as 李女士 (do **not** open 受助老人确认): `await post('/api/ops/recipient-confirmation', { authorizationId: 'ma-li-1', decision: 'revoke' })` | `409 confirmation_context_required`; nothing changes |
| 4.2 | Same as 4.1 while acting as 王阿姨 and as 小陈 | 409 each time |
| 4.3 | Open 受助老人确认（模拟） | The page states the action is a simulation of an independently obtained confirmation, **not** real consent or verification, and not consent to any visit. The operator's persona is cleared. |
| 4.4 | Guest (logged out): `await post('/api/ops/recipient-confirmation', { authorizationId: 'ma-li-1', decision: 'revoke' })` | 403 |

## AC5 — Revocation or eligibility loss removes manager access on the next request

**Read:**
- `src/server/acting.ts` (state read from the database on every request)
- `src/client/live.ts` and `src/client/screens/Family.tsx` (screen refresh)

| # | Scenario | Expected |
|---|---|---|
| 5.1 | Window A (李女士) open on F02 李奶奶. Window B (InPrivate, operator) revokes in 受助老人确认（模拟）. | A: `fetch('/api/recipients/r-li')` → 404 at once. The F02 screen shows "无权访问或授权已被撤销" within ~3 s. |
| 5.2 | Reset. B: 模拟核验与风险限制 → 李女士 实名身份 → 待核验 | A: r-li → 404 and 服务对象 empty. Restore to 已通过 → 200 again. |
| 5.3 | Reset. B: 施加模拟风险限制 on 李女士 | Same as 5.2. Lifting the restriction restores access. |

## AC6 — Forged input grants nothing; a recipient-only record is never a principal

**Read:**
- `src/server/acting.ts`
- `src/store/db.ts` → `getAccountState` (`kind = 'account'` only)
- `src/server/routes/ops.ts` → `/switch` (`canSwitchTo`)

| # | Scenario | Expected |
|---|---|---|
| 6.1 | 小陈: `fetch('/api/recipients/r-li?role=manager&personaId=p-li-daughter', { headers: { 'x-role': 'manager', 'x-persona-id': 'p-li-daughter' } })` | 404, the same as without the extras |
| 6.2 | Logged-out browser (guest): `await post('/api/ops/verification', { personaId: 'p-chen', checkType: 'orientation', result: 'passed', role: 'operator' })` | 403; the forged `role` grants nothing |
| 6.3 | Operator: `await post('/api/ops/switch', { personaId: 'p-li-recipient' })` | 400 `invalid_persona`. 李奶奶 can never be selected. |
| 6.4 | Code reading: does any route take role, capability or persona from the request? | No. Capabilities come only from `capabilitiesOf(getAccountState(...))`. |
| 6.5 | 李女士: `fetch('/api/me')` | Statuses only; no `evidence` or `mock-ev` text |

## AC8c — M01 reset on a fixture-v2 database is unsupported and fails without change

**Read:**
- `src/store/schema.ts` (all M02 foreign keys `NO ACTION`)
- `tests/integration/rollback-compat.test.ts` (RB-1…RB-5)
- `tests/support/m01-frozen.ts` (frozen M01 statements)
- `M02_BATCH1_REPORT.md` §5 (RB-6 record)

| # | Scenario | Expected |
|---|---|---|
| 8c.1 | Run `npx vitest run tests/integration/rollback-compat.test.ts` | 5 tests pass |
| 8c.2 | Optional, on a **scratch copy only**: check out `main` (M01) in a separate folder, copy a fixture-v2 `demo.sqlite` into its `data`, start it, log in and press reset | Reset fails ("重置失败，数据未改变"). The file is unchanged. |
| 8c.3 | Code reading: no `ON DELETE CASCADE` or `SET NULL` in `V2_SCHEMA` | Confirmed |

## AC8d — Restore only on scratch copies; destructive steps owner-only

**Read:**
- `src/store/upgrade.ts` (exclusive `.partial` file, hard-link finalize, own-file-only cleanup)
- `M01_RUNBOOK_WINDOWS.md` → "M02 → 4. Rollback"
- `M02_PLAN.md` §8–§9

| # | Scenario | Expected |
|---|---|---|
| 8d.1 | Run `npx vitest run tests/integration/migration.test.ts` | All pass (MIG-1…MIG-11 incl. 5b–5e) |
| 8d.2 | Read the runbook rollback table | Procedures C (restore backup) and D (move or delete `data`) are marked destructive and **owner's explicit decision** each time, with a copy made first. No routine instruction deletes or overwrites data. |
| 8d.3 | Code reading: does any code path delete or overwrite `demo.sqlite` or a backup? | No. Only this attempt's own `.partial` is removed (identity-checked); the finalized backup is created by hard link, which never overwrites. |

## Results (to be filled in by the reviewer)

| Section | Pass / Fail / Unclear | Notes |
|---|---|---|
| AC2 | | |
| AC3 | | |
| AC4 | | |
| AC5 | | |
| AC6 | | |
| AC8c | | |
| AC8d | | |

**Reviewer:** ____________ · **Date:** ____________ · **Commit reviewed:** ____________

If this optional review is ever carried out, send any Fail or Unclear result to the owner.
