// M06 Batch 2 T3: booking HTTP API over the accepted Batch 1 engine (M06_PLAN.md §9.1, §9.2;
// AUTH-M06-B2: R1, R2, R4, F-A2, F-A4, FC-B2-2). Scratch databases only. Every refused request
// and every GET is checked to write nothing (BC-2) through an independent read-only connection.
import { Hono } from 'hono';
import { afterEach, describe, expect, it } from 'vitest';
import { COMPANION_BOOKING_VIEW_KEYS, OPS_BOOKING_VIEW_KEYS, PARTY_BOOKING_VIEW_KEYS } from '../../src/domain/booking.ts';
import { FIXTURE_ORDER_REFS } from '../../src/domain/fixture.ts';
import { sendError } from '../../src/server/routes/orders.ts';
import { acceptProposal, counterProposal, createFromOrder } from '../../src/store/proposals.ts';
import { at, book, cancel, confirmBooking, countRows, KEY, KEY2, NOW, PLACES, reagree } from '../support/bookings.ts';
import { actingAs, json, makeBookingApp, noWrite, operatorOnly, opsContext, pathA, pathB, restrict, revokeLi, snap, type T, versionOf } from '../support/bookings-http.ts';

let t: T;
afterEach(() => {
  t?.cleanup();
  t = undefined as unknown as T; // a test that does not call app() must not clean up twice
});
const app = () => (t = makeBookingApp());
const UNKNOWN_BK = 'bk-ffffffffffffffff';
const UNKNOWN_NG = 'ng-ffffffffffffffff';
const sorted = (k: readonly string[]) => [...k].sort();

describe('Path B over HTTP (manager 李女士, accountless 李奶奶 via OPS, companion 晨光)', () => {
  it('options → create → venue → OPS grant → pay → replay (FC-B2-2) → D3; F02 summary follows', async () => {
    app();
    const { proposalId } = pathB.agreed(t);
    const li = await actingAs(t, 'p-li-daughter');
    const chen = await actingAs(t, 'p-chen');

    const opt = await noWrite(t, async () => json(await li.get(`/api/proposals/${proposalId}/booking-options`)));
    expect(opt.status).toBe(200);
    expect(opt.body).toMatchObject({ proposal_id: proposalId, expected_revision: 1, can_create: true, unavailable_reason: null, reschedule_state: 'none', live_booking_id: null });
    expect((opt.body.venues as { meeting_place_id: string }[]).map((v) => v.meeting_place_id)).toEqual([PLACES.homeLi]);

    const created = await json(await li.post(`/api/proposals/${proposalId}/booking`, { expectedRevision: 1, meetingPlaceId: PLACES.homeLi }));
    expect(created.status).toBe(201);
    expect(Object.keys(created.body).sort()).toEqual(sorted(PARTY_BOOKING_VIEW_KEYS));
    expect(created.body).toMatchObject({ status: 'pending', sub_stage: 'awaiting_venue', actions_allowed: ['cancel'] });
    const id = created.body.booking_id as string;

    const cv = await json(await chen.get(`/api/bookings/${id}`));
    expect(Object.keys(cv.body).sort()).toEqual(sorted(COMPANION_BOOKING_VIEW_KEYS));
    expect(cv.body.actions_allowed).toEqual(['venue_accept', 'venue_decline', 'cancel']);
    const v = await json(await chen.post(`/api/bookings/${id}/venue`, { expectedVersion: 1, decision: 'accept' }));
    expect(v).toMatchObject({ status: 200, body: { venue_accepted: true, sub_stage: 'awaiting_consent' } });

    const ops = await opsContext(t);
    const open = await json(await ops.post('/api/ops/visit-consent/open', {}));
    expect(open.body.total).toBe(1);
    const item = (open.body.items as Record<string, unknown>[])[0]!;
    expect(Object.keys(item).sort()).toEqual(sorted(OPS_BOOKING_VIEW_KEYS));
    expect(item).toMatchObject({ booking_id: id, decisions_allowed: ['grant', 'refuse'], recipient_display_name: '李奶奶' });
    const g = await json(await ops.post('/api/ops/visit-consent', { bookingId: id, expectedVersion: 2, decision: 'grant' }));
    expect(g).toMatchObject({ status: 200, body: { sub_stage: 'awaiting_payment', decisions_allowed: ['withdraw'] } });

    const lv = await json(await li.get(`/api/bookings/${id}`));
    expect(lv.body).toMatchObject({ consent_status: 'granted', actions_allowed: ['pay', 'cancel'] });
    const paid = await json(await li.post(`/api/bookings/${id}/pay`, { expectedVersion: 3, idempotencyKey: KEY }));
    expect(paid).toMatchObject({ status: 200, body: { status: 'confirmed', payment_status: 'paid_simulated', version: 4 } });

    // FC-B2-2: the replay answers 200 with the normal projection, no `replay` field, and changes nothing.
    const replay = await noWrite(t, async () => json(await li.post(`/api/bookings/${id}/pay`, { expectedVersion: 3, idempotencyKey: KEY })));
    expect(replay.status).toBe(200);
    expect(replay.body).toEqual(paid.body);
    expect(replay.body).not.toHaveProperty('replay');
    expect(countRows(t.store, 'mock_ledger_entries')).toBe(1);

    const d3 = await json(await chen.get(`/api/bookings/${id}/meeting-detail`));
    expect(d3.status).toBe(200);
    expect(Object.keys(d3.body).sort()).toEqual(['booking_id', 'detail_en', 'detail_zh', 'recipient_display_name']);
    expect((await json(await chen.get(`/api/bookings/${id}`))).body.meeting_detail_available).toBe(true);

    const prop = await json(await li.get(`/api/proposals/${proposalId}`));
    expect(prop.body.booking).toEqual({ id, status: 'confirmed', sub_stage: null });
    const cprop = await json(await chen.get(`/api/proposals/${proposalId}`));
    expect(cprop.body).not.toHaveProperty('booking');
  });
});

describe('Path A over HTTP (self 王阿姨 consents through her own account)', () => {
  it('own-account consent; OPS neither lists nor can decide it (mutually exclusive channels)', async () => {
    app();
    const { proposalId, bookingId } = pathA.venueAccepted(t);
    void proposalId;
    const wang = await actingAs(t, 'p-wang');
    const view = await json(await wang.get(`/api/bookings/${bookingId}`));
    expect(view.body.actions_allowed).toEqual(['consent_grant', 'consent_refuse', 'cancel']);
    const ops = await opsContext(t);
    expect((await json(await ops.post('/api/ops/visit-consent/open', {}))).body.total).toBe(0);
    expect(await noWrite(t, async () => json(await ops.post('/api/ops/visit-consent', { bookingId, expectedVersion: 2, decision: 'grant' })))).toEqual({ status: 404, body: { error: 'not_found' } });
    const g = await json(await wang.post(`/api/bookings/${bookingId}/consent`, { expectedVersion: 2, decision: 'grant' }));
    expect(g).toMatchObject({ status: 200, body: { consent_status: 'granted', actions_allowed: ['consent_withdraw', 'pay', 'cancel'] } });
    const p = await json(await wang.post(`/api/bookings/${bookingId}/pay`, { expectedVersion: 3, idempotencyKey: KEY }));
    expect(p).toMatchObject({ status: 200, body: { status: 'confirmed' } });
  });
});

describe('R4: authorization before body errors; identical 404 for non-parties, unknown and malformed ids', () => {
  const BODIES: unknown[] = [undefined, 'not-json-object', { junk: 1 }];
  it('every resource-id route answers the byte-identical 404, whatever the body, and writes nothing', async () => {
    app();
    const { proposalId, bookingId } = pathB.granted(t);
    const strangers = await Promise.all(['p-zhou', 'p-community', 'p-moderator', 'p-wang'].map((p) => actingAs(t, p)));
    const routes: { method: 'GET' | 'POST'; path: (id: string) => string; ids: string[]; body: boolean }[] = [
      { method: 'GET', path: (id) => `/api/bookings/${id}`, ids: [bookingId, UNKNOWN_BK, 'not-an-id'], body: false },
      { method: 'GET', path: (id) => `/api/bookings/${id}/meeting-detail`, ids: [bookingId, UNKNOWN_BK, 'not-an-id'], body: false },
      ...['venue', 'consent', 'pay', 'cancel'].map((a) => ({ method: 'POST' as const, path: (id: string) => `/api/bookings/${id}/${a}`, ids: [bookingId, UNKNOWN_BK, 'not-an-id'], body: true })),
      { method: 'GET', path: (id) => `/api/proposals/${id}/booking-options`, ids: [proposalId, UNKNOWN_NG, 'not-an-id'], body: false },
      { method: 'POST', path: (id) => `/api/proposals/${id}/booking`, ids: [proposalId, UNKNOWN_NG, 'not-an-id'], body: true },
    ];
    const valid = { expectedVersion: 3, expectedRevision: 1, decision: 'accept', idempotencyKey: KEY, meetingPlaceId: PLACES.homeLi };
    for (const c of strangers) {
      for (const r of routes) {
        for (const id of r.ids) {
          for (const body of r.body ? [...BODIES, valid] : [undefined]) {
            const res = await noWrite(t, async () =>
              // A non-object JSON body ('not-json-object') and an absent body reach the store as null.
              r.method === 'GET' ? c.get(r.path(id)) : c.req('POST', r.path(id), { body }),
            );
            expect(res.status, `${r.method} ${r.path(id)}`).toBe(404);
            expect(await res.text()).toBe('{"error":"not_found"}');
          }
        }
      }
    }
  }, 120_000); // ~400 requests, each with two snapshots

  it('the companion gets 404 from the requester-only booking-options and booking create', async () => {
    app();
    const { proposalId } = pathB.agreed(t);
    const chen = await actingAs(t, 'p-chen');
    expect(await noWrite(t, async () => json(await chen.get(`/api/proposals/${proposalId}/booking-options`)))).toEqual({ status: 404, body: { error: 'not_found' } });
    expect(await noWrite(t, async () => json(await chen.post(`/api/proposals/${proposalId}/booking`, { expectedRevision: 1, meetingPlaceId: PLACES.homeLi })))).toEqual({
      status: 404,
      body: { error: 'not_found' },
    });
  });

  it('authorized parties still get the established 400 for malformed bodies (createBooking correction 23b84ad over HTTP)', async () => {
    app();
    const { proposalId, bookingId } = pathB.venueAccepted(t);
    const li = await actingAs(t, 'p-li-daughter');
    const chen = await actingAs(t, 'p-chen');
    for (const [c, path, field] of [
      [li, `/api/proposals/${proposalId}/booking`, 'body'],
      [chen, `/api/bookings/${bookingId}/venue`, 'body'],
      [li, `/api/bookings/${bookingId}/pay`, 'body'],
      [li, `/api/bookings/${bookingId}/cancel`, 'body'],
    ] as const) {
      expect(await noWrite(t, async () => json(await c.post(path, { junk: 1 }))), path).toEqual({ status: 400, body: { error: 'invalid_field', field } });
    }
    expect(await noWrite(t, async () => json(await li.post(`/api/bookings/${bookingId}/pay`, { expectedVersion: 2, idempotencyKey: 'nope' })))).toEqual({
      status: 400,
      body: { error: 'invalid_field', field: 'idempotencyKey' },
    });
  });
});

describe('§9.2 authorization matrix over HTTP (every refusal writes nothing)', () => {
  type Case = { name: string; setup: (t: T) => Promise<Record<string, string>> | Record<string, string>; actor: string; req: (ids: Record<string, string>) => [string, string, unknown?]; expect: number };
  const v = (t: T, id: string) => versionOf(t, id);
  const create = (pid: string, place: string) => ['POST', `/api/proposals/${pid}/booking`, { expectedRevision: 1, meetingPlaceId: place }] as [string, string, unknown];
  const cases: Case[] = [
    { name: 'create: self-recipient', setup: pathA.agreed, actor: 'p-wang', req: (x) => create(x.proposalId!, PLACES.haidian), expect: 201 },
    { name: 'create: active manager', setup: pathB.agreed, actor: 'p-li-daughter', req: (x) => create(x.proposalId!, PLACES.homeLi), expect: 201 },
    { name: 'create: revoked manager', setup: async (t) => { const x = pathB.agreed(t); await revokeLi(t); return x; }, actor: 'p-li-daughter', req: (x) => create(x.proposalId!, PLACES.homeLi), expect: 404 },
    { name: 'create: restricted requester', setup: (t) => { const x = pathB.agreed(t); restrict(t, 'p-li-daughter'); return x; }, actor: 'p-li-daughter', req: (x) => create(x.proposalId!, PLACES.homeLi), expect: 403 },
    { name: 'create: selected companion', setup: pathB.agreed, actor: 'p-chen', req: (x) => create(x.proposalId!, PLACES.homeLi), expect: 404 },
    { name: 'create: other companion', setup: pathB.agreed, actor: 'p-zhou', req: (x) => create(x.proposalId!, PLACES.homeLi), expect: 404 },
    { name: 'venue: selected companion', setup: pathB.pending, actor: 'p-chen', req: (x) => ['POST', `/api/bookings/${x.bookingId}/venue`, { expectedVersion: 1, decision: 'accept' }], expect: 200 },
    { name: 'venue: requester', setup: pathB.pending, actor: 'p-li-daughter', req: (x) => ['POST', `/api/bookings/${x.bookingId}/venue`, { expectedVersion: 1, decision: 'accept' }], expect: 404 },
    { name: 'venue: self-recipient', setup: pathA.pending, actor: 'p-wang', req: (x) => ['POST', `/api/bookings/${x.bookingId}/venue`, { expectedVersion: 1, decision: 'accept' }], expect: 404 },
    { name: 'venue: other companion', setup: pathB.pending, actor: 'p-zhou', req: (x) => ['POST', `/api/bookings/${x.bookingId}/venue`, { expectedVersion: 1, decision: 'accept' }], expect: 404 },
    { name: 'consent: self-recipient', setup: pathA.venueAccepted, actor: 'p-wang', req: (x) => ['POST', `/api/bookings/${x.bookingId}/consent`, { expectedVersion: 2, decision: 'grant' }], expect: 200 },
    { name: 'consent: active manager (never a substitute)', setup: pathB.venueAccepted, actor: 'p-li-daughter', req: (x) => ['POST', `/api/bookings/${x.bookingId}/consent`, { expectedVersion: 2, decision: 'grant' }], expect: 404 },
    { name: 'consent: selected companion', setup: pathA.venueAccepted, actor: 'p-chen', req: (x) => ['POST', `/api/bookings/${x.bookingId}/consent`, { expectedVersion: 2, decision: 'grant' }], expect: 404 },
    { name: 'consent: restricted self may refuse', setup: (t) => { const x = pathA.venueAccepted(t); restrict(t, 'p-wang'); return x; }, actor: 'p-wang', req: (x) => ['POST', `/api/bookings/${x.bookingId}/consent`, { expectedVersion: 2, decision: 'refuse' }], expect: 200 },
    { name: 'consent: restricted self may not grant', setup: (t) => { const x = pathA.venueAccepted(t); restrict(t, 'p-wang'); return x; }, actor: 'p-wang', req: (x) => ['POST', `/api/bookings/${x.bookingId}/consent`, { expectedVersion: 2, decision: 'grant' }], expect: 403 },
    { name: 'pay: self', setup: pathA.granted, actor: 'p-wang', req: (x) => ['POST', `/api/bookings/${x.bookingId}/pay`, { expectedVersion: 3, idempotencyKey: KEY }], expect: 200 },
    { name: 'pay: active manager', setup: pathB.granted, actor: 'p-li-daughter', req: (x) => ['POST', `/api/bookings/${x.bookingId}/pay`, { expectedVersion: 3, idempotencyKey: KEY }], expect: 200 },
    { name: 'pay: restricted requester', setup: (t) => { const x = pathB.granted(t); restrict(t, 'p-li-daughter'); return x; }, actor: 'p-li-daughter', req: (x) => ['POST', `/api/bookings/${x.bookingId}/pay`, { expectedVersion: 3, idempotencyKey: KEY }], expect: 403 },
    { name: 'pay: companion', setup: pathB.granted, actor: 'p-chen', req: (x) => ['POST', `/api/bookings/${x.bookingId}/pay`, { expectedVersion: 3, idempotencyKey: KEY }], expect: 404 },
    { name: 'cancel: restricted requester (allowed)', setup: (t) => { const x = pathB.confirmed(t); restrict(t, 'p-li-daughter'); return x; }, actor: 'p-li-daughter', req: (x) => ['POST', `/api/bookings/${x.bookingId}/cancel`, { expectedVersion: 4 }], expect: 200 },
    { name: 'cancel: selected companion', setup: pathB.confirmed, actor: 'p-chen', req: (x) => ['POST', `/api/bookings/${x.bookingId}/cancel`, { expectedVersion: 4 }], expect: 200 },
    { name: 'cancel: other companion', setup: pathB.confirmed, actor: 'p-zhou', req: (x) => ['POST', `/api/bookings/${x.bookingId}/cancel`, { expectedVersion: 4 }], expect: 404 },
    { name: 'read: self', setup: pathA.pending, actor: 'p-wang', req: (x) => ['GET', `/api/bookings/${x.bookingId}`], expect: 200 },
    { name: 'read: restricted requester', setup: (t) => { const x = pathB.pending(t); restrict(t, 'p-li-daughter'); return x; }, actor: 'p-li-daughter', req: (x) => ['GET', `/api/bookings/${x.bookingId}`], expect: 200 },
    { name: 'read: revoked manager', setup: async (t) => { const x = pathB.confirmed(t); t.set(at('2026-12-21T15:30')); await revokeLi(t); return x; }, actor: 'p-li-daughter', req: (x) => ['GET', `/api/bookings/${x.bookingId}`], expect: 404 },
    { name: 'read: other companion', setup: pathB.pending, actor: 'p-zhou', req: (x) => ['GET', `/api/bookings/${x.bookingId}`], expect: 404 },
    { name: 'D3: requester', setup: pathB.confirmed, actor: 'p-li-daughter', req: (x) => ['GET', `/api/bookings/${x.bookingId}/meeting-detail`], expect: 404 },
    { name: 'D3: self-recipient', setup: pathA.confirmed, actor: 'p-wang', req: (x) => ['GET', `/api/bookings/${x.bookingId}/meeting-detail`], expect: 404 },
    { name: 'D3: other companion', setup: pathB.confirmed, actor: 'p-zhou', req: (x) => ['GET', `/api/bookings/${x.bookingId}/meeting-detail`], expect: 404 },
    { name: 'D3: selected companion', setup: pathB.confirmed, actor: 'p-chen', req: (x) => ['GET', `/api/bookings/${x.bookingId}/meeting-detail`], expect: 200 },
  ];
  void v;
  for (const k of cases) {
    it(k.name, async () => {
      app();
      const ids = await k.setup(t);
      const c = await actingAs(t, k.actor);
      const [method, path, body] = k.req(ids);
      const before = snap(t);
      const res = method === 'GET' ? await c.get(path) : await c.post(path, body);
      expect(res.status).toBe(k.expect);
      if (k.expect >= 400 || method === 'GET') expect(snap(t)).toEqual(before);
    }, 30_000);
  }
});

describe('F-A2: POST /api/ops/visit-consent refusal order (context 409 → body 400 → 404)', () => {
  it('acting as a persona: 409 before any body check; neutral context: 400, then identical 404s, then 409', async () => {
    app();
    const { bookingId } = pathB.venueAccepted(t);
    const { bookingId: selfBk } = pathA.venueAccepted(t);
    const acting = await actingAs(t, 'p-li-daughter');
    for (const body of [undefined, { junk: 1 }, { bookingId, expectedVersion: 2, decision: 'grant' }]) {
      expect(await noWrite(t, async () => json(await acting.post('/api/ops/visit-consent', body)))).toEqual({ status: 409, body: { error: 'confirmation_context_required' } });
    }
    const ops = await opsContext(t);
    expect(await noWrite(t, async () => json(await ops.post('/api/ops/visit-consent', { junk: 1 })))).toMatchObject({ status: 400, body: { error: 'invalid_field' } });
    expect(await noWrite(t, async () => json(await ops.post('/api/ops/visit-consent', { bookingId: 'not-an-id', expectedVersion: 2, decision: 'grant' })))).toEqual({
      status: 400,
      body: { error: 'invalid_field', field: 'bookingId' },
    });
    const unknown = await noWrite(t, async () => ops.post('/api/ops/visit-consent', { bookingId: UNKNOWN_BK, expectedVersion: 2, decision: 'grant' }));
    const ownAccount = await noWrite(t, async () => ops.post('/api/ops/visit-consent', { bookingId: selfBk, expectedVersion: 2, decision: 'grant' }));
    expect([unknown.status, ownAccount.status]).toEqual([404, 404]);
    expect(await unknown.text()).toBe(await ownAccount.text());
    expect(await noWrite(t, async () => json(await ops.post('/api/ops/visit-consent', { bookingId, expectedVersion: 1, decision: 'grant' })))).toEqual({ status: 409, body: { error: 'stale_version' } });
    // A non-operator never reaches the OPS routes at all.
    const plain = await actingAs(t, 'p-wang');
    await plain.post('/api/ops/logout', {});
    const anon = (await import('../support/client.ts')).client(t.app);
    expect((await anon.post('/api/ops/visit-consent/open', {})).status).toBeGreaterThanOrEqual(401);
  });

  it('R1 (Option C): pending grant/refuse, granted withdraw, confirmed withdraw before and during the window; never stale or terminal', async () => {
    app();
    const pending = pathB.venueAccepted(t).bookingId;
    const ops = await opsContext(t);
    const list = async () => (await json(await ops.post('/api/ops/visit-consent/open', {}))).body.items as { booking_id: string; decisions_allowed: string[] }[];
    expect(await list()).toEqual([expect.objectContaining({ booking_id: pending, decisions_allowed: ['grant', 'refuse'] })]);
    await ops.post('/api/ops/visit-consent', { bookingId: pending, expectedVersion: 2, decision: 'grant' });
    expect((await list())[0]!.decisions_allowed).toEqual(['withdraw']);
    const li = await actingAs(t, 'p-li-daughter');
    await li.post(`/api/bookings/${pending}/pay`, { expectedVersion: 3, idempotencyKey: KEY });
    expect(await list()).toEqual([expect.objectContaining({ booking_id: pending, status: 'confirmed', phase: 'before_start', decisions_allowed: ['withdraw'] })]);
    t.set(at('2026-12-21T15:30'));
    expect(await list()).toEqual([expect.objectContaining({ phase: 'in_window', decisions_allowed: ['withdraw'] })]);
    t.set(at('2026-12-21T16:31'));
    expect(await list()).toEqual([]); // after the end: nothing actionable
  });

  it('R1: a stale pending booking (terms countered) and a terminal booking are not listed', async () => {
    app();
    const { proposalId, bookingId } = pathB.venueAccepted(t);
    expect(counterProposal(t.store, { actorId: 'p-chen', proposalId, input: { expectedRevision: 1, priceFen: 9500 }, now: NOW }).ok).toBe(true);
    const ops = await opsContext(t);
    expect((await json(await ops.post('/api/ops/visit-consent/open', {}))).body.total).toBe(0);
    expect(t.store.db.prepare('SELECT status FROM bookings WHERE id = ?').get(bookingId)).toEqual({ status: 'pending' }); // the GET-like open never voids
    reagree(t.store, proposalId, 'p-li-daughter', 'p-chen', { startLocal: '2026-12-22T15:00' }, NOW);
    expect((await json(await ops.post('/api/ops/visit-consent/open', {}))).body.total).toBe(0);
  });
});

describe('error mapping (B1-L2 closed) and existing_id only after requester authorization', () => {
  it('every Batch 1 booking code maps to its approved status; unknown codes stay 500', async () => {
    const h = new Hono();
    h.get('/:code', (c) => sendError(c, { error: c.req.param('code') }));
    const want: Record<string, number> = {
      recipient_not_eligible: 403, requester_not_eligible: 403, not_found: 404, invalid_field: 400, no_persona: 401,
      booking_unavailable: 409, booking_exists: 409, booking_confirmed: 409, order_booked: 409, recipient_declined: 409,
      reschedule_required: 409, reschedule_used: 409, stale_version: 409, stale_revision: 409, venue_not_agreed: 409,
      visit_window_ended: 409, visit_started: 409, consent_required: 409, schedule_conflict: 409, already_confirmed: 409,
      booking_cancelled: 409, idempotency_key_reused: 409, mock_payment_declined: 409, confirmation_context_required: 409,
      invalid_transition: 409, something_new: 500,
    };
    for (const [code, status] of Object.entries(want)) expect((await h.request(`/${code}`)).status, code).toBe(status);
  });

  it('booking_exists carries existing_id for the authorized requester only', async () => {
    app();
    const { proposalId, bookingId } = pathB.pending(t);
    const li = await actingAs(t, 'p-li-daughter');
    expect(await noWrite(t, async () => json(await li.post(`/api/proposals/${proposalId}/booking`, { expectedRevision: 1, meetingPlaceId: PLACES.homeLi })))).toEqual({
      status: 409,
      body: { error: 'booking_exists', existing_id: bookingId },
    });
    const zhou = await actingAs(t, 'p-zhou');
    expect(await json(await zhou.post(`/api/proposals/${proposalId}/booking`, { expectedRevision: 1, meetingPlaceId: PLACES.homeLi }))).toEqual({ status: 404, body: { error: 'not_found' } });
  });
});

describe('accepted M05/M04 integration over HTTP', () => {
  it('a booked proposal refuses counter, reject and withdraw (409 booking_confirmed); a booked order refuses edit and close (409 order_booked)', async () => {
    app();
    const { proposalId } = pathA.confirmed(t);
    const wang = await actingAs(t, 'p-wang');
    const chen = await actingAs(t, 'p-chen');
    for (const [c, a, body] of [
      [chen, 'counter', { expectedRevision: 1, priceFen: 9000 }],
      [wang, 'reject', { expectedRevision: 1 }],
      [chen, 'withdraw', { expectedRevision: 1 }],
    ] as const) {
      expect(await noWrite(t, async () => json(await c.post(`/api/proposals/${proposalId}/${a}`, body))), a).toEqual({ status: 409, body: { error: 'booking_confirmed' } });
    }
    const rev = t.store.getOrder('o-wang-1')!.revision;
    expect(await noWrite(t, async () => json(await wang.req('PATCH', '/api/orders/o-wang-1', { body: { expectedRevision: rev, priceFen: 9000 } })))).toEqual({ status: 409, body: { error: 'order_booked' } });
    expect(await noWrite(t, async () => json(await wang.post('/api/orders/o-wang-1/close', { expectedRevision: rev })))).toEqual({ status: 409, body: { error: 'order_booked' } });
  });

  it('discovery: a confirmed booking keeps a flexible order hidden after the start; a cancellation before the start re-lists it', async () => {
    app();
    const ref = FIXTURE_ORDER_REFS['o-li-1']!;
    const c = createFromOrder(t.store, { actorId: 'p-chen', ref, input: { startLocal: '2026-12-20T14:30', durationMin: 90, priceFen: 6000 }, now: NOW });
    if (!c.ok) throw new Error(JSON.stringify(c));
    acceptProposal(t.store, { actorId: 'p-li-daughter', proposalId: c.proposal.id, input: { expectedRevision: 1 }, now: NOW });
    const b = confirmBooking(t.store, c.proposal.id, PLACES.homeLi);
    const zhou = await actingAs(t, 'p-zhou');
    expect((await zhou.get(`/api/discover/orders/${ref}`)).status).toBe(404);
    t.set(at('2026-12-20T16:30')); // after the start, window open until 12-22
    expect((await zhou.get(`/api/discover/orders/${ref}`)).status).toBe(404);
    // AUTH-M07-B2 (OD-B2-1, setup only): the demo clock never reads backwards in one process (G2), so the
    // cancellation-before-the-start part runs in a fresh, identical context at NOW instead of moving back.
    t.cleanup();
    app();
    const c2 = createFromOrder(t.store, { actorId: 'p-chen', ref, input: { startLocal: '2026-12-20T14:30', durationMin: 90, priceFen: 6000 }, now: NOW });
    if (!c2.ok) throw new Error(JSON.stringify(c2));
    acceptProposal(t.store, { actorId: 'p-li-daughter', proposalId: c2.proposal.id, input: { expectedRevision: 1 }, now: NOW });
    const b2 = confirmBooking(t.store, c2.proposal.id, PLACES.homeLi);
    const zhou2 = await actingAs(t, 'p-zhou');
    expect((await zhou2.get(`/api/discover/orders/${ref}`)).status).toBe(404);
    void b;
    expect(cancel(t.store, b2.id, 'p-chen').ok).toBe(true);
    expect((await zhou2.get(`/api/discover/orders/${ref}`)).status).toBe(200);
  });
});

describe('F-A4: Cache-Control no-store on every restricted booking and OPS response', () => {
  it('200, 400, 403, 404 and 409 answers all carry no-store, D3 included', async () => {
    app();
    const { proposalId, bookingId } = pathB.confirmed(t);
    const li = await actingAs(t, 'p-li-daughter');
    const chen = await actingAs(t, 'p-chen');
    const zhou = await actingAs(t, 'p-zhou');
    const ops = await opsContext(t);
    const responses = [
      await chen.get(`/api/bookings/${bookingId}/meeting-detail`), // 200 D3
      await zhou.get(`/api/bookings/${bookingId}/meeting-detail`), // 404 D3
      await li.get(`/api/bookings/${bookingId}`), // 200
      await li.get('/api/bookings'), // 200
      await li.post(`/api/bookings/${bookingId}/pay`, { junk: 1 }), // 400
      await li.post(`/api/bookings/${bookingId}/cancel`, { expectedVersion: 1 }), // 409
      await li.get(`/api/proposals/${proposalId}/booking-options`), // 200
      await zhou.post(`/api/proposals/${proposalId}/booking`, {}), // 404
      await ops.post('/api/ops/visit-consent/open', {}), // 200
      await ops.post('/api/ops/visit-consent', { junk: 1 }), // 400
    ];
    restrict(t, 'p-li-daughter');
    responses.push(await li.post(`/api/bookings/${bookingId}/pay`, { expectedVersion: 4, idempotencyKey: KEY2 })); // 403
    expect(new Set(responses.map((r) => r.status))).toEqual(new Set([200, 400, 403, 404, 409]));
    for (const r of responses) expect(r.headers.get('cache-control')).toBe('no-store');
  });
});

describe('every GET is read-only, also for stale and expired bookings', () => {
  it('list, read, options, proposal view and D3 write nothing; the stale row stays pending in the database', async () => {
    app();
    const { proposalId, bookingId } = pathB.venueAccepted(t);
    counterProposal(t.store, { actorId: 'p-chen', proposalId, input: { expectedRevision: 1, priceFen: 9500 }, now: NOW });
    const li = await actingAs(t, 'p-li-daughter');
    const chen = await actingAs(t, 'p-chen');
    for (const now of [NOW, at('2026-12-22T09:00')]) {
      t.set(now);
      for (const [c, path] of [
        [li, '/api/bookings'],
        [li, `/api/bookings/${bookingId}`],
        [li, `/api/proposals/${proposalId}/booking-options`],
        [li, `/api/proposals/${proposalId}`],
        [chen, `/api/bookings/${bookingId}`],
        [chen, `/api/bookings/${bookingId}/meeting-detail`],
      ] as const) {
        await noWrite(t, () => c.get(path));
      }
      // AUTH-M07-B2 (OD-B2-1, setup only): forward-only sequence (G2); the projection is still checked at NOW.
      if (now === NOW) expect((await json(await li.get(`/api/bookings/${bookingId}`))).body).toMatchObject({ status: 'pending', sub_stage: 'stale', actions_allowed: [] });
    }
    expect(t.store.db.prepare('SELECT status FROM bookings WHERE id = ?').get(bookingId)).toEqual({ status: 'pending' });
    void book;
  });
});
