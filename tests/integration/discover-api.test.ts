// M04 T3: restricted order discovery HTTP API (M04_PLAN.md §4–§6, §8–§9; AC1–AC5, AC7;
// AT-05, AT-15, AT-16 pre-booking part, P-01, P-02, P-04, P-15; M03 OD-9).
// Scratch databases only (makeTestApp). Fixed clock 2026-12-01 10:00 Beijing time unless a
// test sets another. Every read also checks that nothing was written.
import { afterEach, describe, expect, it } from 'vitest';
import { checksum } from '../../src/domain/checksum.ts';
import { DISCOVERY_CARD_KEYS } from '../../src/domain/discovery.ts';
import { FIXTURE_ORDER_REFS } from '../../src/domain/fixture.ts';
import { AREA_CODES } from '../../src/domain/orders.ts';
import { PERSONAS } from '../../src/domain/personas.ts';
import { makeTestApp, TEST_PASSCODE } from '../support/app.ts';
import { client } from '../support/client.ts';

const NOW = Date.parse('2026-12-01T02:00:00Z');
let t: ReturnType<typeof makeTestApp>;
afterEach(() => t?.cleanup());
const app = (now = NOW) => (t = makeTestApp({}, { now: () => now }));
const beijing = (local: string) => Date.parse(`${local}:00Z`) - 8 * 3_600_000;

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
const snapshot = () => checksum({ ...t.store.dumpFixtureTables(), audit: t.store.auditEvents() });
const LATER = '2026-11-18T09:00:00.000Z';
const setCheck = (personaId: string, checkType: 'student' | 'orientation' | 'identity', result: 'passed' | 'pending' | 'failed') =>
  t.store.setCheck({ personaId, checkType, result, decidedAt: LATER, evidenceRef: 'mock-ev-test' });
const setStatus = (personaId: string, status: 'active' | 'restricted') =>
  t.store.setAccountStatus({ personaId, status, reasonCode: status === 'restricted' ? 'simulated_risk' : null, since: LATER });

const REF = FIXTURE_ORDER_REFS as Record<string, string>;
const PUBLISHED = ['o-wang-1', 'o-li-1', 'o-wang-4', 'o-li-3', 'o-wang-5'];
const refsOf = (body: { items: { ref: string }[] }) => body.items.map((i) => i.ref).sort();
const refsFor = (ids: string[]) => ids.map((id) => REF[id]!).sort();

/** Status, body text and every header except per-request ones (date, set-cookie). */
async function fingerprint(res: Response) {
  const headers = [...res.headers.entries()].filter(([k]) => k !== 'date' && k !== 'set-cookie').sort();
  return { status: res.status, body: await res.text(), headers };
}

describe('viewer gate and the role matrix (§8; PR-006, PR-022, PR-033; D5)', () => {
  it('only currently eligible companions may browse; every other persona is refused before any lookup', async () => {
    app();
    const before = snapshot();
    const guest = client(t.app);
    expect(await json(await guest.get('/api/discover/orders'))).toEqual({ status: 401, body: { error: 'no_persona' } });
    const op = await operatorOnly();
    expect(await json(await op.get('/api/discover/orders'))).toEqual({ status: 401, body: { error: 'no_persona' } });
    for (const id of ['p-community', 'p-wang', 'p-li-daughter', 'p-moderator']) {
      const c = await actingAs(id);
      expect(await json(await c.get('/api/discover/orders')), id).toEqual({ status: 403, body: { error: 'companion_not_eligible' } });
      expect(await json(await c.get(`/api/discover/orders/${REF['o-wang-1']}`)), id).toEqual({ status: 403, body: { error: 'companion_not_eligible' } });
    }
    for (const id of ['p-chen', 'p-zhou']) {
      const r = await json(await (await actingAs(id)).get('/api/discover/orders'));
      expect(r.status, id).toBe(200);
      expect(refsOf(r.body), id).toEqual(refsFor(PUBLISHED));
    }
    expect(snapshot()).toBe(before);
  });

  it('P-01: a refused viewer gets byte-identical answers for real, unknown and malformed refs (no existence oracle)', async () => {
    app();
    const lin = await actingAs('p-community');
    const paths = [REF['o-wang-1'], REF['o-wang-2'], 'l-ffffffffffffffff', 'o-wang-1', 'not-a-ref'].map((r) => `/api/discover/orders/${r}`);
    const prints = await Promise.all(paths.map(async (p) => fingerprint(await lin.get(p))));
    for (const p of prints) expect(p).toEqual(prints[0]);
    expect(prints[0]!.status).toBe(403);
  });

  it('a restricted, unverified or minor-by-checks companion is refused; restoring the checks restores access', async () => {
    app();
    const zhou = await actingAs('p-zhou');
    for (const [check, result] of [['orientation', 'pending'], ['student', 'failed'], ['identity', 'pending']] as const) {
      setCheck('p-zhou', check, result);
      expect((await zhou.get('/api/discover/orders')).status, check).toBe(403);
      expect((await zhou.get(`/api/discover/orders/${REF['o-wang-1']}`)).status, check).toBe(403);
      setCheck('p-zhou', check, 'passed');
      expect((await zhou.get('/api/discover/orders')).status, check).toBe(200);
    }
    setStatus('p-zhou', 'restricted');
    expect((await zhou.get('/api/discover/orders')).status).toBe(403);
    setStatus('p-zhou', 'active');
    expect((await zhou.get('/api/discover/orders')).status).toBe(200);
  });

  it('P-15: forged role, persona or eligibility input (query or headers) grants nothing', async () => {
    app();
    const lin = await actingAs('p-community');
    const forged = { 'x-role': 'companion', 'x-persona': 'p-chen', 'x-capabilities': 'companion', cookie: 'role=companion' };
    expect((await lin.get('/api/discover/orders', { headers: forged })).status).toBe(403);
    expect((await lin.get('/api/discover/orders?role=companion')).status).toBe(403); // gate runs before filter parsing
    const chen = await actingAs('p-chen');
    expect((await chen.get('/api/mod/cases')).status).toBe(403);
    expect(await json(await chen.get('/api/discover/orders?role=moderator'))).toEqual({ status: 400, body: { error: 'invalid_filter', field: 'query' } });
  });
});

describe('response shape and privacy (AC2, AC5; OD-M4-3, OD-M4-4; AT-16 pre-booking)', () => {
  it('list items and C03 details carry exactly the structured allowlist — no description, ids, names or timestamps', async () => {
    app();
    const chen = await actingAs('p-chen');
    const list = await json(await chen.get('/api/discover/orders'));
    expect(Object.keys(list.body).sort()).toEqual(['areas', 'items', 'total']);
    for (const item of list.body.items) expect(Object.keys(item).sort()).toEqual([...DISCOVERY_CARD_KEYS].sort());
    for (const a of list.body.areas) expect(Object.keys(a).sort()).toEqual(['area_code', 'count', 'refs']);
    for (const id of PUBLISHED) {
      const d = await json(await chen.get(`/api/discover/orders/${REF[id]}`));
      expect(d.status, id).toBe(200);
      expect(Object.keys(d.body).sort()).toEqual([...DISCOVERY_CARD_KEYS].sort());
      expect(d.body).toMatchObject({ ref: REF[id], price_kind: 'requester_proposed', city_code: 'beijing' });
      expect(d.body).toEqual(list.body.items.find((i: { ref: string }) => i.ref === REF[id]));
    }
  });

  it('no HTTP response contains a stored description, private name, internal id, area label or address-like key — even an identifying description typed by a requester', async () => {
    app();
    const wang = await actingAs('p-wang');
    const created = await json(
      await wang.post('/api/orders', {
        recipientId: 'r-wang', category: 'chat', description: '我母亲姓张，小名阿芳', duration_min: 60, price_fen: 5000,
        schedule_kind: 'fixed', fixed_start: '2026-12-10T10:00', place_type: 'public', area_code: 'bj-haidian',
      }),
    );
    expect(created.status).toBe(201);
    expect((await json(await wang.post(`/api/orders/${created.body.id}/submit`, { expectedRevision: 1 }))).body.status).toBe('published');

    const chen = await actingAs('p-chen');
    const texts: string[] = [];
    const list = await chen.get('/api/discover/orders');
    const body = await list.json();
    texts.push(JSON.stringify(body));
    expect(body.total).toBe(6);
    for (const q of ['?category=chat', '?area=bj-haidian', '?place=home', '?from=2026-12-19&to=2026-12-20']) texts.push(await (await chen.get(`/api/discover/orders${q}`)).text());
    for (const item of body.items) texts.push(await (await chen.get(`/api/discover/orders/${item.ref}`)).text());
    const all = texts.join('\n');
    const descriptions = t.store.dumpFixtureTables().orders.map((o) => o.description).filter((d) => d.length > 0);
    const orderIds = t.store.dumpFixtureTables().orders.map((o) => o.id);
    for (const leak of [...descriptions, '我母亲姓张', '阿芳', ...PERSONAS.map((p) => p.display_name), ...PERSONAS.map((p) => p.area_label), ...orderIds, 'p-wang', 'p-li-daughter', 'r-wang', 'r-li', 'ma-li-1', 'os-', 'mc-']) {
      expect(all, leak).not.toContain(leak);
    }
    expect(all).not.toMatch(/"[^"]*(address|addr|phone|contact|wechat|email|lat|lng|coord|street|description|requester|recipient|revision|screening|moderation|case|status|created|updated|submitted)[^"]*":/i);
  });

  it('every discovery response keeps the security headers: no-store, epoch, CSP, JSON (also on errors)', async () => {
    app();
    const chen = await actingAs('p-chen');
    const lin = await actingAs('p-community');
    for (const res of [
      await chen.get('/api/discover/orders'),
      await chen.get(`/api/discover/orders/${REF['o-wang-1']}`),
      await chen.get('/api/discover/orders/l-ffffffffffffffff'),
      await chen.get('/api/discover/orders?x=1'),
      await lin.get('/api/discover/orders'),
    ]) {
      expect(res.headers.get('cache-control')).toBe('no-store');
      expect(res.headers.get('x-demo-epoch')).toBe('0');
      expect(res.headers.get('content-security-policy')).toContain("default-src 'self'");
      expect(res.headers.get('content-type')).toMatch(/^application\/json/);
    }
  });

  it('the Host allowlist still applies to discovery (DNS-rebinding protection)', async () => {
    app();
    const res = await t.app.request('http://evil.example:8787/api/discover/orders');
    expect(res.status).toBe(421); // the M01 allowlist's established status (host.test.ts)
  });
});

describe('identical 404 for every non-discoverable listing (D3, P-01, P-02)', () => {
  it('unknown, malformed, raw-id, draft, held, own-side and wrong-shape refs all answer exactly like a nonexistent ref', async () => {
    app();
    const chen = await actingAs('p-chen');
    const baseline = await fingerprint(await chen.get('/api/discover/orders/l-ffffffffffffffff'));
    expect(baseline.status).toBe(404);
    expect(baseline.body).toBe('{"error":"not_found"}');
    const refs = [
      REF['o-wang-2'], // draft
      REF['o-wang-3'], // held (review)
      REF['o-li-2'], // held (prohibited)
      'o-wang-1', // raw order id
      'o-li-1',
      'L-3C9E1A7B5D20F846', // case variant
      `${REF['o-wang-1']}0`, // too long
      REF['o-wang-1']!.slice(0, -1), // too short
      'l-0000000000000000',
      '%2e%2e%2fapi%2forders',
      'l-3c9e1a7b5d20f846%00',
      'cp-7e2b9c4f1a08d653',
    ];
    for (const r of refs) expect(await fingerprint(await chen.get(`/api/discover/orders/${r}`)), r).toEqual(baseline);
    for (const p of ['/api/discover/orders/', `/api/discover/orders/${REF['o-wang-1']}/extra`, '/api/discover/x', '/api/discover']) {
      expect(await fingerprint(await chen.get(p)), p).toEqual(baseline);
    }
  });

  it('rejected and closed orders, an expired order and an authority-lost order also answer the identical 404', async () => {
    app();
    const chen = await actingAs('p-chen');
    const baseline = await fingerprint(await chen.get('/api/discover/orders/l-ffffffffffffffff'));
    const zhao = await actingAs('p-moderator');
    expect((await zhao.post('/api/mod/cases/mc-li-2/decision', { decision: 'reject', reasonCode: 'out_of_scope_medical', orderRevision: 1 })).status).toBe(200);
    expect(t.store.getOrder('o-li-2')!.status).toBe('rejected');
    const wang = await actingAs('p-wang');
    expect((await wang.post('/api/orders/o-wang-4/close', { expectedRevision: 1 })).status).toBe(200);
    for (const id of ['o-li-2', 'o-wang-4']) expect(await fingerprint(await chen.get(`/api/discover/orders/${REF[id]}`)), id).toEqual(baseline);
    // Authority lost (OD-9): restrict the self-requester.
    setStatus('p-wang', 'restricted');
    expect(await fingerprint(await chen.get(`/api/discover/orders/${REF['o-wang-1']}`))).toEqual(baseline);
  });

  it('expiry (OD-M4-5): a fixed order 404s from its start instant; a flexible one from its final band end', async () => {
    app(beijing('2026-12-22T18:00'));
    const chen = await actingAs('p-chen');
    const baseline = await fingerprint(await chen.get('/api/discover/orders/l-ffffffffffffffff'));
    expect((await json(await chen.get('/api/discover/orders'))).body.total).toBe(0);
    for (const id of PUBLISHED) expect(await fingerprint(await chen.get(`/api/discover/orders/${REF[id]}`)), id).toEqual(baseline);
    t.cleanup();
    app(beijing('2026-12-22T17:59'));
    const c2 = await actingAs('p-chen');
    expect(refsOf((await json(await c2.get('/api/discover/orders'))).body)).toEqual(refsFor(['o-li-1']));
    t.cleanup();
    app(beijing('2026-12-19T10:00'));
    const c3 = await actingAs('p-chen');
    expect(refsOf((await json(await c3.get('/api/discover/orders'))).body)).toEqual(refsFor(['o-li-1', 'o-wang-4', 'o-li-3', 'o-wang-5']));
    expect((await c3.get(`/api/discover/orders/${REF['o-wang-1']}`)).status).toBe(404);
  });

  it('C03 takes no query parameters: any is refused with 400 before the lookup, real or unknown ref alike', async () => {
    app();
    const chen = await actingAs('p-chen');
    const a = await fingerprint(await chen.get(`/api/discover/orders/${REF['o-wang-1']}?include=description`));
    const b = await fingerprint(await chen.get('/api/discover/orders/l-ffffffffffffffff?include=description'));
    expect(a).toEqual(b);
    expect(a).toMatchObject({ status: 400, body: '{"error":"invalid_filter","field":"query"}' });
  });
});

describe('record-level rules re-checked on every request (AC7; M03 OD-9; OD-M4-6)', () => {
  it('revoking 李女士 removes 李奶奶’s orders at once; restoring nothing else is needed for the others', async () => {
    app();
    const chen = await actingAs('p-chen');
    expect(refsOf((await json(await chen.get('/api/discover/orders'))).body)).toEqual(refsFor(PUBLISHED));
    const op = await operatorOnly();
    expect((await op.post('/api/ops/recipient-confirmation/open')).status).toBe(200);
    expect((await op.post('/api/ops/recipient-confirmation', { authorizationId: 'ma-li-1', decision: 'revoke' })).status).toBe(200);
    expect(refsOf((await json(await chen.get('/api/discover/orders'))).body)).toEqual(refsFor(['o-wang-1', 'o-wang-4', 'o-wang-5']));
    for (const id of ['o-li-1', 'o-li-3']) expect((await chen.get(`/api/discover/orders/${REF[id]}`)).status, id).toBe(404);
    expect(t.store.getOrder('o-li-1')!.status).toBe('published'); // status unchanged (OD-9)
  });

  it('an identity-pending manager hides her orders; restored identity returns them', async () => {
    app();
    const chen = await actingAs('p-chen');
    setCheck('p-li-daughter', 'identity', 'pending');
    expect((await json(await chen.get('/api/discover/orders'))).body.total).toBe(3);
    setCheck('p-li-daughter', 'identity', 'passed');
    expect((await json(await chen.get('/api/discover/orders'))).body.total).toBe(5);
  });

  it('a requester edit that rescreens into held hides the order at once; a moderator approval publishes one; a close removes one', async () => {
    app();
    const chen = await actingAs('p-chen');
    const wang = await actingAs('p-wang');
    const edit = await json(await wang.req('PATCH', '/api/orders/o-wang-1', { body: { expectedRevision: 1, description: '希望帮忙喂药，并搀扶上下床。' } }));
    expect(edit.body.status).toBe('held');
    expect((await chen.get(`/api/discover/orders/${REF['o-wang-1']}`)).status).toBe(404);
    const zhao = await actingAs('p-moderator');
    expect((await zhao.post('/api/mod/cases/mc-wang-3/decision', { decision: 'approve', reasonCode: 'within_scope', orderRevision: 1 })).status).toBe(200);
    const d = await json(await chen.get(`/api/discover/orders/${REF['o-wang-3']}`));
    expect(d).toMatchObject({ status: 200, body: { category: 'errand', area_code: 'bj-haidian' } });
    expect((await wang.post('/api/orders/o-wang-5/close', { expectedRevision: 1 })).status).toBe(200);
    expect(refsOf((await json(await chen.get('/api/discover/orders'))).body)).toEqual(refsFor(['o-wang-3', 'o-li-1', 'o-wang-4', 'o-li-3']));
  });

  it('own-side exclusion: a companion who manages a recipient never sees that recipient’s orders; another companion does', async () => {
    app();
    t.store.setManagerAuthStatus('ma-li-1', 'revoked', LATER);
    t.store.insertManagerAuth({ id: 'ma-0123456789abcdef', recipient_id: 'r-li', manager_account_id: 'p-chen', status: 'active', origin: 'demo_simulation', created_at: LATER, effective_at: LATER, revoked_at: null });
    const chen = await actingAs('p-chen');
    const created = await json(
      await chen.post('/api/orders', { recipientId: 'r-li', category: 'reading', duration_min: 60, price_fen: 5000, schedule_kind: 'fixed', fixed_start: '2026-12-11T10:00', place_type: 'public', area_code: 'bj-xicheng' }),
    );
    expect(created.status).toBe(201);
    expect((await json(await chen.post(`/api/orders/${created.body.id}/submit`, { expectedRevision: 1 }))).body.status).toBe('published');
    const ref = t.store.getOrderRef(created.body.id)!;
    expect(refsOf((await json(await chen.get('/api/discover/orders'))).body)).not.toContain(ref);
    expect((await chen.get(`/api/discover/orders/${ref}`)).status).toBe(404);
    const zhou = await actingAs('p-zhou');
    expect(refsOf((await json(await zhou.get('/api/discover/orders'))).body)).toContain(ref);
    expect((await zhou.get(`/api/discover/orders/${ref}`)).status).toBe(200);
  });
});

describe('filters (OD-M4-16) and list = map (AC1, AT-15)', () => {
  it('every approved filter combination: bucket refs equal item refs, counts sum to the total, one bucket per district', async () => {
    app();
    const chen = await actingAs('p-chen');
    const queries = ['', 'category=mahjong', 'category=chat', 'category=park_walk', 'category=errand', 'place=home', 'place=public', 'from=2026-12-21', 'to=2026-12-19', 'from=2026-12-20&to=2026-12-20', 'place=public&from=2026-12-19&to=2026-12-21'];
    for (const a of AREA_CODES) queries.push(`area=${a}`, `area=${a}&place=public`);
    for (const q of queries) {
      const r = await json(await chen.get(`/api/discover/orders${q ? `?${q}` : ''}`));
      expect(r.status, q).toBe(200);
      const bucketRefs = r.body.areas.flatMap((a: { refs: string[] }) => a.refs).sort();
      expect(bucketRefs, q).toEqual(refsOf(r.body));
      expect(r.body.areas.reduce((n: number, a: { count: number }) => n + a.count, 0), q).toBe(r.body.total);
      expect(r.body.areas.map((a: { area_code: string }) => a.area_code), q).toEqual([...AREA_CODES]);
    }
    const one = async (q: string) => refsOf((await json(await chen.get(`/api/discover/orders?${q}`))).body);
    expect(await one('category=mahjong')).toEqual(refsFor(['o-wang-1']));
    expect(await one('place=home')).toEqual(refsFor(['o-li-1']));
    expect(await one('area=bj-fengtai')).toEqual(refsFor(['o-wang-5']));
    expect(await one('from=2026-12-21')).toEqual(refsFor(['o-li-1', 'o-li-3', 'o-wang-5']));
    expect(await one('from=2026-12-20&to=2026-12-20')).toEqual(refsFor(['o-li-1', 'o-wang-4', 'o-li-3']));
  });

  it('refuses unknown, forged, duplicate, empty, out-of-catalog or malformed parameters; unknown keys are never echoed', async () => {
    app();
    const chen = await actingAs('p-chen');
    const before = snapshot();
    const cases: [string, string][] = [
      ['role=companion', 'query'], ['status=held', 'query'], ['include_held=1', 'query'], ['includeDescription=true', 'query'],
      ['persona=p-wang', 'query'], ['price=8000', 'query'], ['duration=120', 'query'], ['requester=p-wang', 'query'],
      ['city=shanghai', 'query'], ['category[]=chat', 'query'], ['<script>=1', 'query'],
      ['category=chat&category=mahjong', 'category'], ['area=bj-haidian&area=bj-xicheng', 'area'],
      ['category=', 'category'], ['category=medical_care', 'category'], ['category=chat%00', 'category'], ['category=CHAT', 'category'],
      ['area=sh-pudong', 'area'], ['place=street', 'place'], ['from=2026-02-30', 'from'], ['to=12%2F22%2F2026', 'to'],
      ['from=2026-12-22&to=2026-12-19', 'to'],
    ];
    for (const [q, field] of cases) {
      const r = await json(await chen.get(`/api/discover/orders?${q}`));
      expect(r, q).toEqual({ status: 400, body: { error: 'invalid_filter', field } });
    }
    expect(snapshot()).toBe(before);
  });
});

describe('read-only: no write path exists (AC6; scope boundary with M05)', () => {
  it('POST, PUT, PATCH and DELETE on discovery routes write nothing and answer like a missing route', async () => {
    app();
    const chen = await actingAs('p-chen');
    const before = snapshot();
    for (const method of ['POST', 'PUT', 'PATCH', 'DELETE']) {
      for (const p of ['/api/discover/orders', `/api/discover/orders/${REF['o-wang-1']}`, `/api/discover/orders/${REF['o-wang-1']}/apply`]) {
        const r = await json(await chen.req(method, p, { body: { status: 'booked', price_fen: 1 } }));
        expect(r, `${method} ${p}`).toEqual({ status: 404, body: { error: 'not_found' } });
      }
    }
    expect(snapshot()).toBe(before);
    expect(t.store.auditEvents().filter((e) => e.operation !== 'operator_login' && e.operation !== 'persona_switch')).toEqual([]);
  });
});
