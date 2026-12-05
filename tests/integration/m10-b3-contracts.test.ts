// M10 Batch 3 (AUTH-M10-B3; report §0.10): the additive read contracts G1–G5, the Q1 shared appeal-eligibility
// predicate (fileAppeal = G2 = G3), the Q2 companion-only offers listing, and the Q3 OPS-clear variant with an active
// human suspension. Positive, negative and adversarial cases. Scratch databases only.
import { afterEach, describe, expect, it } from 'vitest';
import { closedSelf, H, incidentBy, n, row, scratchStore, type Scratch, uuid4, as10, get, w } from '../support/m10.ts';
import { atE, atS, confirmedSelf, toAwaiting } from '../support/visits-http.ts';
import { json, makeBookingApp, operatorOnly } from '../support/bookings-http.ts';
import { client } from '../support/client.ts';
import { CHEN_PROFILE, NOW } from '../support/bookings.ts';
import { decideReview, parseReviewBody, parseReviewDecideBody, parseReviewReportBody, reportReview, reviewViewFor, submitReview } from '../../src/store/reviews.ts';
import { appealEligibility, decideAppeal, eligibleAppeals, fileAppeal, parseAppealDecideBody } from '../../src/store/appeals.ts';
import { decideReviewItem, modEnforcementItem, parseDecideBody } from '../../src/store/enforcement.ts';
import { createComment, decide as decideContent, fileContentReport, parseDecide } from '../../src/store/community.ts';
import { confirmVisit } from '../../src/store/visits.ts';
import { visibleAccountNotices } from '../../src/store/account-notices.ts';
import { companionOffers, createPlan, endPlan, offerNext } from '../../src/store/repeat.ts';
import { V9_SEED } from '../../src/domain/fixture.ts';
import type { BookingRow } from '../../src/domain/booking.ts';
import type { Store } from '../../src/store/db.ts';

let s: Scratch;
afterEach(() => s?.cleanup());
const DAY = 86_400_000;
const POST = V9_SEED.posts.wangMahjong; // 王阿姨's seeded post

const submit = (sc: Scratch, author: string, b: BookingRow, body: Record<string, unknown>, now: Date) =>
  submitReview(sc.store, { authorId: author, bookingId: b.id, parse: () => parseReviewBody({ client_id: uuid4(), ...body }), now });
const appeal = (store: Store, who: string, kind: string, target: string, now: Date) =>
  fileAppeal(store, { appellantId: who, body: { client_id: uuid4(), target_kind: kind, target_id: target, statement: '请重新考虑这个决定（虚构）' }, now });
const appealDecide = (store: Store, mod: string, id: string, decision: 'upheld' | 'reversed', now: Date) => {
  const v = row<{ version: number }>(store, 'SELECT version FROM appeals WHERE id = ?', id)!.version;
  return decideAppeal(store, { mod, appealId: id, parse: () => parseAppealDecideBody({ expected_version: v, decision }), now });
};
const postVersion = (store: Store) => row<{ version: number }>(store, 'SELECT version FROM community_posts WHERE id = ?', POST)!.version;
/** A moderator decision on 王阿姨's post (a report first puts it in the queue). */
function modOnPost(store: Store, mod: string, action: 'remove' | 'restore', now: Date) {
  if (action === 'remove') expect(fileContentReport({ store, caller: 'p-zhou', now }, { clientId: uuid4(), kind: 'post', id: POST, category: 'spam' }, true).ok).toBe(true);
  const parsed = parseDecide({ expected_version: postVersion(store), action, ...(action === 'remove' ? { reason_code: 'other' } : {}), expected_viewer: H[mod] });
  expect(parsed.ok).toBe(true);
  const r = decideContent({ store, caller: mod, now }, 'post', POST, (parsed as { v: Parameters<typeof decideContent>[3] }).v);
  expect(r).toMatchObject({ ok: true });
  return row<{ id: string }>(store, 'SELECT id FROM content_decisions WHERE target_post_id = ? ORDER BY created_at DESC, id DESC LIMIT 1', POST)!.id;
}
/** A held client review by 王阿姨, rejected by p-moderator-2: returns the review and decision ids. */
function removedReview(sc: Scratch, b: BookingRow) {
  const r = submit(sc, 'p-wang', b, { stars: 1, tags: [], text: '小陈的住址在某某路（虚构）' }, atE(b, 60));
  const review = (r as { reviewId: string }).reviewId;
  expect(decideReview(sc.store, { mod: 'p-moderator-2', reviewId: review, parse: () => parseReviewDecideBody({ expected_version: 1, action: 'reject_held', reason_code: 'private_information' }), now: atE(b, 70) })).toMatchObject({ ok: true, status: 'removed' });
  return { review, decision: row<{ id: string }>(sc.store, 'SELECT id FROM review_decisions WHERE review_id = ?', review)!.id };
}
const G3 = (store: Store, who: string, now: Date) => eligibleAppeals(store, who, now);

describe('Q1: one eligibility predicate for fileAppeal, G2 and G3', () => {
  it('a content removal is eligible; a later restore makes it ineligible everywhere, even after it was discovered', () => {
    s = scratchStore();
    const t0 = new Date('2026-11-25T02:00:00.000Z');
    const d = modOnPost(s.store, 'p-moderator-2', 'remove', t0);
    const listed = G3(s.store, 'p-wang', new Date(t0.getTime() + 60_000));
    expect(listed).toEqual([
      { target_kind: 'content_decision', target_id: d, content_kind: 'post', reason_code: 'other', decided_at: expect.any(String), appeal_deadline: expect.any(String), appealable: true, appeal: null },
    ]);
    // Eligibility changes between discovery and submission: a moderator restores the post.
    modOnPost(s.store, 'p-moderator-2', 'restore', new Date(t0.getTime() + 120_000));
    const before = n(s.store, 'appeals');
    expect(appeal(s.store, 'p-wang', 'content_decision', d, new Date(t0.getTime() + 180_000))).toMatchObject({ ok: false, error: 'invalid_transition' });
    expect(n(s.store, 'appeals')).toBe(before);
    expect(G3(s.store, 'p-wang', new Date(t0.getTime() + 180_000))).toEqual([]);
  });

  it('a superseded removal is ineligible; the re-removal that superseded it is the eligible one', () => {
    s = scratchStore();
    const t0 = new Date('2026-11-25T02:00:00.000Z');
    const first = modOnPost(s.store, 'p-moderator-2', 'remove', t0);
    modOnPost(s.store, 'p-moderator-2', 'restore', new Date(t0.getTime() + 60_000));
    const second = modOnPost(s.store, 'p-moderator', 'remove', new Date(t0.getTime() + 120_000));
    const at = new Date(t0.getTime() + 180_000);
    expect(G3(s.store, 'p-wang', at).map((x) => [x.target_id, x.appealable])).toEqual([[second, true]]);
    expect(appealEligibility(s.store, 'p-wang', 'content_decision', first, at.getTime())).toMatchObject({ ok: false, error: 'invalid_transition' });
    expect(appeal(s.store, 'p-wang', 'content_decision', first, at)).toMatchObject({ ok: false, error: 'invalid_transition' });
    expect(appeal(s.store, 'p-wang', 'content_decision', second, at)).toMatchObject({ ok: true });
  });

  it('expired deadline, unrelated author and duplicate appeal agree across the three paths', () => {
    s = scratchStore();
    const t0 = new Date('2026-11-25T02:00:00.000Z');
    const d = modOnPost(s.store, 'p-moderator-2', 'remove', t0);
    // Unrelated author: nothing listed, indistinguishable from unknown on submission.
    expect(G3(s.store, 'p-zhou', t0)).toEqual([]);
    expect(appeal(s.store, 'p-zhou', 'content_decision', d, t0)).toMatchObject({ ok: false, error: 'not_found' });
    // Expired: not listed (no appeal exists), refused on submission.
    const late = new Date(t0.getTime() + 15 * DAY);
    expect(G3(s.store, 'p-wang', late)).toEqual([]);
    expect(appealEligibility(s.store, 'p-wang', 'content_decision', d, late.getTime())).toMatchObject({ ok: false, error: 'appeal_window_closed' });
    // Duplicate: after one appeal the item stays listed with that appeal and is no longer appealable.
    const a = appeal(s.store, 'p-wang', 'content_decision', d, new Date(t0.getTime() + DAY));
    expect(a).toMatchObject({ ok: true });
    const listed = G3(s.store, 'p-wang', new Date(t0.getTime() + DAY));
    expect(listed).toMatchObject([{ target_id: d, appealable: false, appeal: { id: (a as { appealId: string }).appealId, status: 'pending', outcome: null } }]);
    expect(appeal(s.store, 'p-wang', 'content_decision', d, new Date(t0.getTime() + DAY))).toMatchObject({ ok: false, error: 'appeal_exists' });
  });

  it('G2: the review author sees the removal through the predicate; an overturned removal is no longer appealable', () => {
    s = scratchStore();
    const b = closedSelf(s.store);
    const { review, decision } = removedReview(s, b);
    const v = reviewViewFor(s.store, 'p-wang', b.id, atE(b, 80))!;
    expect(v.own).toMatchObject({ id: review, status: 'removed', removal: { decision_id: decision, reason_code: 'private_information', appealable: true, appeal: null } });
    expect(Object.keys(v.own!.removal!).sort()).toEqual(['appeal', 'appeal_deadline', 'appealable', 'decision_id', 'reason_code']);
    expect(G3(s.store, 'p-wang', atE(b, 80))).toMatchObject([{ target_kind: 'review_decision', target_id: decision, content_kind: 'review', appealable: true }]);
    // The companion (not the author) never sees the removal or its decision.
    expect(JSON.stringify(reviewViewFor(s.store, 'p-chen', b.id, atE(b, 80))!)).not.toContain(decision);
    expect(G3(s.store, 'p-chen', atE(b, 80))).toEqual([]);
  });

  it('an overturned (restored) review removal is no longer shown or appealable; the listing keeps the decided appeal', () => {
    s = scratchStore();
    const b = closedSelf(s.store);
    const r = submit(s, 'p-wang', b, { stars: 5, tags: ['punctual'], text: null }, atE(b, 60)) as { reviewId: string };
    submit(s, 'p-chen', b, { stars: 4, tags: ['welcoming'], text: null }, atE(b, 61));
    expect(reportReview(s.store, { reporterId: 'p-chen', reviewId: r.reviewId, parse: () => parseReviewReportBody({ client_id: uuid4(), reason: 'not_about_visit' }), now: atE(b, 62) })).toMatchObject({ ok: true });
    const ver = row<{ version: number }>(s.store, 'SELECT version FROM booking_reviews WHERE id = ?', r.reviewId)!.version;
    expect(decideReview(s.store, { mod: 'p-moderator', reviewId: r.reviewId, parse: () => parseReviewDecideBody({ expected_version: ver, action: 'remove', reason_code: 'not_about_visit' }), now: atE(b, 70) })).toMatchObject({ ok: true });
    const decision = row<{ id: string }>(s.store, "SELECT id FROM review_decisions WHERE review_id = ? AND action = 'remove'", r.reviewId)!.id;
    expect(reviewViewFor(s.store, 'p-wang', b.id, atE(b, 75))!.own!.removal).toMatchObject({ decision_id: decision, appealable: true });
    const a = appeal(s.store, 'p-wang', 'review_decision', decision, atE(b, 80)) as { appealId: string };
    expect(appealDecide(s.store, 'p-moderator-2', a.appealId, 'reversed', atE(b, 90))).toMatchObject({ ok: true, outcome: 'reversed' });
    const after = reviewViewFor(s.store, 'p-wang', b.id, atE(b, 100))!;
    expect(after.own).toMatchObject({ status: 'published' });
    expect(after.own!.removal).toBeUndefined();
    expect(appealEligibility(s.store, 'p-wang', 'review_decision', decision, atE(b, 100).getTime())).toMatchObject({ ok: false, error: 'appeal_exists' });
    expect(G3(s.store, 'p-wang', atE(b, 100))).toMatchObject([{ target_id: decision, appealable: false, appeal: { id: a.appealId, status: 'decided', outcome: 'reversed' } }]);
  });

  it('table: for every state, G2 appealable = G3 appealable = the fileAppeal outcome', () => {
    s = scratchStore();
    const b = closedSelf(s.store);
    const { decision } = removedReview(s, b);
    const cases: [string, Date][] = [
      ['in window', atE(b, 80)],
      ['after the deadline', new Date(atE(b, 70).getTime() + 14 * DAY + 60_000)],
    ];
    for (const [, at] of cases) {
      const g2 = reviewViewFor(s.store, 'p-wang', b.id, at)!.own!.removal?.appealable ?? false;
      const g3 = G3(s.store, 'p-wang', at).find((x) => x.target_id === decision)?.appealable ?? false;
      const eligible = appealEligibility(s.store, 'p-wang', 'review_decision', decision, at.getTime()).ok;
      expect([g2, g3]).toEqual([eligible, eligible]);
    }
    // And submission agrees with the predicate at its own time.
    expect(appeal(s.store, 'p-wang', 'review_decision', decision, cases[1]![1])).toMatchObject({ ok: false, error: 'appeal_window_closed' });
    expect(appeal(s.store, 'p-wang', 'review_decision', decision, cases[0]![1])).toMatchObject({ ok: true });
  });

  it('enforcement appeals keep §Q.6: an expired action is still appealable within 14 days (unchanged)', () => {
    s = scratchStore();
    const b = confirmedSelf(s.store);
    toAwaiting(s.store, b);
    incidentBy(s.store, 'p-wang', b, 'safety_concern', 'urgent', atS(b, 100));
    const a = row<{ id: string; ends_at: string }>(s.store, "SELECT id, ends_at FROM enforcement_actions WHERE subject_account_id = 'p-chen'")!;
    const after = new Date(Date.parse(a.ends_at) + 60_000);
    expect(appealEligibility(s.store, 'p-chen', 'enforcement', a.id, after.getTime())).toMatchObject({ ok: true });
  });
});

describe('G1: the review id for the subject companion only', () => {
  it('present for the companion after release; absent before release, for the client and for anyone else', () => {
    s = scratchStore();
    const b = closedSelf(s.store);
    const r = submit(s, 'p-wang', b, { stars: 5, tags: ['punctual'], text: null }, atE(b, 60)) as { reviewId: string };
    expect(reviewViewFor(s.store, 'p-chen', b.id, atE(b, 60))!.counterpart).toEqual({ submitted: false });
    submit(s, 'p-chen', b, { stars: 4, tags: ['welcoming'], text: null }, atE(b, 61));
    const cv = reviewViewFor(s.store, 'p-chen', b.id, atE(b, 62))!;
    expect(cv.counterpart.review).toMatchObject({ id: r.reviewId, stars: 5 });
    expect(Object.keys(cv.counterpart.review!).sort()).toEqual(['id', 'month', 'stars', 'tags', 'text']);
    expect(reviewViewFor(s.store, 'p-wang', b.id, atE(b, 62))!.counterpart).toEqual({ submitted: true });
    expect(reviewViewFor(s.store, 'p-zhou', b.id, atE(b, 62))).toBeNull();
    expect(reviewViewFor(s.store, 'p-moderator', b.id, atE(b, 62))).toBeNull();
  });
});

describe('G4: evidence candidates in the moderator item detail', () => {
  /** An enforcement item about 王阿姨 (小陈's routine complaint, closed), then the visit closed. */
  function itemAboutWang(sc: Scratch) {
    const b = confirmedSelf(sc.store);
    toAwaiting(sc.store, b);
    const inc = incidentBy(sc.store, 'p-chen', b, 'conduct_concern', 'routine', atS(b, 100));
    sc.store.db.prepare("UPDATE incidents SET status = 'closed' WHERE id = ?").run(inc);
    const item = row<{ id: string; version: number }>(sc.store, "SELECT id, version FROM enforcement_reviews WHERE subject_account_id = 'p-wang'")!;
    return { b, inc, item };
  }
  const candidates = (sc: Scratch, mod: string, item: string, now: Date) => {
    const v = modEnforcementItem(sc.store, mod, item, now);
    if (typeof v !== 'object' || v === null) throw new Error(String(v));
    return v.evidence_candidates!;
  };

  it('lists exactly the substantiated records about the subject, without text or people, and never in the queue', () => {
    s = scratchStore();
    const { b, inc, item } = itemAboutWang(s);
    const d = modOnPost(s.store, 'p-moderator-2', 'remove', atS(b, 110));
    // p-zhou's own records are never candidates for 王阿姨 (unrelated subject).
    const list = candidates(s, 'p-moderator', item.id, atS(b, 120));
    expect(list.map((c) => [c.kind, c.id]).sort()).toEqual([['content_decision', d], ['incident', inc]].sort());
    for (const c of list) for (const k of Object.keys(c)) expect(['kind', 'id', 'category', 'at', 'target']).toContain(k);
    expect(list.find((c) => c.kind === 'content_decision')).toMatchObject({ category: 'other', target: { kind: 'post', id: POST } });
    const json = JSON.stringify(list);
    for (const leak of ['p-chen', 'p-zhou', 'p-moderator-2', '小陈', '王阿姨']) expect(json).not.toContain(leak);
  });

  it('a held review is not a candidate; the human removal is, exactly as decide would accept it', () => {
    s = scratchStore();
    const { b, item } = itemAboutWang(s);
    const v = row<{ version: number }>(s.store, 'SELECT version FROM visits WHERE booking_id = ?', b.id)!.version;
    expect(confirmVisit(s.store, { actorId: 'p-wang', bookingId: b.id, input: { expectedVersion: v }, now: atE(b, 30) })).toMatchObject({ ok: true });
    const r = submit(s, 'p-wang', b, { stars: 1, tags: [], text: '小陈的住址在某某路（虚构）' }, atE(b, 60)) as { reviewId: string };
    expect(row<{ status: string }>(s.store, 'SELECT status FROM booking_reviews WHERE id = ?', r.reviewId)!.status).toBe('held');
    expect(candidates(s, 'p-moderator', item.id, atE(b, 61)).some((c) => c.kind === 'review')).toBe(false);
    decideReview(s.store, { mod: 'p-moderator-2', reviewId: r.reviewId, parse: () => parseReviewDecideBody({ expected_version: 1, action: 'reject_held', reason_code: 'private_information' }), now: atE(b, 70) });
    expect(candidates(s, 'p-moderator', item.id, atE(b, 71)).filter((c) => c.kind === 'review').map((c) => c.id)).toEqual([r.reviewId]);
    // Parity with decide: the accepted review-evidence conflict rule (reviewInvolved: the booking's people) does not
    // cover the moderator who removed it, so it is listed for p-moderator-2 too, and decide accepts it.
    expect(candidates(s, 'p-moderator-2', item.id, atE(b, 71)).some((c) => c.id === r.reviewId)).toBe(true);
    const ok = decideReviewItem(s.store, {
      mod: 'p-moderator-2',
      itemId: item.id,
      parse: () => parseDecideBody({ expected_version: item.version, decision: 'confirm_suspension', reason_code: 'conduct', evidence_kind: 'review', evidence_id: r.reviewId }),
      now: atE(b, 72),
    });
    expect(ok).toMatchObject({ ok: true });
  });

  it('a candidate invalidated between read and submit is refused at decide; a restored removal disappears', () => {
    s = scratchStore();
    const { b, item } = itemAboutWang(s);
    const d = modOnPost(s.store, 'p-moderator-2', 'remove', atS(b, 110));
    expect(candidates(s, 'p-moderator', item.id, atS(b, 120)).some((c) => c.id === d)).toBe(true);
    modOnPost(s.store, 'p-moderator-2', 'restore', atS(b, 125));
    expect(candidates(s, 'p-moderator', item.id, atS(b, 130)).some((c) => c.id === d)).toBe(false);
    const r = decideReviewItem(s.store, {
      mod: 'p-moderator',
      itemId: item.id,
      parse: () => parseDecideBody({ expected_version: item.version, decision: 'confirm_suspension', reason_code: 'conduct', evidence_kind: 'content_decision', evidence_id: d }),
      now: atS(b, 130),
    });
    expect(r).toMatchObject({ ok: false, error: 'evidence_required' });
    expect(n(s.store, 'enforcement_actions', "kind = 'suspension'")).toBe(0);
  });

  it('a moderator who commented on the post does not see that removal as a candidate (record-specific conflict)', () => {
    s = scratchStore();
    const { b, item } = itemAboutWang(s);
    expect(createComment({ store: s.store, caller: 'p-moderator', now: atS(b, 105) }, POST, { clientId: uuid4(), body: '看起来很热闹（虚构）', parentId: null }, true).ok).toBe(true);
    const d = modOnPost(s.store, 'p-moderator-2', 'remove', atS(b, 110));
    expect(candidates(s, 'p-moderator', item.id, atS(b, 120)).some((c) => c.id === d)).toBe(false);
  });
});

describe('G5 and Q2: the companion reaches an offer and Leave from any entry point', () => {
  const planBody = () => ({ client_id: uuid4(), recipient_id: 'r-li', profile_id: CHEN_PROFILE, category: 'chat', weekday: 1, start_hm: '15:00', duration_min: 90, place_type: 'home', max_instances: 4 });
  const newPlanAndOffer = (store: Store) => {
    const p = createPlan(store, { viewerId: 'p-li-daughter', body: planBody(), now: NOW }) as { ok: true; planId: string };
    const v = row<{ version: number }>(store, 'SELECT version FROM recurring_plans WHERE id = ?', p.planId)!.version;
    const o = offerNext(store, { viewerId: 'p-li-daughter', planId: p.planId, body: { client_id: uuid4(), expected_version: v, area_code: 'bj-xicheng' }, now: NOW }) as { ok: true; proposalId: string };
    expect(o.ok).toBe(true);
    return { planId: p.planId, proposalId: o.proposalId };
  };

  it('G5: the companion notice targets the proposal with the opaque plan reference only while the plan is active', () => {
    s = scratchStore();
    const { planId, proposalId } = newPlanAndOffer(s.store);
    const item = visibleAccountNotices(s.store, 'p-chen', NOW).find((x) => x.item.kind === 'recurring_offer')!.item;
    expect(item.target).toEqual({ route: 'recurring_offer', proposal_id: proposalId, plan_ref: planId });
    expect(item.detail).toEqual({});
    // Nobody else sees it (the owner gets no recurring_offer notice; another account none at all).
    expect(visibleAccountNotices(s.store, 'p-li-daughter', NOW).some((x) => x.item.kind === 'recurring_offer')).toBe(false);
    expect(visibleAccountNotices(s.store, 'p-zhou', NOW)).toEqual([]);
    const v = row<{ version: number }>(s.store, 'SELECT version FROM recurring_plans WHERE id = ?', planId)!.version;
    expect(endPlan(s.store, { viewerId: 'p-li-daughter', planId, body: { expected_version: v }, now: NOW })).toMatchObject({ ok: true });
    const after = visibleAccountNotices(s.store, 'p-chen', NOW).find((x) => x.item.kind === 'recurring_offer')!.item;
    expect(after.target).toEqual({ route: 'recurring_offer', proposal_id: proposalId, plan_ref: null });
    // The owner's own plan notices still target the plan.
    for (const x of visibleAccountNotices(s.store, 'p-li-daughter', NOW).filter((y) => y.item.kind.startsWith('recurring_'))) expect(x.item.target).toEqual({ route: 'recurring_plan', id: planId });
  });

  it('Q2 store: only the companion, only active plans, only { proposal_id, plan_ref }', () => {
    s = scratchStore();
    const { planId, proposalId } = newPlanAndOffer(s.store);
    expect(companionOffers(s.store, 'p-chen')).toEqual([{ proposal_id: proposalId, plan_ref: planId }]);
    for (const other of ['p-li-daughter', 'p-wang', 'p-zhou', 'p-moderator', 'p-community']) expect(companionOffers(s.store, other)).toEqual([]);
    const v = row<{ version: number }>(s.store, 'SELECT version FROM recurring_plans WHERE id = ?', planId)!.version;
    endPlan(s.store, { viewerId: 'p-li-daughter', planId, body: { expected_version: v }, now: NOW });
    expect(companionOffers(s.store, 'p-chen')).toEqual([]);
  });

  it('Q2 HTTP: GET /api/recurring-plans/offers, Leave through the existing route, and adversarial callers', async () => {
    const t = makeBookingApp();
    const { planId, proposalId } = newPlanAndOffer(t.store);
    const chen = await as10(t, 'p-chen');
    const r = await get(chen.c, '/api/recurring-plans/offers');
    expect(r).toEqual({ status: 200, body: { viewer: H['p-chen'], offers: [{ proposal_id: proposalId, plan_ref: planId }] } });
    const raw = JSON.stringify(r.body);
    for (const leak of ['r-li', '李奶奶', '李女士', 'p-li-daughter', '15:00', 'weekday', 'max_instances', 'home']) expect(raw).not.toContain(leak);
    expect((await get(chen.c, '/api/recurring-plans/offers?x=1')).status).toBe(400);
    expect((await json(await client(t.app).get('/api/recurring-plans/offers'))).status).toBe(401);
    for (const p of ['p-li-daughter', 'p-zhou', 'p-moderator']) {
      const u = await as10(t, p);
      expect((await get(u.c, '/api/recurring-plans/offers')).body.offers).toEqual([]);
      if (p !== 'p-li-daughter') expect((await w(u, 'POST', `/api/recurring-plans/${planId}/leave`)).status).toBe(404);
    }
    // The plan detail stays owner-only for the companion.
    expect((await get(chen.c, `/api/recurring-plans/${planId}`)).status).toBe(404);
    expect((await w(chen, 'POST', `/api/recurring-plans/${planId}/leave`)).status).toBe(200);
    expect(row<{ status: string }>(t.store, 'SELECT status FROM recurring_plans WHERE id = ?', planId)!.status).toBe('ended');
    expect((await get(chen.c, '/api/recurring-plans/offers')).body.offers).toEqual([]);
  });
});

describe('G3 HTTP and Q3', () => {
  it('GET /api/appeals/eligible: own items only, strict keys, 401 without a session, 400 with a query', async () => {
    const t = makeBookingApp();
    const d = modOnPost(t.store, 'p-moderator-2', 'remove', NOW);
    const wang = await as10(t, 'p-wang');
    const r = await get(wang.c, '/api/appeals/eligible');
    expect(r.status).toBe(200);
    const items = r.body.items as Record<string, unknown>[];
    expect(items.map((x) => x.target_id)).toEqual([d]);
    expect(Object.keys(items[0]!).sort()).toEqual(['appeal', 'appeal_deadline', 'appealable', 'content_kind', 'decided_at', 'reason_code', 'target_id', 'target_kind']);
    expect(JSON.stringify(r.body)).not.toContain('p-moderator-2');
    expect((await get((await as10(t, 'p-zhou')).c, '/api/appeals/eligible')).body.items).toEqual([]);
    expect((await get(wang.c, '/api/appeals/eligible?all=1')).status).toBe(400);
    expect((await json(await client(t.app).get('/api/appeals/eligible'))).status).toBe(401);
    // Submitting a listed item through the accepted route works once.
    expect((await w(wang, 'POST', '/api/appeals', { client_id: uuid4(), target_kind: 'content_decision', target_id: d, statement: '请重新考虑（虚构）' })).status).toBe(201);
  });

  it('Q3: an OPS clear while a human suspension is active reports still_restricted and lifts nothing else', async () => {
    const t = makeBookingApp();
    const b = confirmedSelf(t.store);
    toAwaiting(t.store, b);
    const inc = incidentBy(t.store, 'p-chen', b, 'conduct_concern', 'routine', atS(b, 100));
    t.store.db.prepare("UPDATE incidents SET status = 'closed' WHERE id = ?").run(inc);
    const item = row<{ id: string; version: number }>(t.store, "SELECT id, version FROM enforcement_reviews WHERE subject_account_id = 'p-wang'")!;
    const sus = decideReviewItem(t.store, {
      mod: 'p-moderator',
      itemId: item.id,
      parse: () => parseDecideBody({ expected_version: item.version, decision: 'confirm_suspension', reason_code: 'conduct', evidence_kind: 'incident', evidence_id: inc }),
      now: atS(b, 110),
    });
    expect(sus).toMatchObject({ ok: true });
    t.set(atS(b, 120));
    const op = await operatorOnly(t);
    const r = await json(await op.post('/api/ops/account-status', { personaId: 'p-wang', status: 'active' }));
    expect(r).toEqual({ status: 200, body: { ok: true, personaId: 'p-wang', status: 'restricted', still_restricted: true } });
    expect(n(t.store, 'enforcement_lifts')).toBe(0);
  });
});
