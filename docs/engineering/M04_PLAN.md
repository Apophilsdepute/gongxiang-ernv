# 共享儿女 — M04 Implementation Plan (Revision 1, PROPOSED)

**Milestone:** M04: Restricted list/map discovery and companion profiles.
**Screens:** C01, C02, C03, C05.
**PRs:** PR-004–008, PR-018, PR-020, PR-022–023, PR-033.

**Status (2026-11-19, Beijing time):**
- **PLANNING PROPOSAL ONLY.** M04 implementation is **NOT AUTHORIZED**.
- All 16 owner decisions in §14 (OD-M4-1…OD-M4-16) are **PROPOSED**. None is approved.
- **OD-M4-8, OD-M4-13 and OD-M4-14 are flagged for explicit owner review.**
- No code, schema, fixture, migration, dependency or database change is made by this document.
- The original Windows M02 installation and its external safety backups are **not** migrated and must remain untouched.
- M01 AC8 (physical projector check) is still PENDING.

**Baseline:**
- `main` at `0adb0dc`.
- M03 FORMALLY ACCEPTED (ACC-M03; tested code `4b0142d`) and MERGED via PR #6 (`0de9318`; MERGE-M03).
- M03 limitations L1–L11 remain accepted and unresolved.

**Authority:**
- Confirmed PRs and later user-confirmed clarifications (CR-001…CR-004, ACC/MERGE records in `docs/master/09_DECISION_LOG.md`) outrank this proposal.
- Design documents (`docs/design/*`) are proposals; where this plan relies on them, it says so.
- **CR-003 (M02) and CR-004 (M03) do not extend to M04.** Independent human review for M04 is an open owner decision (OD-M4-14); it is not waived by default.

**Gate rule:**
- Coding requires explicit owner authorization **per batch** (§12).
- Accepting one batch never authorizes the next batch or any database operation.

---

## 1. Context: what M03 provides (CONFIRMED, from code at `0adb0dc`)

**Store:**
- `node:sqlite`, `meta.fixture_version='fixture-v3'`.
- Tables: `personas`, `account_status`, `mock_verifications`, `recipient_profiles`, `manager_authorizations`, `role_grants`, `orders`, `order_screenings`, `moderation_cases`, plus the append-only `audit_events`.
- Upgrades (`src/store/upgrade.ts`): v1→v2→v3, each step after a verified `VACUUM INTO` backup.
- `openStore` refuses unknown versions. `resetToFixture` is atomic.

**Authorization helpers (reused, unchanged):**
- `actingAccount` (`src/server/acting.ts`).
- `capabilitiesOf` (`src/domain/verification.ts`):
  - `requester` = active + phone + identity.
  - `companion` = requester + adult + student + orientation.
  - **No route is gated on `companion` yet.**
- `canReadRecipient`, `canActForRecipient` (`src/domain/recipients.ts`).
- `canReadOrder`, `canModifyOrder`, `canModerate` (`src/domain/order-rules.ts`).

**Catalogs (`src/domain/orders.ts`):**
- `CATEGORIES`: `chat`, `mahjong`, `park_walk`, `smartphone`, `reading`, `errand`.
- `DURATIONS`, `PLACE_TYPES`, `WINDOW_BANDS`.
- `CITY_CODES = ['beijing']`.
- `AREA_CODES` is a **flat** list of five Beijing districts: `bj-haidian`, `bj-chaoyang`, `bj-xicheng`, `bj-dongcheng`, `bj-fengtai`. It is **not** a city-keyed mapping. The only link to the city is the `bj-` prefix convention and the `city_code` column on each order.
- `containsContactInfo` detects phone numbers, WeChat ids, e-mail addresses and context-bound address patterns. It does **not** detect personal names or other identifying text (§5.1).

**Projections:**
- `requesterProjection` (`src/server/routes/orders.ts`) includes the recipient's id, display name and relation. It **must not** be reused for companions.
- `moderatorProjection` (`src/server/routes/mod.ts`) is an explicit field allowlist. It is the model for M04 projections.

**No cross-requester order read exists.** `GET /api/orders` returns only the acting requester's orders.

**Client:**
- Hash router (`src/client/router.ts`); ids match `^[a-z0-9-]{1,64}$`.
- `useLive` polls every ~3 s. 401/403/404 are final, and `liveGate` stops late answers from restoring denied data.
- `zh`/`en` dictionaries in `src/client/i18n.ts`.
- The 发现 tab is a placeholder.

**Seeded personas and orders (fixture-v3):**

| Persona | Capability | Seeded orders |
|---|---|---|
| 王阿姨 (`p-wang`) | requester, self-recipient `r-wang` | `o-wang-1` published (mahjong, Haidian, public, fixed 12-19 10:00); `o-wang-2` draft; `o-wang-3` held (review severity) |
| 李女士 (`p-li-daughter`) | requester; active manager of `r-li` 李奶奶 (no account) | `o-li-1` published (chat, Xicheng, home, flexible 12-20→12-22 afternoon); `o-li-2` held (prohibited severity) |
| 小陈 (`p-chen`), 小周 (`p-zhou`) | companion-eligible | — |
| 小林 (`p-community`) | social only | — |
| 审核员 赵老师 (`p-moderator`) | requester-verified plus moderator grant; manages no recipient | — |

**Tests at acceptance:** 716 unit/integration and 114 browser tests passing (ACC-M03). CI jobs: `linux`, `windows-unit`, `windows-e2e-smoke`.

## 2. Requirement mapping and precise scope (PROPOSED)

| PR | Confirmed decision (short) | M04 treatment |
|---|---|---|
| PR-020 | Switchable map/list with the same filters and approximate locations | One server query feeds both the C01 list and the C02 schematic map, so they return the same ids by construction. District-level areas only. |
| PR-022 | Only approved companions browse detailed orders and the map; requesters access their own orders | Only currently eligible companions can call the discovery endpoints. Requesters keep using the M03 own-order screens. |
| PR-023 | Reveal private recipient and meeting details only when necessary, after authorized confirmation | The browse projection has no recipient or requester identity. No address exists anywhere (meeting details are M06). See §5.1 for the description. |
| PR-005 | Home and public places | `place_type` is shown and can be filtered. No exact place is shown. |
| PR-006 / PR-033 | Verified adult students; three mock onboarding prerequisites | The gate is `capabilitiesOf().companion`, re-derived from the database on every request. A restricted or incomplete student is denied. Other adults remain non-active. |
| PR-007 | Beijing first; no single-city hard-coding | Shown as 北京 from `city_code`. M04 does **not** change the catalogs (§1). A city-keyed area mapping is **future work**; it is not proposed for M04. M04 code must not add new single-city assumptions beyond the existing catalogs. |
| PR-018 | Requester proposes the order price; companion sets the profile rate | Order cards show 需求方报价 (`price_kind: requester_proposed`). Profiles show 陪伴者参考价 (`price_kind: companion_reference`). Both are labelled 示例金额. A rate is **not** a booking. |
| PR-008 | Order-first and profile-first paths converge | Only **entry points** without writes: C03 "apply" and C05 "request" (OD-M4-9). The convergence is M05. |
| PR-004 | Favorites, rebooking, recurring visits | Deferred (OD-M4-10). The profile structure does not preclude them. |

**Screens:**
- **C01:** order list.
- **C02:** schematic map.
- **C03:** masked order detail.
- **C05:** companion directory and profile, plus the owner's own profile view.
- The content of the 发现 tab becomes role-aware. The tabs themselves are not restructured (O-14 stays open).

**Tests targeted:**
- AT-05.
- AT-15.
- AT-16, pre-booking part only: no address in any response.
- AT-29: no order leak via other screens.
- P-01.
- P-02: no address field or endpoint exists.
- P-15.
- P-04 extended to discovery.

## 3. Explicit exclusions

| Item | Milestone |
|---|---|
| Applications, direct booking requests, counteroffers, terms revisions, selection, final time | M05 |
| "Closed or held order cannot accept applications" (behaviour) | M05 (M04 only hides such orders) |
| Visit consent, mock payment, confirmation, meeting address or secrets | M06 |
| Messaging or DM from profiles | M08 |
| Reviews or ratings on profiles | M10 |
| Favorites, rebooking, recurring visits (PR-004) | M10, or as decided in OD-M4-10 |
| Companion onboarding application flow | Not planned. Existing M02 operator mock checks only. |

**Never in the demo:** real maps, map tiles, geocoding, GPS, coordinates.

**Not in M04 at all:**
- Changes to M03 screening rules, the order state machine, moderator flows or M03 projections.
- A mock clock, new dependencies, any outbound network code.
- Any upgrade of the owner's Windows database.

## 4. Discoverability rule (PROPOSED; pure function in `src/domain/discovery.ts`)

`isDiscoverable(order, ctx, now)` is true only if **all** of these hold:

1. `order.status === 'published'`.
2. **The requester still has authority** (M03 OD-9), re-checked on every request: `canActForRecipient(requester, recipient, auths)`. This means an active, verified requester and, for a manager, an active authorization.
3. **The schedule is not past** (OD-M4-5, Asia/Shanghai):
   - fixed: `fixed_start > now`;
   - flexible: `window_to ≥ today`.
4. **The viewer is not on the requesting side** (OD-M4-6): the viewer is not the requester, and `canReadRecipient(viewer, recipient)` is false.

**Viewer gate:** `canBrowseOrders(actor) = capabilitiesOf(actor).companion`.

**Never discoverable:** `draft`, `held` (either severity), `rejected`, `closed`.

## 5. Privacy-safe projections (PROPOSED; explicit field allowlists with key-set tests)

| Projection | Fields | Explicitly excluded |
|---|---|---|
| `discoveryCard` (C01, C02) | `ref`; `category`; `duration_min`; `price_fen` with `price_kind`; `schedule_kind`; `fixed_start` or `window_from`/`window_to`/`window_band`; `place_type`; `city_code`; `area_code` | order id; revision; requester and recipient ids, names and relation; `recipient_profiles.approx_area`; **description**; screening and moderation data; timestamps |
| `discoveryDetail` (C03) | the card fields, plus `description` if OD-M4-4 is approved (§5.1) | the same exclusions |
| `areaBuckets` (C02) | `[{area_code, count, refs[]}]`, computed from **the same filtered array** as `items` | coordinates or any position inside a district |
| `profileCard` / `profileDetail` (C05) | `profile_id`; `display_name` (fictional nickname); `headline`; `activities[]`; `rate_fen` with `rate_unit` and `price_kind`; `availability[]` (enum values); `service_areas[]`; `eligibility` badge (derived, §7) | persona id; age; account status or reason; verification evidence refs; contact details |
| `ownProfile` (owner) | the detail fields, plus `listing_status`, `revision`, and the computed `visible_to_requesters` | evidence refs |

**Opaque listing references (OD-M4-3):**
- Seeded order ids reveal the requester's surname, for example `o-wang-1`.
- Companions therefore see only a `ref` (`l-` + 16 hex). It is stored in a new `order_refs` table, created together with the order in `createOrderDraft`, and backfilled with fixed, non-semantic constants for the seeded orders.
- A `ref` is not an access token. Access is re-checked on every request.

**Leak tests:** every discovery and profile response body is scanned for:
- `p-`, `r-` and `o-` ids;
- every persona display name;
- `approx_area` strings;
- `evidence_ref`;
- address-like keys (`address`, `addr`, `phone`, `contact`, `lat`, `lng`).

### 5.1 Free-text description: disclosure boundary and residual risk (OD-M4-4)

**The problem:**
- `orders.description` (≤ 120 characters) is written by the requester.
- M03's `containsContactInfo` is a deterministic **pattern heuristic** (M03 L4). It refuses phone numbers, WeChat ids, e-mail addresses and context-bound address patterns.
- It does **not** detect:
  - personal names (e.g. "我妈妈李奶奶");
  - relationship hints;
  - unique life details;
  - building or landmark names written without address patterns;
  - other identifying text.
- **No heuristic in this plan provides complete anonymity, and this plan does not claim one does.**

**Proposed boundary (recommendation, PROPOSED):**
1. The description is **never** in `discoveryCard`, `areaBuckets`, profile projections, audit events or logs.
2. The description appears **only** in `discoveryDetail` (C03). That response is served only to a currently eligible companion, for a currently discoverable order, on an individual request.
3. C03 labels it as 需求方填写的说明（未经人工核实）/ "requester's own note (not verified)".
4. M03 E02 gets a copy-only change to the hint: "描述将向已认证陪伴者展示，请勿填写姓名、联系方式或详细地址". This is a small change to an accepted M03 screen and is part of OD-M4-4.
5. M04 adds **no** new name-detection heuristic. A name list cannot be complete, and it would give false assurance.

**Alternative (option b, more conservative):** exclude the description from M04 discovery entirely, so C03 shows only structured fields. This costs some demo richness and avoids the free-text risk in M04.

**Vetted fictional demo descriptions:**
- Every seeded **published** order description, including any added under OD-M4-13, is listed in the batch report and reviewed against these criteria:
  - no persona or recipient name;
  - no surname;
  - no address, landmark or contact detail;
  - no medical detail.
- Current seeded published descriptions:
  - `o-wang-1`: "想找年轻人周六上午一起打麻将，聊聊天。" No identifying content found.
  - `o-li-1`: "妈妈喜欢聊老北京的故事，希望有人下午来家里陪她聊天。" Contains no name. It does reveal that a family member arranged the visit and that the recipient is the writer's mother. This is **flagged for the owner** as acceptable in substance or to be reworded under OD-M4-13's bounded fixture edits.
- Held, draft and rejected seeded descriptions (`o-wang-2`, `o-wang-3`, `o-li-2`) are never discoverable.

**Privacy tests (proposed):**
- `discoveryCard` and `areaBuckets` key sets never include `description` (snapshot test).
- C03 returns the description only for an eligible companion and a discoverable order. All other cases get the identical 404.
- A fixture-vetting unit test checks that no seeded published description contains any persona `display_name`, the substrings 王 or 李 as surname markers from the fixture, any `area_label`, or a contact pattern.
- **Characterization test (documents the residual risk honestly):** a requester-typed description such as "我母亲姓张" passes the contact guard and **is** shown in C03. The test asserts the current behaviour, so the limitation stays visible and is not silently "fixed" or ignored.
- The E02 hint text exists in both locales (i18n test).

**Residual limitation (to be recorded as M04 L-series):**
- A requester can still type identifying text that is not contact-shaped, and an eligible companion would see it in C03.
- Mitigations: copy guidance, detail-only display, restricted audience, synthetic data only.
- Not production-grade. Real deployment would need human review or another approved control.

## 6. API design (PROPOSED)

| Method and path | Who | Responses |
|---|---|---|
| `GET /api/discover/orders?category=&area=&place=&from=&to=` | eligible companion | 200 `{items, areas, total}` from one array; 401 `no_persona`; 403 `companion_not_eligible`; 400 `invalid_filter` for unknown keys or values (forged `role`, `status`, `include*`, `persona` → 400) |
| `GET /api/discover/orders/:ref` | eligible companion | 200 `discoveryDetail`. **Byte-identical 404** for unknown, malformed, draft, held, rejected, closed, expired, own-side or authority-lost orders. The 403 for a non-companion is decided **before** any lookup, so there is no existence oracle. |
| `GET /api/companions?activity=&area=` | eligible requester (OD-M4-7) | 200 list of `listed` profiles whose owner is currently companion-eligible; 401; 403 `requester_not_eligible`; 400 `invalid_filter` |
| `GET /api/companions/:profileId` | eligible requester, or the owner | 200. Otherwise the identical 404, including for a paused or ineligible profile, except when the owner asks. |
| `GET /api/me/companion-profile` | profile owner | 200 `ownProfile`; 404 if the actor has no profile |
| `PATCH /api/me/companion-profile` | owner, **only if OD-M4-8 is approved** | `expectedRevision`; field allowlist; enum and range validation; `containsContactInfo` on `headline` (400 `contact_info_not_allowed`, nothing stored); 409 `stale_revision` |

**Also proposed:**
- `GET /api/me` adds a server-derived `discovery: {orders: boolean, companions: boolean}` so the client can choose what 发现 shows. The server remains the authority on every call.
- The discovery routes have no write endpoints: POST, PATCH and DELETE → 404 or 405 (tested).
- All new routes inherit the M01–M03 middleware: Host allowlist, CSP, `no-store`, `X-Demo-Epoch`, the 16 KB body limit and `sameOriginJson`.
- Reads write no audit events. The optional profile PATCH appends `companion_profile_updated` with field names only, never values.

## 7. Data model: fixture-v4 (PROPOSED; OD-M4-2)

New tables are fixture tables: foreign keys `NO ACTION`, listed in `FIXTURE_TABLES`, and reset children first.

| Table | Columns / constraints |
|---|---|
| `companion_profiles` | `id` PK (`cp-<name>` in the fixture, `cp-` + 16 hex at runtime); `persona_id` UNIQUE → personas (store enforces `kind='account'`); `headline` TEXT ≤ 80 characters; `activities` JSON array ⊆ pass categories, `errand` excluded (OD-M4-11); `rate_fen` INTEGER CHECK 2000–20000, whole yuan; `rate_unit` CHECK ∈ {`per_hour`} (OD-M4-12); `availability` JSON array ⊆ {`weekday_morning`,`weekday_afternoon`,`weekend_morning`,`weekend_afternoon`}; `service_areas` JSON array ⊆ `AREA_CODES`; `listing_status` CHECK ∈ {`listed`,`paused`}; `revision` ≥ 1; `updated_at` |
| `order_refs` | `order_id` PK → orders; `ref` UNIQUE, format `^l-[0-9a-f]{16}$` |

**Eligibility is never stored.** The profile badge and visibility are derived from `capabilitiesOf` on every request.

**Seed** (constant timestamps, deterministic checksum):

| Profile | Activities | Rate | Areas | Availability | Status |
|---|---|---|---|---|---|
| `cp-chen` (小陈) | smartphone, chat, reading | ¥60/h | Haidian, Xicheng | weekday afternoons | listed |
| `cp-zhou` (小周) | mahjong, park_walk, chat | ¥50/h | Chaoyang, Dongcheng | weekends | listed |

- `order_refs` gets fixed refs for every seeded order.
- **Optional (OD-M4-13, flagged):** three extra **published** orders for the existing requesters 王阿姨 and 李女士, in Chaoyang, Dongcheng and Fengtai, with vetted descriptions (§5.1), so the filters and the map can be demonstrated.

**Migration and rollback:**
- v3→v4 upgrade after a verified `VACUUM INTO` backup, reusing the shared backup helper.
- The chain v1→v2→v3→v4 takes one verified backup per step.
- `PRAGMA foreign_key_check` returns no rows after seed, upgrade and reset.
- Opening an unknown version is refused.
- M03 code refuses fixture-v4 databases. Rollback is therefore: restore the v3 backup and check out `0adb0dc`.
- **Bounded baseline test edits** (same style as M03 OD-14): version constant, table lists, upgrade end state, and order counts if OD-M4-13 is approved. Each edit is listed in the batch report. No authorization or negative assertion may be weakened. Any other M01–M03 test change is stop-and-ask.

**Windows:**
- The owner's original fixture-v2 database is **not** to be upgraded without separate explicit authorization.
- M04 Windows checks run only in an owner-authorized isolated sandbox.

## 8. Role and record-level permission boundaries (PROPOSED)

| Persona / state | `GET /api/discover/orders*` | `GET /api/companions*` | `/api/me/companion-profile` |
|---|---|---|---|
| No persona (guest) | 401 | 401 | 401 |
| Operator flag without a persona | 401 (the flag grants nothing) | 401 | 401 |
| 小林 (basic member) | 403 | 403 | 404 |
| 王阿姨 (self-requester) | 403 | 200 | 404 |
| 李女士 (manager) | 403 | 200 (403 after revocation, since she then has no actable recipient) | 404 |
| 小陈 / 小周 (eligible companion) | 200 | 403 (no actable recipient) | 200 |
| 小周 with orientation `pending`, or restricted (operator mock) | 403 | 403 | 200 read-only; the profile is hidden from requesters |
| 赵老师 (moderator) | 403 (the moderator grant gives no discovery) | 403 (no recipient) | 404 |

**Record-level rules:**
- Discoverability (§4) is evaluated per order on every request.
- A profile is visible to requesters only if it is `listed` **and** its owner is currently companion-eligible. The owner always sees their own profile.

**Invariants:**
- **D1:** Every capability, relation and grant is recomputed from the database per request.
- **D2:** Client-sent role, persona, status, eligibility, `price_kind` or `include*` input is rejected (400) or ignored. It never grants access.
- **D3:** Unauthorized and nonexistent detail lookups get byte-identical 404s, headers included.
- **D4:** No response contains protected data for the UI to hide. Role checks are never done by hiding UI elements alone.
- **D5:** Moderator authority and operator capability grant no discovery or profile access.

## 9. Interactions with existing M03 orders (PROPOSED)

**Appearing and disappearing:**
- Only `published` orders appear.
- An order appears on the next request when it is submitted with a passing screening, or when a moderator approves its review case.
- An order disappears at once when:
  - a requester edit rescreens it to `held`;
  - it is rejected;
  - it is closed.
- An open C03 re-polls (`useLive`) and shows "该需求已不可查看 / no longer available". The 404 is final, and `liveGate` prevents late restores.

**Authority and dates:**
- **OD-9 follow-through:** when the requester loses authority (manager revoked, or requester restricted or unverified), the order is hidden from discovery. Its status stays unchanged, and M03 behaviour is unchanged.
- **Past-dated orders are hidden** (OD-M4-5). The e2e clock (2026-12-01) and the presentation (2026-12-17) keep all seeded orders visible. After 2026-12-22 every seeded order drops out of discovery. This is a new limitation, analogous to M03 L6.

**M03 code touched (minimal):**
- `createOrderDraft` inserts an `order_refs` row.
- Fixture additions.
- The E02 hint text (OD-M4-4).
- Optionally, a requester-side "对已认证陪伴者可见（仅大致区域）" indicator on the order detail (OD-M4-15), computed with the same `isDiscoverable` predicate.

**Unchanged:** screening, moderation, state transitions, the requester and moderator projections, and M03 limitations L1–L11, which remain accepted and unresolved. L1 (author-only conflict of interest) is not touched.

## 10. Bilingual, responsive and accessible UI (PROPOSED)

**发现 tab (role-aware content, from `/api/me.discovery`):**
- companion → C01, with a 列表 / 地图 toggle;
- requester → C05 directory;
- both → a segmented control;
- neither → an explanatory locked state such as "完成模拟学生认证后可浏览需求". No data is fetched.

**C01 list:**
- Filter bar: category, area, place type, date range (OD-M4-16).
- Cards: category, district, duration, schedule, "需求方报价 ¥80 · 示例金额", place type.
- Empty, loading and error states with friendly copy; no raw errors.

**C02 map:**
- An inline static SVG **schematic** of the five districts (M00 G6), labelled "示意图 · 非真实地图".
- One bubble per district at a fixed anchor shows the count. Tapping a bubble filters to that district and shows the **same** cards.
- No tiles, no network, CSP-safe.

**C03 detail:**
- Structured fields, plus the description if approved, labelled as unverified.
- The line "接受预约前不会显示长者姓名与地址".
- "申请" is visible but non-operative, labelled "将在下一阶段开放" (OD-M4-9).

**C05 profile:**
- 模拟认证 badge, activities, "参考价 ¥60/小时 · 示例金额 · 非确认预约", availability, areas.
- "发起预约请求" is non-operative.
- The owner view shows the listing status, and an edit form if OD-M4-8 is approved.

**General:**
- `useLive` on C01, C03 and C05.
- Touch targets ≥ 44 px.
- Usable at 375 px and on a 1280 px projector layout.
- Every interface string lives in `i18n.ts` (zh and en). Fictional text is not translated.
- 演示环境 banner on every screen.

## 11. Tests (PROPOSED)

**Unit:**
- `isDiscoverable` truth table: status × requester authority × date × own-side.
- Projection key-set snapshots.
- Filter parser: unknown or forged keys → 400.
- Bucket/list invariant: union of bucket refs = item refs; counts sum to the total.
- Profile validation: rate range, enums, `errand` excluded, contact guard.
- Ref and id format disjointness.
- Fixture description vetting (§5.1).

**Integration:**
- The full §8 matrix.
- **P-01:** guessed refs, raw order ids and malformed ids, plus every non-published state → identical 404 bytes. A basic user gets 403 before any lookup.
- **P-15:** forged query parameters and headers; a companion calling `/api/mod/*` is refused.
- **P-04 extended:** a manager cannot see another recipient's orders via discovery.
- **OD-9:** revoking 李女士 hides `o-li-1`.
- **Live changes:** edit → held hides the order; approve → it appears; close → it disappears.
- **Expiry:** expired orders are hidden, using an injected `now`.
- **Leak scan** (§5).
- **List/map consistency** for every filter combination.
- **Profiles:** hidden on ineligibility or pause; visible to the owner.
- **No writes:** POST, PATCH and DELETE on discovery → 404 or 405.
- **C03 description cases** (§5.1, including the characterization test).
- **Migration and rollback:** v3→v4 (verified backup, row preservation, `foreign_key_check`); the v1 and v2 chains; reset restores profiles and refs; rollback compatibility.

**E2E (zh-CN and en; 375 and 1280 px):**
- Companion list/map toggle shows identical refs.
- Filter, then open C03.
- Requester directory and profile.
- Denied or locked states for 小林 and 赵老师.
- An order disappears live after the requester edits it into `held`.
- Screenshots in `docs/engineering/m04-screenshots/`.
- An `@smoke` subset for the Windows CI job.

**Regression:**
- All M01–M03 tests pass, except the bounded baseline edits (§7).
- No new dependencies. The no-network test stays.

## 12. Implementation batches (each batch needs separate owner authorization; one commit per task)

| Batch | Task | Content |
|---|---|---|
| 1 | T0 | Docs: record the authorization and the approved ODs |
| 1 | T1 | Domain: `discovery.ts`, profile rules, projection builders as pure functions, unit tests |
| 1 | T2 | Store: fixture-v4, `order_refs`, `companion_profiles`, v3→v4 upgrade and chain, reset, migration and rollback tests, bounded baseline edits |
| 2 | T3 | Discovery APIs, integration and leak tests |
| 2 | T4 | Companion profile APIs (PATCH only if OD-M4-8 is approved), integration tests |
| 3 | T5 | UI: C01/C02/C03/C05, role-aware 发现, i18n, E02 hint |
| 3 | T6 | Playwright tests and screenshots |
| 3 | T7 | Report, security notes, AI-assisted `/code-review` and `/security-review` with their limits stated, Windows checklist |

## 13. Acceptance criteria and proposed Windows checks

| AC | Criterion |
|---|---|
| AC1 | For the same filters, map and list return the same refs |
| AC2 | Only district-level location appears; no address or coordinate exists |
| AC3 | The §8 matrix holds via direct API calls, not only via the UI |
| AC4 | Unauthorized and nonexistent detail lookups get identical 404s |
| AC5 | No recipient or requester identity in any discovery or profile response. The description follows the OD-M4-4 boundary, with the residual limitation documented. |
| AC6 | Profile rate labelled 示例金额 / 非确认预约; no booking or write is possible |
| AC7 | M03 state changes and OD-9 revocation are reflected live |
| AC8 | Migration, reset and rollback are verified |
| AC9 | Bilingual at 375 and 1280 px, with the banner and the 模拟 / 示例 labels |
| AC10 | M01–M03 regression passes; CI passes on all three jobs |

**Proposed owner-operated Windows checks (isolated sandbox only):**

| Check | What the owner verifies |
|---|---|
| W1 | The sandbox migration to fixture-v4 preserves the data |
| W2 | Companion list and map |
| W3 | Filters |
| W4 | C03 masking and the description label |
| W5 | Requester profile directory |
| W6 | Basic member and moderator are denied |
| W7 | A companion made ineligible via the operator mock is denied |
| W8 | Revoking the manager hides the order |
| W9 | Reset restores the baseline |
| W10 | Both languages at both viewports |

## 14. Owner decisions (all PROPOSED; ⚑ = flagged for explicit owner review)

| OD | Question | Recommendation (PROPOSED) |
|---|---|---|
| OD-M4-1 | Scope | Read-only C01/C02/C03/C05 discovery and profiles, as in §2–3. No applications. |
| OD-M4-2 | Schema change | fixture-v4 with `companion_profiles` and `order_refs`, plus a verified migration chain. |
| OD-M4-3 | Order identifiers shown to companions | Opaque `l-` refs (seeded ids reveal requester surnames). |
| OD-M4-4 | Free-text description | C03 detail only, labelled unverified; E02 hint copy change; vetted fixture texts; characterization test; residual limitation recorded (§5.1). Alternative: exclude it entirely. |
| OD-M4-5 | Past-dated orders | Hide them. |
| OD-M4-6 | Viewer's own-side orders | Exclude them. |
| OD-M4-7 | Who browses profiles | Requester capability **and** at least one actable recipient. |
| **OD-M4-8 ⚑** | Companion profile editing | Minimal structured edit (rate, activities, availability, areas, listed/paused, headline with contact guard), **or** read-only seeded profiles for a smaller scope. Owner choice. |
| OD-M4-9 | "Apply" / "direct request" | Visible, non-operative ("下一阶段开放"); no endpoint. |
| OD-M4-10 | Favorites (PR-004) | Defer to M10. |
| OD-M4-11 | `errand` on profiles | Excluded until the M05 review path exists. |
| OD-M4-12 | Rate unit and range | ¥ per hour, ¥20–¥200 in whole yuan, labelled 示例金额. Not commercial policy; PR-037 untouched. |
| **OD-M4-13 ⚑** | Extra seeded published orders | Add three (Chaoyang, Dongcheng, Fengtai) for existing requesters, with vetted descriptions and bounded test edits. Includes the owner's view on rewording `o-li-1` (§5.1). |
| **OD-M4-14 ⚑** | Independent human review for M04 | **Owner decision required.** CR-003 and CR-004 do not extend to M04, so nothing is waived by default. Options: (a) mandatory, per the original M00 D4; (b) a new, explicit CR making it optional for M04 only. |
| OD-M4-15 | Requester-side visibility indicator | Include it; it uses the same predicate. |
| OD-M4-16 | Filter set | Category, area, place type and date range. No price or duration filters. |

## 15. Major risks

| Risk | Mitigation |
|---|---|
| List and map drift apart | One response and one array; consistency tests |
| A description reveals identity | Boundary in §5.1; no claim of complete anonymity; residual limitation recorded |
| Small per-district counts are identifying | District granularity only; synthetic data; documented |
| Date-based expiry makes fixtures stale | Injected `now`; fixed e2e clock; documented limitation |
| The migration reaches the owner's database | Sandbox only; separate authorization required |
| Scope creeps into M05 | No write endpoints; negative tests |
| AI reviews are not exhaustive | Limits stated; human review per OD-M4-14 |

---

**Gate:** this document stops at the M04 design-approval gate. **No implementation batch is authorized.**
