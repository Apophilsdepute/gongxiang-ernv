# 4. Functional workflows and state invariants

The following are **proposed implementation-level interpretations** of confirmed PRs, not newly approved product policies. A future developer must maintain the invariants. Exact enum names and database design are intentionally not chosen.

## 4.1 Core record relationships

- **Account:** authentication identity; multiple capabilities may be attached to one account.
- **Recipient profile:** elderly person being served, optionally **without** an account.
- **Family authorization:** identifies one active family manager for a recipient; verified recipient authorization has its own evidence/status.
- **Companion profile:** provider activities, basic rate/availability, verified eligibility and safety-training status.
- **Order:** requested service, category, price proposal, window, approximate area and moderation state; link to requester and recipient.
- **Application / direct booking proposal:** initiation source, candidate requester/companion, agreed terms and counteroffer history.
- **Appointment:** finalized date, duration, location type, consent gates, participants, status and check-in/out history.
- **Payment ledger (mock):** payer, service amount, possible future fee placeholder, authorization, refund/settlement/dispute state; **never actual money**.
- **Message thread:** either social DM with request acceptance or order-linked conversation with authorized participants.
- **Social content:** posts, comments, likes, follows, media consent and moderation state.
- **Review/report:** ordinary selective review separate from confidential safety complaint.
- **Audit event:** important permission, consent, price, booking, moderation and financial state changes.

## 4.2 Marketplace invariant: minimum required fields

A publishable fictional order must contain a permitted activity description/category, duration, suggested time or time window, proposed price in yuan, geographic approximate area, meeting place type, and a valid requester/recipient association. It must not reveal residential address, personal ID, telephone number or other extraneous private information publicly. Edited orders are rescreened.

## 4.3 Proposed order life cycle

**Draft → Screening → Published / Held for Review / Rejected → Matching → Closed / Cancelled / Archived.**

- Screening happens at initial publication *and* material edits.
- Only approved companions discover published detailed orders.
- A closed or canceled order is no longer an open invitation to apply.
- Direct bookings from companion profiles skip public order publication, but use the same booking, consent and financial rules afterward.

## 4.4 Negotiation and booking state machine

Suggested sequence:

1. **Interest expressed:** order application or direct booking request, neither a commitment to visit.
2. **Terms proposed:** activity, fee, duration, schedule type, meeting type and approximate area.
3. **Counteroffer pending** (optional): latest proposal is unaccepted until both sides explicitly agree to identical terms.
4. **Terms agreed:** finalized exact time and amount. Any material change restarts the relevant approvals.
5. **Recipient pre-visit consent simulated and recorded:** independent of family manager's own approval.
6. **Mock payment accepted:** ledger records an internal paid/authorized state; no external provider call.
7. **Booking confirmed:** relevant fake meeting details disclosed only to the selected companion.
8. **Companion arrives / recipient reconfirms consent:** if rejected, no check-in or visit; use cancellation/incident response.
9. **Checked in → Checked out → Awaiting requester completion review.**
10. **Completion confirmed / undisputed timeout / disputed:** determines mock payout eligibility.
11. **Settled / refunded / escalated:** coherent final ledger state; reviews then available according to policy.

**Non-negotiable invariants:** No appointment check-in without arrival consent. No booking confirmation without accepted final terms plus pre-visit consent and mock payment state. No selected companion's private address access before authorization. No payout during unresolved dispute. No duplicate bookings or payouts from repeated taps/events. Users cannot accept their own fabricated companion offers via role escalation except within explicitly authorized fictional demo operator tooling.

## 4.5 Scheduling and cancellation

- An order can advertise **fixed** date+start+duration or **flexible** acceptable window+duration.
- Final appointment always resolves to a single agreed time before confirmation.
- Proposed recurring visits are distinct appointment instances with individually revocable consent.
- Simulate reasonable-notice, late cancellation/no-show and emergency exemption paths; numerical penalties and exact deadlines are **open**, not invented.
- A recipient's refusal/early termination is always respected. Any financial question is handled separately.

## 4.6 Dual consent and distinct authorizations

Three permissions must never be conflated:

1. **Family manager authorization:** recipient independently agrees that one manager can administer their recipient profile.
2. **Visit consent (PR-013):** independent prior agreement to a specific finalized visit and reconfirmation upon arrival.
3. **Photo/video publication authorization:** standing, intelligible and separately revocable consent with defined public scope.

For an accountless recipient, the demo uses a clearly labeled **synthetic direct-confirmation event** recorded by authorized demo tooling. It does not claim to validate a real person. Future real-world verification processes are unresolved.

## 4.7 Disclosure and revocation boundaries

Before selection: approved companions see service, approximate area, price, schedule, duration and activity only. After final authorization: the selected companion receives minimum necessary fake contact/meeting detail. Upon cancellation, restriction or expiration: any access link must become unavailable. Reviewers get access only on a demonstrable need-to-know basis.

## 4.8 Two messaging types

- **Social DM:** any registered account can make a request; the recipient must accept before regular messaging. Block/report controls are available.
- **Appointment chat:** requester's and companion's authorized booking channel; may be active before final confirmation for logistics, without leaking recipient address or phone prematurely.
- Chats must not silently interpret free-form text as payment authorization or binding price acceptance. Structured states are authoritative.

## 4.9 Moderation, incidents, suspension and reviews

- Screen orders (and edits), posts and comments. Ordinary fixtures pass; suspicious fixtures are held/flagged; a reviewer can approve/reject/remove with reason.
- Emergency safety incidents are distinct from ordinary service disputes and star ratings. Escalation is severity-based, with **simulation** labels for contact notifications.
- An account may be temporarily restricted by risk signal; consequential suspension requires human review and appeal path. Raw report count is not proof.
- Reviews are eligible only after relevant booking lifecycle; companion profile reviews can be public while sensitive client feedback remains private/limited according to defined permissions. Where reviews could retaliate, hide counterpart review until both submit or a review period closes.
- Photo standing authorization can be revoked and a takedown case opened. Revocation is not a promise to erase screenshots or independent third-party copies.

## 4.10 Transaction and reset rules

- All transactions in the classroom prototype are fictional; amounts are for UX demonstration only.
- Use an internal mock ledger with invariant: one logical booking/payment intent → at most one successful mock charge and one authorized mock payout; failed/retried events must be idempotent.
- A disputed transaction remains pending review; an undisputed completion may settle after a configurable *mock* review period. Exact real settlement window remains open.
- Authorized reset restores a **versioned fixture set** across users, orders, applications, conversations, consent records, photo permissions, incidents, mock money and social posts. It is explicitly disabled outside the isolated demo environment and requires an intentional confirmation. Do not reset only some entities and leave inconsistent references.
