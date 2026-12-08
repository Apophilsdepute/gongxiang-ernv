# VI-2D: orders, negotiations and bookings (AUTH-VI-2D)

Presented for ACC-VI-2D (2026-12-08, Beijing time). Local commits only; **not pushed**.

| Item | SHA |
|---|---|
| Baseline (remote checkpoint) | `26e0b27` |
| VI-2D T0 (preserved) | `4e89284` |
| Group 1 — orders and negotiations | `82bcc8e` |
| Group 2 — bookings and the visit | `3e09147` |
| Final HEAD | the documentation commit that adds this report |

## 1. Owner decisions applied (ACC-VI-2D-T0)

- **D-VI-2D-1:** DESIGN-007G is used as the current order-detail reference. It is **not** claimed to be the historical Option A. The design rules taken from each reference:
  - 007G: the activity first, a transparent amount and an approximate location.
  - 007I: applicant rows with comparable terms, and a structured terms exchange.
  - 007J: explicit terms, money and state; payment labelled as simulated.
  - 007K: separate visit controls and facts.
- **D-VI-2D-2:** the operator tools, recurring plans and the review panel were not restyled. Their function is unchanged.
- **D-VI-2D-3:** the shared `TermsFormShell` (used by the VI-2B C04 and C05 proposal forms and the counter-offer form) was restyled. Data flow, behaviour, authorization and test hooks are unchanged. VI-2B and M05 regressions were verified (§5).
- **D-VI-2D-4:** the order form is a single page with three titled sections: 1 · 服务内容, 2 · 时间与地点, 3 · 报酬与提交. There is no wizard, no new navigation state and no draft persistence; a test checks that local and session storage stay empty.
- **D-VI-2D-5 and D-VI-2D-6:** no slide-to-confirm and no status-filter tabs.
- **D-VI-2D-7:** no order-cover imagery; the category line icon is the only visual (deferred to VI-4).
- **D-VI-2D-8:** two groups, each with its own commit and focused verification, then one full regression.

## 2. What changed (client only, within the T0 allowlist)

### Group 1 (`82bcc8e`)

**Files:** `Orders.tsx`, `OrderForm.tsx`, `OrderDetail.tsx`, `orderViews.tsx`, `Negotiation.tsx`, `negotiationViews.tsx`, `i18n.ts` (7 `vi2d.*` keys), `styles.css` (a scoped `vi2d-*` section), and the new `tests/e2e/vi2d-orders.spec.ts`.

- **Order detail:**
  - An activity header: category icon, title, the single server status badge and the revision.
  - The amount labelled **需求方预算 / Requester's budget**, with the illustrative-amount note.
  - Labelled facts: time, duration, approximate area, place and recipient.
  - The applicants header shows the server's list count.
  - Close is a quieter refusal-style button. Edit, submit and close still come from `can_modify`.
- **Orders list:** a category icon on each row and an explicit budget label.
- **Negotiation terms card:**
  - Category icon and revision.
  - The amount is labelled **已商定金额 / Agreed amount** only when the server's `status` is `agreed`; otherwise it is **最新提议金额 / Latest proposed amount**.
  - The posted or reference price is shown under the amount, with start, duration, area and place as facts.
  - The companion-side privacy line is unchanged.
- **Negotiation actions:** exactly `actions_allowed`, primary first. Reject and withdraw are quieter refusal-style buttons. Every typed or ordinary confirmation is kept.
- **Proposal rows (E03 and 我的协商):** category icon, terms, a pill with the server's banner text, and the labelled amount.
- **Terms form:** the "submitting means you accept this revision" note is a callout with a check icon. The submit button shows a spinner and `aria-busy` only while the real request is pending.
- **Terms history:** a plain revision list with markers. It is not a lifecycle tracker.

### Group 2 (`3e09147`)

**Files:** `Booking.tsx`, `bookingViews.tsx`, `VisitPanel.tsx`, `i18n.ts` (8 `vi2d.*` keys), `styles.css`, and the new `tests/e2e/vi2d-bookings.spec.ts`.

- **Booking:**
  - Activity header, then **预约金额（模拟） / Booking amount (simulated)** with the "simulated payment — no real charge" text.
  - Facts: start, duration and meeting place.
  - For parties: recipient and companion lines.
  - Under **各项确认（分别记录） / Confirmations (each recorded separately)**, the recipient's own consent and the simulated payment are each on their own row.
- **Booking actions:** grouped by concern — meeting place (accept / decline), simulated payment, then cancellation — each shown only when the server allows it. Decline, refuse, withdraw and cancel are quieter refusal-style buttons. The consent card, D3 meeting-detail sheet, payment-key retry and check flow, and uncertain-outcome notices are unchanged.
- **Visit panel:**
  - The visit state and the simulated money are two separate facts.
  - Progress actions come first.
  - A separate, calm **安全与求助 / Safety and help** section holds STOP, emergency and report a problem, with the note "demo only: no emergency service or contact is ever reached". Emergency keeps its danger style and its approved confirmation warning.
- **我的预约 rows:** category icon, time, place, a pill with the server badge, and the labelled amount.

### Unchanged

- Every testid, every accepted-test locator and every exact text.
- The server, store, domain, schema, fixtures, presentation dataset, dependencies, CI, workers and timeouts.
- `actions_allowed` use, recipient consent and arrival consent kept separate, manager authority and revocation, revisions and dual agreement, booking creation, the payment key, expected-version and expected-viewer checks, D3 disclosure, check-in and check-out evidence, and cancellation, dispute and settlement.
- No new client business rule or state transition. The amount label is a direct read of the server's `status`.

## 3. Micro-interactions

- A pending spinner appears only on a genuine in-flight request: the order submit and the terms-form submit. It is static under reduced motion (tested).
- Agreement or payment is never shown before the server confirms it. Tests hold the request **before** it reaches the server for longer than one ~3 s poll.
- A double confirmation sends one request (tested for accept and for payment).
- No automatic retry: a 502 on accept is reconciled to `not_applied`, with exactly one POST (tested).
- Each component keeps its own guard; no shared guard suppresses independent actions.
- No celebratory animation and no mascot in consent, payment, disputes, safety or moderation.

## 4. Deviations (for ACC-VI-2D)

- **D-VI-2D-R1:** in the booking screen the facts card is followed by the existing visit panel, operator tools and consent card, in their accepted order. The recipient's consent card therefore still appears below the operator tools for an operator acting as the recipient (visible in screenshot 14). The order was not changed, so the accepted flows stay as they are; a reorder can be considered in VI-5.
- **D-VI-2D-R2:** the status strings for consent, payment, visit state and money already carry their own labels (for example "长者本人同意：已同意"), so each row shows the server text as is, with a decorative icon and no extra label or colour state.

## 5. Verification (local)

| Check | Result |
|---|---|
| Typecheck, build | pass (after each group and at the end) |
| `npm audit` | 0 vulnerabilities |
| Vitest (full, final code) | **2642/2642**, 148 files, 115.28 s |
| Group 1 focused Playwright (new spec + m03, m04, m05, vi2b-discovery, vi1-foundation, m10) | **338/338** (7.9 min), on the Group 1 code only (the Group 2 edits were set aside for this build) |
| Group 2 new spec alone | 20/20 |
| Group 2 focused Playwright (both new specs + m05, m06, m07, m10) | **248/248** (6.1 min) |
| **Playwright full (final code)** | **790/790** (740 accepted + 50 new), 19.6 min, one run |
| Accepted tests | unchanged: `git diff --name-status 26e0b27..HEAD -- tests/` lists only the two new specs (A) |

**Failed run (recorded):** the first run of `vi2d-orders.spec.ts` had 22/30 passed and 8 failed. Both causes were in the new tests; the application was not changed for them.

1. The test assumed the requester is not offered *counter* while awaiting the other side, but the server does offer it. The test now compares the rendered buttons with the server's own `actions_allowed` instead of a guessed list.
2. The test's hold released the request to the server before holding the response, so the ~3 s poll correctly showed the server's agreed state. The hold now stops the request before it reaches the server.

The corrected tests passed 8/8, then passed within the focused and full runs.

**Not run in Chromium only:** physical-device, assistive-technology and cross-browser checks stay with VI-5. Hosted CI has not run; no push is authorized.

## 6. Screenshots

- **Location:** `docs/engineering/vi2d-screenshots/` — `index.html`, `before/`, `after/`, and `contact/` (8 contact sheets).
- **Coverage:** 20 states × zh/en × 375/1280, before (`4e89284`) and after (`3e09147`).
- **Data:** the real app on a throwaway e2e fixture server (port 8824, never during a full suite), reset per run and seeded through the public API only. The presentation dataset was not used or changed.
- **States shown:**
  - orders list; order detail with applicants; held order; order form;
  - negotiation awaiting the other side; a companion's counter-offer view; negotiation lists for both sides;
  - **order denied** (unavailable);
  - a companion's bookings and venue decision; agreed with booking panel; awaiting venue; confirmed; requester bookings;
  - visit: arrival consent, arrived, in progress for each side, awaiting review.
- **Not captured as screenshots** (each is covered by the new tests instead): the manager without the recipient's consent action, pending and uncertain states, and the emergency warning.

## 7. Remaining decisions

- ACC-VI-2D, including D-VI-2D-R1 and R2.
- Order-cover imagery (VI-4); booking-screen card order and the remaining English desktop evidence (VI-5).
- **Still binding:** OD-VI-ASSETS closed; the thirteen hosted Windows failures and every unresolved concurrency finding; FC-B2-1, N51, L-M8-16, L-B2-2 and the M05 exception; CR-012 open.
- **Not authorized:** VI-2E; VI-3 to VI-5 and VI-4R; a push; reruns or dispatches; a merge or any change to `main`; deployment.

## 8. Preliminary engineering review (owner, 2026-12-08, Beijing time)

- The local engineering verification is satisfactory, pending the owner's visual review. Preserved: `4e89284`, `82bcc8e`, `3e09147`, `3d94a7f`.
- **D-VI-2D-R1 approved:** the accepted booking-card order is kept. Operator-specific presentation may be reconsidered in VI-5, without changing consent or authority semantics.
- **D-VI-2D-R2 approved:** the existing authoritative status descriptions are kept, with no misleading status colours and no duplicate labels.
- No implementation is authorized for these decisions.
- **Evidence preserved:** Vitest 2642/2642; full Playwright 790/790; focused 338/338 and 248/248; all 50 new browser tests; the eight initial focused failures and their exact test corrections; the thirteen hosted Windows failures and every unresolved concurrency finding. No further regression run is required at this stage. OD-VI-ASSETS stays closed.
- **Review screenshots** (screenshot preparation only, no application or test change): `vi2d-screenshots/review/`, Chinese mobile (375 px, 2×) and English desktop (1280 px).
  - Setup: a throwaway fixture server (port 8824, with no suite running) and the public API.
  - The pending and uncertain states come from the screenshot tool intercepting the browser's request **before** it reaches the server, the same mechanism the tests use.

| File | State |
|---|---|
| `21-pending-payment` | Simulated payment pending: the controls are disabled. The confirmation closes when payment starts, as accepted; there is no "paid" state before the server confirms. |
| `21b-pending-accept` | The accept confirmation, pending: "正在提交… / Submitting…", with both dialog buttons disabled. |
| `22-uncertain-outcome` | Accept answered with a gateway error and reconciled: "the latest state does not show the change". The state is still awaiting your response, and nothing was retried. |
| `23-manager-no-consent-action` (+ `23b` full page) | 李女士 (manager) while the booking awaits 李奶奶's own consent: consent "pending", payment "not paid", and no consent action (cancel only, as the server allows). |
| `24-emergency-warning` | The emergency confirmation with the approved demo warning (not confirmed). |

- The existing contact sheets for owner review: `vi2d-screenshots/contact/after-mobile-zh.png` and `after-desktop-en.png` (and the `before-*` sheets).
- **Not authorized:** a push; VI-2E; a merge; deployment. **STOP for ACC-VI-2D.**

## 9. ACC-VI-2D — formal acceptance (owner, 2026-12-08, Beijing time)

- **VI-2D is accepted** for the fictional classroom prototype.
- **Commits preserved:**
  - `4e89284`: T0;
  - `82bcc8e`: Group 1, orders and negotiations;
  - `3e09147`: Group 2, bookings and the visit;
  - `3d94a7f`: report and screenshots;
  - `6af4ea1`: supplementary visual evidence.
- **Visual review:** complete. Approved:
  - the ordinary order, negotiation, booking and visit interfaces;
  - the supplementary screenshots: pending payment, pending acceptance, uncertain outcome, family manager without the consent action, and the emergency warning.
- D-VI-2D-R1 and D-VI-2D-R2 stay approved.
- Every functional, financial, consent and safety contract is preserved.
- No further VI-2D implementation and no further local regression cycle.

### 9.1 Deferred VI-5 visual QA items

These are not implementation authorization. They must be reviewed before the final classroom release. None of them may change action availability, confirmation mechanisms, state transitions or authorization.

| # | Item |
|---|---|
| VI5-2D-1 | Replace completion-style icons beside incomplete payment or consent conditions, which could mislead, with neutral status icons |
| VI5-2D-2 | Assess explicit processing feedback while a simulated payment is pending |
| VI5-2D-3 | Distinguish uncertain-outcome notices visually from positive confirmation notices |
| VI5-2D-4 | Assess how reachable and prominent the safety and emergency actions are on long booking pages |
| VI5-2D-5 | Reconsider the operator-specific order of the consent and administrative controls (with D-VI-2D-R1) |

### 9.2 Evidence preserved

- Vitest 2642/2642; Playwright 790/790; focused runs 338/338 and 248/248; all 50 new browser tests.
- The eight initial focused-test failures and their corrections (§5).
- The screenshot-only method used for the review evidence (§8).
- The thirteen historical hosted Windows failures and every unresolved concurrency finding.
- OD-VI-ASSETS stays closed. This acceptance is not a general CI waiver or a final-release approval.

### 9.3 Consolidated push (authorized once)

- The five local commits above plus this acceptance record, in one push on `claude/nice-wright-j9l9zl`.
- Checks before the push: ancestry, the changed-file inventory and a clean tree.
- Expected: Vitest 2642, Playwright 790, audit 0. Normal hosted CI once.
- No rerun, dispatch, timeout, worker or database-policy change; no merge or deployment.
- The result is recorded in `VI_2E_T0.md` §1.
