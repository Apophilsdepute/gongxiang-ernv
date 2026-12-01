// M07 Batch 2 CP-5: the visit HTTP API (AUTH-M07-B2). Session-derived actors, strict bodies after the
// party check (404 parity), the refusal precedence, per-action statuses, OPS recipient channel and desk,
// the demo clock, the sweep, DV-2 over HTTP, N29, N32, N33, and "every advertised visit action succeeds;
// nothing else is permitted". Scratch databases only.
import { afterEach, describe, expect, it } from 'vitest';
import { COMPANION_BOOKING_VIEW_KEYS, PARTY_BOOKING_VIEW_KEYS } from '../../src/domain/booking.ts';
import { clockState } from '../../src/store/clock.ts';
import { at, NOW } from '../support/bookings.ts';
import { actingAs, type C, json, makeBookingApp, noWrite, operatorOnly, opsContext, pathA, pathB, restrict, type T } from '../support/bookings-http.ts';

const opened: T[] = [];
afterEach(() => {
  for (const x of opened.splice(0)) x.cleanup();
});
function app(): T {
  const t = makeBookingApp();
  opened.push(t);
  return t;
}
const MIN = 60_000;
/** Path B: Mon 2026-12-21 15:00 Beijing (start_min based), 90 min. Path A: Sat 12-19 10:00, 120 min. */
const B_START = at('2026-12-21T15:00');
const A_START = at('2026-12-19T10:00');
const plus = (d: Date, min: number) => new Date(d.getTime() + min * MIN);
const visitVersion = (t: T, id: string) => (t.store.db.prepare('SELECT version FROM visits WHERE booking_id = ?').get(id) as { version: number } | undefined)?.version ?? 0;
const post = (c: C, id: string, action: string, body: unknown) => c.post(`/api/bookings/${id}/visit/${action}`, body);
const v = (t: T, id: string, extra: Record<string, unknown> = {}) => ({ expectedVersion: visitVersion(t, id), ...extra });

describe('normal path over HTTP (path B: accountless recipient via the OPS channel)', () => {
  it('arrive → OPS grant → check-in → check-out → confirm; projections keep the extended allowlists; no-store', async () => {
    const t = app();
    const { bookingId } = pathB.confirmed(t);
    const chen = await actingAs(t, 'p-chen');
    const li = await actingAs(t, 'p-li-daughter');
    t.set(plus(B_START, -10));
    const arrived = await json(await post(chen, bookingId, 'arrive', v(t, bookingId)));
    expect(arrived.status).toBe(200);
    expect(Object.keys(arrived.body).sort()).toEqual([...COMPANION_BOOKING_VIEW_KEYS].sort());
    expect(arrived.body).toMatchObject({ effective_status: 'visit_active', visit: { state: 'arrived', version: 1 } });
    const ops = await opsContext(t);
    const list = await json(await ops.post('/api/ops/arrival-consent/open', {}));
    expect(list.body).toMatchObject({ total: 1, items: [{ booking_id: bookingId, visit_state: 'arrived', channel_actions: ['arrival_grant', 'arrival_refuse', 'stop', 'emergency', 'file_incident'] }] });
    expect(JSON.stringify(list.body)).not.toMatch(/amount|price|detail|李/);
    const g = await json(await ops.post('/api/ops/arrival-consent/decision', { bookingId, expectedVersion: 1, decision: 'grant' }));
    expect(g).toMatchObject({ status: 200, body: { visit_state: 'arrival_confirmed', visit_version: 2 } });
    t.set(plus(B_START, 1));
    expect((await post(chen, bookingId, 'check-in', v(t, bookingId))).status).toBe(200);
    t.set(plus(B_START, 85));
    expect((await post(chen, bookingId, 'check-out', v(t, bookingId))).status).toBe(200);
    t.set(plus(B_START, 100));
    const done = await post(li, bookingId, 'confirm', v(t, bookingId));
    expect(done.headers.get('cache-control')).toBe('no-store');
    const body = (await done.json()) as Record<string, unknown>;
    expect(Object.keys(body).sort()).toEqual([...PARTY_BOOKING_VIEW_KEYS].sort());
    expect(body).toMatchObject({ effective_status: 'closed:completed', money: 'paid_out', status: 'confirmed' });
  });
});

describe('authorization before the body; identical 404s; 401; strict bodies', () => {
  it('non-party, unknown and malformed ids get byte-identical 404 bodies on every visit route, whatever the body; nothing is written', async () => {
    const t = app();
    const { bookingId } = pathA.confirmed(t);
    const zhou = await actingAs(t, 'p-zhou');
    const actions = ['arrive', 'arrival-decision', 'check-in', 'check-out', 'late-check-out', 'confirm', 'dispute', 'stop', 'emergency', 'no-show', 'unavailable', 'incidents'];
    for (const a of actions) {
      for (const id of [bookingId, 'bk-ffffffffffffffff', 'not-an-id']) {
        for (const b of [{ expectedVersion: 0 }, { junk: true }, 'x']) {
          const r = await noWrite(t, async () => json(await post(zhou, id, a, b)));
          expect(r, `${a} ${id}`).toEqual({ status: 404, body: { error: 'not_found' } });
        }
      }
    }
  }, 60_000);

  it('no acting persona → 401; a party with a malformed body → 400 invalid_field (after the party check)', async () => {
    const t = app();
    const { bookingId } = pathA.confirmed(t);
    const anon = await operatorOnly(t);
    expect(await json(await post(anon, bookingId, 'arrive', { expectedVersion: 0 }))).toEqual({ status: 401, body: { error: 'no_persona' } });
    const chen = await actingAs(t, 'p-chen');
    t.set(plus(A_START, -10));
    expect(await noWrite(t, async () => json(await post(chen, bookingId, 'arrive', { expectedVersion: 0, actorId: 'p-wang' })))).toEqual({ status: 400, body: { error: 'invalid_field', field: 'body' } });
    expect(await noWrite(t, async () => json(await post(chen, bookingId, 'arrive', { expectedVersion: '0' })))).toEqual({ status: 400, body: { error: 'invalid_field', field: 'expectedVersion' } });
    const wang = await actingAs(t, 'p-wang');
    expect(await noWrite(t, async () => json(await post(wang, bookingId, 'incidents', { category: 'other', severity: 'routine', blocking: 1 })))).toEqual({ status: 400, body: { error: 'invalid_field', field: 'blocking' } });
  });
});

describe('per-action statuses and precedence', () => {
  it('N33: a restricted requester — confirm → 403 requester_restricted, dispute → 200; START with a restricted requester → 409 requester_restricted', async () => {
    const t = app();
    const { bookingId } = pathA.confirmed(t);
    restrict(t, 'p-wang');
    const chen = await actingAs(t, 'p-chen');
    t.set(plus(A_START, -10));
    expect(await noWrite(t, async () => json(await post(chen, bookingId, 'arrive', v(t, bookingId))))).toEqual({ status: 409, body: { error: 'requester_restricted' } });
    const t2 = app();
    const x = pathA.confirmed(t2);
    const chen2 = await actingAs(t2, 'p-chen');
    const wang2 = await actingAs(t2, 'p-wang');
    t2.set(plus(A_START, -10));
    await post(chen2, x.bookingId, 'arrive', v(t2, x.bookingId));
    await post(wang2, x.bookingId, 'arrival-decision', v(t2, x.bookingId, { decision: 'grant' }));
    t2.set(plus(A_START, 1));
    await post(chen2, x.bookingId, 'check-in', v(t2, x.bookingId));
    t2.set(plus(A_START, 110));
    await post(chen2, x.bookingId, 'check-out', v(t2, x.bookingId));
    restrict(t2, 'p-wang');
    t2.set(plus(A_START, 130));
    expect(await noWrite(t2, async () => json(await post(wang2, x.bookingId, 'confirm', v(t2, x.bookingId))))).toEqual({ status: 403, body: { error: 'requester_restricted' } });
    expect((await post(wang2, x.bookingId, 'dispute', v(t2, x.bookingId, { reasonCode: 'other' }))).status).toBe(200);
  });

  it('N29 over HTTP: the view offered the grant; OPS advances the clock +1 day; the grant fails with the specific time-gate code', async () => {
    const t = app();
    const { bookingId } = pathA.confirmed(t);
    const chen = await actingAs(t, 'p-chen');
    const wang = await actingAs(t, 'p-wang');
    t.set(plus(A_START, -10));
    await post(chen, bookingId, 'arrive', v(t, bookingId));
    const before = await json(await wang.get(`/api/bookings/${bookingId}`));
    expect((before.body.visit as { actions_allowed: string[] }).actions_allowed).toContain('arrival_grant');
    const ops = await operatorOnly(t);
    expect((await ops.post('/api/ops/clock', { advance: '1d' })).status).toBe(200);
    expect(await noWrite(t, async () => json(await post(wang, bookingId, 'arrival-decision', v(t, bookingId, { decision: 'grant' }))))).toEqual({ status: 409, body: { error: 'visit_closeout_pending' } });
  });

  it('N32: the M06 /cancel strict body is unchanged; once a visit row exists /cancel answers 409 visit_started (DV-2)', async () => {
    const t = app();
    const { bookingId } = pathA.confirmed(t);
    const wang = await actingAs(t, 'p-wang');
    const ver = (t.store.db.prepare('SELECT version FROM bookings WHERE id = ?').get(bookingId) as { version: number }).version;
    expect(await noWrite(t, async () => json(await wang.post(`/api/bookings/${bookingId}/cancel`, { expectedVersion: ver, reason: 'x' })))).toEqual({ status: 400, body: { error: 'invalid_field', field: 'body' } });
    const chen = await actingAs(t, 'p-chen');
    t.set(plus(A_START, -20));
    await post(chen, bookingId, 'arrive', v(t, bookingId));
    expect(await noWrite(t, async () => json(await wang.post(`/api/bookings/${bookingId}/cancel`, { expectedVersion: ver })))).toEqual({ status: 409, body: { error: 'visit_started' } });
  });
});

describe('OPS routes: recipient channel (accountless only), desk, clock and sweep', () => {
  it('the recipient channel refuses a recipient with an account (404) and needs its neutral context (409); non-operators get 403', async () => {
    const t = app();
    const { bookingId } = pathA.confirmed(t);
    const ops = await opsContext(t);
    expect(await noWrite(t, async () => json(await ops.post('/api/ops/arrival-consent/stop', { bookingId, expectedVersion: 0 })))).toEqual({ status: 404, body: { error: 'not_found' } });
    const acting = await actingAs(t, 'p-chen'); // an operator acting as a persona is not the neutral context
    expect(await noWrite(t, async () => json(await acting.post('/api/ops/arrival-consent/stop', { bookingId, expectedVersion: 0 })))).toEqual({ status: 409, body: { error: 'confirmation_context_required' } });
    const { client } = await import('../support/client.ts');
    const plain = client(t.app);
    expect((await plain.post('/api/ops/sweep', {})).status).toBe(403);
    expect((await plain.get('/api/ops/clock')).status).toBe(403);
  });

  it('desk V11 for any eligible booking; the clock is forward-only and audited; the sweep accepts {} or {bookingId} and a targeted repeat is a no-op', async () => {
    const t = app();
    const { bookingId } = pathA.confirmed(t);
    const ops = await operatorOnly(t);
    t.set(plus(A_START, 31));
    expect(await json(await ops.post(`/api/ops/visits/${bookingId}/no-show`, { expectedVersion: 0 }))).toMatchObject({ status: 200, body: { effective_status: 'closed:companion_no_show' } });
    const clk = await json(await ops.get('/api/ops/clock'));
    expect(clk.body).toMatchObject({ offset_ms: 0, simulated: false });
    expect(await json(await ops.post('/api/ops/clock', { advance: '15m' }))).toMatchObject({ status: 200, body: { offset_ms: 15 * MIN, simulated: true } });
    expect(await noWrite(t, async () => json(await ops.post('/api/ops/clock', { to: 'S', bookingId })))).toEqual({ status: 409, body: { error: 'clock_not_forward' } });
    expect(await noWrite(t, async () => json(await ops.post('/api/ops/clock', { advance: '2h' })))).toEqual({ status: 400, body: { error: 'invalid_field', field: 'advance' } });
    for (const proto of ['constructor', '__proto__', 'toString']) {
      expect(await noWrite(t, async () => json(await ops.post('/api/ops/clock', { advance: proto })))).toEqual({ status: 400, body: { error: 'invalid_field', field: 'advance' } }); // review L-1
    }
    expect(t.store.auditEvents().filter((e) => e.operation === 'demo_clock_advanced')).toHaveLength(1);
    expect(clockState(t.store).offset_ms).toBe(15 * MIN);
    expect(await json(await ops.post('/api/ops/sweep', {}))).toEqual({ status: 200, body: { results: [], total: 0 } });
    expect(await noWrite(t, async () => json(await ops.post('/api/ops/sweep', { bookingId })))).toEqual({ status: 200, body: { results: [{ booking_id: bookingId, outcome: 'skipped', reason: 'visit_settled' }], total: 1 } });
    void NOW;
  });
});

describe('the M02 revocation route uses one effective time (review Low-3)', () => {
  it('the route audit, the authorization row and the M07 rows carry the same composed time', async () => {
    const t = app();
    const { bookingId } = pathB.confirmed(t);
    t.set(plus(B_START, 10));
    const ops = await operatorOnly(t);
    await ops.post('/api/ops/recipient-confirmation/open', {});
    expect((await ops.post('/api/ops/recipient-confirmation', { authorizationId: 'ma-li-1', decision: 'revoke' })).status).toBe(200);
    const revokedAt = t.store.listManagerAuths().find((a) => a.id === 'ma-li-1')!.revoked_at;
    const auditAt = t.store.auditEvents().filter((e) => e.operation === 'manager_authorization_revoked').map((e) => e.at);
    const settlementAt = (t.store.db.prepare('SELECT at FROM visit_settlements WHERE booking_id = ?').get(bookingId) as { at: string }).at;
    expect(auditAt).toEqual([revokedAt]);
    expect(settlementAt).toBe(revokedAt);
  });
});

describe('every advertised visit action succeeds; every other visit action is refused and writes nothing', () => {
  type Build = (t: T) => Promise<{ bookingId: string }>;
  const SCENARIOS: [string, Build, Date, string[]][] = [
    ['A scheduled, before A', async (t) => pathA.confirmed(t), plus(A_START, -60), ['p-wang', 'p-chen']],
    [
      'A arrived',
      async (t) => {
        const x = pathA.confirmed(t);
        t.set(plus(A_START, -20));
        await post(await actingAs(t, 'p-chen'), x.bookingId, 'arrive', v(t, x.bookingId));
        return x;
      },
      plus(A_START, -15),
      ['p-wang', 'p-chen'],
    ],
    [
      'B awaiting review',
      async (t) => {
        const x = pathB.confirmed(t);
        const chen = await actingAs(t, 'p-chen');
        t.set(plus(B_START, -20));
        await post(chen, x.bookingId, 'arrive', v(t, x.bookingId));
        const ops = await opsContext(t);
        await ops.post('/api/ops/arrival-consent/decision', { bookingId: x.bookingId, expectedVersion: 1, decision: 'grant' });
        t.set(plus(B_START, 1));
        await post(chen, x.bookingId, 'check-in', v(t, x.bookingId));
        t.set(plus(B_START, 80));
        await post(chen, x.bookingId, 'check-out', v(t, x.bookingId));
        return x;
      },
      plus(B_START, 100),
      ['p-li-daughter', 'p-chen'],
    ],
  ];
  const ROUTE: Record<string, [string, Record<string, unknown>]> = {
    arrive: ['arrive', {}],
    arrival_grant: ['arrival-decision', { decision: 'grant' }],
    arrival_refuse: ['arrival-decision', { decision: 'refuse' }],
    check_in: ['check-in', {}],
    check_out: ['check-out', {}],
    late_check_out: ['late-check-out', {}],
    confirm: ['confirm', {}],
    dispute: ['dispute', { reasonCode: 'other' }],
    stop: ['stop', {}],
    emergency: ['emergency', {}],
    no_show: ['no-show', {}],
    recipient_unavailable: ['unavailable', {}],
  };
  for (const [name, build, when, actors] of SCENARIOS) {
    for (const actor of actors) {
      it(`${name} — ${actor}`, async () => {
        const probe = app();
        const x = await build(probe);
        probe.set(when);
        const c = await actingAs(probe, actor);
        const view = await json(await c.get(`/api/bookings/${x.bookingId}`));
        const advertised = ((view.body.visit as { actions_allowed: string[] } | undefined)?.actions_allowed ?? []).filter((a) => a !== 'file_incident');
        for (const [action, [path, extra]] of Object.entries(ROUTE)) {
          const t = app();
          const y = await build(t);
          t.set(when);
          const cc = await actingAs(t, actor);
          if (advertised.includes(action)) {
            const r = await post(cc, y.bookingId, path, v(t, y.bookingId, extra));
            expect(r.status, `${action} advertised but refused: ${await r.clone().text()}`).toBe(200);
          } else {
            const r = await noWrite(t, async () => json(await post(cc, y.bookingId, path, v(t, y.bookingId, extra))));
            expect(r.status, `${action} not advertised but permitted`).toBeGreaterThanOrEqual(400);
          }
        }
      }, 120_000); // builds 13 scratch apps (precedent: bookings-actions)
    }
  }
});
