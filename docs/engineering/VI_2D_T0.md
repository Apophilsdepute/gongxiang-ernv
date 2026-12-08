# VI-2D T0: orders, negotiations and bookings (AUTH-VI-2D-T0)

Date: 2026-12-08 (Beijing time). Branch `claude/nice-wright-j9l9zl`, after the consolidated push `536966d..26e0b27`. Proposal only; **no implementation** until AUTH-VI-2D.

Direction (owner, AUTH-VI-2D-T0):
- the approved Order Detail Option A as the preferred visual reference;
- the approved brand and the VI-1 foundation;
- `VI_INTERACTION_GUIDELINES.md` applied selectively;
- every stage, status, action, permission and amount comes from the server's projection. Nothing is invented, and no linear tracker is drawn over a lifecycle that branches.

## 0. Hosted CI of the consolidated push (recorded as it is)

Push `536966d..26e0b27` (`1cd568c`, `39d5be3`, `d8df9bd`, `26e0b27`). Before it I verified ancestry (fast-forward), a clean tree and the changed-file inventory: client screens, `i18n.ts`, `styles.css`, `Icon.tsx`, new browser specs and documentation; no server, store, domain, schema, fixture, package or CI file.

Run `48120143157` (push, head `26e0b27`, attempt 1): **success.**

| Job | Result |
|---|---|
| linux (`147668179197`) | **success**: audit 0; Vitest **2642/2642** (148 files, 117.87 s); Playwright **740/740** (728 + the 12 FIX-1 tests), 15.3 min; no flaky or retried test |
| windows-unit (`147668178884`) | **success**: Vitest **2642/2642** (148 files), 917.77 s |
| windows-e2e-smoke | skipped on push, as configured |

The results match the expected counts (Vitest 2642, Playwright 740, audit 0). No rerun or dispatch; no budget, worker or database-policy change. A passing job resolves none of the thirteen hosted Windows failures or the concurrency findings.

## 1. Reference status

### 1.1 Order Detail Option A: not identifiable (gap reported)

The owner's private `Design_Reference_v0.7.html` was compared in this session, outside the repository. It is not committed. For the mapping, this document cites only screen titles and short annotation phrases; no image, markup, sample data or other content is copied into the repository.

- The reference catalogue has **no screen, variant or annotation labelled "Option A"**, and no alternative order-detail variants. The only order-detail screen is **C · 需求详情 · Request detail (DESIGN-007G)**: "Activity-first detail, illustrative cover, approximate area, requester, clear total price."
- The brand handoff (`BRAND_LOCK` §1) names "Order Detail Option A" as a prior approved screen design, but the handoff does not contain that design.
- **So I cannot identify the exact approved Option A.** I do not treat 007G as Option A, and I do not reconstruct an approval from memory. Owner decision **D-VI-2D-1** (§8) asks the owner to confirm 007G as Option A or to supply Option A.
- Until then, §3 uses only the 007G *principles* that fit the existing contract. Those are an activity-first header, the approximate area, the recipient context and one clearly labelled amount. I take nothing else from it: no cover photograph, and no 招募中 tag, because no such status exists.

### 1.2 Mapping to the reference catalogue (DESIGN-007E/G/I/J/K)

| Reference screen | Annotation | Current screen | Use in VI-2D |
|---|---|---|---|
| 需求详情 007G | activity-first, cover, approximate area, requester, total price | `OrderDetail` (E01 detail) | header and summary principles; **no cover image** (VI-4); amounts labelled exactly as the server says |
| 发布需求 007E | three guided stages | `OrderForm` (E02) | section grouping only (what, when and where, price and review), one page, no wizard; see D-VI-2D-4 |
| 申请陪伴 007I | introduction, original vs counter compensation, not a booking | proposal create in `Listing` / `Companion` (VI-2B) | through shared `TermsFormShell` / `DurationPrice` only (D-VI-2D-3) |
| 陪伴申请 007I | profiles before prices, no auction ranking | `OrderDetail` proposal list (`ProposalCard`) | proposals in server order; **no ranking or sorting by price** |
| 协商 007I | old vs new terms, accept or counter, "not a booking" | `Negotiation` | the old/new terms comparison card and the "terms agreed — not a confirmed booking" wording. **Not adopted:** chat bubbles inside the negotiation (free text never acts as price acceptance; messaging stays separate, VI-2C) |
| 确认预约 007J | formal terms, compensation, simulated-payment warning | `Booking` (A01) and its `BookingPanel` | the formal terms card and the existing simulated-payment warning |
| 预约成功 007J/005 | celebration with the mascot | — | **not adopted:** no success screen, no mascot (VI-3), no celebration around payment |
| 我的预约 007J/007K | booking list and state; cancel or dispute via details | `Bookings` | cards with the server badge. **Not adopted:** status filter tabs (not an existing feature); D-VI-2D-6 |
| 陪伴服务 007K | state determines actions; separate arrival, consent, check-in/out, settlement | `VisitPanel` | separate sections per concern. **Not adopted:** the reference's linear six-step tracker (§3.6) |
| 到达同意 007K | equal, obvious consent and refusal controls | `VisitPanel` arrival consent; `Booking` consent | equal-weight paired buttons |
| 安全与帮助 007K | STOP, emergency, incident, dispute; the exact demo warning | `VisitPanel` STOP / emergency / incident / dispute | a separate, calm safety section; the existing warning text unchanged |

Also not adopted: the reference's photographs and sample identities, its invented counts and times, its "联系对方" button (an existing messaging link is kept only where it exists today), and its 长辈模式 and text-size controls (not app features).

## 2. Screen and route inventory

Routes from `App.tsx`; every one stays as it is.

| Area (owner list) | Route | Screen file | Shared views |
|---|---|---|---|
| Request creation and management | `#/orders` | `Orders.tsx` (E01 list by status) | `orderViews.tsx` |
| | `#/order-new`, `#/order-edit/<id>` | `OrderForm.tsx` (E02: draft, submit, rescreen on edit) | `orderViews.tsx`, `Policy.tsx` link |
| | `#/order/<id>` | `OrderDetail.tsx` (status, screening/moderation, edit/submit/close, the proposal list) | `orderViews.tsx`, `negotiationViews.tsx` |
| Applications and companion selection | `#/order/<id>` (requester); created from `#/listing/<ref>`, `#/companion/<id>` (VI-2B) | `OrderDetail` list; create forms in `Listing.tsx`, `Companion.tsx` | `negotiationViews.tsx` (`ProposalCard`, `TermsFormShell`, `DurationPrice`, `useCreateFlow`) |
| Proposals, negotiations, counteroffers, price confirmation | `#/negotiations`, `#/proposal/<id>` | `Negotiations.tsx`, `Negotiation.tsx` (counter, accept, reject, withdraw; `RecurringPlan` `LeavePlan`) | `negotiationViews.tsx` (`StateBanner`, `TermsCard`, `Timeline`, `UncertainNotice`) |
| Booking details and lifecycle | `#/bookings`, `#/booking/<id>` | `Bookings.tsx`, `Booking.tsx` (venue, consent, pay, cancel, D3 meeting detail, reschedule note) | `bookingViews.tsx` (`BookingBanner`, `BookingCard`, `OptionDNotice`, `BookingPanel`) |
| Simulated payments | `#/booking/<id>` | `Booking.tsx` (FC-B3-3 key, check status, retry original request) | `bookingViews.tsx` |
| Recipient consent | `#/booking/<id>` (self-account recipient); `#/ops-visit-consent` (OPS, accountless) | `Booking.tsx`; `OpsVisitConsent.tsx` | `bookingViews.tsx` |
| Arrival, check-in, check-out, completion, settlement | `#/booking/<id>` | `VisitPanel.tsx` (arrive, arrival grant/refuse, check-in/out, late check-out, confirm, money state) | `visit.ts` |
| Cancellation and disputes | `#/booking/<id>` | `Booking.tsx` cancel; `VisitPanel.tsx` dispute, STOP, emergency, no-show, recipient unavailable, incident | `ActionConfirm.tsx` |
| Unavailable, restricted, failure states | all of the above | `OrderDenied`, generic denied/404, `UncertainNotice`, `bookingError`, `negError`, restriction banner (M10) | — |

Adjacent, **not in the proposed scope** (D-VI-2D-2): `RecipientConfirm.tsx`, `OpsVisitConsent.tsx`, `OpsVisits.tsx` (OPS tools); `RecurringPlan.tsx` (plans and the `M10BookingPanel` reviews inside the booking screen); `Mod*` (moderation).

## 3. Proposed layouts (375 px frame; components ready for VI-4R)

Common to all: VI-1 tokens; 18 px body; 48 px targets; the existing nav bar with its back link; no new routes. Each screen gets one **summary card** (what, who, when, where, amount) above a **state card** (the server badge and banner) and a **contextual actions** area. Disabled or absent actions keep their existing explanations.

### 3.1 Orders list (`Orders`)
- Grouped by status as today. Each card shows the activity first (the VI-2B `categoryIcon` from `discoverViews.tsx`, imported unchanged, + the localized category), then recipient and relation, schedule, area, the status badge and the discoverable mark.
- Empty state: one line and the existing 发布需求 / New request button.

### 3.2 Order form (`OrderForm`)
- One page, in three titled sections that follow the existing field order: **服务内容** (recipient, category, description), **时间与地点** (schedule kind, start or window, duration, place type, area), **报酬与提交** (price, the policy link, save and submit).
- Inputs keep their labels, errors and the server's rescreen notice ("editing a submitted order is rescreened"). Submit shows a spinner only while the real request runs.
- No wizard and no step counter (D-VI-2D-4).

### 3.3 Order detail (`OrderDetail`) — the Option A slot
- **Header:** the activity (icon + category) as the title, the status badge and discoverable mark; then the approximate area (city · district, never an address); the recipient and relation.
- **Summary card:** schedule, duration and amount. The amount is labelled **"Your proposed price"** (`price_fen`, the requester's proposal), never "total" or "agreed".
- **Screening and moderation:** the existing notice and `RuleList`, unchanged in meaning.
- **Actions:** edit, submit, close, only when `can_modify` allows them today; close keeps its `ActionConfirm`.
- **Proposals ("陪伴申请"):** `ProposalCard`s in server order; each shows the alias, origin and the proposal's current terms with its own label; no price ranking.
- No cover image (VI-4), and no 招募中 tag.

### 3.4 Negotiations list (`Negotiations`)
- Live and closed groups as today. `ProposalCard`: the counterpart's role or alias, the activity and start, the current amount labelled by status (proposed while open, agreed when agreed), and the state badge.

### 3.5 Negotiation (`Negotiation`)
- **State banner** first (`StateBanner`: awaiting me, awaiting the other side, agreed — "not a confirmed booking", reopened, closed).
- **Terms card:** previous vs current terms side by side when a counter exists: start, duration and amount, with the old value struck through and the new value emphasized. These are labelled 原方案 / 新方案 as in 007I, and use only `revisions` from the server.
- **Actions:** accept, counter, reject, withdraw, from `actions_allowed` only. Accept and counter are equal-width; reject and withdraw are secondary and keep their confirmations.
- **Counter form** (`TermsFormShell`) in place, as today.
- **History** (`Timeline`) collapsed under the actions.
- **Booking hand-off:** the requester's `BookingPanel`; the companion's link to its bookings.

### 3.6 Bookings list and booking (`Bookings`, `Booking`, `VisitPanel`)
- **Booking header:** activity, the start and duration, the public venue label, and the counterpart (role label only for the companion projection).
- **State:** the server badge (`badgeOf`) and `BookingBanner`, and for M07 bookings the visit state and `effective_status`. **No linear tracker.** The lifecycle branches (refusal, withdrawal, cancellation, no-show, recipient unavailable, STOP, emergency, dispute, needs review, late check-out), so a fixed line of steps would mislead. Instead, a short **facts list** shows what the server reports as true now: venue accepted or not; consent (pending, granted, refused, withdrawn); payment (not paid, paid simulated, released simulated); visit state; money (none, held, released, paid out). Each fact has its own label.
- **Amounts:** one "agreed amount" (`amount_fen`) with the existing "simulated, no real money moves" text. Settlement is shown only from `money`; nothing is computed on the client.
- **Actions** grouped by concern, each from its own server list:
  - venue: accept / decline;
  - consent: grant / refuse / withdraw (equal-weight pair);
  - payment: pay, check status, retry original request (FC-B3-3 unchanged);
  - visit: arrive, arrival grant / refuse (equal-weight pair), check-in, check-out, late check-out, confirm;
  - cancellation: cancel (confirmation dialog).
- **Safety and problems:** a separate section with a calm, non-animated style: STOP, emergency (with the exact existing demo warning), incident, dispute, no-show, recipient unavailable, each from `actions_allowed` with its confirmation.
- **D3 meeting detail:** the existing sheet and its token handling, restyled only.
- **Recurring plans and reviews** (`M10BookingPanel`) keep their current markup; they inherit only the shared card classes (D-VI-2D-2).
- `Bookings` list: `BookingCard` with the badge, activity, start, venue label and counterpart. No status filter tabs (D-VI-2D-6).

### 3.7 States
- Loading: placeholders only while genuinely loading (the VI-2B rule).
- Denied / not found: the existing generic state; it never reveals that a record exists.
- Uncertain outcome: `UncertainNotice` and the payment reconcile states. These are neutral and never shown as a refusal.
- Restricted: the existing restriction banner and the server's refusal text.

## 4. Existing contracts (unchanged)

- **Authority:** buttons only from `can_modify`, `actions_allowed`, `decisions_allowed` and `visit.actions_allowed`; the server re-checks everything (R3). A disabled look never stands in for authorization.
- **Versions:** order `expectedRevision`; proposal revision ordering (`isOlder`, `STATUS_RANK`); booking `version`; visit `expectedVersion` = the shown `visit.version`. A stale answer re-reads; nothing is re-sent.
- **Uncertain writes** (status 0, 5xx, or an unreadable 2xx): never retried automatically. The screen reconciles from a fresh authorized read (`ActionOutcome`, `PayReconcile`).
- **Payment (FC-B3-3):** one UUIDv4 per unresolved attempt. "Check payment status" is a GET; "retry original request" re-sends the same key, only after an authorized read shows the booking still payable at that version. Without a secure UUID it fails closed.
- **Identity:** `useLive` re-reads on identity change; stale completions are discarded; a 401/403/404 is final for the screen.
- **D3:** the meeting detail is fetched on open, held under an access token, and discarded on close, navigation, reset, identity change or loss of access.
- **Consent separation:** manager authorization, the recipient's visit consent and arrival consent stay distinct actions with distinct labels; OPS consent stays operator-only with no acting persona.
- **Privacy:** the companion projection shows no requester or recipient identity; discovery and lists never show raw descriptions to companions; the approximate area only.
- **Pending guards:** each screen keeps its current guard. VI-2D adds **no broader guard**. Where a screen today blocks only the operation in flight, independent operations stay independent.

## 5. Micro-interaction placement (VI-MICRO-1, selective)

| Place | Interaction | Condition |
|---|---|---|
| Submit, accept, counter, pay, check-in/out, confirm | spinner in the button while the real request runs | removed under reduced motion; the label stays |
| Terms card after a counter | a short highlight of the changed values | only after the server returns the new revision; none under reduced motion |
| Order submit / proposal accept | a calm confirmation notice from the returned state | no confetti, no mascot |
| Consent, payment, dispute, STOP, emergency, incident, cancellation | **no playful animation**; standard dialog focus only | — |

**Slide-to-confirm: not proposed.** Every consequential action already has a confirmation dialog or an explicit button. A slider would add a second mechanism and a gesture that is harder for older users and for keyboard and assistive-technology users. D-VI-2D-5 records the choice.

## 6. Exact file allowlist (for AUTH-VI-2D)

Client presentation only:
- `src/client/screens/Orders.tsx`, `OrderForm.tsx`, `OrderDetail.tsx`, `orderViews.tsx`;
- `src/client/screens/Negotiations.tsx`, `Negotiation.tsx`, `negotiationViews.tsx`;
- `src/client/screens/Bookings.tsx`, `Booking.tsx`, `bookingViews.tsx`, `VisitPanel.tsx`;
- `src/client/components/Icon.tsx` (new line icons only, if needed);
- `src/client/i18n.ts` (new `vi2d.*` keys only; existing strings unchanged);
- `src/client/styles.css` (scoped `vi2d-*` classes);
- new `tests/e2e/vi2d-*.spec.ts`;
- docs: `docs/engineering/VI_2D_REPORT.md`, `docs/engineering/vi2d-screenshots/`, the status files and the decision log.

Not touched: `App.tsx` and routes; `api.ts`, `live.ts`, `negotiation.ts`, `booking.ts`, `visit.ts`, `m10.ts`, `identity.ts`, `order-form.ts`; the OPS, moderation and recurring-plan screens (unless D-VI-2D-2 says otherwise); `Listing.tsx` and `Companion.tsx` (they change only through the shared `negotiationViews.tsx`, D-VI-2D-3); the server, store, domain, schema, migrations, fixtures and the presentation dataset; dependencies, CI, workers and timeouts; every accepted test.

Any locator break in an accepted test means: stop and report, never edit.

## 7. Verification criteria

- Typecheck, build and audit 0.
- New `vi2d-*` browser tests, zh/en × mobile/desktop, including:
  - order, proposal, booking and visit screens show only server-provided actions; a removed action is not shown;
  - amounts carry their own labels (proposed, agreed, simulated); no amount is computed on the client;
  - no linear step tracker is rendered; each lifecycle fact appears separately;
  - consent and arrival-consent pairs are equal in size;
  - the safety section has no animation; reduced motion removes every new transition;
  - payment keeps one key per attempt and never auto-retries (with route interception);
  - an uncertain answer is never shown as a refusal;
  - an action pending on one booking or proposal does not disable an independent action elsewhere;
  - no horizontal overflow at 375 px; 48 px targets; focus order and accessible names.
- Mutation checks: for example, an injected client-side extra action or an auto-retry must be detected.
- Focused Playwright after each group: the new spec plus `m03`, `m04`, `m05`, `m06`, `m07` and the VI-2B specs.
- One full Vitest + Playwright run at the end. Expected: Vitest 2642 unchanged; Playwright 740 + the new tests.
- Screenshots: zh/en × 375/1280, before and after, real app with isolated fixture data; contact sheets.

## 8. Split recommendation

VI-2D covers about 2 900 lines in 11 screen files. I recommend **one authorization, two implementation groups, one acceptance**:
1. **VI-2D-1:** orders and negotiations (`Orders`, `OrderForm`, `OrderDetail`, `orderViews`, `Negotiations`, `Negotiation`, `negotiationViews`). One local commit; focused verification.
2. **VI-2D-2:** bookings and the visit (`Bookings`, `Booking`, `bookingViews`, `VisitPanel`). One local commit; focused verification.
3. Then one full suite, one report and screenshot package, and **one ACC-VI-2D**.

Splitting into two separate authorization and acceptance cycles would add a review round without lowering risk, because the groups share no files apart from `styles.css` and `i18n.ts`. If the owner prefers to review VI-2D-1 visually before VI-2D-2 starts, I can stop between the groups.

## 9. Genuine owner decisions

- **D-VI-2D-1 (blocking for §3.3 only):** Order Detail Option A is not in the reference or the handoff. Either confirm DESIGN-007G 需求详情 as Option A, or supply Option A. Otherwise §3.3 proceeds on the 007G principles listed in §1.1, without claiming Option A.
- **D-VI-2D-2:** scope. I recommend that the OPS screens (`RecipientConfirm`, `OpsVisitConsent`, `OpsVisits`), the recurring-plan screens and the M10 review panel stay outside VI-2D. They inherit only the shared VI-1 classes, and their restyle is deferred to VI-4R or VI-5.
- **D-VI-2D-3:** the shared `negotiationViews.tsx` restyle also changes the VI-2B proposal-create forms in `Listing` and `Companion`. Recommended: accept, and verify with the VI-2B specs.
- **D-VI-2D-4:** the order form stays one page with three titled sections, not the reference's three-stage wizard.
- **D-VI-2D-5:** no slide-to-confirm (§5).
- **D-VI-2D-6:** no status filter tabs on 我的预约 / 我的协商 / 我的陪伴需求; the existing grouping stays.
- **D-VI-2D-7:** the order-detail cover imagery is deferred to VI-4, with the other prepared media.
- **D-VI-2D-8:** the split in §8.
