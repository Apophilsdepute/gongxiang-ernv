# M09 Batch 2 report — server (AUTH-M09-B2)

**Status (2026-12-03, Beijing time): T0 COMPLETE. IMPLEMENTATION IN PROGRESS. NOT ACCEPTED.** ACC-M09-B2 is a separate owner decision. CR-011: independent human review not performed.

## 0. T0 checkpoint

### 0.1 Records
- ACC-M09-B1 and AUTH-M09-B2 are recorded in `docs/master/09_DECISION_LOG.md` §9.3a and §9.4, and in the status paragraphs of `CLAUDE.md`, `START_HERE.md` and `docs/master/08_ROADMAP_OPEN_ITEMS.md`.
- Both cancelled Batch 1 runs are recorded as cancelled by the concurrency rule (superseded, not failed): `47109103895` (`be83aff`) and `47107865648`.
- From this batch on, no commit is pushed while a preceding mandatory CI run is active. The T0 commit is therefore kept local and pushed together with the implementation, so one push produces one CI run.

### 0.2 Baseline
| Item | Result |
|---|---|
| Branch head | `c623ac4` (`c623ac4fa0ec87ea243f6288f009e5b058559ef2`) = `origin/claude/focused-pasteur-d3l5iw`; working tree clean |
| `main` | `614c7d1` (`614c7d159b7413500b6be8fc5b458038d6d249d3`), unchanged |
| Typecheck | passed |
| Vitest | 2272/2272 |

### 0.3 Allowlist (`M09_PLAN.md` §I.1, Batch 2)
- **New:** `src/store/community.ts`, `src/store/media-auth.ts`, `src/store/notification-center.ts`; `src/server/operator-generation.ts`; `src/server/routes/community.ts`, `media.ts`, `media-auth.ts`, `mod-community.ts`, `notification-center.ts`, `ops-media.ts`; `tests/integration/m09-*.test.ts`; `tests/support/m09-race-worker.ts`, and additive helpers in the existing M09-only support file `tests/support/m09.ts` (created in Batch 1, not an accepted M01–M08 file).
- **Modified:** `src/server/app.ts` (mount lines only). The OPS sub-router is mounted from `app.ts` under the existing demo-mode condition, so `src/server/routes/ops.ts` stays unchanged.
- **Not modified:** `routes/messages.ts` (`liveIdentity` is imported), `store/messaging.ts`, `store/notifications.ts`, `store/visits.ts`; the fixture-v9 schema, seeds, migration and reset; every accepted test; dependencies, workflows, timeouts and SQLite settings.

### 0.4 T0 checks
- **Accepted tests.** The accepted static scans that read `src/` (`repo-hygiene.test.ts`, the M07/M08 no-network and compatibility scans) look at fixed files or at patterns the Batch 2 files will not contain (no `fetch(`, `.request(`, network modules, `maintenance_lock`, listing-context builders). No accepted test enumerates `/api` routes. The new mounts (`/api/community`, `/api/media`, `/api/media-authorizations`, `/api/mod/community`, `/api/me/notification-center`, `/api/ops/media-authorizations`) are not shadowed by an existing route. **No accepted-test adaptation is required.** Any accepted failure found later is reported, not adapted.
- **Architecture.** The binding requirements fit the approved design without a new decision:
  - *Creation-transaction completeness:* each grant and each post revision is checked inside its own `BEGIN IMMEDIATE` transaction (pin count = `asset_count`; media rows = `media_count`) before COMMIT; the open-time coherence rules stay a second line.
  - *Notification target state:* enforced in the store inside the event's transaction (`content_held` only while the target is `held_review`; `post_liked` only for an active like; `post_media_withdrawn` only for a visible or held post). The accepted fixture-v9 triggers are not changed.
  - *Live media authorization:* one store predicate, used by every projection and by the media route, including `?mod=` evidence (final clarification 4).
- **Decision:** proceed directly to implementation (AUTH-M09-B2).
