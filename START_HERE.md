# START HERE — 共享儿女 Claude Code handoff

> **Status:** M00 COMPLETE — signed off by the project owner on 2026-11-17. M01 not authorized. See `docs/M00_DECISION_SHEET.md`.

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
