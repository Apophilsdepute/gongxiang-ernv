# 1. Product charter and scope

## 1.1 Concept

**Working concept:** 共享儿女 — a China-focused intergenerational companionship marketplace with a community/social-feed layer. Elderly people or an independently authorized relative can request visits from verified university-student companions. Students may apply to listed orders, or requesters may send a booking request directly from companion profiles. Companionship, social activities and *light* everyday assistance are in scope; medical care, intimate personal care and intensive caregiving are excluded.

The broader value proposition is to alleviate social isolation while creating flexible paid opportunities and encouraging repeat intergenerational relationships. **This is a business hypothesis, not an established measured outcome.**

## 1.2 Audience and roles

- **Elderly recipient:** person receiving companionship; may have an app account or none; retains direct control over accepting/refusing visits.
- **Requester:** elderly recipient acting directly, or verified authorized family manager acting on behalf of one recipient.
- **Companion:** initially an identity-, student- and safety-onboarding-verified adult university student; broader adult eligibility is a later possibility.
- **Basic social member:** registered user with community permissions but no marketplace permissions.
- **Moderator/support:** authorized test administration of orders, posts, reports, disputes, eligibility and enforcement.
- **Demo operator:** separate, internal-only capability to impersonate *fictional* demo roles and reset fictional data; absolutely prohibited in any prospective production environment.

## 1.3 Actual deliverable and non-goals

**Target:** demonstrate a functional mobile-first browser web application (WeChat-Mini-Program-inspired interface, projector-friendly; CR-001) to a professor, supported by a credible marketing strategy. Working within-demo behaviors should include creation and discovery of orders, companion applications, direct booking requests, counteroffers, schedule agreement, permissions, simulated elderly consent, booking state changes, in-app test-account messaging, mock payments/payouts, check-in/check-out, reviews, posting/liking/commenting, and moderator actions. A guided demo and authorized reset must be available.

**Not goals now:** a live customer marketplace, real credential/ID verification, live payment transfers, actual notification delivery, location tracking of real people, home visits, real safety response, public onboarding, nationwide launch, a standalone app, or a claim of compliance/production readiness.

**Design for optional expansion:** Keep business rules separable from WeChat-specific UI and external providers; maintain separate data and permission boundaries. This is an architectural principle, not permission to overengineer hypothetical future integrations.

## 1.4 Priority model

- **P0 (required for classroom demo):** at least one complete end-to-end path through each central product pillar; its safety/permission checks must actually block invalid test-state transitions.
- **P1 (required in a minimal functional form if involved in approved PRs; can be simplified):** convenience and completeness of repeat relationships, moderation, recurring appointments, broad filter coverage, sophisticated review displays and secondary scenarios. Their essential promised logic must be represented; elaborate UX is not required.
- **P2 (future only):** real payment/identity integrations, sophisticated live notifications, advanced recommendation engines, 24/7 support, multi-manager families, broad adult provider onboarding, new cities, native app, production legal/compliance operations.

**Interpretation rule:** PR-026 chooses a focused MVP, not abandonment of safety or authorization rules. Mock integrations may be simplified; internal logic, access controls and core state changes must not be merely cosmetic.

## 1.5 Demonstration success criteria

1. A viewer can follow a coherent journey from fictional request creation to an applied/negotiated/authorized appointment, simulated service completion and payment settlement.
2. Both order-first and profile-first matching paths function in the test system.
3. The three main perspectives (elderly, family manager, student) can be displayed in an explicitly labeled isolated demo environment, without leaking cross-role data.
4. A public-style social feed and private message-request experience function with synthetic participants.
5. The demo includes a meaningful failure/safety case, not only a happy path.
6. State persists between sessions; an authorized one-click reset returns to a known fixture baseline.
7. A prerecorded walkthrough and screenshots are available if the live presentation fails.
8. Marketing claims are tied to attributable external evidence or actual recorded survey responses, never fictional activity or MiroFish alone.

## 1.6 Product vs demo semantics

The confirmed product requirements often describe *future intended real-world behavior*. For the course prototype, identity, student credentials, phone ownership, elderly consent confirmations, payment and external notifications are **simulated states**, clearly labeled in test and presentation documentation. Any screen that says “verified,” “paid,” “notified” or “consented” in the demo must represent a mock workflow; never imply that a real person was checked or money moved.

## 1.7 Market launch assumptions

The intended earliest geography for any eventual pilot is **Beijing**, with other cities only later (PR-007). This geographic product direction does **not** supersede PR-038's prohibition on public launch or real-world appointments. “Public feed” under PR-009 describes the intended visibility model; in the demo, it means guest-visible within the isolated test deployment, not public Internet distribution.
