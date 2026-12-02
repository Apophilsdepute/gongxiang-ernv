// M08 Batch 1 T3 (AUTH-M08-B1; M08_PLAN.md §C.6; OD-M8-13/15; N8–N12, N102 social part): directional
// blocks with preserved history, mutual blocks, pending requests in either direction, lifting, and the
// effect on reading, sending, the inbox and the summary. Scratch databases only.
import { afterEach, describe, expect, it } from 'vitest';
import { makeBookingApp, type T } from '../support/bookings-http.ts';
import { accepted, as, blockP, get, HANDLE, liftP, post, SEED, send, thread } from '../support/m08.ts';

const opened: T[] = [];
afterEach(() => {
  for (const x of opened.splice(0)) x.cleanup();
});
function app(): T {
  const t = makeBookingApp();
  opened.push(t);
  return t;
}
const blocksRows = (t: T) => t.store.db.prepare('SELECT blocker_account_id AS a, blocked_account_id AS b, lifted_at IS NOT NULL AS lifted FROM blocks ORDER BY created_at, id').all();

describe('directional blocks on an accepted conversation', () => {
  it('the blocked member loses read (404) and the thread leaves its inbox; the blocker keeps read; nobody sends', async () => {
    const t = app();
    const wang = await as(t, 'p-wang');
    const lin = await as(t, 'p-community');
    expect((await blockP(wang, 'p-community')).body).toEqual({ viewer: HANDLE['p-wang'], active: true });
    expect((await thread(lin, SEED.conversation)).status).toBe(404);
    expect((await get(lin, '/inbox')).body.conversations).toEqual([]);
    expect((await get(lin, '/summary')).body.unread_total).toBe(0);
    const w = await thread(wang, SEED.conversation);
    expect(w.status).toBe(200);
    expect(w.body.thread).toMatchObject({ can_send: false, read_only_reason: 'send_not_allowed' });
    expect((await send(wang, SEED.conversation)).body).toEqual({ error: 'send_not_allowed', viewer: HANDLE['p-wang'] });
    expect((await send(lin, SEED.conversation)).status).toBe(404);
    // Blocking again is idempotent; lifting restores everything, and history is kept.
    expect((await blockP(wang, 'p-community')).body).toEqual({ viewer: HANDLE['p-wang'], active: true });
    expect((await liftP(wang, 'p-community')).body).toEqual({ viewer: HANDLE['p-wang'], active: false });
    expect((await liftP(wang, 'p-community')).body).toEqual({ viewer: HANDLE['p-wang'], active: false });
    expect((await send(lin, SEED.conversation)).status).toBe(201);
    expect(blocksRows(t)).toEqual([{ a: 'p-wang', b: 'p-community', lifted: 1 }]);
  });

  it('a mutual block hides the thread from both; each lifts independently', async () => {
    const t = app();
    const wang = await as(t, 'p-wang');
    const lin = await as(t, 'p-community');
    await blockP(wang, 'p-community');
    await blockP(lin, 'p-wang');
    expect((await thread(wang, SEED.conversation)).status).toBe(404);
    expect((await thread(lin, SEED.conversation)).status).toBe(404);
    await liftP(lin, 'p-wang');
    expect((await thread(lin, SEED.conversation)).status).toBe(404); // 王阿姨's block still stands
    expect((await thread(wang, SEED.conversation)).status).toBe(200);
    await liftP(wang, 'p-community');
    expect((await thread(lin, SEED.conversation)).status).toBe(200);
    expect(blocksRows(t)).toHaveLength(2);
  });
});

describe('blocks and pending requests', () => {
  it('blocking the sender of a pending incoming request declines it; lifting keeps it declined (the decliner may reconsider)', async () => {
    const t = app();
    const chen = await as(t, 'p-chen');
    await blockP(chen, 'p-community');
    expect(t.store.db.prepare('SELECT state, decided_by FROM threads WHERE id = ?').get(SEED.request)).toEqual({ state: 'declined', decided_by: 'p-chen' });
    expect((await get(chen, '/summary')).body.requests_incoming).toBe(0);
    await liftP(chen, 'p-community');
    expect((await get(chen, '/requests?status=declined')).body.declined).toMatchObject([{ thread_id: SEED.request }]);
    expect((await post(chen, `/threads/${SEED.request}/reconsider`, { expected_version: 2 })).status).toBe(200);
  });

  it('blocking someone one has requested leaves the request pending but hidden from them', async () => {
    const t = app();
    const lin = await as(t, 'p-community');
    const chen = await as(t, 'p-chen');
    await blockP(lin, 'p-chen');
    expect(t.store.db.prepare('SELECT state FROM threads WHERE id = ?').get(SEED.request)).toEqual({ state: 'requested' });
    expect((await get(chen, '/summary')).body.requests_incoming).toBe(0);
    expect((await thread(chen, SEED.request)).status).toBe(404);
    await liftP(lin, 'p-chen');
    expect((await get(chen, '/summary')).body.requests_incoming).toBe(1);
  });

  it("the caller's own block makes a new request answer blocked_by_you; self-blocks and unknown handles are refused", async () => {
    const t = app();
    const zhou = await as(t, 'p-zhou');
    await blockP(zhou, 'p-wang');
    expect((await post(zhou, '/requests', { to: HANDLE['p-wang'], body: 'x', client_msg_id: '00000000-0000-4000-8000-000000009001' })).body).toEqual({ error: 'blocked_by_you', viewer: HANDLE['p-zhou'] });
    expect((await blockP(zhou, 'p-zhou')).body).toEqual({ error: 'self_block', viewer: HANDLE['p-zhou'] });
    expect((await post(zhou, '/blocks', { handle: 'mb-00000000000000ff' })).body).toEqual({ error: 'not_found', viewer: HANDLE['p-zhou'] });
    expect((await post(zhou, '/blocks/mb-00000000000000ff/lift')).body).toEqual({ error: 'not_found', viewer: HANDLE['p-zhou'] });
  });

  it('a block never changes anything outside the messaging tables', async () => {
    const t = app();
    const { id, a } = await accepted(t, 'p-zhou', 'p-chen');
    const before = JSON.stringify({ f: t.store.dumpFixtureTables(), m7: t.store.dumpM07Tables() });
    await blockP(a, 'p-chen');
    await liftP(a, 'p-chen');
    expect(JSON.stringify({ f: t.store.dumpFixtureTables(), m7: t.store.dumpM07Tables() })).toBe(before);
    expect(id).toMatch(/^th-/);
  });
});
