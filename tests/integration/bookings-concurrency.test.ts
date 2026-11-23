// M06 T2: genuine concurrency (B1-AC7; P-09, AT-27). Every racer is a worker thread with its own
// connection, released together from a barrier; BEGIN IMMEDIATE serializes them. Scratch only.
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Worker } from 'node:worker_threads';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { effectivelyLive } from '../../src/domain/booking.ts';
import { openStore, type Store } from '../../src/store/db.ts';
import { getBooking, listBookingsForProposal, listLedger } from '../../src/store/bookings.ts';
import { acceptProposal, createFromProfile } from '../../src/store/proposals.ts';
import { acceptVenue, agreedPathA, agreedPathB, book, consent, countRows, fresh, NOW, PLACES, reagree } from '../support/bookings.ts';

let dir: string;
let store: Store;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'gx-m06-race-'));
  store = openStore(dir);
});
afterEach(() => {
  store.close();
  rmSync(dir, { recursive: true, force: true });
});

type R = { ok: boolean; error?: string; replay?: boolean };
const WORKER = new URL('../support/booking-race-worker.ts', import.meta.url);
async function race(jobs: { op: string; actorId: string; target: string; input: unknown; nowMs?: number }[]): Promise<R[]> {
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
const keyN = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

/** A Path B booking for 李奶奶 with venue accepted and consent granted (awaiting payment). */
function payable(): { proposalId: string; bookingId: string; version: number } {
  const proposalId = agreedPathB(store);
  const b = book(store, proposalId, PLACES.homeLi);
  acceptVenue(store, b.id);
  consent(store, b.id, 'grant');
  store.close();
  store = openStore(dir);
  return { proposalId, bookingId: b.id, version: fresh(store, b.id).version };
}
const reopen = () => {
  store.close();
  store = openStore(dir);
};

describe('one mock charge, whatever the races (B1-AC7)', () => {
  it('6 parallel pays with the SAME key: exactly one charge; the others replay (200) or are stale', async () => {
    const { bookingId, version } = payable();
    const rs = await race(Array.from({ length: 6 }, () => ({ op: 'pay', actorId: 'p-li-daughter', target: bookingId, input: { expectedVersion: version, idempotencyKey: keyN(1) } })));
    reopen();
    expect(rs.filter((r) => r.ok && !r.replay)).toHaveLength(1);
    for (const r of rs) expect(r.ok || r.error === 'stale_version').toBe(true);
    expect(countRows(store, 'mock_ledger_entries', "kind = 'charge'")).toBe(1);
    expect(getBooking(store, bookingId)!.status).toBe('confirmed');
  });

  it('6 parallel pays with DIFFERENT keys: exactly one charge; the others already_confirmed', async () => {
    const { bookingId, version } = payable();
    const rs = await race(Array.from({ length: 6 }, (_, i) => ({ op: 'pay', actorId: 'p-li-daughter', target: bookingId, input: { expectedVersion: version, idempotencyKey: keyN(10 + i) } })));
    reopen();
    expect(rs.filter((r) => r.ok)).toHaveLength(1);
    expect(rs.filter((r) => !r.ok).every((r) => r.error === 'already_confirmed')).toBe(true);
    expect(countRows(store, 'mock_ledger_entries', "kind = 'charge'")).toBe(1);
  });

  it('pay vs counter: either confirmed (counter refused) or countered (pay refused) — never confirmed at a stale revision', async () => {
    const { proposalId, bookingId, version } = payable();
    const rs = await race([
      { op: 'pay', actorId: 'p-li-daughter', target: bookingId, input: { expectedVersion: version, idempotencyKey: keyN(20) } },
      { op: 'counter', actorId: 'p-chen', target: proposalId, input: { expectedRevision: 1, priceFen: 9500 } },
    ]);
    reopen();
    const b = getBooking(store, bookingId)!;
    const p = store.getProposal(proposalId)!;
    if (b.status === 'confirmed') {
      expect(rs[1]).toMatchObject({ ok: false, error: 'booking_confirmed' });
      expect(p.status).toBe('agreed');
    } else {
      expect(rs[0]).toMatchObject({ ok: false, error: 'booking_unavailable' });
      expect(p).toMatchObject({ status: 'open', current_revision: 2 });
      expect(countRows(store, 'mock_ledger_entries')).toBe(0);
    }
  });

  it('pay vs revocation before the start: never confirmed without its release', async () => {
    const { bookingId, version } = payable();
    await race([
      { op: 'pay', actorId: 'p-li-daughter', target: bookingId, input: { expectedVersion: version, idempotencyKey: keyN(30) } },
      { op: 'revoke', actorId: 'p-li-daughter', target: 'r-li', input: null },
    ]);
    reopen();
    const b = getBooking(store, bookingId)!;
    const kinds = listLedger(store, bookingId).map((x) => x.kind);
    expect(['void', 'cancelled']).toContain(b.status);
    if (b.status === 'cancelled') expect(kinds).toEqual(['charge', 'release']);
    else expect(kinds).toEqual([]);
    expect(store.listManagerAuths().find((a) => a.id === 'ma-li-1')!.status).toBe('revoked');
  });

  it('create vs revocation (T10): never a pending booking left for a revoked manager; the proposal ends once', async () => {
    const id = agreedPathB(store);
    reopen();
    const [create] = await race([
      { op: 'create', actorId: 'p-li-daughter', target: id, input: { expectedRevision: 1, meetingPlaceId: PLACES.homeLi } },
      { op: 'revoke', actorId: 'p-li-daughter', target: 'r-li', input: null },
    ]);
    reopen();
    const rows = listBookingsForProposal(store, id);
    if (create!.ok) {
      // create ran first; the revocation then voided it in its own transaction.
      expect(rows).toHaveLength(1);
      expect(rows[0]).toMatchObject({ status: 'void', end_reason: 'manager_authority_revoked' });
    } else {
      expect(create).toMatchObject({ ok: false, error: 'not_found' });
      expect(rows).toEqual([]);
    }
    expect(store.getProposal(id)!.status).toBe('withdrawn');
    expect(store.auditEvents().filter((e) => e.operation === 'proposal_withdrawn' && e.detail.includes(id))).toHaveLength(1);
    expect(store.listManagerAuths().find((a) => a.id === 'ma-li-1')!.status).toBe('revoked');
  });

  it('pay vs consent withdrawal: confirmed with one charge, or void with none; never a charge on a void booking', async () => {
    const { bookingId, version } = payable();
    await race([
      { op: 'pay', actorId: 'p-li-daughter', target: bookingId, input: { expectedVersion: version, idempotencyKey: keyN(40) } },
      { op: 'opsConsent', actorId: 'operator', target: '', input: { bookingId, expectedVersion: version, decision: 'withdraw' } },
    ]);
    reopen();
    const b = getBooking(store, bookingId)!;
    if (b.status === 'confirmed') expect(listLedger(store, bookingId).map((x) => x.kind)).toEqual(['charge']);
    else expect(b).toMatchObject({ status: 'void', end_reason: 'consent_withdrawn' });
  });

  it('overlapping pays across Path A and Path B for the same recipient: exactly one confirmed (B14)', async () => {
    const a = agreedPathA(store, 'p-chen'); // 王阿姨 Sat 12-19 10:00–12:00
    const ba = book(store, a, PLACES.haidian);
    acceptVenue(store, ba.id);
    consent(store, ba.id, 'grant');
    const zhou = (store.db.prepare("SELECT id FROM companion_profiles WHERE persona_id = 'p-zhou'").get() as { id: string }).id;
    const c = createFromProfile(store, {
      actorId: 'p-wang',
      profileId: zhou,
      input: { recipientId: 'r-wang', category: 'chat', placeType: 'public', areaCode: 'bj-chaoyang', startLocal: '2026-12-19T11:00', durationMin: 60, priceFen: 5000 },
      now: NOW,
    });
    if (!c.ok) throw new Error(JSON.stringify(c));
    acceptProposal(store, { actorId: 'p-zhou', proposalId: c.proposal.id, input: { expectedRevision: 1 }, now: NOW });
    const bb = book(store, c.proposal.id, PLACES.chaoyang);
    acceptVenue(store, bb.id);
    consent(store, bb.id, 'grant');
    const [va, vb] = [fresh(store, ba.id).version, fresh(store, bb.id).version];
    reopen();
    const rs = await race([
      { op: 'pay', actorId: 'p-wang', target: ba.id, input: { expectedVersion: va, idempotencyKey: keyN(50) } },
      { op: 'pay', actorId: 'p-wang', target: bb.id, input: { expectedVersion: vb, idempotencyKey: keyN(51) } },
    ]);
    reopen();
    expect(rs.filter((r) => r.ok)).toHaveLength(1);
    expect(rs.find((r) => !r.ok)).toMatchObject({ error: 'schedule_conflict' });
    expect(countRows(store, 'bookings', "status = 'confirmed'")).toBe(1);
  });
});

describe('create and decline races', () => {
  it('two creates on a proposal with a stale row: exactly one new booking; the stale row voided once', async () => {
    const id = agreedPathB(store);
    const old = book(store, id, PLACES.homeLi);
    reagree(store, id, 'p-li-daughter', 'p-chen', { startLocal: '2026-12-22T15:00' });
    reopen();
    const input = { expectedRevision: 2, meetingPlaceId: PLACES.homeLi };
    const rs = await race([
      { op: 'create', actorId: 'p-li-daughter', target: id, input },
      { op: 'create', actorId: 'p-li-daughter', target: id, input },
    ]);
    reopen();
    expect(rs.filter((r) => r.ok)).toHaveLength(1);
    expect(rs.find((r) => !r.ok)).toMatchObject({ error: 'booking_exists' });
    expect(getBooking(store, old.id)).toMatchObject({ status: 'void', end_reason: 'terms_changed' });
    expect(store.auditEvents().filter((e) => e.operation === 'booking_voided' && e.detail.includes(old.id))).toHaveLength(1);
    expect(listBookingsForProposal(store, id).filter((b) => b.status === 'pending')).toHaveLength(1);
  });

  it('create vs counter: never a booking at a non-agreed revision', async () => {
    const id = agreedPathB(store);
    reopen();
    const [create, counter] = await race([
      { op: 'create', actorId: 'p-li-daughter', target: id, input: { expectedRevision: 1, meetingPlaceId: PLACES.homeLi } },
      { op: 'counter', actorId: 'p-chen', target: id, input: { expectedRevision: 1, priceFen: 9500 } },
    ]);
    reopen();
    // A pending booking never blocks a counter, so the counter always lands (serialized by BEGIN IMMEDIATE).
    expect(counter).toMatchObject({ ok: true });
    const p = store.getProposal(id)!;
    expect(p).toMatchObject({ status: 'open', current_revision: 2 });
    const rows = listBookingsForProposal(store, id);
    if (create!.ok) {
      // create ran first, at the agreed revision 1; the counter then made it stale (derived).
      expect(rows).toHaveLength(1);
      expect(rows[0]).toMatchObject({ revision_no: 1, status: 'pending' });
      expect(effectivelyLive(rows[0]!, p, true, NOW)).toBe(false);
    } else {
      // counter ran first: create is refused at the stale revision and writes nothing.
      expect(create).toMatchObject({ ok: false, error: 'stale_revision' });
      expect(rows).toEqual([]);
    }
  });

  it('concurrent second declines through the SAME channel (OPS double submit): one decline, one proposal transition', async () => {
    const id = agreedPathB(store);
    const d1 = book(store, id, PLACES.homeLi);
    acceptVenue(store, d1.id);
    consent(store, d1.id, 'refuse');
    reagree(store, id, 'p-li-daughter', 'p-chen', { startLocal: '2026-12-22T15:00' });
    const d2 = book(store, id, PLACES.homeLi);
    acceptVenue(store, d2.id);
    const v = fresh(store, d2.id).version;
    reopen();
    const rs = await race(
      Array.from({ length: 4 }, () => ({ op: 'opsConsent', actorId: 'operator', target: '', input: { bookingId: d2.id, expectedVersion: v, decision: 'refuse' } })),
    );
    reopen();
    expect(rs.filter((r) => r.ok)).toHaveLength(1);
    expect(rs.filter((r) => !r.ok).every((r) => r.error === 'stale_version')).toBe(true);
    expect(store.getProposal(id)!.status).toBe('withdrawn');
    expect(store.auditEvents().filter((e) => e.operation === 'proposal_withdrawn' && e.detail.includes(id))).toHaveLength(1);
  });
});
