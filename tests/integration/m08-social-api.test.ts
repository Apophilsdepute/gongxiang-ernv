// M08 Batch 1 T3 (AUTH-M08-B1; M08_PLAN.md §C.2, §C.4, §E.4, §K IC-M8-2/3): the social messaging API —
// seeded state, request quarantine (AT-09), the accepted conversation, unread counts and read receipts,
// pagination, the caller-only `viewer` contract, `expected_viewer` and GETs that never write.
// N1–N5, N13–N15, N22–N26, N89. Scratch databases only.
import { randomUUID } from 'node:crypto';
import { afterEach, describe, expect, it } from 'vitest';
import { json, makeBookingApp, noWrite, operatorOnly, type T } from '../support/bookings-http.ts';
import { client } from '../support/client.ts';
import { accepted, act, as, get, HANDLE, key, markRead, post, request, SEED, send, thread } from '../support/m08.ts';

const opened: T[] = [];
afterEach(() => {
  for (const x of opened.splice(0)) x.cleanup();
});
function app(): T {
  const t = makeBookingApp();
  opened.push(t);
  return t;
}

describe('seeded state (fixture-v8)', () => {
  it('小陈 sees one incoming request from 小林; 小林 sees it as pending; 王阿姨 and 小林 share an accepted conversation', async () => {
    const t = app();
    const chen = await as(t, 'p-chen');
    const lin = await as(t, 'p-community');
    const wang = await as(t, 'p-wang');
    const ci = await get(chen, '/inbox');
    expect(ci.status).toBe(200);
    expect(ci.body).toMatchObject({ viewer: HANDLE['p-chen'], conversations: [], requests: { incoming: [{ thread_id: SEED.request, from_handle: HANDLE['p-community'], from_name: '小林' }], outgoing: [] } });
    expect((await get(chen, '/summary')).body).toEqual({ viewer: HANDLE['p-chen'], unread_total: 0, requests_incoming: 1 });
    const li = await get(lin, '/inbox');
    expect(li.body.requests).toEqual({ incoming: [], outgoing: [{ thread_id: SEED.request, to_handle: HANDLE['p-chen'], to_name: '小陈', status: 'pending' }] });
    expect(li.body.conversations).toEqual([
      { thread_id: SEED.conversation, kind: 'social', title: '王阿姨', counterpart_handle: HANDLE['p-wang'], unread: 1, last_seq: 2, can_send: true, read_only_reason: null },
    ]);
    expect((await get(wang, '/summary')).body).toEqual({ viewer: HANDLE['p-wang'], unread_total: 1, requests_incoming: 0 });
  });
});

describe('N1–N5 / AT-09: a stranger request is quarantined until acceptance', () => {
  it('the recipient reads the single request message but cannot reply; the requester cannot add a second message', async () => {
    const t = app();
    const chen = await as(t, 'p-chen');
    const lin = await as(t, 'p-community');
    const r = await thread(chen, SEED.request);
    expect(r.status).toBe(200);
    expect(r.body.thread).toMatchObject({ status: 'pending_incoming' });
    expect(r.body).toMatchObject({ can_send: false, read_only_reason: 'request_not_accepted', counterpart_read_seq: null, members: [{ label: '小陈' }, { label: '小林' }] });
    expect((r.body.messages as unknown[]).length).toBe(1);
    expect((await send(chen, SEED.request)).body).toEqual({ error: 'request_not_accepted', viewer: HANDLE['p-chen'] });
    expect((await send(lin, SEED.request)).status).toBe(409);
    const own = (await thread(lin, SEED.request)).body;
    expect(own.thread).toMatchObject({ status: 'pending_outgoing' });
    expect(own.can_send).toBe(false);
  });

  it('after acceptance both send; messages persist across reloads; unread and receipts follow the read markers', async () => {
    const t = app();
    const chen = await as(t, 'p-chen');
    const lin = await as(t, 'p-community');
    const a = await act(chen, SEED.request, 'accept', 1);
    expect(a.status).toBe(200);
    expect(a.body.thread).toMatchObject({ status: 'accepted', version: 2 });
    expect(a.body).toMatchObject({ can_send: true, counterpart_read_seq: 0 });
    const s1 = await send(chen, SEED.request, '可以，周三下午有空。（虚构）');
    expect(s1.status).toBe(201);
    expect(s1.body).toMatchObject({ viewer: HANDLE['p-chen'], message: { seq: 2, mine: true, sender_label: '小陈', body: '可以，周三下午有空。（虚构）' } });
    expect((await send(lin, SEED.request)).status).toBe(201);
    // A brand-new session (reload) sees the same persisted history.
    const fresh = await as(t, 'p-community');
    const h = await thread(fresh, SEED.request);
    expect((h.body.messages as { seq: number; mine: boolean }[]).map((m) => [m.seq, m.mine])).toEqual([
      [1, true],
      [2, false],
      [3, true],
    ]);
    expect((await get(chen, '/summary')).body.unread_total).toBe(2); // seq 1 and 3 from 小林
    expect((await markRead(chen, SEED.request, 3)).body).toEqual({ viewer: HANDLE['p-chen'], last_read_seq: 3 });
    expect((await get(chen, '/summary')).body.unread_total).toBe(0);
    expect((await thread(lin, SEED.request)).body).toMatchObject({ counterpart_read_seq: 3 }); // social read receipt
    // Monotonic: a lower value keeps the marker; beyond the last message is refused.
    expect((await markRead(chen, SEED.request, 1)).body.last_read_seq).toBe(3);
    expect((await markRead(chen, SEED.request, 4)).body).toEqual({ error: 'invalid_body', viewer: HANDLE['p-chen'], field: 'seq' });
  });

  it('an exact replay of a send answers 200 with the stored message and writes nothing', async () => {
    const t = app();
    const { id, a } = await accepted(t, 'p-zhou', 'p-wang');
    const k = key();
    const first = await send(a, id, '同一条（虚构）', k);
    expect(first.status).toBe(201);
    const again = await noWrite(t, () => send(a, id, '同一条（虚构）', k));
    expect(again).toEqual({ status: 200, body: first.body });
    expect((await send(a, id, '另一条（虚构）', k)).body).toMatchObject({ error: 'idempotency_key_reused' });
  });
});

describe('N22–N26: pagination and ordering', () => {
  it('latest page by default; before_seq pages back; after_seq polls; strict query validation after the read check', async () => {
    const t = app();
    const { id, a, b } = await accepted(t, 'p-zhou', 'p-wang');
    const ins = t.store.db.prepare('INSERT INTO messages (id, thread_id, seq, sender_account_id, body, client_msg_id, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)');
    const at = new Date(t.clock.ms).toISOString();
    for (let s = 2; s <= 45; s++) ins.run(`ms-${String(s).padStart(16, '0')}`, id, s, s % 2 ? 'p-zhou' : 'p-wang', `第${s}条（虚构）`, randomUUID(), at);
    const seqs = (r: { body: Record<string, unknown> }) => (r.body.messages as { seq: number }[]).map((m) => m.seq);
    const latest = await thread(a, id);
    expect(seqs(latest)).toEqual(Array.from({ length: 30 }, (_, i) => 16 + i));
    expect(latest.body.has_more).toBe(true);
    const back = await thread(a, id, '?before_seq=16&limit=20');
    expect(seqs(back)).toEqual(Array.from({ length: 15 }, (_, i) => 1 + i));
    expect(back.body.has_more).toBe(false);
    const poll = await thread(b, id, '?after_seq=40');
    expect(seqs(poll)).toEqual([41, 42, 43, 44, 45]);
    expect((await thread(b, id, '?after_seq=45')).body.messages).toEqual([]);
    for (const q of ['?after_seq=1&before_seq=2', '?limit=0', '?limit=51', '?after_seq=-1', '?after_seq=01', '?cursor=1', '?after_seq=1&after_seq=2']) {
      expect((await thread(a, id, q)).body, q).toEqual({ error: 'invalid_query', viewer: HANDLE['p-zhou'] });
    }
    // An unreadable thread is 404 whatever the query (read check first).
    const chen = await as(t, 'p-chen');
    expect((await thread(chen, id, '?limit=0')).body).toEqual({ error: 'not_found', viewer: HANDLE['p-chen'] });
  });
});

describe('IC-M8-3: response contract and expected_viewer (N89)', () => {
  it('every success and error carries the caller’s own handle; 401 carries none; no 204 anywhere', async () => {
    const t = app();
    const lin = await as(t, 'p-community');
    for (const r of [await get(lin, '/inbox'), await get(lin, '/summary'), await get(lin, '/members'), await get(lin, '/blocks'), await thread(lin, SEED.conversation), await markRead(lin, SEED.conversation, 1)]) {
      expect(r.status).toBe(200);
      expect(r.body.viewer).toBe(HANDLE['p-community']);
    }
    expect((await thread(lin, 'th-0000000000000000')).body).toEqual({ error: 'not_found', viewer: HANDLE['p-community'] });
    const anon = client(t.app);
    expect(await json(await anon.get('/api/messages/inbox'))).toEqual({ status: 401, body: { error: 'no_persona' } });
    const op = await operatorOnly(t); // an operator without an acting persona has no messaging identity
    expect(await json(await op.get('/api/messages/summary'))).toEqual({ status: 401, body: { error: 'no_persona' } });
    expect((await json(await op.post('/api/messages/requests', { to: HANDLE['p-chen'], body: 'x', client_msg_id: key(), expected_viewer: HANDLE['p-wang'] }))).status).toBe(401);
  });

  it('a write naming another viewer is refused (409) before any lookup and writes nothing; a malformed one is 400', async () => {
    const t = app();
    const lin = await as(t, 'p-community');
    const r = await noWrite(t, () => post(lin, `/threads/${SEED.conversation}/messages`, { body: 'x', client_msg_id: key() }, HANDLE['p-wang']));
    expect(r).toEqual({ status: 409, body: { error: 'viewer_changed', viewer: HANDLE['p-community'] } });
    // Before any lookup: even an unknown thread answers viewer_changed, not 404.
    expect((await post(lin, '/threads/th-0000000000000000/accept', { expected_version: 1 }, HANDLE['p-wang'])).body.error).toBe('viewer_changed');
    expect((await post(lin, '/requests', { to: HANDLE['p-chen'], body: 'x', client_msg_id: key() }, 'p-community')).body).toEqual({ error: 'invalid_body', viewer: HANDLE['p-community'], field: 'expected_viewer' });
    expect((await json(await lin.c.post('/api/messages/blocks', [1, 2]))).body).toMatchObject({ error: 'invalid_body', field: 'body' });
  });

  it('GET routes write nothing (including the demo clock)', async () => {
    const t = app();
    const lin = await as(t, 'p-community');
    await noWrite(t, async () => {
      for (const p of ['/inbox', '/summary', '/members', '/blocks', '/requests?status=declined', `/threads/${SEED.conversation}`]) expect((await get(lin, p)).status, p).toBe(200);
    });
  });

  it('the member directory is opaque handles and display names only (D1), excluding the caller', async () => {
    const t = app();
    const lin = await as(t, 'p-community');
    const r = await get(lin, '/members');
    const list = r.body.members as Record<string, unknown>[];
    expect(list).toHaveLength(6);
    for (const m of list) expect(Object.keys(m).sort()).toEqual(['blocked_by_me', 'display_name', 'handle']);
    expect(list.map((m) => m.handle)).not.toContain(HANDLE['p-community']);
    expect(JSON.stringify(r.body)).not.toMatch(/"p-[a-z]|cp-|晨光|星河/); // no persona ids, profile ids or companion aliases
  });
});
