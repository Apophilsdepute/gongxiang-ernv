# M10 Batch 3 report

## 0. T0 report (ACC-M10-B2, AUTH-M10-B3-T0, 2026-12-05, Beijing time)

This is a documentation-only checkpoint. No Batch 3 code, test, schema or fixture change is made. It stops for the owner's Batch 3 implementation authorization.

### 0.1 Acceptance recorded (ACC-M10-B2)
- **Batch 2 formally accepted** at implementation commit `7eb2023` (`7eb202333b13763c3e5be7c917422b0bffb9c3c3`, follow-up) and documentation head `0dfb27f` (`0dfb27f50f00cd35404dd52d91fbd3f6857f9aba`).
  - Evidence: Vitest 2495/2495; Playwright 432/432 locally on the follow-up code; push CI `47491667892` and documentation CI `47493392851` passed on attempt 1.
- **Dispositions:**
  - D-M10-B2-1 accepted. D-M10-B2-3 accepted under its earlier authorization. **D-M10-B2-2 stays conditional.**
  - L-M10-B2-2 and every inherited limitation keep their existing dispositions.
  - N131–N134 stay deferred to the pre-deployment safety backlog: neither satisfied nor cancelled.
  - **CR-012 stays open.** Independent AI review does not substitute for independent human review.
- **Recorded as they happened:**
  - The last Batch 2 local Playwright run (432/432 on `5879e47`) preceded the review fixes in `d0aab1d`. Final-code CI supplied the browser verification; this is accepted as a one-off exception.
  - The follow-up's local Playwright run needed an environment-only browser-build link: the container had headless shell build 1243, while Playwright 1.65.1 expects 1255 (report `M10_BATCH2_REPORT.md` §2.4).
  - **Windows smoke has not run on any M10 code.** Every M10 push CI skips it; the last passing Windows smoke is the M09 baseline (36/36, before M10). It must not be reported as passed for M10 until the Batch 3 manual dispatch runs it.
- Acceptance closes no inherited limitation, authorizes no deployment and establishes no production readiness.

### 0.2 Baseline (verified)
- Branch `claude/clever-wozniak-xqrc94`, HEAD `0dfb27f`, working tree clean, in sync with `origin`.
- CI on HEAD: `47493392851` passed (Linux and Windows unit; Windows smoke skipped on push). `main` = `5c97471` (unchanged).
- Baseline counts: Vitest 2495, Playwright 432. Windows smoke: no M10 run (§0.1).

### 0.3 G1–G5 verified against the repository

| Gap | Repository fact | Verified contract for Batch 3 |
|---|---|---|
| G1 | `reviewViewFor` (`src/store/reviews.ts`) returns `counterpart.review` (stars, tags, text, month) to the subject companion with **no id**. `reportReview` only accepts the subject companion of a released client→companion review (`reads && status === 'released'`). | Add `counterpart.review.id` under exactly that condition. Double-blind release, the public projection and `reportReview`'s own checks are unchanged. |
| G2 | `own` has `status: 'removed'` but no decision. The appeal target `review_decision` needs the `rd-` id. | Add `own.removal = { decision_id, reason_code, appeal_deadline, appealable, appeal }` for the author only, computed by the shared eligibility predicate (§0.6 Q1). A superseded decision is never shown as appealable. |
| G3 | No listing of own appealable decisions. `ownPost` shows `removal_reason` only; comments have no own view. | `GET /api/appeals/eligible`: the caller's own removal decisions (M09 post and comment, M10 review), each `{ target_kind, target_id, reason_code, decided_at, appeal_deadline, appealable, appeal }`. No content, author, reporter, moderator or evidence. It uses the same predicate as G2 and `fileAppeal`, so the three cannot disagree. Enforcement appeals stay in `GET /api/me/enforcement` (already complete). |
| G4 | `itemView` exposes only the item's own incident. Content decision ids are exposed nowhere. `evidenceOk` and `evidenceInvolved` exist (follow-up item 1). | `evidence_candidates: [{ kind, id, category, at, target? }]` in `GET /api/mod/enforcement/:id` only (not the queue). Built from the **same** `evidenceOk` and `evidenceInvolved` functions, for the item's subject, filtered by the requesting moderator's record-specific conflicts, valid at read time. `category` is the incident category, the M09 or M10 removal reason, or the message-report category; `target` (post or comment kind and id) only for content. `decideReviewItem` still revalidates evidence and conflicts at submission (unchanged). |
| G5 | The `recurring_offer` notice projects `{ route: 'recurring_plan', id }` for the companion. `GET /api/recurring-plans/:id` is owner-only (404). The notice row has `plan_id` and the dedup key `recurring_offer:<instance id>`, and the instance row holds `proposal_id`. | For the companion: `{ route: 'recurring_offer', proposal_id, plan_ref }`. `proposal_id` comes from the stored instance; `plan_ref` (the opaque plan id, nothing else) only while the plan is `active`. The notice is shown only while the viewer is that proposal's companion. Opening it lands on the accepted M05 proposal view, which applies its own state and authorization (expired, withdrawn, rejected or agreed proposals render as they do today). The owner's projection is unchanged. |

### 0.4 Allowlist proposed for Batch 3

**Backend (G1–G5 only; no other server behaviour):**
- `src/store/reviews.ts` (G1, G2: `reviewViewFor`);
- `src/store/appeals.ts` (G2 and G3 predicate and listing; Q1 if approved);
- `src/server/routes/appeals.ts` (`GET /eligible`);
- `src/store/enforcement.ts` (G4: `itemView` / `modEnforcementItem`);
- `src/store/account-notices.ts` (G5);
- `src/store/community.ts` (read-only export of the effective-decision check for Q1, if approved);
- `src/server/routes/recurring.ts` (only if Q2 = B).

**Frontend:**
- New:
  - `src/client/m10.ts`: typed reads; writes with `X-Expected-Generation` and `expected_viewer` through the existing identity helpers.
  - Screens `src/client/screens/Favorites.tsx`, `RecurringPlan.tsx`, `Review.tsx`, `Enforcement.tsx`, `Appeal.tsx`, `ModEnforcement.tsx`, `ModReviews.tsx`, `ModAppeals.tsx`, `Policy.tsx`.
- Modified:
  - `src/client/router.ts`: routes `favorites`, `plans`, `plan/<id>`, `review/<bk>`, `enforcement`, `appeal/<id>`, `appeals`, `mod-enforcement`, `mod-reviews`, `mod-appeals`, `policy`.
  - `src/client/App.tsx`: route cases; the restriction banner.
  - `src/client/i18n.ts`: zh and en keys only.
  - `src/client/notification-center.ts`: target mapping for `recurring_plan`, `recurring_offer`, `enforcement`, `appeal`; the review notices keep `booking`.
  - `src/client/styles.css`: scoped classes only, if needed for 375 px.
  - `Companion.tsx`: ♡ toggle; public reviews block.
  - `Booking.tsx`: review entry, Book again, Make recurring, the M07 incident (complaint) link for closed visits.
  - `Me.tsx`: favorites, plans, account status and appeals entries.
  - `Mod.tsx`: three entries.
  - `NotificationCenter.tsx`: rendering M10 kinds.
  - `Negotiation.tsx` and `Conversation.tsx`: the policy link only.
  - `OrderForm.tsx`: the policy link only.

**Tests and documents (new):**
- `tests/integration/m10-b3-contracts.test.ts` (G1–G5 and Q1);
- `tests/e2e/m10.spec.ts`, `tests/e2e/m10-support.ts`;
- `docs/engineering/M10_WINDOWS_RUNBOOK.md`, `M10_IMPLEMENTATION_REPORT.md`, `M10_SECURITY_NOTES.md`;
- this report.

**Not modified:**
- schema, fixture, migration, reset;
- accepted tests;
- the M05 proposal store and routes, `bookings.ts`, visits, payment, messaging, community rules;
- dependencies, workflows, timeouts.

### 0.5 Requirements → API → screen → authorization → tests

| Requirement | API (existing unless marked) | Screen / entry | Authorization (server) | Tests |
|---|---|---|---|---|
| PR-004 favorite | `GET /api/favorites`, `PUT/DELETE /api/favorites/:profileId` | ♡ on `Companion.tsx`; `Favorites.tsx` from 我的 | owner only; manager scope only while live-authorized | N1–N15 (B2); E1 |
| PR-004 rebook | `GET/POST /api/bookings/:id/rebook` | Book again on `Booking.tsx` (closed visit) | the source booking's requester side; `createFromProfile` rules; D-M10-B2-1 reason | E1 |
| PR-004/021 recurring | `/api/recurring-plans` (create, list, get, offer-next, skip, end), `/:id/leave` | `RecurringPlan.tsx` (`#/plans`, `#/plan/<id>`); Make recurring from `Booking.tsx` (prefill from `rebook`) | owner live authority; per-instance consent and payment through M05/M06 screens | N16–N40 (B2); E2–E4 |
| Companion leave (G5) | notice target (+ Q2) | notification item → proposal; Leave action | plan's companion only; 404 otherwise; no plan data | G5 tests; E4 |
| PR-015 reviews | `GET/POST /api/bookings/:id/review` | `Review.tsx` (`#/review/<bk>`) from `Booking.tsx` | eligibility and ownership matrix; sealed until mutual or window end | N41–N80 (B2); E5 |
| Public reputation | `GET /api/companions/:profileId/reviews` | block on `Companion.tsx` | ≥ 3 released; items with no id, author, booking or exact time | N-I10 key set (B2); E6 |
| Review complaint (G1) | `POST /api/reviews/:id/report` | Report on the counterpart block in `Review.tsx` | subject companion, released only | G1 tests; E7 |
| REV complaint (incident) | accepted M07 incident filing | link on `Booking.tsx` | accepted M07 rules (post-settlement flag) | N81–N84; E7 |
| PR-035 restriction view | `GET /api/me/enforcement`, `/api/me` status | banner (`App.tsx`), `Enforcement.tsx` | own only; category terms | E8 |
| Appeals (G2, G3) | `POST /api/appeals`, `GET /api/appeals/:id`, **new** `GET /api/appeals/eligible` | `Appeal.tsx` from `Enforcement.tsx`, `Review.tsx`, own posts (`#/appeals`) | author or subject; one per decision; window; shared predicate | N111–N126; G2, G3 tests; E9, E10 |
| Moderator enforcement (G4) | `GET /api/mod/enforcement[/:id]`, `/:id/decide`, `/:id/lift` | `ModEnforcement.tsx` from `Mod.tsx` | moderator; historical conflicts; revalidation at decide | G4 tests; E9 |
| Moderator reviews and appeals | `/api/mod/reviews`, `/api/mod/appeals` | `ModReviews.tsx`, `ModAppeals.tsx` | moderator; independence | E5, E9, E10 |
| PR-036 policy | static client page (OD-M10-25) | `Policy.tsx`; links from the order form, negotiation, booking chat and the plan sheet | public | N135–N140 (static check that no code reads `messages.body`); E11 |
| Notices | `/api/me/notification-center` | `NotificationCenter.tsx` | I-18 projection | N127–N130; E8, E11 |

### 0.6 Findings needing an owner decision

- **T0-B3-Q1 (contradiction, store correction): a superseded removal can still be appealed.**
  - Facts: `appeals.ts` `targetOf` checks only that the decision is a removal by the caller's content, within 14 days. It does not check that the decision is still in force: a later restore, keep or re-removal on the same target, or a restored review.
  - So the G2 and G3 condition "superseded decisions are never appealable" would contradict `POST /api/appeals`.
  - **Recommendation:** one shared predicate in `appeals.ts`: decision exists, caller is the subject, still the effective decision, inside the window, no appeal yet. It would be used by `fileAppeal`, G2 and G3.
  - For enforcement actions §Q.6 is unchanged: expired or lifted actions stay appealable as record-only.
  - The change narrows `fileAppeal` only; no accepted test asserts the opposite (to be confirmed by the full suite).
- **T0-B3-Q2 (scope): where the companion finds Leave.**
  - A: notice-only, as G5 approves. A companion who opens the offer from 我的协商 instead sees no Leave action.
  - B (recommended): also add a companion-only `GET /api/recurring-plans/offers` in `recurring.ts`. It would list `{ plan_ref, proposal_id }` for active plans that offered the caller an instance, and nothing else. The accepted M05 proposal store stays unchanged.
- **T0-B3-Q3 (scope confirmation): no OPS enforcement screen in Batch 3.**
  - §Q.7 mentions new OPS enforcement controls behind `operatorGeneration`. Batch 2 implemented none, and W1–W10 need none: W1 uses the inherited OPS restriction and the account-status route.
  - Recommendation: none in M10. The OPS status route stays as accepted.
- **T0-B3-Q4 (accepted-test risk, process only).** New entries on 我的, 审核 and the companion profile could collide with broad text locators in accepted Playwright tests (for example `getByText('王阿姨')` with `toHaveCount(0)`), or with the 375 px overflow tests.
  - Rule: new elements use `data-testid` and scoped classes, and the full suite runs after each screen.
  - If an accepted test still fails, it is reported, not edited (the batch stops).

### 0.7 Verification plan
- **Contracts (Vitest, new `m10-b3-contracts.test.ts`):**
  - G1: id only for the subject companion and only after release; absent for the client, another companion, a manager, a guest and before release.
  - G2 and G3:
    - author only; no other person's data;
    - superseded, restored, kept, deleted target and out-of-window decisions are not appealable;
    - an appealed decision shows its appeal;
    - G2 equals G3 equals the `fileAppeal` outcome for every case (table test).
  - G4:
    - unrelated subject; superseded M09 decision; held review; restored content; moderator conflict per record kind;
    - a candidate invalidated between read and submit is refused at decide;
    - candidates never carry text or reporter.
  - G5:
    - the companion gets `proposal_id` and `plan_ref`; no plan fields;
    - `plan_ref` disappears when the plan ends;
    - expired, withdrawn and rejected proposals stay navigable with M05's own state;
    - the owner's projection is unchanged; another account cannot see the notice.
- **Adversarial and privacy:**
  - the I-10 key-set test on public reviews and on every new field;
  - JSON leak scans (no reporter, moderator, recipient name or plan pattern in companion or public responses);
  - generation and `expected_viewer` on every new client write path (existing server tests); an A → B identity switch discards stale M10 screens (the M08 and M09 client patterns).
- **End to end:** E1–E11 (zh/en × mobile/desktop = 44 executions); expected Playwright 432 + 44 = 476. `@smoke`: E1, E5 and E9 on mobile (6), so Windows smoke is expected at 36 + 6 = 42, reported only from the manual dispatch.
- **Gates:**
  - typecheck, build, full Vitest and full Playwright on the final code before any push;
  - one independent AI code and security review;
  - sequential push CI, then one manual dispatch (Linux, Windows unit, Windows smoke);
  - a Windows payment 500 or another L-B2-2-class failure is reported with job and test, and gets no rerun without owner authorization.

### 0.8 Guided demo (PR-043, walkthrough step 9)
- **No new demo mechanism.** It reuses the accepted ones: OPS persona switching (login and choosing a person), the OPS demo clock (`ops-visits`) to complete visits and close review windows, the OPS recipient-consent simulation for accountless recipients, the second moderator seeded in Batch 1, and the authorized reset.
- **Scripted path (also the E-test and W-runbook basis):**
  1. 王阿姨 completes a visit, ♡ 小陈, then Book again (E1).
  2. 李女士 makes the booking recurring; 小陈 agrees on instance 1; OPS consent; pay (E2–E4).
  3. Both sides review, then release; 小陈 sees the client review and can report it (E5, E7).
  4. An urgent incident restricts the companion (banner) (E8).
  5. 审核员 赵老师 confirms a suspension from an evidence candidate; the subject appeals; the second moderator decides (E9).
  6. A removed post is appealed and the restore is blocked (E10).
  7. The policy page (E11).
- Seeds stay unchanged (OD-M10-22: no seeded M10 rows); every step is created live through the API, as in M07–M09.

### 0.9 Not authorized
- Batch 3 implementation (pending the owner's authorization and Q1–Q4);
- schema, fixture or accepted-test changes;
- visual integration, mascot or photographic assets;
- rewards; external integrations; deployment;
- a PR, a merge or any change to `main`;
- any access to the owner's Windows installations, databases or backups.

### 0.10 T0 resolution (AUTH-M10-B3-T0-RESOLUTION, AUTH-M10-B3, 2026-12-05, Beijing time)

Rollback checkpoint `4af101f` (CI `47495723911` passed); `main` = `5c97471` (preserved). This section is recorded before any Batch 3 implementation, as the authorization requires.

**Q1 — approved (store correction).**
- One shared eligibility predicate in `src/store/appeals.ts`, used by `fileAppeal` (inside its `transactionStrict`, re-read after the body), by G2 (`own.removal` in `reviewViewFor`) and by G3 (`GET /api/appeals/eligible`).
- Eligible only if: the decision exists and is a removal; the caller is its subject (author); it is still the **effective** decision on its target (no later decision on the same post, comment or review, so a superseded or overturned removal is not eligible); it is inside the 14-day window; no appeal exists for it.
- Ownership, deadline, duplicate-appeal, target-kind and authorization rules are preserved. Discovery is never authorization: `fileAppeal` re-evaluates the predicate at submission.
- Enforcement-action appeals keep §Q.6 (expired or lifted actions remain appealable, record-only reversal).
- No existing appeal row is rewritten; no new appeal state.
- Regression tests: superseded decision, overturned removal, expired deadline, unrelated author, duplicate appeal, eligibility changing between discovery and submission.

**Q2 — Option B approved.**
- New companion-only `GET /api/recurring-plans/offers` in `src/server/routes/recurring.ts` (registered before `/:id`), backed by a read in `src/store/repeat.ts`.
- Response: `{ offers: [{ proposal_id, plan_ref }] }` for the caller's own offered instances on plans that are currently `active` and of which the caller is the companion. Nothing else: no schedule, recipient, owner, family or plan pattern data, no other companion's offers.
- Inactive plans produce no entry, so no Leave action is shown for them. The proposal screen shows Leave whenever the proposal appears in this list, whatever the entry point (notification, 我的协商 or a direct link). Leave uses the existing `POST /api/recurring-plans/:id/leave`, which revalidates on the server.
- Positive and adversarial tests (owner, other companion, guest, moderator, ended plan, leak scan).

**Q3 — no new OPS enforcement screen; plan references:**

| Plan reference | Requirement | Disposition |
|---|---|---|
| §C.4 lines 185–186, OD-M10-16, §Q.7 line 892 | OPS account-status writes through the ledger; clear lifts only `ops_simulated`; `still_restricted` | **Satisfied** by existing authorized functionality (Batch 2: `m10-b2-http.test.ts` "OPS account-status", migration tests). Batch 3 adds one test variant: an OPS clear while a **human suspension** is active reports `still_restricted: true` (N91–N95 coverage was for a temporary restriction only). |
| §C.4 line 184, N95 | Inherited restriction converted and not silently cleared | **Satisfied** (Batch 1 migration tests). |
| §C.8 line 281 | "OPS mutations use `operatorGeneration`" | **Satisfied for every OPS mutation M10 adds: none.** The accepted `/api/ops/account-status` keeps its inherited contract without generation binding (AUTH-M10-B1 T0-Q1, L-M10-B1-1). |
| §Q.7 line 927 | "New OPS enforcement controls use `operatorGeneration`" | A conditional rule, not a mandate. §E.4 (API), §H (screens) and §J (batches) define no OPS enforcement endpoint or screen. **Outside the intended M10 implementation scope**; no requirement is deferred or cancelled. |
| §C.8 line 283 race "the OPS clear versus a moderator suspension" | | Covered by the composition rule (recompute inside the transaction); Batch 3 adds the variant test above. |

No contradiction with a mandatory accepted requirement was found. OPS persona switching, clock controls, reset and the moderator enforcement workflow are preserved unchanged.

**Q4 — acknowledged.** New elements use `data-testid` and scoped classes; 375 px without horizontal overflow, clipped actions, inaccessible controls or obstructed navigation. The accepted Playwright suite runs at the integration checkpoints (after the backend, after the screens, after the E2E tests). A failing accepted test is investigated (functional regression, selector collision or environment) and **never edited**; the batch stops and reports it.

**Final backend allowlist:**
- `src/store/appeals.ts` (Q1 predicate; G3 listing);
- `src/store/reviews.ts` (G1, G2);
- `src/store/enforcement.ts` (G4 `evidence_candidates`);
- `src/store/account-notices.ts` (G5);
- `src/store/community.ts` (read-only effective-decision export for Q1, only if needed);
- `src/store/repeat.ts` (Q2 read);
- `src/server/routes/appeals.ts` (`GET /eligible`);
- `src/server/routes/recurring.ts` (`GET /offers`).
No other server file; the routes are already registered in `app.ts` (no change there).

**Final frontend allowlist:** as §0.4, plus `src/client/screens/Negotiation.tsx` also carrying the companion's Leave action (Q2) in addition to the policy link. `NotificationCenter.tsx`, `notification-center.ts` as §0.4.

**Tests and documents:** as §0.4.

**Requirement mapping:** §0.5 stands, with these rows updated: "Companion leave (G5)" → API: notice target and `GET /api/recurring-plans/offers` (Q2); screen: the proposal view from any entry point; tests: G5 and Q2 contracts, E4. "Appeals (G2, G3)" → authorization: the shared Q1 predicate, revalidated in the `fileAppeal` transaction. "OPS enforcement" → Q3 table above.

**Exclusions unchanged:** broader visual integration, mascot, photographic assets, rewards and coupons, new seeded demo records, schema or fixture changes, unrelated refactoring, external integrations, deployment, a PR, a merge or any change to `main`.

## 1. Batch 3 implementation (AUTH-M10-B3-T0-RESOLUTION, AUTH-M10-B3, 2026-12-05, Beijing time)

Rollback point `4af101f` (T0) and the T0-resolution record `dad80a3` (push CI `47504873134` passed on attempt 1). Backend commit `a8f28c6`; tested code **`28e3fc1` (`28e3fc1867faed592d798536d0ec489a496c50f0`)** (client, browser tests and the review fixes in `a30a3d4`, plus the 375 px style fix after push CI `47511382899`, §1.7). `main` = `5c97471` (unchanged). Presented for **ACC-M10-B3**; not accepted.

### 1.1 Delivered

**Backend (`a8f28c6`, final backend allowlist §0.10 only):**
- **Q1:** one eligibility predicate in `src/store/appeals.ts`, used by `fileAppeal` (re-evaluated inside its `transactionStrict`), by G2 (`own.removal` in `reviewViewFor`) and by G3 (`GET /api/appeals/eligible`). Superseded or overturned removals, closed windows, other authors and duplicates are not eligible. No appeal row is rewritten; no new state. A superseded decision is refused as `invalid_transition` (the existing code).
- **G1:** the released client review's id, for its subject companion only. **G2:** `own.removal` for the author. **G3:** the eligible-appeal listing. **G4:** `evidence_candidates` on the moderator item (kind, opaque id, category, time; conflict-filtered with the decide rule; no text or reporter). **G5:** the companion's `recurring_offer` notice targets the proposal with an opaque plan reference only.
- **Q2:** companion-only `GET /api/recurring-plans/offers` → `{ offers: [{ proposal_id, plan_ref }] }` for the caller's own instances on **active** plans.
- **Q3:** no OPS enforcement screen or endpoint; one added test, an OPS clear during an active human suspension reports `still_restricted: true`.

**Client (bilingual zh/en; the current visual system; scoped `data-testid`s):**
- `src/client/m10.ts`: typed reads through the M09 identity-bound live read (`viewer` required); writes only through the generation-bound helpers (`X-Expected-Generation` and `expected_viewer`): POST via the accepted `mutate`, PUT and DELETE via `api.putBound` / `api.deleteBound` with the same checks; error mapping (including field-level refusals from the live profile check); `useShownVersion` (writes carry the version the person was shown).
- Screens: 我的收藏 (`#/favorites`), 定期陪伴 (`#/plans`, `#/plan/<id>`), 评价 (`#/review/<booking>`), 账户状态 (`#/enforcement`), 我的申诉 and 申诉详情 (`#/appeals`, `#/appeal/<id>`), 账户处置审核, 评价审核, 申诉审核 (`#/mod-enforcement`, `#/mod-reviews`, `#/mod-appeals`), 平台规则 (`#/policy`).
- Entry points: 我的 (restriction banner and five entries), the companion profile (♡ per scope; public reviews), the booking (review link, 再次预约, 设为定期), 审核 (three links), 通知 (M10 notice kinds and targets), the proposal (the companion's Leave, shown only for proposals listed by `/offers`; the policy link), the booking chat and the order form (policy link).

### 1.2 Guided demo (the §0.8 path, walked through on the real UI and APIs)
- Steps 3–7 are E5, E7, E8, E9, E10 and E11.
- **Step 1 adaptation:** 王阿姨's Book again is refused live, because 小陈's current profile does not offer mahjong (Path A). The refusal now says so (`m10.errField.category`; asserted in E5). The successful Book again uses 李女士 (Path B, chat; E1).
- **Step 2:** walked through end to end once, in a temporary browser script that was not committed:
  - offer instance 1; 小陈 agrees; booking; OPS consent; payment → the instance shows 已预约;
  - the next offer is available only after the slot (D-M10-B2-1);
  - instance 2 booked, paid and cancelled → 已取消, and the next offer is available at once;
  - instance 3 is a fresh request.
  - E2–E4 cover the UI parts.
- **Demo-time rule found during the walkthrough:** a visit completed at its arrival time leaves its agreed request live until the slot starts (M05). The plan's next offer and Book again therefore need the demo clock moved past the slot (「跳至结束时间」). The runbook and the browser-test setup do this; no behaviour was changed.

### 1.3 Evidence
- Typecheck and build passed.
- Vitest **2512/2512**: 2495 accepted plus 17 new (`m10-b3-contracts`). No accepted test changed.
- Playwright **476/476** (432 accepted + 44 new: E1–E11 × zh/en × mobile/desktop), on the pre-review client, on `a30a3d4`, and again on the final code `28e3fc1` (`28e3fc1867faed592d798536d0ec489a496c50f0`) after the style fix. Vitest 2512/2512, typecheck and build were also re-run on `28e3fc1`.
- The accepted suite passed **432/432** at the screens checkpoint, before any new browser test existed. No accepted test, schema, fixture, dependency, workflow or timeout change.
- `@smoke`: E1, E5 and E9 → 6 mobile executions, so Windows smoke is expected at 36 + 6 = **42**. That figure is reported only from the manual dispatch (§1.7).
- **Browser environment (local runs):**
  - Playwright 1.65.1 expects headless shell build 1255. The container provides build 1243 (Chrome for Testing 158.0.8127.88).
  - The expected path `/opt/pw-browsers/chromium_headless_shell-1255` is a container-only symlink to build 1243, created in the Batch 2 follow-up. No repository change.
  - Local runs are therefore **not** exact pinned-browser verification. The CI runners install Playwright's own pinned browsers.
  - Local Node 22.23.5 (the project's Windows target is 24.15+; CI uses the workflow's version).

### 1.4 Independent AI review (one focused code and security review)
No Critical. No leak or client-side authorization was found; the review confirmed:
- Q1 revalidation inside the transaction;
- the `/offers`, G1, G4 and G5 projections;
- public reviews free of ids;
- every M10 write identity-bound.

| Finding | Disposition |
|---|---|
| **H1** — the moderator's Lift posted the review-item id; it always answered 404 | **Fixed**: Lift addresses the action id (validated as `ea-…`); E8 now lifts the temporary restriction in the UI and checks that the account is active again. |
| **M1** — a decision that completed after the moderator had re-selected could close and annotate the new selection (the M09 race) | **Fixed** with selection generations (the AUTH-M09-POSTMERGE-FIX-1 rule). E9 now holds the decision's answer while the item is closed and re-opened. Mutation check: with the guard removed, E9 fails. |
| **M2** — the plan form's "first date" was ignored (the server starts at the next matching weekday) | **Fixed in the client, no contract change**: the form asks for the weekday; the plan page shows the server's next date. |
| **L1** — writes used the latest polled version, not the one shown | **Fixed** in the plan and moderator-enforcement screens (`useShownVersion`). The first attempt re-captured the stale version after a refresh; E3 caught it, and it was corrected before the final runs. |
| **L2** — some hrefs were built by hand | **Fixed**: the validating `hrefFor` is used. |
| **L3** — Leave is offered on any of the companion's instances of an active plan, including closed proposals | **Recorded** (L-M10-B3-2). Leave concerns the plan, not the proposal, and the server revalidates it. |
| **L4** — raw evidence category codes | **Fixed**: each source's own labels are used. |
| Info: the listing uses demo `now`, while filing uses the high-water time | **Recorded** (L-M10-B3-3): an item can be listed and then refused at filing; filing is authoritative. |
| Info: a retry with edited text reuses the `client_id` → generic error | **Recorded** (L-M10-B3-4). |

**Found by the new browser tests (fixed before review):**
- An appeal from 账户状态 failed: `/api/me/enforcement` carries no `viewer`, so no identity was established. The screen now also reads the viewer-bearing `/api/appeals/eligible` before it offers an appeal.
- Refusals from the live profile check (`invalid_field`) showed a generic message; they now name the term.

### 1.5 Deviations and limitations for owner decision (ACC-M10-B3)
**Deviations:**
- **D-M10-B3-1:** `src/client/api.ts` (outside the §0.4 allowlist) gained two additive generation-bound helpers, `putBound` and `deleteBound`, mirroring `postBound`. The accepted test that allows `fetch(` only in `api.ts` required this; it was not worked around. No existing function changed.
- **D-M10-B3-2:** the restriction banner is shown on 我的 and 账户状态, not globally in `App.tsx`. This avoids layout and locator risk in accepted screens (Q4).
- **D-M10-B3-3:** guided-demo step 1 uses 李女士 (Path B) for the successful Book again; 王阿姨's attempt demonstrates the live refusal (§1.2).
- **D-M10-B3-4:** a recurring plan is created from a completed booking (设为定期), with the weekday, the time and a count chosen in the form. There is no free-standing plan form.
- **D-M10-B3-5:** complaints use the accepted M07 「报告问题」 visit action; no separate complaint link was added.

**Limitations:**
- **L-M10-B3-1:** demo time. The next recurring offer and Book again need the slot of the previous agreed request to have started (M05 and D-M10-B2-1); after a visit completed early, the demo clock must be moved (§1.2).
- **L-M10-B3-2:** Leave appears on closed proposals of an active plan (cosmetic; server-checked).
- **L-M10-B3-3:** the appeal listing and filing use different demo-time bases (filing authoritative).
- **L-M10-B3-4:** an edited retry after a network failure shows a generic error.
- **L-M10-B3-5:** read-only panels embedded in accepted screens (Booking, Companion, Negotiation, 我的) go blank after an identity switch until re-entry. This is fail-closed, with no write exposure.

**Inherited, still binding:**
- L-M10-B2-1…6, L-M10-B1-1, L-M10-3;
- the Windows payment HTTP 500 (FC-B2-1);
- L-M9-5, L-M8-17 and L-B2-2 OPEN;
- CR-012; N131–N134 deferred.

### 1.6 Owner Windows runbook
`docs/engineering/M10_WINDOWS_RUNBOOK.md`: `C:\gx-m10-sandbox`, port 8800, W1–W10, from `main` `5c97471` (fixture-v9) to the tested code (fixture-v10). It has not been executed by the implementing agent.

### 1.7 CI
- **Push CI `47511382899` on `a30a3d4`: FAILED (attempt 1).** It stays in the record.
  - Linux: Vitest 2512/2512; Playwright **475/476**. One failure: `tests/e2e/m10.spec.ts:252` E8 [en] **mobile**, "horizontal overflow 397 > 375" at the 我的 check (spec line 257).
  - Windows unit: 2512/2512 passed. Smoke skipped on push.
  - No rerun.
- **Cause and correction:**
  - Cause: the accepted M02 verification card on 我的 shows the account-status badge, which does not wrap. An M10 restriction makes it display "Account restricted (simulated)". Locally that badge already extended 15 px past its row; with the CI runner's fonts it overflowed the page.
  - Fix: `28e3fc1` adds one scoped rule in `src/client/styles.css`, `[data-testid='verification'] .row > .badge`, which lets the badge wrap inside its row. No test, configuration or accepted-test change.
  - Re-verified locally on `28e3fc1`: typecheck, build, Vitest 2512/2512, Playwright 476/476.
- **Push CI `47514514581` on `28e3fc1`: passed on attempt 1.** Linux: Vitest 2512/2512, Playwright 476/476. Windows unit: 2512/2512. Smoke skipped on push.
- **Single manual dispatch `47516289816` on `28e3fc1`: all three jobs passed on attempt 1.**
  - Linux: Vitest 2512/2512, Playwright 476/476.
  - Windows unit: 2512/2512.
  - **Windows smoke: 42/42** (36 accepted + 6 new).
  - No HTTP 500 or `server_error` appears in any of the three job logs. The inherited Windows payment HTTP 500 (FC-B2-1) did **not** recur in this run. This is not a fix: it remains unresolved and binding.
- The CI runners use Playwright's own pinned browsers. This is the pinned-browser verification that the local runs (§1.3) could not provide.

### 1.8 Not authorized
- ACC-M10-B3 is a separate owner decision.
- Also not authorized:
  - visual integration, mascot or photographic assets, rewards;
  - new seeded records, schema or fixture changes;
  - external integrations, deployment;
  - a PR, a merge or any change to `main`;
  - any access to the owner's Windows installations, databases or backups.

## 2. ACC-M10-B3 (owner acceptance) and AUTH-M10-WIN-RUNBOOK-CORRECTION (2026-12-05, Beijing time)

**Batch 3 is formally accepted for the classroom-demo scope** at tested implementation commit **`28e3fc1`** (`28e3fc1867faed592d798536d0ec489a496c50f0`) and documentation checkpoint **`2180b1a`**.
- Accepted evidence: Vitest 2512/2512; Playwright 476/476; **Windows smoke 42/42**; final push CI `47514514581`, manual dispatch `47516289816` and documentation CI `47517954840`, each passed on attempt 1.
- This acceptance is **not** final ACC-M10, production-readiness approval or deployment authorization.
- Kept in the record:
  - the failed push CI `47511382899` on `a30a3d4` (§1.7);
  - the local browser-build substitution (§1.3), which remains a documented exception. The pinned-browser verification came from CI.

### 2.1 Deviations (owner dispositions)
| ID | Disposition |
|---|---|
| D-M10-B3-1 | **Retrospectively accepted.** This does not set a precedent for expanding an allowlist without authorization. |
| D-M10-B3-2 | **Accepted.** Restriction-related refusals must continue to give appropriate explanations. Restriction communication is to be revisited during visual integration (§2.5). |
| D-M10-B3-3 | **Accepted.** |
| D-M10-B3-4 | **Accepted** for the classroom scope. No standalone recurring-plan creation flow is required. |
| D-M10-B3-5 | **Accepted.** The established M07 reporting mechanism is preserved. |

### 2.2 Limitations (owner dispositions; accepted does not mean fixed or closed)
| ID | Disposition |
|---|---|
| L-M10-B3-1 | **Accepted** for the classroom scope. The clock advance (「跳至结束时间」) stays in the runbook and the guided demo (§1.2). |
| L-M10-B3-2 | **Accepted** for the classroom scope. Placement and wording of Leave are recorded for visual integration. Leaving a plan must not imply cancelling existing agreed bookings, and it does not: only open offers end (§Q.2). |
| L-M10-B3-3 | **Conditionally accepted** for the classroom scope. Filing stays authoritative. Recorded as a **pre-public-operation correctness and usability item**: reconcile the time bases of eligibility discovery and filing. |
| L-M10-B3-4 | **Conditionally accepted** for the classroom scope. Recorded as a **pre-public-operation item**: better recovery from uncertain writes and an idempotency-aware retry experience. Duplicate-submission protection must not be weakened. |
| L-M10-B3-5 | **Accepted** for the classroom scope. Fail-closed behaviour is preserved. The re-entry requirement is documented for the guided demo (below) and in the runbook. |

**Guided demo, re-entry (L-M10-B3-5):** after switching the acting person, re-open the screen you need (for example, go back to 我的 and open the booking again). Some read-only panels inside accepted screens stay blank after a switch until the screen is re-entered. This is deliberate fail-closed behaviour.

### 2.3 OPS requirements (T0-B3-Q3)
- The Q3 requirement mapping (§0, T0 resolution) is accepted.
- No OPS enforcement screen, endpoint or enforcement bypass is authorized.
- L-M10-B1-1 and every earlier operator-generation limitation are preserved.

### 2.4 Windows runbook correction (AUTH-M10-WIN-RUNBOOK-CORRECTION; documentation only)
`M10_WINDOWS_RUNBOOK.md` W2 step 4 now uses 李女士's chat booking (the path of the automated E1) instead of 王阿姨's mahjong booking, which is refused for an unrelated reason. The corrected step:
- starts from a reset and a completed Path B with the clock past the slot;
- checks the ordinary Book again conditions first, without sending anything: the 再次预约 button, 小陈 listed in 发现, no request dated 12-28;
- restricts 小陈 with the existing OPS control (模拟核验与风险限制 → 施加模拟风险限制);
- expects, under the restriction:
  - no 再次预约 button;
  - 晨光同学 no longer listed in 发现 (共 1 位);
  - the profile page showing 「该资料不可查看」;
  - nothing created;
- lifts the restriction (badge 账户正常) and sends the **same** request as a positive control, which succeeds with 「请求已发送，等待陪伴者回复。」. Only the restriction changed, so this shows the earlier refusal came from the restriction;
- lists the unrelated refusals that are **not** a pass (wrong terms, a live request, date or time messages);
- leaves 小陈 账户正常 for W3, which begins with its own reset.

The runbook also gains the re-entry note for L-M10-B3-5. No code, test or configuration changed.

**Verified before writing:**
- The behaviour above was checked against the tested code in two temporary browser scripts that were deleted, not committed. They covered: no button under the restriction; 发现 共 2 位 → 共 1 位; the profile message; no 12-28 request; and success after the lift.
- Two corrections to the earlier step text:
  - The OPS screen shows the effective status as a badge, not a `still_restricted` line; that value appears only in the API response.
  - Under a companion restriction, the requester sees a neutral "unavailable" state rather than a restriction-specific explanation. That is by design: a companion's restriction is private to the companion and the moderators (`M10_SECURITY_NOTES.md` §2). This is the requester-side communication that D-M10-B3-2 says to revisit in visual integration (§2.5).

### 2.5 Recorded follow-up items (not authorized; for their later gates)
- **Visual integration:**
  - restriction communication: the companion's banner and the requester's neutral unavailable state (D-M10-B3-2);
  - placement and wording of Leave (L-M10-B3-2).
- **Before real public operation:**
  - reconcile the time bases of appeal discovery and filing (L-M10-B3-3);
  - recovery from uncertain writes and an idempotency-aware retry experience, without weakening duplicate protection (L-M10-B3-4).

### 2.6 Still binding
- Every inherited deviation and limitation, including:
  - L-M10-B1-1 and L-M10-3;
  - L-M10-B2-1…6;
  - **D-M10-B2-2 conditional**;
  - **N131–N134 deferred** (neither satisfied nor cancelled).
- The unresolved Windows payment HTTP 500 (**FC-B2-1**; L-B2-2, B1-L10, L-M8-16). It did not recur in this batch's CI, and that is not a fix.
- L-M9-5, L-M8-17 and L-B2-2 OPEN.
- **CR-012:** independent human review was not performed and is required before real public operation; AI review does not substitute for it.
- OD-M10-27, OD-M10-32 (rewards) and OD-M9-42 (photographic rights) remain open.

### 2.7 Next gates (ROADMAP-SEQ-1)
1. The owner runs W1–W10 (WIN-M10-EVID; **pending**).
2. Final ACC-M10, a separate decision (**not accepted**).
3. A separately authorized PR and merge, following the milestone integration precedent.
4. Rewards foundations and demo enrichment.
5. Comprehensive visual integration.
6. Controlled classroom deployment.
7. The M11 freeze.

None of these is authorized by ACC-M10-B3.

**Update (2026-12-05, Beijing time):** gates 1 and 2 are complete: WIN-M10-EVID (owner W1–W10 all PASS; `M10_WINDOWS_RUNBOOK.md` §5) and final ACC-M10 (`M10_IMPLEMENTATION_REPORT.md` §6). Gate 3 onward remains unauthorized.
