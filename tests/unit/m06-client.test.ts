// M06 Batch 3 (T6): pure client logic for the booking screens and source-level safety checks
// (B3-R4 booking/Option D, FC-B3-2, FC-B3-3 payment, B3-R5 D3 lifetime).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  badgeOf,
  type BookingOptions,
  canOfferBook,
  d3MustClose,
  effectiveReason,
  isBookingView,
  optionDNote,
  type PayAttempt,
  payPostOutcome,
  reasonOf,
  reconcilePay,
  sameToken,
  secureUuid,
} from '../../src/client/booking.ts';
import { hrefFor, parseLocation } from '../../src/client/router.ts';

const ID = 'bk-0123456789abcdef';
const view = (o: Record<string, unknown> = {}) => ({
  booking_id: ID,
  status: 'pending',
  sub_stage: 'awaiting_payment',
  phase: null,
  version: 3,
  actions_allowed: ['pay', 'cancel'],
  ...o,
});
const opts = (o: Partial<BookingOptions> = {}): BookingOptions => ({
  proposal_id: 'ng-0123456789abcdef',
  expected_revision: 1,
  can_create: true,
  unavailable_reason: null,
  live_booking_id: null,
  reschedule_state: 'none',
  venues: [{ meeting_place_id: 'mp-6a1f0c3d9b2e4802', kind: 'home', label_zh: 'x', label_en: 'x' }],
  ...o,
});
const attempt: PayAttempt = { key: '3f2504e0-4f89-41d3-9a0c-0305e82c3301', expectedVersion: 3, bookingId: ID };

describe('routes (B3-Q1)', () => {
  it('parses #/booking/<id>, #/bookings and #/ops-visit-consent; malformed ids never reach the server', () => {
    expect(parseLocation(`#/booking/${ID}`)).toEqual({ route: 'booking', param: ID });
    expect(parseLocation('#/booking/<script>')).toEqual({ route: 'booking', param: '' });
    expect(parseLocation('#/bookings')).toEqual({ route: 'bookings', param: '' });
    expect(parseLocation('#/ops-visit-consent')).toEqual({ route: 'ops-visit-consent', param: '' });
    expect(hrefFor('booking', ID)).toBe(`#/booking/${ID}`);
    expect(hrefFor('booking', 'bad id')).toBe('#/me');
  });
});

describe('status badge (server-derived fields only)', () => {
  it('maps status, sub-stage and phase', () => {
    expect(badgeOf({ status: 'pending', sub_stage: 'awaiting_venue', phase: null })).toBe('awaiting_venue');
    expect(badgeOf({ status: 'pending', sub_stage: 'stale', phase: null })).toBe('stale');
    expect(badgeOf({ status: 'confirmed', sub_stage: null, phase: 'before_start' })).toBe('confirmed');
    expect(badgeOf({ status: 'confirmed', sub_stage: null, phase: 'in_window' })).toBe('in_window');
    expect(badgeOf({ status: 'confirmed', sub_stage: null, phase: 'after_end' })).toBe('after_end');
    expect(badgeOf({ status: 'cancelled', sub_stage: null, phase: null })).toBe('cancelled');
    expect(badgeOf({ status: 'void', sub_stage: null, phase: null })).toBe('void');
  });
});

describe('B3-R4: Book is offered only when the server says so', () => {
  it('needs an agreed proposal, can_create and at least one server-listed venue', () => {
    expect(canOfferBook('agreed', opts())).toBe(true);
    expect(canOfferBook('open', opts())).toBe(false);
    expect(canOfferBook('agreed', opts({ can_create: false, unavailable_reason: 'booking_exists' }))).toBe(false);
    expect(canOfferBook('agreed', opts({ venues: [] }))).toBe(false);
    expect(canOfferBook('agreed', null)).toBe(false); // never inferred from "no live booking"
  });
  it('unavailable reasons are known codes or "other"', () => {
    expect(reasonOf(null)).toBeNull();
    expect(reasonOf('reschedule_required')).toBe('reschedule_required');
    expect(reasonOf('something_new')).toBe('other');
  });
});

describe('FC-B3-2: Option D notes follow the server reason, never a permission', () => {
  it('one_used means one decline occurred; the explanation depends on the actual reason', () => {
    expect(optionDNote(null)).toBe('none');
    expect(optionDNote({ reschedule_state: 'none', unavailable_reason: null })).toBe('none');
    expect(optionDNote({ reschedule_state: 'one_used', unavailable_reason: null })).toBe('after_first_decline');
    expect(optionDNote({ reschedule_state: 'one_used', unavailable_reason: 'reschedule_required' })).toBe('reschedule_required');
    expect(optionDNote({ reschedule_state: 'one_used', unavailable_reason: 'reschedule_used' })).toBe('reschedule_used');
    expect(optionDNote({ reschedule_state: 'ended', unavailable_reason: null })).toBe('ended');
    expect(optionDNote({ reschedule_state: 'ended', unavailable_reason: 'recipient_declined' })).toBe('ended');
    // One decline: the server's recipient_declined (D-1, the declined revision itself) is NOT "ended".
    expect(optionDNote({ reschedule_state: 'one_used', unavailable_reason: 'recipient_declined' })).toBe('reschedule_required');
    expect(effectiveReason({ reschedule_state: 'one_used', unavailable_reason: 'recipient_declined' })).toBe('reschedule_required');
    expect(effectiveReason({ reschedule_state: 'ended', unavailable_reason: 'recipient_declined' })).toBe('recipient_declined');
  });
});

describe('FC-B3-3: payment attempt', () => {
  it('a secure UUIDv4 or null (fail closed: insecure context, missing API, malformed value)', () => {
    const good = { randomUUID: () => attempt.key };
    expect(secureUuid(good, true)).toBe(attempt.key);
    expect(secureUuid(good, false)).toBeNull();
    expect(secureUuid(undefined, true)).toBeNull();
    expect(secureUuid({}, true)).toBeNull();
    expect(secureUuid({ randomUUID: () => 'not-a-uuid' }, true)).toBeNull();
    expect(secureUuid({ randomUUID: () => '3f2504e0-4f89-11d3-9a0c-0305e82c3301' }, true)).toBeNull(); // v1, not v4
  });
  it('the POST outcome: confirmed 200 → paid; 0/5xx/unreadable → uncertain; 401/404 → lost; others → refused', () => {
    expect(payPostOutcome(200, view({ status: 'confirmed', actions_allowed: [] }), attempt)).toEqual({ kind: 'paid' });
    expect(payPostOutcome(200, { junk: 1 }, attempt)).toEqual({ kind: 'uncertain' });
    expect(payPostOutcome(0, null, attempt)).toEqual({ kind: 'uncertain' });
    expect(payPostOutcome(502, null, attempt)).toEqual({ kind: 'uncertain' });
    expect(payPostOutcome(404, null, attempt)).toEqual({ kind: 'lost_access' });
    expect(payPostOutcome(401, null, attempt)).toEqual({ kind: 'lost_access' });
    expect(payPostOutcome(409, { error: 'already_confirmed' }, attempt)).toEqual({ kind: 'refused' });
    expect(payPostOutcome(403, { error: 'requester_not_eligible' }, attempt)).toEqual({ kind: 'refused' });
  });
  it('reconciliation by an authorized READ: retry only when still pending AND payable at the same version', () => {
    expect(reconcilePay(attempt, 200, view({ status: 'confirmed', actions_allowed: [] }))).toBe('paid');
    expect(reconcilePay(attempt, 200, view())).toBe('retry_allowed');
    expect(reconcilePay(attempt, 200, view({ version: 4 }))).toBe('inconclusive'); // changed meanwhile
    expect(reconcilePay(attempt, 200, view({ actions_allowed: ['cancel'] }))).toBe('inconclusive'); // not payable now
    expect(reconcilePay(attempt, 200, view({ status: 'void' }))).toBe('inconclusive');
    expect(reconcilePay(attempt, 200, view({ booking_id: 'bk-ffffffffffffffff' }))).toBe('inconclusive');
    for (const s of [401, 403, 404]) expect(reconcilePay(attempt, s, null)).toBe('lost_access');
    for (const s of [0, 500, 503]) expect(reconcilePay(attempt, s, null)).toBe('inconclusive');
  });
  it('isBookingView checks the id and the shape', () => {
    expect(isBookingView(view(), ID)).toBe(true);
    expect(isBookingView(view(), 'bk-ffffffffffffffff')).toBe(false);
    expect(isBookingView({ booking_id: ID }, ID)).toBe(false);
  });
});

describe('B3-R5: D3 lifetime', () => {
  const token = { bookingId: ID, persona: 'p-chen', epoch: 0, seq: 1 };
  const current = { bookingId: ID, persona: 'p-chen', epoch: 0 };
  it('closes on persona change, reset epoch, other booking, lost access or lost availability', () => {
    expect(d3MustClose({ token: null, current, viewStatus: 200, detailAvailable: true })).toBe(false);
    expect(d3MustClose({ token, current, viewStatus: 200, detailAvailable: true })).toBe(false);
    expect(d3MustClose({ token, current: { ...current, persona: 'p-zhou' }, viewStatus: 200, detailAvailable: true })).toBe(true);
    expect(d3MustClose({ token, current: { ...current, persona: null }, viewStatus: 200, detailAvailable: true })).toBe(true);
    expect(d3MustClose({ token, current: { ...current, epoch: 1 }, viewStatus: 200, detailAvailable: true })).toBe(true);
    expect(d3MustClose({ token, current: { ...current, bookingId: 'bk-ffffffffffffffff' }, viewStatus: 200, detailAvailable: true })).toBe(true);
    for (const s of [401, 403, 404]) expect(d3MustClose({ token, current, viewStatus: s, detailAvailable: null })).toBe(true);
    expect(d3MustClose({ token, current, viewStatus: 200, detailAvailable: false })).toBe(true);
  });
  it('a late response is accepted only for the exact same token', () => {
    expect(sameToken(token, { ...token })).toBe(true);
    expect(sameToken(token, { ...token, seq: 2 })).toBe(false);
    expect(sameToken(null, token)).toBe(false);
  });
});

describe('source checks: booking screens', () => {
  const dir = join(import.meta.dirname, '../../src/client');
  const files = ['booking.ts', 'screens/Booking.tsx', 'screens/Bookings.tsx', 'screens/bookingViews.tsx', 'screens/OpsVisitConsent.tsx'];
  const stripComments = (s: string) => s.replace(/^\s*\/\/.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\s\/\/ .*$/gm, '');
  const src = Object.fromEntries(files.map((f) => [f, stripComments(readFileSync(join(dir, f), 'utf8'))]));
  it('no browser storage, no Math.random, no timers that could retry a write', () => {
    for (const [f, s] of Object.entries(src)) {
      expect(s, f).not.toMatch(/localStorage|sessionStorage|indexedDB|document\.cookie|Math\.random/);
      expect(s, f).not.toMatch(/setTimeout|setInterval/);
      expect(s, f).not.toMatch(/history\.(push|replace)State/);
    }
  });
  it('the D3 endpoint is fetched only from Booking.tsx; detail text is rendered only in the sheet', () => {
    for (const [f, s] of Object.entries(src)) {
      if (f === 'screens/Booking.tsx') continue;
      expect(s, f).not.toMatch(/meeting-detail/);
      if (f !== 'booking.ts') expect(s, f).not.toMatch(/\.detail_(zh|en)\b/); // booking.ts only declares the type
    }
    expect(src['screens/Booking.tsx']!.match(/\/meeting-detail`/g)).toHaveLength(1);
  });
  it('payment keys come only from secureUuid; the retry re-sends the SAME attempt', () => {
    const b = src['screens/Booking.tsx']!;
    expect(b.match(/secureUuid\(/g)).toHaveLength(1);
    expect(b).toMatch(/idempotencyKey: a\.key/);
    expect(b.match(/\/pay`/g)).toHaveLength(1); // a single POST site, used by both submit and explicit retry
  });
  it('the companion proposal side and lists never render party labels or the F02 summary', () => {
    const v = src['screens/bookingViews.tsx']!;
    const companionLink = v.slice(v.indexOf('export function CompanionBookingsLink'));
    expect(companionLink).not.toMatch(/booking\b|label_|api\./);
  });
});
