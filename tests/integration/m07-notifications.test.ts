// M07 Batch 4 (AUTH-M07-B4 §9): GET /api/me/notifications — the acting account's own simulated notices,
// read-only. Session-derived account only; structured fields only; current booking-read eligibility and
// the ORIGINAL-binding restriction for managers (a revoked or replacement manager gains nothing); no
// accountless, OPS-global or moderator-global inbox; persona switching; GET writes nothing (demo_clock
// included). Scratch databases only.
import { afterEach, describe, expect, it } from 'vitest';
import type { BookingRow } from '../../src/domain/booking.ts';
import { getBooking } from '../../src/store/bookings.ts';
import { disputeVisit, revokeAuthorityInTx } from '../../src/store/visits.ts';
import { agreedPathB, confirmBooking, KEY2, PLACES } from '../support/bookings.ts';
import { actingAs, type C, json, makeBookingApp, noWrite, operatorOnly, opsContext, pathA, type T } from '../support/bookings-http.ts';
import { client } from '../support/client.ts';
import { atE, okResult, toAwaiting } from '../support/visits-http.ts';

const opened: T[] = [];
afterEach(() => {
  for (const x of opened.splice(0)) x.cleanup();
});
function app(): T {
  const t = makeBookingApp();
  opened.push(t);
  return t;
}
const LI = 'p-li-daughter';
const inbox = async (c: C) => json(await c.get('/api/me/notifications'));
const items = async (c: C) => ((await inbox(c)).body as { items: { id: string; booking_id: string; type: string; at: string }[] }).items;
const rows = (t: T, accountId: string) => t.store.db.prepare('SELECT id, booking_id, type, at FROM mock_notifications WHERE account_id = ? ORDER BY at DESC, id ASC').all(accountId);

/** Path A (王阿姨 self, companion 晨光) and path B (manager 李女士, accountless 李奶奶), both disputed after check-out. */
function twoVisits(t: T) {
  const a = getBooking(t.store, pathA.confirmed(t).bookingId) as BookingRow;
  const b = confirmBooking(t.store, agreedPathB(t.store), PLACES.homeLi, KEY2);
  toAwaiting(t.store, a);
  okResult(disputeVisit(t.store, { actorId: 'p-wang', bookingId: a.id, input: { expectedVersion: 4, reasonCode: 'other' }, now: atE(a, 10) }));
  toAwaiting(t.store, b);
  t.set(atE(b, 30));
  return { a, b };
}

describe('GET /api/me/notifications: own notices only, structured fields, deterministic order', () => {
  it('each party sees exactly its own eligible notices, newest first; only id, booking_id, type and at', async () => {
    const t = app();
    const { a, b } = twoVisits(t);
    for (const [persona, expected] of [
      ['p-chen', rows(t, 'p-chen')],
      ['p-wang', rows(t, 'p-wang')],
      [LI, rows(t, LI)],
    ] as const) {
      const c = await actingAs(t, persona);
      const r = await noWrite(t, async () => inbox(c));
      expect(r.status).toBe(200);
      const got = (r.body as { items: Record<string, unknown>[]; total: number }).items;
      expect(Object.keys(r.body).sort()).toEqual(['items', 'total']);
      expect((r.body as { total: number }).total).toBe(got.length);
      expect(got.length).toBeGreaterThan(0);
      for (const n of got) expect(Object.keys(n).sort()).toEqual(['at', 'booking_id', 'id', 'type']);
      expect(got).toEqual(expected);
    }
    // each requester only on its own booking (an actor is never notified of its own action)
    expect(new Set((await items(await actingAs(t, 'p-chen'))).map((n) => n.booking_id))).toEqual(new Set((rows(t, 'p-chen') as { booking_id: string }[]).map((n) => n.booking_id)));
    expect(new Set((await items(await actingAs(t, 'p-wang'))).map((n) => n.booking_id))).toEqual(new Set([a.id]));
    expect(new Set((await items(await actingAs(t, LI))).map((n) => n.booking_id))).toEqual(new Set([b.id]));
  });

  it('no session and an OPS-only session → 401 no_persona; any query → 400; nothing is written', async () => {
    const t = app();
    twoVisits(t);
    expect(await noWrite(t, async () => inbox(client(t.app)))).toEqual({ status: 401, body: { error: 'no_persona' } });
    expect(await noWrite(t, async () => inbox(await operatorOnly(t)))).toEqual({ status: 401, body: { error: 'no_persona' } });
    expect(await noWrite(t, async () => inbox(await opsContext(t)))).toEqual({ status: 401, body: { error: 'no_persona' } });
    const chen = await actingAs(t, 'p-chen');
    for (const q of ['?accountId=p-wang', '?limit=5', '?x']) {
      expect(await noWrite(t, async () => json(await chen.get(`/api/me/notifications${q}`)))).toEqual({ status: 400, body: { error: 'invalid_filter', field: 'query' } });
    }
  });

  it('a moderator and an uninvolved account have an empty inbox (no global inbox)', async () => {
    const t = app();
    twoVisits(t);
    for (const persona of ['p-moderator', 'p-zhou']) {
      expect(await noWrite(t, async () => inbox(await actingAs(t, persona)))).toEqual({ status: 200, body: { items: [], total: 0 } });
    }
  });

  it('persona switching on ONE client: each switch shows only the newly acting account\'s notices', async () => {
    const t = app();
    twoVisits(t);
    const c = await actingAs(t, 'p-chen');
    const chen = await items(c);
    expect((await c.post('/api/ops/switch', { personaId: 'p-wang' })).status).toBe(200);
    const wang = await items(c);
    expect(wang).toEqual(rows(t, 'p-wang'));
    expect(wang.some((n) => chen.some((m) => m.id === n.id))).toBe(false);
    expect((await c.post('/api/ops/switch', { personaId: 'p-moderator' })).status).toBe(200);
    expect(await items(c)).toEqual([]);
  });
});

describe('original-binding restriction: a revoked or replacement manager gains no notification access', () => {
  it('after revocation the manager\'s notices for that booking disappear; a re-authorization (generation B) does not bring them back', async () => {
    const t = app();
    const { b } = twoVisits(t);
    const li = await actingAs(t, LI);
    expect((await items(li)).length).toBeGreaterThan(0);
    // revoke ma-li-1 (the booking's original binding) exactly as the M02 route does
    t.store.transaction(() => {
      const r = revokeAuthorityInTx(t.store, { authorizationId: 'ma-li-1', managerId: LI, recipientId: 'r-li', now: atE(b, 40) });
      t.store.setManagerAuthStatus('ma-li-1', 'revoked', r.at.toISOString());
    });
    expect(rows(t, LI).length).toBeGreaterThan(0); // the rows still exist (append-only)
    expect(await noWrite(t, async () => inbox(li))).toEqual({ status: 200, body: { items: [], total: 0 } });
    // generation B: a new active authorization of the same manager (A1: may restore read access)
    t.store.transaction(() =>
      t.store.insertManagerAuth({ id: 'ma-li-2', recipient_id: 'r-li', manager_account_id: LI, status: 'active', origin: 'demo_simulation', created_at: '2026-12-21T09:00:00.000Z', effective_at: '2026-12-21T09:00:00.000Z', revoked_at: null }),
    );
    expect(await noWrite(t, async () => inbox(li))).toEqual({ status: 200, body: { items: [], total: 0 } });
    // the companion's notices on the same booking are unaffected
    expect((await items(await actingAs(t, 'p-chen'))).some((n) => n.booking_id === b.id)).toBe(true);
  });
});
