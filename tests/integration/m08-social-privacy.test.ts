// M08 Batch 1 T3 (AUTH-M08-B1; M08_PLAN.md §C.1, §C.7, §D.1, §E.4; P-11, P-12; N6–N15, N60 social part, N92–N93):
// direct-object references, impersonation keys, existence oracles, projection allowlists and the
// booking threads reachable only by their current readers (AUTH-M08-B2-ADAPT-1). Scratch databases only.
import { afterEach, describe, expect, it } from 'vitest';
import { json, makeBookingApp, noWrite, pathA, type T } from '../support/bookings-http.ts';
import { act, as, blockP, get, HANDLE, key, type MC, post, request, SEED, send, thread } from '../support/m08.ts';

const opened: T[] = [];
afterEach(() => {
  for (const x of opened.splice(0)) x.cleanup();
});
function app(): T {
  const t = makeBookingApp();
  opened.push(t);
  return t;
}
const notFound = (m: MC) => ({ status: 404, body: { error: 'not_found', viewer: HANDLE[m.persona] } });

/** Every thread-scoped route for one id, as a list of calls. */
const routesFor = (m: MC, id: string) => [
  () => thread(m, id),
  () => thread(m, id, '?limit=5'),
  () => send(m, id),
  () => post(m, `/threads/${id}/read`, { seq: 0 }),
  () => post(m, `/threads/${id}/accept`, { expected_version: 1 }),
  () => post(m, `/threads/${id}/decline`, { expected_version: 1 }),
  () => post(m, `/threads/${id}/reconsider`, { expected_version: 1 }),
];

describe('P-11 / N6–N7: an unrelated member reads or writes nothing by id', () => {
  it('every thread route answers the identical 404 for a foreign, unknown or malformed id, and writes nothing', async () => {
    const t = app();
    for (const persona of ['p-chen', 'p-zhou', 'p-li-daughter', 'p-moderator']) {
      const m = await as(t, persona);
      for (const id of [SEED.conversation, 'th-0000000000000000', 'th-XYZ', 'ms-9d3f6b1e8a2c4057', '..%2Fthreads']) {
        for (const call of routesFor(m, id)) expect(await noWrite(t, call), `${persona} ${id}`).toEqual(notFound(m));
      }
    }
  });
  it('the moderator role grants nothing in social threads (no case-scoped access exists in Batch 1)', async () => {
    const t = app();
    const mod = await as(t, 'p-moderator');
    expect(await thread(mod, SEED.request)).toEqual(notFound(mod));
    expect((await get(mod, '/inbox')).body).toMatchObject({ conversations: [], requests: { incoming: [], outgoing: [] } });
  });
});

describe('Booking threads are reachable only by their current readers (AUTH-M08-B2 supersedes the Batch 1-only expectation)', () => {
  it('a booking thread (inserted directly) is readable and listed for its own parties, and the identical 404 for everyone else', async () => {
    const t = app();
    const { bookingId } = pathA.pending(t);
    const at = new Date(t.clock.ms).toISOString();
    t.store.db
      .prepare("INSERT INTO threads (id, kind, booking_id, version, created_at, updated_at) VALUES ('th-00000000000000b1', 'booking', ?, 1, ?, ?)")
      .run(bookingId, at, at);
    for (const persona of ['p-wang', 'p-chen']) {
      const m = await as(t, persona);
      expect((await noWrite(t, () => thread(m, 'th-00000000000000b1'))).status).toBe(200);
      expect(JSON.stringify((await get(m, '/inbox')).body)).toContain('th-00000000000000b1');
    }
    for (const persona of ['p-zhou', 'p-community', 'p-li-daughter', 'p-moderator']) {
      const m = await as(t, persona);
      for (const call of routesFor(m, 'th-00000000000000b1')) expect(await noWrite(t, call)).toEqual(notFound(m));
      expect(JSON.stringify((await get(m, '/inbox')).body)).not.toContain('th-00000000000000b1');
    }
  });
});

describe('N13–N15: identity comes only from the session', () => {
  it('sender, requester or thread keys in a body are refused as unknown keys (400), never honoured', async () => {
    const t = app();
    const lin = await as(t, 'p-community');
    for (const extra of [{ sender: 'p-wang' }, { sender_account_id: 'p-wang' }, { from: HANDLE['p-wang'] }, { thread_id: SEED.request }]) {
      expect((await post(lin, `/threads/${SEED.conversation}/messages`, { body: 'x', client_msg_id: key(), ...extra })).body).toMatchObject({ error: 'invalid_body', field: 'body' });
      expect((await post(lin, '/requests', { to: HANDLE['p-zhou'], body: 'x', client_msg_id: key(), ...extra })).body).toMatchObject({ error: 'invalid_body' });
    }
  });
  it('a request to a persona id, an accountless persona or an unknown handle never succeeds', async () => {
    const t = app();
    const lin = await as(t, 'p-community');
    expect((await post(lin, '/requests', { to: 'p-zhou', body: 'x', client_msg_id: key() })).body).toMatchObject({ error: 'invalid_body', field: 'to' });
    expect((await post(lin, '/requests', { to: 'mb-00000000000000ff', body: 'x', client_msg_id: key() })).body).toEqual({ error: 'not_found', viewer: HANDLE['p-community'] });
    expect((await post(lin, '/requests', { to: HANDLE['p-community'], body: 'x', client_msg_id: key() })).body).toEqual({ error: 'self_request', viewer: HANDLE['p-community'] });
  });
});

describe('P-12 / N9–N12: blocked or declined requesters cannot bypass, and cannot tell which', () => {
  it('a declined requester and a blocked requester receive the identical 403', async () => {
    const t = app();
    const zhou = await as(t, 'p-zhou');
    const wang = await as(t, 'p-wang');
    const chen = await as(t, 'p-chen');
    const r1 = await request(zhou, 'p-wang');
    await act(wang, r1.body.thread_id as string, 'decline', 1);
    await blockP(chen, 'p-zhou');
    const declined = await request(zhou, 'p-wang');
    const blocked = await request(zhou, 'p-chen');
    expect(declined).toEqual({ status: 403, body: { error: 'request_not_allowed', viewer: HANDLE['p-zhou'] } });
    expect(blocked).toEqual(declined);
  });
});

describe('N92–N93: projection allowlists', () => {
  it('inbox, thread, message and request items expose only the allowlisted keys, with no persona or booking data', async () => {
    const t = app();
    const lin = await as(t, 'p-community');
    const chen = await as(t, 'p-chen');
    const inbox = (await get(lin, '/inbox')).body;
    expect(Object.keys(inbox).sort()).toEqual(['conversations', 'requests', 'viewer']);
    for (const c of inbox.conversations as Record<string, unknown>[]) expect(Object.keys(c).sort()).toEqual(['can_send', 'counterpart_handle', 'kind', 'last_seq', 'read_only_reason', 'thread_id', 'title', 'unread']);
    for (const r of (inbox.requests as { outgoing: Record<string, unknown>[] }).outgoing) expect(Object.keys(r).sort()).toEqual(['status', 'thread_id', 'to_handle', 'to_name']);
    for (const r of ((await get(chen, '/inbox')).body.requests as { incoming: Record<string, unknown>[] }).incoming) expect(Object.keys(r).sort()).toEqual(['at', 'from_handle', 'from_name', 'thread_id']);
    const th = (await thread(lin, SEED.conversation)).body;
    expect(Object.keys(th).sort()).toEqual(['can_send', 'counterpart_read_seq', 'has_more', 'members', 'messages', 'read_only_reason', 'thread', 'viewer']);
    expect(Object.keys(th.thread as object).sort()).toEqual(['counterpart_handle', 'id', 'kind', 'status', 'title', 'version']);
    for (const m of th.members as Record<string, unknown>[]) expect(Object.keys(m)).toEqual(['label']);
    for (const m of th.messages as Record<string, unknown>[]) expect(Object.keys(m).sort()).toEqual(['at', 'body', 'id', 'mine', 'sender_label', 'seq']);
    for (const body of [inbox, th, (await get(chen, '/inbox')).body]) {
      const s = JSON.stringify(body);
      expect(s).not.toMatch(/"p-[a-z]|"bk-|booking|cp-|晨光|星河|client_msg_id|sender_account_id|requester_account_id/);
    }
  });
  it('`viewer` is only ever the caller’s own handle', async () => {
    const t = app();
    for (const persona of ['p-wang', 'p-chen', 'p-community']) {
      const m = await as(t, persona);
      for (const r of [await get(m, '/inbox'), await get(m, '/summary'), await thread(m, SEED.conversation)]) expect(r.body.viewer).toBe(HANDLE[persona]);
    }
  });
  it('the blocks list exposes handles and names of the caller’s own active blocks only', async () => {
    const t = app();
    const wang = await as(t, 'p-wang');
    await blockP(wang, 'p-zhou');
    expect(await json(await wang.c.get('/api/messages/blocks'))).toEqual({ status: 200, body: { viewer: HANDLE['p-wang'], blocked: [{ handle: HANDLE['p-zhou'], display_name: '小周' }] } });
    const zhou = await as(t, 'p-zhou');
    expect((await get(zhou, '/blocks')).body.blocked).toEqual([]); // nobody learns who blocked them
  });
});
