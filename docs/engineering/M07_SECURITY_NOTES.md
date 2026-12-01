# M07 security notes (Batches 1–4)

**Scope:** 共享儿女, a fictional, isolated, local-only classroom prototype. All visits, consents, payments, notices, incidents and emergencies are simulated; nothing is sent anywhere. **This is not a security certification or a statement of production readiness.** M07 was accepted as a whole (ACC-M07, 2026-12-01) for the classroom prototype only; that acceptance does not change this.

**INDEPENDENT HUMAN REVIEW NOT PERFORMED — OPTIONAL FOR M07 CLASSROOM PROTOTYPE UNDER CR-009 — REQUIRED BEFORE REAL PUBLIC LAUNCH.**

Detailed evidence lives in the batch reports: `M07_BATCH1_REPORT.md` (schema, SQL guards, migration), `M07_BATCH2_REPORT.md` (lifecycle, settlement, revocation, HTTP), `M07_BATCH3_REPORT.md` (moderator), `M07_BATCH4_REPORT.md` (UI, notices endpoint).

## 1. Assets and actors

- **Assets:** the single financial disposition of a booking (one settlement: payout XOR release), the recipient's own arrival consent and STOP right, the D3 meeting detail, party identities, incident integrity, the demo clock's forward-only property, and notices.
- **Actors:** the self-recipient (王阿姨), a family manager (李女士) and the accountless recipient (李奶奶, via the OPS simulation), the companion, other personas, the OPS operator (as a persona or in the neutral context), and the moderator (`p-moderator`).

## 2. Controls by layer

| Threat | Control | Layer | Evidence |
|---|---|---|---|
| Double or contradictory settlement | One `visit_settlements` row per booking (PK); `vst_cascade` writes money and the terminal visit in the same statement; money guards require the matching settlement; release XOR payout | SQL (B1) + store (B2) | `m07-sql-guards`, `m07-cascade`, race suites (B2, B3) |
| Forged arrival consent | Own-account channel for account-holding recipients; OPS neutral context for accountless recipients only; latest decision governs check-in (I1) | store + SQL | `m07-lifecycle`, `m07-api`, browser OPS arrival test |
| Safety actions hidden or blocked | STOP and V10 never time-gated; state-based handling (D-3); the UI shows them whenever the server advertises them | store + client | `m07-time-gates`, browser STOP/emergency test |
| Real-world effects | No network, SMS, WeChat, payment or emergency integration; static and runtime no-network tests; the approved demo warnings | all | `m07-no-network`, `m07-moderator-privacy` no-network, browser external-request guard |
| Revoked or replacement manager acting | Generation-specific binding (REL under the original authorization); M07 actions refused; notices filtered by the same rule | store | `m07-revocation`, `m07-notifications`, browser revocation test |
| Moderator abuse | `canModerate` only (operator flag ignored), re-read in the transaction; identical 404 for non-moderators; binary outcomes; conflict of interest for booking parties (L-B3-1, classroom only) | store + routes | `m07-moderator*` |
| D3 leakage | M06 gate plus the M07 narrowing (D3 only while scheduled or visit active); never for the moderator or OPS; the client discards an open sheet when the state leaves D3 | store + client | `m07-privacy`, browser D3 removal test |
| Notice leakage | `GET /api/me/notifications`: session account only, no query, structured fields, per-booking current eligibility (companion, own account, or REL_ACTOR under the original binding) plus booking-read access; read-only | store + route | `m07-notifications` |
| Stale or duplicated UI actions | expectedVersion = the displayed visit version; stale refusals explained and re-read, never re-sent; one request at a time | client + store | browser stale test; `visit-client` unit tests |
| Clock abuse | Forward-only OPS advances (operator session, DEMO_MODE); security timers on real time; reset returns to real time | store + routes | `m07-clock`, browser auto-settle and reset tests |
| Cross-persona client state | Screens keyed by route and reset epoch; live polling drops data on 401/403/404; nothing in browser storage or URLs | client | browser notices/persona and reset tests |
| Caching | `Cache-Control: no-store` on every `/api` response (accepted middleware) | app | accepted tests |

## 3. Residual limitations (classroom only)

L-M7-1…12; B1-L3 and B1-L4 (direct-SQL residuals, remediation required before real operations); L-B2-1 (inherited write timestamps); L-B2-2 (Windows timing variability, OPEN); B1-L10/B1-L11 (unresolved); L-B3-1…4 (narrow conflict policy, platform-wide queue, incident transition contract, Windows exposure); A1; the narrow `requester_restricted` disclosure; append-only incident replay; the STOP/V10 pre-start replay asymmetry; the inherited audit-timestamp limitation; and the Batch 4 limitations L-B4-1…8 in `M07_BATCH4_REPORT.md` §9. The FIX-1 and FIX-2 corrections are presentation-only CSS (no authorization, settlement, incident, notification or backend change); every moderator action is still offered only from the server's `allowed_actions` and re-checked by the server.

## 4. Review record

All code and security reviews of M07 were performed by **AI agents launched by the implementing session** (CR-009 independence caveat), with executable HTTP, direct-SQL and browser probes where noted in each batch report. No independent human review was performed; it is mandatory before any real public launch, real users, real payments or genuine sensitive data.
