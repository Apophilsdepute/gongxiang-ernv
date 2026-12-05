// M10 Batch 2 follow-up (AUTH-M10-B2-FOLLOWUP items 1–2). Item 1: a screening hold alone is never suspension
// evidence; only a currently effective human removal is, and the cited evidence's own historical conflict rule
// applies to the deciding moderator. Item 2: a derived message-report signal qualifies only through a relationship
// the records show existed at report time. Scratch databases only.
import { afterEach, describe, expect, it } from 'vitest';
import { H, incidentBy, row, rows, scratchStore, type Scratch, uuid4 } from '../support/m10.ts';
import { atE, atS, confirmedSelf, toAwaiting } from '../support/visits-http.ts';
import { decideReviewItem, parseDecideBody, signalEvents } from '../../src/store/enforcement.ts';
import { decideReview, parseReviewBody, parseReviewDecideBody, submitReview } from '../../src/store/reviews.ts';
import { createComment, decide as decideContent, fileContentReport, parseDecide } from '../../src/store/community.ts';
import { createRequest, fileReport, transition } from '../../src/store/messaging.ts';
import { confirmVisit } from '../../src/store/visits.ts';
import { V9_SEED } from '../../src/domain/fixture.ts';
import type { BookingRow } from '../../src/domain/booking.ts';

let s: Scratch;
afterEach(() => s?.cleanup());

const itemOf = (sc: Scratch, subject: string) => row<{ id: string; version: number }>(sc.store, 'SELECT id, version FROM enforcement_reviews WHERE subject_account_id = ? ORDER BY created_at, id LIMIT 1', subject)!;
const suspend = (sc: Scratch, mod: string, subject: string, kind: string, id: string, now: Date) => {
  const item = itemOf(sc, subject);
  return decideReviewItem(sc.store, {
    mod,
    itemId: item.id,
    parse: () => parseDecideBody({ expected_version: item.version, decision: 'confirm_suspension', reason_code: 'conduct', evidence_kind: kind, evidence_id: id }),
    now,
  });
};

/** 小陈 files a routine complaint about 王阿姨 (an enforcement item about 王阿姨), then 王阿姨 closes the visit. */
function itemAboutWangThenClosed(sc: Scratch): BookingRow {
  const b = confirmedSelf(sc.store);
  toAwaiting(sc.store, b);
  const inc = incidentBy(sc.store, 'p-chen', b, 'conduct_concern', 'routine', atS(b, 100));
  sc.store.db.prepare("UPDATE incidents SET status = 'closed' WHERE id = ?").run(inc); // as the existing evidence tests do (triaged/closed)
  const v = row<{ version: number }>(sc.store, 'SELECT version FROM visits WHERE booking_id = ?', b.id)!.version;
  const r = confirmVisit(sc.store, { actorId: 'p-wang', bookingId: b.id, input: { expectedVersion: v }, now: atE(b, 30) });
  expect(r).toMatchObject({ ok: true });
  return b;
}

describe('follow-up item 1: suspension evidence', () => {
  it('a held review (a pending screening hold) is not evidence; the human removal of that review is', () => {
    s = scratchStore();
    const b = itemAboutWangThenClosed(s);
    const r = submitReview(s.store, { authorId: 'p-wang', bookingId: b.id, parse: () => parseReviewBody({ client_id: uuid4(), stars: 1, tags: [], text: '小陈的住址在某某路（虚构）' }), now: atE(b, 60) });
    const review = (r as { reviewId: string }).reviewId;
    expect(row<{ status: string }>(s.store, 'SELECT status FROM booking_reviews WHERE id = ?', review)!.status).toBe('held');
    expect(suspend(s, 'p-moderator', 'p-wang', 'review', review, atE(b, 65))).toMatchObject({ ok: false, error: 'evidence_required' });
    expect(rows(s.store, "SELECT 1 FROM enforcement_actions WHERE kind = 'suspension'")).toHaveLength(0);
    const removed = decideReview(s.store, { mod: 'p-moderator-2', reviewId: review, parse: () => parseReviewDecideBody({ expected_version: 1, action: 'reject_held', reason_code: 'private_information' }), now: atE(b, 70) });
    expect(removed).toMatchObject({ ok: true, status: 'removed' });
    expect(suspend(s, 'p-moderator', 'p-wang', 'review', review, atE(b, 75))).toMatchObject({ ok: true });
  });

  it('a content removal cited by a moderator who commented on that post is a conflict; another moderator may cite it', () => {
    s = scratchStore();
    const b = confirmedSelf(s.store);
    toAwaiting(s.store, b);
    incidentBy(s.store, 'p-chen', b, 'conduct_concern', 'routine', atS(b, 100));
    const post = V9_SEED.posts.wangMahjong;
    // p-moderator becomes historically involved in 王阿姨's post as a commenter (and nothing else).
    const c = createComment({ store: s.store, caller: 'p-moderator', now: atS(b, 110) }, post, { clientId: uuid4(), body: '看起来很热闹（虚构）', parentId: null }, true);
    expect(c.ok).toBe(true);
    // A non-signal report puts the post in the moderation queue (p-zhou is not a party to anything here).
    expect(fileContentReport({ store: s.store, caller: 'p-zhou', now: atS(b, 115) }, { clientId: uuid4(), kind: 'post', id: post, category: 'spam' }, true).ok).toBe(true);
    const parsed = parseDecide({ expected_version: 1, action: 'remove', reason_code: 'other', expected_viewer: H['p-moderator-2'] });
    expect(parsed.ok).toBe(true);
    const d = decideContent({ store: s.store, caller: 'p-moderator-2', now: atS(b, 120) }, 'post', post, (parsed as { v: Parameters<typeof decideContent>[3] }).v);
    expect(d).toMatchObject({ ok: true });
    const decision = row<{ id: string }>(s.store, "SELECT id FROM content_decisions WHERE target_post_id = ? AND action = 'remove'", post)!.id;
    expect(suspend(s, 'p-moderator', 'p-wang', 'content_decision', decision, atS(b, 130))).toMatchObject({ ok: false, error: 'conflict_of_interest' });
    expect(rows(s.store, "SELECT 1 FROM enforcement_actions WHERE kind = 'suspension'")).toHaveLength(0);
    expect(suspend(s, 'p-moderator-2', 'p-wang', 'content_decision', decision, atS(b, 130))).toMatchObject({ ok: true });
  });
});

describe('follow-up item 2: historical relationship qualification of derived message-report signals', () => {
  const report = (sc: Scratch, thread: string, message: string, now: Date) =>
    fileReport({ store: sc.store, caller: 'p-wang', now }, thread, message, () => ({ ok: true as const, category: 'harassment' as const }));

  it('a conversation accepted, or a booking made, after the report never qualifies it retroactively', () => {
    s = scratchStore();
    const t0 = new Date('2026-11-25T02:00:00.000Z');
    const req = createRequest({ store: s.store, caller: 'p-chen', now: t0 }, { to: H['p-wang']!, body: '你好，我是小陈（虚构）', clientMsgId: uuid4(), refusalLocked: false, creationAllowed: true });
    expect(req.ok).toBe(true);
    const thread = (req as { threadId: string }).threadId;
    const msg = row<{ id: string }>(s.store, 'SELECT id FROM messages WHERE thread_id = ? AND seq = 1', thread)!.id;
    expect(report(s, thread, msg, new Date(t0.getTime() + 60_000)).ok).toBe(true);
    const at = row<{ created_at: string }>(s.store, 'SELECT created_at FROM message_reports WHERE message_id = ?', msg)!.created_at;
    const first = () => signalEvents(s.store, 'p-chen').find((e) => e.source_kind === 'message_report')!;
    expect(first()).toMatchObject({ qualified: false, counted: false });

    // Accepted after the report: the thread's acceptance is later than the report, so no relationship at report time.
    const ver = row<{ version: number }>(s.store, 'SELECT version FROM threads WHERE id = ?', thread)!.version;
    expect(transition({ store: s.store, caller: 'p-wang', now: new Date(t0.getTime() + 120_000) }, thread, 'accept', () => ({ ok: true as const, expectedVersion: ver })).ok).toBe(true);
    expect(row<{ decided_at: string }>(s.store, 'SELECT decided_at FROM threads WHERE id = ?', thread)!.decided_at > at).toBe(true);
    expect(first()).toMatchObject({ qualified: false, counted: false });

    // A booking between them created after the report: still no relationship at report time.
    const b = confirmedSelf(s.store);
    expect(row<{ created_at: string }>(s.store, 'SELECT created_at FROM bookings WHERE id = ?', b.id)!.created_at > at).toBe(true);
    expect(first()).toMatchObject({ qualified: false, counted: false });
    expect(rows(s.store, 'SELECT 1 FROM enforcement_actions')).toHaveLength(0);
  });

  it('positive control: a report made while the conversation is accepted qualifies and counts', () => {
    s = scratchStore();
    const t0 = new Date('2026-11-25T02:00:00.000Z');
    const req = createRequest({ store: s.store, caller: 'p-chen', now: t0 }, { to: H['p-wang']!, body: '你好，我是小陈（虚构）', clientMsgId: uuid4(), refusalLocked: false, creationAllowed: true });
    const thread = (req as { threadId: string }).threadId;
    const msg = row<{ id: string }>(s.store, 'SELECT id FROM messages WHERE thread_id = ? AND seq = 1', thread)!.id;
    const ver = row<{ version: number }>(s.store, 'SELECT version FROM threads WHERE id = ?', thread)!.version;
    expect(transition({ store: s.store, caller: 'p-wang', now: new Date(t0.getTime() + 60_000) }, thread, 'accept', () => ({ ok: true as const, expectedVersion: ver })).ok).toBe(true);
    expect(report(s, thread, msg, new Date(t0.getTime() + 120_000)).ok).toBe(true);
    expect(signalEvents(s.store, 'p-chen').find((e) => e.source_kind === 'message_report')).toMatchObject({ qualified: true, counted: true });
  });
});
