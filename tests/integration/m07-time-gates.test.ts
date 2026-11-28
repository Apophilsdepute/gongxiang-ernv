// M07 Batch 2 CP-2: the §C.7 time-boundary matrix at every threshold, immediately before, exactly at
// and immediately after (A, S, S+30, E, G; D in m07-disputes-sweep). Windows include their start and
// exclude their end; at ≥ G the close-out code takes precedence (visit_closeout_pending).
// N24, N25, N26, N27, N29, N48. Scratch databases only; every scenario starts from a fresh database.
import { afterEach, describe, expect, it } from 'vitest';
import type { BookingRow } from '../../src/domain/booking.ts';
import type { Store } from '../../src/store/db.ts';
import { advanceClockInTx } from '../../src/store/clock.ts';
import {
  arrivalDecisionSelf,
  arriveVisit,
  checkInVisit,
  checkOutVisit,
  lateCheckOutVisit,
  noShowVisit,
  unavailableVisit,
  type VisitOpResult,
} from '../../src/store/visits.ts';
import { atE, atS, COMPANION, confirmedSelf, type Scratch, scratchStore, steps, toInProgress, unchanged, vver } from '../support/visits-http.ts';

const opened: Scratch[] = [];
afterEach(() => {
  for (const x of opened.splice(0)) x.cleanup();
});
function scenario(setup: (store: Store, b: BookingRow) => void = () => {}) {
  const s = scratchStore();
  opened.push(s);
  const b = confirmedSelf(s.store); // S = Sat 12-19 10:00 Beijing, E = 12:00, A = 09:30, G = 13:00
  setup(s.store, b);
  return { s, store: s.store, b };
}
const ms = (d: Date, delta: number) => new Date(d.getTime() + delta);
type Op = (store: Store, b: BookingRow, now: Date) => VisitOpResult;
const v = (store: Store, b: BookingRow) => ({ expectedVersion: vver(store, b.id) });
const arrive: Op = (store, b, now) => arriveVisit(store, { actorId: COMPANION, bookingId: b.id, input: v(store, b), now });
const grant: Op = (store, b, now) => arrivalDecisionSelf(store, { actorId: 'p-wang', bookingId: b.id, input: { ...v(store, b), decision: 'grant' }, now });
const refuse: Op = (store, b, now) => arrivalDecisionSelf(store, { actorId: 'p-wang', bookingId: b.id, input: { ...v(store, b), decision: 'refuse' }, now });
const checkIn: Op = (store, b, now) => checkInVisit(store, { actorId: COMPANION, bookingId: b.id, input: v(store, b), now });
const checkOut: Op = (store, b, now) => checkOutVisit(store, { actorId: COMPANION, bookingId: b.id, input: v(store, b), now });
const lateOut: Op = (store, b, now) => lateCheckOutVisit(store, { actorId: COMPANION, bookingId: b.id, input: v(store, b), now });
const noShow: Op = (store, b, now) => noShowVisit(store, { actorId: 'p-wang', bookingId: b.id, input: v(store, b), now });
const unavailable: Op = (store, b, now) => unavailableVisit(store, { actorId: COMPANION, bookingId: b.id, input: v(store, b), now });

/** [label, setup, op, at(b), expected: 'ok' | error code] */
type Row = [string, (store: Store, b: BookingRow) => void, Op, (b: BookingRow) => Date, string];
const none = () => {};
const arrived = (store: Store, b: BookingRow) => void steps.arrive(store, b, -30);
const granted = (store: Store, b: BookingRow) => {
  arrived(store, b);
  steps.grant(store, b, -25);
};
const inProgress = (store: Store, b: BookingRow) => toInProgress(store, b);
const A = (b: BookingRow) => atS(b, -30);
const S = (b: BookingRow) => atS(b, 0);
const S30 = (b: BookingRow) => atS(b, 30);
const E = (b: BookingRow) => atE(b, 0);
const G = (b: BookingRow) => atE(b, 60);
const ROWS: Row[] = [
  ['V1 arrive just before A', none, arrive, (b) => ms(A(b), -1), 'arrival_not_open'],
  ['V1 arrive at A', none, arrive, A, 'ok'],
  ['V1 arrive just after A', none, arrive, (b) => ms(A(b), 1), 'ok'],
  ['V1 late arrival just before E', none, arrive, (b) => ms(E(b), -1), 'ok'],
  ['V1 arrive at E (N48)', none, arrive, E, 'visit_window_ended'],
  ['V1 arrive just before G', none, arrive, (b) => ms(G(b), -1), 'visit_window_ended'],
  ['V1 arrive at G (N27)', none, arrive, G, 'visit_closeout_pending'],
  ['V2 grant just before E', arrived, grant, (b) => ms(E(b), -1), 'ok'],
  ['V2 grant at E (N24)', arrived, grant, E, 'visit_window_ended'],
  ['V2 grant just after E (N24)', arrived, grant, (b) => ms(E(b), 1), 'visit_window_ended'],
  ['V2 grant at G (N27)', arrived, grant, G, 'visit_closeout_pending'],
  ['V3 refuse long after G (never time-gated)', arrived, refuse, (b) => atE(b, 600), 'ok'],
  ['V4 early check-in before S', granted, checkIn, (b) => ms(S(b), -1), 'ok'],
  ['V4 late check-in just before E', granted, checkIn, (b) => ms(E(b), -1), 'ok'],
  ['V4 check-in at E (N25)', granted, checkIn, E, 'visit_window_ended'],
  ['V4 check-in just after E (N48)', granted, checkIn, (b) => ms(E(b), 1), 'visit_window_ended'],
  ['V4 check-in at G (N27)', granted, checkIn, G, 'visit_closeout_pending'],
  ['V5 late check-out just before G', inProgress, checkOut, (b) => ms(G(b), -1), 'ok'],
  ['V5 check-out at G (N26)', inProgress, checkOut, G, 'visit_closeout_pending'],
  ['V5 check-out just after G (N26)', inProgress, checkOut, (b) => ms(G(b), 1), 'visit_closeout_pending'],
  ['V5L just before G', inProgress, lateOut, (b) => ms(G(b), -1), 'check_out_still_open'],
  ['V5L at G', inProgress, lateOut, G, 'ok'],
  ['V11 no-show just before S+30', none, noShow, (b) => ms(S30(b), -1), 'no_show_too_early'],
  ['V11 no-show at S+30', none, noShow, S30, 'ok'],
  ['V11 no-show just before G', none, noShow, (b) => ms(G(b), -1), 'ok'],
  ['V11 no-show at G (N27)', none, noShow, G, 'visit_closeout_pending'],
  ['V12 unavailable just before arrival+30', arrived, unavailable, (b) => ms(atS(b, 0), -1), 'unavailable_too_early'],
  ['V12 unavailable at arrival+30', arrived, unavailable, (b) => atS(b, 0), 'ok'],
  ['V12 unavailable at G (N27)', arrived, unavailable, G, 'visit_closeout_pending'],
];

describe('§C.7 boundaries: immediately before, exactly at, immediately after each threshold', () => {
  for (const [label, setup, op, when, expected] of ROWS) {
    it(label, () => {
      const { s, store, b } = scenario(setup);
      const now = when(b);
      if (expected === 'ok') {
        expect(op(store, b, now)).toMatchObject({ ok: true });
      } else {
        expect(unchanged(s, () => op(store, b, now))).toEqual({ ok: false, error: expected });
      }
    });
  }
});

describe('N29: an action overtaken by a clock jump fails with the specific time-gate code, not a silent no-op', () => {
  it('the screen allowed the grant; OPS jumps the demo clock past G; the grant (current version) → visit_closeout_pending', () => {
    const { s, store, b } = scenario(arrived);
    const loadedAt = atS(b, -20);
    store.transaction(() => advanceClockInTx(store, loadedAt.getTime(), G(b).getTime() + 1));
    // the request still carries the wall time the client saw; the write uses the demo clock (high-water)
    expect(unchanged(s, () => grant(store, b, loadedAt))).toEqual({ ok: false, error: 'visit_closeout_pending' });
  });

  it('a check-in overtaken by a jump past E → visit_window_ended', () => {
    const { s, store, b } = scenario(granted);
    store.transaction(() => advanceClockInTx(store, atS(b, -20).getTime(), E(b).getTime()));
    expect(unchanged(s, () => checkIn(store, b, atS(b, -20)))).toEqual({ ok: false, error: 'visit_window_ended' });
  });
});
