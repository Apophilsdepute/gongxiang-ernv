# Screen Map & Wireframes

**共享儿女 · Mobile web (WeChat-style UI; CR-001) · Functional classroom prototype**

*v1.0 · 17 November 2026 · Planning only*

> All UI/data interpretations below are proposals grounded in confirmed PRs. No application code, deployment or real-world actions authorized.



## 1. Purpose, authority and scope

This is a screen/navigation proposal supporting confirmed PR-001–PR-049. It is not a new product decision, a finished interface design, or evidence that a Mini Program has been built. The target is a private, resettable, fictional classroom experience. Any ambiguous visual choice is marked provisional and requires review before implementation.

| Status | Meaning |

| --- | --- |

| CONFIRMED | Inherited requirement from user-approved PR register. |

| PROPOSED | Recommended layout, labeling, grouping, or click path; not yet approved. |

| SIMULATED | Credential checks, consent confirmations, payment, notifications and safety escalation have no external effects. |

| FUTURE | Real pilot, public distribution and live external providers are excluded from this project. |



### 1.1 Non-negotiable screen-level rules

- Every screenshot and live demo shows “演示环境 / Demo”; every person and transaction is fictional (PR-038–PR-043).

- Feed is guest-readable only inside the isolated demo. Order map/list/details are restricted to approved companion test roles (PR-009, PR-022).

- Exact fictional meeting details are visible only to the selected authorized companion at the permitted booking stage; not in order cards or map bubbles (PR-023).

- Family-manager authorization, independent pre-visit consent, arrival reconfirmation, and media publication consent must be separate UI acknowledgements (PR-002, PR-013, PR-030, PR-034).

- Do not let “simulated payment”, “verified” or “emergency notification” appear to be a genuine external operation (PR-017, PR-028, PR-031, PR-039).

## 2. Proposed information architecture

![Figure 1. Proposed information architecture. Arrows denote common journeys; not unrestricted permissions.](assets/navigation_map.png)

Proposed navigation groups: Community / Orders or Discover / Messages / My; their labels and ordering depend on role. Order-first and profile-first paths converge on one proposal → terms → consent → mock-payment → appointment workflow. Moderator and demo-operator consoles are separate and inaccessible through ordinary user routes.

### 2.1 Role-aware entry points

| Persona | Default landing | Primary actions | Not accessible |

| --- | --- | --- | --- |

| Demo guest | F01 Public-style feed | Browse synthetic posts; sign in | Order data, private messages, posting |

| Basic member | F01 Feed | Post, comment, follow, DM request | Restricted order browsing, paid booking |

| Elderly requester | E01 My companionship | Create/manage own order, browse approved companions, consent | Other recipient secrets, moderator console |

| Family manager | F02 Family-assisted | Manage one authorized recipient, book/pay mock | Consent on recipient’s behalf, unrelated recipient data |

| Approved student companion | C01/C02 Discover | View/apply to orders, profile bookings, check-in/out | Unselected/canceled recipient address |

| Moderator | MOD Review queue | Review flagged content, incidents, disputes, appeals | Full demo operator capabilities by default |

| Demo operator | D00 / OPS isolated | Switch fictional roles and reset fixture | Any equivalent privilege in production |



## 3. Screen inventory (draft route catalog)

| ID | Screen | Who can enter | PR coverage |

| --- | --- | --- | --- |

| D00 / OPS | Demo role picker / reset | Demo operator only | 038–044 |

| F01 | Guest-readable synthetic community | All demo personas | 009, 025, 042 |

| E01 / E02 | Elder home / create order | Requester, authorized manager | 001–003, 011–012, 021 |

| E03 | Order applications & selection | Owner requester only | 008, 018–019, 023 |

| C01 / C02 | Order list / map | Approved companion only | 020, 022–023 |

| C03 / C04 | Order detail / structured offer | Approved companion, authorized participants | 003, 019, 023 |

| C05 | Companion profile / direct request | Verified requester; profile owner | 004, 008, 018 |

| A01 | Accepted terms, consent, mock payment | Involved requester / designated companion | 002, 013, 017, 019, 021 |

| A02 | Appointment details & check-in/out | Involved requester / designated companion | 013–016, 023, 031–032 |

| F02 | Family/recipient link management | Authorized family manager | 012, 029–030 |

| M01 | DM request inbox / booking chat | Registered conversation members | 010, 023 |

| F03 | Social composer/media consent | Registered member subject to consent | 009, 025, 034 |

| MOD | Content/safety/dispute review | Authorized moderator | 024–025, 031–035 |



### 3.1 Auxiliary screens not pictured

The screen catalog also implies small sheets or subpages for: verification mock status, recipient authorization evidence, arrival consent, flexible-time selection, recurring booking instances, favorites/rebook, reviews with selective visibility, cancellation/no-show/emergency exemption, block/report, photo-consent withdrawal, appeals, notification inbox, mock payment ledger details, error/empty/loading states, and demo-reset confirmation. These must be represented in acceptance flows even when a full bespoke page is not needed.

## 4. Wireframes: core mobile flows

The following 18 sketches are low-fidelity concepts, not final pixel specifications. Chinese labels are intended for a Beijing audience. Buttons and data shown are synthetic; the permission gates described in the master PRD remain authoritative.

### 4.1 · D00 / F01

All fields and counts below are fictional. Shown purposefully with large tap targets and short readable copy; see Section 5 for state/permission rules.

![D00](assets/WF_D00.png)  ![F01](assets/WF_F01.png)

**D00:** Role selection is demo-operator gated.

**F01:** Guest-facing feed inside private demo.



Interaction gate / acceptance note: Gate: role switching is reserved for demo operator; guest can never load restricted order data.

---

### 4.2 · E01 / E02

Shown purposefully with large tap targets and short readable copy; see Section 5 for state/permission rules.

![E01](assets/WF_E01.png)  ![E02](assets/WF_E02.png)

**E01:** Direct elderly requester starts an order.

**E02:** Form collects only publishable fields.



Interaction gate / acceptance note: Gate: publishing requires an authorized requester and permitted activity; order lists show approximate locations.

---

### 4.3 · C01 / C02

Shown purposefully with large tap targets and short readable copy; see Section 5 for state/permission rules.

![C01](assets/WF_C01.png)  ![C02](assets/WF_C02.png)

**C01:** Same restricted results in list view.

**C02:** Approximate pins, never a real address.



Interaction gate / acceptance note: Gate: list and map must use identical eligible order data and filters; no exact private address in map pins.

---

### 4.4 · C03 / C04

Shown purposefully with large tap targets and short readable copy; see Section 5 for state/permission rules.

![C03](assets/WF_C03.png)  ![C04](assets/WF_C04.png)

**C03:** Order details masked before selection.

**C04:** Counteroffer is a structured proposal.



Interaction gate / acceptance note: Gate: applicant sees public order projection; agreeing on one revised price/version requires both parties.

---

### 4.5 · E03 / A01

Shown purposefully with large tap targets and short readable copy; see Section 5 for state/permission rules.

![E03](assets/WF_E03.png)  ![A01](assets/WF_A01.png)

**E03:** Requester considers eligible applicants.

**A01:** Independent consent + mock payment gates.



Interaction gate / acceptance note: Gate: requester approval is not recipient consent. Mock pre-visit consent and payment are distinct events.

---

### 4.6 · A02 / F02

Shown purposefully with large tap targets and short readable copy; see Section 5 for state/permission rules.

![A02](assets/WF_A02.png)  ![F02](assets/WF_F02.png)

**A02:** Arrival consent precedes check-in.

**F02:** One family manager; recipient may have no account.



Interaction gate / acceptance note: Gate: no check-in without arrival consent. A relative can manage an accountless recipient but never override refusal.

---

### 4.7 · C05 / M01

Shown purposefully with large tap targets and short readable copy; see Section 5 for state/permission rules.

![C05](assets/WF_C05.png)  ![M01](assets/WF_M01.png)

**C05:** Profile-first booking goes to common workflow.

**M01:** Stranger DM requests are separate.



Interaction gate / acceptance note: Gate: direct booking enters the same terms workflow. A stranger cannot bypass message-request acceptance.

---

### 4.8 · F03 / MOD

Shown purposefully with large tap targets and short readable copy; see Section 5 for state/permission rules.

![F03](assets/WF_F03.png)  ![MOD](assets/WF_MOD.png)

**F03:** Standing photo authorization is checked.

**MOD:** Flagged content and safety queue.



Interaction gate / acceptance note: Gate: photo consent is separate and revocable. Moderation has human decisions and mock emergency guidance only.

---

### 4.9 · OPS / REV

Shown purposefully with large tap targets and short readable copy; see Section 5 for state/permission rules.

![OPS](assets/WF_OPS.png)  ![REV](assets/WF_REV.png)

**OPS:** Persistent fixtures and guarded reset.

**REV:** Selective review visibility and easy rebooking.



Interaction gate / acceptance note: Gate: role switch and one-click reset are strictly isolated; reviews reveal only allowed fields after completion.

---

## 5. Interaction contracts and critical transitions

| Trigger | Expected visible behavior | Guard / failure behavior |

| --- | --- | --- |

| Publish request | Form → screening → listed or held | Disallow prohibited care; rescreen edits; only eligible companion finds it |

| Apply / direct request | Create proposal; show pending state | No confirmed booking or address access yet |

| Price/time counteroffer | Expose latest structured terms with accept/reject | One-sided change clears prior agreement |

| Finalize booking | Record recipient pre-consent and mock payment; confirm | No pre-consent or payment → confirmation blocked |

| View meeting details | Disclose selected fictional address after authorization | Other applicants, basic users and canceled bookings blocked |

| Check in | Ask arrival consent → checked-in state | Recipient refuses → no check-in; cancellation/report path |

| Check out / dispute | Requester review and mock payout state | Disputed / unfinished → no automatic payout |

| New stranger message | Request-inbox item; accept/block | No ordinary conversation until acceptance |

| Photo permission revoked | Prevent new posts and allow takedown workflow | No assumption consent to visit implies photo consent |

| Demo reset | Confirm → versioned synthetic fixture restore | Authorized operator only; never outside demo |



## 6. Navigation and usability acceptance

- No dead-end screen: every sheet has clear Back, Close, or tab navigation; a declined action returns to a meaningful state.

- A fresh persona shows useful empty-state copy rather than a blank screen. Loading, failure and unavailable services receive user-friendly Chinese text, never raw errors.

- A double-tap on apply, accept, pay or check-out causes at most one logical change (PR-040 and AT-27).

- Buttons are comfortably tappable; readable typography and text growth do not hide input fields under the mobile keyboard.

- Appointment cancellation, refusal, blocking, reporting and consent withdrawal are accessible without contacting a fictional administrator by phone.

- Map and list filters return the same eligible order set, using approximate synthetic areas.

- All critical confirmations restate the full final terms: activity, time, duration, price, location type, recipient and companion, where authorized.

- No demo screen claims an actual family authorization, personal identity check, transfer, emergency service or social post to the open Internet.

## 7. Still open before final visual design

| Open item | Proposed design interpretation (not decision) | Master backlog |

| --- | --- | --- |

| Brand / name / palette | Calm teal + warm neutral used only for wireframe orientation | O-14 |

| Tab ordering and roles | Role-aware four-tab navigation without custom super-app shell | O-14 |

| Allowed service categories | Show Mahjong, chat, walk, errands; finalize detailed inclusion rules | O-03 |

| Time and fee thresholds | Only illustrative prices; no fixed fees or irreversible deadlines | O-05/06, PR-037 |

| Demo platform distribution | Guest-like feed may require a special internal test entry, not a public share | O-11/12/17 |

| Photo standing consent | Visible scope + withdrawal flow, not blanket permission | O-09 |

| Recurring plan UX | Show per-instance consent / cancellation; refine calendar later | O-13 |



### 8. Review checklist: from screen to test

| Review question | Must demonstrate | Reference |

| --- | --- | --- |

| Can each role reach only allowed screens? | Guest, basic, elderly requester, family manager, eligible student, moderator and operator each see distinct entry paths. | PR-011, 022, 043; AT-01, AT-15 |

| Do both matching methods connect? | Order application and direct profile booking reach the same final terms and appointment workflow. | PR-008, 019; AT-07 |

| Can a relative bypass the elder? | No: a separate prior consent mock event must exist, and arrival consent is required later. | PR-002, 013, 030; AT-02 |

| Can price/time change silently? | No: material term edits clear previous acceptances and trigger renewed relevant consent. | PR-019, 021; AT-14 |

| Are mock transactions and notifications clear? | Yes: payment, payout and alerts display simulated status and never invoke external systems. | PR-017, 031, 039; AT-22 |

| Can the live demo be repeated? | Yes: persistent interactions plus guarded reset and faithful recorded backup. | PR-043–045; AT-24–25 |



Approval requested before implementation: decide whether the screen set and role navigation are understandable. This document does not change PR-001–PR-049 and does not authorize application coding.
