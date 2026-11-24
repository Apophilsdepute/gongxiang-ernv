// M05 Batch 3 T6: pure client logic for the negotiation screens (src/client/negotiation.ts) and
// the new routes (B3-D1). B3-IC1 reconciliation with neutral outcomes (reflected / not_applied /
// found / not_found / inconclusive / lost_access); F4 view ordering; B3-IC2 own-proposal
// navigation; banner derivation; terms options and price parsing.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  bannerOf,
  bandStartTimes,
  compareViews,
  dayStartTimes,
  groupProposals,
  isUncertain,
  isUnreadableSuccess,
  parseYuan,
  pickView,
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
import { liveGate } from '../../src/client/live.ts';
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
  it('a 2xx without the expected projection is uncertain too (never shown as a failure)', () => {
    expect(isUnreadableSuccess(200, false)).toBe(true);
    expect(isUnreadableSuccess(201, false)).toBe(true);
    expect(isUnreadableSuccess(200, true)).toBe(false);
    expect(isUnreadableSuccess(409, false)).toBe(false);
  });
});

describe('B3-IC1: reconcileAction (neutral, from the immutable revision history)', () => {
  const ctx = { proposalId: 'ng-0000000000000001', me: 'companion' as const, expectedRevision: 1 };
  const before = companionView({ current_revision: 1 });
  const submitted = { startLocal: '2026-12-19T10:00', durationMin: 120, priceFen: 10000 };
  const r1 = rev(1, 'companion', ['companion']);
  it('counter: reflected only when revision n+1 is mine with exactly the submitted terms', () => {
    const after = companionView({ current_revision: 2, revisions: [r1, rev(2, 'companion', ['companion'], '2026-12-19T10:00', 10000)] });
    expect(reconcileAction(ctx, 'counter', submitted, 200, after)).toEqual({ kind: 'reflected' });
    // Later changes by the other party do not hide the evidence (revisions are immutable).
    const later = companionView({ current_revision: 3, revisions: [r1, rev(2, 'companion', ['companion'], '2026-12-19T10:00', 10000), rev(3, 'requester', ['requester'])] });
    expect(reconcileAction(ctx, 'counter', submitted, 200, later)).toEqual({ kind: 'reflected' });
    // Revision n+1 with other terms or by the other party: this counter (expecting n) cannot have applied.
    expect(reconcileAction(ctx, 'counter', { ...submitted, priceFen: 9000 }, 200, after)).toEqual({ kind: 'not_applied' });
    const byOther = companionView({ current_revision: 2, revisions: [r1, rev(2, 'requester', ['requester'], '2026-12-19T10:00', 10000)] });
    expect(reconcileAction(ctx, 'counter', submitted, 200, byOther)).toEqual({ kind: 'not_applied' });
    expect(reconcileAction(ctx, 'counter', submitted, 200, before)).toEqual({ kind: 'not_applied' });
  });
  it('accept: reflected when revision n lists my acceptance, even after a later counter; otherwise not applied', () => {
    const rctx = { proposalId: 'ng-0000000000000001', me: 'requester' as const, expectedRevision: 1 };
    const rb = requesterView({ origin: 'order', revisions: [rev(1, 'companion', ['companion'])], awaiting: 'requester' });
    const agreed = requesterView({ origin: 'order', status: 'agreed', agreed_revision: 1, revisions: [rev(1, 'companion', ['requester', 'companion'])] });
    expect(reconcileAction(rctx, 'accept', null, 200, agreed)).toEqual({ kind: 'reflected' });
    expect(reconcileAction(rctx, 'accept', null, 200, rb)).toEqual({ kind: 'not_applied' });
    const reopened = requesterView({ origin: 'order', current_revision: 2, revisions: [rev(1, 'companion', ['requester', 'companion']), rev(2, 'companion', ['companion'])] });
    expect(reconcileAction(rctx, 'accept', null, 200, reopened)).toEqual({ kind: 'reflected' });
    const moved = requesterView({ origin: 'order', current_revision: 2, revisions: [rev(1, 'companion', ['companion']), rev(2, 'companion', ['companion'])] });
    expect(reconcileAction(rctx, 'accept', null, 200, moved)).toEqual({ kind: 'not_applied' });
  });
  it('withdraw / reject: reflected by that terminal status (without claiming who closed it); otherwise not applied', () => {
    expect(reconcileAction(ctx, 'withdraw', null, 200, companionView({ status: 'withdrawn' }))).toEqual({ kind: 'reflected' });
    expect(reconcileAction(ctx, 'withdraw', null, 200, before)).toEqual({ kind: 'not_applied' });
    expect(reconcileAction(ctx, 'reject', null, 200, companionView({ status: 'lapsed', close_reason: 'order_changed' }))).toEqual({ kind: 'not_applied' });
    expect(reconcileAction(ctx, 'reject', null, 200, companionView({ status: 'withdrawn' }))).toEqual({ kind: 'not_applied' });
  });
  it('a failed or malformed reconciliation fetch is inconclusive; 401/403/404 is lost access (final)', () => {
    for (const s of [0, 500, 503]) expect(reconcileAction(ctx, 'accept', null, s, null)).toEqual({ kind: 'inconclusive' });
    for (const s of [401, 403, 404]) expect(reconcileAction(ctx, 'accept', null, s, null)).toEqual({ kind: 'lost_access' });
    expect(reconcileAction(ctx, 'accept', null, 200, companionView({ proposal_id: 'ng-0000000000000002' }))).toEqual({ kind: 'inconclusive' });
    expect(reconcileAction(ctx, 'accept', null, 200, null)).toEqual({ kind: 'inconclusive' });
  });
});

describe('B3-IC1: reconcileCreate (caller-scoped list, pre-submit snapshot, never overclaims)', () => {
  const terms = { startLocal: '2026-12-19T10:00', durationMin: 120, priceFen: 8000 };
  const crit = { origin: 'order' as const, listingRef: 'l-3c9e1a7b5d20f846', terms };
  const list = (...items: ProposalView[]) => ({ items, total: items.length });
  const none = new Set<string>();
  const old = companionView({ proposal_id: 'ng-00000000000000aa', status: 'withdrawn' });
  it('one matching live proposal is "found" (a link, not a claim); none is not_found', () => {
    const one = companionView();
    expect(reconcileCreate(crit, 200, list(one), none)).toEqual({ kind: 'found', proposalId: one.proposal_id });
    expect(reconcileCreate(crit, 200, list(), none)).toEqual({ kind: 'not_found' });
  });
  it('a closed proposal that already existed with identical terms is never evidence', () => {
    expect(reconcileCreate(crit, 200, list(old), new Set([old.proposal_id]))).toEqual({ kind: 'not_found' });
  });
  it('a pre-existing live proposal is found but not attributed (same neutral outcome)', () => {
    const live = companionView();
    expect(reconcileCreate(crit, 200, list(live, old), new Set([live.proposal_id, old.proposal_id]))).toEqual({ kind: 'found', proposalId: live.proposal_id });
  });
  it('an identical proposal created by another tab/device is offered neutrally, never as "this request succeeded"', () => {
    const other = companionView({ proposal_id: 'ng-00000000000000bb' });
    const r = reconcileCreate(crit, 200, list(other, old), new Set([old.proposal_id]));
    expect(r).toEqual({ kind: 'found', proposalId: other.proposal_id });
    expect(Object.keys(r)).not.toContain('confirmed');
  });
  it('a failed pre-submit snapshot: a closed match cannot be told apart from an older one → inconclusive', () => {
    expect(reconcileCreate(crit, 200, list(old), null)).toEqual({ kind: 'inconclusive' });
    expect(reconcileCreate(crit, 200, list(), null)).toEqual({ kind: 'not_found' });
    expect(reconcileCreate(crit, 200, list(companionView()), null)).toMatchObject({ kind: 'found' });
  });
  it('a new closed match (created, then closed meanwhile) is found; several new candidates are inconclusive', () => {
    const lapsed = companionView({ proposal_id: 'ng-00000000000000cc', status: 'lapsed', close_reason: 'order_matched' });
    expect(reconcileCreate(crit, 200, list(lapsed), none)).toEqual({ kind: 'found', proposalId: lapsed.proposal_id });
    const two = companionView({ proposal_id: 'ng-00000000000000dd', status: 'withdrawn' });
    expect(reconcileCreate(crit, 200, list(lapsed, two), none)).toEqual({ kind: 'inconclusive' });
    expect(reconcileCreate(crit, 200, list(companionView(), companionView({ proposal_id: 'ng-2' })), none)).toEqual({ kind: 'inconclusive' });
  });
  it('terms, listing, origin and (Path B) recipient, category, place and area must all match', () => {
    expect(reconcileCreate({ ...crit, terms: { ...terms, priceFen: 9000 } }, 200, list(companionView()), none)).toEqual({ kind: 'not_found' });
    expect(reconcileCreate({ ...crit, listingRef: 'l-0000000000000000' }, 200, list(companionView()), none)).toEqual({ kind: 'not_found' });
    const b = requesterView();
    const pcrit = {
      origin: 'profile' as const,
      profileId: 'cp-b40d6a1e93f7c285',
      recipientId: 'r-wang',
      category: 'mahjong',
      placeType: 'public',
      areaCode: 'bj-haidian',
      terms: { startLocal: '2026-12-19T14:00', durationMin: 120, priceFen: 10000 },
    };
    expect(reconcileCreate(pcrit, 200, list(b), none)).toMatchObject({ kind: 'found' });
    expect(reconcileCreate({ ...pcrit, recipientId: 'r-li' }, 200, list(b), none)).toEqual({ kind: 'not_found' });
    expect(reconcileCreate({ ...pcrit, areaCode: 'bj-chaoyang' }, 200, list(b), none)).toEqual({ kind: 'not_found' });
    expect(reconcileCreate({ ...pcrit, placeType: 'home' }, 200, list(b), none)).toEqual({ kind: 'not_found' });
  });
  it('a failed list fetch is inconclusive; 401/403 lost access', () => {
    expect(reconcileCreate(crit, 0, null, none)).toEqual({ kind: 'inconclusive' });
    expect(reconcileCreate(crit, 500, null, none)).toEqual({ kind: 'inconclusive' });
    expect(reconcileCreate(crit, 401, null, none)).toEqual({ kind: 'lost_access' });
  });
});

describe('F4: a delayed poll never overwrites a newer own result', () => {
  const r1 = (acc: ('requester' | 'companion')[]) => rev(1, 'companion', acc);
  const openN = requesterView({ origin: 'order', revisions: [r1(['companion'])], awaiting: 'requester' });
  const agreedN = requesterView({ origin: 'order', status: 'agreed', agreed_revision: 1, awaiting: null, revisions: [r1(['companion', 'requester'])] });
  it('a delayed open response on revision N cannot overwrite a successful agreed response on revision N', () => {
    expect(compareViews(openN, agreedN)).toBe('older');
    expect(pickView(openN, agreedN)).toBe(agreedN);
  });
  it('a delayed response missing an acceptance cannot overwrite a newer one with it (same revision and status)', () => {
    const lacking = companionView({ revisions: [rev(1, 'requester', [])], awaiting: 'requester' });
    const withMine = companionView({ revisions: [rev(1, 'requester', ['companion'])], awaiting: 'requester' });
    expect(compareViews(lacking, withMine)).toBe('older');
    expect(pickView(lacking, withMine)).toBe(withMine);
  });
  it('a genuinely newer counter revision replaces the earlier view; an identical poll takes over', () => {
    const rev2 = requesterView({ origin: 'order', current_revision: 2, revisions: [r1(['companion', 'requester']), rev(2, 'companion', ['companion'])] });
    expect(pickView(rev2, agreedN)).toBe(rev2);
    const same = { ...agreedN, blocked: true } as ProposalView;
    expect(pickView(same, agreedN)).toBe(same);
    expect(compareViews(requesterView({ status: 'withdrawn' }), requesterView())).toBe('newer');
  });
  it('unordered states keep the own result rather than discarding it', () => {
    expect(compareViews(companionView({ status: 'withdrawn' }), companionView({ status: 'rejected' }))).toBe('unordered');
    const own = companionView({ status: 'rejected' });
    expect(pickView(companionView({ status: 'withdrawn' }), own)).toBe(own);
    expect(pickView(null, own)).toBe(own);
  });
  it('revoked access stays final: after a 404 no later or earlier 200 is ever applied', () => {
    const gate = liveGate();
    const early = gate.issue();
    const denied = gate.issue();
    const late = gate.issue();
    expect(gate.accept(denied, 404)).toBe(true);
    expect(gate.accept(early, 200)).toBe(false);
    expect(gate.accept(late, 200)).toBe(false);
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
  it('a reopened Path B proposal is not described as a reserved request', () => {
    for (const l of ['zh-CN', 'en'] as const) expect(dictionaries[l]['neg.banner.reopenedProfile']).toBeTruthy();
    expect(dictionaries.en['neg.banner.reopenedProfile']).not.toMatch(/reserved/i);
    expect(dictionaries['zh-CN']['neg.banner.reopenedProfile']).not.toContain('保留');
  });
  it('neutral uncertain-outcome wording never claims success or failure', () => {
    for (const k of ['neg.uncertain.reflected', 'neg.uncertain.notApplied', 'neg.uncertain.found', 'neg.uncertain.notFound', 'neg.uncertain.inconclusive'] as const) {
      expect(dictionaries.en[k]).not.toMatch(/confirmed:|succeeded|failed|completed/i);
      expect(dictionaries['zh-CN'][k]).not.toMatch(/已确认|成功|失败|已完成/);
    }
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
  it('parses a typed whole-yuan price without clamping; anything else is invalid (submit disabled)', () => {
    expect(parseYuan('100')).toBe(100);
    expect(parseYuan(' 80 ')).toBe(80);
    expect(parseYuan('20')).toBe(20);
    expect(parseYuan('500')).toBe(500);
    for (const bad of ['', '1', '10', '5', '501', '100.5', '1e2', '-50', 'abc', '99999']) expect(parseYuan(bad), bad).toBeNull();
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
  // M06 baseline (B3-Q2): the superseded disabled-M06 placeholders became the requester-only booking
  // panel; the companion's proposal screen renders only a link to its own bookings.
  it('the M06 booking panel is requester-only; the companion side renders no booking data', () => {
    const detail = neg[0]!;
    expect(detail).toMatch(/p\.my_party === 'requester' \? <BookingPanel p=\{p\} \/> : <CompanionBookingsLink \/>/);
    const code = neg[2]!.replace(/^\s*\/\/.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '');
    expect(code).not.toMatch(/M06Steps|DisabledFutureAction/);
  });
  it('no automatic retry: a write is only issued from an explicit user action handler', () => {
    const detail = neg[0]!;
    expect(detail.match(/api\.post/g)).toHaveLength(1);
    const views = neg[2]!;
    expect(views.match(/api\.post/g)).toHaveLength(1); // useCreateFlow.submit only
    for (const src of neg) expect(src).not.toMatch(/setTimeout|setInterval/);
  });
  it('the action is sent for the revision the user opened, not the latest polled one (F2)', () => {
    expect(neg[0]!).toMatch(/expectedRevision: opened\.revision/);
    expect(neg[0]!).not.toMatch(/expectedRevision: p\.current_revision/);
  });
});
