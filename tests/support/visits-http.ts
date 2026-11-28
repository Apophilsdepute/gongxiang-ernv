// M07 Batch 2 test support (AUTH-M07-B2): store-level scenario builders for the visit lifecycle and,
// from CP-5, HTTP helpers. Reuses the accepted M06 and Batch 1 helpers (unchanged). Scratch databases
// only; never the owner's data or any Windows install.
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect } from 'vitest';
import type { BookingRow } from '../../src/domain/booking.ts';
import { openStore, type Store } from '../../src/store/db.ts';
import { coherenceProblems } from '../../src/store/schema.ts';
import {
  arrivalDecisionOps,
  arrivalDecisionSelf,
  arriveVisit,
  checkInVisit,
  checkOutVisit,
  type VisitOpResult,
} from '../../src/store/visits.ts';
import { snapshotOf } from './snapshot.ts';
import { agreedPathA, agreedPathB, confirmBooking, KEY, KEY2, OPS, PLACES } from './bookings.ts';

export const MIN = 60_000;
/** A moment relative to the booking's scheduled start S (minutes; fractions allowed). */
export const atS = (b: Pick<BookingRow, 'start_min'>, offsetMin: number) => new Date(b.start_min * MIN + offsetMin * MIN);
/** A moment relative to the scheduled end E. */
export const atE = (b: Pick<BookingRow, 'end_min'>, offsetMin: number) => new Date(b.end_min * MIN + offsetMin * MIN);

export type Scratch = { dir: string; store: Store; cleanup: () => void };
export function scratchStore(): Scratch {
  const dir = mkdtempSync(join(tmpdir(), 'gx-m07b2-'));
  const s: Scratch = {
    dir,
    store: openStore(dir),
    cleanup() {
      // Close the CURRENT store (a test may reopen it); Windows cannot delete an open database file.
      try {
        s.store.close();
      } catch {
        // already closed
      }
      rmSync(dir, { recursive: true, force: true });
    },
  };
  return s;
}

/** Path A: 王阿姨 (own account; requester = recipient) and 晨光同学, order o-wang-1 (Sat 12-19 10:00, 120 min). */
export const confirmedSelf = (store: Store) => confirmBooking(store, agreedPathA(store), PLACES.haidian, KEY);
/** Path B: 李女士 (manager, ma-li-1) for accountless 李奶奶, profile origin (Mon 12-21 15:00, 90 min). */
export const confirmedManaged = (store: Store) => confirmBooking(store, agreedPathB(store), PLACES.homeLi, KEY2);

export const visitRow = (store: Store, id: string) =>
  (store.db.prepare('SELECT * FROM visits WHERE booking_id = ?').get(id) as Record<string, unknown> & { state: string; version: number; close_reason: string | null; review_reason: string | null }) ?? null;
export const vver = (store: Store, id: string) => visitRow(store, id)?.version ?? 0;
export const count = (store: Store, table: string, where = '1 = 1', ...args: (string | number)[]) =>
  (store.db.prepare(`SELECT count(*) AS n FROM ${table} WHERE ${where}`).get(...args) as { n: number }).n;
export const ledgerKinds = (store: Store, id: string) =>
  (store.db.prepare('SELECT kind FROM mock_ledger_entries WHERE booking_id = ? ORDER BY rowid').all(id) as { kind: string }[]).map((r) => r.kind);
export const settlementOf = (store: Store, id: string) => (store.db.prepare('SELECT outcome, basis, decided_by FROM visit_settlements WHERE booking_id = ?').get(id) as Record<string, string>) ?? null;
export const notices = (store: Store, id: string) =>
  (store.db.prepare('SELECT account_id, type FROM mock_notifications WHERE booking_id = ? ORDER BY rowid').all(id) as { account_id: string; type: string }[]).map((r) => ({ ...r }));
export const coherent = (store: Store) => expect(coherenceProblems(store.db)).toEqual([]);

export function okResult(r: VisitOpResult, label = 'op'): Extract<VisitOpResult, { ok: true }> {
  if (!r.ok) throw new Error(`${label} refused: ${JSON.stringify(r)}`);
  return r;
}

/** Refused or replayed: the whole database (demo_clock included) and the audit trail are unchanged. */
export function unchanged<R>(s: Scratch, fn: () => R): R {
  const before = snapshotOf(s.dir);
  const r = fn();
  expect(snapshotOf(s.dir)).toEqual(before);
  return r;
}

const v = (store: Store, b: BookingRow) => ({ expectedVersion: vver(store, b.id) });
export const COMPANION = 'p-chen';

/** Drives a confirmed booking through the participant visit steps with the store API. */
export const steps = {
  arrive: (store: Store, b: BookingRow, atMin = -10) => okResult(arriveVisit(store, { actorId: COMPANION, bookingId: b.id, input: v(store, b), now: atS(b, atMin) }), 'arrive'),
  grant: (store: Store, b: BookingRow, atMin = -5) => {
    const recipientSelf = store.getRecipient(b.recipient_id)!.self_account_id;
    const input = { ...v(store, b), decision: 'grant' };
    return okResult(
      recipientSelf
        ? arrivalDecisionSelf(store, { actorId: recipientSelf, bookingId: b.id, input, now: atS(b, atMin) })
        : arrivalDecisionOps(store, { ...OPS, input: { bookingId: b.id, ...input }, now: atS(b, atMin) }),
      'grant',
    );
  },
  checkIn: (store: Store, b: BookingRow, atMin = 1) => okResult(checkInVisit(store, { actorId: COMPANION, bookingId: b.id, input: v(store, b), now: atS(b, atMin) }), 'check-in'),
  checkOut: (store: Store, b: BookingRow, atEndMin = -1) => okResult(checkOutVisit(store, { actorId: COMPANION, bookingId: b.id, input: v(store, b), now: atE(b, atEndMin) }), 'check-out'),
};
export function toInProgress(store: Store, b: BookingRow) {
  steps.arrive(store, b);
  steps.grant(store, b);
  steps.checkIn(store, b);
}
export function toAwaiting(store: Store, b: BookingRow) {
  toInProgress(store, b);
  steps.checkOut(store, b);
}
export { KEY, KEY2, OPS };
/** Simulated OPS restriction (M02 account_status), as the accepted M06 helper does. */
export const restrictAccount = (store: Store, personaId: string, status: 'restricted' | 'active' = 'restricted') =>
  store.setAccountStatus({ personaId, status, reasonCode: status === 'restricted' ? 'simulated_risk' : null, since: 'x' });
