// M07 Batch 2 CP-4: D3 narrowing (§C.9; DV-3 withdrawn, the M06 scheduled-end cutoff binding), no D3
// text or identity in any M07 row (I10), and the additive §C.8 projections. N30, N31.
// Scratch databases only.
import { afterEach, describe, expect, it } from 'vitest';
import type { BookingRow } from '../../src/domain/booking.ts';
import { COMPANION_BOOKING_VIEW_KEYS, PARTY_BOOKING_VIEW_KEYS } from '../../src/domain/booking.ts';
import type { Store } from '../../src/store/db.ts';
import { bookingViewFor, getMeetingPlace, meetingDetail } from '../../src/store/bookings.ts';
import { confirmVisit, disputeVisit, fileIncident, revokeAuthorityInTx } from '../../src/store/visits.ts';
import {
  atE,
  atS,
  COMPANION,
  confirmedManaged,
  confirmedSelf,
  okResult,
  type Scratch,
  scratchStore,
  steps,
  toAwaiting,
  toInProgress,
} from '../support/visits-http.ts';

const opened: Scratch[] = [];
afterEach(() => {
  for (const x of opened.splice(0)) x.cleanup();
});
function fresh() {
  const s = scratchStore();
  opened.push(s);
  return s;
}
const d3 = (store: Store, b: BookingRow, now: Date) => meetingDetail(store, { actorId: COMPANION, bookingId: b.id, now }).ok;
const view = (store: Store, actor: string, b: BookingRow, now: Date) => bookingViewFor(store, store.getAccountState(actor)!, b.id, now) as Record<string, unknown> & { visit: { state: string; actions_allowed: string[]; version: number } };

describe('N30: D3 is shown only while scheduled / visit_active AND the unchanged M06 gate holds', () => {
  it('available while scheduled and during the visit; 404 at E without a check-out (M06 cutoff), and at once after the check-out', () => {
    const { store } = fresh();
    const b = confirmedSelf(store);
    expect(d3(store, b, atS(b, -60))).toBe(true);
    toInProgress(store, b);
    expect(d3(store, b, atE(b, -1))).toBe(true);
    expect(d3(store, b, atE(b, 0))).toBe(false); // E cutoff, no check-out yet
    steps.checkOut(store, b, -5);
    expect(d3(store, b, atE(b, -4))).toBe(false); // check-out ends D3 immediately, even before E
  });

  it('404 while disputed (for everyone), and after a re-authorization (DV-6)', () => {
    const { store } = fresh();
    const b = confirmedSelf(store);
    toAwaiting(store, b);
    okResult(disputeVisit(store, { actorId: 'p-wang', bookingId: b.id, input: { expectedVersion: 4, reasonCode: 'other' }, now: atE(b, 5) }));
    expect(d3(store, b, atE(b, 6))).toBe(false);
    const { store: s2 } = fresh();
    const b2 = confirmedManaged(s2);
    steps.arrive(s2, b2, -20);
    expect(d3(s2, b2, atS(b2, -10))).toBe(true);
    s2.transaction(() => {
      const r = revokeAuthorityInTx(s2, { authorizationId: 'ma-li-1', managerId: 'p-li-daughter', recipientId: 'r-li', now: atS(b2, -10) });
      s2.setManagerAuthStatus('ma-li-1', 'revoked', r.at.toISOString());
    });
    s2.transaction(() =>
      s2.insertManagerAuth({ id: 'ma-li-2', recipient_id: 'r-li', manager_account_id: 'p-li-daughter', status: 'active', origin: 'demo_simulation', created_at: 'x', effective_at: 'x', revoked_at: null }),
    );
    expect(d3(s2, b2, atS(b2, -5))).toBe(false); // the visit left the D3 states on revocation; re-authorization does not restore it
  });
});

describe('N31: no D3 text, identity or free text in visits, consents, disputes, incidents, notices or audit', () => {
  it('a full scenario writes none of the venue detail or any display name into an M07 row or an audit event', () => {
    const { store } = fresh();
    const b = confirmedManaged(store);
    toAwaiting(store, b);
    okResult(fileIncident(store, { actorId: COMPANION, bookingId: b.id, input: { category: 'conduct_concern', severity: 'routine' }, now: atE(b, 5) }));
    okResult(disputeVisit(store, { actorId: 'p-li-daughter', bookingId: b.id, input: { expectedVersion: 4, reasonCode: 'conduct_concern' }, now: atE(b, 6) }));
    const place = getMeetingPlace(store, b.meeting_place_id)!;
    const secrets = [place.detail_zh, place.detail_en, ...['p-li-daughter', 'p-chen', 'p-wang', 'p-li-grandma'].flatMap((id) => {
      const p = store.getPersona(id);
      return p ? [p.display_name] : [];
    }), store.getPersona(store.getRecipient('r-li')!.persona_id)!.display_name].filter((x) => x.length > 0);
    const tables = ['visits', 'arrival_consents', 'disputes', 'incidents', 'mock_notifications', 'visit_settlements', 'visit_late_records', 'booking_closures', 'audit_events'];
    const blob = tables.map((tb) => JSON.stringify(store.db.prepare(`SELECT * FROM ${tb}`).all())).join('\n');
    for (const sec of secrets) expect(blob.includes(sec), sec).toBe(false);
  });
});

describe('§C.8 projections: effective_status, visit {state, version, phase, deadlines, actions_allowed} and money', () => {
  it('party and companion views carry exactly the extended allowlists; money moves held → paid_out only at settlement', () => {
    const { store } = fresh();
    const b = confirmedSelf(store);
    const w = view(store, 'p-wang', b, atS(b, -60));
    expect(Object.keys(w).sort()).toEqual([...PARTY_BOOKING_VIEW_KEYS].sort());
    expect(w).toMatchObject({ effective_status: 'scheduled', money: 'held', visit: { state: 'scheduled', version: 0 } });
    const c = view(store, COMPANION, b, atS(b, -20));
    expect(Object.keys(c).sort()).toEqual([...COMPANION_BOOKING_VIEW_KEYS].sort());
    expect(c.visit.actions_allowed).toEqual(['arrive', 'emergency', 'file_incident']);
    toAwaiting(store, b);
    expect(view(store, 'p-wang', b, atE(b, 5))).toMatchObject({ effective_status: 'awaiting_review', money: 'held', visit: { actions_allowed: ['confirm', 'dispute', 'stop', 'emergency', 'file_incident'] } });
    okResult(confirmVisit(store, { actorId: 'p-wang', bookingId: b.id, input: { expectedVersion: 4 }, now: atE(b, 30) }));
    expect(view(store, COMPANION, b, atE(b, 31))).toMatchObject({ effective_status: 'closed:completed', money: 'paid_out', status: 'confirmed' });
  });

  it('the accountless recipient\'s manager is never offered STOP or arrival decisions; the companion is not offered V12 before arrival + 30', () => {
    const { store } = fresh();
    const b = confirmedManaged(store);
    steps.arrive(store, b, -20);
    expect(view(store, 'p-li-daughter', b, atS(b, -10)).visit.actions_allowed).toEqual(['emergency', 'file_incident']);
    expect(view(store, COMPANION, b, atS(b, -10)).visit.actions_allowed).toEqual(['emergency', 'file_incident']); // unavailable only from arrival + 30
  });
});
