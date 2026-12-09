// M05 Batch 2 T3: privacy-negative tests for the negotiation HTTP API (M05_PLAN.md §3.6, §9.2;
// OD-M5-9, OD-M5-10; AUTH-M05-B2 B2-IC2, B2-IC3, B2-IC4). Scratch databases only.
//  - leak scans of every companion- and requester-side response;
//  - identical 404 bytes and headers for non-party, nonexistent and malformed proposal ids;
//  - B1-L7 at the HTTP boundary (existing id only for the caller's own duplicate);
//  - forged / malformed / cross-origin input refused without writing (BC-2).
import { afterEach, describe, expect, it } from 'vitest';
import { FIXTURE_ORDER_REFS } from '../../src/domain/fixture.ts';
import { PERSONAS } from '../../src/domain/personas.ts';
import { makeTestApp, TEST_PASSCODE } from '../support/app.ts';
import { client, ORIGIN } from '../support/client.ts';
import { snapshotOf } from '../support/snapshot.ts';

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
const json = async (res: Response) => ({ status: res.status, body: await res.json() });
const snap = () => snapshotOf(t.config.dataDir);
async function noWrite<T>(fn: () => Promise<T>): Promise<T> {
  const before = snap();
  const r = await fn();
  expect(snap()).toEqual(before);
  return r;
}
/** Status, body and every header except per-request ones (date, set-cookie). */
async function fingerprint(res: Response) {
  const headers = [...res.headers.entries()].filter(([k]) => k !== 'date' && k !== 'set-cookie').sort();
  return { status: res.status, body: await res.text(), headers };
}
const REF = FIXTURE_ORDER_REFS as Record<string, string>;
const terms = (startLocal: string, durationMin: number, priceFen: number) => ({ startLocal, durationMin, priceFen });
const profileOf = (persona: string) => t.store.getCompanionProfileByPersona(persona)!.id;

/** Every string a companion-side response must never contain. */
function companionForbidden(): string[] {
  const orders = t.store.dumpFixtureTables().orders;
  return [
    ...orders.map((o) => o.id),
    ...orders.map((o) => o.description).filter((d) => d.length > 0),
    ...PERSONAS.map((p) => p.display_name),
    ...PERSONAS.map((p) => p.id),
    'r-wang',
    'r-li',
    'approx_area',
    'evidence_ref',
    'description',
    'account_id',
    'requester',
    'recipient_id',
    '北京 · 海淀',
  ].filter((s) => s !== 'requester'); // 'requester' is a legitimate party enum value
}

describe('companion-side responses leak no requester/recipient identity, order id or description', () => {
  it('create, counter, list, detail and accept responses for both paths', async () => {
    app();
    const zhou = await actingAs('p-zhou');
    const wang = await actingAs('p-wang');
    const bodies: string[] = [];
    const a = await zhou.post(`/api/discover/orders/${REF['o-wang-1']}/proposals`, terms('2026-12-19T10:00', 120, 8000));
    const aText = await a.text();
    bodies.push(aText);
    const id = JSON.parse(aText).proposal_id as string;
    bodies.push(await (await zhou.post(`/api/proposals/${id}/counter`, { expectedRevision: 1, priceFen: 9000 })).text());
    const b = await json(
      await wang.post(`/api/companions/${profileOf('p-zhou')}/proposals`, {
        recipientId: 'r-wang', category: 'mahjong', placeType: 'public', areaCode: 'bj-chaoyang', ...terms('2026-12-19T14:00', 120, 10000),
      }),
    );
    bodies.push(await (await zhou.post(`/api/proposals/${b.body.proposal_id}/accept`, { expectedRevision: 1 })).text());
    bodies.push(await (await zhou.get('/api/proposals')).text());
    bodies.push(await (await zhou.get(`/api/proposals/${id}`)).text());
    bodies.push(await (await zhou.get(`/api/proposals/${b.body.proposal_id}`)).text());
    const forbidden = companionForbidden();
    for (const text of bodies) {
      for (const f of forbidden) expect(text, `leaked ${f}`).not.toContain(f);
      expect(text).toMatch(/"my_party":"companion"/);
    }
  });

  // VI-4 owner decision (unified public identity): the companion is named by their public display name.
  it('the requester side names the companion only by public display name', async () => {
    app();
    const zhou = await actingAs('p-zhou');
    const wang = await actingAs('p-wang');
    const id = (await json(await zhou.post(`/api/discover/orders/${REF['o-wang-1']}/proposals`, terms('2026-12-19T10:00', 120, 8000)))).body.proposal_id;
    const texts = [
      await (await wang.get(`/api/proposals/${id}`)).text(),
      await (await wang.get('/api/proposals')).text(),
      await (await wang.get('/api/orders/o-wang-1/proposals')).text(),
      await (await wang.post(`/api/proposals/${id}/accept`, { expectedRevision: 1 })).text(),
    ];
    for (const text of texts) {
      expect(text).toContain('小周');
      for (const f of ['星河同学', 'p-zhou', 'evidence_ref', 'account_id', 'proposed_by_account']) expect(text, f).not.toContain(f);
    }
  });
});

describe('B2-IC3: identical privacy-safe 404s', () => {
  it('non-party, nonexistent and malformed ids give byte-identical responses (same session)', async () => {
    app();
    const zhou = await actingAs('p-zhou');
    const id = (await json(await zhou.post(`/api/discover/orders/${REF['o-wang-1']}/proposals`, terms('2026-12-19T10:00', 120, 8000)))).body.proposal_id;
    const chen = await actingAs('p-chen');
    for (const suffix of ['', '/accept', '/reject', '/withdraw', '/counter']) {
      const send = (pid: string) =>
        suffix === '' ? chen.get(`/api/proposals/${pid}`) : chen.post(`/api/proposals/${pid}${suffix}`, { expectedRevision: 1, priceFen: 9000 });
      const real = await noWrite(async () => fingerprint(await send(id)));
      const random = await noWrite(async () => fingerprint(await send('ng-0000000000000000')));
      const malformed = await noWrite(async () => fingerprint(await send('not-a-proposal')));
      expect(real.status, suffix).toBe(404);
      expect(random, suffix).toEqual(real);
      expect(malformed, suffix).toEqual(real);
    }
    // E03 for someone else's order equals E03 for a nonexistent order.
    expect(await fingerprint(await chen.get('/api/orders/o-wang-1/proposals'))).toEqual(await fingerprint(await chen.get('/api/orders/o-nope/proposals')));
  });

  it('protective headers are kept on proposal responses (no-store, CSP)', async () => {
    app();
    const zhou = await actingAs('p-zhou');
    const res = await zhou.get('/api/proposals');
    expect(res.headers.get('cache-control')).toMatch(/no-store/);
    expect(res.headers.get('content-security-policy')).toBeTruthy();
  });
});

describe('B2-IC2 at the HTTP boundary: duplicate refusals never reveal another requester\'s proposal', () => {
  it('own retry → existing_id; another authorized requester → generic duplicate; unauthorized → privacy-safe refusal', async () => {
    app();
    t.store.insertManagerAuth({
      id: 'ma-test-wang', recipient_id: 'r-wang', manager_account_id: 'p-li-daughter', status: 'active', origin: 'demo_simulation',
      created_at: 'x', effective_at: 'x', revoked_at: null,
    });
    const wang = await actingAs('p-wang');
    const li = await actingAs('p-li-daughter');
    const body = { recipientId: 'r-wang', category: 'mahjong', placeType: 'public', areaCode: 'bj-chaoyang', ...terms('2026-12-19T14:00', 120, 10000) };
    const mine = (await json(await wang.post(`/api/companions/${profileOf('p-zhou')}/proposals`, body))).body.proposal_id;
    expect(await noWrite(async () => json(await wang.post(`/api/companions/${profileOf('p-zhou')}/proposals`, body)))).toEqual({
      status: 409,
      body: { error: 'duplicate_proposal', existing_id: mine },
    });
    const other = await noWrite(async () => li.post(`/api/companions/${profileOf('p-zhou')}/proposals`, body));
    const otherText = await other.text();
    expect(other.status).toBe(409);
    expect(JSON.parse(otherText)).toEqual({ error: 'duplicate_proposal' });
    expect(otherText).not.toContain(mine);
    const lin = await actingAs('p-community');
    expect(await noWrite(async () => json(await lin.post(`/api/companions/${profileOf('p-zhou')}/proposals`, body)))).toEqual({
      status: 403,
      body: { error: 'requester_not_eligible' },
    });
  });
});

describe('forged, malformed and cross-origin input is refused without writing (BC-2)', () => {
  it('extra keys, wrong types, malformed JSON, cross-origin and wrong content type', async () => {
    app();
    const zhou = await actingAs('p-zhou');
    const wang = await actingAs('p-wang');
    const id = (await json(await zhou.post(`/api/discover/orders/${REF['o-wang-1']}/proposals`, terms('2026-12-19T10:00', 120, 8000)))).body.proposal_id;
    for (const body of [
      { expectedRevision: 1, party: 'companion' },
      { expectedRevision: 1, status: 'agreed' },
      { expectedRevision: 1, reserved: 1 },
      { expectedRevision: '1' },
      {},
      [1],
    ]) {
      expect(await noWrite(async () => json(await wang.post(`/api/proposals/${id}/accept`, body))), JSON.stringify(body)).toMatchObject({
        status: 400,
        body: { error: 'invalid_field' },
      });
    }
    expect(
      await noWrite(async () => json(await zhou.post(`/api/discover/orders/${REF['o-wang-1']}/proposals`, { ...terms('2026-12-19T10:00', 120, 8000), note: '我母亲姓张' }))),
    ).toEqual({ status: 400, body: { error: 'invalid_field', field: 'body' } });
    // Malformed JSON body.
    const raw = await noWrite(async () =>
      t.app.request(`${ORIGIN}/api/proposals/${id}/accept`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', origin: ORIGIN, cookie: `gx_sid=${wang.sid}` },
        body: '{not json',
      }),
    );
    expect(await json(raw)).toEqual({ status: 400, body: { error: 'invalid_field', field: 'body' } });
    // Cross-origin and non-JSON writes are refused by the existing guards before any handler.
    expect(await noWrite(async () => (await wang.post(`/api/proposals/${id}/accept`, { expectedRevision: 1 }, { headers: { origin: 'http://evil.example' } })).status)).toBe(403);
    expect(await noWrite(async () => (await wang.post(`/api/proposals/${id}/accept`, { expectedRevision: 1 }, { headers: { 'content-type': 'text/plain' } })).status)).toBe(415);
    // Query parameters on reads are refused, not interpreted.
    expect(await noWrite(async () => json(await wang.get('/api/proposals?party=companion')))).toEqual({ status: 400, body: { error: 'invalid_filter', field: 'query' } });
    // No other methods exist on proposal resources.
    for (const m of ['PUT', 'PATCH', 'DELETE']) {
      expect(await noWrite(async () => (await wang.req(m, `/api/proposals/${id}`, { body: {} })).status), m).toBe(404);
    }
  });
});
