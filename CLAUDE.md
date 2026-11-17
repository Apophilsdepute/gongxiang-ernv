# 共享儿女 — Claude Code project instructions

**State:** M00 COMPLETE — final documentation sign-off given by the project owner on 2026-11-17 (`docs/M00_DECISION_SHEET.md`). M01 NOT authorized. Do not implement application code or scaffold the web app until the user explicitly authorizes a named milestone.

## Read order
1. `docs/CURRENT_DECISIONS_2026-11-17.md` (newest approved platform/scope clarification)
2. `docs/master/00_README.md`, `docs/master/01_CHARTER_SCOPE.md`, `docs/master/02_REQUIREMENTS.md`
3. `docs/master/09_DECISION_LOG.md`, `docs/master/05_ACCEPTANCE_TESTS.md`, `docs/master/06_GUARDRAILS.md`
4. `docs/design/` and `docs/engineering/` as relevant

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
