// M10 Batch 1 T1/T3 (AUTH-M10-B1; M10_PLAN.md §C, §Q): the pure M10 domain rules — restriction composition,
// incident attribution, deduplication and clustering, appeal windows; review validation, the review-privacy
// screen, transitions and double-blind release; favorite scope and visibility; the recurrence state derivation.
import { describe, expect, it } from 'vitest';
import {
  appealDeadline,
  countReporterClusters,
  deriveAccountStatus,
  emergencyAction,
  emergencySubject,
  type EnforcementActionRow,
  enforcementReversal,
  isActionActive,
  isAppealableKind,
  reportThresholdDue,
  reporterQualifies,
  signalCounts,
  temporaryRiskEnd,
  withinAppealWindow,
} from '../../src/domain/enforcement.ts';
import {
  autoEndReason,
  canOfferNext,
  deriveInstanceState,
  favoriteScope,
  favoriteVisibleTo,
  type InstanceFacts,
  nextSlotDate,
  planEndEffect,
  validatePlanInput,
} from '../../src/domain/repeat.ts';
import {
  canTransitionReview,
  isReviewEligibleClose,
  publicProjectionVisible,
  releaseDue,
  reviewWindowEndMs,
  screenReviewPrivacy,
  screenReviewText,
  submissionOpen,
  submissionStatus,
  validateReviewInput,
} from '../../src/domain/reviews.ts';

const T = Date.parse('2026-12-04T00:00:00.000Z');
const H = 3_600_000;
const D = 24 * H;
const iso = (ms: number) => new Date(ms).toISOString();
const action = (id: string, kind: EnforcementActionRow['kind'], o: Partial<EnforcementActionRow> = {}): EnforcementActionRow => ({
  id,
  subject_account_id: 'p-chen',
  kind,
  origin: kind === 'ops_simulated' ? 'ops' : kind === 'suspension' ? 'moderator' : 'report_threshold',
  scope: 'marketplace',
  reason_code: kind,
  starts_at: iso(T),
  ends_at: kind === 'temporary_risk' ? iso(T + 24 * H) : null,
  decided_by: kind === 'suspension' ? 'p-moderator' : null,
  booking_id: null,
  evidence_kind: null,
  evidence_id: null,
  appeal_deadline: null,
  created_at: iso(T),
  ...o,
});

describe('restriction composition (§C.4, I-14)', () => {
  it('active iff not lifted and not expired; a migration action with a non-ISO start is active', () => {
    expect(isActionActive(action('a', 'temporary_risk'), false, T + 23 * H)).toBe(true);
    expect(isActionActive(action('a', 'temporary_risk'), false, T + 24 * H)).toBe(false);
    expect(isActionActive(action('a', 'ops_simulated'), true, T)).toBe(false);
    expect(isActionActive(action('a', 'ops_simulated', { origin: 'migration', starts_at: 'legacy' }), false, T)).toBe(true);
  });

  it('restricted iff any action is active; the highest precedence (then the latest) is reported', () => {
    expect(deriveAccountStatus([], new Set(), T)).toEqual({ status: 'active' });
    const ops = action('ea-1', 'ops_simulated', { created_at: iso(T + 3 * H) });
    const risk = action('ea-2', 'temporary_risk');
    const susp = action('ea-3', 'suspension', { created_at: iso(T - D) });
    const r = deriveAccountStatus([ops, risk, susp], new Set(), T + H);
    expect(r.status === 'restricted' && r.action.id).toBe('ea-3');
    const r2 = deriveAccountStatus([ops, risk, susp], new Set(['ea-3']), T + H);
    expect(r2.status === 'restricted' && r2.action.id).toBe('ea-2');
  });

  it('lifting or expiring one action never clears another', () => {
    const ops = action('ea-1', 'ops_simulated');
    const risk = action('ea-2', 'temporary_risk');
    // Clearing the OPS action leaves the temporary restriction in force …
    const r = deriveAccountStatus([ops, risk], new Set(['ea-1']), T + H);
    expect(r.status === 'restricted' && r.action.id).toBe('ea-2');
    // … and the temporary one expiring leaves the OPS one in force.
    const r2 = deriveAccountStatus([ops, risk], new Set(), T + 25 * H);
    expect(r2.status === 'restricted' && r2.action.id).toBe('ea-1');
    expect(deriveAccountStatus([ops, risk], new Set(['ea-1']), T + 25 * H)).toEqual({ status: 'active' });
  });

  it('appeals: only temporary and suspension; deadline = imposition + 14 days, inclusive', () => {
    expect([isAppealableKind('temporary_risk'), isAppealableKind('suspension'), isAppealableKind('ops_simulated')]).toEqual([true, true, false]);
    const dl = appealDeadline(iso(T));
    expect(dl).toBe(iso(T + 14 * D));
    expect(withinAppealWindow(dl, T + 14 * D)).toBe(true);
    expect(withinAppealWindow(dl, T + 14 * D + 1)).toBe(false);
    expect(temporaryRiskEnd(iso(T))).toBe(iso(T + 72 * H));
    expect([enforcementReversal(true), enforcementReversal(false)]).toEqual(['lift', 'overturned']);
  });
});

describe('qualified risk signals (§C.5, §Q.5)', () => {
  const inc = (o: Partial<Parameters<typeof emergencySubject>[0]> = {}) => ({
    severity: 'urgent',
    blocking: 1,
    category: 'safety_concern',
    reporter_role: 'recipient',
    reporter_account_id: 'p-wang',
    ...o,
  });
  const booking = { companion_account_id: 'p-chen' };

  it('an emergency subject is only the booking companion, for an urgent blocking safety/conduct incident from the client side', () => {
    expect(emergencySubject(inc(), booking)).toBe('p-chen');
    expect(emergencySubject(inc({ category: 'conduct_concern', reporter_role: 'operator_for_recipient' }), booking)).toBe('p-chen');
    expect(emergencySubject(inc({ reporter_role: 'companion' }), booking)).toBeNull();
    expect(emergencySubject(inc({ severity: 'normal' }), booking)).toBeNull();
    expect(emergencySubject(inc({ blocking: 0 }), booking)).toBeNull();
    expect(emergencySubject(inc({ category: 'other' }), booking)).toBeNull();
    expect(emergencySubject(inc({ reporter_account_id: 'p-chen' }), booking)).toBeNull();
  });

  it('rolling 7-day deduplication per reporter and subject', () => {
    const prior = [{ reporter_account_id: 'p-wang', subject_account_id: 'p-chen', counted: 1 as const, created_at: iso(T) }];
    expect(signalCounts(prior, 'p-wang', 'p-chen', iso(T + 6 * D))).toBe(false);
    expect(signalCounts(prior, 'p-wang', 'p-chen', iso(T + 7 * D))).toBe(true);
    expect(signalCounts(prior, 'p-zhou', 'p-chen', iso(T + D))).toBe(true);
    expect(signalCounts([{ ...prior[0]!, counted: 0 as const }], 'p-wang', 'p-chen', iso(T + D))).toBe(true);
  });

  it('qualification and relationship clusters; the threshold respects the 30-day cooldown', () => {
    const ok = { reporterActive: true, reporterVerified: true, reporterRestricted: false, isSubject: false, related: true };
    expect(reporterQualifies(ok)).toBe(true);
    for (const k of ['reporterActive', 'reporterVerified', 'related'] as const) expect(reporterQualifies({ ...ok, [k]: false })).toBe(false);
    for (const k of ['reporterRestricted', 'isSubject'] as const) expect(reporterQualifies({ ...ok, [k]: true })).toBe(false);
    expect(countReporterClusters(['a', 'b', 'c'], [])).toBe(3);
    expect(countReporterClusters(['a', 'b', 'c'], [['a', 'b']])).toBe(2);
    expect(countReporterClusters(['a', 'b', 'c'], [['a', 'b'], ['b', 'c'], ['x', 'a']])).toBe(1);
    expect(reportThresholdDue(2, [], T)).toBe(false);
    expect(reportThresholdDue(3, [], T)).toBe(true);
    expect(reportThresholdDue(3, [iso(T - 29 * D)], T)).toBe(false);
    expect(reportThresholdDue(3, [iso(T - 30 * D)], T)).toBe(true);
  });

  it('an emergency never stacks: it imposes once per booking, otherwise links to the active automated action', () => {
    expect(emergencyAction({ activeAutomatedActionId: null, bookingHasEmergencyAction: false })).toBe('impose');
    expect(emergencyAction({ activeAutomatedActionId: 'ea-1', bookingHasEmergencyAction: false })).toBe('link');
    expect(emergencyAction({ activeAutomatedActionId: null, bookingHasEmergencyAction: true })).toBe('none');
  });
});

describe('reviews (§C.3, §Q.3, §Q.4)', () => {
  it('validates stars, side-specific tags and text (companion → client is tags only)', () => {
    expect(validateReviewInput({ side: 'client_to_companion', stars: 5, tags: ['patient'], text: '  很好  ' })).toEqual({ ok: true, stars: 5, tags: ['patient'], text: '很好' });
    expect(validateReviewInput({ side: 'client_to_companion', stars: 0, tags: [], text: null })).toEqual({ ok: false, field: 'stars' });
    expect(validateReviewInput({ side: 'client_to_companion', stars: 4.5, tags: [], text: null })).toEqual({ ok: false, field: 'stars' });
    expect(validateReviewInput({ side: 'client_to_companion', stars: 5, tags: ['welcoming'], text: null })).toEqual({ ok: false, field: 'tags' });
    expect(validateReviewInput({ side: 'client_to_companion', stars: 5, tags: ['patient', 'patient'], text: null })).toEqual({ ok: false, field: 'tags' });
    expect(validateReviewInput({ side: 'client_to_companion', stars: 5, tags: ['a', 'b', 'c', 'd'], text: null })).toEqual({ ok: false, field: 'tags' });
    expect(validateReviewInput({ side: 'companion_to_client', stars: 5, tags: ['welcoming'], text: 'x' })).toEqual({ ok: false, field: 'text' });
    expect(validateReviewInput({ side: 'client_to_companion', stars: 5, tags: [], text: 'x'.repeat(201) })).toEqual({ ok: false, field: 'text' });
  });

  it('the privacy screen holds names, relations, places, ages, health and contacts; tag-only reviews pass', () => {
    const cases: [string, string][] = [
      ['王阿姨人很好', 'RV-PRIV-NAME'],
      ['和小陈聊得开心', 'RV-PRIV-NAME'],
      ['Grandma Li was kind', 'RV-PRIV-NAME'],
      ['女儿也很满意', 'RV-PRIV-RELATION'],
      ['在海淀的公园散步', 'RV-PRIV-PLACE'],
      ['住在3号楼', 'RV-PRIV-PLACE'],
      ['老人家82岁了', 'RV-PRIV-AGE'],
      ['听说她有糖尿病', 'RV-PRIV-HEALTH'],
      ['加我微信', 'RV-PRIV-CONTACT'],
    ];
    for (const [text, rule] of cases) {
      expect(screenReviewPrivacy(text), text).toContain(rule);
      const s = screenReviewText(text);
      expect(s.outcome, text).toBe('hold_review');
      expect(submissionStatus(s)).toBe('held');
    }
    expect(screenReviewText('准时、耐心，聊得很愉快')).toMatchObject({ outcome: 'pass', rule_ids: [] });
    // The accepted prohibited-service screen runs first: prohibited text is refused and never stored.
    const refused = screenReviewText('陪她去医院拿药');
    expect(refused.outcome).toBe('refused');
    expect(submissionStatus(refused)).toBeNull();
    expect(submissionStatus(screenReviewText(null))).toBe('sealed');
  });

  it('transitions follow the exact graph; only payout closes are eligible', () => {
    expect(canTransitionReview('held', 'sealed')).toBe(true);
    expect(canTransitionReview('held', 'released')).toBe(false);
    expect(canTransitionReview('sealed', 'void')).toBe(true);
    expect(canTransitionReview('released', 'removed')).toBe(true);
    expect(canTransitionReview('removed', 'released')).toBe(true);
    expect(canTransitionReview('void', 'released')).toBe(false);
    expect(['completed', 'auto_settled', 'moderator_payout', 'cancelled_by_requester', null].map(isReviewEligibleClose)).toEqual([true, true, true, false, false]);
  });

  it('double-blind release: both sealed or window closed; never during a dispute; a held review never counts', () => {
    const end = reviewWindowEndMs(iso(T), 0);
    expect(end).toBe(T + 7 * D);
    expect(reviewWindowEndMs(iso(T), 2 * D)).toBe(T + 9 * D);
    expect(releaseDue({ sides: { client_to_companion: 'sealed', companion_to_client: 'sealed' }, disputeOpen: false, windowEndMs: end, nowMs: T })).toBe(true);
    expect(releaseDue({ sides: { client_to_companion: 'sealed', companion_to_client: 'held' }, disputeOpen: false, windowEndMs: end, nowMs: T })).toBe(false);
    expect(releaseDue({ sides: { client_to_companion: 'sealed' }, disputeOpen: false, windowEndMs: end, nowMs: end })).toBe(true);
    expect(releaseDue({ sides: { client_to_companion: 'sealed', companion_to_client: 'sealed' }, disputeOpen: true, windowEndMs: end, nowMs: end })).toBe(false);
    expect(releaseDue({ sides: { client_to_companion: 'held' }, disputeOpen: false, windowEndMs: end, nowMs: end })).toBe(false);
    expect(submissionOpen({ disputeOpen: false, windowEndMs: end, nowMs: end - 1 })).toBe('open');
    expect(submissionOpen({ disputeOpen: false, windowEndMs: end, nowMs: end })).toBe('window_closed');
    expect(submissionOpen({ disputeOpen: true, windowEndMs: end, nowMs: T })).toBe('dispute_open');
    expect([publicProjectionVisible(2), publicProjectionVisible(3)]).toEqual([false, true]);
  });
});

describe('favorites and recurrence (§C.1, §C.2, §Q.1, §Q.2)', () => {
  it('favorite scope and visibility: owner only; a manager favorite only while the manager may act now', () => {
    expect(favoriteScope({ recipient_id: null })).toBe('self');
    expect(favoriteScope({ recipient_id: 'r-li' })).toBe('manager');
    const self = { owner_account_id: 'p-wang', recipient_id: null, removed_at: null };
    const mgr = { owner_account_id: 'p-li-daughter', recipient_id: 'r-li', removed_at: null };
    expect(favoriteVisibleTo(self, 'p-wang', () => false)).toBe(true);
    expect(favoriteVisibleTo(self, 'p-chen', () => true)).toBe(false);
    expect(favoriteVisibleTo(mgr, 'p-li-daughter', () => true)).toBe(true);
    expect(favoriteVisibleTo(mgr, 'p-li-daughter', () => false)).toBe(false);
    expect(favoriteVisibleTo({ ...self, removed_at: iso(T) }, 'p-wang', () => true)).toBe(false);
  });

  const f = (o: Partial<InstanceFacts>): InstanceFacts => ({ skipped: false, proposalStatus: null, booking: null, visitCloseReason: null, slotPassed: false, ...o });
  it('derives every instance state from the accepted records (one source of truth)', () => {
    expect(deriveInstanceState(f({ skipped: true, proposalStatus: 'open' }))).toBe('skipped');
    expect(deriveInstanceState(f({}))).toBe('pending');
    expect(deriveInstanceState(f({ slotPassed: true }))).toBe('expired');
    expect(deriveInstanceState(f({ proposalStatus: 'open' }))).toBe('offered');
    expect(deriveInstanceState(f({ proposalStatus: 'open', slotPassed: true }))).toBe('expired');
    expect(deriveInstanceState(f({ proposalStatus: 'agreed' }))).toBe('agreed');
    expect(deriveInstanceState(f({ proposalStatus: 'rejected' }))).toBe('refused');
    expect(deriveInstanceState(f({ proposalStatus: 'withdrawn' }))).toBe('withdrawn');
    expect(deriveInstanceState(f({ proposalStatus: 'lapsed' }))).toBe('expired');
    const b = (status: 'pending' | 'confirmed' | 'void' | 'cancelled', endReason: string | null = null) => ({ status, endReason });
    expect(deriveInstanceState(f({ proposalStatus: 'agreed', booking: b('pending') }))).toBe('booking_pending');
    expect(deriveInstanceState(f({ proposalStatus: 'agreed', booking: b('confirmed') }))).toBe('confirmed');
    expect(deriveInstanceState(f({ proposalStatus: 'agreed', booking: b('confirmed'), visitCloseReason: 'completed' }))).toBe('completed');
    expect(deriveInstanceState(f({ proposalStatus: 'agreed', booking: b('confirmed'), visitCloseReason: 'no_show_companion' }))).toBe('ended_other');
    expect(deriveInstanceState(f({ proposalStatus: 'agreed', booking: b('void', 'consent_refused') }))).toBe('refused');
    expect(deriveInstanceState(f({ proposalStatus: 'agreed', booking: b('void', 'expired') }))).toBe('ended_other');
    expect(deriveInstanceState(f({ proposalStatus: 'agreed', booking: b('cancelled') }))).toBe('cancelled');
  });

  it('one outstanding instance at a time; ending a plan only withdraws or declines an open offer', () => {
    expect(canOfferNext(['completed', 'refused', 'skipped'])).toBe(true);
    for (const s of ['offered', 'agreed', 'booking_pending'] as const) expect(canOfferNext(['completed', s])).toBe(false);
    expect(planEndEffect('offered', 'owner')).toBe('withdraw');
    expect(planEndEffect('offered', 'companion')).toBe('decline');
    expect(planEndEffect('offered', 'system')).toBe('untouched');
    for (const s of ['agreed', 'booking_pending', 'confirmed'] as const) {
      expect(planEndEffect(s, 'owner')).toBe('untouched');
      expect(planEndEffect(s, 'companion')).toBe('untouched');
    }
  });

  it('plan input, slot dates and automatic end', () => {
    const ok = { category: 'chat', weekday: 3, start_hm: '09:30', duration_min: 60, place_type: 'public', max_instances: 4, end_date: null };
    expect(validatePlanInput(ok)).toEqual({ ok: true });
    expect(validatePlanInput({ ...ok, end_date: '2026-12-31' })).toEqual({ ok: true });
    for (const [k, bad] of [
      ['category', 'massage'],
      ['duration_min', 45],
      ['place_type', 'hotel'],
      ['weekday', 7],
      ['start_hm', '24:00'],
      ['max_instances', 7],
      ['max_instances', 0],
      ['end_date', '2026-13-01'],
    ] as const) {
      expect(validatePlanInput({ ...ok, [k]: bad }), `${k}=${bad}`).toEqual({ ok: false, field: k });
    }
    expect(nextSlotDate('2026-12-04', 5)).toBe('2026-12-04'); // a Friday
    expect(nextSlotDate('2026-12-04', 4)).toBe('2026-12-10');
    expect(autoEndReason({ max_instances: 3, end_date: null }, 3, '2026-12-10')).toBe('count_reached');
    expect(autoEndReason({ max_instances: 3, end_date: '2026-12-09' }, 1, '2026-12-10')).toBe('end_date_reached');
    expect(autoEndReason({ max_instances: 3, end_date: '2026-12-10' }, 1, '2026-12-10')).toBeNull();
  });
});
