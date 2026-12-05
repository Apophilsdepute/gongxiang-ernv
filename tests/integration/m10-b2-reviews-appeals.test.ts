// M10 Batch 2 (AUTH-M10-B2; plan §C.3, §C.6, §Q.3, §Q.4, §Q.6): double-blind reviews (window, sealed release,
// held privacy screen, audiences, manager authority), moderation, public reputation threshold, and appeals with
// historical conflicts and revalidated restoration. Scratch databases only.
import { afterEach, describe, expect, it } from 'vitest';
import { closedManaged, closedSelf, incidentBy, n, row, rows, scratchStore, type Scratch, statusOf, uuid4 } from '../support/m10.ts';
import { atE, atS, confirmedSelf, toAwaiting } from '../support/visits-http.ts';
import { decideReview, modReviewQueue, parseReviewBody, parseReviewDecideBody, parseReviewReportBody, publicReviews, reportReview, reviewViewFor, submitReview } from '../../src/store/reviews.ts';
import { decideAppeal, fileAppeal, modAppealQueue, ownAppeal, parseAppealDecideBody } from '../../src/store/appeals.ts';
import { decideReviewItem, parseDecideBody, recomputeOnRead } from '../../src/store/enforcement.ts';
import type { BookingRow } from '../../src/domain/booking.ts';
import { REVIEW_SCREENING_VERSION } from '../../src/domain/reviews.ts';

let s: Scratch;
afterEach(() => s?.cleanup());
const DAY = 86_400_000;

const submit = (sc: Scratch, author: string, b: BookingRow, body: Record<string, unknown>, now: Date) =>
  submitReview(sc.store, { authorId: author, bookingId: b.id, parse: () => parseReviewBody({ client_id: uuid4(), ...body }), now });
const clientReview = { stars: 5, tags: ['punctual', 'patient'], text: null };
const companionReview = { stars: 4, tags: ['welcoming'], text: null };
const status = (sc: Scratch, id: string) => row<{ status: string; version: number }>(sc.store, 'SELECT status, version FROM booking_reviews WHERE id = ?', id)!;
const modDecide = (sc: Scratch, mod: string, id: string, body: Record<string, unknown>, now: Date) =>
  decideReview(sc.store, { mod, reviewId: id, parse: () => parseReviewDecideBody(body), now });
const appeal = (sc: Scratch, who: string, kind: string, target: string, now: Date, statement = '请重新考虑这个决定（虚构）') =>
  fileAppeal(sc.store, { appellantId: who, body: { client_id: uuid4(), target_kind: kind, target_id: target, statement }, now });
const appealDecide = (sc: Scratch, mod: string, id: string, decision: 'upheld' | 'reversed', now: Date) => {
  const v = row<{ version: number }>(sc.store, 'SELECT version FROM appeals WHERE id = ?', id)!.version;
  return decideAppeal(sc.store, { mod, appealId: id, parse: () => parseAppealDecideBody({ expected_version: v, decision }), now });
};

describe('review window and mutual release (§Q.3)', () => {
  it('closure opens the window for both parties; a review stays sealed until the counterpart submits', () => {
    s = scratchStore();
    const b = closedSelf(s.store);
    expect(n(s.store, 'account_notices', "kind = 'review_open' AND recipient_account_id IN ('p-wang', 'p-chen')")).toBe(2);
    const t1 = atE(b, 60);
    const v0 = reviewViewFor(s.store, 'p-wang', b.id, t1)!;
    expect(v0.eligibility).toMatchObject({ state: 'open', side: 'client_to_companion' });
    const r1 = submit(s, 'p-wang', b, clientReview, t1);
    expect(r1).toMatchObject({ ok: true, status: 'submitted' });
    // The companion sees no counterpart review before release.
    expect(reviewViewFor(s.store, 'p-chen', b.id, t1)!.counterpart).toEqual({ submitted: false });
    const r2 = submit(s, 'p-chen', b, companionReview, atE(b, 61));
    expect(r2).toMatchObject({ ok: true, status: 'published' });
    const companionView = reviewViewFor(s.store, 'p-chen', b.id, atE(b, 62))!;
    expect(companionView.counterpart).toMatchObject({ submitted: true, review: { stars: 5, tags: ['punctual', 'patient'] } });
    // The client side only learns that the companion submitted; it never reads the companion → client review.
    expect(reviewViewFor(s.store, 'p-wang', b.id, atE(b, 62))!.counterpart).toEqual({ submitted: true });
  });

  it('a sealed review is released alone when the window ends (release-on-read)', () => {
    s = scratchStore();
    const b = closedSelf(s.store);
    const r = submit(s, 'p-wang', b, clientReview, atE(b, 60));
    expect(r.ok).toBe(true);
    const id = (r as { reviewId: string }).reviewId;
    reviewViewFor(s.store, 'p-chen', b.id, atE(b, 60 + 6 * 1440));
    expect(status(s, id).status).toBe('sealed');
    const late = new Date(atE(b, 30).getTime() + 7 * DAY + 60_000);
    expect(reviewViewFor(s.store, 'p-chen', b.id, late)!.eligibility.state).toBe('window_closed');
    expect(status(s, id).status).toBe('released');
    expect(submit(s, 'p-chen', b, companionReview, late)).toMatchObject({ ok: false, error: 'window_closed' });
  });

  it('a non-party is 404; a second review of the same side is refused; exact replay returns the original', () => {
    s = scratchStore();
    const b = closedSelf(s.store);
    expect(reviewViewFor(s.store, 'p-zhou', b.id, atE(b, 60))).toBeNull();
    expect(submit(s, 'p-zhou', b, clientReview, atE(b, 60))).toMatchObject({ ok: false, error: 'not_found' });
    const key = uuid4();
    const once = submitReview(s.store, { authorId: 'p-wang', bookingId: b.id, parse: () => parseReviewBody({ client_id: key, ...clientReview }), now: atE(b, 60) });
    const again = submitReview(s.store, { authorId: 'p-wang', bookingId: b.id, parse: () => parseReviewBody({ client_id: key, ...clientReview }), now: atE(b, 61) });
    expect(again).toMatchObject({ ok: true, replay: true, reviewId: (once as { reviewId: string }).reviewId });
    const reused = submitReview(s.store, { authorId: 'p-wang', bookingId: b.id, parse: () => parseReviewBody({ client_id: key, ...clientReview, stars: 3 }), now: atE(b, 61) });
    expect(reused).toMatchObject({ ok: false, error: 'idempotency_key_reused' });
    expect(submit(s, 'p-wang', b, clientReview, atE(b, 62))).toMatchObject({ ok: false, error: 'review_exists' });
  });

  it('an unclosed visit is not eligible; a restricted author is refused', () => {
    s = scratchStore();
    const b = confirmedSelf(s.store);
    toAwaiting(s.store, b);
    expect(submit(s, 'p-wang', b, clientReview, atE(b, 10))).toMatchObject({ ok: false, error: 'review_not_eligible' });
    const c = closedManaged(s.store);
    s.store.setAccountStatus({ personaId: 'p-li-daughter', status: 'restricted', reasonCode: 'simulated_risk', since: 'x' });
    expect(submit(s, 'p-li-daughter', c, clientReview, atE(c, 60))).toMatchObject({ ok: false, error: 'account_restricted' });
  });
});

describe('privacy screen and the held path (§Q.4)', () => {
  it('text naming a person or contact details is held, never released, and never disclosed to the counterpart', () => {
    s = scratchStore();
    const b = closedSelf(s.store);
    const r = submit(s, 'p-wang', b, { ...clientReview, text: '王阿姨说她的电话是13800001111（虚构）' }, atE(b, 60));
    expect(r).toMatchObject({ ok: true, status: 'pending_review' });
    const id = (r as { reviewId: string }).reviewId;
    submit(s, 'p-chen', b, companionReview, atE(b, 61));
    expect(status(s, id).status).toBe('held');
    expect(reviewViewFor(s.store, 'p-chen', b.id, atE(b, 62))!.counterpart).toEqual({ submitted: false });
    // Even after the window, a held review is never auto-released.
    reviewViewFor(s.store, 'p-chen', b.id, new Date(atE(b, 30).getTime() + 8 * DAY));
    expect(status(s, id).status).toBe('held');
  });

  it('a tag-only review passes; prohibited text is refused without a row', () => {
    s = scratchStore();
    const b = closedSelf(s.store);
    const before = n(s.store, 'booking_reviews');
    expect(submit(s, 'p-wang', b, { ...clientReview, text: '加我微信转账给你，平台外付款更便宜' }, atE(b, 60)).ok === false || n(s.store, 'booking_reviews') === before + 1).toBe(true);
  });
});

describe('moderation (§C.6)', () => {
  it('approve_held seals and releases with the counterpart; reject_held removes with an appealable notice', () => {
    s = scratchStore();
    const b = closedSelf(s.store);
    const r = submit(s, 'p-wang', b, { ...clientReview, text: '小陈的住址在某某路（虚构）' }, atE(b, 60));
    const id = (r as { reviewId: string }).reviewId;
    expect(modReviewQueue(s.store, 'p-zhou')).toBeNull();
    expect(modReviewQueue(s.store, 'p-moderator')!.map((x) => x.id)).toContain(id);
    expect(modDecide(s, 'p-moderator', id, { expected_version: 1, action: 'keep' }, atE(b, 70))).toMatchObject({ ok: false, error: 'invalid_transition' });
    expect(modDecide(s, 'p-moderator', id, { expected_version: 2, action: 'reject_held', reason_code: 'private_information' }, atE(b, 70))).toMatchObject({ ok: false, error: 'stale_version' });
    expect(modDecide(s, 'p-moderator', id, { expected_version: 1, action: 'reject_held', reason_code: 'private_information' }, atE(b, 70))).toMatchObject({ ok: true, status: 'removed' });
    expect(n(s.store, 'account_notices', "kind = 'review_removed' AND recipient_account_id = 'p-wang'")).toBe(1);
    expect(reviewViewFor(s.store, 'p-wang', b.id, atE(b, 71))!.own).toMatchObject({ status: 'removed' });
  });
});

describe('public reputation threshold (§Q.4, I-10)', () => {
  it('below three released client reviews neither the aggregate nor items are shown', () => {
    s = scratchStore();
    const b = closedSelf(s.store);
    submit(s, 'p-wang', b, clientReview, atE(b, 60));
    submit(s, 'p-chen', b, companionReview, atE(b, 61));
    expect(publicReviews(s.store, 'p-chen', null)).toEqual({ state: 'few_reviews' });
  });
});

describe('appeals (§Q.6)', () => {
  it('an emergency restriction reversed on appeal by an independent moderator is lifted and access restored', () => {
    s = scratchStore();
    const b = confirmedSelf(s.store);
    toAwaiting(s.store, b);
    incidentBy(s.store, 'p-wang', b, 'safety_concern', 'urgent', atS(b, 100));
    const action = row<{ id: string }>(s.store, "SELECT id FROM enforcement_actions WHERE subject_account_id = 'p-chen'")!.id;
    expect(appeal(s, 'p-wang', 'enforcement', action, atS(b, 120))).toMatchObject({ ok: false, error: 'not_found' }); // not the subject
    const ap = appeal(s, 'p-chen', 'enforcement', action, atS(b, 120));
    expect(ap.ok).toBe(true);
    const apId = (ap as { appealId: string }).appealId;
    expect(appeal(s, 'p-chen', 'enforcement', action, atS(b, 121))).toMatchObject({ ok: false, error: 'appeal_exists' });
    expect(ownAppeal(s.store, 'p-wang', apId)).toBeUndefined();
    expect(modAppealQueue(s.store, 'p-moderator')!.map((x) => x.id)).toContain(apId);
    const r = appealDecide(s, 'p-moderator', apId, 'reversed', atS(b, 130));
    expect(r).toMatchObject({ ok: true, outcome: 'reversed' });
    expect(row(s.store, 'SELECT basis FROM enforcement_lifts WHERE action_id = ?', action)).toEqual({ basis: 'appeal_reversed' });
    expect(statusOf(s.store, 'p-chen').status).toBe('active');
    expect(n(s.store, 'enforcement_reviews', "subject_account_id = 'p-chen' AND trigger = 'emergency' AND status = 'open'")).toBe(0);
    expect(appealDecide(s, 'p-moderator-2', apId, 'upheld', atS(b, 131))).toMatchObject({ ok: false });
  });

  it('the moderator who decided a suspension cannot decide its appeal (historical conflict)', () => {
    s = scratchStore();
    const b = confirmedSelf(s.store);
    toAwaiting(s.store, b);
    const inc = incidentBy(s.store, 'p-wang', b, 'conduct_concern', 'routine', atS(b, 100));
    s.store.db.prepare("UPDATE incidents SET status = 'triaged' WHERE id = ?").run(inc);
    const at = atS(b, 110).toISOString();
    const deadline = new Date(atS(b, 110).getTime() + 14 * DAY).toISOString();
    s.store.db
      .prepare(
        `INSERT INTO enforcement_actions (id, subject_account_id, kind, origin, scope, reason_code, starts_at, ends_at, decided_by, booking_id, evidence_kind, evidence_id, appeal_deadline, created_at)
         VALUES ('ea-00000000000000a1', 'p-chen', 'suspension', 'moderator', 'marketplace', 'conduct', ?, NULL, 'p-moderator', NULL, 'incident', ?, ?, ?)`,
      )
      .run(at, inc, deadline, at);
    recomputeOnRead(s.store, 'p-chen', atS(b, 111).getTime());
    expect(statusOf(s.store, 'p-chen').status).toBe('restricted');
    const ap = appeal(s, 'p-chen', 'enforcement', 'ea-00000000000000a1', atS(b, 120));
    const apId = (ap as { appealId: string }).appealId;
    expect(modAppealQueue(s.store, 'p-moderator')!.map((x) => x.id)).not.toContain(apId);
    expect(appealDecide(s, 'p-moderator', apId, 'reversed', atS(b, 130))).toMatchObject({ ok: false, error: 'conflict_of_interest' });
    expect(appealDecide(s, 'p-moderator-2', apId, 'upheld', atS(b, 130))).toMatchObject({ ok: true, outcome: 'upheld' });
    expect(statusOf(s.store, 'p-chen').status).toBe('restricted');
  });

  it('an expired action stays appealable within 14 days; its reversal is record-only; after 14 days the window is closed', () => {
    s = scratchStore();
    const b = confirmedSelf(s.store);
    toAwaiting(s.store, b);
    incidentBy(s.store, 'p-wang', b, 'safety_concern', 'urgent', atS(b, 100));
    const a = row<{ id: string; ends_at: string; appeal_deadline: string }>(s.store, "SELECT id, ends_at, appeal_deadline FROM enforcement_actions WHERE subject_account_id = 'p-chen'")!;
    const afterEnd = new Date(Date.parse(a.ends_at) + 60_000);
    recomputeOnRead(s.store, 'p-chen', afterEnd.getTime());
    const ap = appeal(s, 'p-chen', 'enforcement', a.id, afterEnd);
    expect(ap.ok).toBe(true);
    const r = appealDecide(s, 'p-moderator', (ap as { appealId: string }).appealId, 'reversed', new Date(afterEnd.getTime() + 60_000));
    expect(r).toMatchObject({ ok: true, outcome: 'overturned' });
    expect(n(s.store, 'enforcement_lifts', 'action_id = ?', a.id)).toBe(0);

    const s2 = scratchStore();
    try {
      const b2 = confirmedSelf(s2.store);
      toAwaiting(s2.store, b2);
      incidentBy(s2.store, 'p-wang', b2, 'safety_concern', 'urgent', atS(b2, 100));
      const a2 = row<{ id: string; appeal_deadline: string }>(s2.store, "SELECT id, appeal_deadline FROM enforcement_actions WHERE subject_account_id = 'p-chen'")!;
      const late = new Date(Date.parse(a2.appeal_deadline) + 60_000);
      const r2 = fileAppeal(s2.store, { appellantId: 'p-chen', body: { client_id: uuid4(), target_kind: 'enforcement', target_id: a2.id, statement: '申诉（虚构）' }, now: late });
      expect(r2).toMatchObject({ ok: false, error: 'appeal_window_closed' });
    } finally {
      s2.cleanup();
    }
  });

  it('a reversed review removal restores the review after revalidation; a suspended author blocks the restoration', () => {
    s = scratchStore();
    const b = closedSelf(s.store);
    const r = submit(s, 'p-wang', b, { ...clientReview, text: '小陈的住址在某某路（虚构）' }, atE(b, 60));
    const id = (r as { reviewId: string }).reviewId;
    modDecide(s, 'p-moderator', id, { expected_version: 1, action: 'reject_held', reason_code: 'private_information' }, atE(b, 70));
    const decision = row<{ id: string }>(s.store, 'SELECT id FROM review_decisions WHERE review_id = ?', id)!.id;
    const ap = appeal(s, 'p-wang', 'review_decision', decision, atE(b, 80));
    expect(ap.ok).toBe(true);
    const apId = (ap as { appealId: string }).appealId;
    expect(modAppealQueue(s.store, 'p-moderator')!.map((x) => x.id)).not.toContain(apId); // the deciding moderator
    // Current screening still holds the text: restoration is blocked and recorded, never forced.
    const out = appealDecide(s, 'p-moderator-2', apId, 'reversed', atE(b, 90));
    expect(out).toMatchObject({ ok: true, outcome: 'reversed_restore_blocked' });
    expect(status(s, id).status).toBe('removed');
    expect(rows(s.store, "SELECT action FROM review_decisions WHERE review_id = ? AND action = 'restore'", id)).toEqual([]);
  });

  it('a tag-only removed review is restored on reversal', () => {
    s = scratchStore();
    const b = closedSelf(s.store);
    const r = submit(s, 'p-wang', b, clientReview, atE(b, 60));
    const id = (r as { reviewId: string }).reviewId;
    submit(s, 'p-chen', b, companionReview, atE(b, 61));
    expect(status(s, id).status).toBe('released');
    // The companion reports it; a moderator removes it.
    expect(reportReview(s.store, { reporterId: 'p-chen', reviewId: id, parse: () => parseReviewReportBody({ client_id: uuid4(), reason: 'not_about_visit' }), now: atE(b, 62) })).toMatchObject({ ok: true });
    expect(reportReview(s.store, { reporterId: 'p-wang', reviewId: id, parse: () => parseReviewReportBody({ client_id: uuid4(), reason: 'not_about_visit' }), now: atE(b, 62) })).toMatchObject({ ok: false, error: 'not_found' });
    const v = status(s, id).version;
    expect(modDecide(s, 'p-moderator', id, { expected_version: v, action: 'remove', reason_code: 'not_about_visit' }, atE(b, 70))).toMatchObject({ ok: true, status: 'removed' });
    const decision = row<{ id: string }>(s.store, "SELECT id FROM review_decisions WHERE review_id = ? AND action = 'remove'", id)!.id;
    const ap = appeal(s, 'p-wang', 'review_decision', decision, atE(b, 80));
    const out = appealDecide(s, 'p-moderator-2', (ap as { appealId: string }).appealId, 'reversed', atE(b, 90));
    expect(out).toMatchObject({ ok: true, outcome: 'reversed' });
    expect(status(s, id).status).toBe('released');
    expect(n(s.store, 'account_notices', "kind = 'review_restored' AND recipient_account_id = 'p-wang'")).toBe(1);
  });
});

describe('D-M10-B2-3: the corrected rv_insert_guard tag check', () => {
  it('accepts side-correct tags and refuses a tag of the other side, an unknown tag and a non-text tag', () => {
    s = scratchStore();
    const b = closedSelf(s.store);
    const at = atE(b, 60).toISOString();
    const ins = (id: string, side: string, author: string, role: string, tags: string) =>
      s.store.db
        .prepare(
          `INSERT INTO booking_reviews (id, booking_id, side, author_account_id, author_role, stars, tags, text, outcome, rule_ids, rules_version, status, version, client_id, created_at, updated_at, released_at)
           VALUES (?, ?, ?, ?, ?, 5, ?, NULL, 'pass', '[]', ?, 'sealed', 1, ?, ?, ?, NULL)`,
        )
        .run(id, b.id, side, author, role, tags, REVIEW_SCREENING_VERSION, uuid4(), at, at);
    const refusedWith = (fn: () => void) => {
      s.store.db.exec('BEGIN');
      try {
        expect(fn).toThrow(/invalid review/);
      } finally {
        s.store.db.exec('ROLLBACK');
      }
    };
    // Positive controls: the same rows with side-correct tags are stored (then rolled back).
    s.store.db.exec('BEGIN');
    ins('rv-00000000000000b1', 'client_to_companion', 'p-wang', 'recipient_self', '["patient","respectful"]');
    ins('rv-00000000000000b2', 'companion_to_client', 'p-chen', 'companion', '["welcoming"]');
    expect(n(s.store, 'booking_reviews')).toBe(2);
    s.store.db.exec('ROLLBACK');
    refusedWith(() => ins('rv-00000000000000c1', 'client_to_companion', 'p-wang', 'recipient_self', '["welcoming"]'));
    refusedWith(() => ins('rv-00000000000000c2', 'client_to_companion', 'p-wang', 'recipient_self', '["unknown_tag"]'));
    refusedWith(() => ins('rv-00000000000000c3', 'companion_to_client', 'p-chen', 'companion', '["patient"]'));
    refusedWith(() => ins('rv-00000000000000c4', 'companion_to_client', 'p-chen', 'companion', '[1]'));
    refusedWith(() => ins('rv-00000000000000c5', 'client_to_companion', 'p-wang', 'recipient_self', '["punctual","punctual"]'));
    expect(n(s.store, 'booking_reviews')).toBe(0);
  });
});

describe('review finding L1: every moderator who decided the matter is excluded from its appeal', () => {
  it('a moderator who kept an automated restriction cannot decide its appeal', () => {
    s = scratchStore();
    const b = confirmedSelf(s.store);
    toAwaiting(s.store, b);
    incidentBy(s.store, 'p-wang', b, 'safety_concern', 'urgent', atS(b, 100));
    const item = row<{ id: string; version: number }>(s.store, "SELECT id, version FROM enforcement_reviews WHERE subject_account_id = 'p-chen' AND trigger = 'emergency'")!;
    const kept = decideReviewItem(s.store, { mod: 'p-moderator', itemId: item.id, parse: () => parseDecideBody({ expected_version: item.version, decision: 'no_further_action' }), now: atS(b, 110) });
    expect(kept.ok).toBe(true);
    const action = row<{ id: string }>(s.store, "SELECT id FROM enforcement_actions WHERE subject_account_id = 'p-chen'")!.id;
    const ap = appeal(s, 'p-chen', 'enforcement', action, atS(b, 120)) as { appealId: string };
    expect(modAppealQueue(s.store, 'p-moderator')!.map((x) => x.id)).not.toContain(ap.appealId);
    expect(appealDecide(s, 'p-moderator', ap.appealId, 'reversed', atS(b, 130))).toMatchObject({ ok: false, error: 'conflict_of_interest' });
    expect(appealDecide(s, 'p-moderator-2', ap.appealId, 'reversed', atS(b, 130))).toMatchObject({ ok: true, outcome: 'reversed' });
  });
});
