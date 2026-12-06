// M05 T2: genuine concurrency (M05_PLAN.md §3.2, §3.3, §7; BC-1). Every racer is a worker
// thread with its OWN SQLite connection; a shared barrier releases them together, so their
// BEGIN IMMEDIATE transactions really contend. Whatever the interleaving, the invariants hold:
// at most one agreement per order, never an agreement on a non-current revision, one row per
// duplicate create, one acceptance per party and revision. Scratch databases only.
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Worker } from 'node:worker_threads';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { FIXTURE_ORDER_REFS } from '../../src/domain/fixture.ts';
import { openStore, type Store } from '../../src/store/db.ts';
import { acceptProposal, createFromOrder } from '../../src/store/proposals.ts';
import { foreignKeyViolations } from '../../src/store/schema.ts';

let dir: string;
let store: Store;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'gx-m05-race-'));
  store = openStore(dir);
});
afterEach(() => {
  store.close();
  rmSync(dir, { recursive: true, force: true });
});

const NOW = new Date('2026-12-01T02:00:00Z');
const WORKER = new URL('../support/race-worker.ts', import.meta.url);
type R = { ok: boolean; error?: string; noop?: boolean; message?: string; diag?: unknown };
/** Failure-message detail only (AUTH-RW-B2-FINAL-EVIDENCE §B): every worker that threw, with its diagnostics. */
const thrown = (rs: R[]) => `worker exceptions: ${JSON.stringify(rs.map((r, i) => (r.message === undefined ? null : { worker: i, error: r.error, message: r.message, diag: r.diag })))}`;

async function race(jobs: { op: string; actorId: string; target: string; input: unknown }[]): Promise<R[]> {
  const barrier = new SharedArrayBuffer(8);
  const flag = new Int32Array(barrier);
  const workers = jobs.map((j) => new Worker(WORKER, { workerData: { ...j, dataDir: dir, barrier, nowMs: NOW.getTime() } }));
  const results = workers.map(
    (w) =>
      new Promise<R>((resolve, reject) => {
        w.once('message', resolve);
        w.once('error', reject);
      }),
  );
  while (Atomics.load(flag, 1) < jobs.length) await new Promise((r) => setTimeout(r, 5));
  Atomics.store(flag, 0, 1);
  Atomics.notify(flag, 0);
  const out = await Promise.all(results);
  await Promise.all(workers.map((w) => w.terminate()));
  return out;
}

function apply(actorId: string, order: string, startLocal: string, durationMin: number, priceFen: number) {
  const r = createFromOrder(store, { actorId, ref: FIXTURE_ORDER_REFS[order]!, input: { startLocal, durationMin, priceFen }, now: NOW });
  if (!r.ok) throw new Error(JSON.stringify(r));
  return r.proposal.id;
}
const reread = () => {
  store.close();
  store = openStore(dir);
};
function invariantsHold() {
  const rows = store.db.prepare('SELECT * FROM proposals').all() as { id: string; status: string; current_revision: number; agreed_revision: number | null; reserved: number; order_id: string | null }[];
  for (const p of rows) {
    if (p.status === 'agreed') {
      expect(p.agreed_revision).toBe(p.current_revision);
      const n = (store.db.prepare('SELECT count(*) AS n FROM proposal_acceptances WHERE proposal_id = ? AND revision_no = ?').get(p.id, p.current_revision) as { n: number }).n;
      expect(n).toBe(2);
    } else {
      expect(p.agreed_revision).toBeNull();
    }
  }
  const reservedPerOrder = store.db.prepare('SELECT order_id, count(*) AS n FROM proposals WHERE reserved = 1 GROUP BY order_id').all() as { n: number }[];
  for (const r of reservedPerOrder) expect(r.n).toBe(1);
  const agreedPerOrder = store.db.prepare("SELECT order_id, count(*) AS n FROM proposals WHERE status = 'agreed' AND order_id IS NOT NULL GROUP BY order_id").all() as { n: number }[];
  for (const r of agreedPerOrder) expect(r.n).toBe(1);
  expect(foreignKeyViolations(store.db)).toEqual([]);
  expect(store.db.prepare('PRAGMA integrity_check').get()).toEqual({ integrity_check: 'ok' });
}

describe('concurrent negotiation (separate connections, BEGIN IMMEDIATE contention)', () => {
  it('two competing agreements on one order: exactly one agreed, the other lapsed', async () => {
    const z = apply('p-zhou', 'o-li-1', '2026-12-20T14:00', 90, 6000);
    const c = apply('p-chen', 'o-li-1', '2026-12-21T14:30', 90, 6000);
    const results = await race([
      { op: 'accept', actorId: 'p-li-daughter', target: z, input: { expectedRevision: 1 } },
      { op: 'accept', actorId: 'p-li-daughter', target: c, input: { expectedRevision: 1 } },
    ]);
    expect(results.map((r) => r.message), thrown(results)).toEqual([undefined, undefined]);
    expect(results.filter((r) => r.ok)).toHaveLength(1);
    expect(results.find((r) => !r.ok)).toMatchObject({ error: 'invalid_transition' });
    reread();
    const statuses = [store.getProposal(z)!.status, store.getProposal(c)!.status].sort();
    expect(statuses).toEqual(['agreed', 'lapsed']);
    invariantsHold();
  });

  // Owner-authorized narrow correction (2026-11-22, M05 Batch 3, Windows CI timeout in dispatch
  // 45029840249): explicit 30 s per-test timeout for THIS test only, plus per-iteration timing
  // diagnostics. The race itself (two worker threads, separate connections, barrier, BEGIN
  // IMMEDIATE contention), all three iterations and every assertion are unchanged.
  it('accept vs counter on the same revision never agrees on a revision the requester did not accept', async () => {
    const t0 = performance.now();
    for (let i = 0; i < 3; i++) {
      const ti = performance.now();
      process.stderr.write(`[race-timing] accept-vs-counter iteration ${i + 1}/3 start (+${Math.round(ti - t0)} ms)\n`);
      reread();
      store.db.exec('BEGIN');
      store.db.exec("INSERT INTO maintenance_lock VALUES (1, 'fixture_reset')");
      store.db.exec('DELETE FROM proposal_acceptances; DELETE FROM proposal_revisions; DELETE FROM proposals; DELETE FROM maintenance_lock;');
      store.db.exec('COMMIT');
      const id = apply('p-zhou', 'o-wang-1', '2026-12-19T10:00', 120, 8000);
      const results = await race([
        { op: 'accept', actorId: 'p-wang', target: id, input: { expectedRevision: 1 } },
        { op: 'counter', actorId: 'p-zhou', target: id, input: { expectedRevision: 1, priceFen: 10000 } },
      ]);
      expect(results.every((r) => r.message === undefined), thrown(results)).toBe(true);
      reread();
      const p = store.getProposal(id)!;
      // Either order: the final state is the counter's revision 2, open, awaiting the requester.
      expect(p).toMatchObject({ status: 'open', current_revision: 2, agreed_revision: null });
      const reqOn2 = store.listAcceptances(id).filter((a) => a.revision_no === 2 && a.party === 'requester');
      expect(reqOn2).toEqual([]);
      if (!results[0]!.ok) expect(results[0]).toMatchObject({ error: 'stale_revision' });
      invariantsHold();
      process.stderr.write(`[race-timing] accept-vs-counter iteration ${i + 1}/3 done in ${Math.round(performance.now() - ti)} ms\n`);
    }
    process.stderr.write(`[race-timing] accept-vs-counter total ${Math.round(performance.now() - t0)} ms\n`);
  }, 30_000);

  it('a reopened reservation races a competitor application: the competitor fails', async () => {
    const c = apply('p-chen', 'o-li-1', '2026-12-21T14:30', 90, 6000);
    const a = acceptProposal(store, { actorId: 'p-li-daughter', proposalId: c, input: { expectedRevision: 1 }, now: NOW });
    expect(a.ok).toBe(true);
    const results = await race([
      { op: 'counter', actorId: 'p-chen', target: c, input: { expectedRevision: 1, priceFen: 7000 } },
      { op: 'create', actorId: 'p-zhou', target: FIXTURE_ORDER_REFS['o-li-1']!, input: { startLocal: '2026-12-20T14:00', durationMin: 90, priceFen: 6000 } },
    ]);
    expect(results[0]).toMatchObject({ ok: true });
    expect(results[1]).toMatchObject({ ok: false, error: 'not_found' });
    reread();
    expect(store.listProposalsForOrder('o-li-1')).toHaveLength(1);
    invariantsHold();
  });

  it('ten parallel creates by the same companion produce exactly one proposal', async () => {
    const input = { startLocal: '2026-12-19T10:00', durationMin: 120, priceFen: 8000 };
    const results = await race(
      Array.from({ length: 10 }, () => ({ op: 'create', actorId: 'p-zhou', target: FIXTURE_ORDER_REFS['o-wang-1']!, input })),
    );
    expect(results.every((r) => r.message === undefined), thrown(results)).toBe(true);
    expect(results.filter((r) => r.ok)).toHaveLength(1);
    expect(results.filter((r) => !r.ok).every((r) => r.error === 'duplicate_proposal')).toBe(true);
    reread();
    expect(store.listProposalsForOrder('o-wang-1')).toHaveLength(1);
    expect(store.auditEvents().filter((e) => e.operation === 'proposal_created')).toHaveLength(1);
    invariantsHold();
  });

  it('repeated parallel accepts record one acceptance and one agreement audit', async () => {
    const id = apply('p-zhou', 'o-wang-1', '2026-12-19T10:00', 120, 8000);
    const results = await race(Array.from({ length: 6 }, () => ({ op: 'accept', actorId: 'p-wang', target: id, input: { expectedRevision: 1 } })));
    expect(results.every((r) => r.ok)).toBe(true);
    expect(results.filter((r) => !r.noop)).toHaveLength(1);
    reread();
    expect(store.listAcceptances(id).filter((a) => a.party === 'requester')).toHaveLength(1);
    expect(store.auditEvents().filter((e) => e.operation === 'proposal_agreed')).toHaveLength(1);
    expect(store.auditEvents().filter((e) => e.operation === 'proposal_accepted')).toHaveLength(1);
    invariantsHold();
  });

  it('withdraw vs accept: a coherent final state with I1/I3/I4 holding', async () => {
    const id = apply('p-zhou', 'o-wang-1', '2026-12-19T10:00', 120, 8000);
    const results = await race([
      { op: 'withdraw', actorId: 'p-zhou', target: id, input: { expectedRevision: 1 } },
      { op: 'accept', actorId: 'p-wang', target: id, input: { expectedRevision: 1 } },
    ]);
    expect(results.every((r) => r.message === undefined), thrown(results)).toBe(true);
    expect(results[0]).toMatchObject({ ok: true }); // withdraw is valid before or after the agreement
    reread();
    expect(store.getProposal(id)).toMatchObject({ status: 'withdrawn', reserved: 0, agreed_revision: null });
    invariantsHold();
  });
});
