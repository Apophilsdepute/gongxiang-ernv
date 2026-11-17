# 6. Security, privacy, quality, design and release guardrails

## 6.1 Threat model for the classroom prototype

**Assets:** fictional recipient profiles, private fake addresses, authorization/consent history, messages, booking records, mock ledger, private reports, photo publication permissions and demo administrative controls.

**Actors:** unauthorized guest/basic account, unrelated requester, unselected companion, malicious but verified fictional user, test operator with overly broad rights, accidental AI-generated code regression, broken third-party package, accidental environment misconfiguration.

**Abuse cases:** cross-tenant access, role escalation, leaked recipient address, falsified consent, changed booking price after acceptance, duplicate settlement, unmoderated prohibited request, unauthorized user reset, screenshot/caching leak, accidental real network calls, compromised test secrets.

**Design principle:** enforce authorization where data is served or modified, not merely by hiding UI buttons. Default to least privilege, deny-by-default on sensitive details, and auditable state transitions.

## 6.2 Minimum security controls for a *demo*

- Separate demo configuration/database/project from any future commercial environment. No production credentials stored or used.
- Synthetic identities only; no real ID cards, student numbers, personal phone numbers, home addresses, medical histories or real photographs without appropriate rights.
- Role- and record-scoped authorization on reads and writes. In particular, user roles should not be trusted merely because a client submitted a role flag.
- Keep exact fictional address data separate from approximate public/listing data; release only to authorized booked companion.
- Treat consent and price/booking changes as explicit events, with actors and timestamps.
- Sanitize and scope all social-media posts, messages and user-supplied text; avoid rendering unsafe content.
- No hard-coded passwords, WeChat secrets, payment keys or API tokens in repositories, logs, examples or screenshots.
- Test the dependency tree and its licenses before adding packages; minimize unnecessary SDKs.
- Protect mock financial transactions from double processing and contradictory status.
- Limit demo-admin role switching and reset capabilities to isolated setup; require confirmation to reset.
- Keep backup/restore of fictional fixture baseline and test that it works.
- Redact private data in error logs and screenshots. Monitoring must not log sensitive payloads by default.

## 6.3 AI-assisted development control (PR-040)

The proposed tool references are **review inputs**, not installed, guaranteed or mandatory-to-run at every step:

- Karpathy-inspired agent discipline: https://github.com/multica-ai/andrej-karpathy-skills — simplicity, explicit assumptions, minimal patches and verify results.
- Cloudflare security audit methodology: https://github.com/cloudflare/security-audit-skill — adversarial reasoning and verification of findings; a successful audit is not guaranteed by invoking a skill.
- MiroFish: https://github.com/666ghj/MiroFish — exploratory market-agent simulation; *never* a substitute for code tests or evidence from real people.
- Legal/UX screenshot checklists supplied in planning — use as reminders, not as authoritative legal requirements or design absolutes.

**Agent development contract:**

1. Read relevant PR and acceptance tests before proposing changes; explicitly state assumptions and intended files/components affected.
2. Break work into smallest testable increments; avoid unrequested refactors and dependencies.
3. Save a Git checkpoint and use reviewable commits; modifications must be reversible.
4. Define positive and negative tests before accepting a change; run regression tests after it.
5. For privacy/payment/consent/security changes, require independent scrutiny distinct from the implementation agent's own claims.
6. Provide a short change summary with affected PR IDs, tests run, known limitations, unresolved questions and rollback point.
7. Never claim “secure”, “compliant”, “production-ready” or “audited” solely based on AI self-assessment.
8. Never initiate real-world testing or deployment without new explicit authorization.

## 6.4 Accessibility and anti-generic UI design

- Use a coherent Chinese-language design system: typography scale, spacing, color tokens, control sizes, empty states, button hierarchy, icons and navigation conventions.
- Elderly-facing flows should have prominent controls, simple terminology, understandable prices, minimal cognitive load, high contrast and readable text scaling.
- Check that forms remain visible with the keyboard open, buttons do not double-submit, error messages are human-readable, and slow/empty/loading states are clear.
- Avoid decorative patterns that obscure content, but do **not** categorically ban gradients, emojis or familiar UI elements simply because AI sometimes generates them.
- Confirm accessibility with human inspection of the intended device, not only screenshots on a desktop simulator.
- Any social avatar/photograph included in fixtures must be synthetic, licensed or supplied with appropriate permission.

## 6.5 Future public release: separate review gate, not a checklist pass

Before any real-world pilot or commercial launch, obtain current, authoritative advice about **mainland-China legal, financial, WeChat platform, safety and operational constraints**. Areas to investigate include:

- Whether the selected Mini Program category, service description and business entity qualify for registration/filing, and what approvals or declarations are necessary.
- Applicable personal-information, sensitive-data, public-disclosure, consent and deletion duties; privacy policy, SDK inventory, retention and breach response.
- Verification of real identity, family-manager authority and a meaningful elderly consent process (including those without app accounts).
- Suitable real payment-provider agreement, merchant arrangement, refund/dispute handling, payouts, tax treatment, fees and accounting; never assume unrestricted escrow or fund custody.
- Companionship boundaries, screening expectations, workers' status, liability/insurance and safety protocols for home visits.
- Content moderation, public publishing, reporting, impersonation, scams, photo licensing/permission and moderation staffing.
- Whether marketing claims, elderly-targeted advertising and data collection methods meet applicable rules.
- Incident handling and truthful service-level claims; no implied 24/7 rescue absent real capability.

**Gate:** Document outcomes and professional/platform approvals before moving from synthetic internal demo to real users, payments or appointments. This specification is not legal advice and has not performed that review.

## 6.6 Privacy standing-consent caution

PR-034 records the user's chosen standing photo/video authorization with revocation, *not* a conclusion that blanket consent is automatically sufficient under applicable law. The future real flow must establish informed scope, person-level authorization and withdrawal/removal mechanisms, and may require additional granularity or affirmative acts under current Chinese requirements. Do not infer publication permission from service consent or family membership.
