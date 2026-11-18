# 共享儿女 — Claude Code project instructions

**State (2026-11-18):**
- M00 COMPLETE (`docs/M00_DECISION_SHEET.md`).
- **M01 implementation COMPLETE:** merged into `main` via PR #3 (merge `ba2a96b`). Owner's Windows functional testing and automated Linux/Windows testing PASSED.
- **M01 AC8 is not fully passed:** the physical classroom projector check is PENDING (`docs/engineering/M01_IMPLEMENTATION_REPORT.md`).
- **M02 Batch 1 (T0–T3) AUTHORIZED** on 2026-11-18 (plan: `docs/engineering/M02_PLAN.md`; decisions Q1–Q4, N1–N3 approved). **M02 T4–T8 NOT AUTHORIZED.** Do not merge or deploy; stop after T3 for owner review. Do not write or change code beyond the authorized tasks.
- D4 independent human review is required before M02 acceptance.

## Read order
1. `docs/CURRENT_DECISIONS_2026-11-17.md` (newest approved platform/scope clarification)
2. `docs/master/00_README.md`, `docs/master/01_CHARTER_SCOPE.md`, `docs/master/02_REQUIREMENTS.md`
3. `docs/master/09_DECISION_LOG.md`, `docs/master/05_ACCEPTANCE_TESTS.md`, `docs/master/06_GUARDRAILS.md`
4. `docs/design/` and `docs/engineering/` as relevant (M01 status: `docs/engineering/M01_IMPLEMENTATION_REPORT.md`, `M01_SECURITY_NOTES.md`)

## Authority and safety
- Explicit approved PRs and later user-confirmed clarifications outrank design/architecture proposals. Preserve PR-001..PR-049.
- Goal is a mobile-first **browser-based classroom demo**, not a native WeChat Mini Program; a WeChat Mini Program is the intended first commercial distribution channel (whether it increases consumer trust is a research hypothesis).
- Synthetic data only; no public deployment, actual users, real identities, visits, SMS/email, live payments, or emergency alerts.
- Never implement role-based access solely by hiding UI elements. Separate manager authorization, recipient's visit consent and photo consent.
- Mark hypotheses / draft parameters as PROPOSED rather than quietly adopting them.
- For planning, identify exact PR references, unresolved decisions and proposed acceptance checks.
- Keep work small, reviewable and reversible. Tests and version control will be mandatory once coding is approved.

## Skills
User says installed: Karpathy, Octopus, Superpowers, I Have ADHD. First inspect `/skills` or local skill manifests and report their actual names/versions; do not guess which Octopus or activate every skill. Use planning-oriented skill(s) selectively, subject to the no-code gate.

## M00 deliverable
Return a compact M00 decision sheet listing already-confirmed items, unresolved design gates, recommended choices (clearly labeled), consequences for M01, and a concrete testable M01 proposal. Do not write any app code, run installs or start a server.
