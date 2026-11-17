# CURRENT DECISION OVERRIDE — 17 November 2026

**Status: user-confirmed decisions newer than the five original Word documents. Not new product features.**

## Highest-priority clarification: classroom demo platform

- **Classroom playable demo:** a mobile-first **web application** accessible from a browser, with an interface inspired by Chinese WeChat Mini Programs and adequate desktop/projection presentation support.
- **Intended first commercial distribution channel (confirmed intent; clarified at M00 close-out):** a WeChat Mini Program in China. The open hypothesis is whether this channel increases consumer trust. This is a future strategy, **not** a requirement to develop the classroom prototype with WeChat Developer Tools, obtain WeChat credentials, or publish anything.
- All older references to **'build the demo as a WeChat Mini Program'** or to preview/experience-version access as a required M00 gate in the attached documents are **superseded for this classroom prototype** by this clarification. Those statements are historical design assumptions, not mandatory implementation requirements.
- Favor small portable business logic and data/authorization rules so a future WeChat implementation can reuse concepts and possibly services, but do **not** promise source-level portability or build a parallel WeChat client.
- **M00 must evaluate a lightweight mobile-web stack**, not reopen the already-decided demo medium absent a genuine blocker. Do not start scaffold/install/code until separate approval.

## Scope unchanged

- Primary purpose: **functional marketing-course prototype** of 共享儿女 (intergenerational companionship marketplace/community), NOT launch readiness.
- All people and in-app activity are **synthetic**; mock verification, consent evidence, payment, notifications and incidents never contact real participants or external services.
- Internal guided role switching, persistent demo data, and authorized reset only in isolated demo. Never distribute publicly or create real bookings/payments.
- No application coding, scaffolding, package installations, runtime setup, live deployment, user recruitment or paid transactions are authorized yet. **M00 is a read-only planning milestone.**
- PR-001 through PR-049 remain confirmed, with PR-037 (platform fees) and PR-047 (demand-side segment prioritization) **explicitly deferred**.
- Documents under `docs/design` and `docs/engineering` contain design proposals and must not silently override confirmed requirements.
- Real market research via surveys/interviews may be planned separately; no unconsented app-user onboarding or live visits. MiroFish results remain hypothetical.
