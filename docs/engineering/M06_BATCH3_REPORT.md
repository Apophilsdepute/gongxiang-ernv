# M06 Batch 3 implementation report (T5, T6, T7)

**Status: IMPLEMENTED, NOT ACCEPTED.** Authorized by AUTH-M06-B3 (2026-11-24, Beijing time). ACC-M06-B3, the owner's Windows W1–W10 and ACC-M06 are separate owner decisions, and none of them is presumed here.

**Scope:** a fictional, isolated, local-only classroom prototype. This is not production readiness or a security certification.

**INDEPENDENT HUMAN REVIEW NOT PERFORMED — OPTIONAL FOR CLASSROOM PROTOTYPE UNDER CR-008 — REQUIRED BEFORE REAL PUBLIC LAUNCH.**

| Item | Value |
|---|---|
| Starting checkpoint | `492bda20056cd8a10c656058781e8cdf97777d64` (accepted Batch 2 plus CR-008 documents) |
| Branch | `claude/m06-b2-booking-api` (no PR, `main` unchanged) |
| Design | Batch 3 plan Revision 0 + Final Addendum B3-R1–R5; FC-B3-1–3 |
| Decisions | B3-Q1 to B3-Q5 approved |

**Not done (not authorized):**
- server, store, domain, schema, fixture or migration changes;
- new dependencies or CI configuration changes;
- a production ledger, audit or diagnostics endpoint, or a clock change;
- a PR, a merge, `main`, a deployment, M07+;
- any access to the original Windows M02 installation, its database or its backups.

## 1. Commits

| SHA | Content |
|---|---|
| `7f29551` | T5/T6: booking UI, unit and browser tests, bounded M05/M04 test edits |
| `8dc5611` | Code-review fixes (§7) |
| `a2ae6c7` | Adversarial-review fix: an unresolved payment attempt survives leaving and reopening the screen (§7) |
| *(this commit)* | This report, `M06_SECURITY_NOTES.md`, `M06_WINDOWS_RUNBOOK.md` |

## 2. What was built (T5, client only)

**Routes (B3-Q1):**
- `#/booking/<id>`: the A01 booking screen.
- `#/bookings`: 我的预约, reached from the 我 tab.
- `#/ops-visit-consent`: reached from the OPS console.

**F02 booking panel (requester only)**, replacing the disabled M05 placeholders:
- shows the server's booking summary;
- offers Book **only** when the proposal is agreed and `booking-options.can_create` is true; venues come only from the server (B3-R4);
- otherwise shows the server's localized reason, with a link to an existing booking when the server returns `existing_id`;
- the companion sees only a link to its own bookings.

**Option D wording (FC-B3-2):**
- `one_used` is presented as "the recipient has refused once; one more renegotiation may remain". The server decides whether that renegotiation is possible.
- The server's `recipient_declined` for the declined revision, after a single decline, is shown as "a new start time or duration is required". After two declines the panel says the request has ended.
- A price-only change never re-enables Book.

**A01 booking screen.** Every button comes from the server's `actions_allowed`, and every action asks for confirmation.
- **Requester:** pay and cancel.
- **Self-recipient:** the consent card ("only you can decide; a family authorization cannot replace your consent").
- **Companion:** venue accept or decline, cancel, and "Meeting details" only when `meeting_detail_available` is true.
- Every screen labels the payment as simulated, with no real charge.

**Payment (FC-B3-3):**
- **The key:** one UUIDv4 per unresolved attempt, from `crypto.randomUUID()` in a secure context only. Otherwise payment **fails closed**: no `Math.random` fallback and no request sent.
- **Network error or 5xx:** never retried automatically. "Check payment status" is a **GET**. "Retry original payment request" is an explicit POST with the **same key**, offered only when an authorized read shows the booking still pending and payable at the same version.
- **When status cannot be read:** payment stays locked with a neutral message.
- **Leaving the screen:** the attempt survives leaving and reopening the screen. It is held in memory only and cleared on reset, and it restarts locked until the user checks.

**D3 meeting-detail sheet (B3-R5):**
- fetched only when the companion opens it, and held only in component state under an access token (booking, persona, reset epoch, open sequence);
- discarded on close, navigation, reset, persona change, a 401/403/404, or a projection that no longer allows it;
- a late response for a stale token is dropped;
- never stored, and never in the URL or history.

**OPS visit consent:**
- opens the neutral context;
- lists only accountless recipients' bookings that have actionable decisions, offering only those decisions, with no price;
- labelled as a simulation.

**i18n:** zh/en for every new string. **B1-L1 is fixed:** the reset texts now say fixture-v6.

## 3. Test results (actual)

| Run | Typecheck | Vitest | Playwright (zh/en × 375/1280) |
|---|---|---|---|
| Baseline `492bda2` | clean | 1579/1579 | 226/226 |
| `a2ae6c7` (final code) | clean | **1594/1594** (67 files) | **266/266** (7.6 min) |

New tests:
- **Unit:** `tests/unit/m06-client.test.ts` adds 15 tests covering routes, badges, Book gating, Option D notes, UUID fail-closed behaviour, payment outcome and reconciliation, D3 lifetime and token, and source checks (no storage, no `Math.random`, no timers; D3 fetched only by `Booking.tsx`; a single pay POST site).
- **Browser:** `tests/e2e/m06.spec.ts` has 10 scenarios, each run in zh/en at 375 and 1280 px (40 runs):
  1. Path B end to end, with OPS consent, double-click pay (exactly one POST), the D3 sheet and the F02 summary.
  2. Path A with the own-account consent card; OPS never lists it.
  3. Option D: refusal → reschedule required; a price-only re-agreement still refused; a new start allows one booking; the second refusal ends the request.
  4. Uncertain payment: committed-then-500 reconciles to paid; a lost request offers Retry with the same key; an unreadable status stays inconclusive and locked.
  5. An unresolved attempt survives leaving and reopening the screen, and only the same key is used.
  6. No secure UUID: payment fails closed and sends no POST.
  7. D3 lifetime: an intercepted after-end projection closes the sheet; a refused detail shows only "not available"; a late response is dropped.
  8. Cancellation and revocation: the companion keeps the cancelled history with the neutral reason and no D3; the revoked manager loses access.
  9. OPS withdrawal of a confirmed visit, including the intercepted in-window offer, followed by release and cancellation.
  10. The 我的预约 entry, the list, and reset clearing bookings.

**FC-B3-1, ledger evidence:** there is no production ledger endpoint and no test database inspection. Exact charge, release, audit and version invariants are proven by the accepted suites:
- `bookings-http-concurrency`: create vs create, and double pay with the same and with different keys, each ×10;
- `bookings-concurrency`, `bookings-store` and `bookings-atomicity`.

All of these pass in the 1594 above.

**Screenshots:** 24 per viewport under `test-results/screens/{mobile,desktop}/{zh-CN,en}-m06-01 … m06-12-*.png`. They cover the panel, the companion venue step, OPS consent, the confirmed booking, the D3 sheet, the consent card, both Option D notes, payment retry, the closed D3 sheet, OPS withdrawal and the list. They are produced by the Playwright run and are not committed (the M05 practice).

## 4. Bounded edits to existing files

**Client** (listed in B3-R2):
- `router.ts`
- `App.tsx`
- `negotiation.ts` (F02 type)
- `screens/Negotiation.tsx` (panel instead of placeholders)
- `screens/negotiationViews.tsx` (`M06Steps` removed)
- `screens/Me.tsx` (entry)
- `screens/OPS.tsx` (link)
- `i18n.ts`
- `styles.css`

**Tests** (B3-Q2):
- `tests/e2e/m05.spec.ts`: three superseded disabled-M06 assertions now check "requester: server-driven panel; companion: no panel, writes nothing".
- `tests/unit/m05-client.test.ts`: one superseded source check now asserts the panel is requester-only. Every privacy, uncertain-write, stale-revision and revocation assertion is unchanged.

## 5. Deviation

**D-M6B3-1:** `tests/unit/m04-client.test.ts` contains a one-assertion check that the reset notice names the current fixture version. It now expects fixture-v6 instead of fixture-v5. This follows directly from the planned B1-L1 text fix in `i18n.ts`, but that test file is not in B3-R2's list. **Owner approval requested.**

## 6. Limitations

- **B3-L1:** a full page reload loses an unresolved payment attempt, because it is in memory only. A later Pay would mint a new key. The server still prevents any second charge (C1 and the unique ledger indexes).
- **B3-L2:** visit-window and after-end UI states are shown through Playwright interception (B3-Q3). The server semantics are proven by the controlled-clock integration tests.
- **B3-L3:** local browser runs used Chromium 1243 instead of the pinned 1255. CI uses its own pinned build.
- **B3-L4:** the fresh-session adversarial agents could not run probes, because they inherited this session's planning mode (§7). Executable adversarial probes were therefore run **from the implementing session**, which makes them less independent.
- **Open owner decision, probe-confirmed:** re-authorizing the **same** manager after a revocation brings back that manager's read access and, during the visit window, the companion's D3 (§7, finding A1). This is server behaviour from Batch 1/2 and outside the Batch 3 scope.
- **Carried over:** R1–R10, B1-L2–L5, B2-L0 and B2-L2–L5 stand as acknowledged (B1-L1 and B2-L2's client half are fixed here). M01 AC8 is still pending.

## 7. Reviews

**AI `/code-review` (high effort, `492bda2..HEAD`):** 5 minor findings, **all fixed** in `8dc5611`.
1. A stale "payment inconclusive" notice stayed after a poll showed the booking confirmed.
2. Visits that had ended were listed as in progress.
3. A `booking_exists` refusal had no link to the existing booking.
4. There was no browser test for fail-closed payment.
5. The unmount cleanup set state while unmounting.

**AI `/security-review` (subagent, `492bda2..HEAD`): no high-confidence vulnerabilities.** It checked:
- XSS: text-only rendering and `hrefFor` with an id allowlist;
- open redirect and path injection;
- D3 persistence and lifetime;
- payment key generation and retries;
- cross-persona module state and CSRF.

**Adversarial review:**
- **Fresh-session agent 1** traced the code but could not run probes (planning mode).
- **Fresh-session agent 2** was blocked by the same mode after creating one check file. That file was deleted, and it inflated an intermediate count once, to 1595.
- **Executable probes, run from this session on scratch databases and deleted afterwards:** all passed.

  | Probe | Result |
  |---|---|
  | Consent forgery: manager → 404, companion → 404, OPS while acting as a persona → 409, OPS on an own-account recipient → 404; no write | PASS |
  | Payment: another payer's key → generic 409; replay after cancellation → 409; while restricted → 403; after an in-window revocation → 404 | PASS |
  | D3: only the confirmed, eligible companion before the end (200); everyone else 404; the companion after the end 404 | PASS |
  | Re-authorization of a revoked manager | **Finding A1** (below) |

**Agent 1 findings and what happened to them:**

| # | Severity | Finding | Outcome |
|---|---|---|---|
| A1 | Medium | Re-authorizing the same manager after revocation restores access | **Probe-confirmed.** During the window: the companion's D3 returns 200 and the manager can read the confirmed booking again. Before the start: the booking stays cancelled, and only its history is readable again. **Not changed:** it is a server-side question outside Batch 3, so it needs an owner decision (keep it as derived, reversible authority, or require the original authorization). |
| A2 | Low | Leaving and reopening the screen could mint a new payment key | **Fixed** (`a2ae6c7`), with a browser test. A full reload remains B3-L1. |
| A3 | Low/info | The companion can infer requester-side holds from `actions_allowed` and `sub_stage` | **Recorded.** §9.3 allows the sub-stage. |
| A4 | Low | An open D3 sheet stays visible while the device is offline | **Recorded.** The client cannot learn about a revocation while offline; the sheet closes on the next authorized poll. |

## 8. CI

| Run | Head | Linux (typecheck, tests, build, audit, full Playwright) | Windows unit | Windows browser smoke |
|---|---|---|---|---|
| push [45359269389](https://github.com/Apophilsdepute/gongxiang-ernv/actions/runs/45359269389) | `a2ae6c7` (final code) | ✅ | ✅ | skipped (push) |
| **manual dispatch (B3-Q4)** [45360864698](https://github.com/Apophilsdepute/gongxiang-ernv/actions/runs/45360864698) | `09fe096` (final code + documents) | ✅ | attempt 1 ❌ (see below), **attempt 2 ✅** | ✅ |

**CI 3/3 at the final checkpoint:** Linux, Windows unit and Windows browser smoke all passed in run 45360864698, with Windows unit passing on its second attempt.

**Attempt 1 failure.** The first test of the accepted Batch 1 suite `bookings-concurrency` ("6 parallel pays with the SAME key") hit Vitest's default 5 s timeout on the Windows runner. The `afterEach` cleanup then failed with `EPERM`, because a worker thread still held the scratch database. Batch 3 does not touch this suite, and it passed in every other CI run (for example 45359269389 at `a2ae6c7`). Only the failed job was re-run, within the same dispatched run (the M05 "both attempts" precedent). No test or CI file was changed.

**Recommendation for the owner (not done):** give `bookings-concurrency` explicit timeouts, the same way Batch 2 did for its app-per-case tests. It is a Batch 1 test file outside the Batch 3 scope, so this needs approval.

## 9. Owner Windows W1–W10

The runbook is `docs/engineering/M06_WINDOWS_RUNBOOK.md`: `C:\gx-m06-sandbox`, port 8798, target 2026-12-14. The fixture-v5 starting database is created by M05 code inside the sandbox. Every check records "original M02 untouched".

## 10. Stop point

Batch 3 is implemented, tested and reviewed. Still to come:
- the final CI evidence (§8 addendum);
- the owner's W1–W10;
- the owner's decisions on D-M6B3-1 and finding A1;
- ACC-M06-B3 and ACC-M06.

There is no PR, no merge and no deployment.

## Addendum B: owner decisions before acceptance (2026-11-24)

The owner recorded these limited dispositions for the fictional, isolated, local-only classroom prototype. Sections 1–10 above are unchanged and remain the review history.

- **D-M6B3-1: APPROVED.** The bounded change to `tests/unit/m04-client.test.ts` is accepted. It updates the two fixture-version assertions and their comment from fixture-v5 to fixture-v6, following the authorized B1-L1 UI correction. All other M04 tests are unchanged.
- **A1: ACCEPTED AS A KNOWN MEDIUM LIMITATION, FOR CLASSROOM USE ONLY.**
  - **What is accepted:** the existing derived-authorization behaviour. If the same manager receives a new valid authorization after a revocation, it may restore that manager's read access and, during an in-window confirmed visit, the companion's D3 access.
  - **What is not authorized:** a server-side correction in Batch 3. This is **not** approved as public-product behaviour.
  - **Before any real-user deployment:** authorization-generation binding, revoked booking access and renewed recipient consent must be reviewed explicitly, together with the mandatory independent human security and privacy review (CR-008). This acceptance does not waive that future gate.
- **D-M6B3-2: APPROVED FOR CLASSROOM ACCEPTANCE ONLY.**
  - **The deviation:** the fresh-session adversarial AI agents could not run their probes because of the planning-mode restriction.
  - **The accepted substitute:** the implementer-run probes on disposable data, the completed AI code and security reviews, and the passing automated regression evidence.
  - **Its status:** an explicitly accepted review-procedure deviation. It is **not** a claim that the original fresh-session executable requirement was met. B3-L4 remains documented.
- **Limitations:** B3-L1–B3-L4 and the applicable inherited limitations are acknowledged. The intermittent Windows timeout in `bookings-concurrency` (CI 45360864698, attempt 1) is still tracked. No change to that accepted test is authorized.
- **Still pending:** ACC-M06-B3 is **not** granted. The owner's Windows W1–W10 and ACC-M06 remain separate decisions.

**INDEPENDENT HUMAN REVIEW NOT PERFORMED — OPTIONAL FOR CLASSROOM PROTOTYPE UNDER CR-008 — REQUIRED BEFORE REAL PUBLIC LAUNCH.**
