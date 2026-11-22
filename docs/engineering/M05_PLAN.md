# 共享儿女 — M05 Implementation Plan (Revision 2, APPROVED DESIGN)

**Milestone:** M05: two entry paths, structured counteroffers, versioned agreed terms.
**Screens:** C04, E03, C05 (direct request), shared negotiation / agreed-terms summary.
**PRs:** 008, 018, 019, 021, 023; PR-002/006/011/022/033 remain binding.
**Tests targeted:** AT-07, AT-14, P-07; regression of P-01/P-02/P-04/P-15.

**Status (2026-11-20, Beijing time):**
- **DESIGN APPROVED (OD-M5-ALL):** the owner formally approved OD-M5-1…OD-M5-18 as listed in the Revision 2 approval register (§9.7), including every superseding correction in §9.
- **CR-006 APPROVED FOR M05 ONLY:** independent human review is optional. All automated, concurrency, privacy, migration and rollback tests remain mandatory, as do Linux/Windows CI, the AI-assisted code and security reviews, the additional adversarial AI review of the database schema and transactional operations, the owner-operated Windows acceptance tests and explicit final owner sign-off. CR-006 does not apply to M06 or later.
- **Binding clarifications:**
  - **BC-1:** every database-dependent authorization, revision and actionability check runs inside the same `BEGIN IMMEDIATE` transaction as the mutation.
  - **BC-2:** rejected operations are verified as non-mutating through database snapshots/checksums and audit counts, never through same-connection `PRAGMA data_version`.
- **AUTH-M05-B1 (2026-11-20):**
  - Batch 1 (T0–T2) ONLY is authorized, against baseline `afd929963b22d190d7ed2b0aad938111f5b45f6f`, on branch `claude/wonderful-galileo-jt7l4w`.
  - **Not** authorized: Batch 2/3, HTTP routes, UI, the M04 `isListable` reservation wiring (T4), M06+, new dependencies, PR or merge, deployment, and any access to the owner's original Windows M02 installation, database or backups.
  - Completing Batch 1 is not acceptance (ACC-M05-B1 is a separate owner decision).

- **ACC-M05-B1 (2026-11-22):** Batch 1 (T0–T2) FORMALLY ACCEPTED at tested code `b0247c5` (report `docs/engineering/M05_BATCH1_REPORT.md`); deviations D1–D5 approved; limitations B1-L1–B1-L11 acknowledged. Batch 2 (T3–T4) is NOT authorized until a separate AUTH-M05-B2.

- **AUTH-M05-B2 (2026-11-22):** Batch 2 (T0, T3, T4) AUTHORIZED, not accepted; B2-D1 and B2-D2 approved; safeguards B2-IC1–IC4 binding (decision log AUTH-M05-B2).

- **ACC-M05-B2 (2026-11-22):** Batch 2 FORMALLY ACCEPTED at tested code `856c230` (report `docs/engineering/M05_BATCH2_REPORT.md`); D-B2-1…3 approved; B2-L1–B2-L8 acknowledged. Batch 3 (T5–T7) NOT authorized until a separate AUTH-M05-B3.

- **AUTH-M05-B3 (2026-11-22):** Batch 3 (T0, T5, T6, T7) AUTHORIZED, not accepted; B3-D1…D4 approved; B3-IC1–IC5 binding (decision log AUTH-M05-B3).

- **ACC-M05-B3 (2026-11-22):** Batch 3 FORMALLY ACCEPTED by the owner at tested code `a8fa1f5` (report `docs/engineering/M05_IMPLEMENTATION_REPORT.md`); D-B3-1…8 approved; B3-L1–B3-L10 acknowledged. M05 milestone NOT accepted: owner Windows W1–W10 (`docs/engineering/M05_WINDOWS_RUNBOOK.md`, target 2026-12-16) and a separate ACC-M05 remain.

- **ACC-M05 (2026-11-23):** Whole M05 milestone formally accepted by the owner after owner-operated Windows W1–W10 (10/10 PASS, isolated fixture-v5 sandbox). Final tested code `a8fa1f5`, owner-tested checkpoint `d3764c9`, all relevant CI passed. Previous limitations remain acknowledged, projector check M01 AC8 remains pending. No PR, merge, deployment, M06+ or original M02 data operation authorized.

**Document history:**
- Revision 0 was proposed and then superseded by Revision 1, which the owner reviewed.
- Revision 2 (§9) is the final addendum. **Where §9 conflicts with §0–§8, §9 governs**: I1 → §9.3; I9 → §9.1; the §3.3 prelude → §9.2; the §7 expiry test → §9.4. The superseded passages are marked inline.
- §10 is the approved Batch 1 checklist.

---

## Change log (Rev 0 → Rev 1)

| # | Owner issue | Change |
|---|---|---|
| C1 | Actionability contradicted listing | Split into two separate rules. `isListable` decides only whether NEW applicants may apply. A new `isActionable` decides whether an EXISTING proposal can progress, and it never consults discoverability (§3.4). |
| C2 | Exclusivity after reopening | A persistent **order reservation** (`proposals.reserved`) is taken at the first agreement. It is kept while that agreement is revised, and released only when the reserving proposal becomes terminal. It is enforced by a partial unique index, CHECKs and an insert trigger (§3.2). |
| C3 | Profile constraints | Checked against PR-006/018/022 and journeys B/C. Profile activities, areas and availability are **binding only for Path B** and **informational for Path A**. The AT-07 scenario on `o-wang-1` is compatible, so no fixture change is needed (§3.5). |
| C4 | Expiry vs withdrawal | Rev 0 allowed "withdraw after expiry", which contradicted actionability. There is now one action-availability table covering expiry, eligibility loss, revocation and reopening. Expired = no actions; it is persisted as `lapsed(expired)` at the next write that touches the proposal or its order (§3.4). |
| C5 | Persistence invariants | Exact atomic statement sequences, deferred foreign keys for the current revision, and guard triggers. Direct-SQL and concurrency negative tests are listed (§3.3, §7). |
| C6 | OD-M5-15 | Concise comparison of required review vs CR-006 (§5). |
| — | Register | OD-M5-6 reworded (reservation). OD-M5-8 reworded (exit vs progress actions). New OD-M5-17 (Path A profile constraints are informational). New OD-M5-18 (lazy expiry). |

---

## 0. Verified baseline (unchanged from Rev 0)

- **GitHub:** PR #7 merged 2026-11-20. `origin/main` = `afd9299`, the merge commit; head `8d0b207`, base `0adb0dc`.
- **Tested code:** `6e2b922` is an ancestor of `afd9299`. `6e2b922 → 8d0b207` touches no `src/`, `tests/`, `scripts/` or package files.
- **Store and states:** fixture-v4 on `node:sqlite`. Every write is one `BEGIN IMMEDIATE` transaction with its audit in the same transaction. Order states are draft/published/held/rejected/closed.
- **M04 APIs:** the discovery and profile APIs are GET-only, and the M05 buttons are genuinely disabled.
- **Doc gaps for T0:** there is no `MERGE-M04` decision-log record, and there are stale "M04 not accepted" lines in `START_HERE.md` and `CLAUDE.md`.
- **Fixture weekdays:** 2026-12-17 is a Thursday; 12-19 and 12-20 are Saturday and Sunday; 12-21 and 12-22 are Monday and Tuesday.

**Seeded orders:**

| Order | Terms | Schedule |
|---|---|---|
| `o-wang-1` | mahjong, ¥80, public, Haidian, 120 min | fixed Sat 12-19 10:00 |
| `o-li-1` | chat, ¥60, home, Xicheng, 90 min | flexible 12-20→12-22, afternoon 14:00–18:00 |

**Seeded profiles:**

| Profile | Activities | Rate | Areas | Availability |
|---|---|---|---|---|
| 晨光同学 (小陈) | smartphone, chat, reading | ¥60/h | Haidian, Xicheng | weekday afternoons |
| 星河同学 (小周) | mahjong, park_walk, chat | ¥50/h | Chaoyang, Dongcheng | weekends |

**Skills actually present:**
- `superpowers:*` and `karpathy-guidelines`, plus the built-in `code-review` and `security-review`.
- There is **no** "Octopus" or "I Have ADHD" skill.

---

## 1. Functional architecture

**One `proposal` aggregate:**
- `origin` is `order` (Path A) or `profile` (Path B).
- It holds immutable terms revisions and immutable per-party acceptances.
- After creation, everything is shared: counter, accept, reject, withdraw, agree, projections and audit.
- Only the creation validators differ (PR-008: no duplicated logic).

**End of M05 = `agreed`:**
- Shown as 意向已达成 · 尚未确认预约 / "Terms agreed — not a confirmed booking".
- M06 steps (recipient's own consent, mock payment, confirmation) are shown disabled and labelled "M06".
- There is no appointment, consent, payment or address.

### 1.1 Persisted states and transitions

- **Persisted:** `open`, `agreed` (live); `rejected`, `withdrawn`, `lapsed` (terminal and immutable).
- **Reservation flag:** `reserved` ∈ {0,1}, Path A only.
- **Derived:** `awaiting` (the party with no acceptance on the current revision), `expired`, `blocked`, `actions_allowed[]`.

| # | From | Action (actor) | Guards (re-checked in the transaction) | Result |
|---|---|---|---|---|
| T1 | — | create-A (companion) | order `isListable` and not own-side; companion eligible and has a profile; terms valid for the order; no live proposal by this companion on this order | `open`, rev 1 by the companion with the companion's acceptance, `reserved = 0` |
| T2 | — | create-B (requester) | can act for the recipient; profile public; terms valid for the profile (§3.5); no live proposal for (profile, recipient) | `open`, rev 1 by the requester with the requester's acceptance |
| T3 | `open` | accept (the awaiting party) | `expectedRevision = current`; `isActionable` | both acceptances on current → `agreed`, `agreed_revision = current`. Path A: `reserved = 1` (kept if already 1), and other live proposals on the order → `lapsed(order_matched)` |
| T4 | `open` | counter (either party) | expected rev; `isActionable`; ≥ 1 material field changed; terms valid | rev n+1 by the actor with the actor's acceptance; `reserved` unchanged |
| T5 | `agreed` | counter (either party) | same as T4 | **reopen**: `open`, `agreed_revision = NULL`, rev n+1; **`reserved` stays 1** (order remains held for this negotiation); audit `agreement_invalidated` |
| T6 | `open` | reject (the awaiting party) | expected rev; not expired | `rejected`, `reserved = 0` (release) |
| T7 | `open`/`agreed` | withdraw (either party) | expected rev; not expired | `withdrawn`, `reserved = 0` (release) |
| T8 | `open`/`agreed` | order edited or closed (M03 op, same transaction) | — | `lapsed(order_changed / order_closed)`, `reserved = 0` |
| T9 | `open`/`agreed` | lazy expiry at the next write touching the proposal or its order (OD-M5-18) | current start ≤ now | `lapsed(expired)`, `reserved = 0` |

**Release conditions for a reservation** (exhaustive): the reserving proposal is withdrawn (T7), rejected after a reopening (T6), lapsed by an order edit or close (T8), or lapsed by expiry (T9). Nothing else releases it: not a counter, not eligibility loss, and not loss of discoverability.

---

## 2. Reuse

**Reused unchanged:**
- `capabilitiesOf`, `canActForRecipient`, `canReadRecipient`, `relationTo`, `canReadOrder`.
- `isDiscoverableTo`, `isListable`, `scheduleStillOpen`, `LISTING_REF_RE`.
- `isProfilePublic`, `canBrowseCompanions`, `profileView` (public alias only), `loadProfile`.
- The order catalogs and constants (`DURATIONS`, `WINDOW_BANDS`, grid, earliest and latest starts, `DAY_END`, price range, horizon, `shanghaiDate`).
- `store.transaction` (BEGIN IMMEDIATE), the append-only `audit_events`, the `VACUUM INTO` upgrade chain, `resetToFixture`.
- `sendError`/`STATUS`, `actingAccount`, the same-origin, body-limit and Host guards.
- `useLive`/`liveGate`, `ActionConfirm`, `i18n.ts`, the router `ID_RE`, the injected-clock e2e server, the leak and 404 test helpers.

**New:**
- `src/domain/negotiation.ts`: pure functions.
- `src/store/proposals.ts`: transactional operations.
- `V5_SCHEMA`, fixture-v5 and the v4→v5 upgrade.
- `src/server/routes/proposals.ts` and two create routes.
- UI screens, i18n keys and tests.

**Bounded edits to accepted code (approval needed):**
1. M03 `editOrder`/`closeOrder` call `lapseLiveProposals(orderId, reason)` in the same transaction (OD-M5-7).
2. M04 `isListable` adds "no live reservation" (OD-M5-6). Discovery for NEW applicants only.
3. The disabled M05 buttons become real entry points.
4. Listed baseline test edits: version constant, table lists, upgrade end state.

---

## 3. Data, invariants and permissions

### 3.1 Tables (fixture-v5)

- They are fixture tables, reset children first, with `NO ACTION` foreign keys.
- **No seeded proposals.**
- Existing rows are unchanged.

**`proposals`**
- Identity and parties:
  - `id` `ng-`+16 hex.
  - `origin` ∈ {order, profile}.
  - `order_id`/`order_revision`: set only when origin = order.
  - `profile_id`: set only when origin = profile.
  - `requester_account_id`, `recipient_id`, `companion_account_id`.
- Immutable per-proposal terms: `category`, `place_type`, `city_code`, `area_code`.
- Status fields:
  - `status`.
  - `close_reason` ∈ {order_matched, order_changed, order_closed, expired}, set only when lapsed.
  - `current_revision` ≥ 1.
  - `agreed_revision` (nullable).
  - `reserved` ∈ {0,1}.
- `created_at`, `updated_at`.
- Composite FK (`id`, `current_revision`) → `proposal_revisions`, `DEFERRABLE INITIALLY DEFERRED`. At commit, the current revision must exist.

**`proposal_revisions`** (immutable)
- PK (`proposal_id`, `revision_no`).
- `proposed_by` ∈ {requester, companion} and `proposed_by_account`.
- `start_local`, `duration_min` (in `DURATIONS`), `price_fen` (whole yuan, ¥20–¥500), `created_at`.

**`proposal_acceptances`** (immutable)
- PK (`proposal_id`, `revision_no`, `party`).
- `account_id`, `accepted_at`.

**Audit:** `audit_events` operations `proposal_created`, `_countered`, `_accepted`, `_agreed`, `agreement_invalidated`, `_rejected`, `_withdrawn`, `_lapsed`. The detail holds ids, enums and revision numbers only.

### 3.2 Database invariants (defence in depth beneath the domain rules)

| Id | Invariant | Mechanism |
|---|---|---|
| I1 | **SUPERSEDED by §9.3 (NULL-safe form).** `agreed` ⇔ `agreed_revision = current_revision` | CHECK |
| I2 | Agreement only with both party acceptances on that revision | BEFORE UPDATE trigger when `NEW.status='agreed'`: count of acceptances for (id, NEW.current_revision) must be 2 |
| I3 | Reservation only on a live order proposal | CHECK `reserved = 0 OR (origin='order' AND status IN ('open','agreed'))` |
| I4 | An agreed order proposal holds the reservation | CHECK `NOT (origin='order' AND status='agreed') OR reserved = 1` |
| I5 | **At most one reservation per order** (covers reopening) | partial UNIQUE index `(order_id) WHERE reserved = 1` |
| I6 | No new proposal on a reserved order | BEFORE INSERT trigger on proposals: abort if a reserved row exists for `NEW.order_id`. A new row must also be `open`, rev 1, `reserved = 0` |
| I7 | No duplicate live proposal | partial UNIQUE (order_id, companion_account_id) and (profile_id, recipient_id) WHERE status IN (open, agreed) |
| I8 | Terminal rows are frozen; identity fields never change; revision only advances by +1 | BEFORE UPDATE triggers |
| I9 | **SUPERSEDED by §9.1 (I9a–c).** Revisions and acceptances are immutable | no-UPDATE/no-DELETE triggers |
| I10 | A revision row exists only for the current revision of a live proposal | BEFORE INSERT on revisions: `NEW.revision_no = current_revision` and status = 'open' |
| I11 | An acceptance is only valid on the current revision of an open proposal, by the correct account for that party | BEFORE INSERT on acceptances: revision = current; status = 'open'; `account_id` = the requester or companion account matching `party` |
| I12 | The current revision always exists | deferred composite FK (checked at COMMIT) |

Consequences of I3–I5 (the reservation design):
- Only the reserving proposal can ever be `agreed` on that order (I4 + I5).
- After a reopening, no competitor can agree, because competitors were lapsed at the first agreement and new ones are blocked by I6.
- A terminal update is refused by I3 unless the same statement sets `reserved = 0`, so release cannot be forgotten.

### 3.3 Atomic sequences

Each sequence is one `BEGIN IMMEDIATE … COMMIT`; any failure rolls back everything.

**Common prelude for every write — SUPERSEDED by §9.2 (authorize before any write; scoped sweep commits only with the authorized write):**
1. Resolve the actor from the session.
2. Load the proposal, its order or profile, the parties' account states and the auths.
3. **Lazy expiry (T9):** lapse every live proposal of that proposal's order (or of that proposal, on Path B) whose current start ≤ now.
4. If the target was just lapsed by step 3, return 409 `proposal_unavailable`.
5. Authorize the action (§3.4).
6. Check `expectedRevision = current_revision`; otherwise 409 `stale_revision`.

| Operation | Statements, in order |
|---|---|
| **Create** (A/B) | prelude (expiry sweep of the order's live proposals) → `INSERT proposals(status='open', current_revision=1, reserved=0)` (I6/I7 guard) → `INSERT revision 1` → `INSERT acceptance(1, proposer)` → audit → COMMIT (I12 satisfied) |
| **Counter, open** | prelude → `UPDATE proposals SET current_revision=n+1, updated_at` → `INSERT revision n+1` (I10) → `INSERT acceptance(n+1, actor)` → audit |
| **Invalidate earlier acceptances** | Nothing is deleted. An acceptance counts **only** when its `revision_no = current_revision`, so advancing `current_revision` atomically invalidates every earlier acceptance, and I11 blocks late acceptances of old revisions |
| **Accept → agreed** | prelude → `INSERT acceptance(current, actor)` (I11; a repeat by the same party is a PK hit, answered as idempotent 200 with nothing written) → if both are present: `UPDATE proposals SET status='agreed', agreed_revision=current, reserved=1` (I2, I4, I5) → Path A: `UPDATE proposals SET status='lapsed', close_reason='order_matched' WHERE order_id=? AND id<>? AND status='open'` → audit `_accepted` + `_agreed` |
| **Reopen** (counter on agreed) | prelude → `UPDATE proposals SET status='open', agreed_revision=NULL, current_revision=n+1` (reserved stays 1) → `INSERT revision n+1` → `INSERT acceptance(n+1, actor)` → audit `agreement_invalidated` + `_countered` |
| **Reject / withdraw** | prelude → `UPDATE proposals SET status='rejected'/'withdrawn', reserved=0` → audit |
| **Order edit / close hook** | inside the M03 transaction: `UPDATE proposals SET status='lapsed', close_reason=…, reserved=0 WHERE order_id=? AND status IN ('open','agreed')` → audit per proposal |
| **Reset** | deletes acceptances → revisions → proposals inside the existing atomic reset |

### 3.4 Separate rules: listing vs actionability (C1, C4)

- **`isListable(order)`**: may NEW companions see the order and apply? It is the M04 rules plus **no reservation held by a non-expired live proposal**. It is used only by discovery, C03, create-A and the OD-M4-15 indicator.
- **`isActionable(proposal, action)`**: may an EXISTING proposal progress? It **never consults `isListable` or discoverability**. A reserved, undiscoverable order is therefore still fully negotiable by its two parties.

**Action availability** (✓ allowed; ✗ refused with the code shown):

| Condition | Read | Counter | Accept | Reject | Withdraw |
|---|---|---|---|---|---|
| Normal, open | party ✓ | ✓ | awaiting party ✓ | awaiting party ✓ | ✓ |
| Normal, agreed | ✓ | ✓ (reopens, T5) | — (`invalid_transition`) | — (use withdraw) | ✓ |
| Reopened (open, reserved = 1) | ✓ | ✓ | awaiting party ✓ | awaiting party ✓ (releases) | ✓ (releases) |
| **Expired** (current start ≤ now) | ✓, shown 已过期 | ✗ | ✗ | ✗ | ✗ (409 `proposal_unavailable`; materialized as `lapsed(expired)` at the next write) |
| **Acting party lost eligibility** (companion restricted or orientation pending; requester restricted or unverified) | ✓ read-only | ✗ 403 | ✗ 403 | ✓ exit | ✓ exit |
| **Counterparty lost eligibility or authority**, or Path B profile paused | ✓, shown 暂不可推进 | ✗ 409 `proposal_unavailable` | ✗ 409 | ✓ exit | ✓ exit |
| **Requester authority revoked** (manager auth revoked) | revoked manager: 404 (M03 read rule); companion: ✓ | ✗ | ✗ | companion ✓ | companion ✓ |
| Order edited or closed | ✓, shown 已失效 (persisted lapsed) | ✗ | ✗ | ✗ | ✗ |
| Terminal | ✓ | ✗ | ✗ | ✗ | ✗ |
| Non-party, moderator, operator, guest | 404 / 401 | 404 | 404 | 404 | 404 |

**Principles:**
- Exit actions (reject, withdraw) only reduce commitment, so they remain available to any party who can still read the proposal, while it is live and not expired.
- Progress actions (counter, accept) need both sides to be currently eligible and authorized, and the start to be in the future.
- Eligibility-based blocking is derived and reversible. Persisted terminal states arise only from party exits, order changes and expiry.

**No unsafe states remain:**
- An `agreed` proposal whose requester lost authority cannot progress here. M06 must re-check everything before consent or payment, as it must anyway.
- The order behind it is not listable either: the requester-authority rule already applies, and so does the reservation.
- An expired reservation stops counting for listing at once (derived) and is persisted away at the next write.

### 3.5 Profile constraints (C3; source check)

**What the sources say:**
- **PR-018:** "companion sets profile rate **for direct requests**".
- **PR-022:** approved companions "browse detailed orders/map **and apply**", with no profile-match condition.
- **PR-006:** the gate is eligibility ("only demo-approved student companions can accept").
- **Journey C** (`03_PERSONAS_JOURNEYS.md:57–58`): the requester browses profiles "showing activity/rate/availability" and submits a direct request "at profile rate".
- **`04_WORKFLOWS_STATES.md` §4.1:** a profile holds "provider activities, basic rate/availability".
- **M04 approved behaviour:** discovery shows every listable order to every eligible companion, with no profile filtering.
- **No PR** makes profile fields restrict order applications.

**Rec. (OD-M5-17):**

| Profile field | Path A (apply to order) | Path B (direct request) |
|---|---|---|
| Activities | informational | **binding**: category ∈ activities (`errand` is already excluded) |
| Service areas | informational | **binding**: area ∈ service_areas |
| Availability | informational | **binding** (OD-M5-12): start and end inside a band of a listed weekday/weekend slot |
| Rate | informational (the order shows the requester's posted price) | default price = rate × hours (OD-M5-11) |
| Eligibility | **binding** (capability) | **binding** (profile public = listed + eligible) |
| Profile existence | **required** (the source of the public alias shown in E03) | required (it is the entry point) |

**Effect on tests:**
- 小周 (星河同学: Chaoyang/Dongcheng) applying to the Haidian mahjong order `o-wang-1` is **valid under this policy**. The scenario stays as it is, and `o-wang-1` matches the AT-07 "¥80" literally.
- If you instead choose "binding for Path A", no seeded companion fits `o-wang-1`. The AT-07 test would then move to 小周 + `o-li-3` (park_walk, Dongcheng, Sat 12-19 morning, ¥50 → counter ¥60). No fixture would be changed in either case.

### 3.6 Projections and privacy (unchanged in substance)

- **Companion view:**
  - Includes: `proposal_id`, origin, listing `ref` (A), category, place, city, area, revisions[] {no, by, start, duration, price, at}, acceptance per revision, posted price with its `price_kind`, derived state, `actions_allowed`.
  - Never: order id, description, requester or recipient id, name or relation, `approx_area`.
- **Requester view:** the same terms, plus their own `order_id` or `recipient{id, display_name}`, and the companion as `{profile_id, public_alias, eligibility}`. Never the companion's persona id or name.
- **No free text** anywhere (OD-M5-10).
- Errors are `{error, field?}` with field names from an allowlist only.
- Non-party lookups return a byte-identical 404.

---

## 4. API and screens

| Method / path | Actor |
|---|---|
| `POST /api/discover/orders/:ref/proposals` `{startLocal, durationMin, priceFen}` | eligible companion. Same 404 as C03 when not listable |
| `POST /api/companions/:profileId/proposals` `{recipientId, category, placeType, areaCode, startLocal, durationMin, priceFen}` | eligible requester |
| `GET /api/proposals`, `GET /api/proposals/:id` | parties (projection depends on side) |
| `POST /api/proposals/:id/{counter,accept,reject,withdraw}` `{expectedRevision, …}` | parties, per §3.4 |
| `GET /api/orders/:id/proposals` | order owner (`canReadOrder`): the E03 list |

**Error codes:**
- 400 `invalid_field` / `schedule_out_of_range`.
- 401 `no_persona`.
- 403 `companion_not_eligible` / `requester_not_eligible`.
- 404 `not_found`.
- 409 `stale_revision` / `invalid_transition` / `duplicate_proposal` / `proposal_unavailable`.

**Terms validation (shared pure code):**
- Start on the 30-minute grid, 08:00–19:30; start + duration ≤ 20:00; start > now; within 60 days.
- Path A fixed order: start = `fixed_start`. Price and duration remain negotiable.
- Path A flexible order: date within the window and start + duration inside the band.
- Path B: as §3.5.
- Price: ¥20–¥500, whole yuan, labelled 示例金额.

**Screens:**

| Screen | Content |
|---|---|
| C03 → **C04** apply sheet | Time picker constrained to the order slot or window; price shows the posted price; confirm text "提交即表示您接受此版本条款" |
| C05 → direct-request form | Own actable recipients; options limited to the profile's activities, areas and availability |
| **E03** | Applicants by public alias in the requester's order detail |
| **Negotiation / agreed-terms summary** `#/proposal/<id>` | Current terms; revision timeline with superseded acceptances; buttons from `actions_allowed`; a reserved-but-reopened state shown as "条款修改中 · 需求已为本协商保留"; in the agreed state, a banner plus disabled M06 steps |
| 我的协商 list | Under the 我 tab |

**Layout:** zh/en, 375 and 1280 px, `useLive`, ≥ 44 px touch targets.

---

## 5. Decision register (Rev 1 text; APPROVED as consolidated in §9.7)

★ = essential owner decision; the others proceed on the recommendation unless you object.

| OD | Decision | Recommendation (alternatives) | Impact |
|---|---|---|---|
| ★1 | End state | `agreed` proposal only; no appointment row (alt: a pending appointment) | M06 builds from `agreed_revision` |
| ★2 | Model | One aggregate with `origin` (alt: two tables) | PR-008 convergence by construction |
| ★3 | Negotiable fields | Start, duration and price. Category, place and area are fixed per proposal. Fixed orders keep their slot (alt: all fields negotiable, which bypasses screening) | Smaller validator; no rescreening |
| ★4 | Acceptance | Submitting a revision, with explicit confirmation, records the proposer's acceptance (alt: both must press accept) | Two recorded acceptances on the identical revision |
| ★5 | Change after agreement | A counter reopens the proposal and invalidates the agreement; the reservation is kept (alt: frozen agreement, withdraw required) | Demonstrates P-07/AT-14 directly |
| ★6 | **Order exclusivity (rev.)** | A **reservation** is taken at the first agreement and kept through reopening. Released only by withdraw, reject, order change or expiry. Other live proposals lapse at the first agreement. `isListable` adds "not reserved" for NEW applicants only (alt: one agreement at a time, no reservation, re-list on reopening) | I3–I6; bounded M04 change |
| ★7 | Order edit or close | Bounded M03 hook lapses live proposals and releases the reservation (alt: purely derived) | About 2 call sites plus tests |
| 8 | **Eligibility or authority loss (rev.)** | Derived and reversible block. Exit actions remain available to parties who can read; progress actions are refused (alt: persist `lapsed`) | §3.4 table |
| ★9 | Identity disclosure | Companion sees no requester/recipient identity, description or order id; requester sees only the alias; an applicant needs a profile | Keeps M04 privacy |
| 10 | Free text | None | Keeps messaging in M08 |
| 11 | Path B price | Rate × hours prefilled, editable by the requester as their offer | PR-018 price kind shown |
| 12 | Path B schedule | Must fit profile availability × bands | Pure check |
| ★13 | Fixtures and dates | v5 = v4 plus empty tables; no date changes; Windows checks by about 12-18; documented limitation (alt: new future-dated orders, as a separate decision) | No silent fixture change |
| 14 | Lead time | start > now only; no invented notice period | PR-016 stays open |
| ★15 | Human review | See the comparison below | Process |
| 16 | Moderator and operator access | None | Same as D5 |
| ★17 | **Profile constraints (new)** | Binding for Path B, informational for Path A (§3.5) (alt: binding for both, or informational for both) | AT-07 on `o-wang-1` unchanged |
| 18 | **Expiry materialization (new)** | Derived on read; persisted as `lapsed(expired)` by the prelude of any write touching the proposal or its order (alt: a scheduled sweep, which needs a timer) | No background jobs; I5 cannot be held by a stale proposal |

**Implementation details I will decide later:** id prefix, revision cap (20), code names, sort order, final copy text (reviewed in the batch).

### OD-M5-15: review policy comparison

| | (a) Independent human review required (D4 default) | (b) M05-only CR-006: human review recommended, not required |
|---|---|---|
| Assurance | Higher: catches design flaws in triggers and races that the automated tests share with their author | Relies on tests and AI review that were written or run by the same agent |
| Schedule risk | Needs an available qualified reviewer before the 12-17 presentation; none was used in M02–M04 | None |
| Retained controls | All | **All** automated, negative, privacy, concurrency, direct-SQL and migration tests; Linux and Windows CI; AI-assisted `/code-review` and `/security-review` with limitations disclosed; owner Windows W1–W10; explicit final owner acceptance |
| Precedent | — | CR-003/004/005 were milestone-specific; CR-006 would be too, with no extension to M06+ |

**Rec.:** (b) CR-006, scoped to M05 only.
- Add one extra mandatory control: a **separate AI-assisted adversarial review of `V5_SCHEMA` triggers/indexes and `store/proposals.ts`**, run against a written checklist of I1–I12.
- If any human reviewer is available, a 30-minute targeted read of §3.2–§3.4 is strongly recommended.
- Choose (a) instead if you want independent assurance on the first concurrent multi-party write path.

---

## 6. Implementation batches (each needs separate authorization; one commit per task)

| Batch | Tasks | Gate | Rollback |
|---|---|---|---|
| **B1** | T0: docs (authorization, `MERGE-M04` log entry, approved ODs). T1: `negotiation.ts` pure domain (validators, transitions, `isActionable`, projections) with TDD unit tests. T2: `V5_SCHEMA` with I1–I12, verified v4→v5 backup/upgrade and v1→v5 chain, reset, `store/proposals.ts` sequences of §3.3, M03 hook, direct-SQL and concurrency tests | unit and store tests; `foreign_key_check` empty; full regression | restore the v4 backup and check out `afd9299` (M04 code refuses v5) |
| **B2** | T3: create, proposal and E03 routes, with the §3.4 matrix over HTTP and leak scans. T4: M04 `isListable` reservation rule, with lapse/hide/re-list integration tests | HTTP matrix green; M04 tests pass apart from listed edits | commit |
| **B3** | T5: UI. T6: Playwright zh/en × 375/1280, screenshots, `@smoke`. T7: report, security notes, AI reviews (plus the CR-006 adversarial review if chosen), CI evidence, W1–W10 checklist | CI 3/3 green | — |

**Entry conditions:**
- B1 needs the ★ decisions approved.
- B2 needs ACC-M05-B1.
- B3 needs ACC-M05-B2.

**Never:** a PR, merge, deployment, new dependencies, or the original Windows database.

**Target dates:** B1 about 11-24, B2 about 11-28, B3 about 12-04.

---

## 7. Tests (additions in Rev 1 marked †)

**Unit:**
- Validator truth tables: fixed; flexible band edges; Path B activity, area and availability (Sat 12-19 is a weekend, Mon 12-21 is a weekday) †.
- Path A ignores the companion's profile areas and activities †.
- Exhaustive state × action × actor × condition table against §3.4 †.
- `isListable` vs `isActionable` independence †.
- Projection key sets.

**Integration scenarios:**
- **AT-07 / AT-14:**
  1. 小周 applies to `o-wang-1` at ¥80 (rev 1).
  2. 小周 counters to ¥100 (rev 2).
  3. 王阿姨 accepts with `expectedRevision 1` → 409.
  4. She accepts rev 2 → `agreed`, `agreed_revision 2`, both acceptances on rev 2, reserved.
- **Convergence:** 王阿姨 → 星河同学 on Path B (mahjong, Chaoyang, public, Sat 12-19 14:00, 120 min, ¥100); 小周 accepts. Both agreed objects have an identical key set and identical M06-facing fields.
- **P-07:**
  1. 晨光 applies to `o-li-1` with Mon 12-21 14:30, 90 min.
  2. 李女士 accepts.
  3. 晨光 counters to 15:00 → `open`, `agreement_invalidated`, reserved still 1.
  4. Accepting the old revision → 409.
  5. 李女士 accepts rev 2 → agreed.
- **Reopening exclusivity** †:
  1. While the `o-li-1` agreement is reopened, 小周 tries create-A on `o-li-1` → 404 (not listable).
  2. A raw-SQL insert → aborted by I6.
  3. 李女士 withdraws → released, the order re-lists, and 小周 can apply.
- **Lapse:** at the first agreement a competing proposal → `lapsed(order_matched)`; editing or closing the order lapses live proposals and releases the reservation.
- **Path B binding** †: an area, activity or slot outside the profile → 400.
- **Expiry** † (**SUPERSEDED by §9.4**): with the test clock moved past the start, every action → 409; the read shows expired; the next create on the order lapses it, releases the reservation and the create succeeds.
- **Eligibility / revocation** †:
  - Restrict 小周: he can still withdraw, but gets 403 on counter.
  - 王阿姨 accepting while 小周 is restricted → 409 `proposal_unavailable`; she can reject or withdraw.
  - After 小周 is restored, accept works.
  - Revoke 李女士 → her reads return 404; 晨光 can withdraw but not accept.
- **Privacy-negative:**
  - Scan companion responses for p-/r-/o- ids, names, descriptions (including an injected "我母亲姓张"), `approx_area` and evidence refs.
  - The requester view contains only the alias.
  - Non-parties, moderator and operator → byte-identical 404.
  - Forged `party`/`status`/`reserved`/`agreed`/account ids → refused or ignored.

**Concurrency** (in-process `Promise.all`, plus a second `DatabaseSync` connection):
- accept vs counter on the same revision → exactly one succeeds;
- two companions' proposals on one order accepted simultaneously → exactly one agreed and one lapsed;
- reopen-counter racing a competitor's create → the competitor fails;
- 10 parallel creates → one row;
- repeated accept → one acceptance row and one audit event;
- withdraw racing accept → a coherent final state with I3/I4 holding.

**Direct-SQL negative tests** † (each must abort or violate):
- `UPDATE`/`DELETE` on revisions or acceptances (I9);
- an acceptance on an old revision, for the wrong account, or on a non-open proposal (I11);
- `status='agreed'` with one acceptance (I2), or with `agreed_revision ≠ current` (I1);
- a second `reserved=1` on the same order (I5);
- `reserved=1` on a terminal or profile proposal (I3);
- an agreed order proposal with `reserved=0` (I4);
- inserting a proposal on a reserved order (I6);
- a duplicate live application (I7);
- updating a terminal row, changing parties or `order_id`, or skipping a revision number (I8);
- committing `current_revision` with no revision row (I12, deferred FK).

**Migration and rollback:**
- v4→v5 with a verified backup and row preservation;
- the v1→v5 chain;
- `foreign_key_check` returns no rows;
- reset clears proposals;
- `afd9299` refuses a v5 database;
- restoring the v4 backup works.

**Browser (zh/en × 375/1280):** both paths; stale reload; the reopened-reservation banner; the agreed banner with disabled M06 steps; denied states.

**Regression:** all 847 + 158 tests pass apart from the listed bounded edits; the no-network test stays.

### Owner Windows checks (isolated sandbox copy only; by about 2026-12-18)

| W | Steps | Expected |
|---|---|---|
| W1 | Upgrade a sandbox copy to v5 | Backup created; existing counts unchanged; 0 proposals |
| W2 | 小周: `o-wang-1` apply ¥80 → counter ¥100; 王阿姨 accepts in E03 | Both show rev 2, ¥100, 12-19 10:00, 120 min, "意向已达成 · 尚未确认预约"; M06 steps disabled; `o-wang-1` gone from 小陈's discovery |
| W3 | 王阿姨 → 星河同学: Sat 12-19 14:00, 120 min, ¥100; 小周 accepts | Same summary layout and fields; choosing Haidian or Mon morning is not offered or is refused |
| W4 | 晨光 `o-li-1` Mon 12-21 14:30 → 李女士 accepts → 晨光 changes to 15:00 | "条款修改中 · 需求已为本协商保留"; old acceptance shown superseded; `o-li-1` still not in 小周's discovery |
| W5 | 李女士 withdraws | `o-li-1` reappears for companions |
| W6 | 12-23, 13:30, or an end after 18:00 on `o-li-1` | Bilingual refusal; nothing created |
| W7 | Two windows: counter vs accept of the old version; double-click Apply | "条款已更新，请查看最新版本"; exactly one proposal |
| W8 | Ops: restrict 小周; revoke 李女士; close an order with proposals | Restricted party can only withdraw; revoked manager gets "无权限/不存在"; closed order's proposals shown 已失效 |
| W9 | Inspect as companion; as 小林, 赵老师, operator | No elder or requester names, descriptions or order ids; non-parties denied |
| W10 | Reset; both languages; 375 and 1280 px | Baseline with 0 proposals; banner present; correct copy |

---

## 8. Recommendation for final approval

**Approve these ★ decisions as recommended:** OD-M5-1, 2, 3, 4, 5, **6 (reservation)**, 7, 9, 13, **17 (Path A profile informational)** and **15 (CR-006, M05-only, with the extra adversarial schema review)**.

**These follow their recommendations unless you object:** OD-M5-8, 10, 11, 12, 14, 16, 18.

**Approval of the design authorizes nothing.** Batch 1 (T0–T2) needs your separate explicit authorization. No original Windows installation, database or backup is touched at any point.

---

## 9. Revision 2: final design addendum

This addendum addresses only the three corrections you raised and the clarification about expiry. Everything else in Revision 1 stands.

**Change log (Rev 1 → Rev 2):**

| # | Issue | Fix |
|---|---|---|
| R2-1 | I9 "no DELETE" conflicted with fixture reset | Deletes are allowed **only while a transaction-scoped reset lock row exists**. UPDATE protection is never relaxed (§9.1) |
| R2-2 | Lazy expiry wrote before authorization | New prelude: authenticate → load (read-only) → authorize → validate. Only then does a **scoped** expiry sweep run, and it commits only together with the authorized write (§9.2) |
| R2-3 | I1 was not explicitly NULL-safe | Explicit NULL-safe CHECKs on new `STRICT` tables, with a truth table. Terminal rows must clear `agreed_revision` (§9.3) |
| R2-4 | Re-application after expiry | Re-application needs the order to be independently listable. An expired fixed order never re-lists (§9.4) |

### 9.1 Immutability vs fixture reset (replaces I9)

**Verified existing mechanism** (`src/store/reset.ts`):
- one `BEGIN IMMEDIATE` transaction;
- refuses to run unless `meta.environment = 'isolated-demo'`;
- deletes children first, re-inserts, runs `foreign_key_check` and a checksum check;
- on any error: `ROLLBACK` and rethrow;
- `audit_events` is never deleted.

**Design:**
- **New table `maintenance_lock`:**
  - `id INTEGER PRIMARY KEY CHECK (id = 1)`;
  - `purpose TEXT NOT NULL CHECK (purpose = 'fixture_reset')`.
  - It is not a fixture table, it is never in the checksum, and it is normally empty.
- **I9a:** BEFORE DELETE triggers on `proposal_revisions`, `proposal_acceptances` and `proposals` abort `WHEN NOT EXISTS (SELECT 1 FROM maintenance_lock WHERE purpose = 'fixture_reset')`.
- **I9b:** the BEFORE UPDATE triggers on revisions and acceptances abort **unconditionally**, even during a reset. The I8 update guards on `proposals` are likewise unconditional. A reset never needs an UPDATE.
- **I9c:** a BEFORE INSERT trigger on `maintenance_lock` aborts unless `meta.environment = 'isolated-demo'`.
- **Only `resetToFixture` touches the lock.** A repository-hygiene unit test greps that no other source file references `maintenance_lock`.

**Reset sequence** (the existing transaction, extended):
1. `BEGIN IMMEDIATE`.
2. Check the environment.
3. `INSERT INTO maintenance_lock VALUES (1, 'fixture_reset')`.
4. `deleteFixtureRows` (acceptances → revisions → proposals → the existing M04/M03/M02 tables).
5. `insertFixture` (v5 adds no proposal rows).
6. `DELETE FROM maintenance_lock`.
7. Assert the lock is empty, `foreign_key_check` returns no rows, and the checksum matches.
8. Bump the epoch and append the `demo_reset` audit event.
9. `COMMIT`. The deferred I12 FK is checked here; it is trivially satisfied because no proposals remain.

**Rollback behaviour:**
- Any error in steps 3–9 causes `ROLLBACK`.
- The lock row was inserted inside the same transaction, so it disappears with the rollback, and all deleted rows are restored.
- The lock can therefore never persist through a committed state.

**Fail-closed on open:**
- `openStore` refuses a database whose `maintenance_lock` is non-empty (`'unexpected maintenance lock'`).
- This guards against a tampered file and is never auto-cleared.

**Upgrade v4→v5:** creates the tables and the empty lock table. It needs no delete.

### 9.2 Authorization before mutation (replaces the §3.3 prelude)

**Proposal routes** (`/api/proposals/:id/*`). Steps P1–P4 are pure reads; **nothing is written before P5**.

| Step | Check | On failure |
|---|---|---|
| P1 | Acting account from the server session | 401 `no_persona` |
| P2 | Load the proposal read-only; well-formed `ng-` id; actor is the requester party (and `canReadRecipient` still holds) or the companion party | **404 `not_found`**, byte-identical to a nonexistent id. Evaluated **before** any capability check, so a non-party's eligibility is never revealed. Moderator and operator are treated as non-parties |
| P3 | Action class: exit actions (reject, withdraw) need only P2. Progress actions (counter, accept) need the actor's own capability (403) and then full `isActionable`, both sides (409 `proposal_unavailable`) | 403 / 409 |
| P4 | Strict body: an allowlisted key set, `expectedRevision = current_revision`, field validation | 400 / 409 `stale_revision` |
| P5 | Target expired (current start ≤ now, derived) | 409 `proposal_unavailable` **with no write** (no lapse, no audit) |
| P6 | Scoped sweep and the write (below) | — |

**Create routes:** M04 order is kept (401 → 403 capability → 400 body).
- **create-A:** resolve the ref read-only; derived `isListable` (which ignores reservations held by expired proposals) and `isDiscoverableTo` must pass, else the same 404 as C03; validate terms against the order. Only then the sweep and insert.
- **create-B:** the recipient must be one the actor may act for (404 otherwise); the profile must be public (404); terms are validated against the profile. Only then the sweep and insert.

**Scoped expiry sweep** (OD-M5-18 refined): inside the same `BEGIN IMMEDIATE`, after P1–P5, it lapses only the expired live rows that the coming write's invariants depend on.

| Write | Rows swept as `lapsed(expired)` |
|---|---|
| create-A | expired live proposals on that order (frees I5, I6, I7) |
| create-B | the expired live proposal for that (profile, recipient) (frees I7) |
| accept → agreed (Path A) | expired competitors on the order are lapsed as `expired`; live ones as `order_matched` |
| counter / reject / withdraw | none (the target is already known not to be expired) |
| M03 edit/close hook | all live proposals on the order: `expired` if expired, else `order_changed` / `order_closed` |

**Sweep rules:**
- Sweep audit events use actor `system`, operation `proposal_lapsed`, and ids/enums only.
- **Atomicity:** if the authorized write later fails for any reason (trigger, validation, race), the whole transaction rolls back, including the sweep. A refused or forged request therefore never causes a mutation or an audit event.
- An expired row that no successful write touches stays persisted as live, but is **derived** as expired everywhere: reads, `isListable`, `actions_allowed`. Reset clears it.

**Never mutating:** GETs and every refused POST (401/403/404/400/409) leave the database unchanged. This is tested per **BC-2**: an independent-connection snapshot checksum over all tables plus audit `count(*)`/`max(seq)` (not `PRAGMA data_version`).

### 9.3 NULL-safe invariants (replaces I1; tightens I3/I4)

The new tables are `STRICT` (SQLite 3.54.1 bundled with Node, verified in this session). That gives exact INTEGER and TEXT storage types with no affinity coercion.

```sql
status            TEXT    NOT NULL CHECK (status IN ('open','agreed','rejected','withdrawn','lapsed')),
current_revision  INTEGER NOT NULL CHECK (current_revision >= 1),
agreed_revision   INTEGER,           -- NULL unless agreed
reserved          INTEGER NOT NULL CHECK (reserved IN (0,1)),
close_reason      TEXT,
-- I1 (NULL-safe):
CHECK ( (status =  'agreed' AND agreed_revision IS NOT NULL AND agreed_revision IS current_revision)
     OR (status <> 'agreed' AND agreed_revision IS NULL) ),
-- I3/I4 restated NULL-safe (origin NOT NULL, reserved NOT NULL):
CHECK ( reserved = 0 OR (origin = 'order' AND status IN ('open','agreed')) ),
CHECK ( NOT (origin = 'order' AND status = 'agreed') OR reserved = 1 ),
-- close_reason only on lapsed:
CHECK ( (status = 'lapsed' AND close_reason IS NOT NULL) OR (status <> 'lapsed' AND close_reason IS NULL) ),
-- origin columns:
CHECK ( (origin = 'order'   AND order_id IS NOT NULL AND order_revision IS NOT NULL AND profile_id IS NULL)
     OR (origin = 'profile' AND order_id IS NULL     AND order_revision IS NULL     AND profile_id IS NOT NULL) )
```

**Truth table for I1** (with `current_revision = 3`):

| status | agreed_revision | Result |
|---|---|---|
| agreed | 3 | **valid** |
| agreed | NULL | rejected |
| agreed | 2 (stale) or 4 | rejected |
| open / rejected / withdrawn / lapsed | NULL | **valid** |
| open / rejected / withdrawn / lapsed | 3 or 2 (any value) | rejected |
| any | — with `current_revision` NULL, 0, -1, `'3'` (text) or 3.5 | rejected (NOT NULL / CHECK / STRICT) |

**Sequence consequences** (refining §3.3):
- **Reopen** sets `status='open', agreed_revision=NULL, current_revision=n+1` in **one** UPDATE, which is valid under I1.
- **Withdraw, reject and lapse** from `agreed` set `agreed_revision=NULL` and `reserved=0` in the same UPDATE.
- The previously agreed revision is still provable from the immutable acceptances (both parties on revision n) and from the `proposal_agreed` audit event.

### 9.4 Expiry re-application clarification (replaces the §7 expiry test)

A new application after an expired reservation is released succeeds **only if the order is independently listable**: published, requester still authorized, `scheduleStillOpen`, not own-side, and a future valid slot exists.

- **Positive case (flexible):**
  1. Test clock at 12-20 13:00. 晨光 proposes `o-li-1` for 12-20 14:30; 李女士 accepts (reserved).
  2. Clock moves to 12-20 16:00. The proposal is now expired; the order window runs to 12-22 and it is still listable.
  3. 小周 runs create-A for Mon 12-21 15:00. The same transaction lapses the old proposal as `expired`, releases the reservation, and inserts the new proposal.
- **Negative case (fixed):**
  1. 小周 and 王阿姨 agree on `o-wang-1` (fixed Sat 12-19 10:00).
  2. Clock moves to 12-19 10:30.
  3. The order is no longer listable (`scheduleStillOpen` is false), so it is absent from discovery and create-A returns 404 **before any write**: no lapse, no audit.
  4. A start of 12-19 10:00 is in the past, so any terms are refused; the order never re-lists.
  5. The stale reservation stays persisted but is ignored by derived listing, and reset clears it.

### 9.5 Additional negative tests (added to §7)

**Reset vs immutability:**
- `DELETE` on revisions, acceptances or proposals with no lock → abort.
- `UPDATE` on revisions or acceptances while a lock row exists (inside a test transaction) → abort.
- `INSERT` into `maintenance_lock` when `environment ≠ isolated-demo` → abort.
- Reset succeeds and the lock is empty afterwards.
- Fault injection with `afterRestore` throwing → `ROLLBACK`: the proposal rows are back and the lock is empty.
- A crafted database file with a lock row → `openStore` refuses.
- The hygiene grep finds `maintenance_lock` only in `reset.ts`, `schema.ts` and tests.

**Authorization before mutation:**
- Each of these leaves the BC-2 snapshot (all-table checksum from a separate connection) and the audit count/max seq **unchanged**:
  - a non-party (小林, 赵老师, other companion, operator) POSTing accept, counter, reject or withdraw on an **expired** proposal on a reserved order: 404;
  - the same calls by a party who fails P3 or P4;
  - a forged body (`status`, `reserved`, `party`, `actorId`, extra keys);
  - an action on an expired target: 409.
- The 404 for a non-party on a real proposal is byte-identical to the 404 for a random `ng-` id, and to the 404 for a malformed id.
- A create-A that fails validation after the listing check (for example a bad slot) rolls back, so the expired competitor is **not** lapsed.
- A successful create-A lapses exactly the expired rows on that order, with actor `system` in the audit.

**NULL-safe I1 and related (direct SQL):**
- every rejected row in the §9.3 truth table;
- `close_reason` set on a non-lapsed row, or NULL on a lapsed row;
- an origin/column mismatch (order with `profile_id`, profile with `order_id`, NULL `order_revision`);
- `reserved` = NULL or 2;
- text stored in an INTEGER column (STRICT).

### 9.6 Consequences for existing decisions

| OD | Effect |
|---|---|
| OD-M5-18 | **Refined:** derived on read; persisted only by a scoped sweep inside a successful authorized write, and atomic with it. No other change |
| OD-M5-13 | Unchanged. The lock table is part of the same fixture-v5 schema step, carries no data and is excluded from checksums. No accepted fixture rows change |
| OD-M5-6 | Unchanged. The release sequences now also clear `agreed_revision` (§9.3) |
| OD-M5-8 | Unchanged. Exit actions now pass explicitly through P2 (party read right) |
| OD-M5-15 (CR-006) | Unchanged. The adversarial AI review checklist now covers I1–I12 **plus I9a–c**, the P1–P6 ordering and the sweep scope |
| All others | Unchanged. No new decisions |

### 9.7 Final approval register (Revision 2)

★ = essential.

| OD | Recommended choice for approval |
|---|---|
| ★1 | End state = `agreed` proposal; no appointment row |
| ★2 | One proposal aggregate with `origin` |
| ★3 | Negotiable: start, duration, price; category, place and area fixed; fixed orders keep their slot |
| ★4 | Submitting a revision with explicit confirmation = the proposer's acceptance |
| ★5 | A counter after agreement reopens it and invalidates the agreement |
| ★6 | Order reservation from the first agreement through reopening; released only by withdraw, reject, order change or expiry; `isListable` adds "not reserved" for new applicants only |
| ★7 | Bounded M03 hook: an order edit or close lapses live proposals |
| 8 | Derived, reversible eligibility block; exit actions always available to parties who can read |
| ★9 | No requester or recipient identity for companions; alias only for requesters; an applicant needs a profile |
| 10 | No free text |
| 11 | Path B price prefilled as rate × hours, editable |
| 12 | Path B must fit profile availability × bands |
| ★13 | fixture-v5 = v4 + empty proposal tables + empty `maintenance_lock`; no date changes; Windows checks by about 2026-12-18 |
| 14 | start > now only; no invented lead time |
| ★15 | M05-only CR-006: independent human review optional. The mandatory adversarial AI schema/store review plus all automated, negative, concurrency, privacy, migration, CI, Windows W1–W10 and final owner-acceptance requirements remain |
| 16 | No moderator or operator access |
| ★17 | Profile constraints binding for Path B, informational for Path A |
| 18 | Lazy expiry: derived on read; persisted only by a scoped sweep atomic with a successful authorized write |
| Invariants | I1 (NULL-safe, §9.3), I2–I8, I9a–c (§9.1), I10–I12; prelude P1–P6 (§9.2) |

**Approving this register approves the M05 design only.** Batch 1 (T0–T2) still needs your separate explicit authorization. No repository change, code, migration, branch, PR or deployment has been made, and the original Windows installation, database and backups have not been touched.

---

## 10. M05 Batch 1 (T0–T2) implementation checklist (APPROVED; authorized by AUTH-M05-B1)

**Design status:**
- OD-M5-ALL: you approved OD-M5-1…18 as given in §9.7, including §9.
- CR-006 is approved for M05 only.
- Two binding clarifications:
  - **BC-1:** every database-dependent check runs inside the mutation's `BEGIN IMMEDIATE` transaction.
  - **BC-2:** non-mutation is proven by snapshot checksums and audit counts, **not** by `PRAGMA data_version`.

**Baseline:** `afd929963b22d190d7ed2b0aad938111f5b45f6f` (`main`, PR #7 merge). The work goes on branch `claude/wonderful-galileo-jt7l4w`, which is currently identical to the baseline. There is one commit per task (T0, T1, T2), plus separately listed review-fix commits.

**Entry conditions** (verified at start; stop if any fails):
- `git rev-parse HEAD` = the baseline and the tree is clean.
- `npm ci`, `npm run typecheck`, `npm test` and `npm run build` are all green on the baseline, with test counts recorded (847 unit/integration expected).
- No new dependencies are needed (`package.json` and the lockfile stay unchanged).

### T0 — Authorization and decision documentation (docs only)

| Item | Content |
|---|---|
| New `docs/engineering/M05_PLAN.md` | The approved design: Rev 1 §1–§8 with the Rev 2 §9 corrections folded in, the OD register (§9.7), BC-1/BC-2 and the batch plan. Marked APPROVED DESIGN |
| `docs/master/09_DECISION_LOG.md` | Add rows: **MERGE-M04** (PR #7, merge `afd9299`, CI `44706934023`), **OD-M5-ALL**, **CR-006** (M05-only, with its conditions), **AUTH-M05-B1** (at the time you authorize) |
| `CLAUDE.md`, `START_HERE.md`, `docs/engineering/02_MILESTONES_ACCEPTANCE_v1.md`, `docs/master/08_ROADMAP_OPEN_ITEMS.md` | Add a current-status paragraph at the top: M04 merged; M05 design approved; only B1 authorized. Historical paragraphs are kept and marked superseded, never rewritten |
| Must not happen | No PR-001…049 text change; no change to earlier OD records |
| Gate | Docs-only diff (`git diff --stat` shows only `docs/`, `CLAUDE.md`, `START_HERE.md`) |

### T1 — Pure negotiation-domain logic (`src/domain/negotiation.ts`) and unit tests (TDD)

**Contents** (no I/O; the clock is injected; inputs are trusted state plus untrusted body objects):
- Catalogs: `PROPOSAL_STATUSES`, `TERMINAL_STATUSES`, `CLOSE_REASONS`, `PARTIES`, `ORIGINS`, `PROPOSAL_ID_RE` (`^ng-[0-9a-f]{16}$`), price range ¥20–¥500 whole yuan, and the revision cap of 20.
- Terms validators:
  - `validateOrderTerms(order, terms, now)`: fixed slot exact; flexible date within the window, start + duration inside the band; grid, day bounds, horizon, start > now.
  - `validateProfileTerms(profile, input, now)`: category ∈ activities, area ∈ service_areas, `park_walk` ⇒ public, availability × band (weekday or weekend by Beijing date).
  - Path A ignores profile areas and activities (OD-M5-17).
- `parseTermsPatch` / `parseActionBody`: strict key allowlists, `expectedRevision` a positive integer, "at least one material change" for a counter.
- Transitions:
  - `nextState(proposal, action, actorParty)` implements T1–T9, including reopen keeping `reserved` and terminal rows clearing `agreed_revision` and `reserved`.
  - `awaitingParty`, `isExpired(proposal, now)`.
- `isActionable(ctx, action)`: progress vs exit actions per §3.4. It **never** consults listing.
- `isReservationLive(proposals, now)`: a helper used later by B2's `isListable`. Only the helper is added in T1; `discovery.ts` is not wired until B2/T4.
- Projections: `companionProposalView`, `requesterProposalView`, and the exported key-set constants. They are built field by field with no spreading.

**Tests** (`tests/unit/negotiation.test.ts`):
- validator truth tables: fixed, flexible band edges, final day, grid and day bounds, weekday/weekend (Sat 12-19, Mon 12-21);
- an exhaustive status × action × party × condition table against §3.4;
- reopen and release semantics;
- projection exact key sets;
- forged body keys rejected;
- no `p-`/`r-`/`o-` ids, names or descriptions in the companion view (fixture-derived samples).

**Touch only:** `src/domain/negotiation.ts`, `tests/unit/negotiation.test.ts`. No existing file changes.

**Gate:** typecheck plus all unit tests green; coverage of every row in the §1.1 and §3.4 tables, listed in the report.

### T2 — fixture-v5 schema, transactional operations, migration, rollback, integrity and concurrency

**Files:**

| File | Change |
|---|---|
| `src/store/schema.ts` | `V5_SCHEMA`: `STRICT` tables `proposals`, `proposal_revisions`, `proposal_acceptances`, `maintenance_lock`; I1–I12 and I9a–c exactly as §3.2/§9.1/§9.3; `V5_OBJECTS`; `DELETE_ORDER` gets acceptances → revisions → proposals first; `insertFixture` handles the (empty) new parts |
| `src/domain/fixture.ts` | `FIXTURE_V4_VERSION` constant; `FIXTURE_VERSION = 'fixture-v5'`; `V5_TABLES`; `fixtureV5()` = `fixtureV4()` plus empty proposal tables. **No existing row changes** |
| `src/store/upgrade.ts` | `upgradeFixtureV4ToV5`: verified `VACUUM INTO` backup (shared helper, `V5_BACKUP_META`) → create tables → verify that existing table checksums are unchanged → set version → audit |
| `src/store/db.ts` | Open chain v1→v5; structure check for `V5_TABLES`/`V5_OBJECTS`; **refuse a non-empty `maintenance_lock`**; refuse unknown versions; `PRAGMA foreign_keys = ON` confirmed (needed for the deferred I12 FK); read helpers for proposals |
| `src/store/reset.ts` | Lock insert/delete inside the existing transaction (§9.1 steps 3/6/7) |
| `src/store/proposals.ts` (new) | `createFromOrder`, `createFromProfile`, `counter`, `accept`, `reject`, `withdraw`, `lapseLiveProposalsForOrder`. Each is **one `store.transaction`** running P1–P6 (§9.2) and the §3.3/§9.3 statement sequences. All loads, authorization, revision and actionability checks happen **inside** that transaction (BC-1). The scoped sweep commits only with the successful write. Audit carries ids, enums and revision numbers only, with actor `system` for sweeps |
| `src/store/orders.ts` | **Bounded M03 hook (OD-M5-7):** `editOrder` (submitted orders) and `closeOrder` call `lapseLiveProposalsForOrder` in their existing transaction. No other M03 logic changes |
| Tests (new) | `tests/integration/store-v5.test.ts`, `migration-v5.test.ts`, `proposals-store.test.ts`, `proposals-sql-guards.test.ts`, `proposals-concurrency.test.ts`; `tests/support/snapshot.ts` |
| Tests (bounded edits; each listed in the report) | Version constants and table lists in `store*.test.ts`, `migration*.test.ts`, `rollback-compat.test.ts`, `reset.test.ts`, `server.test.ts`, `ops.test.ts`, `domain.test.ts`, `m04-client.test.ts`. `tests/e2e/m04.spec.ts` only if it asserts the version. **No authorization or negative assertion is weakened.** Any other change to an M01–M04 test means stop and ask |

**Not touched in B1:** routes, `app.ts`, client, `discovery.ts` (`isListable` wiring is B2/T4), e2e behaviour, dependencies, CI workflow.

**Required tests:**

| Area | Must show |
|---|---|
| Store operations | AT-07 (`o-wang-1` ¥80 → ¥100; stale rev 1 refused; agreed on rev 2 with both acceptances); Path B convergence (星河同学, Sat 12-19 14:00, identical agreed key set); P-07 (`o-li-1` reopen keeps the reservation; old revision refused); lapse at the first agreement; M03 edit and close hook; §3.4 exit vs progress under restriction, revocation and paused profile; expiry with the flexible re-apply positive case and the fixed `o-wang-1` negative case (§9.4) |
| Authorization before mutation (BC-1/BC-2) | For every refused call (non-party, ineligible party, forged body, stale revision, expired target, failed validation after the listing check): **a before/after snapshot is equal**. The snapshot is a SHA-256 over an ordered dump of **all** tables (fixture tables, proposal tables, `meta`, `maintenance_lock`) plus `count(*)` and `max(seq)` of `audit_events`. It is taken from a **separate read connection** after the call. `data_version` is not used |
| Direct-SQL guards | Every case in §7 (I1–I12) and §9.5: the NULL-safe truth table, STRICT type rejection, `close_reason` and origin columns, I5/I6 reservation, I7 duplicates, I8 terminal freeze, I9a delete-without-lock, I9b update-during-lock, I9c lock outside isolated-demo, I12 commit without a revision row |
| Concurrency | In-process `Promise.all` and a **second `DatabaseSync` connection** contending with `BEGIN IMMEDIATE` (busy → refused, never partial): accept vs counter on the same revision → exactly one wins; two competing agreements on one order → one agreed and one lapsed; reopen vs competitor create → competitor fails; 10× create → one row; repeat accept → one row and one audit event; withdraw vs accept → I1/I3/I4 hold afterwards |
| Migration and rollback | v4→v5 with a verified backup file and hash, every pre-existing table checksum unchanged, `foreign_key_check` empty; full chain v1→v5 (one backup per step); unknown version refused; a database with a lock row refused; a v5 database opened by baseline (`afd9299`) code is refused (same pattern as the M04 rollback-compat test); restoring the v4 backup reopens cleanly under baseline code |
| Reset | Restores the v5 baseline with 0 proposals, lock empty, checksum match; `afterRestore` fault → full rollback (proposals back, lock empty) |
| Regression | All M01–M04 tests green, apart from the listed bounded edits; the no-network and repo-hygiene tests stay, and the hygiene test is extended: `maintenance_lock` appears only in `schema.ts`, `reset.ts`, `db.ts` (the open check) and tests |

**Gate:** `npm run typecheck`, `npm test` and `npm run build` green locally; the e2e suite run once to confirm M04 browser regression; Linux and Windows CI 3/3 green on the B1 head.

### Safeguards (whole batch)

- **Data:**
  - Synthetic data only.
  - Every migration and reset runs on test temp directories or disposable databases.
  - **No access** to the original Windows M02 installation, its database or external backups.
  - No persistent user database is migrated.
- **Scope:**
  - No HTTP routes and no UI.
  - No change to discovery behaviour.
  - No M06 concepts (consent, payment, appointment, address).
  - No free text.
  - No new dependency or outbound network.
- **Process:**
  - TDD for T1/T2.
  - `/code-review` and `/security-review` (AI-assisted, limitations stated).
  - **CR-006 adversarial AI review** of `V5_SCHEMA` and `store/proposals.ts` against a written I1–I12, I9a–c, P1–P6, BC-1/BC-2 checklist.
  - Findings are fixed or recorded as limitations.
- **Git:**
  - Commits only on `claude/wonderful-galileo-jt7l4w`, pushed there.
  - No PR, merge, deploy, history rewrite, or force push.

### Rollback strategy

- **Code:** each task is one commit. `git revert` the T2 and/or T1 commits, or reset the branch to the baseline `afd9299`; T0 is docs only.
- **Data:** a v5 database rolls back by restoring the `upgrade_v5` backup (verified hash recorded in `meta`) and running baseline code. Baseline code refuses v5, so a mixed state cannot start.
- **Batch:** if B1 is rejected, the branch is abandoned; `main` is never touched.

### Batch 1 acceptance criteria (ACC-M05-B1, owner decision)

| AC | Criterion |
|---|---|
| B1-AC1 | Commits T0/T1/T2 on top of `afd9299`; the diff is limited to the files listed above; no dependency change |
| B1-AC2 | The decision log contains MERGE-M04, OD-M5-ALL, CR-006 and AUTH-M05-B1; no earlier record is altered |
| B1-AC3 | The domain unit tests cover every row of §1.1 and §3.4 and every validator boundary |
| B1-AC4 | Every invariant I1–I12 and I9a–c has a passing direct-SQL negative test |
| B1-AC5 | Every refused operation is proven non-mutating by an independent-connection snapshot plus audit counts (BC-2) |
| B1-AC6 | Concurrency tests prove at most one agreement per order and no agreement on a non-current revision, with all checks inside the mutating transaction (BC-1) |
| B1-AC7 | v4→v5 migration (verified backup, preservation), the v1→v5 chain, reset, fault rollback, lock fail-closed, and baseline-refuses-v5 rollback all pass |
| B1-AC8 | All M01–M04 tests pass apart from listed bounded edits; Linux, Windows-unit and Windows-e2e-smoke CI all green |
| B1-AC9 | A `M05_BATCH1_REPORT.md` is delivered with: test counts, bounded-edit list, AI-review and adversarial-review findings with their dispositions, limitations, CI run ids, and the exact tested commit |
| B1-AC10 | No routes, UI, M06 features, or Windows original-database operations |

**Not included in this authorization request:** Batch 2 (routes, `isListable` reservation wiring), Batch 3 (UI, e2e, Windows W1–W10), PR, merge, deployment, M06+.

**STOP:** awaiting your explicit **AUTH-M05-B1** before any file, branch commit or database operation.

---

