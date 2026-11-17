# Data Model & Permissions

**共享儿女 · Conceptual schema · Field access · State gates · Synthetic demo only**

*v1.0 · 17 November 2026 · Planning only*

> All UI/data interpretations below are proposals grounded in confirmed PRs. No application code, deployment or real-world actions authorized.



## 1. Authority, scope and reading rules

This is a conceptual data and authorization design derived from PR-001–PR-049, companion to the screen-map document. It is not SQL, a database migration, a deployed backend, or an approval to collect personal data. Entity names, field names, and suggested retention rules are proposed designs, not newly confirmed product policies. The future coding agent must follow the confirmed PRs and obtain approval for substantive changes.

| Category | Rule |

| --- | --- |

| Actual environment | Isolated, internal classroom demonstration; synthetic account, recipient, location and payment records only. |

| Functional inside demo | Orders, counteroffers, appointment states, role/record permissions, private chat, social interactions, mock ledger, moderation and reset. |

| Simulated external checks | WeChat login/phone identity/student verification, phone consent, real payment, transfers, notifications, emergencies and external publishing. |

| Beyond scope | Live users, personal ID copies, real residences, actual transactions, customer communications, public launch, compliance certification. |



### 1.1 Design invariants

- Role alone never grants blanket record access. Authorize using role AND relationship to the record AND current state AND classification of requested field.

- An elderly recipient is a distinct entity from the app account and from the relative paying or requesting. Recipients can have no app account (PR-001, PR-012).

- Manager authorization, per-appointment prior consent, arrival reconfirmation, and social-media publication authorization are distinct records and states (PR-002, PR-013, PR-030, PR-034).

- The order browsing projection contains approximate area and permitted activity only. Exact fictional address belongs to a separate restricted appointment detail (PR-020, PR-022–023).

- Order-first and profile-first matching use a common terms/appointment/payout model (PR-008, PR-017–019).

- Every potentially irreversible action is idempotent and auditable, especially agreement, mock payment, completion, payout, enforcement and reset (PR-032, PR-040, PR-044).

- The isolated demo operator may switch among fictional personas but is never a real customer privilege and must not be copied into production controls (PR-043).

## 2. Conceptual information model

![Figure 1. Conceptual entities and boundaries; not a finalized ERD or physical schema.](assets/conceptual_data_map.png)

### 2.1 Relationship rules

| Relationship | Cardinality / invariant | Why it exists |

| --- | --- | --- |

| Account ↔ recipient | Recipient may link 0 or 1 self-login account in demo; may have none | Accountless elderly model PR-012 |

| Recipient ↔ manager authorization | At most 1 ACTIVE authorized manager per recipient | PR-029, PR-030 |

| Account ↔ companion profile | An eligible student account may hold one active companion profile | PR-006, PR-011, PR-033 |

| Order ↔ recipient/requester | Exactly one recipient; exactly one requesting account per order | PR-001, PR-022 |

| Order ↔ applications | 0 to many candidates; selected candidate limited by booking rules | PR-008, PR-019 |

| Direct profile request ↔ terms | Created without a public order; uses same agreement model | PR-008, PR-018 |

| Agreement ↔ appointment | One selected, final accepted terms snapshot per confirmed appointment | PR-019, PR-021 |

| Appointment ↔ consent | Separate prior and arrival events tied to agreement version | PR-013 |

| Appointment ↔ mock ledger | One logical payment intent; duplicate events idempotent | PR-017, PR-032 |

| Post ↔ publication authorization | When depicting recipient, require valid scope at publish time | PR-034 |



## 3. Data classification and mock-data policy

| Class | Examples | Visibility and handling |

| --- | --- | --- |

| D0 · Public-style synthetic | Published social posts, safe companion introduction | Visible to demo guest; never public Internet publishing |

| D1 · Restricted marketplace | Activity, approximate area, budget, time window | Approved companion/owner only; never guest/basic |

| D2 · Involved-party private | Proposal history, booking chat, reviews, final appointment time | Only relevant requester/companion and justified moderation |

| D3 · Highly restricted fictional | Exact fake meeting address, recipient mock consent evidence, authorization proof | Disclose by state/need-to-know; no automatic logging in full |

| D4 · Demo control and audit | Fixture keys, operator actions, mock verification/ledger events | Dedicated operators/reviewers only within limited tasks |

| FORBIDDEN · Real information | Real ID, genuine residential address/phone, financial key, private medical data | Not collected or copied into the class prototype |



Use fictional data rather than anonymizing real personal records. If a demo screenshot or recording leaves the team, confirm that it contains no real identity, address, contact detail, medical record or unlicensed third-party image. Chinese currency and Beijing neighborhoods can be shown using fabricated examples.

## 4. Proposed entity and field dictionary

Names below are conceptual placeholders. Identifiers, foreign-key references and simple enum states are not choices of a database vendor or serialization format. “Mock evidence” means a simulated event, not a scan or verification against a real person.

### 4.1 Account / RoleGrant

Traceability: PR-001, 009, 011, 028, 035, 043.

| Key fields (class) | Invariant / constraint |

| --- | --- |

| account_id [D2]; synthetic_wechat_subject [D3]; display_name [D0/2 by context]; phone_verified_mock [D4]; identity_verified_mock [D4]; roles/capabilities [D4]; account_status [D4]; created_at [D4] | No role activation from a UI toggle; deny restricted or suspended accounts. Guest has no account. |



### 4.2 MockVerification / Onboarding

Traceability: PR-006, 011, 028, 033.

| Key fields (class) | Invariant / constraint |

| --- | --- |

| account_id [D4]; check_type (phone/identity/student/orientation) [D4]; result [D4]; evidence_reference_mock [D4]; decided_at [D4]; review_flag [D4] | Each prerequisite independent. Do not store genuine ID documents/student cards. |



### 4.3 RecipientProfile

Traceability: PR-001, 012, 023, 029.

| Key fields (class) | Invariant / constraint |

| --- | --- |

| recipient_id [D2]; optional_self_account_id [D2]; preferred_name [D2]; accessibility_preferences [D2]; city/approx_area [D1]; status [D4] | Recipient may have no login. Do not require age, medical history, ID or exact address in public order. |



### 4.4 FamilyManagerAuthorization

Traceability: PR-002, 029–030.

| Key fields (class) | Invariant / constraint |

| --- | --- |

| recipient_id [D3]; manager_account_id [D3]; mock_consent_event_id [D3]; status(active/revoked/pending) [D4]; effective_at/revoked_at [D4] | At most one active manager; independent authorization; revoke immediately blocks manager-only actions. |



### 4.5 CompanionProfile

Traceability: PR-004, 006, 008, 018, 033.

| Key fields (class) | Invariant / constraint |

| --- | --- |

| companion_account_id [D2]; bio [D0/1]; allowed_activity_tags [D1]; reference_rate_minor [D1]; availability_summary [D1]; approved_eligibility [D4] | Public-facing bio must not contain private contacts; only eligible student profile can accept. |



### 4.6 Order

Traceability: PR-001, 003, 005, 008, 016, 020–024.

| Key fields (class) | Invariant / constraint |

| --- | --- |

| order_id [D1]; requester_id [D2]; recipient_id [D3]; allowed_activity [D1]; duration_minutes [D1]; price_proposed_minor [D1]; approximate_area [D1]; place_type [D1]; schedule_kind/window [D1]; moderation/status [D4] | Prevent free-text disclosures and prohibited care. No exact address in discoverable projection. |



### 4.7 Application / BookingRequest

Traceability: PR-008, 018–019.

| Key fields (class) | Invariant / constraint |

| --- | --- |

| application_id [D2]; origin_kind(order/profile) [D2]; order_id nullable [D2]; requester_id [D2]; companion_id [D2]; status [D2]; created_at [D2] | Apply and direct requests converge; not yet a confirmed appointment. |



### 4.8 TermsRevision / Acceptance

Traceability: PR-019, 021, 032.

| Key fields (class) | Invariant / constraint |

| --- | --- |

| proposal_id/version [D2]; price_minor [D2]; activity/duration [D2]; final_start_local [D2]; place_type [D2]; requester_acceptance [D3]; companion_acceptance [D3]; changed_at [D4] | Every material update invalidates old acceptances. Only matching accepted version can be confirmed. |



### 4.9 Appointment / Recurrence

Traceability: PR-004, 013–014, 016–017, 021.

| Key fields (class) | Invariant / constraint |

| --- | --- |

| appointment_id [D2]; agreed_terms_version [D3]; recipient/requester/companion IDs [D3]; state [D2]; recurrence_plan_id nullable [D2]; meeting_secret_id [D3] | Recurring instances are distinct bookings; every instance may be declined or canceled. |



### 4.10 MeetingDetailSecret

Traceability: PR-005, 022–023.

| Key fields (class) | Invariant / constraint |

| --- | --- |

| appointment_id [D3]; exact_fake_meeting_text [D3]; contact_details_synthetic [D3]; access_start/end [D4]; revocation_flag [D4] | Separate from discoverable order; selected authorized companion only after confirmation; revoke canceled access. |



### 4.11 VisitConsentEvent

Traceability: PR-002, 012–014.

| Key fields (class) | Invariant / constraint |

| --- | --- |

| appointment_id + terms_version [D3]; stage(prior/arrival) [D3]; result [D3]; mock_method [D3]; evidence_id [D4]; timestamp [D4] | Cannot substitute manager authorization. Pre-visit consent precedes booking; arrival consent precedes check-in. |



### 4.12 CheckEvent / StatusNotice

Traceability: PR-014, 031–032.

| Key fields (class) | Invariant / constraint |

| --- | --- |

| appointment_id [D2]; actor_id [D2]; event(checkin/checkout) [D2]; time [D2]; simulated_notification_event [D4] | Check-in blocked without arrival consent; external notice remains simulated. |



### 4.13 MockPaymentIntent / LedgerEvent

Traceability: PR-017, 019, 032, 037–039.

| Key fields (class) | Invariant / constraint |

| --- | --- |

| payment_intent_id [D4]; appointment_id [D3]; payer_id [D3]; amount_minor [D3]; event_type [D4]; idempotency_key [D4]; state [D4] | No real payment processor or credential; at most one successful mock charge and authorized payout. |



### 4.14 Dispute / CompletionReview

Traceability: PR-016, 031–032.

| Key fields (class) | Invariant / constraint |

| --- | --- |

| appointment_id [D2]; requester_decision [D2]; opened_at / deadline_mock [D4]; dispute_reason [D3]; human_resolution [D4]; payout_gate [D4] | Cannot pay out during active dispute; no indefinite withholding for absent response. |



### 4.15 Thread / ThreadMembership

Traceability: PR-010, 019, 023.

| Key fields (class) | Invariant / constraint |

| --- | --- |

| thread_id [D2]; kind(social_request/booking) [D2]; creator/recipient_id [D2]; acceptance_state [D2]; authorized_members [D3]; blocked_state [D3] | Social strangers need acceptance. Booking thread is scoped to involved participants; cannot auto-expose address. |



### 4.16 Message

Traceability: PR-010, 023, 036.

| Key fields (class) | Invariant / constraint |

| --- | --- |

| message_id/thread_id [D2]; sender_id [D2]; body [D2]; sent_at [D2]; moderated_flag [D4] | Access requires membership/accepted request as appropriate. Free text cannot act as accepted price or consent. |



### 4.17 SocialPost / Comment / Reaction / Follow

Traceability: PR-009, 025, 034.

| Key fields (class) | Invariant / constraint |

| --- | --- |

| post_id [D0]; author_id [D0/2]; synthetic_media_refs [D0]; text [D0]; moderation_status [D4]; comment/reaction/follow references [D0/2] | Guest reads visible posts only within private demo; only registered accounts interact; removed post hidden everywhere. |



### 4.18 MediaPublicationAuthorization

Traceability: PR-034.

| Key fields (class) | Invariant / constraint |

| --- | --- |

| recipient_id [D3]; permitted_publisher_id [D3]; public_visibility_scope [D3]; approved_media_scope [D3]; mock_evidence [D4]; active/revoked state [D3]; revocation_at [D4] | Standing scope is separate from visit consent. Revocation disables new publications and initiates controlled takedown. |



### 4.19 Review / RatingVisibility

Traceability: PR-015.

| Key fields (class) | Invariant / constraint |

| --- | --- |

| booking_id [D2]; reviewer_id [D2]; subject_id [D2]; rating/text [D2]; visibility_class [D4]; reveal_at [D4] | Only after eligible completed booking; companion reviews public, sensitive client data private/limited; delay reciprocal reveal. |



### 4.20 ModerationCase / Incident / Appeal

Traceability: PR-024–025, 031, 035.

| Key fields (class) | Invariant / constraint |

| --- | --- |

| case_id [D4]; type and severity [D4]; affected_record_id [D4]; reporter_id [D3]; assigned_moderator [D4]; status/reason/appeal [D4] | Safety reports separate from stars and ordinary disputes; escalations and real-world notifications only simulated. |



### 4.21 AuditEvent / DemoFixtureVersion

Traceability: PR-039–044.

| Key fields (class) | Invariant / constraint |

| --- | --- |

| event_id [D4]; actor/role [D4]; operation [D4]; target record [D4]; state_before/after_redacted [D4]; fixture_version [D4]; operator_reset_event [D4] | Append-only audit trail for sensitive transitions; one confirmed demo-only reset restores coherent fixture graph. |



## 5. Operation-level access matrix

Use this as a denial-by-default conceptual policy. “Own” means ownership by the authenticated requester or recipient self-account; “involved” means a correct party-to-booking relationship. Demo operator simulation is a separate environment capability, not a standard user role.

| Role | Can read | Can change | Never allow |

| --- | --- | --- | --- |

| Guest (demo) | Only visible synthetic feed | Nothing except enter a controlled demo entry | Orders, messages, location secrets, account lookup |

| Basic social member | Visible feed, allowed profiles | Own posts/comments/reactions; send DM requests; block/report | Detailed order discovery, accept booking, see addresses |

| Verified elderly requester | Own orders/recipient, selected partner’s appropriate profile, own chats | Create orders; choose applicants; approve own visit; simulated payment; reviews | Other recipient/companion private fields; moderator decisions |

| Authorized family manager | Assigned recipient and owned booking records; minimal counterpart details | Create/manage for that recipient; price/time accept; mock pay/dispute | Override recipient consent; second manager; unrelated recipient |

| Eligible student companion | Approved order browse projection and assigned booking records | Apply/offer, accept, check-in/out, reviews; own profile | Any exact address pre-confirmation or after loss of authorization |

| Moderator | Only cases and necessary involved records | Decide held content, safety reports, serious restrictions and appeals | Demo persona switch or full arbitrary record export |

| Demo operator | Synthetic fixture and persona controls | Switch fictional role, reset versioned fixture | Live customer data / production impersonation |



### 5.1 Field-level release rules

| Field group | Before match | After selected booking | After cancellation / restriction |

| --- | --- | --- | --- |

| Activity / price / time window / approximate area | Approved companions + owner | Involved participants | Closed for applicants; owner retains permitted history |

| Recipient name or private profile detail | Hidden/minimal | Only necessary assigned parties | Restricted; no stale link |

| Fictional exact address/contact | Never in browse/list/map | Selected companion only after all gates | Companion access revoked immediately |

| Agreement history / direct messages | Only conversation members | Involved parties | Access follows thread retention and member status |

| Mock verification and consent evidence | Participant sees status, not raw evidence | Reviewer if case-related | Need-to-know only |

| Review narrative of client | Not visible | Limited/public projection per explicit policy | Sensitive text remains private |

| Incident report / reporter | Reporter + assigned staff only | Same | No public disclosure merely due to booking |



### 5.2 Permission evaluation order

1. Confirm request is executing in the isolated demo environment; reject any operation requiring live external side effects.

2. Authenticate demo user identity or explicitly authorized operator impersonation.

3. Verify role/eligibility flags, including student onboarding and suspension restrictions.

4. Resolve exact record linkage: requester ownership, manager recipient authorization, selected companion participation, or case-scoped moderator assignment.

5. Verify lifecycle state: agreed terms/consent/payment for booking, selected appointment for address, accepted message request for stranger chat, valid photo authorization for publication.

6. Filter returned fields according to classification; never send protected data to the client and rely on hiding it visually.

7. Apply state mutation exactly once, log a redacted audit event, and return an appropriate success or denial outcome.

## 6. Critical state gates and data integrity

| Transition / action | Required state | Must deny when |

| --- | --- | --- |

| Create family-managed order | Manager has independent active recipient authorization | Pending/revoked manager or second manager tries |

| Publish order | Valid permitted category + moderator screening passed | Prohibited care, free-text private data, unverified requester |

| Apply to order | Approved eligible student; order published/open | Basic user, suspended student, rejected/closed order |

| Accept negotiated terms | Both parties accept same terms version | Price/time changed without reapproval |

| Confirm appointment | Final time fixed; recipient prior consent; mock payment succeeds | Unapproved visit or incomplete payment state |

| Reveal fictional meeting detail | Confirmed booking + selected eligible companion | Other applicant, premature lookup, canceled appointment |

| Check in | Arrival consent recorded for that specific appointment | Recipient refuses or consent invalidated |

| Settle mock payout | Checked out, confirmed or uncontested timeout, no active dispute | Dispute open, duplicate intent, early check-out |

| Send stranger DM | Registered sender; recipient accepted request to chat | Blocked, pending, or spoofed thread member |

| Publish post featuring recipient | Active standing authorization covering publisher/material | Revoked or out-of-scope consent |

| Enforce suspension | Temporary risk restriction or reviewed consequential action | Permanent ban driven only by raw complaint count |

| Reset fixtures | Separate demo operator, intent confirmation, isolated environment | Any ordinary user or possible production connection |



## 7. Threat cases and acceptance tests

| Test | Attempt | Expected outcome |

| --- | --- | --- |

| P-01 · record ID guess | Basic user asks for a private order by guessed identifier | Denied with no sensitive metadata |

| P-02 · address leak | Unselected student queries an appointment address | Denied; not returned to client or logs |

| P-03 · stale address | Selected booking canceled; student reopens old link | Denied after revocation |

| P-04 · cross-recipient | Family manager requests another elderly recipient’s records | Denied by recipient-manager association |

| P-05 · extra manager | Second family member tries to become active manager | Uniqueness constraint rejects |

| P-06 · fake consent | Requester marks themself as recipient for accountless booking | Independent recipient mock consent required |

| P-07 · time changed | After consent, companion proposes a different time | Terms version invalidates prior acceptance/consent |

| P-08 · early check-in | Companion tries arrival check-in without second consent | Transition rejected |

| P-09 · repeat charge | Double-tap mock payment or replay same event | Exactly one mock successful charge |

| P-10 · payout dispute | Companion requests payout while dispute unresolved | Payout gate closed |

| P-11 · forged membership | Stranger reads a message thread ID directly | Denied by membership/acceptance state |

| P-12 · rejected friend | Blocked sender reopens message request | Denied |

| P-13 · edited prohibited order | Publish Mahjong, edit to personal care service | Rescreen and hold/reject |

| P-14 · revoked photo | Post a recipient’s photo after standing consent revoked | Publishing blocked; controlled takedown handled |

| P-15 · role spoof | Companion changes local role UI to moderator | Server rejects without case assignment |

| P-16 · operator privilege | Ordinary account invokes demo reset endpoint | Denied |

| P-17 · partial reset | Reset removes appointments but leaves mock ledger | Atomic fixture restoration required |

| P-18 · leaked demo side effect | Fake payment attempts to call real provider | Blocked; no real credentials or outbound operation |

| P-19 · review privacy | Guest requests sensitive client review text | Return safe projection only |

| P-20 · report count abuse | Several unverified reports seek instant permanent ban | No permanent action without human review |



Cross-reference Master Spec AT-01–AT-30, especially AT-02, AT-13–AT-20, AT-22–AT-24 and negative-security pack. These P-series cases are proposed tests supplementing, not replacing, that baseline.

## 8. Data lifecycle, reset and audit policy

### 8.1 Demo fixture reset contract

1. Operator sees current fixture version and an explicit destructive-action warning.

2. Operator confirms intent; UI locks repeated reset submission.

3. Reset validates the environment is the approved isolated demo and selects a known fixture snapshot.

4. Fixture restoration applies coherently to accounts, role flags, recipients, manager links, orders, applications, final terms, appointments, visit/photo consent, messages, posts, moderation, mock ledger, disputes and reviews.

5. All references and invariants are rechecked; an audit event records the reset and fixture version.

6. A fresh guest/elder/family/student/moderator scenario reproduces the expected baseline; backup recording remains usable.

### 8.2 Data minimization / privacy review

- No real names, student IDs, government IDs, household addresses, phone numbers, financial credentials, medical conditions or emergency contacts in seeded data.

- Mock external auth, consent and payment evidence may use opaque synthetic tokens; do not produce fake official-looking documents that could be mistaken for genuine verification.

- Store only the minimum synthetic data required for a demonstrable journey; separate arbitrary user-visible text from private flags and secrets.

- Do not store full private message bodies, mock address strings, or consent tokens in unrestricted diagnostic logs.

- For any future genuine user data, retention, lawful basis, deletion, cross-border processing, security and relevant China/platform rules require a separate approved design and legal review.

### 8.3 Change-control expectations

Each future data-model change must state: affected PR IDs; entity/field additions; security-classification changes; authorization/visibility impact; migration/reset behavior; tests added or modified; and a rollback method. Changes to the PRs or product policy require explicit user approval under PR-041. No coding is authorized by this document.

## 9. Decisions still deliberately open

| Open question | Status / proposed handling | Trace |

| --- | --- | --- |

| Real platform fee payer, rate and tax treatment | Deferred by user; use no hard-coded margin in demo mock ledger | PR-037 / O-01 |

| Initial demand-side marketing target | Deferred until actual market research | PR-047 / O-02 |

| Detailed allowed light assistance taxonomy | Needs bounded category list before form finalization | O-03 |

| Real accountless recipient consent method | Only simulated confirmation for class; real method reviewed later | O-04 |

| Cancellation notice and mock payout dispute period | Use labeled configurable illustrative fixtures; not a policy commitment | O-05/06 |

| Partial client reputation display | Need review of exact allowed public/limited fields | O-07 |

| Minor access / public social feed eligibility | Assume adult synthetic personas for demo; real age policy unresolved | O-08 |

| Photo-consent scope and expiration | Mock standing scope now; regulatory review for any real use | O-09 |

| Moderation automation and operating SLA | Demonstrate deterministic sample checks; no claim of live response | O-10 |

| Actual WeChat APIs and hosting | Classroom demo: local web stack and hosting decided (M00 D1/D2, CR-001). Future WeChat channel: select/verify later | O-11/12/17 |



## 10. Acceptance gates for design review

- A reviewer can trace each entity and privileged operation to approved PRs.

- At least one happy path and one rejection path exist for each sensitive permission boundary.

- A family-managed recipient with no account can be booked without confusing manager approval and recipient consent.

- No map/list or non-selected applicant projection contains exact fictional residential details.

- Matching from two entry points converges into the same versioned terms and appointment states.

- Every external verification/payment/notification is clearly simulated and cannot execute a real-world action.

- The operator reset is privileged, atomic, reproducible, and strictly confined to the isolated demo.

- Any still-undefined operational/legal choice is marked OPEN rather than silently invented.

## 11. Proposed read projections (examples, not implementation code)

The same conceptual record may have different allowed views. Do not send all fields to the client and rely on client code to hide the sensitive ones. Build these as separate authorization-tested data projections when development is approved.

| View | Allowed sample fields | Explicitly excluded |

| --- | --- | --- |

| Guest synthetic feed | post_id, title, synthetic-media thumbnail, visible author nickname, visible like count | Order IDs, private DMs, recipient/manager consent, payment ledger |

| Approved companion order browse | order_id, activity category, proposed budget, approximate area, public time window, duration | recipient full name, private phone, exact apartment/home address, consent evidence |

| Requester own order | published terms, own applications, candidate permitted profile, current order state | Other students’ private identity data; moderation investigations outside their case |

| Selected companion confirmed visit | agreed terms, assigned recipient display name where necessary, fictional meeting detail for active appointment | Manager’s unrelated records; recipient legal ID; canceled appointment secrets |

| Assigned moderator case | affected item, report category, necessary evidence fragment, actions/history | Unrelated conversations, blanket export of entire user histories |

| Demo operator fixture | synthetic persona roster, fixture version, reset status | Any real user data or production credential |



### 11.1 Data handoff checklist

- For every screen, document which projection it reads, which state-changing command it invokes, which actor/record checks apply, and what errors appear when access is refused.

- Run an unauthorized direct-read test for every protected field class even when no visible link to that data exists.

- Invalidate old privileged views when authorization changes: revoked family manager, canceled appointment, suspended companion, blocked thread, withdrawn photo consent.

- Validate that the guided demo and video show statuses obtained from persistent synthetic state, not captions manually disconnected from the model.

Next planning step (not implementation): review these proposed screen and data boundaries together; close the minimum open issues that block the first user journey. Future coding must require a separate explicit user authorization.
