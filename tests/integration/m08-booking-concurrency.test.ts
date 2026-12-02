// M08 Batch 2 (AUTH-M08-B2 §4, §11; M08_PLAN.md §G, N53–N54): concurrency on booking chat.
// (A) Worker-thread races, each worker with its own connection to one scratch database: revocation vs send,
//     block vs send, cancellation vs send, create vs create, and parallel sends. Every outcome is one of the
//     serial outcomes and the database stays coherent.
// (B) FIX-1 interleavings on every NEW mutation route: the request is parked at its own body read (a gated
//     stream with a declared content-length — no sleeps) while the session, account, authority or epoch
//     changes through the real routes; nothing commits under a stale identity or stale authority.
// Scratch databases only.
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Worker } from 'node:worker_threads';
import { afterEach, describe, expect, it } from 'vitest';
import { V8_MEMBER_HANDLES } from '../../src/domain/fixture.ts';
import { openStore } from '../../src/store/db.ts';
import { createBookingThread } from '../../src/store/messaging.ts';
import { coherenceProblems, foreignKeyViolations, m08CoherenceProblems } from '../../src/store/schema.ts';
import { agreedPathB, confirmBooking, KEY2, NOW, PLACES } from '../support/bookings.ts';
import { type C, json, pathA, pathB, restrict, revokeLi, type T } from '../support/bookings-http.ts';
import { ORIGIN } from '../support/client.ts';
import { as, generationOf, HANDLE, key, SEED } from '../support/m08.ts';
import { cleanupApps, m8app, reportMsg, sent, threadFor } from '../support/m08-booking.ts';

const RACE_TIMEOUT = 60_000; // explicit per-test budget for worker races (as in the accepted M07/M08 suites)
const dirs: string[] = [];
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
  cleanupApps();
});

// ---- (A) worker races -------------------------------------------------------------------------------

type R = { ok: boolean; error?: string; created?: boolean; threadId?: string; seq?: number; message?: string };
const WORKER = new URL('../support/m08-booking-race-worker.ts', import.meta.url);

/** A scratch database with a confirmed Path B booking and (optionally) its thread. */
function scratch(withThread = true) {
  const dir = mkdtempSync(join(tmpdir(), 'gx-m08-brace-'));
  dirs.push(dir);
  const s = openStore(dir);
  const b = confirmBooking(s, agreedPathB(s), PLACES.homeLi, KEY2);
  let threadId = '';
  if (withThread) {
    const r = createBookingThread({ store: s, caller: 'p-li-daughter', now: NOW }, b.id, () => ({ ok: true }));
    if (!r.ok) throw new Error(JSON.stringify(r));
    threadId = r.threadId;
  }
  s.close();
  return { dir, bookingId: b.id, threadId };
}
async function race(dir: string, jobs: Record<string, unknown>[]): Promise<R[]> {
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
/** Reopens the database, checks every structural, M07 and M08 coherence rule, and answers `q` before closing. */
type Q = {
  messagesBy: (a: string) => number;
  seqs: (th: string) => number[];
  bookingThreads: () => number;
  audits: (op: string) => number;
  bookingStatus: (id: string) => string;
};
function coherentAfter<X>(dir: string, q: (x: Q) => X): X {
  const s = openStore(dir);
  try {
    expect(foreignKeyViolations(s.db)).toEqual([]);
    expect(coherenceProblems(s.db)).toEqual([]);
    expect(m08CoherenceProblems(s.db)).toEqual([]);
    return q({
      messagesBy: (a) => (s.db.prepare('SELECT count(*) AS n FROM messages WHERE sender_account_id = ?').get(a) as { n: number }).n,
      seqs: (th) => (s.db.prepare('SELECT seq FROM messages WHERE thread_id = ? ORDER BY seq').all(th) as { seq: number }[]).map((r) => r.seq),
      bookingThreads: () => (s.db.prepare("SELECT count(*) AS n FROM threads WHERE kind = 'booking'").get() as { n: number }).n,
      audits: (op) => (s.db.prepare('SELECT count(*) AS n FROM audit_events WHERE operation = ?').get(op) as { n: number }).n,
      bookingStatus: (id) => (s.db.prepare('SELECT status FROM bookings WHERE id = ?').get(id) as { status: string }).status,
    });
  } finally {
    s.close();
  }
}
const diag = (rs: R[]) => `L-M8-16: ${JSON.stringify(rs.map((r, i) => (r.ok ? null : { worker: i, error: r.error, message: r.message })))}`;

describe('(A) N53–N54: worker races on booking chat', () => {
  it('revocation vs the manager’s send: either the send commits first or it is refused 404; never both effects out of order', async () => {
    for (let round = 0; round < 3; round++) {
      const x = scratch();
      const [rev, snd] = await race(x.dir, [
        { op: 'revoke', actorId: 'p-li-daughter', target: 'ma-li-1' },
        { op: 'send', actorId: 'p-li-daughter', target: x.threadId, body: `撤销竞争${round}（虚构）`, key: key() },
      ]);
      expect(rev, diag([rev!])).toEqual({ ok: true });
      expect(snd!.ok || snd!.error === 'not_found', diag([snd!])).toBe(true);
      expect(coherentAfter(x.dir, (q) => q.messagesBy('p-li-daughter'))).toBe(snd!.ok ? 1 : 0);
    }
  }, RACE_TIMEOUT);

  it('block vs send: the send commits before the block or is refused send_not_allowed', async () => {
    for (let round = 0; round < 3; round++) {
      const x = scratch();
      const [blk, snd] = await race(x.dir, [
        { op: 'block', actorId: 'p-chen', target: V8_MEMBER_HANDLES['p-li-daughter'] },
        { op: 'send', actorId: 'p-li-daughter', target: x.threadId, body: `屏蔽竞争${round}（虚构）`, key: key() },
      ]);
      expect(blk, diag([blk!])).toMatchObject({ ok: true, active: true });
      expect(snd!.ok || snd!.error === 'send_not_allowed', diag([snd!])).toBe(true);
      expect(coherentAfter(x.dir, (q) => q.messagesBy('p-li-daughter'))).toBe(snd!.ok ? 1 : 0);
    }
  }, RACE_TIMEOUT);

  it('cancellation vs send: the send commits before the cancellation or is refused thread_read_only', async () => {
    for (let round = 0; round < 3; round++) {
      const x = scratch();
      const [cnl, snd] = await race(x.dir, [
        { op: 'cancel', actorId: 'p-li-daughter', target: x.bookingId },
        { op: 'send', actorId: 'p-chen', target: x.threadId, body: `取消竞争${round}（虚构）`, key: key() },
      ]);
      expect(cnl, diag([cnl!])).toEqual({ ok: true });
      expect(snd!.ok || snd!.error === 'thread_read_only', diag([snd!])).toBe(true);
      expect(coherentAfter(x.dir, (q) => [q.bookingStatus(x.bookingId), q.messagesBy('p-chen')])).toEqual(['cancelled', snd!.ok ? 1 : 0]);
    }
  }, RACE_TIMEOUT);

  it('create vs create: exactly one thread and one audit row; both callers receive the same id', async () => {
    for (let round = 0; round < 3; round++) {
      const x = scratch(false);
      const rs = await race(x.dir, [
        { op: 'create', actorId: 'p-li-daughter', target: x.bookingId },
        { op: 'create', actorId: 'p-chen', target: x.bookingId },
      ]);
      expect(rs.every((r) => r.ok), diag(rs)).toBe(true);
      expect(rs.map((r) => r.created).sort()).toEqual([false, true]);
      expect(rs[0]!.threadId).toBe(rs[1]!.threadId);
      expect(coherentAfter(x.dir, (q) => [q.bookingThreads(), q.audits('booking_thread_created')])).toEqual([1, 1]);
    }
  }, RACE_TIMEOUT);

  it('eight parallel sends by two readers get contiguous, unique sequence numbers', async () => {
    const x = scratch();
    const rs = await race(
      x.dir,
      Array.from({ length: 8 }, (_, i) => ({ op: 'send', actorId: i % 2 ? 'p-chen' : 'p-li-daughter', target: x.threadId, body: `并发${i}（虚构）`, key: key() })),
    );
    expect(rs.every((r) => r.ok), diag(rs)).toBe(true);
    expect(coherentAfter(x.dir, (q) => q.seqs(x.threadId))).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
  }, RACE_TIMEOUT);
});

// ---- (B) FIX-1 interleavings on the new mutation routes -----------------------------------------------

/** Starts a POST whose JSON body is held back until `release()`; `reading` resolves once the handler waits for it. */
function parked(t: T, c: C, path: string, body: Record<string, unknown>) {
  let started!: () => void;
  const reading = new Promise<void>((r) => (started = r));
  let open!: () => void;
  const gate = new Promise<void>((r) => (open = r));
  let sent = false;
  const bytes = new TextEncoder().encode(JSON.stringify(body));
  // Batch 3 (approved header-only update): the generation token of the operation's original identity
  // snapshot is captured first; the gated stream and the request are then created in ONE synchronous
  // block, so `reading` (the stream's first pull) cannot resolve before the request has been dispatched.
  const res = generationOf(c).then((generation) => {
    const stream = new ReadableStream<Uint8Array>({
      async pull(ctrl) {
        if (sent) return;
        started();
        await gate;
        sent = true;
        ctrl.enqueue(bytes);
        ctrl.close();
      },
    });
    return t.app.request(
      new Request(ORIGIN + path, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'content-length': String(bytes.length), origin: ORIGIN, cookie: `gx_sid=${c.sid}`, 'x-expected-generation': generation },
        body: stream,
        duplex: 'half',
      } as RequestInit),
    );
  });
  return { reading, release: () => open(), response: async () => json(await res) };
}
const count = (t: T, table: string) => (t.store.db.prepare(`SELECT count(*) AS n FROM ${table}`).get() as { n: number }).n;
const seqMsg = (t: T, thread: string, seq: number) => (t.store.db.prepare('SELECT id FROM messages WHERE thread_id = ? AND seq = ?').get(thread, seq) as { id: string }).id;

describe('(B) AUTH-M08-B2 §4: FIX-1 protection on every new mutation route', () => {
  it('booking-thread creation: A → B while pending → 409 viewer_changed with B’s own viewer; no thread', async () => {
    const t = m8app();
    const { bookingId } = pathA.pending(t);
    const wang = await as(t, 'p-wang');
    const p = parked(t, wang.c, `/api/messages/bookings/${bookingId}/thread`, { expected_viewer: HANDLE['p-wang'] });
    await p.reading;
    expect((await wang.c.post('/api/ops/switch', { personaId: 'p-chen' })).status).toBe(200);
    p.release();
    expect(await p.response()).toEqual({ status: 409, body: { error: 'viewer_changed', viewer: HANDLE['p-chen'] } });
    expect(count(t, 'threads')).toBe(2);
  });

  it('booking-thread creation: the reader is restricted while pending → 403 account_restricted (re-read in the transaction)', async () => {
    const t = m8app();
    const { bookingId } = pathA.pending(t);
    const wang = await as(t, 'p-wang');
    const p = parked(t, wang.c, `/api/messages/bookings/${bookingId}/thread`, { expected_viewer: HANDLE['p-wang'] });
    await p.reading;
    restrict(t, 'p-wang');
    p.release();
    expect(await p.response()).toEqual({ status: 403, body: { error: 'account_restricted', viewer: HANDLE['p-wang'] } });
    expect(count(t, 'threads')).toBe(2);
  });

  it('booking send: the manager is revoked while pending → 404 (authority re-read in the transaction); social mark-read: logout while pending → 401', async () => {
    const t = m8app();
    const { bookingId } = pathB.confirmed(t);
    const li = await as(t, 'p-li-daughter');
    const id = await threadFor(li, bookingId);
    const before = count(t, 'messages');
    const p1 = parked(t, li.c, `/api/messages/threads/${id}/messages`, { body: '交错（虚构）', client_msg_id: key(), expected_viewer: HANDLE['p-li-daughter'] });
    await p1.reading;
    await revokeLi(t);
    p1.release();
    expect(await p1.response()).toEqual({ status: 404, body: { error: 'not_found', viewer: HANDLE['p-li-daughter'] } });
    const chen = await as(t, 'p-chen');
    const p2 = parked(t, chen.c, `/api/messages/threads/${SEED.request}/read`, { seq: 1, expected_viewer: HANDLE['p-chen'] });
    await p2.reading;
    expect((await chen.c.post('/api/ops/logout', {})).status).toBe(200);
    p2.release();
    expect(await p2.response()).toEqual({ status: 401, body: { error: 'no_persona' } });
    expect(count(t, 'messages')).toBe(before);
    expect(count(t, 'thread_reads')).toBe(0);
  });

  it('booking send: A → B and logout while pending; booking mark-read: A → B while pending — nothing is written (review L5)', async () => {
    const t = m8app();
    const { bookingId } = pathA.confirmed(t);
    const wang = await as(t, 'p-wang');
    const id = await threadFor(wang, bookingId);
    await sent(wang, id);
    const before = { m: count(t, 'messages'), r: count(t, 'thread_reads') };
    const send = (m: { c: C }) => parked(t, m.c, `/api/messages/threads/${id}/messages`, { body: '交错（虚构）', client_msg_id: key(), expected_viewer: HANDLE['p-wang'] });
    const p1 = send(wang);
    await p1.reading;
    expect((await wang.c.post('/api/ops/switch', { personaId: 'p-chen' })).status).toBe(200); // a reader of the same thread
    p1.release();
    expect(await p1.response()).toEqual({ status: 409, body: { error: 'viewer_changed', viewer: HANDLE['p-chen'] } });
    expect((await wang.c.post('/api/ops/switch', { personaId: 'p-wang' })).status).toBe(200);
    const p2 = send(wang);
    await p2.reading;
    expect((await wang.c.post('/api/ops/logout', {})).status).toBe(200);
    p2.release();
    expect(await p2.response()).toEqual({ status: 401, body: { error: 'no_persona' } });
    const chen = await as(t, 'p-chen');
    const p3 = parked(t, chen.c, `/api/messages/threads/${id}/read`, { seq: 1, expected_viewer: HANDLE['p-chen'] });
    await p3.reading;
    expect((await chen.c.post('/api/ops/switch', { personaId: 'p-wang' })).status).toBe(200);
    p3.release();
    expect(await p3.response()).toEqual({ status: 409, body: { error: 'viewer_changed', viewer: HANDLE['p-wang'] } });
    expect({ m: count(t, 'messages'), r: count(t, 'thread_reads') }).toEqual(before);
  });

  it('report: a reset while pending → 401; nothing is filed', async () => {
    const t = m8app();
    const chen = await as(t, 'p-chen');
    const intent = (await (await chen.c.post('/api/ops/reset-intent', {})).json()) as { token: string };
    const p = parked(t, chen.c, `/api/messages/threads/${SEED.request}/messages/${seqMsg(t, SEED.request, 1)}/report`, { category: 'spam', expected_viewer: HANDLE['p-chen'] });
    await p.reading;
    expect((await chen.c.post('/api/ops/reset', { token: intent.token, confirmText: '重置' })).status).toBe(200);
    p.release();
    expect(await p.response()).toEqual({ status: 401, body: { error: 'no_persona' } });
    expect(count(t, 'message_reports')).toBe(0);
  });

  it('moderator close: A → B while pending → 409; the moderator loses authority while pending → 403 not_moderator; the report stays open', async () => {
    const t = m8app();
    const chen = await as(t, 'p-chen');
    const r = await reportMsg(chen, SEED.request, seqMsg(t, SEED.request, 1));
    const reportId = r.body.report_id as string;
    const mod = await as(t, 'p-moderator');
    const p1 = parked(t, mod.c, `/api/mod/message-reports/${reportId}/close`, { outcome: 'reviewed_noted', expected_viewer: HANDLE['p-moderator'] });
    await p1.reading;
    expect((await mod.c.post('/api/ops/switch', { personaId: 'p-zhou' })).status).toBe(200);
    p1.release();
    expect(await p1.response()).toEqual({ status: 409, body: { error: 'viewer_changed', viewer: HANDLE['p-zhou'] } });
    expect((await mod.c.post('/api/ops/switch', { personaId: 'p-moderator' })).status).toBe(200);
    const p2 = parked(t, mod.c, `/api/mod/message-reports/${reportId}/close`, { outcome: 'reviewed_noted', expected_viewer: HANDLE['p-moderator'] });
    await p2.reading;
    restrict(t, 'p-moderator');
    p2.release();
    expect(await p2.response()).toEqual({ status: 403, body: { error: 'not_moderator', viewer: HANDLE['p-moderator'] } });
    expect(t.store.db.prepare('SELECT status FROM message_reports WHERE id = ?').get(reportId)).toEqual({ status: 'open' });
  });

  it('booking send while pending: a block placed by another reader → 403 send_not_allowed (re-read in the transaction)', async () => {
    const t = m8app();
    const { bookingId } = pathA.confirmed(t);
    const wang = await as(t, 'p-wang');
    const chen = await as(t, 'p-chen');
    const id = await threadFor(wang, bookingId);
    await sent(wang, id);
    const p = parked(t, wang.c, `/api/messages/threads/${id}/messages`, { body: '交错（虚构）', client_msg_id: key(), expected_viewer: HANDLE['p-wang'] });
    await p.reading;
    expect((await chen.c.post('/api/messages/blocks', { handle: HANDLE['p-wang'], expected_viewer: HANDLE['p-chen'] })).status).toBe(200);
    p.release();
    expect(await p.response()).toEqual({ status: 403, body: { error: 'send_not_allowed', viewer: HANDLE['p-wang'] } });
    expect(count(t, 'messages')).toBe(4);
  });
});
