# 8. Development roadmap, dependencies and unresolved decisions

## 8.1 Workstreams and stage gates (coding only per explicitly authorized milestone)

**CURRENT STATUS — M05 (2026-11-22, Beijing time): M05 Batch 3 (T0, T5, T6, T7) AUTHORIZED (AUTH-M05-B3), NOT accepted.** Starting HEAD `334cb1b4807886f3d7d8b81bdc280c622c0bc1bc` (Batches 1 and 2 accepted). Approved B3-D1 (`#/proposal/<id>`, `#/negotiations` from the 我 tab), B3-D2 (bounded M04 browser-test edits only for the superseded disabled-M05-button expectations), B3-D3 (uncertain-write simulation by Playwright route interception, no production server change), B3-D4 (owner Windows W1–W10 targeted by 2026-12-16 Beijing time; fixtures unchanged). Binding clarifications B3-IC1–IC5. Authorized client scope = the approved Batch 3 file list plus `src/client/App.tsx` (no `api.ts`/`live.ts` changes). **Still NOT authorized:** M06+, schema/fixture/server-route/store/domain changes, new dependencies, CI workflow changes, PR, merge, deployment, changes to `main`, and any access to the owner's original Windows M02 installation, database or external backups. Batch 3 completion is not ACC-M05-B3 or ACC-M05; owner W1–W10 remain required.

**CURRENT STATUS — M05 (2026-11-22, Beijing time): M05 Batch 2 (T0, T3, T4) FORMALLY ACCEPTED (ACC-M05-B2).** Starting baseline `9472a7ac120485038c6176ac0cecae45005aca2c`; tested code `856c230905f3dc4cae9c520b6f957454c3324d3e`; documented branch head at acceptance `ef5bde9e30d891c3390e24f77715bd2896d72886`; branch `claude/wonderful-galileo-jt7l4w`. Evidence: 1283/1283 unit/integration, 158/158 browser, push CI `45000108782`, manual dispatch `45012434188` (Linux, Windows unit, Windows browser smoke all PASSED), docs CI `45013011060` PASSED. Deviations D-B2-1 (M03 recipient-read rule authoritative; a revoked manager cannot read or withdraw; the companion may still withdraw), D-B2-2 and D-B2-3 APPROVED; limitations B2-L1–B2-L8 ACKNOWLEDGED (not a relaxation of future acceptance criteria). **M05 as a whole is NOT accepted. Batch 3 (T5–T7) requires a separate AUTH-M05-B3**; client changes, PR, merge, deployment, M06+, schema/fixture changes and any access to the owner's original Windows M02 installation, database or external backups remain NOT AUTHORIZED. The paragraph below records the earlier Batch 2 authorization.

**CURRENT STATUS — M05 (2026-11-22, Beijing time): M05 Batch 2 (T0, T3, T4) AUTHORIZED (AUTH-M05-B2), NOT accepted.** Starting HEAD `9472a7ac120485038c6176ac0cecae45005aca2c` on `claude/wonderful-galileo-jt7l4w` (Batch 1 accepted, ACC-M05-B1). Approved B2-D1 (E03 at `GET /api/orders/:id/proposals`, exact M03 `canReadOrder` gate) and B2-D2 (an order with a live, unexpired reservation is hidden from all discovery including C03; negotiations continue via proposal routes; release re-lists only if all M04 conditions hold); binding safeguards B2-IC1–IC4. **Still NOT authorized:** Batch 3/M05 UI, schema or fixture changes, new dependencies, M06+, PR, merge, deployment, changes to `main`, and any access to the owner's original Windows M02 installation, database or external backups.

**CURRENT STATUS — M05 (2026-11-22, Beijing time): M05 Batch 1 (T0–T2) FORMALLY ACCEPTED (ACC-M05-B1).** Baseline `afd929963b22d190d7ed2b0aad938111f5b45f6f`; corrected, tested code `b0247c57319e7c005d8ad0368eaaa7e3ac984d1f`; documented branch head at acceptance `326878105d05c7f4b0a4f6fd4f5057f2d12a13b9`; branch `claude/wonderful-galileo-jt7l4w`. Evidence: 1255/1255 unit/integration, 158/158 browser, manual CI run `44986247738` (Linux, Windows unit, Windows browser smoke all PASSED), docs CI run `44986926057` PASSED; B1-L7 privacy correction implemented and tested. Deviations D1–D5 APPROVED; limitations B1-L1–B1-L11 ACKNOWLEDGED (not a relaxation of future acceptance criteria). CR-006 remains M05-only. **M05 as a whole is NOT accepted. Batch 2 (T3–T4), Batch 3, any PR/merge/deployment, M06+, new dependencies, and any access to the owner's original Windows M02 installation, database or external backups remain NOT AUTHORIZED** (Batch 2 needs a separate AUTH-M05-B2). The paragraph below records the earlier Batch 1 authorization state.

**CURRENT STATUS — M05 (2026-11-20, Beijing time):** M04 is formally accepted (ACC-M04) and **MERGED into `main` via PR #7**, merge `afd929963b22d190d7ed2b0aad938111f5b45f6f` (MERGE-M04; PR CI `44706934023` 3/3 PASS). This supersedes every "M04 unmerged / not accepted / M05 not authorized" statement below, all of which are kept unchanged as history. **The M05 design is APPROVED (OD-M5-ALL; `docs/engineering/M05_PLAN.md` Revision 2; CR-006 applies to M05 only; binding clarifications BC-1/BC-2). M05 Batch 1 (T0–T2) is AUTHORIZED (AUTH-M05-B1) against baseline `afd9299` on branch `claude/wonderful-galileo-jt7l4w`; it is NOT accepted.** Still NOT authorized: Batch 2/3, HTTP routes or UI for M05, the M04 discovery reservation wiring, M06+, new dependencies, any PR or merge, deployment, and any access to the owner's original Windows M02 installation, database or external backups. M01 AC8 (physical projector check) is still pending.

**CURRENT M04 ACCEPTANCE (2026-11-20, Beijing time):** Owner formally accepted Batch 3 (ACC-M04-B3) and whole M04 (ACC-M04) at **tested code `6e2b922`**. Owner-operated isolated Windows **W1–W10 all PASSED (owner-reported)**, CI `44597265641` at tested code **3/3 green** (847 unit/integration, 158 browser); B3-O1 requester indicator resolved. Historical authorization/acceptance paragraphs below remain as originally recorded, but their former "not accepted" status is superseded. All documented B1/B2/B3 and inherited earlier limitations acknowledged; M01 AC8 physical projector test pending; optional M04-only independent human review not performed (CR-005). **Only acceptance documentation authorized—no PR, merge, deployment, M05+, or original Windows M02 installation/database/external-backup operation.**

**Status 2026-11-19:**
- Phase 2 (Foundation) is implemented as milestone **M01** and merged into `main` (PR #3). Its physical projector acceptance check is pending.
- Phase 3 milestone **M02**: formally accepted 2026-11-19, merged into `main` via PR #5 (`7de46b49`); owner Windows testing and CI passed. Independent review optional per CR-003, not performed. M01 AC8 projector check still PENDING.
- M03: all 14 design decisions APPROVED (OD-11: presentation Thursday 2026-12-17, Beijing time). **Batch 1 (T0–T3) FORMALLY ACCEPTED by the owner on 2026-11-19 (Beijing time)**, checkpoint `df11fc6` on branch `claude/exciting-knuth-8z3v7p` (unmerged at Batch 1 acceptance; report `docs/engineering/M03_BATCH1_REPORT.md`). **Batch 2 (T4–T5) FORMALLY ACCEPTED by the owner on 2026-11-19 (Beijing time)**, checkpoint `25e8268` (report `docs/engineering/M03_BATCH2_REPORT.md`). M03 Windows owner tests **W1–W13 PASSED** (owner-operated and owner-reported, 2026-11-19 Beijing time, in an owner-authorized isolated M03 sandbox plus a disposable scratch migration rehearsal; WIN-M03-EVID, `docs/engineering/M03_IMPLEMENTATION_REPORT.md` §11a); bilingual 375/1280 px visual coverage PASSED (owner-confirmed). **Batch 3 (T6–T8) FORMALLY ACCEPTED by the owner on 2026-11-19 (Beijing time)**, checkpoint `519886f` (tested application code `4b0142d`; T6 `189f2aa`, T7 `cc782e6`, review fix `0a06629`, T8 `1a372d4`, owner-review correction `cc5d808`/`4b0142d`; report `docs/engineering/M03_IMPLEMENTATION_REPORT.md`; ACC-M03-B3). Accepted limitations L1–L11 remain unresolved/as documented. The original Windows M02 installation and its safety backup are preserved and NOT migrated; upgrading it to fixture-v3 remains PENDING SEPARATE OWNER AUTHORIZATION. Independent human review NOT PERFORMED (optional under CR-004). **M03 FORMALLY ACCEPTED by the project owner on 2026-11-19 (Beijing time)**, accepted documentation checkpoint `98c370a`, tested code `4b0142d` (ACC-M03). This is not production readiness or security certification; limitations L1–L11 remain accepted and unresolved; M03 MERGED into `main` via PR #6 (merge `0de9318`; MERGE-M03). M04 implementation and later milestones NOT AUTHORIZED; M04 planning/review may proceed with owner approval required before coding. O-03 and O-10 are answered for M03 by OD-1–OD-3 (`M03_PLAN.md` §7, §15).
- **M04 design approved; Batches 1 and 2 formally accepted; Batch 3 (T5–T7) authorized 2026-11-20 (AUTH-M04-B3), not accepted:** **M04 design decisions OD-M4-1…OD-M4-16 APPROVED** by the project owner on 2026-11-19 (Beijing time), including structured-only C03, read-only companion profiles, exactly three vetted additional fictional published orders, public aliases, final-day band-end expiry, disabled M05 actions, and M04-only CR-005 (optional independent human review; mandatory tests and owner acceptance unaffected). Revision 2: `docs/engineering/M04_PLAN.md`; record `OD-M4-ALL` in `docs/master/09_DECISION_LOG.md`. **M04 Batch 1 (T0–T2) FORMALLY ACCEPTED 2026-11-20** (ACC-M04-B1; tested code `f0b42e4`, report `df96abf`; D1–D4 approved and B1-L1–B1-L5 accepted, unresolved; CI `44566976848` 3/3 passing). **M04 Batch 2 (T3–T4) FORMALLY ACCEPTED by the owner 2026-11-20 (Beijing time)** (`ACC-M04-B2`; tested code `ccebaf8`, report `43ce611`, CI `44574663852` all three jobs PASS; B2-C1–B2-C4 approved, unresolved B2-L1–B2-L4 acknowledged). **M04 milestone as a whole NOT YET ACCEPTED. Batch 3 (T5–T7), PR, merge, deployment, M05+ and any original Windows M02 installation/database/external-backup operation NOT AUTHORIZED.** No PR or merge authorized. Original Windows M02 installation and backup remain untouched; M01 AC8 projector check pending.
- Mapping to milestones: `../engineering/02_MILESTONES_ACCEPTANCE_v1.md`.

| Phase | Planning / future work | Gate to advance |
|---|---|---|
| 0. Baseline freeze | Confirm PR register, open decisions, user flows and mock-vs-real rules | User approves specification changes; still no coding |
| 1. UI and fixture design | Sketch core navigation, content models, fictional personas, demo scenarios, visual design system | Core paths understandable on paper; privacy boundaries visible |
| 2. Foundation (future coding) | Establish project structure, test isolation, roles, synthetic fixtures, reset, traceable changes | AT-01, AT-22–24 and negative role/reset tests pass |
| 3. Marketplace (future coding) | Orders, profile discovery, map/list, moderation, applications, pricing, counteroffers, schedule | AT-03, AT-05–07, AT-14–17 pass |
| 4. Appointments (future coding) | Family authorization, two-stage consent, booking states, check-in/out, mock payment/dispute/reviews | AT-02, AT-10–13, AT-18, AT-27–28 pass |
| 5. Community and safety (future coding) | Feed, posts/comments, DM requests, photo permissions, reports, risk restrictions | AT-08–09, AT-11, AT-19–20, AT-29 pass |
| 6. Integrated demo QA (future coding) | Regression pack, real-device mobile-browser testing, seeded walkthrough, recorded backup | All P0 and blocking negative tests pass; demo can be reset |
| 7. Marketing evidence (parallel planning/research) | Source review, interviews/survey, MiroFish exploration, segmentation and channels | Evidence protocol satisfied; unverified claims labeled |
| 8. Class presentation | Live demo + backup walkthrough + research narrative | No fabricated metrics, no real-world side effects |
| 9. Optional future pilot or launch | Separate, explicit decision plus legal, payments, platform and safety operational review | Not authorized; no implied timeline |

Phase numbering is a proposed engineering order, not a promise of completion dates or exact tech choices. Research can happen in parallel with later specification work.

## 8.2 Dependencies that should not be inverted

1. Synthetic roles, access controls and fixtures **before** private order discovery and any appointment data.
2. Identity/student/manager eligibility states **before** applying or creating family-managed bookings.
3. Matching terms, price negotiation and fixed final time **before** recipient pre-visit consent and mock payment.
4. Consent and final booking authorization **before** revealing meeting address.
5. Arrival consent **before** check-in.
6. Check-out and completion review **before** mock payout.
7. Basic moderation, privacy and reporting **before** presenting social and order flows as safe.
8. Reset/recording readiness **before** rehearsal and classroom presentation.
9. Real market research **before** marketing-segment prioritization or platform-fee claims.

## 8.3 Open choices / decision backlog

| ID | Open issue | Importance | Suggested next action |
|---|---|---|---|
| O-01 | Platform fee payer/rate and processing/tax assumptions (PR-037) | Marketing | After competitor research and price/cost evidence |
| O-02 | Primary demand-side segment (PR-047) | Marketing | Decide after interviews/surveys and literature review |
| O-03 | Exact scope of allowable “light assistance” (e.g., cleaning, cooking, appointment accompaniment) | Safety | Define a permitted/prohibited activity catalogue before forms |
| O-04 | How accountless recipient authorizes manager, consent evidence, revocation and accessibility | Product/safety | Design simulated demo method now; real protocol only after legal/operational review |
| O-05 | Precise cancellation notice, emergency exceptions and no-show consequences | Business | Pick mock demo defaults and flag them illustrative |
| O-06 | Mock dispute window, settlement timing, real provider suitability | Transaction | Choose reversible demo defaults; later financial/provider review |
| O-07 | Companion profile visibility, review indicators and what limited client reputation means | Privacy | Define per-field permissions and copy |
| O-08 | Role eligibility of minors for social use, if any | Legal/safety | Decide demo age assumption; real deployment requires policy review |
| O-09 | Photo authorization scope, record form, expiration, withdrawal/takedown details | Privacy/legal | Design explicit mock consent; legal review before real people |
| O-10 | Moderation rules, escalation SLAs and what counts as automatic vs human-reviewed | Operations | Create transparent sample rulebook and queue fixtures |
| O-11 | Exact WeChat Mini Program SDK/runtime, development/test access and map provider | Technical | **Classroom demo: resolved by M00 D1 (web stack) — map approach still PROPOSED (static SVG).** Future WeChat channel: verify current capabilities before choosing dependencies |
| O-12 | Whether anonymous public-style feed is technically possible in chosen private demo distribution | Technical | Define guest-mode test representation; avoid public release |
| O-13 | Simple recurring-booking UI, companion availability controls and rebooking interactions | UX | Draw minimal flows and test with personas |
| O-14 | Design language, prototype name/logo, typography scale, UI patterns | Branding | Agree on a coherent China-appropriate design system |
| O-15 | Survey sample, recruiting channels, interview consent script and marketing report deadline | Research | Set practical class deliverable plan |
| O-16 | What constitutes passing “independent review” for security-sensitive demo logic | Quality | Agree reviewer/test tooling and severity gate. **For M02: owner decision CR-003 (2026-11-19)** — independent human review recommended but not mandatory; acceptance rests on owner tests, automated tests, CI, AI-assisted reviews and explicit owner acceptance. **For M03: CR-004** — same basis, M03 only. Later milestones: decide per milestone. |
| O-17 | Cloud-hosted testing vs local-only demo, backups, and device availability | Technical | **Resolved by M00 D2:** local-only on owner's Windows laptop; LAN phone access only with owner approval |
| O-18 | Intended time/date zone formatting and localized location granularity | UX | Set China time/¥ defaults without exposing exact coordinates |

**Default rule:** unresolved details should appear as configurable *mock assumptions* only when needed to demonstrate a flow and should be labeled clearly. Never turn a proposed example into an irreversible business policy without approval.

## 8.4 Risk register (highest-to-lower urgency)

| Risk | Impact | Preventive control | Evidence of mitigation |
|---|---|---|---|
| Private recipient address or ID exposed | Critical | Server-side role/record checks, staged disclosure | AT-15, AT-16, negative access tests |
| Elderly consent bypassed | Critical | Distinct family and two-stage recipient consent gates | AT-02, AT-18, AT-28 |
| Real payment/notification accidentally triggered | Critical | Isolated mock adapters, no live keys, egress restrictions | AT-22 and network-side-effect inspection |
| Double mock charge or wrong payout | High | Idempotent ledger transitions and dispute guards | AT-13, AT-27 |
| AI change breaks earlier state flow | High | Git, narrow changes, CI/regression, independent review | AT-23 and test history |
| Live classroom demo fails | High | Fixture reset, target-device rehearsal, backup recording | AT-24–25, AT-30 |
| Marketing report overclaims demand | High | Source/method/sample/uncertainty labeling | AT-26 and evidence table audit |
| Inappropriate care order or harmful post published | High | Screening, review and incident channels | AT-03, AT-17 |
| Overengineering delays usable prototype | Medium | P0-first milestone gates; defer actual external integrations | Phase gates and scope review |
| UI inaccessible to elderly persona | Medium | Large touch targets, clear copy, device testing | Human usability checklist |

## 8.5 Proposed next preparatory artifact (not yet approved)

Before implementation, produce a compact **screen map + click-through wireframe** and a **field-level permissions/data dictionary**. Those deliverables would clarify navigation, which data each role can see, and what exactly should be persisted. They are planning artifacts only.
