# M02 security notes (2026-11-18)

This is the M02 view of the demo's security model, review results and known limits. The M01 notes (Host allowlist, `picomatch` advisory) are still valid: `M01_SECURITY_NOTES.md`.

## 1. What M02 protects, and how

| Asset | Control | Tests |
|---|---|---|
| Recipient records (D2/D3) | `canReadRecipient` runs on every request, from the database. A manager needs an active authorization **and** requester eligibility. Unrelated and nonexistent recipients get byte-identical 404s. | `recipients-api.test.ts`, `m02.spec.ts` |
| Who the actor is | The session holds only an opaque id. `actingAccount()` resolves only login-capable accounts, so 李奶奶 (recipient-only) can never act. Client-supplied role, persona, capability or actor fields are ignored. | `recipients-api.test.ts` (P-15, I7), `ops-m02.test.ts` |
| Manager authorization (Q1) | • Created as **pending** by operator tooling.<br>• **Activated** only in the confirmation context: operator, `DEMO_MODE=1`, no acting persona, checked again under the transaction lock.<br>• Eligibility and uniqueness are rechecked in one serialized `BEGIN IMMEDIATE` transaction.<br>• A database index blocks a second active manager. | `recipients.test.ts`, `ops-m02.test.ts` (P-05, P-06, parallel activations) |
| Simulated checks, restriction, evidence references (D4) | • Operator-only routes.<br>• Values limited to fixed lists.<br>• Evidence references appear only in the operator projection, never in persona responses or audit details. | `ops-m02.test.ts`, `recipients-api.test.ts`, `m02.spec.ts` |
| Audit integrity | Each state change and its audit record commit in one transaction. If the audit write fails, the change rolls back. The audit table is append-only (triggers). M01's practice of re-creating missing triggers on open is kept. | `ops-m02.test.ts`, `store-v2.test.ts` |
| Stale screens | F02 checks again every 3 s and stops after a 401/404. The server refuses at once regardless. | `m02.spec.ts` (refresh disabled → tests fail) |
| Owner's demo data | • The fixture-v1 → v2 upgrade writes a verified backup first. Its `.partial` file is created exclusively; it is finalized by hard link, which never overwrites; cleanup removes only this attempt's own file.<br>• The upgrade itself is atomic.<br>• Nothing is reset or deleted automatically. Restore or delete is owner-only (runbook §M02-4). | `migration.test.ts` MIG-1…11, `rollback-compat.test.ts` RB-1…5, RB-6 rehearsal |
| Network | No new outbound code and no new dependencies. Existing guards apply to every new route: Host allowlist, same-origin JSON, body limit, `no-store`. | `repo-hygiene`, `no-network`, `ops-m02.test.ts` (cross-origin 403, non-JSON 415) |

## 2. Review results

- **`/code-review` (high effort):** 7 findings, all fixed in `bd7abee`. Listed in `M02_IMPLEMENTATION_REPORT.md` §7.
- **`/security-review`:** no vulnerabilities at confidence ≥ 8. These candidates were examined and ruled out:
  1. Operator routes reached by a non-operator. They are mounted after the operator check and only with `DEMO_MODE=1`.
  2. An acting persona confirming or revoking an authorization. The context check runs twice; `/open` is operator-only and same-origin.
  3. Forged capability fields. Capabilities are computed from stored state; writes are operator-only and limited to fixed lists.
  4. Reading an unrelated recipient. One rule serves both routes, with a uniform 404; a recipient-only record can never become the principal.
  5. Evidence references leaking. They appear in the operator projection only.
  6. SQL injection. All values are bound parameters; table names come from constants or quoted `sqlite_master` names; `VACUUM INTO ?` binds its path.
  7. Path traversal or overwrite in the backup. The path is built from trusted parts only, with `wx` creation, hard-link finalization and own-file cleanup.
  8. CSRF or DNS rebinding. The existing same-origin JSON, Host allowlist and SameSite=Strict cookie apply.
  9. XSS. No raw-HTML APIs; JSX escapes; links are hash routes built from server ids.
  10. Weak randomness. `crypto.randomBytes` is used, and the ids are not secrets.
  11. A restricted or unverified manager acting. Eligibility is rechecked at activation and on every request.

## 3. Residual limits (accepted for a local classroom demo)

| # | Limit | Why acceptable |
|---|---|---|
| R1 | An already-open F02 may show details for up to about 3 s after revocation. | The server refuses every request immediately. The screen only shows what it already received. |
| R2 | Hard links need NTFS. | Fails closed: no upgrade, a message is shown, the database stays fixture-v1. |
| R3 | Cleanup identity (dev, ino) cannot detect deletion followed by inode reuse by another process at that instant. | Needs a second local process writing in `data\backups\`. |
| R4 | Persona switches are not audited. | Unchanged from M01; operator-only. |
| R5 | Sessions are in memory; the login lock is shared. | Unchanged from M01. |
| R6 | Dev-only `picomatch` advisory. | Unchanged; not in the production tree (`M01_SECURITY_NOTES.md` §2). `npm audit --omit=dev`: 0. |

This is a demo-level review. It does not claim that the app is secure, compliant or production-ready.
