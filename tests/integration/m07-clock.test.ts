// M07 Batch 2 CP-1: the demo clock (M07_PLAN.md §C.6; AUTH-M07-B2 D-1 "G1-D"; N60–N63).
// Scratch databases only; never the owner's data or any Windows install.
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { resetToFixture } from '../../src/store/reset.ts';
import { advanceClockInTx, clockState, effectiveTimeInTx, persistHighWaterInTx, readDemoNow } from '../../src/store/clock.ts';
import { openStore, type Store } from '../../src/store/db.ts';
import { getBooking, payBooking } from '../../src/store/bookings.ts';
import { makeTestApp, TEST_PASSCODE } from '../support/app.ts';
import { client } from '../support/client.ts';
import { snapshotOf } from '../support/snapshot.ts';
import { agreedPathB, cancel, confirmBooking, KEY, NOW, PLACES } from '../support/bookings.ts';

const HOUR = 3600_000;
const dirs: string[] = [];
const stores: Store[] = [];
afterEach(() => {
  for (const s of stores.splice(0)) {
    try {
      s.close();
    } catch {
      // already closed
    }
  }
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});
function scratch(): { dir: string; store: Store } {
  const dir = mkdtempSync(join(tmpdir(), 'gx-m07-clock-'));
  dirs.push(dir);
  const store = openStore(dir);
  stores.push(store);
  return { dir, store };
}
function reopen(dir: string, old: Store): Store {
  old.close();
  const store = openStore(dir);
  stores.push(store);
  return store;
}
const tx = <T>(s: Store, fn: () => T) => s.transaction(fn);

describe('G2 / G3: reads', () => {
  it('reads are max(wall + offset, high_water, mem_floor) and never go backwards in one process (G2)', () => {
    const { store } = scratch();
    expect(readDemoNow(store, NOW.getTime())).toBe(NOW.getTime());
    expect(readDemoNow(store, NOW.getTime() - HOUR)).toBe(NOW.getTime()); // host clock went back: read stalls
    expect(readDemoNow(store, NOW.getTime() + HOUR)).toBe(NOW.getTime() + HOUR);
    expect(clockState(store)).toEqual({ offset_ms: 0, high_water_ms: 0 }); // reads persisted nothing
  });

  it('N61: after a restart with a backwards wall clock, reads are at least the persisted high_water (G3); mem_floor is per process', () => {
    const { dir, store } = scratch();
    readDemoNow(store, NOW.getTime() + 5 * HOUR); // raises this process's mem_floor only
    tx(store, () => persistHighWaterInTx(store, NOW.getTime() + 2 * HOUR));
    const s2 = reopen(dir, store);
    expect(clockState(s2).high_water_ms).toBe(NOW.getTime() + 2 * HOUR);
    // the new process (store instance) does not inherit the old mem_floor (5 h), only the persisted 2 h
    expect(readDemoNow(s2, NOW.getTime() - 10 * HOUR)).toBe(NOW.getTime() + 2 * HOUR);
  });

  it('N62: 100 GETs leave demo_clock and the whole database unchanged', async () => {
    let wall = NOW.getTime();
    const t = makeTestApp({}, { now: () => wall });
    try {
      const c = client(t.app);
      expect((await c.post('/api/ops/login', { passcode: TEST_PASSCODE })).status).toBe(200);
      expect((await c.post('/api/ops/switch', { personaId: 'p-li-daughter' })).status).toBe(200);
      const before = snapshotOf(t.config.dataDir);
      const clockBefore = clockState(t.store);
      for (let i = 0; i < 100; i++) {
        wall = NOW.getTime() + (i % 2 === 0 ? i * 60_000 : -i * 60_000); // jittering host clock
        expect((await c.get(i % 2 === 0 ? '/api/bookings' : '/api/me')).status).toBe(200);
      }
      expect(snapshotOf(t.config.dataDir)).toEqual(before);
      expect(clockState(t.store)).toEqual(clockBefore);
    } finally {
      t.cleanup();
    }
  });
});

describe('G1-D: one effective write time per mutation (D-1)', () => {
  it('effective time = max(candidate, high_water, MAX(bookings.updated_at), extra floors), inside a transaction only', () => {
    const { store } = scratch();
    expect(() => effectiveTimeInTx(store, 1)).toThrow(/inside the caller's transaction/);
    const id = agreedPathB(store);
    const b = confirmBooking(store, id, PLACES.homeLi); // bookings.updated_at = NOW
    tx(store, () => {
      expect(effectiveTimeInTx(store, NOW.getTime() - HOUR)).toBe(NOW.getTime());
      expect(effectiveTimeInTx(store, NOW.getTime() + HOUR)).toBe(NOW.getTime() + HOUR);
      expect(effectiveTimeInTx(store, NOW.getTime(), [new Date(NOW.getTime() + 3 * HOUR).toISOString()])).toBe(NOW.getTime() + 3 * HOUR);
      persistHighWaterInTx(store, NOW.getTime() + 2 * HOUR);
      expect(effectiveTimeInTx(store, NOW.getTime())).toBe(NOW.getTime() + 2 * HOUR);
    });
    void b;
  });

  it('N60: an M06 write with a backwards wall clock is floored at the existing timestamps; no false bk_update_guard abort', () => {
    const { dir, store } = scratch();
    const id = agreedPathB(store);
    const later = new Date(NOW.getTime() + 3 * HOUR);
    const b = confirmBooking(store, id, PLACES.homeLi, KEY, later); // every booking write at NOW + 3 h
    expect(getBooking(store, b.id)!.updated_at).toBe(later.toISOString());
    // restart, then the host clock is 3 h behind the last committed booking write
    const s2 = reopen(dir, store);
    const r = cancel(s2, b.id, 'p-chen', NOW);
    expect(r.ok).toBe(true);
    const after = getBooking(s2, b.id)!;
    expect(after.status).toBe('cancelled');
    expect(Date.parse(after.updated_at)).toBeGreaterThanOrEqual(later.getTime());
    expect(after.ended_at).toBe(after.updated_at); // the same effective time throughout the mutation
    const rows = s2.db.prepare("SELECT at FROM mock_ledger_entries WHERE booking_id = ? AND kind = 'release'").get(b.id) as { at: string };
    expect(rows.at).toBe(after.updated_at);
    const marker = s2.db.prepare('SELECT at FROM visit_settlements WHERE booking_id = ?').get(b.id) as { at: string };
    expect(marker.at).toBe(after.updated_at);
    // M06 paths never persist high-water (the Batch 1 N89 delta evidence stays unchanged)
    expect(clockState(s2)).toEqual({ offset_ms: 0, high_water_ms: 0 });
  });

  it('a refused M06 action and an exact payment replay write nothing, demo_clock included', () => {
    const { dir, store } = scratch();
    const id = agreedPathB(store);
    const b = confirmBooking(store, id, PLACES.homeLi);
    const before = snapshotOf(dir);
    const late = new Date(NOW.getTime() + 9 * HOUR); // a later candidate time must not leak into the database
    expect(cancel(store, b.id, 'p-zhou', late)).toMatchObject({ ok: false, error: 'not_found' }); // refusal
    const replay = payBooking(store, { actorId: 'p-li-daughter', bookingId: b.id, input: { expectedVersion: b.version - 1, idempotencyKey: KEY }, now: late });
    expect(replay).toMatchObject({ ok: true, replay: true }); // exact payment replay (FC-B2-2)
    expect(snapshotOf(dir)).toEqual(before);
    expect(clockState(store)).toEqual({ offset_ms: 0, high_water_ms: 0 });
  });
});

describe('clock advance (OPS) and reset', () => {
  it('advances are forward-only and raise high_water; a non-forward target is refused without a write', () => {
    const { store } = scratch();
    const wall = NOW.getTime();
    expect(tx(store, () => advanceClockInTx(store, wall, wall + HOUR))).toEqual({ ok: true, demoMs: wall + HOUR });
    expect(clockState(store)).toEqual({ offset_ms: HOUR, high_water_ms: wall + HOUR });
    expect(readDemoNow(store, wall)).toBe(wall + HOUR);
    expect(tx(store, () => advanceClockInTx(store, wall, wall + HOUR))).toEqual({ ok: false });
    expect(tx(store, () => advanceClockInTx(store, wall, wall + 30 * 60_000))).toEqual({ ok: false });
    expect(clockState(store)).toEqual({ offset_ms: HOUR, high_water_ms: wall + HOUR });
    expect(() => store.db.prepare('UPDATE demo_clock SET offset_ms = 0').run()).toThrow(); // SQL forward-only
  });

  it('N63: reset reseeds (0, 0), increments the epoch and clears mem_floor; decision time then comes from the wall and writes only', () => {
    const { store } = scratch();
    const wall = NOW.getTime();
    tx(store, () => advanceClockInTx(store, wall, wall + 24 * HOUR));
    expect(readDemoNow(store, wall)).toBe(wall + 24 * HOUR);
    const epoch = Number(store.meta('reset_epoch'));
    resetToFixture(store, { actor: 'operator' });
    expect(Number(store.meta('reset_epoch'))).toBe(epoch + 1);
    expect(clockState(store)).toEqual({ offset_ms: 0, high_water_ms: 0 });
    expect(readDemoNow(store, wall)).toBe(wall); // the old mem_floor (wall + 24 h) is discarded with the epoch
  });
});

describe('security timers stay on the real clock (OD-M7-22)', () => {
  it('a demo-clock jump neither unlocks the login lockout nor expires or extends a reset token', async () => {
    const wall = NOW.getTime();
    const t = makeTestApp({}, { now: () => wall });
    try {
      const c = client(t.app);
      for (let i = 0; i < 5; i++) expect((await c.post('/api/ops/login', { passcode: 'wrong-passcode-xx' })).status).toBe(401);
      t.store.transaction(() => advanceClockInTx(t.store, wall, wall + 24 * HOUR)); // demo +1 day
      expect((await c.post('/api/ops/login', { passcode: TEST_PASSCODE })).status).toBe(429); // still locked
    } finally {
      t.cleanup();
    }
    const t2 = makeTestApp({}, { now: () => wall });
    try {
      const c = client(t2.app);
      expect((await c.post('/api/ops/login', { passcode: TEST_PASSCODE })).status).toBe(200);
      const token = ((await (await c.post('/api/ops/reset-intent', {})).json()) as { token: string }).token;
      t2.store.transaction(() => advanceClockInTx(t2.store, wall, wall + HOUR)); // demo +1 h, real time unchanged
      expect((await c.post('/api/ops/reset', { token, confirmText: '重置' })).status).toBe(200);
    } finally {
      t2.cleanup();
    }
  });
});
