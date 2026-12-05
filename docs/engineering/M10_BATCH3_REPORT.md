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
