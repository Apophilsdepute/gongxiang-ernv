// M10 Batch 2 (AUTH-M10-B2; plan §C.1, §C.2, §Q.1, §Q.2; D-M10-B2-1): favorites, rebook and recurring plans with
// individually consented instances under the accepted M05 one-live-direct-request rule. Scratch databases only.
import { afterEach, describe, expect, it } from 'vitest';
import { closedManaged, n, row, rows, scratchStore, type Scratch, uuid4 } from '../support/m10.ts';
import { acceptProposal } from '../../src/store/proposals.ts';
import { createPlan, endPlan, getPlan, leavePlan, listFavorites, offerNext, rebook, rebookPrefill, setFavorite, skipNext } from '../../src/store/repeat.ts';
import { CHEN_PROFILE, NOW } from '../support/bookings.ts';

let s: Scratch;
afterEach(() => s?.cleanup());

const planBody = (o: Record<string, unknown> = {}) => ({
  client_id: uuid4(),
  recipient_id: 'r-li',
  profile_id: CHEN_PROFILE,
  category: 'chat',
  weekday: 1,
  start_hm: '15:00',
  duration_min: 90,
  place_type: 'home',
  max_instances: 4,
  ...o,
});
const version = (sc: Scratch, id: string) => row<{ version: number }>(sc.store, 'SELECT version FROM recurring_plans WHERE id = ?', id)!.version;
const offer = (sc: Scratch, planId: string, now: Date, o: Record<string, unknown> = {}) =>
  offerNext(sc.store, { viewerId: 'p-li-daughter', planId, body: { client_id: uuid4(), expected_version: version(sc, planId), area_code: 'bj-xicheng', ...o }, now });
const newPlan = (sc: Scratch, o: Record<string, unknown> = {}) => {
  const r = createPlan(sc.store, { viewerId: 'p-li-daughter', body: planBody(o), now: NOW });
  if (!r.ok) throw new Error(JSON.stringify(r));
  return r.planId;
};
const proposalStatus = (sc: Scratch, id: string) => row<{ status: string }>(sc.store, 'SELECT status FROM proposals WHERE id = ?', id)!.status;
const AFTER = new Date('2026-12-22T00:00:00Z'); // after the closed booking's visit
const liveFor = (sc: Scratch) => n(sc.store, 'proposals', "recipient_id = 'r-li' AND status IN ('open', 'agreed')");

describe('recurring plans (§C.2, §Q.2)', () => {
  it('offers one individually consented instance; the companion is told only that an offer exists', () => {
    s = scratchStore();
    const id = newPlan(s);
    const r = offer(s, id, NOW);
    expect(r).toMatchObject({ ok: true });
    const pid = (r as { proposalId: string }).proposalId;
    expect(proposalStatus(s, pid)).toBe('open'); // consent is never inherited: a fresh open proposal
    expect(n(s.store, 'bookings', 'proposal_id = ?', pid)).toBe(0); // no automatic booking or payment
    const notice = row<{ kind: string; plan_id: string | null; booking_id: string | null }>(s.store, "SELECT kind, plan_id, booking_id FROM account_notices WHERE recipient_account_id = 'p-chen'");
    expect(notice).toMatchObject({ kind: 'recurring_offer', booking_id: null });
  });

  it('D-M10-B2-1: the next offer is refused with an actionable reason while the previous proposal is live', () => {
    s = scratchStore();
    const id = newPlan(s);
    const first = offer(s, id, NOW) as { proposalId: string };
    const before = n(s.store, 'proposals');
    expect(offer(s, id, NOW)).toMatchObject({ ok: false, error: 'offer_not_yet_available', reason: 'previous_offer_live' });
    expect(n(s.store, 'proposals')).toBe(before);
    // Agreed is still live under the M05 rule until its start.
    expect(acceptProposal(s.store, { actorId: 'p-chen', proposalId: first.proposalId, input: { expectedRevision: 1 }, now: NOW }).ok).toBe(true);
    expect(offer(s, id, NOW)).toMatchObject({ ok: false, error: 'offer_not_yet_available', reason: 'previous_offer_live' });
    expect(liveFor(s)).toBe(1);
  });

  it('after the slot start an expired open offer is lapsed atomically before the next one is created (never two live)', () => {
    s = scratchStore();
    const id = newPlan(s);
    const first = offer(s, id, NOW) as { proposalId: string };
    const later = new Date('2026-12-21T08:00:00Z'); // Mon 12-21 16:00 Beijing: past the first slot's start
    const r = offer(s, id, later);
    expect(r).toMatchObject({ ok: true });
    expect(proposalStatus(s, first.proposalId)).toBe('lapsed');
    expect(liveFor(s)).toBe(1);
    const slots = rows<{ slot_date: string }>(s.store, 'SELECT slot_date FROM recurring_instances WHERE plan_id = ? ORDER BY seq', id).map((x) => x.slot_date);
    expect(slots).toEqual(['2026-12-07', '2026-12-28']);
  });

  it('a request outside the plan for the same pair blocks the offer with live_request_exists', () => {
    s = scratchStore();
    const b = closedManaged(s.store);
    const id = newPlan(s);
    const rb = rebook(s.store, { viewerId: 'p-li-daughter', bookingId: b.id, body: { start_local: '2027-01-04T15:00', duration_min: 90, price_fen: 9000, area_code: 'bj-xicheng' }, now: AFTER });
    expect(rb).toMatchObject({ ok: true });
    expect(offer(s, id, AFTER)).toMatchObject({ ok: false, error: 'offer_not_yet_available', reason: 'live_request_exists' });
  });

  it('stale version and replay; skip advances the slot without a proposal', () => {
    s = scratchStore();
    const id = newPlan(s);
    const v = version(s, id);
    const key = uuid4();
    const a = offerNext(s.store, { viewerId: 'p-li-daughter', planId: id, body: { client_id: key, expected_version: v, area_code: 'bj-xicheng' }, now: NOW });
    const replay = offerNext(s.store, { viewerId: 'p-li-daughter', planId: id, body: { client_id: key, expected_version: v, area_code: 'bj-xicheng' }, now: NOW });
    expect(replay).toMatchObject({ ok: true, replay: true, proposalId: (a as { proposalId: string }).proposalId });
    expect(offerNext(s.store, { viewerId: 'p-li-daughter', planId: id, body: { client_id: uuid4(), expected_version: v, area_code: 'bj-xicheng' }, now: NOW })).toMatchObject({ ok: false, error: 'stale_version' });
    const s2 = scratchStore();
    try {
      const id2 = newPlan(s2);
      const sk = skipNext(s2.store, { viewerId: 'p-li-daughter', planId: id2, body: { client_id: uuid4(), expected_version: version(s2, id2) }, now: NOW });
      expect(sk).toMatchObject({ ok: true, slotDate: '2026-12-07' });
      expect(n(s2.store, 'proposals', "recipient_id = 'r-li'")).toBe(0);
    } finally {
      s2.cleanup();
    }
  });

  it('ending the plan withdraws only an open offer; an agreed proposal is never touched', () => {
    s = scratchStore();
    const id = newPlan(s);
    const p1 = offer(s, id, NOW) as { proposalId: string };
    expect(endPlan(s.store, { viewerId: 'p-li-daughter', planId: id, body: { expected_version: version(s, id) }, now: NOW })).toEqual({ ok: true, status: 'ended' });
    expect(proposalStatus(s, p1.proposalId)).toBe('withdrawn');
    const s2 = scratchStore();
    try {
      const id2 = newPlan(s2);
      const p2 = offer(s2, id2, NOW) as { proposalId: string };
      acceptProposal(s2.store, { actorId: 'p-chen', proposalId: p2.proposalId, input: { expectedRevision: 1 }, now: NOW });
      expect(endPlan(s2.store, { viewerId: 'p-li-daughter', planId: id2, body: { expected_version: version(s2, id2) }, now: NOW }).ok).toBe(true);
      expect(proposalStatus(s2, p2.proposalId)).toBe('agreed');
      expect(offer(s2, id2, NOW)).toMatchObject({ ok: false, error: 'plan_ended' });
    } finally {
      s2.cleanup();
    }
  });

  it('companion leave: anyone else gets 404; the response carries no plan data; the owner is told', () => {
    s = scratchStore();
    const id = newPlan(s);
    offer(s, id, NOW);
    expect(leavePlan(s.store, { viewerId: 'p-zhou', planId: id, body: {}, now: NOW })).toMatchObject({ ok: false, error: 'not_found' });
    expect(leavePlan(s.store, { viewerId: 'p-wang', planId: id, body: {}, now: NOW })).toMatchObject({ ok: false, error: 'not_found' });
    expect(leavePlan(s.store, { viewerId: 'p-chen', planId: id, body: { why: 'x' }, now: NOW })).toMatchObject({ ok: false, error: 'invalid_body' });
    expect(leavePlan(s.store, { viewerId: 'p-chen', planId: id, body: {}, now: NOW })).toEqual({ ok: true });
    expect(row(s.store, 'SELECT status, ended_by, ended_reason FROM recurring_plans WHERE id = ?', id)).toEqual({ status: 'ended', ended_by: 'companion', ended_reason: 'companion_left' });
    expect(n(s.store, 'account_notices', "recipient_account_id = 'p-li-daughter' AND kind = 'recurring_companion_left'")).toBe(1);
    expect(n(s.store, 'proposals', "recipient_id = 'r-li' AND status = 'open'")).toBe(0);
  });

  it('only the owner reads the plan; a non-authorized account and a schedule outside availability are refused', () => {
    s = scratchStore();
    const id = newPlan(s);
    expect(getPlan(s.store, 'p-wang', id, NOW)).toMatchObject({ ok: false, error: 'not_found' });
    expect(getPlan(s.store, 'p-chen', id, NOW)).toMatchObject({ ok: false, error: 'not_found' });
    expect(createPlan(s.store, { viewerId: 'p-wang', body: planBody(), now: NOW })).toMatchObject({ ok: false, error: 'not_found' });
    expect(createPlan(s.store, { viewerId: 'p-li-daughter', body: planBody({ start_hm: '21:00' }), now: NOW })).toMatchObject({ ok: false, error: 'schedule_out_of_range' });
  });
});

describe('favorites (§Q.1)', () => {
  it('self favorites: idempotent add and remove; re-adding inserts a new row (tombstones never updated)', () => {
    s = scratchStore();
    const on = () => setFavorite(s.store, { viewerId: 'p-wang', profileId: CHEN_PROFILE, recipientId: null, on: true, now: NOW });
    const off = () => setFavorite(s.store, { viewerId: 'p-wang', profileId: CHEN_PROFILE, recipientId: null, on: false, now: NOW });
    expect(on()).toEqual({ ok: true, favorite: true, noop: false });
    expect(on()).toEqual({ ok: true, favorite: true, noop: true });
    expect((listFavorites(s.store, 'p-wang', null) as { profile_id: string }[]).map((f) => f.profile_id)).toEqual([CHEN_PROFILE]);
    expect(off()).toEqual({ ok: true, favorite: false, noop: false });
    expect(off()).toEqual({ ok: true, favorite: false, noop: true });
    expect(on().ok).toBe(true);
    expect(n(s.store, 'favorites', "owner_account_id = 'p-wang'")).toBe(2);
    expect(n(s.store, 'favorites', "owner_account_id = 'p-wang' AND removed_at IS NULL")).toBe(1);
  });

  it('manager scope needs live authority; another account cannot read or write it', () => {
    s = scratchStore();
    expect(setFavorite(s.store, { viewerId: 'p-li-daughter', profileId: CHEN_PROFILE, recipientId: 'r-li', on: true, now: NOW }).ok).toBe(true);
    expect(setFavorite(s.store, { viewerId: 'p-wang', profileId: CHEN_PROFILE, recipientId: 'r-li', on: true, now: NOW })).toMatchObject({ ok: false, error: 'not_found' });
    expect(listFavorites(s.store, 'p-wang', 'r-li')).toMatchObject({ ok: false, error: 'not_found' });
    expect(setFavorite(s.store, { viewerId: 'p-wang', profileId: 'cp-0000000000000000', recipientId: null, on: true, now: NOW })).toMatchObject({ ok: false, error: 'not_found' });
  });
});

describe('rebook (§C.1)', () => {
  it('prefills structured terms only; creates a linked fresh proposal; a non-party gets 404', () => {
    s = scratchStore();
    const b = closedManaged(s.store);
    const pre = rebookPrefill(s.store, 'p-li-daughter', b.id, AFTER);
    expect(Object.keys(pre).sort()).toEqual(['area_code', 'category', 'duration_min', 'place_type', 'price_fen', 'profile_id', 'recipient_id']);
    expect(rebookPrefill(s.store, 'p-zhou', b.id, AFTER)).toMatchObject({ ok: false, error: 'not_found' });
    const r = rebook(s.store, { viewerId: 'p-li-daughter', bookingId: b.id, body: { start_local: '2027-01-04T15:00', duration_min: 90, price_fen: 9000, area_code: 'bj-xicheng' }, now: AFTER });
    expect(r).toMatchObject({ ok: true });
    const pid = (r as { proposalId: string }).proposalId;
    expect(row(s.store, 'SELECT source_booking_id FROM rebook_links WHERE proposal_id = ?', pid)).toEqual({ source_booking_id: b.id });
    expect(proposalStatus(s, pid)).toBe('open');
    const again = rebook(s.store, { viewerId: 'p-li-daughter', bookingId: b.id, body: { start_local: '2027-01-11T15:00', duration_min: 90, price_fen: 9000, area_code: 'bj-xicheng' }, now: AFTER });
    expect(again).toMatchObject({ ok: false, error: 'offer_not_yet_available', reason: 'live_request_exists' });
  });
});
