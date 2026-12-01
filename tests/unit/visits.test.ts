// M07 Batch 1 T1: pure visit-lifecycle rules (M07_PLAN.md §B–§D; AUTH-M07-B1).
import { describe, expect, it } from 'vitest';
import {
  AUTO,
  type AuthorityFacts,
  backfillBinding,
  BASIS_CLOSE_REASON,
  cancelTiming,
  canBlock,
  canFile,
  CONFIRM,
  d3StateAllows,
  DEMO_POLICY,
  DISPUTE,
  effectiveStatus,
  isPreVisitBasis,
  isVisitBoundBasis,
  moneyIndicator,
  outcomeOf,
  PAYOUT_BASES,
  PRE_VISIT_BASES,
  preVisitBasisFor,
  RCPT,
  REL,
  REL_ACTOR,
  reviewDeadlineFor,
  revocationOutcome,
  SETTLEMENT_BASES,
  START,
  sweepOutcome,
  timeGate,
  timePoints,
  transition,
  VISIT_BOUND_BASES,
  VISIT_CLOSE_REASONS,
  versionDecision,
} from '../../src/domain/visits.ts';

const MIN = 60_000;
// A 120-minute booking starting 2026-12-19T10:00 Beijing (02:00Z).
const START_MIN = Date.parse('2026-12-19T02:00:00Z') / MIN;
const b = { start_min: START_MIN, end_min: START_MIN + 120 };
const at = (offsetMin: number) => new Date((START_MIN + offsetMin) * MIN);
const S = 0;
const E = 120;
const G = 180;

describe('DEMO_POLICY (OD-M7-7, illustrative only)', () => {
  it('is frozen, flagged illustrative and holds the approved values', () => {
    expect(Object.isFrozen(DEMO_POLICY)).toBe(true);
    expect(DEMO_POLICY).toEqual({
      illustrative: true,
      arrivalOpensBeforeStartMin: 30,
      noShowAfterStartMin: 30,
      unavailableAfterArrivalMin: 30,
      closeoutGraceAfterEndMin: 60,
      lateCancelThresholdMin: 1440,
      reviewWindowMin: 1440,
    });
  });
  it('derives A, S, S+30, E, G and D', () => {
    const p = timePoints(b, { arrived_at: at(-10).toISOString(), review_deadline: at(200).toISOString() });
    expect(p.A).toBe(at(-30).getTime());
    expect(p.S30).toBe(at(30).getTime());
    expect(p.G).toBe(at(G).getTime());
    expect(p.D).toBe(at(200).getTime());
    expect(p.unavailableFrom).toBe(at(20).getTime());
    expect(reviewDeadlineFor(at(100)).getTime()).toBe(at(100 + 1440).getTime());
  });
  it('classifies party cancellation timing at exactly 24 h', () => {
    expect(cancelTiming(b, at(-1440))).toBe('early');
    expect(cancelTiming(b, at(-1439))).toBe('late');
    expect(cancelTiming(b, at(-1))).toBe('late');
  });
  it('compares at whole-second precision, exactly like the SQL guard (code review 1)', () => {
    const boundary = at(-1440).getTime();
    for (const ms of [1, 500, 999]) expect(cancelTiming(b, new Date(boundary + ms))).toBe('early');
    expect(cancelTiming(b, new Date(boundary + 1000))).toBe('late');
    expect(cancelTiming(b, new Date(boundary - 1))).toBe('early');
  });
});

describe('time gates (§C.7, half-open windows, ±1 min)', () => {
  const v = { arrived_at: at(-10).toISOString(), review_deadline: at(300).toISOString() };
  it('arrival opens at A and ends at E; closeout after G', () => {
    expect(timeGate('arrive', b, null, at(-31))).toEqual({ ok: false, error: 'arrival_not_open' });
    expect(timeGate('arrive', b, null, at(-30)).ok).toBe(true);
    expect(timeGate('arrive', b, null, at(E - 1)).ok).toBe(true);
    expect(timeGate('arrive', b, null, at(E))).toEqual({ ok: false, error: 'visit_window_ended' });
    expect(timeGate('arrive', b, null, at(G))).toEqual({ ok: false, error: 'visit_closeout_pending' });
  });
  it('arrival grant and check-in are refused from E (consent after end, late check-in until E)', () => {
    for (const a of ['arrival_grant', 'check_in'] as const) {
      expect(timeGate(a, b, v, at(-29)).ok).toBe(true);
      expect(timeGate(a, b, v, at(E - 1)).ok).toBe(true);
      expect(timeGate(a, b, v, at(E))).toEqual({ ok: false, error: 'visit_window_ended' });
      expect(timeGate(a, b, v, at(G + 1))).toEqual({ ok: false, error: 'visit_closeout_pending' });
    }
  });
  it('check-out runs until G; late check-out only from G', () => {
    expect(timeGate('check_out', b, v, at(G - 1)).ok).toBe(true);
    expect(timeGate('check_out', b, v, at(G))).toEqual({ ok: false, error: 'visit_closeout_pending' });
    expect(timeGate('late_check_out', b, v, at(G - 1))).toEqual({ ok: false, error: 'check_out_still_open' });
    expect(timeGate('late_check_out', b, v, at(G)).ok).toBe(true);
  });
  it('no-show from S+30 until G; recipient unavailable 30 min after arrival until G', () => {
    expect(timeGate('no_show', b, null, at(29))).toEqual({ ok: false, error: 'no_show_too_early' });
    expect(timeGate('no_show', b, null, at(30)).ok).toBe(true);
    expect(timeGate('no_show', b, null, at(G))).toEqual({ ok: false, error: 'visit_closeout_pending' });
    expect(timeGate('recipient_unavailable', b, v, at(19))).toEqual({ ok: false, error: 'unavailable_too_early' });
    expect(timeGate('recipient_unavailable', b, v, at(20)).ok).toBe(true);
    expect(timeGate('recipient_unavailable', b, null, at(60))).toEqual({ ok: false, error: 'unavailable_too_early' });
  });
  it('dispute only before D; never without a deadline', () => {
    expect(timeGate('dispute', b, v, at(299)).ok).toBe(true);
    expect(timeGate('dispute', b, v, at(300))).toEqual({ ok: false, error: 'review_window_closed' });
    expect(timeGate('dispute', b, { arrived_at: null, review_deadline: null }, at(10))).toEqual({ ok: false, error: 'review_window_closed' });
  });
  it('STOP, emergency, refusal, confirmation and moderator actions are never time-gated (R2.1-1)', () => {
    for (const a of ['stop', 'emergency', 'arrival_refuse', 'confirm', 'moderator_payout', 'moderator_release'] as const) {
      for (const m of [-5000, -31, 0, E, G, G + 10_000]) expect(timeGate(a, b, v, at(m)).ok).toBe(true);
    }
  });
});

describe('transition matrix (§C.4)', () => {
  const ctx = (m: number, extra: object = {}) => ({ now: at(m), booking: b, ...extra });
  it('normal path: arrive → grant → check-in → check-out → confirm', () => {
    expect(transition('scheduled', 'arrive', ctx(-10))).toEqual({ kind: 'visit', to: 'arrived' });
    expect(transition('arrived', 'arrival_grant', ctx(-5))).toEqual({ kind: 'visit', to: 'arrival_confirmed' });
    expect(transition('arrival_confirmed', 'check_in', ctx(0))).toEqual({ kind: 'visit', to: 'in_progress' });
    expect(transition('in_progress', 'check_out', ctx(100, { companionCapable: true }))).toEqual({ kind: 'visit', to: 'awaiting_review' });
    expect(transition('awaiting_review', 'confirm', ctx(200))).toEqual({ kind: 'close', basis: 'requester_confirmed', closeReason: 'completed', outcome: 'payout' });
  });
  it('check-in requires arrival_confirmed (P-08: never from arrived or scheduled)', () => {
    expect(transition('arrived', 'check_in', ctx(0))).toEqual({ kind: 'refuse', error: 'invalid_transition' });
    expect(transition('scheduled', 'check_in', ctx(0))).toEqual({ kind: 'refuse', error: 'invalid_transition' });
  });
  it('check-out never moves money; a restricted companion goes to needs_review (OD-M7-21)', () => {
    expect(transition('in_progress', 'check_out', ctx(100, { companionCapable: false }))).toEqual({ kind: 'visit', to: 'needs_review', reviewReason: 'companion_restricted' });
  });
  it('STOP outcomes by state (§C.4 STOP table)', () => {
    expect(transition('scheduled', 'stop', ctx(E - 1))).toEqual({ kind: 'delegate_m06', path: 'withdrawal' });
    expect(transition('scheduled', 'stop', ctx(E))).toMatchObject({ kind: 'close', basis: 'recipient_stopped', outcome: 'release' });
    expect(transition('arrived', 'stop', ctx(G + 100))).toMatchObject({ kind: 'close', basis: 'recipient_stopped' });
    expect(transition('arrival_confirmed', 'stop', ctx(G + 100))).toMatchObject({ kind: 'close', basis: 'recipient_stopped' });
    expect(transition('in_progress', 'stop', ctx(G + 100))).toEqual({ kind: 'visit', to: 'needs_review', reviewReason: 'recipient_stopped' });
    expect(transition('awaiting_review', 'stop', ctx(300))).toEqual({ kind: 'visit', to: 'needs_review', reviewReason: 'recipient_objection' });
    expect(transition('disputed', 'stop', ctx(300))).toEqual({ kind: 'record_only' });
    expect(transition('needs_review', 'stop', ctx(300))).toEqual({ kind: 'record_only' });
    expect(transition('closed', 'stop', ctx(300))).toEqual({ kind: 'refuse', error: 'visit_closed' });
  });
  it('emergency: M06 cancel before S, release before check-in, review after check-in', () => {
    expect(transition('scheduled', 'emergency', ctx(S - 1))).toEqual({ kind: 'delegate_m06', path: 'emergency_cancel' });
    expect(transition('scheduled', 'emergency', ctx(S))).toMatchObject({ kind: 'close', basis: 'emergency_pre_checkin', outcome: 'release' });
    expect(transition('arrived', 'emergency', ctx(S))).toMatchObject({ kind: 'close', basis: 'emergency_pre_checkin' });
    expect(transition('in_progress', 'emergency', ctx(G + 1))).toEqual({ kind: 'visit', to: 'needs_review', reviewReason: 'emergency_after_checkin' });
  });
  it('refusal, unavailable, no-show and dispute', () => {
    expect(transition('arrived', 'arrival_refuse', ctx(G + 1))).toMatchObject({ kind: 'close', basis: 'arrival_refused', outcome: 'release' });
    expect(transition('arrived', 'recipient_unavailable', ctx(30))).toMatchObject({ kind: 'close', basis: 'recipient_unavailable' });
    expect(transition('scheduled', 'no_show', ctx(30))).toMatchObject({ kind: 'close', basis: 'companion_no_show' });
    expect(transition('awaiting_review', 'dispute', ctx(200))).toEqual({ kind: 'visit', to: 'disputed' });
    expect(transition('disputed', 'confirm', ctx(200))).toEqual({ kind: 'refuse', error: 'invalid_transition' });
  });
  it('moderator outcomes only from disputed / needs_review', () => {
    for (const s of ['disputed', 'needs_review'] as const) {
      expect(transition(s, 'moderator_payout', ctx(300))).toMatchObject({ kind: 'close', basis: 'moderator_payout', outcome: 'payout' });
      expect(transition(s, 'moderator_release', ctx(300))).toMatchObject({ kind: 'close', basis: 'moderator_release', outcome: 'release' });
    }
    expect(transition('awaiting_review', 'moderator_payout', ctx(300))).toEqual({ kind: 'refuse', error: 'invalid_transition' });
  });
  it('late check-out: review from in_progress, record-only after checkout_missing', () => {
    expect(transition('in_progress', 'late_check_out', ctx(G))).toEqual({ kind: 'visit', to: 'needs_review', reviewReason: 'checkout_late' });
    expect(transition('needs_review', 'late_check_out', ctx(G + 5, { reviewReason: 'checkout_missing' }))).toEqual({ kind: 'record_only' });
    expect(transition('needs_review', 'late_check_out', ctx(G + 5, { reviewReason: 'recipient_stopped' }))).toEqual({ kind: 'refuse', error: 'invalid_transition' });
  });
});

describe('close-out sweep (V13)', () => {
  const base = { booking: b, auto: true, disputed: false, blockingIncidentOpenOrTriaged: false };
  const v = { arrived_at: at(-10).toISOString(), review_deadline: at(400).toISOString() };
  it('does nothing before G (or before D for review)', () => {
    for (const s of ['scheduled', 'arrived', 'arrival_confirmed', 'in_progress'] as const) expect(sweepOutcome({ ...base, state: s, visit: v, now: at(G - 1) })).toBeNull();
    expect(sweepOutcome({ ...base, state: 'awaiting_review', visit: v, now: at(399) })).toBeNull();
  });
  it('closes overdue visits at G with release; missing checkout goes to review', () => {
    expect(sweepOutcome({ ...base, state: 'scheduled', visit: null, now: at(G) })).toMatchObject({ basis: 'no_visit', outcome: 'release' });
    expect(sweepOutcome({ ...base, state: 'arrived', visit: v, now: at(G) })).toMatchObject({ basis: 'recipient_unavailable' });
    expect(sweepOutcome({ ...base, state: 'arrival_confirmed', visit: v, now: at(G) })).toMatchObject({ basis: 'not_checked_in' });
    expect(sweepOutcome({ ...base, state: 'in_progress', visit: v, now: at(G) })).toEqual({ kind: 'visit', to: 'needs_review', reviewReason: 'checkout_missing' });
  });
  it('auto-settles only a clean visit at D; never a disputed one', () => {
    expect(sweepOutcome({ ...base, state: 'awaiting_review', visit: v, now: at(400) })).toMatchObject({ basis: 'auto_window', closeReason: 'auto_settled', outcome: 'payout' });
    expect(sweepOutcome({ ...base, disputed: true, state: 'awaiting_review', visit: v, now: at(400) })).toBeNull();
    expect(sweepOutcome({ ...base, blockingIncidentOpenOrTriaged: true, state: 'awaiting_review', visit: v, now: at(400) })).toMatchObject({ reviewReason: 'incident_open' });
    expect(sweepOutcome({ ...base, auto: false, authorityValid: false, state: 'awaiting_review', visit: v, now: at(400) })).toMatchObject({ reviewReason: 'authority_lapsed' });
    expect(sweepOutcome({ ...base, auto: false, state: 'awaiting_review', visit: v, now: at(400) })).toMatchObject({ reviewReason: 'companion_restricted' });
  });
  it('never touches disputed, needs_review or closed visits', () => {
    for (const s of ['disputed', 'needs_review', 'closed'] as const) expect(sweepOutcome({ ...base, state: s, visit: v, now: at(10_000) })).toBeNull();
  });
});

describe('revocation by state (§C.5; Batch 2 behaviour)', () => {
  it('maps each state per the plan', () => {
    expect(revocationOutcome('scheduled', b, at(-1))).toEqual({ kind: 'm06' });
    expect(revocationOutcome('scheduled', b, at(0))).toMatchObject({ kind: 'close', basis: 'authority_revoked' });
    expect(revocationOutcome('arrived', b, at(0))).toMatchObject({ kind: 'close', basis: 'authority_revoked' });
    expect(revocationOutcome('in_progress', b, at(0))).toEqual({ kind: 'visit', to: 'needs_review', reviewReason: 'authority_revoked' });
    expect(revocationOutcome('awaiting_review', b, at(200))).toEqual({ kind: 'visit', to: 'needs_review', reviewReason: 'authority_lapsed' });
    for (const s of ['disputed', 'needs_review', 'closed'] as const) expect(revocationOutcome(s, b, at(200))).toEqual({ kind: 'none' });
  });
});

describe('settlement bases', () => {
  it('splits pre-visit, legacy and visit-bound bases; only three are payouts', () => {
    expect(SETTLEMENT_BASES).toHaveLength(PRE_VISIT_BASES.length + 1 + VISIT_BOUND_BASES.length);
    expect(new Set(SETTLEMENT_BASES).size).toBe(SETTLEMENT_BASES.length);
    for (const basis of SETTLEMENT_BASES) expect(outcomeOf(basis)).toBe((PAYOUT_BASES as readonly string[]).includes(basis) ? 'payout' : 'release');
    expect(isPreVisitBasis('emergency_prestart')).toBe(true);
    expect(isVisitBoundBasis('emergency_prestart')).toBe(false);
    expect(isVisitBoundBasis('emergency_pre_checkin')).toBe(true);
    expect(isPreVisitBasis('m06_legacy')).toBe(false);
    expect(isVisitBoundBasis('m06_legacy')).toBe(false);
  });
  it('maps every visit-bound basis to a distinct close reason (§D.2)', () => {
    const reasons = VISIT_BOUND_BASES.map((x) => BASIS_CLOSE_REASON[x]);
    expect(new Set(reasons).size).toBe(VISIT_BOUND_BASES.length);
    expect([...reasons].sort()).toEqual([...VISIT_CLOSE_REASONS].sort());
    expect(BASIS_CLOSE_REASON.requester_confirmed).toBe('completed');
    expect(BASIS_CLOSE_REASON.auto_window).toBe('auto_settled');
  });
  it('chooses the M06 pre-visit basis (§D.8)', () => {
    expect(preVisitBasisFor('requester_cancelled', b, at(-1440))).toBe('party_cancel_early');
    expect(preVisitBasisFor('companion_cancelled', b, at(-60))).toBe('party_cancel_late');
    expect(preVisitBasisFor('consent_withdrawn', b, at(-60))).toBe('consent_withdrawn_prior');
    expect(preVisitBasisFor('manager_authority_revoked', b, at(-60))).toBe('authority_revoked_prestart');
  });
});

describe('authority and rights predicates (§C.3)', () => {
  const managerA: AuthorityFacts = { binding: { relation: 'manager', manager_auth_id: 'ma-a' }, boundAuthStatus: 'active', boundManagerAccountId: 'p-li-daughter', recipientSelfAccountId: null };
  const revokedA: AuthorityFacts = { ...managerA, boundAuthStatus: 'revoked' };
  const self: AuthorityFacts = { binding: { relation: 'self', manager_auth_id: null }, boundAuthStatus: null, boundManagerAccountId: null, recipientSelfAccountId: 'p-wang' };
  const unbound: AuthorityFacts = { binding: { relation: 'unbound', manager_auth_id: null }, boundAuthStatus: null, boundManagerAccountId: null, recipientSelfAccountId: null };
  it('REL holds only for self or an ACTIVE bound authorization; generation B never satisfies A', () => {
    expect(REL(managerA)).toBe(true);
    expect(REL(revokedA)).toBe(false); // re-authorization creates a new id: the bound one stays revoked
    expect(REL(self)).toBe(true);
    expect(REL(unbound)).toBe(false);
    expect(REL({ ...managerA, binding: null })).toBe(false);
  });
  it('REL_ACTOR is the bound requester only', () => {
    expect(REL_ACTOR('p-li-daughter', managerA)).toBe(true);
    expect(REL_ACTOR('p-li-daughter', revokedA)).toBe(false);
    expect(REL_ACTOR('p-chen', managerA)).toBe(false);
    expect(REL_ACTOR('p-wang', self)).toBe(true);
  });
  it('a restricted requester may dispute but never confirm (OD-M7-10)', () => {
    expect(DISPUTE('p-li-daughter', managerA)).toBe(true);
    expect(CONFIRM('p-li-daughter', managerA, false, true)).toBe(false);
    expect(CONFIRM('p-li-daughter', managerA, true, false)).toBe(false);
    expect(CONFIRM('p-li-daughter', managerA, true, true)).toBe(true);
    expect(DISPUTE('p-li-daughter', revokedA)).toBe(false);
  });
  it('START needs REL and both capabilities; AUTO ignores the requester capability', () => {
    expect(START(managerA, { requesterCapable: true, companionCapable: true })).toBe(true);
    expect(START(managerA, { requesterCapable: false, companionCapable: true })).toBe(false);
    expect(AUTO(managerA, true)).toBe(true);
    expect(AUTO(managerA, false)).toBe(false);
    expect(AUTO(revokedA, true)).toBe(false);
  });
  it('RCPT is mutually exclusive and never the manager or companion', () => {
    expect(RCPT({ accountId: 'p-wang', operatorContext: false }, 'p-wang', 'p-chen')).toBe(true);
    expect(RCPT({ accountId: null, operatorContext: true }, 'p-wang', 'p-chen')).toBe(false);
    expect(RCPT({ accountId: null, operatorContext: true }, null, 'p-chen')).toBe(true);
    expect(RCPT({ accountId: 'p-li-daughter', operatorContext: false }, null, 'p-chen')).toBe(false);
    expect(RCPT({ accountId: 'p-chen', operatorContext: false }, 'p-chen', 'p-chen')).toBe(false);
  });
  it('canFile / canBlock separate history reading from blocking authority (IC-M7-2)', () => {
    const r = { canReadM06: false, recipientChannel: false, isCompanion: false, relActor: false, settled: false };
    expect(canFile({ ...r, canReadM06: true })).toBe(true); // A1 / unbound reader: may file
    expect(canBlock({ ...r, canReadM06: true })).toBe(false); // … but never blocking (OD-M7-31)
    expect(canBlock({ ...r, recipientChannel: true })).toBe(true);
    expect(canBlock({ ...r, isCompanion: true })).toBe(true);
    expect(canBlock({ ...r, relActor: true })).toBe(true);
    expect(canBlock({ ...r, relActor: true, settled: true })).toBe(false);
    expect(canFile(r)).toBe(false);
  });
});

describe('replay vs stale version', () => {
  const v = { version: 3, last_action: 'check_out', last_actor: 'p-chen', state: 'awaiting_review' as const };
  it('proceeds at the current version; replays one exact repeat; otherwise stale', () => {
    expect(versionDecision(v, 3, 'check_out', 'p-chen', 'awaiting_review')).toBe('proceed');
    expect(versionDecision(v, 2, 'check_out', 'p-chen', 'awaiting_review')).toBe('replay');
    expect(versionDecision(v, 2, 'check_out', 'p-zhou', 'awaiting_review')).toBe('stale');
    expect(versionDecision(v, 2, 'check_in', 'p-chen', 'awaiting_review')).toBe('stale');
    expect(versionDecision(v, 1, 'check_out', 'p-chen', 'awaiting_review')).toBe('stale');
    expect(versionDecision(v, 4, 'check_out', 'p-chen', 'awaiting_review')).toBe('stale');
    expect(versionDecision(null, 0, 'arrive', 'p-chen', 'arrived')).toBe('proceed');
  });
});

describe('effective status, money and D3 (§C.8, §C.9)', () => {
  it('projects every state', () => {
    expect(effectiveStatus({ status: 'pending' }, null)).toBe('pending');
    expect(effectiveStatus({ status: 'cancelled' }, null)).toBe('cancelled');
    expect(effectiveStatus({ status: 'confirmed' }, null)).toBe('scheduled');
    for (const s of ['arrived', 'arrival_confirmed', 'in_progress'] as const) expect(effectiveStatus({ status: 'confirmed' }, { state: s, close_reason: null })).toBe('visit_active');
    expect(effectiveStatus({ status: 'confirmed' }, { state: 'disputed', close_reason: null })).toBe('disputed');
    expect(effectiveStatus({ status: 'confirmed' }, { state: 'closed', close_reason: 'companion_no_show' })).toBe('closed:companion_no_show');
  });
  it('money indicator', () => {
    expect(moneyIndicator({ hasCharge: false, hasRelease: false, hasPayout: false })).toBe('none');
    expect(moneyIndicator({ hasCharge: true, hasRelease: false, hasPayout: false })).toBe('held');
    expect(moneyIndicator({ hasCharge: true, hasRelease: true, hasPayout: false })).toBe('released');
    expect(moneyIndicator({ hasCharge: true, hasRelease: false, hasPayout: true })).toBe('paid_out');
  });
  it('D3 is allowed only while scheduled or visit_active', () => {
    expect(d3StateAllows('scheduled')).toBe(true);
    expect(d3StateAllows('visit_active')).toBe(true);
    for (const s of ['awaiting_review', 'disputed', 'needs_review', 'closed:completed', 'cancelled'] as const) expect(d3StateAllows(s)).toBe(false);
  });
});

describe('binding back-fill (§C.5; OD-M7-19)', () => {
  const bk = { id: 'bk-1', recipient_id: 'r-li', requester_account_id: 'p-li-daughter', created_at: '2026-11-20T00:00:00.000Z' };
  const a = (id: string, eff: string | null, rev: string | null, extra: object = {}) => ({ id, recipient_id: 'r-li', manager_account_id: 'p-li-daughter', effective_at: eff, revoked_at: rev, ...extra });
  it('self when the requester is the recipient account', () => {
    expect(backfillBinding({ ...bk, requester_account_id: 'p-wang' }, 'p-wang', [])).toEqual({ relation: 'self', manager_auth_id: null });
  });
  it('binds the single covering authorization (even if later revoked)', () => {
    expect(backfillBinding(bk, null, [a('ma-1', '2026-11-17T00:00:00.000Z', '2026-11-21T00:00:00.000Z')])).toEqual({ relation: 'manager', manager_auth_id: 'ma-1' });
  });
  it('excludes intervals that do not cover creation, and other managers or recipients', () => {
    const list = [
      a('ma-old', '2026-11-01T00:00:00.000Z', '2026-11-20T00:00:00.000Z'), // revoked exactly at creation
      a('ma-new', '2026-11-20T00:00:01.000Z', null), // effective after creation
      a('ma-other', '2026-11-01T00:00:00.000Z', null, { recipient_id: 'r-wang' }),
      a('ma-pending', null, null),
    ];
    expect(backfillBinding(bk, null, list)).toEqual({ relation: 'unbound', manager_auth_id: null });
  });
  it('ambiguous → unbound (fail-safe)', () => {
    const list = [a('ma-1', '2026-11-01T00:00:00.000Z', null), a('ma-2', '2026-11-02T00:00:00.000Z', null)];
    expect(backfillBinding(bk, null, list)).toEqual({ relation: 'unbound', manager_auth_id: null });
  });
});
