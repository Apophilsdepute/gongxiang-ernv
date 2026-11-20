// M03 T4: requester order HTTP API (M03_PLAN.md §5–§7, §9, §11; AT-01, AT-03, AT-17;
// P-01, P-04, P-13, P-15; O1–O5). Scratch databases only (makeTestApp); fixed clock
// 2026-12-01 10:00 Beijing time. Every denial also checks that nothing was written.
import { afterEach, describe, expect, it } from 'vitest';
import { checksum } from '../../src/domain/checksum.ts';
import { decideModerationCase } from '../../src/store/orders.ts';
import { makeTestApp, TEST_PASSCODE } from '../support/app.ts';
import { client, ORIGIN } from '../support/client.ts';

const NOW = Date.parse('2026-12-01T02:00:00Z');
let t: ReturnType<typeof makeTestApp>;
afterEach(() => t?.cleanup());
const app = () => (t = makeTestApp({}, { now: () => NOW }));

type C = ReturnType<typeof client>;
async function actingAs(personaId: string): Promise<C> {
  const c = client(t.app);
  expect((await c.post('/api/ops/login', { passcode: TEST_PASSCODE })).status).toBe(200);
  expect((await c.post('/api/ops/switch', { personaId })).status).toBe(200);
  return c;
}
async function operatorOnly(): Promise<C> {
  const c = client(t.app);
  expect((await c.post('/api/ops/login', { passcode: TEST_PASSCODE })).status).toBe(200);
  return c;
}
const json = async (res: Response) => ({ status: res.status, body: await res.json() });
const patch = (c: C, path: string, body: unknown, opts?: { headers?: Record<string, string> }) =>
  c.req('PATCH', path, { body, ...opts });
const snapshot = () => checksum({ ...t.store.dumpFixtureTables(), audit: t.store.auditEvents() });
const LATER = '2026-11-18T09:00:00.000Z';
const setIdentity = (personaId: string, result: 'passed' | 'pending') =>
  t.store.setCheck({ personaId, checkType: 'identity', result, decidedAt: LATER, evidenceRef: 'mock-ev-test' });
const restrict = (personaId: string) =>
  t.store.setAccountStatus({ personaId, status: 'restricted', reasonCode: 'simulated_risk', since: LATER });

const mahjong = {
  category: 'mahjong',
  description: '周六一起打麻将',
  duration_min: 120,
  price_fen: 8000,
  schedule_kind: 'fixed',
  fixed_start: '2026-12-12T14:00',
  place_type: 'public',
  area_code: 'bj-haidian',
};

const PROJECTION_KEYS = [
  'area_code',
  'can_modify',
  'category',
  'city_code',
  'created_at',
  'description',
  'discoverable', // M04 B3-O1 (owner-approved OD-M4-15 correction): additive boolean
  'duration_min',
  'fixed_start',
  'id',
  'moderation',
  'place_type',
  'price_fen',
  'recipient',
  'revision',
  'schedule_kind',
  'screening',
  'status',
  'submitted_at',
  'updated_at',
  'window_band',
  'window_from',
  'window_to',
];
const FORBIDDEN_KEYS = /requester|decided_by|evidence|manager_account|authorization|session|operator|address|phone|wechat|^(lat|lng|lon|latitude|longitude)$|coord|persona_id|self_account|screening_id/i;
function allKeys(x: unknown, out: string[] = []): string[] {
  if (Array.isArray(x)) x.forEach((v) => allKeys(v, out));
  else if (x && typeof x === 'object') for (const [k, v] of Object.entries(x)) (out.push(k), allKeys(v, out));
  return out;
}

describe('create and submit (AT-01, AT-03; PR-001, PR-012)', () => {
  it('王阿姨 creates and publishes a Mahjong request for herself', async () => {
    app();
    const c = await actingAs('p-wang');
    const created = await json(await c.post('/api/orders', { recipientId: 'r-wang', ...mahjong }));
    expect(created.status).toBe(201);
    expect(created.body).toMatchObject({ status: 'draft', revision: 1, can_modify: true, recipient: { id: 'r-wang', display_name: '王阿姨', relation: 'self' } });
    const submitted = await json(await c.post(`/api/orders/${created.body.id}/submit`, { expectedRevision: 1 }));
    expect(submitted.status).toBe(200);
    expect(submitted.body).toMatchObject({
      status: 'published',
      revision: 2,
      screening: { outcome: 'pass', rule_ids: [], rules_version: 'screening-rules-v1' },
      moderation: null,
    });
    const list = await json(await c.get('/api/orders'));
    expect(list.body.map((o: { id: string }) => o.id)).toContain(created.body.id);
  });

  it('李女士 creates and publishes for 李奶奶 (accountless recipient)', async () => {
    app();
    const c = await actingAs('p-li-daughter');
    const created = await json(await c.post('/api/orders', { recipientId: 'r-li', ...mahjong, category: 'chat', place_type: 'home' }));
    expect(created.status).toBe(201);
    expect(created.body.recipient).toEqual({ id: 'r-li', display_name: '李奶奶', relation: 'manager' });
    const submitted = await json(await c.post(`/api/orders/${created.body.id}/submit`, { expectedRevision: 1 }));
    expect(submitted.body.status).toBe('published');
  });
});

describe('authorization (P-01, P-04, P-15; O1–O5)', () => {
  it('unauthorized recipient selection is refused like a nonexistent recipient; nothing is written', async () => {
    app();
    const before = snapshot();
    for (const [persona, rid] of [
      ['p-li-daughter', 'r-wang'],
      ['p-li-daughter', 'r-nope'],
      ['p-chen', 'r-li'],
      ['p-community', 'r-li'],
      ['p-moderator', 'r-li'],
    ] as const) {
      const c = await actingAs(persona);
      expect(await json(await c.post('/api/orders', { recipientId: rid, ...mahjong }))).toEqual({ status: 404, body: { error: 'not_found' } });
    }
    expect(snapshot()).toBe(before);
  });

  it('unrelated and nonexistent order ids give byte-identical 404s on every route', async () => {
    app();
    for (const [persona, unrelated] of [
      ['p-chen', 'o-li-1'],
      ['p-li-daughter', 'o-wang-1'],
      ['p-moderator', 'o-li-2'],
    ] as const) {
      const c = await actingAs(persona);
      const before = snapshot();
      const calls: [string, string, unknown][] = [
        ['GET', '', undefined],
        ['PATCH', '', { expectedRevision: 1, description: 'x' }],
        ['POST', '/submit', { expectedRevision: 1 }],
        ['POST', '/close', { expectedRevision: 1 }],
      ];
      for (const [method, suffix, body] of calls) {
        const a = await c.req(method, `/api/orders/${unrelated}${suffix}`, { body });
        const b = await c.req(method, `/api/orders/o-does-not-exist${suffix}`, { body });
        expect([a.status, b.status], `${persona} ${method} ${suffix}`).toEqual([404, 404]);
        expect(await a.text()).toBe(await b.text());
        expect([...a.headers.entries()].filter(([k]) => k !== 'date')).toEqual([...b.headers.entries()].filter(([k]) => k !== 'date'));
      }
      expect(snapshot()).toBe(before);
    }
  });

  it('a restricted self-requester can read but cannot write (O3)', async () => {
    app();
    restrict('p-wang');
    const c = await actingAs('p-wang');
    const before = snapshot();
    const one = await json(await c.get('/api/orders/o-wang-1'));
    expect(one).toMatchObject({ status: 200, body: { id: 'o-wang-1', can_modify: false } });
    expect((await json(await c.get('/api/orders'))).body.map((o: { id: string }) => o.id).sort()).toEqual(['o-wang-1', 'o-wang-2', 'o-wang-3', 'o-wang-4', 'o-wang-5']); // M04 baseline (OD-M4-2/OD-M4-13): two added published orders
    const denied = { status: 403, body: { error: 'requester_not_eligible' } };
    expect(await json(await c.post('/api/orders', { recipientId: 'r-wang', ...mahjong }))).toEqual(denied);
    expect(await json(await patch(c, '/api/orders/o-wang-1', { expectedRevision: 1, description: 'x' }))).toEqual(denied);
    expect(await json(await c.post('/api/orders/o-wang-2/submit', { expectedRevision: 1 }))).toEqual(denied);
    expect(await json(await c.post('/api/orders/o-wang-1/close', { expectedRevision: 1 }))).toEqual(denied);
    expect(snapshot()).toBe(before);
  });

  it('manager revocation through the simulated recipient confirmation removes order access at once (OD-9)', async () => {
    app();
    const li = await actingAs('p-li-daughter');
    expect((await li.get('/api/orders/o-li-1')).status).toBe(200);
    const op = await operatorOnly();
    expect((await op.post('/api/ops/recipient-confirmation/open')).status).toBe(200);
    expect((await op.post('/api/ops/recipient-confirmation', { authorizationId: 'ma-li-1', decision: 'revoke' })).status).toBe(200);
    const before = snapshot();
    expect(await json(await li.get('/api/orders/o-li-1'))).toEqual({ status: 404, body: { error: 'not_found' } });
    expect((await json(await li.get('/api/orders'))).body).toEqual([]);
    expect((await patch(li, '/api/orders/o-li-1', { expectedRevision: 1, description: 'x' })).status).toBe(404);
    expect((await li.post('/api/orders', { recipientId: 'r-li', ...mahjong })).status).toBe(404);
    expect(snapshot()).toBe(before);
  });

  it('an identity-pending manager loses access; restored identity returns it (I1)', async () => {
    app();
    const li = await actingAs('p-li-daughter');
    setIdentity('p-li-daughter', 'pending');
    expect((await li.get('/api/orders/o-li-1')).status).toBe(404);
    setIdentity('p-li-daughter', 'passed');
    expect((await li.get('/api/orders/o-li-1')).status).toBe(200);
  });

  it('forged requester, role, status and screening fields have no effect', async () => {
    app();
    const c = await actingAs('p-wang');
    const res = await json(
      await c.req('POST', '/api/orders?role=moderator&requesterId=p-chen', {
        body: {
          recipientId: 'r-wang',
          ...mahjong,
          requester_account_id: 'p-chen',
          requesterId: 'p-chen',
          status: 'published',
          revision: 99,
          outcome: 'pass',
          screening: { outcome: 'pass' },
          role: 'moderator',
          roles: ['moderator'],
          city_code: 'shanghai',
        },
        headers: { 'x-role': 'moderator', 'x-persona-id': 'p-chen' },
        cookie: 'role=moderator; persona=p-chen',
      }),
    );
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ status: 'draft', revision: 1, city_code: 'beijing', screening: null, recipient: { id: 'r-wang' } });
    expect(t.store.getOrder(res.body.id)?.requester_account_id).toBe('p-wang');
    const me = await json(await c.get('/api/me', { headers: { 'x-role': 'moderator' }, cookie: 'roles=moderator' }));
    expect(me.body.roles).toEqual([]);
  });

  it('an operator without an acting persona, or a forced recipient-only session, gets 401 everywhere', async () => {
    app();
    const op = await operatorOnly();
    const forced = await operatorOnly();
    t.sessions.get(forced.sid!)!.actingPersonaId = 'p-li-recipient';
    for (const c of [op, forced]) {
      for (const [method, path, body] of [
        ['GET', '/api/orders', undefined],
        ['GET', '/api/orders/o-li-1', undefined],
        ['POST', '/api/orders', { recipientId: 'r-li', ...mahjong }],
        ['PATCH', '/api/orders/o-li-1', { expectedRevision: 1 }],
        ['POST', '/api/orders/o-li-1/submit', { expectedRevision: 1 }],
        ['POST', '/api/orders/o-li-1/close', { expectedRevision: 1 }],
      ] as const) {
        expect(await json(await c.req(method, path, { body })), `${method} ${path}`).toEqual({ status: 401, body: { error: 'no_persona' } });
      }
    }
  });
});

describe('lifecycle over HTTP (OD-4, OD-5; P-13, AT-17)', () => {
  it('editing a published order to request intimate care holds it immediately', async () => {
    app();
    const c = await actingAs('p-wang');
    const res = await json(await patch(c, '/api/orders/o-wang-1', { expectedRevision: 1, description: '帮忙洗澡' }));
    expect(res).toMatchObject({
      status: 200,
      body: { status: 'held', revision: 2, description: '帮忙洗澡', moderation: { state: 'pending_review', severity: 'prohibited' }, screening: { outcome: 'hold_prohibited', rule_ids: ['R-INTIMATE'] } },
    });
    const again = await json(await c.get('/api/orders/o-wang-1'));
    expect(again.body.status).toBe('held');
  });

  for (const text of ['微信号abcdef', '电话13800138000']) {
    it(`contact information (${text}) is refused on create and on edit; order and audit unchanged`, async () => {
      app();
      const c = await actingAs('p-wang');
      const before = snapshot();
      const a = await c.post('/api/orders', { recipientId: 'r-wang', ...mahjong, description: text });
      const b = await patch(c, '/api/orders/o-wang-2', { expectedRevision: 1, description: text });
      for (const r of [a, b]) {
        const body = await r.text();
        expect(r.status).toBe(400);
        expect(JSON.parse(body)).toEqual({ error: 'contact_info_not_allowed' });
        expect(body).not.toContain(text);
      }
      expect(snapshot()).toBe(before);
      expect(JSON.stringify({ d: t.store.dumpFixtureTables(), a: t.store.auditEvents() })).not.toContain(text);
    });
  }

  it('a parallel double submit gives exactly one success and one revision conflict', async () => {
    app();
    const c = await actingAs('p-wang');
    const created = await json(await c.post('/api/orders', { recipientId: 'r-wang', ...mahjong }));
    const [x, y] = await Promise.all([
      c.post(`/api/orders/${created.body.id}/submit`, { expectedRevision: 1 }),
      c.post(`/api/orders/${created.body.id}/submit`, { expectedRevision: 1 }),
    ]);
    expect([x.status, y.status].sort()).toEqual([200, 409]);
    const conflict = x.status === 409 ? x : y;
    expect(await conflict.json()).toEqual({ error: 'stale_revision' });
    expect(t.store.listScreenings(created.body.id)).toHaveLength(1);
  });

  it('closed and rejected orders refuse further transitions; incomplete or out-of-range submits are refused', async () => {
    app();
    const c = await actingAs('p-wang');
    expect((await c.post('/api/orders/o-wang-1/close', { expectedRevision: 1 })).status).toBe(200);
    const before = snapshot();
    const terminal = { status: 409, body: { error: 'invalid_transition' } };
    expect(await json(await patch(c, '/api/orders/o-wang-1', { expectedRevision: 2, description: 'x' }))).toEqual(terminal);
    expect(await json(await c.post('/api/orders/o-wang-1/submit', { expectedRevision: 2 }))).toEqual(terminal);
    expect(await json(await c.post('/api/orders/o-wang-1/close', { expectedRevision: 2 }))).toEqual(terminal);
    expect(snapshot()).toBe(before);

    // A rejected order (rejected through the accepted store operation).
    const decided = decideModerationCase(t.store, {
      actorId: 'p-moderator',
      caseId: 'mc-wang-3',
      input: { decision: 'reject', reasonCode: 'other_policy', orderRevision: 1 },
      now: new Date(NOW),
    });
    expect(decided.ok).toBe(true);
    expect(await json(await patch(c, '/api/orders/o-wang-3', { expectedRevision: 2, description: 'x' }))).toEqual(terminal);

    expect(await json(await c.post('/api/orders/o-wang-2/submit', { expectedRevision: 1 }))).toEqual({
      status: 400,
      body: { error: 'incomplete_order', field: 'duration_min' },
    });
    const created = await json(await c.post('/api/orders', { recipientId: 'r-wang', ...mahjong, fixed_start: '2026-12-01T15:00' }));
    expect(await json(await c.post(`/api/orders/${created.body.id}/submit`, { expectedRevision: 1 }))).toEqual({
      status: 400,
      body: { error: 'schedule_out_of_range', field: 'fixed_start' },
    });
  });

  it('stale and malformed revisions are refused', async () => {
    app();
    const c = await actingAs('p-wang');
    expect(await json(await patch(c, '/api/orders/o-wang-1', { expectedRevision: 7, description: 'x' }))).toEqual({ status: 409, body: { error: 'stale_revision' } });
    expect(await json(await patch(c, '/api/orders/o-wang-1', { description: 'x' }))).toEqual({
      status: 400,
      body: { error: 'invalid_field', field: 'expectedRevision' },
    });
  });
});

describe('requester moderation view follows the current lifecycle (owner clarification 1)', () => {
  it('a superseded case is never shown as an active hold', async () => {
    app();
    const c = await actingAs('p-li-daughter');
    expect((await json(await c.get('/api/orders/o-li-2'))).body.moderation).toEqual({ state: 'pending_review', severity: 'prohibited', reason_code: null });
    const revised = await json(await patch(c, '/api/orders/o-li-2', { expectedRevision: 1, description: '陪奶奶在公园散步聊天' }));
    expect(revised.body).toMatchObject({ status: 'published', moderation: null, screening: { outcome: 'pass' } });
    expect(t.store.getCase('mc-li-2')?.status).toBe('superseded');
  });

  it('a held order shows only its current open case, never the superseded one', async () => {
    app();
    const c = await actingAs('p-li-daughter');
    // Prohibited mc-li-2 is superseded by an edit that is still held, but only for review.
    const r = await json(await patch(c, '/api/orders/o-li-2', { expectedRevision: 1, description: '医生朋友推荐多聊天' }));
    expect(r.body).toMatchObject({
      status: 'held',
      moderation: { state: 'pending_review', severity: 'review', reason_code: null },
      screening: { outcome: 'hold_review', rule_ids: ['R-MEDICAL-MENTION'] },
    });
    expect(t.store.getCase('mc-li-2')?.status).toBe('superseded');
  });

  it('a rejected order shows its rejection reason although the decision incremented the revision', async () => {
    app();
    decideModerationCase(t.store, {
      actorId: 'p-moderator',
      caseId: 'mc-li-2',
      input: { decision: 'reject', reasonCode: 'out_of_scope_medical', orderRevision: 1 },
      now: new Date(NOW),
    });
    const c = await actingAs('p-li-daughter');
    const r = await json(await c.get('/api/orders/o-li-2'));
    expect(r.body).toMatchObject({
      status: 'rejected',
      revision: 2,
      can_modify: true,
      moderation: { state: 'rejected', severity: 'prohibited', reason_code: 'out_of_scope_medical' },
      screening: { outcome: 'hold_prohibited', rule_ids: ['R-MED', 'R-LIFT'] },
    });
  });

  it('an approved order shows approved until it is edited again', async () => {
    app();
    decideModerationCase(t.store, {
      actorId: 'p-moderator',
      caseId: 'mc-wang-3',
      input: { decision: 'approve', reasonCode: 'within_scope', orderRevision: 1 },
      now: new Date(NOW),
    });
    const c = await actingAs('p-wang');
    expect((await json(await c.get('/api/orders/o-wang-3'))).body).toMatchObject({ status: 'published', moderation: { state: 'approved' } });
    const edited = await json(await patch(c, '/api/orders/o-wang-3', { expectedRevision: 2, category: 'mahjong', description: '下午打麻将' }));
    expect(edited.body).toMatchObject({ status: 'published', moderation: null, screening: { outcome: 'pass' } });
  });

  it('drafts and closed orders show neither screening nor moderation', async () => {
    app();
    const c = await actingAs('p-wang');
    expect((await json(await c.get('/api/orders/o-wang-2'))).body).toMatchObject({ screening: null, moderation: null });
    await c.post('/api/orders/o-wang-3/close', { expectedRevision: 1 });
    expect((await json(await c.get('/api/orders/o-wang-3'))).body).toMatchObject({ status: 'closed', screening: null, moderation: null });
  });
});

describe('HTTP security middleware is inherited (no weakening)', () => {
  it('cross-origin, missing-origin and non-JSON writes are refused; nothing changes', async () => {
    app();
    const c = await actingAs('p-wang');
    const before = snapshot();
    for (const [method, path] of [
      ['POST', '/api/orders'],
      ['PATCH', '/api/orders/o-wang-1'],
      ['POST', '/api/orders/o-wang-1/close'],
    ] as const) {
      const body = { recipientId: 'r-wang', ...mahjong, expectedRevision: 1 };
      expect(await json(await c.req(method, path, { body, headers: { origin: 'http://evil.example' } }))).toEqual({ status: 403, body: { error: 'cross_origin_rejected' } });
      expect((await c.req(method, path, { body, headers: { 'content-type': 'text/plain' } })).status).toBe(415);
    }
    expect(snapshot()).toBe(before);
  });

  it('an oversized body gets 413 payload_too_large; malformed JSON gets 400 invalid_field/body', async () => {
    app();
    const c = await actingAs('p-wang');
    const before = snapshot();
    // Owner-approved Batch 2 correction: the 16 KB body limit now answers 413 (it was turned
    // into a generic 500 before). The request is refused and nothing is written.
    const big = await c.post('/api/orders', { recipientId: 'r-wang', ...mahjong, filler: 'x'.repeat(17 * 1024) });
    expect(await json(big)).toEqual({ status: 413, body: { error: 'payload_too_large' } });
    const bigPatch = await patch(c, '/api/orders/o-wang-1', { expectedRevision: 1, description: 'x', filler: 'x'.repeat(17 * 1024) });
    expect(await json(bigPatch)).toEqual({ status: 413, body: { error: 'payload_too_large' } });
    const sid = c.sid!;
    const bad = await t.app.request(`${ORIGIN}/api/orders`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin: ORIGIN, cookie: `gx_sid=${sid}` },
      body: '{not json',
    });
    expect(await json(bad)).toEqual({ status: 400, body: { error: 'invalid_field', field: 'body' } });
    expect(await json(await c.post('/api/orders', ['r-wang']))).toEqual({ status: 400, body: { error: 'invalid_field', field: 'body' } });
    expect(snapshot()).toBe(before);
  });
});

describe('privacy projection (allowlist; no disallowed fields)', () => {
  it('has exactly the approved keys, and nothing private anywhere in list or detail responses', async () => {
    app();
    for (const persona of ['p-wang', 'p-li-daughter']) {
      const c = await actingAs(persona);
      const list = await json(await c.get('/api/orders'));
      expect(list.body.length).toBeGreaterThan(0);
      for (const o of list.body) {
        expect(Object.keys(o).sort()).toEqual(PROJECTION_KEYS);
        expect(Object.keys(o.recipient).sort()).toEqual(['display_name', 'id', 'relation']);
      }
      const keys = allKeys(list.body);
      expect(keys.filter((k) => FORBIDDEN_KEYS.test(k))).toEqual([]);
      const text = JSON.stringify(list.body);
      expect(text).not.toMatch(/mock-ev|ma-li-1|p-moderator|p-wang|p-li-daughter/);
    }
    const li = await actingAs('p-li-daughter');
    const liText = JSON.stringify((await json(await li.get('/api/orders'))).body);
    expect(liText).not.toMatch(/王阿姨|r-wang|o-wang/);
  });
});

describe('GET /api/me roles (OD-8; server-derived)', () => {
  it('only an active, verified 赵老师 has the moderator role', async () => {
    app();
    for (const persona of ['p-wang', 'p-li-daughter', 'p-chen', 'p-zhou', 'p-community', 'p-moderator']) {
      const c = await actingAs(persona);
      expect((await json(await c.get('/api/me'))).body.roles, persona).toEqual(persona === 'p-moderator' ? ['moderator'] : []);
    }
    restrict('p-moderator');
    const z = await actingAs('p-moderator');
    expect((await json(await z.get('/api/me'))).body.roles).toEqual([]);
  });
});
