// RW-B1 (AUTH-RW-B1; RW_B1_T0.md §4, §7.1 C2–C5, Q8): objective earning criteria and deterministic reconciliation.
// Store-level, scratch fixture-v11 databases only.
import { afterEach, describe, expect, it } from 'vitest';
import type { BookingRow } from '../../src/domain/booking.ts';
import { randomUUID } from 'node:crypto';
import { decide, deletePost, editPost, fileContentReport } from '../../src/store/community.ts';
import { revoke } from '../../src/store/media-auth.ts';
import { V9_SEED } from '../../src/domain/fixture.ts';
import { reconcileAccountInTx, policyOf } from '../../src/store/rewards.ts';
import { confirmVisit, disputeVisit, moderatorResolveVisit, sweepVisits } from '../../src/store/visits.ts';
import { comment, journal, kinds, pointsOf, post, reconcile, sync, type Scratch, scratchStore } from '../support/rw.ts';
import { newPost } from '../support/m09.ts';
import { atE, confirmedManaged, confirmedSelf, okResult, restrictAccount, toAwaiting, toInProgress, visitRow } from '../support/visits-http.ts';
import { stopVisit } from '../../src/store/visits.ts';
import { cancelBooking } from '../../src/store/bookings.ts';

const opened: Scratch[] = [];
afterEach(() => {
  for (const s of opened.splice(0)) s.done();
});
const fresh = () => {
  const s = scratchStore('gx-rw-');
  opened.push(s);
  return s;
};
const WANG_POST = 'po-0a1b2c3d4e5f6071'; // seeded, by 王阿姨
const D1 = '2026-12-02T02:00:00.000Z'; // Beijing 12-02 10:00
const earnOf = (s: Scratch, a: string) => kinds(s.store, a).filter((k) => !k.startsWith('week:'));
const ver = (s: Scratch, b: BookingRow) => visitRow(s.store, b.id)!.version as number;

describe('C2: first post, ordinary post, comment', () => {
  it('a comment (+3), then the first post (+30, first_post), then a second post (+10); weekly +20 once', () => {
    const s = fresh();
    comment(s.db, { post: WANG_POST, author: 'p-zhou', at: '2026-12-02T01:00:00.000Z' });
    post(s.db, 'p-zhou', '2026-12-02T02:00:00.000Z');
    post(s.db, 'p-zhou', '2026-12-02T03:00:00.000Z');
    sync(s.store, 'p-zhou');
    expect(kinds(s.store, 'p-zhou')).toEqual(['comment:3', 'first_post:30', 'post:10', 'week:20']);
    expect(pointsOf(s.store, 'p-zhou')).toBe(63);
  });

  it('earlier comment awards do not matter; a second first_post grant is refused by the index', () => {
    const s = fresh();
    post(s.db, 'p-zhou', D1);
    sync(s.store, 'p-zhou');
    const j = journal(s.store, 'p-zhou').find((x) => x.source_kind === 'first_post')!;
    expect(() =>
      s.db
        .prepare(`INSERT INTO rw_journal (seq, id, account_id, entry_type, source_kind, source_ref, effect_key, points, growth, policy_version, source_at, created_at)
          VALUES ((SELECT max(seq) + 1 FROM rw_journal), 'rj-00000000000000aa', 'p-zhou', 'earn', 'first_post', 'x', 'x', 30, 30, 1, ?, ?)`)
        .run(j.source_at, j.created_at),
    ).toThrow(/UNIQUE/);
  });

  it('replays are no-ops (RW-I 1): a second sync grants nothing', () => {
    const s = fresh();
    post(s.db, 'p-zhou', D1);
    comment(s.db, { post: WANG_POST, author: 'p-zhou', at: D1 });
    sync(s.store, 'p-zhou');
    const before = journal(s.store);
    expect(sync(s.store, 'p-zhou').granted).toBe(0);
    expect(journal(s.store)).toEqual(before);
  });
});

describe('§4.1 objective criteria', () => {
  it('too short without media, held, removed, own-post comments, short comments and duplicate text never earn', () => {
    const s = fresh();
    post(s.db, 'p-zhou', D1, '短短的'); // 3 characters, no media
    newPost(s.db, { author: 'p-zhou', at: D1, body: '这是一篇等待审核的帖子内容', outcome: 'hold_review' });
    const own = post(s.db, 'p-zhou', '2026-12-02T04:00:00.000Z', '我的第一篇社区分享帖子');
    post(s.db, 'p-zhou', '2026-12-03T04:00:00.000Z', '我的第一篇社区分享帖子'); // same text, already earned
    comment(s.db, { post: own, author: 'p-zhou', at: '2026-12-02T05:00:00.000Z' }); // own post
    comment(s.db, { post: WANG_POST, author: 'p-zhou', at: D1, body: '好 的' }); // 2 characters
    sync(s.store, 'p-zhou');
    expect(earnOf(s, 'p-zhou')).toEqual(['first_post:30']);
  });

  it('review Low 1: editing an earned post does not free its text for a new post', () => {
    const s = fresh();
    const a = post(s.db, 'p-zhou', '2026-12-02T04:00:00.000Z', '我的第一篇社区分享帖子');
    sync(s.store, 'p-zhou');
    const v = (s.db.prepare('SELECT version FROM community_posts WHERE id = ?').get(a) as { version: number }).version;
    const r = editPost({ store: s.store, caller: 'p-zhou', now: new Date('2026-12-02T05:00:00.000Z') }, a, { expectedVersion: v, body: '已经修改过的另一段帖子文字', media: [] }, true);
    expect(r.ok).toBe(true);
    post(s.db, 'p-zhou', '2026-12-03T04:00:00.000Z', '我的第一篇社区分享帖子');
    sync(s.store, 'p-zhou');
    expect(earnOf(s, 'p-zhou')).toEqual(['first_post:30']);
  });

  it('only the first eligible comment per (author, post) earns', () => {
    const s = fresh();
    comment(s.db, { post: WANG_POST, author: 'p-zhou', at: D1 });
    comment(s.db, { post: WANG_POST, author: 'p-zhou', at: '2026-12-02T03:00:00.000Z' });
    sync(s.store, 'p-zhou');
    expect(earnOf(s, 'p-zhou')).toEqual(['comment:3']);
  });

  it('recipient profiles never earn; reconcile-all covers every login account', () => {
    const s = fresh();
    post(s.db, 'p-wang', D1);
    post(s.db, 'p-chen', D1);
    const r = reconcile(s.store);
    expect(r.accounts).toBe(7);
    expect(journal(s.store).map((j) => j.account_id).sort()).toEqual(['p-chen', 'p-chen', 'p-wang', 'p-wang']);
    expect(s.store.transaction(() => reconcileAccountInTx(s.store, 'p-li-recipient', D1))).toBe(0);
  });
});

describe('C4: caps, windows, ordering', () => {
  it('two posts per Beijing day: the third is refused; the Beijing midnight boundary is exact', () => {
    const s = fresh();
    post(s.db, 'p-zhou', '2026-12-01T16:00:00.000Z'); // Beijing 12-02 00:00
    post(s.db, 'p-zhou', '2026-12-02T10:00:00.000Z');
    post(s.db, 'p-zhou', '2026-12-02T15:59:59.999Z'); // Beijing 12-02 23:59:59.999 → refused (third that day)
    post(s.db, 'p-zhou', '2026-12-02T16:00:00.000Z'); // Beijing 12-03 00:00 → a new day
    post(s.db, 'p-zhou', '2026-12-01T15:59:59.999Z'); // Beijing 12-01 → its own day
    sync(s.store, 'p-zhou');
    const grants = journal(s.store, 'p-zhou').filter((j) => j.source_kind !== 'week');
    expect(grants.map((j) => j.source_at)).toEqual(['2026-12-01T15:59:59.999Z', '2026-12-01T16:00:00.000Z', '2026-12-02T10:00:00.000Z', '2026-12-02T16:00:00.000Z']);
  });

  it('five comments per Beijing day, sorted by (source_at, kind, id)', () => {
    const s = fresh();
    const posts = Array.from({ length: 7 }, (_, i) => post(s.db, 'p-chen', `2026-11-30T0${i}:00:00.000Z`));
    // created in reverse time order: the earliest five by time win, not the first inserted
    for (let i = 6; i >= 0; i--) comment(s.db, { post: posts[i]!, author: 'p-zhou', at: `2026-12-02T0${i}:00:00.000Z` });
    sync(s.store, 'p-zhou');
    const grants = journal(s.store, 'p-zhou').filter((j) => j.source_kind === 'comment');
    expect(grants.map((j) => j.source_at)).toEqual([0, 1, 2, 3, 4].map((i) => `2026-12-02T0${i}:00:00.000Z`));
  });

  it('an earlier post approved late competes only for the remaining capacity of its own day; nothing is displaced', () => {
    const s = fresh();
    const held = newPost(s.db, { author: 'p-zhou', at: '2026-12-02T01:00:00.000Z', body: '这是一篇等待审核的帖子内容', outcome: 'hold_review' });
    const heldFull = newPost(s.db, { author: 'p-zhou', at: '2026-12-03T01:00:00.000Z', body: '另一篇等待审核的帖子内容', outcome: 'hold_review' });
    post(s.db, 'p-zhou', '2026-12-02T05:00:00.000Z');
    post(s.db, 'p-zhou', '2026-12-03T05:00:00.000Z');
    post(s.db, 'p-zhou', '2026-12-03T06:00:00.000Z');
    sync(s.store, 'p-zhou');
    const before = journal(s.store, 'p-zhou');
    for (const id of [held, heldFull]) {
      const r = decide({ store: s.store, caller: 'p-moderator', now: new Date('2026-12-04T00:00:00.000Z') }, 'post', id, {
        expectedVersion: 1, action: 'approve', reason: null, finding: 'false_positive', ack: ['R-HARASS'],
      });
      expect(r.ok, JSON.stringify(r)).toBe(true);
    }
    sync(s.store, 'p-zhou', new Date('2026-12-04T01:00:00.000Z'));
    const after = journal(s.store, 'p-zhou');
    expect(after.slice(0, before.length)).toEqual(before);
    const added = after.slice(before.length).filter((j) => j.source_kind !== 'week');
    expect(added.map((j) => [j.source_ref, j.points])).toEqual([[held, 10]]); // 12-02 had room; 12-03 was full
  });

  it('weekly participation: once per Beijing week, including late reconciliation of an earlier week', () => {
    const s = fresh();
    comment(s.db, { post: WANG_POST, author: 'p-zhou', at: '2026-11-30T16:00:00.000Z' }); // Beijing Tue 12-01
    sync(s.store, 'p-zhou');
    post(s.db, 'p-zhou', '2026-11-29T15:00:00.000Z'); // Beijing Sun 11-29 23:00 → the week of Mon 11-23
    post(s.db, 'p-zhou', '2026-12-02T03:00:00.000Z'); // same week as the comment
    sync(s.store, 'p-zhou');
    const weeks = journal(s.store, 'p-zhou').filter((j) => j.source_kind === 'week');
    expect(weeks.map((j) => [j.source_ref, j.source_at, j.points])).toEqual([
      ['2026-11-30', '2026-11-30T16:00:00.000Z', 20],
      ['2026-11-23', '2026-11-29T15:00:00.000Z', 20],
    ]);
  });
});

describe('C5: settlement awards (visit-start eligibility proof)', () => {
  const payout = (s: Scratch, basis: 'requester_confirmed' | 'auto_window' | 'moderator_payout') => {
    const b = confirmedSelf(s.store);
    toAwaiting(s.store, b);
    if (basis === 'requester_confirmed') okResult(confirmVisit(s.store, { actorId: 'p-wang', bookingId: b.id, input: { expectedVersion: ver(s, b) }, now: atE(b, 30) }));
    if (basis === 'auto_window') {
      const d = new Date(visitRow(s.store, b.id)!.review_deadline as string);
      expect(sweepVisits(s.store, { input: {}, now: new Date(d.getTime() + 60_000) })).toMatchObject({ ok: true, results: [{ outcome: 'settled' }] });
    }
    if (basis === 'moderator_payout') {
      okResult(disputeVisit(s.store, { actorId: 'p-wang', bookingId: b.id, input: { expectedVersion: ver(s, b), reasonCode: 'service_not_provided' }, now: atE(b, 10) }));
      okResult(moderatorResolveVisit(s.store, { actorId: 'p-moderator', bookingId: b.id, input: { expectedVersion: ver(s, b), outcome: 'payout' }, now: atE(b, 60) }));
    }
    expect(s.db.prepare('SELECT basis FROM visit_settlements WHERE booking_id = ?').get(b.id)).toEqual({ basis });
    return b;
  };

  for (const basis of ['requester_confirmed', 'auto_window', 'moderator_payout'] as const) {
    it(`${basis}: both participants earn independently (first-settled replacement)`, () => {
      const s = fresh();
      const b = payout(s, basis);
      sync(s.store, 'p-wang');
      expect(kinds(s.store, 'p-wang')).toEqual(['first_settled:50']);
      expect(kinds(s.store, 'p-chen')).toEqual([]);
      sync(s.store, 'p-chen');
      expect(kinds(s.store, 'p-chen')).toEqual(['first_settled:50']);
      expect(journal(s.store).map((j) => j.source_ref).sort()).toEqual([`${b.id}:companion`, `${b.id}:requester`]);
    });
  }

  it('a later verification or restriction change of either party does not change the award; no enforcement input', () => {
    const s = fresh();
    payout(s, 'requester_confirmed');
    restrictAccount(s.store, 'p-chen');
    restrictAccount(s.store, 'p-wang');
    reconcile(s.store);
    const j = journal(s.store);
    restrictAccount(s.store, 'p-chen', 'active');
    for (const c of s.db.prepare("SELECT check_type FROM mock_verifications WHERE persona_id = 'p-chen'").all() as { check_type: never }[]) {
      s.store.setCheck({ personaId: 'p-chen', checkType: c.check_type, result: 'failed', decidedAt: '2026-12-05T00:00:00.000Z', evidenceRef: 'x' });
    }
    reconcile(s.store);
    expect(journal(s.store)).toEqual(j);
    expect(j.map((x) => `${x.account_id}:${x.source_kind}`).sort()).toEqual(['p-chen:first_settled', 'p-wang:first_settled']);
  });

  it('an accountless recipient earns nothing; the manager (requester) and the companion do', () => {
    const s = fresh();
    const b = confirmedManaged(s.store);
    toAwaiting(s.store, b);
    okResult(confirmVisit(s.store, { actorId: 'p-li-daughter', bookingId: b.id, input: { expectedVersion: ver(s, b) }, now: atE(b, 30) }));
    reconcile(s.store);
    expect(journal(s.store).map((j) => j.account_id).sort()).toEqual(['p-chen', 'p-li-daughter']);
    expect(journal(s.store, 'p-li-recipient')).toEqual([]);
  });

  it('no award for a release, an unsettled visit or check-in alone', () => {
    const s = fresh();
    const released = confirmedSelf(s.store);
    toInProgress(s.store, released);
    okResult(stopVisit(s.store, { actorId: 'p-wang', bookingId: released.id, input: { expectedVersion: ver(s, released) }, now: atE(released, -30) }));
    const m = confirmedManaged(s.store);
    toInProgress(s.store, m); // checked in, never settled
    const r = reconcile(s.store);
    expect(journal(s.store)).toEqual([]);
    expect(r.excluded).toEqual([]);
  });

  it('no award for a party cancellation (early or late) or a moderator release of a checked-in visit', () => {
    const s = fresh();
    const atS = (b: BookingRow, min: number) => new Date((b.start_min + min) * 60_000);
    const bver = (b: BookingRow) => (s.db.prepare('SELECT version FROM bookings WHERE id = ?').get(b.id) as { version: number }).version;
    const early = confirmedSelf(s.store);
    expect(cancelBooking(s.store, { actorId: 'p-wang', bookingId: early.id, input: { expectedVersion: bver(early) }, now: atS(early, -48 * 60) }).ok).toBe(true);
    const late = confirmedManaged(s.store);
    expect(cancelBooking(s.store, { actorId: 'p-chen', bookingId: late.id, input: { expectedVersion: bver(late) }, now: atS(late, -60) }).ok).toBe(true);
    expect((s.db.prepare('SELECT basis FROM visit_settlements ORDER BY rowid').all() as { basis: string }[]).map((r) => r.basis)).toEqual([
      'party_cancel_early',
      'party_cancel_late',
    ]);
    const r = reconcile(s.store);
    expect(journal(s.store)).toEqual([]);
    expect(r.excluded).toEqual([]);
    // A checked-in, disputed visit that a moderator releases (no payout).
    const t = fresh();
    const released = confirmedSelf(t.store);
    toAwaiting(t.store, released);
    okResult(disputeVisit(t.store, { actorId: 'p-wang', bookingId: released.id, input: { expectedVersion: ver(t, released), reasonCode: 'service_not_provided' }, now: atE(released, 10) }));
    okResult(moderatorResolveVisit(t.store, { actorId: 'p-moderator', bookingId: released.id, input: { expectedVersion: ver(t, released), outcome: 'release' }, now: atE(released, 60) }));
    expect(t.db.prepare('SELECT basis FROM visit_settlements').all()).toEqual([{ basis: 'moderator_release' }]);
    expect(reconcile(t.store).excluded).toEqual([]);
    expect(journal(t.store)).toEqual([]);
  });

  it('a payout without the check-in audit evidence is excluded with its reason; nothing is inferred', () => {
    const s = fresh();
    const b = payout(s, 'requester_confirmed');
    // A settlement whose check-in audit event names a different actor (not the booking companion) is not proof.
    const ev = s.db.prepare("SELECT seq FROM audit_events WHERE operation = 'visit_checked_in'").all();
    expect(ev).toHaveLength(1);
    // Scratch-only tampering (the append-only guard is dropped on this throwaway database).
    s.db.exec('DROP TRIGGER audit_no_update');
    s.db.prepare("UPDATE audit_events SET actor = 'p-zhou' WHERE operation = 'visit_checked_in'").run();
    const r = reconcile(s.store);
    expect(r.excluded).toEqual([{ booking_id: b.id, reason: 'no_check_in_audit' }]);
    expect(r.granted).toBe(0);
  });

  it('milestones are additive on the count of eligible settlements', () => {
    const s = fresh();
    // Five eligible settlements for 小陈 via five fictional bookings is long to build; exercise the rule on the store
    // with the pure reconciliation instead: insert four ordinary grants first, then the fifth comes from a real payout.
    for (let i = 1; i <= 4; i++) {
      s.db
        .prepare(`INSERT INTO rw_journal (seq, id, account_id, entry_type, source_kind, source_ref, effect_key, points, growth, policy_version, source_at, created_at)
          VALUES (?, ?, 'p-chen', 'earn', ?, ?, ?, ?, ?, 1, '2026-11-25T00:00:00.000Z', '2026-11-25T00:00:00.000Z')`)
        .run(i, `rj-000000000000000${i}`, i === 1 ? 'first_settled' : 'settled', `bk-fake${i}:companion`, i === 1 ? 'first_settled:p-chen' : `settled:bk-fake${i}:companion`, i === 1 ? 50 : 20, i === 1 ? 50 : 20);
    }
    payout(s, 'requester_confirmed');
    sync(s.store, 'p-chen');
    expect(kinds(s.store, 'p-chen').slice(4)).toEqual(['settled:20', 'milestone:50']);
  });
});

describe('Q8: activation by the rowid watermark, never by a timestamp', () => {
  it('fresh marks are the seeded maxima (9, 5, 0); seeded rows never earn', () => {
    const s = fresh();
    expect(policyOf(s.store)).toMatchObject({ effective_at: '2026-11-20T17:00:00.000Z', post_rowid_mark: 9, comment_rowid_mark: 5, settlement_rowid_mark: 0 });
    reconcile(s.store);
    expect(journal(s.store)).toEqual([]);
  });

  it('with the host clock before, and exactly at, the seed watermark, new posts and comments are eligible in their own day', () => {
    const s = fresh();
    const before = '2026-11-20T16:59:59.999Z';
    const at = '2026-11-20T17:00:00.000Z';
    post(s.db, 'p-zhou', before);
    post(s.db, 'p-zhou', at);
    comment(s.db, { post: WANG_POST, author: 'p-zhou', at: before });
    sync(s.store, 'p-zhou');
    expect(earnOf(s, 'p-zhou')).toEqual(['first_post:30', 'comment:3', 'post:10']);
    expect(journal(s.store, 'p-zhou').filter((j) => j.source_kind !== 'week').map((j) => j.source_at)).toEqual([before, before, at]);
  });
});

// RW-B2 (AUTH-RW-B2, Info 1): an ungranted comment reward requires an eligible, visible parent post at grant time;
// points already granted are never reversed.
describe('RW-B2 Info 1: the parent post at grant time', () => {
  const mod = (s: Scratch) => ({ store: s.store, caller: 'p-moderator', now: new Date('2026-12-03T00:00:00.000Z') });
  const ruleIdsOf = (s: Scratch, id: string) =>
    JSON.parse((s.db.prepare('SELECT r.rule_ids FROM community_posts p JOIN post_revisions r ON r.post_id = p.id AND r.rev = p.current_rev WHERE p.id = ?').get(id) as { rule_ids: string }).rule_ids) as string[];
  const removeParent = (s: Scratch, id: string) => {
    // A visible post becomes a moderation target through a member's report (I-6), then a moderator removes it.
    const rep = fileContentReport({ store: s.store, caller: 'p-chen', now: new Date('2026-12-02T23:00:00.000Z') }, { clientId: randomUUID(), kind: 'post', id, category: 'spam' }, true);
    expect(rep.ok, JSON.stringify(rep)).toBe(true);
    const r = decide(mod(s), 'post', id, { expectedVersion: 1, action: 'remove', reason: 'other', finding: null, ack: [] });
    expect(r.ok, JSON.stringify(r)).toBe(true);
  };

  it('control: a comment on a visible post by someone else earns', () => {
    const s = fresh();
    const parent = post(s.db, 'p-wang', '2026-12-02T01:00:00.000Z');
    comment(s.db, { post: parent, author: 'p-zhou', at: D1 });
    sync(s.store, 'p-zhou');
    expect(earnOf(s, 'p-zhou')).toEqual(['comment:3']);
  });

  it('the parent is removed by a moderator before the grant: the comment earns nothing, now or later', () => {
    const s = fresh();
    const parent = post(s.db, 'p-wang', '2026-12-02T01:00:00.000Z');
    comment(s.db, { post: parent, author: 'p-zhou', at: D1 });
    removeParent(s, parent);
    expect(sync(s.store, 'p-zhou').granted).toBe(0);
    expect(journal(s.store, 'p-zhou')).toEqual([]);
    expect(sync(s.store, 'p-zhou', new Date('2026-12-05T00:00:00.000Z')).granted).toBe(0);
  });

  it('the parent is deleted by its author before the grant: the comment earns nothing', () => {
    const s = fresh();
    const parent = post(s.db, 'p-wang', '2026-12-02T01:00:00.000Z');
    comment(s.db, { post: parent, author: 'p-zhou', at: D1 });
    const r = deletePost({ store: s.store, caller: 'p-wang', now: new Date('2026-12-03T00:00:00.000Z') }, parent, 1);
    expect(r.ok, JSON.stringify(r)).toBe(true);
    sync(s.store, 'p-zhou');
    expect(journal(s.store, 'p-zhou')).toEqual([]);
  });

  it('the parent is edited into review text (held) before the grant: nothing until its revision is approved; then once', () => {
    const s = fresh();
    const parent = post(s.db, 'p-wang', '2026-12-02T01:00:00.000Z');
    comment(s.db, { post: parent, author: 'p-zhou', at: D1 });
    const e = editPost({ store: s.store, caller: 'p-wang', now: new Date('2026-12-02T03:00:00.000Z') }, parent, { expectedVersion: 1, body: '加我微信聊（虚构）', media: [] }, true);
    expect(e.ok, JSON.stringify(e)).toBe(true);
    sync(s.store, 'p-zhou');
    expect(journal(s.store, 'p-zhou')).toEqual([]);
    const v = (s.db.prepare('SELECT version FROM community_posts WHERE id = ?').get(parent) as { version: number }).version;
    const r = decide(mod(s), 'post', parent, { expectedVersion: v, action: 'approve', reason: null, finding: 'false_positive', ack: ruleIdsOf(s, parent) });
    expect(r.ok, JSON.stringify(r)).toBe(true);
    sync(s.store, 'p-zhou', new Date('2026-12-04T00:00:00.000Z'));
    expect(earnOf(s, 'p-zhou')).toEqual(['comment:3']);
  });

  it('review F1: the parent media is withdrawn before the grant: nothing; once the author clears it, the comment earns once', () => {
    const s = fresh();
    const parent = V9_SEED.posts.chenPark; // 小陈's seeded visible post showing 王阿姨's authorized photo
    comment(s.db, { post: parent, author: 'p-zhou', at: D1 });
    const r = revoke({ store: s.store, caller: 'p-wang', now: new Date('2026-12-02T02:00:00.000Z') }, V9_SEED.auths.wangToChen, 1);
    expect(r.ok && !r.replay && r.withdrawn, JSON.stringify(r)).toBe(1);
    sync(s.store, 'p-zhou');
    expect(journal(s.store, 'p-zhou')).toEqual([]);
    // The author removes the withdrawn photo, same text: the withdrawal clears and the post is readable again.
    const cur = s.db.prepare('SELECT p.version, r.body FROM community_posts p JOIN post_revisions r ON r.post_id = p.id AND r.rev = p.current_rev WHERE p.id = ?').get(parent) as { version: number; body: string };
    const e = editPost({ store: s.store, caller: 'p-chen', now: new Date('2026-12-02T03:00:00.000Z') }, parent, { expectedVersion: cur.version, body: cur.body, media: [] }, true);
    expect(e.ok, JSON.stringify(e)).toBe(true);
    expect((s.db.prepare('SELECT media_withdrawn_at AS w FROM community_posts WHERE id = ?').get(parent) as { w: string | null }).w).toBeNull();
    sync(s.store, 'p-zhou', new Date('2026-12-04T00:00:00.000Z'));
    expect(earnOf(s, 'p-zhou')).toEqual(['comment:3']);
  });

  it('review F1: a visible post whose current revision neither passed nor was approved cannot exist (the guards refuse it)', () => {
    // The revision clause in the Info 1 query is defence in depth: the post guards admit no visible post with an
    // unapproved held revision, and no direct visibility or withdrawal change outside a legal transition.
    const s = fresh();
    const held = newPost(s.db, { author: 'p-wang', outcome: 'hold_review', at: '2026-12-02T01:00:00.000Z' });
    expect(() => s.db.prepare("UPDATE community_posts SET status = 'visible', version = version + 1 WHERE id = ?").run(held)).toThrow(/legal transition/);
    const vis = post(s.db, 'p-wang', '2026-12-02T01:00:00.000Z');
    expect(() => s.db.prepare('UPDATE community_posts SET media_withdrawn_at = NULL, version = version + 1 WHERE id = ?').run(vis)).toThrow(/legal transition/);
  });

  it('the parent is removed after the grant: the granted points stay unchanged (append-only, never reversed)', () => {
    const s = fresh();
    const parent = post(s.db, 'p-wang', '2026-12-02T01:00:00.000Z');
    comment(s.db, { post: parent, author: 'p-zhou', at: D1 });
    sync(s.store, 'p-zhou');
    const before = journal(s.store, 'p-zhou');
    expect(before.map((j) => `${j.source_kind}:${j.points}`)).toEqual(['comment:3', 'week:20']);
    removeParent(s, parent);
    expect(sync(s.store, 'p-zhou', new Date('2026-12-05T00:00:00.000Z')).granted).toBe(0);
    expect(journal(s.store, 'p-zhou')).toEqual(before);
    expect(pointsOf(s.store, 'p-zhou')).toBe(23);
  });
});
