# 2. Product requirements register

**Interpretation:** All 49 numbered entries capture explicit decisions, not 49 independently shippable modules. “P0/P1” describes a functional minimal classroom treatment; “P2 live” means real operations are out of scope. The suggested acceptance checks below are derived tests, not additional user-approved product choices.

## Marketplace, roles and core service (PR-001–PR-008)

### PR-001 — User entry paths
**Decision:** Both elderly users and relatives can independently create/manage requests; distinguish requester from recipient.
**Classroom treatment:** P0.
**Acceptance evidence:** Both paths create orders assigned to the correct recipient; role displayed accurately.

### PR-002 — Recipient consent authority
**Decision:** A relative may arrange/pay, but the elderly recipient must agree to every visit.
**Classroom treatment:** P0.
**Acceptance evidence:** No family-origin booking can proceed without a recipient-consent state tied to its final terms.

### PR-003 — Permitted services
**Decision:** Companionship is primary; light daily assistance secondary; medical care, intimate care and intensive caregiving excluded.
**Classroom treatment:** P0.
**Acceptance evidence:** Allowed categories work; prohibited examples are rejected or held for review.

### PR-004 — Repeat relationships
**Decision:** Favorites, direct rebooking and recurring visits encouraged without forced commitments.
**Classroom treatment:** P1.
**Acceptance evidence:** Favorite/rebook flow persists; repeating schedule can be created and individually refused/canceled.

### PR-005 — Meeting places
**Decision:** Home and public locations are eligible; requester proposes location; both sides agree.
**Classroom treatment:** P0.
**Acceptance evidence:** Test order supports both place types; exact address never appears during browsing.

### PR-006 — Provider eligibility
**Decision:** Initially verified adult university students; expansion to other verified adults later.
**Classroom treatment:** P0/P2.
**Acceptance evidence:** Only demo-approved student companions can accept; future other-adult role remains non-active.

### PR-007 — Geographic focus
**Decision:** Beijing first, then possibly other Chinese cities.
**Classroom treatment:** P0/P2.
**Acceptance evidence:** Demo filters show Beijing fictional listings; data model does not hard-code a single-city assumption.

### PR-008 — Hybrid matching
**Decision:** Order-first applications and profile-first direct booking requests both lead to common booking workflow.
**Classroom treatment:** P0.
**Acceptance evidence:** A test booking can be initiated successfully from either path without duplicated logic.

## Community, identity, consent and safety (PR-009–PR-016)

### PR-009 — Social feed visibility
**Decision:** Anyone may browse intended public feed; registered members may publish and interact.
**Classroom treatment:** P0.
**Acceptance evidence:** Guest demo persona reads feed but cannot post/like/comment; signed-in persona can.

### PR-010 — Messaging requests
**Decision:** Registered users may initiate contact; stranger messages need inbox acceptance; booking chat direct.
**Classroom treatment:** P0.
**Acceptance evidence:** A new stranger cannot bypass acceptance; authorized booking participants can communicate.

### PR-011 — Role-based verification
**Decision:** Social account basic; marketplace requires identity verification; companion requires additional student verification.
**Classroom treatment:** P0.
**Acceptance evidence:** Unverified synthetic accounts are denied marketplace actions, including direct-booking acceptance.

### PR-012 — Accountless elderly recipients
**Decision:** An elderly recipient need not own an app account; verified relatives can book subject to independent consent.
**Classroom treatment:** P0.
**Acceptance evidence:** A family-managed recipient without login participates via independent mock consent state.

### PR-013 — Two-step visit consent
**Decision:** Recipient agrees independently before visit, reconfirms upon arrival, may withdraw at any time.
**Classroom treatment:** P0.
**Acceptance evidence:** Check-in is blocked without arrival consent; refusal stops/changes appointment state.

### PR-014 — Check-in/out and incidents
**Decision:** Companion checks in and out; requester gets status notification; accessible incident reporting.
**Classroom treatment:** P0.
**Acceptance evidence:** Mock notifications and timestamped state changes occur; incident report creates review item.

### PR-015 — Mutual selective reviews
**Decision:** Both sides may review; companion reviews public, sensitive client data private/limited; safety complaints separate.
**Classroom treatment:** P1.
**Acceptance evidence:** Eligible reviewers can review after appointment; forbidden fields never show publicly.

### PR-016 — Balanced cancellation
**Decision:** Reasonable notice, proportionate response to repeated late cancellations/no-shows, emergency exceptions.
**Classroom treatment:** P0/P1.
**Acceptance evidence:** Cancel/no-show/emergency test cases generate appropriate mock statuses, never force a visit.

## Transactions, discovery and scheduling (PR-017–PR-023)

### PR-017 — In-app paid booking model
**Decision:** For real-world future use an authorized provider and payout after completion subject to dispute; demo uses mocks only.
**Classroom treatment:** P0 mock/P2 live.
**Acceptance evidence:** Mock payer and companion ledgers update correctly; no real processor invoked.

### PR-018 — Hybrid offer pricing
**Decision:** Requester proposes price in posted orders; companion sets profile rate for direct requests.
**Classroom treatment:** P0.
**Acceptance evidence:** Order and profile pathways display correct originating price type.

### PR-019 — Structured counteroffers
**Decision:** Negotiation via explicit counteroffers; both parties must accept final price and terms.
**Classroom treatment:** P0.
**Acceptance evidence:** No booking proceeds on unilateral price change; accepted final amount is immutable without reapproval.

### PR-020 — Map and list discovery
**Decision:** Switchable views with same filters and approximate locations.
**Classroom treatment:** P0.
**Acceptance evidence:** Map and list return the same eligible orders; no fictional street-level private home address exposed.

### PR-021 — Fixed/flexible scheduling
**Decision:** Support exact slots or acceptable time windows; both parties confirm final time.
**Classroom treatment:** P0.
**Acceptance evidence:** A flexible proposal becomes one accepted appointment time before confirmation.

### PR-022 — Marketplace visibility
**Decision:** Only approved companions browse detailed orders/map and apply; requester accesses own orders.
**Classroom treatment:** P0.
**Acceptance evidence:** Guest/basic/other requester cannot enumerate private order details via UI or data interfaces.

### PR-023 — Progressive disclosure
**Decision:** Reveal private recipient/meeting details only when necessary, after authorized confirmation.
**Classroom treatment:** P0.
**Acceptance evidence:** Unselected companion cannot access exact address; access revoked on cancellation.

## Moderation, platform and family management (PR-024–PR-030)

### PR-024 — Order moderation
**Decision:** Screen orders automatically; hold suspicious/prohibited for human review; ordinary can publish.
**Classroom treatment:** P0/P1.
**Acceptance evidence:** Risky fixture is held, moderator can decide, edited listings are rescreened.

### PR-025 — Social moderation
**Decision:** Auto-screen posts/comments; human review flagged or reported content; privacy takedowns.
**Classroom treatment:** P0/P1.
**Acceptance evidence:** Flag/review/remove scenario works and update is reflected in public-style feed.

### PR-026 — MVP scope
**Decision:** Focused core marketplace, safety, payments, messaging, basic social features; advanced features staged.
**Classroom treatment:** P0.
**Acceptance evidence:** Classroom build satisfies all required core paths using mock external integrations.

### PR-027 — Primary platform
**Decision:** WeChat Mini Program first, with possibility of later native mobile apps.
**Classroom treatment:** P0/P2. Classroom demo is a mobile-first browser web app; WeChat Mini Program remains the intended first commercial channel (future). *(Classroom treatment amended per `docs/CURRENT_DECISIONS_2026-11-17.md` / CR-001.)*
**Acceptance evidence:** Demo runs in a mobile browser and on desktop/projector; business rules remain separable from the UI so the future WeChat channel can reuse concepts.

### PR-028 — Layered account checks
**Decision:** WeChat login, marketplace phone verification, separate real-name and companion student verification.
**Classroom treatment:** P0 mock/P2 live.
**Acceptance evidence:** Mock verification flags are distinct, and changing one cannot substitute for another.

### PR-029 — One family manager
**Decision:** One verified family manager at a time per elderly recipient profile for MVP.
**Classroom treatment:** P0.
**Acceptance evidence:** Attempt to add second active manager fails; transfer is recognized as future detail.

### PR-030 — Manager authorization
**Decision:** Recipient independently authorizes family manager; suspicious cases additionally reviewed.
**Classroom treatment:** P0.
**Acceptance evidence:** Manager cannot create recipient bookings without separate mock authorization.

## Incidents, payments, provider screening and governance (PR-031–PR-037)

### PR-031 — Severity-based incidents
**Decision:** Distinguish urgent and routine complaints; emergency guidance, appropriate contact alerts and human escalation.
**Classroom treatment:** P0 mock/P2 ops.
**Acceptance evidence:** Incident severity changes queue/status; UI never promises live emergency response.

### PR-032 — Completion and settlement
**Decision:** Requester confirms/disputes in defined window; undisputed can auto-settle; disputed payments reviewed.
**Classroom treatment:** P0 mock.
**Acceptance evidence:** Mock payout cannot occur during unresolved dispute; timeout path settles undisputed booking.

### PR-033 — Companion onboarding
**Decision:** Identity, student verification, mandatory safety orientation, extra review suspicious applications.
**Classroom treatment:** P0 mock.
**Acceptance evidence:** Student activation requires three distinct mock prerequisites; flagged applicant pauses.

### PR-034 — Standing photo consent
**Decision:** General authorization for photos/videos with clearly defined scope and revocation rights.
**Classroom treatment:** P0/P1.
**Acceptance evidence:** Post permission checked; revocation prevents future authorized posts and supports removal path.

### PR-035 — Risk-based enforcement
**Decision:** Temporary automated risk restrictions; human review serious/lasting suspension; appeals.
**Classroom treatment:** P0/P1.
**Acceptance evidence:** Restricted test account cannot act in marketplace; human review and appeal can reverse status.

### PR-036 — Off-platform friendships
**Decision:** Private friendships/outside communication permitted; paid platform-origin services should be booked and paid in-app.
**Classroom treatment:** P1/P2 policy.
**Acceptance evidence:** UI communicates intended commercial policy without spying on private conversations.

### PR-037 — Deferred platform fee
**Decision:** Do not decide fee payer, rate or structure until competitor, pricing and operating-cost evidence.
**Classroom treatment:** Deferred.
**Acceptance evidence:** No hard-coded requester/companion fee assumption in documentation or future business logic.

## Demo isolation and AI-assisted engineering (PR-038–PR-045)

### PR-038 — Internal-only development
**Decision:** Development team tests synthetic bookings; no real users, pilot or public launch.
**Classroom treatment:** P0 hard gate.
**Acceptance evidence:** Project cannot accidentally move a synthetic booking into real-world service flow.

### PR-039 — Isolated testing
**Decision:** Fictional profiles and data, mock payments, disabled real notifications and external transactions.
**Classroom treatment:** P0 hard gate.
**Acceptance evidence:** No production credentials or outbound side effects; test reset confined to isolated fixtures.

### PR-040 — AI development quality
**Decision:** Karpathy-style discipline, version control, regression and authorization tests, independent audit, UX/legal review and safe rollback.
**Classroom treatment:** P0 process.
**Acceptance evidence:** Each merged change has traceable requirements, passing tests and recoverable revision.

### PR-041 — Source of truth
**Decision:** Version-controlled requirements, architecture decisions, acceptance criteria and change history; approved changes only.
**Classroom treatment:** P0 process.
**Acceptance evidence:** A proposed PR alteration has an explicit decision entry and associated test updates.

### PR-042 — Functional classroom app
**Decision:** Internally working orders, bookings, messaging and social interactions; simulate external verification, money and notifications.
**Classroom treatment:** P0.
**Acceptance evidence:** End-to-end transactions persist without any real-world integration or participant.

### PR-043 — Guided demo mode
**Decision:** Fictional personas, easy role switching, realistic fixtures and prepared end-to-end scenarios, isolated.
**Classroom treatment:** P0.
**Acceptance evidence:** Authorized demo operator can switch among synthetic roles; no production backdoor exists.

### PR-044 — Persistent + reset
**Decision:** Demo changes persist; authorized one-click reset restores all fictional initial data.
**Classroom treatment:** P0.
**Acceptance evidence:** After reset, fixtures match baseline and repeatable scenario can be rerun.

### PR-045 — Live demo backup
**Decision:** Live Mini Program presentation with prerecorded walkthrough and screenshots backup.
**Classroom treatment:** P0 presentation. Live demo runs as the mobile-first browser web app on the presenter's laptop/phone browser. *(Classroom treatment amended per `docs/CURRENT_DECISIONS_2026-11-17.md` / CR-001.)*
**Acceptance evidence:** Video/screenshots truthfully depict same working app; backups available without live network.

## Marketing and evidence (PR-046–PR-049)

### PR-046 — Marketing validation methods
**Decision:** Secondary research, lightweight real surveys/interviews and exploratory MiroFish simulations.
**Classroom treatment:** P0 research.
**Acceptance evidence:** Findings label their provenance and keep synthetic outputs apart from real respondents.

### PR-047 — Deferred segment priority
**Decision:** Elderly vs family demand-side marketing priority follows evidence, not intuition.
**Classroom treatment:** Deferred.
**Acceptance evidence:** Segment recommendation not finalized before real research has been collected and analyzed.

### PR-048 — Actionable marketing strategy
**Decision:** Deliver demand, segmentation, willingness to pay, acquisition-channel and differentiation insights.
**Classroom treatment:** P0 research.
**Acceptance evidence:** Presentation maps each recommendation to its evidence/assumption and next validation step.

### PR-049 — Evidence protocol
**Decision:** Document sources, survey methodology/sample, uncertainty and fact/assumption/simulation distinctions.
**Classroom treatment:** P0 research.
**Acceptance evidence:** No fabricated adoption metrics; source and study limitations shown with every conclusion.
