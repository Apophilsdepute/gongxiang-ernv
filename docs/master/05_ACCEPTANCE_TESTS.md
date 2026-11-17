# 5. Acceptance, regression and demonstration tests

Every test below runs with synthetic fixture accounts and isolated internal services. Passing a feature screenshot or clicking through a happy path does not replace negative/authorization testing.

## 5.1 Test conventions

- **Expected:** an observable state change, API/data permission outcome, audit event or visible rejection; not merely a UI toast.
- **Setup:** start from versioned fictional fixture baseline; note which persona/role is active.
- **Pass condition:** actual state and privacy behavior match expected result across UI and underlying authorization check.
- **Regression:** run P0 tests whenever roles, order visibility, messaging, booking terms, payment or consent logic changes.
- **Isolation:** confirm no real payment, SMS, WeChat external notice, location access or public content publication occurs.

## 5.2 Core acceptance matrix

| Test ID | PR coverage | Scenario / expected result |
|---|---|---|
| AT-01 | 001, 011, 012 | Elderly account and authorized family manager each create an order; recipient attribution correct; accountless recipient possible. |
| AT-02 | 002, 013, 030 | Relative tries to confirm a visit without independent recipient approval; confirmation blocked. |
| AT-03 | 003, 024 | Prohibited intimate/medical care order is held/rejected; harmless Mahjong order publishes. |
| AT-04 | 004, 021 | Favorite, direct rebook and a recurring schedule persist; a single recurrence may be canceled. |
| AT-05 | 005, 020, 023 | Public/home meeting type available; map/list shows approximate area only. |
| AT-06 | 006, 011, 028, 033 | Unverified student or missing orientation cannot apply; eligible student can. |
| AT-07 | 008, 018, 019 | Order application and direct-profile request use same final booking terms and checks. |
| AT-08 | 009, 025 | Guest can view demo public feed; cannot publish; registered account can post; flagged comment review works. |
| AT-09 | 010 | Stranger message request is quarantined until acceptance; blocked sender cannot bypass. |
| AT-10 | 014, 031 | Check-in/out updates appointment and in-app mock notifications; urgent report prioritizes review. |
| AT-11 | 015, 035 | Eligible bilateral reviews work; sensitive client feedback stays private; reported misconduct routes to moderation. |
| AT-12 | 016 | Early cancel / late cancel / emergency / no-show produce distinguishable statuses; recipient may refuse. |
| AT-13 | 017, 032 | Mock payment, dispute and payout ledger transitions are correct; dispute blocks payout. |
| AT-14 | 019, 021 | Two parties must approve same final price/time; unilateral changes invalidate previous agreement. |
| AT-15 | 020, 022 | Approved companion sees identical map/list results; basic user cannot load order data even via direct access. |
| AT-16 | 023 | Unselected applicant cannot fetch exact address; canceled booking removes address access. |
| AT-17 | 024, 025 | Moderation runs on new *and edited* content; human decision recorded; takedown reflected in view. |
| AT-18 | 029, 030 | One active manager per recipient; unauthorized family user fails; revoke manager blocks future actions. |
| AT-19 | 034 | Standing fake photo consent enables approved post, revocation stops subsequent posts and opens removal path. |
| AT-20 | 035 | Temporary restriction blocks service actions, human review/appeal can restore access; false report is not automatic permanent ban. |
| AT-21 | 036 | Commercial booking policy is visible without intrusive chat surveillance; no forced restriction on ordinary friendship. |
| AT-22 | 038, 039, 042 | All external payments, credential checks and notifications are mocked; no actual side effect. |
| AT-23 | 040, 041 | Change is traceable to approved PR and tests; revert checkpoint exists; direct overrides cannot silently change PR. |
| AT-24 | 043, 044 | Authorized fictional role switch works only in demo; data persists; reset fully restores versioned baseline. |
| AT-25 | 045 | Presentation runs in the target phone browser and on the projector laptop (CR-001); matching truthful prerecorded walkthrough and screenshots accessible. |
| AT-26 | 046–049 | Marketing data tables distinguish observation, assumption, simulation; sample sizes and sources shown. |
| AT-27 | 017, 032, 040 | Double-click and repeated callback create at most one mock charge and one eligible payout. |
| AT-28 | 002, 013, 014 | Arrival consent denied: check-in prevented and safety/cancellation state visible. |
| AT-29 | 009, 022, 023 | Public-style social feed does not accidentally expose detailed orders or recipients' personal data. |
| AT-30 | 027, 028, 040 | Main demo works in a mobile browser (375px) on actual target devices and on desktop/projector (1280px); known device/browser limitations documented. Future WeChat runtime is not tested in the classroom build (CR-001). |

## 5.3 Negative security regression pack (release-blocking even for demo)

1. **Cross-user access:** basic user, unrelated requester and unselected companion try to fetch private address, messages, family links and reports — access denied.
2. **Role impersonation:** forged companion/manager flags submitted from UI or client request do not grant permissions.
3. **Consent bypass:** payment/booking/check-in cannot be forced through if required independent recipient consent is absent.
4. **Price/time race:** concurrent counteroffers or stale approvals cannot accidentally confirm incompatible prices or times.
5. **Duplicate side effect:** repeated mock payment and payout events do not double-record money.
6. **Blocked/removed user:** access denied even when calling underlying data path directly, including previously issued fake address links.
7. **Reset boundary:** fake reset action cannot be called from ordinary roles; impossible to target any future production database.
8. **Content privacy:** photo revocation or takedown takes effect across feed, profile and media access controlled by the demo.
9. **Data contamination:** no fixture includes real IDs, student records, phone numbers, location coordinates of users or real medical details.
10. **No network side effects:** inspection confirms no real transaction API, outbound SMS/email, public uploads or emergency-call workflow invoked in a test.

## 5.4 Scripted classroom walkthrough (suggested 8–12 minutes, adjustable)

**Scene A — Problem and roles (1–2 min):** Show elder/family/student personas; explain simulated environment and market hypothesis.

**Scene B — Order discovery (1–2 min):** Elderly user posts Mahjong request; student flips map/list, applies, sends counteroffer.

**Scene C — Controlled transaction (2–3 min):** Show requester acceptance, recipient prior consent marker, mock payment, progressively revealed fictional address, check-in with second consent, check-out, confirmation and mock payout.

**Scene D — Family-assisted case (1–2 min):** Show an accountless recipient linked to one authorized family manager, without bypassing consent.

**Scene E — Community and trust (1–2 min):** Publish/like/comment, accept DM request, demonstrate a flagged prohibited order and photo-consent withdrawal.

**Scene F — Research and takeaway (1–2 min):** Present the evidence-backed segmentation and acquisition hypotheses; clearly label any simulated examples.

**Backup:** capture a truthful recording of exactly these functional actions plus individual screenshots; rehearse reset and video handoff on the intended presentation equipment.

## 5.5 Test exit criteria

- All P0 and security-blocking tests pass on a versioned build and fixture set.
- No unresolved critical data leak, consent bypass, unsafe external side effect or ledger inconsistency.
- UI runs on the actual presentation device, or limitation and tested backup are documented.
- At least one negative/safety demo is reproducible after reset.
- All external integrations clearly represented as mock/simulated.
- Marketing evidence pack contains no fabricated results.
