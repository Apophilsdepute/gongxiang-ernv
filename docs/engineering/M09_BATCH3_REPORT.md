# M09 Batch 3 report: client

**Status (2026-12-03, Beijing time): ACC-M09-B3 RECORDED (conditional on documentation CI `47186024274`: attempt 1 Windows unit timeout, attempt 2 passed under AUTH-M09-B3-CI-1); D-M9-B3-1…4 and the review dispositions accepted within classroom scope; runbook W4 and W6 corrected (§1.7). M09 as a whole NOT accepted — owner W1–W10 pending.** §0 is the T0 record.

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

## 1. Implementation and evidence (OD-M9-B3-T0 approved; AUTH-M09-B3)

### 1.1 Tested code
`bcdbfb6` (`bcdbfb6f375f7568d3f6bf8edf2af7db840a1f7d`) on `claude/focused-pasteur-d3l5iw`. Commits: T0 `b5df0bb` (documentation), then implementation including the review corrections `bcdbfb6`. `main` = `614c7d1` (unchanged). The T0 CI `47170865747` had passed before any Batch 3 push. Files changed are exactly the §0.4 allowlist; no dependency, workflow, timeout or SQLite change.

### 1.2 Scope delivered (`M09_PLAN.md` §H)
- **社区:** feed 全部/关注 with cursor paging; post cards with synthetic media; post detail with like/unlike, comments, one reply level, the neutral placeholder, reports (closed category list), and edit/delete for the author; composer and edit whose picker lists only `media-options` (plus currently attached assets marked as no longer authorized); a prohibited refusal names its category; held content is labelled 审核中.
- **Profiles:** `#/member/<handle>` with counts, follow/unfollow and 「发起私信请求」 (G3).
- **我的动态** with status, reason and withdrawal labels.
- **媒体授权:** a self-recipient grant form (publisher, kinds, scope, server-listed assets only, G1) and revoke; managers see only the protective withdrawal; publishers see grants to them.
- **OPS 模拟受助老人媒体授权** (`#/ops-media`, entry link from the OPS console, G4): only with no acting persona; recipients and publishers come from the OPS listing (G1, G2); writes are bound to the operator generation and `expected_context`.
- **社区内容审核:** queue, exact evidence with live-authorized `?mod=` images, decisions; approve/keep/restore of protected codes stays disabled until the false-positive finding is ticked.
- **消息 → 通知** (`#/notifications`): 对话 | 通知 segment, total and per-category counts, social and services lists with read state, open-to-read, mark all read (`through`), messaging counts only, rewards reserved and disabled. The M08 消息 tab badge is unchanged.
- **Identity safeguards:** the M09 routes reuse the accepted mechanism (route-entry sync, identity-keyed screen, retry and focus refresh while open). Reads drop stale and out-of-order answers; guest answers need `viewer: null`; OPS answers need the OPS context and token. Writes use the unchanged `mutate` or the operator-bound `opsMutate`. On an identity change, the composer and editor return to 社区, so drafts are discarded.
- **Server (G1, G2 only):** `listForAccount` adds `assets` to the recipient's own entry; `listForOps` adds `assets` (accountless recipients) and `publishers` (active, non-moderator accounts with a member handle; `handle` and `display_name` only). `grant()` still revalidates everything in its transaction.

### 1.3 Tests

| Suite | New |
|---|---|
| `tests/integration/m09-b3-listings.test.ts` | 8 — G1/G2 including negative authorization, manager field exclusion, moderator and restricted exclusion, no account ids, every listed publisher accepted by `grant()` |
| `tests/unit/m09-client.test.ts` | 17 — response checks (guest/member/OPS), OPS write binding, the G3 handoff, link/media/route validation, grant-body filtering, acknowledgement codes, bilingual coverage of closed catalogues |
| `tests/e2e/m09.spec.ts` | 11 tests × zh/en × 375/1280 = 44 executions; 3 `@smoke` (guest feed; publish/like/comment; grant/attach/revoke) |

No accepted test changed (`git diff` of accepted tests empty).

| Gate | Result |
|---|---|
| Typecheck, build | passed |
| Vitest (local, `bcdbfb6`) | **2365/2365** (2340 accepted + 25 new) |
| Playwright (local, `bcdbfb6`) | **420/420** (376 accepted + 44 new), including the accepted `demo.spec.ts:129` cross-tab reset test |
| Push CI | `47178096350` passed (§1.6) |
| Manual dispatch | `47182512235` passed (§1.6) |

The first full local Vitest run found four CJK punctuation literals in the new screens (accepted `i18n.test.ts` rule); they were corrected in code before the commit.

### 1.4 Review (one independent AI agent, code and adversarial security)
No Critical, High or Medium. The server change matches the OD-M9-B3-T0 safeguards exactly.

| # | Sev. | Finding | Disposition |
|---|---|---|---|
| L1 | Low | The request prefill re-applied after leaving and re-entering 成员 | **Fixed** (consumed on first application); browser regression step |
| L2 | Low | A late older page could be appended after switching 全部/关注; duplicate 加载更多 | **Fixed** (epoch per path and first page, single in-flight request, dedup) |
| L3 | Low | The edit form remounted on any version change, losing the draft | **Fixed** (keyed by post; edits keep the version they opened with, so a newer version is a `version_conflict`, never a silent overwrite) |
| L4 | Low | Possible 401 resync loop if an acting account had no member handle | **Accepted**: unreachable with the fixture (every account has a handle); same pattern as the accepted M08 client |
| L5 | Low | Three assertions could pass vacuously | **Fixed** (non-empty guards; badge absence asserted when the M08 count is 0) |
| — | Info | The account-side publisher choices (M08 member directory) include accounts the grant refuses | Recorded as D-M9-B3-3 |

### 1.5 Deviations (for ACC-M09-B3)
- **D-M9-B3-1:** 通知 is its own route (`#/notifications`) reached through a 对话 | 通知 segment of links shown on both screens, rather than an in-screen segment; the 消息 tab stays highlighted.
- **D-M9-B3-2:** the G3 handoff is an in-memory, single-use value bound to the identity capture. It is never put in the URL or storage, so it does not survive a reload, a switch, logout or reset.
- **D-M9-B3-3:** a self-recipient's publisher choices come from the existing M08 member directory (approved G2 design), which also lists moderators and restricted accounts; the server refuses them (`publisher_not_eligible` / `publisher_not_found`) with neutral copy. The OPS list is the filtered G2 directory.
- **D-M9-B3-4:** an OPS-mode read answered with 409 triggers a session re-read (to show the clear-persona notice) rather than an identity advance; member and guest reads advance only on 401 (no reload loops).

**Limitations:** no new limitation. L-M9-1…9 (L-M9-5 OPEN) and L3 (abuse-control) remain.

### 1.6 CI
| Run | Commit | Result |
|---|---|---|
| T0 push CI `47170865747` | `b5df0bb` (documentation) | passed; confirmed before the Batch 3 push |
| Push CI `47178096350` | `bcdbfb6` | **passed, attempt 1**: Linux Vitest 2365/2365 and Playwright 420/420; Windows unit 2365/2365 (unchanged 30 s default); Windows smoke skipped on push |
| Manual dispatch `47182512235` (the single dispatch) | `bcdbfb6` (unchanged) | **passed, attempt 1**: Linux Vitest 2365/2365 and Playwright 420/420; Windows unit 2365/2365; Windows smoke **36/36** (30 accepted + 6 new) |
| Documentation CI `47186024274` | `a6e16f1` (documentation only) | attempt 1: Linux passed; **Windows unit failed** — one timeout in the accepted `bookings-privacy.test.ts` leak scan (about 35.2 s against the 30 s default; ~0.5 s in the dispatch). Attempt 2 (AUTH-M09-B3-CI-1, Windows unit job only, the single authorized rerun): **passed**, 2365/2365, the same test 374 ms |

The attempt 1 failure stays in the record. It is a recurrence under L-B2-2 and the inherited Windows timing limitations (L-M8-16, B1-L10); the cause is unconfirmed and runner contention is not claimed. No code, test, dependency, workflow or timeout change was made.

No push was made while a run was active. The documentation close-out commit that records this is not tested code.

### 1.7 Owner Windows runbook
`docs/engineering/M09_WINDOWS_RUNBOOK.md`: `C:\gx-m09-sandbox`, port 8799, W1 from `main` `614c7d1` (fixture-v8) to `bcdbfb6` (fixture-v9), W1–W10 per `M09_PLAN.md` §J. Not executed by the implementing agent. **ACC-M09-B3 corrections:** W4 uses the two distinct seeded moderation cases (remove the private post, approve the genuine false positive, check both notices; no instruction to approve privacy-violating content); the acting person is cleared before W6 only by logout and login, never by reset (reserved for W10).

**For owner decision (ACC-M09-B3):** D-M9-B3-1…4 and the review dispositions in §1.4. **NOT authorized:** final ACC-M09, a PR, a merge or any change to `main`, M10, the comprehensive redesign, rewards, deployment, owner Windows access. CR-011: independent human review not performed.

## 2. Final acceptance (ACC-M09)
- **WIN-M09-EVID:** owner-executed and owner-reported W1–W10, all PASS, in `C:\gx-m09-sandbox` (port 8799) on `bcdbfb6`, fixture-v9, W1 from `614c7d1` (fixture-v8); original installations untouched (owner statement). Not executed or observed by the implementing agent. Record: `M09_WINDOWS_RUNBOOK.md` §5.
- **ACC-M09 (2026-12-04, Beijing time; date corrected under AUTH-M09-MERGE):** M09 accepted in its entirety for the classroom prototype. Tested code `bcdbfb6`; documentation CI `47192467670` on `9c08954` passed on attempt 1. All deviations (D-M9-B1-1…3, D-M9-B2-1…4, D-M9-B3-1…4), review dispositions, limitations (including L-M9-5, L-M8-17 and L-B2-2 OPEN, L3) and CR-011 retained. No PR, merge, visual integration, M10 or rewards authorized.

## 3. Integration into `main` (MERGE-M09, 2026-12-04, Beijing time)
- **PR #12** (`claude/focused-pasteur-d3l5iw` → `main`; 17 feature commits, 90 files, +13,740 / −132) merged at 2026-12-03 21:07:56 UTC under AUTH-M09-MERGE with a **normal merge commit**, guarded on head `ae86de5`.
- **Merge commit** `0183a3d322fcd354d0527c9688696202ec0f3727`: first parent `614c7d159b7413500b6be8fc5b458038d6d249d3`, second parent `ae86de5d3529ba6fccf2c2bfd608dabd4ef4333e`. Merged tree `fa911eb01e8b5c9e86a204ea89c11f11a02a47cd` = accepted feature head tree; every non-documentation file identical to tested code `bcdbfb6`.
- **CI (all attempt 1):** PR CI `47200026754` (Linux `144588789249`, Windows unit `144588789147`, Windows smoke `144588788648`); `main` push CI `47203349576` (Linux `144600713760`, Windows unit `144600714073`; smoke skipped on push); `main` manual dispatch `47206282812` (Linux `144611240302`, Windows unit `144611239984`, Windows smoke `144611240369`: 36/36).
- **Isolated post-merge verification — executed by Claude, distinct from the owner-reported W1–W10.** Code exported with `git archive` (`614c7d1` and `0183a3d`) into temporary directories; fresh databases; a random sandbox-only passcode; loopback ports 8841–8842.

  | Check | Result |
  |---|---|
  | fixture-v8 → fixture-v9 upgrade | PASS: a fresh fixture-v8 database created by `614c7d1`, 王阿姨's bio set to `升级前`; merged `main` reported `fixture-v9` |
  | Backup | PASS: `data/backups/demo-fixture-v8-….sqlite` created; `fixture-v8`, integrity `ok`, 39 tables, bio `升级前` |
  | Preservation | PASS: upgraded database integrity `ok`, 54 tables (+15 M09), bio `升级前` read through the API |
  | M09 after upgrade | PASS: community feed (5 seeded posts), notification-centre summary and messaging summary answer with the caller `viewer` |
  | Reset | PASS: reset restored `fixture-v9` (epoch 1), the fixture bio and the seeded feed |
  | Loopback-only operation | PASS: the server announced `127.0.0.1` only; a connection to the container's non-loopback address was refused |

  A first attempt was discarded: SIGTERM did not stop the servers (open keep-alive connections), so a later request reached a stale instance. They were force-stopped and the whole procedure re-run from scratch; the results above are from that clean run. No owner Windows installation, database, sandbox or backup was accessed.
- **Limitations and CR-011:** unchanged and binding. **Status:** M09 COMPLETE.

## 4. Post-merge CI and correction (AUTH-M09-MERGE-CI-1, AUTH-M09-POSTMERGE-FIX-1, 2026-12-04)
- **Final `main` CI `47209597191` on `a25591d` (documentation only):**

  | Attempt | Linux | Windows unit | Windows smoke |
  |---|---|---|---|
  | 1 | **failed** (`144623117158`): Vitest 2365/2365; Playwright 419/420 — `m09.spec.ts:199` [mobile][en], `mod-action` not found within 30 s | **failed** (`144623116632`): 2364/2365 — `bookings-http-concurrency.test.ts:107`, 500 `server_error` instead of 409 `already_confirmed` | skipped (push) |
  | 2 (the one authorized rerun) | passed (`144822518808`): Vitest 2365, Playwright 420 | passed (`144822518350`): 2365 | skipped (push) |

- **Moderation race (confirmed).** `onDone` of a decision called `setOpen(null)` on whatever evidence was open when it completed, and the identical `mod-note` text persisted across selections. Disposable delayed-response reproductions: the accepted note assertion passed while decision 2 was still pending (about 145 ms against a 1.5 s delay); a completing decision closed a newer selection with the moderator's choices; the accepted test body with decision 2 resolving just after the next selection reproduced the CI symptom exactly (2/2). Identity changes are unaffected (`mutate()` returns `stale` and never calls `onDone`; M09 screens remount on identity change).
- **Correction** (`src/client/screens/ModCommunity.tsx`): a per-selection generation; the evidence view is keyed by it; notes clear on selection and when a decision starts; a completion closes and reports only on the selection instance it started from; the queue always refreshes. Regression spec `tests/e2e/m09-mod-race.spec.ts` (an earlier success cannot satisfy a later decision; a delayed decision cannot close or overwrite another selection; A → B → A instances are distinct; the correct completion updates the queue): 36/36 on the fix (×3 repeats), 12/12 failing on the previous code. Local gates: typecheck, build, Vitest 2365/2365, Playwright 432/432. Focused AI review: no Critical, High or Medium; L1 and L2 for owner disposition (§ status).
- **Windows payment 500.** The failure stopped at the first non-409 answer; the "exactly one 200" assertion had passed; the `after()` invariant checks did not run in that iteration and the scratch database was removed, so its invariants are **unverified**. Structurally, every pay is one `BEGIN IMMEDIATE` transaction that rolls back on a throw, and `ml_one_charge`, `ml_charge_key` and the insert trigger forbid a second charge. A disposable test showed a lock wait beyond the 2 s busy timeout yields `database is locked` → exactly this 500 with nothing written; a guard rejection would also give a 500. This is a possible explanation, not a confirmed diagnosis; 360 local racers under CPU saturation produced no 500. Recorded under L-B2-2, B1-L10 and L-M8-16; no change made.

## 5. Corrective merge and final closure (MERGE-M09-FIX-1, 2026-12-04)
- ACC-M09-POSTMERGE-FIX-1 accepted `130ebd7`, with L1 and L2 accepted (§4).
- PR #13 merged as `402384e6fd0422f17ce358479cf4e9a3bd42ea0c`, a normal merge commit guarded on the head: parents `a25591d` and `130ebd7`; tree `cf8663e` = accepted head.
- CI, all attempt 1:
  - PR CI `47275929268`: Linux `144849547819` (Vitest 2365, Playwright 432), Windows unit `144849547696` (2365), Windows smoke `144849547484` (36/36);
  - `main` push CI `47277980615` (Linux Vitest 2365 and Playwright 432; Windows unit 2365; smoke skipped on push).
- **M09 is complete and closed.** The Windows payment finding and CR-011 remain open.
