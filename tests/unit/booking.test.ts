// M06 T1: pure booking domain (M06_PLAN.md §4–§7; OD-M6-1…18; C1–C4; AUTH-M06-B1).
import { describe, expect, it } from 'vitest';
import {
  BOOKING_ID_RE,
  type BookingRow,
  bookingActionability,
  bookingRevocationPlan,
  type ConsentRow,
  consentChannel,
  COMPANION_BOOKING_VIEW_KEYS,
  companionBookingView,
  confirmedPhase,
  effectivelyLive,
  IDEMPOTENCY_KEY_RE,
  isRecipientDecline,
  latestConsent,
  type LedgerRow,
  type MeetingPlaceRow,
  nextBookingWrite,
  overlaps,
  PARTY_BOOKING_VIEW_KEYS,
  partyBookingView,
  parseCreateBookingBody,
  parseDecisionBody,
  parseOpsConsentBody,
  parsePayBody,
  parseVersionBody,
  payDecision,
  type ProgressFlags,
  proposalTransitionAfterEnd,
  rescheduleCheck,
  staleReason,
  startMinOf,
  venueCompatible,
} from '../../src/domain/booking.ts';
import type { ProposalRow } from '../../src/domain/negotiation.ts';

const at = (local: string) => new Date(Date.parse(`${local}:00Z`) - 8 * 3600_000);
const NOW = at('2026-12-01T10:00');
const KEY = '3f2504e0-4f89-41d3-9a0c-0305e82c3301';
const KEY2 = '9b1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6d';

const proposal = (o: Partial<ProposalRow> = {}): ProposalRow => ({
  id: 'ng-0000000000000001',
  origin: 'profile',
  order_id: null,
  order_revision: null,
  profile_id: 'cp-7e2b9c4f1a08d653',
  requester_account_id: 'p-li-daughter',
  recipient_id: 'r-li',
  companion_account_id: 'p-chen',
  category: 'chat',
  place_type: 'home',
  city_code: 'beijing',
  area_code: 'bj-xicheng',
  status: 'agreed',
  close_reason: null,
  current_revision: 2,
  agreed_revision: 2,
  reserved: 0,
  created_at: '2026-11-30T00:00:00.000Z',
  updated_at: '2026-11-30T00:00:00.000Z',
  ...o,
});

const booking = (o: Partial<BookingRow> = {}): BookingRow => ({
  id: 'bk-0000000000000001',
  proposal_id: 'ng-0000000000000001',
  revision_no: 2,
  recipient_id: 'r-li',
  requester_account_id: 'p-li-daughter',
  companion_account_id: 'p-chen',
  meeting_place_id: 'mp-0000000000000001',
  start_local: '2026-12-21T15:00',
  start_min: startMinOf('2026-12-21T15:00'),
  end_min: startMinOf('2026-12-21T15:00') + 90,
  duration_min: 90,
  amount_fen: 6000,
  status: 'pending',
  end_reason: null,
  version: 1,
  consent_seq: 0,
  venue_accepted_at: null,
  venue_accepted_by: null,
  created_at: '2026-12-01T02:00:00.000Z',
  updated_at: '2026-12-01T02:00:00.000Z',
  confirmed_at: null,
  ended_at: null,
  ...o,
});

const accepted = (o: Partial<BookingRow> = {}) =>
  booking({ venue_accepted_at: '2026-12-01T02:01:00.000Z', venue_accepted_by: 'p-chen', version: 2, ...o });

const consent = (seq: number, decision: ConsentRow['decision'], o: Partial<ConsentRow> = {}): ConsentRow => ({
  id: `vc-${String(seq).padStart(16, '0')}`,
  booking_id: 'bk-0000000000000001',
  seq,
  revision_no: 2,
  meeting_place_id: 'mp-0000000000000001',
  stage: 'prior',
  decision,
  method: 'operator_simulation',
  actor: 'operator',
  at: '2026-12-01T02:02:00.000Z',
  ...o,
});

const READY: ProgressFlags = { requesterRelation: true, requesterCapable: true, companionCapable: true, sourceAvailable: true };

describe('time helpers', () => {
  it('startMinOf matches the SQL formula (Beijing local → UTC epoch minutes)', () => {
    expect(startMinOf('2026-12-19T10:00')).toBe(Date.parse('2026-12-19T02:00:00Z') / 60000);
    expect(Number.isNaN(startMinOf('bad'))).toBe(true);
  });
  it('overlaps is half-open', () => {
    expect(overlaps([0, 60], [60, 120])).toBe(false);
    expect(overlaps([0, 61], [60, 120])).toBe(true);
    expect(overlaps([10, 20], [0, 100])).toBe(true);
  });
  it('confirmedPhase boundaries: start−1, start, end−1, end', () => {
    const b = booking({ status: 'confirmed' });
    const s = b.start_min * 60000;
    const e = b.end_min * 60000;
    expect(confirmedPhase(b, new Date(s - 60000))).toBe('before_start');
    expect(confirmedPhase(b, new Date(s))).toBe('in_window');
    expect(confirmedPhase(b, new Date(e - 60000))).toBe('in_window');
    expect(confirmedPhase(b, new Date(e))).toBe('after_end');
  });
});

describe('effectivelyLive and staleness (Blocker 2)', () => {
  it('live only for pending + agreed at exactly the revision + future start + requester relation', () => {
    expect(effectivelyLive(booking(), proposal(), true, NOW)).toBe(true);
    expect(effectivelyLive(booking({ status: 'confirmed' }), proposal(), true, NOW)).toBe(false);
    expect(effectivelyLive(booking(), proposal({ status: 'open', agreed_revision: null, current_revision: 3 }), true, NOW)).toBe(false);
    expect(effectivelyLive(booking(), proposal({ current_revision: 3, agreed_revision: 3 }), true, NOW)).toBe(false);
    expect(effectivelyLive(booking(), proposal({ status: 'withdrawn', agreed_revision: null }), true, NOW)).toBe(false);
    expect(effectivelyLive(booking(), proposal(), false, NOW)).toBe(false);
    expect(effectivelyLive(booking(), proposal(), true, at('2026-12-21T15:00'))).toBe(false);
  });
  it('staleReason gives the true reason', () => {
    expect(staleReason(booking(), proposal(), NOW)).toBeNull();
    expect(staleReason(booking(), proposal({ status: 'open', agreed_revision: null, current_revision: 3 }), NOW)).toBe('terms_changed');
    expect(staleReason(booking(), proposal({ status: 'withdrawn', agreed_revision: null }), NOW)).toBe('proposal_closed');
    expect(staleReason(booking(), proposal({ status: 'lapsed', close_reason: 'expired', agreed_revision: null }), NOW)).toBe('expired');
    expect(staleReason(booking(), proposal(), at('2026-12-21T15:00'))).toBe('expired');
  });
});

describe('consent channel (OD-M6-2; mutually exclusive per recipient)', () => {
  it('own account vs OPS', () => {
    expect(consentChannel({ id: 'r-wang', self_account_id: 'p-wang' })).toBe('self_account');
    expect(consentChannel({ id: 'r-li', self_account_id: null })).toBe('operator_simulation');
  });
  it('latestConsent picks the highest seq', () => {
    expect(latestConsent([])).toBeNull();
    expect(latestConsent([consent(2, 'refuse'), consent(1, 'grant')])?.decision).toBe('refuse');
  });
});

describe('bookingActionability (one authoritative function)', () => {
  const ctx = (b: BookingRow, consents: ConsentRow[] = [], p: ProposalRow = proposal(), flags: ProgressFlags = READY, now = NOW) => ({
    booking: b,
    proposal: p,
    consents,
    flags,
    now,
  });
  it('venue accept/decline: needs progressReady and an undecided venue', () => {
    expect(bookingActionability(ctx(booking()), 'venue')).toEqual({ ok: true });
    expect(bookingActionability(ctx(accepted()), 'venue')).toEqual({ ok: false, error: 'invalid_transition' });
    expect(bookingActionability(ctx(booking(), [], proposal({ status: 'open', agreed_revision: null, current_revision: 3 })), 'venue')).toEqual({
      ok: false,
      error: 'booking_unavailable',
    });
    expect(bookingActionability(ctx(booking(), [], proposal(), { ...READY, companionCapable: false }), 'venue')).toEqual({
      ok: false,
      error: 'booking_unavailable',
    });
  });
  it('grant: venue first; never twice; not while stale; not while the requester is restricted', () => {
    expect(bookingActionability(ctx(booking()), 'grant')).toEqual({ ok: false, error: 'venue_not_agreed' });
    expect(bookingActionability(ctx(accepted()), 'grant')).toEqual({ ok: true });
    expect(bookingActionability(ctx(accepted({ consent_seq: 1 }), [consent(1, 'grant')]), 'grant')).toEqual({ ok: false, error: 'invalid_transition' });
    expect(bookingActionability(ctx(accepted(), [], proposal(), { ...READY, requesterCapable: false }), 'grant')).toEqual({
      ok: false,
      error: 'booking_unavailable',
    });
  });
  it('refuse: allowed while live (even when restricted), not after a grant', () => {
    expect(bookingActionability(ctx(accepted(), [], proposal(), { ...READY, requesterCapable: false }), 'refuse')).toEqual({ ok: true });
    expect(bookingActionability(ctx(accepted({ consent_seq: 1 }), [consent(1, 'grant')]), 'refuse')).toEqual({ ok: false, error: 'invalid_transition' });
    expect(bookingActionability(ctx(booking()), 'refuse')).toEqual({ ok: false, error: 'venue_not_agreed' });
    expect(bookingActionability(ctx(accepted(), [], proposal({ current_revision: 3, agreed_revision: 3 })), 'refuse')).toEqual({
      ok: false,
      error: 'booking_unavailable',
    });
  });
  it('withdraw: after a grant while live; confirmed until the scheduled end', () => {
    const granted = accepted({ consent_seq: 1 });
    expect(bookingActionability(ctx(granted, [consent(1, 'grant')]), 'withdraw')).toEqual({ ok: true });
    expect(bookingActionability(ctx(accepted()), 'withdraw')).toEqual({ ok: false, error: 'invalid_transition' });
    const conf = accepted({ consent_seq: 1, status: 'confirmed', confirmed_at: 'x' });
    const s = conf.start_min * 60000;
    const e = conf.end_min * 60000;
    // A confirmed booking's proposal may already have lapsed at its start — withdrawal still works.
    const lapsed = proposal({ status: 'lapsed', close_reason: 'expired', agreed_revision: null });
    expect(bookingActionability(ctx(conf, [consent(1, 'grant')], lapsed, READY, new Date(s + 1000)), 'withdraw')).toEqual({ ok: true });
    expect(bookingActionability(ctx(conf, [consent(1, 'grant')], proposal(), READY, new Date(s - 1000)), 'withdraw')).toEqual({ ok: true });
    expect(bookingActionability(ctx(conf, [consent(1, 'grant')], lapsed, READY, new Date(e)), 'withdraw')).toEqual({
      ok: false,
      error: 'visit_window_ended',
    });
    expect(bookingActionability(ctx(booking({ status: 'void', end_reason: 'venue_declined' })), 'withdraw')).toEqual({
      ok: false,
      error: 'booking_unavailable',
    });
  });
  it('party cancel: pending while live, confirmed only before the start', () => {
    expect(bookingActionability(ctx(booking()), 'cancel')).toEqual({ ok: true });
    const conf = accepted({ consent_seq: 1, status: 'confirmed', confirmed_at: 'x' });
    expect(bookingActionability(ctx(conf, [consent(1, 'grant')]), 'cancel')).toEqual({ ok: true });
    expect(bookingActionability(ctx(conf, [consent(1, 'grant')], proposal(), READY, new Date(conf.start_min * 60000)), 'cancel')).toEqual({
      ok: false,
      error: 'visit_started',
    });
    expect(bookingActionability(ctx(booking({ status: 'cancelled', end_reason: 'requester_cancelled' })), 'cancel')).toEqual({
      ok: false,
      error: 'booking_unavailable',
    });
  });
});

describe('nextBookingWrite (U1–U5 only)', () => {
  const now = new Date('2026-12-01T03:00:00.000Z');
  it('U1 venue accept', () => {
    const r = nextBookingWrite(booking(), { kind: 'venue_accept', companionId: 'p-chen' }, now);
    expect(r).toMatchObject({ status: 'pending', version: 2, venue_accepted_by: 'p-chen', venue_accepted_at: now.toISOString(), consent_seq: 0 });
  });
  it('U2 grant bumps consent_seq only', () => {
    expect(nextBookingWrite(accepted(), { kind: 'grant' }, now)).toMatchObject({ status: 'pending', version: 3, consent_seq: 1 });
  });
  it('U3 void with or without a consent row', () => {
    expect(nextBookingWrite(accepted(), { kind: 'void', reason: 'consent_refused' }, now)).toMatchObject({
      status: 'void',
      end_reason: 'consent_refused',
      consent_seq: 1,
      ended_at: now.toISOString(),
    });
    expect(nextBookingWrite(booking(), { kind: 'void', reason: 'venue_declined' }, now)).toMatchObject({ status: 'void', consent_seq: 0 });
  });
  it('U4 confirm and U5 cancel', () => {
    const c = nextBookingWrite(accepted({ consent_seq: 1, version: 3 }), { kind: 'confirm' }, now);
    expect(c).toMatchObject({ status: 'confirmed', confirmed_at: now.toISOString(), version: 4, consent_seq: 1 });
    const x = nextBookingWrite(c, { kind: 'cancel', reason: 'consent_withdrawn' }, now);
    expect(x).toMatchObject({ status: 'cancelled', end_reason: 'consent_withdrawn', consent_seq: 2, version: 5 });
    expect(nextBookingWrite(c, { kind: 'cancel', reason: 'companion_cancelled' }, now)).toMatchObject({ consent_seq: 1 });
  });
  it('identity columns are never patched', () => {
    const b = booking();
    const r = nextBookingWrite(b, { kind: 'venue_accept', companionId: 'p-chen' }, now);
    for (const k of ['id', 'proposal_id', 'revision_no', 'recipient_id', 'requester_account_id', 'companion_account_id', 'meeting_place_id', 'start_local', 'start_min', 'end_min', 'duration_min', 'amount_fen', 'created_at'] as const) {
      expect(r[k]).toBe(b[k]);
    }
  });
});

describe('Option D: rescheduleCheck (D-1, D-2a/b/c, D-3)', () => {
  const declined = (rev: number, start: string, dur: number, reason: BookingRow['end_reason'] = 'consent_refused') =>
    booking({ id: `bk-00000000000000${rev}${dur}`.slice(0, 19), revision_no: rev, start_local: start, duration_min: dur, status: 'void', end_reason: reason });
  it('no declines: anything goes', () => {
    expect(rescheduleCheck([], { revision_no: 2, start_local: '2026-12-21T15:00', duration_min: 90 })).toEqual({ ok: true });
    expect(rescheduleCheck([booking({ status: 'void', end_reason: 'venue_declined' })], { revision_no: 2, start_local: '2026-12-21T15:00', duration_min: 90 })).toEqual({ ok: true });
  });
  it('D-1: the declined revision can never be re-requested', () => {
    expect(rescheduleCheck([declined(2, '2026-12-21T15:00', 90)], { revision_no: 2, start_local: '2026-12-21T15:00', duration_min: 90 })).toEqual({
      ok: false,
      error: 'recipient_declined',
    });
  });
  it('D-2b: a price-only change is refused', () => {
    expect(rescheduleCheck([declined(2, '2026-12-21T15:00', 90)], { revision_no: 3, start_local: '2026-12-21T15:00', duration_min: 90 })).toEqual({
      ok: false,
      error: 'reschedule_required',
    });
  });
  it('D-2: a time or duration change is allowed once', () => {
    expect(rescheduleCheck([declined(2, '2026-12-21T15:00', 90)], { revision_no: 3, start_local: '2026-12-22T15:00', duration_min: 90 })).toEqual({ ok: true });
    expect(rescheduleCheck([declined(2, '2026-12-21T15:00', 90)], { revision_no: 3, start_local: '2026-12-21T15:00', duration_min: 60 })).toEqual({ ok: true });
  });
  it('D-2c: only one rescheduled revision; retries on it stay allowed', () => {
    const r3 = booking({ id: 'bk-0000000000000003', revision_no: 3, start_local: '2026-12-22T15:00', status: 'void', end_reason: 'venue_declined' });
    const dec = declined(2, '2026-12-21T15:00', 90);
    expect(rescheduleCheck([dec, r3], { revision_no: 3, start_local: '2026-12-22T15:00', duration_min: 90 })).toEqual({ ok: true });
    expect(rescheduleCheck([dec, r3], { revision_no: 4, start_local: '2026-12-22T16:00', duration_min: 90 })).toEqual({ ok: false, error: 'reschedule_used' });
  });
  it('D-3: two declines end everything; withdrawals count as declines', () => {
    const d1 = declined(2, '2026-12-21T15:00', 90);
    const d2 = declined(3, '2026-12-22T15:00', 90, 'consent_withdrawn');
    expect(rescheduleCheck([d1, d2], { revision_no: 4, start_local: '2026-12-22T16:00', duration_min: 60 })).toEqual({ ok: false, error: 'recipient_declined' });
    expect(isRecipientDecline(d2)).toBe(true);
    expect(isRecipientDecline(booking({ status: 'void', end_reason: 'venue_declined' }))).toBe(false);
  });
});

describe('proposalTransitionAfterEnd', () => {
  it('withdraw live future proposals, lapse expired ones, never touch terminal ones', () => {
    expect(proposalTransitionAfterEnd(proposal(), '2026-12-21T15:00', NOW)).toBe('withdraw');
    expect(proposalTransitionAfterEnd(proposal(), '2026-12-21T15:00', at('2026-12-21T15:00'))).toBe('lapse_expired');
    expect(proposalTransitionAfterEnd(proposal({ status: 'open', agreed_revision: null }), '2026-12-21T15:00', NOW)).toBe('withdraw');
    expect(proposalTransitionAfterEnd(proposal({ status: 'withdrawn', agreed_revision: null }), '2026-12-21T15:00', NOW)).toBe('none');
  });
});

describe('payDecision P1–P8 (C1; authority before the key)', () => {
  const charge = (o: Partial<LedgerRow> = {}): LedgerRow => ({
    id: 'ml-0000000000000001',
    booking_id: 'bk-0000000000000001',
    kind: 'charge',
    amount_fen: 6000,
    payer_account_id: 'p-li-daughter',
    idempotency_key: KEY,
    at: 'x',
    ...o,
  });
  const base = {
    actorId: 'p-li-daughter',
    booking: accepted({ consent_seq: 1, version: 3 }) as BookingRow | undefined,
    payerRelation: true,
    payerCapable: true,
    input: { expectedVersion: 3, idempotencyKey: KEY } as unknown,
    keyCharge: null as LedgerRow | null,
    bookingCharge: null as LedgerRow | null,
    progressReady: true,
    latestDecision: 'grant' as ConsentRow['decision'] | null,
    overlap: false,
  };
  it('happy path charges', () => {
    expect(payDecision(base)).toEqual({ ok: true, action: 'charge', key: KEY });
  });
  it('C1: a lazy key lookup is never called when P2–P5 refuse, and is called once otherwise', () => {
    const calls: string[] = [];
    const lookup = (k: string) => (calls.push(k), null);
    for (const refused of [{ actorId: 'p-chen' }, { booking: undefined }, { payerRelation: false }, { payerCapable: false }, { input: { expectedVersion: 3 } }]) {
      expect(payDecision({ ...base, ...refused, keyCharge: lookup }).ok).toBe(false);
    }
    expect(calls).toEqual([]);
    expect(payDecision({ ...base, keyCharge: lookup })).toEqual({ ok: true, action: 'charge', key: KEY });
    expect(calls).toEqual([KEY]);
  });
  it('P2/P3: not the payer or no longer authorized → identical not_found, before any key handling', () => {
    expect(payDecision({ ...base, actorId: 'p-chen' })).toEqual({ ok: false, error: 'not_found' });
    expect(payDecision({ ...base, booking: undefined })).toEqual({ ok: false, error: 'not_found' });
    expect(payDecision({ ...base, payerRelation: false, keyCharge: charge() })).toEqual({ ok: false, error: 'not_found' });
  });
  it('P4: restricted payer → 403 even with the original key', () => {
    expect(payDecision({ ...base, payerCapable: false, keyCharge: charge() })).toEqual({ ok: false, error: 'requester_not_eligible' });
  });
  it('P5: strict body', () => {
    expect(payDecision({ ...base, input: { expectedVersion: 3, idempotencyKey: 'nope' } })).toMatchObject({ ok: false, error: 'invalid_field' });
    expect(payDecision({ ...base, input: { expectedVersion: 3, idempotencyKey: KEY, extra: 1 } })).toMatchObject({ ok: false, error: 'invalid_field' });
  });
  it('P6a: a key used on another booking (any payer) → generic refusal', () => {
    expect(payDecision({ ...base, keyCharge: charge({ booking_id: 'bk-0000000000000009', payer_account_id: 'p-wang' }) })).toEqual({
      ok: false,
      error: 'idempotency_key_reused',
    });
  });
  it('P6b–e: cancelled (even original key), void, replay, different key', () => {
    const conf = accepted({ consent_seq: 1, version: 4, status: 'confirmed', confirmed_at: 'x' });
    const cancelled = { ...conf, status: 'cancelled' as const, end_reason: 'consent_withdrawn' as const };
    expect(payDecision({ ...base, booking: cancelled, keyCharge: charge(), bookingCharge: charge() })).toEqual({ ok: false, error: 'booking_cancelled' });
    expect(payDecision({ ...base, booking: booking({ status: 'void', end_reason: 'venue_declined' }) })).toEqual({ ok: false, error: 'booking_unavailable' });
    expect(payDecision({ ...base, booking: conf, keyCharge: charge(), bookingCharge: charge() })).toEqual({ ok: true, action: 'replay' });
    expect(payDecision({ ...base, booking: conf, input: { expectedVersion: 4, idempotencyKey: KEY2 }, bookingCharge: charge() })).toEqual({
      ok: false,
      error: 'already_confirmed',
    });
  });
  it('P7/P7b: stale version and gates', () => {
    expect(payDecision({ ...base, input: { expectedVersion: 2, idempotencyKey: KEY } })).toEqual({ ok: false, error: 'stale_version' });
    expect(payDecision({ ...base, progressReady: false })).toEqual({ ok: false, error: 'booking_unavailable' });
    expect(payDecision({ ...base, latestDecision: null })).toEqual({ ok: false, error: 'consent_required' });
    expect(payDecision({ ...base, overlap: true })).toEqual({ ok: false, error: 'schedule_conflict' });
  });
});

describe('bookingRevocationPlan (OD-M6-9 Option B)', () => {
  const ctx = (now: Date) => ({ managerId: 'p-li-daughter', recipientId: 'r-li', now });
  const cur = (p: ProposalRow, start = '2026-12-21T15:00') => ({ proposal: p, currentStart: start });
  it('pending → void(manager_authority_revoked); stale pending → true reason; proposals withdrawn', () => {
    const p = proposal();
    const plan = bookingRevocationPlan(ctx(NOW), [cur(p)], [booking()]);
    expect(plan.voids).toEqual([{ bookingId: 'bk-0000000000000001', reason: 'manager_authority_revoked' }]);
    expect(plan.proposals).toEqual([{ proposalId: p.id, transition: 'withdraw' }]);
    const open = proposal({ status: 'open', agreed_revision: null, current_revision: 3 });
    const plan2 = bookingRevocationPlan(ctx(NOW), [cur(open)], [booking()]);
    expect(plan2.voids).toEqual([{ bookingId: 'bk-0000000000000001', reason: 'terms_changed' }]);
    expect(plan2.proposals).toEqual([{ proposalId: open.id, transition: 'withdraw' }]);
  });
  it('confirmed: cancel before the start; lapse audit in/after the window; proposal lapsed if expired', () => {
    const conf = accepted({ status: 'confirmed', consent_seq: 1, confirmed_at: 'x' });
    expect(bookingRevocationPlan(ctx(NOW), [cur(proposal())], [conf])).toMatchObject({ cancels: ['bk-0000000000000001'], lapsedAudits: [] });
    const inWindow = new Date(conf.start_min * 60000 + 60000);
    const plan = bookingRevocationPlan(ctx(inWindow), [cur(proposal())], [conf]);
    expect(plan.cancels).toEqual([]);
    expect(plan.lapsedAudits).toEqual([{ bookingId: conf.id, phase: 'in_window' }]);
    expect(plan.proposals).toEqual([{ proposalId: 'ng-0000000000000001', transition: 'lapse_expired' }]);
  });
  it('terminal proposals and other parties are untouched', () => {
    const t = proposal({ status: 'withdrawn', agreed_revision: null });
    const other = proposal({ id: 'ng-0000000000000002', requester_account_id: 'p-wang', recipient_id: 'r-wang' });
    const plan = bookingRevocationPlan(ctx(NOW), [cur(t), cur(other)], [booking({ status: 'void', end_reason: 'venue_declined' })]);
    expect(plan).toEqual({ voids: [], cancels: [], lapsedAudits: [], proposals: [] });
  });
});

describe('venue compatibility (B4) and parsers', () => {
  const home: MeetingPlaceRow = {
    id: 'mp-0000000000000001',
    kind: 'home',
    recipient_id: 'r-li',
    area_code: null,
    label_public_zh: '【虚构】西城区 · 住宅地点 H2',
    label_public_en: '[Fictional] Xicheng · Residence H2',
    label_party_zh: '【虚构】李奶奶家中 · 西城区（住宅地点 H2）',
    label_party_en: "[Fictional] Grandma Li's home · Xicheng (Residence H2)",
    detail_zh: 'x',
    detail_en: 'x',
  };
  it('home must be the recipient’s own; public must match the area', () => {
    expect(venueCompatible(home, proposal())).toBe(true);
    expect(venueCompatible({ ...home, recipient_id: 'r-wang' }, proposal())).toBe(false);
    expect(venueCompatible(home, proposal({ place_type: 'public' }))).toBe(false);
    const pub: MeetingPlaceRow = { ...home, kind: 'public', recipient_id: null, area_code: 'bj-xicheng' };
    expect(venueCompatible(pub, proposal({ place_type: 'public' }))).toBe(true);
    expect(venueCompatible(pub, proposal({ place_type: 'public', area_code: 'bj-haidian' }))).toBe(false);
  });
  it('strict body parsers', () => {
    expect(parseCreateBookingBody({ expectedRevision: 2, meetingPlaceId: 'mp-0000000000000001' })).toEqual({ ok: true, expectedRevision: 2, meetingPlaceId: 'mp-0000000000000001' });
    expect(parseCreateBookingBody({ expectedRevision: 2 }).ok).toBe(false);
    expect(parseDecisionBody({ expectedVersion: 1, decision: 'grant' }, ['grant', 'refuse', 'withdraw']).ok).toBe(true);
    expect(parseDecisionBody({ expectedVersion: 1, decision: 'grant', method: 'self_account' }, ['grant']).ok).toBe(false);
    expect(parseDecisionBody({ expectedVersion: 1, decision: 'maybe' }, ['grant']).ok).toBe(false);
    expect(parseOpsConsentBody({ bookingId: 'bk-0000000000000001', expectedVersion: 1, decision: 'refuse' }).ok).toBe(true);
    expect(parseOpsConsentBody({ bookingId: 'x', expectedVersion: 1, decision: 'refuse' }).ok).toBe(false);
    expect(parsePayBody({ expectedVersion: 1, idempotencyKey: KEY }).ok).toBe(true);
    expect(parseVersionBody({ expectedVersion: 0 }).ok).toBe(false);
    expect(BOOKING_ID_RE.test('bk-0000000000000001')).toBe(true);
    expect(IDEMPOTENCY_KEY_RE.test(KEY)).toBe(true);
    expect(IDEMPOTENCY_KEY_RE.test('3f2504e0-4f89-11d3-9a0c-0305e82c3301')).toBe(false);
  });
});

describe('projections (OD-M6-7, F2): companion never sees identities or party labels', () => {
  const place: MeetingPlaceRow = {
    id: 'mp-0000000000000001',
    kind: 'home',
    recipient_id: 'r-li',
    area_code: null,
    label_public_zh: '【虚构】西城区 · 住宅地点 H2',
    label_public_en: '[Fictional] Xicheng · Residence H2',
    label_party_zh: '【虚构】李奶奶家中 · 西城区（住宅地点 H2）',
    label_party_en: "[Fictional] Grandma Li's home · Xicheng (Residence H2)",
    detail_zh: '【虚构】示例楼 · 门口',
    detail_en: '[Fictional] Example building · entrance',
  };
  it('companion view: allowlisted keys only, public label, no D3, no names', () => {
    const v = companionBookingView(accepted(), { place, proposal: proposal(), consents: [], hasCharge: false, hasRelease: false, now: NOW, detailAvailable: false });
    expect(Object.keys(v).sort()).toEqual([...COMPANION_BOOKING_VIEW_KEYS].sort());
    const json = JSON.stringify(v);
    expect(json).not.toContain('李奶奶');
    expect(json).not.toContain('p-li-daughter');
    expect(json).not.toContain('示例楼');
    expect(v.venue_label_zh).toBe(place.label_public_zh);
  });
  it('party view: party label, no D3, no companion account id', () => {
    const v = partyBookingView(accepted(), {
      place,
      proposal: proposal(),
      consents: [],
      hasCharge: false,
      hasRelease: false,
      now: NOW,
      recipientName: '李奶奶',
      companionAlias: '晨光同学',
      rescheduleState: 'none',
      actionsAllowed: [],
    });
    expect(Object.keys(v).sort()).toEqual([...PARTY_BOOKING_VIEW_KEYS].sort());
    const json = JSON.stringify(v);
    expect(json).not.toContain('示例楼');
    expect(json).not.toContain('p-chen');
    expect(v.venue_label_zh).toBe(place.label_party_zh);
  });
});
