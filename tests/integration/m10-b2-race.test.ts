// M10 Batch 2 (AUTH-M10-B2; §Q.2, §Q.5, §Q.6; D-M10-B2-1): genuine concurrency. Each racer is a worker thread with
// its own connection, released together from a barrier; BEGIN IMMEDIATE serializes them and every invariant is
// re-read inside the transaction. Scratch databases only.
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Worker } from 'node:worker_threads';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { openStore, type Store } from '../../src/store/db.ts';
import { createPlan } from '../../src/store/repeat.ts';
import { CHEN_PROFILE, NOW } from '../support/bookings.ts';
import { confirmedSelf, atS, toAwaiting } from '../support/visits-http.ts';
import { incidentBy } from '../support/m10.ts';

const RACE_TIMEOUT = 60_000; // explicit per-test budget for worker races (as in the accepted M07–M09 suites)
let dir: string;
let store: Store;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'gx-m10-race-'));
  store = openStore(dir);
});
afterEach(() => {
  if (store.db.isOpen) store.close();
  rmSync(dir, { recursive: true, force: true });
});
type R = { ok: boolean; error?: string; reason?: string; replay?: boolean };
const WORKER = new URL('../support/m10-race-worker.ts', import.meta.url);
async function race(jobs: Record<string, unknown>[]): Promise<R[]> {
  const barrier = new SharedArrayBuffer(8);
  const flag = new Int32Array(barrier);
  const workers = jobs.map((j) => new Worker(WORKER, { workerData: { nowMs: NOW.getTime(), args: {}, ...j, dataDir: dir, barrier } }));
  const results = workers.map((w) => new Promise<R>((res, rej) => (w.once('message', res), w.once('error', rej))));
  const deadline = Date.now() + 20_000;
  while (Atomics.load(flag, 1) < jobs.length && Date.now() < deadline) await new Promise((r) => setTimeout(r, 5));
  Atomics.store(flag, 0, 1);
  Atomics.notify(flag, 0);
  const out = await Promise.all(results);
  await Promise.all(workers.map((w) => w.terminate()));
  return out;
}
const k = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const count = (sql: string, ...a: string[]) => (store.db.prepare(sql).get(...a) as { n: number }).n;

describe('M10 races', () => {
  it('parallel offer-next on one plan: exactly one offer, one live proposal; the others refused cleanly', async () => {
    const r = createPlan(store, {
      viewerId: 'p-li-daughter',
      body: { client_id: k(1), recipient_id: 'r-li', profile_id: CHEN_PROFILE, category: 'chat', weekday: 1, start_hm: '15:00', duration_min: 90, place_type: 'home', max_instances: 4 },
      now: NOW,
    });
    expect(r.ok).toBe(true);
    const planId = (r as { planId: string }).planId;
    store.close();
    const rs = await race([2, 3, 4, 5].map((i) => ({ op: 'offer', actorId: 'p-li-daughter', args: { planId, body: { client_id: k(i), expected_version: 1, area_code: 'bj-xicheng' } } })));
    store = openStore(dir);
    expect(rs.filter((x) => x.ok)).toHaveLength(1);
    for (const x of rs.filter((y) => !y.ok)) expect(['stale_version', 'offer_not_yet_available']).toContain(x.error);
    expect(count("SELECT count(*) AS n FROM recurring_instances WHERE plan_id = ?", planId)).toBe(1);
    expect(count("SELECT count(*) AS n FROM proposals WHERE recipient_id = 'r-li' AND status IN ('open', 'agreed')")).toBe(1);
  }, RACE_TIMEOUT);

  it('parallel urgent incidents from both client channels: one emergency action, never stacked', async () => {
    const b = confirmedSelf(store);
    toAwaiting(store, b);
    store.close();
    const at = atS(b, 100).getTime();
    const rs = await race([1, 2, 3].map(() => ({ op: 'incident', actorId: 'p-wang', nowMs: at, args: { bookingId: b.id, input: { category: 'safety_concern', severity: 'urgent' } } })));
    store = openStore(dir);
    expect(rs.every((x) => x.ok)).toBe(true);
    expect(count("SELECT count(*) AS n FROM enforcement_actions WHERE subject_account_id = 'p-chen'")).toBe(1);
    expect(count("SELECT count(*) AS n FROM enforcement_actions WHERE subject_account_id = 'p-wang'")).toBe(0);
  }, RACE_TIMEOUT);

  it('parallel appeals of one action: exactly one appeal', async () => {
    const b = confirmedSelf(store);
    toAwaiting(store, b);
    incidentBy(store, 'p-wang', b, 'safety_concern', 'urgent', atS(b, 100));
    const action = (store.db.prepare("SELECT id FROM enforcement_actions WHERE subject_account_id = 'p-chen'").get() as { id: string }).id;
    store.close();
    const rs = await race([11, 12, 13].map((i) => ({ op: 'appeal', actorId: 'p-chen', nowMs: atS(b, 120).getTime(), args: { body: { client_id: k(i), target_kind: 'enforcement', target_id: action, statement: '申诉（虚构）' } } })));
    store = openStore(dir);
    expect(rs.filter((x) => x.ok)).toHaveLength(1);
    for (const x of rs.filter((y) => !y.ok)) expect(x.error).toBe('appeal_exists');
    expect(count('SELECT count(*) AS n FROM appeals WHERE target_id = ?', action)).toBe(1);
  }, RACE_TIMEOUT);
});
