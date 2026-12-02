# M08 Batch 2 report — booking communication, live authorization, reports and moderation

**Status (2026-12-02, Beijing time): AUTHORIZED (AUTH-M08-B2); T0 governance checkpoint; NOT ACCEPTED.** Baseline: accepted Batch 1 tested code `6b5037e` (`6b5037ee8cb89e375b5d5d0a58abe89df7d658b6`), documentation head `b41c113` (`b41c11320764beafd25ad201fd6ba8fc892fc282`). `main` = `a4a6f87` (unchanged).

**INDEPENDENT HUMAN REVIEW NOT PERFORMED — OPTIONAL FOR THE M08 CLASSROOM PROTOTYPE UNDER CR-010 — REQUIRED BEFORE REAL PUBLIC LAUNCH.**

---

## 0. T0 — governance and implementation preparation

### 0.1 Preflight (2026-12-02)
- Remote `main` = `a4a6f87027f4aeb3ccc36db3c36c9060eb09b097` (unchanged).
- Feature branch `claude/determined-bohr-b2931m` head = `b41c11320764beafd25ad201fd6ba8fc892fc282` (local = remote); working tree clean.
- `git diff 6b5037e b41c113 -- src tests package.json package-lock.json .github` is empty: the application and tests are identical to the accepted tested code `6b5037e`.
- Fixture version `fixture-v8` (`FIXTURE_V8_VERSION`); the six M08 tables, their guards and the closed-world `v8SchemaProblems` are in place.
- Accepted baseline: Vitest 2095 (1941 M01–M07 + 145 Batch 1 + 9 FIX-1), Playwright 312, Windows smoke 26.
- **ACC-M08-B1** and **AUTH-M08-B2** are recorded in `docs/master/09_DECISION_LOG.md` and the four status documents in this T0 commit (no separate ACC-M08-B1 push).

### 0.2 Batch 2 file allowlist (AUTH-M08-B2 §10; `M08_PLAN.md` §I.1)
**Application:**
- `src/domain/messaging.ts`, `src/store/messaging.ts`, `src/server/routes/messages.ts`;
- new `src/server/routes/mod-messages.ts`;
- `src/server/app.ts` — route mount only;
- `src/server/routes/orders.ts` — `STATUS` map only, and only if necessary (the messaging routes keep their own local map, Batch 1 deviation 1, so no change is planned).

**New tests:** `tests/integration/m08-{booking-chat,booking-lifecycle,booking-revocation,reports,moderator-privacy,idor-sweep,m07-compat,booking-concurrency}.test.ts`, with M08-specific support helpers and workers under `tests/support/m08*.ts`.

**Existing tests:** unchanged, except the one authorized diagnostic line (§0.5).

**Documentation:** this report, `docs/engineering/M08_SECURITY_NOTES.md`, the governance and status files.

**Not touched:** every accepted M01–M07 application file (M06/M07 helpers are imported read-only: `bookingViewFor`, `loadVisitCtx`, `REL_ACTOR`, `effectiveStatus`, `canModerate`, `effectiveTimeInTx`), the session infrastructure (`src/server/session.ts`, `src/server/routes/ops.ts`; L-M8-15 stays temporarily accepted), the schema, fixture, migration, seeds and reset, dependencies, the workflow, timeouts and the SQLite busy timeout.

**Stop rule:** if a needed helper is not exported, or a structural defect requires a schema change, implementation stops and the exact deviation is submitted.

### 0.3 Checkpoints and rollback points
| Checkpoint | Content | Rollback |
|---|---|---|
| T0 | This governance record; the §0.5 diagnostic line | `b41c113` |
| T1 | Booking-thread reader/sender sets, GET/POST booking thread, booking send/read, unified inbox and summary, booking projections, multi-party blocks; FIX-1 identity protection reused by every new mutation | T0 |
| T2 | Message reports; `/api/mod/message-reports` list, detail and close with the historical-involvement conflict of interest | T1 |
| T3 | The eight new suites, reviews, gates, tested-code push CI, report and security notes | T2 |

Local commits are pushed only after every gate passes (one tested-code push, then one documentation push), strictly sequentially. Per `M08_PLAN.md` §I.3 no manual dispatch is scheduled for Batch 2; any evidence that would warrant one is reported first.

### 0.4 Test matrix (`M08_PLAN.md` §I.2, Batch 2 scope)
| Suite | Catalogue IDs | Content |
|---|---|---|
| `m08-booking-chat` | N27–N31, N92–N93, N107–N109 | Reader and sender sets on real bookings (Path A self, Path B manager); creation requires current send eligibility; GET never creates; authorized read-only open; role labels; projection key allowlists; no handles, account ids or unauthorized names; inert free text; restriction refuses create and send only |
| `m08-booking-lifecycle` | N33–N35, N98 | The real `effective_status` / `sub_stage` matrix: pending (live and stale), void, cancelled, scheduled, visit_active, awaiting_review, disputed, needs_review, closed:* — sendable versus read-only with the approved reason; history retained |
| `m08-booking-revocation` | N32, N94–N97, N110–N114 | Revoked manager loses read, badge and report rights at once; generation-B and replacement managers excluded; unbound requester excluded; distinct account-holding recipient participates as herself; accountless recipient never a principal; replay after lost permission |
| `m08-reports` | N36–N44, N107 | Report eligibility (current reader, not own message, message in that thread), one per reporter per message, strict categories, no sanctions, no automatic effects, audit ids only |
| `m08-moderator-privacy` | N38–N39, N99–N101 | Moderator authority server-derived and fresh; OPS alone refused; conflict of interest via member, booking party, bound or revoked manager, historical sender, historical reader, reporter; conflicted rows omitted; evidence key allowlist |
| `m08-idor-sweep` | N60 | Every Batch 2 route × every persona × foreign, unknown and malformed ids |
| `m08-m07-compat` | N88, N102–N104 | Blocks never alter booking, consent, visit, money, dispute, incident, notice or clock state; STOP, emergency, cancel, dispute and incident routes unaffected; M01–M07 table checksums identical after every M08 mutation type; no external effects |
| `m08-booking-concurrency` | N53–N54 | Worker races: revocation vs send, block vs send, lifecycle mutation vs send, create vs create; FIX-1 interleavings on the new mutation routes |

Test-only setup on scratch databases builds the distinct account-holding recipient scenario (no fixture change). Every accepted test (2095 Vitest, 312 Playwright, 26 Windows smoke) is preserved; none is weakened.

### 0.5 L-M8-16 diagnostic adaptation (AUTH-M08-B2 §9) — exact one-line change
`tests/integration/m08-concurrency.test.ts:121` (the eight-parallel-sends test):

```diff
-    expect(rs.every((r) => r.ok)).toBe(true);
+    expect(rs.every((r) => r.ok), `L-M8-16: ${JSON.stringify(rs.map((r, i) => (r.ok ? null : { worker: i, error: r.error, message: (r as { message?: string }).message })))}`).toBe(true);
```

- Only the assertion message changes. The predicate, the expected value, the worker count, the barrier, the sequence assertion, the coherence check, setup, cleanup, timing and budget are unchanged; no application code changes.
- The message lists, per worker, only its refusal code or captured exception text (a non-ok result never carries a message body). Successful workers appear as `null`.
- It does not resolve L-M8-16. A recurrence is preserved and investigated; no automatic retry.
