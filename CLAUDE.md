# 共享儿女 — Claude Code project instructions

**State (2026-11-19):**
- M00 COMPLETE (`docs/M00_DECISION_SHEET.md`).
- **M01 implementation COMPLETE:** merged into `main` via PR #3 (merge `ba2a96b`). Owner's Windows functional testing and automated Linux/Windows testing PASSED.
- **M01 AC8 is not fully passed:** the physical classroom projector check is PENDING (`docs/engineering/M01_IMPLEMENTATION_REPORT.md`).
- **M02 FORMALLY ACCEPTED (2026-11-19):** PR #5 merged into `main` (merge `7de46b49`). Owner Windows acceptance W1–W10 PASSED (owner-reported); automated Linux/Windows CI PASSED. Independent human review made **optional** by CR-003 and **not performed**.
- **M03:** all 14 design decisions APPROVED (OD-11: presentation Thursday 2026-12-17, Beijing time). **Batch 1 (T0–T3) FORMALLY ACCEPTED by the owner on 2026-11-19 (Beijing time)**, checkpoint `df11fc6` on branch `claude/exciting-knuth-8z3v7p` (unmerged at Batch 1 acceptance; report `docs/engineering/M03_BATCH1_REPORT.md`). **Batch 2 (T4–T5) FORMALLY ACCEPTED by the owner on 2026-11-19 (Beijing time)**, checkpoint `25e8268` (report `docs/engineering/M03_BATCH2_REPORT.md`). M03 Windows owner tests **W1–W13 PASSED** (owner-operated and owner-reported, 2026-11-19 Beijing time, in an owner-authorized isolated M03 sandbox plus a disposable scratch migration rehearsal; WIN-M03-EVID, `docs/engineering/M03_IMPLEMENTATION_REPORT.md` §11a); bilingual 375/1280 px visual coverage PASSED (owner-confirmed). **Batch 3 (T6–T8) FORMALLY ACCEPTED by the owner on 2026-11-19 (Beijing time)**, checkpoint `519886f` (tested application code `4b0142d`; T6 `189f2aa`, T7 `cc782e6`, review fix `0a06629`, T8 `1a372d4`, owner-review correction `cc5d808`/`4b0142d`; report `docs/engineering/M03_IMPLEMENTATION_REPORT.md`; ACC-M03-B3). Accepted limitations L1–L11 remain unresolved/as documented. The original Windows M02 installation and its safety backup are preserved and NOT migrated; upgrading it to fixture-v3 remains PENDING SEPARATE OWNER AUTHORIZATION. Independent human review NOT PERFORMED (optional under CR-004). **M03 FORMALLY ACCEPTED by the project owner on 2026-11-19 (Beijing time)**, accepted documentation checkpoint `98c370a`, tested code `4b0142d` (ACC-M03). This is not production readiness or security certification; limitations L1–L11 remain accepted and unresolved; M03 MERGED into `main` via PR #6 (merge `0de9318`; MERGE-M03). **M04 design decisions OD-M4-1…16 APPROVED** by owner (2026-11-19; OD-M4-ALL; `docs/engineering/M04_PLAN.md` Revision 2; CR-005 M04-only). **M04 Batch 1 T0–T2 NOT AUTHORIZED**, nor later implementation or database operations; separate owner approval required before coding. Plan: `docs/engineering/M03_PLAN.md`. do not start merged M03 code against the owner's original fixture-v2 M02 database without a separately authorized upgrade; do not start M04 implementation, open new PRs, deploy, or upgrade any Windows database without separate explicit owner authorization; acceptance of one batch never authorizes the next or any database operation. Never touch the owner's Windows database. Do not write or change code beyond explicitly authorized tasks.
- D4 independent human review: CR-003 is M02-only (not performed), CR-004 is M03-only (not performed), and **CR-005 is independently approved for M04 only**: human review recommended but optional, without weakening automated security/privacy/negative tests, Linux/Windows CI, AI-assisted reviews with limitations, isolated owner Windows W1–W10 or final explicit owner acceptance. None applies automatically to M05+.

## M04 approved design gate; Batch 1 (T0–T2) authorized only

**AUTH-M04-B1 (2026-11-19, Beijing time): the owner explicitly AUTHORIZED M04 Batch 1 (T0–T2) ONLY** against approved design checkpoint `9948a8a` (M04_PLAN.md Revision 2): T0 authorization docs; T1 pure domain logic (discovery eligibility, structured-only order projections, read-only profile projections with distinct public aliases, filters, expiry) with unit tests; T2 fixture-v4 (`companion_profiles`, opaque `order_refs`, exactly three vetted published orders), verified v3→v4 backup/migration, reset/rollback/preservation tests, bounded regression-test edits. **Batch 2 (T3–T4), Batch 3 (T5–T7), M05+, any PR/merge/deployment, and any access to or migration of the original Windows M02 installation or its backups remain NOT AUTHORIZED.** Completing Batch 1 is not acceptance.

Read `docs/engineering/M04_PLAN.md` Revision 2 and `OD-M4-ALL` / `CR-005` in `docs/master/09_DECISION_LOG.md`. Key binding choices: structured-only discovery with **no raw order descriptions even C03**; read-only companion profiles with curated public aliases distinct from persona names; three new vetted fictitious published fixture orders only when separately authorized to code; flexible-window expiry at morning/afternoon band end; genuinely disabled, labelled M05 buttons; independent human review optional **for M04 only**. The design sign-off itself authorized nothing; Batch 1 is authorized only by AUTH-M04-B1 (migration code and tests on disposable databases only). Do not touch original Windows M02 installation or backups.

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
