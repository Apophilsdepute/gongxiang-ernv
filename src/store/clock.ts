// M07 demo clock (M07_PLAN.md §C.6, OD-M7-5, OD-M7-22; AUTH-M07-B2 decision D-1 "G1-D").
//
// Stored state: `demo_clock(id = 1, offset_ms, high_water_ms)`, forward-only in SQL (dc_forward_only).
//
// G1 (write monotonicity, bounded by D-1): every M06/M07 logical mutation uses ONE effective time
//     t = max(candidate demo time, persisted high_water, MAX(bookings.updated_at), extra floors)
//   computed INSIDE its BEGIN IMMEDIATE transaction (`effectiveTimeInTx`). Extra floors are existing
//   timestamps that the mutation must preserve or exceed (for example the order's updated_at at the
//   system close). High-water is persisted (`persistHighWaterInTx`) only together with an actual M07
//   domain write or a clock advance, never on a refusal, an exact replay or a GET. Inherited M02–M05
//   write paths are NOT covered (residual limitation L-B2-1).
// G2 (read monotonicity, per process): reads use max(wall + offset, high_water, mem_floor). mem_floor
//   lives in this process's memory only, so a GET never writes the database.
// G3: after a restart, reads are at least the persisted high_water.
// Reset is the only backwards move (by design): it reseeds demo_clock to (0, 0) and increments
//   reset_epoch; mem_floor is remembered with the epoch it was observed under and is discarded as
//   soon as the epoch changes, so reset.ts needs no hook.
// Security timers (login limiter, reset-token TTL) never use this clock (services.realNow).
import type { Store } from './db.ts';

type ClockRow = { offset_ms: number; high_water_ms: number };
type Floor = { epoch: string; ms: number };

/** Per-process, per-store read floor (G2). Never persisted. */
const memFloors = new WeakMap<object, Floor>();

function row(store: Store): ClockRow {
  const r = store.db.prepare('SELECT offset_ms, high_water_ms FROM demo_clock WHERE id = 1').get() as ClockRow | undefined;
  if (!r) throw new Error('demo_clock row missing');
  return { offset_ms: Number(r.offset_ms), high_water_ms: Number(r.high_water_ms) };
}
const epochOf = (store: Store) => store.meta('reset_epoch') ?? '0';
function floorOf(store: Store): number {
  const f = memFloors.get(store);
  return f && f.epoch === epochOf(store) ? f.ms : 0;
}
function raiseFloor(store: Store, ms: number): void {
  const epoch = epochOf(store);
  const f = memFloors.get(store);
  if (!f || f.epoch !== epoch || f.ms < ms) memFloors.set(store, { epoch, ms });
}

/** The current offset and persisted high-water (read-only). */
export function clockState(store: Store): ClockRow {
  return row(store);
}

/** G2 read time: max(wall + offset, high_water, mem_floor). Writes nothing to the database. */
export function readDemoNow(store: Store, wallMs: number): number {
  const c = row(store);
  const t = Math.max(wallMs + c.offset_ms, c.high_water_ms, floorOf(store));
  raiseFloor(store, t);
  return t;
}

const isoMs = (iso: string | null | undefined): number => {
  if (typeof iso !== 'string') return 0;
  const ms = Date.parse(iso);
  return Number.isFinite(ms) ? ms : 0;
};

/**
 * G1-D effective time of one logical mutation, computed INSIDE its transaction (read-only).
 * `candidateMs` is the demo time the caller observed; `extraIsoFloors` are existing timestamps the
 * mutation must preserve or exceed.
 */
export function effectiveTimeInTx(store: Store, candidateMs: number, extraIsoFloors: readonly (string | null | undefined)[] = []): number {
  if (!store.db.isTransaction) throw new Error('effectiveTimeInTx must run inside the caller\'s transaction');
  const c = row(store);
  const maxBooking = (store.db.prepare('SELECT MAX(updated_at) AS m FROM bookings').get() as { m: string | null }).m;
  return Math.max(candidateMs, c.high_water_ms, isoMs(maxBooking), ...extraIsoFloors.map(isoMs));
}

/** Persists high_water = max(high_water, t) in the caller's transaction (M07 domain writes only). */
export function persistHighWaterInTx(store: Store, tMs: number): void {
  if (!store.db.isTransaction) throw new Error('persistHighWaterInTx must run inside the caller\'s transaction');
  store.db.prepare('UPDATE demo_clock SET high_water_ms = ? WHERE id = 1 AND high_water_ms < ?').run(tMs, tMs);
  raiseFloor(store, tMs);
}

/**
 * OPS clock advance (DEMO_MODE only; the route checks that): sets a strictly larger offset and raises
 * high_water to the new demo time, in the caller's transaction. Returns false when the target is
 * not strictly later than the current demo time (409 clock_not_forward).
 */
export function advanceClockInTx(store: Store, wallMs: number, targetDemoMs: number): { ok: true; demoMs: number } | { ok: false } {
  if (!store.db.isTransaction) throw new Error('advanceClockInTx must run inside the caller\'s transaction');
  const c = row(store);
  const current = Math.max(wallMs + c.offset_ms, c.high_water_ms, floorOf(store));
  if (!Number.isSafeInteger(targetDemoMs) || targetDemoMs <= current) return { ok: false };
  const offset = targetDemoMs - wallMs;
  if (offset <= c.offset_ms) return { ok: false };
  store.db.prepare('UPDATE demo_clock SET offset_ms = ?, high_water_ms = MAX(high_water_ms, ?) WHERE id = 1').run(offset, targetDemoMs);
  raiseFloor(store, targetDemoMs);
  return { ok: true, demoMs: targetDemoMs };
}

/** G1-D for the six M06 entry points: the same request context with the effective write time. */
export function withWriteTime<P extends { now: Date }>(store: Store, p: P): P {
  return { ...p, now: new Date(effectiveTimeInTx(store, p.now.getTime())) };
}
