# 3. Personas, permissions and user journeys

## 3.1 Personas (all examples fictional)

- **王阿姨 / Ms. Wang, 73, Haidian:** independently uses the Mini Program to request two hours of Mahjong. Wants large, simple controls and reassurance about who is visiting.
- **李奶奶 / Ms. Li, 80, Beijing:** receives companionship but does not use the app. Her wishes are confirmed independently in a simulated two-step process.
- **李女士 / Ms. Li's daughter, 45, Shanghai:** verified and independently authorized as *the one active manager* of Ms. Li's recipient profile; handles orders, bookings and mock payment.
- **小陈 / Chen, 21, fictional Beijing university student:** verified through synthetic identity, student and safety-training states. Offers companionship and negotiates a quote.
- **小周 / Zhou, 22, fictional student:** applies to an order but is not selected; must not see the recipient's exact meeting address.
- **Community-only member:** can read posts and use social interactions, but cannot browse restricted order details.
- **Moderator:** reviews flagged orders, post takedowns, emergency reports, disputes and account restrictions.

Do not use real students' names, photographs, ID documents, addresses or telephone numbers as fixtures.

## 3.2 Permission matrix (intended server-side rules)

| Action | Guest | Basic registered | Verified requester | Verified student companion | Authorized moderator |
|---|---|---|---|---|---|
| Browse public-style social feed | Yes | Yes | Yes | Yes | Yes |
| Post, comment, follow, request DM | No | Yes | Yes | Yes | Limited by policy |
| Browse detailed order map/list | No | No | Own only | Yes | Necessary review only |
| Create/manage service orders | No | No | Own/authorized recipient | Only if also requester-verified | Necessary support only |
| Apply/accept companion booking | No | No | No | Yes | No |
| Browse companion service profiles / request direct booking | No | Only if authorized later | Yes | As allowed | Necessary support only |
| View exact meeting address | No | No | Own authorized appointment | Selected, authorized appointment only | Need-to-know only |
| Review appointment | No | No | Involved booking | Involved booking | Moderate disputed review |
| Reset/switch all demo personas | No | No | No | No | Demo operator in isolated env only |

**Notes:** A real human may qualify for multiple user roles, but every action requires the correct permission. A requester is not inherently the elderly recipient. “Verified student companion” means phone, real-name, student and orientation prerequisites have been met in demo-state checks. A guest can read the *demo's* public-style social posts but cannot bypass test isolation.

## 3.3 User journey A: independent elderly recipient, order-first

1. Fictional Ms. Wang signs in as an authorized requester and chooses “Create a companionship request.”
2. Selects allowed activity (Mahjong), duration, approximate area, public/home location type, budget and exact/flexible date.
3. Order is screened; safe order becomes visible to approved companions in list/map views (approximate pin only).
4. Student Chen applies and proposes a structured ¥100 counteroffer to a fictional ¥80 initial offer.
5. Ms. Wang explicitly accepts final ¥100 terms, including actual time and location type.
6. Before appointment confirmation, simulate independent recipient consent and mock payment authorization.
7. The selected companion alone gains access to the fictional exact meeting details; other applicants remain restricted.
8. At arrival, simulate renewed consent, companion check-in and requester status notification.
9. Check out; requester confirms completion or waits out a defined mock dispute window; mock payout state follows.
10. Both sides can submit selective reviews; favorite/rebook can be shown.

## 3.4 User journey B: relative manages an accountless recipient

1. Fictional daughter signs in with completed mock identity/phone checks and a recipient profile linked to her as sole authorized manager.
2. Recipient authorization must exist independently of daughter's real-name status; show explicit “authorization simulated” evidence.
3. Daughter creates or initiates a direct companion booking for her fictional mother, specifying agreed service conditions.
4. Recipient's independent pre-visit approval is simulated for the *final* appointment date, time and visitor.
5. Daughter makes simulated payment. The selected companion sees only necessary fake meeting data.
6. Recipient may decline again at the door. The service must **not** start if arrival consent is denied.
7. Daughter sees internal mocked status notifications and can report a concern or dispute completion.

## 3.5 User journey C: student, profile-first direct booking

1. Student Chen's synthetic credentials, orientation and companion status are approved.
2. A verified requester browses approved companion service profiles showing fictional activity/rate/availability.
3. Requester submits a direct booking request at profile rate; optional structured counteroffer creates a pending proposal.
4. Both sides explicitly approve final price, activities and a fixed appointment time.
5. Recipient authorization and mock payment gates are the same as in journey A.
6. The booking proceeds via common status and messaging logic, rather than a separate profile-booking implementation.

## 3.6 User journey D: social discovery and message requests

1. Guest views public-style posts without a login and cannot publish/comment.
2. A registered community user posts a fictional Mahjong story, likes another post and follows a user.
3. A stranger sends a DM request; target sees a separate request inbox and must accept before normal conversation begins.
4. A verified requester follows an approved companion's visible profile and can initiate an authorized booking request from that profile.
5. A photographed elderly persona's standing mock publication permission is revoked; further posting is prevented and a takedown request can be handled.

## 3.7 User journey E: moderator and negative paths

1. Reviewer sees a suspicious “administer medication / lift from bed” order held by screening; rejects it as out of scope.
2. Reviewer sees a reported social post and can hide/remove it and record a reason.
3. A serious in-app incident report is prioritized and triggers **simulated** urgent-notification status and honest emergency guidance, not a real rescue service.
4. A student flagged for possible abuse is temporarily restricted; a human reviewer can suspend or restore access with an appeal trail.
5. A disputed mock payout remains blocked pending human handling; a no-response, undisputed appointment becomes eligible for automatic settlement.

## 3.8 Accessibility and copy principles

Use simplified Chinese as the primary demo language; define translation later if useful. Prefer large, readable controls and unambiguous labels (“申请接单”, “协商价格”, “同意来访”, “模拟付款”, “提交举报”). Never conflate service consent, family-manager authorization and photo publication consent. Clearly mark all fictional users and simulated external actions in a small but persistent **演示环境 / Demo** indicator.
