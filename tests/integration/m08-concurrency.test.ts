// M08 Batch 1 T3 (AUTH-M08-B1; M08_PLAN.md §D.4, §E.2; N51–N53, N55): genuine concurrency. Every racer is a
// worker thread with its own connection, released together from a barrier; BEGIN IMMEDIATE serializes them,
// and authorization is re-evaluated inside each transaction. Scratch databases only.
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Worker } from 'node:worker_threads';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { V8_MEMBER_HANDLES, V8_SEED_THREADS } from '../../src/domain/fixture.ts';
import { openStore, type Store } from '../../src/store/db.ts';
import { foreignKeyViolations, m08CoherenceProblems } from '../../src/store/schema.ts';
import { NOW } from '../support/bookings.ts';

const RACE_TIMEOUT = 60_000; // explicit per-test budget for worker races (as in the accepted M07 suites)
let dir: string;
let store: Store;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'gx-m08-race-'));
  store = openStore(dir);
  store.close();
});
afterEach(() => {
  if (store.db.isOpen) store.close();
  rmSync(dir, { recursive: true, force: true });
});

type R = { ok: boolean; error?: string; replay?: boolean; threadId?: string };
const WORKER = new URL('../support/m08-race-worker.ts', import.meta.url);
async function race(jobs: Record<string, unknown>[]): Promise<R[]> {
  const barrier = new SharedArrayBuffer(8);
  const flag = new Int32Array(barrier);
  const workers = jobs.map((j) => new Worker(WORKER, { workerData: { nowMs: NOW.getTime(), ...j, dataDir: dir, barrier } }));
  const results = workers.map((w) => new Promise<R>((res, rej) => { w.once('message', res); w.once('error', rej); }));
  const deadline = Date.now() + 20_000;
  while (Atomics.load(flag, 1) < jobs.length && Date.now() < deadline) await new Promise((r) => setTimeout(r, 5));
  Atomics.store(flag, 0, 1);
  Atomics.notify(flag, 0);
  const out = await Promise.all(results);
  await Promise.all(workers.map((w) => w.terminate()));
  return out;
}
const H = V8_MEMBER_HANDLES;
const keyN = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const reopen = () => (store = openStore(dir));
const coherent = () => {
  expect(m08CoherenceProblems(store.db)).toEqual([]);
  expect(foreignKeyViolations(store.db)).toEqual([]);
};

describe('N51: requests', () => {
  it('reciprocal requests between the same pair: exactly one thread; the loser is told about the incoming request', async () => {
    const rs = await race([
      { op: 'request', actorId: 'p-zhou', target: H['p-wang'], body: '你好（虚构）', key: keyN(1) },
      { op: 'request', actorId: 'p-wang', target: H['p-zhou'], body: '你好（虚构）', key: keyN(2) },
    ]);
    reopen();
    expect(rs.filter((r) => r.ok)).toHaveLength(1);
    expect(rs.find((r) => !r.ok)!.error).toBe('incoming_request_pending');
    expect(store.db.prepare("SELECT count(*) AS n FROM threads WHERE kind = 'social' AND member_lo = 'p-wang' AND member_hi = 'p-zhou'").get()).toEqual({ n: 1 });
    coherent();
  }, RACE_TIMEOUT);

  it('six identical requests with the same key: one creation, the others replay; one thread, one message', async () => {
    const rs = await race(Array.from({ length: 6 }, () => ({ op: 'request', actorId: 'p-zhou', target: H['p-chen'], body: '你好（虚构）', key: keyN(3) })));
    reopen();
    expect(rs.every((r) => r.ok)).toBe(true);
    expect(rs.filter((r) => !r.replay)).toHaveLength(1);
    expect(new Set(rs.map((r) => r.threadId)).size).toBe(1);
    expect(store.db.prepare("SELECT count(*) AS n FROM messages WHERE sender_account_id = 'p-zhou'").get()).toEqual({ n: 1 });
    coherent();
  }, RACE_TIMEOUT);
});

describe('N52: accept vs decline', () => {
  it('exactly one decision is applied; the state is never torn', async () => {
    const rs = await race([
      { op: 'accept', actorId: 'p-chen', target: V8_SEED_THREADS.request, expectedVersion: 1 },
      { op: 'decline', actorId: 'p-chen', target: V8_SEED_THREADS.request, expectedVersion: 1 },
    ]);
    reopen();
    const applied = rs.filter((r) => r.ok && !r.replay);
    expect(applied).toHaveLength(1);
    expect(rs.filter((r) => !r.ok).map((r) => r.error)).toEqual(['invalid_transition']);
    const row = store.db.prepare('SELECT state, version FROM threads WHERE id = ?').get(V8_SEED_THREADS.request) as { state: string; version: number };
    expect(['accepted', 'declined']).toContain(row.state);
    expect(row.version).toBe(2);
    coherent();
  }, RACE_TIMEOUT);
});

describe('N53: block vs send', () => {
  it('a send racing a block is either stored before the block or refused; nothing is stored after it', async () => {
    for (let i = 0; i < 3; i++) {
      const rs = await race([
        { op: 'block', actorId: 'p-wang', target: H['p-community'] },
        { op: 'send', actorId: 'p-community', target: V8_SEED_THREADS.conversation, body: `第${i}次（虚构）`, key: keyN(10 + i) },
      ]);
      reopen();
      expect(rs[0]!.ok).toBe(true);
      const sent = rs[1]!;
      const stored = store.db.prepare('SELECT count(*) AS n FROM messages WHERE client_msg_id = ?').get(keyN(10 + i)) as { n: number };
      if (sent.ok) expect(stored.n).toBe(1);
      else {
        expect(sent.error).toBe('not_found'); // blocked out: unreadable
        expect(stored.n).toBe(0);
      }
      coherent();
      // lift for the next round, through the normal guarded update
      store.db.prepare("UPDATE blocks SET lifted_at = ? WHERE blocker_account_id = 'p-wang' AND lifted_at IS NULL").run(new Date(NOW.getTime() + (i + 1) * 60_000).toISOString());
      store.close();
    }
  }, RACE_TIMEOUT);
});

describe('ordering under concurrency', () => {
  it('eight parallel sends to one thread get contiguous, unique sequence numbers', async () => {
    const rs = await race(
      Array.from({ length: 8 }, (_, i) => ({ op: 'send', actorId: i % 2 ? 'p-wang' : 'p-community', target: V8_SEED_THREADS.conversation, body: `并发${i}（虚构）`, key: keyN(30 + i) })),
    );
    reopen();
    expect(rs.every((r) => r.ok), `L-M8-16: ${JSON.stringify(rs.map((r, i) => (r.ok ? null : { worker: i, error: r.error, message: (r as { message?: string }).message, diag: (r as { diag?: unknown }).diag })))}`).toBe(true);
    const seqs = (store.db.prepare('SELECT seq FROM messages WHERE thread_id = ? ORDER BY seq').all(V8_SEED_THREADS.conversation) as { seq: number }[]).map((r) => r.seq);
    expect(seqs).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    coherent();
  }, RACE_TIMEOUT);
});

describe('N55: reset vs send', () => {
  it('a send racing a reset ends in a coherent fixture state either way', async () => {
    const rs = await race([
      { op: 'reset', actorId: 'operator', target: '' },
      { op: 'send', actorId: 'p-community', target: V8_SEED_THREADS.conversation, body: '重置竞争（虚构）', key: keyN(50) },
    ]);
    reopen();
    expect(rs[0]!.ok).toBe(true);
    expect(rs[1]!.ok).toBe(true); // the seeded conversation exists before and after a reset
    const n = (store.db.prepare('SELECT count(*) AS n FROM messages WHERE thread_id = ?').get(V8_SEED_THREADS.conversation) as { n: number }).n;
    expect([2, 3]).toContain(n); // wiped by the reset (2) or stored after it (3)
    coherent();
  }, RACE_TIMEOUT);
});
