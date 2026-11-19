# 共享儿女 — M04 Implementation Plan (Revision 2, APPROVED DESIGN)

**Milestone:** M04: Restricted list/map discovery and companion profiles.

**CURRENT M04 ACCEPTANCE (2026-11-20, Beijing time):** Owner formally accepted Batch 3 (ACC-M04-B3) and whole M04 (ACC-M04) at **tested code `6e2b922`**. Owner-operated isolated Windows **W1–W10 all PASSED (owner-reported)**, CI `44597265641` at tested code **3/3 green** (847 unit/integration, 158 browser); B3-O1 requester indicator resolved. Historical authorization/acceptance paragraphs below remain as originally recorded, but their former "not accepted" status is superseded. All documented B1/B2/B3 and inherited earlier limitations acknowledged; M01 AC8 physical projector test pending; optional M04-only independent human review not performed (CR-005). **Only acceptance documentation authorized—no PR, merge, deployment, M05+, or original Windows M02 installation/database/external-backup operation.**
**Screens:** C01, C02, C03, C05.
**PRs:** PR-004–008, PR-018, PR-020, PR-022–023, PR-033.

**Status (updated 2026-11-20, Beijing time):**
- **DESIGN APPROVED; BATCH 1 (T0–T2) FORMALLY ACCEPTED. M04 AS A WHOLE NOT YET ACCEPTED.** Project owner explicitly approved all OD-M4-1…OD-M4-16 decisions in §14 (OD-M4-ALL), including selected alternatives and privacy/date/UX refinements.
- **CR-005 APPROVED FOR M04 ONLY:** independent human review is recommended, not required for M04 milestone acceptance. All automated negative/security/regression tests, passing Linux/Windows CI, AI-assisted code/security review with limitations, owner-operated Windows acceptance, and explicit final owner sign-off remain required.
- This Revision 2 supersedes Revision 1 proposal `d237ea1850f17c020b0996057d43b476dbbc9ee6`; it documents decisions only.
- **AUTH-M04-B1 (2026-11-19):** Batch 1 (T0–T2) was authorized and implemented; **ACC-M04-B1 (2026-11-20): FORMALLY ACCEPTED** at tested code `f0b42e4` and pre-acceptance report `df96abf`, deviations D1–D4 approved, unresolved B1-L1–B1-L5 accepted. **AUTH-M04-B2 (2026-11-20): Batch 2 (T3–T4) authorized, implemented and FORMALLY ACCEPTED on 2026-11-20** (ACC-M04-B2; tested code `ccebaf8`, report `43ce611`, CI `44574663852` 3/3 PASS); clarifications B2-C1–B2-C4 approved and unresolved limitations B2-L1–B2-L4 acknowledged. **Batch 3 T5–T7, PR, merge, deployment and original Windows database/backup operations remain NOT AUTHORIZED.**
- **AUTH-M04-B3 (2026-11-20):** Batch 3 (T5–T7) AUTHORIZED, in progress, **not accepted**; M04 milestone not accepted. PR, merge, deployment, M05 and original Windows database/backup operations remain NOT AUTHORIZED.
- Original Windows M02 installation and its external backup stay untouched; M01 AC8 classroom projector check is pending.

**Baseline:**
- `main` at `0adb0dc`.
- M03 FORMALLY ACCEPTED (ACC-M03; tested code `4b0142d`) and MERGED via PR #6 (`0de9318`; MERGE-M03).
- M03 limitations L1–L11 remain accepted and unresolved.

**Authority:**
- Confirmed PRs and later owner-approved clarifications (CR-001…CR-005, OD-M4-ALL, and ACC/MERGE records in `docs/master/09_DECISION_LOG.md`) are authoritative.
- Design documents (`docs/design/*`) remain proposals where not expressly owner-approved.
- CR-003 applies only to M02; CR-004 only to M03; **CR-005 only to M04**, never automatically to M05+.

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

## 2. Requirement mapping and precise scope (APPROVED DESIGN)

| PR | Confirmed decision (short) | M04 treatment |
|---|---|---|
| PR-020 | Switchable map/list with the same filters and approximate locations | One server query feeds both the C01 list and the C02 schematic map, so they return the same ids by construction. District-level areas only. |
| PR-022 | Only approved companions browse detailed orders and the map; requesters access their own orders | Only currently eligible companions can call the discovery endpoints. Requesters keep using the M03 own-order screens. |
| PR-023 | Reveal private recipient and meeting details only when necessary, after authorized confirmation | C01/C02 **and C03** expose structured fields only, without requester/recipient identity, raw order description, or address (meeting details are M06). |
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

## 4. Discoverability rule (APPROVED DESIGN; pure function in `src/domain/discovery.ts`)

`isDiscoverable(order, ctx, now)` is true only if **all** of these hold:

1. `order.status === 'published'`.
2. **The requester still has authority** (M03 OD-9), re-checked on every request: `canActForRecipient(requester, recipient, auths)`. This means an active, verified requester and, for a manager, an active authorization.
3. **The schedule still has availability** (OD-M4-5, Asia/Shanghai):
   - fixed: `fixed_start > now`;
   - flexible: if `window_to > today` it remains available; if `window_to < today` it is expired; on the final day (`window_to === today`), it remains available only until the selected **`WINDOW_BANDS` morning/afternoon end time**, exclusive. Exact band-end time is expired. Use an injected clock and test Beijing-local boundaries.
4. **The viewer is not on the requesting side** (OD-M4-6): the viewer is not the requester, and `canReadRecipient(viewer, recipient)` is false.

**Viewer gate:** `canBrowseOrders(actor) = capabilitiesOf(actor).companion`.

**Never discoverable:** `draft`, `held` (either severity), `rejected`, `closed`.

## 5. Privacy-safe projections (APPROVED DESIGN; explicit field allowlists with key-set tests)

| Projection | Fields | Explicitly excluded |
|---|---|---|
| `discoveryCard` (C01, C02) | `ref`; `category`; `duration_min`; `price_fen` with `price_kind`; `schedule_kind`; `fixed_start` or `window_from`/`window_to`/`window_band`; `place_type`; `city_code`; `area_code` | order id; revision; requester and recipient ids, names and relation; `recipient_profiles.approx_area`; **description**; screening and moderation data; timestamps |
| `discoveryDetail` (C03) | structured card fields only; **no raw free text** | same exclusions as cards **including `orders.description`** |
| `areaBuckets` (C02) | `[{area_code, count, refs[]}]`, computed from **the same filtered array** as `items` | coordinates or any position inside a district |
| `profileCard` / `profileDetail` (C05) | `profile_id`; `display_name` mapped from a distinct vetted `companion_profiles.public_alias`, **never** `personas.display_name`; vetted fictional `headline`; `activities[]`; `rate_fen` with `rate_unit` and `price_kind`; `availability[]` (enum values); `service_areas[]`; `eligibility` badge (derived, §7) | underlying persona id/name; requester/recipient ids/names; age; account status or reason; verification evidence refs; contact details |
| `ownProfile` (owner) | the detail fields, plus `listing_status`, `revision`, and the computed `visible_to_requesters` | evidence refs |

**Opaque listing references (OD-M4-3):**
- Seeded order ids reveal the requester's surname, for example `o-wang-1`.
- Companions therefore see only a `ref` (`l-` + 16 hex). It is stored in a new `order_refs` table, created together with the order in `createOrderDraft`, and backfilled with fixed, non-semantic constants for the seeded orders.
- A `ref` is not an access token. Access is re-checked on every request.

**Leak tests:** assert exact projection key sets; scan discovery and profile response bodies for underlying `p-`, `r-`, `o-` IDs, original persona display names, private requester/recipient names, `approx_area`, `evidence_ref`, exact address/contact/coordinate keys and **any raw `orders.description`**. Distinguish an intentionally approved fictional **public companion alias** from private identity: only profile projections may contain vetted `public_alias` text; allowlist the specific fields rather than blanket-exempting all names. Seed aliases must differ from `personas.display_name`.

### 5.1 Free-text description: structured-only privacy boundary (OD-M4-4 — APPROVED)

- **No `orders.description` in any M04 discovery response**, including list/card, schematic map, buckets and C03 detail. Only structured allowlisted fields may be disclosed to companions. This also applies to requester-entered names or sensitive hints that the M03 pattern guard fails to detect.
- The existing M03 `containsContactInfo` remains a limited contact-pattern heuristic, **not** a name or anonymity guarantee. No new name-detection heuristic is proposed. The M03 owner-facing order APIs continue behaving as accepted.
- **Do not add a misleading E02 hint suggesting that descriptions will be shown to companions**, because that disclosure was rejected.
- Vet descriptions of the three additional fictional published fixture-v4 orders for names, relationships, addresses, landmarks, contact and medical details even though M04 hides them.
- Preserve all existing M03 order content. In particular, `o-li-1` can retain its reference to the requester's mother because its description will not be visible in M04 discovery; no unrelated M03 fixture rewrite is authorized.
- Tests: strict key sets; inject an order description like "我母亲姓张", confirm its key and literal value are absent from **every** M04 discovery API response (including C03) and rendered UI. Maintain M03 regression tests. AC5 applies to M04 projection privacy, **not** production-grade anonymity of all stored data.

## 6. API design (APPROVED DESIGN)

| Method / path | Authorized actor | Response / restrictions |
|---|---|---|
| `GET /api/discover/orders?category=&area=&place=&from=&to=` | eligible companion | `{items,areas,total}` from a single filtered set; 401 if no persona; 403 if not companion eligible; 400 for unknown/forged filters |
| `GET /api/discover/orders/:ref` | eligible companion | **Structured-only** detail without description. Byte-identical 404 for unknown, malformed, draft/held/rejected/closed/expired, own-side or authority-lost order; 403 for ineligible viewer before lookup |
| `GET /api/companions?activity=&area=` | eligible requester with ≥1 recipient they may act for | Listed, currently eligible profiles only; 401/403 and 400 on forged filters |
| `GET /api/companions/:profileId` | eligible requester, or profile owner | Vetted public alias and structured profile; same 404 for unavailable or nonexistent profile except permitted owner |
| `GET /api/me/companion-profile` | profile owner | **Read-only** own profile, with immutable seeded listing status; 404 if nonexistent |

**OD-M4-8: NO profile editing in M04.** No `PATCH`, `POST` or `DELETE` profile route, no edit UI, no profile-update audit event or revision-write API. Any future edit feature needs a separately authorized milestone/change.

- `GET /api/me` includes server-derived `discovery: {orders:boolean,companions:boolean}` for client navigation; server checks remain authoritative.
- Wrong-method discovery/profile writes return 404/405 and create no data; reads produce no audit event.
- Preserve M01–M03 Host allowlist, CSP, no-store, 16 KB limit, epoch, same-origin protections and database-based authorization on every request.
- Profile output must expose **only** a separately curated public alias, never underlying `personas.display_name` or `persona_id`.

## 7. Data model: fixture-v4 (APPROVED DESIGN; OD-M4-2)

New tables are fixture tables: foreign keys `NO ACTION`, listed in `FIXTURE_TABLES`, and reset children first.

| Table | Columns / constraints |
|---|---|
| `companion_profiles` | `id` PK (`cp-<name>` in the fixture, `cp-` + 16 hex at runtime); `persona_id` UNIQUE → personas (store enforces `kind='account'`); **`public_alias`** TEXT (separately vetted, public fictional nickname distinct from underlying persona display_name); vetted `headline` TEXT ≤ 80 characters; `activities` JSON array ⊆ pass categories, `errand` excluded (OD-M4-11); `rate_fen` INTEGER CHECK 2000–20000, whole yuan; `rate_unit` CHECK ∈ {`per_hour`} (OD-M4-12); `availability` JSON array ⊆ {`weekday_morning`,`weekday_afternoon`,`weekend_morning`,`weekend_afternoon`}; `service_areas` JSON array ⊆ `AREA_CODES`; `listing_status` CHECK ∈ {`listed`,`paused`}; seeded `updated_at` only; no owner-edit revision path in M04 |
| `order_refs` | `order_id` PK → orders; `ref` UNIQUE, format `^l-[0-9a-f]{16}$` |

**Eligibility is never stored.** The profile badge and visibility are derived from `capabilitiesOf` on every request.

**Seed** (constant timestamps, deterministic checksum):

| Profile | Activities | Rate | Areas | Availability | Status |
|---|---|---|---|---|---|
| `cp-chen` (underlying 小陈; **public alias 晨光同学**) | smartphone, chat, reading | ¥60/h | Haidian, Xicheng | weekday afternoons | listed |
| `cp-zhou` (underlying 小周; **public alias 星河同学**) | mahjong, park_walk, chat | ¥50/h | Chaoyang, Dongcheng | weekends | listed |

- `order_refs` gets fixed refs for every seeded order.
- **Approved (OD-M4-13):** exactly three additional **published** fictional orders for the existing authorized requesters, across Chaoyang, Dongcheng and Fengtai, with vetted synthetic descriptions and demonstration-appropriate schedules. They augment, never replace or rewrite, all existing M03 orders. List every bounded regression/fixture-count adjustment in the future batch report.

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

## 8. Role and record-level permission boundaries (APPROVED DESIGN)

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

## 9. Interactions with existing M03 orders (APPROVED DESIGN)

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

**M03 code touched (minimal, only after later implementation authorization):**
- Add an opaque `order_refs` row atomically in `createOrderDraft`.
- Add vetted fixture-v4 records without rewriting existing M03 data.
- Add the **approved** requester-side "对已认证陪伴者可见（仅大致区域）" indicator (OD-M4-15) using the same discoverability rule; it does **not** imply description disclosure.
- No E02 description-disclosure hint, no profile edit code, and no changes to M03 screening/moderation.

**Unchanged:** screening, moderation, state transitions, the requester and moderator projections, and M03 limitations L1–L11, which remain accepted and unresolved. L1 (author-only conflict of interest) is not touched.

## 10. Bilingual, responsive and accessible UI (APPROVED DESIGN)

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
- Structured fields only, **no raw order description**, name or address.
- The line "接受预约前不会显示长者姓名与地址".
- "申请" is genuinely **disabled** (pointer and keyboard), visibly labelled "将在 M05 阶段开放" / "Available in M05". It issues no network call.

**C05 profile:**
- Curated fictional **public alias** distinct from the stored persona name, 模拟认证 badge, vetted headline, activities, "参考价 ¥60/小时 · 示例金额 · 非确认预约", availability and areas.
- "发起预约请求" is genuinely **disabled** and labelled M05; no action or endpoint.
- Own profile view is **read-only**, showing immutable seeded listing status and derived eligibility; no edit form.

**General:**
- `useLive` on C01, C03 and C05.
- Touch targets ≥ 44 px.
- Usable at 375 px and on a 1280 px projector layout.
- Every interface string lives in `i18n.ts` (zh and en). Fictional text is not translated.
- 演示环境 banner on every screen.

## 11. Tests (APPROVED ACCEPTANCE PLAN; NOT EXECUTED)

**Unit:**
- `isDiscoverable` truth table: status × requester authority × date × own-side.
- Projection key-set snapshots.
- Filter parser: unknown or forged keys → 400.
- Bucket/list invariant: union of bucket refs = item refs; counts sum to the total.
- Fixture/profile validation: vetted public aliases distinct from underlying persona names, rate range, enums, `errand` excluded, and contact-free seeded headlines.
- Ref and id format disjointness.
- Three new fixture descriptions vetted (§5.1), even though they are never disclosed through discovery.

**Integration:**
- The full §8 matrix.
- **P-01:** guessed refs, raw order ids and malformed ids, plus every non-published state → identical 404 bytes. A basic user gets 403 before any lookup.
- **P-15:** forged query parameters and headers; a companion calling `/api/mod/*` is refused.
- **P-04 extended:** a manager cannot see another recipient's orders via discovery.
- **OD-9:** revoking 李女士 hides `o-li-1`.
- **Live changes:** edit → held hides the order; approve → it appears; close → it disappears.
- **Expiry:** inject Beijing-local `now`; test fixed and flexible expiry before/at/after the actual morning/afternoon `WINDOW_BANDS` end on the final day.
- **Leak scan** (§5): include details, profiles and serialized UI; exclude every raw order description and all private persona/recipient identities; allow only explicitly approved companion public aliases.
- **List/map consistency** for every filter combination.
- **Profiles:** hidden on ineligibility or pause; visible to the owner.
- **No writes:** POST, PATCH and DELETE on discovery → 404 or 405.
- **C03 description exclusion:** injected requester-typed names/relationship hints never appear in discovery detail or list/map responses.
- **Migration and rollback:** v3→v4 (verified backup, row preservation, `foreign_key_check`); the v1 and v2 chains; reset restores profiles and refs; rollback compatibility.

**E2E (zh-CN and en; 375 and 1280 px):**
- Companion list/map toggle shows identical refs.
- Filter, then open C03.
- Requester directory and profile.
- Denied or locked states for 小林 and 赵老师.
- An order disappears live after the requester edits it into `held`.
- Screenshots in `docs/engineering/m04-screenshots/`, including disabled M05 buttons and read-only profile owner view.
- An `@smoke` subset for the Windows CI job.

**Regression:**
- All M01–M03 tests pass, except the bounded baseline edits (§7).
- No new dependencies. The no-network test stays.

## 12. Implementation batches (each batch needs separate owner authorization; one commit per task)

| Batch | Task | Content |
|---|---|---|
| 1 | T0 | Docs: record the authorization and the approved ODs |
| 1 | T1 | Domain: `discovery.ts`, profile rules, projection builders as pure functions, unit tests |
| 1 | T2 | Store: fixture-v4 with `order_refs`, read-only seeded `companion_profiles` and vetted public aliases, **three extra published orders**; v3→v4 verified upgrade/chain, reset and rollback tests, bounded baseline edits |
| 2 | T3 | Discovery APIs, integration and leak tests |
| 2 | T4 | Companion profile **GET-only** APIs and integration/privacy tests; no edit endpoint |
| 3 | T5 | UI: C01/C02/C03/C05, role-aware 发现, i18n, **disabled M05 entry controls**, own profile read-only, requester visibility indicator |
| 3 | T6 | Playwright tests and screenshots |
| 3 | T7 | Report, security notes, AI-assisted `/code-review` and `/security-review` with their limits stated, Windows checklist |

## 13. Approved acceptance criteria and Windows test plan (NOT EXECUTED)

| AC | Criterion |
|---|---|
| AC1 | For the same filters, map and list return the same refs |
| AC2 | Only district-level location appears; no address or coordinate exists |
| AC3 | The §8 matrix holds via direct API calls, not only via the UI |
| AC4 | Unauthorized and nonexistent detail lookups get identical 404s |
| AC5 | M04 discovery/card/map/**C03 detail** and profile responses contain **no protected requester/recipient identity and no raw order descriptions**; only vetted companion public aliases are intentionally visible on C05. |
| AC6 | Profile rates labelled 示例金额 / 非确认预约; M05 actions truly disabled; no booking or profile-edit write endpoint exists |
| AC7 | M03 state changes and OD-9 revocation are reflected live |
| AC8 | Migration, reset and rollback are verified |
| AC9 | Bilingual at 375 and 1280 px, with the banner and the 模拟 / 示例 labels |
| AC10 | M01–M03 regression passes; CI passes on all three jobs |

**Approved owner-operated Windows test plan (NOT PERFORMED; isolated sandbox only, requiring separate authorization):**

| Check | What the owner verifies |
|---|---|
| W1 | The sandbox migration to fixture-v4 preserves the data |
| W2 | Companion list and map |
| W3 | Filters |
| W4 | C03 masking and **no description**, even with an identifiable name typed into an M03 order; future apply action disabled |
| W5 | Requester directory and read-only profiles; only curated companion public aliases; M05 direct-request button disabled |
| W6 | Basic member and moderator are denied |
| W7 | A companion made ineligible via the operator mock is denied |
| W8 | Revoking the manager hides the order |
| W9 | Reset restores the baseline |
| W10 | Both languages at both viewports |

## 14. Owner decisions — all APPROVED (2026-11-19, Beijing time)

The project owner explicitly APPROVED OD-M4-1…OD-M4-16 for the **M04 design** (decision log `OD-M4-ALL`). This does **not** authorize implementing any batch or migrating any database.

| OD | Decision | APPROVED choice |
|---|---|---|
| OD-M4-1 | Scope | Read-only discovery C01/C02/C03 and read-only companion profiles C05. No applications. |
| OD-M4-2 | Database | fixture-v4: `companion_profiles` plus opaque `order_refs` and verified step-by-step backups. |
| OD-M4-3 | IDs | Companions see opaque `l-` refs rather than order IDs containing surnames. |
| OD-M4-4 | Descriptions | **Structured-only M04 discovery, including C03. Never disclose raw `orders.description`.** No special disclosure hint on E02. |
| OD-M4-5 | Expiry | Hide past fixed schedules and flexible orders after their final day's `WINDOW_BANDS` end. |
| OD-M4-6 | Own-side | Exclude the viewer's own requesting/recipient-side orders. |
| OD-M4-7 | Profile viewers | Verified requester with at least one recipient they may currently act for. |
| OD-M4-8 | Profile editing | **No editing in M04**; read-only seeded companion profiles. |
| OD-M4-9 | Future actions | C03/C05 M05 entry buttons visibly **disabled** and labelled M05, no endpoint or network effect. |
| OD-M4-10 | Favorites | Defer to M10 or separately approved later milestone. |
| OD-M4-11 | Errands | Exclude `errand` from profile activities pending the M05 review path. |
| OD-M4-12 | Reference rates | Whole-yuan ¥20–¥200/hour, clearly illustrative; PR-037 unaffected. |
| OD-M4-13 | Three extra orders | **Exactly three vetted fictional published orders** across Chaoyang, Dongcheng, Fengtai; preserve all M03 rows, including existing `o-li-1`. |
| OD-M4-14 | Independent review | **CR-005:** recommended but optional human review for M04 only; required CI, security/negative tests, AI-assisted review disclosure, Windows checks and final owner acceptance retained. |
| OD-M4-15 | Requester indicator | Show calculated visibility to verified companions (approximate district only, never raw description). |
| OD-M4-16 | Filters | Category, area, place type, date range; no price/duration filters in M04. |

**Approved refinements:** (a) `public_alias` explicitly separates approved fictional companion nicknames from underlying `personas.display_name`; allowlist only public aliases in C05; (b) flexible scheduling expires at the actual final-day morning/afternoon band end, not midnight; (c) no raw order descriptions in any M04 response or rendered discovery, and AC5 must state so; (d) M05 entry buttons are genuinely disabled and labelled.

**CR-005 evidence rules:** Independent human review is *recommended but not mandatory* for final M04 acceptance (fictional local-only classroom demo only), without relaxing permission/privacy/consent requirements, automated security and negative tests, Linux and Windows CI including browser smoke, AI-assisted code/security review (limitations clearly stated), owner-operated Windows W1–W10, or **explicit owner final M04 milestone sign-off**. This is not a claim that any review or test has run. This process change does **not** apply to M05 or later.

**Gate:** The design is approved. **Batch 1 T0–T2 is AUTHORIZED (AUTH-M04-B1)**; all later batches and any original Windows database operation remain NOT AUTHORIZED.

## 15. Major risks

| Risk | Mitigation |
|---|---|
| List and map drift apart | One response and one array; consistency tests |
| A description reveals identity | No raw `orders.description` in M04 projections, even C03; strict leak tests; M03 retains its separately documented heuristic limitation. |
| Small per-district counts are identifying | District granularity only; synthetic data; documented |
| Date-based expiry makes fixtures stale | Injected `now`; fixed e2e clock; documented limitation |
| The migration reaches the owner's database | Sandbox only; separate authorization required |
| Scope creeps into M05 | No write endpoints; negative tests |
| AI reviews are not exhaustive | CR-005 optional M04-only human review; automated security/negative tests, CI, AI-assisted review disclosure and owner sign-off remain mandatory. |

---

**Gate:** M04 design-approval gate PASSED (OD-M4-1…16; CR-005); **Batch 1 T0–T2 and Batch 2 T3–T4 formally accepted** (ACC-M04-B1, ACC-M04-B2). **M04 whole milestone remains incomplete; Batch 3 T5–T7 is NOT AUTHORIZED.** No PR/merge, deployment, or original Windows database/backup operation authorized.
