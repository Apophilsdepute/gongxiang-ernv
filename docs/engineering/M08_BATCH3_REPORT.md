# M08 Batch 3 report — minimal bilingual messaging UI, client identity safeguards, integration

**Status (2026-12-02, Beijing time): FORMALLY ACCEPTED (ACC-M08-B3, §10).** Accepted tested code `7640f50` (`7640f50b3ba5e3619334e050b5f713bc4cbc1e62`); documentation head `845033d9274cdaf90d8ed81305f5ab41b9f901ac`. Final ACC-M08 pending the owner's Windows W1–W10.

**Status (2026-12-02, Beijing time): IMPLEMENTED AND VERIFIED under AUTH-M08-B3 and AUTH-M08-B3-T0-DECISIONS; PRESENTED FOR ACC-M08-B3; NOT ACCEPTED.** Tested code **`7640f50`** (`7640f50b3ba5e3619334e050b5f713bc4cbc1e62`) after AUTH-M08-B3-FIX-1 (§9); earlier tested code `81ed219` (`81ed21972081a9b77e3905f24b18a4a77d27838a`) stays in the record; T0 `2208bb1`. Baseline: accepted Batch 2 tested code `d06433e`, documentation head `ec3e78f`. `main` = `a4a6f87` (unchanged). §0 is the T0 record as submitted (its "NOT implemented" labels describe the T0 state).

<details><summary>T0 status line (historical)</summary>

**Status (2026-12-02, Beijing time): AUTHORIZED (AUTH-M08-B3) FOR T0 ONLY; T0 STOP GATE — the server session-generation change (§0.3) and the accepted identity-handler changes (§0.4) await owner approval. No application code changed.** Baseline: accepted Batch 2 tested code `d06433e` (`d06433e415eddc4492ea131d9632a556755ce5bc`), documentation head `ec3e78f` (`ec3e78f37d8226b3bc19bbb3e0ef882811bcf150`). `main` = `a4a6f87` (unchanged).

</details>

**INDEPENDENT HUMAN REVIEW NOT PERFORMED — OPTIONAL FOR THE M08 CLASSROOM PROTOTYPE UNDER CR-010 — REQUIRED BEFORE REAL PUBLIC LAUNCH.**

---

## 0. T0 — governance, investigation and proposals

### 0.1 Preflight (verified 2026-12-02)
- Remote `main` = `a4a6f87027f4aeb3ccc36db3c36c9060eb09b097`; remote feature branch = `ec3e78f37d8226b3bc19bbb3e0ef882811bcf150` = local HEAD; working tree clean.
- `git diff d06433e ec3e78f -- src tests package.json package-lock.json .github` is empty: application and tests are identical to the accepted tested code.
- Fixture `fixture-v8` (`FIXTURE_V8_VERSION`).
- Accepted baseline: Vitest 2166, Playwright 312, Windows smoke 26 (13 `@smoke` tests × 2 languages).
- **ACC-M08-B2** and **AUTH-M08-B3** are recorded together in this T0 checkpoint (decision log and the four status documents); there is no separate ACC-M08-B2 push.

### 0.2 Facts established by the investigation
**Server identity mutation points** (all on the shared, mutable `Session` object held in `SessionStore`, `src/server/session.ts`):

| Event | Where | Effect today |
|---|---|---|
| Login | `ops.ts:39–40` | old session deleted; new session object and cookie |
| Logout | `ops.ts:45–46` | old session deleted; new session object and cookie |
| Successful switch | `ops.ts:77` | `actingPersonaId = personaId` in place (also when re-selecting the same persona) |
| Failed switch (400 `invalid_persona`, 403 non-operator) | `ops.ts:72–75`, operator middleware | no change |
| Reset | `ops.ts:115` → `SessionStore.clearActingPersonas()` | every session's `actingPersonaId = null` in place; `reset_epoch` incremented |
| OPS recipient-confirmation context opened | `ops-m02.ts:125`, `ops-m02.ts:216` | `actingPersonaId = null` in place |
| OPS visit-consent context opened | `ops-visits.ts:42` | `actingPersonaId = null` in place |

Accepted tests assign `t.sessions.get(sid)!.actingPersonaId = …` directly (`orders-api.test.ts:226`, `recipients-api.test.ts:76`) and pass plain `{operator, actingPersonaId}` literals to helpers; no code spreads, clones or serializes a stored `Session` object.

**FIX-1 helper:** in every messaging and moderator write handler the asynchronous body read inside `liveIdentity.writeBody` is the only `await`; everything after the final identity check runs synchronously into the store's `transactionStrict`, where account, booking, block, phase and moderator authority are re-read (`grep await` over `messages.ts` and `mod-messages.ts`).

**Client identity handlers** (each calls the server, then `refreshSession()`):

| Handler | File:line | Identity effect on success |
|---|---|---|
| Operator login | `screens/D00.tsx:23–26` | new server session (new cookie, no persona) |
| Persona switch | `screens/D00.tsx:70–76` | acting persona set (or re-selected) |
| Logout | `screens/OPS.tsx:66–67` | new server session |
| Reset | `screens/OPS.tsx:52–58` | personas cleared; epoch change (App remounts via `api.onEpochChange`) |
| Visit-consent context | `screens/OpsVisitConsent.tsx:35` | acting persona cleared |
| Recipient-confirmation context | `screens/RecipientConfirm.tsx:46` | acting persona cleared |
| OPS visit desk context | `screens/OpsVisits.tsx:225` | acting persona cleared |
| Initial resolution, focus | `App.tsx:178–192` (`refreshSession` on mount and on `visibilitychange`) | reads `/api/session` |

All tabs of one browser profile share one session cookie, so a switch in one tab changes the server identity of every tab; comparing persona ids alone cannot detect A → B → A performed elsewhere.

### 0.3 Proposal S — server-side session generation (L-M8-15 remediation; NOT implemented)
**Representation.** A per-session, monotonic, non-negative integer *authorization generation*, kept privately inside `SessionStore` (a `WeakMap<Session, number>`). The `Session` type keeps its exact shape `{operator, actingPersonaId}`; `actingPersonaId` becomes an enumerable accessor on store-created session objects whose setter increments the generation on **every successful assignment**, including re-selection of the same persona and assignment of `null`.

**Why an accessor:** every authoritative identity mutation in the table above already assigns `actingPersonaId` (or replaces the session object), so all of them advance the generation **without modifying** `ops.ts`, `ops-m02.ts` or `ops-visits.ts`, and accepted tests that assign the property directly keep working.

**Exact server changes (two files):**
1. `src/server/session.ts` (accepted infrastructure): `create()` builds the session with the accessor; new read-only `SessionStore.generation(session): number`; `get`, `delete` and `clearActingPersonas` keep their signatures and behaviour (the last now also advances every session's generation through the setter).
2. `src/server/routes/messages.ts` (`liveIdentity`): `Who` gains `generation`, read in `who()` from `sessions.generation(c.get('session'))`; after the body read `writeBody` refuses when the fresh generation differs from the captured one — 401 `no_persona` if no persona is acting, otherwise 409 `viewer_changed` with the caller's own fresh viewer (the existing envelope). The moderator routes inherit it through the shared helper. No other route changes.

**Semantics:**
| Event while a mutation is parked at its body read | Today | With S |
|---|---|---|
| A → B | 409 (account changed) | 409 |
| A → B → A | **commits as A** (L-M8-15) | **409** (generation advanced twice) |
| Re-select A (A → A) | commits | 409 (conservative) |
| Logout / login (session replaced and deleted) | 401 | 401 (unchanged) |
| Reset (persona cleared, epoch changed) | 401 | 401 (unchanged) |
| Reset then re-select A | 409 (epoch) | 409 |
| OPS context opened (persona cleared) | 401 | 401 |
| Failed switch (400/403) | no effect | no effect (no assignment, no advance) |

There is still no `await` between the final identity check and the synchronous transaction; live account, booking, block and moderator authority stay inside the transaction.

**Contracts and compatibility.** No request or response contract changes; `/api/session` is unchanged. All accepted M01–M07 routes are unchanged in behaviour (they never read the generation). The per-session counter never leaves the server.

**Coverage — stated precisely:**
1. **A server request already in flight when the identity changes** (including A → B → A): **covered** by S, deterministically.
2. **A stale client operation that begins transmission only after the identity changed and returned to the same persona:** **not covered by S** — the request captures the then-current generation and `expected_viewer` (A) matches. Covered only by the client generation (§0.4: pending sends, drafts and retries are discarded when the client observes the change — in-tab synchronously, cross-tab via BroadcastChannel, best effort) or by an explicit request-generation binding (Option B below).
3. **A stale response arriving after the client identity changed:** **not a server concern**; covered only by the client generation (results discarded).

**Option B — explicit request-generation binding (owner decision; recommended to close case 2 server-side):**
- Server: one middleware line in `src/server/app.ts` beside `X-Demo-Epoch` adds response header `X-Session-Generation` (the caller's own session's opaque counter) to `/api/*`; `liveIdentity.writeBody` additionally refuses (409 `viewer_changed`) a write whose optional request header `X-Expected-Generation` differs from the fresh generation.
- Client: `src/client/api.ts` records the header (like the epoch) and lets the messaging module attach `X-Expected-Generation` to M08 writes; a changed generation is an identity change (detects A → B → A done in another tab on the next response, without relying on BroadcastChannel).
- Headers only: no JSON contract changes, no accepted-test changes expected. The counter reveals nothing beyond the caller's own session's number of identity changes.
- Files beyond §0.6's base list: `src/server/app.ts` (one middleware line; beyond "mount only") and `src/client/api.ts` (accepted client file).

**Deterministic regression tests (new suite `tests/integration/m08-session-generation.test.ts`, content-length gated-stream harness):** A → B → A pending → 409 and nothing written (fails before S, passes after); A → A re-selection pending → 409; failed switch (400, 403) pending → the mutation commits (no advance); reset → 401; logout/login → 401; generation advances exactly once per successful assignment (`SessionStore` unit cases: create, switch, re-select, clear, failed switch); moderator close and booking send/create/report through the same helper; a static check that no `await` follows `writeBody` in the M08 write handlers; with Option B, header present and stable across reads, a mismatched `X-Expected-Generation` → 409 with no write, an absent header → unchanged behaviour.

**Effect on accepted tests — one adaptation required:** `tests/integration/m08-stale-session.test.ts:166–178` ("documented residual: A → B → A … commits as A") pins the behaviour S removes. Proposed exact change: rename to "A → B → A within the pending window is refused (session generation; L-M8-15 remediated)" and replace lines 175–177 with `expect(r).toEqual({ status: 409, body: { error: 'viewer_changed', viewer: HANDLE['p-community'] } })` plus the existing "nothing written" check (`conversationMessages(t)` unchanged). No other accepted test is expected to change (to be confirmed by a full run after implementation; any other failure is reported, not edited).

**Remaining limitations after S (and B):** session generations are in memory (a server restart already logs everyone out); without Option B, case 2 depends on the client observing the change; L-M8-5 / L-B4-2 (no multi-device isolation) unchanged; accepted M01–M07 write routes are outside this remediation and keep their existing behaviour.

### 0.4 Proposal C — client identity safeguards (OD-M8-30, IC-M8-4; NOT implemented)
**New `src/client/identity.ts`:**
- a monotonic client *identity generation*; `currentGeneration()`, `onIdentityChange(listener)`;
- `announceIdentityChange()` — local advance **and** a BroadcastChannel post — called only after a server-confirmed identity change;
- a `BroadcastChannel('gx-identity')` listener that advances locally (never re-broadcasts) and asks App to re-read the session. Messages carry only `{ type: 'identity' }`: never ids, handles, names, message text, drafts or moderator evidence. Where BroadcastChannel is unavailable, the server and the next poll remain the enforcement.

**Exact accepted-handler changes (one import and one call each, placed after the server confirmed success):**
| File | Change |
|---|---|
| `screens/D00.tsx` | `LoginForm.submit`: `announceIdentityChange()` when `res.status === 200`; `PersonaPicker.enter`: the same on 200 (also on same-persona re-selection) |
| `screens/OPS.tsx` | `confirmReset`: on 200; `logout`: after the logout call succeeds |
| `screens/OpsVisitConsent.tsx:35`, `screens/RecipientConfirm.tsx:46`, `screens/OpsVisits.tsx:225` | after the server confirmed the context (persona cleared), before `refreshSession()` |
| `App.tsx` | (a) the epoch-change handler advances the identity (local only: every tab observes the epoch itself); (b) `refreshSession` advances when `operator` or `actingPersonaId` differs from the previous value (covers changes observed through 401s and focus); (c) subscribes the BroadcastChannel listener to `refreshSession`; (d) renders the new routes. Existing session, operator and demo controls are unchanged |

**Messaging client (`src/client/messaging.ts`), used by every messaging and moderator-report screen:**
- every request captures the identity generation at start; a result is discarded if the generation changed (stale responses, delayed polls, pending sends);
- every response's `viewer` must equal the client's current viewer; a **missing** `viewer` is never a match: the data is not applied and a neutral error is shown; a mismatch advances the identity; a 401 clears all messaging state and re-reads the session;
- on every advance: message arrays, inbox, request lists, block list, report sheet, moderator evidence, drafts, pending sends and retry state are cleared and the user returns to the inbox; drafts exist only in memory;
- a 404 on a thread drops it from every cache (hidden-thread removal) and returns to the inbox;
- `visibilitychange` → re-reads `/api/messages/summary` and compares `viewer` (suspended-tab recovery);
- exact retry reuses the original `client_msg_id`; a retry is never re-sent after an identity advance;
- with Option B, writes carry `X-Expected-Generation` and a changed `X-Session-Generation` advances the identity.

**Guarantees and limits (stated as such):** BroadcastChannel is same-origin, same-profile signalling, asynchronous and best effort (delayed in throttled or suspended tabs; never reaches other browsers or devices). It improves **display** clearing only; it is not authorization. The server (FIX-1, S, and with Option B the generation binding) is the enforcement for writes. No multi-device isolation is claimed (L-M8-5, L-B4-2).

### 0.5 Functional UI plan (within the accepted minimal scope)
- **消息 tab** (`Messages.tsx`): 聊天 / 消息请求 segments; conversation list with unread counts and booking/social markers (no previews); incoming and outgoing requests; declined-by-me list with reconsider; member directory; block list with unblock; guest state unchanged (guests see a neutral sign-in prompt; the guest smoke test asserts only the banner, language and title).
- **Conversation** (`Conversation.tsx`, `#/conversation/<th-id>`): history with older-page loading; composer; sending / sent / failed with exact retry; social `已读` receipt only; accept / decline / reconsider; block; report sheet (structured categories); read-only and neutral refusal states; the non-binding banner; for booking threads the role labels, the accountless-recipient explanation and a link back to the booking's structured controls.
- **Booking entry** (`Booking.tsx`, link only): 「预约会话」 opens the existing thread or, for an eligible reader, creates it.
- **Moderator** (`ModMessages.tsx`, `#/mod-messages`; link from `Mod.tsx`): report list, single-message evidence and close-only review.
- **Me** (`Me.tsx`, link only): entry to the block list.
- Plain-text rendering only (text nodes, `white-space: pre-wrap`, `overflow-wrap: anywhere`); no HTML, markdown or automatic links; bilingual copy in `i18n.ts`; neutral failure copy in `messages.ts`; minimal styling in `styles.css` using the existing design system.

### 0.6 Updated Batch 3 file allowlist
**Base (AUTH-M08-B3 §6):** new `src/client/{messaging,identity}.ts`, `src/client/screens/{Messages,Conversation,ModMessages}.tsx`; modified `src/client/{App.tsx,router.ts,i18n.ts,messages.ts,styles.css}`, `src/client/components/TabBar.tsx`; entry links only in `src/client/screens/{Booking,Me,Mod}.tsx`; new `tests/e2e/m08.spec.ts`, `tests/e2e/m08-support.ts`, `tests/unit/m08-client.test.ts`; `docs/engineering/{M08_BATCH3_REPORT,M08_IMPLEMENTATION_REPORT,M08_WINDOWS_RUNBOOK}.md` and governance files.

**Requested additions (need approval at this gate):**
- Proposal S: `src/server/session.ts`; `src/server/routes/messages.ts` (`liveIdentity` only); new `tests/integration/m08-session-generation.test.ts`.
- Proposal C handlers: `src/client/screens/{D00,OPS,OpsVisitConsent,RecipientConfirm,OpsVisits}.tsx` (one import and one call each).
- Option B (if chosen): `src/server/app.ts` (one middleware line) and `src/client/api.ts`.
- The §0.7 accepted-test adaptation.

**Unchanged:** schema, fixture, migration, dependencies, workflow, timeouts, SQLite settings; every other accepted file.

### 0.7 Accepted-test adaptations
- **Required with Proposal S:** `tests/integration/m08-stale-session.test.ts:166–178` (exact change in §0.3).
- **Expected none otherwise:** the guest `#/messages` smoke test (`tests/e2e/demo.spec.ts:32`) asserts only the banner, language, title and language button; `client-shell` route and tab tests are unaffected by additive routes; i18n parity is kept by adding every key in both languages (the existing `placeholder.messages.*` keys stay). Any further failure is reported, not edited.

### 0.8 Checkpoints and rollback points
| Checkpoint | Content | Rollback |
|---|---|---|
| T0 | This record and proposals | `ec3e78f` |
| T1 | Proposal S (+ Option B if chosen), `m08-session-generation` suite, the §0.7 adaptation | T0 |
| T2 | `identity.ts`, `messaging.ts`, accepted-handler calls, App wiring, `m08-client` unit tests | T1 |
| T3 | Screens, entry links, router, i18n, styles; `m08.spec.ts` zh/en × 375/1280 with 1–2 `@smoke` scenarios | T2 |
| T4 | Fresh code and security reviews; full gates; tested-code push CI; exactly one manual dispatch; Batch 3 and implementation reports; Windows runbook; documentation CI | T3 |

### 0.9 Test matrix (N- server, U- unit, E- browser)
| Area | Tests |
|---|---|
| L-M8-15 | N: A → B → A, A → A, failed switch, reset, logout/login, moderator close, booking writes, no-await check; (B) header binding |
| Identity generation | U: advance on switch, re-select, logout, reset, context open, broadcast receipt, epoch change, 401, viewer mismatch, missing viewer; stale result discard; draft/retry clearing |
| Social lifecycle | E: request (one message), accept, decline, reconsider, send, receipts, unread badge, reload persistence |
| Booking messaging | E: entry from booking, create when eligible, read-only phase, accountless explanation, role labels, revoked access disappears |
| Blocks | E: block, neutral refusal, block list, unblock |
| Reports and moderation | E: report sheet, moderator list, evidence, close; evidence cleared on identity change |
| Retry and rendering | U/E: exact retry with the same `client_msg_id`; HTML/markdown/URL/bidi strings render as plain text; line breaks kept |
| Identity in the browser | E: switch clears an open conversation; A → B → A; logout; reset; second tab cleared via BroadcastChannel; delayed response discarded (route interception) |
| Accessibility of layouts | E: zh/en × 375/1280, no horizontal overflow |
| Guest | E: guest `#/messages` neutral state; accepted guest smoke unchanged |
| Isolation | N: no unauthorized mutation or external effect (existing suites); E: no network beyond the loopback server |

Accepted baselines preserved: 2166 Vitest, 312 Playwright, 26 Windows smoke (new M08 `@smoke` scenarios are additive).

### 0.10 Owner Windows runbook (Batch 3 deliverable; outline)
`docs/engineering/M08_WINDOWS_RUNBOOK.md`: isolated `C:\gx-m08-sandbox`, `127.0.0.1` port 8798, start at `a4a6f87` (fixture-v7) then the Batch 3 tested code (fixture-v8 after upgrade), backup verification; W1–W10 as in `M08_PLAN.md` §M, reusing accepted M06/M07 booking paths, plus A → B → A and a second-tab clearing check; expected outcomes and failure reporting; never touching existing owner installations, databases or backups.

### 0.11 Owner decisions requested at this gate
1. Approve Proposal S (server session generation) with its two server files and new suite.
2. Choose whether to add Option B (header-based request-generation binding; `app.ts` one line, `api.ts`).
3. Approve the Proposal C accepted-handler changes (five screens, one import and one call each) and the App wiring.
4. Approve the §0.7 adaptation of `m08-stale-session.test.ts:166–178`.
5. Confirm the updated allowlist (§0.6).

---

## 1. AUTH-M08-B3-T0-DECISIONS (owner, 2026-12-02, Beijing time)
Proposal S approved; **Option B approved with a strengthened contract** (an opaque per-session token, a header that is **mandatory** on every M08 mutation and fails closed when missing or malformed, a response token that matches the response's identity snapshot); Proposal C approved with stale-response, out-of-order-refresh and generation-binding requirements; the `m08-stale-session.test.ts:166–178` adaptation approved; mechanical header-only updates approved in `tests/support/m08.ts`, `tests/support/m08-booking.ts` and the gated-stream harnesses of `m08-stale-session.test.ts` and `m08-booking-concurrency.test.ts`; the updated allowlist approved (`src/server/session.ts`, `src/server/routes/messages.ts` liveIdentity, `src/server/app.ts` generation metadata, `src/client/api.ts`, the five handler screens, the new suite). T1–T4 proceed without routine stops.

## 2. Implementation
### 2.1 Server (T1, `5d3da2e`)
- **`src/server/session.ts`:** every store-created session has a private generation; `actingPersonaId` is an enumerable accessor whose setter advances it on every assignment (switch, same-persona re-selection, clearing, `clearActingPersonas` on reset, the OPS recipient-confirmation and visit-consent contexts). A failed switch performs no assignment. Login and logout replace the session object, which carries a new random 16-hex instance id. `generationToken(session)` returns `<instance>.<counter>` (never the cookie or any secret) or null for a foreign object. The public `Session` type and every accepted OPS handler are unchanged.
- **`src/server/app.ts`:** `GET /api/session` adds `X-Session-Generation`, read synchronously from the same live session object as the JSON body (the authoritative synchronization point; JSON contract unchanged).
- **`src/server/routes/messages.ts` (`liveIdentity`):** `who()` captures the token and stamps the response with the token of the identity snapshot it computed; `writeBody()` after the body read: deleted session → 401 **with the stamped header removed** (a replaced session's token is never presented as current); fresh identity; account, reset epoch **or generation** changed → 409 `viewer_changed`; `X-Expected-Generation` missing or malformed → 400 `generation_required` (fail closed, before any lookup); different from the fresh token → 409 `viewer_changed`; then `expected_viewer` as before. No `await` follows before the synchronous store transaction (checked statically by a test).
- Every M08 mutation (`/api/messages/*`, `/api/mod/message-reports/*`) therefore requires the header; M01–M07 endpoints and all reads do not.

### 2.2 Client (T2–T3, `7eb1a68`, `0358a74`)
- **`src/client/identity.ts`:** the client identity generation; ordered `/api/session` syncs (`beginSync`/`applySync`: an older read never wins; a changed persona snapshot or generation token advances the identity — this also detects A → B → A done elsewhere); `checkResponse` (stale capture dropped; missing viewer never a match; a different viewer or a newer token on a current answer advances the identity and requests a resync); BroadcastChannel `gx-identity` carrying only `{ type: 'identity' }`, posted only by `announceIdentityChange()` after server success, never re-broadcast (unref'd under Node).
- **`src/client/messaging.ts`:** identity-bound polling (`useMsgLive`), one-shot reads (`readOnce`) and mutations (`mutate`): a mutation needs an established identity (known token and viewer) and is sent with the capture's `X-Expected-Generation` and `expected_viewer`; a retry passes the ORIGINAL capture, so it is never re-bound to a newer identity; a 401 or `viewer_changed` advances the identity; results arriving after an identity change are discarded.
- **`src/client/api.ts` (additive):** results carry the response's `generation`; `postBound(path, body, generation)`. Every M01–M07 call behaves as before.
- **`App.tsx`:** ordered `refreshSession` (out-of-order completions ignored); the messaging screens are keyed by the identity generation, so every identity change discards their state (conversations, drafts, pending sends, retries, evidence) and leaves an open conversation for the inbox; a reset-epoch change advances the identity; BroadcastChannel receipt advances the messaging identity and re-reads the session only while a messaging screen is open (§5.1); tab badge (unread + incoming requests; no previews; side-effect free).
- **Accepted handlers** (one import and one call each, only on server success): `D00.tsx` login and switch, `OPS.tsx` reset and logout, `OpsVisitConsent.tsx`, `RecipientConfirm.tsx`, `OpsVisits.tsx`.
- **Screens:** `Messages.tsx` (聊天 / 消息请求 incl. declined and reconsider / 成员 with one-message request and block / 屏蔽列表), `Conversation.tsx` (history with older pages, mark-read, social request actions, social `已读` only, plain-text bodies with `white-space: pre-wrap`, outbox with sending / failed / exact retry, report sheet, non-binding banner, link to the booking's formal controls, accountless explanation, neutral read-only reasons, block), `BookingChat` (`#/booking-chat/<bk>`: opens or, only when eligible, creates), `ModMessages.tsx` (list, single-message evidence, close-only). Entry links in `Booking.tsx`, `Me.tsx`, `Mod.tsx`. Bilingual copy in `i18n.ts`; neutral error mapping in `messages.ts`; minimal styles.

## 3. Accepted-test adaptations (all authorized by AUTH-M08-B3-T0-DECISIONS)
1. **`tests/integration/m08-stale-session.test.ts:166–178`:** renamed "A → B → A within the pending window is refused (session generation; L-M8-15 remediated, …)"; it now expects 409 `viewer_changed` with the caller's own viewer and asserts, against an explicitly captured pre-operation state, that no message, no audit row and no M08 table change occurred.
2. **`tests/support/m08.ts`:** `as()` returns a client (`bound`) whose POSTs to M08 mutation paths attach the token read from `/api/session` at the moment the operation is created; `generationOf()` helper. No assertion, setup or scenario changed. (`tests/support/m08-booking.ts` needed no change: all its writes go through `as()` clients.)
3. **Gated-stream harnesses** (`parked`) in `m08-stale-session.test.ts` and `m08-booking-concurrency.test.ts`: the token of the operation's original identity snapshot is captured first; the gated stream and the request are then created in one synchronous block. (A first version created the stream before the asynchronous token read; because a `ReadableStream` pulls on construction, `reading` resolved before the request was dispatched and one test observed the reset before the request started — found by the run and corrected; the race windows are now exactly the accepted ones.)

No other accepted test and no shared M01–M07 support file changed.

## 4. Test evidence (local)
| Suite | Tests | Covers |
|---|---|---|
| `m08-session-generation` (new) | 12 | SessionStore generation (assignments, re-selection, clear, reset, distinct instances, unchanged shape); `/api/session` token (own, opaque, not the cookie, per session and identity); reads stamped; failed switch does not advance; correct, missing and malformed tokens (400 before any lookup, no write); stale tokens after A → B → A, re-selection, reset + re-selection and from a replaced session (409, no write); no rate-budget use; every booking, report and moderator mutation route; M01–M07 writes and reads need no header; static no-await check |
| `m08-client` (new, unit) | 13 | identity generation, ordered syncs, A → B → A via the token, missing/mismatched viewer, BroadcastChannel payload and no re-broadcast, mutations unavailable before identity, generation binding of retries, delayed answers discarded, 409/401 handling, neutral copy, ids |
| `m08.spec.ts` (new, browser) | 12 × zh/en × 375/1280 = 48 | the scenarios of §0.9 incl. two `@smoke` (social conversation; cross-tab A → B → A) |

**Effectiveness against the original implementation:** with `src/server/{session.ts,app.ts,routes/messages.ts}` restored to their T0 versions, 8 of the 19 tests in `m08-session-generation` + `m08-stale-session` fail (including the in-flight A → B → A case); all pass with the Batch 3 code.

## 5. Review findings and dispositions
**Fresh AI code review** (independent agent; read-only; probes in a scratch copy): no Critical or High. It confirmed that `m08-session-generation` fails 7/10 on the pre-Batch-3 server, that every M08 POST goes through `writeBody`, i18n parity and dynamic keys, and hook hygiene.

| # | Severity | Finding | Disposition |
|---|---|---|---|
| M1 | Medium | The App-level unread badge stopped polling after a persona-to-persona change | **Fixed:** the polling hook restarts for the new identity |
| M2 | Medium | An operation refused locally as `unavailable` (identity not yet re-established) silently dropped the typed message; report, request and booking-chat entry gave no feedback; mark-read recorded before success | **Fixed:** the text stays as a failed outbox item for an exact retry; neutral copy and a resync; a capture without a server token may adopt the token of the SAME identity generation only; mark-read recorded only after success |
| M3 | Medium/Low | "A deleted session's token is never stamped" was untested | **Fixed:** new test (logout during a parked body read → 401 without the header); mutation-checked |
| L4 | Low | A session read issued before an announced change could restore the old token briefly | **Fixed:** every advance invalidates in-flight reads; unit test |
| L5 | Low | Message times shown in UTC | **Fixed:** Beijing time via the existing helper |
| L6 | Low | A failed session read looked like a sign-out | **Fixed** (same as security L2) |
| L7 | Low | Revalidation only on `visibilitychange` | **Fixed, scoped to the messaging screens:** also on window focus while a messaging screen is open (see §5.1) |
| L8 | Low | Read marks sent while the tab was hidden | **Fixed:** only while visible |
| L9 | Low | Accessibility: badge label, textarea labels, tab roles, dialog semantics | **Fixed:** hidden badge text, `aria-label`s, `aria-pressed` segments, `aria-modal` |
| I | Info | Redundant generation comparison; 409-before-400 when both apply; 9-digit counter bound; weak static no-await check; `bound()` always fetches a fresh token; hand-built booking-chat link | Kept (defence in depth; both refuse before lookup; unreachable bound); **static check strengthened** to the `liveIdentity` body; the helper's freshness is intended (stale tokens are covered by the new suite); the link uses a router-validated id |

**Adversarial security review** (independent agent; about 70 probes: about 60 HTTP probes with the gated-stream harness and 3 client probes): no Critical, High or Medium. The binding held for missing, empty, oversized, duplicated, malformed, forged and cross-session tokens, A → B → A, re-selection, every OPS context, reset, logout/login, oversized and understated bodies; no existence oracle (identical 400/409 across unreadable, unknown, unrelated and foreign targets); no method or path bypass; no token or cookie disclosure; no XSS (text nodes only, no `dangerouslySetInnerHTML`); BroadcastChannel spoofing only advances the local identity.

| # | Severity | Finding | Disposition |
|---|---|---|---|
| S-L1 | Low | Unread badge stopped after A → B (fails closed) | **Fixed** (= code review M1) |
| S-L2 | Low | A transient `/api/session` failure counted as an identity change (drafts discarded) | **Fixed:** the identity is only marked uncertain (mutations wait); unit test |
| S-I | Info | Whitespace-padded token accepted (Fetch trims); counter bound; viewer adopted before the first token (mutations still blocked); same-origin script can force a local identity reset; non-ASCII header values cannot be sent | Recorded; no change |

### 5.1 Regression found by the full browser run and corrected (accepted behaviour preserved)
The full Playwright run on `be515cd` failed 4 of 360: the accepted `tests/e2e/demo.spec.ts:129` "@smoke a reset in one tab clears stale state in another tab" (zh/en × 375/1280). The accepted M01 behaviour is that a stale tab learns of a reset **on its own next action** (the server refuses it). In `be515cd` three new App-wide effects re-read the session in the stale tab before that action and changed the accepted screen: the window-focus revalidation (L7), the BroadcastChannel receipt → resync, and the tab-badge poll's 401 → resync.

Correction (client only, `App.tsx` and `messaging.ts`; no accepted test edited):
- the resync after a BroadcastChannel signal, a viewer mismatch or a 401, and the focus revalidation, re-read `/api/session` **only while a messaging screen is open**; on every other screen the signal only advances the local messaging identity (all messaging state is discarded; nothing on accepted screens changes);
- the tab badge polls through its own API instance with no side effects (it never advances the identity, re-reads the session or reports a reset epoch); a count from an earlier identity is discarded.

The server binding is unaffected: a stale tab's M08 mutation is still refused by `X-Expected-Generation` (409) or 401. Result: `demo.spec.ts` + `m08.spec.ts` 70/70.

## 6. CI evidence (strictly sequential; no retry)
| Step | Run | Result |
|---|---|---|
| Tested-code push CI on `81ed219` | `46919389646`, attempt 1 | **passed** — Linux `143596295803` (Vitest 2191/2191, Playwright 360/360); Windows unit `143596295059` (2191/2191, 30 s default unchanged); Windows smoke skipped on push |
| Single manual dispatch on the unchanged SHA | `46922070615`, attempt 1 | **passed** — Linux `143606202403` (2191, 360); Windows unit `143606201709` (2191); **Windows smoke `143606202190` 30/30** (26 accepted + the two M08 `@smoke` scenarios × zh/en) |
| Documentation close-out push CI | recorded in the handover message | — |

After AUTH-M08-B3-FIX-1, the CI evidence for the corrected tested code `7640f50` is in §9.4.

`be515cd` was never pushed (the full local browser run found the regression in §5.1 before any push), so no CI run exists for it.

## 7. Deviations (for owner decision at ACC-M08-B3)
- **D-B3-1:** the session re-read after an identity signal, a viewer mismatch or a 401, and the focus revalidation, run only while a messaging screen is open (§5.1). Reason: the accepted M01 cross-tab reset behaviour (a stale tab learns of a reset on its own next action). On other screens the signal still discards all messaging state; the server binding is unchanged.
- **D-B3-2:** the tab badge (unread + incoming requests) polls without side effects through its own API instance; it is not part of the identity re-establishment.
- **D-B3-3:** `tests/support/m08-booking.ts` needed no change (all its writes go through `as()` clients); the approved header-only change there was not used.

## 8. Limitations and handover
- **L-M8-15: remediated within the tested scope** (server generation binding for every M08 mutation; demonstrated by `m08-session-generation` and the adapted `m08-stale-session`; 8 of 19 fail on the T0 server). Not claimed for M01–M07 writes, which are not generation-bound.
- **New, proposed:**
  - **L-B3-1:** client safeguards are best effort within one browser profile (BroadcastChannel is same-origin and best effort; a tab on a non-messaging screen re-reads the session on its next action or messaging visit). Writes are enforced by the server.
  - **L-B3-2:** a same-origin script can force a local identity reset through the channel (only advances the local identity; no data).
  - **L-B3-3:** a whitespace-padded token is accepted because Fetch trims header values (security review S-I).
- Unchanged: L-M8-16 unresolved; **L-M8-17 OPEN** (classroom only); L-M8-18 accepted; L-B4-2; **L-B2-2 OPEN**; B1-L10/B1-L11 unresolved; B1-L3/B1-L4; O-05/O-06 OPEN; M01 AC8 PENDING; the 30 s Windows default.
- **No change** to schema, fixture, migration, dependencies, workflow, timeouts or SQLite settings; no accepted test edited beyond the authorized adaptations; accepted server OPS handlers unchanged.
- **Owner Windows W1–W10** (`M08_WINDOWS_RUNBOOK.md`, tested code `7640f50`, new sandbox `C:\gx-m08-sandbox`, port 8798) remain mandatory before final ACC-M08.
- **INDEPENDENT HUMAN REVIEW NOT PERFORMED — OPTIONAL FOR THE M08 CLASSROOM PROTOTYPE UNDER CR-010 — REQUIRED BEFORE REAL PUBLIC LAUNCH.**

## 9. AUTH-M08-B3-FIX-1 — final client identity consistency check (owner, 2026-12-02, Beijing time)
The supervisor verified `81ed219`, `45a4ec6` and CI `46919389646`, `46922070615`, `46924648932`, and raised two source-level findings for confirmation, limited to `src/client/{App.tsx,identity.ts,messaging.ts}` plus additive regressions in the Batch 3 client and browser suites. The supervisor recommended accepting D-B3-1…3 subject to the findings, accepting L-B3-1…3 within classroom scope, and recording L-M8-15 as remediated within the demonstrated M08 server-side scope.

### 9.1 Findings: both confirmed by reproduction on `81ed219`
- **Finding 1 (entering messaging after a cross-tab change):**
  - Tab 1 was on 我的; tab 2 switched persona (A → B, A → B → A) or logged out; tab 1 then entered messaging by in-app navigation only (no switch, reload, focus or visibility event).
  - On `81ed219`:
    - the messaging screen rendered under the obsolete App session;
    - the server token stayed unknown, so the **first send failed locally** (A → B and A → B → A);
    - after a logout the private segments rendered until a messaging read returned 401.
- **Finding 2 (badge validation):** the badge applied any HTTP 200 answer with a string viewer. A response carrying a foreign generation token, or a viewer different from the established one, still showed its count (42).
- **Evidence:** the 16 new browser executions (4 scenarios × zh/en × 375/1280) **all fail on the `81ed219` client code and all pass after the correction**. The new `badgeCount` unit tests cannot run on `81ed219` because the function does not exist there.

### 9.2 Correction (`7640f50`; client only)
- **`identity.ts`:**
  - a `synced` flag: false after every identity change, true once an authoritative `/api/session` read has been applied;
  - `onSync` notification when the identity is re-established;
  - the first read after a change only establishes the new identity and does not advance it again, so an entered conversation is not discarded. A change detected while synced (e.g. A → B → A missed elsewhere) still advances.
- **`App.tsx`:**
  - messaging routes render only when synced;
  - entering one while not synced reads the session, retried every 2 s with one read at a time while unsuccessful;
  - a React state bumped on `onSync` guarantees the re-render.
  - Non-messaging screens still perform no proactive session read; the accepted `demo.spec.ts:129` behaviour is unchanged.
- **`messaging.ts`:**
  - the pure `badgeCount(cap, res)` applies a count only when the capture is an established identity (current, known and confirmed token, not uncertain), the response carries exactly that token, the viewer matches the identity's known viewer, and each count part is a non-negative safe integer. Otherwise it yields no count (0); an earlier identity's answer is dropped.
  - Out-of-order answers are ignored, and the badge reloads (read only) on `onSync`.
  - No session read, identity advance, viewer adoption, navigation or reset-epoch propagation.
- **Tests (additive only):**
  - `m08.spec.ts`: 4 scenarios (A → B, A → B → A, logout, badge generation and viewer mismatch with a positive control). Identity signals are awaited deterministically through a probe BroadcastChannel created after the app's. The badge proxy retries a reset pooled connection (`maxRetries`), because the 6 s poll outlives the server keep-alive (observed once as `ECONNRESET` in a full run, then 64/64 under repetition).
  - `m08-client.test.ts`: 5 tests (sync flag; `badgeCount` acceptance, viewer mismatch, unknown identity and side-effect freedom).
- No accepted M01–M07 test, server, schema, dependency, workflow or timeout changed.

### 9.3 Targeted fresh review (independent AI agent; read-only)
- No Critical or High.
- **Medium M1 fixed:** messaging could stay on loading after a failed read; it is now retried while open.
- **Lows fixed:**
  - the render gate used module state (now a React state bumped on `onSync`);
  - the badge stayed empty until the next poll after a change (it now reloads on `onSync`);
  - count parts were not validated individually (now each is);
  - the unit test did not assert the advance behaviour (it now does);
  - fixed waits in the e2e tests (replaced by a deterministic signal wait).
- **Re-review:** all fixes confirmed. One new Low (retry reads could pile up against a hanging server) was fixed with a single-flight guard; two Info items were addressed in a comment or need no change.

### 9.4 Evidence at `7640f50`
- **Local:** typecheck; Vitest **2196/2196** (2191 + 5); build; audit 0; Playwright **376/376** (360 + 16); `@smoke` mobile selection **30/30**.
- **CI (strictly sequential, no retry):**
  - Push CI `46940217005` attempt 1 passed (Linux `143672434373`: Vitest 2196/2196, Playwright 376/376; Windows unit `143672433549`: 2196/2196, 30 s default unchanged; smoke skipped on push).
  - The single manual dispatch `46943600134` on the unchanged SHA, attempt 1, passed (Linux `143685151597`: 2196 and 376; Windows unit `143685151128`: 2196; **Windows smoke `143685151716`: 30/30**).
  - Documentation CI: recorded in the handover.

### 9.5 Dispositions proposed for ACC-M08-B3
- **D-B3-1 (amended):** session re-reads after identity signals run only on messaging screens, **and entering a messaging screen after an identity change first re-establishes the session (§9.2)**.
- **D-B3-2 (amended):** the side-effect-free badge, **validated against the established generation and viewer**.
- **D-B3-3** unchanged.
- **L-B3-1…3** unchanged.
- **New L-B3-4 (Low):** while the session read keeps failing (offline or 5xx), an entered messaging screen shows the loading state, fail-closed, and retries every 2 s. After an identity change seen on a non-messaging screen, the badge shows no count until the session is next read (fail-closed).
- **L-M8-15:** remediated within the demonstrated M08 server-side scope.

## 10. ACC-M08-B3 — formal acceptance (owner, 2026-12-02, Beijing time)
- **Accepted** for the isolated, fictional classroom prototype, including AUTH-M08-B3-FIX-1, after independent supervisor verification of the references, the final changed-file inventory, the corrected source, the browser regression tests, the bounded test-proxy retry, the documentation close-out and all three CI conclusions.
- **References:** tested code `7640f50b3ba5e3619334e050b5f713bc4cbc1e62`; documentation head `845033d9274cdaf90d8ed81305f5ab41b9f901ac`; fixture-v8; `main` = `a4a6f87` (unchanged).
- **Verification:** Vitest 2196/2196; Playwright 376/376; Windows smoke 30/30; typecheck, build, audit. Push CI `46940217005`, manual dispatch `46943600134` and documentation CI `46948915376`, each attempt 1, passed (job ids in the decision log).
- **Scope:** T1–T4; Proposal S; mandatory Option B generation binding; Proposal C; all approved test adaptations; the minimal bilingual messaging UI; the documented review corrections; AUTH-M08-B3-FIX-1 (route-entry identity synchronization, single-flight session retry, identity-bound badge validation, out-of-order badge protection, five unit tests, sixteen browser executions) and the bounded `route.fetch({ maxRetries: 3 })` test-proxy network retry (not permission to retry assertions, weaken accepted tests or change application networking behaviour; the historical failed local runs and the connection-reset diagnosis stay in the record).
- **Decisions:**
  - D-B3-1 and D-B3-2 (as amended in §9.5) and D-B3-3 are accepted. D-B3-2, precisely: before the viewer is established, the badge relies on the matching authoritative session-generation token; once the viewer is known, it additionally requires the exact viewer match; the badge never adopts the viewer itself.
  - L-B3-1…4 are accepted within classroom scope.
  - L-M8-15 remediated within the demonstrated M08 server-side scope (this does not establish generation binding for M01–M07 mutations or instantaneous cross-tab display clearing).
- **Preserved:** L-M8-16 unresolved, **L-M8-17 OPEN**, L-M8-18, and every inherited limitation (**L-B2-2 OPEN**, B1-L10/B1-L11 unresolved, B1-L3/B1-L4, O-05/O-06 OPEN, M01 AC8 PENDING, the 30 s Windows default). CR-010 binding; no independent human review performed.
- **Next:** the owner's personal W1–W10 with `M08_WINDOWS_RUNBOOK.md` against `7640f50` in `C:\gx-m08-sandbox`, port 8798; final ACC-M08 is a separate decision. Not authorized: final ACC-M08, a PR, a merge, M09, the comprehensive redesign, rewards, deployment.

