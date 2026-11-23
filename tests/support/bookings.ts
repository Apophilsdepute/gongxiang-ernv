// M06 test support: drive fictional fixture personas through M05 agreement and M06 booking steps.
// Scratch databases only.
import { expect } from 'vitest';
import type { BookingRow } from '../../src/domain/booking.ts';
import { FIXTURE_ORDER_REFS } from '../../src/domain/fixture.ts';
import type { Store } from '../../src/store/db.ts';
import {
  cancelBooking,
  createBooking,
  decideVenue,
  getBooking,
  payBooking,
  recordConsentOps,
  recordConsentSelf,
} from '../../src/store/bookings.ts';
import { acceptProposal, counterProposal, createFromOrder, createFromProfile } from '../../src/store/proposals.ts';

/** Beijing 2026-12-01 10:00 (the e2e clock). */
export const NOW = new Date('2026-12-01T02:00:00Z');
export const at = (local: string) => new Date(Date.parse(`${local}:00Z`) - 8 * 3600_000);

export const PLACES = {
  homeWang: 'mp-6a1f0c3d9b2e4801',
  homeLi: 'mp-6a1f0c3d9b2e4802',
  haidian: 'mp-6a1f0c3d9b2e4811',
  chaoyang: 'mp-6a1f0c3d9b2e4812',
  dongcheng: 'mp-6a1f0c3d9b2e4813',
  fengtai: 'mp-6a1f0c3d9b2e4814',
  xicheng: 'mp-6a1f0c3d9b2e4815',
} as const;
export const CHEN_PROFILE = 'cp-7e2b9c4f1a08d653';
export const OPS = { session: { operator: true, actingPersonaId: null }, config: { demoMode: true } };

export const KEY = '3f2504e0-4f89-41d3-9a0c-0305e82c3301';
export const KEY2 = '9b1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6d';
export const KEY3 = '1b4e28ba-2fa1-41d2-883f-0016d3cca427';

function must<T extends { ok: boolean }>(r: T, what: string): Extract<T, { ok: true }> {
  if (!r.ok) throw new Error(`${what}: ${JSON.stringify(r)}`);
  return r as Extract<T, { ok: true }>;
}

/** Path B (accountless 李奶奶): 李女士 → 晨光同学, home visit in Xicheng, Mon 12-21 15:00, 90 min, ¥90; agreed. */
export function agreedPathB(store: Store, o: { start?: string; duration?: number; price?: number; now?: Date } = {}): string {
  const now = o.now ?? NOW;
  const r = must(
    createFromProfile(store, {
      actorId: 'p-li-daughter',
      profileId: CHEN_PROFILE,
      input: {
        recipientId: 'r-li',
        category: 'chat',
        placeType: 'home',
        areaCode: 'bj-xicheng',
        startLocal: o.start ?? '2026-12-21T15:00',
        durationMin: o.duration ?? 90,
        priceFen: o.price ?? 9000,
      },
      now,
    }),
    'createFromProfile',
  );
  must(acceptProposal(store, { actorId: 'p-chen', proposalId: r.proposal.id, input: { expectedRevision: 1 }, now }), 'accept');
  return r.proposal.id;
}

/** Path A (self 王阿姨): 小陈 applies to o-wang-1 (public, Haidian, Sat 12-19 10:00, 120 min, ¥80); agreed. */
export function agreedPathA(store: Store, companion = 'p-chen', now: Date = NOW): string {
  const r = must(
    createFromOrder(store, {
      actorId: companion,
      ref: FIXTURE_ORDER_REFS['o-wang-1']!,
      input: { startLocal: '2026-12-19T10:00', durationMin: 120, priceFen: 8000 },
      now,
    }),
    'createFromOrder',
  );
  must(acceptProposal(store, { actorId: 'p-wang', proposalId: r.proposal.id, input: { expectedRevision: 1 }, now }), 'accept');
  return r.proposal.id;
}

/** The requester counters with new terms and the companion re-accepts (new agreed revision). */
export function reagree(store: Store, proposalId: string, requester: string, companion: string, patch: Record<string, unknown>, now: Date = NOW): number {
  const p = store.getProposal(proposalId)!;
  const c = must(counterProposal(store, { actorId: requester, proposalId, input: { expectedRevision: p.current_revision, ...patch }, now }), 'counter');
  must(acceptProposal(store, { actorId: companion, proposalId, input: { expectedRevision: c.proposal.current_revision }, now }), 'reaccept');
  return c.proposal.current_revision;
}

export function book(store: Store, proposalId: string, place: string, actorId?: string, now: Date = NOW): BookingRow {
  const p = store.getProposal(proposalId)!;
  return must(
    createBooking(store, { actorId: actorId ?? p.requester_account_id, proposalId, input: { expectedRevision: p.current_revision, meetingPlaceId: place }, now }),
    'createBooking',
  ).booking;
}

export const fresh = (store: Store, id: string) => getBooking(store, id)!;

export function acceptVenue(store: Store, id: string, now: Date = NOW): BookingRow {
  const b = fresh(store, id);
  return must(decideVenue(store, { actorId: b.companion_account_id, bookingId: id, input: { expectedVersion: b.version, decision: 'accept' }, now }), 'venue').booking;
}

/** Recipient-channel decision through the RIGHT channel for the recipient. */
export function consent(store: Store, id: string, decision: 'grant' | 'refuse' | 'withdraw', now: Date = NOW) {
  const b = fresh(store, id);
  const self = store.getRecipient(b.recipient_id)!.self_account_id;
  return self !== null
    ? recordConsentSelf(store, { actorId: self, bookingId: id, input: { expectedVersion: b.version, decision }, now })
    : recordConsentOps(store, { ...OPS, input: { bookingId: id, expectedVersion: b.version, decision }, now });
}

export function pay(store: Store, id: string, key: string = KEY, now: Date = NOW, actorId?: string) {
  const b = fresh(store, id);
  return payBooking(store, { actorId: actorId ?? b.requester_account_id, bookingId: id, input: { expectedVersion: b.version, idempotencyKey: key }, now });
}

export function cancel(store: Store, id: string, actorId: string, now: Date = NOW) {
  const b = fresh(store, id);
  return cancelBooking(store, { actorId, bookingId: id, input: { expectedVersion: b.version }, now });
}

/** Venue accepted, consent granted, paid: a confirmed booking. */
export function confirmBooking(store: Store, proposalId: string, place: string, key: string = KEY, now: Date = NOW): BookingRow {
  const b = book(store, proposalId, place, undefined, now);
  acceptVenue(store, b.id, now);
  must(consent(store, b.id, 'grant', now), 'grant');
  const r = must(pay(store, b.id, key, now), 'pay');
  expect(r.booking.status).toBe('confirmed');
  return r.booking;
}

export const countRows = (store: Store, table: string, where = '1 = 1', ...args: (string | number)[]) =>
  (store.db.prepare(`SELECT count(*) AS n FROM ${table} WHERE ${where}`).get(...args) as { n: number }).n;
