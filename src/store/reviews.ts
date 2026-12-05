// M10 Batch 2 (AUTH-M10-B2; M10_PLAN.md §C.3, §Q.3, §Q.4): bilateral double-blind reviews.
//
// - Eligibility: a closed visit with an eligible close reason; the window is closure + 7 demo days plus the time a
//   dispute opened after closure stays open (submission and release both pause while a dispute is open).
// - Authors: the booking companion (companion → client); on the client side the recipient's own account, or the
//   manager who was the booking's manager authority (`booking_authority`) AND is still authorized now (§Q.3).
// - Double blind: a sealed review releases when both sides are sealed or the window has closed. A held review is
//   never "submitted" for release and its existence is never disclosed to the counterpart.
// - Audiences (§Q.3): client → companion is public (aggregate and items at ≥ 3 released only), visible to the
//   companion and the author; companion → client is visible to its author only — the client side learns only
//   `counterpart.submitted` after release. Moderators read through their own surface.
// - Release-on-read: the booking's GET releases what is due, so the record does not depend on a sweep.
import { randomBytes } from 'node:crypto';
import {
  type BookingReviewRow,
  type ReviewSide,
  REVIEW_REMOVE_REASONS,
  REVIEW_REPORT_REASONS,
  isReviewEligibleClose,
  publicProjectionVisible,
  releaseDue,
  reviewMonth,
  reviewWindowEndMs,
  screenReviewText,
  submissionOpen,
  submissionStatus,
  validateReviewInput,
} from '../domain/reviews.ts';
import { APPEAL_WINDOW_DAYS } from '../domain/enforcement.ts';
import { appealEligibility, ownAppealFor } from './appeals.ts';
import { insertNoticeInTx } from './account-notices.ts';
import { bookingViewFor } from './bookings.ts';
import { persistHighWaterInTx } from './clock.ts';
import type { Store } from './db.ts';
import { isModeratorAccount, m10Time, type Refusal } from './enforcement.ts';

const iso = (ms: number) => new Date(ms).toISOString();
const hex = () => randomBytes(8).toString('hex');
const DAY = 86_400_000;
const refuse = (error: string, field?: string): Refusal => (field === undefined ? { ok: false, error } : { ok: false, error, field });
const plain = <T>(r: unknown): T => ({ ...(r as object) }) as T;
const UUID4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

type BookingFacts = {
  id: string;
  recipient_id: string;
  companion_account_id: string;
  requester_account_id: string;
  self_account_id: string | null;
  closed_at: string | null;
  close_reason: string | null;
};

function bookingFacts(store: Store, bookingId: string): BookingFacts | undefined {
  const r = store.db
    .prepare(
      `SELECT b.id, b.recipient_id, b.companion_account_id, b.requester_account_id, rp.self_account_id, v.closed_at, v.close_reason
         FROM bookings b JOIN recipient_profiles rp ON rp.id = b.recipient_id LEFT JOIN visits v ON v.booking_id = b.id AND v.state = 'closed'
        WHERE b.id = ?`,
    )
    .get(bookingId);
  return r === undefined ? undefined : plain<BookingFacts>(r);
}

const eligible = (b: BookingFacts): boolean => b.closed_at !== null && isReviewEligibleClose(b.close_reason);

function disputeOf(store: Store, bookingId: string): { opened_at: string; resolved_at: string | null; status: string } | undefined {
  const r = store.db.prepare('SELECT opened_at, resolved_at, status FROM disputes WHERE booking_id = ?').get(bookingId);
  return r === undefined ? undefined : plain(r);
}

/** Window end at `nowMs` (§Q.3): a dispute opened after closure pauses the window for as long as it is open. */
function windowEnd(store: Store, b: BookingFacts, nowMs: number): { endMs: number; disputeOpen: boolean } {
  const d = disputeOf(store, b.id);
  const disputeOpen = d?.status === 'open';
  let paused = 0;
  if (d && b.closed_at !== null && d.opened_at >= b.closed_at) paused = (d.resolved_at !== null ? Date.parse(d.resolved_at) : nowMs) - Date.parse(d.opened_at);
  return { endMs: reviewWindowEndMs(b.closed_at!, paused), disputeOpen };
}

/** The author identity of `accountId` on booking `b`, or null (no side). Live manager authority is required. */
function authorOf(store: Store, b: BookingFacts, accountId: string): { side: ReviewSide; role: 'companion' | 'recipient_self' | 'manager' } | null {
  if (accountId === b.companion_account_id) return { side: 'companion_to_client', role: 'companion' };
  if (b.self_account_id !== null && accountId === b.self_account_id) return { side: 'client_to_companion', role: 'recipient_self' };
  const mgr = store.db
    .prepare(
      `SELECT 1 FROM booking_authority ba JOIN manager_authorizations m ON m.id = ba.manager_auth_id
        WHERE ba.booking_id = ? AND ba.relation = 'manager' AND m.manager_account_id = ? AND m.status = 'active'`,
    )
    .get(b.id, accountId);
  return mgr !== undefined ? { side: 'client_to_companion', role: 'manager' } : null;
}

const reviewsOf = (store: Store, bookingId: string): BookingReviewRow[] =>
  (store.db.prepare('SELECT * FROM booking_reviews WHERE booking_id = ? ORDER BY side').all(bookingId) as BookingReviewRow[]).map((r) => plain<BookingReviewRow>(r));

// ---- review_open (called from the accepted M07 close point, inside its transaction) ---------------------------

/**
 * After a visit closes (caller's transaction): a `review_open` notice to each account-holding booking party that
 * still reads the booking, once per (booking, account). Never throws for a party the structural guard would refuse:
 * the accepted close must not fail because of a notice.
 */
export function openReviewWindowInTx(store: Store, bookingId: string, accounts: readonly (string | null)[], t: number): void {
  if (!store.db.isTransaction) throw new Error('openReviewWindowInTx must run inside the caller\'s transaction');
  const b = bookingFacts(store, bookingId);
  if (!b || !eligible(b)) return;
  const parties = new Set([b.companion_account_id, b.requester_account_id, b.self_account_id]);
  for (const a of new Set(accounts)) {
    if (a === null || !parties.has(a) || store.getAccountState(a) === undefined) continue;
    insertNoticeInTx(store, { recipient: a, kind: 'review_open', refs: { bookingId }, dedupKey: `review_open:${bookingId}:${a}`, t: Math.max(t, Date.parse(b.closed_at!)) });
  }
}

// ---- release -------------------------------------------------------------------------------------------------

/** Releases the due sealed reviews of one booking at t (caller's transaction). Returns how many were released. */
function releaseBookingInTx(store: Store, bookingId: string, t: number): number {
  const b = bookingFacts(store, bookingId);
  if (!b || b.closed_at === null) return 0;
  const rows = reviewsOf(store, bookingId);
  const sides: Partial<Record<ReviewSide, BookingReviewRow['status']>> = {};
  for (const r of rows) sides[r.side] = r.status;
  const w = windowEnd(store, b, t);
  if (!releaseDue({ sides, disputeOpen: w.disputeOpen, windowEndMs: w.endMs, nowMs: t })) return 0;
  let n = 0;
  for (const r of rows) {
    if (r.status !== 'sealed') continue;
    const at = iso(Math.max(t, Date.parse(r.updated_at)));
    store.db.prepare("UPDATE booking_reviews SET status = 'released', released_at = ?, updated_at = ?, version = version + 1 WHERE id = ?").run(at, at, r.id);
    n++;
    // The author learns their review is published; the counterpart learns only that something was released.
    const parties = new Set([b.companion_account_id, b.requester_account_id, b.self_account_id]);
    const to = new Set<string>([r.author_account_id]);
    if (r.side === 'client_to_companion') to.add(b.companion_account_id);
    else for (const a of [b.self_account_id, b.requester_account_id]) if (a !== null) to.add(a);
    for (const a of to) {
      if (!parties.has(a) || store.getAccountState(a) === undefined) continue;
      insertNoticeInTx(store, { recipient: a, kind: 'review_released', refs: { bookingId, reviewId: r.id }, dedupKey: `review_released:${r.id}:${a}`, t: Date.parse(at) });
    }
  }
  return n;
}

/** Sweep and clock hook: every booking with a sealed review (caller's transaction). */
export function releaseDueReviewsInTx(store: Store, t: number): number {
  const ids = (store.db.prepare("SELECT DISTINCT booking_id AS id FROM booking_reviews WHERE status = 'sealed' ORDER BY booking_id").all() as { id: string }[]).map((x) => x.id);
  let n = 0;
  for (const id of ids) n += releaseBookingInTx(store, id, t);
  return n;
}

// ---- GET /api/bookings/:id/review --------------------------------------------------------------------------

/** G2 (AUTH-M10-B3): the removal decision on the author's own review, through the shared appeal predicate (Q1). */
export type OwnRemoval = { decision_id: string; reason_code: string | null; appeal_deadline: string; appealable: boolean; appeal: { id: string; status: string; outcome: string | null } | null };
export type OwnReview = {
  id: string;
  side: ReviewSide;
  stars: number;
  tags: string[];
  text: string | null;
  status: 'pending_review' | 'submitted' | 'published' | 'removed';
  created_at: string;
  removal?: OwnRemoval;
};
export type ReviewView = {
  eligibility: { state: 'open' | 'not_eligible' | 'not_a_reviewer' | 'dispute_open' | 'window_closed' | 'submitted' | 'account_restricted'; side: ReviewSide | null; window_ends_at: string | null };
  own: OwnReview | null;
  counterpart: { submitted: boolean; review?: { id: string; stars: number; tags: string[]; text: string | null; month: string } };
};

/** Author-facing status vocabulary: a held review is "pending_review" to its author only; void reads as removed. */
function ownStatus(s: BookingReviewRow['status']): OwnReview['status'] {
  return s === 'held' ? 'pending_review' : s === 'sealed' ? 'submitted' : s === 'released' ? 'published' : 'removed';
}

/** null = the viewer does not read the booking (404). Releases what is due first (release-on-read). */
export function reviewViewFor(store: Store, viewerId: string, bookingId: string, now: Date): ReviewView | null {
  const actor = store.getAccountState(viewerId);
  if (!actor || !bookingViewFor(store, actor, bookingId, now)) return null;
  const b = bookingFacts(store, bookingId)!;
  if (eligible(b) && store.db.prepare("SELECT 1 FROM booking_reviews WHERE booking_id = ? AND status = 'sealed'").get(bookingId)) {
    store.transaction(() => {
      const t = m10Time(store, now, [b.closed_at]);
      if (releaseBookingInTx(store, bookingId, t) > 0) persistHighWaterInTx(store, t);
    });
  }
  const me = authorOf(store, b, viewerId);
  const rows = reviewsOf(store, bookingId);
  const mine = me ? rows.find((r) => r.side === me.side) : undefined;
  const ownRow = mine?.author_account_id === viewerId ? mine : undefined;
  let state: ReviewView['eligibility']['state'];
  let windowEndsAt: string | null = null;
  if (!eligible(b)) state = 'not_eligible';
  else {
    const w = windowEnd(store, b, now.getTime());
    windowEndsAt = w.disputeOpen ? null : iso(w.endMs);
    if (!me) state = 'not_a_reviewer';
    else if (mine) state = 'submitted';
    else if (actor.status !== 'active') state = 'account_restricted';
    else state = submissionOpen({ disputeOpen: w.disputeOpen, windowEndMs: w.endMs, nowMs: now.getTime() });
  }
  const own: OwnReview | null = ownRow
    ? { id: ownRow.id, side: ownRow.side, stars: ownRow.stars, tags: JSON.parse(ownRow.tags) as string[], text: ownRow.text, status: ownStatus(ownRow.status), created_at: ownRow.created_at }
    : null;
  // G2: only the author, only for a review currently removed by a moderator decision (a void review has none).
  if (own && ownRow && ownRow.status === 'removed') {
    const d = store.db
      .prepare("SELECT id, reason_code, action FROM review_decisions WHERE review_id = ? ORDER BY created_at DESC, id DESC LIMIT 1")
      .get(ownRow.id) as { id: string; reason_code: string | null; action: string } | undefined;
    if (d && (d.action === 'reject_held' || d.action === 'remove')) {
      const e = appealEligibility(store, viewerId, 'review_decision', d.id, now.getTime());
      if (e.ok || e.error !== 'not_found') {
        own.removal = { decision_id: d.id, reason_code: d.reason_code, appeal_deadline: e.deadline!, appealable: e.ok, appeal: ownAppealFor(store, viewerId, 'review_decision', d.id) };
      }
    }
  }
  // Counterpart: "submitted" only once released (a held, sealed or removed counterpart review is never disclosed).
  const cpSide: ReviewSide | null = me ? (me.side === 'client_to_companion' ? 'companion_to_client' : 'client_to_companion') : null;
  const cp = cpSide ? rows.find((r) => r.side === cpSide) : undefined;
  const counterpart: ReviewView['counterpart'] = { submitted: cp?.status === 'released' };
  // Only the companion reads the released client → companion review (it is about them, and public anyway at ≥ 3).
  if (cp && cp.status === 'released' && cpSide === 'client_to_companion' && viewerId === b.companion_account_id) {
    // G1 (AUTH-M10-B3): the id, so the subject companion can use the accepted `POST /api/reviews/:id/report`.
    counterpart.review = { id: cp.id, stars: cp.stars, tags: JSON.parse(cp.tags) as string[], text: cp.text, month: reviewMonth(cp.released_at!) };
  }
  return { eligibility: { state, side: me?.side ?? null, window_ends_at: windowEndsAt }, own, counterpart };
}

// ---- POST /api/bookings/:id/review ---------------------------------------------------------------------------

export type SubmitResult = { ok: true; reviewId: string; status: OwnReview['status']; replay?: true } | Refusal;

export function parseReviewBody(b: Record<string, unknown>): { ok: true; v: { clientId: string; stars: unknown; tags: unknown; text: unknown } } | Refusal {
  const allowed = ['expected_viewer', 'client_id', 'stars', 'tags', 'text'];
  if (Object.keys(b).some((k) => !allowed.includes(k))) return refuse('invalid_body', 'body');
  if (typeof b.client_id !== 'string' || !UUID4.test(b.client_id)) return refuse('invalid_body', 'client_id');
  return { ok: true, v: { clientId: b.client_id, stars: b.stars, tags: b.tags, text: b.text } };
}

export function submitReview(store: Store, p: { authorId: string; bookingId: string; parse: () => ReturnType<typeof parseReviewBody>; now: Date }): SubmitResult {
  return store.transactionStrict((): SubmitResult => {
    const actor = store.getAccountState(p.authorId);
    if (!actor || !bookingViewFor(store, actor, p.bookingId, p.now)) return refuse('not_found');
    const b = bookingFacts(store, p.bookingId)!;
    const body = p.parse();
    if (!body.ok) return body;
    const me = authorOf(store, b, p.authorId);
    if (!me) return refuse('not_a_reviewer');
    const prior = store.db.prepare('SELECT * FROM booking_reviews WHERE author_account_id = ? AND client_id = ?').get(p.authorId, body.v.clientId);
    if (prior !== undefined) {
      const r = plain<BookingReviewRow>(prior);
      // Exact replay: same booking, side and content → the original outcome; anything else reuses the key.
      const v = validateReviewInput({ side: me.side, stars: body.v.stars, tags: body.v.tags, text: body.v.text });
      if (r.booking_id === p.bookingId && r.side === me.side && v.ok && v.stars === r.stars && JSON.stringify(v.tags) === r.tags && v.text === r.text) {
        return { ok: true, reviewId: r.id, status: ownStatus(r.status), replay: true };
      }
      return refuse('idempotency_key_reused');
    }
    if (actor.status !== 'active') return refuse('account_restricted');
    if (!eligible(b)) return refuse('review_not_eligible');
    const t = m10Time(store, p.now, [b.closed_at]);
    const w = windowEnd(store, b, t);
    const open = submissionOpen({ disputeOpen: w.disputeOpen, windowEndMs: w.endMs, nowMs: t });
    if (open !== 'open') return refuse(open);
    if (store.db.prepare('SELECT 1 FROM booking_reviews WHERE booking_id = ? AND side = ?').get(p.bookingId, me.side)) return refuse('review_exists');
    const v = validateReviewInput({ side: me.side, stars: body.v.stars, tags: body.v.tags, text: body.v.text });
    if (!v.ok) return refuse('invalid_body', v.field);
    const s = screenReviewText(v.text);
    const status = submissionStatus(s);
    if (status === null) return refuse('content_prohibited');
    const id = `rv-${hex()}`;
    const at = iso(t);
    store.db
      .prepare(
        `INSERT INTO booking_reviews (id, booking_id, side, author_account_id, author_role, stars, tags, text, outcome, rule_ids, rules_version, status, version, client_id, created_at, updated_at, released_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?, NULL)`,
      )
      .run(id, p.bookingId, me.side, p.authorId, me.role, v.stars, JSON.stringify(v.tags), v.text, s.outcome === 'pass' ? 'pass' : 'hold_review', JSON.stringify(s.rule_ids), s.rules_version, status, body.v.clientId, at, at);
    releaseBookingInTx(store, p.bookingId, t);
    store.appendAudit({ actor: p.authorId, operation: 'review_submitted', detail: JSON.stringify({ review_id: id, booking_id: p.bookingId, side: me.side, status }), at });
    persistHighWaterInTx(store, t);
    const now = plain<BookingReviewRow>(store.db.prepare('SELECT * FROM booking_reviews WHERE id = ?').get(id));
    return { ok: true, reviewId: id, status: ownStatus(now.status) };
  });
}

// ---- public projection (GET /api/companions/:profileId/reviews) ------------------------------------------------

export type PublicReviews =
  | { state: 'few_reviews' }
  | { state: 'shown'; aggregate: { count: number; average: number; tags: Record<string, number> }; items: { stars: number; tags: string[]; text: string | null; month: string }[]; next_cursor: string | null };

const PAGE = 10;

/** Released client → companion reviews about the profile's companion; nothing below the threshold (I-10, §Q.4). */
export function publicReviews(store: Store, companionAccountId: string, cursor: string | null): PublicReviews | 'invalid_cursor' {
  const rows = (
    store.db
      .prepare(
        `SELECT v.id, v.stars, v.tags, v.text, v.released_at FROM booking_reviews v JOIN bookings b ON b.id = v.booking_id
          WHERE b.companion_account_id = ? AND v.side = 'client_to_companion' AND v.status = 'released'
          ORDER BY v.released_at DESC, v.id DESC`,
      )
      .all(companionAccountId) as { id: string; stars: number; tags: string; text: string | null; released_at: string }[]
  ).map((r) => plain<{ id: string; stars: number; tags: string; text: string | null; released_at: string }>(r));
  if (!publicProjectionVisible(rows.length)) return { state: 'few_reviews' };
  let start = 0;
  if (cursor !== null) {
    if (!/^\d{1,4}$/.test(cursor)) return 'invalid_cursor';
    start = Number(cursor);
    if (start > rows.length || start % PAGE !== 0) return 'invalid_cursor';
  }
  const tags: Record<string, number> = {};
  for (const r of rows) for (const t of JSON.parse(r.tags) as string[]) tags[t] = (tags[t] ?? 0) + 1;
  const average = Math.round((rows.reduce((s, r) => s + r.stars, 0) / rows.length) * 10) / 10;
  const page = rows.slice(start, start + PAGE);
  return {
    state: 'shown',
    aggregate: { count: rows.length, average, tags },
    // Items carry no id, author, booking or exact time: coarse month only (I-10).
    items: page.map((r) => ({ stars: r.stars, tags: JSON.parse(r.tags) as string[], text: r.text, month: reviewMonth(r.released_at) })),
    next_cursor: start + PAGE < rows.length ? String(start + PAGE) : null,
  };
}

// ---- POST /api/reviews/:id/report ----------------------------------------------------------------------------

export type ReportResult = { ok: true; reportId: string; replay?: true } | Refusal;

export function parseReviewReportBody(b: Record<string, unknown>): { ok: true; v: { clientId: string; reason: string } } | Refusal {
  const allowed = ['expected_viewer', 'client_id', 'reason'];
  if (Object.keys(b).some((k) => !allowed.includes(k))) return refuse('invalid_body', 'body');
  if (typeof b.client_id !== 'string' || !UUID4.test(b.client_id)) return refuse('invalid_body', 'client_id');
  if (typeof b.reason !== 'string' || !(REVIEW_REPORT_REASONS as readonly string[]).includes(b.reason)) return refuse('invalid_body', 'reason');
  return { ok: true, v: { clientId: b.client_id, reason: b.reason } };
}

/** A booking party who reads the booking and is not the author may report a released review (404 otherwise). */
export function reportReview(store: Store, p: { reporterId: string; reviewId: string; parse: () => ReturnType<typeof parseReviewReportBody>; now: Date }): ReportResult {
  return store.transactionStrict((): ReportResult => {
    const actor = store.getAccountState(p.reporterId);
    const r = store.db.prepare('SELECT * FROM booking_reviews WHERE id = ?').get(p.reviewId);
    if (!actor || r === undefined) return refuse('not_found');
    const rv = plain<BookingReviewRow>(r);
    if (!bookingViewFor(store, actor, rv.booking_id, p.now)) return refuse('not_found');
    const b = bookingFacts(store, rv.booking_id)!;
    // Only parties who may see the review: the companion (subject) for client reviews; nobody else reads a companion review.
    const reads = rv.side === 'client_to_companion' ? p.reporterId === b.companion_account_id : false;
    if (!reads || rv.status !== 'released') return refuse('not_found');
    const body = p.parse();
    if (!body.ok) return body;
    const prior = store.db.prepare('SELECT * FROM review_reports WHERE reporter_account_id = ? AND client_id = ?').get(p.reporterId, body.v.clientId) as
      | { id: string; review_id: string; reason: string }
      | undefined;
    if (prior) return prior.review_id === p.reviewId && prior.reason === body.v.reason ? { ok: true, reportId: prior.id, replay: true } : refuse('idempotency_key_reused');
    if (store.db.prepare("SELECT 1 FROM review_reports WHERE reporter_account_id = ? AND review_id = ? AND status = 'open'").get(p.reporterId, p.reviewId)) return refuse('report_exists');
    const t = m10Time(store, p.now, [rv.released_at, rv.updated_at]);
    const id = `rr-${hex()}`;
    store.db
      .prepare("INSERT INTO review_reports (id, review_id, reporter_account_id, reason, status, client_id, created_at) VALUES (?, ?, ?, ?, 'open', ?, ?)")
      .run(id, p.reviewId, p.reporterId, body.v.reason, body.v.clientId, iso(t));
    store.appendAudit({ actor: p.reporterId, operation: 'review_report_filed', detail: JSON.stringify({ report_id: id, review_id: p.reviewId }), at: iso(t) });
    persistHighWaterInTx(store, t);
    return { ok: true, reportId: id };
  });
}

// ---- moderator surface (GET /api/mod/reviews; POST /api/mod/reviews/:id/decide) ----------------------------

/** Historical involvement: the author, every booking party (stored and bound manager), and every reporter. */
function reviewInvolved(store: Store, rv: BookingReviewRow): Set<string> {
  const out = new Set<string>([rv.author_account_id]);
  const b = bookingFacts(store, rv.booking_id);
  if (b) for (const a of [b.companion_account_id, b.requester_account_id, b.self_account_id]) if (a) out.add(a);
  (
    store.db
      .prepare("SELECT m.manager_account_id AS a FROM booking_authority ba JOIN manager_authorizations m ON m.id = ba.manager_auth_id WHERE ba.booking_id = ?")
      .all(rv.booking_id) as { a: string }[]
  ).forEach((x) => out.add(x.a));
  (store.db.prepare('SELECT reporter_account_id AS a FROM review_reports WHERE review_id = ?').all(rv.id) as { a: string }[]).forEach((x) => out.add(x.a));
  return out;
}

/** M10 follow-up (item 1): the historical involvement in a review cited as suspension evidence. */
export function reviewEvidenceInvolved(store: Store, reviewId: string): Set<string> | null {
  const r = store.db.prepare('SELECT * FROM booking_reviews WHERE id = ?').get(reviewId);
  return r === undefined ? null : reviewInvolved(store, plain<BookingReviewRow>(r));
}

export function reviewDecisionInvolved(store: Store, decisionId: string): Set<string> | undefined {
  const d = store.db.prepare('SELECT review_id, moderator_account_id FROM review_decisions WHERE id = ?').get(decisionId) as { review_id: string; moderator_account_id: string } | undefined;
  if (!d) return undefined;
  const rv = plain<BookingReviewRow>(store.db.prepare('SELECT * FROM booking_reviews WHERE id = ?').get(d.review_id));
  const s = reviewInvolved(store, rv);
  s.add(d.moderator_account_id);
  // Review L1: every moderator who decided anything about this review (approval, keep, earlier removal).
  (store.db.prepare('SELECT moderator_account_id AS m FROM review_decisions WHERE review_id = ?').all(rv.id) as { m: string }[]).forEach((x) => s.add(x.m));
  return s;
}

export type ModReviewItem = {
  id: string;
  side: ReviewSide;
  status: BookingReviewRow['status'];
  version: number;
  stars: number;
  tags: string[];
  text: string | null;
  rule_ids: string[];
  created_at: string;
  reports: { id: string; reason: string; created_at: string }[];
};

function modItem(store: Store, rv: BookingReviewRow): ModReviewItem {
  return {
    id: rv.id,
    side: rv.side,
    status: rv.status,
    version: rv.version,
    stars: rv.stars,
    tags: JSON.parse(rv.tags) as string[],
    text: rv.text,
    rule_ids: JSON.parse(rv.rule_ids) as string[],
    created_at: rv.created_at,
    // Reasons and times only: never the reporter.
    reports: (store.db.prepare("SELECT id, reason, created_at FROM review_reports WHERE review_id = ? AND status = 'open' ORDER BY created_at, id").all(rv.id) as ModReviewItem['reports']).map((x) => ({ ...x })),
  };
}

/** Held reviews and released reviews with an open report, minus conflicted items. null = not a moderator. */
export function modReviewQueue(store: Store, mod: string): ModReviewItem[] | null {
  if (!isModeratorAccount(store, mod)) return null;
  const rows = (
    store.db
      .prepare(
        `SELECT * FROM booking_reviews v WHERE v.status = 'held'
            OR (v.status = 'released' AND EXISTS (SELECT 1 FROM review_reports r WHERE r.review_id = v.id AND r.status = 'open'))
          ORDER BY v.created_at, v.id`,
      )
      .all() as BookingReviewRow[]
  ).map((r) => plain<BookingReviewRow>(r));
  return rows.filter((rv) => !reviewInvolved(store, rv).has(mod)).map((rv) => modItem(store, rv));
}

export type ReviewDecideResult = { ok: true; reviewId: string; status: BookingReviewRow['status'] } | Refusal;

export function parseReviewDecideBody(b: Record<string, unknown>): { ok: true; v: { expectedVersion: number; action: 'approve_held' | 'reject_held' | 'keep' | 'remove'; reason: string | null } } | Refusal {
  const allowed = ['expected_viewer', 'expected_version', 'action', 'reason_code'];
  if (Object.keys(b).some((k) => !allowed.includes(k))) return refuse('invalid_body', 'body');
  if (!Number.isSafeInteger(b.expected_version) || (b.expected_version as number) < 1) return refuse('invalid_body', 'expected_version');
  const a = b.action;
  if (a !== 'approve_held' && a !== 'reject_held' && a !== 'keep' && a !== 'remove') return refuse('invalid_body', 'action');
  const needs = a === 'reject_held' || a === 'remove';
  if (needs) {
    if (typeof b.reason_code !== 'string' || !(REVIEW_REMOVE_REASONS as readonly string[]).includes(b.reason_code)) return refuse('invalid_body', 'reason_code');
  } else if ('reason_code' in b) return refuse('invalid_body', 'reason_code');
  return { ok: true, v: { expectedVersion: b.expected_version as number, action: a, reason: needs ? (b.reason_code as string) : null } };
}

/** Order: not moderator → 404; unknown → 404; conflict → 403; body → 400; state → 409 invalid_transition; version → 409. */
export function decideReview(store: Store, p: { mod: string; reviewId: string; parse: () => ReturnType<typeof parseReviewDecideBody>; now: Date }): ReviewDecideResult {
  return store.transactionStrict((): ReviewDecideResult => {
    if (!isModeratorAccount(store, p.mod)) return refuse('not_moderator');
    const r = store.db.prepare('SELECT * FROM booking_reviews WHERE id = ?').get(p.reviewId);
    if (r === undefined) return refuse('not_found');
    const rv = plain<BookingReviewRow>(r);
    if (reviewInvolved(store, rv).has(p.mod)) return refuse('conflict_of_interest');
    const body = p.parse();
    if (!body.ok) return body;
    const a = body.v.action;
    const from = rv.status;
    const legal = ((a === 'approve_held' || a === 'reject_held') && from === 'held') || ((a === 'keep' || a === 'remove') && from === 'released');
    if (!legal) return refuse('invalid_transition');
    if (body.v.expectedVersion !== rv.version) return refuse('stale_version');
    const t = m10Time(store, p.now, [rv.updated_at]);
    const at = iso(t);
    const deadline = a === 'reject_held' || a === 'remove' ? iso(t + APPEAL_WINDOW_DAYS * DAY) : null;
    const decisionId = `rd-${hex()}`;
    store.db
      .prepare('INSERT INTO review_decisions (id, review_id, target_version, moderator_account_id, action, reason_code, appeal_deadline, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
      .run(decisionId, rv.id, rv.version, p.mod, a, body.v.reason, deadline, at);
    let status: BookingReviewRow['status'] = from;
    if (a === 'approve_held') status = 'sealed';
    if (a === 'reject_held' || a === 'remove') status = 'removed';
    if (status !== from) store.db.prepare('UPDATE booking_reviews SET status = ?, version = version + 1, updated_at = ? WHERE id = ?').run(status, at, rv.id);
    if (a === 'keep' || a === 'remove') {
      store.db
        .prepare("UPDATE review_reports SET status = 'closed', outcome = ?, closed_by = ?, closed_at = ? WHERE review_id = ? AND status = 'open'")
        .run(a === 'remove' ? 'removed' : 'kept', p.mod, at, rv.id);
    }
    if (status === 'removed') insertNoticeInTx(store, { recipient: rv.author_account_id, kind: 'review_removed', refs: { bookingId: rv.booking_id, reviewId: rv.id }, dedupKey: `review_removed:${decisionId}`, t });
    if (a === 'approve_held') releaseBookingInTx(store, rv.booking_id, t);
    store.appendAudit({ actor: p.mod, operation: 'review_decided', detail: JSON.stringify({ review_id: rv.id, decision_id: decisionId, action: a }), at });
    persistHighWaterInTx(store, t);
    const nowRow = plain<BookingReviewRow>(store.db.prepare('SELECT status FROM booking_reviews WHERE id = ?').get(rv.id));
    return { ok: true, reviewId: rv.id, status: nowRow.status };
  });
}

// ---- appeal restoration (called by appeals.ts inside its transaction) ------------------------------------------

export type ReviewRestoreBlock = 'superseded' | 'version_changed' | 'not_eligible' | 'screening' | 'author_suspended';

/**
 * Restores a review whose `reject_held`/`remove` decision was reversed on appeal, after revalidation (§Q.6): the
 * decision is still the latest, the version is unchanged since it, the booking is still review-eligible, current
 * screening (including the privacy screen) passes, and the author is not suspended. Returns null on success.
 */
export function restoreReviewAfterAppealInTx(store: Store, p: { moderator: string; decisionId: string; t: number }): ReviewRestoreBlock | null {
  const d = store.db.prepare('SELECT * FROM review_decisions WHERE id = ?').get(p.decisionId) as { review_id: string; target_version: number; created_at: string } | undefined;
  if (!d) return 'superseded';
  const rv = plain<BookingReviewRow>(store.db.prepare('SELECT * FROM booking_reviews WHERE id = ?').get(d.review_id));
  if (store.db.prepare('SELECT 1 FROM review_decisions WHERE review_id = ? AND created_at > ?').get(rv.id, d.created_at)) return 'superseded';
  if (rv.status !== 'removed' || rv.version !== d.target_version + 1) return 'version_changed';
  const b = bookingFacts(store, rv.booking_id);
  if (!b || !eligible(b)) return 'not_eligible';
  if (screenReviewText(rv.text).outcome !== 'pass') return 'screening';
  const suspended = store.db
    .prepare(
      "SELECT 1 FROM enforcement_actions a WHERE a.subject_account_id = ? AND a.kind = 'suspension' AND (a.ends_at IS NULL OR a.ends_at > ?) AND NOT EXISTS (SELECT 1 FROM enforcement_lifts l WHERE l.action_id = a.id)",
    )
    .get(rv.author_account_id, iso(p.t));
  if (suspended) return 'author_suspended';
  // Double-blind (§Q.3; review M1): a review that was never released may be published only when release is due
  // now: no open dispute, and the window has ended or the counterpart holds a sealed review (both release
  // together). Otherwise the restoration is blocked (`not_eligible`; L-M10-B2-4), never a one-sided release.
  let counterpart: BookingReviewRow | undefined;
  if (rv.released_at === null) {
    const w = windowEnd(store, b, p.t);
    counterpart = reviewsOf(store, rv.booking_id).find((x) => x.side !== rv.side && x.status === 'sealed');
    if (w.disputeOpen || (p.t < w.endMs && !counterpart)) return 'not_eligible';
  }
  const at = iso(p.t);
  store.db
    .prepare("INSERT INTO review_decisions (id, review_id, target_version, moderator_account_id, action, reason_code, appeal_deadline, created_at) VALUES (?, ?, ?, ?, 'restore', NULL, NULL, ?)")
    .run(`rd-${hex()}`, rv.id, rv.version, p.moderator, at);
  store.db.prepare("UPDATE booking_reviews SET status = 'released', released_at = ?, version = version + 1, updated_at = ? WHERE id = ?").run(rv.released_at ?? at, at, rv.id);
  if (counterpart) {
    const cat = iso(Math.max(p.t, Date.parse(counterpart.updated_at)));
    store.db.prepare("UPDATE booking_reviews SET status = 'released', released_at = ?, updated_at = ?, version = version + 1 WHERE id = ?").run(cat, cat, counterpart.id);
    insertNoticeInTx(store, { recipient: counterpart.author_account_id, kind: 'review_released', refs: { bookingId: rv.booking_id, reviewId: counterpart.id }, dedupKey: `review_released:${counterpart.id}:${counterpart.author_account_id}`, t: p.t });
  }
  insertNoticeInTx(store, { recipient: rv.author_account_id, kind: 'review_restored', refs: { bookingId: rv.booking_id, reviewId: rv.id }, dedupKey: `review_restored:${rv.id}:${at}`, t: p.t });
  return null;
}
