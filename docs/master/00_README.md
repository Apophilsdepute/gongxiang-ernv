# 共享儿女 | Master Project Specification

**Baseline:** v1.0 — 17 November 2026  
**Status:** planning baseline v1.0 (decisions unchanged). Milestone M01 (demo foundation) was implemented under separate owner authorization and merged on 2026-11-18; its projector check is pending. M02 and later are not authorized. See `../engineering/M01_IMPLEMENTATION_REPORT.md`.  
**Audience:** marketing-course project team, reviewer/professor, eventual AI coding agent  
**Primary artifact:** a functional, private, mobile-first **browser web application** classroom demonstration with a WeChat-Mini-Program-inspired interface (CR-001). A WeChat Mini Program is the intended first commercial distribution channel; it is not built for the classroom demo.  
**Authority:** decisions PR-001 through PR-049 confirmed in the planning discussion; PR-037 and PR-047 confirm deliberate deferrals, not substantive answers.

## Read this first

This is **not** a release-ready compliance or architecture certification. The immediate target is a credible functional prototype using fictional personas, synthetic records, mock payments, simulated verification/consent/notifications, and internal testing only. No real elderly participants, in-person visits, financial transfers, outbound messaging or public deployment are authorized. Any move toward a real pilot or public release requires a new explicit decision plus specialist legal, platform, operational and safety review.

The full specification is split into the following plain-text files so changes can be tracked in Git:

1. `01_CHARTER_SCOPE.md` — purpose, success criteria, boundaries, priority definitions.
2. `02_REQUIREMENTS.md` — complete PR-001–PR-049 register with classroom treatment and acceptance tests.
3. `03_PERSONAS_JOURNEYS.md` — roles, permission model, user journeys, demo personas.
4. `04_WORKFLOWS_STATES.md` — order, negotiation, consent, booking, mock settlement, incident and content workflows.
5. `05_ACCEPTANCE_TESTS.md` — repeatable tests, positive/negative cases and demonstration scenarios.
6. `06_GUARDRAILS.md` — security, privacy, accessibility, AI-quality and future regulatory review gates.
7. `07_MARKETING_PLAN.md` — market-research deliverables, instruments and evidentiary standards.
8. `08_ROADMAP_OPEN_ITEMS.md` — sequencing, dependencies, unresolved decisions, exit gates.
9. `09_DECISION_LOG.md` — decision status, authority and change-control policy.
10. `10_CODING_AGENT_BRIEF.md` — a future agent's bounded operating instructions; *not* authorization to code.

## Precedence and change control

**Highest priority:** explicit user confirmations in the planning conversation > this baseline register > explanatory interpretations and recommendations in accompanying documents. If an ambiguity exists, record it in the open-issues log rather than making up a product decision.

When implementation is authorized, an agent must read the charter, relevant PR entries, associated acceptance tests, permission rules, and the change log **before** changing code. Do not silently modify approved requirements. Record a proposed change, reason, affected PR IDs, affected tests, and obtain explicit approval first.

## Meaning of status labels

- **Confirmed:** product direction or safeguard has been agreed.
- **Deferred:** a deliberate decision to postpone a choice (still a confirmed planning decision).
- **Demo-real:** internally functioning state/logic using synthetic accounts, not a live service.
- **Demo-simulated:** a realistic but non-external transition; no real authentication, payment, notification, visit or official safety intervention.
- **Future only:** contemplated commercial capability, not promised in this classroom build.
- **Open:** proposed detail awaiting explicit choice or external validation.

## Readiness claim

No code, Git repository, database, live WeChat deployment, integrations, survey results, or legal review has been completed by this document. This specification authorizes **planning deliverables only**.
