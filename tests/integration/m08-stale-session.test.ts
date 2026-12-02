// M08 Batch 1 AUTH-M08-B1-FIX-1: stale-session interleavings on messaging mutations. Each test parks a real
// mutation request at its asynchronous body read (a controlled request-body stream — no timing sleeps),
// changes the authoritative session or account state through the real routes while it waits, then releases
// the body. A mutation must never be committed under an identity, session, reset epoch or restriction state
// that is no longer current. Scratch databases only.
import { afterEach, describe, expect, it } from 'vitest';
import { type C, json, makeBookingApp, operatorOnly, restrict, type T } from '../support/bookings-http.ts';
import { ORIGIN } from '../support/client.ts';
import { as, countOf, generationOf, HANDLE, key, SEED } from '../support/m08.ts';

const opened: T[] = [];
afterEach(() => {
  for (const x of opened.splice(0)) x.cleanup();
});
function app(): T {
  const t = makeBookingApp();
  opened.push(t);
  return t;
}

/**
 * Starts a POST whose JSON body is held back until `release()`. `reading` resolves once the handler has
 * started reading the body, i.e. it is suspended at its `await` and every earlier step has run.
 */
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

const sendBody = (viewer: string) => ({ body: '交错测试（虚构）', client_msg_id: key(), expected_viewer: viewer });
const conversationMessages = (t: T) => (t.store.db.prepare('SELECT count(*) AS n FROM messages WHERE thread_id = ?').get(SEED.conversation) as { n: number }).n;
const audits = (t: T) => t.store.auditEvents().length;

/** An operator client acting as 小林 (the same session is later switched, logged out or reset). */
async function lin(t: T) {
  return (await as(t, 'p-community')).c;
}

describe('AUTH-M08-B1-FIX-1: no mutation under a stale identity', () => {
  it('A → B: the session switches persona while a send is pending → refused, nothing written', async () => {
    const t = app();
    const c = await lin(t);
    const before = { m: conversationMessages(t), a: audits(t) };
    const p = parked(t, c, `/api/messages/threads/${SEED.conversation}/messages`, sendBody(HANDLE['p-community']!));
    await p.reading;
    expect((await c.post('/api/ops/switch', { personaId: 'p-wang' })).status).toBe(200);
    p.release();
    expect(await p.response()).toEqual({ status: 409, body: { error: 'viewer_changed', viewer: HANDLE['p-wang'] } });
    expect(conversationMessages(t)).toBe(before.m);
    expect(audits(t)).toBe(before.a);
  });

  it('logout deletes the session while a send is pending → refused (401), nothing written', async () => {
    const t = app();
    const c = await lin(t);
    const sid = c.sid;
    const before = conversationMessages(t);
    const p = parked(t, c, `/api/messages/threads/${SEED.conversation}/messages`, sendBody(HANDLE['p-community']!));
    await p.reading;
    expect((await c.post('/api/ops/logout', {})).status).toBe(200);
    expect(c.sid).not.toBe(sid);
    p.release();
    expect(await p.response()).toEqual({ status: 401, body: { error: 'no_persona' } });
    expect(conversationMessages(t)).toBe(before);
  });

  it('a reset while a send is pending → refused (401: no acting persona), nothing written to the reset fixture', async () => {
    const t = app();
    const c = await lin(t);
    const intent = (await (await c.post('/api/ops/reset-intent', {})).json()) as { token: string };
    const p = parked(t, c, `/api/messages/threads/${SEED.conversation}/messages`, sendBody(HANDLE['p-community']!));
    await p.reading;
    expect((await c.post('/api/ops/reset', { token: intent.token, confirmText: '重置' })).status).toBe(200);
    p.release();
    expect(await p.response()).toEqual({ status: 401, body: { error: 'no_persona' } });
    expect(conversationMessages(t)).toBe(2); // exactly the seeds
  });

  it('a reset, then the SAME persona selected again, while a send is pending → refused (epoch changed), nothing written', async () => {
    const t = app();
    const c = await lin(t);
    const intent = (await (await c.post('/api/ops/reset-intent', {})).json()) as { token: string };
    const p = parked(t, c, `/api/messages/threads/${SEED.conversation}/messages`, sendBody(HANDLE['p-community']!));
    await p.reading;
    expect((await c.post('/api/ops/reset', { token: intent.token, confirmText: '重置' })).status).toBe(200);
    expect((await c.post('/api/ops/switch', { personaId: 'p-community' })).status).toBe(200);
    p.release();
    expect(await p.response()).toEqual({ status: 409, body: { error: 'viewer_changed', viewer: HANDLE['p-community'] } });
    expect(conversationMessages(t)).toBe(2);
  });

  it('an account restricted while a request creation is pending → 403 account_restricted, nothing written', async () => {
    const t = app();
    const c = await lin(t);
    const threads = countOf(t, 'threads');
    const p = parked(t, c, '/api/messages/requests', { to: HANDLE['p-zhou'], body: '你好（虚构）', client_msg_id: key(), expected_viewer: HANDLE['p-community'] });
    await p.reading;
    restrict(t, 'p-community');
    p.release();
    expect(await p.response()).toEqual({ status: 403, body: { error: 'account_restricted', viewer: HANDLE['p-community'] } });
    expect(countOf(t, 'threads')).toBe(threads);
  });

  it('every mutation route re-resolves the session: accept, decline, read, block and lift after A → B are refused', async () => {
    const t = app();
    const chen = (await as(t, 'p-chen')).c;
    const routes: [string, Record<string, unknown>][] = [
      [`/api/messages/threads/${SEED.request}/accept`, { expected_version: 1 }],
      [`/api/messages/threads/${SEED.request}/decline`, { expected_version: 1 }],
      [`/api/messages/threads/${SEED.request}/read`, { seq: 1 }],
      ['/api/messages/blocks', { handle: HANDLE['p-community'] }],
      [`/api/messages/blocks/${HANDLE['p-community']}/lift`, {}],
    ];
    for (const [path, b] of routes) {
      expect((await chen.post('/api/ops/switch', { personaId: 'p-chen' })).status).toBe(200);
      const before = { th: JSON.stringify(t.store.dumpM08Tables()), a: audits(t) };
      const p = parked(t, chen, path, { ...b, expected_viewer: HANDLE['p-chen'] });
      await p.reading;
      expect((await chen.post('/api/ops/switch', { personaId: 'p-zhou' })).status).toBe(200);
      p.release();
      expect(await p.response(), path).toEqual({ status: 409, body: { error: 'viewer_changed', viewer: HANDLE['p-zhou'] } });
      expect(JSON.stringify(t.store.dumpM08Tables()), path).toBe(before.th);
      expect(audits(t), path).toBe(before.a);
    }
  });

  it('a refused stale mutation does not consume the rate budget of either account', async () => {
    const t = app();
    const c = await lin(t);
    for (let i = 0; i < 9; i++) expect((await (await as(t, 'p-community')).c.post(`/api/messages/threads/${SEED.conversation}/messages`, sendBody(HANDLE['p-community']!))).status).toBe(201);
    const p = parked(t, c, `/api/messages/threads/${SEED.conversation}/messages`, sendBody(HANDLE['p-community']!));
    await p.reading;
    expect((await c.post('/api/ops/switch', { personaId: 'p-wang' })).status).toBe(200);
    p.release();
    expect((await p.response()).status).toBe(409);
    // 小林 has used 9 of 10: the 10th still succeeds; 王阿姨's budget is untouched.
    expect((await (await as(t, 'p-community')).c.post(`/api/messages/threads/${SEED.conversation}/messages`, sendBody(HANDLE['p-community']!))).status).toBe(201);
    expect((await c.post(`/api/messages/threads/${SEED.conversation}/messages`, sendBody(HANDLE['p-wang']!))).status).toBe(201);
  });

  it('A → B → A within the pending window is refused (session generation; L-M8-15 remediated, AUTH-M08-B3-T0-DECISIONS)', async () => {
    const t = app();
    const c = await lin(t);
    const before = { m: conversationMessages(t), a: audits(t), dump: JSON.stringify(t.store.dumpM08Tables()) };
    const p = parked(t, c, `/api/messages/threads/${SEED.conversation}/messages`, sendBody(HANDLE['p-community']!));
    await p.reading;
    expect((await c.post('/api/ops/switch', { personaId: 'p-wang' })).status).toBe(200);
    expect((await c.post('/api/ops/switch', { personaId: 'p-community' })).status).toBe(200);
    p.release();
    expect(await p.response()).toEqual({ status: 409, body: { error: 'viewer_changed', viewer: HANDLE['p-community'] } });
    expect(conversationMessages(t)).toBe(before.m);
    expect(audits(t)).toBe(before.a);
    expect(JSON.stringify(t.store.dumpM08Tables())).toBe(before.dump);
  });

  it('operator-only sessions remain unauthenticated for messaging (no acting persona)', async () => {
    const t = app();
    const op = await operatorOnly(t);
    expect((await op.post('/api/messages/blocks', { handle: HANDLE['p-wang'], expected_viewer: HANDLE['p-chen'] })).status).toBe(401);
  });
});
