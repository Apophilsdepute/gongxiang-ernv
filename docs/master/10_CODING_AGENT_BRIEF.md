# 10. Future AI coding-agent brief — READ ONLY UNTIL AUTHORIZED

> **This document does not authorize any coding, installation, deployment, external connections, payments or messages.** It becomes an operating brief only after explicit permission to implement a specified milestone.

## Objective

When authorized, build a **functional, isolated and resettable mobile-first browser web application classroom demonstration** (WeChat-Mini-Program-inspired UI; the Mini Program itself is the future commercial channel, not this build — CR-001) of the 共享儿女 companionship marketplace. Do not mistake marketing presentation realism for genuine onboarding, verification, payments, notifications, welfare visits or legal readiness.

## Mandatory reading order

0. `../CURRENT_DECISIONS_2026-11-17.md` and `../M00_DECISION_SHEET.md`
1. `00_README.md` and `01_CHARTER_SCOPE.md`
2. Relevant PR entries in `02_REQUIREMENTS.md` and user-approved change history
3. `03_PERSONAS_JOURNEYS.md`, `04_WORKFLOWS_STATES.md`, role and disclosure rules
4. `05_ACCEPTANCE_TESTS.md` and `06_GUARDRAILS.md`
5. `08_ROADMAP_OPEN_ITEMS.md` for gates and unresolved decisions

## Before each planned implementation step

- Summarize the exact feature, affected PR IDs, state transitions, privacy/permission impacts and tests.
- Identify ambiguous requirements and seek approval rather than choosing policy by accident.
- Propose a **small, reviewable change** and a reliable revert path; do not rewrite unrelated working components.
- Specify which behaviors are locally functional and which are mock external actions.
- Do not introduce real WeChat Pay, SMS, identity verification, public feed distribution or real-world location tracking as a convenience.

## During implementation (only if approved in the future)

- Use source control, small commits, protected secrets, no real personal data and an explicitly demo-only environment.
- Enforce user/record authorization on data reads and writes; no role-guard-by-hidden-button.
- Keep family authorization, recipient visit consent and photo authorization separate.
- Keep price negotiation, time agreement, appointment status, mock ledger and disputes consistent under retries.
- Add automated regression tests for role access, consent, booking, payments and reset. Manually test UX and accessibility on the intended device.
- Carry out a separate security review using an appropriate method, including adversarial negative cases.

## After each change

Return: `Affected PR IDs | Summary | Files touched | Tests run/results | Security/privacy implications | Known limitations | Revert method | Open decisions`. Do not claim completion or production readiness without passing the acceptance suite and a separate review.

## Explicitly forbidden without new user approval

Real identities, user onboarding, public launch, provider payouts, funds custody, real appointment coordination, unapproved legal/compliance claims, external notifications or calls, publishing private data, and production-like demo-admin impersonation capabilities.
