// M04 B3-O1 (owner-approved OD-M4-15 correction): the requester's `discoverable` indicator on
// GET /api/orders and GET /api/orders/:id. It must equal the accepted isListable() rule and
// match exactly what verified companions can currently see — nothing more.
// Scratch databases only (makeTestApp).
import { afterEach, describe, expect, it } from 'vitest';
import { DISCOVERY_CARD_KEYS } from '../../src/domain/discovery.ts';
import { FIXTURE_ORDER_REFS } from '../../src/domain/fixture.ts';
import { discoverableNow } from '../../src/server/routes/orders.ts';
import { makeTestApp, TEST_PASSCODE } from '../support/app.ts';
import { client } from '../support/client.ts';

const NOW = Date.parse('2026-12-01T02:00:00Z');
let t: ReturnType<typeof makeTestApp>;
afterEach(() => t?.cleanup());
const app = (now = NOW) => (t = makeTestApp({}, { now: () => now }));
const beijing = (local: string) => Date.parse(`${local}:00Z`) - 8 * 3_600_000;
const LATER = '2026-11-18T09:00:00.000Z';
type C = ReturnType<typeof client>;
async function actingAs(personaId: string): Promise<C> {
  const c = client(t.app);
  expect((await c.post('/api/ops/login', { passcode: TEST_PASSCODE })).status).toBe(200);
  expect((await c.post('/api/ops/switch', { personaId })).status).toBe(200);
  return c;
}
const json = async (res: Response) => ({ status: res.status, body: await res.json() });
const flags = async (c: C) =>
  Object.fromEntries(((await json(await c.get('/api/orders'))).body as { id: string; discoverable: boolean }[]).map((o) => [o.id, o.discoverable]));

describe('discoverable on the requester projection (OD-M4-15)', () => {
  it('true only for published, open orders of an authorized requester; draft and held are false', async () => {
    app();
    expect(await flags(await actingAs('p-wang'))).toEqual({ 'o-wang-1': true, 'o-wang-2': false, 'o-wang-3': false, 'o-wang-4': true, 'o-wang-5': true });
    expect(await flags(await actingAs('p-li-daughter'))).toEqual({ 'o-li-1': true, 'o-li-2': false, 'o-li-3': true });
  });

  it('list and detail agree, and the value is a plain boolean', async () => {
    app();
    const wang = await actingAs('p-wang');
    for (const [id, v] of Object.entries(await flags(wang))) {
      const d = await json(await wang.get(`/api/orders/${id}`));
      expect(d.body.discoverable, id).toBe(v);
      expect(typeof d.body.discoverable).toBe('boolean');
    }
  });

  it('matches exactly what a verified companion sees (same rule, no extra information)', async () => {
    app();
    const chen = await actingAs('p-chen');
    const seen = new Set(((await json(await chen.get('/api/discover/orders'))).body.items as { ref: string }[]).map((i) => i.ref));
    const all = { ...(await flags(await actingAs('p-wang'))), ...(await flags(await actingAs('p-li-daughter'))) };
    for (const [id, v] of Object.entries(all)) expect(seen.has(FIXTURE_ORDER_REFS[id]!), id).toBe(v);
  });

  it('rejected and closed orders become false; an edit into review becomes false; approval makes it true', async () => {
    app();
    const zhao = await actingAs('p-moderator');
    expect((await zhao.post('/api/mod/cases/mc-li-2/decision', { decision: 'reject', reasonCode: 'out_of_scope_medical', orderRevision: 1 })).status).toBe(200);
    expect((await zhao.post('/api/mod/cases/mc-wang-3/decision', { decision: 'approve', reasonCode: 'within_scope', orderRevision: 1 })).status).toBe(200);
    const wang = await actingAs('p-wang');
    const closed = await json(await wang.post('/api/orders/o-wang-4/close', { expectedRevision: 1 }));
    expect(closed.body).toMatchObject({ status: 'closed', discoverable: false }); // write responses carry it too
    const held = await json(await wang.req('PATCH', '/api/orders/o-wang-5', { body: { expectedRevision: 1, description: '希望帮忙喂药，并搀扶上下床。' } }));
    expect(held.body).toMatchObject({ status: 'held', discoverable: false });
    expect(await flags(wang)).toMatchObject({ 'o-wang-3': true, 'o-wang-4': false, 'o-wang-5': false });
    expect((await flags(await actingAs('p-li-daughter')))['o-li-2']).toBe(false);
  });

  it('a restricted self-requester still reads her orders (M03 O3) but none is discoverable', async () => {
    app();
    t.store.setAccountStatus({ personaId: 'p-wang', status: 'restricted', reasonCode: 'simulated_risk', since: LATER });
    const f = await flags(await actingAs('p-wang'));
    expect(Object.keys(f).sort()).toEqual(['o-wang-1', 'o-wang-2', 'o-wang-3', 'o-wang-4', 'o-wang-5']);
    expect(Object.values(f).every((v) => v === false)).toBe(true);
  });

  it('manager revocation: the order is no longer discoverable (the manager also loses read access, M03 OD-9)', async () => {
    app();
    t.store.setManagerAuthStatus('ma-li-1', 'revoked', LATER);
    for (const id of ['o-li-1', 'o-li-3']) expect(discoverableNow(t.store, t.store.getOrder(id)!, new Date(NOW)), id).toBe(false);
    const li = await actingAs('p-li-daughter');
    expect((await json(await li.get('/api/orders'))).body).toEqual([]);
    expect((await li.get('/api/orders/o-li-1')).status).toBe(404);
  });
});

describe('boundary times (OD-M4-5, Beijing time)', () => {
  it('fixed o-wang-1 (2026-12-19 10:00): true at 09:59, false at 10:00', async () => {
    app(beijing('2026-12-19T09:59'));
    expect((await json(await (await actingAs('p-wang')).get('/api/orders/o-wang-1'))).body.discoverable).toBe(true);
    t.cleanup();
    app(beijing('2026-12-19T10:00'));
    expect((await json(await (await actingAs('p-wang')).get('/api/orders/o-wang-1'))).body.discoverable).toBe(false);
  });

  it('flexible o-li-1 (afternoon, ends 2026-12-22): true at 17:59 on the final day, false at 18:00', async () => {
    app(beijing('2026-12-22T17:59'));
    expect((await json(await (await actingAs('p-li-daughter')).get('/api/orders/o-li-1'))).body.discoverable).toBe(true);
    t.cleanup();
    app(beijing('2026-12-22T18:00'));
    expect((await json(await (await actingAs('p-li-daughter')).get('/api/orders/o-li-1'))).body.discoverable).toBe(false);
  });

  it('flexible o-li-3 (morning, ends 2026-12-21): true at 11:59, false at 12:00', async () => {
    app(beijing('2026-12-21T11:59'));
    expect((await json(await (await actingAs('p-li-daughter')).get('/api/orders/o-li-3'))).body.discoverable).toBe(true);
    t.cleanup();
    app(beijing('2026-12-21T12:00'));
    expect((await json(await (await actingAs('p-li-daughter')).get('/api/orders/o-li-3'))).body.discoverable).toBe(false);
  });
});

describe('no new exposure (B3-O1 restrictions)', () => {
  it('companion discovery projections are unchanged and carry no discoverable/requester field', async () => {
    app();
    const chen = await actingAs('p-chen');
    const list = await json(await chen.get('/api/discover/orders'));
    for (const item of list.body.items) expect(Object.keys(item).sort()).toEqual([...DISCOVERY_CARD_KEYS].sort());
    expect(DISCOVERY_CARD_KEYS).not.toContain('discoverable');
  });

  it('other requesters, companions and basic members still cannot read the orders (identical 404)', async () => {
    app();
    for (const id of ['p-li-daughter', 'p-chen', 'p-community', 'p-moderator']) {
      expect(await json(await (await actingAs(id)).get('/api/orders/o-wang-1')), id).toEqual({ status: 404, body: { error: 'not_found' } });
    }
  });
});
