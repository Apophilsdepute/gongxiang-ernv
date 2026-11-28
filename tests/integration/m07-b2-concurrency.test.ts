// M07 Batch 2 CP-6: the eight §D.5 races (AUTH-M07-B2 §12; N58; AT-27). Each race is verified BOTH by
// controlled ordering (sequential store calls in each order, deterministic) AND by genuine concurrency
// (worker threads with their own connections released together from a barrier; BEGIN IMMEDIATE
// serializes them). After every race: exact outcomes and codes, states, versions, settlement / payout /
// release counts, dispute and incident effects, notices and audit, and a coherent database.
// The accepted worker harnesses are unchanged. Scratch databases only.
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Worker } from 'node:worker_threads';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BookingRow } from '../../src/domain/booking.ts';
import { openStore, type Store } from '../../src/store/db.ts';
import { coherenceProblems } from '../../src/store/schema.ts';
import { checkInVisit, confirmVisit, disputeVisit, fileIncident, revokeAuthorityInTx, stopVisit, sweepVisits } from '../../src/store/visits.ts';
import { atE, atS, confirmedManaged, confirmedSelf, steps, toAwaiting, visitRow } from '../support/visits-http.ts';

const RACE_TIMEOUT = 60_000;
let dir: string;
let store: Store;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'gx-m07b2-race-'));
  store = openStore(dir);
});
afterEach(() => {
  if (store.db.isOpen) store.close();
  rmSync(dir, { recursive: true, force: true });
});
function freshDb() {
  if (store.db.isOpen) store.close();
  rmSync(dir, { recursive: true, force: true });
  dir = mkdtempSync(join(tmpdir(), 'gx-m07b2-race-'));
  store = openStore(dir);
}

type R = { ok: boolean; error?: string; replay?: boolean; outcome?: string; reason?: string; message?: string };
const WORKER = new URL('../support/visit-race-worker.ts', import.meta.url);
type Job = { op: string; actorId?: string; target: string; input?: unknown; nowMs: number };
/**
 * Genuine concurrency (AUTH-M07-B2-CI-2 §6): the barrier is released ONLY when every worker has
 * reported ready; incomplete readiness within the (unchanged) 30 s deadline, an early worker error or
 * an exit before reporting is an explicit failure — a partially populated barrier can never pass.
 * Every worker is terminated on every path, and the scratch store is always re-opened.
 */
/** After release, every worker must report within this budget (shorter than RACE_TIMEOUT, so cleanup always runs). */
const COMPLETION_DEADLINE_MS = 20_000;
type MakeWorker = (j: Job, i: number, workerData: Record<string, unknown>) => Worker;
const realWorker: MakeWorker = (_j, _i, workerData) => new Worker(WORKER, { workerData });
async function runRace(dataDir: string, jobs: Job[], makeWorker: MakeWorker = realWorker, readyDeadlineMs = 30_000): Promise<R[]> {
  const barrier = new SharedArrayBuffer(8);
  const flag = new Int32Array(barrier);
  const workers: Worker[] = [];
  let failure: Error | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    jobs.forEach((j, i) => workers.push(makeWorker(j, i, { actorId: '', input: null, ...j, dataDir, barrier })));
    const results = workers.map(
      (w, i) =>
        new Promise<R>((res, rej) => {
          w.once('message', res);
          w.once('error', (e) => rej((failure = new Error(`race worker ${i} failed: ${(e as Error).message}`))));
          w.once('exit', (code) => rej((failure ??= new Error(`race worker ${i} exited (code ${code}) before reporting`))));
        }),
    );
    for (const p of results) p.catch(() => {}); // observed below; avoid unhandled rejections
    const deadline = Date.now() + readyDeadlineMs;
    while (Atomics.load(flag, 1) < jobs.length) {
      if (failure) throw failure;
      if (Date.now() >= deadline) throw new Error(`race barrier: only ${Atomics.load(flag, 1)} of ${jobs.length} workers became ready`);
      await new Promise((r) => setTimeout(r, 5));
    }
    Atomics.store(flag, 0, 1);
    Atomics.notify(flag, 0);
    const overdue = new Promise<never>((_, rej) => {
      timer = setTimeout(() => rej(new Error(`race: not every worker reported within ${COMPLETION_DEADLINE_MS} ms after release`)), COMPLETION_DEADLINE_MS);
    });
    return await Promise.race([Promise.all(results), overdue]);
  } finally {
    if (timer) clearTimeout(timer);
    await Promise.allSettled(workers.map((w) => w.terminate()));
  }
}
async function race(jobs: Job[]): Promise<R[]> {
  const myDir = dir; // the scratch database of THIS test (review Low-1)
  store.close(); // workers hold their own connections
  try {
    return await runRace(myDir, jobs);
  } finally {
    // re-open on every path (re-runs the v7 structure and coherence checks), but never over a later test's store
    if (dir === myDir) store = openStore(myDir);
  }
}
const n = (sql: string, ...a: string[]) => (store.db.prepare(sql).get(...a) as { n: number }).n;
function money(id: string) {
  return {
    settlements: n('SELECT count(*) AS n FROM visit_settlements WHERE booking_id = ?', id),
    payouts: n('SELECT count(*) AS n FROM mock_payouts WHERE booking_id = ?', id),
    releases: n("SELECT count(*) AS n FROM mock_ledger_entries WHERE booking_id = ? AND kind = 'release'", id),
    charges: n("SELECT count(*) AS n FROM mock_ledger_entries WHERE booking_id = ? AND kind = 'charge'", id),
  };
}
const audits = (op: string) => store.auditEvents().filter((e) => e.operation === op).length;
const notes = (id: string, type: string) => n('SELECT count(*) AS n FROM mock_notifications WHERE booking_id = ? AND type = ?', id, type);
function coherent() {
  expect(coherenceProblems(store.db)).toEqual([]);
}
const ver = (id: string) => visitRow(store, id)?.version ?? 0;
const D = (b: BookingRow) => new Date(visitRow(store, b.id)!.review_deadline as string);

describe('race 1: confirm ×6 (same requester, same version) → one commit, five 200 replays (D-2)', () => {
  it('controlled: sequential repeats', () => {
    const b = confirmedSelf(store);
    toAwaiting(store, b);
    const rs = Array.from({ length: 6 }, (_, i) => confirmVisit(store, { actorId: 'p-wang', bookingId: b.id, input: { expectedVersion: 4 }, now: atE(b, 30 + i) }));
    expect(rs[0]).toEqual({ ok: true, bookingId: b.id });
    for (const r of rs.slice(1)) expect(r).toEqual({ ok: true, bookingId: b.id, replay: true, noop: true });
    expect(money(b.id)).toEqual({ settlements: 1, payouts: 1, releases: 0, charges: 1 });
    expect(visitRow(store, b.id)).toMatchObject({ state: 'closed', close_reason: 'completed', version: 5 });
    expect([notes(b.id, 'visit_completed'), audits('visit_closed'), audits('order_closed_by_system')]).toEqual([1, 1, 1]);
    coherent();
  });
  it('concurrent: six workers', async () => {
    const b = confirmedSelf(store);
    toAwaiting(store, b);
    const rs = await race(Array.from({ length: 6 }, () => ({ op: 'confirm', actorId: 'p-wang', target: b.id, input: { expectedVersion: 4 }, nowMs: atE(b, 30).getTime() })));
    expect(rs.filter((r) => r.ok && !r.replay)).toHaveLength(1);
    expect(rs.filter((r) => r.ok && r.replay)).toHaveLength(5);
    expect(money(b.id)).toEqual({ settlements: 1, payouts: 1, releases: 0, charges: 1 });
    expect([notes(b.id, 'visit_completed'), audits('visit_closed')]).toEqual([1, 1]);
    expect(visitRow(store, b.id)).toMatchObject({ state: 'closed', close_reason: 'completed', version: 5, last_actor: 'p-wang' });
    coherent();
  }, RACE_TIMEOUT);
});

describe('race 2: confirm vs dispute → first commit wins; the loser gets 409 visit_state_changed', () => {
  it('controlled: confirm first, then dispute first', () => {
    const b = confirmedSelf(store);
    toAwaiting(store, b);
    expect(confirmVisit(store, { actorId: 'p-wang', bookingId: b.id, input: { expectedVersion: 4 }, now: atE(b, 30) })).toMatchObject({ ok: true });
    expect(disputeVisit(store, { actorId: 'p-wang', bookingId: b.id, input: { expectedVersion: 4, reasonCode: 'other' }, now: atE(b, 31) })).toEqual({ ok: false, error: 'visit_state_changed' });
    expect([n('SELECT count(*) AS n FROM disputes WHERE booking_id = ?', b.id), money(b.id).payouts]).toEqual([0, 1]);
    freshDb();
    const c = confirmedSelf(store);
    toAwaiting(store, c);
    expect(disputeVisit(store, { actorId: 'p-wang', bookingId: c.id, input: { expectedVersion: 4, reasonCode: 'other' }, now: atE(c, 30) })).toMatchObject({ ok: true });
    expect(confirmVisit(store, { actorId: 'p-wang', bookingId: c.id, input: { expectedVersion: 4 }, now: atE(c, 31) })).toEqual({ ok: false, error: 'visit_state_changed' });
    expect(visitRow(store, c.id)).toMatchObject({ state: 'disputed', version: 5 });
    expect(money(c.id)).toEqual({ settlements: 0, payouts: 0, releases: 0, charges: 1 });
    expect([n('SELECT count(*) AS n FROM disputes WHERE booking_id = ?', c.id), notes(c.id, 'visit_disputed')]).toEqual([1, 1]);
    coherent();
  });
  it('concurrent', async () => {
    const b = confirmedSelf(store);
    toAwaiting(store, b);
    const t = atE(b, 30).getTime();
    const [c, d] = await race([
      { op: 'confirm', actorId: 'p-wang', target: b.id, input: { expectedVersion: 4 }, nowMs: t },
      { op: 'dispute', actorId: 'p-wang', target: b.id, input: { expectedVersion: 4, reasonCode: 'other' }, nowMs: t },
    ]);
    expect([c!.ok, d!.ok].filter(Boolean)).toHaveLength(1);
    const loser = c!.ok ? d! : c!;
    expect(loser).toMatchObject({ ok: false, error: 'visit_state_changed' });
    const m = money(b.id);
    expect(c!.ok ? m.payouts : n('SELECT count(*) AS n FROM disputes WHERE booking_id = ?', b.id)).toBe(1);
    expect(m.settlements).toBe(c!.ok ? 1 : 0);
    expect(visitRow(store, b.id)).toMatchObject(c!.ok ? { state: 'closed', close_reason: 'completed', version: 5 } : { state: 'disputed', version: 5 });
    expect([n('SELECT count(*) AS n FROM disputes WHERE booking_id = ?', b.id), notes(b.id, c!.ok ? 'visit_completed' : 'visit_disputed')]).toEqual([c!.ok ? 0 : 1, 1]);
    coherent();
  }, RACE_TIMEOUT);
});

describe('race 3: sweep vs dispute at D → the windows are disjoint', () => {
  it('controlled: just before D the dispute wins and the sweep skips; at D the dispute is refused and the sweep settles', () => {
    const b = confirmedSelf(store);
    toAwaiting(store, b);
    const before = new Date(D(b).getTime() - 1);
    expect(disputeVisit(store, { actorId: 'p-wang', bookingId: b.id, input: { expectedVersion: 4, reasonCode: 'other' }, now: before })).toMatchObject({ ok: true });
    expect(sweepVisits(store, { input: { bookingId: b.id }, now: before })).toMatchObject({ results: [{ outcome: 'skipped' }] });
    expect(money(b.id).settlements).toBe(0);
    freshDb();
    const c = confirmedSelf(store);
    toAwaiting(store, c);
    expect(disputeVisit(store, { actorId: 'p-wang', bookingId: c.id, input: { expectedVersion: 4, reasonCode: 'other' }, now: D(c) })).toEqual({ ok: false, error: 'review_window_closed' });
    expect(sweepVisits(store, { input: { bookingId: c.id }, now: D(c) })).toMatchObject({ results: [{ outcome: 'settled', reason: 'auto_window' }] });
    expect(money(c.id)).toEqual({ settlements: 1, payouts: 1, releases: 0, charges: 1 });
    coherent();
  });
  it('concurrent at D: always dispute refused, sweep settled', async () => {
    const b = confirmedSelf(store);
    toAwaiting(store, b);
    const t = D(b).getTime();
    const [d, sw] = await race([
      { op: 'dispute', actorId: 'p-wang', target: b.id, input: { expectedVersion: 4, reasonCode: 'other' }, nowMs: t },
      { op: 'sweep', target: b.id, nowMs: t },
    ]);
    expect(d).toEqual({ ok: false, error: 'review_window_closed' }); // the approved response in both orders (review Low-4 fix)
    expect(sw).toMatchObject({ ok: true, outcome: 'settled', reason: 'auto_window' });
    expect(money(b.id)).toEqual({ settlements: 1, payouts: 1, releases: 0, charges: 1 });
    expect(visitRow(store, b.id)).toMatchObject({ state: 'closed', close_reason: 'auto_settled', version: 5 });
    expect([n('SELECT count(*) AS n FROM disputes WHERE booking_id = ?', b.id), notes(b.id, 'visit_settled'), audits('visit_closed')]).toEqual([0, 2, 1]);
    coherent();
  }, RACE_TIMEOUT);
});

describe('race 4: sweep vs confirm at ≥ D → one settles; the other skips or gets 409 visit_settled', () => {
  it('controlled: sweep first (confirm → visit_settled), then confirm first (sweep skips)', () => {
    const b = confirmedSelf(store);
    toAwaiting(store, b);
    expect(sweepVisits(store, { input: { bookingId: b.id }, now: D(b) })).toMatchObject({ results: [{ outcome: 'settled' }] });
    expect(confirmVisit(store, { actorId: 'p-wang', bookingId: b.id, input: { expectedVersion: 4 }, now: D(b) })).toEqual({ ok: false, error: 'visit_settled' });
    expect(money(b.id)).toEqual({ settlements: 1, payouts: 1, releases: 0, charges: 1 });
    freshDb();
    const c = confirmedSelf(store);
    toAwaiting(store, c);
    expect(confirmVisit(store, { actorId: 'p-wang', bookingId: c.id, input: { expectedVersion: 4 }, now: D(c) })).toMatchObject({ ok: true }); // harmless late confirm
    expect(sweepVisits(store, { input: { bookingId: c.id }, now: D(c) })).toMatchObject({ results: [{ outcome: 'skipped', reason: 'visit_settled' }] });
    expect(money(c.id)).toEqual({ settlements: 1, payouts: 1, releases: 0, charges: 1 });
    expect(n("SELECT count(*) AS n FROM visit_settlements WHERE booking_id = ? AND basis = 'requester_confirmed'", c.id)).toBe(1);
    coherent();
  });
  it('concurrent', async () => {
    const b = confirmedSelf(store);
    toAwaiting(store, b);
    const t = D(b).getTime();
    const [c, sw] = await race([
      { op: 'confirm', actorId: 'p-wang', target: b.id, input: { expectedVersion: 4 }, nowMs: t },
      { op: 'sweep', target: b.id, nowMs: t },
    ]);
    if (c!.ok) expect(sw).toMatchObject({ ok: true, outcome: 'skipped', reason: 'visit_settled' });
    else expect([c, sw]).toEqual([{ ok: false, error: 'visit_settled' }, { ok: true, outcome: 'settled', reason: 'auto_window' }]);
    expect(money(b.id)).toEqual({ settlements: 1, payouts: 1, releases: 0, charges: 1 });
    expect(visitRow(store, b.id)).toMatchObject({ state: 'closed', close_reason: c!.ok ? 'completed' : 'auto_settled', version: 5 });
    expect(audits('visit_closed')).toBe(1);
    coherent();
  }, RACE_TIMEOUT);
});

describe('race 5: STOP vs check-in → first commit wins; a later STOP still applies (D-3)', () => {
  const setup = () => {
    const b = confirmedSelf(store);
    steps.arrive(store, b);
    steps.grant(store, b); // arrival_confirmed, version 2
    return b;
  };
  it('controlled: STOP first (closed/recipient_stopped, release; check-in → stale_version), then check-in first (STOP → needs_review)', () => {
    const b = setup();
    expect(stopVisit(store, { actorId: 'p-wang', bookingId: b.id, input: { expectedVersion: 2 }, now: atS(b, 1) })).toMatchObject({ ok: true });
    expect(checkInVisit(store, { actorId: 'p-chen', bookingId: b.id, input: { expectedVersion: 2 }, now: atS(b, 1) })).toEqual({ ok: false, error: 'stale_version' });
    expect(visitRow(store, b.id)).toMatchObject({ state: 'closed', close_reason: 'recipient_stopped', version: 3 });
    expect(money(b.id)).toEqual({ settlements: 1, payouts: 0, releases: 1, charges: 1 });
    freshDb();
    const c = setup();
    expect(checkInVisit(store, { actorId: 'p-chen', bookingId: c.id, input: { expectedVersion: 2 }, now: atS(c, 1) })).toMatchObject({ ok: true });
    expect(stopVisit(store, { actorId: 'p-wang', bookingId: c.id, input: { expectedVersion: 2 }, now: atS(c, 1) })).toMatchObject({ ok: true });
    expect(visitRow(store, c.id)).toMatchObject({ state: 'needs_review', review_reason: 'recipient_stopped', version: 4 });
    expect(money(c.id)).toEqual({ settlements: 0, payouts: 0, releases: 0, charges: 1 });
    expect(notes(c.id, 'visit_needs_review')).toBe(1);
    coherent();
  });
  it('concurrent: the STOP always succeeds; the outcome depends only on the order', async () => {
    const b = setup();
    const t = atS(b, 1).getTime();
    const [s, ci] = await race([
      { op: 'stop', actorId: 'p-wang', target: b.id, input: { expectedVersion: 2 }, nowMs: t },
      { op: 'checkIn', actorId: 'p-chen', target: b.id, input: { expectedVersion: 2 }, nowMs: t },
    ]);
    expect(s).toMatchObject({ ok: true });
    const v = visitRow(store, b.id)!;
    if (ci!.ok) {
      expect(v).toMatchObject({ state: 'needs_review', review_reason: 'recipient_stopped', version: 4 });
      expect([money(b.id), notes(b.id, 'visit_needs_review')]).toEqual([{ settlements: 0, payouts: 0, releases: 0, charges: 1 }, 1]);
    } else {
      expect([ci, v.state, v.close_reason, v.version]).toEqual([{ ok: false, error: 'stale_version' }, 'closed', 'recipient_stopped', 3]);
      expect([money(b.id), audits('visit_stopped')]).toEqual([{ settlements: 1, payouts: 0, releases: 1, charges: 1 }, 1]);
    }
    expect(n("SELECT count(*) AS n FROM arrival_consents WHERE booking_id = ? AND decision = 'withdraw'", b.id)).toBe(1);
    coherent();
  }, RACE_TIMEOUT);
});

describe('race 6: revocation vs confirmation (manager booking)', () => {
  const revokeNow = (t: Date) =>
    store.transaction(() => {
      const r = revokeAuthorityInTx(store, { authorizationId: 'ma-li-1', managerId: 'p-li-daughter', recipientId: 'r-li', now: t });
      store.setManagerAuthStatus('ma-li-1', 'revoked', r.at.toISOString());
    });
  it('controlled: revoke first (needs_review/authority_lapsed; confirm → 404), then confirm first (payout; revocation leaves the closed visit unchanged)', () => {
    const b = confirmedManaged(store);
    toAwaiting(store, b);
    revokeNow(atE(b, 20));
    expect(confirmVisit(store, { actorId: 'p-li-daughter', bookingId: b.id, input: { expectedVersion: 4 }, now: atE(b, 21) })).toEqual({ ok: false, error: 'not_found' });
    expect(visitRow(store, b.id)).toMatchObject({ state: 'needs_review', review_reason: 'authority_lapsed' });
    expect(money(b.id).settlements).toBe(0);
    freshDb();
    const c = confirmedManaged(store);
    toAwaiting(store, c);
    expect(confirmVisit(store, { actorId: 'p-li-daughter', bookingId: c.id, input: { expectedVersion: 4 }, now: atE(c, 20) })).toMatchObject({ ok: true });
    const closed = visitRow(store, c.id);
    revokeNow(atE(c, 21));
    expect(visitRow(store, c.id)).toEqual(closed);
    expect(money(c.id)).toEqual({ settlements: 1, payouts: 1, releases: 0, charges: 1 });
    coherent();
  });
  it('concurrent', async () => {
    const b = confirmedManaged(store);
    toAwaiting(store, b);
    const t = atE(b, 20).getTime();
    const [c, r] = await race([
      { op: 'confirm', actorId: 'p-li-daughter', target: b.id, input: { expectedVersion: 4 }, nowMs: t },
      { op: 'revoke', actorId: 'p-li-daughter', target: b.id, nowMs: t },
    ]);
    expect(r).toEqual({ ok: true });
    if (c!.ok) {
      expect([money(b.id), visitRow(store, b.id)]).toMatchObject([{ settlements: 1, payouts: 1, releases: 0, charges: 1 }, { state: 'closed', close_reason: 'completed', version: 5 }]);
    } else {
      expect([c, visitRow(store, b.id)!.state, visitRow(store, b.id)!.review_reason, visitRow(store, b.id)!.version, money(b.id).settlements]).toEqual([{ ok: false, error: 'not_found' }, 'needs_review', 'authority_lapsed', 5, 0]);
      expect(n("SELECT count(*) AS n FROM mock_notifications WHERE booking_id = ? AND account_id = 'p-li-daughter' AND type = 'visit_needs_review'", b.id)).toBe(0); // the revoked manager gets no notice
    }
    expect(store.listManagerAuths().find((a) => a.id === 'ma-li-1')?.status).toBe('revoked');
    coherent();
  }, RACE_TIMEOUT);
});

describe('race 7 (N58): one blocking incident vs one confirmation, SIX independent repetitions', () => {
  const file = { category: 'safety_concern', severity: 'urgent' };
  it('controlled: incident first (confirm → incident_open, no settlement) and confirm first (incident post-settlement, inert)', () => {
    const b = confirmedSelf(store);
    toAwaiting(store, b);
    expect(fileIncident(store, { actorId: 'p-chen', bookingId: b.id, input: file, now: atE(b, 30) })).toMatchObject({ ok: true });
    expect(confirmVisit(store, { actorId: 'p-wang', bookingId: b.id, input: { expectedVersion: 4 }, now: atE(b, 30) })).toEqual({ ok: false, error: 'incident_open' });
    expect([money(b.id).settlements, n('SELECT blocking AS n FROM incidents WHERE booking_id = ?', b.id)]).toEqual([0, 1]);
    freshDb();
    const c = confirmedSelf(store);
    toAwaiting(store, c);
    expect(confirmVisit(store, { actorId: 'p-wang', bookingId: c.id, input: { expectedVersion: 4 }, now: atE(c, 30) })).toMatchObject({ ok: true });
    expect(fileIncident(store, { actorId: 'p-chen', bookingId: c.id, input: file, now: atE(c, 30) })).toMatchObject({ ok: true });
    expect(store.db.prepare('SELECT blocking, post_settlement FROM incidents WHERE booking_id = ?').get(c.id)).toEqual({ blocking: 0, post_settlement: 1 });
    expect(money(c.id)).toEqual({ settlements: 1, payouts: 1, releases: 0, charges: 1 });
    coherent();
  });
  it('concurrent: six independent races, each ending in exactly one of the two approved outcomes', async () => {
    const seen = new Set<string>();
    for (let rep = 0; rep < 6; rep++) {
      freshDb();
      const b = confirmedSelf(store);
      toAwaiting(store, b);
      const t = atE(b, 30).getTime();
      const [inc, conf] = await race([
        { op: 'incident', actorId: 'p-chen', target: b.id, input: file, nowMs: t },
        { op: 'confirm', actorId: 'p-wang', target: b.id, input: { expectedVersion: 4 }, nowMs: t },
      ]);
      expect(inc).toMatchObject({ ok: true });
      const i = store.db.prepare('SELECT blocking, post_settlement FROM incidents WHERE booking_id = ?').get(b.id) as { blocking: number; post_settlement: number };
      if (conf!.ok) {
        expect([i, money(b.id)]).toEqual([{ blocking: 0, post_settlement: 1 }, { settlements: 1, payouts: 1, releases: 0, charges: 1 }]);
        seen.add('settled-first');
      } else {
        expect([conf, i, money(b.id).settlements]).toEqual([{ ok: false, error: 'incident_open' }, { blocking: 1, post_settlement: 0 }, 0]);
        seen.add('incident-first');
      }
      expect(n('SELECT count(*) AS n FROM incidents WHERE booking_id = ?', b.id)).toBe(1);
      expect(visitRow(store, b.id)).toMatchObject(conf!.ok ? { state: 'closed', close_reason: 'completed', version: 5 } : { state: 'awaiting_review', version: 4 });
      expect([notes(b.id, 'incident_filed'), audits('incident_filed'), audits('visit_closed')]).toEqual([1, 1, conf!.ok ? 1 : 0]);
      coherent();
    }
    expect(seen.size).toBeGreaterThanOrEqual(1); // both orderings are proven deterministically above
  }, 120_000);
});

describe('race 8 (AT-27): six concurrent TARGETED system-side settlement attempts → exactly one eligible payout', () => {
  it('controlled: six sequential targeted sweeps at D — one settled, five harmless no-ops', () => {
    const b = confirmedSelf(store);
    toAwaiting(store, b);
    const rs = Array.from({ length: 6 }, () => sweepVisits(store, { input: { bookingId: b.id }, now: D(b) }));
    expect(rs.map((r) => (r.ok ? r.results[0]!.outcome : 'error'))).toEqual(['settled', 'skipped', 'skipped', 'skipped', 'skipped', 'skipped']);
    expect(money(b.id)).toEqual({ settlements: 1, payouts: 1, releases: 0, charges: 1 });
    expect([notes(b.id, 'visit_settled'), audits('visit_closed')]).toEqual([2, 1]); // two eligible account holders notified once each
    coherent();
  });
  it('concurrent: six workers', async () => {
    const b = confirmedSelf(store);
    toAwaiting(store, b);
    const t = D(b).getTime();
    const rs = await race(Array.from({ length: 6 }, () => ({ op: 'sweep', target: b.id, nowMs: t })));
    expect(rs.filter((r) => r.outcome === 'settled')).toHaveLength(1);
    expect(rs.filter((r) => r.outcome === 'skipped')).toHaveLength(5);
    expect(money(b.id)).toEqual({ settlements: 1, payouts: 1, releases: 0, charges: 1 });
    expect(ver(b.id)).toBe(5);
    expect(visitRow(store, b.id)).toMatchObject({ state: 'closed', close_reason: 'auto_settled' });
    expect([notes(b.id, 'visit_settled'), audits('visit_closed')]).toEqual([2, 1]);
    coherent();
  }, RACE_TIMEOUT);
});

describe('the race harness itself (AUTH-M07-B2-CI-2 §6): incomplete readiness and worker failure are explicit failures', () => {
  it('a worker that fails before reaching the barrier rejects the race (the barrier is never released for fewer workers)', async () => {
    const b = confirmedSelf(store);
    toAwaiting(store, b);
    store.close();
    try {
      const bogus = join(dir, 'not-a-directory.txt');
      const { writeFileSync } = await import('node:fs');
      writeFileSync(bogus, 'x'); // openStore(bogus) throws inside that worker before it reports ready
      await expect(runRace(bogus, [{ op: 'confirm', actorId: 'p-wang', target: b.id, input: { expectedVersion: 4 }, nowMs: atE(b, 30).getTime() }])).rejects.toThrow(
        /race worker 0 failed: .*(EEXIST|ENOTDIR)/,
      );
    } finally {
      store = openStore(dir);
    }
    expect(money(b.id).settlements).toBe(0); // nothing ran against the real database
  }, RACE_TIMEOUT);

  it('incomplete readiness within the deadline is an explicit failure, never a passing partial race', async () => {
    const b = confirmedSelf(store);
    toAwaiting(store, b);
    store.close();
    try {
      // A tiny readiness deadline (this test only) so that six workers cannot all report in time.
      await expect(runRace(dir, Array.from({ length: 6 }, () => ({ op: 'confirm', actorId: 'p-wang', target: b.id, input: { expectedVersion: 4 }, nowMs: atE(b, 30).getTime() })), realWorker, 0)).rejects.toThrow(
        /race barrier: only \d of 6 workers became ready/,
      );
    } finally {
      store = openStore(dir);
    }
    expect(money(b.id).settlements).toBe(0); // the barrier was never released: no worker ran its operation
    coherent();
  }, RACE_TIMEOUT);

  it('PARTIAL readiness (5 of 6 ready, one worker never reports ready) fails explicitly; the five ready workers never run their operation (review Low-2)', async () => {
    const b = confirmedSelf(store);
    toAwaiting(store, b);
    store.close();
    // A stub that waits forever WITHOUT incrementing the readiness counter (test-only, eval source).
    const stub: MakeWorker = (_j, i, workerData) =>
      i === 5 ? new Worker('setInterval(() => {}, 1000);', { eval: true, workerData }) : realWorker(_j, i, workerData);
    try {
      await expect(runRace(dir, Array.from({ length: 6 }, () => ({ op: 'confirm', actorId: 'p-wang', target: b.id, input: { expectedVersion: 4 }, nowMs: atE(b, 30).getTime() })), stub, 5_000)).rejects.toThrow(
        /race barrier: only 5 of 6 workers became ready/,
      );
    } finally {
      store = openStore(dir);
    }
    expect(money(b.id).settlements).toBe(0);
    expect(visitRow(store, b.id)).toMatchObject({ state: 'awaiting_review', version: 4 });
    coherent();
  }, RACE_TIMEOUT);
});
