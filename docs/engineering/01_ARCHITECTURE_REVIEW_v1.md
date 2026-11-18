# 共享儿女 | Architecture Review

**Planning revision:** v1.0 — 17 November 2026  
**Purpose:** Review the proposed Screen Map & Wireframes v1 and Data Model & Permissions v1 against the 49 approved product decisions and the actual *marketing-class demonstration* target.  
**Status:** PROPOSED IMPLEMENTATION INTERPRETATION; this document itself authorizes **no application coding or deployment**. (Later: milestone M01 was implemented under separate owner authorization and merged on 2026-11-18; M02 is not authorized.)

> **Authority:** The approved PR-001–PR-049 register controls product intent. This paper records an architecture recommendation and issues to approve, not additional confirmed requirements. Where a proposed technical shortcut conflicts with the PR register, the PR register wins. The commercial fee model (PR-037) and demand-side marketing priority (PR-047) are still deliberately undecided.

## A. Executive verdict

**Verdict: The two design documents are internally workable for an isolated classroom prototype, provided we deliberately reduce the infrastructure, not the integrity of the core workflows.** Most of the complexity is concentrated in *who may do what, to which fictional record, and in what sequence*—not in flashy screens or distributed systems.

| Review area | Assessment | Recommended disposition |
|---|---|---|
| Scope and product intent | Aligned | Functional mobile-first web demo (CR-001), real actions mocked, no launch. |
| Hybrid matching | Aligned | One versioned terms → consent → mock-payment → appointment engine for both matching entry points. |
| Role and data permissions | Aligned but implementation-sensitive | Enforce on the trusted service/data layer, never with hidden UI alone. |
| Family/elderly consent | Aligned with a presentation pitfall | Distinguish manager authorization, recipient prior consent, arrival reconfirmation and photo authorization in state and UI. |
| In-app payment and settlement | Aligned for demo only | Persistent *mock* ledger; no payment provider, merchant onboarding or bank details. |
| Social feed and messaging | Aligned | Guest-visible only within isolated demo; request-inbox gate for stranger DMs. |
| Map/list discoverability | Aligned with a feasibility dependency | Shared synthetic order query; mock/approximate map pins; provider/API choice remains open. |
| Moderator and safety flows | Aligned at demo level | Deterministic test screening + review queue; no claim of 24/7 response. |
| Guided demo and reset | Aligned but privileged | Reversible fixture reset is atomic and operator-only; no access in future production. |
| Real-device presentation | Resolved for classroom (M00 D2) | ~~Confirm WeChat experience-member access~~ — superseded by CR-001: local browser demo on owner's laptop; phone browser optional. |
| Research and marketing evidence | Aligned | Independent research workstream; never use simulated orders as adoption data. |

### Explicit non-goals in this architecture

No microservices, live identity verification, live WeChat Pay, SMS/email push, public Internet posting, third-party background checks, actual location tracking, real student IDs or older adults, actual emergency escalation, production-scale moderation, nationwide infrastructure, native-app build, or legal-ready launch claim. These are **not deferred implementation tickets for this class deliverable**; public release would require a new approval and review program (PR-038/039/042).

## B. Recommended conceptual structure

**Preferred pattern: one small modular backend/service boundary plus a mobile-first web client (WeChat-style UI; CR-001) and a separate isolated demo-operator surface.** Vendor/framework decisions remain open. A single codebase with clearly separated modules is sufficient; introduce network/distributed boundaries only when driven by a confirmed need.

| Logical layer | Proposed responsibilities | Must never do |
|---|---|---|
| Mobile-web client (CR-001) | Chinese-language screens, navigation, forms, request/response rendering, loading/empty/error states | Decide whether a user is authorized; contain live payment/verification secrets; receive full private records and merely hide fields. |
| Trusted application boundary | Role/record checks, order screening, proposals and terms versioning, consent gates, booking transitions, message gating, moderation policies | Trust a client-supplied role, selected-person ID or status flag without verification. |
| Persistent synthetic store | Fictional accounts, recipient profiles, applications, versions, appointments, messages, posts, mock ledger, audit events and fixture metadata | Mix with any real personal records or future production dataset. |
| Mock external adapters | Simulated WeChat/phone/real-name/student checks, prior-consent confirmation, payment, notifications and emergency status | Make real outbound side-effect calls or carry production credentials. |
| Internal reviewer/operator views | Case-scoped moderation and distinct fixture/role-switch controls | Provide normal members or a future release with universal impersonation/reset authority. |
| Marketing evidence workspace | Sources, fieldwork methods, response counts, uncertain findings, MiroFish assumptions | Treat simulated transactions or agents as real adoption, retention or willingness-to-pay observations. |

**Architecture principle:** UI and WeChat integration are replaceable edges; app rules and data authorization live in the shared trusted layer. This preserves a plausible standalone-app future *without building it now* (PR-027, PR-040).

### Functional modules to keep independent inside that one application

| Module | Owns | Critical link |
|---|---|---|
| Identity & capabilities | Demo accounts, mock onboarding, student eligibility, account restrictions | Account ≠ recipient profile ≠ active family manager. |
| Marketplace & discovery | Orders, allowed activity categories, moderation state, map/list projection | No detailed order data for guest/basic members. |
| Matching & terms | Applications, direct requests, structured offers, versioned acceptance, final time | Both entry routes converge; terms changes invalidate old approval. |
| Authorization & consent | Manager authorization, pre-visit and arrival consent, standing media consent | Separate explicit records and revocation paths. |
| Appointment & mock settlement | Booking, meeting secret, visit check-in/out, disputes, mock payout, cancellations | Confirmation/payment/address gates and idempotency. |
| Communications & community | Booking chat, social request inbox, posts, comments, follows and reviews | No DM read before acceptance; photo publication has scope check. |
| Trust & operations | Screening rules, moderation cases, incidents, appeals, audit summaries | Reports aren't proof of misconduct; critical alerts are simulated. |
| Demo fixture operations | Versioned fiction dataset, operator role switch, atomic reset, test clock | Only in isolated environment; cannot target production. |

## C. Data and trust boundaries to freeze before implementation

1. **Account vs recipient:** A recipient can lack an app account. The requester can be the elderly self-account or the single independently authorized manager (PR-001/012/029/030).
2. **Eligibility vs identity:** Mock WeChat/phone/real-name/student checks are separate statuses. Missing student safety onboarding blocks marketplace provider actions (PR-011/028/033).
3. **Role + relationship + state:** Access is granted per record and lifecycle state, not just role. A verified student cannot see every address; a manager cannot see unrelated recipients (PR-022/023).
4. **Search projection vs secret detail:** Order cards and map pins expose only activity, fee/time, permitted approximate neighborhood, duration and meeting type. Exact *fictional* address stays in a separately authorized secret (PR-020/023).
5. **Four distinct approvals:** (a) family-manager authorization; (b) recipient prior consent to exact appointment; (c) recipient willingness upon arrival; (d) permission to publish identifiable image. None substitutes for another (PR-002/013/030/034).
6. **Versioned agreement:** Every counteroffer modifies a terms version; both sides accept identical final price, exact time, duration and activities. Material edits revoke stale acceptance/consent (PR-019/021).
7. **Mock money as a ledger, not a button:** A payment simulation changes persistent internal state exactly once; unresolved disputes block payout; ordinary completion can settle after a *mock time advance* (PR-017/032).
8. **Communications are separate channels:** Booking conversation is authorized by booking/proposal membership. General stranger DM requires request acceptance; blocking and suspension override both (PR-010/035).
9. **Guest feed is not a public deployment:** Within the internal demo, an anonymous/guest persona sees only synthetic feed posts. No open-Internet publishing or publicly discoverable order data (PR-009/038/042).
10. **Operator ≠ moderator:** A moderator gets case-related records; only demo operator can switch fictional personas or reset data (PR-035/043/044).

### Booking state invariants — single source of behavior

`Application or direct request → accepted terms version → independent prior recipient mock consent → successful mock payment → confirmed appointment → protected fake location available → arrival mock consent → check-in → check-out → requester review/dispute window → mock settlement/review.`

Cancellation, refusal, blocking, termination or dispute must divert this path into permitted states. No shortcut directly from the UI to a later state. The order-first and direct-profile booking routes **must share the same state-transition engine**.

## D. Specific discrepancies and risks identified in design review

These are not contradictions in user choices; they are places where an eager coding agent might make a damaging assumption.

| Finding | Why it matters | Proposed response | Gate |
|---|---|---|---|
| A1. *(Superseded by CR-001 / M00 D2 — classroom demo is a local browser app; retained for the future WeChat channel.)* Professor's unreleased Mini Program access is undecided | Classroom live demo can fail despite correct app logic | Confirm test-account/experience-version eligibility, access permissions, device and backup path with current official WeChat rules before committing to platform workflow. No public publishing. | Before M01/M11 |
| A2. “Public feed” is demo-only at present | Public feed in PR-009 sounds like an Internet release | Label **演示环境 · 虚构数据**; implement guest-visible *within isolated test deployment*, no global discoverability. | M01/M09 |
| A3. WeChat login vs fictional role-switching | Real WeChat account identity could accidentally be conflated with fictional persona | Establish clear test-member access identity vs synthetic app-account persona. Role switches require privileged operator action and trusted backend change, not a client flag. | M01/M02 |
| A4. Independent consent without real recipient account | A family manager might click a checkbox on behalf of the elder | Represent a separate *operator-driven mock recipient confirmation event*; manager alone cannot produce it. For future real operation, verification method remains open. | M02/M06 |
| A5. Agreement changes can invalidate consent and payment | Old approvals may be incorrectly reused after price/time changes | Use immutable terms revisions and invalidate stale approvals on material change; no silent update of confirmed terms. | M05/M06 |
| A6. Exact location could leak through reused order objects | UI-only masking is fragile | Separate low-sensitivity order projection from appointment secret; inspect underlying network payload. | M03/M04/M06 |
| A7. Automatic payout depends on a clock | A real timeout is awkward for a classroom presentation | Simulate passage of dispute-window time through a **demo-only controlled clock**; never bypass an open dispute. Values remain illustrative. | M07 |
| A8. Map dependency and geographic privacy | Third-party map SDK, geolocation and API keys create scope/security risks | Start with fictional approximate Beijing zones and a deterministic pin/list dataset. Select a platform-compatible rendering/provider only after feasibility check; never collect actual user's GPS. | M04 |
| A9. “Automated moderation” is underspecified | AI-generated model can be inaccurate, expensive and hard to test | Demonstrate transparent sample keyword/category checks and a manual review queue. Do not claim production-grade AI moderation. | M03/M09/M10 |
| A10. Photo consent is standing but revocable | Existing posts may still expose images after withdrawal | Explicit scope/publisher/validity record, reject new publications after revocation and queue or execute controlled takedown of demo content. Real legal standard remains open. | M09 |
| A11. Repeated visits and cancellations share state | A recurring plan could be mistaken for irrevocable blanket consent | Each visit instance retains its own final-time agreement, consent/refusal and cancellation status. | M07/M10 |
| A12. Reset can destroy rehearsal progress | One-click destructive operation can erase data unexpectedly | Authorized confirmation, fixture version, atomic restore, audit event; no future production route. | M01/M11 |
| A13. Backend permissions are easy to omit during vibe coding | Role switch / URL guessing could bypass UI controls | Negative tests at service boundary for each data projection and state transition before enabling a screen. | Every milestone |
| A14. Four audiences, two sides, one course | Too many personas can dilute the presentation | Demonstrate the three primary user roles and operator/moderator; keep demand-side segment recommendation research-driven (PR-047). | M00/M11 |

## E. Fit-for-class architecture decisions

**Recommended to approve at a later design sign-off** (these are proposals, not new numbered PRs):

- **One deployable back-end application** with internal modules rather than multiple independently deployed services.
- **One isolated synthetic database** that supports persistent state, field-level projections and an atomic reset; specific database vendor later.
- **One mobile-first web client** (CR-001) with role-aware navigation; admin/operator paths strongly separated from ordinary user flows.
- **Mock providers by explicit interface boundary**, with outbound side effects disabled by default. No live payment, SMS or personal-identification integrations.
- **Real authorization tests for synthetic records**, not real verification providers.
- **Deterministic screening and fixtures** for reproducible moderation, disputes, timeouts and demo presentations.
- **Progressive, gate-controlled enhancement** of UI instead of building all 18 wireframes in one AI prompt.

**Avoid until justified:** standalone mobile app, custom live chat infrastructure beyond needed test-account messaging, real-time GPS, recommendation ML, microservices, event-stream platforms, production observability stack, hundreds of fake users, full automated identity-photo verification or a real payment merchant account.

## F. Pre-coding gate: minimum unresolved items

The following are *implementation detail approvals*, not reconsideration of the user-approved PRs.

| Gate | Specific decision needed | Safe provisional approach for class demo |
|---|---|---|
| G1: WeChat demo access *(superseded by CR-001 / M00 D2 for the classroom demo)* | Developer account ownership, test-device model, tester/professor access mechanism, local vs private hosted backend | Verify experience-member route against official account setup; if professor cannot be a tester, show from team's device + approved screen projection/video. |
| G2: Initial allowed activities | Define small precise whitelist for the first journey | Mahjong, chatting, gentle public walk, smartphone help; exclude medication, intimate care, lifting/transfers. Any errands need bounded description. |
| G3: Fictional recipient consent | Who can trigger the independent simulated recipient approval and where it is logged | Demo operator (not family manager) switches to an independent “recipient confirmation” view or verifies pre-seeded event; no real call. |
| G4: Demo identities | How the operator toggles personas versus platform real identity | Dedicated isolated operator-only role selection, with server-enforced synthetic account identity. |
| G5: Mock finance/time | Illustrative dispute window, cancellation threshold, simulated progression | Configurable fixture presets, displayed as example settings, not confirmed policy. No platform commission assumed. |
| G6: Demo map | Map SDK and required service permissions, or static approximate pin schematic | Same synthetic filtered order set in map/list, with zero precise-user GPS data. |
| G7: Quality-review owner | Who independently checks the sensitive tests and source control gate | Team reviewer uses a security/privacy checklist separate from the coding-agent self-assessment. |

**G1 is a feasibility checkpoint, not a requirement to publish**; no account or deployment action is authorized by this review.

## G. Architecture acceptance / stop rules

Architecture is ready to implement a *single authorized milestone* only when:

1. The milestone maps to specific existing PR IDs and screen IDs.
2. Its entity and field projections are defined, including negative access cases.
3. Its entry and exit states are explicit, with at least one failure path.
4. Its mock/live boundary is documented and testable (no real-side-effect credentials).
5. A fixture and expected observable result are specified.
6. Review/rollback owners and tests are identified.
7. The team gives **separate explicit approval to code that milestone**.

**Stop immediately in a future implementation if:** an external API attempts a real payment/notice; real personal information appears in fixtures; an unrelated role can retrieve a private record; consent or final-term version checks can be bypassed; a reset can affect non-demo data; or a coding agent tries to replace a confirmed requirement without approval.

## H. Source and evidence notes

**Internal sources:** `01_CHARTER_SCOPE.md`, `02_REQUIREMENTS.md` (PR-001–049), `04_WORKFLOWS_STATES.md`, `05_ACCEPTANCE_TESTS.md`, `06_GUARDRAILS.md`, `08_ROADMAP_OPEN_ITEMS.md`, `Gongxiang_Er_Screen_Map_Wireframes_v1.md`, and `Gongxiang_Er_Data_Permissions_v1.md` (all previous project planning artifacts).

**External feasibility context (not definitive platform approval):** Tencent Cloud developer community articles discuss Mini Program project/developer/experience members and unpublished experience builds; the precise WeChat restrictions and account setup must be verified against the platform's current official guidance at time of implementation:

- https://developer.cloud.tencent.com.cn/article/2768425 (accessed 17 Nov 2026)
- https://wxopen.club/topic/60cf546a0cd4550a6931e4d8 (accessed 17 Nov 2026)

**Status note:** This architecture has not been built or validated on a real device. There is no claim of production security or regulatory compliance.
