// M08 Batch 1 T3 (AUTH-M08-B1; M08_PLAN.md §K IC-M8-7; N16–N18, N91): the three account-keyed counters —
// committed messages, committed request creations and counted refusals — with replays exempt, persona
// switches unable to reset an account's budget, and a reset epoch clearing everything. The limiter runs on
// the app's real clock, which these tests move deterministically. Scratch databases only.
import { afterEach, describe, expect, it } from 'vitest';
import { makeBookingApp, noWrite, operatorOnly, type T } from '../support/bookings-http.ts';
import { accepted, as, HANDLE, key, post, request, send } from '../support/m08.ts';

const opened: T[] = [];
afterEach(() => {
  for (const x of opened.splice(0)) x.cleanup();
});
function app(): T {
  const t = makeBookingApp();
  opened.push(t);
  return t;
}
const tick = (t: T, ms: number) => t.set(new Date(t.clock.ms + ms));

describe('messages: 10 per 10 s and 60 per minute, committed sends only', () => {
  it('the 11th send within 10 s is 429 with nothing written; replays stay exempt; the window slides', async () => {
    const t = app();
    const { id, a } = await accepted(t, 'p-zhou', 'p-wang');
    const k1 = key();
    expect((await send(a, id, '第一条（虚构）', k1)).status).toBe(201);
    for (let i = 0; i < 9; i++) expect((await send(a, id)).status).toBe(201);
    expect(await noWrite(t, () => send(a, id))).toEqual({ status: 429, body: { error: 'rate_limited', viewer: HANDLE['p-zhou'] } });
    expect((await send(a, id, '第一条（虚构）', k1)).status).toBe(200); // an exact replay is answered, not limited
    tick(t, 10_001);
    expect((await send(a, id)).status).toBe(201);
  });

  it('refused sends (not accepted, blocked) do not consume the message budget', async () => {
    const t = app();
    const zhou = await as(t, 'p-zhou');
    const r = await request(zhou, 'p-wang');
    const pending = r.body.thread_id as string;
    for (let i = 0; i < 15; i++) expect((await send(zhou, pending)).status).toBe(409);
    const { id, a } = await accepted(t, 'p-zhou', 'p-chen');
    expect((await send(a, id)).status).toBe(201);
  });
});

describe('request creations: 3 per 10 minutes and 10 per hour', () => {
  it('the 4th committed creation within 10 minutes is 429; a replay is still answered', async () => {
    const t = app();
    const wang = await as(t, 'p-wang');
    const k = key();
    expect((await request(wang, 'p-zhou', '你好（虚构）', k)).status).toBe(201);
    expect((await request(wang, 'p-chen')).status).toBe(201);
    expect((await request(wang, 'p-li-daughter')).status).toBe(201);
    expect(await noWrite(t, () => request(wang, 'p-moderator'))).toEqual({ status: 429, body: { error: 'rate_limited', viewer: HANDLE['p-wang'] } });
    expect((await request(wang, 'p-zhou', '你好（虚构）', k)).status).toBe(200);
    tick(t, 10 * 60_000 + 1);
    expect((await request(wang, 'p-moderator')).status).toBe(201);
  });
});

describe('refused request attempts: 10 within 10 minutes lock the account for 10 minutes', () => {
  it('counted refusals lock; the lock is account-keyed and survives a persona switch; viewer and body errors are not counted', async () => {
    const t = app();
    const lin = await as(t, 'p-community');
    // 15 malformed bodies and viewer mismatches are not counted.
    for (let i = 0; i < 15; i++) {
      expect((await post(lin, '/requests', { to: 'nope', body: 'x', client_msg_id: key() })).status).toBe(400);
      expect((await post(lin, '/requests', { to: HANDLE['p-zhou'], body: 'x', client_msg_id: key() }, HANDLE['p-wang'])).status).toBe(409);
    }
    // 10 counted refusals (conversation_exists with 王阿姨) …
    for (let i = 0; i < 10; i++) expect((await request(lin, 'p-wang')).body.error).toBe('conversation_exists');
    // … lock new attempts, even an otherwise valid one.
    expect((await request(lin, 'p-zhou')).body).toEqual({ error: 'rate_limited', viewer: HANDLE['p-community'] });
    // Switching persona and back in a NEW session does not reset the account's lock.
    const again = await as(t, 'p-community');
    expect((await request(again, 'p-zhou')).body.error).toBe('rate_limited');
    // Another account is unaffected.
    expect((await request(await as(t, 'p-zhou'), 'p-chen')).status).toBe(201);
    tick(t, 10 * 60_000 + 1);
    expect((await request(lin, 'p-zhou')).status).toBe(201);
  });

  it('a demo reset clears every counter', async () => {
    const t = app();
    const lin = await as(t, 'p-community');
    for (let i = 0; i < 10; i++) await request(lin, 'p-wang');
    expect((await request(lin, 'p-zhou')).body.error).toBe('rate_limited');
    const op = await operatorOnly(t);
    const intent = (await (await op.post('/api/ops/reset-intent', {})).json()) as { token: string };
    expect((await op.post('/api/ops/reset', { token: intent.token, confirmText: '重置' })).status).toBe(200);
    const fresh = await as(t, 'p-community');
    expect((await request(fresh, 'p-zhou')).status).toBe(201);
  });
});
