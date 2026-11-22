// M05 Batch 3 T6: pure client logic for the negotiation screens (src/client/negotiation.ts) and
// the new routes (B3-D1). B3-IC1 reconciliation: confirmed / not_applied / inconclusive /
// lost_access; B3-IC2 own-proposal navigation; banner derivation; terms options.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  bannerOf,
  bandStartTimes,
  clampYuan,
  dayStartTimes,
  groupProposals,
  isUncertain,
  listingStartOptions,
  ownLiveProposalForListing,
  profileStartTimes,
  type ProposalView,
  reconcileAction,
  reconcileCreate,
  type RevisionView,
  wasReopened,
} from '../../src/client/negotiation.ts';
import { dictionaries } from '../../src/client/i18n.ts';
import { hrefFor, parseLocation } from '../../src/client/router.ts';
import type { ListingView } from '../../src/client/discover.ts';

const rev = (n: number, by: 'requester' | 'companion', accepted: ('requester' | 'companion')[], start = '2026-12-19T10:00', price = 8000): RevisionView => ({
  revision_no: n,
  proposed_by: by,
  start_local: start,
  duration_min: 120,
  price_fen: price,
  created_at: `2026-12-01T0${n}:00:00.000Z`,
  accepted_by: accepted,
});
function companionView(over: Partial<ProposalView> = {}): ProposalView {
  return {
    proposal_id: 'ng-0000000000000001',
    origin: 'order',
    category: 'mahjong',
    place_type: 'public',
    city_code: 'beijing',
    area_code: 'bj-haidian',
    reference_price_fen: 8000,
    reference_price_kind: 'requester_proposed',
    reference_price_unit: 'per_order',
    status: 'open',
    close_reason: null,
    current_revision: 1,
    agreed_revision: null,
    awaiting: 'requester',
    expired: false,
    blocked: false,
    my_party: 'companion',
    revisions: [rev(1, 'companion', ['companion'])],
    actions_allowed: ['counter', 'withdraw'],
    listing_ref: 'l-3c9e1a7b5d20f846',
    ...over,
  } as ProposalView;
}
function requesterView(over: Record<string, unknown> = {}): ProposalView {
  const { listing_ref: _drop, ...base } = companionView() as ProposalView & { listing_ref?: string };
  return {
    ...base,
    my_party: 'requester',
    origin: 'profile',
    order_id: null,
    recipient: { id: 'r-wang', display_name: 'x' },
    companion: { profile_id: 'cp-b40d6a1e93f7c285', display_name: '星河同学', eligibility: 'simulated_verified' },
    revisions: [rev(1, 'requester', ['requester'], '2026-12-19T14:00', 10000)],
    awaiting: 'companion',
    ...over,
  } as ProposalView;
}

describe('B3-IC1: uncertain outcome detection', () => {
  it('no response, timeout and 5xx are uncertain; 2xx/4xx are definitive', () => {
    for (const s of [0, 500, 502, 503, 504]) expect(isUncertain(s), String(s)).toBe(true);
    for (const s of [200, 201, 400, 401, 403, 404, 409, 413, 415]) expect(isUncertain(s), String(s)).toBe(false);
  });
});

describe('B3-IC1: reconcileAction', () => {
  const before = companionView({ current_revision: 1 });
  const submitted = { startLocal: '2026-12-19T10:00', durationMin: 120, priceFen: 10000 };
  it('counter: confirmed only when the revision advanced by one, by me, with exactly the submitted terms', () => {
    const after = companionView({
      current_revision: 2,
      revisions: [rev(1, 'companion', ['companion']), rev(2, 'companion', ['companion'], '2026-12-19T10:00', 10000)],
    });
    expect(reconcileAction(before, 'counter', submitted, 200, after)).toEqual({ kind: 'confirmed', proposalId: before.proposal_id });
    expect(reconcileAction(before, 'counter', { ...submitted, priceFen: 9000 }, 200, after)).toEqual({ kind: 'inconclusive' });
    const byOther = companionView({ current_revision: 2, revisions: [rev(1, 'companion', ['companion']), rev(2, 'requester', ['requester'], '2026-12-19T10:00', 10000)] });
    expect(reconcileAction(before, 'counter', submitted, 200, byOther)).toEqual({ kind: 'inconclusive' });
    expect(reconcileAction(before, 'counter', submitted, 200, before)).toEqual({ kind: 'not_applied' });
  });
  it('accept: confirmed when my acceptance is on the same revision; inconclusive if the revision moved', () => {
    const rb = requesterView({ origin: 'order', revisions: [rev(1, 'companion', ['companion'])], awaiting: 'requester' });
    const agreed = requesterView({ origin: 'order', status: 'agreed', agreed_revision: 1, revisions: [rev(1, 'companion', ['requester', 'companion'])] });
    expect(reconcileAction(rb, 'accept', null, 200, agreed)).toMatchObject({ kind: 'confirmed' });
    expect(reconcileAction(rb, 'accept', null, 200, rb)).toEqual({ kind: 'not_applied' });
    const moved = requesterView({ origin: 'order', current_revision: 2, revisions: [rev(1, 'companion', ['companion']), rev(2, 'companion', ['companion'])] });
    expect(reconcileAction(rb, 'accept', null, 200, moved)).toEqual({ kind: 'inconclusive' });
  });
  it('withdraw / reject: confirmed by the terminal status; unchanged live proposal is not_applied', () => {
    expect(reconcileAction(before, 'withdraw', null, 200, companionView({ status: 'withdrawn' }))).toMatchObject({ kind: 'confirmed' });
    expect(reconcileAction(before, 'withdraw', null, 200, before)).toEqual({ kind: 'not_applied' });
    expect(reconcileAction(before, 'reject', null, 200, companionView({ status: 'lapsed', close_reason: 'order_changed' }))).toEqual({ kind: 'inconclusive' });
  });
  it('a failed reconciliation fetch is inconclusive; 401/403/404 is lost access (final)', () => {
    for (const s of [0, 500, 503]) expect(reconcileAction(before, 'accept', null, s, null)).toEqual({ kind: 'inconclusive' });
    for (const s of [401, 403, 404]) expect(reconcileAction(before, 'accept', null, s, null)).toEqual({ kind: 'lost_access' });
    expect(reconcileAction(before, 'accept', null, 200, companionView({ proposal_id: 'ng-0000000000000002' }))).toEqual({ kind: 'inconclusive' });
  });
});

describe('B3-IC1: reconcileCreate (caller-scoped list only)', () => {
  const terms = { startLocal: '2026-12-19T10:00', durationMin: 120, priceFen: 8000 };
  const crit = { origin: 'order' as const, listingRef: 'l-3c9e1a7b5d20f846', terms };
  it('exactly one matching own proposal is confirmed; none is not_applied; several is inconclusive', () => {
    const one = companionView();
    expect(reconcileCreate(crit, 200, { items: [one], total: 1 })).toEqual({ kind: 'confirmed', proposalId: one.proposal_id });
    expect(reconcileCreate(crit, 200, { items: [], total: 0 })).toEqual({ kind: 'not_applied' });
    const two = companionView({ proposal_id: 'ng-0000000000000002' });
    expect(reconcileCreate(crit, 200, { items: [one, two], total: 2 })).toEqual({ kind: 'inconclusive' });
  });
  it('terms, listing and origin must all match the submission', () => {
    expect(reconcileCreate({ ...crit, terms: { ...terms, priceFen: 9000 } }, 200, { items: [companionView()], total: 1 })).toEqual({ kind: 'not_applied' });
    expect(reconcileCreate({ ...crit, listingRef: 'l-0000000000000000' }, 200, { items: [companionView()], total: 1 })).toEqual({ kind: 'not_applied' });
    const b = requesterView();
    const pcrit = { origin: 'profile' as const, profileId: 'cp-b40d6a1e93f7c285', recipientId: 'r-wang', terms: { startLocal: '2026-12-19T14:00', durationMin: 120, priceFen: 10000 } };
    expect(reconcileCreate(pcrit, 200, { items: [b], total: 1 })).toMatchObject({ kind: 'confirmed' });
    expect(reconcileCreate({ ...pcrit, recipientId: 'r-li' }, 200, { items: [b], total: 1 })).toEqual({ kind: 'not_applied' });
  });
  it('a failed list fetch is inconclusive; 401/403 lost access', () => {
    expect(reconcileCreate(crit, 0, null)).toEqual({ kind: 'inconclusive' });
    expect(reconcileCreate(crit, 500, null)).toEqual({ kind: 'inconclusive' });
    expect(reconcileCreate(crit, 401, null)).toEqual({ kind: 'lost_access' });
  });
});

describe('B3-IC2: own-proposal navigation when C03 is unavailable', () => {
  it('only a single own LIVE companion proposal for that listing is offered', () => {
    const mine = companionView({ status: 'agreed', agreed_revision: 1 });
    expect(ownLiveProposalForListing({ items: [mine], total: 1 }, 'l-3c9e1a7b5d20f846')).toBe(mine.proposal_id);
    expect(ownLiveProposalForListing({ items: [companionView({ status: 'withdrawn' })], total: 1 }, 'l-3c9e1a7b5d20f846')).toBeNull();
    expect(ownLiveProposalForListing({ items: [mine], total: 1 }, 'l-0000000000000000')).toBeNull();
    expect(ownLiveProposalForListing({ items: [requesterView()], total: 1 }, 'l-3c9e1a7b5d20f846')).toBeNull();
    expect(ownLiveProposalForListing(null, 'l-3c9e1a7b5d20f846')).toBeNull();
  });
});

describe('banners and grouping', () => {
  it('derives one banner from server fields; terminal and expiry win, agreed is never a booking state', () => {
    expect(bannerOf(companionView())).toBe('awaiting_other');
    expect(bannerOf(requesterView())).toBe('awaiting_other');
    expect(bannerOf(companionView({ awaiting: 'companion' }))).toBe('awaiting_me');
    expect(bannerOf(companionView({ status: 'agreed', agreed_revision: 1, awaiting: null }))).toBe('agreed');
    const reopened = companionView({ current_revision: 2, revisions: [rev(1, 'companion', ['companion', 'requester']), rev(2, 'companion', ['companion'])] });
    expect(wasReopened(reopened)).toBe(true);
    expect(bannerOf(reopened)).toBe('reopened');
    expect(bannerOf(companionView({ blocked: true }))).toBe('blocked');
    expect(bannerOf(companionView({ expired: true, blocked: true }))).toBe('expired');
    for (const s of ['rejected', 'withdrawn', 'lapsed'] as const) expect(bannerOf(companionView({ status: s }))).toBe(s);
  });
  it('every banner and close reason has zh and en text; the agreed banner says it is not a booking', () => {
    for (const b of ['agreed', 'reopened', 'awaiting_me', 'awaiting_other', 'blocked', 'expired', 'rejected', 'withdrawn', 'lapsed']) {
      for (const l of ['zh-CN', 'en'] as const) expect(dictionaries[l][`neg.banner.${b}` as keyof (typeof dictionaries)['en']], `${l} ${b}`).toBeTruthy();
    }
    for (const r of ['order_matched', 'order_changed', 'order_closed', 'expired']) {
      expect(dictionaries.en[`neg.reason.${r}` as keyof (typeof dictionaries)['en']]).toBeTruthy();
    }
    expect(dictionaries['zh-CN']['neg.banner.agreed']).toContain('尚未确认预约');
    expect(dictionaries.en['neg.banner.agreed']).toMatch(/not a confirmed booking/);
    // The order_matched reason never reveals that another companion's negotiation exists.
    expect(dictionaries.en['neg.reason.order_matched']).not.toMatch(/another|other companion/i);
  });
  it('groups live before closed, most recent first', () => {
    const a = companionView({ proposal_id: 'ng-a', revisions: [rev(1, 'companion', ['companion'])] });
    const b = companionView({ proposal_id: 'ng-b', revisions: [rev(1, 'companion', ['companion']), rev(2, 'companion', ['companion'])], current_revision: 2 });
    const c = companionView({ proposal_id: 'ng-c', status: 'withdrawn' });
    const g = groupProposals([a, c, b]);
    expect(g.live.map((p) => p.proposal_id)).toEqual(['ng-b', 'ng-a']);
    expect(g.closed.map((p) => p.proposal_id)).toEqual(['ng-c']);
  });
});

describe('terms options from fixed catalogs', () => {
  it('fixed listings keep their slot; flexible listings offer window × band within the band end', () => {
    const fixed = { schedule_kind: 'fixed', fixed_start: '2026-12-19T10:00' } as ListingView;
    expect(listingStartOptions(fixed, 120)).toEqual(['2026-12-19T10:00']);
    const flex = { schedule_kind: 'flexible', fixed_start: null, window_from: '2026-12-20', window_to: '2026-12-22', window_band: 'afternoon' } as ListingView;
    const opts = listingStartOptions(flex, 90);
    expect(opts).toContain('2026-12-21T14:30');
    expect(opts).toContain('2026-12-22T16:30');
    expect(opts).not.toContain('2026-12-22T17:00');
    expect(opts).not.toContain('2026-12-23T14:30');
    expect(bandStartTimes('morning', 180)).toEqual(['09:00']);
  });
  it('day start times stay on the grid and end by 20:00; profile slots follow weekday/weekend availability', () => {
    expect(dayStartTimes(60).at(-1)).toBe('19:00');
    expect(dayStartTimes(60)[0]).toBe('08:00');
    const weekends = { availability: ['weekend_afternoon'] };
    expect(profileStartTimes(weekends, '2026-12-19', 120)).toEqual(['14:00', '14:30', '15:00', '15:30', '16:00']);
    expect(profileStartTimes(weekends, '2026-12-21', 120)).toEqual([]);
    expect(profileStartTimes(weekends, 'not-a-date', 120)).toEqual([]);
  });
  it('clamps prices to whole yuan in the illustrative range', () => {
    expect(clampYuan(100.4)).toBe(100);
    expect(clampYuan(5)).toBe(20);
    expect(clampYuan(9999)).toBe(500);
    expect(clampYuan(Number.NaN)).toBe(20);
  });
});

describe('routes (B3-D1)', () => {
  it('#/proposal/<id> and #/negotiations parse; hrefFor builds the proposal link', () => {
    expect(parseLocation('#/proposal/ng-0123456789abcdef')).toEqual({ route: 'proposal', param: 'ng-0123456789abcdef' });
    expect(parseLocation('#/negotiations')).toEqual({ route: 'negotiations', param: '' });
    expect(parseLocation('#/proposal/<script>')).toEqual({ route: 'proposal', param: '' });
    expect(hrefFor('proposal', 'ng-0123456789abcdef')).toBe('#/proposal/ng-0123456789abcdef');
    expect(hrefFor('proposal', 'bad id')).toBe('#/me');
  });
});

describe('privacy and M06 boundary of the negotiation screens (source checks)', () => {
  const dir = join(import.meta.dirname, '../../src/client/screens');
  const neg = ['Negotiation.tsx', 'Negotiations.tsx', 'negotiationViews.tsx'].map((f) => readFileSync(join(dir, f), 'utf8'));
  it('companion-side rendering never reads order ids, descriptions, account ids or addresses', () => {
    for (const src of neg) expect(src).not.toMatch(/\.(description|order_id|requester_account_id|companion_account_id|account_id|address|approx_area)\b/);
  });
  it('the negotiation screens never fetch M03 order details or link to C03', () => {
    for (const src of neg) {
      expect(src).not.toMatch(/['"`]\/api\/orders\//);
      expect(src).not.toMatch(/hrefFor\('listing'/);
      expect(src).not.toMatch(/#\/listing\//);
    }
  });
  it('the M06 steps are rendered with the genuinely disabled component only', () => {
    const views = neg[2]!;
    const m06 = views.slice(views.indexOf('export function M06Steps'), views.indexOf('export function ProposalCard'));
    expect(m06.match(/<DisabledFutureAction/g)).toHaveLength(4);
    expect(m06).not.toMatch(/onClick|href=/);
  });
  it('no automatic retry: a write is only issued from an explicit user action handler', () => {
    const detail = neg[0]!;
    expect(detail.match(/api\.post/g)).toHaveLength(1);
    expect(detail).not.toMatch(/setTimeout|setInterval/);
  });
});
