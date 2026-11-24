# M06 security notes (Batches 1–3)

**Scope:** 共享儿女, a fictional, isolated, local-only classroom prototype. All consents, payments, addresses and identities are simulated. **This is not a security certification or a statement of production readiness.**

**INDEPENDENT HUMAN REVIEW NOT PERFORMED — OPTIONAL FOR CLASSROOM PROTOTYPE UNDER CR-008 — REQUIRED BEFORE REAL PUBLIC LAUNCH.**

## 1. Assets and actors

**Assets:**
- the integrity of a booking (state machine U1–U5);
- the recipient's own visit consent;
- the mock ledger: exactly one charge, and a release on cancellation;
- the D3 meeting detail;
- party identities (who requests, for whom).

**Actors:**
- a self-recipient (王阿姨);
- a family manager (李女士, for 李奶奶, who has no account);
- the selected companion and other companions;
- other personas;
- the OPS operator, acting either as a persona or in the neutral context.

## 2. Controls by layer

| Threat | Control | Layer | Evidence |
|---|---|---|---|
| Forged consent (a manager or companion consents) | The own-account channel accepts only the recipient's own account. The OPS channel accepts only accountless recipients, and only in the neutral context with no acting persona, which is re-checked inside the transaction. The consent row's actor and channel are guarded by SQL. | store + SQL (B7) | `bookings-sql-guards`; `bookings-store`; `bookings-api` §9.2 matrix; F-A2 |
| Stale terms | `effectivelyLive`. U1, U2 and U4 check the agreed revision, the start time and the consent sequence in SQL. | store + SQL | `bookings-stale`; `bookings-sql-guards` |
| Repeatedly asking the recipient | Option D: a declined revision is never re-requested; one start or duration reschedule only; a price-only change is refused; the second refusal ends the request. | store + SQL (B20) | `bookings-reschedule`; UI note (FC-B3-2) |
| Double charge | Authority is checked before the key lookup (C1). A replay must be by the same payer, with the same key, while still authorized. Unique ledger indexes. One `transactionStrict`. | store + SQL | `bookings-concurrency`; `bookings-http-concurrency` (×10); unit tests for `payDecision` |
| Client retries minting new keys | One UUIDv4 per unresolved attempt, kept while the user moves around the app. "Check" is a GET; "Retry" sends the same key. There is no secure-context fallback; payment fails closed. | client (FC-B3-3) | `m06-client` unit tests; `m06.spec` uncertain, re-open and fail-closed tests |
| Identity leak to the companion | Allowlisted projections: public venue label only, a neutral end reason, no F02 summary, D3 only through its own gate. | server projections | `bookings-privacy` leak scans; `m06.spec` DOM scans |
| D3 lingering on screen | Fetched on demand and held only under an access token. Discarded on close, navigation, reset, persona change, loss of access or loss of availability. A late response is dropped. Never stored. | client (B3-R5) | `m06-client`; `m06.spec` D3 lifetime |
| Non-party enumeration | An identical 404 for non-parties and for unknown and malformed ids. The body is parsed only after authorization (R4). | routes + store | `bookings-api` R4 |
| Writes from GET | All GETs are read-only (no lazy void). | store | `bookings-api` "every GET is read-only" |
| Revocation (OD-M6-9 Option B) | Phase-aware, inside the M02 transaction. Before the start: cancel and release. In the window or after it: kept, with D3 suspended. | store | `bookings-revocation`; `bookings-atomicity` |
| XSS, open redirect, path injection | Text-only rendering (no `innerHTML`). `href` and hash values only through `hrefFor` with an id allowlist. Route params are filtered by `ID_RE`. | client | AI security review, Batch 3 |
| Caching | `Cache-Control: no-store` on every `/api` response. | app middleware | `bookings-api` F-A4 |

## 3. Review record

| Review | Batch | Result |
|---|---|---|
| AI `/code-review` | 1 | 3 minor findings: 2 fixed, 1 recorded |
| AI `/security-review` | 1 | No high-confidence findings |
| AI `/code-review` | 2 | 5 minor findings: 4 fixed, 1 deferred (governance documents; resolved by CR-008 commit `492bda2`) |
| AI `/security-review` | 2 | No high-confidence findings |
| Fresh-session adversarial review | 2 | 5 Low findings; companion `end_reason` fixed in `640d966` |
| AI `/code-review` | 3 | 5 minor findings, all fixed (`8dc5611`) |
| AI `/security-review` | 3 | No high-confidence findings |
| Adversarial review | 3 | See `M06_BATCH3_REPORT.md` §7 |

**Independent human review:** not performed (CR-008).

## 4. Open items for the owner

- **Re-authorizing a revoked manager** (probe-confirmed, Batch 3 adversarial review). If OPS gives the **same** manager a new authorization after a revocation:
  - during the visit window, the companion's D3 and the manager's read access return, because authority is derived and reversible, like a restriction;
  - before the start, the booking is already cancelled and only its history becomes readable again.

  The plan does not say whether re-authorization should restore these. This needs an **owner decision**. Any change would be a server change, outside the Batch 3 scope.
- **A full page reload** loses an unresolved payment attempt, because it is kept in memory only. The server still prevents a second charge (C1).

### 4a. Owner status (2026-11-24)

- **A1** (re-authorization restoring access): **accepted as a known Medium limitation for classroom use only.** No server correction is authorized in Batch 3, and it is not approved as public-product behaviour. Before any real-user deployment: an explicit review of authorization-generation binding, revoked booking access and renewed recipient consent, together with the mandatory independent human review (CR-008).
- **D-M6B3-2** (the fresh-session adversarial agents could not run probes): accepted **for classroom acceptance only**, with the implementer-run probes, AI reviews and regression evidence as the substitute. It is not a claim that the original requirement was met. B3-L4 remains.
- **D-M6B3-1** (bounded `m04-client` fixture-v6 assertion update): approved.
- **ACC-M06-B3 is not yet granted.**

## 5. Before any real public launch (mandatory, CR-008)

- An independent human security and privacy review of the actual release candidate.
- Real identity verification, consent, payment and data-storage integrations, all replacing these simulations.
- Critical and High findings resolved; Medium findings documented and approved by the owner.
