// M05 Batch 2 T3: negotiation HTTP API over the accepted Batch 1 engine (M05_PLAN.md §3.3, §3.4,
// §4, §9.2; AUTH-M05-B2 B2-D1, B2-IC2–IC4; AT-07, AT-14, P-07, PR-008 convergence).
// Scratch databases only (makeTestApp). Fixed clock 2026-12-01 10:00 Beijing time unless a test
// sets another. Every refused request and every GET is checked to write nothing (BC-2), with an
// independent read-only connection snapshot plus audit count / max seq.
import { afterEach, describe, expect, it } from 'vitest';
import { FIXTURE_ORDER_REFS } from '../../src/domain/fixture.ts';
import { makeTestApp, TEST_PASSCODE } from '../support/app.ts';
import { client } from '../support/client.ts';
import { snapshotOf } from '../support/snapshot.ts';

const NOW = Date.parse('2026-12-01T02:00:00Z');
let t: ReturnType<typeof makeTestApp>;
afterEach(() => t?.cleanup());
const app = (now: () => number = () => NOW) => (t = makeTestApp({}, { now }));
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
const snap = () => snapshotOf(t.config.dataDir);
/** BC-2 over HTTP: the request writes nothing (independent-connection snapshot + audit). */
async function noWrite<T>(fn: () => Promise<T>): Promise<T> {
  const before = snap();
  const r = await fn();
  expect(snap()).toEqual(before);
  return r;
}
const REF = FIXTURE_ORDER_REFS as Record<string, string>;
const zhouProfile = () => t.store.getCompanionProfileByPersona('p-zhou')!.id;
const terms = (startLocal: string, durationMin: number, priceFen: number) => ({ startLocal, durationMin, priceFen });
const directBody = (over: Record<string, unknown> = {}) => ({
  recipientId: 'r-wang',
  category: 'mahjong',
  placeType: 'public',
  areaCode: 'bj-chaoyang',
  ...terms('2026-12-19T14:00', 120, 10000),
  ...over,
});

const COMPANION_KEYS = [
  'proposal_id', 'origin', 'category', 'place_type', 'city_code', 'area_code', 'reference_price_fen', 'reference_price_kind',
  'reference_price_unit', 'status', 'close_reason', 'current_revision', 'agreed_revision', 'awaiting', 'expired', 'blocked',
  'my_party', 'revisions', 'actions_allowed', 'listing_ref',
].sort();
const REQUESTER_KEYS = [
  'proposal_id', 'origin', 'category', 'place_type', 'city_code', 'area_code', 'reference_price_fen', 'reference_price_kind',
  'reference_price_unit', 'status', 'close_reason', 'current_revision', 'agreed_revision', 'awaiting', 'expired', 'blocked',
  'my_party', 'revisions', 'actions_allowed', 'order_id', 'recipient', 'companion',
  'booking', // M06 baseline (B2-Q1, R5): requester-only F02 booking summary
].sort();

describe('AT-07 / AT-14 over HTTP: ¥80 → ¥100, identical revision accepted by both', () => {
  it('apply, counter, stale accept refused, accept rev 2 agrees; both sides see the same agreed terms', async () => {
    app();
    const zhou = await actingAs('p-zhou');
    const wang = await actingAs('p-wang');
    const a = await json(await zhou.post(`/api/discover/orders/${REF['o-wang-1']}/proposals`, terms('2026-12-19T10:00', 120, 8000)));
    expect(a.status).toBe(201);
    expect(Object.keys(a.body).sort()).toEqual(COMPANION_KEYS);
    expect(a.body).toMatchObject({ origin: 'order', status: 'open', current_revision: 1, awaiting: 'requester', my_party: 'companion', listing_ref: REF['o-wang-1'] });
    const id = a.body.proposal_id as string;

    const c = await json(await zhou.post(`/api/proposals/${id}/counter`, { expectedRevision: 1, priceFen: 10000 }));
    expect(c).toMatchObject({ status: 200, body: { current_revision: 2, awaiting: 'requester' } });

    expect(await noWrite(async () => json(await wang.post(`/api/proposals/${id}/accept`, { expectedRevision: 1 })))).toEqual({
      status: 409,
      body: { error: 'stale_revision' },
    });
    const agreed = await json(await wang.post(`/api/proposals/${id}/accept`, { expectedRevision: 2 }));
    expect(agreed.status).toBe(200);
    expect(Object.keys(agreed.body).sort()).toEqual(REQUESTER_KEYS);
    expect(agreed.body).toMatchObject({ status: 'agreed', agreed_revision: 2, my_party: 'requester', order_id: 'o-wang-1' });

    const z = (await json(await zhou.get(`/api/proposals/${id}`))).body;
    const rev = (v: { revisions: { revision_no: number; price_fen: number; accepted_by: string[] }[] }) => v.revisions.at(-1);
    expect(rev(z)).toEqual(rev(agreed.body));
    expect(rev(z)).toMatchObject({ revision_no: 2, price_fen: 10000, accepted_by: ['requester', 'companion'] });
    expect(z.revisions[0].accepted_by).toEqual(['companion']); // rev 1 never accepted by the requester
    expect(agreed.body.actions_allowed).toEqual(['counter', 'withdraw']);
  });
});

describe('convergence (PR-008, AT-07): Path B produces the same agreed shape', () => {
  it('王阿姨 → 小周 direct request (VI-4 unified public name), 小周 accepts; agreed views have identical key sets per side', async () => {
    app();
    const wang = await actingAs('p-wang');
    const zhou = await actingAs('p-zhou');
    const b = await json(await wang.post(`/api/companions/${zhouProfile()}/proposals`, directBody()));
    expect(b.status).toBe(201);
    expect(Object.keys(b.body).sort()).toEqual(REQUESTER_KEYS);
    expect(b.body).toMatchObject({ origin: 'profile', order_id: null, reference_price_kind: 'companion_reference', companion: { display_name: '小周' } });
    const agreedB = await json(await zhou.post(`/api/proposals/${b.body.proposal_id}/accept`, { expectedRevision: 1 }));
    expect(agreedB).toMatchObject({ status: 200, body: { status: 'agreed', agreed_revision: 1, listing_ref: null } });

    const a = await json(await zhou.post(`/api/discover/orders/${REF['o-wang-1']}/proposals`, terms('2026-12-19T10:00', 120, 10000)));
    const agreedA = await json(await wang.post(`/api/proposals/${a.body.proposal_id}/accept`, { expectedRevision: 1 }));
    expect(Object.keys(agreedA.body).sort()).toEqual(REQUESTER_KEYS);
    const viewB = (await json(await wang.get(`/api/proposals/${b.body.proposal_id}`))).body;
    expect(Object.keys(viewB).sort()).toEqual(Object.keys(agreedA.body).sort());
    expect(Object.keys(agreedB.body).sort()).toEqual(COMPANION_KEYS);
  });
});

describe('P-07 over HTTP: a new start time invalidates the agreement (o-li-1, flexible)', () => {
  it('agree, counter the time, old revision refused, re-agree', async () => {
    app();
    const chen = await actingAs('p-chen');
    const li = await actingAs('p-li-daughter');
    const a = (await json(await chen.post(`/api/discover/orders/${REF['o-li-1']}/proposals`, terms('2026-12-21T14:30', 90, 6000)))).body;
    expect((await json(await li.post(`/api/proposals/${a.proposal_id}/accept`, { expectedRevision: 1 }))).body.status).toBe('agreed');
    const re = await json(await chen.post(`/api/proposals/${a.proposal_id}/counter`, { expectedRevision: 1, startLocal: '2026-12-21T15:00' }));
    expect(re.body).toMatchObject({ status: 'open', agreed_revision: null, current_revision: 2, awaiting: 'requester' });
    expect(await noWrite(async () => (await li.post(`/api/proposals/${a.proposal_id}/accept`, { expectedRevision: 1 })).status)).toBe(409);
    expect((await json(await li.post(`/api/proposals/${a.proposal_id}/accept`, { expectedRevision: 2 }))).body).toMatchObject({ status: 'agreed', agreed_revision: 2 });
    for (const bad of ['2026-12-23T14:30', '2026-12-21T13:30', '2026-12-21T17:00']) {
      expect(await noWrite(async () => json(await chen.post(`/api/proposals/${a.proposal_id}/counter`, { expectedRevision: 2, startLocal: bad })))).toMatchObject({
        status: 400,
        body: { error: 'schedule_out_of_range', field: 'startLocal' },
      });
    }
  });
});

describe('HTTP authorization matrix (§3.3/§3.4; B2-IC3, B2-IC4)', () => {
  async function setup() {
    app();
    const zhou = await actingAs('p-zhou');
    const p = (await json(await zhou.post(`/api/discover/orders/${REF['o-wang-1']}/proposals`, terms('2026-12-19T10:00', 120, 8000)))).body;
    return { zhou, id: p.proposal_id as string };
  }
  const routes = (id: string) =>
    [
      ['GET', `/api/proposals/${id}`],
      ['POST', `/api/proposals/${id}/accept`],
      ['POST', `/api/proposals/${id}/reject`],
      ['POST', `/api/proposals/${id}/withdraw`],
      ['POST', `/api/proposals/${id}/counter`],
    ] as const;
  const call = (c: C, m: string, path: string, body: unknown = { expectedRevision: 1 }) => (m === 'GET' ? c.get(path) : c.post(path, body));

  it('guest and operator-only sessions get 401 everywhere, writing nothing', async () => {
    const { id } = await setup();
    for (const c of [client(t.app), await operatorOnly()]) {
      for (const [m, path] of [
        ...routes(id),
        ['GET', '/api/proposals'],
        ['GET', '/api/orders/o-wang-1/proposals'],
        ['POST', `/api/discover/orders/${REF['o-wang-1']}/proposals`],
        ['POST', `/api/companions/${zhouProfile()}/proposals`],
      ] as const) {
        expect(await noWrite(async () => json(await call(c, m, path))), `${m} ${path}`).toEqual({ status: 401, body: { error: 'no_persona' } });
      }
    }
  });

  it('non-parties (小林, 赵老师, 小陈, 李女士) get the identical 404 on every proposal route, writing nothing', async () => {
    const { id } = await setup();
    for (const who of ['p-community', 'p-moderator', 'p-chen', 'p-li-daughter']) {
      const c = await actingAs(who);
      for (const [m, path] of routes(id)) {
        expect(await noWrite(async () => json(await call(c, m, path))), `${who} ${m} ${path}`).toEqual({ status: 404, body: { error: 'not_found' } });
      }
      const list = await noWrite(async () => json(await c.get('/api/proposals')));
      expect(list).toEqual({ status: 200, body: { items: [], total: 0 } });
    }
  });

  it('create gates: Path A only for eligible companions, Path B only for eligible requesters', async () => {
    app();
    const t1 = terms('2026-12-19T10:00', 120, 8000);
    for (const who of ['p-wang', 'p-li-daughter', 'p-community', 'p-moderator']) {
      const c = await actingAs(who);
      expect(await noWrite(async () => json(await c.post(`/api/discover/orders/${REF['o-wang-1']}/proposals`, t1)))).toEqual({
        status: 403,
        body: { error: 'companion_not_eligible' },
      });
    }
    for (const who of ['p-zhou', 'p-chen', 'p-community', 'p-moderator']) {
      const c = await actingAs(who);
      expect(await noWrite(async () => json(await c.post(`/api/companions/${zhouProfile()}/proposals`, directBody())))).toEqual({
        status: 403,
        body: { error: 'requester_not_eligible' },
      });
    }
    const zhou = await actingAs('p-zhou');
    for (const ref of ['l-0000000000000000', 'o-wang-1', REF['o-wang-3']!, REF['o-wang-2']!]) {
      expect(await noWrite(async () => json(await zhou.post(`/api/discover/orders/${ref}/proposals`, t1)))).toEqual({ status: 404, body: { error: 'not_found' } });
    }
    const wang = await actingAs('p-wang');
    for (const pid of ['cp-0000000000000000', 'o-wang-1']) {
      expect(await noWrite(async () => json(await wang.post(`/api/companions/${pid}/proposals`, directBody())))).toEqual({ status: 404, body: { error: 'not_found' } });
    }
    expect(await noWrite(async () => json(await wang.post(`/api/companions/${zhouProfile()}/proposals`, directBody({ recipientId: 'r-li' }))))).toEqual({
      status: 404,
      body: { error: 'not_found' },
    });
  });

  it('E03 (B2-D1): only the order owner who can still read the recipient; others and revoked managers get 404', async () => {
    app();
    const chen = await actingAs('p-chen');
    await chen.post(`/api/discover/orders/${REF['o-li-1']}/proposals`, terms('2026-12-21T14:30', 90, 6000));
    const li = await actingAs('p-li-daughter');
    const e03 = await noWrite(async () => json(await li.get('/api/orders/o-li-1/proposals')));
    expect(e03.status).toBe(200);
    expect(e03.body.total).toBe(1);
    expect(Object.keys(e03.body.items[0]).sort()).toEqual(REQUESTER_KEYS);
    expect(e03.body.items[0].companion.display_name).toBe('小陈'); // VI-4 unified public name
    for (const who of ['p-wang', 'p-chen', 'p-zhou', 'p-moderator', 'p-community']) {
      const c = await actingAs(who);
      expect(await noWrite(async () => json(await c.get('/api/orders/o-li-1/proposals'))), who).toEqual({ status: 404, body: { error: 'not_found' } });
    }
    expect(await noWrite(async () => json(await li.get('/api/orders/o-nope/proposals')))).toEqual({ status: 404, body: { error: 'not_found' } });
    expect(await noWrite(async () => json(await li.get('/api/orders/o-li-1/proposals?party=companion')))).toEqual({
      status: 400,
      body: { error: 'invalid_filter', field: 'query' },
    });
    const wangE = await actingAs('p-wang');
    expect(await noWrite(async () => json(await wangE.get('/api/orders/o-li-1/proposals?party=companion')))).toEqual({ status: 404, body: { error: 'not_found' } });
    t.store.setManagerAuthStatus('ma-li-1', 'revoked', '2026-12-01T03:00:00.000Z');
    expect(await noWrite(async () => json(await li.get('/api/orders/o-li-1/proposals')))).toEqual({ status: 404, body: { error: 'not_found' } });
    const id = (await json(await chen.get('/api/proposals'))).body.items[0].proposal_id;
    expect(await noWrite(async () => json(await li.get(`/api/proposals/${id}`)))).toEqual({ status: 404, body: { error: 'not_found' } });
    // The companion can exit but not progress while the requester lost authority.
    expect(await noWrite(async () => json(await chen.post(`/api/proposals/${id}/counter`, { expectedRevision: 1, priceFen: 7000 })))).toEqual({
      status: 409,
      body: { error: 'proposal_unavailable' },
    });
    expect((await json(await chen.post(`/api/proposals/${id}/withdraw`, { expectedRevision: 1 }))).body.status).toBe('withdrawn');
  });

  it('a restricted companion reads its proposal and may withdraw, but cannot progress (403)', async () => {
    const { zhou, id } = await setup();
    t.store.setAccountStatus({ personaId: 'p-zhou', status: 'restricted', reasonCode: 'simulated_risk', since: 'x' });
    const v = await noWrite(async () => json(await zhou.get(`/api/proposals/${id}`)));
    expect(v.body).toMatchObject({ blocked: true, actions_allowed: ['withdraw'] });
    expect(await noWrite(async () => json(await zhou.post(`/api/proposals/${id}/counter`, { expectedRevision: 1, priceFen: 9000 })))).toEqual({
      status: 403,
      body: { error: 'companion_not_eligible' },
    });
    const wang = await actingAs('p-wang');
    expect(await noWrite(async () => json(await wang.post(`/api/proposals/${id}/accept`, { expectedRevision: 1 })))).toEqual({
      status: 409,
      body: { error: 'proposal_unavailable' },
    });
    expect((await json(await zhou.post(`/api/proposals/${id}/withdraw`, { expectedRevision: 1 }))).body.status).toBe('withdrawn');
  });

  it('every GET writes nothing (lists, detail, E03, also with an expired proposal present)', async () => {
    let clock = NOW;
    app(() => clock);
    const chen = await actingAs('p-chen');
    const li = await actingAs('p-li-daughter');
    const p = (await json(await chen.post(`/api/discover/orders/${REF['o-li-1']}/proposals`, terms('2026-12-20T14:30', 90, 6000)))).body;
    await li.post(`/api/proposals/${p.proposal_id}/accept`, { expectedRevision: 1 });
    clock = Date.parse('2026-12-20T08:00:00Z'); // 16:00 Beijing: the agreement has expired
    for (const [c, path] of [
      [chen, '/api/proposals'],
      [chen, `/api/proposals/${p.proposal_id}`],
      [li, '/api/proposals'],
      [li, `/api/proposals/${p.proposal_id}`],
      [li, '/api/orders/o-li-1/proposals'],
    ] as const) {
      const r = await noWrite(async () => json(await c.get(path)));
      expect(r.status, path).toBe(200);
    }
    const v = (await json(await li.get(`/api/proposals/${p.proposal_id}`))).body;
    expect(v).toMatchObject({ status: 'agreed', expired: true, actions_allowed: [] });
    expect(t.store.getProposal(p.proposal_id)).toMatchObject({ status: 'agreed', reserved: 1 }); // not swept by a GET
  });
});

describe('repeated HTTP requests (issued together; serialized by the single store connection) keep the Batch 1 invariants — true contention is covered by proposals-concurrency (worker threads)', () => {
  it('ten simultaneous applications: one 201, nine 409 duplicate_proposal (own id), one row', async () => {
    app();
    const zhou = await actingAs('p-zhou');
    const rs = await Promise.all(
      Array.from({ length: 10 }, () => zhou.post(`/api/discover/orders/${REF['o-wang-1']}/proposals`, terms('2026-12-19T10:00', 120, 8000)).then(json)),
    );
    expect(rs.filter((r) => r.status === 201)).toHaveLength(1);
    const created = rs.find((r) => r.status === 201)!.body.proposal_id;
    for (const r of rs.filter((r) => r.status !== 201)) expect(r).toEqual({ status: 409, body: { error: 'duplicate_proposal', existing_id: created } });
    expect(t.store.listProposalsForOrder('o-wang-1')).toHaveLength(1);
  });

  it('simultaneous accepts of two competing proposals: exactly one agreement, the other lapsed', async () => {
    app();
    const zhou = await actingAs('p-zhou');
    const chen = await actingAs('p-chen');
    const li = await actingAs('p-li-daughter');
    const z = (await json(await zhou.post(`/api/discover/orders/${REF['o-li-1']}/proposals`, terms('2026-12-20T14:00', 90, 6000)))).body.proposal_id;
    const c = (await json(await chen.post(`/api/discover/orders/${REF['o-li-1']}/proposals`, terms('2026-12-21T14:30', 90, 6000)))).body.proposal_id;
    const rs = await Promise.all([z, c].map((id) => li.post(`/api/proposals/${id}/accept`, { expectedRevision: 1 }).then(json)));
    expect(rs.filter((r) => r.status === 200 && r.body.status === 'agreed')).toHaveLength(1);
    expect(rs.find((r) => r.status !== 200)).toEqual({ status: 409, body: { error: 'invalid_transition' } });
    expect([t.store.getProposal(z)!.status, t.store.getProposal(c)!.status].sort()).toEqual(['agreed', 'lapsed']);
  });

  it('repeated accepts: one acceptance row, idempotent 200s', async () => {
    app();
    const zhou = await actingAs('p-zhou');
    const wang = await actingAs('p-wang');
    const id = (await json(await zhou.post(`/api/discover/orders/${REF['o-wang-1']}/proposals`, terms('2026-12-19T10:00', 120, 8000)))).body.proposal_id;
    const rs = await Promise.all(Array.from({ length: 5 }, () => wang.post(`/api/proposals/${id}/accept`, { expectedRevision: 1 }).then(json)));
    expect(rs.every((r) => r.status === 200 && r.body.status === 'agreed')).toBe(true);
    expect(t.store.listAcceptances(id).filter((a) => a.party === 'requester')).toHaveLength(1);
    expect(t.store.auditEvents().filter((e) => e.operation === 'proposal_agreed')).toHaveLength(1);
  });
});
