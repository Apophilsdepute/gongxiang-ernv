// M06 Batch 2 (F-A3, FC-B2-1): genuine HTTP concurrency through the real routes. Every racer is a
// worker thread with its own app instance and database connection on the same scratch project,
// released together from a barrier; BEGIN IMMEDIATE serializes the writes. Each scenario runs 10
// times, each from an isolated initial state. Scratch databases only.
import { dirname } from 'node:path';
import { Worker } from 'node:worker_threads';
import { afterEach, describe, expect, it } from 'vitest';
import { foreignKeyViolations } from '../../src/store/schema.ts';
import { orderReservedLive } from '../../src/store/proposals.ts';
import { TEST_PASSCODE } from '../support/app.ts';
import { countRows, KEY, NOW, PLACES } from '../support/bookings.ts';
import { makeBookingApp, pathA, pathB, type T, uuid, versionOf } from '../support/bookings-http.ts';

const RUNS = 10;
const opened: T[] = [];
afterEach(() => {
  for (const x of opened.splice(0)) x.cleanup();
});
type R = { status: number; body: Record<string, unknown> };
const WORKER = new URL('../support/booking-http-worker.ts', import.meta.url);

/** Fires every request together, each through its own app + connection (the parent's connection stays open, idle). */
async function race(t: T, jobs: { personaId: string; path: string; body: unknown }[]): Promise<R[]> {
  const barrier = new SharedArrayBuffer(8);
  const flag = new Int32Array(barrier);
  const projectRoot = dirname(t.config.dataDir);
  const workers = jobs.map((j) => new Worker(WORKER, { workerData: { ...j, projectRoot, passcode: TEST_PASSCODE, nowMs: NOW.getTime(), barrier } }));
  const results = workers.map((w) => new Promise<R>((res, rej) => { w.once('message', res); w.once('error', rej); }));
  const deadline = Date.now() + 30_000;
  while (Atomics.load(flag, 1) < jobs.length && Date.now() < deadline) await new Promise((r) => setTimeout(r, 5));
  expect(Atomics.load(flag, 1)).toBe(jobs.length);
  Atomics.store(flag, 0, 1);
  Atomics.notify(flag, 0);
  const out = await Promise.all(results);
  await Promise.all(workers.map((w) => w.terminate()));
  for (const r of out) expect(r.status, JSON.stringify(r.body)).toBeGreaterThan(0);
  return out;
}
const audits = (t: T, op: string) => t.store.auditEvents().filter((e) => e.operation === op).length;
const fresh = () => {
  const t = makeBookingApp();
  opened.push(t);
  return t;
};

describe('FC-B2-1: create vs create (Path A, order reservation) ×10', () => {
  it('exactly one 201 and one 409 booking_exists with existing_id; one pending booking, zero charges, one booking_created audit, no duplicated reservation', async () => {
    for (let run = 0; run < RUNS; run++) {
      const t = fresh();
      const { proposalId } = pathA.agreed(t);
      const reservedBefore = countRows(t.store, 'proposals', 'order_id = ? AND reserved = 1', 'o-wang-1');
      const createdBefore = audits(t, 'booking_created');
      const body = { expectedRevision: 1, meetingPlaceId: PLACES.haidian };
      const rs = await race(t, [
        { personaId: 'p-wang', path: `/api/proposals/${proposalId}/booking`, body },
        { personaId: 'p-wang', path: `/api/proposals/${proposalId}/booking`, body },
      ]);
      expect(rs.map((r) => r.status).sort(), `run ${run}`).toEqual([201, 409]);
      const won = rs.find((r) => r.status === 201)!;
      expect(rs.find((r) => r.status === 409)!.body).toEqual({ error: 'booking_exists', existing_id: won.body.booking_id });
      expect(countRows(t.store, 'bookings')).toBe(1);
      expect(countRows(t.store, 'bookings', "status = 'pending'")).toBe(1);
      expect(countRows(t.store, 'mock_ledger_entries')).toBe(0);
      expect(audits(t, 'booking_created') - createdBefore).toBe(1);
      expect(countRows(t.store, 'proposals', 'order_id = ? AND reserved = 1', 'o-wang-1')).toBe(reservedBefore);
      expect(orderReservedLive(t.store, 'o-wang-1', NOW)).toBe(true);
      expect(foreignKeyViolations(t.store.db)).toEqual([]);
    }
  }, 120_000);
});

describe('FC-B2-1: double payment ×10 (Path B, granted, version 3)', () => {
  const after = (t: T, bookingId: string, chargedBefore: number, confirmedBefore: number) => {
    expect(t.store.db.prepare('SELECT status FROM bookings WHERE id = ?').get(bookingId)).toEqual({ status: 'confirmed' });
    expect(versionOf(t, bookingId)).toBe(4); // a single U4 increment
    expect(countRows(t.store, 'mock_ledger_entries', "kind = 'charge'")).toBe(1);
    expect(countRows(t.store, 'mock_ledger_entries', "kind = 'release'")).toBe(0);
    expect(audits(t, 'mock_payment_charged') - chargedBefore).toBe(1);
    expect(audits(t, 'booking_confirmed') - confirmedBefore).toBe(1);
    expect(foreignKeyViolations(t.store.db)).toEqual([]);
  };

  it('SAME key: one charge; EVERY racer answers 200 (one charge, the others the idempotent replay)', async () => {
    for (let run = 0; run < RUNS; run++) {
      const t = fresh();
      const { bookingId } = pathB.granted(t);
      const [c0, k0] = [audits(t, 'mock_payment_charged'), audits(t, 'booking_confirmed')];
      const rs = await race(t, Array.from({ length: 6 }, () => ({ personaId: 'p-li-daughter', path: `/api/bookings/${bookingId}/pay`, body: { expectedVersion: 3, idempotencyKey: KEY } })));
      // P6d (replay) precedes P7 (version): a same-key loser can only see the replay, never stale_version.
      for (const r of rs) {
        expect(r.status, `run ${run}: ${JSON.stringify(r.body)}`).toBe(200);
        expect(r.body).toMatchObject({ booking_id: bookingId, status: 'confirmed', version: 4 });
        expect(r.body).not.toHaveProperty('replay'); // FC-B2-2
      }
      expect(new Set(rs.map((r) => JSON.stringify(r.body))).size).toBe(1); // identical projections
      after(t, bookingId, c0, k0);
    }
  }, 180_000);

  it('DIFFERENT keys: exactly one 200; every other answer is 409 already_confirmed', async () => {
    for (let run = 0; run < RUNS; run++) {
      const t = fresh();
      const { bookingId } = pathB.granted(t);
      const [c0, k0] = [audits(t, 'mock_payment_charged'), audits(t, 'booking_confirmed')];
      const rs = await race(t, Array.from({ length: 6 }, (_, i) => ({ personaId: 'p-li-daughter', path: `/api/bookings/${bookingId}/pay`, body: { expectedVersion: 3, idempotencyKey: uuid(100 * run + i + 1) } })));
      expect(rs.filter((r) => r.status === 200), `run ${run}`).toHaveLength(1);
      for (const r of rs.filter((x) => x.status !== 200)) expect(r).toEqual({ status: 409, body: { error: 'already_confirmed' } });
      after(t, bookingId, c0, k0);
    }
  }, 180_000);
});
