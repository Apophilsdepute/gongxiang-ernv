# M10 plan: repeat visits, reviews, risk controls and full secondary paths

**Status: M10 PLANNING DOCUMENT (AUTH-M10-PLAN, AUTH-M10-PLAN-DOC, 2026-12-04, Beijing time). PRESENTED FOR PLAN ACCEPTANCE. NO M10 IMPLEMENTATION IS AUTHORIZED.** Every domain choice below is a recommendation, and so is the proposed CR-012. The owner approves or amends them one by one in §K.

**INDEPENDENT HUMAN REVIEW NOT PERFORMED. CR-011 DOES NOT EXTEND TO M10 (`09_DECISION_LOG.md`, CR-011). THE M10 REVIEW BASIS IS AN OPEN OWNER DECISION (OD-M10-30, PROPOSED CR-012, CLASSROOM ONLY). INDEPENDENT HUMAN REVIEW IS REQUIRED BEFORE REAL PUBLIC OPERATION.**

**Scope and sources**
- **Base:** `main` = `5c97471` (`5c97471d4ea3a1b4796a8ca95f7c413a187dcac2`), M09 finally closed (MERGE-M09, MERGE-M09-FIX-1; corrective PR #13 merged as `402384e`); final CI `47280436306` passed on attempt 1. Fixture-v9. Accepted baseline: Vitest 2365, Playwright 432, Windows smoke 36. Planning branch `claude/clever-wozniak-xqrc94` (from `5c97471`).
- **Requirements:** PR-004, PR-015, PR-016, PR-021, PR-024, PR-025, PR-031, PR-034, PR-035, PR-036 (`docs/master/02_REQUIREMENTS.md`). None is changed.
- **Milestone:** `docs/engineering/02_MILESTONES_ACCEPTANCE_v1.md` §M10. Screens: REV, favorites/rebook, recurrence, cancellation and appeal sheets, moderator UI.
- **Tests:** AT-04, AT-11, AT-12 (related), AT-20, AT-21; P-19, P-20 (`docs/design/Gongxiang_Er_Data_Permissions_v1.md` §7); walkthrough step 9; related AT-10, AT-14, AT-17, AT-19.
- **Design sources:** Data Permissions §4.9 (Appointment/Recurrence), §4.19 (Review), §4.20 (ModerationCase/Incident/Appeal) and line 443 (no permanent ban from a raw count); Screen Map line 105 (auxiliary sheets); `04_WORKFLOWS_STATES.md` §4.9; open items O-05, O-06, O-07, O-13.

**Guiding rules**
1. **Reuse first.** No second booking path, no second complaint channel, no second moderation framework, and no parallel restriction flag. New tables exist only where nothing accepted can hold the data (§A).
2. **Consent per instance.** Nothing in M10 creates consent, availability, a charge or an obligation by implication.
3. **Humans decide lasting consequences.** Automation may only impose a bounded temporary restriction, and it always opens a human review item.
4. **Privacy by projection.** Every new read goes through one projection function per audience, and the count and the list use the same projection (the M09 N85 pattern).
5. **No silent deferral.** Every requirement is delivered, or deferred by a numbered owner decision (§K).

**Still binding**
- **The Windows payment HTTP 500** (FC-B2-1 different-key payment, `bookings-http-concurrency.test.ts:107`). Its cause and failed-iteration invariants are unverified; it is recorded under L-B2-2, B1-L10 and L-M8-16 and must be revisited before multi-user deployment and real operation. M10 adds new payment calls through the existing path (§C.2), so a recurrence of this failure in M10 tests is reported, not masked.
- L-M9-1…9 (**L-M9-5 OPEN**); L3 (abuse control); **L-M8-17 OPEN**; L-M8-16; **L-B2-2 OPEN**; B1-L10/B1-L11; L-M8-15 scope; L-B3-1…4; L-B4-2; B1-L3/B1-L4; A1; L-M7-1…12; O-05/O-06 OPEN; M01 AC8 PENDING; OD-M9-42 unresolved; DR-M9-1…6 deferred, not cancelled; all inherited deviations; the 30 s Windows default.
- **CR-011 is M09-only.** It is not extended to M10, to public operation or to multi-device operation.

---

## A. Existing-code inventory and reuse map (main `5c97471`)

A case-insensitive search of `src/` for favorite, rebook, recurring, review, rating, reputation, appeal and sanction finds no feature code (the word "sanction" appears only in comments stating that none exists). The table records what M10 builds on.

| Need | Present today | M10 decision |
|---|---|---|
| Create a booking | `store/proposals.ts` `createFromProfile` (proposal origin `profile`) → agreed revision → `store/bookings.ts` `createBooking`. `bk_insert_guard` requires an agreed proposal at the matching revision. Checks: `capabilitiesOf` (`domain/verification.ts`), `canActForRecipient` (`domain/recipients.ts`), availability, venue, reschedule rule (Option D). | **Rebooking and every recurring instance go through this path unchanged.** No booking is inserted any other way. |
| Consent and payment | `recordConsentSelf` / `recordConsentOps`, `payBooking` (`payDecision`: authority before the idempotency key, then `stale_version`, `consent_required`); UUIDv4 idempotency keys; `mock_ledger_entries` (`ml_charge_key`). | Reused per instance. **No M10 code path calls `payBooking` on the user's behalf.** |
| Cancellation, late cancel and no-show | `cancelBooking` (`CANCEL_REASONS`), `booking_closures.timing`, `visit_late_records`, `DEMO_POLICY.lateCancelThresholdMin` (illustrative). Counts are recorded, not enforced (OD-M7-14). | The recorded counts feed a **review item** only (§C.5, OD-M10-18). O-05 stays OPEN. |
| Visits and settlement | `store/visits.ts`: `VISIT_STATES`, `VISIT_CLOSE_REASONS` (`completed`, `auto_settled`, `moderator_payout`, `moderator_release`, `arrival_refused`, `recipient_stopped`, …), `visit_settlements`, `vst_cascade`. | Review eligibility reads these (§C.3); no change. |
| Disputes | `disputes` (one per booking), `disputeVisit`, `moderatorResolveVisit`. | Review eligibility reads them; not duplicated. |
| Complaints and incidents | `incidents` (`INCIDENT_CATEGORIES`, `INCIDENT_SEVERITIES` urgent/routine, `blocking`, `post_settlement`), `fileIncident`, `fileIncidentOps`, `moderatorIncidentAction`, `moderatorQueue` (urgent first), `URGENT_DEMO_NOTICE`. | **The confidential complaint channel** (OD-M10-1). M10 adds an entry from REV and an enforcement link only. |
| Restriction | `account_status` (active/restricted, `reason_code`, `since`) via `store.setAccountStatus`, set from OPS `POST /api/ops/account-status` (`routes/ops-m02.ts`, reason `simulated_risk`). Refusals: `requester_restricted` (M06, M07 including OD-M7-10 confirm), `account_restricted` (M08 per action, M09 post/comment/edit/grant), `ACTIVE_ACCOUNT()` in SQL guards. | **`account_status` stays the single enforcement point** that every accepted check reads. M10 adds a source ledger that derives it (§C.4, OD-M10-2). |
| Moderation | M03 order cases (`routes/mod.ts`); M07 `/api/mod/queue`; M08 message reports (no sanctions, OD-M8-17); M09 `content_decisions` (append-only, `target_version`, approve/remove/keep/restore), `content_reports`, `modTarget` (conflict answered before existence), `contentInvolved`. Conflict pattern: `moderatorOf`, `isPartyTo` → 403 `conflict_of_interest`; a non-moderator receives an identical 404. | New moderator surfaces use the same order: not moderator → 404; conflict → 403 before existence; then version. |
| Identity and generation | `liveIdentity()` (`routes/messages.ts`; `X-Expected-Generation`, `expected_viewer`), `operatorGeneration` (`server/operator-generation.ts`), `transactionStrict`. | Every M10 mutation uses them. |
| Notifications | Services: M07 `mock_notifications` (`booking_id NOT NULL`; `nt_insert_guard` allows only a party account: requester, companion or the recipient's own account), read state in `notice_reads`; S = `listOwnNotifications` (≤ 100). Social: `social_notifications` (`SOCIAL_KINDS`, `KIND_SHAPE`, post or comment targets, `dedup_key UNIQUE`), `projectSocial`. Summary: `centerSummary` (`rewards_unread: 0`), `RESERVED_REWARD_KINDS`. | **Only some M10 events fit `mock_notifications` unchanged** (§F). Account-level events need a new record (OD-M10-26). |
| Free-text screening | `screenFreeText` (`domain/community-screening.ts`; R-CONTACT-OFFPLATFORM and others). | Review text and appeal statements are screened with it. |
| Companion profiles | `companion_profiles` (V4, not STRICT, read-only trigger), `public_alias`, `profileView`, `canViewPublicProfile`; `routes/companions.ts`. | The public reputation projection hangs off `profileView` (§C.3). |
| Migration and reset | `upgradeFixtureV8ToV9` (`store/upgrade.ts`), `writeVerifiedBackup`, `databaseFingerprint`, closed-world `v9SchemaProblems`, coherence sets, `UpgradeHooks`; `resetToFixture`; `VERSION_ORDER` (`store/db.ts`). | The v9→v10 step copies this pattern (§E.3). |
| Client | `router.ts` (`SIMPLE_ROUTES`, `PARAM_ROUTES`), `App.tsx`, `i18n.ts` (zh/en parity test), screens Companion, Bookings, Booking, VisitPanel, Me, Mod*, NotificationCenter. | Minimal screens and sheets (§H). |

**Facts verified for this plan (owner requirement 7):**
- `mock_notifications.booking_id` is `NOT NULL`, and `nt_insert_guard` rejects any recipient that is not a party account. A bound manager is a party only when they are the booking's `requester_account_id`. Plan-level, proposal-level and account-level events therefore **cannot** use it unchanged.
- The services category is defined over `listOwnNotifications`. A new booking-bound type added to `NOTIFICATION_TYPES` also appears in the accepted M07 `GET /api/me/notifications`. That is acceptable (same audience, same booking projection), but it changes the CHECK text and therefore the schema version.
- `social_notifications.NOTIFICATION_SHAPE` ties every kind to a post or comment shape, so it is not suitable for enforcement or review events.

---

## B. Requirements traceability and reconciliation

### B.1 Traceability

| Source | M10 element | Tests (§I.2) |
|---|---|---|
| PR-004 repeat relationships (P1) | Favorites (§C.1), direct rebook (§C.1), recurring plans with individually refusable and cancellable instances (§C.2) | AT-04; N1–N40; E1–E4 |
| PR-015 mutual selective reviews (P1) | Bilateral reviews, double-blind release, public companion projection, private client feedback, safety complaints separate (§C.3) | AT-11; P-19; N41–N80; E5–E7 |
| PR-016 balanced cancellation (P0/P1) | Instance cancel and skip via accepted paths; proportionate response = a human review item from recorded counts; emergency exceptions preserved (§C.2, §C.5) | AT-12 regression; N95–N98 |
| PR-021 fixed/flexible scheduling (P0) | Every recurring instance is a proposal whose exact time both parties agree before confirmation | AT-14 regression; N16–N20 |
| PR-024 order moderation (P0/P1) | Remaining secondary path: reports and takedown of a published order. **Open product decision OD-M10-28**; nothing implied | N131–N134 (if included) |
| PR-025 social moderation (P0/P1) | Appeals of M09 removals with revalidated restore (§C.6) | AT-17 regression; N111–N120 |
| PR-031 severity-based incidents (P0 mock) | Complaint entry from REV into the M07 incident channel; urgent blocking incident as an emergency risk signal (§C.5) | AT-10 regression; N81–N84, N99–N102 |
| PR-034 standing photo consent (P0/P1) | A restore on appeal never bypasses current media authorization (§C.6) | AT-19 regression; N117–N118 |
| PR-035 risk-based enforcement (P0/P1) | Temporary automated restriction, human suspension, composition, appeals (§C.4–§C.6) | AT-20; P-20; N85–N130; E8–E10 |
| PR-036 off-platform friendships (P1/P2 policy) | Static bilingual booking policy plus contextual notices; no message scanning; friendships unrestricted (§C.7) | AT-21; N135–N140; E11 |
| Walkthrough step 9 | Rebook/favorite; moderator report; no permanent ban from a count | E1, E8–E10; W3–W8 |
| Screen Map line 105 | Sheets: recurring instances, favorites/rebook, selective reviews, cancellation/no-show/emergency (existing), appeals, notification inbox | E1–E11 |

### B.2 Reconciliation with the milestone acceptance evidence

- **"A canceled weekly instance is not treated as consent to the next one."** Each instance carries its own proposal, recipient consent and payment. A cancellation never touches siblings, and a later instance needs fresh consent (N21–N30).
- **"Sensitive client review text never appears in public projection; serious complaint follows confidential case workflow."** Client-subject reviews have no public projection at all (OD-M10-12). Complaints go to `incidents` and never to `booking_reviews` (N61–N70, N81–N84).
- **"Temporary risk restriction blocks new service actions; false report alone does not permanently ban someone; authorized moderator can decide appeal."** See §C.4–§C.6 (N85–N130).
- **P-19 (full)** completes the M09 split (OD-M9-1): guest and member projections expose only the safe public projection.
- **P-20:** no permanent action without human review. Automated actions are bounded and non-renewable (§C.5).
- **AT-12** (early, late, emergency, no-show) is satisfied by accepted M06/M07 behaviour. M10 adds regression coverage for instances only.

### B.3 Not in M10 (not cancelled)

| Item | Placement | Basis |
|---|---|---|
| Rewards (points, levels, referrals, coupons) | Rewards foundations (ROADMAP-SEQ-1 step 3) | M10 emits stable event identifiers only (§F.3); detailed rewards decisions are separate |
| Visual design of every M10 screen | Comprehensive visual integration (step 4) | Functional bilingual UI only |
| DR-M9-1/2 bookmarks and saved posts | Visual integration (OD-M9-14) | **Favorites (companions) are distinct from bookmarks (posts)** (OD-M10-4) |
| DR-M9-3…6 | As recorded in `M09_PLAN.md` §B.3 | Unchanged |
| Companion availability calendar (O-13 part) | Open: OD-M10-9 | No reserved availability exists today; M10 does not invent one |
| EXT-001…005 | Approved future requirements (§L.2) | Not implementation authorization |

---

## C. Domain rules (all recommendations; OD numbers in §K)

### C.1 Favorites and direct rebooking (PR-004)

- **Favorite:** a row (owner account, companion profile). The owner is the **acting account**: a self requester, or a manager acting for one recipient. A manager's favorite is scoped to (manager, recipient), so a manager of two recipients keeps separate lists. A favorite is private to its owner. It is never shown to the companion, to the recipient's other managers, publicly, or in any count the companion can see (I-1). It grants nothing.
- **Visibility of a favorited profile:** listed only while `canViewPublicProfile` holds for the viewer now. A favorited profile that becomes non-public is shown as "不可用 / unavailable" with no fields (I-2).
- **Direct rebook:** opens the existing profile-proposal form prefilled from the previous booking's structured terms only (category, duration, place type, recipient). Free text is not copied and the address is not prefilled (the D3 address is disclosed only after confirmation, PR-023). Submission calls `createFromProfile` unchanged. **All checks run live at submission:** requester capability and `account_status`, manager authorization (`canActForRecipient`), companion eligibility and public profile, blocks between any readers (M08 `pairBlocks`), the companion's active restriction, and the reschedule and availability rules. A rebook source booking gives no priority, no price lock and no consent (I-3).
- **Rebook origin:** the proposal is linked to the source booking in `rebook_links` (a new table) for the history display only. If the source booking is no longer readable by the actor (for example, manager authority was revoked), the link is not shown and the rebook is refused with 404 (I-4).

### C.2 Recurring companionship plans (PR-004, PR-021)

**A plan is an intention record, not a commitment.** A plan holds: owner (the acting account), recipient, companion profile, weekday and start time, duration, place type, instance count (≤ `RECURRENCE_MAX_INSTANCES`, illustrative 6) or end date, and status (`active`, `ended`). **Creating a plan creates no proposal, booking, consent, charge, reserved availability or obligation for anyone** (I-5).

**Instance lifecycle.** Each instance has its own `recurring_instances` row (plan, sequence number, slot date, state) and, once offered, its own proposal.

| Action | Who | Effect | Never |
|---|---|---|---|
| **Create (offer) next instance** | Plan owner, explicitly ("提出下一次 / propose next") | Runs every live §C.1 check, then `createFromProfile` for that slot with the plan's structured terms; state `offered`. **One open instance at a time** (OD-M10-6): the next can be offered only when the current one is booked, skipped, refused, cancelled or expired. | No automatic generation on a timer or on plan creation |
| **Agree time** | Companion and owner, through the accepted proposal counter and accept flow | Exact time agreed (PR-021); a changed time is an ordinary counter | No silent carry-over of the previous instance's agreement |
| **Recipient consent** | The recipient (self account or OPS simulation for an accountless recipient) | The accepted M06 consent for this booking only | No inheritance from the plan or from a sibling instance (AT-04) |
| **Pay** | Owner, explicitly, per booking | Accepted `payBooking` | No automatic charge, no stored payment intent |
| **Skip** | Owner, before an offer exists | State `skipped`; no proposal | No effect on other instances |
| **Refuse** | Companion (declines the proposal) or the recipient (declines consent) | Accepted decline paths; state `refused` | No penalty record; no effect on later instances; no automatic re-offer |
| **Cancel** | Any party permitted by `cancelBooking` | Accepted cancellation, timing classification and release; state `cancelled` | No cascade to siblings; a late-cancel record counts only through §C.5 |
| **Reschedule** | As the accepted Option D rule (one start/duration change) | Unchanged M06 behaviour on that booking | No change to the plan pattern |
| **Expire** | System, when the slot passes without a booking | State `expired` on read or sweep | No record against anyone |
| **End plan** | Owner at any time; companion by "leave plan"; automatically when the count or end date is reached, or when the owner loses authority for the recipient | Plan `ended`: no further offers. **Existing bookings are untouched** and continue or are cancelled only through their own paths | No cancellation of confirmed bookings by ending a plan |

- **Companion participation:** a companion is never obliged to accept any instance. "Leave plan" ends it with a neutral notice and no record (I-6).
- **Restriction:** while the owner or the companion is restricted, offers are refused with the accepted restriction code. Existing bookings follow the accepted M06/M07 rules (§C.4).
- **Concurrency:** "offer next" versus "end plan" are serialized by `transactionStrict` and the plan `version`; replaying the same `client_id` returns the original result. Two offers can never coexist (a partial unique index on the open state).

### C.3 Bilateral reviews and selective reputation (PR-015, P-19)

**Sides and ownership** (owner requirement 2):

| Booking shape | Client-side reviewer (reviews the companion) | Companion-side reviewer (reviews the client) |
|---|---|---|
| Self requester (recipient has an account and booked) | The recipient's own account | The companion |
| Family-managed: the manager booked for a recipient **with** an account | **The recipient's own account if they choose to review; otherwise the booking requester (manager) while the manager authorization is still active.** Exactly one client-side review per booking: whichever eligible account submits first holds it, and the other is then told a review exists (no content shown) | The companion |
| Family-managed, **accountless** recipient | The booking requester (manager) while authorization is active. **No OPS-simulated recipient review**: the platform never authors the recipient's voice (I-7) | The companion |

The companion's review of the client side has **one subject: the booking's client side**. It is never attached to the recipient persona, the manager persona, a member handle or any profile (I-8).

**Eligibility** (all checked live at submission):
- The visit is closed with reason `completed`, `auto_settled` or `moderator_payout`. Never for `arrival_refused`, `recipient_stopped`, `moderator_release`, cancellations or no-shows.
- No dispute on the booking is open. A review attempted during a dispute is refused with `dispute_open`, and the window resumes after resolution (OD-M10-11).
- The reviewer is still a reader of the booking under `bookingViewFor` (a revoked manager loses the right).
- The reviewer's account is not restricted (a review is a marketplace action). An existing submitted review is not withdrawn by a later restriction.
- Within the review window: `REVIEW_WINDOW_DAYS`, illustrative 7 demo days from closure (OD-M10-10).
- At most one review per (booking, side), by a unique index and a `client_id` replay.

**Content:** stars (1–5); up to three tags from a fixed bilingual list per side; optional text of at most 200 characters for the client-to-companion side only. The companion's review of the client side has **no free text, only stars and fixed tags** (OD-M10-13), so sensitive client narrative cannot exist. Text is screened with `screenFreeText`: prohibited → refused; review-tier → held for moderation and not released until a moderator approves.

**Double-blind release:** a submitted review is `sealed`. Both sides' reviews become `released` together when both have been submitted, or when the window closes, whichever is first. Release is computed on the demo clock, at read time and by the existing sweep. Before release, nobody sees either review's content, including the other party and the subject. The author sees only their own (I-9).

**Public companion reputation projection** (guest, member and approved companion audiences):
- Aggregate: average stars and count, shown **only when ≥ `REPUTATION_MIN_REVIEWS` (illustrative 3) released, non-removed client-to-companion reviews exist**. Below that the projection says "评价较少 / few reviews". This prevents single-review inference (OD-M10-14).
- Items: stars, tags, screened text, and a coarse month ("2026年12月"). **Excluded always:** reviewer identity or alias, recipient identity, whether a manager or the recipient wrote it, any relationship, place, district, address, booking id, visit times, the reviewer's member handle, and any link to community or messaging identities (I-10, owner requirement 2).
- Shown on the M04 companion profile (`profileView`) only, never on the M09 community member profile, so the public alias and the social handle stay unlinked (L-M8-17 not widened; I-11).

**Client-side feedback (private):** visible to moderators handling a related case, and to the companion as their own submission. **No public or companion-facing client reputation in M10.** The O-07 policy for any "limited client reputation" stays open: OD-M10-12 recommends "none in M10", and the alternative of a coarse indicator shown to a companion before accepting is listed with its risks.

**Removal and appeal effects:**
- The subject (or either party) can report a released review with a fixed reason list. The report goes to `/api/mod/reviews`. A moderator decides `keep` or `remove` with a reason; the decision is append-only and versioned.
- A removed review leaves the public projection and the aggregate immediately, in the same transaction.
- The author may appeal a removal (§C.6). Reversal re-screens the text under the current rules before release (I-12).
- A report never hides a review automatically (P-20).
- A safety concern about the visit is **not** a review report. The REV sheet shows "安全问题请单独反馈 / report a safety concern separately", which links to the M07 incident form (`post_settlement` allowed, the accepted behaviour). Incident content never enters any review row or projection (I-13).

### C.4 Enforcement and restriction composition (PR-035; owner requirement 3)

**The ledger.** `enforcement_actions` is append-only. Each action has: id, subject account, kind, origin, scope, reason code, `starts_at`, `ends_at`, the decider (moderator or system), and links to the triggering items. Kinds:
- `temporary_risk`: automated, scope `marketplace`, `ends_at` mandatory, ≤ `RISK_MAX_HOURS` (§C.5).
- `suspension`: human moderator only, scope `marketplace`, `ends_at` optional (null = until lifted), reason mandatory.
- `ops_simulated`: an OPS demo control that represents the inherited M02 `simulated_risk` restriction.

A separate `enforcement_lifts` row (at most one per action) records a lift: basis `appeal_reversed`, `moderator_lift` or `ops_cleared`; actor; time. **Expiry is never written as a lift.** It is computed from `ends_at`.

**Composition rule (I-14):**
```
active(a) := no lift row for a  AND  a.starts_at ≤ now  AND  (a.ends_at IS NULL OR now < a.ends_at)
restricted(account) := EXISTS active action for account
account_status := 'restricted' iff restricted(account), else 'active'
```
- `account_status` is **derived** and written only by one store function, `recomputeAccountStatus(account, now)`, inside the same transaction as any ledger change. Its `reason_code` is that of the highest-precedence active action (suspension > temporary_risk > ops_simulated).
- **Lifting, reversing or the expiry of one action never clears another active action.** A lift writes a lift row for that action only, then recomputes. If another action is still active, the account stays restricted (N91–N94).
- **Inherited restrictions:** the v9→v10 migration converts every existing `account_status = 'restricted'` row into an `ops_simulated` action with `origin = 'migration'`, preserving its `reason_code` and `since`. An inherited restriction is therefore a source that no M10 action can silently clear (N95).
- **OPS route** `POST /api/ops/account-status` (accepted M02): `restricted` inserts an `ops_simulated` action. `active` lifts **only `ops_simulated` actions** with basis `ops_clear`. If a moderator or risk action is still active, the response reports `still_restricted: true` and the status stays restricted. This is a behaviour change to an accepted route, recorded as OD-M10-16. Accepted OPS tests have no other action active, so their observable result is unchanged (to be confirmed at T0).
- **Expiry is fail-closed.** Because SQL guards read the stored `account_status`, an expired action keeps the account restricted until recomputation. Recomputation runs: at every M10 mutation for the actor; in the existing OPS demo-clock advance and sweep; and when `/api/me` is read. A lag is safe in direction (still restricted) and is recorded as a limitation (L-M10-3).

**What a restriction blocks (unchanged accepted rules plus M10 additions):** new proposals, applications and offers (M05/M06); new bookings and payments (M06); new recurring offers, rebooks and review submissions (M10); M08 social requests and booking-thread create/send (IC-M8-1); M09 post, comment, edit and grant (OD-M9-9).

**What a restriction never blocks (I-15, owner requirement 3):**
- **Protective actions:** STOP, emergency, recipient consent withdrawal, the M02 manager revoke, M09 media withdrawal, blocks.
- **Complaints and reports:** incident filing, M08/M09 reports, review reports.
- **Filing and following an appeal.**
- **Reading one's own records and notices.**
- **Safe completion of outstanding obligations through the accepted paths:** cancellation with the accepted release, dispute, the auto-window settlement, and moderator resolution.

The accepted M07 rule (OD-M7-10) refuses a restricted requester's own `confirm`, `arrive` and `check_in`. M10 **does not change it**: the visit then settles through the auto window or moderator resolution, and arrival falls to the accepted no-show and release rules. This is recorded as OD-M10-17 so that the owner sees the interaction explicitly.

### C.5 Risk signals (PR-035, P-20; owner requirement 4)

**Signals** are rows in `risk_signals`, each derived from an existing record:

| Source | Signal | Qualification |
|---|---|---|
| M07 incident against a booking party (reported by another party, or by OPS for an accountless recipient) | `incident_urgent_blocking` (emergency) or `incident_routine` | The reporter is a party to that booking (accepted M07 rule). One signal per incident. |
| M08 message report (`scam_or_off_platform_payment`, harassment categories) | `message_report` | Reporter qualification below |
| M09 content report | `content_report` | Reporter qualification below |
| M10 review report | **none** | A review report never counts as a risk signal (it is a dispute about an opinion) |
| M07 recorded late cancels and no-shows | `reliability_pattern` | ≥ `RELIABILITY_REVIEW_COUNT` (illustrative 3) in 30 demo days. **A review item only, never a restriction** (O-05 OPEN; OD-M10-18) |

**Distinct-reporter qualification.** A report-derived signal counts only if the reporter, at the time of the report:
1. is an active account with phone and identity mock verification;
2. is not the subject;
3. has a **qualifying relationship** with the subject: a shared booking within 60 demo days, an accepted M08 social conversation, or authorship of the reported content's target thread or post; and
4. is not restricted.

Signals are **deduplicated** on (reporter, subject, rolling 7-day window) across all channels: one reporter counts once, whatever the number of reports or channels.

**Automated temporary restriction** (P-20-safe). Only two triggers:
- **Emergency exception:** a `incident_urgent_blocking` signal immediately imposes `temporary_risk` on the subject **as a companion or requester in the marketplace**. It is bounded by `RISK_MAX_HOURS` (illustrative 72 demo hours) and opens a human review item at the top of the queue. It never touches the protective actions in I-15.
- **Distinct reporters:** ≥ `RISK_DISTINCT_REPORTERS` (illustrative 3) qualified, deduplicated reporters within 7 demo days → `temporary_risk` for 72 hours plus a review item.

**Protection against coordinated abuse:**
- Qualification (3) excludes strangers and new accounts.
- Deduplication caps each reporter at one signal.
- At most **one automated action per subject per 30 demo days**. A further trigger only raises the priority of the open review item; it never extends or renews the restriction.
- Automated actions are **never renewed and never converted** into a suspension. Only a moderator can impose a `suspension`.
- Reporters who are all linked to the same booking or manager count as one (relationship clustering).
- The moderator item lists the reporters' relationships and timing, so the moderator can judge coordination.
- A report-only pattern **never** produces a permanent or lasting sanction (I-16; P-20).

**Human review:** every automated action creates an `enforcement_review` queue item. The moderator decides:
- `confirm_suspension`: a new `suspension` with a reason, which is appealable;
- `release_early`: a lift with basis `moderator_lift`;
- `no_further_action`: the temporary action runs to expiry.

**Report counts are never shown** to the subject or to the public.

### C.6 Appeals (PR-035, PR-025, PR-015; owner requirement 5)

**Appeal eligibility:**

| Decision | Appealable by | Window | Reversal effect |
|---|---|---|---|
| `temporary_risk` (automated) | Subject | While active | Lift (`appeal_reversed`) of that action only; recompute (§C.4) |
| `suspension` (moderator) | Subject | 14 demo days from imposition | Lift of that action only; recompute |
| `ops_simulated` | **Not appealable** (an OPS demo control, not a decision about the user) | — | — |
| M09 `content_decisions` `remove` | Author | 14 demo days | M09 `restore` **only after revalidation** (below) |
| M09 `keep`/`approve`, M08 message-report closure | **Not appealable**; the reporter may file a new report with new information | — | — |
| M10 review `remove` | Review author | 14 demo days | Re-release **only after revalidation** (below) |
| M10 review `keep` | Not appealable (as M09 `keep`) | — | — |
| M03 order rejection / M07 visit resolution | **Not in M10** unless OD-M10-28 (orders) is approved; M07 money outcomes stay final (L-M7-8, no clawback) | — | — |

**Rules:**
- At most one appeal per decision (unique index); `client_id` replay.
- The statement is ≤ 300 characters and screened.
- **Decider independence:** the appeal is decided by a moderator who passes the historical conflict-of-interest check (`isPartyTo`, `contentInvolved`, review parties) **and is not the decider of the appealed decision** (I-17). If no eligible moderator exists, the appeal stays `pending` and visible as such. It is never auto-granted or auto-denied (L-M9-9 pattern).
- Outcomes: `upheld`, or `reversed` with a reason. The appellant receives a notice either way.

**Revalidation before restoring (I-18):**
- A reversed M09 removal calls the accepted `decide(... restore ...)` path **in the same transaction, after checking**:
  - the post or comment still exists and is not author-deleted;
  - its `target_version` is unchanged;
  - the current text passes the **current** `screenFreeText` (a held result keeps it hidden and routes it to moderation);
  - every pinned media asset is still authorized now (live M09 media authorization; no moderator bypass of revocation, M09 §O clarification);
  - the author is not suspended (a `temporary_risk` does not block a restore of existing content, but a `suspension` defers it).

  If any check fails, the appeal records `reversed_restore_blocked` with the failing reason category, the content stays hidden, and the author is told why in category terms.
- A reversed review removal re-screens the text, checks that the booking still exists, and re-enters the public aggregate.

### C.7 In-platform booking policy (PR-036, AT-21)

- A static bilingual policy page, 平台预约须知 / Booking on the platform: paid services that start on the platform are booked and paid in the app; private friendship and outside communication are permitted; the platform does **not** read private messages; how to report pressure to pay off-platform.
- Short contextual notices with a link to the page: on the profile-proposal form, at the booking-chat entry, and on the recurring-plan sheet.
- **No message scanning, no keyword detection in private messages, no restriction of social threads or friendships** (I-19). The existing M08 user-initiated report category `scam_or_off_platform_payment` is the only channel, and it can become a qualified signal (§C.5).
- The accepted order screening (R-OFFPLATFORM-PAY) and community screening (R-CONTACT-OFFPLATFORM) are public-content rules, unchanged.

### C.8 Identity, concurrency, idempotency and migration preservation

- Every user mutation uses `liveIdentity` (`X-Expected-Generation`, `expected_viewer`; missing → 400, stale → 409 `viewer_changed`), `transactionStrict`, an `expected_version` where a row is updated, and a `client_id` UUIDv4 unique per (actor, kind).
- OPS mutations use `operatorGeneration`.
- Authorization is re-read inside the transaction after the body is read (the M08 FIX-1 rule).
- Races covered (§I.2): double review submit; review versus window close; release versus report; offer-next versus end-plan; offer-next versus restriction; appeal versus expiry; two moderators deciding the same appeal; lift versus new action; the OPS clear versus a moderator suspension; recompute versus the OPS clock advance.
- **Error precedence:** no persona → 401; not found or not reader → 404; not moderator → 404; conflict of interest → 403; body → 400; restriction → 403; version → 409; state → 409/422 (the existing codes).

---

## D. Privacy and safety invariants

| # | Invariant | Enforced by | Tests |
|---|---|---|---|
| I-1 | A favorite is visible only to its owning account (per recipient for managers); never to the companion, other managers or the public, and never in any count | Store projection; no route exposes counts | N1–N6 |
| I-2 | A favorite of a non-public profile reveals no profile field | `canViewPublicProfile` at read | N7 |
| I-3 | Rebook grants no priority, price, consent or availability; every check is live | `createFromProfile` unchanged | N8–N15 |
| I-4 | A rebook link from an unreadable source booking is neither shown nor usable | `bookingViewFor` | N15 |
| I-5 | A plan creates no proposal, booking, consent, charge, availability or obligation | No write path; SQL guard: an instance's proposal is created only by an explicit offer | N16–N22 |
| I-6 | Refusing, skipping, cancelling or leaving never creates a penalty record and never affects a sibling instance | Instance-local transitions | N23–N30 |
| I-7 | No platform- or OPS-authored recipient review | No OPS review route; guard on author kind | N44 |
| I-8 | A client-side subject is the booking side, never a persona, handle or profile | Schema (no subject persona column) | N45 |
| I-9 | Sealed reviews are invisible to everyone but their author until release | One projection function | N51–N56 |
| I-10 | The public review projection carries none of: reviewer, recipient, relationship, place, district, booking or visit identifiers, handles | Allowlist projection plus a key-set test | N61–N66 |
| I-11 | Reviews appear only on the M04 profile, never on the M09 member profile | Route placement | N67 |
| I-12 | A restored review or post passes current screening and current media authorization | §C.6 revalidation | N115–N120 |
| I-13 | No incident or complaint field enters any review row or projection | Schema separation; key-set test | N81–N84 |
| I-14 | Restriction = any active action; lifting or expiring one never clears another or an inherited one | `recomputeAccountStatus` only; guard on direct `account_status` writes outside it | N85–N95 |
| I-15 | Protective actions, complaints, appeals and accepted completion paths are never blocked by a restriction | Regression across M06–M09 | N96–N98 |
| I-16 | Reports alone never produce a suspension or any lasting sanction; automated actions are bounded and non-renewable | Domain rule plus SQL CHECK on `ends_at − starts_at` for `temporary_risk` | N99–N110 |
| I-17 | No moderator decides a case or appeal they are involved in, or the appeal of their own decision | Conflict check before existence | N121–N126 |
| I-18 | Notification creation, read state and unread totals never reveal a sealed review, a report, a reporter or a risk signal | One projection for list and count (N85 pattern) | N127–N130 |
| I-19 | No private-message content is read for policy purposes | No new code reads `messages.body` | N139–N140 |
| I-20 | Guests receive only the I-10 projection; nothing M10-specific reaches unauthenticated clients otherwise | Route guards | N140 |
| I-21 | Enforcement, signal and appeal events are never reward or penalty inputs | §F.3 contract; to be confirmed by the rewards milestone | N130 |

---

## E. Data, migration and API

### E.1 Fixture-v10 tables (all STRICT, with the M05+ guard pattern: `*_insert_guard` refusing an existing key, transition-only `*_update_guard` or `*_no_update`, `*_delete_guard WHEN NOT RESET_LOCK_HELD`, `coalesce(...,0)` CHECKs, `xx-<16 hex>` ids)

| Table | Key columns | Notes |
|---|---|---|
| `favorites` | id `fv-`, owner_account_id, recipient_id (nullable for self), companion_profile_id, created_at; UNIQUE(owner, recipient, profile) | Delete allowed by the owner (un-favorite) through a guarded tombstone (`removed_at`), not a physical delete |
| `rebook_links` | proposal_id PK, source_booking_id | Insert-once |
| `recurring_plans` | id `rp-`, owner_account_id, recipient_id, companion_profile_id, pattern fields, max_instances, end_date, status, ended_by, ended_reason, version, client_id | Transition guard active → ended only |
| `recurring_instances` | id `ri-`, plan_id, seq, slot_date, state, proposal_id (nullable), version; UNIQUE(plan, seq); partial UNIQUE(plan) WHERE state = 'offered' | Guard: `proposal_id` set only with state `offered`; proposal origin `profile` |
| `booking_reviews` | id `rv-`, booking_id, side (`client_to_companion`, `companion_to_client`), author_account_id, stars, tags JSON, text (client side only), screening, status (`held`, `sealed`, `released`, `removed`), version, client_id; UNIQUE(booking, side) | Guards: author eligibility evaluated in the store; SQL enforces side/author coherence and no text on `companion_to_client` |
| `review_decisions` | id `rd-`, review_id, action (`approve_held`, `keep`, `remove`, `restore`), reason, moderator, target_version | Append-only (the `content_decisions` pattern) |
| `review_reports` | id `rr-`, review_id, reporter, reason, status | One open report per reporter and review |
| `risk_signals` | id `rs-`, subject, source kind, source id, reporter (nullable), qualified, window_key, created_at; UNIQUE(source kind, source id); UNIQUE(reporter, subject, window_key) WHERE qualified | Insert-only |
| `enforcement_actions` | id `ea-`, subject, kind, origin, scope, reason_code, starts_at, ends_at, decided_by, review_item_id | Insert-only; CHECK: `temporary_risk` ⇒ `ends_at` within `RISK_MAX_HOURS`; `suspension` ⇒ decided_by is a moderator (`IS_MODERATOR`) |
| `enforcement_lifts` | action_id PK, basis, actor, at | Insert-once |
| `enforcement_reviews` | id `er-`, subject, action_id, priority, status, decided_by, decision | The human-review queue item |
| `appeals` | id `ap-`, target_kind (`enforcement`, `content_decision`, `review_decision`), target_id, appellant, statement, status, decided_by, outcome, outcome_reason, version, client_id; UNIQUE(target_kind, target_id) | Guard: decider ≠ the target's decider |
| `account_notices` | see §F (OD-M10-26) | |

Changed CHECK text: `NOTIFICATION_TYPES` (booking-bound review kinds, §F). No accepted table loses a column. `account_status` is unchanged in shape. Direct writes to it outside `recomputeAccountStatus` are prevented by a store convention plus a coherence check (an account is restricted iff it has an active action). There is no trigger, because the expiry time is the demo clock.

### E.2 Seeds and the second moderator (owner requirement 6)

**Why:** appeal independence (I-17) needs a moderator other than the original decider. The fixture has exactly one, `p-moderator` (`role_grants`, handle `mb-0f8c5e1b9a3d6742`).

**Recommended (OD-M10-21):** add one new fictional account persona `p-moderator-2` (display name e.g. 复核员 · 周老师（虚构）) **in the fixture-v10 delta only**:
- **Identity preservation:** every existing persona id, display name, handle, role grant, recipient, order, post and scenario is unchanged. `p-moderator` stays the decider in every accepted scenario.
- **Code implication:** `PERSONAS` (`src/domain/personas.ts`) currently feeds every fixture version, from `fixtureV1()` up (`fixture.ts:328,343`). Adding to it would change fixture-v1…v9 and every migration checksum. The plan therefore splits it: `PERSONAS_BASE` (unchanged seven, used by v1…v9) and `V10_PERSONAS` (the addition). `PERSONAS` = base + V10 is used by the persona switcher and by `access.ts` `isSwitchable` only from v10.
- **Rows added by the v10 seed and migration:** `personas`; `account_status` (active, through the ledger, with no action); `mock_verifications` phone and identity (`canModerate` requires requester capability); `role_grants` (`moderator`, origin `fixture_seed`); `member_handles` (a new opaque `mb-` handle; OD-M8-10 one handle per account; the M08 coherence check requires it); no recipient profile, no companion profile.
- **Permission implications:** `p-moderator-2` passes `canModerate`. It is a member of no booking, post, thread or report, so it has no historical conflicts. It is a normal member in community and messaging (as `p-moderator` is). The OPS persona switcher lists eight personas.
- **Accepted-test implications (exact list confirmed at Batch 1 T0, OD-M10-31):** known count assertions are `tests/integration/ops.test.ts:73` (`toHaveLength(7)`) and `tests/unit/domain.test.ts:11` (`PERSONAS` length 7). Assertions on handle counts, the persona-switcher list, `role_grants` counts and fixture checksums are expected in the M08/M09 migration, reset and coherence suites. Category: a version or count bump only, never a weakened assertion.
- **Alternative (not recommended):** grant `moderator` to an existing persona (for example `p-community`). This changes accepted conflict-of-interest scenarios and the M09 W4 runbook.

**Other seeds (OD-M10-22):** **no seeded reviews, plans, signals or enforcement rows.** The fixture seeds no bookings or visits today (`fixture.ts:736,747`), and a seeded review would need a full booking → consent → payment → visit → settlement chain through every guard. Tests and the owner walkthrough create them through the API with the OPS demo clock, as the M07 tests do. The **presentation dataset** (EXT-003) is separate and is never used by tests (§L.2).

### E.3 Migration v9 → v10, backup, rollback and reset

The same seven steps as `upgradeFixtureV8ToV9`:
1. v7, v8 and v9 schema-problem checks pass; `databaseFingerprint`; `writeVerifiedBackup`.
2. `BEGIN IMMEDIATE`; re-check version and fingerprint; refuse leftover M10 rows.
3. Snapshot per-table checksums.
4. `applyV10Schema`; replace the `mock_notifications` type CHECK (the v7 `V7_REPLACED_TRIGGERS` precedent for a CHECK change: table rebuild with identical rows, verified by checksum).
5. Seed: the second moderator rows; **convert restricted `account_status` rows into `ops_simulated` actions with origin `migration`**.
6. Verify: closed-world `v10SchemaProblems` against an in-memory reference build; foreign keys; unchanged checksums of every earlier table (except the counted additions to `personas`, `account_status`, `mock_verifications`, `role_grants`, `member_handles`, compared row by row); M07, M08, M09 and M10 coherence (including "restricted iff active action").
7. Set the version, write the `V10_BACKUP_META` keys, audit `fixture_upgrade`, then COMMIT. On any failure the database is unchanged (still fixture-v9) and the backup is kept.

- **Rollback:** restore the backup. A rollback-compat test shows that v9 code refuses a v10 database cleanly.
- **Reset:** `resetToFixture` restores v10 including M10 tables (empty) and the second moderator; separate checksum and coherence per set.
- **Isolated verification** (in temporary directories, on disposable databases, by Claude):
  - a fresh v10;
  - v9 → v10 with a seeded inherited restriction;
  - backup content;
  - preservation of bookings, posts and threads;
  - reset;
  - loopback only.

### E.4 API contracts (all JSON; caller-only `viewer`; existing error vocabulary)

| Method and path | Purpose |
|---|---|
| `GET /api/favorites`; `PUT /api/favorites/:profileId`; `DELETE /api/favorites/:profileId` (`?recipient=`) | Own favorites |
| `GET /api/bookings/:id/rebook` | Prefill (structured terms only); the submission uses the accepted `POST /api/companions/:profileId/proposals` with `rebook_of` |
| `GET/POST /api/recurring-plans`; `GET /api/recurring-plans/:id`; `POST /api/recurring-plans/:id/{offer-next,skip,end}`; `POST /api/recurring-plans/:id/leave` (companion) | Plans and instances |
| `GET /api/bookings/:id/review` (own state plus released counterpart); `POST /api/bookings/:id/review` | Reviews |
| `GET /api/companions/:profileId/reviews` | Public projection (I-10), cursor-paged |
| `POST /api/reviews/:id/report` | Review report |
| `GET /api/me/enforcement` | Own active and past actions in category terms, appeal state; no reporter or signal data |
| `POST /api/appeals`; `GET /api/appeals/:id` | Appeals |
| `GET /api/mod/enforcement`; `POST /api/mod/enforcement/:reviewId/decide`; `POST /api/mod/enforcement/:actionId/lift` | Human review and moderator suspension |
| `GET /api/mod/reviews`; `POST /api/mod/reviews/:id/decide` | Held reviews and review reports |
| `GET /api/mod/appeals`; `POST /api/mod/appeals/:id/decide` | Appeals |
| `GET /api/policy/booking` (or a static client route; OD-M10-25) | Policy page content |
| `POST /api/ops/account-status` (accepted) | Behaviour per §C.4 (OD-M10-16) |

### E.5 Limits

- In-memory rate limits (as M09, L-M9-6): reviews 10 per hour, reports 10 per hour, appeals 3 per day, plan offers 10 per hour.
- Pagination as M09 (`pageOfS`, cursor encoding).

---

## F. Notifications (owner requirement 7)

### F.1 Compatibility findings

| Event | Booking-bound? | Recipient is a booking party? | Fits `mock_notifications` unchanged? |
|---|---|---|---|
| `review_open` (window opened) | Yes | Yes (requester, companion, recipient self account) | **Yes**, with a new `NOTIFICATION_TYPES` value (CHECK text change) |
| `review_released` | Yes | Yes | Yes, same |
| `review_removed` / `review_restored` (to the author) | Yes | The author is a party, or the manager-requester | Yes, same |
| `recurring_offer_received` | **No booking yet** (a proposal) | — | **No** |
| `recurring_plan_ended` / `recurring_left` | No | — | **No** |
| `restriction_applied` / `restriction_lifted` / `restriction_expired` | No (account-level) | — | **No** |
| `appeal_received` / `appeal_decided` | No | — | **No** |

The accepted M05 proposal notices (if any are shown through the proposal screens) stay as they are. M10 does not add proposal rows to `mock_notifications`.

### F.2 Recommended contract (OD-M10-26)

- **Booking-bound review events:** new `NOTIFICATION_TYPES` values in `mock_notifications`. They appear in the services category through the unchanged `listOwnNotifications`, and in the accepted M07 endpoint (same audience; i18n strings added).
- **Account-level events:** a new STRICT table `account_notices`:
  - columns: id `an-`, recipient account, kind, ref columns (plan, appeal, action) with a per-kind shape CHECK, `dedup_key UNIQUE`, created_at, read_at;
  - projected into the **services** category by one function used for both list and count, extending `listCategory` and `centerSummary` (`store/notification-center.ts`);
  - `markRead` extended to the new id prefix.
  - **No new category** is added, so the summary contract keeps `social`, `services`, `messaging` and `rewards`.
- **Alternative (not recommended):** a new `account` category. It changes the summary contract and the 消息 → 通知 UI tabs.
- **Projection rules (I-18):**
  - restriction notices give category and end time only, never a reporter, signal or count;
  - appeal notices give the outcome category;
  - a notice whose referent became unreadable (for example a plan of a recipient the manager no longer manages) is hidden from the list and the count;
  - no notice is created for a sealed review's content.

### F.3 Rewards compatibility (no rewards behaviour)

- Every event carries a stable `dedup_key` (for example `review_released:<booking>:<side>`, `plan_instance_booked:<instance>`), so the future rewards producer can consume completed-visit and review events idempotently.
- M10 writes **no** reward rows, keeps `rewards_unread: 0` and keeps `RESERVED_REWARD_KINDS` as a contract.
- Restriction and appeal events are explicitly **not** reward inputs (I-21: no reward or penalty points from enforcement; for the rewards milestone to confirm).

---

## G. Threat model (summary)

| Threat | Mitigation |
|---|---|
| Report brigading to restrict a companion | Qualification, deduplication, clustering, bounded non-renewable automation, human review (§C.5) |
| Review retaliation | Double-blind release; no client text; report and moderation; no public client reputation |
| Re-identification from reviews | I-10 allowlist; aggregate threshold; month-only dates; no cross-context links |
| Inference of a favorite or plan by the companion | No counts or favorites exposed; plans visible to the companion only as ordinary proposals plus a "plan" label on their own instances |
| Using recurrence to coerce | No obligation; leave and refuse are neutral; no penalty from refusal |
| Moderator self-dealing | Historical conflicts; decider ≠ appeal decider; append-only decisions |
| Restriction lift clearing another sanction | Composition rule I-14; tests N91–N95 |
| Restoring revoked media through an appeal | Revalidation I-18 |
| Stale identity after a persona switch | `liveIdentity` on every mutation |
| Count side channels (L-M9-5 class) | One projection for list and count; no counts of reports, favorites or signals exposed |

---

## H. Minimal bilingual functional UI (no redesign)

| Screen or sheet | Placement |
|---|---|
| ♡ favorite toggle; "再次预约 / Book again" | M04 companion profile (`Companion.tsx`); booking detail (`Booking.tsx`) for closed visits |
| 我的收藏陪伴者 / My favorite companions | From 我的 (`Me.tsx`), new `Favorites.tsx` |
| Recurring plan sheet and instance list | New `RecurringPlan.tsx` (`#/plans`, `#/plan/<id>`); "设为定期 / Make recurring" from a closed booking |
| REV sheet (stars, tags, text, sealed state, complaint link) | New `Review.tsx` from the booking detail; public reviews block on the companion profile |
| Restriction banner and 我的账户状态 / My account status with "申诉 / Appeal" | `Me.tsx` banner; new `Enforcement.tsx` and `Appeal.tsx` |
| Moderator: 风险复核 / risk review, 评价审核 / review moderation, 申诉 / appeals | New `ModEnforcement.tsx`, `ModReviews.tsx`, `ModAppeals.tsx`; entries in `Mod.tsx` |
| 平台预约须知 / booking policy | New `Policy.tsx`; links from the proposal form, booking chat and the plan sheet |
| Notices | Services list (`NotificationCenter.tsx`), i18n kinds only |

Every screen is zh/en at 375 and 1280 px. The copy never promises a live emergency response (PR-031) and states that reviews and appeals are simulated within the fictional demo.

---

## I. Batches, file allowlists and tests

### I.1 Batches (each requires its own AUTH and ACC)

**Batch 1 — data foundations** (effort L)
- **New:** `src/domain/repeat.ts`, `src/domain/reviews.ts`, `src/domain/enforcement.ts` (pure rules: eligibility, release, composition, qualification, appeal eligibility); `tests/unit/m10-domain.test.ts`; `tests/integration/m10-migration.test.ts`, `m10-reset.test.ts`, `m10-sql-guards.test.ts`; `tests/support/m10-fixture-v9.ts`; `docs/engineering/M10_BATCH1_REPORT.md`.
- **Modified:**
  - `src/domain/personas.ts` (split into base and V10 only; the base list unchanged);
  - `src/domain/fixture.ts` (v10 constants, tables, seed delta);
  - `src/domain/visits.ts` (`NOTIFICATION_TYPES` additions only);
  - `src/store/schema.ts` (V10 schema, objects, `DELETE_ORDER`, `insertFixture`, coherence);
  - `src/store/upgrade.ts` (v9→v10 step; M10 exclusion in the earlier checks);
  - `src/store/db.ts` (`VERSION_ORDER`, assert, dump);
  - `src/store/reset.ts` (M10 set);
  - `src/client/i18n.ts` (reset strings only);
  - the accepted tests approved at T0 (OD-M10-31).
- **Not modified:** any route, store behaviour or screen.

**Batch 2 — server** (effort L)
- **New:**
  - `src/store/repeat.ts`, `src/store/reviews.ts`, `src/store/enforcement.ts`, `src/store/appeals.ts`, `src/store/account-notices.ts`;
  - `src/server/routes/favorites.ts`, `recurring.ts`, `reviews.ts`, `appeals.ts`, `mod-enforcement.ts`, `mod-reviews.ts`, `mod-appeals.ts`, `policy.ts` (if OD-M10-25 = API);
  - the M10 integration, adversarial, race and privacy tests; `docs/engineering/M10_BATCH2_REPORT.md`.
- **Modified (restriction in brackets):**
  - `src/server/app.ts` (mount lines only);
  - `src/server/routes/ops-m02.ts` (account-status via the ledger, OD-M10-16);
  - `src/server/routes/companions.ts` (`rebook_of` passthrough plus the public reviews mount, if not separate);
  - `src/store/proposals.ts` (accept an optional rebook or instance link written in the same transaction; no rule change);
  - `src/store/visits.ts` (risk-signal and review-window hooks after incident creation and closure, additive only; the sweep calls `recomputeAccountStatus` and the review release);
  - `src/store/community.ts` (an exported restore-with-revalidation entry used by appeals; `decide` semantics unchanged);
  - `src/store/messaging.ts` (an export of report rows for signal derivation; read only);
  - `src/store/notification-center.ts` (services projection includes `account_notices`);
  - `src/server/routes/me.ts` (enforcement summary on `/api/me`).
- **Not modified:** `bookings.ts` rules, M07 settlement and OD-M7-10, M08 blocking policy, M09 media authorization rules, payment code.

**Batch 3 — client and integration** (effort M–L)
- **New:**
  - screens `Favorites.tsx`, `RecurringPlan.tsx`, `Review.tsx`, `Enforcement.tsx`, `Appeal.tsx`, `ModEnforcement.tsx`, `ModReviews.tsx`, `ModAppeals.tsx`, `Policy.tsx`;
  - client helpers `src/client/m10.ts`;
  - `tests/e2e/m10.spec.ts`, `tests/e2e/m10-support.ts`;
  - `docs/engineering/M10_WINDOWS_RUNBOOK.md`, `M10_IMPLEMENTATION_REPORT.md`, `M10_SECURITY_NOTES.md`.
- **Modified:**
  - `src/client/router.ts`, `src/client/App.tsx` (routes);
  - `src/client/i18n.ts`;
  - `Companion.tsx`, `Booking.tsx`, `Me.tsx`, `Mod.tsx`, `NotificationCenter.tsx` (entry points and the public reviews block only);
  - `OrderForm.tsx` / `Negotiation.tsx` and `Conversation.tsx` (the policy notice link only).

**Every batch:**
- T0: a governance record, a baseline check, a fixture-bump dry run (Batch 1) and the exact accepted-test edits. The batch then STOPs if any accepted-test adaptation or open architectural question arises.
- One independent AI code and security review.
- Push CI.
- A report.
- One manual dispatch at Batch 3, as in M08 and M09.

### I.2 Automated acceptance matrix (additive; final numbering at T0)

- **N1–N15 Favorites and rebook:** owner-only visibility (including for managers); profile turning non-public; restricted requester or companion; revoked manager; block between parties; companion ineligible; the address is not prefilled; replay; persona switch mid-request.
- **N16–N40 Recurrence:**
  - a plan creates nothing (assert no proposal, booking, consent, ledger or notice rows);
  - one open instance; offer re-runs all checks;
  - exact-time agreement per instance; per-instance consent (a cancelled instance does not consent to the next, AT-04);
  - no automatic charge;
  - skip, refuse, cancel and expire are instance-local;
  - end plan leaves bookings intact; the companion leaves;
  - authority loss ends the plan;
  - race: offer versus end; restricted owner or companion; the Option D reschedule unchanged.
- **N41–N80 Reviews:**
  - the eligibility matrix (each close reason, dispute open and resolved, window, revoked manager, restricted author);
  - the ownership matrix (self, manager with recipient account, accountless; the first submitter holds the side);
  - no OPS review;
  - uniqueness and replay; screening prohibited and held;
  - sealed invisibility to every audience; release on both submitted and on window close;
  - the aggregate threshold;
  - the I-10 key-set test on every public response; the guest projection (P-19);
  - no client text; no member-profile placement;
  - report → keep/remove; the removal leaves the aggregate.
- **N81–N84 Complaints:** the REV link files an M07 incident; incident data absent from review rows and projections; a post-settlement incident unchanged.
- **N85–N98 Composition:**
  - two overlapping actions with lift, expiry and reversal of each, in every order;
  - the inherited migrated restriction survives every M10 lift;
  - the OPS clear with an active suspension;
  - fail-closed expiry until recompute;
  - I-15 regression: STOP, emergency, consent withdrawal, manager revoke, media withdrawal, block, incident, report and appeal allowed while restricted;
  - the OD-M7-10 interaction unchanged.
- **N99–N110 Signals:**
  - qualification (unverified, stranger, self, restricted reporter);
  - deduplication across channels;
  - clustering; the emergency path; the threshold path;
  - one automated action per 30 days; no renewal; no conversion to suspension;
  - reports alone never produce a suspension (P-20);
  - reliability pattern → review item only;
  - no counts in any user projection.
- **N111–N126 Appeals:**
  - the eligibility table (appealable and not appealable);
  - one per decision; the window;
  - decider independence (the same moderator refused; a conflicted moderator refused; with no eligible moderator the appeal stays pending);
  - reversal lifts only its target;
  - M09 restore revalidation (version changed, deleted, screening now held, media revoked, author suspended → `reversed_restore_blocked`);
  - review restore re-screen;
  - race: two moderators deciding the same appeal.
- **N127–N130 Notifications:** list and count from one projection; no sealed, reporter or signal leakage; account-notice dedup; booking-bound kinds visible in the M07 endpoint only to parties.
- **N131–N134 Order reports:** only if OD-M10-28 includes them.
- **N135–N140 Policy:** the page and the notices are present in zh/en; no code path reads `messages.body` for policy (static check); friendships and social threads unaffected; guest access to the policy page; the guest receives only I-10.
- **R1–Rn Regression:** the full accepted suites (2365 Vitest, 432 Playwright), unchanged except the T0-approved count bumps.
- **E1–E11 Playwright** (zh/en × mobile/desktop):
  - E1 favorite and rebook;
  - E2 recurring plan offer, consent and pay for one instance;
  - E3 instance cancel without affecting the next;
  - E4 end plan;
  - E5 both reviews, then release;
  - E6 the public profile shows the aggregate only above the threshold;
  - E7 the REV complaint link;
  - E8 an emergency incident gives a temporary restriction and a banner;
  - E9 the moderator confirms a suspension, then an appeal by the subject is decided by the second moderator (reversal);
  - E10 a content-removal appeal with blocked restore;
  - E11 the policy page and notices.
  - `@smoke` additions (Windows smoke): E1, E5, E9 (mobile project). Expected Windows smoke 36 + 6.

**Expected totals** (estimates, to be fixed at each T0): about 2365 + 220 Vitest; about 432 + 44 Playwright.

### I.3 Gates and CI

As M08 and M09:
- push CI per batch; no commit pushed while a mandatory run is active;
- one manual dispatch at Batch 3;
- no test weakened, skipped or quarantined; no timeout, SQLite busy-timeout, dependency or workflow change.

A recurrence of the Windows payment 500 or of another L-B2-2-class failure is reported with its job and test. Exactly one rerun requires a specific owner authorization (the AUTH-M09-MERGE-CI-1 precedent).

### I.4 Accepted-test modifications

The method is the OD-M9-37 method. At Batch 1 T0, a local dry run (never committed) of the fixture-v10 bump plus the second moderator lists every failing accepted assertion with file:line. Allowed categories:
- (a) fixture-version constants;
- (b) migration-chain additions (v9→v10 appended);
- (c) persona, handle and role-grant counts (+1);
- (d) checksum or closed-world object lists;
- (e) the `NOTIFICATION_TYPES` CHECK text.

Anything outside these is a finding for the owner, not an edit.

---

## J. Owner Windows W1–W10 (outline; the full runbook is a Batch 3 deliverable)

- **Sandbox:** a new `C:\gx-m10-sandbox`, port **8800**.
- **Start point:** `main` (fixture-v9), then the tested M10 code.
- **Never touch:** the original M02 installation, the M05–M09 sandboxes or any backup.

| Check | What is verified |
|---|---|
| W1 | Upgrade fixture-v9 → v10 from `main`: verified backup, data preserved, the second moderator present, an inherited OPS restriction converted and still effective |
| W2 | 王奶奶 favorites a companion and books again: live checks shown; a restricted companion is refused |
| W3 | 李女士 (manager for the accountless 李奶奶) creates a recurring plan: nothing is booked; offers instance 1; companion agrees on the time; OPS simulates recipient consent; pays; cancels instance 2; instance 3 needs fresh consent |
| W4 | Visit completed via the demo clock; both reviews sealed, then released; the public profile hides the aggregate below the threshold; no client text anywhere public |
| W5 | Review report: the moderator removes it; the author appeals; the second moderator reverses; the text is re-screened |
| W6 | Urgent blocking incident: temporary restriction (bounded), a banner, protective actions still possible, a human review item at the top |
| W7 | Moderator suspension overlapping the temporary action: the temporary expires, the account stays restricted; the appeal is reversed by the other moderator, then unrestricted |
| W8 | Three reports from unqualified or duplicate reporters: no restriction; qualified distinct reporters: temporary only; never permanent |
| W9 | M09 removal appeal with media authorization revoked in the meantime: `reversed_restore_blocked` with a category explanation |
| W10 | Policy page and notices zh/en; reset restores v10; loopback only; no outbound traffic; previous installations untouched |

W1–W10 are executed and reported by the owner, and are required before final ACC-M10.

---

## K. Owner decision register

All recommendations. **No permanent product requirement is removed by any recommendation.** Values marked illustrative are demo parameters, not policy (O-05/O-06 stay OPEN).

| ID | Decision | Recommendation |
|---|---|---|
| OD-M10-1 | Complaints use the M07 `incidents` channel (no new complaint table) | Approve |
| OD-M10-2 | `account_status` stays the single enforcement point, derived from an append-only action ledger | Approve |
| OD-M10-3 | Favorites are private to the acting account, per recipient for managers | Approve |
| OD-M10-4 | Favorites (companions) are distinct from DR-M9-1/2 bookmarks (posts), which stay in visual integration | Approve |
| OD-M10-5 | Rebook prefills structured terms only; every check live; no priority | Approve |
| OD-M10-6 | Recurrence: explicit "offer next", one open instance at a time, max 6 instances (illustrative) | Approve |
| OD-M10-7 | Plan ending never cancels existing bookings; the companion may leave neutrally | Approve |
| OD-M10-8 | Plans end automatically on loss of manager authority | Approve |
| OD-M10-9 | O-13 companion availability controls: **open product decision**. Option A: none in M10 (the companion agrees or refuses each offer; no reserved slots) and record O-13 availability as visual-integration or later. Option B: a minimal weekly "usually available" note on the profile (display only) | **A**, with O-13 recorded explicitly as not delivered in M10 |
| OD-M10-10 | Review window 7 demo days from closure (illustrative) | Approve (illustrative) |
| OD-M10-11 | Reviews refused while a dispute is open; the window resumes after resolution | Approve |
| OD-M10-12 | **O-07 privacy policy (open):** no public or companion-facing client reputation in M10; client-side feedback private to moderators handling a case. Alternative: a coarse "repeat client" indicator to the companion before accepting (risk: profiling, retaliation) | **None in M10**; O-07 stays recorded with this answer for the classroom only |
| OD-M10-13 | The companion's review of the client side: stars and fixed tags only, no free text | Approve |
| OD-M10-14 | Public aggregate only at ≥ 3 released reviews (illustrative); month-only dates; no reviewer attribution | Approve |
| OD-M10-15 | Client-side review ownership per the §C.3 table (recipient's own account or the authorized manager; the first eligible submitter holds the side; no OPS-authored review) | Approve |
| OD-M10-16 | The OPS account-status route writes through the ledger; clearing lifts only `ops_simulated` actions (accepted-route behaviour change) | Approve |
| OD-M10-17 | Keep OD-M7-10 (a restricted requester's confirm, arrive and check-in refused); outstanding visits settle through the auto window or the moderator | Approve (no accepted-behaviour change) |
| OD-M10-18 | Late-cancel and no-show patterns create a human review item only; no automatic restriction; O-05 stays OPEN | Approve |
| OD-M10-19 | Risk parameters (illustrative): 3 qualified distinct reporters in 7 days; 72-hour maximum; one automated action per 30 days; never renewed | Approve (illustrative) |
| OD-M10-20 | An urgent blocking incident is an emergency signal that imposes an immediate bounded temporary restriction | Approve |
| OD-M10-21 | Add the second fictional moderator `p-moderator-2` in the v10 delta with a split persona list (§E.2) | Approve |
| OD-M10-22 | No seeded M10 rows; tests and walkthroughs create them via the API and the demo clock | Approve |
| OD-M10-23 | Appeal eligibility per the §C.6 table (OPS, `keep` and M07 money outcomes not appealable) | Approve |
| OD-M10-24 | Appeal decider ≠ original decider and free of historical conflicts; no auto-decision when none is eligible | Approve |
| OD-M10-25 | Booking policy as a static client page (no API) | Approve (client page) |
| OD-M10-26 | Notifications: review events in `mock_notifications` (new types); account-level events in a new `account_notices` table, projected into the services category; no new category | Approve |
| OD-M10-27 | Rewards compatibility via stable dedup keys only; enforcement events never reward inputs | Approve; detailed rewards decisions remain separate |
| OD-M10-28 | **Order reporting and takedown of a published order (M03 deferral, PR-024 secondary path): open product decision.** Option A: include minimally (an approved companion reports a published order → M03 case queue → takedown or keep; order-rejection appeals excluded). Option B: record as not delivered in M10 and place it explicitly | **A**, if Batch 2 T0 confirms it fits the M03 case schema without new state; otherwise return to the owner (no silent deferral) |
| OD-M10-29 | Review reports never count as risk signals | Approve |
| OD-M10-30 | **Review basis for M10 (proposed CR-012):** for the isolated, fictional M10 classroom prototype only, independent human review recommended but not mandatory; every automated, AI-review, adversarial, migration, regression, CI, owner-Windows and acceptance gate mandatory; independent human review mandatory before real public operation, real users, real payments or genuine sensitive data; **not** extended to public, multi-device or later milestones | Owner decision (recommend approve as stated) |
| OD-M10-31 | The exact accepted-test edits are approved at Batch 1 T0 (categories §I.4) | Approve |
| OD-M10-32 | OD-M9-46 is closed as superseded by ROADMAP-SEQ-1 (M10 before rewards and visual integration); no M10 or rewards requirement cancelled | Approve (accepted in principle at AUTH-M10-PLAN-DOC) |
| OD-M10-33 | The 12-07 target is provisional; no requirement is dropped to meet it (§L.1) | Approve |

---

## L. Dependencies, roadmap and schedule

### L.1 Schedule (provisional; ROADMAP-SEQ-1)

| Date (Beijing) | Step |
|---|---|
| 12-04 | This plan; plan acceptance |
| 12-05 | Batch 1 T0, then T1–T3 (data foundations); ACC-M10-B1 |
| 12-06 | Batch 2 (server); ACC-M10-B2 |
| 12-07 | Batch 3 (client); manual dispatch; ACC-M10-B3; owner W1–W10; final ACC-M10 |
| After M10 | Rewards foundations and demo enrichment → comprehensive visual integration → controlled classroom deployment → M11 freeze (presentation 12-17) |

The 12-07 target is subject to actual verification. If it slips, the owner decides between re-planning the dates and a numbered scope decision. Nothing is dropped silently.

### L.2 Later dependencies and approved future requirements (recorded, not implemented)

- **Rewards foundations:** consume the §F.3 event keys and the reserved category; decide whether reviews or completed recurring visits earn anything. Enforcement events are excluded (I-21).
- **Visual integration:** design every M10 screen; DR-M9-1…6; favorites list layout; the REV design; the combined indicator (DR-M9-4).
- **EXT-001:** controlled gallery uploads. Depends on OD-M9-42 (rights and model consent) and on screening and moderation of uploaded media.
- **EXT-002:** customizable instant demo accounts (体验青助助); WeChat authentication optional if practical. These must be created as fictional accounts outside the regression fixture, and must respect the M08 handle and M10 enforcement models.
- **EXT-003:** an expanded fictional population and activity. **A separate presentation dataset that is never loaded by tests**; the regression fixture (fixture-v10) stays minimal and deterministic.
- **EXT-004:** a realistic Beijing map with an offline fallback. Depends on the O-18 granularity and the PR-020/023 address rules.
- **EXT-005:** in-app notification banners; real push optional. Built on the M09/M10 notification projection (I-18 applies to banners).

EXT-001…005 are approved future requirements. **They are not implementation authorization**, and none is part of M10.

---

## M. Risks and limitations

| Risk | Severity | Mitigation |
|---|---|---|
| The 12-07 target is tight for three batches | High | Provisional; numbered scope decisions only |
| The second moderator touches the shared persona list | Medium | Split list; T0 dry run; count-only edits |
| The `mock_notifications` CHECK change requires a table rebuild | Medium | The v7 precedent; checksum verification |
| An OPS-route behaviour change | Medium | OD-M10-16; accepted observable results preserved |
| A Windows timing or payment 500 recurrence in new payment tests | Medium | Reported, not masked; no rerun without authorization |

**Proposed limitations (classroom only):**
- **L-M10-1:** risk qualification and clustering are heuristics on fictional data; they are not abuse-proof.
- **L-M10-2:** the review aggregate threshold reduces, but does not eliminate, inference for low-volume companions.
- **L-M10-3:** the expiry of temporary restrictions is applied at the next recompute (fail-closed lag).
- **L-M10-4:** with two moderators, an appeal whose two eligible moderators are both conflicted stays pending.
- **L-M10-5:** no companion availability calendar (if OD-M10-9 = A).
- **L-M10-6:** illustrative parameters (windows, thresholds, durations) are not policy; O-05/O-06 OPEN.
- **L-M10-7:** reviews and appeals are simulated; no legal or consumer-protection process is represented.

All inherited limitations remain binding, including the Windows payment 500.

---

## N. Stop gate

This document is a documentation checkpoint only (AUTH-M10-PLAN-DOC).

**Not authorized:**
- M10 Batch 1 or any implementation;
- application, test, schema, fixture, dependency, workflow, timeout or SQLite changes; accepted-test edits;
- a PR, a merge or any change to `main`;
- rewards; visual integration or the redesign; deployment; real data or integrations; EXT-001…005 implementation;
- any access to the owner's Windows installations, databases or backups.

**Next gates:** acceptance of this plan, with owner dispositions of OD-M10-1…33 (CR-012 under OD-M10-30); then a separate AUTH-M10-B1 with the T0 procedure in §I.1 and §I.4.

**Checkpoint review:** a self-check against the owner's AUTH-M10-PLAN and AUTH-M10-PLAN-DOC requirements (§B traceability; requirements 1–7 in §C.2, §C.3, §C.4, §C.5, §C.6, §E.2 and §F). No independent AI review and no independent human review were performed on this plan.
