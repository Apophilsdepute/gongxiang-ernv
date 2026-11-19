# START HERE — 共享儿女 Claude Code handoff

> **Status (2026-11-19):** M00 COMPLETE. **M01 implementation COMPLETE**, merged into `main` via PR #3; physical projector check (M01 AC8) remains **PENDING**. **M02 FORMALLY ACCEPTED**, merged into `main` via PR #5 (merge `7de46b49`). Owner Windows acceptance W1–W10 PASSED (owner-reported), Linux/Windows CI PASSED; independent review optional per CR-003 and **not performed**. M03: all 14 design decisions APPROVED (OD-11: presentation Thursday 2026-12-17, Beijing time). **Batch 1 (T0–T3) FORMALLY ACCEPTED by the owner on 2026-11-19 (Beijing time)**, checkpoint `df11fc6` on branch `claude/exciting-knuth-8z3v7p` (not merged; report `docs/engineering/M03_BATCH1_REPORT.md`). **Batch 2 (T4–T5) FORMALLY ACCEPTED by the owner on 2026-11-19 (Beijing time)**, checkpoint `25e8268` (report `docs/engineering/M03_BATCH2_REPORT.md`). M03 Windows owner tests W1–W13 NOT performed. **Batch 3 (T6–T8) FORMALLY ACCEPTED by the owner on 2026-11-19 (Beijing time)**, checkpoint `519886f` (tested application code `4b0142d`; T6 `189f2aa`, T7 `cc782e6`, review fix `0a06629`, T8 `1a372d4`, owner-review correction `cc5d808`/`4b0142d`; report `docs/engineering/M03_IMPLEMENTATION_REPORT.md`; ACC-M03-B3). Accepted limitations L1–L11 remain unresolved/as documented. Windows fixture-v2 → fixture-v3 migration PENDING SEPARATE OWNER AUTHORIZATION. Independent human review NOT PERFORMED (optional under CR-004). M03 milestone as a whole NOT YET ACCEPTED. M04 and later NOT AUTHORIZED. Windows steps: `docs/engineering/M01_RUNBOOK_WINDOWS.md` → "M02" (the "M03" section there documents a future procedure that is PENDING SEPARATE OWNER AUTHORIZATION; do not start M03 against the working M02 database). Reports: `docs/engineering/M01_IMPLEMENTATION_REPORT.md`, `docs/engineering/M02_IMPLEMENTATION_REPORT.md`, `docs/engineering/M03_IMPLEMENTATION_REPORT.md` (Batch 3 formally accepted; M03 as a whole not yet accepted).

This folder contains **the Markdown source equivalents of all five Word specifications**, including the original master PRD, screen wireframes, data/permissions, architecture review and development milestones. Images referenced by Markdown are in `docs/design/assets/`.

## Setup
1. Unzip this folder into a new local project directory. Open that folder in VS Code or a terminal.
2. Start Claude Code **from this folder**. Enter `/plan` (or select Plan Mode).
3. Optionally invoke `/i-have-adhd` if it is the installed skill and you want its concise format.
4. Ask Claude to run `/skills` / inspect manifests, **read `CLAUDE.md` and `docs/CURRENT_DECISIONS_2026-11-17.md` first**, then review the source documents.
5. Paste `FIRST_PROMPT_TO_CLAUDE.txt` as your first substantive instruction. Do not authorize M01 code yet.

## Source material
- `docs/master`: master specification + requirements PR-001..049, workflows, acceptance tests, quality and research plan.
- `docs/design`: screen map/wireframes and proposed data model/permissions; these are proposals not fully confirmed.
- `docs/engineering`: architecture review and milestones M00..M11; existing WeChat-first passages are superseded for the demo by `docs/CURRENT_DECISIONS_2026-11-17.md`.

## Caution
These files were previously prepared for a **WeChat-native demo**. The latest user decision changes ONLY the classroom demo delivery platform to **mobile web**. The intended future commercial WeChat Mini Program positioning remains. If contradictory material appears, apply this newer explicit decision and **flag affected passages for later update**, not invent a new product scope.
