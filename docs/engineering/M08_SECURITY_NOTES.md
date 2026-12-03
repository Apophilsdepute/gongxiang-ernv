# M08 security notes — member messaging, booking conversations, reports (classroom prototype)

**Scope:** M08 Batch 1 (accepted, ACC-M08-B1) and Batch 2 (AUTH-M08-B2, AUTH-M08-B2-ADAPT-1; tested code `d06433e`; presented for ACC-M08-B2, not accepted). Isolated, fictional, local-only classroom prototype. **INDEPENDENT HUMAN REVIEW NOT PERFORMED — OPTIONAL FOR THE M08 CLASSROOM PROTOTYPE UNDER CR-010 — REQUIRED BEFORE REAL PUBLIC LAUNCH.** These notes are not production security certification.

## 1. Trust boundaries
- **Identity:** only the server session's acting persona (`actingAccount`). Bodies carry no sender, requester, role, thread-kind or account keys (strict bodies; unknown keys → 400). Every write carries `expected_viewer` and re-resolves the live identity after its asynchronous body read (`liveIdentity`; AUTH-M08-B1-FIX-1). The residual A → B → A interleaving is L-M8-15 (temporarily accepted; a session-generation proposal is due at Batch 3 T0).
- **Authority is live and transactional:** social membership and blocks; booking readers R(K) from the accepted `bookingViewFor`, `loadVisitCtx` and `REL_ACTOR` (read-only imports); restriction, phase, blocks and moderator authority are re-read inside each write transaction (`BEGIN IMMEDIATE`).
- **SQL guards are structural only** (fixture-v8, §E.1): they forbid impossible rows (wrong sender kinds, gaps, illegal edges, REPLACE, non-moderator closers), not policy decisions such as revocation or phases.

## 2. Separation of identities (§C.1, §C.7)
- Booking projections carry role labels (`companion`, `recipient`, `requester_self`, `family_manager`) and titles from the caller's own accepted booking projection; never a handle, account id or counterpart name. Social projections carry no booking data. The inbox is a union of two independently authorized queries.
- **Known linkage oracle (proposed L-M8-17, Batch 2 adversarial review Medium):** the approved multi-party block rule (OD-M8-14) makes a booking party's own `can_send` change when they block the other party's social handle, so scanning the directory with block/lift links a booking alias to a social handle and display name. Severity Medium; open; preferred disposition (AUTH-M08-B2-ADAPT-1): temporary classroom-only acceptance, subject to ACC-M08-B2. Structural identifier separation holds (no booking projection carries a handle, account id or counterpart name); this is an indirect behavioural inference. It is not harmless, not resolved and not suitable for genuine sensitive data. Remediation options need an owner decision (booking-scoped blocks; booking blocks only between accounts with a social thread; rate-limiting block/lift, which reduces probing frequency but does not eliminate the inference); none was applied, and safety-related blocking is not weakened. Remediation and an independent security and privacy review are mandatory before genuine public operation.

## 3. Moderation (§F)
- Authority: `canModerate` (stored grant and current capability), fresh on every request and inside the close transaction; the operator flag is never consulted.
- Conflict of interest is historical: members, booking parties (a revoked or re-authorized bound manager included), historical senders, historical readers and reporters. Conflicted reports are omitted from lists and refused on detail and close.
- Evidence is one message fragment with review metadata; reporter, closer, names, handles, account ids, booking ids and other messages are never returned. Close-only; no sanctions, notices or other effects.
- The involvement set reads `recipient_profiles.self_account_id` live; that column has no runtime writer today (Info; revisit if relinking is ever added).

## 4. Effects and logging
- M08 writes only the six M08 tables and id-only `audit_events` rows (`message_request_*`, `booking_thread_created`, `account_block*`, `message_report_filed`, `message_report_closed`). No message body is audited or logged. The demo clock is read, never written. `mock_notifications` is never written. No network, SMS, WeChat, e-mail or emergency path exists (static and runtime no-network tests).
- Blocks never change bookings, proposals, consents, arrival consents, visits, settlements, ledger, disputes, incidents, notices or the clock; STOP, emergency, incident, dispute and cancel flows behave identically with and without blocks (`m08-m07-compat`).

## 5. Residual risks (classroom only)
- L-M8-1…16 as dispositioned (decision log ACC-M08-B1); proposed L-M8-17 (linkage oracle) and L-M8-18 (per-request cost of the inbox, summary and moderator list grows linearly with booking threads and reports; no pagination for moderator reports).
- Rate limits are in-memory, per account, cleared on restart or reset (L-M8-2). Block/lift are not rate-limited.
- No multi-device isolation is claimed (L-B4-2, L-M8-5).
