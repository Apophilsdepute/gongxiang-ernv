// M05 T1: pure negotiation domain — terms validators, body parsers, transitions,
// actionability (exit vs progress), expiry, reservation helper and privacy-safe projections
// (M05_PLAN.md §1.1, §3.4, §3.5, §3.6, §9.2–§9.4; OD-M5-3, 4, 5, 6, 8, 9, 10, 11, 12, 14, 17, 18).
import { describe, expect, it } from 'vitest';
import {
  type AcceptanceRow,
  type ActionContext,
  allowedActions,
  applyCounter,
  isProgressBlocked,
  awaitingParty,
  checkAction,
  COMPANION_VIEW_KEYS,
  companionProposalView,
  defaultProfilePrice,
  holdsLiveReservation,
  isExpired,
  isLive,
  MAX_REVISIONS,
  nextAfterAccept,
  nextAfterCounter,
  nextAfterExit,
  nextAfterLapse,
  parseActionBody,
  parseCounterBody,
  parseOrderProposalBody,
  parseProfileProposalBody,
  PROPOSAL_ID_RE,
  type ProposalAction,
  type ProposalRow,
  type ProposalStatus,
  PROPOSAL_STATUSES,
  REQUESTER_VIEW_KEYS,
  requesterProposalView,
  type RevisionRow,
  slotOf,
  startInstant,
  validateOrderTerms,
  validateProfileTerms,
  type Terms,
} from '../../src/domain/negotiation.ts';
import { emptyOrderFields, type OrderFields } from '../../src/domain/orders.ts';
import type { CompanionProfile } from '../../src/domain/companions.ts';

// Beijing 2026-12-01 10:00 (the e2e clock) and helpers.
const at = (local: string) => new Date(Date.parse(`${local}:00Z`) - 8 * 3600_000);
const NOW = at('2026-12-01T10:00');

const order = (o: Partial<OrderFields>): OrderFields => ({ ...emptyOrderFields('chat'), ...o });
// o-wang-1: mahjong, fixed Sat 12-19 10:00, 120 min, ¥80, public, Haidian.
const wang1 = order({
  category: 'mahjong',
  duration_min: 120,
  price_fen: 8000,
  schedule_kind: 'fixed',
  fixed_start: '2026-12-19T10:00',
  place_type: 'public',
  area_code: 'bj-haidian',
});
// o-li-1: chat, flexible 12-20 → 12-22 afternoon (14:00–18:00), 90 min, ¥60, home, Xicheng.
const li1 = order({
  category: 'chat',
  duration_min: 90,
  price_fen: 6000,
  schedule_kind: 'flexible',
  window_from: '2026-12-20',
  window_to: '2026-12-22',
  window_band: 'afternoon',
  place_type: 'home',
  area_code: 'bj-xicheng',
});
// 星河同学 (小周): mahjong, park_walk, chat; Chaoyang, Dongcheng; weekends; ¥50/h.
const xinghe: CompanionProfile = {
  id: 'cp-0000000000000002',
  persona_id: 'p-zhou',
  public_alias: '星河同学',
  headline: 'h',
  activities: ['mahjong', 'park_walk', 'chat'],
  rate_fen: 5000,
  rate_unit: 'per_hour',
  availability: ['weekend_morning', 'weekend_afternoon'],
  service_areas: ['bj-chaoyang', 'bj-dongcheng'],
  listing_status: 'listed',
  updated_at: 'x',
};
const T = (start_local: string, duration_min = 120, price_fen = 8000): Terms => ({ start_local, duration_min, price_fen });

describe('common terms rules', () => {
  it('startInstant is Beijing local time', () => {
    expect(startInstant('2026-12-01T10:00')).toBe(NOW.getTime());
  });
  it('isExpired: start <= now is expired (exclusive)', () => {
    expect(isExpired('2026-12-01T10:00', NOW)).toBe(true);
    expect(isExpired('2026-12-01T10:30', NOW)).toBe(false);
    expect(isExpired('garbage', NOW)).toBe(true); // fail closed
  });
  it('slotOf classifies weekday/weekend × band by Beijing date (Sat 12-19, Mon 12-21)', () => {
    expect(slotOf('2026-12-19T14:00', 120)).toBe('weekend_afternoon');
    expect(slotOf('2026-12-19T09:00', 180)).toBe('weekend_morning');
    expect(slotOf('2026-12-21T14:30', 90)).toBe('weekday_afternoon');
    expect(slotOf('2026-12-19T12:00', 60)).toBeNull(); // between bands
    expect(slotOf('2026-12-19T17:00', 120)).toBeNull(); // ends 19:00 > band end
  });
});

describe('validateOrderTerms (Path A)', () => {
  const ok = (t: Terms, o = wang1, now = NOW) => validateOrderTerms(o, t, now).ok;
  it('fixed order: start must equal the fixed slot; price and duration negotiable', () => {
    expect(ok(T('2026-12-19T10:00', 120, 8000))).toBe(true);
    expect(ok(T('2026-12-19T10:00', 120, 10000))).toBe(true);
    expect(ok(T('2026-12-19T10:00', 90, 8000))).toBe(true);
    expect(ok(T('2026-12-19T10:30', 120, 8000))).toBe(false);
    expect(validateOrderTerms(wang1, T('2026-12-19T11:00'), NOW)).toEqual({
      ok: false,
      error: 'schedule_out_of_range',
      field: 'startLocal',
    });
  });
  it('fixed order: refused once the slot has started (OD-M5-14)', () => {
    expect(ok(T('2026-12-19T10:00'), wang1, at('2026-12-19T10:00'))).toBe(false);
    expect(ok(T('2026-12-19T10:00'), wang1, at('2026-12-19T09:59'))).toBe(true);
  });
  it('flexible order: date in window, start/end inside the band', () => {
    const l = (s: string, d = 90) => ok(T(s, d, 6000), li1);
    expect(l('2026-12-21T14:30')).toBe(true);
    expect(l('2026-12-20T14:00')).toBe(true);
    expect(l('2026-12-22T16:30')).toBe(true); // ends 18:00 exactly
    expect(l('2026-12-22T16:45')).toBe(false); // off grid
    expect(l('2026-12-22T17:00')).toBe(false); // ends 18:30
    expect(l('2026-12-21T13:30')).toBe(false); // before band
    expect(l('2026-12-23T14:30')).toBe(false); // after window
    expect(l('2026-12-19T14:30')).toBe(false); // before window
    expect(l('2026-12-21T14:30', 180)).toBe(true); // 14:30–17:30
    expect(l('2026-12-21T15:30', 180)).toBe(false); // ends 18:30
  });
  it('rejects out-of-catalog duration and price', () => {
    expect(validateOrderTerms(wang1, T('2026-12-19T10:00', 45), NOW)).toMatchObject({ error: 'invalid_field', field: 'durationMin' });
    for (const p of [1900, 50100, 8050, 8000.5, -8000]) {
      expect(validateOrderTerms(wang1, T('2026-12-19T10:00', 120, p), NOW)).toMatchObject({ field: 'priceFen' });
    }
    expect(ok(T('2026-12-19T10:00', 120, 2000))).toBe(true);
    expect(ok(T('2026-12-19T10:00', 120, 50000))).toBe(true);
  });
  it('fails closed for an incomplete order', () => {
    expect(ok(T('2026-12-19T10:00'), order({ category: 'mahjong' }))).toBe(false);
  });
  it('Path A ignores the companion profile areas/activities (OD-M5-17): o-wang-1 is Haidian mahjong', () => {
    // validateOrderTerms takes no profile at all; Haidian is outside 星河同学's areas yet valid.
    expect(wang1.area_code).toBe('bj-haidian');
    expect(xinghe.service_areas).not.toContain('bj-haidian');
    expect(ok(T('2026-12-19T10:00'))).toBe(true);
  });
});

describe('validateProfileTerms (Path B, binding profile constraints)', () => {
  const base = { category: 'mahjong', place_type: 'public', area_code: 'bj-chaoyang' } as const;
  const v = (c: Partial<typeof base> | Record<string, string>, t: Terms, now = NOW) =>
    validateProfileTerms(xinghe, { ...base, ...c } as never, t, now);
  it('accepts the convergence scenario: Sat 12-19 14:00, 120 min, ¥100, Chaoyang, public', () => {
    expect(v({}, T('2026-12-19T14:00', 120, 10000)).ok).toBe(true);
  });
  it('category must be in the profile activities', () => {
    expect(v({ category: 'smartphone' }, T('2026-12-19T14:00'))).toMatchObject({ field: 'category' });
    expect(v({ category: 'errand' }, T('2026-12-19T14:00'))).toMatchObject({ field: 'category' });
  });
  it('area must be in the profile service areas', () => {
    expect(v({ area_code: 'bj-haidian' }, T('2026-12-19T14:00'))).toMatchObject({ field: 'areaCode' });
    expect(v({ area_code: 'bj-nowhere' }, T('2026-12-19T14:00'))).toMatchObject({ field: 'areaCode' });
  });
  it('place type catalog and park_walk ⇒ public', () => {
    expect(v({ place_type: 'office' }, T('2026-12-19T14:00'))).toMatchObject({ field: 'placeType' });
    expect(v({ category: 'park_walk', place_type: 'home' }, T('2026-12-19T09:00', 60))).toMatchObject({ field: 'placeType' });
    expect(v({ category: 'park_walk', place_type: 'public' }, T('2026-12-19T09:00', 60)).ok).toBe(true);
  });
  it('time must fit a band of an available slot (weekend only for 星河同学)', () => {
    expect(v({}, T('2026-12-21T14:00'))).toMatchObject({ error: 'schedule_out_of_range', field: 'startLocal' }); // Monday
    expect(v({}, T('2026-12-19T12:30', 60))).toMatchObject({ field: 'startLocal' }); // between bands
    expect(v({}, T('2026-12-19T17:00', 120))).toMatchObject({ field: 'startLocal' }); // past band end
    expect(v({}, T('2026-12-19T19:30', 60))).toMatchObject({ field: 'startLocal' });
  });
  it('horizon, grid and past starts', () => {
    expect(v({}, T('2026-12-19T14:15'))).toMatchObject({ field: 'startLocal' });
    expect(v({}, T('2026-12-19T14:00'), at('2026-12-19T14:00'))).toMatchObject({ field: 'startLocal' });
    expect(v({}, T('2027-02-06T14:00'))).toMatchObject({ field: 'startLocal' }); // > 60 days
    expect(v({}, T('2026-13-01T14:00'))).toMatchObject({ field: 'startLocal' });
  });
  it('defaultProfilePrice = rate × hours, whole yuan, clamped', () => {
    expect(defaultProfilePrice(5000, 120)).toBe(10000);
    expect(defaultProfilePrice(5000, 90)).toBe(7500);
    expect(defaultProfilePrice(6000, 90)).toBe(9000);
    expect(defaultProfilePrice(2000, 60)).toBe(2000);
    expect(defaultProfilePrice(20000, 180)).toBe(50000);
    expect(defaultProfilePrice(3300, 90)).toBe(5000); // 49.5 → 50 yuan
  });
});

describe('body parsers: strict allowlists, forged keys refused (OD-M5-10)', () => {
  it('order proposal body', () => {
    expect(parseOrderProposalBody({ startLocal: '2026-12-19T10:00', durationMin: 120, priceFen: 8000 })).toEqual({
      ok: true,
      terms: T('2026-12-19T10:00', 120, 8000),
    });
    for (const extra of ['status', 'party', 'reserved', 'agreed', 'actorId', 'note', 'companionId']) {
      expect(parseOrderProposalBody({ startLocal: '2026-12-19T10:00', durationMin: 120, priceFen: 8000, [extra]: 'x' })).toEqual({
        ok: false,
        error: 'invalid_field',
        field: 'body',
      });
    }
    expect(parseOrderProposalBody({ startLocal: '2026-12-19T10:00', durationMin: 120 })).toMatchObject({ field: 'priceFen' });
    expect(parseOrderProposalBody(null)).toMatchObject({ field: 'body' });
    expect(parseOrderProposalBody([1])).toMatchObject({ field: 'body' });
    expect(parseOrderProposalBody({ startLocal: 5, durationMin: 120, priceFen: 8000 })).toMatchObject({ field: 'startLocal' });
    expect(parseOrderProposalBody({ startLocal: '2026-12-19T10:00', durationMin: '120', priceFen: 8000 })).toMatchObject({
      field: 'durationMin',
    });
  });
  it('profile proposal body', () => {
    const b = {
      recipientId: 'r-wang',
      category: 'mahjong',
      placeType: 'public',
      areaCode: 'bj-chaoyang',
      startLocal: '2026-12-19T14:00',
      durationMin: 120,
      priceFen: 10000,
    };
    expect(parseProfileProposalBody(b)).toEqual({
      ok: true,
      recipientId: 'r-wang',
      choice: { category: 'mahjong', place_type: 'public', area_code: 'bj-chaoyang' },
      terms: T('2026-12-19T14:00', 120, 10000),
    });
    expect(parseProfileProposalBody({ ...b, description: 'hi' })).toMatchObject({ field: 'body' });
    expect(parseProfileProposalBody({ ...b, recipientId: 7 })).toMatchObject({ field: 'recipientId' });
    expect(parseProfileProposalBody({ ...b, category: 1 })).toMatchObject({ field: 'category' });
  });
  it('counter body needs expectedRevision and at least one term', () => {
    expect(parseCounterBody({ expectedRevision: 1, priceFen: 10000 })).toEqual({ ok: true, expectedRevision: 1, patch: { price_fen: 10000 } });
    expect(parseCounterBody({ expectedRevision: 1 })).toMatchObject({ field: 'terms' });
    expect(parseCounterBody({ expectedRevision: 0, priceFen: 10000 })).toMatchObject({ field: 'expectedRevision' });
    expect(parseCounterBody({ expectedRevision: '1', priceFen: 10000 })).toMatchObject({ field: 'expectedRevision' });
    expect(parseCounterBody({ expectedRevision: 1, priceFen: 10000, status: 'agreed' })).toMatchObject({ field: 'body' });
  });
  it('action body is exactly {expectedRevision}', () => {
    expect(parseActionBody({ expectedRevision: 3 })).toEqual({ ok: true, expectedRevision: 3 });
    expect(parseActionBody({ expectedRevision: 3, party: 'requester' })).toMatchObject({ field: 'body' });
    expect(parseActionBody({})).toMatchObject({ field: 'expectedRevision' });
    expect(parseActionBody({ expectedRevision: 1.5 })).toMatchObject({ field: 'expectedRevision' });
  });
});

// ---- State machine ---------------------------------------------------------------------

const P = (over: Partial<ProposalRow> = {}): ProposalRow => ({
  id: 'ng-0123456789abcdef',
  origin: 'order',
  order_id: 'o-wang-1',
  order_revision: 3,
  profile_id: null,
  requester_account_id: 'p-wang',
  recipient_id: 'r-wang',
  companion_account_id: 'p-zhou',
  category: 'mahjong',
  place_type: 'public',
  city_code: 'beijing',
  area_code: 'bj-haidian',
  status: 'open',
  close_reason: null,
  current_revision: 1,
  agreed_revision: null,
  reserved: 0,
  created_at: 't',
  updated_at: 't',
  ...over,
});
const R = (n: number, by: 'requester' | 'companion', start = '2026-12-19T10:00', price = 8000): RevisionRow => ({
  proposal_id: 'ng-0123456789abcdef',
  revision_no: n,
  proposed_by: by,
  proposed_by_account: by === 'requester' ? 'p-wang' : 'p-zhou',
  start_local: start,
  duration_min: 120,
  price_fen: price,
  created_at: 't',
});
const A = (n: number, party: 'requester' | 'companion'): AcceptanceRow => ({
  proposal_id: 'ng-0123456789abcdef',
  revision_no: n,
  party,
  account_id: party === 'requester' ? 'p-wang' : 'p-zhou',
  accepted_at: 't',
});
const ctx = (over: Partial<ActionContext> = {}): ActionContext => ({
  proposal: P(),
  current: R(1, 'companion'),
  acceptances: [A(1, 'companion')],
  actorParty: 'requester',
  actorCapable: true,
  counterpartyCapable: true,
  requesterAuthority: true,
  sourceAvailable: true,
  now: NOW,
  ...over,
});

describe('awaitingParty / isLive / reservation helper', () => {
  it('awaiting = the party without an acceptance on the current revision', () => {
    expect(awaitingParty(P(), [A(1, 'companion')])).toBe('requester');
    expect(awaitingParty(P(), [A(1, 'requester')])).toBe('companion');
    // Acceptances of older revisions never count.
    expect(awaitingParty(P({ current_revision: 2 }), [A(1, 'companion'), A(1, 'requester'), A(2, 'companion')])).toBe('requester');
    expect(awaitingParty(P({ status: 'agreed', current_revision: 1, agreed_revision: 1, reserved: 1 }), [A(1, 'companion'), A(1, 'requester')])).toBeNull();
    expect(awaitingParty(P({ status: 'withdrawn' }), [A(1, 'companion')])).toBeNull();
  });
  it('isLive only for open/agreed', () => {
    expect(PROPOSAL_STATUSES.filter((s) => isLive({ status: s }))).toEqual(['open', 'agreed']);
  });
  it('holdsLiveReservation ignores expired or released reservations (§9.4)', () => {
    const reserved = P({ status: 'agreed', agreed_revision: 1, reserved: 1 });
    expect(holdsLiveReservation(reserved, '2026-12-19T10:00', NOW)).toBe(true);
    expect(holdsLiveReservation(reserved, '2026-12-19T10:00', at('2026-12-19T10:00'))).toBe(false);
    expect(holdsLiveReservation(P({ status: 'open', reserved: 1, current_revision: 2 }), '2026-12-19T10:00', NOW)).toBe(true);
    expect(holdsLiveReservation(P({ reserved: 0 }), '2026-12-19T10:00', NOW)).toBe(false);
    expect(holdsLiveReservation(P({ status: 'withdrawn', reserved: 0 }), '2026-12-19T10:00', NOW)).toBe(false);
  });
  it('id format', () => {
    expect(PROPOSAL_ID_RE.test('ng-0123456789abcdef')).toBe(true);
    for (const bad of ['ng-0123456789ABCDEF', 'o-wang-1', 'l-0123456789abcdef', 'ng-0123']) expect(PROPOSAL_ID_RE.test(bad)).toBe(false);
  });
});

describe('next-state builders (§1.1, §9.3: terminal rows clear agreed_revision and reserved)', () => {
  it('counter on open keeps reserved; on agreed reopens and keeps the reservation (T4, T5)', () => {
    expect(nextAfterCounter(P())).toEqual({ status: 'open', current_revision: 2, agreed_revision: null, reserved: 0, reopened: false });
    expect(nextAfterCounter(P({ status: 'agreed', agreed_revision: 1, reserved: 1 }))).toEqual({
      status: 'open',
      current_revision: 2,
      agreed_revision: null,
      reserved: 1,
      reopened: true,
    });
  });
  it('accept: agreed only with both parties on the current revision; order origin reserves (T3)', () => {
    expect(nextAfterAccept(P(), [A(1, 'companion')])).toBeNull();
    expect(nextAfterAccept(P(), [A(1, 'companion'), A(1, 'requester')])).toEqual({ status: 'agreed', agreed_revision: 1, reserved: 1 });
    expect(nextAfterAccept(P({ origin: 'profile', order_id: null, order_revision: null, profile_id: 'cp-x' }), [A(1, 'companion'), A(1, 'requester')])).toEqual({
      status: 'agreed',
      agreed_revision: 1,
      reserved: 0,
    });
    // Old-revision acceptances never produce an agreement.
    expect(nextAfterAccept(P({ current_revision: 2 }), [A(1, 'companion'), A(1, 'requester'), A(2, 'companion')])).toBeNull();
  });
  it('exits and lapses release everything (T6–T9)', () => {
    expect(nextAfterExit('reject')).toEqual({ status: 'rejected', agreed_revision: null, reserved: 0, close_reason: null });
    expect(nextAfterExit('withdraw')).toEqual({ status: 'withdrawn', agreed_revision: null, reserved: 0, close_reason: null });
    expect(nextAfterLapse('expired')).toEqual({ status: 'lapsed', agreed_revision: null, reserved: 0, close_reason: 'expired' });
  });
});

// ---- Exhaustive action availability (§3.4) ----------------------------------------------

type Cond = 'normal' | 'expired' | 'actorIneligible' | 'counterpartyIneligible' | 'noAuthority' | 'sourceGone';
const conds: Cond[] = ['normal', 'expired', 'actorIneligible', 'counterpartyIneligible', 'noAuthority', 'sourceGone'];
const actions: ProposalAction[] = ['counter', 'accept', 'reject', 'withdraw'];

function scenario(status: ProposalStatus, reopened: boolean) {
  if (status === 'agreed') {
    return { proposal: P({ status, agreed_revision: 1, reserved: 1 }), acc: [A(1, 'companion'), A(1, 'requester')] };
  }
  if (status === 'open' && reopened) {
    return { proposal: P({ current_revision: 2, reserved: 1 }), acc: [A(1, 'companion'), A(1, 'requester'), A(2, 'companion')] };
  }
  const terminal = status !== 'open';
  return {
    proposal: P({ status, close_reason: status === 'lapsed' ? 'order_closed' : null, reserved: 0 }),
    acc: [A(1, 'companion')],
  };
}

function build(status: ProposalStatus, reopened: boolean, cond: Cond, actor: 'requester' | 'companion'): ActionContext {
  const s = scenario(status, reopened);
  const cur = s.proposal.current_revision;
  return ctx({
    proposal: s.proposal,
    current: R(cur, 'companion', cond === 'expired' ? '2026-12-01T09:30' : '2026-12-19T10:00'),
    acceptances: s.acc,
    actorParty: actor,
    actorCapable: cond !== 'actorIneligible' && !(cond === 'noAuthority' && actor === 'requester'),
    counterpartyCapable: cond !== 'counterpartyIneligible' && !(cond === 'noAuthority' && actor === 'companion'),
    requesterAuthority: cond !== 'noAuthority',
    sourceAvailable: cond !== 'sourceGone',
  });
}

/** The §3.4 table as an independent oracle. */
function expected(status: ProposalStatus, reopened: boolean, cond: Cond, actor: 'requester' | 'companion', action: ProposalAction): string {
  if (status !== 'open' && status !== 'agreed') return 'invalid_transition';
  // awaiting party: companion proposed the current rev in every scenario → requester awaits (open).
  const awaiting = status === 'open' ? 'requester' : null;
  if (action === 'accept') {
    if (status === 'agreed') return cond === 'expired' ? 'proposal_unavailable' : 'noop';
    if (actor !== awaiting) {
      return cond === 'expired' ? 'proposal_unavailable' : 'noop'; // proposer already accepted current
    }
  }
  if (action === 'reject' && (status !== 'open' || actor !== awaiting)) return 'invalid_transition';
  if (cond === 'expired') return 'proposal_unavailable';
  const exit = action === 'reject' || action === 'withdraw';
  if (exit) return 'ok';
  if (cond === 'actorIneligible' || (cond === 'noAuthority' && actor === 'requester')) {
    return actor === 'requester' ? 'requester_not_eligible' : 'companion_not_eligible';
  }
  if (cond !== 'normal') return 'proposal_unavailable';
  return 'ok';
}

const label = (r: ReturnType<typeof checkAction>) => (r.ok ? (r.noop ? 'noop' : 'ok') : r.error);

describe('checkAction: exhaustive status × reopened × condition × actor × action (§3.4)', () => {
  const statuses: [ProposalStatus, boolean][] = [
    ['open', false],
    ['open', true],
    ['agreed', false],
    ['rejected', false],
    ['withdrawn', false],
    ['lapsed', false],
  ];
  for (const [status, reopened] of statuses) {
    for (const cond of conds) {
      for (const actor of ['requester', 'companion'] as const) {
        for (const action of actions) {
          it(`${status}${reopened ? '(reopened)' : ''} / ${cond} / ${actor} / ${action}`, () => {
            expect(label(checkAction(build(status, reopened, cond, actor), action))).toBe(expected(status, reopened, cond, actor, action));
          });
        }
      }
    }
  }

  it('revision cap refuses a further counter', () => {
    const c = ctx({ proposal: P({ current_revision: MAX_REVISIONS }), current: R(MAX_REVISIONS, 'companion'), acceptances: [A(MAX_REVISIONS, 'companion')] });
    expect(checkAction(c, 'counter')).toEqual({ ok: false, error: 'revision_limit' });
  });

  it('actionability never consults listing: a reserved, undiscoverable order stays negotiable', () => {
    // ActionContext has no listing input at all; sourceAvailable means "order still published at the
    // same revision" (Path A) or "profile public" (Path B), not discoverability.
    const c = build('open', true, 'normal', 'requester');
    expect(checkAction(c, 'accept')).toEqual({ ok: true, noop: false });
    expect(checkAction(c, 'counter')).toEqual({ ok: true, noop: false });
  });

  it('allowedActions lists exactly the actions that would succeed (non-noop)', () => {
    expect(allowedActions(build('open', false, 'normal', 'requester'))).toEqual(['counter', 'accept', 'reject', 'withdraw']);
    expect(allowedActions(build('open', false, 'normal', 'companion'))).toEqual(['counter', 'withdraw']);
    expect(allowedActions(build('agreed', false, 'normal', 'requester'))).toEqual(['counter', 'withdraw']);
    expect(allowedActions(build('open', false, 'actorIneligible', 'requester'))).toEqual(['reject', 'withdraw']);
    expect(allowedActions(build('open', false, 'expired', 'requester'))).toEqual([]);
    expect(allowedActions(build('withdrawn', false, 'normal', 'requester'))).toEqual([]);
  });
});

// ---- Projections (§3.6, OD-M5-9) --------------------------------------------------------

describe('projections: exact key sets and no identities for companions', () => {
  const revs = [R(1, 'companion', '2026-12-19T10:00', 8000), R(2, 'companion', '2026-12-19T10:00', 10000)];
  const accs = [A(1, 'companion'), A(2, 'companion')];
  const prop = P({ current_revision: 2 });
  const derived = { now: NOW, allowed: ['counter', 'withdraw'] as ProposalAction[], blocked: false };
  const companion = companionProposalView(prop, revs, accs, { listingRef: 'l-00000000000000a1', reference: { price_fen: 8000, kind: 'requester_proposed', unit: 'per_order' } }, derived);
  const requester = requesterProposalView(
    prop,
    revs,
    accs,
    {
      recipient: { id: 'r-wang', display_name: '王阿姨' },
      companion: { profile_id: 'cp-0000000000000002', display_name: '星河同学', eligibility: 'simulated_verified' },
      reference: { price_fen: 8000, kind: 'requester_proposed', unit: 'per_order' },
    },
    derived,
  );

  it('companion view key set', () => {
    expect(Object.keys(companion).sort()).toEqual([...COMPANION_VIEW_KEYS].sort());
    expect(Object.keys(companion.revisions[0]!).sort()).toEqual(
      ['accepted_by', 'created_at', 'duration_min', 'price_fen', 'proposed_by', 'revision_no', 'start_local'].sort(),
    );
  });
  it('requester view key set', () => {
    expect(Object.keys(requester).sort()).toEqual([...REQUESTER_VIEW_KEYS].sort());
    expect(Object.keys(requester.companion).sort()).toEqual(['display_name', 'eligibility', 'profile_id']);
    expect(Object.keys(requester.recipient).sort()).toEqual(['display_name', 'id']);
  });
  it('companion view contains no order id, persona/recipient ids or names', () => {
    const text = JSON.stringify(companion);
    for (const leak of ['o-wang-1', 'p-wang', 'r-wang', 'p-zhou', '王阿姨', 'proposed_by_account', 'account_id', 'order_revision']) {
      expect(text).not.toContain(leak);
    }
  });
  it('requester view shows only the public alias, never the companion persona', () => {
    const text = JSON.stringify(requester);
    expect(text).toContain('星河同学');
    for (const leak of ['p-zhou', '小周', 'proposed_by_account', 'account_id']) expect(text).not.toContain(leak);
  });
  it('derived fields: awaiting, expired, accepted_by per revision, superseded acceptances visible', () => {
    expect(companion.awaiting).toBe('requester');
    expect(companion.expired).toBe(false);
    expect(companion.revisions.map((r) => r.accepted_by)).toEqual([['companion'], ['companion']]);
    expect(companion.my_party).toBe('companion');
    expect(requester.my_party).toBe('requester');
    expect(companion.reference_price_kind).toBe('requester_proposed');
  });
});

describe('applyCounter and isProgressBlocked', () => {
  const cur = T('2026-12-21T14:30', 90, 6000);
  it('merges the patch and requires a material change', () => {
    expect(applyCounter(cur, { start_local: '2026-12-21T15:00' })).toEqual({ ok: true, terms: T('2026-12-21T15:00', 90, 6000) });
    expect(applyCounter(cur, { price_fen: 6000 })).toEqual({ ok: false, error: 'invalid_field', field: 'terms' });
    expect(applyCounter(cur, {})).toMatchObject({ field: 'terms' });
  });
  it('blocked only while live, unexpired and some progress precondition fails', () => {
    expect(isProgressBlocked(build('open', false, 'normal', 'requester'))).toBe(false);
    for (const c of ['actorIneligible', 'counterpartyIneligible', 'noAuthority', 'sourceGone'] as const) {
      expect(isProgressBlocked(build('open', false, c, 'requester'))).toBe(true);
    }
    expect(isProgressBlocked(build('open', false, 'expired', 'requester'))).toBe(false);
    expect(isProgressBlocked(build('withdrawn', false, 'sourceGone', 'requester'))).toBe(false);
  });
});
