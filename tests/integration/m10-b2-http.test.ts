// M10 Batch 2 (AUTH-M10-B2; plan §C.4, §F.2, §Q.7; T0 items 3 and 6): the HTTP surface. The inherited OPS
// account-status contract with the operator recheck and the truthful effective status; generation binding and
// expected_viewer on M10 writes; the own enforcement view; account notices in the services category with list,
// count and mark-read consistency; moderator routes. Scratch databases only.
import { describe, expect, it } from 'vitest';
import { json, makeBookingApp, operatorOnly, type T } from '../support/bookings-http.ts';
import { as10, generation, get, H, incidentBy, n, w } from '../support/m10.ts';
import { atS, toAwaiting, confirmedSelf } from '../support/visits-http.ts';
import { client } from '../support/client.ts';
import { CHEN_PROFILE } from '../support/bookings.ts';

/** An emergency restriction on 小陈 through the real incident path, at the test clock. */
function emergency(t: T) {
  const b = confirmedSelf(t.store);
  toAwaiting(t.store, b);
  incidentBy(t.store, 'p-wang', b, 'safety_concern', 'urgent', atS(b, 100));
  t.set(atS(b, 110));
  return b;
}

describe('OPS account-status (inherited M02 contract, T0 item 3)', () => {
  it('clearing the OPS restriction never lifts another one; the response says still_restricted', async () => {
    const t = makeBookingApp();
    emergency(t);
    const op = await operatorOnly(t);
    const r = await json(await op.post('/api/ops/account-status', { personaId: 'p-chen', status: 'active' }));
    expect(r).toEqual({ status: 200, body: { ok: true, personaId: 'p-chen', status: 'restricted', still_restricted: true } });
    const r2 = await json(await op.post('/api/ops/account-status', { personaId: 'p-zhou', status: 'restricted' }));
    expect(r2.body).toEqual({ ok: true, personaId: 'p-zhou', status: 'restricted', still_restricted: false });
    const r3 = await json(await op.post('/api/ops/account-status', { personaId: 'p-zhou', status: 'active' }));
    expect(r3.body).toEqual({ ok: true, personaId: 'p-zhou', status: 'active', still_restricted: false });
  });

  it('a request from a session that is no longer the operator writes nothing', async () => {
    const t = makeBookingApp();
    const op = await operatorOnly(t);
    expect((await op.post('/api/ops/logout', {})).status).toBeLessThan(500);
    const before = n(t.store, 'enforcement_actions');
    const r = await op.post('/api/ops/account-status', { personaId: 'p-zhou', status: 'restricted' });
    expect(r.status).toBeGreaterThanOrEqual(400);
    expect(n(t.store, 'enforcement_actions')).toBe(before);
    expect(t.store.getAccountState('p-zhou')!.status).toBe('active');
  });
});

describe('own enforcement view', () => {
  it('401 without a persona; 400 with any query; the restricted subject sees their action only', async () => {
    const t = makeBookingApp();
    emergency(t);
    expect((await get(client(t.app), '/api/me/enforcement')).status).toBe(401);
    const chen = await as10(t, 'p-chen');
    expect((await get(chen.c, '/api/me/enforcement?x=1')).status).toBe(400);
    const v = await get(chen.c, '/api/me/enforcement');
    expect(v.status).toBe(200);
    expect(v.body.status).toBe('restricted');
    expect(JSON.stringify(v.body)).not.toMatch(/p-wang|王阿姨|p-moderator|reporter/);
    const wang = await as10(t, 'p-wang');
    expect((await get(wang.c, '/api/me/enforcement')).body).toMatchObject({ status: 'active', actions: [] });
  });
});

describe('generation binding and expected_viewer on M10 writes (I-3)', () => {
  it('a missing generation, a stale generation or a wrong viewer is refused before any write', async () => {
    const t = makeBookingApp();
    const wang = await as10(t, 'p-wang');
    const path = `/api/favorites/${CHEN_PROFILE}`;
    const before = n(t.store, 'favorites');
    const missing = await json(await wang.c.req('PUT', path, { body: { expected_viewer: wang.viewer } }));
    expect(missing).toMatchObject({ status: 400, body: { error: 'generation_required' } });
    expect(await w(wang, 'PUT', path, {}, { generation: 'g'.repeat(43) })).toMatchObject({ status: 400, body: { error: 'generation_required' } });
    const other = await as10(t, 'p-wang'); // a well-formed token of another session
    expect(await w(wang, 'PUT', path, {}, { generation: await generation(other.c) })).toMatchObject({ status: 409, body: { error: 'viewer_changed' } });
    expect(await w(wang, 'PUT', path, { expected_viewer: H['p-chen'] })).toMatchObject({ status: 409, body: { error: 'viewer_changed' } });
    expect(n(t.store, 'favorites')).toBe(before);
    expect(await w(wang, 'PUT', path)).toMatchObject({ status: 200 });
    expect(n(t.store, 'favorites')).toBe(before + 1);
  });
});

describe('account notices in the services category (§F.2, T0 item 6)', () => {
  it('list, unread count and mark-read stay consistent; read-through marks the notice', async () => {
    const t = makeBookingApp();
    emergency(t);
    const chen = await as10(t, 'p-chen');
    const sum0 = await get(chen.c, '/api/me/notification-center/summary');
    const list = await get(chen.c, '/api/me/notification-center?category=services');
    const items = list.body.items as { id: string; read: boolean; kind?: string; at: string }[];
    const unread = items.filter((i) => !i.read).length;
    expect(sum0.body.services_unread).toBe(unread);
    const notice = items.find((i) => i.id.startsWith('an-'));
    expect(notice).toBeDefined();
    const r = await w(chen, 'POST', '/api/me/notification-center/read', { category: 'services', ids: [notice!.id] });
    expect(r.status).toBe(200);
    expect(r.body.updated).toBe(1);
    const sum1 = await get(chen.c, '/api/me/notification-center/summary');
    expect(sum1.body.services_unread).toBe(unread - 1);
    const again = await w(chen, 'POST', '/api/me/notification-center/read', { category: 'services', ids: [notice!.id] });
    expect(again.body.updated).toBe(0);
    // Another account cannot mark it read or see it.
    const wang = await as10(t, 'p-wang');
    const wl = await get(wang.c, '/api/me/notification-center?category=services');
    expect((wl.body.items as { id: string }[]).map((i) => i.id)).not.toContain(notice!.id);
    expect((await w(wang, 'POST', '/api/me/notification-center/read', { category: 'services', ids: [notice!.id] })).body.updated).toBe(0);
  });
});

describe('moderator routes', () => {
  it('a non-moderator gets 404 everywhere; a moderator lists the enforcement queue', async () => {
    const t = makeBookingApp();
    emergency(t);
    const zhou = await as10(t, 'p-zhou');
    for (const p of ['/api/mod/enforcement', '/api/mod/reviews', '/api/mod/appeals']) expect((await get(zhou.c, p)).status).toBe(404);
    const mod = await as10(t, 'p-moderator');
    const q = await get(mod.c, '/api/mod/enforcement');
    expect(q.status).toBe(200);
    expect(JSON.stringify(q.body)).not.toMatch(/p-wang|王阿姨/);
  });

  it('public reviews read below the threshold: few_reviews; an unknown profile is 404', async () => {
    const t = makeBookingApp();
    const wang = await as10(t, 'p-wang');
    expect((await get(wang.c, `/api/companions/${CHEN_PROFILE}/reviews`)).body).toMatchObject({ state: 'few_reviews' });
    expect((await get(wang.c, '/api/companions/cp-0000000000000000/reviews')).status).toBe(404);
  });
});
