# M05 security notes (2026-11-22, Beijing time)

**Final status (2026-11-23, Beijing time): M05 FORMALLY ACCEPTED (ACC-M05)** for the fictional local classroom demo, following owner-reported isolated Windows W1–W10 all PASS. Residual limits below remain in force, physical projector M01 AC8 remains pending, and no PR, merge, deployment, M06+ implementation or original M02 data operation is authorized. Acceptance is not production/security certification.

Scope: M05 as implemented in Batches 1–3 on branch `claude/wonderful-galileo-jt7l4w`.

| Batch | What it contains | Status |
|---|---|---|
| 1 | Schema, store and domain | Accepted (ACC-M05-B1) |
| 2 | HTTP routes and reservation-aware discovery | Accepted (ACC-M05-B2) |
| 3 | Client UI | Accepted (ACC-M05-B3) |

Batch 3 tested code is `a8fa1f5`. The security review ran on `b85bba7`; the later commits change only:
- an M03 test helper;
- the reset-message texts;
- the timeout and diagnostics of one Batch 1 concurrency test.

None of them touches production authorization, sessions or concurrency logic. These notes do **not** certify security and do **not** mean production readiness. The app is a local, fictional classroom demo: synthetic data only, no real users, no payments, no deployment.

## 1. What M05 protects, and how

### Server-side (accepted in Batches 1–2; unchanged in Batch 3)

**Authorization comes only from the server.**
- Every write derives the acting account from the server session.
- All checks run inside one `BEGIN IMMEDIATE` transaction (BC-1).
- A refused request changes nothing: no row, no audit event. This is proven by snapshot tests on an independent connection (BC-2).
- Hiding a button in the UI never grants or removes a permission.

**Party-only reads.**
- `GET /api/proposals/:id` returns the same 404 for a non-party, an unknown id and a malformed id (B2-IC3).
- A requester-side party must still be able to read the recipient (M03 rule). A revoked manager therefore gets 404. That is final for the UI too (B3-IC3).
- E03 uses the exact M03 `canReadOrder` gate (B2-D1).

**Projections built field by field.**
- The companion side never receives an order id, account ids, the requester's or elder's identity, the description, or an address.
- The requester side sees the companion only by public alias.
- `existing_id` is returned only for the caller's own duplicate (B2-IC2, B1-L7).

**Reservation.**
- A live agreement hides the order from all discovery, including C03 (B2-D2).
- Database invariants I1–I12 and I9a–c enforce one reservation per order and immutable revisions and acceptances.

### Client (Batch 3)

| Rule | Implementation |
|---|---|
| **B3-IC1: uncertain writes** | No response, a timeout, a 5xx, or a 2xx without the expected projection is never treated as a failure. Further submissions stay blocked while the result is reconciled from a fresh authorized fetch. Nothing is retried automatically (source-checked: exactly one write call in each of `Negotiation.tsx` and `useCreateFlow`, and no timers). Outcomes are neutral and never claim which request produced a state; see the table below. |
| **B3-IC2: no link to C03 from negotiations** | Negotiation screens contain no `#/listing/` link and do not fetch `/api/orders/` (source checks). When C03 is unavailable, only the caller's **own** single live proposal for that listing is offered. It is looked up in the caller-scoped `GET /api/proposals`, so it reveals nothing about anyone else's negotiation. A duplicate refusal without an own `existing_id` uses a neutral "unavailable" message (CR-006 #8). |
| **B3-IC3: server projections only** | The negotiation screens render only fields from the approved projections. Any 401/403/404 is final for the screen (`useLive` and `liveGate`; `lost` state). A delayed poll can never restore data after a denial, or overwrite a newer own action result (F4: `compareViews` / `pickView`). |
| **B3-IC4: agreed is not a booking** | The agreed banner reads 意向已达成 · 尚未确认预约 ("Terms agreed — not a confirmed booking"). The M06 consent, mock payment, confirmation and meeting-place steps are genuinely disabled buttons with no handlers; a browser test confirms clicking them sends no request. |
| **Stale-revision protection (F2)** | The action is sent with the revision that was on screen when the dialog or form opened. If the negotiation changes underneath, the dialog closes with 协商在您查看期间已更新. |
| **Inputs** | Only catalogue values: dates and times from the order slot or window, or the profile availability; durations from `DURATIONS`; whole-yuan prices from ¥20 to ¥500, kept exactly as typed (F3). The server re-validates everything. No free text (OD-M5-10). |
| **XSS** | Preact text nodes only. There is no `dangerouslySetInnerHTML`, `innerHTML` or `eval` in `src/client`. Links are fixed strings or built by `hrefFor`, which checks the id against `ID_RE` and falls back to `#/me`. |

**B3-IC1 neutral outcomes:**

| Outcome | Meaning | Form state |
|---|---|---|
| reflected | The latest state shows the requested result | — |
| not_applied | The latest state proves the change did not take effect, from the immutable revision and acceptance history | Re-enabled |
| found | One matching negotiation exists; offered as a link only | Stays locked |
| not_found | No matching negotiation exists | Re-enabled |
| inconclusive | No proof either way | Stays locked; manual refresh and 我的协商 offered |
| lost_access | The user lost access to the negotiation | Final |

Create reconciliation compares the result with a snapshot of the caller's own proposal ids taken just before the POST. An earlier closed identical application is never counted as evidence.

## 2. Review results (AI-assisted; independent human review is optional for M05 only under CR-006, and was not performed)

### `/code-review` (high effort) on `334cb1b..7bb5795` (Batch 3 UI)

Seven findings, all handled in review-fix commit `7c81b96`:

| Finding | Problem | Outcome |
|---|---|---|
| F1 | Create reconciliation matched closed proposals | Fixed |
| F2 | Actions used the latest polled revision | Fixed |
| F3 | Per-keystroke price clamping | Fixed |
| F4 | A stale poll overwrote an own result | Fixed (owner-binding conservative ordering) |
| F5 | The inconclusive lock never cleared | Fixed (history-based reconciliation) |
| F6 | The counter form offers slots the server refuses | Server-checked hint and clear error; limitation B3-L2 |
| F7 | No message when the requester has no actable recipient | Fixed |

### CR-006 adversarial AI review (B3-IC1–IC5 checklist)

Verdict before the fixes: not acceptable, one HIGH finding (the same as F1).

| Item | Outcome |
|---|---|
| #1 HIGH: false confirmation from a closed proposal | Fixed |
| #2 2xx with an unreadable body | Fixed (treated as uncertain) |
| #3 Revision drift under an open dialog | Same as F2; fixed |
| #4 Price input | Same as F3; fixed |
| #5 Withdrawal by the other party shown as "confirmed" | Fixed (neutral wording) |
| #6 Timing of a not_applied result and no request timeout | Limitation B3-L4; `api.ts` changes not authorized |
| #7 Wording | Fixed (Path B reopened banner; neutral outcome texts) |
| #8 Duplicate text naming another requester | Fixed |
| #9 No offline indicator on 我的协商 | Fixed |
| #10 Test gaps | Fixed (new unit and browser tests) |

Scope (#10 of the checklist): PASS. No server, store, domain, `api.ts`, `live.ts`, dependency or CI change.

### `/security-review` on `origin/main...b85bba7` (all M05 batches)

**No findings at or above the reporting threshold.** The review covered:
- the guards on the new routes;
- IDOR and non-party 404s;
- the E03 gate;
- recipient authority on Path B;
- projection allowlists;
- SQL parameter binding;
- client XSS and links.

Two observations were below the threshold (confidence ≤ 4) and are not vulnerabilities:
- Path B error ordering could tell an own-side 404 apart from a 400, with negligible information value.
- `placeType`/`areaCode` are enforced by the validator and CHECK constraints rather than by the body parser.

## 3. Residual limits (local classroom demo)

- **Client logic is advisory only.** A modified browser can send any request; the server is authoritative (Batch 1–2 tests).
- **Not every uncertain outcome can be resolved.** If no fresh authorized state can be fetched, the screen stays locked until the user refreshes or leaves.
  - Server guarantees make a later deliberate re-submission safe: `expectedRevision`, idempotent accept, frozen terminal rows, and the live-duplicate refusal.
  - Leaving the screen and coming back starts a fresh view of the latest server state.
- **No request timeout** in the client `api` wrapper (changes not authorized); a hung request shows "submitting".
- **The browser simulations are test-only.** Uncertain writes and empty or failed recipient answers are simulated with Playwright route interception against the disposable e2e server only (B3-D3); no production behaviour was changed.
- **No real identity, payment, consent, address or notification exists.** The M06 steps are placeholders.
- **No penetration test and no independent human review** (CR-006, M05 only).
- **Concurrency guarantees are unchanged.** The invariants (one agreement per order, no agreement on a non-current revision) are still proven by the unchanged Batch 1 race tests with real `BEGIN IMMEDIATE` contention. The only change is a longer per-test limit and timing output for one of them (D-B3-8). One earlier Windows run exceeded the old 5 s limit for a reason not established (B3-L10).
