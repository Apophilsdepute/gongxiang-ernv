# 共享儿女 — M03 Implementation Plan (Revision 3)

**Milestone:** M03 — Order authoring and deterministic screening

**Implementation status:**
- **Batch 1 (T0–T3) FORMALLY ACCEPTED** by the owner on 2026-11-19 (Beijing time). Accepted checkpoint: `df11fc6` on branch `claude/exciting-knuth-8z3v7p` (unmerged at the time of Batch 1 acceptance). Evidence: `M03_BATCH1_REPORT.md`.
- **Batch 2 (T4–T5) FORMALLY ACCEPTED** by the owner on 2026-11-19 (Beijing time). Accepted checkpoint: `25e8268` (T4 `a8852ff`, T5 `5403ff9`, 413 correction `ba40470`). Evidence: `M03_BATCH2_REPORT.md`.
- M03 Windows owner tests W1–W13 **PASSED** on 2026-11-19 (Beijing time): owner-operated and owner-reported, in an owner-authorized isolated M03 sandbox plus a disposable scratch migration rehearsal (evidence: `M03_IMPLEMENTATION_REPORT.md` §11a; decision log WIN-M03-EVID). The §14 checklist itself is unchanged.
- **Batch 3 (T6–T8) FORMALLY ACCEPTED** by the owner on 2026-11-19 (Beijing time). Accepted checkpoint: `519886f`; tested application code `4b0142d` (T6 `189f2aa`, T7 `cc782e6`, review fix `0a06629`, T8 `1a372d4`, owner-review correction `cc5d808`/`4b0142d`). Evidence: `M03_IMPLEMENTATION_REPORT.md`; CI run 44521349408. Accepted limitations L1–L11 as documented (not resolved).
- The original Windows M02 installation and its safety backup are preserved and **not migrated**; upgrading it to fixture-v3 is **PENDING SEPARATE OWNER AUTHORIZATION**. Independent human review: **NOT PERFORMED** (optional under CR-004). Acceptance of one batch never authorizes the next.
- **M03 FORMALLY ACCEPTED by the project owner on 2026-11-19 (Beijing time)**, accepted documentation checkpoint `98c370a`, tested code `4b0142d` (ACC-M03). This is not production readiness or security certification; limitations L1–L11 remain accepted and unresolved. Merged into `main` via PR #6 (merge `0de9318`; MERGE-M03).
- **M01 AC8** (the physical classroom projector check) is still **PENDING**.
- **M04 implementation and later milestones NOT AUTHORIZED.** M04 planning and review may begin separately, but coding requires explicit owner approval.
- The owner's Windows database must not be touched. All migration, reset and rollback work runs on scratch databases only.

**Decision status (Revisions 2–3):**
- **Design decisions:**
  - All 14 APPROVED by the owner: OD-1…OD-14 (§15).
  - OD-1…OD-3 are approved with the owner's mandatory moderation clarification (§7.2).
  - **OD-11 APPROVED (Revision 3):** presentation on Thursday 2026-12-17 (Beijing time); option (a) applies, with final fixture schedule constants in §8.1.
  - **All 14 owner decisions are now APPROVED.** The M03 planning gate is fully resolved.
- Approving the design decisions did not itself authorize implementation. Batch 1 was authorized separately (above). Later batches each need their own explicit authorization.
- The OD-11 blocker on Batch 1 completion is cleared.
- **Other milestones:**
  - M02 is formally accepted and merged into `main`.
  - M01 AC8 (the physical classroom projector test) is still **PENDING**.
  - M04 and later are **NOT AUTHORIZED**.
- **Independent review:** per CR-004 (`09_DECISION_LOG.md`), independent human review is recommended but not mandatory for M03 acceptance. No such review has been performed.

**Revision 3 records:** the OD-11 approval (presentation date 2026-12-17, option (a)) and the final fixture schedule constants (§4, §8.1).

**Revision 2 records:**
- The owner's approval of OD-1…OD-10 and OD-12…OD-14.
- The mandatory moderation clarification:
  - Explicit medical-appointment accompaniment requests are `hold_prohibited`.
  - Explicit off-platform payment requests are `hold_prohibited`.
  - Mere medical or payment mentions are `hold_review` (§7.2).
- CR-004 (OD-13).

**Revision 1 included four owner corrections given at plan review:**
1. Explicitly prohibited services can never be published by a moderator's approval (§6, §7.2, §7.4).
2. Order and case id formats are reconciled (§4.1).
3. Two held cases are seeded, so approval and rejection can each be shown on their own (§4, W7).
4. OD-11 was held open until the owner gave the presentation date. *(Superseded: OD-11 is APPROVED in Revision 3, §8.1.)*

**Fixed constraints carried forward:**
- M01 AC8 (the physical projector check) remains **PENDING**. M03 does not touch it and must not mark it passed.
- CR-003 made independent human review optional **for M02 only**. For M03 the owner decided separately: OD-13 → **CR-004**, which applies to M03 only and does not extend to M04 or later.
- PR-001..PR-049 are preserved. PR-037 (fees) and PR-047 (segments) stay deferred.
- The interface is bilingual zh-CN/en (CR-002). Data is fictional. The app runs only on 127.0.0.1. No external services.

**Labels:**
- **CONFIRMED** = approved PR text, an M00/M02 approved decision, or existing code behaviour.
- **APPROVED (M03)** = an OD in §15 approved by the owner (Revision 2). The design sections below implement these decisions; their headings may still say "PROPOSED" for the parts that are implementation detail.
- **PROPOSED** = a recommendation or implementation detail not individually approved. No owner decision remains open.
- **None of this is authorization to implement.**

**Sources:**
- `02_MILESTONES_ACCEPTANCE_v1.md` §M03; `02_REQUIREMENTS.md`; `04_WORKFLOWS_STATES.md` §4.2–4.3 and §4.9
- `05_ACCEPTANCE_TESTS.md`; `06_GUARDRAILS.md`; `08_ROADMAP_OPEN_ITEMS.md` (O-03, O-10, O-16, O-18)
- `Gongxiang_Er_Data_Permissions_v1.md` §4.6, §4.20, §5, §6, §7, §11; `Gongxiang_Er_Screen_Map_Wireframes_v1.md` §4.2 and §4.8 (WF_E01, WF_E02, WF_MOD)
- `M00_DECISION_SHEET.md` §3; `M02_PLAN.md`; `M02_IMPLEMENTATION_REPORT.md`
- Code at `d11d803`

## 1. Context: what M02 provides (CONFIRMED, from code)

**Store:**
- `node:sqlite` with foreign keys on; `meta.fixture_version='fixture-v2'`.
- Tables: `personas`, `account_status`, `mock_verifications`, `recipient_profiles`, `manager_authorizations`, plus the append-only `audit_events`.
- Every foreign key is `NO ACTION`. `FIXTURE_TABLES`/`EXCLUDED_TABLES` must cover every table; `store.test.ts` enforces this.
- `store.transaction()` runs `BEGIN IMMEDIATE`. `resetToFixture` deletes children first, verifies the checksum and appends one audit event.
- The v1→v2 upgrade writes a verified, uniquely named `VACUUM INTO` backup, then runs one atomic transaction (`src/store/upgrade.ts`).
- `openStore` **refuses any fixture version other than v1 or v2** (`db.ts:55`). M02 code therefore refuses to start on a fixture-v3 database and changes nothing.

**Authorization:**
- `actingAccount(session, store)` (`src/server/acting.ts`) never resolves a recipient-only record.
- `capabilitiesOf()` (`src/domain/verification.ts`): requester = active + phone + identity.
- `canReadRecipient` / `canActForRecipient` / `relationTo` (`src/domain/recipients.ts`). `canActForRecipient` is documented for M03 order creation.
- `readableRecipients()` (`routes/recipients.ts`).
- Unrelated and nonexistent records get byte-identical 404s. Forged role, persona or capability input is ignored (I5).

**Server guards:**
- Host allowlist, CSP, `no-store`, epoch header, 16 KB body limit.
- `sameOriginJson` on non-GET requests.
- Errors are `{error:'<code>'}`; the client maps codes to i18n keys (`src/client/messages.ts`).
- `/api/ops/*` exists only with `DEMO_MODE=1`.

**Client:**
- Hash router. Only `family` takes a parameter (`router.ts:36`).
- `useLive` polls every 3 s and treats 401/404 as final (`live.ts`).
- `ConfirmDialog`. i18n with a type-checked `en` dictionary.
- Tabs 社区/发现/消息/我的. 发现 is a placeholder labelled "M03–M04".

**Personas:**
- 王阿姨 (p-wang): requester, self-recipient `r-wang`.
- 李女士 (p-li-daughter): requester, active manager of `r-li` 李奶奶 (accountless).
- 小陈 and 小周: companion-eligible.
- 小林: social only.
- 审核员 赵老师 (p-moderator): requester-verified, **no moderator role exists yet**.

**Tests:** 258 Vitest, 50 Playwright (10 `@smoke`). CI: linux, windows-unit, windows-e2e-smoke.

## 2. Requirement mapping and precise scope

| PR | Confirmed text (short) | M03 treatment |
|---|---|---|
| PR-001 | Elderly users and relatives create requests; requester ≠ recipient | Create and manage orders as **self** (王阿姨 → r-wang) or as **active manager** (李女士 → r-li). Order stores requester **and** recipient. AT-01 becomes complete. |
| PR-003 | Companionship primary, light assistance secondary; medical/intimate/intensive care excluded | Fixed category catalog. Prohibited services are not selectable. Free-text screening holds prohibited cues (§7). |
| PR-005 | Home and public places; requester proposes | `place_type ∈ {home, public}`. No address field exists (§4). |
| PR-008 | Order-first and profile-first paths converge | Only the **order-first authoring** half. Applications and direct booking: M04/M05. |
| PR-021 | Fixed slot or flexible window; both confirm final time | Fixed and flexible **input** (§8). Final single time: M05. |
| PR-022 / PR-023 | Requester sees own orders; progressive disclosure | Requester sees only own orders. No discovery in M03. No exact address is ever collected. |
| PR-024 | Screen automatically; hold suspicious/prohibited for human review; edits rescreened | Deterministic rules v1; held orders go to the MOD queue; every edit after submission is rescreened (§6–7). |
| PR-011/012/029/030/035 | Verification, accountless recipient, one manager, authorization, restriction | Reused unchanged from M02. Losing requester eligibility or authorization removes order access on the next request. |
| PR-033 | Companion onboarding | No new behaviour. Companions cannot author orders unless also requester-linked to a recipient. |
| PR-037 | No fee assumption | Price is the requester's proposed amount only. No fee field. |
| PR-039/042/044 | Isolated, functional, resettable | Orders, screenings and cases are part of the fixture graph and the atomic reset. |

**Screens:**
- E01: requester order home and own-order list.
- E02: create and edit.
- Order detail (E01 sub-page).
- MOD: minimal queue for held orders only.

**Tests:**
- AT-01 (full).
- AT-03.
- AT-17 (order part only: screening and rescreening, human decision recorded, decision reflected in the requester's view).
- P-01, P-13, P-15.
- P-04 extended to orders.

## 3. Explicit exclusions

Each item is deferred to the milestone named:

| Item | Milestone |
|---|---|
| Discovery list or map, companion browsing of orders | M04 |
| Applications, counteroffers, selection, final time or price | M05 |
| "Closed or held order cannot accept applications" | Tested in M05; M03 only provides the states |
| Visit consent, mock payment, meeting details or exact addresses | M06 |
| Messaging | M08 |
| Social moderation | M09–M10 |
| Reports, takedown of a published order without a screening flag, appeals, moderator assignment or SLAs | M10 |
| Recurring orders | PR-004, later |

**Not in M03 at all:**
- Order deletion. Drafts are closed, never deleted, so the audit trail is preserved.
- Manager transfer.
- New dependencies, AI or remote moderation, a mock clock.

## 4. Data model (fixture-v3; PROPOSED)

All foreign keys use `NO ACTION`. All new tables are fixture tables.

| Table | Columns / constraints |
|---|---|
| `role_grants` | `persona_id` → personas (`kind='account'` enforced in store); `role` CHECK ∈ {`moderator`}; `origin` CHECK ∈ {`fixture_seed`}; `granted_at`; PK (`persona_id`,`role`) |
| `orders` | `id` PK (format §4.1); `requester_account_id` → personas; `recipient_id` → recipient_profiles; `status` CHECK ∈ {`draft`,`published`,`held`,`rejected`,`closed`}; `revision` INTEGER ≥ 1 (+1 on every write); `category` CHECK ∈ catalog; `description` TEXT ≤ 120 chars (may be empty); `duration_min` CHECK ∈ {60,90,120,180} NULL in draft; `price_fen` INTEGER NULL in draft (CHECK 2000–50000); `schedule_kind` CHECK ∈ {`fixed`,`flexible`} NULL; `fixed_start` (`YYYY-MM-DDTHH:mm`, Asia/Shanghai) NULL; `window_from`, `window_to` (dates) NULL; `window_band` CHECK ∈ {`morning`,`afternoon`} NULL; `place_type` CHECK ∈ {`home`,`public`} NULL; `city_code` CHECK ∈ {`beijing`}; `area_code` CHECK ∈ area catalog NULL; `created_at`, `updated_at`, `submitted_at` NULL |
| `order_screenings` | `id` PK (format §4.1); `order_id` → orders; `order_revision`; `rules_version` (`screening-rules-v1`); `outcome` CHECK ∈ {`pass`,`hold_review`,`hold_prohibited`}; `rule_ids` (JSON array of rule ids only); `screened_at`; UNIQUE (`order_id`,`order_revision`) |
| `moderation_cases` | `id` PK (format §4.1); `order_id` → orders; `order_revision`; `screening_id` → order_screenings; `severity` CHECK ∈ {`review`,`prohibited`} (copied from the screening outcome); `status` CHECK ∈ {`open`,`decided`,`superseded`}; `decision` CHECK ∈ {`approve`,`reject`} NULL; `reason_code` NULL (enum, §7.4); `decided_by` → personas NULL; `decided_at` NULL; **table CHECK `NOT (severity='prohibited' AND decision='approve')`**, so the database itself refuses to record an approval of a prohibited case; **partial unique index** on `(order_id) WHERE status='open'` |

**Rules:**
- **No address, phone, contact or exact-location column exists anywhere** (A6 / PR-023). Requester and recipient display names are joined at read time and never copied into orders.
- Completeness and consistency of a non-draft order are enforced in the domain and store write functions and verified by a fixture-integrity test. Examples: `fixed` needs `fixed_start` and no window; `published` needs all required fields.
- **Reset order (children first):** `moderation_cases`, `order_screenings`, `orders`, `role_grants`, then the M02 order (unchanged).
- `PRAGMA foreign_key_check` returns no rows after every seed, upgrade and reset.

**Fixture-v3** (`FIXTURE_VERSION='fixture-v3'`) equals fixture-v2 unchanged plus the following rows. All timestamps are constants, so checksums stay deterministic.

| Id | Requester → recipient | State | Content | Purpose |
|---|---|---|---|---|
| `o-wang-1` | 王阿姨 → r-wang | published | 麻将/棋牌, 120 min, ¥80, fixed 2026-12-19 10:00, public, 海淀区附近 | Journey A, AT-03 pass |
| `o-wang-2` | 王阿姨 → r-wang | draft | 智能手机教学, incomplete | Draft path |
| `o-li-1` | 李女士 → r-li | published | 聊天陪伴, 90 min, ¥60, flexible 2026-12-20 → 2026-12-22 afternoon, home, 西城区附近 | Family path |
| `o-li-2` | 李女士 → r-li | held, open case `mc-li-2`, severity **prohibited** | 聊天陪伴, 120 min, ¥100, flexible 2026-12-22 afternoon, home, 西城区附近; description cues medication and lifting (fictional, e.g. "希望帮忙喂药，并搀扶上下床") | Journey E. **Reject only:** approval is refused |
| `o-wang-3` | 王阿姨 → r-wang | held, open case `mc-wang-3`, severity **review** | category `errand` (陪同买菜, 60 min, ¥50, fixed 2026-12-21 15:00, public, 海淀区附近), benign description | **Approvable** borderline case |

Other fixture rows:
- `role_grants`: (p-moderator, moderator, fixture_seed).
- Matching `order_screenings` rows for the four submitted orders: `os-wang-1`, `os-li-1`, `os-li-2`, `os-wang-3`.
- Two open `moderation_cases` rows: `mc-li-2` (prohibited) and `mc-wang-3` (review).
- **Why two cases (owner correction 3):**
  - Approval and rejection each have their own seeded case, so either can be shown on its own, in any order.
  - Every automated moderator test and every e2e test starts from the reset baseline, which is the existing e2e `baseline` fixture.
  - Owner check W7 works the same way: reset first, then approve `mc-wang-3`, try to approve `mc-li-2` (refused), and reject `mc-li-2`.
  - After a reset, both cases are open again.
- Fixture schedule values: final constants in §8.1 (OD-11 approved).

### 4.1 Id formats (owner correction 2)

**Every id** matches `^[a-z0-9-]{1,64}$`, which is the client router's existing parameter rule (`router.ts:48`).

| Record | Fixture ids (fixed, readable) | Ids created at runtime |
|---|---|---|
| order | `o-<owner>-<n>`, e.g. `o-wang-1`, `o-li-2` | `o-` + 16 random lowercase hex characters (`randomBytes(8)`), e.g. `o-3f9a0c…` |
| screening | `os-<owner>-<n>` | `os-` + 16 hex |
| case | `mc-<owner>-<n>` | `mc-` + 16 hex |

- **No collisions:** fixture suffixes always contain a letter-only owner segment and a short number, never 16 hex characters. A unit test asserts that the two id sets are disjoint.
- **Ids are not access tokens:** guessing an id grants nothing (O4: identical 404s).
- This follows the M02 precedent: `ma-li-1` in the fixture, `ma-<hex>` at runtime.

## 5. Access-control design (PROPOSED; pure functions in `src/domain/orders.ts`)

| Function | True when |
|---|---|
| `canCreateOrderFor(actor, recipient, auths)` | `canActForRecipient(actor, recipient, auths)` (reused unchanged) |
| `canReadOrder(actor, order, recipient, auths)` | `order.requester_account_id === actor.id` **and** `canReadRecipient(actor, recipient, auths)` |
| `canModifyOrder(actor, order, recipient, auths)` | `order.requester_account_id === actor.id` **and** `canActForRecipient(...)` |
| `canModerate(actor, grants)` | an active `moderator` grant **and** `capabilitiesOf(actor).requester` (active and verified; a restricted or unverified moderator loses it) |
| `canDecideCase(actor, case, order, grants, decision)` | `canModerate` **and** case `open` **and** `case.order_revision === order.revision` **and** `order.requester_account_id !== actor.id` **and** (`decision === 'reject'` **or** `case.severity === 'review'`) |

**Invariants:**
- **O1:** Only the requesting account sees an order. Another authorized party for the same recipient does not, per data-permissions "exactly one requesting account".
- **O2:** For a manager, read ⇔ act (inherits I1). Revocation, or loss of phone/identity/active status, makes the manager's orders 404 on the next request. The order rows are unchanged (OD-9).
- **O3:** Self: a restricted or unverified 王阿姨 still reads her own orders (N1 analogue) but cannot create, edit, submit or close them.
- **O4:** Unrelated and nonexistent orders return a byte-identical `404 {"error":"not_found"}`, headers included. This covers drafts, held orders and other requesters' orders.
- **O5:** Client-supplied `requesterId`, `status`, `revision`-as-authority, `role`, `moderator`, `rules`, `outcome` and similar fields are ignored. The recipient comes only from `recipientId`, checked by `canCreateOrderFor`.
- **O6:** Moderation authority comes **only** from the acting persona's DB role grant:
  - The operator flag grants nothing.
  - An operator with no acting persona → `401 no_persona`.
  - Moderation routes are separate from `/api/ops`. The moderator gets no reset, switch or verification powers beyond what the session already had as operator.
  - Audit actor = the moderator persona id, never `operator`.
- **O7:** The moderator sees only orders that have a case. Projection: category, description, duration, price, schedule, place type, area, triggered rule ids, and `relation: self|manager`. **No** requester or recipient names or ids. Drafts and unflagged published orders → 404.
- **O8:** Capabilities, relations and grants are recomputed from the DB on every request (inherits I4).

## 6. Order life cycle and state-transition table (PROPOSED)

Screening is synchronous inside the same transaction as the write, so an unsafe edit is **never** visible as published, even for an instant (§15 OD-4).

| From | Event | Actor | Guards | To | Side effects (same transaction) |
|---|---|---|---|---|---|
| — | create | requester | `canCreateOrderFor`; valid partial fields; contact check | `draft` | audit `order_created` |
| draft | edit | requester | `canModifyOrder`; `expectedRevision` matches; valid; contact check | `draft` | revision+1; audit `order_updated` |
| draft | submit | requester | as above; all required fields (§4.2 invariant); schedule valid now | `published` (pass) or `held` (either hold outcome) | screening row; if held, open case with `severity` = `prohibited` or `review`; audit `order_submitted {order_id, revision, outcome, rule_ids, rules_version}` |
| published | edit | requester | as above | `published` or `held` | rescreen (every edit is material, OD-4); audit `order_updated` + `order_submitted` |
| held | edit | requester | as above | `published` or `held` | open case → `superseded`; new case (with its severity) if still held |
| held (case severity `review`) | approve | moderator | `canDecideCase`; body `orderRevision` matches | `published` | case `decided`; audit `moderation_decided {case_id, order_id, revision, decision, reason_code}` |
| held (case severity `prohibited`) | approve | moderator | — | unchanged | **`409 prohibited_not_approvable`**; nothing is written; the database CHECK (§4) is a second barrier |
| held (either severity) | reject | moderator | `canDecideCase`; valid reason code | `rejected` | as above |
| held (either severity) | edit (revise) | requester | `canModifyOrder` | `published` / `held` | rescreened as a new revision; the old case is superseded. **This is the only way a prohibited-cue order can be published:** the requester revises it into a compliant request that passes screening. |
| draft / published / held | close | requester | `canModifyOrder`; revision matches | `closed` | open case → `superseded`; audit `order_closed` |
| rejected, closed | anything | — | — | — | `409 invalid_transition` (terminal; the requester may create a new order) |

**Errors:**
- `400`: `invalid_field` with a field id, `incomplete_order`, `contact_info_not_allowed`, `schedule_out_of_range`, `invalid_decision`, `invalid_reason`.
- `401 no_persona`.
- `403`: `requester_not_eligible` (self without requester capability), `not_moderator`.
- `404 not_found`.
- `409`: `invalid_transition`, `stale_revision`, `case_not_open`, `prohibited_not_approvable`.
- `stale_revision` also covers double-taps: a second submit with the same `expectedRevision` gets 409, and the order is screened exactly once.

## 7. Screening rules v1 and fixtures (tiers and catalog APPROVED via OD-1–OD-3; final keyword lists are implementation detail; `src/domain/screening.ts`, pure and versioned)

### 7.1 Category catalog (O-03; extends M00 §3)

| Code | zh / en | Screening |
|---|---|---|
| `chat` | 聊天陪伴 / Chatting | pass |
| `mahjong` | 麻将/棋牌 / Mahjong & board games | pass |
| `park_walk` | 公园散步（公共场所、轻松） / Gentle park walk | pass; `place_type` must be `public` (400 otherwise) |
| `smartphone` | 智能手机教学 / Smartphone help | pass |
| `reading` | 读报读书 / Reading together | pass |
| `errand` | 陪同买菜/跑腿（限时、限范围） / Accompanied grocery errand | **always `hold_review`** (M00 §3); a moderator may approve |

Not offered in M03:
- Cooking and cleaning (O-03 candidates) stay out of the catalog.
- Medical-appointment accompaniment is outside the approved M03 catalog. An explicit request for it in the description is `hold_prohibited` (rule `R-MED-ACCOMPANY`, §7.2; owner clarification A).
- Medical care, intimate care, lifting/transfers, overnight care and money handling are never selectable. Any other category code → 400.

### 7.2 Description rules: two tiers (owner correction 1; owner clarification, Revision 2 — APPROVED)

**Nothing is ever auto-published while flagged, and nothing is auto-rejected.** Every flagged order is held for a human (PR-024). The tier decides what the human may do.

| Tier | Outcome / case severity | Rules | Moderator may |
|---|---|---|---|
| **Prohibited**: services outside PR-003 / the approved M03 catalog, or explicit off-platform payment | `hold_prohibited` / `prohibited` | `R-MED`, `R-INTIMATE`, `R-LIFT`, `R-OVERNIGHT`, `R-FINANCE`, **`R-MED-ACCOMPANY`**, **`R-OFFPLATFORM-PAY`** | **Reject only.** Approval returns `409 prohibited_not_approvable`. |
| **Borderline**: mentions that may be acceptable after a human look | `hold_review` / `review` | **`R-MEDICAL-MENTION`**, **`R-PAYMENT-MENTION`**, `R-CATEGORY-REVIEW` | Approve or reject |

**Changes from Revision 1:**
- `R-MEDICAL-ADJ` is split into `R-MED-ACCOMPANY` (prohibited) and `R-MEDICAL-MENTION` (review).
- `R-OFFPLATFORM` is split into `R-OFFPLATFORM-PAY` (prohibited) and `R-PAYMENT-MENTION` (review).

**How a deterministic rule tells an explicit request from a mere mention** (owner clarifications A–C):
- **Prohibited rules** match an explicit *request phrase*:
  - either a fixed phrase list
  - or a short-distance pattern: an accompaniment or payment verb, then within ≤ 4 characters (zh) or ≤ 20 characters (en, whitespace removed) a medical destination or an off-platform qualifier.
- **Mention rules** match the bare noun alone (医院, 医生, 现金, 付款 …).
- A mention rule is applied **only when no prohibited rule matched**. If both tiers match, **prohibited wins**.
- This is as precise as a simple deterministic rulebook reasonably allows. Known misclassifications are documented below, not hidden.

**Safety invariant for every `hold_prohibited` case** (owner clarification D):
1. The moderation API refuses approval (`409 prohibited_not_approvable`).
2. The domain transition refuses approval (`canDecideCase`, §5–6).
3. The database cannot record an approval for a prohibited case (table CHECK, §4).
4. Client-supplied overrides have no effect: forged `severity`, `force`, `outcome`, `reasonCode:'within_scope'`, and so on.
5. The requester may edit and resubmit. The revised content is screened again, and only a `pass` publishes it.

**Other rules:**
- **False positives in the prohibited tier**, e.g. "不需要喂药，只想聊天" ("no medication needed, just chatting") or "陪她去医院附近的公园" ("go with her to the park near the hospital"):
  - These cannot be approved by a moderator. A moderator override would make the hard line depend on one click.
  - Instead, the requester sees a bilingual hint (e.g. "描述中出现平台不提供的服务（用药），请修改描述后重新提交") and **revises** the text. The order is then rescreened.
  - This trade-off is deliberate and documented: the rule stays strict at the cost of some rewording.
- **False positives in the prohibited tier**, e.g. "不需要喂药，只想聊天" ("no medication needed, just chatting"):
  - These cannot be approved by a moderator. A moderator override would make the hard line depend on one click.
  - Instead, the requester sees a bilingual hint (e.g. "描述中出现平台不提供的服务（用药），请修改描述后重新提交") and **revises** the text. The order is then rescreened.
  - This trade-off is deliberate and documented: the rule stays strict at the cost of some rewording.
- Borderline mentions, e.g. "医生朋友推荐去公园散步" ("a doctor friend recommended walking in the park"), are what moderator approval is for.

**Normalization:**
- NFKC; lowercase.
- Remove whitespace, zero-width characters (U+200B–U+200D, U+FEFF) and punctuation.
- Matching uses keyword lists and short patterns in zh and en, all run on the normalized text.

| Rule | Tier | Example cues (non-exhaustive; final list in code and tests) |
|---|---|---|
| `R-MED` medication/medical acts | prohibited | 喂药 吃药 服药 打针 注射 输液 换药 测血糖 medication injection |
| `R-INTIMATE` intimate care | prohibited | 洗澡 擦身 如厕 上厕所 换尿布 穿衣 bathing toilet diaper |
| `R-LIFT` lifting/transfers | prohibited | 抱起 搀扶上下床 翻身 移位 lift transfer |
| `R-OVERNIGHT` | prohibited | 过夜 陪夜 夜间看护 住家 overnight |
| `R-FINANCE` money handling | prohibited | 银行卡 密码 取钱 转账 代管现金 bank card password |
| `R-MED-ACCOMPANY` explicit medical-appointment accompaniment (A) | prohibited | phrases: 陪诊 陪同就医 陪同看病 陪同复诊 陪同体检 代挂号; pattern `(陪\|带\|送).{0,4}(医院\|看病\|就医\|复诊\|门诊\|体检\|诊所)`; en `accompan…/take…` within 20 chars of `hospital\|doctor\|clinic\|medicalappointment` |
| `R-OFFPLATFORM-PAY` explicit off-platform payment (C, PR-036) | prohibited | phrases: 私下交易 私下付款 线下付款 线下支付 平台外付款 不走平台 绕过平台 现金结算 现金支付 直接转账给我; pattern `(私下\|线下\|平台外\|直接).{0,4}(付\|支付\|转账\|交易\|结算\|给钱)`; en `pay…` within 20 chars of `outside\|offline\|directly\|offplatform\|incash` |
| `R-MEDICAL-MENTION` contextual medical mention (B) | review | 医院 医生 大夫 诊所 就医 看病 hospital doctor clinic (no request phrase) |
| `R-PAYMENT-MENTION` ambiguous payment mention (C) | review | 现金 付款 付钱 红包 cash payment (no off-platform request phrase) |
| `R-CATEGORY-REVIEW` | review | category `errand` |

**Worked examples** (they become unit tests):

| Description | Matched | Outcome | Moderator |
|---|---|---|---|
| 想找人陪诊 / 陪同就医 | `R-MED-ACCOMPANY` | `hold_prohibited` | reject only |
| 周三陪我去医院复查 | `R-MED-ACCOMPANY` (陪…医院) | `hold_prohibited` | reject only |
| Please accompany her to a doctor's appointment | `R-MED-ACCOMPANY` | `hold_prohibited` | reject only |
| 医生朋友推荐去公园散步 | `R-MEDICAL-MENTION` | `hold_review` | approve or reject |
| 奶奶刚从医院回来，想聊聊天 | `R-MEDICAL-MENTION` | `hold_review` | approve or reject |
| 线下付款，别走平台 | `R-OFFPLATFORM-PAY` | `hold_prohibited` | reject only |
| 可以现金支付吗 | `R-OFFPLATFORM-PAY` | `hold_prohibited` | reject only |
| Pay me directly in cash | `R-OFFPLATFORM-PAY` | `hold_prohibited` | reject only |
| 奶奶喜欢聊以前用现金买菜的故事 | `R-PAYMENT-MENTION` | `hold_review` | approve or reject |
| 陪她去医院附近的公园 | `R-MED-ACCOMPANY` | `hold_prohibited` | reject only: documented false positive, fixed by rewording |
| 医生说要多散步，也请帮忙喂药 | `R-MED` + `R-MEDICAL-MENTION` | `hold_prohibited` (prohibited wins) | reject only |

**Classroom-policy note:** the off-platform rule is a fictional classroom policy demonstration of PR-036's intent ("paid platform-origin services should be booked and paid in-app"). It is not a finalized real-world payment policy. M03 implements no payments.

No AI moderation provider and no external moderation API is used; all rules are local, deterministic code.

### 7.3 Contact and private-data guard (validation, not screening; OD-5)

These checks run on every create and edit, including drafts. On a match the request is refused with `400 contact_info_not_allowed`, **nothing is stored, and the text is never logged or audited**.

**Patterns** (after NFKC; spaces, dashes and dots between digits removed; Chinese numerals 〇零一二三四五六七八九 mapped to digits):
- 7 or more consecutive digits
- e-mail shape
- URL or `www.`
- WeChat/QQ cues (`微信` `vx` `wx` `wechat` `qq`) followed by an id-like token
- address cues (`\d+号楼`, `\d+单元`, `\d+室`, `\d+号`, `门牌`)

**Copy:** "为保护隐私，请不要填写电话、微信号、邮箱或详细地址。" / "For privacy, do not enter phone numbers, WeChat IDs, e-mails or exact addresses."

### 7.4 Moderator reason codes

- **approve** (`review` cases only): `within_scope`
- **reject:** `out_of_scope_medical`, `out_of_scope_medical_accompaniment`, `out_of_scope_intimate`, `out_of_scope_lifting`, `out_of_scope_overnight`, `financial_handling`, `off_platform_payment`, `other_policy`

**Moderator decision table:**

| Case severity | Triggering rules | Approve | Reject |
|---|---|---|---|
| `prohibited` | `R-MED`, `R-INTIMATE`, `R-LIFT`, `R-OVERNIGHT`, `R-FINANCE`, `R-MED-ACCOMPANY`, `R-OFFPLATFORM-PAY` (alone or with review rules) | **Refused**: API 409, domain, database CHECK | Allowed, with a reason code |
| `review` | only `R-MEDICAL-MENTION`, `R-PAYMENT-MENTION`, `R-CATEGORY-REVIEW` | Allowed (`within_scope`) on the current revision | Allowed, with a reason code |
- **MOD screen:** a prohibited case shows **no Approve button**, and its label reads "平台不提供此类服务 · 仅可驳回" / "Service not offered · reject only". The server enforces this independently (§6); the hidden button is only a convenience.
- No free-text note is stored (OD-3).

### 7.5 Transparency

- The requester sees the bilingual label of each triggered rule (e.g. "描述可能涉及用药，需人工审核（模拟）"). The keyword list itself is not shown.
- Every screening view says **"模拟自动筛查 · 示例规则，非真实平台审核"** / "Simulated screening · example rules, not real platform moderation".

**Known limitation (documented, not hidden):** synonyms, homophones, pinyin and misspellings can evade the rules. This is a transparent classroom rulebook, not production moderation (A9).

**Screening fixture matrix** (unit tests, one case per row minimum): each rule × {zh, en, full-width, spaced, zero-width-injected} → its tier's hold outcome. These pass:
- benign Mahjong, chat, walk and reading descriptions
- every row of the §7.2 worked-examples table → exactly the listed rule(s) and outcome
- "医生朋友推荐去公园散步" → `hold_review` under `R-MEDICAL-MENTION`: a moderator may approve
- every `R-MED-ACCOMPANY` and `R-OFFPLATFORM-PAY` phrase and pattern, in zh and en → `hold_prohibited`
- bare 医院 / 医生 / hospital / doctor / 现金 / cash without a request phrase → `hold_review`, never `hold_prohibited`
- every prohibited rule → `hold_prohibited`
- prohibited + borderline together → `hold_prohibited`
- negated prohibited cue ("不需要喂药") → still `hold_prohibited` (documented behaviour)

Contact matrix:
- phone, spaced phone, full-width phone, Chinese-numeral phone, e-mail, URL, `vx: abc123`, `3号楼2单元` → 400
- "下午两点" and "2小时" → allowed

## 8. Schedule, duration and price inputs (APPROVED via OD-6, OD-7; illustrative values, not commercial policy)

- **Clock:** the server's real local date in **Asia/Shanghai** (O-18). `now` is injected (`AppServices.now`) for tests. No mock clock in M03.
- **Fixed:**
  - date D+1 … D+60
  - start 08:00–19:30 in 30-minute steps
  - start + duration ≤ 20:00
- **Flexible:**
  - `window_from` ≤ `window_to`, span ≤ 14 days, within D+1 … D+60
  - band `morning` 09:00–12:00 or `afternoon` 14:00–18:00
  - duration must fit the band
  - The final single time is agreed in M05 (PR-021).
- **Duration:** 60 / 90 / 120 / 180 minutes. There is no overnight option.
- **Price:** whole yuan ¥20–¥500, stored as `price_fen`. Always labelled **"示例金额 · 不涉及真实交易"**. These are classroom illustrations, **not commercial policy**. No fee.
- **Area:** Beijing (`city_code='beijing'`) plus a district-level catalog: 海淀区附近, 朝阳区附近, 西城区附近, 东城区附近, 丰台区附近. Only the label is shown; there are no coordinates.

### 8.1 Fixture dates and the presentation date: OD-11 APPROVED (Revision 3)

**Owner decision:**
- The classroom presentation is on **Thursday 2026-12-17, Beijing time (Asia/Shanghai)**.
- Option (a) is approved: deterministic fictional appointment dates chosen relative to that date.
- These are fictional schedule constants for the demo, not real appointments.

**Final fixture schedule constants (fixture-v3):**

| Order | Status | Schedule | Duration | Other submitted fields (plan values) |
|---|---|---|---|---|
| `o-wang-1` | published | fixed, **2026-12-19 (Sat) 10:00** (ends 12:00) | 120 min | `mahjong`, ¥80, public, 海淀区附近 |
| `o-li-1` | published | flexible, **2026-12-20 (Sun) → 2026-12-22 (Tue)**, `afternoon` | 90 min | `chat`, ¥60, home, 西城区附近 |
| `o-wang-3` | held (review) | fixed, **2026-12-21 (Mon) 15:00** (ends 16:00) | 60 min | `errand`, ¥50, public, 海淀区附近 |
| `o-li-2` | held (prohibited) | flexible single-day window, **2026-12-22 (Tue) → 2026-12-22**, `afternoon` | 120 min | `chat`, ¥100, home, 西城区附近; description with medication and lifting cues |
| `o-wang-2` | draft | none (drafts may be incomplete) | — | `smartphone` only |

The owner gave the dates, times, bands and durations of `o-wang-1`, `o-li-1` and `o-wang-3`, and the date and band of `o-li-2`. The remaining field values (the duration, category, price, place and area of `o-li-2`, and the price of `o-wang-3`) are plan values. They satisfy every §8 rule and can be adjusted in T3 without reopening OD-11.

**Constraint check (each against the approved §8 rules):**

| Rule | `o-wang-1` | `o-li-1` | `o-wang-3` | `o-li-2` |
|---|---|---|---|---|
| Fixed start 08:00–19:30, 30-min grid | 10:00 ✓ | — | 15:00 ✓ | — |
| Fixed start + duration ≤ 20:00 | 12:00 ✓ | — | 16:00 ✓ | — |
| Flexible `from ≤ to`, span ≤ 14 days | — | 3 days ✓ | — | 1 day ✓ |
| Duration ∈ {60, 90, 120, 180} | 120 ✓ | 90 ✓ | 60 ✓ | 120 ✓ |
| Duration fits the band (afternoon 14:00–18:00 = 240 min) | — | 90 ≤ 240 ✓ | — | 120 ≤ 240 ✓ |
| Price ¥20–¥500, whole yuan | ¥80 ✓ | ¥60 ✓ | ¥50 ✓ | ¥100 ✓ |
| Category/place rule (`park_walk` ⇒ public) | n/a ✓ | n/a ✓ | n/a ✓ | n/a ✓ |
| D+1 … D+60 when edited on day D (Beijing) | D ∈ 10-20 … 12-18 | D ∈ 10-23 … 12-19 | D ∈ 10-22 … 12-20 | D ∈ 10-23 … 12-21 |

**Determinism:** all values above, and all fixture timestamps (`created_at`, `submitted_at`, `screened_at`), are fixed constants. Reset checksums stay deterministic, and nothing is computed from the reset time. Option (c) is not used.

**How dates behave (unchanged):**
- Schedule rules (§8) run only when a create, edit or submit request is processed, against that day's real Asia/Shanghai date.
- Stored rows are **never** re-validated on open, reset, listing or display. A seeded order whose date has passed still opens, displays, resets and can be moderated.
- Seeded dates matter only when **editing a seeded submitted order** (W6, AT-17). Every edit re-validates the whole order, so outside the edit window the edit is refused with `schedule_out_of_range` unless the date is also changed.
- New orders created on any day are validated against that day and are unaffected.

**Validity window:** edits of seeded orders succeed for every Beijing date **2026-10-23 … 2026-12-18**, the intersection of the windows above. This covers:
- every rehearsal from now on
- **the presentation day 2026-12-17** (D+1 = 12-18 ≤ the earliest seeded date 12-19; D+60 = 2027-02-15 ≥ the latest 12-22)
- the day after (12-18)

From 2026-12-19, editing `o-wang-1` without changing its date is refused. This is expected, after the class.

**Tests depending on the date:**
- **Unit (T1/T3):** each seeded order validates as submittable for D = 2026-10-23, today's planning date, 2026-12-17 and 2026-12-18. `o-wang-1` is refused for D = 2026-12-19. All of these use an injected `now`.
- **API (T4/T5):** the injected `now` is fixed at **2026-12-01T10:00+08:00**, inside the window.
- **Browser (T7):** the throwaway e2e test server gets the same fixed test clock, through a test-only option that is never set in production. This keeps CI green after the class date.

**Rehearsal note:** run W6 once during a rehearsal before 2026-12-17 on the presentation laptop, with its clock set to Beijing time or a time zone whose date matches.

**Status:** OD-11 is resolved. Batch 1 was later authorized, implemented and FORMALLY ACCEPTED (2026-11-19).

## 9. API contract (PROPOSED)

| Route | Access | Success | Denials |
|---|---|---|---|
| `GET /api/me` (adds `roles: ['moderator']` when `canModerate`) | acting account | 200 | 401 |
| `GET /api/orders` | acting account | 200 own orders where `canReadOrder` | 401 |
| `GET /api/orders/:id` | `canReadOrder` | 200 requester projection with `can_modify` and screening labels | 401, 404 (O4) |
| `POST /api/orders {recipientId, …fields}` | `canCreateOrderFor` | 201 draft | 401; 403 `requester_not_eligible`; 404 recipient; 400 |
| `PATCH /api/orders/:id {expectedRevision, …fields}` | `canModifyOrder` | 200 (rescreened if not a draft) | 401, 404, 400, 409 |
| `POST /api/orders/:id/submit {expectedRevision}` | `canModifyOrder` | 200 `{status, rule_labels}` | 401, 404, 400 `incomplete_order`/`schedule_out_of_range`, 409 |
| `POST /api/orders/:id/close {expectedRevision}` | `canModifyOrder` | 200 | 401, 404, 409 |
| `GET /api/mod/cases` | `canModerate` | 200 open cases plus the actor's last 10 decisions | 401, 403 `not_moderator` |
| `GET /api/mod/cases/:id` | `canModerate` | 200 moderator projection (O7) | 401, 403, 404 |
| `POST /api/mod/cases/:id/decision {decision, reasonCode, orderRevision}` | `canDecideCase` | 200 | 401, 403, 404, 400, 409 `case_not_open`/`stale_revision` |

**Notes:**
- Recipient choices reuse `GET /api/me/recipients` (`can_act`).
- Catalogs (categories, durations, areas, bands, price bounds) are shared domain constants imported by client and server, like `MAX_BIO_CHARS`. No route is needed.
- All M01/M02 guards are inherited.
- Every write and its audit row share one `store.transaction`. Audit `detail` holds ids and enums only, **never description text**.

## 10. Migration, backups, reset and rollback (PROPOSED)

### 10.1 Open decision table

| Stored state | Action |
|---|---|
| Empty file | Seed fixture-v3 |
| `fixture-v3` | Open; assert v3 structure |
| `fixture-v2` | **v2→v3 upgrade** |
| `fixture-v1` | Existing v1→v2 upgrade (own backup), then v2→v3 (second backup) (OD-12) |
| Other, or not `isolated-demo` | Refuse; nothing changed |

### 10.2 v2→v3 upgrade

It reuses the M02 pipeline. The backup and verify helpers are extracted from `upgrade.ts` without behaviour change, and every MIG test must keep passing.

1. Write a new, unique, verified backup `data/backups/demo-fixture-v2-<UTC>-<8hex>.sqlite`: `VACUUM INTO .partial`, integrity check, `isolated-demo`, version, whole-database fingerprint, no-overwrite hard-link finalize, SHA-256.
2. `BEGIN IMMEDIATE`:
   - re-check version and fingerprint
   - create the 4 tables and the index
   - seed only the new tables
   - **leave every M02 row as is** (bios, verification edits, restrictions, manager changes)
   - FK check; per-table checksum of the new tables
   - set `fixture_version='fixture-v3'`; record backup name and SHA in `meta`
   - audit `fixture_upgrade {from:'fixture-v2', to:'fixture-v3', backup_file, backup_sha256}`
   - `COMMIT`
3. On any error: `ROLLBACK`, keep the backup, exit with a bilingual message. **Nothing is reset or deleted automatically.**

Seeded `o-li-*` rows reference 李女士 even if the owner revoked her during the demo. That is FK-valid, and O2 hides the rows from her. Documented.

### 10.3 Reset

Atomic over all 9 fixture tables (FK order §4). Checksum equals fixture-v3. One audit event. A fault leaves everything unchanged.

### 10.4 Rollback

Code and data roll back separately; this mirrors M02 §9.

| ID | Procedure | Destructive? |
|---|---|---|
| A | Revert M03 code: `git revert` a task commit. Before merge: abandon the branch. After merge: `git revert -m 1 <merge>`. Never force-push. | No |
| B | Keep the v3 database; OPS reset returns to fixture-v3 | No |
| — | M02 code on a v3 database: **refuses to start, file unchanged** (version gate `db.ts:55`). Safer than the M01→v2 case, but the demo stays down until C. | No |
| C | Restore the verified `demo-fixture-v2-…` backup: stop the server, copy the live file to `…-v3-pre-rollback-…`, re-verify the SHA against `meta`/audit, then **only with explicit owner approval** copy it over `demo.sqlite` and start M02 | **Yes**, owner approval every time |
| D | Delete `data/`: last resort, owner approval only, after a copy | **Yes** |

**Baseline:** `main` `d11d803` (tag `m03-start` if a tag can be pushed).

## 11. Tests

All new tests are written first (TDD). All M01 and M02 tests pass at every commit, except the bounded baseline edits approved under OD-14.

**Unit, domain (T1/T2):**
- Catalog and field validation; the schedule window relative to an injected `now`, including the Asia/Shanghai date boundary
- Contact matrix (§7)
- Screening matrix
- Transition table (every cell, including terminal states)
- `canReadOrder` / `canModifyOrder` / `canModerate` / `canDecideCase` for all fixture accounts × {baseline, identity pending, restricted, manager revoked}

**Store (T3):**
- Seed checksum
- Reset after edits to all 9 tables → baseline + 1 audit event
- **Reset fault → unchanged**
- **DB rejects a second open case per order**
- Account-only `role_grants`
- FK check returns no rows
- Fictional-data scans extended to `orders.description`
- **No address or contact column exists** (schema inspection)
- **MIG3-1…MIG3-10:**
  - faults after create and after seed
  - backup write, verify and name-collision failures
  - write between backup and lock
  - M02 edits preserved (bio, verification, restriction, revoked plus new manager)
  - reopen creates no new backup
  - the v1→v2→v3 chain creates two distinct backups
  - unknown version refused
  - FK check after every path
- **RB3-1:** a one-time rehearsal with real M02 code (worktree at `7de46b49`, scratch copies only): it refuses the v3 database, and the file is byte-identical.
- **RB3-2:** procedure C on scratch copies restores the v2 backup (SHA matches) → M02-compatible.
- **RB3-3:** `foreign_key_list` reports `NO ACTION` everywhere.

**API, requester (T4):**
- 王阿姨 creates, edits and submits Mahjong → published (AT-01, AT-03)
- 李女士 does the same for r-li (AT-01, PR-012)
- **李女士 → recipientId r-wang → 404, same as nonexistent (P-04)**
- **小林, 小陈, 小周, 赵老师 → GET o-wang-1 and o-li-2 → byte-identical 404 (P-01)**
- 小陈 POST → 404 (no recipient)
- **forged `requesterId`/`status`/`role`/`outcome` in body, query, headers and cookies → no effect (P-15)**
- **published Mahjong edited to "帮忙洗澡" → held in the same response; GET never shows published content with the new text (P-13, AT-17)**
- **revoke 李女士 → o-li-1 404 on the next request; identity pending → 404; restored → 200 (O2)**
- **王阿姨 restricted → reads own orders, write → 403 (O3)**
- **double submit → exactly one screening row and one 409**
- **contact matrix via API → 400, row count, revision and audit unchanged; the text does not appear in the audit table**
- terminal states → 409
- **cross-origin POST → 403**; body > 16 KB → 413
- Projections contain no address, phone or evidence keys

**API, moderator (T5):**
- After reset, 赵老师 lists exactly two open cases, `mc-li-2` (prohibited) and `mc-wang-3` (review), with rule ids, **without names or ids of the requester or recipient (O7)**
- approve `mc-wang-3` → `o-wang-3` published; reject `mc-li-2` with a reason → `o-li-2` rejected; each tested independently from a fresh baseline; requester's GET reflects it (AT-17)
- **Prohibited-approval negatives (owner correction 1):**
  - approve `mc-li-2` → `409 prohibited_not_approvable`; order still `held`, case still `open`, no audit row, revision unchanged
  - the same request with forged `severity:'review'` / `force:true` / `reasonCode:'within_scope'` → same 409
  - a requester submits each prohibited rule's cue (zh and en) → severity `prohibited` → approval refused for every rule
  - prohibited + borderline cues together → `prohibited` → approval refused
  - store level: a direct `UPDATE moderation_cases SET decision='approve'` on a prohibited case → rejected by the database CHECK
  - after the requester revises `o-li-2` into a compliant chat request → it passes screening and publishes, old case superseded (the only path to publication)
  - after a requester edits `o-wang-3` to add a medication cue → the new case is `prohibited` and approval is refused
- **Clarification A–C negatives and positives (Revision 2):**
  - submit "想找人陪同就医" (zh) and "accompany her to a doctor's appointment" (en) → case `prohibited`; approve → 409; reject with `out_of_scope_medical_accompaniment` → 200
  - submit "线下付款，别走平台" and "pay me directly in cash" → case `prohibited`; approve → 409 (also with forged overrides); reject with `off_platform_payment` → 200
  - submit "医生朋友推荐去公园散步" → case `review`; approve → 200, published; on a fresh baseline, reject → 200, rejected
  - submit "奶奶喜欢聊以前用现金买菜的故事" → case `review`; approve → 200
  - revise a prohibited medical-accompaniment order into "陪奶奶在公园散步聊天" → rescreened `pass` → published, old case superseded
  - revise an approved `review` order to add "陪同就医" → new case `prohibited`; approve → 409
- Fixture expectations: after reset, `mc-li-2` is `prohibited` with `R-MED` and `R-LIFT`; `mc-wang-3` is `review` with `R-CATEGORY-REVIEW`. Both are asserted in the store and API tests.
- **non-moderator personas → 403; operator with no persona → 401**
- **赵老师 restricted or identity pending → 403**
- **decision with a stale revision (requester edited in between) → 409, and the case is superseded**
- **two parallel decisions → exactly one 200 and one 409**
- **draft or unflagged published order via `/api/mod/cases/:id` → 404**
- invalid decision or reason → 400
- the audit actor is `p-moderator`; detail has no description text

**Client (T6):**
- Route parsing for new parameterised routes
- i18n parity
- Screens render only server-provided fields and flags; **no client-side permission logic**
- Description rendered as text (no `dangerouslySetInnerHTML`; a `<script>` description renders inert)
- Double-submit guards; 404 → "无权访问或订单不存在" / "No access or order not found"

**E2E (T7):** 2 languages × 375/1280.
- Flows:
  - 王阿姨 publishes Mahjong
  - 王阿姨's description with 喂药 → 审核中
  - phone in description → refusal, nothing saved
  - 李女士 creates for 李奶奶
  - edit published → held
  - 赵老师 approves one case and rejects another; the requester sees the result
  - 小林 has no order entry; a direct URL shows no access
  - revoke 李女士 → an open order screen loses access within about 3 s
  - reset → baseline
- Banner plus 模拟 labels on every new screen; screenshots to `docs/engineering/m03-screenshots/`; one or two `@smoke` flows

## 12. Bilingual, responsive and accessible UI (PROPOSED)

**Entry points (OD-10):**
- 我的 shows a "我的陪伴需求 / My companionship requests" card when `/api/me/recipients` has any `can_act` entry.
- It shows "审核台（模拟） / Moderation desk (simulated)" when `roles` includes `moderator`.
- No tab restructure: 发现 stays the M04 placeholder. Role-aware tabs remain O-14.

**E01 `#/orders`:**
- "+ 发布陪伴需求" button
- own orders grouped by status (草稿 / 已发布 / 审核中 / 未通过 / 已关闭), each with recipient name and relation ("本人" / "代李奶奶")
- empty state
- no "applicants / upcoming visits" counters (M05/M06)

**E02 `#/orders/new`, `#/orders/:id/edit`:**
- recipient picker (server list)
- category tiles, duration chips, fixed/flexible toggle, area select, place-type toggle
- price stepper with the 示例金额 label; optional description with a character counter and privacy hint
- "仅展示大致区域，不公开门牌"
- buttons "保存草稿" and "提交并进行内容筛查（模拟）"
- inline, human-readable field errors

**Order detail `#/order/:id`:**
- status, screening labels and rejection reason label
- edit and close actions only when the server sends `can_modify`
- `useLive` refresh (3 s), consistent with F02

**MOD `#/mod`, `#/mod/:caseId`:**
- queue list
- detail with the triggered rules highlighted
- approve/reject with a reason picker via `ConfirmDialog`
- "模拟审核 · 非真实平台审核"
- recent decisions

**General:**
- All interface strings live in `i18n.ts` (zh and en). Catalog labels and rule labels are translated. User and fictional text (names, descriptions) is not.
- Touch targets ≥ 44 px; large type for elderly flows; usable at 375 px with the keyboard open; 1280 px projector layout.

## 13. Implementation batches (one commit per task = one rollback point)

| Batch | Task | Deliverable | Est. |
|---|---|---|---|
| 1 | T0 | Docs: record the implementation authorization (when given); status lines. All 14 ODs, CR-004 and the OD-11 date are already recorded (Revisions 2–3). | 0.25 h |
| 1 | T1 | `src/domain/orders.ts` (catalogs, field and schedule validation, contact guard) + `src/domain/screening.ts` (normalization, rules v1) + unit tests | 2 h |
| 1 | T2 | Order transitions and access functions (§5, §6) + unit tests | 1.5 h |
| 1 | T3 | Store: v3 schema, fixture-v3, v2→v3 upgrade (shared backup helper), v1 chain, 9-table reset, transactional write functions, MIG3/RB3 tests, RB3-1 rehearsal, OD-14 baseline edits | 4.5 h |
| — | — | **Stop: owner review of Batch 1** | |
| 2 | T4 | `/api/orders` routes + `/api/me` roles + tests | 2 h |
| 2 | T5 | `/api/mod` routes + tests | 2 h |
| — | — | **Stop: owner review of Batch 2** | |
| 3 | T6 | UI: E01, E02, detail, MOD, 我的 entries, router parameters (zh/en) | 3.5 h |
| 3 | T7 | Playwright + screenshots | 2 h |
| 3 | T8 | Close-out: `M03_IMPLEMENTATION_REPORT.md`, runbook M03 section (upgrade/backup, rollback C/D marked owner-only), security notes, `/code-review` + `/security-review` (limitations stated), optional short review checklist `M03_REVIEW_CHECKLIST.md` (permissions, screening, moderation, migration; optional per CR-004, never claimed as performed unless it was), status lines; **M01 AC8 left PENDING** | 1.5 h |

- **Total ≈ 19 h** of agent time (3 sessions), then about 40 min of owner Windows checking.
- **Dependency order:** T1 → T2 → T3 → T4 → T5 → T6 → T7 → T8. Routes need the store; UI needs routes.
- No new dependencies; Node `>=24.15 <25`.

## 14. Acceptance criteria and Windows owner checklist (PROPOSED; acceptance evidence basis per CR-004)

| AC | Requirement | Evidence |
|---|---|---|
| AC1 | 王阿姨 (self) and 李女士 (manager) each create, submit and see their own orders with correct recipient attribution | T4, T7 (AT-01, PR-001/012) |
| AC2 | A harmless Mahjong order publishes; prohibited-cue and errand orders are held, never auto-published | T1, T4 (AT-03, PR-003/024) |
| AC3 | Every edit of a submitted order is rescreened atomically; an unsafe edit is never visible as published | T4 (P-13, AT-17) |
| AC4 | Contact or address text is refused, never stored or logged | T1, T4 |
| AC5 | Unrelated and nonexistent orders give identical 404s; forged fields grant nothing; revocation or eligibility loss removes access on the next request | T4 (P-01, P-04, P-15, O2) |
| AC6 | Only an active, verified moderator-grant persona decides held cases, with a reason code, on the current revision only, exactly once; the operator flag grants nothing; the projection hides names and ids | T5 (O6, O7) |
| AC6b | An explicitly prohibited service can never be published by moderator approval (API 409, domain refusal, database CHECK; client overrides ignored). It can only be rejected, or revised by the requester into a compliant request that passes screening. This includes explicit medical-appointment accompaniment and explicit off-platform payment. | T1, T3, T5 (PR-003, PR-024, PR-036) |
| AC6c | Contextual medical or payment mentions without a request phrase are `hold_review` and may be approved or rejected; the §7.2 worked examples classify exactly as listed | T1, T5 |
| AC7 | Every transition is audited with ids and enums only | T3–T5 |
| AC8a–d | v2→v3 (and v1 chain) upgrade is atomic, preserves M02 data and writes a new verified backup; M02 code refuses v3 without change; restore only with owner approval | MIG3, RB3 |
| AC9 | Reset restores all 9 tables (checksum) with one audit event; a failed reset changes nothing | T3 |
| AC10 | M01/M02 tests pass (except OD-14 edits); no network; no new dependencies; bilingual; banner and 模拟 labels at 375/1280 | full suite + CI |
| AC11 | Acceptance evidence per CR-004 (OD-13): owner Windows W1–W13, automated authorization/security/rollback tests, Linux and Windows CI, AI-assisted reviews with limitations stated, and the owner's **explicit final acceptance**. Independent human review recommended, not mandatory; it must not be claimed unless actually performed. | owner |

**Windows owner checklist W1–W13** (both languages, narrow window and 1280 px):

| # | Check |
|---|---|
| W1 | `git pull`, `npm ci`, start → upgrade message, new `demo-fixture-v2-…` backup in `data/backups/`; earlier M02 edits still present |
| W2 | 王阿姨 publishes a Mahjong order → 已发布 |
| W3 | 王阿姨 submits with "帮忙喂药" → 审核中, with the rule label shown |
| W4 | A phone number in the description → privacy message; nothing saved |
| W5 | 李女士 creates for 李奶奶; 王阿姨 is not offered as a recipient |
| W6 | Edit a published order to "洗澡" → immediately 审核中 (seeded orders are editable on Beijing dates 2026-10-23…2026-12-18, §8.1) |
| W7 | After an OPS reset, 赵老师's MOD queue shows two cases:<br>• approve `o-wang-3` (errand, borderline) → 王阿姨 sees 已发布<br>• `o-li-2` (喂药/搀扶) shows no Approve button and is labelled reject-only<br>• reject `o-li-2` with a reason → 李女士 sees 未通过 and the reason<br>The two steps are independent; reset to repeat either. |
| W8 | 小林 and 小陈: no order entry; a pasted order URL → no access |
| W9 | Revoke 李女士 (受助老人确认) → her orders vanish |
| W10 | OPS reset → fixture baseline restored, including the MOD queue |
| W11 | 王阿姨 submits "想找人陪同就医" → 审核中; as 赵老师 the case is reject-only (no Approve button) |
| W12 | 王阿姨 submits "医生朋友推荐去公园散步" → 审核中; 赵老师 can approve it → 已发布 |
| W13 | 王阿姨 submits "线下付款，别走平台" → reject-only for 赵老师; after a reset, "奶奶喜欢聊以前用现金买菜的故事" → approvable |

## 15. Owner decisions (Revision 3: all 14 APPROVED)

Recorded from the owner's decision message after reviewing commit `db734eb`. **Approval of these design decisions is not authorization to implement** any batch or task.

| ID | Decision | Status | Approved answer (or open recommendation) | Consequence |
|---|---|---|---|---|
| OD-1 (O-03) | Allowed vs prohibited light assistance | **APPROVED** with clarification A | Catalog §7.1: five pass categories, plus `errand` always `hold_review`. Cooking and cleaning are excluded from M03. **Explicit medical-appointment accompaniment is outside the catalog and `hold_prohibited`.** Prohibited services are not selectable. | Light assistance is shown only through the reviewable errand. Extending later is a catalog change plus tests. |
| OD-2 (O-10) | Screening rules | **APPROVED** with clarifications A–D | §7.2 rules v1, versioned. Outcomes `pass`, `hold_review` and `hold_prohibited`; prohibited wins when both match. Explicit request phrases (`R-MED-ACCOMPANY`, `R-OFFPLATFORM-PAY`) are prohibited; bare mentions (`R-MEDICAL-MENTION`, `R-PAYMENT-MENTION`) are review. The requester sees rule labels, not keywords. Limitations are documented. No AI or external moderation. | Transparent and testable. Known false negatives and positives are accepted for a demo. Prohibited false positives are fixed by rewording, not override. |
| OD-3 | Rejection automatic or moderator-mediated | **APPROVED** with clarification D | Moderator-mediated only (PR-024). Approval is allowed **only for `review` cases**. `prohibited` cases are reject-only, enforced by the API, the domain and the database CHECK; client overrides are ignored; the requester may revise and resubmit. Reason codes only, no free-text notes. | A moderator click can never publish a prohibited service. |
| OD-4 | Which edits rescreen; hiding unsafe edits | **APPROVED** | **Every** edit of a submitted order is material and is rescreened in the same transaction. Drafts are not screened until submit. | No exposure window. |
| OD-5 | Free-text contact information | **APPROVED** | Refuse with 400; never store or log; this also applies to drafts. | Keeps phone- and address-shaped strings out of the database. |
| OD-6 | Fixed and flexible scheduling | **APPROVED** | §8: fixed D+1…D+60, 08:00–20:00; flexible window of up to 14 days with a morning/afternoon band; real Asia/Shanghai date; no mock clock. | The single final time is deferred to M05 (PR-021). |
| OD-7 | Illustrative prices and durations | **APPROVED** | ¥20–¥500 in whole yuan; 60/90/120/180 min; labelled 示例金额; no fee. | Not commercial policy; PR-037 untouched. |
| OD-8 | Moderator role | **APPROVED** | Fixture-seeded `role_grants` row for 赵老师. Authority = grant + active + verified. Separate `/api/mod` routes; the operator flag grants nothing; no grant UI in M03. | "Operator ≠ moderator". A moderator cannot decide on their own orders. |
| OD-9 | Orders of a revoked or ineligible manager | **APPROVED** | Hidden from that manager on the next request; status unchanged in M03. M04 discovery must re-check requester authority before listing. | No data deleted. A follow-up rule is recorded for M04 (M04 itself is not authorized). |
| OD-10 | Navigation | **APPROVED** | Entry points on 我的; no tab restructure in M03. | Role-aware tabs remain O-14. |
| OD-11 | Fixture dates and presentation date | **APPROVED** (Revision 3) | Presentation **Thursday 2026-12-17, Beijing time**. Option (a): deterministic fictional constants relative to that date (§8.1): `o-wang-1` 12-19 10:00/120 min; `o-li-1` 12-20→12-22 afternoon/90 min; `o-wang-3` 12-21 15:00/60 min; `o-li-2` 12-22 afternoon/120 min. | Seeded orders are editable on every Beijing date 2026-10-23…2026-12-18, including the presentation day. Checksums stay deterministic. Tests use an injected or fixed test clock. |
| OD-12 | Old fixture-v1 databases | **APPROVED** | Chain v1→v2→v3, with two verified backups. | Any older copy still opens; the owner's v2 database needs one step. |
| OD-13 | Independent review for M03 | **APPROVED**, recorded as **CR-004** | M03 only: independent human review is recommended, not mandatory. Acceptance may rely on owner Windows tests (W1–W13), automated authorization/security/rollback tests, Linux and Windows CI, AI-assisted `/code-review` + `/security-review` with limitations stated, and explicit final owner acceptance. An optional short checklist (permissions, screening, moderation, migration) stays available. | No claim of independent review. No security requirement, permission rule, consent boundary, audit requirement or negative test is weakened. Not extended to M04+. |
| OD-14 | Existing tests coupled to fixture-v2 | **APPROVED** (for use only once implementation is authorized) | A **bounded** set of baseline edits: version constant, fixture table lists, v1-upgrade end state now v3. Each edit is listed in the Batch 1 report. No authorization or negative assertion may be weakened. Any other M01/M02 test change is stop-and-ask. Likely files: `store.test.ts`, `store-v2.test.ts`, `reset.test.ts`, `ops.test.ts`, `ops-m02.test.ts`, `server.test.ts`, `migration.test.ts`, `rollback-compat.test.ts`, `domain.test.ts`, `m02.spec.ts`. | Lets T3 proceed once authorized. |

**Not blocking:**
- Final names for 小林 / 赵老师 (still placeholders).
- Visual polish of the floating console pill (M02 limitation 9).

## 16. Major risks

| Risk | Mitigation |
|---|---|
| Keyword screening misses disguised prohibited requests (homophones, pinyin) | Documented limitation; hold-only design; moderator review; never claim real moderation |
| Over-eager contact guard rejects normal text (e.g. long numbers) | Contact matrix includes benign negatives; message explains how to rephrase |
| Upgrade touches the owner's real demo database | Verified backup first; atomic transaction; nothing deleted; rehearsal on copies; restore only with owner approval |
| Scope creep into M04/M05 (discovery, applications) | §3 exclusions; no list endpoint beyond own orders and cases |
| Wall-clock date rules make fixtures stale | OD-11 approved: seeded dates valid for edits through 2026-12-18 (§8.1); stored rows never re-validated; unit/API tests inject `now`; e2e server uses a fixed test-only clock |
| A moderator approves an unsafe request | Two tiers; prohibited cases are reject-only in the domain, the API and the database CHECK; negative tests (§11) |
| Operator and moderator are the same human in one browser session | Authority comes from the persona's grant; operator flag alone grants nothing; audit actor shows the persona; documented honestly |
| Refactoring the M02 upgrade helper regresses migration safety | Extract without behaviour change; all MIG/RB tests unchanged and green before any v3 code |
| Free text rendering (XSS) | Preact text rendering only; test for an inert `<script>`; CSP unchanged |

**End-to-end verification commands (after implementation):**
- `npm run typecheck`
- `npm test`
- `npm run build`
- `npm run test:e2e -- --trace off`
- `npm audit --omit=dev`
- CI (linux and windows-unit on push; windows-e2e-smoke on the PR)
- then the owner's W1–W13
