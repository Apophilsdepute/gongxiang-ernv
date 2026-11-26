// M07 Batch 1 T2 (AUTH-M07-B1; N93): the accepted M06 races, re-run on fixture-v7 with genuine
// concurrency (worker threads, each with its own connection, released together from a barrier;
// BEGIN IMMEDIATE serializes them). Every race must end with at most one charge, at most one
// disposition (settlement marker + release) and a coherent database. Explicit per-test timeouts
// (the tracked Windows bookings-concurrency flake pattern). Scratch databases only.
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Worker } from 'node:worker_threads';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { openStore, type Store } from '../../src/store/db.ts';
import { coherenceProblems } from '../../src/store/schema.ts';
import { acceptVenue, agreedPathA, agreedPathB, book, confirmBooking, consent, countRows, fresh, KEY2, NOW, PLACES } from '../support/bookings.ts';

const TIMEOUT = 60_000;
let dir: string;
let store: Store;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'gx-m07-race-'));
  store = openStore(dir);
});
afterEach(() => {
  if (store.db.isOpen) store.close();
  rmSync(dir, { recursive: true, force: true });
});

type R = { ok: boolean; error?: string; message?: string };
const WORKER = new URL('../support/m07-race-worker.ts', import.meta.url);
async function race(jobs: { op: string; actorId: string; target: string; input: unknown; nowMs?: number }[]): Promise<R[]> {
  store.close(); // workers hold their own connections
  const barrier = new SharedArrayBuffer(8);
  const flag = new Int32Array(barrier);
  const workers = jobs.map((j) => new Worker(WORKER, { workerData: { nowMs: NOW.getTime(), ...j, dataDir: dir, barrier } }));
  const results = workers.map((w) => new Promise<R>((res, rej) => { w.once('message', res); w.once('error', rej); }));
  const deadline = Date.now() + 30_000;
  while (Atomics.load(flag, 1) < jobs.length && Date.now() < deadline) await new Promise((r) => setTimeout(r, 5));
  Atomics.store(flag, 0, 1);
  Atomics.notify(flag, 0);
  const out = await Promise.all(results);
  await Promise.all(workers.map((w) => w.terminate()));
  store = openStore(dir); // re-open: also re-runs the v7 structure and coherence checks
  return out;
}
const keyN = (k: number) => `00000000-0000-4000-8000-${String(k).padStart(12, '0')}`;
function invariants(bookingId: string) {
  expect(countRows(store, 'mock_ledger_entries', "booking_id = ? AND kind = 'charge'", bookingId)).toBeLessThanOrEqual(1);
  const releases = countRows(store, 'mock_ledger_entries', "booking_id = ? AND kind = 'release'", bookingId);
  const markers = countRows(store, 'visit_settlements', 'booking_id = ?', bookingId);
  expect(releases).toBeLessThanOrEqual(1);
  expect(markers).toBe(releases); // every release has exactly its marker, and no marker without a release
  expect(countRows(store, 'mock_payouts', 'booking_id = ?', bookingId)).toBe(0);
  expect(coherenceProblems(store.db)).toEqual([]);
  expect(countRows(store, 'booking_authority', 'booking_id = ?', bookingId)).toBe(1);
}
/** A Path B booking for 李奶奶 with the venue accepted and consent granted (awaiting payment). */
function payable() {
  const b = book(store, agreedPathB(store), PLACES.homeLi);
  acceptVenue(store, b.id);
  consent(store, b.id, 'grant');
  return fresh(store, b.id);
}

describe('N93: M06 races on fixture-v7 keep one charge and at most one disposition', () => {
  it('pay vs manager revocation (before the start)', async () => {
    const b = payable();
    const rs = await race([
      { op: 'pay', actorId: 'p-li-daughter', target: b.id, input: { expectedVersion: b.version, idempotencyKey: keyN(1) } },
      { op: 'revoke', actorId: 'p-li-daughter', target: 'r-li', input: null },
    ]);
    expect(rs.every((r) => r.error !== 'thrown')).toBe(true);
    const after = fresh(store, b.id);
    expect(['void', 'cancelled']).toContain(after.status);
    if (after.status === 'cancelled') expect(countRows(store, 'visit_settlements', "booking_id = ? AND basis = 'authority_revoked_prestart'", b.id)).toBe(1);
    invariants(b.id);
  }, TIMEOUT);
  it('pay vs recipient withdrawal (OPS channel)', async () => {
    const b = payable();
    const rs = await race([
      { op: 'pay', actorId: 'p-li-daughter', target: b.id, input: { expectedVersion: b.version, idempotencyKey: keyN(2) } },
      { op: 'opsConsent', actorId: 'operator', target: b.id, input: { bookingId: b.id, expectedVersion: b.version, decision: 'withdraw' } },
    ]);
    expect(rs.filter((r) => r.ok)).toHaveLength(1); // the loser sees a stale version
    invariants(b.id);
  }, TIMEOUT);
  it('6 parallel party cancellations of one confirmed booking: exactly one marker, one release, one timing row', async () => {
    const b = confirmBooking(store, agreedPathA(store), PLACES.haidian);
    const rs = await race(Array.from({ length: 6 }, (_, i) => ({ op: 'cancel', actorId: i % 2 === 0 ? 'p-wang' : 'p-chen', target: b.id, input: { expectedVersion: fresh(store, b.id).version } })));
    expect(rs.filter((r) => r.ok)).toHaveLength(1);
    expect(rs.filter((r) => !r.ok).every((r) => r.error === 'stale_version' || r.error === 'booking_unavailable')).toBe(true);
    expect(fresh(store, b.id).status).toBe('cancelled');
    expect(countRows(store, 'booking_closures', 'booking_id = ?', b.id)).toBe(1);
    invariants(b.id);
  }, TIMEOUT);
  it('requester cancel vs recipient withdrawal vs manager revocation on one confirmed booking: one disposition', async () => {
    const b = confirmBooking(store, agreedPathB(store), PLACES.homeLi, KEY2);
    const v = fresh(store, b.id).version;
    const rs = await race([
      { op: 'cancel', actorId: 'p-li-daughter', target: b.id, input: { expectedVersion: v } },
      { op: 'opsConsent', actorId: 'operator', target: b.id, input: { bookingId: b.id, expectedVersion: v, decision: 'withdraw' } },
      { op: 'revoke', actorId: 'p-li-daughter', target: 'r-li', input: null },
    ]);
    expect(rs.every((r) => r.error !== 'thrown')).toBe(true);
    expect(fresh(store, b.id).status).toBe('cancelled');
    expect(countRows(store, 'visit_settlements', 'booking_id = ?', b.id)).toBe(1);
    invariants(b.id);
  }, TIMEOUT);
});
