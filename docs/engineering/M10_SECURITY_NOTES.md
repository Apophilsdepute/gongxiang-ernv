# M10 security notes — favorites, recurrence, reviews, enforcement and appeals (classroom prototype)

**Scope:** M10 Batches 1–3 on `claude/clever-wozniak-xqrc94` (Batches 1–3 accepted: ACC-M10-B1, ACC-M10-B2, ACC-M10-B3; owner W1–W10 PASS (WIN-M10-EVID); M10 accepted (ACC-M10, classroom scope); merged into `main` (MERGE-M10, `8f0a8e8`)). Isolated, fictional, local-only classroom prototype. **INDEPENDENT HUMAN REVIEW NOT PERFORMED — OPTIONAL FOR THE M10 CLASSROOM PROTOTYPE UNDER CR-012 — REQUIRED BEFORE REAL PUBLIC OPERATION.** These notes are not production security certification.

## 1. Trust boundaries
- **Identity:**
  - Only the server session's acting account.
  - Every M10 write carries `expected_viewer` and `X-Expected-Generation`, and re-resolves the live identity after its body read. This is the M08 FIX-1 and generation design, reused as is.
  - The accepted OPS `/api/ops/account-status` keeps its inherited contract without generation binding (L-M10-B1-1). No new OPS operation was added (Q3).
- **Authority is live and transactional:**
  - Favorites in manager scope, plans, rebooking, reviews, appeals and moderator decisions are rechecked inside their transactions.
  - Discovery is never authorization. The Q1 appeal predicate is evaluated again in `fileAppeal`, and evidence candidates are revalidated at decide.
- **Client:**
  - The client never decides authority.
  - Every M10 read that precedes a write carries `viewer`. A write is refused locally until such a read established the identity (the 账户状态 screen reads `/api/appeals/eligible` for this).
  - Stale responses after an identity change are discarded.
  - No `fetch(` outside `api.ts`; no HTML injection; links are built only from validated ids (`hrefFor`).

## 2. Privacy of projections
- **Public reputation:** shown only from three released client→companion reviews. Items carry stars, tags, screened text and the month only: no id, author, booking or exact time.
- **Review content:**
  - Companion→client reviews are visible to their author and moderators only. The client learns that one was submitted, nothing more.
  - Review text is screened, including a privacy screen; matches are held for a human, never released automatically.
- **Companion side:**
  - Restriction views show category terms only: no reporter, signal count or moderator.
  - A companion's restriction is private to the companion and the moderators. Requesters are not told about it: while it lasts, the companion is absent from 发现, the profile shows the generic unavailable page and Book again is not offered (verified for the W2 runbook correction; restriction communication is a visual-integration item under D-M10-B3-2).
  - The recurring-offer notice and `GET /api/recurring-plans/offers` expose a proposal id and an opaque plan reference only: no schedule, recipient, owner or pattern.
  - The review id (G1) goes only to the subject companion, after release.
- **Moderators:**
  - Items show the subject's display name and status, and signals by kind.
  - Evidence candidates carry kind, opaque id, category and time only, filtered by the historical conflict rule.
  - Appeals are decided only by a moderator not involved in the decision.

## 3. Effects
- No external communication of any kind. Notices are in-app only (`account_notices`).
- Payments are simulated. A recurring plan never books, consents or pays by itself: each instance is a fresh M05 request with its own agreement, consent and payment.
- Restrictions:
  - are composed from an append-only ledger;
  - an emergency restriction is temporary and bounded;
  - an OPS clear never lifts another restriction (`still_restricted`);
  - nothing is permanent.

## 4. Residual risks (classroom only)
- L-M10-B1-1, L-M10-3, L-M10-B2-1…6, L-M10-B3-1…5 (Batch reports).
- Inherited:
  - L-M9-5, L-M8-17 and L-B2-2 OPEN;
  - the Windows payment HTTP 500 (FC-B2-1);
  - in-memory rate limits;
  - no multi-device isolation claimed (L-B4-2).
- AI review does not substitute for the independent human review required before real public operation.
