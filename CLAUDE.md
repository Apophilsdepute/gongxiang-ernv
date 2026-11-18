# 共享儿女 — Claude Code project instructions

**State (2026-11-18):**
- M00 COMPLETE (`docs/M00_DECISION_SHEET.md`).
- **M01 implementation COMPLETE:** merged into `main` via PR #3 (merge `ba2a96b`). Owner's Windows functional testing and automated Linux/Windows testing PASSED.
- **M01 AC8 is not fully passed:** the physical classroom projector check is PENDING (`docs/engineering/M01_IMPLEMENTATION_REPORT.md`).
- M02 implementation (T0–T8) COMPLETE on branch `claude/relaxed-noether-pu6m0r` (draft PR #5, not merged, not deployed). Owner Windows acceptance W1–W10 PASSED (owner-reported). Independent human review made **optional** for M02 by CR-003 (2026-11-19) and **not performed**. **M02 NOT ACCEPTED** until the owner's explicit final acceptance. **M03 NOT AUTHORIZED.** Do not merge, deploy, start M03 or declare M02 accepted without the owner's explicit decision. Do not write or change code beyond explicitly authorized tasks.
- D4 (independent human review): optional for M02 per CR-003; the optional checklist `docs/engineering/M02_D4_REVIEW_CHECKLIST.md` was NOT PERFORMED. Never claim it was.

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
