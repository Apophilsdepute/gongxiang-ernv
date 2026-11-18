# M02 Batch 2 report — T3 hardening, T4 persona APIs, T5 operator APIs

> **Later change (CR-003, 2026-11-19):** the independent human (D4) review mentioned below was made optional for M02 and was not performed. This report is a historical snapshot; current status: `M02_IMPLEMENTATION_REPORT.md`.

**Date:** 2026-11-18 · **Branch:** `claude/relaxed-noether-pu6m0r` (not merged, not deployed)
**Authorization:** Batch 2 (T4, T5) plus T3 hardening prerequisites. **T6–T8 NOT AUTHORIZED.**

**Unchanged gates:**
- M01 AC8 (projector) is still **PENDING**.
- D4 independent review is required before M02 acceptance.
- PR-001..PR-049 unchanged.

**Plan:** `M02_PLAN.md`. **Batch 1:** `M02_BATCH1_REPORT.md`.

## 1. Prerequisites

| # | Requirement | Result |
|---|---|---|
| 1 | Backup finalization must never overwrite an existing destination | **Done (`18fde80`).** Finalization uses an atomic hard link (`linkSync`), which fails with `EEXIST` if the destination exists. `rename` could overwrite. If the link cannot be made, the upgrade aborts and nothing changes. Test MIG-5c creates the destination just before finalization: it is preserved, the upgrade aborts, and other backups and the live database are unchanged. |
| 2 | Cleanup removes only this attempt's temporary file | **Done (`18fde80`).**<br>• The `.partial` is created exclusively (`'wx'`) and its file identity (dev, ino) is recorded.<br>• Cleanup removes it only if the file at that path is still the same one.<br>• MIG-5d: other backups are untouched.<br>• MIG-5e: a replaced `.partial` is not deleted. |
| 3 | CI on the Batch 1 branch | **Checked (actual results):**<br>• `12cb65e` (run 44296597280): linux ✅ (incl. 22 browser tests), windows-unit ✅, windows-e2e-smoke skipped (it runs only on PRs or manual dispatch).<br>• `18fde80` (run 44297696260): linux ✅, windows-unit ✅. The hard-link and identity tests passed on Windows. |
| 4 | Separate commit for the hardening | `18fde80`, before T4. |

## 2. T4 — persona-facing APIs (`4240c09`)

- **`actingAccount()`** (`src/server/acting.ts`): the session's persona resolves only to a login-capable account, read from the database on every request.
  - A session forced onto 李奶奶 (recipient-only) gets 401 on every persona route (I7).
  - `/api/me` and the bio edit now go through it.
- **`GET /api/me`** adds three fields:
  - `status`
  - `verification`: simulated results; `none` if never recorded
  - `capabilities`

  It never includes evidence references (Q2).
- **`GET /api/me/recipients`** and **`GET /api/recipients/:id`** both filter with the same domain rule (I8):
  - An unrelated recipient and a nonexistent one get byte-identical 404s, headers included (P-04, I6).
  - Manager access ends on the next request after revocation, identity loss or restriction (I1, AT-18).
  - Self access stays readable, with `can_act: false` (I2, N1).
- **`authorization_label`** values are codes: `self`, `fixture_seed` or `demo_simulation`. The T6 interface will translate them.
- **Tests:** `tests/integration/recipients-api.test.ts` (22):
  - forged role, persona and capability fields in query, headers, cookies and body change nothing (P-15)
  - a forged body cannot change another persona's bio
  - restricted accounts can still edit their bio (N2)
  - route result equals the domain rule for every account × recipient in 5 states

## 3. T5 — operator APIs (`002ff66`)

- Routes live in `src/server/routes/ops-m02.ts`. They are mounted inside the operator router after its operator check, so they inherit everything existing:
  - `DEMO_MODE` mounting
  - the operator-session check
  - the Host allowlist
  - same-origin JSON
  - the body limit and `no-store`

| Route | Behaviour |
|---|---|
| `GET /api/ops/accounts` | Six accounts with checks (incl. evidence references, operator only), status and capabilities |
| `POST /api/ops/verification` | Simulated check. Validated: accounts only, check-type and result guards. State and audit in one transaction. |
| `POST /api/ops/account-status` | Simulated risk restriction, `active` or `restricted` only. State and audit in one transaction. |
| `POST /api/ops/manager-requests` | Creates **pending** only. 404 unknown recipient; 400 non-account; 409 `manager_not_eligible` or `self_link_not_allowed`. |
| `POST /api/ops/recipient-confirmation/open` | Clears the operator's acting persona (neutral confirmation context) |
| `POST /api/ops/recipient-confirmation` | 409 `confirmation_context_required` while any persona acts, checked before and again under the lock (P-06). Activation re-checks eligibility and uniqueness inside one serialized `BEGIN IMMEDIATE` transaction; the database's one-active index is a second guard (P-05). |

- **Transactions:** `store.transaction()` commits a state change and its audit record together or not at all. Each transaction body is synchronous, so concurrent requests are serialized.
- **Tests:** `tests/integration/ops-m02.test.ts` (20):
  - guest 403 even with forged claims; 404 without `DEMO_MODE`; cross-origin and non-JSON writes refused
  - each validation error; P-05; P-06 for 李女士, 王阿姨 and 小陈; AT-18
  - eligibility re-check at activation; invalid transitions
  - **two parallel activations → exactly one active, one 409**
  - **if the audit record cannot be written, all five operator writes roll back** (forced with a trigger)
  - reset restores everything changed through these routes

## 4. Verification

| Check | Result |
|---|---|
| Vitest (local, Node 24.22.3) | **250/250**. Batch 1 ended at 205: +3 hardening, +22 T4, +20 T5. |
| Playwright (local) | **22/22** (M01 suite, both languages, 375 px and 1280 px) |
| `tsc` / `vite build` / `npm audit --omit=dev` | clean / clean / 0 vulnerabilities |
| Dependencies | none added |
| M01 tests | **No M01 test changed in Batch 2.** Since `8bfcaf1`, the only changes are the five Batch 1 edits you authorized. |
| CI (actual) | `4240c09` (T4) push run 44298261622: linux ✅, windows-unit ✅.<br>`002ff66` (T5) manual run 44298764472: **linux ✅** (incl. 22 browser tests), **windows-unit ✅**, **windows-e2e-smoke ✅**. The T5 push run 44298755524 was cancelled by that manual run (same concurrency group, same commit). |

**The tests catch real defects.** I disabled each safeguard and the suite failed every time:
- T4:
  - recipient-only principal
  - no read filter
  - 403/404 distinguishable
  - evidence-like field leaked
- T5:
  - no confirmation-context check
  - write outside the transaction
  - no activation re-check
  - `/open` not clearing the persona
- Hardening: rename instead of link; no identity check

One expected exception: with the *domain* uniqueness rule removed, the API still refuses a second active manager. The database index catches it, and the domain unit test (T2) catches the mutation.

## 5. Security findings

| # | Finding | Status |
|---|---|---|
| S1 | Backup finalization could overwrite a file created after the existence check | **Fixed** (prerequisite 1) |
| S2 | Cleanup could remove a file it did not create | **Fixed** (prerequisite 2) |
| S3 | Hard links need file-system support. NTFS (the Windows laptop) supports them; FAT32/exFAT do not. | Fails closed: if the project sits on such a drive, the upgrade does not run and the database stays fixture-v1 with a message. |
| S4 | File identity cannot detect deletion followed by immediate inode reuse by another process | Residual, documented. Needs another process writing in `data/backups/` at that instant. |
| S5 | The bio edit checks the principal before reading the request body (same as M01) | Low. A concurrent reset could clear the persona during that await. Unchanged from M01; noted. |
| S6 | Persona switches are not audited | Unchanged M01 limitation; not in M02 scope |
| S7 | Evidence references | Shown only by `GET /api/ops/accounts` (operator). Never in persona responses or audit details; tested. |

## 6. Clarification for owner review

- **Audit label on manager requests.** The plan gave all three manager-authorization audit events the simulated actor `recipient_confirmation_simulation`. A *request* is created by operator tooling, not by the simulated recipient confirmation. So `manager_request_created` records `simulated_actor: 'manager_request_simulation'`; activation and revocation use `recipient_confirmation_simulation` exactly as planned. Please confirm or ask me to change it.
- **Fixture-upgrade audit actor** is `system` (from Batch 1). The plan did not name one.

## 7. Remaining (NOT AUTHORIZED)

| Task | What remains |
|---|---|
| T6 | Bilingual UI:<br>• 我的 verification card and 服务对象<br>• F02<br>• OPS 模拟核验 / 模拟风险限制<br>• 受助老人确认（模拟）<br>Also translate the label codes |
| T7 | Playwright M02 flows (both languages, 375/1280); one `@smoke` flow |
| T8 | Implementation report, runbook (incl. procedure C), security notes, `/code-review` and `/security-review`, D4 request; status lines (AC8 stays pending) |
