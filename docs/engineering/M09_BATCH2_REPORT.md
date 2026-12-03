# M09 Batch 2 report — server (AUTH-M09-B2)

**Status (2026-12-03, Beijing time): IMPLEMENTED AND VERIFIED; PRESENTED FOR ACC-M09-B2; NOT ACCEPTED.** ACC-M09-B2 is a separate owner decision. CR-011: independent human review not performed.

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

## 1. Implementation and evidence

### 1.1 Tested code
`2c641e3` (`2c641e3ba8c19647eab733fd523387e64ce7b51f`) on `claude/focused-pasteur-d3l5iw`. Commits: T0 `f674d58` (documentation), implementation `4946aa0`, review corrections `2c641e3`. `main` = `614c7d1` (unchanged). Files changed are exactly the §0.3 allowlist.

### 1.2 Scope delivered (`M09_PLAN.md` §I.1)
- **Community** (`/api/community`): feed (`all`/`following`, strict cursors), detail, comments with the §C.1 placeholder, member profiles (counts only), own posts, media options; create, edit, delete, like/unlike, comment/reply, delete comment, follow/unfollow, reports. One readability predicate (status, overlay, author visibility, live media) feeds every projection.
- **Media** (`/api/media/:id`): catalogue bytes only; `?post=`, `?compose=1`, `?mod=` each re-check live authorization; assets depicting nobody are always servable; every refusal is the same 404.
- **Media authorization** (`/api/media-authorizations`): recipient-self grant and revoke; protective manager withdrawal only while the M02 manager authorization is active; publisher view without grantor or recipient id. **OPS** (`/api/ops/media-authorizations`, demo mode only): accountless recipients, behind the new operator-generation guard (§D.1); responses carry `context`.
- **Moderation** (`/api/mod/community`): queue (protected categories first, conflicted items omitted), evidence, decisions with the §C.3 preconditions (live re-screen, live media, `finding_required`), report closure, actorless author notices.
- **Notification centre** (`/api/me/notification-center`): social list, services over S, summary (social, services, messaging counts, rewards 0), generation-bound mark-read. `GET /api/me/notifications` is unchanged.
- **Binding requirements:** pin sets and revision media verified complete inside the creation transaction; notifications written only in their target state; list and count from one projection; a re-grant never clears an overlay and revocation never changes moderation status; every mutation generation-bound and authorized inside `BEGIN IMMEDIATE`; in-memory rate limits (real clock, cleared on reset).

### 1.3 Tests
68 new (additive): `m09-community-api` 25, `m09-media-auth` 16, `m09-moderation` 14, `m09-notifications` 8, `m09-race` 5 (worker threads, explicit 60 s per-test budget). No accepted test changed; the 87 approved Batch 1 adaptations are preserved.

| Gate | Result |
|---|---|
| Typecheck, build | passed |
| Vitest (local, `2c641e3`) | **2340/2340** (2272 accepted + 68 new) |
| Race file repeated | 5/5 runs passed after correction M1 |
| Playwright | 376 accepted (CI; no client change) |
| Push CI | `47162782936` on `2c641e3`: passed, attempt 1 (§1.6) |

### 1.4 Review (one independent AI agent, code and security)
No Critical or High. Dispositions:

| # | Sev. | Finding | Disposition |
|---|---|---|---|
| M1 | Medium | `editPost` checked status before version: the edit-vs-decision race test failed intermittently | **Fixed** (version first); race file 5/5 |
| M2 | Medium | Comment delete without `expected_version` read the version outside the transaction | **Fixed** (required); regression test |
| M3 | Medium | A comment on an author-deleted post stayed moderatable and excerpted the deleted post | **Fixed** (not a target; deleted parent never excerpted); regression test |
| M4 | Medium | Moderators could read evidence and `?mod=` media of any non-deleted target | **Fixed** (held, reported or decided only, I-6); regression test |
| L1 | Low | Unlike was rate limited | **Fixed**; regression test |
| L2 | Low | Selected-scope grant replay ignored the asset list | **Fixed**; regression test |
| L3 | Low | Refused (422) attempts write an audit row before the rate check | **Accepted** under the §D error precedence (422 before 429); in-memory limits are L-M9-6 |
| L4 | Low | Revoke timestamp not floored | **Fixed** (≥ grant and the publisher's latest post update) |
| L5 | Low | `content_removed` lacked the reason category | **Fixed**; regression test. Approved/restored notices concern the recipient's own content (no leak) |
| L6 | Low | Dead moderator media branch | **Fixed** (simplified) |

### 1.5 Deviations (for ACC-M09-B2)
- **D-M9-B2-1:** media responses carry the global `Cache-Control: no-store` and the global CSP (`default-src 'self'`, no inline script), not `no-store, private` and `default-src 'none'`: the global middleware runs after the handler and is outside the allowlist. `nosniff`, `Vary: Cookie` and the manifest MIME are set.
- **D-M9-B2-2:** OPS routes are mounted from `app.ts` under the demo-mode condition (`ops.ts` unchanged), as recorded at T0.
- **D-M9-B2-3:** in public projections an identifiable asset's title is the neutral 「虚构示意图」 label (its catalogue title names the fictional subject, I-5); moderator evidence omits it.
- **D-M9-B2-4:** a visible post with no report, hold or prior decision is not a moderation target (404 for evidence, decisions and `?mod=` media), per review M4.

**Limitations:** no new limitation. L-M9-1…9 cover the residuals (L-M9-5 OPEN; L-M9-6 in-memory limits; L-M9-9 no recusal).

### 1.6 CI
Push CI `47162782936` on `2c641e3` (the single push of T0, implementation and review corrections) **passed on attempt 1**: Linux Vitest **2340/2340** and Playwright **376/376**; Windows unit **2340/2340** (unchanged 30 s default); Windows smoke skipped on push. No other push was made while it ran. The documentation commit that records this is not tested code.

**For owner decision (ACC-M09-B2):** D-M9-B2-1…4 and the review dispositions in §1.4. **NOT authorized:** Batch 3, M10, redesign, rewards, deployment, a PR, a merge or any change to `main`. CR-011: independent human review not performed.
