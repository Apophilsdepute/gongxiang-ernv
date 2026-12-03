# M09 Batch 3 report: client

**Status (2026-12-03, Beijing time): ACC-M09-B2 recorded; AUTH-M09-B3 recorded; T0 COMPLETE — STOPPED AT THE T0 GATE FOR TARGETED APPROVAL (OD-M9-B3-T0). NO BATCH 3 IMPLEMENTATION.**

## 0. T0

### 0.1 Governance and baseline

- ACC-M09-B2 and AUTH-M09-B3 recorded in `docs/master/09_DECISION_LOG.md` and the status paragraphs.
  - L3 is retained as an abuse-control limitation: prohibited submission attempts can produce audit records beyond the ordinary publication rate limits. It must be revisited before real operation.
- Baseline:
  - head `a3a5dd0` (`a3a5dd0ae143ea09a08ce2342bf12d4c21502192`); working tree clean;
  - tested code `2c641e3`; documentation CI `47165794043` succeeded; `main` = `614c7d1` (unchanged).
- Accepted tests: no accepted Vitest or Playwright test asserts the community placeholder. The tab list (`client-shell.test.ts:24`) and the route loop (`demo.spec.ts:32`) are unaffected. **No accepted-test modification is required.**

### 0.2 API contract check against the §H workflows

| Workflow | Existing contract | Result |
|---|---|---|
| Feed 全部/关注, detail, comments, replies, likes, reports | `/api/community/feed`, `/posts/:id`, `/posts/:id/comments`, the write routes | Sufficient |
| Composer: authorized media selection, edit, delete | `GET /api/community/media-options` lists only the assets the caller may attach now; create, edit and delete routes | Sufficient |
| Community profile, follow | `GET /api/community/members/:handle`; follow and unfollow | Sufficient |
| Own-post management | `GET /api/community/me/posts` | Sufficient |
| Moderator evidence rendering | Evidence carries `asset_id`, authorization state and withdrawal; bytes come from `GET /api/media/:id?mod=<kind>:<id>`, live-checked and conflict-checked | Sufficient |
| Notifications: social and services, read state, summary, actorless items | `/api/me/notification-center` (+ `/summary`, `/read`). Targets are `post`, `member` or `booking`, and every target maps to an existing or planned route. Actorless items carry `actor: null` | Sufficient |
| Protective manager withdrawal | `GET /api/media-authorizations` (`relation: 'manager'`) plus revoke | Sufficient |
| Recipient self grant, scope `all_depicting_at_grant` | Grant route; the server pins the assets | Sufficient |
| **Recipient self and OPS grant, scope `selected`** | **No API lists the catalogue assets that depict a grantable recipient** | **Gap G1 (backend)** |
| **OPS grant: publisher choice** | **No API lists member handles in the operator context.** `/api/messages/members` requires an acting account, and the OPS context requires none | **Gap G2 (backend)** |
| **Community profile → M08 request flow** | The request composer (`screens/Messages.tsx`, segment 成员) has no way to prefill a target | **Gap G3 (client allowlist)** |
| **OPS entry to the simulated media panel** | Reaching `#/ops-media` from the OPS console needs `screens/OPS.tsx`, which is not on the §I.1 Batch 3 list | **Gap G4 (client allowlist)** |

Without G1 and G2 the UI would have to hardcode asset ids or handles, or fall back to recipient authority. AUTH-M09-B3 forbids both, so implementation stops here.

### 0.3 Proposed targeted changes (OD-M9-B3-T0; nothing applied)

- **G1 (additive, read-only).** Add `assets: [{asset_id, kind, title}]` to each recipient entry:
  - in `GET /api/media-authorizations`, only for entries with `relation: 'self'` (a manager cannot grant);
  - in `GET /api/ops/media-authorizations`.
  - The listed assets are the catalogue assets that currently depict that recipient.
  - The title is the catalogue title. It is shown only to the recipient themself or to the OPS simulation, never in public projections.
  - Change: `listForAccount` and `listForOps` in `src/store/media-auth.ts`. No route, schema or authorization change.
- **G2 (additive, read-only).** Add `publishers: [{handle, display_name}]` to `GET /api/ops/media-authorizations`: the active accounts that have an `mb-` handle.
  - Same directory fields that `/api/messages/members` already exposes; no account ids.
  - Change: `listForOps` only. The self grantor uses the existing `/api/messages/members`.
- **G3 (client).** Extend the `screens/Messages.tsx` allowance from "segment control only" to "segment control plus a request-target prefill".
  - 「发起私信请求」 navigates to the 成员 segment with the handle preselected.
  - The send path, the M08 API, request rules, R2-S, blocks, restriction and rate limits are unchanged.
- **G4 (client).** Add `screens/OPS.tsx` (entry link to `#/ops-media` only) to the allowlist.
- **Tests:** new integration tests for G1 and G2 (fields present; manager entries carry no `assets`; no account ids; operator guard unchanged). No accepted test changes.

### 0.4 Batch 3 allowlist (if OD-M9-B3-T0 is approved)

- **§I.1 Batch 3 list, unchanged.**
- **Plus:**
  - `src/store/media-auth.ts`: `listForAccount` and `listForOps` only (G1, G2);
  - `tests/integration/m09-b3-listings.test.ts` (new);
  - `screens/Messages.tsx`: segment control and prefill (G3);
  - `screens/OPS.tsx`: entry link (G4).
