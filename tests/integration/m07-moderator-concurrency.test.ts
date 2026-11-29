// M07 Batch 3 T3 (AUTH-M07-B3 §7): moderator financial races. Each race is verified BOTH by controlled
// ordering (sequential store calls, in each order) AND by genuine concurrency (worker threads with their
// own connections, released together from a barrier only once every worker is ready; BEGIN IMMEDIATE
// serializes them). After every race: at most one settlement and exactly one financial disposition when
// settled, never payout AND release, the terminal state and version, the dispute resolution, notices
// and audit exactly once, and a coherent database. The accepted Batch 2 harness and workers are NOT
// modified; this file reuses the same barrier-readiness and cleanup principles. Scratch databases only.
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Worker } from 'node:worker_threads';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BookingRow } from '../../src/domain/booking.ts';
import { openStore, type Store } from '../../src/store/db.ts';
import { coherenceProblems } from '../../src/store/schema.ts';
import { disputeVisit, fileIncident, moderatorIncidentAction, moderatorResolveVisit } from '../../src/store/visits.ts';
import { atE, confirmedSelf, toAwaiting, visitRow } from '../support/visits-http.ts';

/** Explicit budget for each genuine-concurrency test (workers + barrier), as the Batch 2 races. */
const RACE_TIMEOUT = 60_000;
const COMPLETION_DEADLINE_MS = 20_000;
const READY_DEADLINE_MS = 30_000;
const MOD = 'p-moderator';
const MOD2 = 'p-zhou';
let dir: string;
let store: Store;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'gx-m07b3-race-'));
  store = openStore(dir);
});
afterEach(() => {
  if (store.db.isOpen) store.close();
  rmSync(dir, { recursive: true, force: true });
});
function freshDb() {
  if (store.db.isOpen) store.close();
  rmSync(dir, { recursive: true, force: true });
  dir = mkdtempSync(join(tmpdir(), 'gx-m07b3-race-'));
  store = openStore(dir);
}

type R = { ok: boolean; error?: string; replay?: boolean; incidentId?: string; message?: string };
type Job = { op: 'resolve' | 'incident' | 'triage'; actorId: string; target: string; input: unknown; nowMs: number };
const WORKER = new URL('../support/mod-visit-race-worker.ts', import.meta.url);
async function race(jobs: Job[]): Promise<R[]> {
  const myDir = dir;
  store.close(); // workers hold their own connections
  const barrier = new SharedArrayBuffer(8);
  const flag = new Int32Array(barrier);
  const workers: Worker[] = [];
  let failure: Error | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    for (const j of jobs) workers.push(new Worker(WORKER, { workerData: { ...j, dataDir: myDir, barrier } }));
    const results = workers.map(
      (w, i) =>
        new Promise<R>((res, rej) => {
          w.once('message', res);
          w.once('error', (e) => rej((failure = new Error(`race worker ${i} failed: ${(e as Error).message}`))));
          w.once('exit', (code) => rej((failure ??= new Error(`race worker ${i} exited (code ${code}) before reporting`))));
        }),
    );
    for (const p of results) p.catch(() => {});
    const deadline = Date.now() + READY_DEADLINE_MS;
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
    if (dir === myDir) store = openStore(myDir); // re-open on every path (structure and coherence checks)
  }
}

const n = (sql: string, ...a: string[]) => (store.db.prepare(sql).get(...a) as { n: number }).n;
function money(id: string) {
  return {
    settlements: n('SELECT count(*) AS n FROM visit_settlements WHERE booking_id = ?', id),
    payouts: n('SELECT count(*) AS n FROM mock_payouts WHERE booking_id = ?', id),
    releases: n("SELECT count(*) AS n FROM mock_ledger_entries WHERE booking_id = ? AND kind = 'release'", id),
  };
}
const audits = (op: string) => store.auditEvents().filter((e) => e.operation === op).length;
const notes = (id: string, type: string) => n('SELECT count(*) AS n FROM mock_notifications WHERE booking_id = ? AND type = ?', id, type);
const dispute = (id: string) => store.db.prepare('SELECT status, resolution, resolved_by FROM disputes WHERE booking_id = ?').get(id) as Record<string, unknown>;
const coherent = () => expect(coherenceProblems(store.db)).toEqual([]);
const grantMod2 = () =>
  store.db.prepare("INSERT INTO role_grants (persona_id, role, origin, granted_at) VALUES (?, 'moderator', 'fixture_seed', '2026-11-01T00:00:00.000Z')").run(MOD2);

/** Path A (self, order-origin), disputed (visit version 5); a second moderator granted. */
function disputed(): BookingRow {
  const b = confirmedSelf(store);
  toAwaiting(store, b);
  const r = disputeVisit(store, { actorId: 'p-wang', bookingId: b.id, input: { expectedVersion: 4, reasonCode: 'other' }, now: atE(b, 10) });
  expect(r).toMatchObject({ ok: true });
  grantMod2();
  return b;
}
const T = (b: BookingRow, min: number) => atE(b, min).getTime();
const resolveJob = (b: BookingRow, actorId: string, outcome: string, min = 60): Job => ({ op: 'resolve', actorId, target: b.id, input: { expectedVersion: 5, outcome }, nowMs: T(b, min) });
const resolveNow = (b: BookingRow, actorId: string, outcome: string, min = 60) =>
  moderatorResolveVisit(store, { actorId, bookingId: b.id, input: { expectedVersion: 5, outcome }, now: atE(b, min) });

/** Exactly one disposition, matching `outcome`, with the dispute resolved the same way, once. */
function settledOnce(b: BookingRow, outcome: 'payout' | 'release', by: string) {
  expect(money(b.id)).toEqual(outcome === 'payout' ? { settlements: 1, payouts: 1, releases: 0 } : { settlements: 1, payouts: 0, releases: 1 });
  expect(visitRow(store, b.id)).toMatchObject({ state: 'closed', close_reason: `moderator_${outcome}`, version: 6 });
  expect(dispute(b.id)).toEqual({ status: 'resolved', resolution: outcome, resolved_by: by });
  expect(audits('moderator_resolution')).toBe(1);
  expect(notes(b.id, 'dispute_resolved')).toBe(2);
  expect(notes(b.id, outcome === 'payout' ? 'visit_settled' : 'visit_released')).toBe(2);
  expect(notes(b.id, outcome === 'payout' ? 'visit_released' : 'visit_settled')).toBe(0);
  coherent();
}

describe('race M1: two simultaneous moderator payouts', () => {
  it('controlled: the same moderator twice → one commit then a 200 replay; a second moderator after the first → 409 visit_settled', () => {
    const b = disputed();
    expect(resolveNow(b, MOD, 'payout')).toEqual({ ok: true, bookingId: b.id });
    expect(resolveNow(b, MOD, 'payout', 61)).toEqual({ ok: true, bookingId: b.id, replay: true, noop: true });
    expect(resolveNow(b, MOD2, 'payout', 62)).toEqual({ ok: false, error: 'visit_settled' });
    settledOnce(b, 'payout', MOD);
  });

  it('concurrent: two DIFFERENT moderators → exactly one payout; the other gets 409 visit_settled', async () => {
    const b = disputed();
    const rs = await race([resolveJob(b, MOD, 'payout'), resolveJob(b, MOD2, 'payout')]);
    const winners = rs.filter((r) => r.ok);
    expect(winners).toHaveLength(1);
    expect(rs.filter((r) => !r.ok)).toEqual([{ ok: false, error: 'visit_settled' }]);
    const by = rs[0]!.ok ? MOD : MOD2;
    settledOnce(b, 'payout', by);
  }, RACE_TIMEOUT);

  it('concurrent: the SAME moderator twice → one commit and one exact 200 replay', async () => {
    const b = disputed();
    const rs = await race([resolveJob(b, MOD, 'payout'), resolveJob(b, MOD, 'payout', 61)]);
    expect(rs.filter((r) => r.ok && !r.replay)).toHaveLength(1);
    expect(rs.filter((r) => r.ok && r.replay)).toHaveLength(1);
    settledOnce(b, 'payout', MOD);
  }, RACE_TIMEOUT);
});

describe('race M2: payout vs release', () => {
  it('controlled, both orders: the first wins; the other is 409 visit_settled; never both', () => {
    for (const [first, second] of [['payout', 'release'], ['release', 'payout']] as const) {
      freshDb();
      const b = disputed();
      expect(resolveNow(b, MOD, first)).toMatchObject({ ok: true });
      expect(resolveNow(b, MOD2, second, 61)).toEqual({ ok: false, error: 'visit_settled' });
      settledOnce(b, first, MOD);
    }
  });

  it('concurrent: exactly one disposition; payout and release never coexist', async () => {
    const b = disputed();
    const rs = await race([resolveJob(b, MOD, 'payout'), resolveJob(b, MOD2, 'release')]);
    expect(rs.filter((r) => r.ok)).toHaveLength(1);
    expect(rs.filter((r) => !r.ok)).toEqual([{ ok: false, error: 'visit_settled' }]);
    settledOnce(b, rs[0]!.ok ? 'payout' : 'release', rs[0]!.ok ? MOD : MOD2);
  }, RACE_TIMEOUT);
});

describe('race M3: moderator payout vs a blocking incident filing (§C.10)', () => {
  const INCIDENT = { category: 'safety_concern', severity: 'urgent' };
  it('controlled: incident first → payout 409 incident_open (no settlement); payout first → the incident is post-settlement and inert', () => {
    let b = disputed();
    expect(fileIncident(store, { actorId: 'p-chen', bookingId: b.id, input: INCIDENT, now: atE(b, 59) })).toMatchObject({ ok: true });
    expect(resolveNow(b, MOD, 'payout')).toEqual({ ok: false, error: 'incident_open' });
    expect(money(b.id)).toEqual({ settlements: 0, payouts: 0, releases: 0 });
    expect(dispute(b.id)).toMatchObject({ status: 'open' });
    coherent();
    freshDb();
    b = disputed();
    expect(resolveNow(b, MOD, 'payout')).toMatchObject({ ok: true });
    expect(fileIncident(store, { actorId: 'p-chen', bookingId: b.id, input: INCIDENT, now: atE(b, 61) })).toMatchObject({ ok: true });
    expect(store.db.prepare('SELECT blocking, post_settlement FROM incidents WHERE booking_id = ?').get(b.id)).toEqual({ blocking: 0, post_settlement: 1 });
    settledOnce(b, 'payout', MOD);
  });

  it('concurrent, three independent repetitions: each ends in exactly one of the two approved outcomes', async () => {
    for (let i = 0; i < 3; i++) {
      freshDb();
      const b = disputed();
      const [pay, inc] = await race([resolveJob(b, MOD, 'payout'), { op: 'incident', actorId: 'p-chen', target: b.id, input: INCIDENT, nowMs: T(b, 60) }]);
      expect(inc).toMatchObject({ ok: true });
      const row = store.db.prepare('SELECT blocking, post_settlement FROM incidents WHERE booking_id = ?').get(b.id) as { blocking: number; post_settlement: number };
      if (pay!.ok) {
        expect(row).toEqual({ blocking: 0, post_settlement: 1 }); // settlement first: inert incident
        settledOnce(b, 'payout', MOD);
      } else {
        expect(pay).toEqual({ ok: false, error: 'incident_open' }); // incident first: no settlement
        expect(row).toEqual({ blocking: 1, post_settlement: 0 });
        expect(money(b.id)).toEqual({ settlements: 0, payouts: 0, releases: 0 });
        expect(audits('moderator_resolution')).toBe(0);
        coherent();
      }
    }
  }, 120_000);
});

describe('race M4: moderator payout vs the triage of an open blocking incident', () => {
  function withOpenIncident(): { b: BookingRow; inc: string } {
    const b = disputed();
    const r = fileIncident(store, { actorId: 'p-chen', bookingId: b.id, input: { category: 'conduct_concern', severity: 'routine' }, now: atE(b, 30) });
    expect(r).toMatchObject({ ok: true });
    return { b, inc: (r as { incidentId: string }).incidentId };
  }
  it('controlled: triage first → the payout succeeds; payout first → 409 incident_open, then the triage succeeds', () => {
    let { b, inc } = withOpenIncident();
    expect(moderatorIncidentAction(store, { actorId: MOD2, incidentId: inc, action: 'triage', input: {}, now: atE(b, 59) })).toMatchObject({ ok: true });
    expect(resolveNow(b, MOD, 'payout')).toMatchObject({ ok: true });
    settledOnce(b, 'payout', MOD);
    freshDb();
    ({ b, inc } = withOpenIncident());
    expect(resolveNow(b, MOD, 'payout')).toEqual({ ok: false, error: 'incident_open' });
    expect(moderatorIncidentAction(store, { actorId: MOD2, incidentId: inc, action: 'triage', input: {}, now: atE(b, 61) })).toMatchObject({ ok: true });
    expect(money(b.id)).toEqual({ settlements: 0, payouts: 0, releases: 0 });
    coherent();
  });

  it('concurrent: the triage always commits; the payout either follows it (settled once) or precedes it (incident_open, nothing settled)', async () => {
    const { b, inc } = withOpenIncident();
    const [pay, tri] = await race([resolveJob(b, MOD, 'payout'), { op: 'triage', actorId: MOD2, target: inc, input: {}, nowMs: T(b, 60) }]);
    expect(tri).toEqual({ ok: true, incidentId: inc, bookingId: b.id });
    expect(store.db.prepare('SELECT status FROM incidents WHERE id = ?').get(inc)).toEqual({ status: 'triaged' });
    expect(audits('incident_triaged')).toBe(1);
    if (pay!.ok) {
      settledOnce(b, 'payout', MOD);
    } else {
      expect(pay).toEqual({ ok: false, error: 'incident_open' });
      expect(money(b.id)).toEqual({ settlements: 0, payouts: 0, releases: 0 });
      expect(dispute(b.id)).toMatchObject({ status: 'open' });
      coherent();
    }
  }, RACE_TIMEOUT);
});
