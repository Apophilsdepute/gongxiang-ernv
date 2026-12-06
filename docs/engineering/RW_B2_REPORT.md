# RW-B2 — bilingual rewards client (AUTH-RW-B2)

Status: **implemented and verified; presented for ACC-RW-B2; NOT accepted.**
Baseline: `a452e3e` (RW-B1 implementation `1fe6fdc`, accepted at ACC-RW-B1).
Branch: `claude/lucid-ramanujan-fy4zfd`. Fictional classroom prototype only (CR-013).

This file holds:

- §0, the T0 record written **before** implementation (allowlist and requirement → test map);
- §1, the implementation, evidence and review;
- §2, the separate read-only investigation of the sixth Windows failure.

---

## 0. T0 (recorded before implementation)

### 0.1 Scope (AUTH-RW-B2 §D)

The client for the accepted RW-B1 API. The backend stays authoritative for every balance, price, eligibility, ownership and read-state decision. The client never computes a grant, a level for another person, or a price it then sends.

### 0.2 File allowlist

**Application (backend, Info 1 only):**

- `src/store/rewards.ts`: the comment-candidate query also requires an eligible, visible parent post at grant time. Nothing else in this file changes. Granted journal rows are never touched (append-only).

**Client:**

- `src/client/rewards.ts` (new): types, identity-bound reads and writes (the accepted `useM9Live` member mode, `mutate` and the M10 `write` for PUT), and pure presentation helpers.
- `src/client/screens/Rewards.tsx` (new): the rewards screen (`#/rewards`).
- `src/client/router.ts`: one simple route, `rewards`.
- `src/client/App.tsx`: the route case, and membership in the identity-bound route set.
- `src/client/screens/Me.tsx`: one new entry card (`rw-entries`). The existing cards are unchanged.
- `src/client/screens/NotificationCenter.tsx`: the rewards unread count and a link to the rewards notices. The accepted disabled 奖励 chip is kept (see D-RW-B2-1).
- `src/client/community.ts`: `Author.level_badge` (an optional field on the type only).
- `src/client/screens/Community.tsx`, `src/client/screens/PostDetail.tsx`: the localized level badge next to the author link (a sibling element; the link text is unchanged).
- `src/client/i18n.ts`: new `rw.*` strings in both languages; the two `m9.n.rewardsSoon` values are reworded (keys unchanged).
- `src/client/styles.css`: scoped `rw-*` classes using the existing tokens and components.

**Tests (new files or appended tests only; no accepted line edited):**

- `tests/integration/rw-earning.test.ts`: appended Info 1 regression tests.
- `tests/unit/rw-client.test.ts` (new): client helpers.
- `tests/e2e/rw.spec.ts`, `tests/e2e/rw-support.ts` (new): zh/en × 375/1280, with `@smoke` additions for Windows.

**Documentation:**

- this report;
- the RW-B1 runbook (owner results);
- the RW-B1 report;
- the status and decision documents (`CLAUDE.md`, `START_HERE.md`, `docs/master/08_ROADMAP_OPEN_ITEMS.md`, `docs/master/09_DECISION_LOG.md`).

**Not touched:**

- schema, fixture, migration, payment, settlement, ledger, checkout, booking, messaging and the database concurrency policy;
- every accepted test, budget and worker setting; CI configuration;
- mascot or artist assets (preserved for visual integration).

### 0.3 Requirement → test map

| # | Requirement (AUTH-RW-B2 §D) | Test |
|---|---|---|
| R1 | Overview: spendable points and lifetime growth shown separately | e2e B1, B2 (zh/en × 375/1280) |
| R2 | Seven localized level names; progress to the next level; Lv7 has no next | unit (level-name map, progress); e2e B1 |
| R3 | Points shop: buy with an idempotent `client_id`; insufficient points refused with no write | e2e B2 (purchase), B3 (insufficient); unit (affordability) |
| R4 | Coupon wallet: individual available or expired states; expired never suggested | e2e B4 (expiry on the demo clock); unit (suggestion) |
| R5 | Informational coupon suggestion and opt-out; no checkout effect | e2e B4; unit; no booking file changed (diff check) |
| R6 | Wardrobe: owned cosmetics, equip and unequip per slot, neutral placeholders; level exclusives locked | e2e B5 |
| R7 | Optional reward goal: set and clear, stale revision handled | e2e B2 (goal); unit (stale message key) |
| R8 | Personal referral code (presentation only; no registration) | e2e B1 |
| R9 | Social badge: localized level name on posts and comments; hide and show preference | e2e B6 |
| R10 | Rewards notification category and read state (journal `seq` cursor) | e2e B7 |
| R11 | Loading, empty, error, insufficient-points and stale-session states | e2e B3, B8 (identity change discards the old screen); unit (error keys) |
| R12 | Backend authority and identity-generation safeguards preserved | e2e B8; review |
| I1 | Info 1: an ungranted comment reward requires an eligible, visible parent post at grant time; granted points unchanged | integration (removal before grant; removal after grant; deletion before grant; held parent) |

### 0.4 Decisions recorded at T0

- **D-RW-B2-1:** the accepted M09 assertion `center-cat-rewards` **disabled** (`tests/e2e/m09.spec.ts`) is preserved.
  - The rewards category and its read state are therefore presented on the rewards screen (通知 section).
  - The notification centre shows the server's `rewards_unread` count and a link to it.
  - This is not an accepted-test edit.
- **D-RW-B2-2:** the coupon-suggestion opt-out is a **device-local display preference**, stored per viewer in the browser. *(Amended at implementation; see §1.1: it is held in memory only.)*
  - RW-B1 has no server field for it; adding one would be a schema change, which is not authorized.
  - The suggestion is read-only and has no checkout effect either way.
- **D-RW-B2-3:** opening the rewards screen runs one generation-bound `POST /api/rewards/sync` for the current identity, so earned rewards appear; GET stays pure. A manual refresh button repeats it.

---

## 1. Implementation and evidence

### 1.1 Amendments to the T0 record (§0 is kept as written)

- **D-RW-B2-2, amended.** The suggestion opt-out is held **in memory only**, bound to the current identity generation and viewer (`src/client/rewards.ts`).
  - It is never stored in the browser, because the accepted client tests forbid browser storage (`localStorage`, `sessionStorage`, `indexedDB`, cookies). It is never sent to the server.
  - It is forgotten on reload and on any identity change (persona switch, logout, reset), so it never carries over to another person.
  - It remains a display preference with no checkout effect.
- **Allowlist, amended:**
  - `src/client/router.ts` adds **two** simple routes, `rewards` and `rewards-notices`. The second opens the rewards screen on its notices section and is the target of the notification-centre link (D-RW-B2-1). Both are in the identity-bound route set in `App.tsx`.
  - `tests/e2e/rw-support.ts` (new) holds the browser-test helpers.
  - The rewards screen exposes a `data-synced` attribute (`rw-sync`), so tests wait for the opening sync instead of sleeping.
- **Requirement map, corrected (review F11):**
  - R3 affordability is shown in e2e B3, which asserts every buy button (the count is asserted) is disabled at 0 points and that the server refuses with no write. No separate unit test exists.
  - R7's stale revision is covered by the error-key mapping (unit) and the server's accepted RW-B1 tests. No end-to-end stale case was added.

### 1.2 What was delivered

- **Overview** (`#/rewards`, from 我的 → 我的奖励):
  - spendable points and lifetime growth shown separately;
  - the localized level name with progress to the next level (no level number on screen; review F4);
  - the optional reward goal (set and clear, revision-checked by the server);
  - the personal referral code (presentation only); the badge card with hide and show; the recent history.
- **Points shop:**
  - four coupons and four provisional wardrobe items;
  - unaffordable items are disabled, and the server stays the authority.
  - Each purchase attempt has one `client_id`. It is reused only while that attempt's outcome is unknown, and it is held per identity outside the component (review F3). An unknown outcome refreshes the balance from the server.
- **Coupon wallet:**
  - every coupon with its own available or expired state and expiry date;
  - the informational suggestion and its opt-out. Neither has any checkout or payment effect. *(The original order, earliest expiry first, is superseded by the corrected order in §3.2.)*
- **Wardrobe:**
  - four slots with neutral dashed placeholders; equip and unequip owned items;
  - the level exclusives are shown locked or unlocked as the server reports them.
  - No mascot art is used or replaced; the artist assets are preserved for visual integration.
- **Social badge:** the localized level name beside the author link on community posts, post detail and comments. Nothing is rendered when the server returns no badge (hidden).
- **Rewards notices:**
  - the rewards category from `/api/me/notification-center?category=rewards`, with unread markers announced to screen readers (review F8);
  - 全部已读 sends the highest `seq` shown (C8) and has a pending guard (review F7);
  - the notification centre keeps the accepted disabled 奖励 chip and links to these notices with the server's unread count.
- **States:** loading, empty (every section), error with retry, insufficient points, offline or unknown outcome, and a stale session. Answers for a previous identity are discarded, and the screen remounts on any identity change.
- **Identity:**
  - reads use `useM9Live` (member mode); POST uses the M08 `mutate`; PUT uses the M10 `write`;
  - every write carries `X-Expected-Generation` and `expected_viewer`;
  - opening the screen runs one generation-bound `POST /api/rewards/sync` (D-RW-B2-3; every mount writes, review F12).
- **Info 1** (`src/store/rewards.ts`): an ungranted comment reward needs a parent post that, at grant time:
  - is visible;
  - has no withdrawn media;
  - has a current revision that passed screening or was approved at or after that revision (the D-RW-B1-1 criterion);
  - belongs to someone else.
  - Granted points are never reversed.
  - **Interpretation (review F2):** "eligible" means readable by members, as in the feed. The post rule's content minimum is not required of the parent, because the comment, not the parent, is what earns.

### 1.3 Evidence (local, Linux container)

| Check | Result |
|---|---|
| Typecheck, build | passed |
| `npm audit` | 0 vulnerabilities |
| Vitest | **2611/2611** (2591 accepted + 7 integration (Info 1 and review F1) + 13 unit) |
| Playwright | see §1.5 |
| Windows smoke subset (`--grep @smoke --project=mobile`) | 46 tests listed (42 accepted + 4 new: B1 and B2 × zh/en); runs only in the hosted manual dispatch |
| Mutation checks | without the Info 1 change, 3 of the new tests fail; without `media_withdrawn_at IS NULL`, the review-F1 test fails |

No accepted test, assertion, execution budget, worker setting or CI file was changed. The screens were checked at 375 and 1280 px in both languages. One defect found in that check was fixed: the English section tabs broke words mid-word at 375 px. A scoped `.rw-tabs` rule fixes it; the shared `.seg` style is unchanged.

### 1.4 Independent AI code and security review

One focused review (an AI agent; not a human review): **no Critical, High or Medium.**

| # | Severity | Finding | Disposition |
|---|---|---|---|
| F1 | Low | The media-withdrawal and revision clauses of Info 1 were untested | **Fixed:** a withdrawal test through the real revoke and cleanup path (mutation-checked), and a test that the guards refuse a visible post with an unapproved revision (that clause is defence in depth) |
| F2 | Low | "Eligible parent" excludes the post content minimum; media handling differs from the post rule | **Recorded** as the interpretation in §1.2, for owner confirmation |
| F3 | Low | Purchase retry memory was lost on a section switch, so a lost answer plus a new click could buy twice | **Fixed:** attempts held per identity in `rewards.ts`; refresh on an unknown outcome; unit test |
| F4 | Low | "Lv{n}" put the internal level number on screen (D-RW-B1-2) | **Fixed:** removed; only the localized name is shown |
| F5 | Low | B3 and B8 assertions could pass vacuously; B3's "no write" was unchecked | **Fixed:** counts and visibility asserted; balance, coupons and journal checked after the 409 |
| F6 | Info | The goal draft does not follow later server changes | Recorded (display only; the server checks the revision) |
| F7 | Info | 全部已读 had no pending guard | **Fixed** |
| F8 | Info | The unread dot's label was not announced | **Fixed:** visually hidden text |
| F9 | Info | Hard-coded 90 days | **Fixed:** `COUPON_VALIDITY_DAYS` |
| F10 | Info | Level progress floor derived from the client's copy of the thresholds | Recorded (display only; the level itself comes from the server) |
| F11 | Info | Report allowlist and map inaccuracies | **Fixed** in §1.1 |
| F12 | Info | Each mount performs one sync write | Recorded (D-RW-B2-3, as designed) |

**INDEPENDENT HUMAN REVIEW NOT PERFORMED — CR-012 OPEN; OPTIONAL FOR THE CLASSROOM REWARDS PROTOTYPE UNDER CR-013 — REQUIRED BEFORE REAL PUBLIC OPERATION.**

### 1.5 Browser evidence

- Before the review fixes: full Playwright **508/508** (476 accepted + 32 new), 15.2 min.
- After the review fixes: the rewards spec 32/32, and the full run **508/508** (15.1 min) on the final code.
- Local runs use the preinstalled Chromium (`PW_CHROMIUM_PATH`), a build that differs from the pinned one, so they are not exact pinned-browser verification. Hosted CI supplies that.

### 1.5a Hosted CI on `20ff0ac` (push run `47667800998`, attempt 1): **failed**

- **Linux** (Vitest, audit, Playwright): passed.
- **Windows unit:** **2610/2611**. The failing test is the sixth failure's test, `m08-concurrency.test.ts:121:176`; six of eight workers threw `database is locked` (the seventh recorded Windows failure; `WINDOWS_CI_STABILIZATION_1.md` §6.3 item 7).
- **Windows smoke:** skipped on push. The four new smoke tests have therefore **not** run on Windows.
- Classification: an assertion failure in an accepted M08 messaging concurrency test, under L-M8-16. No RW-B2 file is involved: RW-B2 changes no messaging, store-concurrency or test-support code.
- Under `WINDOWS_CI_STABILIZATION_1.md` §6.5: preserved and stopped at the verification gate. No rerun and no manual dispatch. This record is a **local commit, not pushed**, so that no documentation-only CI cycle is started. *(It was later pushed unchanged, with the consolidated checkpoint authorized in §3.)*
- The recurrence strengthens the case for the §2.4 diagnostic. It still needs a separate owner decision.

### 1.6 Not done (not authorized)

- RW-B3 enrichment; comprehensive visual integration; replacement mascot art;
- functional referral registration; real cash rewards; checkout redemption; payment changes; new reward mechanisms;
- a merge or a deployment.

---

## 2. Sixth Windows failure — bounded read-only investigation (AUTH-RW-B2 §C)

### 2.1 The record

| Field | Value |
|---|---|
| Run | `47644313637` (documentation checkpoint `a452e3e`; push) |
| Job | `146065608313` (windows-unit) |
| Linux | passed |
| Windows | Vitest 2590/2591; suite 639.00 s; file `tests/integration/m08-concurrency.test.ts` 18 911 ms for 6 tests |
| Failing test | `m08-concurrency.test.ts:121:176` "eight parallel sends to one thread get contiguous, unique sequence numbers" |
| Outcome | an assertion failure (not a timeout): workers 0, 2, 3, 4, 5 and 6 returned `{error: 'thrown', message: 'database is locked'}`; workers 1 and 7 succeeded |
| Classification | additional evidence under **L-M8-16**; kept distinct from N51 and FC-B2-1 (no causal link established) |
| Rerun | none |

This is the sixth recorded Windows failure. It does not invalidate the verification of `1fe6fdc`, whose push and dispatch runs passed. The finding stays **open** and needs a separate disposition before any final merge or deployment.

### 2.2 What the code does (read-only)

- **Harness** (`tests/support/m08-race-worker.ts`):
  - each worker opens its **own** connection with `openStore` before the barrier, waits, then runs one `sendMessage`;
  - any exception becomes `{ok: false, error: 'thrown', message}`: the message only, with **no stack and no SQLite extended code**.
  - `openStore` is outside the `try`, so a failure while opening would reject the worker promise instead. These six failures therefore came from inside `sendMessage`.
- **Connection** (`src/store/db.ts` `openStore`):
  - `new DatabaseSync(path, { timeout: 2000 })`, a 2 s busy handler;
  - the default **rollback journal** (no WAL is set anywhere in `src/store`).
- **Transaction** (`transactionStrict`):
  - `BEGIN IMMEDIATE`, the reads, one `INSERT`, then `COMMIT`; on a throw, `ROLLBACK` when a transaction is open.
- **Where `SQLITE_BUSY` can arise in that path:**
  1. **`BEGIN IMMEDIATE`:** the RESERVED lock is not obtained within the 2 s busy budget, because the other writers are serialized ahead of it.
  2. **`COMMIT`:** the EXCLUSIVE lock needed to write the rollback-journal transaction is not obtained within 2 s, because another connection holds SHARED (for instance, a waiter briefly holding SHARED between busy retries).
  - Statements between them run under RESERVED and do not return BUSY in this path.

### 2.3 Which operation throws

A scratch probe (outside the repository) shows that **both** sources produce the identical error under `node:sqlite`: message `database is locked`, `errcode` 5, `code` `ERR_SQLITE_ERROR`. The recorded evidence keeps only the message, so it **does not permit determining** whether `BEGIN IMMEDIATE` or `COMMIT` threw.

- **Hypothesis only (not a diagnosis):** eight serialized write transactions on one file, each ending in a rollback-journal fsync, on a heavily loaded Windows runner (a 639 s suite), can exceed the cumulative 2 s busy budget of the later waiters.
  - SQLite's busy handler is not fair. A sleeping waiter can miss the release, so six of eight failing is consistent with starvation as much as with slow commits.
  - This is the same class of event as the B1-L10 and L-M8-16 history. It was not reproduced here.

### 2.4 Proposed smallest correction (NOT applied; needs separate authorization)

1. **Diagnostic first (test support only, no behaviour change):**
   - in `tests/support/m08-race-worker.ts`, report `errcode`, `errstr`, the first application stack frame (which shows `BEGIN IMMEDIATE` or `COMMIT` in `transactionStrict`), and the elapsed milliseconds from release to the throw;
   - this changes no assertion, timeout, worker count or application code.
   - The next recurrence would then identify the operation and whether the 2 s budget was exhausted.
2. **Only if the diagnostic confirms busy-budget exhaustion,** an owner decision between:
   - (a) a larger store busy timeout (a database concurrency-policy change);
   - (b) WAL journal mode (a larger change, with backup and restore implications under L-RW-8);
   - (c) accepting it as a test-environment limitation.
   - No change to the test's eight writers or its assertion is proposed.

Nothing in §2 modified messaging, the database concurrency policy, any test, timeout or worker configuration.

**Step 1 was later authorized and applied; see §3.3.** Step 2 still needs a separate owner decision.

---

## 3. Final corrections and concurrency diagnostics (AUTH-RW-B2-FINAL-CORRECTIONS-AND-CONCURRENCY-DIAGNOSTICS, 2026-12-06, Beijing time)

The RW-B2 implementation at `20ff0ac` was acknowledged. Final ACC-RW-B2 remains pending.

### 3.1 Owner dispositions

- **D-RW-B2-1 accepted.** The notification-centre link to the rewards notices is acceptable for the classroom prototype.
  - Revisit the disabled rewards category during comprehensive visual integration.
  - The accepted M09 assertion is not modified.
- **D-RW-B2-2 accepted as amended.** The opt-out is identity-bound and in memory only. It resets on reload or identity change. It is **not** a permanently saved preference.
- **D-RW-B2-3 accepted.** One generation-bound sync when the rewards screen opens. GET stays strictly read-only, and there is no repeated sync loop.
- **Info 1 interpretation accepted.** An ungranted comment reward requires a visible parent with no withdrawn media and a passed or approved current revision. The parent's own content minimum is not required. Points already awarded stay unchanged.
- **F6 and F10 accepted** as documented display-only limitations.
- Every fixed review finding and its regression tests are preserved.

### 3.2 Coupon suggestion: corrected order

`suggestCoupon` (`src/client/rewards.ts`) now orders deterministically:

1. available, unexpired coupons only (the server's status on the demo clock; plus, where a time is given, nothing at or past its own expiry);
2. the largest face value;
3. the earliest expiry;
4. the coupon id (stable).

The wallet has no booking amount, so this is shown as an **informational wallet suggestion, not a guaranteed checkout discount**, together with the coupon's minimum-spend condition. Only the reworded `rw.suggest.body` string changed; the key is the same.

No checkout, payment, settlement, ledger, schema or redemption change.

Tests:
- `tests/unit/rw-client.test.ts`: every rule, including a larger coupon that expires later than a smaller one, ties on face value and on expiry, a mixed wallet, expiry at the exact instant, and the absence of side effects;
- `tests/e2e/rw.spec.ts` B4: the minimum spend, the "not guaranteed" wording, and that the suggested coupon is the wallet's own.

### 3.3 Diagnostic instrumentation for L-M8-16 (test support only)

- **`tests/support/m08-race-worker.ts`:** when an operation throws, the result keeps its existing fields (`ok`, `error: 'thrown'`, `message`) and adds `diag`:
  - `type`, `code`, `errcode` (as node:sqlite reports it), `primary` (`errcode & 0xff`) and `errstr`;
  - `stage` (`begin`, `commit`, `rollback`, `other` or `unknown`) and `phase` (`acquisition`, `commit` or `other`). These are read from the top `src/store/db.ts` stack frame, matched against the lines of that file that execute `BEGIN IMMEDIATE`, `COMMIT` or `ROLLBACK`, located when the worker starts rather than hard-coded;
  - `frame` (the first application frame) and `dbFrame`;
  - `elapsedMs`, measured from this worker's release from the barrier.
- **`tests/integration/m08-concurrency.test.ts`:** the existing failure message of the eight-sender test also prints `diag`. This is message formatting only; the assertion and the expected outcomes are unchanged.
- **Unchanged:**
  - application code, database policy, busy timeout and journal mode;
  - messaging logic, the number of racers and the barrier semantics;
  - execution budgets, Vitest workers, retries, dependencies and workflows.
- **Controlled disposable probe** (outside the repository; scratch databases): the real worker against a second connection.

| Case | Result |
|---|---|
| A: the other connection holds the write lock (`BEGIN IMMEDIATE`) | `database is locked`, errcode 5, **stage `begin`, phase `acquisition`**, frame `db.ts:765` (`transactionStrict`), **2009 ms** |
| B: the other connection holds a read transaction | `database is locked`, errcode 5, **stage `commit`, phase `commit`**, frame `db.ts:768`, **2016 ms** |
| C: no contention (control) | the send succeeded; no `diag` |

The instrumentation therefore distinguishes the two sources that §2.3 showed cannot be told apart by the message alone. It also shows whether the 2 s busy budget was used up.

The hypothesis in §2.3 is **not** a confirmed diagnosis. It will be tested only by the next hosted Windows recurrence, if there is one.

### 3.3a Verification on the final code (local, Linux container)

- Typecheck and build passed; `npm audit`: 0 vulnerabilities.
- Vitest **2615/2615**: the 2611 earlier tests plus 4 more suggestion-order unit tests. The m08 concurrency file passes unchanged.
- Playwright **508/508** (476 accepted + 32 RW-B2; 15.3 min), including the B4 minimum-spend checks.
- Windows smoke subset: 46 listed; it runs only in a hosted manual dispatch, which is **not** authorized for this checkpoint.

### 3.3b Hosted CI on `788f6c7` (push run `47672528493`, attempt 1): **failed**

| Job | Result |
|---|---|
| Linux (Vitest, audit, Playwright) | passed |
| Windows unit | **2614/2615**. The failure is `proposals-concurrency.test.ts:148:59`, "ten parallel creates…", an assertion that **no worker threw**, so at least one worker threw. The error itself is not in the log. The instrumented `m08-concurrency` passed (8 684 ms) |
| Windows smoke | skipped on push. The four new smoke tests have still not run on Windows |

- This is the eighth recorded Windows failure (`WINDOWS_CI_STABILIZATION_1.md` §6.3 item 8). It is an assertion failure in an accepted M05 concurrency test that RW-B2 does not touch.
- Preserved and stopped: no rerun, no manual dispatch, no further push. This record is a **local commit**.
- **Diagnostic finding:** the authorized instrumentation covers only the M08 worker, so this failure produced no `diag`. The same diagnostic in `tests/support/race-worker.ts`, plus a message on that assertion, would need a separate authorization.
- The pattern now spans two independent worker suites (M08 messaging and M05 proposals). This is consistent with general write-lock contention on the Windows runner. It remains a hypothesis, not a diagnosis.

### 3.3c M05 worker instrumentation (AUTH-RW-B2-FINAL-EVIDENCE §B; local, **not pushed**)

The eighth failure's underlying exception is **unknown**; it is not classified as `SQLITE_BUSY`.

- `tests/support/race-diag.ts` (new): the shared `diagnose(error, elapsedMs)`, moved unchanged from the M08 worker, which now imports it.
- `tests/support/race-worker.ts` (M05): records the time of the barrier release and, on an exception, adds `diag` (error type, code, primary code, stage, first application frame, elapsed time) beside the existing `error` and `message`.
- `tests/integration/proposals-concurrency.test.ts`: an additive failure message on the four no-exception assertions, printing each worker's error, message and `diag`.
- Unchanged: every assertion and expected outcome, the worker counts, the barrier, the budgets, the application code and the database configuration. No WAL, busy-timeout, retry or global concurrency change.

Local verification (Linux container): typecheck 0; the M05 and M08 concurrency files 12/12; full Vitest 2615/2615. A disposable probe (reverted) showed the M05 path reports the acquisition stage at `BEGIN` (about 2 006–2 009 ms) and the commit stage at `COMMIT` (about 2 008–2 016 ms) with a lock forced; a forced non-lock error printed `errcode` 1 with stage `unknown`, so a non-BUSY cause is distinguishable. The control passed.

### 3.3d The single manual dispatch on `788f6c7` (AUTH-RW-B2-FINAL-EVIDENCE §C)

Run `47674624042`, attempt 1; head_sha verified `788f6c7aaa384c0067b1be657a84520b4bb32468`; no run was active before it. Results are recorded per job below. No rerun. A pass does not resolve L-M8-16, N51, FC-B2-1 or the eighth failure.

| Job | Result |
|---|---|
| windows-e2e-smoke (`146161432394`) | **passed, 46/46** (42 accepted + 4 RW-B2; 1.5 min) |
| linux (`146161432272`) | **passed**: Vitest 2615/2615, audit 0, Playwright 508/508 |
| windows-unit (`146161431954`) | **failed, 2613/2615** (suite 615.38 s). Both failures are in the accepted `bookings-http-concurrency.test.ts` (FC-B2-1): (1) "create vs create ×10", run 0: statuses `[201, 500]` instead of `[201, 409]` (`:58:60`, 6 127 ms); (2) "double payment ×10, SAME key", run 1: HTTP 500 `{"error":"server_error"}` instead of 200 (`:91:67`, 20 015 ms). Assertion failures, not timeouts. The server-side exception is not logged; no `database is locked` text appears. The M05 and M08 concurrency tests passed |

- This is the **ninth hosted Windows failure, containing two failed tests**: renewed evidence under FC-B2-1 (`WINDOWS_CI_STABILIZATION_1.md` §6.3 item 9). Not a timeout; the underlying exceptions are unknown. No proven connection to L-M8-16 or to the eighth (M05) failure is claimed, and nothing is inferred about duplicate charges or corrupted data in either direction. The concurrency findings are not resolved.
- The run overall concluded **failure**. Not rerun. Log kept in the session scratchpad only.

### 3.4 Owner verification procedure

`docs/engineering/RW_B2_OWNER_CHECKLIST.md` (V1–V10) checks the actual rewards screens in a browser, on a fresh fixture-v11 sandbox (`C:\gx-rwb2-sandbox`, port 8802).
- It does not repeat RW-B1's 83-assertion migration run.
- The earning path (50 → 257 → 7 points; 2 → 20 → 21 notices) was rehearsed by the implementing agent through the API on a disposable Linux server. The rehearsal is not owner evidence.

## 4. ACC-RW-B2 (owner acceptance, 2026-12-06, Beijing time)

**RW-B2 is accepted at exactly `788f6c7aaa384c0067b1be657a84520b4bb32468`, for continued development of the fictional classroom prototype.**

### 4.1 WIN-RW-B2-EVID (owner-executed and owner-reported)

Executed by the owner. The implementing agent did not execute, observe or independently verify it. The full record is `RW_B2_OWNER_CHECKLIST.md` §4.
- **Environment:** Windows 11 Pro; Node.js v24.22.3; Git 2.56.1.windows.1; a fresh sandbox `C:\gx-rwb2-sandbox`; loopback port 8802; `npm ci` installed 113 packages with 0 reported vulnerabilities.
- **Setup note:** the intermediate `git fetch` failed with a network error. The clone already contained the commit, and the detached checkout and SHA check succeeded.
- **Automated checks on the owner's machine:**
  - Vitest 146/146 files, **2615/2615** tests, 121.30 s (`npm.cmd test -- --testTimeout=30000`);
  - typecheck PASS;
  - production build PASS.
- **V1–V10: all PASS.** V3 has a documented procedural deviation: the observed values differ from the procedure's expectations, and the observed values stand.

| Check | Procedure expected | Owner observed |
|---|---|---|
| V3 | 257 / 257, 20 notices | **260 / 260, 21 notices**. One extra comment was posted before the first clock advance (+3, legitimate), and an extra post by 小林 gave the ninth weekly comment a distinct parent |
| V4 | 7 / 257, 21 notices | **10 / 260, 22 notices**; every remaining purchase button disabled |
| V6 | 21 unread → 0 | **22 unread → 0**; balance 10 and growth 260 unchanged |

These values are consistent with the accepted earning rules. They are recorded as observed and do not replace the procedure's expectations. The agent's Linux rehearsal (257/7/21) is separate and is not owner evidence.
- **Owner statement:** "V10 PASS. All five reset and isolation checks passed. Original installations, earlier sandboxes, databases and backups untouched: yes."

### 4.2 Hosted manual dispatch `47674624042` (independently verified by the owner)

All three jobs checked out `788f6c7`.

| Job | Result |
|---|---|
| Linux `146161432272` | PASS: Vitest 2615/2615, Playwright 508/508, audit 0 |
| Windows smoke `146161432394` | PASS, 46/46 |
| Windows unit `146161431954` | **FAIL, 2613/2615** (145/146 files, 615.38 s): the ninth hosted Windows failure, with two failed tests (§3.3d) |

### 4.3 The acceptance exception (explicit and narrowly scoped)

- **Scope:** the failed hosted Windows unit gate does not prevent RW-B2 functional acceptance or RW-B3 development.
- **Supporting evidence:**
  - the full physical Windows suite passed, as did the physical typecheck and build;
  - hosted Linux passed;
  - hosted Windows smoke passed 46/46;
  - the owner's V1–V10 passed.
- **What it is not:**
  - not a green hosted CI result;
  - not a resolution of the concurrency defects;
  - not a blanket exception for future checkpoints.
- **Still gated:** the final merge and controlled deployment remain separately gated. No real public operation is authorized.
- **Preserved:**
  - every D-RW-B2 disposition;
  - CR-012 and CR-013;
  - L-RW-1…8;
  - FC-B2-1, N51, L-M8-16 and every other inherited limitation.

The unresolved concurrency findings are consolidated for the eventual merge and deployment decision in `docs/engineering/CONCURRENCY_INVENTORY.md`.
