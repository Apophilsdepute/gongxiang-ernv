# 共享儿女 — M02 Implementation Plan (consolidated, Revision 4)

**Milestone:** M02 — Mock eligibility, role/record permissions and family authorization
**Status (2026-11-18): Q1–Q4 and N1–N3 APPROVED by the owner.**

**Execution boundary:**
- **M02 Batch 1: T0–T3 AUTHORIZED.**
- **M02 T4–T8: NOT AUTHORIZED.**
- Implement T0–T3 only, with TDD, one reviewed commit per task, and all agreed safeguards.
- Do not merge into `main`. Do not deploy.
- Stop after T3 and report the results for owner review.
**Fixed constraints carried forward:**
- **M01 AC8** (physical classroom projector check) remains **PENDING**. M02 does not touch it and must not mark it passed.
- Independent human review (M00 D4): **recommended but not mandatory** for M02 acceptance, per owner decision CR-003 (2026-11-19). The optional checklist `M02_D4_REVIEW_CHECKLIST.md` was not performed.
- PR-001..PR-049 are preserved; PR-037 and PR-047 remain deferred.
- Bilingual zh-CN/en interface (CR-002). Fictional data only. No external services.
**Sources:**
- `docs/engineering/02_MILESTONES_ACCEPTANCE_v1.md` §M02
- `docs/design/Gongxiang_Er_Data_Permissions_v1.md` §4–§8
- `docs/master/02_REQUIREMENTS.md`
- `docs/M00_DECISION_SHEET.md` §4
- `docs/engineering/M01_IMPLEMENTATION_REPORT.md`
- M01 code at `8bfcaf1`
**Execution (after authorization):**
- superpowers:subagent-driven-development (recommended) or superpowers:executing-plans
- TDD per task
- karpathy-guidelines (minimal, surgical changes; no speculative features)

---

## 1. Context: what M01 provides

- **Shell:**
  - Mobile-first Preact app; banner `演示环境 · 虚构数据 · 不涉及真实交易` on every screen.
  - Tabs 社区/发现/消息/我的; the first three are placeholders.
  - zh-CN by default, English via `?lang=en`.
- **Server:** Hono on 127.0.0.1 only. Middleware order:
  1. Host allowlist (421)
  2. CSP `connect-src 'self'`
  3. `no-store` + `X-Demo-Epoch`
  4. 16 KB body limit
  5. `sameOriginJson` for every non-GET
  6. Opaque-cookie in-memory session `{operator, actingPersonaId}`
- **Operator:**
  - Passcode login with lockout.
  - D00 persona switch through `canSwitchTo`, which allows only switchable accounts.
  - OPS reset: single-use token, typed confirmation, `/api/ops/*` mounted only with `DEMO_MODE=1`.
- **Store** (`src/store/db.ts`):
  - `node:sqlite` opened with `enableForeignKeyConstraints: true`.
  - Tables: `meta`, `personas`, append-only `audit_events`.
  - Refuses any database not marked `isolated-demo`.
  - Every table must appear in `FIXTURE_TABLES` or `EXCLUDED_TABLES`; a test enforces this.
- **Reset** (`src/store/reset.ts`):
  - Runs `BEGIN IMMEDIATE`, then `DELETE FROM personas`, then re-insert, a checksum check, `reset_epoch`+1, one audit event, `COMMIT`.
  - Any error rolls back.
- **Domain** (`src/domain/`): `personas.ts` (7 fictional personas), `access.ts`, `fixture.ts` (`fixture-v1`), `checksum.ts`.
- **Tests and CI:**
  - 125 Vitest tests and 22 Playwright tests.
  - CI jobs: linux, windows-unit, windows-e2e-smoke.
- **Missing for M02:**
  - No verification state and no capabilities (`role_label` is display text only).
  - No recipient↔account model, no manager authorization, no account status.

## 2. Approved M02 scope

- **PRs:** 001–002, 006, 011–012, 022–023, 028–030, 033, 035.
- **Screens:** verification status (on 我的); minimal E01 content (服务对象 section on 我的); minimal F02 (family/recipient); OPS operator controls.
- **Negative tests:** P-04, P-05, P-06, P-15. AT-18 in full. AT-06 partial (eligibility rule; "cannot apply" lands when applying exists in M03–M05). AT-01 partial (recipient attribution; order creation in M03).
- **Out of scope:**
  - M03: orders, E02, moderation queue, moderator role
  - M04: discovery, companion profiles
  - M05: terms and counteroffers
  - M06: visit consent, mock payment, meeting details
  - M10: human review and appeals
  - Not in M02: manager transfer or resignation
- **The M02 recipient-confirmation simulation does not preapprove any M06 visit-consent mechanism.**

## 3. Global constraints (apply to every task)

- **Fictional data only.** No phone-, ID-, email- or address-shaped strings; the existing fixture scans are extended to the new tables. Evidence references are opaque (`mock-ev-…`).
- **No outbound network. No new dependencies.** Node `>=24.15 <25`.
- **Authorization:**
  - Enforced at the server only; hidden UI is never a control.
  - Client-supplied `role`, `capabilities`, `personaId`, `managerId`, `actor` or similar fields are ignored.
- **Recipient denials:** an unrelated or nonexistent recipient returns a byte-identical `404 {"error":"not_found"}`.
- **Simulation labels:** every simulated check, authorization or restriction says `模拟 · 非真实核验` / `Simulated · not a real check`. Copy never claims real consent or real verification.
- **Interface text:** all of it lives in `src/client/i18n.ts`, in both locales. Fictional content (names, `role_label`, bios, areas) is not translated.
- **Audit:** every privileged state change appends one audit event. `detail` holds ids and enums only; no evidence references and no free text.
- **Regression:** **all M01 tests pass unchanged at every commit.** Needing to change an M01 test is a stop-and-ask event.
- **Owner data:**
  - Nothing ever automatically resets, overwrites or deletes the owner's demo data.
  - Destructive restoration or deletion requires explicit owner approval each time (§9).

## 4. Data model

### 4.1 Record kinds (`personas` table unchanged)
| Kind | Rows | Session principal? |
|---|---|---|
| Login-capable fictional account (`kind='account'`, `switchable=1`) | p-wang 王阿姨, p-li-daughter 李女士, p-chen 小陈, p-zhou 小周, p-community 小林, p-moderator 赵老师 | Yes, via the M01 operator switch |
| Recipient-only fictional record (`kind='recipient_profile'`, `switchable=0`) | p-li-recipient 李奶奶 | **Never** |

- **Defence in depth:** the new `actingAccount(session, store)` returns the persona only if `kind='account'`. Every persona-facing route (including the existing `/api/me`) resolves its actor through it; any other case returns `401 no_persona`.

### 4.2 New tables (fixture tables; all foreign keys `NO ACTION`)
| Table | Columns / constraints |
|---|---|
| `account_status` | `persona_id` PK → personas; `status` CHECK ∈ {`active`,`restricted`}; `reason_code`; `since` |
| `mock_verifications` | `persona_id` → personas; `check_type` CHECK ∈ {`phone`,`identity`,`student`,`orientation`}; `result` CHECK ∈ {`passed`,`pending`,`failed`}; `decided_at`; `evidence_ref_mock`; PK (`persona_id`,`check_type`) |
| `recipient_profiles` | `id` PK; `persona_id` → personas (the fictional person); `self_account_id` NULL → personas; `approx_area` |
| `manager_authorizations` | `id` PK; `recipient_id` → recipient_profiles; `manager_account_id` → personas; `status` CHECK ∈ {`pending`,`active`,`revoked`}; `origin` CHECK ∈ {`fixture_seed`,`demo_simulation`}; `created_at`; `effective_at` NULL; `revoked_at` NULL; **partial unique index** on `(recipient_id) WHERE status='active'` |

- **Account-only references.** `account_status.persona_id`, `mock_verifications.persona_id`, `manager_authorizations.manager_account_id` and a non-null `recipient_profiles.self_account_id` must point at `kind='account'` rows.
  - Enforced in the store's write functions (400 `invalid_persona` at the API).
  - Checked by a fixture-integrity test.
- **No new account states and no new authorization states.**

### 4.3 Foreign-key rule (M01 reset compatibility)
- Every M02 foreign key uses the SQLite default **`NO ACTION`**: no `CASCADE`, no `SET NULL`.
- **Effect:** any reset that does not know these tables (for example M01's) fails as a whole instead of half-succeeding (§9.1).
- `PRAGMA foreign_key_check` must return no rows after every seed, upgrade and reset; otherwise the transaction aborts.
- **M02 reset order:**
  - Delete children first: `manager_authorizations`, `recipient_profiles`, `mock_verifications`, `account_status`, `personas`.
  - Insert in reverse order.

### 4.4 Fixture-v2 (`FIXTURE_VERSION='fixture-v2'`)
- `FIXTURE_TABLES` = `personas`, `account_status`, `mock_verifications`, `recipient_profiles`, `manager_authorizations`.
- `EXCLUDED_TABLES` unchanged: `meta`, `audit_events`, `sqlite_sequence`.
- The 7 personas are unchanged.

| Account | phone | identity | student | orientation | status | Derived |
|---|---|---|---|---|---|---|
| 王阿姨 | passed | passed | – | – | active | requester; self of `r-wang` |
| 李女士 | passed | passed | – | – | active | requester; active manager of `r-li` |
| 小陈 | passed | passed | passed | passed | active | companion-eligible |
| 小周 | passed | passed | passed | passed | active | companion-eligible (later the unselected applicant) |
| 小林 | – | – | – | – | active | social only |
| 赵老师 | passed | passed | – | – | active | requester-capable account; moderator role deferred to M03 |

- **Fixture rows that are not per-account:**
  - 李奶奶 has no `account_status` or `mock_verifications` rows.
  - `recipient_profiles`: `r-li` (person p-li-recipient, `self_account_id` NULL); `r-wang` (person p-wang, `self_account_id` p-wang).
  - `manager_authorizations`: `ma-li-1` (r-li → p-li-daughter, `active`, `origin='fixture_seed'`).
- **Determinism:** all timestamps are fixed constants, so the checksum is deterministic.
- **Ineligible-student demo:** the operator sets 小陈's or 小周's `orientation` to `pending`; reset restores it.

## 5. Capabilities, restriction policy and access invariants

### 5.1 Capabilities: `capabilitiesOf(state)` in `src/domain/verification.ts`
| Capability | Requires |
|---|---|
| `social` | login-capable account (any status) |
| `requester` | status `active` + `phone` passed + `identity` passed (PR-011, PR-028) |
| `companion` | status `active` + **age ≥ 18** (trusted server-side `personas.age`) + `phone` + `identity` + `student` + `orientation` passed (PR-006 "verified adult university students", PR-033) |

Age is read only from the stored fictional persona row, never from client input. The age rule applies to `companion` only; minor policy for other roles stays open (O-08).

### 5.2 Restricted accounts (PR-035)
**Basis:**
- PR-035 / AT-20: a restricted account "cannot act in marketplace" and is blocked from "service actions".
- PR-036 / AT-21: "no forced restriction on ordinary friendship".
- Limits on social content belong to PR-025 in M09–M10.

| For a `restricted` account | Result |
|---|---|
| Operator can switch to it; `GET /api/me` | Yes; shows `status: restricted` and the label `账户受限（模拟）` |
| Edit own bio | Yes (own profile; not a marketplace action) |
| `social` | true (no social features exist until M08/M09) |
| `requester`, `companion` | false |
| Read own self-recipient profile | Yes (§5.3 self rule) |
| Act for own self-recipient | No |
| Read or act as manager | **No**. The recipient leaves `/api/me/recipients`; detail returns 404. The authorization row itself is unchanged. |

### 5.3 Recipient access: `src/domain/recipients.ts`
- **`canReadRecipient(actor, recipient, auths)`** is true when either:
  - **Self:** `recipient.self_account_id === actor.id`, independent of capabilities and status (the person's own record).
  - **Manager:** an `active` auth with `manager_account_id === actor.id` **and** `capabilitiesOf(actor).requester`.
- **`canActForRecipient(actor, recipient, auths)`:** the relation (self or active manager) **and** `requester`. In M02 it drives only the `can_act` flag; M03 must call it for order creation.

**Invariants:**
- **I1:** for a manager, read ⇔ act. Loss of requester eligibility (phone or identity not `passed`, or `restricted`) removes both on the next request.
- **I2:** self read never implies self act.
- **I3:** `pending` and `revoked` auths grant nothing.
- **I4:** capabilities and relations are computed from the database on every request; nothing is cached in the session.
- **I5:** client-supplied role, capability, persona or actor input is ignored.
- **I6:** unrelated and nonexistent recipients get byte-identical 404 responses.
- **I7:** a recipient-only record can never be a session principal.
- **I8:** `/api/me/recipients` lists exactly the recipients for which `canReadRecipient` is true. `GET /api/recipients/:id` returns 200 exactly when it is true. Both call the same domain function.

## 6. Manager-authorization lifecycle (Q1)

`(none) → pending → active → revoked`; also `pending → revoked` (declined). `revoked` is terminal; re-authorizing needs a new pending request with a new id.

| Transition | Who | Rules |
|---|---|---|
| Create **pending request** | Operator tool "模拟发起家属关联申请" | Rejects:<br>• non-account manager or recipient-only target (400 `invalid_persona`)<br>• manager not requester-eligible (409 `manager_not_eligible`)<br>• manager = recipient's own self account (409 `self_link_not_allowed`)<br>Allowed even when another manager is active (lets P-05 be shown). `origin='demo_simulation'`. |
| **Activate** (pending → active) | Simulated recipient confirmation | Requires the confirmation context. Re-checks at activation:<br>• manager still requester-eligible (409 `manager_not_eligible`)<br>• no other active auth (409 `active_manager_exists`; also enforced by the database index) |
| **Revoke / decline** (active or pending → revoked) | Simulated recipient confirmation | Requires the confirmation context. Takes effect on the next request (I3, I4). |
| Any other transition | — | 409 `invalid_transition` |

**Confirmation context:**
- `POST /api/ops/recipient-confirmation/open` clears the operator's acting persona on the server.
- **View title:** **受助老人确认（模拟）**. The actor is shown as **演示操作员 · 模拟记录**; the operator never impersonates 李奶奶.
- **Copy:** **"模拟：代表一次在应用外独立获得的确认 · 不是真实同意或核验"** / "Simulation of a confirmation obtained independently outside the app — not real consent or verification".
- **Refusals:**
  - Activate or revoke while any persona is acting → `409 confirmation_context_required`.
  - Non-operator → 403.
- **Seeded vs demo:**
  - `ma-li-1` has `origin='fixture_seed'` and no audit event (baseline data). F02 label: **管理授权：演示初始数据（模拟）**.
  - Authorizations activated during the demo show **管理授权：已在演示中模拟确认**.
- **Audit per transition:**
  - `actor='operator'`; `operation` ∈ {`manager_request_created`, `manager_authorization_activated`, `manager_authorization_revoked`}.
  - `detail = {simulated_actor:'recipient_confirmation_simulation', authorization_id, recipient_id, from, to}`.

## 7. API contract

| Route | Access | Success | Denials |
|---|---|---|---|
| `GET /api/me` (adds `verification`, `capabilities`, `status`) | acting account | 200: statuses only, never evidence references | 401 `no_persona` |
| `PATCH /api/me/bio` (M01, now through `actingAccount`) | acting account, any status | 200 | 401; 400 `invalid_bio` |
| `GET /api/me/recipients` | acting account | 200 `[{id, display_name, has_account, relation: 'self'\|'manager', can_act, authorization_label}]` | 401 |
| `GET /api/recipients/:id` | `canReadRecipient` | 200 `{id, display_name, has_account, approx_area, relation, can_act, manager_display_name, authorization_label}` | 401; 404 `not_found` (I6) |
| `GET /api/ops/accounts` | operator | 200: accounts with checks, status and evidence references (operator-only projection) | 403; 404 without `DEMO_MODE` |
| `POST /api/ops/verification {personaId, checkType, result}` | operator | 200 + audit `mock_verification_set` | 400 `invalid_persona` (incl. recipient-only), `invalid_check_type`, `invalid_result`; 403 |
| `POST /api/ops/account-status {personaId, status}` | operator | 200 + audit `account_status_set` | 400 `invalid_persona`, `invalid_status`; 403 |
| `POST /api/ops/manager-requests {recipientId, managerId}` | operator | 201 pending + audit | 404 `not_found` (recipient); 400 `invalid_persona`; 409 `manager_not_eligible`, `self_link_not_allowed`; 403 |
| `POST /api/ops/recipient-confirmation/open` | operator | 200: acting persona cleared; returns pending/active auths | 403 |
| `POST /api/ops/recipient-confirmation {authorizationId, decision: 'confirm'\|'revoke'}` | operator, no acting persona | 200 + audit | 409:<br>• `confirmation_context_required`<br>• `active_manager_exists`<br>• `manager_not_eligible`<br>• `invalid_transition`<br>Also 404 `not_found`, 400 `invalid_decision`, 403 |

- **Inherited M01 guards:** every new route gets the Host allowlist, same-origin JSON, body limit, `no-store` and epoch header. The `/api/ops/*` routes are mounted only with `DEMO_MODE=1`.

## 8. Database opening and migration (fixture-v1 → fixture-v2)

`openStore` runs before the server listens, so there are no concurrent requests.

### 8.1 Decision on open
| Stored state | Action |
|---|---|
| Brand-new empty file | Seed fixture-v2 in one transaction. No backup (nothing to protect). |
| `fixture_version='fixture-v2'` | Open normally. No backup, no audit event. |
| `fixture_version='fixture-v1'` | Upgrade (§8.2–§8.3). |
| Any other version, or not `isolated-demo` | Refuse to start. No backup. Nothing changed. |

### 8.2 Step 1 — pre-upgrade backup (outside any transaction)
SQLite forbids `VACUUM INTO` inside a transaction; this was verified with a scratch check: "cannot VACUUM from within a transaction".

1. **Name.** `data/backups/demo-fixture-v1-<UTC YYYYMMDDTHHMMSSZ>-<8 random hex>.sqlite`. Each attempt gets a **new unique name**; an existing snapshot is never reused.
2. **Write** with `VACUUM INTO '<name>.partial'`. If the final name or the `.partial` already exists, abort and leave the existing file untouched.
3. **Verify.** Open the `.partial` read-only and check:
   - `PRAGMA integrity_check` = `ok`
   - `meta.environment='isolated-demo'` and `meta.fixture_version='fixture-v1'`
   - its fingerprint equals the live database's fingerprint taken just before the backup. **Fingerprint = SHA-256 over every table in `sqlite_master` (sorted by name): its schema SQL plus all rows in canonical order.** This includes `meta` (`environment`, `fixture_version`, `reset_epoch`), `personas`, `audit_events` and any leftover table, so any write between snapshot and upgrade lock is detected.
4. **Finalize.** Close the handle, rename `.partial` to the final name (works on Windows once closed), and compute its SHA-256.
5. **Any failure in 1–4.** Abort before touching the live database. Only this attempt's own `.partial` is removed. The live database stays fixture-v1, unchanged. The server exits with a clear bilingual message.

### 8.3 Step 2 — atomic upgrade (one `BEGIN IMMEDIATE` transaction)
1. Re-read `fixture_version`; it must still be `fixture-v1`. Recompute the live fingerprint; it must equal the backup's. Otherwise abort; this catches writes between backup and lock.
2. Create the 4 tables and the partial unique index (SQLite DDL is transactional).
3. Replace any leftover rows in the 4 tables with the fixture-v2 rows. **`personas` is untouched**, so edited bios are kept.
4. `PRAGMA foreign_key_check` must return no rows. The checksum of the 4 new tables must equal the fixture.
5. Set `meta.fixture_version='fixture-v2'`. Insert `meta.upgrade_backup_file` and `meta.upgrade_backup_sha256`.
6. Append audit `fixture_upgrade`, detail `{from:'fixture-v1', to:'fixture-v2', backup_file, backup_sha256}`.
7. `COMMIT`. On any error: `ROLLBACK`. The database stays fixture-v1, the verified backup is kept, and the server exits with a message.
   - **Nothing is ever reset or deleted automatically.**

**Test-only hooks** (like M01's `afterRestore`, passed through `openStore` options and never set in production):
- `afterCreateTables`, `afterSeedNewTables`, `beforeLock`
- a backup-writer override
- a backup-name suffix override

**Hygiene:** `data/` and `data/backups/` must be git-ignored; the repo-hygiene test asserts this.

## 9. Rollback

### 9.1 SQLite foreign keys and the M01 reset (analysis)
- **M01 behaviour on a fixture-v2 database:**
  - M01 opens every database with foreign keys on.
  - Its reset runs `DELETE FROM personas` inside a transaction.
  - On a fixture-v2 database, child rows reference `personas`, so the delete fails with `FOREIGN KEY constraint failed`. M01 then rolls back and answers `500 reset_failed`.
  - The failure was verified with a scratch `node:sqlite` check. After the rollback, nothing is changed but **reset is unusable**.
- **Why not CASCADE:** if M02 foreign keys used `ON DELETE CASCADE`, M01's reset would succeed, silently empty the M02 tables and relabel the database `fixture-v1`. That would be a quiet partial reset, so §4.3 forbids it.
- **What still works under M01 code on a v2 database:** startup (all `CREATE … IF NOT EXISTS`; marker present), persona switch and bio edit.
- **Conclusion:** running M01's reset on a fixture-v2 database is **UNSUPPORTED**. A successful M01 startup does not imply a safe reset. RB-1 and RB-6 prove the failure is atomic.

### 9.2 Procedures (application code and database are rolled back separately)
| ID | Procedure | Use when | Steps | Destructive? |
|---|---|---|---|---|
| **A** | Revert M02 application code | M02 code is faulty | One task: `git revert <task commit>`. Before merge: abandon the branch; `main` stays at `8bfcaf1`. After merge: `git revert -m 1 <M02 merge>`. Never force-push. Code only; the database is untouched. | No |
| **B** | Keep the fixture-v2 database | Normal M02 use, or M02 redeployed | OPS reset returns to fixture-v2.<br>A + B (M01 code on a v2 database) is **unsupported**: startup, switch and bio edit work, but reset fails with 500 and changes nothing. Not acceptable for a classroom demo. | No |
| **C** | Restore the pre-upgrade fixture-v1 backup | M01 code is running and a working reset is needed | 1. Stop the server.<br>2. Copy the live `demo.sqlite` to `data/backups/demo-fixture-v2-pre-rollback-<UTC>-<8 hex>.sqlite`; abort if the name exists.<br>3. Re-verify the chosen backup: integrity `ok`, `isolated-demo`, `fixture-v1`, SHA-256 equal to `meta.upgrade_backup_sha256` / the `fixture_upgrade` audit detail.<br>4. **Only with explicit owner approval at the time**, copy the backup over `demo.sqlite`.<br>5. Start M01; perform one OPS reset as a check.<br>Edits made after the upgrade leave the live file but remain in the step-2 copy. | **Yes**: overwrites the live file. Owner approval required every time. |
| **D** | Delete `data/` | Last resort only | Only with explicit owner approval, after the owner copies `data/` elsewhere. Never a routine runbook step. | **Yes**. Owner approval required. |

- **Rolling forward after C:** the database is fixture-v1 again, so M02 performs a fresh upgrade with a **new** backup (§8.2).
- **Baseline commit:** `8bfcaf1`. Tag `m02-start` if a tag can be pushed; otherwise the hash.

## 10. Tasks (one commit each = one rollback point)

| Task | Deliverable | Tests (key negatives in bold) |
|---|---|---|
| **T0** | Docs:<br>• this plan → `docs/engineering/M02_PLAN.md` with the final §13 answers<br>• decision-log gate entry in `docs/master/09_DECISION_LOG.md`<br>• status lines in `CLAUDE.md`, `START_HERE.md` | docs-only diff; CI green |
| **T1** | `src/domain/verification.ts`: `CHECK_TYPES`, `isCheckType`, `isCheckResult`, `isAccountStatus`, `ADULT_AGE = 18`, `capabilitiesOf(state: {age, status, checks}): {social, requester, companion}` | `tests/unit/verification.test.ts`:<br>• 小陈 baseline → companion<br>• **age 17 with all four checks passed → no companion; age 18 → companion**<br>• **each single missing, pending or failed check → no companion (AT-06)**<br>• **restricted → social only**<br>• 小林 → social only |
| **T2** | `src/domain/recipients.ts`: `canReadRecipient`, `canActForRecipient`, `canCreateManagerRequest`, `canActivateManager`, `nextAuthStatus(status, decision)`, `canUseConfirmationContext(session)` | `tests/unit/recipients.test.ts`:<br>• **P-04** (李女士→r-wang false)<br>• **P-05** (second activation → `active_manager_exists`)<br>• **P-06** (operator acting as any persona → no context)<br>• **I1** (manager with identity pending, or restricted → no read, no act)<br>• **I2**<br>• **I3**<br>• invalid transitions; self-link; recipient-only manager |
| **T3** | Store: schema (§4.2, §4.3), fixture-v2, `openStore` decision table (§8.1), backup (§8.2), atomic upgrade (§8.3), reset over 5 tables in FK order, kind-checked writes, accessors | `store.test.ts`, `reset.test.ts`:<br>• seed checksum<br>• reset after edits to every table → baseline + 1 audit event<br>• **reset fault → unchanged**<br>• **database rejects second active row**<br>• `foreign_key_check` returns no rows<br>• fixture-integrity and fictional-data scans<br>`migration.test.ts`: **MIG-1…MIG-11**<br>`rollback-compat.test.ts`: **RB-1…RB-5**<br>One-time rehearsal **RB-6** (§11.2) |
| **T4** | Persona routes: `actingAccount`; `/api/me` additions; `/api/me/recipients`; `src/server/routes/recipients.ts` mounted in `app.ts` | `recipients.test.ts`:<br>• guest → 401<br>• **forced session on p-li-recipient → 401 (I7)**<br>• **李女士→r-wang 404 byte-identical to nonexistent (P-04, I6)**<br>• 小林/小陈→r-li 404<br>• **李女士 identity set to pending, or restricted → r-li 404 and absent from list; restored → 200 (I1)**<br>• 王阿姨 identity pending or restricted → r-wang 200 with `can_act:false` (I2)<br>• **forged role/capability fields in query, headers, cookies, body → ignored (P-15)**<br>• no `evidence` in any persona response<br>• **route result ≡ `canReadRecipient` over all fixture accounts × recipients × {baseline, identity pending, restricted, revoked} (I8)** |
| **T5** | Operator routes (§7) + audit | `ops.test.ts`, `consent-sim.test.ts`:<br>• **non-operator 403**<br>• **no `DEMO_MODE` → 404**<br>• **acting persona → 409 `confirmation_context_required` (P-06)**<br>• **second activation 409 (P-05)**<br>• **two parallel activations → exactly one 200 + one 409**<br>• **revoke → manager's next request 404 (AT-18)**<br>• activation after manager lost eligibility → 409<br>• recipient-only target → 400<br>• invalid enums → 400<br>• cross-origin POST → 403<br>• audit detail redacted<br>• 小陈 orientation pending → not companion; reset → companion |
| **T6** | UI (zh + en):<br>• 我的: 认证状态（模拟） card with status and capability badges; 服务对象 list<br>• `Family.tsx` (F02)<br>• OPS 模拟核验 / 模拟风险限制 panel (`OpsAccounts.tsx`)<br>• 受助老人确认（模拟） view (`RecipientConfirm.tsx`)<br>• minimal router parameter for F02 | Client unit tests:<br>• route parsing<br>• i18n parity (existing)<br>• screens render only server-provided fields; no client-side permission logic<br>• F02 404 → "无权访问或授权已被撤销"<br>• confirm/revoke buttons double-click-guarded |
| **T7** | Playwright, 2 languages × 375/1280; screenshots to `docs/engineering/m02-screenshots/` | Flows:<br>• 李女士 F02 shows the seeded label<br>• revoke via the confirmation view → 李女士 loses access<br>• 李女士 identity pending → loses access<br>• 小陈 orientation pending → not eligible → reset → eligible<br>• 小林 social only<br>• banner + 模拟 label on every new screen<br>• one `@smoke` flow for windows-e2e-smoke |
| **T8** | Close-out:<br>• `M02_IMPLEMENTATION_REPORT.md` (incl. RB-6 record)<br>• runbook M02 section: upgrade/backup behaviour and §9 procedures, with destructive steps marked owner-approval-only<br>• security notes; status lines<br>• `/code-review` + `/security-review`; findings fixed or documented<br>• optional independent-review checklist prepared (`M02_D4_REVIEW_CHECKLIST.md`; optional per CR-003)<br>• **M01 AC8 left PENDING** | Full suite + CI green |

**Estimate (agent time):**
- T0 0.25 h · T1 0.75 h · T2 1 h · T3 4 h · T4 1.5 h · T5 2 h · T6 3 h · T7 2 h · T8 1 h
- **Total ≈ 15.5 h** (2–3 sessions).
- Owner Windows check afterwards ≈ 30 min.

## 11. Migration and rollback tests

### 11.1 Migration and backup (`tests/integration/migration.test.ts`)
| ID | Case | Expected |
|---|---|---|
| MIG-1 | Fault right after creating the new tables | Live table list, `fixture_version`, `personas` rows and audit log identical to before; verified backup exists; next start upgrades successfully |
| MIG-2 | Fault after seeding, before commit | As MIG-1 |
| MIG-3 | `VACUUM INTO` fails (injected) | No upgrade; live database unchanged; no final backup; this attempt's `.partial` removed; server exits with a message |
| MIG-4 | Backup verification fails (injected integrity or fingerprint mismatch) | Abort; live database unchanged; no final-named backup |
| MIG-5 | Target backup name already exists (injected suffix) | Abort; existing file byte-identical (same SHA-256) |
| MIG-6 | Older backup from an earlier attempt present | New distinct backup created; old file untouched; `meta` and audit name the new file and hash |
| MIG-7 | Write to the live database between backup and lock (injected, e.g. `reset_epoch` change or bio edit) | Fingerprint mismatch → upgrade aborts. No upgrade changes are applied (`fixture_version` still `fixture-v1`, no M02 tables, no `fixture_upgrade` audit). The injected external write itself remains (it was not part of the upgrade transaction). The verified backup is kept. |
| MIG-8 | Edited bio, upgrade, then open again | Bio preserved; second open creates no backup and no audit event |
| MIG-9 | Unknown `fixture_version` | Refuse to start; no backup; unchanged |
| MIG-10 | Leftover M02 tables in a database still marked fixture-v1 | Upgrade replaces their rows with fixture rows; `foreign_key_check` returns no rows |
| MIG-11 | After fresh seed, after upgrade, after M02 reset | `foreign_key_check` returns no rows; reset (children first) succeeds |

### 11.2 Rollback compatibility (`tests/integration/rollback-compat.test.ts` + one rehearsal)
| ID | Case | Expected |
|---|---|---|
| RB-1 | Replay **M01's exact reset sequence** (frozen copy of its statements and open options from `8bfcaf1`) on a fixture-v2 database | Throws `FOREIGN KEY constraint failed`; checksum of all tables plus `meta` unchanged |
| RB-2 | Replay M01's open sequence on a fixture-v2 database | Succeeds; whole-database checksum unchanged |
| RB-3 | M02 reopens the database after RB-1 | Still fixture-v2 and fully working |
| RB-4a | Procedure C restore on scratch copies, starting from a v1 database whose bio was edited before upgrade | Pre-rollback copy created; restored file SHA-256 equals the recorded value; restored `personas` equal the **backup's** rows, including the edited bio |
| RB-4b | M01 reset replay on the restored scratch database from RB-4a | Succeeds; `personas` equal the **original fixture-v1 baseline** (edited bio replaced); `reset_epoch` +1; one `demo_reset` audit event |
| RB-5 | Schema inspection | `PRAGMA foreign_key_list` reports `on_delete='NO ACTION'` for every M02 foreign key |
| RB-6 | One-time rehearsal against **real M01 code**: scratch worktree at `8bfcaf1`, `npm ci` from its lockfile, scratch database copies only, never the owner's file | M01 starts on v2; reset → `500 reset_failed`, database unchanged; after procedure C on a copy, reset → 200. Result recorded in the M02 report. |

## 12. M02 acceptance criteria (PROPOSED)

| AC | Requirement | Evidence |
|---|---|---|
| AC1 | Companion eligibility requires age ≥ 18 and phone, identity, student and orientation all `passed`; removing any one removes it | T1, T5, T7 (AT-06 partial; PR-006/011/028/033) |
| AC2 | A manager reads only an assigned recipient; unrelated = nonexistent 404 | T4 (P-04; PR-022/023/029) |
| AC3 | A second active manager is impossible via the API and in the database | T3, T5 (P-05; AT-18; PR-029) |
| AC4 | Activation and revocation happen only in the confirmation context; no acting persona can perform them; copy never claims real consent | T2, T5, T6 (P-06; PR-002/012/030) |
| AC5 | Revocation **and** loss of requester eligibility remove manager access on the next request | T4, T5, T7 (AT-18; I1) |
| AC6 | Forged role, capability, persona or actor input grants nothing; a recipient-only record is never a session principal | T4 (P-15; I5, I7) |
| AC7 | Restricted accounts behave exactly as §5.2 | T1, T4, T5 (PR-035) |
| **AC8a** | The fixture-v1 → v2 upgrade is atomic, preserves edited bios and leaves foreign keys consistent | MIG-1, 2, 7, 8, 10, 11 |
| **AC8b** | Every upgrade creates a new, uniquely named, verified backup with a recorded SHA-256; no snapshot is reused or overwritten; any backup failure stops the upgrade with no change | MIG-3, 4, 5, 6, 9 |
| **AC8c** | Running M01's reset on a fixture-v2 database is documented as unsupported and proven to fail without changing anything | RB-1, 2, 3, 5, 6 |
| **AC8d** | Backup restoration (procedure C) is rehearsed on scratch copies only; every overwrite or deletion of real demo data requires explicit owner approval | RB-4a, RB-4b, RB-6, runbook wording |
| AC9 | M02 reset restores all 5 fixture tables to fixture-v2 (checksum) with one audit event; a failed reset changes nothing | T3 (PR-044; P-17) |
| AC10 | All M01 tests pass unchanged; no outbound network; no new dependencies; bilingual; banner and 模拟 labels at 375 and 1280 | full suite + CI (AT-22, AT-24) |
| AC11 | Revised by CR-003 (2026-11-19). Acceptance evidence: owner Windows acceptance W1–W10; automated unit, integration, authorization and rollback tests; passing Linux and Windows CI; AI-assisted `/code-review` and `/security-review` with limitations documented; and the owner's **explicit final acceptance**. An independent human review of AC2–AC6 and AC8c–AC8d is recommended but not mandatory (`M02_D4_REVIEW_CHECKLIST.md`, optional). | manual (owner) |

- **AT-01** is recorded as partial (attribution only; order creation in M03).
- **M01 AC8** (physical projector) is unaffected and remains **PENDING**.

**End-to-end verification commands (after implementation):**
- `npm run typecheck`
- `npm test`
- `npm run build`
- `npm run test:e2e -- --trace off`
- `npm audit --omit=dev`

**CI:** linux and windows-unit on every push; windows-e2e-smoke on the PR. Then the owner runs the runbook M02 walkthrough in both languages.

## 13. Decisions — APPROVED by the owner (2026-11-18)

Approved by the owner on 2026-11-18 together with the Batch 1 (T0–T3) authorization.

| ID | Decision | Approved answer |
|---|---|---|
| Q1 | Simulated recipient authorization of a family manager | Operator-mediated confirmation context with no acting persona (§6). It represents a simulated, independently obtained confirmation, never real consent or verification. Every transition is audited with the simulated actor. Applies to M02 manager authorization only; does **not** preapprove M06 visit consent. |
| Q2 | Who records mock verification | Operator only (OPS 模拟核验). Personas see their own statuses read-only. Evidence references are operator-only. |
| Q3 | Fixture-v2 | Keep the 7 personas. Add the 4 tables (§4). Seed 李女士 as active manager (`origin='fixture_seed'`). Upgrade a v1 database additively, keeping bios. No automatic reset or deletion. |
| Q4 | Restrictions | Operator-controlled simulated risk restriction; two statuses only; behaviour per §5.2. Human review, appeals and moderation excluded from M02. |
| N1 | Self-read of one's own recipient profile | Allowed regardless of capabilities or status; acting for it requires `requester` (§5.3). |
| N2 | Restricted accounts | Keep `social` capability, own profile view and bio editing; lose all marketplace and manager access (§5.2). |
| N3 | Pre-upgrade backup | Automatic, uniquely named, verified backup in `data/backups/`, with its SHA-256 recorded in `meta` and the audit log. Never reused or overwritten. Restoring it is owner-approved only (§8.2, §9.2 C). |

**Not blocking:**
- Final names for 小林 / 赵老师.
- Naming an independent reviewer: optional since CR-003 (2026-11-19).
- Moderator role and full E01 home (M03).

**Execution method (owner choice at authorization):** Subagent-driven is recommended because T3–T5 are permission- and data-critical and build on each other.
