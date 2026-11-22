// M05 Batch 2 T4: reservation-aware M04 discovery (OD-M5-6; AUTH-M05-B2 B2-D2, B2-IC1).
// An order with a live, unexpired reservation is hidden from list, map buckets and C03 for
// everyone (the reserving companion included), the E01 requester indicator follows the same
// rule, and create-A is refused; the negotiation itself continues. Release re-lists the order
// only if every other M04 condition still holds. Unreserved behaviour is unchanged.
// Scratch databases only; every GET is checked to write nothing (BC-2).
import { afterEach, describe, expect, it } from 'vitest';
import { FIXTURE_ORDER_REFS } from '../../src/domain/fixture.ts';
import { makeTestApp, TEST_PASSCODE } from '../support/app.ts';
import { client } from '../support/client.ts';
import { snapshotOf } from '../support/snapshot.ts';

const NOW = Date.parse('2026-12-01T02:00:00Z');
let t: ReturnType<typeof makeTestApp>;
afterEach(() => t?.cleanup());
let clock = NOW;
const app = () => {
  clock = NOW;
  t = makeTestApp({}, { now: () => clock });
};
type C = ReturnType<typeof client>;
async function actingAs(personaId: string): Promise<C> {
  const c = client(t.app);
  expect((await c.post('/api/ops/login', { passcode: TEST_PASSCODE })).status).toBe(200);
  expect((await c.post('/api/ops/switch', { personaId })).status).toBe(200);
  return c;
}
const json = async (res: Response) => ({ status: res.status, body: await res.json() });
const snap = () => snapshotOf(t.config.dataDir);
async function read<T>(fn: () => Promise<T>): Promise<T> {
  const before = snap();
  const r = await fn();
  expect(snap()).toEqual(before);
  return r;
}
async function fingerprint(res: Response) {
  const headers = [...res.headers.entries()].filter(([k]) => k !== 'date' && k !== 'set-cookie').sort();
  return { status: res.status, body: await res.text(), headers };
}
const REF = FIXTURE_ORDER_REFS as Record<string, string>;
const LI1 = REF['o-li-1']!;
const terms = (startLocal: string, durationMin: number, priceFen: number) => ({ startLocal, durationMin, priceFen });

/** What a companion sees of one listing: in list, in its district bucket, and C03 status. */
async function visibility(c: C, ref: string) {
  const list = (await read(async () => json(await c.get('/api/discover/orders')))).body as {
    items: { ref: string }[];
    areas: { refs: string[] }[];
  };
  const detail = await read(async () => c.get(`/api/discover/orders/${ref}`));
  return {
    inList: list.items.some((i) => i.ref === ref),
    inBuckets: list.areas.some((a) => a.refs.includes(ref)),
    detail: detail.status,
  };
}
const indicator = async (c: C, orderId: string) => (await read(async () => json(await c.get(`/api/orders/${orderId}`)))).body.discoverable as boolean;

async function agreeOnLi1(start = '2026-12-21T14:30') {
  const chen = await actingAs('p-chen');
  const li = await actingAs('p-li-daughter');
  const zhou = await actingAs('p-zhou');
  const id = (await json(await chen.post(`/api/discover/orders/${LI1}/proposals`, terms(start, 90, 6000)))).body.proposal_id as string;
  expect((await json(await li.post(`/api/proposals/${id}/accept`, { expectedRevision: 1 }))).body.status).toBe('agreed');
  return { chen, li, zhou, id };
}

describe('hide while reserved (list, buckets, C03, indicator, create-A) — B2-D2', () => {
  it('an agreement hides o-li-1 from every companion, the reserving one included; the negotiation continues', async () => {
    app();
    const { chen, li, zhou, id } = await agreeOnLi1();
    const unknown = await fingerprint(await zhou.get('/api/discover/orders/l-0000000000000000'));
    for (const c of [zhou, chen]) {
      expect(await visibility(c, LI1)).toEqual({ inList: false, inBuckets: false, detail: 404 });
      expect(await fingerprint(await c.get(`/api/discover/orders/${LI1}`))).toEqual(
        c === zhou ? unknown : await fingerprint(await chen.get('/api/discover/orders/l-0000000000000000')),
      );
    }
    expect(await indicator(li, 'o-li-1')).toBe(false);
    expect(await read(async () => json(await zhou.post(`/api/discover/orders/${LI1}/proposals`, terms('2026-12-20T14:00', 90, 6000))))).toEqual({
      status: 404,
      body: { error: 'not_found' },
    });
    // Hiding never invalidates the negotiation: both parties keep reading and acting on it.
    expect((await json(await chen.get(`/api/proposals/${id}`))).body).toMatchObject({ status: 'agreed', listing_ref: LI1 });
    expect((await json(await li.get('/api/orders/o-li-1/proposals'))).body.total).toBe(1);
    // Other orders are unaffected.
    expect((await visibility(zhou, REF['o-wang-1']!)).inList).toBe(true);
  });

  it('stays hidden while the agreement is reopened by a counter', async () => {
    app();
    const { chen, li, zhou, id } = await agreeOnLi1();
    expect((await json(await chen.post(`/api/proposals/${id}/counter`, { expectedRevision: 1, priceFen: 7000 }))).body.status).toBe('open');
    expect(await visibility(zhou, LI1)).toEqual({ inList: false, inBuckets: false, detail: 404 });
    expect(await indicator(li, 'o-li-1')).toBe(false);
  });

  it('an open (never agreed) application does not hide the order; a Path B agreement hides no order', async () => {
    app();
    const chen = await actingAs('p-chen');
    const zhou = await actingAs('p-zhou');
    const wang = await actingAs('p-wang');
    const before = await read(async () => (await zhou.get('/api/discover/orders')).text());
    await chen.post(`/api/discover/orders/${LI1}/proposals`, terms('2026-12-21T14:30', 90, 6000));
    const b = await json(
      await wang.post(`/api/companions/${t.store.getCompanionProfileByPersona('p-zhou')!.id}/proposals`, {
        recipientId: 'r-wang', category: 'mahjong', placeType: 'public', areaCode: 'bj-chaoyang', ...terms('2026-12-19T14:00', 120, 10000),
      }),
    );
    await zhou.post(`/api/proposals/${b.body.proposal_id}/accept`, { expectedRevision: 1 });
    // Unreserved behaviour unchanged: the whole discovery response is byte-identical.
    expect(await read(async () => (await zhou.get('/api/discover/orders')).text())).toBe(before);
    expect(await visibility(zhou, LI1)).toEqual({ inList: true, inBuckets: true, detail: 200 });
  });
});

describe('release re-lists only if every other M04 condition still holds', () => {
  it('withdrawal re-lists o-li-1 (list, buckets, C03, indicator) and create-A works again', async () => {
    app();
    const { chen, li, zhou, id } = await agreeOnLi1();
    expect((await json(await li.post(`/api/proposals/${id}/withdraw`, { expectedRevision: 1 }))).body.status).toBe('withdrawn');
    expect(await visibility(zhou, LI1)).toEqual({ inList: true, inBuckets: true, detail: 200 });
    expect(await visibility(chen, LI1)).toEqual({ inList: true, inBuckets: true, detail: 200 });
    expect(await indicator(li, 'o-li-1')).toBe(true);
    expect((await zhou.post(`/api/discover/orders/${LI1}/proposals`, terms('2026-12-20T14:00', 90, 6000))).status).toBe(201);
  });

  it('a release does not re-list an order that lost another condition (requester authority revoked)', async () => {
    app();
    const { chen, zhou, id } = await agreeOnLi1();
    t.store.setManagerAuthStatus('ma-li-1', 'revoked', '2026-12-01T03:00:00.000Z');
    expect((await json(await chen.post(`/api/proposals/${id}/withdraw`, { expectedRevision: 1 }))).body.status).toBe('withdrawn');
    expect(await visibility(zhou, LI1)).toEqual({ inList: false, inBuckets: false, detail: 404 });
  });

  it('expiry (flexible): an expired reservation stops hiding the order at once, with no write', async () => {
    app();
    clock = Date.parse('2026-12-20T05:00:00Z'); // 13:00 Beijing
    const { zhou, li } = await agreeOnLi1('2026-12-20T14:30');
    expect(await visibility(zhou, LI1)).toEqual({ inList: false, inBuckets: false, detail: 404 });
    clock = Date.parse('2026-12-20T08:00:00Z'); // 16:00 Beijing: agreement expired, window open to 12-22
    expect(await visibility(zhou, LI1)).toEqual({ inList: true, inBuckets: true, detail: 200 });
    expect(await indicator(li, 'o-li-1')).toBe(true);
    expect((await zhou.post(`/api/discover/orders/${LI1}/proposals`, terms('2026-12-21T15:00', 90, 6000))).status).toBe(201);
  });

  it('expiry (fixed): an expired fixed order (o-wang-1) never becomes available again', async () => {
    app();
    const zhou = await actingAs('p-zhou');
    const wang = await actingAs('p-wang');
    const chen = await actingAs('p-chen');
    const id = (await json(await zhou.post(`/api/discover/orders/${REF['o-wang-1']}/proposals`, terms('2026-12-19T10:00', 120, 8000)))).body.proposal_id;
    await wang.post(`/api/proposals/${id}/accept`, { expectedRevision: 1 });
    clock = Date.parse('2026-12-19T02:30:00Z'); // 10:30 Beijing on 12-19
    expect(await visibility(chen, REF['o-wang-1']!)).toEqual({ inList: false, inBuckets: false, detail: 404 });
    expect(await indicator(wang, 'o-wang-1')).toBe(false);
  });
});
