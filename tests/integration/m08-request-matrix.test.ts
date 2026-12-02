// M08 Batch 1 T3 (AUTH-M08-B1; M08_PLAN.md §C.2, §D.3, §K IC-M8-1/2): every cell of the R2-S request matrix over
// HTTP (N61–N72), exact replays after acceptance, decline, block and restriction (N110–N114), and the
// action-specific restriction policy (N107–N109). Fresh pair: 小周 (requester R) → 王阿姨 (other member O).
import { afterEach, describe, expect, it } from 'vitest';
import { makeBookingApp, noWrite, restrict, type T } from '../support/bookings-http.ts';
import { act, as, blockP, countOf, get, HANDLE, key, liftP, markRead, type MC, pairId, request, send, stateOf, thread } from '../support/m08.ts';

const opened: T[] = [];
afterEach(() => {
  for (const x of opened.splice(0)) x.cleanup();
});
async function setup() {
  const t = makeBookingApp();
  opened.push(t);
  return { t, R: await as(t, 'p-zhou'), O: await as(t, 'p-wang') };
}
const V = (m: MC) => HANDLE[m.persona]!;
async function requested(R: MC, k = key()) {
  const r = await request(R, 'p-wang', '王阿姨您好（虚构）', k);
  expect(r.status).toBe(201);
  expect(r.body).toMatchObject({ viewer: V(R), status: 'pending_outgoing' });
  return r.body.thread_id as string;
}

describe('N61: no thread', () => {
  it('a request creates a requested thread with its single message; the other member sees it as incoming', async () => {
    const { t, R, O } = await setup();
    const id = await requested(R);
    expect(stateOf(t, id)).toEqual({ state: 'requested', decided_by: null, version: 1 });
    expect((await get(O, '/inbox')).body.requests).toMatchObject({ incoming: [{ thread_id: id, from_handle: V(R) }] });
  });
});

describe('N62–N66: requested', () => {
  it('requester again (new key) → 409 request_pending with the thread id; same key + body + target → 200 replay; same key otherwise → 409', async () => {
    const { t, R } = await setup();
    const k = key();
    const id = await requested(R, k);
    expect((await request(R, 'p-wang')).body).toEqual({ error: 'request_pending', viewer: V(R), thread_id: id });
    const before = countOf(t, 'messages');
    expect(await noWrite(t, () => request(R, 'p-wang', '王阿姨您好（虚构）', k))).toEqual({ status: 200, body: { viewer: V(R), thread_id: id, status: 'pending_outgoing' } });
    expect(countOf(t, 'messages')).toBe(before);
    expect((await request(R, 'p-wang', '不同的内容', k)).body).toMatchObject({ error: 'idempotency_key_reused' });
    expect((await request(R, 'p-chen', '王阿姨您好（虚构）', k)).body).toMatchObject({ error: 'idempotency_key_reused' });
  });
  it('the other member requesting back → 409 incoming_request_pending (no automatic acceptance)', async () => {
    const { t, R, O } = await setup();
    const id = await requested(R);
    expect((await request(O, 'p-zhou')).body).toEqual({ error: 'incoming_request_pending', viewer: V(O), thread_id: id });
    expect(stateOf(t, id).state).toBe('requested');
  });
  it('sending seq > 1 is refused to both members (409 request_not_accepted); a non-member gets 404', async () => {
    const { t, R, O } = await setup();
    const id = await requested(R);
    expect((await send(R, id)).body.error).toBe('request_not_accepted');
    expect((await send(O, id)).body.error).toBe('request_not_accepted');
    expect((await send(await as(t, 'p-chen'), id)).status).toBe(404);
  });
  it('O accepts → accepted; O declines → declined (only the non-requester decides)', async () => {
    const a = await setup();
    const ida = await requested(a.R);
    expect((await act(a.R, ida, 'accept', 1)).body.error).toBe('invalid_transition');
    expect((await act(a.O, ida, 'accept', 1)).status).toBe(200);
    expect(stateOf(a.t, ida)).toEqual({ state: 'accepted', decided_by: 'p-wang', version: 2 });
    const d = await setup();
    const idd = await requested(d.R);
    expect((await act(d.O, idd, 'decline', 1)).status).toBe(200);
    expect(stateOf(d.t, idd)).toEqual({ state: 'declined', decided_by: 'p-wang', version: 2 });
  });
  it('O blocks R → declined + block; R blocks O → state unchanged, the request disappears for O until lifted', async () => {
    const a = await setup();
    const ida = await requested(a.R);
    expect((await blockP(a.O, 'p-zhou')).body).toEqual({ viewer: V(a.O), active: true });
    expect(stateOf(a.t, ida)).toEqual({ state: 'declined', decided_by: 'p-wang', version: 2 });
    const b = await setup();
    const idb = await requested(b.R);
    await blockP(b.R, 'p-wang');
    expect(stateOf(b.t, idb).state).toBe('requested');
    expect((await get(b.O, '/inbox')).body.requests).toMatchObject({ incoming: [] });
    expect((await thread(b.O, idb)).status).toBe(404);
    await liftP(b.R, 'p-wang');
    expect((await get(b.O, '/inbox')).body.requests).toMatchObject({ incoming: [{ thread_id: idb }] });
  });
  it('a transition repeated exactly replays (200, no write); a stale version is 409', async () => {
    const { t, R, O } = await setup();
    const id = await requested(R);
    await act(O, id, 'accept', 1);
    expect((await noWrite(t, () => act(O, id, 'accept', 1))).status).toBe(200);
    expect((await act(O, id, 'decline', 1)).body.error).toBe('invalid_transition');
    const s = await setup();
    const id2 = await requested(s.R);
    expect((await act(s.O, id2, 'accept', 5)).body.error).toBe('stale_version');
  });
});

describe('N67–N69: accepted', () => {
  it('any request by either member → 409 conversation_exists; no transition applies; both send', async () => {
    const { R, O } = await setup();
    const id = await requested(R);
    await act(O, id, 'accept', 1);
    expect((await request(R, 'p-wang')).body).toEqual({ error: 'conversation_exists', viewer: V(R), thread_id: id });
    expect((await request(O, 'p-zhou')).body).toEqual({ error: 'conversation_exists', viewer: V(O), thread_id: id });
    for (const a of ['accept', 'decline', 'reconsider'] as const) expect((await act(O, id, a, 2)).body.error, a).toBe('invalid_transition');
    expect((await send(R, id)).status).toBe(201);
    expect((await send(O, id)).status).toBe(201);
  });
});

describe('N70–N72: declined (R2-S)', () => {
  it('the declined requester can never re-request (P-12); the decliner is pointed to reconsider and can accept later', async () => {
    const { t, R, O } = await setup();
    const id = await requested(R);
    await act(O, id, 'decline', 1);
    expect((await request(R, 'p-wang')).body).toEqual({ error: 'request_not_allowed', viewer: V(R) });
    expect((await request(O, 'p-zhou')).body).toEqual({ error: 'incoming_request_declined_by_you', viewer: V(O), thread_id: id });
    expect((await get(R, '/inbox')).body.requests).toMatchObject({ outgoing: [{ thread_id: id, status: 'not_accepted' }] }); // never told "declined"
    expect((await get(O, '/requests?status=declined')).body.declined).toEqual([{ thread_id: id, from_handle: V(R), from_name: '小周', version: 2 }]);
    expect((await thread(O, id)).body.thread).toMatchObject({ status: 'declined_by_me' });
    expect((await send(O, id)).body.error).toBe('request_not_accepted');
    expect((await act(R, id, 'reconsider', 2)).body.error).toBe('invalid_transition');
    expect((await act(O, id, 'decline', 2)).body.error).toBe('invalid_transition');
    expect((await act(O, id, 'reconsider', 2)).status).toBe(200);
    expect(stateOf(t, id)).toEqual({ state: 'accepted', decided_by: 'p-wang', version: 3 });
    expect((await send(R, id)).status).toBe(201);
  });
});

describe('N110–N114: exact replays never reopen, unblock or create anything (IC-M8-2)', () => {
  it('request replay after acceptance → 200 accepted; after decline → 200 not_accepted; nothing written', async () => {
    const a = await setup();
    const ka = key();
    const ida = await requested(a.R, ka);
    await act(a.O, ida, 'accept', 1);
    expect((await noWrite(a.t, () => request(a.R, 'p-wang', '王阿姨您好（虚构）', ka))).body).toEqual({ viewer: V(a.R), thread_id: ida, status: 'accepted' });
    const d = await setup();
    const kd = key();
    const idd = await requested(d.R, kd);
    await act(d.O, idd, 'decline', 1);
    expect((await noWrite(d.t, () => request(d.R, 'p-wang', '王阿姨您好（虚构）', kd))).body).toEqual({ viewer: V(d.R), thread_id: idd, status: 'not_accepted' });
    expect(stateOf(d.t, idd).state).toBe('declined');
  });
  it('request replay after the target blocked the requester → the uniform refusal, no content, no write', async () => {
    const { t, R, O } = await setup();
    const k = key();
    await requested(R, k);
    await blockP(O, 'p-zhou');
    expect(await noWrite(t, () => request(R, 'p-wang', '王阿姨您好（虚构）', k))).toEqual({ status: 403, body: { error: 'request_not_allowed', viewer: V(R) } });
  });
  it('message replay after being blocked out → 404 (access is never restored); after restriction → 200 (no write)', async () => {
    const { t, R, O } = await setup();
    const id = await requested(R);
    await act(O, id, 'accept', 1);
    const k = key();
    const sent = await send(R, id, '记得带棋牌（虚构）', k);
    expect(sent.status).toBe(201);
    restrict(t, 'p-zhou');
    expect((await noWrite(t, () => send(R, id, '记得带棋牌（虚构）', k))).body).toEqual(sent.body);
    await blockP(O, 'p-zhou');
    expect(await noWrite(t, () => send(R, id, '记得带棋牌（虚构）', k))).toEqual({ status: 404, body: { error: 'not_found', viewer: V(R) } });
  });
  it('request replay is not affected by a later restriction (200, no write)', async () => {
    const { t, R } = await setup();
    const k = key();
    const id = await requested(R, k);
    restrict(t, 'p-zhou');
    expect((await noWrite(t, () => request(R, 'p-wang', '王阿姨您好（虚构）', k))).body).toEqual({ viewer: V(R), thread_id: id, status: 'pending_outgoing' });
  });
});

describe('N107–N109: restriction is action-specific (IC-M8-1)', () => {
  it('a restricted account cannot create a request …', async () => {
    const { t, R } = await setup();
    restrict(t, 'p-zhou');
    expect(await noWrite(t, () => request(R, 'p-wang'))).toEqual({ status: 403, body: { error: 'account_restricted', viewer: V(R) } });
  });
  it('… but reads, sends in accepted threads, accepts, declines, reconsiders, marks read, blocks and lifts', async () => {
    const { t, R, O } = await setup();
    const id = await requested(R);
    restrict(t, 'p-wang'); // the RECIPIENT is restricted
    expect((await thread(O, id)).status).toBe(200);
    expect((await act(O, id, 'decline', 1)).status).toBe(200);
    expect((await act(O, id, 'reconsider', 2)).status).toBe(200);
    expect((await send(O, id)).status).toBe(201);
    expect((await markRead(O, id, 2)).status).toBe(200);
    expect((await blockP(O, 'p-zhou')).status).toBe(200);
    expect((await liftP(O, 'p-zhou')).status).toBe(200);
    // The seeded accepted conversation stays usable for a restricted 小林 too.
    restrict(t, 'p-community');
    const lin = await as(t, 'p-community');
    expect((await send(lin, pairId(t, 'p-community', 'p-wang')!)).status).toBe(201);
  });
});
