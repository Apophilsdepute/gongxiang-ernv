# M04 security notes (2026-11-20)

These notes describe M04's security model, review results and known limits. The M01–M03 notes still apply:
- `M01_SECURITY_NOTES.md`
- `M02_SECURITY_NOTES.md`
- `M03_SECURITY_NOTES.md`

**Current acceptance:** M04 Batch 3 and whole milestone FORMALLY ACCEPTED by the owner on 2026-11-20 (ACC-M04-B3, ACC-M04), tested code `6e2b922`, owner-reported isolated Windows W1–W10 PASS, CI `44597265641` 3/3 green. No independent human review (optional under M04-only CR-005); no security certification or production-readiness claim. All documented residual limitations acknowledged. PR, merge, deployment, M05+ and original Windows M02 installation/database/backups not authorized.

**Historical pre-acceptance status (superseded):**
- **Batch 1** (ACC-M04-B1) and **Batch 2** (ACC-M04-B2) are formally accepted.
- **Batch 3 (T5–T7)** is implemented under AUTH-M04-B3 and **awaits owner review**.
- **M04 as a whole is NOT accepted.**
- This is **not** a security certification. The reviews below were **AI-assisted** (Claude Code). **No independent human review has been performed**; CR-005 makes it optional for M04 only.

## 1. What M04 protects, and how

| Asset | Control | Tests |
|---|---|---|
| Who may browse orders | **Server:** `canBrowseOrders` (currently eligible companion), recomputed from the database on every request. It runs before query parsing and before any record lookup, and returns 403 `companion_not_eligible`. The operator flag and the moderator grant give nothing. | `discover-api.test.ts`, `discovery.test.ts`, `m04.spec.ts` (locked state, loss of eligibility on an open list) |
| Which orders are discoverable | Per request: published; the requester can still act for the recipient (M03 OD-9); the schedule is still open (Beijing time, final-day band end); the viewer is not on the requesting side (`relationTo`). | `discovery.test.ts`, `discover-api.test.ts`, `store-v4.test.ts`, `m04.spec.ts` (live disappearance) |
| Existence of hidden orders | Opaque `l-` refs, not order ids. Unknown, malformed, draft, held, rejected, closed, expired, own-side and authority-lost refs all return a **byte-identical** 404 (status, body and headers). A refused viewer gets 403 before any lookup, so the answer is identical for real and fake refs. | `discover-api.test.ts` (fingerprint comparisons) |
| Order privacy (OD-M4-4, AC5) | `discoveryCard` and `discoveryDetail` are field-by-field allowlists. They contain **no description**, order, requester or recipient id or name, recipient area label, screening or moderation data, or timestamps. The C03 screen has no field for any of these. | key-set tests; response and page-text leak scans in `discover-api.test.ts`, `store-v4.test.ts` and `m04.spec.ts` (including an injected identifying description) |
| List = map (AC1) | The district buckets are computed from the same filtered array as the list. The C02 screen draws counts and cards from the same response. | `discovery.test.ts`, `discover-api.test.ts` (21 filter combinations), `m04.spec.ts` (per district against the API) |
| Who may browse profiles (OD-M4-7) | `canBrowseCompanions`: requester capability plus at least one recipient the viewer can currently act for. Checked before lookup; otherwise 403 `requester_not_eligible`. | `companions-api.test.ts`, `companions.test.ts`, `m04.spec.ts` |
| Profile identity | Only the vetted `public_alias` is shown. It is enforced to differ from the persona name in the domain (`parseProfileRow`) **and** in the database (insert trigger). It never includes the persona id or name, age, status or evidence. | `companions-api.test.ts`, `store-v4.test.ts`, `m04.spec.ts` |
| Profiles are read-only (OD-M4-8) | There is no write route; a database trigger refuses any `UPDATE`. The owner view is display-only with no input controls. | `companions-api.test.ts` (wrong methods), `store-v4.test.ts`, `m04.spec.ts` (own profile has no enabled control) |
| No M05 actions | "Apply" and "Request a booking" are `<button disabled>` with no handler and no link. A dispatched click sends no request. | `m04-client.test.ts`, `m04.spec.ts` |
| Strict input | Unknown, forged, repeated, empty or out-of-catalog query parameters → 400; unknown keys are never echoed. Single-record routes accept no query. The client sends only catalog values and never an inverted date range. | `discover-api.test.ts`, `companions-api.test.ts`, `m04-client.test.ts`, `m04.spec.ts` |
| Fixture-v4 migration | Verified `VACUUM INTO` backup; fingerprint re-check under lock; check inside the transaction that every existing row is unchanged; abort on an id conflict; M03 code refuses v4, so restoring the v3 backup is a clean rollback. | `migration-v4.test.ts`; manual cross-version rehearsal (Batch 1 report §5) |
| Transport and session | The new routes inherit the Host allowlist (421), CSP, `no-store`, `X-Demo-Epoch`, the 16 KB limit, same-origin JSON and session middleware. | `discover-api.test.ts`, `companions-api.test.ts` (headers, Host) |
| Requester visibility indicator (OD-M4-15) | `discoverable` boolean on the requester projection only, computed with `isListable()`; companion projections unchanged. | `order-discoverable.test.ts`, `m04.spec.ts` |
| Client rendering | No `dangerouslySetInnerHTML`, `innerHTML` or `eval`. Ids pass `ID_RE` before being used in fetch URLs or links. The static SVG map makes no network request; the e2e `external` fixture fails any outbound request. | `m04-client.test.ts`, `m04.spec.ts` |

## 2. Review results (AI-assisted)

### `/code-review` (high effort)
- **Scope:** Batch 3, `4c1e921..99991ef`.
- **Seven findings:**

| # | Severity | Finding | Outcome |
|---|---|---|---|
| 1 | important | After a filter change, the previous filter's results stayed on screen (`useLive` keeps its last state when the path changes) | **FIXED** in `0c79c95`: each request path renders in its own keyed component |
| 2 | nit | A short-lived 403 can leave an open list locked even after eligibility returns | **NOT FIXED**: limitation B3-L2 |
| 3 | nit | The OD-M4-15 requester visibility indicator is not implemented | **IMPLEMENTED after owner approval** (B3-O1, `6e2b922`): additive boolean `discoverable` on the requester's own-order projection, computed with the unchanged `isListable()` |
| 4 | nit | Filters and the map view are lost after visiting C03 | **NOT FIXED**: limitation B3-L3 |
| 5 | nit | The 发现 tab was not highlighted on C03/C05 | **FIXED** in `0c79c95` |
| 6 | nit | A 401 on a list did not refresh the app session | **FIXED** in `0c79c95` |
| 7 | nit | Misleading e2e comment | **FIXED** in `0c79c95` |

### `/security-review`
- **Method:** Claude Code `security-review` skill, carried out by one read-only general-purpose subagent.
- **Scope:** `git diff origin/HEAD... -- src`, i.e. **all of M04** against `main` through `0c79c95` (25 files).
- **Result: no findings at confidence ≥ 8.**
- **Notes below the threshold:**
  - Seeded refs are fixed in the source (they grant nothing).
  - Table-name interpolation in the upgrade code reads only the local `sqlite_master`, never a request.
  - Existing published v3 orders become discoverable after the upgrade (by design).
- **Areas ruled out:** actor source; gate-before-lookup; 404 identity; own-side; profile owner shortcut; projection allowlists; SQL parameterization; `randomBytes`; middleware inheritance; client sinks and id handling; migration and reset ordering.
- **Limit of this result:** the confidence ≥ 8 threshold filters out lower-confidence candidates by design, and the reviewer checked only the listed areas. This is not a guarantee.

## 3. Residual limits (local classroom demo)

| # | Limit | Status |
|---|---|---|
| B1-L1…B1-L4, B2-L1…B2-L3 | Accepted in ACC-M04-B1 / ACC-M04-B2 (real-clock expiry, descriptions still stored, small district counts, literal alias check, "stopped being available" is observable, O(n) list, pause only from fixture). | Unchanged |
| B2-L4 | No UI | **Resolved by Batch 3** (screens and browser privacy checks) |
| B3-L1 | Re-logging in through the API while a screen is still polling can lose the new operator session: login rotates the session id, and a late poll carrying the old cookie receives a fresh guest session. This is pre-existing M01 session behaviour, not new in M04. It surfaced only in a test helper; normal use goes through the D00 screen. | Documented; test helper leaves the page before switching |
| B3-L2 | Code-review finding 2: a short-lived 403 can leave an open list locked until the user navigates. | Unresolved |
| B3-L3 | Code-review finding 4: filters and the list/map choice reset after opening C03 and going back. | Unresolved (UX) |
| B3-L4 | As in M03 L7: an open screen may show already-received data for up to ~3 s after access is lost. The server refuses immediately. | As M03 |
| B3-L5 | Full-page screenshots show the sticky tab bar and the floating operator pill mid-image (same as M03 L5). | Screenshot artifact |
| B3-L6 | A real phone keyboard and a real projector were not tested (M03 L8; M01 AC8 still pending). | Unchanged |
| B3-O1 | OD-M4-15 indicator | **Resolved** in `6e2b922` (owner-approved). Exposure check: the field is a boolean about the requester's **own**, already-readable order. It is computed from data the requester's own authorization already covers, adds nothing to companion projections, and is absent from every response another persona can obtain (identical 404s, tested). It never states that anyone viewed the order. |

M03 L1–L11 are unchanged. This is a demo-level review; it does not claim that the app is secure, compliant or production-ready.
