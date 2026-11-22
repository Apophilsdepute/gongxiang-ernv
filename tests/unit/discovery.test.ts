// M04 T1: discovery eligibility, expiry, filters and structured-only projections
// (M04_PLAN.md §4, §5, §5.1, §8; OD-M4-3…6, OD-M4-16; AC1, AC4, AC5).
import { describe, expect, it } from 'vitest';
import {
  buildDiscoveryResult,
  canBrowseOrders,
  DISCOVERY_CARD_KEYS,
  type DiscoverableOrder,
  type DiscoveryCandidate,
  type DiscoveryFilter,
  discoverFor,
  discoveryCard,
  discoveryDetail,
  isDiscoverableTo,
  isListable,
  isOwnSide,
  type ListingContext,
  matchesDiscoveryFilter,
  parseDiscoveryFilter,
  scheduleStillOpen,
} from '../../src/domain/discovery.ts';
import { AREA_CODES, emptyOrderFields } from '../../src/domain/orders.ts';
import { ORDER_STATUSES } from '../../src/domain/order-rules.ts';
import type { Actor, ManagerAuth, RecipientRef } from '../../src/domain/recipients.ts';

const req = { phone: 'passed', identity: 'passed' } as const;
const comp = { ...req, student: 'passed', orientation: 'passed' } as const;
const wang: Actor = { id: 'p-wang', age: 73, status: 'active', checks: { ...req } };
const liD: Actor = { id: 'p-li-daughter', age: 45, status: 'active', checks: { ...req } };
const chen: Actor = { id: 'p-chen', age: 21, status: 'active', checks: { ...comp } };
const zhou: Actor = { id: 'p-zhou', age: 22, status: 'active', checks: { ...comp } };
const lin: Actor = { id: 'p-community', age: 30, status: 'active', checks: {} };
const zhao: Actor = { id: 'p-moderator', age: 38, status: 'active', checks: { ...req } };
const rWang: RecipientRef = { id: 'r-wang', self_account_id: 'p-wang' };
const rLi: RecipientRef = { id: 'r-li', self_account_id: null };
const AUTHS: ManagerAuth[] = [{ id: 'ma-li-1', recipient_id: 'r-li', manager_account_id: 'p-li-daughter', status: 'active' }];
const REVOKED: ManagerAuth[] = [{ ...AUTHS[0]!, status: 'revoked' }];

/** 2026-12-01 10:00 Beijing (the e2e clock). */
const NOW = new Date('2026-12-01T02:00:00Z');
const beijing = (local: string) => new Date(Date.parse(`${local}:00Z`) - 8 * 3_600_000);

const SECRET_DESCRIPTION = '我母亲姓张，住在幸福小区，请联系李奶奶的女儿';

function order(over: Partial<DiscoverableOrder> = {}): DiscoverableOrder {
  return {
    ...emptyOrderFields('mahjong'),
    description: SECRET_DESCRIPTION,
    duration_min: 120,
    price_fen: 8000,
    schedule_kind: 'fixed',
    fixed_start: '2026-12-19T10:00',
    place_type: 'public',
    area_code: 'bj-haidian',
    status: 'published',
    requester_account_id: 'p-wang',
    recipient_id: 'r-wang',
    ...over,
  };
}
const flexible = (over: Partial<DiscoverableOrder> = {}) =>
  order({
    category: 'chat',
    schedule_kind: 'flexible',
    fixed_start: null,
    window_from: '2026-12-20',
    window_to: '2026-12-22',
    window_band: 'afternoon',
    place_type: 'home',
    area_code: 'bj-xicheng',
    requester_account_id: 'p-li-daughter',
    recipient_id: 'r-li',
    ...over,
  });
const ctxOf = (o: DiscoverableOrder, over: Partial<ListingContext> = {}): ListingContext => ({
  order: o,
  requester: o.requester_account_id === 'p-wang' ? wang : liD,
  recipient: o.recipient_id === 'r-wang' ? rWang : rLi,
  auths: AUTHS,
  now: NOW,
  reserved: false, // M05 baseline (OD-M5-6): the M04 truth table is for unreserved orders
  ...over,
});

describe('viewer gate (PR-006, PR-022, PR-033)', () => {
  it('only a currently eligible companion may browse orders; requesters, basic members and moderators may not', () => {
    expect(canBrowseOrders(chen)).toBe(true);
    expect(canBrowseOrders(zhou)).toBe(true);
    for (const a of [wang, liD, lin, zhao]) expect(canBrowseOrders(a), a.id).toBe(false);
  });
  it('a restricted, minor or incompletely verified student is refused', () => {
    expect(canBrowseOrders({ ...chen, status: 'restricted' })).toBe(false);
    expect(canBrowseOrders({ ...chen, age: 17 })).toBe(false);
    for (const c of ['phone', 'identity', 'student', 'orientation'] as const) {
      expect(canBrowseOrders({ ...chen, checks: { ...comp, [c]: 'pending' } }), c).toBe(false);
    }
  });
});

describe('isListable: published + requester authority + open schedule (§4 rules 1–3)', () => {
  it('a published, open order of an authorized requester is listable (self and manager)', () => {
    expect(isListable(ctxOf(order()))).toBe(true);
    expect(isListable(ctxOf(flexible()))).toBe(true);
  });
  it('every non-published status is never listable', () => {
    for (const status of ORDER_STATUSES.filter((s) => s !== 'published')) {
      expect(isListable(ctxOf(order({ status }))), status).toBe(false);
    }
  });
  it('OD-9: a revoked manager, a restricted or unverified requester hides the order', () => {
    expect(isListable(ctxOf(flexible(), { auths: REVOKED }))).toBe(false);
    expect(isListable(ctxOf(flexible(), { requester: { ...liD, status: 'restricted' } }))).toBe(false);
    expect(isListable(ctxOf(order(), { requester: { ...wang, checks: { phone: 'passed', identity: 'pending' } } }))).toBe(false);
  });
  it('fails closed when requester or recipient is missing or does not match the order', () => {
    expect(isListable(ctxOf(order(), { requester: undefined }))).toBe(false);
    expect(isListable(ctxOf(order(), { recipient: undefined }))).toBe(false);
    expect(isListable(ctxOf(order(), { requester: liD }))).toBe(false);
    expect(isListable(ctxOf(order(), { recipient: rLi }))).toBe(false);
  });
});

describe('OD-M4-5 expiry (Asia/Shanghai, injected clock)', () => {
  const fixed = order({ fixed_start: '2026-12-19T10:00' });
  it('fixed: open strictly before the start instant, closed at and after it', () => {
    expect(scheduleStillOpen(fixed, beijing('2026-12-19T09:59'))).toBe(true);
    expect(scheduleStillOpen(fixed, beijing('2026-12-19T10:00'))).toBe(false);
    expect(scheduleStillOpen(fixed, beijing('2026-12-19T10:01'))).toBe(false);
    expect(scheduleStillOpen(fixed, new Date('2026-12-19T01:59:59.999Z'))).toBe(true);
  });
  it('flexible afternoon: open on earlier days, on the final day only until 18:00 (exclusive), not midnight', () => {
    const f = flexible({ window_to: '2026-12-22', window_band: 'afternoon' });
    expect(scheduleStillOpen(f, beijing('2026-12-21T23:59'))).toBe(true);
    expect(scheduleStillOpen(f, beijing('2026-12-22T17:59'))).toBe(true);
    expect(scheduleStillOpen(f, beijing('2026-12-22T18:00'))).toBe(false);
    expect(scheduleStillOpen(f, beijing('2026-12-22T23:00'))).toBe(false);
    expect(scheduleStillOpen(f, beijing('2026-12-23T08:00'))).toBe(false);
  });
  it('flexible morning: on the final day only until 12:00 (exclusive)', () => {
    const f = flexible({ window_from: '2026-12-19', window_to: '2026-12-21', window_band: 'morning' });
    expect(scheduleStillOpen(f, beijing('2026-12-21T11:59'))).toBe(true);
    expect(scheduleStillOpen(f, beijing('2026-12-21T12:00'))).toBe(false);
    expect(scheduleStillOpen(f, beijing('2026-12-21T14:00'))).toBe(false);
  });
  it('uses the Beijing date, not the UTC date, near midnight', () => {
    const f = flexible({ window_to: '2026-12-22', window_band: 'afternoon' });
    // 2026-12-22T16:30Z is 2026-12-23 00:30 in Beijing: already the day after the window.
    expect(scheduleStillOpen(f, new Date('2026-12-22T16:30:00Z'))).toBe(false);
    // 2026-12-21T17:00Z is 2026-12-22 01:00 in Beijing: final day, before the band end.
    expect(scheduleStillOpen(f, new Date('2026-12-21T17:00:00Z'))).toBe(true);
  });
  it('incomplete schedules are never open (fail closed)', () => {
    expect(scheduleStillOpen(order({ schedule_kind: null, fixed_start: null }), NOW)).toBe(false);
    expect(scheduleStillOpen(order({ fixed_start: null }), NOW)).toBe(false);
    expect(scheduleStillOpen(flexible({ window_band: null }), NOW)).toBe(false);
    expect(scheduleStillOpen(flexible({ window_to: null }), NOW)).toBe(false);
  });
  it('an expired order is not listable', () => {
    expect(isListable(ctxOf(fixed, { now: beijing('2026-12-19T10:00') }))).toBe(false);
  });
});

describe('own-side exclusion (OD-M4-6) and the full rule', () => {
  it('the requester, the self-recipient and an active manager are on the requesting side', () => {
    expect(isOwnSide(wang, ctxOf(order()))).toBe(true);
    expect(isOwnSide(liD, ctxOf(flexible()))).toBe(true);
    expect(isOwnSide(chen, ctxOf(order()))).toBe(false);
  });
  it('a companion who is also an active manager of the recipient does not see that order', () => {
    const chenManager: ManagerAuth[] = [{ id: 'ma-x', recipient_id: 'r-li', manager_account_id: 'p-chen', status: 'active' }];
    const other = flexible({ requester_account_id: 'p-li-daughter' });
    // Another manager wrote it; chen's own active relation still excludes it.
    expect(isOwnSide(chen, ctxOf(other, { auths: chenManager }))).toBe(true);
    const both = [...AUTHS, ...chenManager];
    expect(isListable(ctxOf(other, { auths: both }))).toBe(true);
    expect(isDiscoverableTo(chen, ctxOf(other, { auths: both }))).toBe(false);
    expect(isDiscoverableTo(zhou, ctxOf(other, { auths: both }))).toBe(true);
  });
  it('isDiscoverableTo = eligible viewer AND listable AND not own-side', () => {
    expect(isDiscoverableTo(chen, ctxOf(order()))).toBe(true);
    expect(isDiscoverableTo({ ...chen, status: 'restricted' }, ctxOf(order()))).toBe(false);
    expect(isDiscoverableTo(chen, ctxOf(order({ status: 'held' })))).toBe(false);
    for (const a of [wang, liD, lin, zhao]) expect(isDiscoverableTo(a, ctxOf(order())), a.id).toBe(false);
  });
});

describe('filters (OD-M4-16: category, area, place, date range only)', () => {
  const ok = (pairs: [string, string][]) => parseDiscoveryFilter(pairs);
  it('accepts the approved keys with catalog values', () => {
    expect(ok([])).toEqual({ ok: true, filter: {} });
    expect(ok([['category', 'mahjong'], ['area', 'bj-haidian'], ['place', 'public'], ['from', '2026-12-19'], ['to', '2026-12-22']])).toEqual({
      ok: true,
      filter: { category: 'mahjong', area: 'bj-haidian', place: 'public', from: '2026-12-19', to: '2026-12-22' },
    });
  });
  it('refuses forged or unknown keys (D2) instead of ignoring them', () => {
    for (const key of ['role', 'status', 'include_held', 'includeDescription', 'persona', 'price', 'duration', 'requester', 'city']) {
      expect(ok([[key, 'x']]), key).toEqual({ ok: false, error: 'invalid_filter', field: key });
    }
  });
  it('refuses repeated keys, empty and out-of-catalog values, invalid dates and from > to', () => {
    expect(ok([['area', 'bj-haidian'], ['area', 'bj-xicheng']])).toMatchObject({ ok: false, field: 'area' });
    expect(ok([['category', '']])).toMatchObject({ ok: false, field: 'category' });
    expect(ok([['category', 'medical_care']])).toMatchObject({ ok: false, field: 'category' });
    expect(ok([['area', 'sh-pudong']])).toMatchObject({ ok: false, field: 'area' });
    expect(ok([['place', 'street']])).toMatchObject({ ok: false, field: 'place' });
    expect(ok([['from', '2026-02-30']])).toMatchObject({ ok: false, field: 'from' });
    expect(ok([['to', '12/22/2026']])).toMatchObject({ ok: false, field: 'to' });
    expect(ok([['from', '2026-12-22'], ['to', '2026-12-19']])).toMatchObject({ ok: false, field: 'to' });
  });
  it('matches category, area, place and an overlapping date range', () => {
    const f = flexible(); // 12-20 → 12-22, chat, home, Xicheng
    const m = (x: DiscoveryFilter) => matchesDiscoveryFilter(f, x);
    expect(m({})).toBe(true);
    expect(m({ category: 'chat', area: 'bj-xicheng', place: 'home' })).toBe(true);
    expect(m({ category: 'mahjong' })).toBe(false);
    expect(m({ area: 'bj-haidian' })).toBe(false);
    expect(m({ place: 'public' })).toBe(false);
    expect(m({ from: '2026-12-22' })).toBe(true);
    expect(m({ to: '2026-12-20' })).toBe(true);
    expect(m({ from: '2026-12-23' })).toBe(false);
    expect(m({ to: '2026-12-19' })).toBe(false);
    expect(matchesDiscoveryFilter(order(), { from: '2026-12-19', to: '2026-12-19' })).toBe(true);
    expect(matchesDiscoveryFilter(order(), { from: '2026-12-20' })).toBe(false);
  });
});

describe('structured-only projections (OD-M4-3, OD-M4-4, AC5)', () => {
  const REF = 'l-0123456789abcdef';
  it('card and C03 detail have exactly the approved keys — no description, ids, names or timestamps', () => {
    for (const view of [discoveryCard(order(), REF), discoveryDetail(order(), REF), discoveryDetail(flexible(), REF)]) {
      expect(Object.keys(view).sort()).toEqual([...DISCOVERY_CARD_KEYS].sort());
      expect(Object.keys(view)).not.toContain('description');
    }
  });
  it('never carries the raw description, requester/recipient ids, or any extra stored field — even when present on the row', () => {
    const row = { ...order(), id: 'o-wang-1', revision: 3, created_at: 'x', approx_area: '北京 · 海淀', recipient_name: '王阿姨' };
    const text = JSON.stringify([discoveryCard(row, REF), discoveryDetail(row, REF)]);
    for (const leak of [SECRET_DESCRIPTION, '我母亲姓张', '幸福小区', '李奶奶', '王阿姨', 'o-wang-1', 'p-wang', 'r-wang', '北京 · 海淀', 'revision', 'created_at']) {
      expect(text, leak).not.toContain(leak);
    }
  });
  it('labels the price as the requester proposal (PR-018) and keeps only the active schedule fields', () => {
    expect(discoveryCard(order(), REF)).toMatchObject({ price_kind: 'requester_proposed', fixed_start: '2026-12-19T10:00', window_from: null, window_band: null });
    expect(discoveryCard(flexible(), REF)).toMatchObject({ fixed_start: null, window_from: '2026-12-20', window_to: '2026-12-22', window_band: 'afternoon' });
  });
});

describe('list = map by construction (PR-020, AC1)', () => {
  const ref = (n: number) => `l-${n.toString(16).padStart(16, '0')}`;
  const candidates: DiscoveryCandidate[] = [
    { ctx: ctxOf(order()), ref: ref(1) },
    { ctx: ctxOf(flexible()), ref: ref(2) },
    { ctx: ctxOf(order({ category: 'reading', area_code: 'bj-chaoyang', fixed_start: '2026-12-20T10:00' })), ref: ref(3) },
    { ctx: ctxOf(flexible({ category: 'park_walk', place_type: 'public', area_code: 'bj-dongcheng', window_from: '2026-12-19', window_to: '2026-12-21', window_band: 'morning' })), ref: ref(4) },
    { ctx: ctxOf(order({ category: 'smartphone', area_code: 'bj-fengtai', fixed_start: '2026-12-22T14:00' })), ref: ref(5) },
    { ctx: ctxOf(order({ status: 'held' })), ref: ref(6) },
    { ctx: ctxOf(order({ status: 'draft' })), ref: ref(7) },
    { ctx: ctxOf(order({ fixed_start: '2026-11-30T10:00' })), ref: ref(8) },
    { ctx: ctxOf(order()), ref: undefined },
    { ctx: ctxOf(order()), ref: 'o-wang-1' },
  ];
  const FILTERS: DiscoveryFilter[] = [{}];
  for (const category of ['mahjong', 'chat', 'reading', 'park_walk', 'smartphone', 'errand'] as const) FILTERS.push({ category });
  for (const area of AREA_CODES) FILTERS.push({ area });
  for (const place of ['home', 'public'] as const) FILTERS.push({ place }, { place, area: 'bj-xicheng' });
  FILTERS.push({ from: '2026-12-21' }, { to: '2026-12-20' }, { from: '2026-12-20', to: '2026-12-20', place: 'public' });

  it('for every filter combination, bucket refs equal item refs and counts sum to the total', () => {
    for (const filter of FILTERS) {
      const r = discoverFor(chen, candidates, filter);
      const bucketRefs = r.areas.flatMap((a) => a.refs).sort();
      expect(bucketRefs, JSON.stringify(filter)).toEqual(r.items.map((c) => c.ref).sort());
      expect(r.areas.reduce((n, a) => n + a.count, 0)).toBe(r.total);
      expect(r.total).toBe(r.items.length);
      expect(r.areas.map((a) => a.area_code)).toEqual([...AREA_CODES]);
      for (const c of r.items) expect(matchesDiscoveryFilter({ ...order(), ...c, description: '' }, filter)).toBe(true);
    }
  });
  it('shows only listable orders with a valid opaque ref, sorted by schedule', () => {
    expect(discoverFor(chen, candidates, {}).items.map((c) => c.ref)).toEqual([ref(4), ref(1), ref(2), ref(3), ref(5)]);
  });
  it('a non-companion gets an empty result even if called directly', () => {
    for (const a of [wang, liD, lin, zhao]) expect(discoverFor(a, candidates, {}).total, a.id).toBe(0);
  });
  it('buildDiscoveryResult never invents positions: bucket entries are only district, count and refs', () => {
    for (const a of buildDiscoveryResult([discoveryCard(order(), ref(1))]).areas) {
      expect(Object.keys(a).sort()).toEqual(['area_code', 'count', 'refs']);
    }
  });
});

describe('M05 T4 (OD-M5-6, B2-D2, B2-IC1): a reserved order is never listable', () => {
  it('reserved=true hides an otherwise listable order from everyone, including C03 detail checks', () => {
    const o = order({});
    expect(isListable(ctxOf(o))).toBe(true);
    expect(isListable(ctxOf(o, { reserved: true }))).toBe(false);
    const chen: Actor = { id: 'p-chen', age: 21, status: 'active', checks: { phone: 'passed', identity: 'passed', student: 'passed', orientation: 'passed' } };
    expect(isDiscoverableTo(chen, ctxOf(o))).toBe(true);
    expect(isDiscoverableTo(chen, ctxOf(o, { reserved: true }))).toBe(false);
  });
  it('fails closed when the trusted field is missing or not a boolean (defence in depth)', () => {
    const o = order({});
    const missing = { ...ctxOf(o) } as Partial<ListingContext>;
    delete missing.reserved;
    expect(isListable(missing as ListingContext)).toBe(false);
    expect(isListable({ ...ctxOf(o), reserved: 'false' as unknown as boolean })).toBe(false);
  });
});
