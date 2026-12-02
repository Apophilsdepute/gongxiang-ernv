# M08 Batch 3 report — minimal bilingual messaging UI, client identity safeguards, integration

**Status (2026-12-02, Beijing time): AUTHORIZED (AUTH-M08-B3) FOR T0 ONLY; T0 STOP GATE — the server session-generation change (§0.3) and the accepted identity-handler changes (§0.4) await owner approval. No application code changed.** Baseline: accepted Batch 2 tested code `d06433e` (`d06433e415eddc4492ea131d9632a556755ce5bc`), documentation head `ec3e78f` (`ec3e78f37d8226b3bc19bbb3e0ef882811bcf150`). `main` = `a4a6f87` (unchanged).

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
