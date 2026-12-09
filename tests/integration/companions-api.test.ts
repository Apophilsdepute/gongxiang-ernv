// M04 T4: read-only companion profile HTTP API and server-derived discovery capabilities
// (M04_PLAN.md §5–§8; OD-M4-7, 8, 11, 12; approved refinement a; AC3, AC5, AC6).
// Scratch databases only (makeTestApp). Every read also checks that nothing was written.
import { afterEach, describe, expect, it } from 'vitest';
import { checksum } from '../../src/domain/checksum.ts';
import { OWN_PROFILE_KEYS, PROFILE_KEYS } from '../../src/domain/companions.ts';
import { PERSONAS } from '../../src/domain/personas.ts';
import { makeTestApp, TEST_PASSCODE } from '../support/app.ts';
import { client } from '../support/client.ts';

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
const snapshot = () => checksum({ ...t.store.dumpFixtureTables(), audit: t.store.auditEvents() });
const LATER = '2026-11-18T09:00:00.000Z';
const setCheck = (personaId: string, checkType: 'student' | 'orientation' | 'identity' | 'phone', result: 'passed' | 'pending') =>
  t.store.setCheck({ personaId, checkType, result, decidedAt: LATER, evidenceRef: 'mock-ev-test' });
const setStatus = (personaId: string, status: 'active' | 'restricted') =>
  t.store.setAccountStatus({ personaId, status, reasonCode: status === 'restricted' ? 'simulated_risk' : null, since: LATER });
async function fingerprint(res: Response) {
  const headers = [...res.headers.entries()].filter(([k]) => k !== 'date' && k !== 'set-cookie').sort();
  return { status: res.status, body: await res.text(), headers };
}

const CHEN = 'cp-7e2b9c4f1a08d653';
const ZHOU = 'cp-b40d6a1e93f7c285';
const idsOf = (body: { items: { profile_id: string }[] }) => body.items.map((i) => i.profile_id).sort();
const DENIED = { status: 403, body: { error: 'requester_not_eligible' } };

describe('who may browse profiles (OD-M4-7, §8 matrix)', () => {
  it('verified requesters with an actable recipient may; guests, operators, basic members, companions and the moderator may not', async () => {
    app();
    const before = snapshot();
    expect(await json(await client(t.app).get('/api/companions'))).toEqual({ status: 401, body: { error: 'no_persona' } });
    expect(await json(await (await operatorOnly()).get('/api/companions'))).toEqual({ status: 401, body: { error: 'no_persona' } });
    for (const id of ['p-community', 'p-chen', 'p-zhou', 'p-moderator']) {
      const c = await actingAs(id);
      expect(await json(await c.get('/api/companions')), id).toEqual(DENIED);
      expect(await json(await c.get(`/api/companions/${id === 'p-chen' ? ZHOU : CHEN}`)), id).toEqual(DENIED);
    }
    for (const id of ['p-wang', 'p-li-daughter']) {
      const r = await json(await (await actingAs(id)).get('/api/companions'));
      expect(r.status, id).toBe(200);
      expect(idsOf(r.body), id).toEqual([CHEN, ZHOU].sort());
      expect(r.body.total).toBe(2);
    }
    expect(snapshot()).toBe(before);
  });

  it('a revoked manager with no other recipient loses access at once; a restricted or unverified requester too', async () => {
    app();
    const li = await actingAs('p-li-daughter');
    const op = await operatorOnly();
    expect((await op.post('/api/ops/recipient-confirmation/open')).status).toBe(200);
    expect((await op.post('/api/ops/recipient-confirmation', { authorizationId: 'ma-li-1', decision: 'revoke' })).status).toBe(200);
    expect(await json(await li.get('/api/companions'))).toEqual(DENIED);
    expect(await json(await li.get(`/api/companions/${CHEN}`))).toEqual(DENIED);
    const wang = await actingAs('p-wang');
    setStatus('p-wang', 'restricted');
    expect(await json(await wang.get('/api/companions'))).toEqual(DENIED);
    setStatus('p-wang', 'active');
    setCheck('p-wang', 'phone', 'pending');
    expect(await json(await wang.get('/api/companions'))).toEqual(DENIED);
    setCheck('p-wang', 'phone', 'passed');
    expect((await wang.get('/api/companions')).status).toBe(200);
  });

  it('a refused viewer gets byte-identical answers for real, unknown and malformed profile ids (decided before lookup)', async () => {
    app();
    const lin = await actingAs('p-community');
    const prints = await Promise.all([CHEN, ZHOU, 'cp-ffffffffffffffff', 'cp-chen', 'p-chen', 'x'].map(async (id) => fingerprint(await lin.get(`/api/companions/${id}`))));
    for (const p of prints) expect(p).toEqual(prints[0]);
    expect(prints[0]!.status).toBe(403);
  });
});

describe('public visibility: listed AND owner currently eligible', () => {
  it('an ineligible or restricted companion disappears from the list and their profile 404s like a nonexistent one', async () => {
    app();
    const wang = await actingAs('p-wang');
    const baseline = await fingerprint(await wang.get('/api/companions/cp-ffffffffffffffff'));
    expect(baseline).toMatchObject({ status: 404, body: '{"error":"not_found"}' });
    setCheck('p-zhou', 'orientation', 'pending');
    expect(idsOf((await json(await wang.get('/api/companions'))).body)).toEqual([CHEN]);
    expect(await fingerprint(await wang.get(`/api/companions/${ZHOU}`))).toEqual(baseline);
    setCheck('p-zhou', 'orientation', 'passed');
    setStatus('p-chen', 'restricted');
    expect(idsOf((await json(await wang.get('/api/companions'))).body)).toEqual([ZHOU]);
    expect(await fingerprint(await wang.get(`/api/companions/${CHEN}`))).toEqual(baseline);
    setStatus('p-chen', 'active');
    expect((await wang.get(`/api/companions/${CHEN}`)).status).toBe(200);
  });

  it('malformed, semantic, persona and order-shaped ids all answer the identical 404', async () => {
    app();
    const wang = await actingAs('p-wang');
    const baseline = await fingerprint(await wang.get('/api/companions/cp-ffffffffffffffff'));
    for (const id of ['cp-chen', 'cp-zhou', 'p-chen', 'p-zhou', 'o-wang-1', 'l-3c9e1a7b5d20f846', CHEN.toUpperCase(), `${CHEN}0`, '%2e%2e', 'cp-7e2b9c4f1a08d65%00']) {
      expect(await fingerprint(await wang.get(`/api/companions/${id}`)), id).toEqual(baseline);
    }
    expect(await fingerprint(await wang.get(`/api/companions/${CHEN}/extra`))).toEqual(baseline);
  });

  it('a paused profile is hidden from requesters (DB-level: profiles are read-only, so this is set up as fixture state)', async () => {
    app();
    // There is no write path; simulate a paused seeded row by re-inserting it (delete + insert).
    const row = t.store.getCompanionProfile(ZHOU)!;
    t.store.db.prepare('DELETE FROM companion_profiles WHERE id = ?').run(ZHOU);
    t.store.db
      .prepare('INSERT INTO companion_profiles VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
      .run(row.id, row.persona_id, row.public_alias, row.headline, row.activities, row.rate_fen, row.rate_unit, row.availability, row.service_areas, 'paused', row.updated_at);
    const wang = await actingAs('p-wang');
    expect(idsOf((await json(await wang.get('/api/companions'))).body)).toEqual([CHEN]);
    expect((await wang.get(`/api/companions/${ZHOU}`)).status).toBe(404);
    const zhou = await actingAs('p-zhou');
    expect(await json(await zhou.get('/api/me/companion-profile'))).toMatchObject({ status: 200, body: { listing_status: 'paused', visible_to_requesters: false } });
    expect(await json(await zhou.get(`/api/companions/${ZHOU}`))).toMatchObject({ status: 200, body: { profile_id: ZHOU } });
  });
});

describe('alias-only projections (approved refinement a, AC5, AC6)', () => {
  // VI-4 owner decision (unified public identity): the companion's own public display name is shown; no other persona name.
  it('list and detail expose exactly the approved keys and the public display names, never other persona names, ids or evidence', async () => {
    app();
    const wang = await actingAs('p-wang');
    const list = await json(await wang.get('/api/companions'));
    expect(Object.keys(list.body).sort()).toEqual(['items', 'total']);
    const texts = [JSON.stringify(list.body)];
    for (const item of list.body.items) expect(Object.keys(item).sort()).toEqual([...PROFILE_KEYS].sort());
    for (const id of [CHEN, ZHOU]) {
      const d = await json(await wang.get(`/api/companions/${id}`));
      expect(d.status).toBe(200);
      expect(Object.keys(d.body).sort()).toEqual([...PROFILE_KEYS].sort());
      expect(d.body).toEqual(list.body.items.find((i: { profile_id: string }) => i.profile_id === id));
      texts.push(JSON.stringify(d.body));
    }
    expect(list.body.items.find((i: { profile_id: string }) => i.profile_id === CHEN)).toMatchObject({
      display_name: '小陈', rate_fen: 6000, rate_unit: 'per_hour', price_kind: 'companion_reference', eligibility: 'simulated_verified',
      activities: ['smartphone', 'chat', 'reading'], availability: ['weekday_afternoon'], service_areas: ['bj-haidian', 'bj-xicheng'],
    });
    expect(list.body.items.find((i: { profile_id: string }) => i.profile_id === ZHOU)).toMatchObject({ display_name: '小周', rate_fen: 5000 });
    const all = texts.join('\n');
    for (const leak of [...PERSONAS.filter((p) => p.id !== 'p-chen' && p.id !== 'p-zhou').map((p) => p.display_name), '晨光同学', '星河同学', ...PERSONAS.map((p) => p.id), ...PERSONAS.map((p) => p.bio), 'mock-ev-', 'evidence', 'r-wang', 'r-li']) {
      expect(all, leak).not.toContain(leak);
    }
    expect(all).not.toMatch(/"[^"]*(persona|age|status|reason|evidence|phone|contact|address|email|wechat|updated|bio)[^"]*":/i);
  });

  it('the owner’s read-only view adds only listing status and derived visibility; eligibility follows the checks', async () => {
    app();
    const chen = await actingAs('p-chen');
    const own = await json(await chen.get('/api/me/companion-profile'));
    expect(own.status).toBe(200);
    expect(Object.keys(own.body).sort()).toEqual([...OWN_PROFILE_KEYS].sort());
    expect(own.body).toMatchObject({ profile_id: CHEN, display_name: '小陈', listing_status: 'listed', visible_to_requesters: true, eligibility: 'simulated_verified' });
    expect(JSON.stringify(own.body)).not.toMatch(/晨光同学|p-chen|revision/);
    setCheck('p-chen', 'student', 'pending');
    expect((await json(await chen.get('/api/me/companion-profile'))).body).toMatchObject({ visible_to_requesters: false, eligibility: 'not_currently_eligible' });
    expect(await json(await chen.get(`/api/companions/${CHEN}`))).toMatchObject({ status: 200, body: { eligibility: 'not_currently_eligible' } });
  });

  it('accounts without a profile get 404 for their own profile; the route accepts no id or query', async () => {
    app();
    expect(await json(await client(t.app).get('/api/me/companion-profile'))).toEqual({ status: 401, body: { error: 'no_persona' } });
    for (const id of ['p-wang', 'p-community', 'p-moderator', 'p-li-daughter']) {
      expect(await json(await (await actingAs(id)).get('/api/me/companion-profile')), id).toEqual({ status: 404, body: { error: 'not_found' } });
    }
    const chen = await actingAs('p-chen');
    expect(await json(await chen.get('/api/me/companion-profile?persona=p-zhou'))).toEqual({ status: 400, body: { error: 'invalid_filter', field: 'query' } });
    expect((await chen.get(`/api/me/companion-profile/${ZHOU}`)).status).toBe(404);
  });
});

describe('profile filters (activity, area)', () => {
  it('filters by activity and service area; refuses forged, duplicate, errand and out-of-catalog values', async () => {
    app();
    const wang = await actingAs('p-wang');
    const ids = async (q: string) => idsOf((await json(await wang.get(`/api/companions?${q}`))).body);
    expect(await ids('activity=smartphone')).toEqual([CHEN]);
    expect(await ids('activity=mahjong')).toEqual([ZHOU]);
    expect(await ids('activity=chat')).toEqual([CHEN, ZHOU].sort());
    expect(await ids('area=bj-chaoyang')).toEqual([ZHOU]);
    expect(await ids('area=bj-fengtai')).toEqual([]);
    expect(await ids('activity=chat&area=bj-xicheng')).toEqual([CHEN]);
    const before = snapshot();
    for (const [q, field] of [
      ['activity=errand', 'activity'], ['activity=medical_care', 'activity'], ['activity=', 'activity'], ['area=sh-pudong', 'area'],
      ['activity=chat&activity=reading', 'activity'], ['rate=6000', 'query'], ['include_paused=1', 'query'], ['persona=p-chen', 'query'],
      ['eligible=true', 'query'], ['role=companion', 'query'],
    ] as const) {
      expect(await json(await wang.get(`/api/companions?${q}`)), q).toEqual({ status: 400, body: { error: 'invalid_filter', field } });
    }
    expect(await json(await wang.get(`/api/companions/${CHEN}?x=1`))).toEqual({ status: 400, body: { error: 'invalid_filter', field: 'query' } });
    expect(snapshot()).toBe(before);
  });
});

describe('server-derived discovery capabilities on GET /api/me (§6, D4)', () => {
  it('reports exactly the server rules for every persona and follows state changes on the next request', async () => {
    app();
    const expected: Record<string, { orders: boolean; companions: boolean }> = {
      'p-wang': { orders: false, companions: true },
      'p-li-daughter': { orders: false, companions: true },
      'p-chen': { orders: true, companions: false },
      'p-zhou': { orders: true, companions: false },
      'p-community': { orders: false, companions: false },
      'p-moderator': { orders: false, companions: false },
    };
    for (const [id, discovery] of Object.entries(expected)) {
      expect((await json(await (await actingAs(id)).get('/api/me'))).body.discovery, id).toEqual(discovery);
    }
    const chen = await actingAs('p-chen');
    setCheck('p-chen', 'orientation', 'pending');
    expect((await json(await chen.get('/api/me'))).body.discovery).toEqual({ orders: false, companions: false });
    const li = await actingAs('p-li-daughter');
    t.store.setManagerAuthStatus('ma-li-1', 'revoked', LATER);
    expect((await json(await li.get('/api/me'))).body.discovery).toEqual({ orders: false, companions: false });
  });

  it('the flags are advisory only: forged client input changes nothing and the routes re-check independently', async () => {
    app();
    const lin = await actingAs('p-community');
    const forged = { 'x-discovery': 'orders,companions', 'x-role': 'companion' };
    expect((await json(await lin.get('/api/me?discovery=orders', { headers: forged }))).body.discovery).toEqual({ orders: false, companions: false });
    expect((await lin.get('/api/discover/orders', { headers: forged })).status).toBe(403);
    expect((await lin.get('/api/companions', { headers: forged })).status).toBe(403);
  });
});

describe('strictly read-only (OD-M4-8): no profile, booking, application or matching write path', () => {
  it('POST, PUT, PATCH and DELETE on every profile route write nothing and answer like a missing route', async () => {
    app();
    const wang = await actingAs('p-wang');
    const chen = await actingAs('p-chen');
    const before = snapshot();
    const paths = ['/api/companions', `/api/companions/${CHEN}`, `/api/companions/${CHEN}/request`, `/api/companions/${CHEN}/book`, '/api/me/companion-profile'];
    for (const c of [wang, chen]) {
      for (const method of ['POST', 'PUT', 'PATCH', 'DELETE']) {
        for (const p of paths) {
          const r = await json(await c.req(method, p, { body: { rate_fen: 100, listing_status: 'paused', public_alias: '小陈' } }));
          expect(r, `${method} ${p}`).toEqual({ status: 404, body: { error: 'not_found' } });
        }
      }
    }
    expect(snapshot()).toBe(before);
    expect(t.store.getCompanionProfile(CHEN)).toMatchObject({ rate_fen: 6000, listing_status: 'listed', public_alias: '晨光同学' });
  });

  it('every profile response keeps the security headers (no-store, epoch, CSP, JSON)', async () => {
    app();
    const wang = await actingAs('p-wang');
    const chen = await actingAs('p-chen');
    for (const res of [await wang.get('/api/companions'), await wang.get(`/api/companions/${CHEN}`), await wang.get('/api/companions/cp-ffffffffffffffff'), await chen.get('/api/companions'), await chen.get('/api/me/companion-profile')]) {
      expect(res.headers.get('cache-control')).toBe('no-store');
      expect(res.headers.get('x-demo-epoch')).toBe('0');
      expect(res.headers.get('content-security-policy')).toContain("default-src 'self'");
      expect(res.headers.get('content-type')).toMatch(/^application\/json/);
    }
  });
});
