// M06 Batch 2 T4 (R3, F-A1): role-aware actions_allowed. For every scenario × actor, each
// ADVERTISED action, executed on a fresh copy of that unchanged state with suitable valid input,
// succeeds; every NOT-advertised new transition is refused and writes nothing. The C1 idempotent
// replay of a confirmed payment is not a new action: it is not advertised yet answers 200 with no
// state change (FC-B2-2). OPS decisions are advertised only in the neutral OPS list. Scratch only.
import { afterEach, describe, expect, it } from 'vitest';
import { BOOKING_ACTIONS, type BookingActionName } from '../../src/domain/booking.ts';
import { at, cancel, KEY, KEY2 } from '../support/bookings.ts';
import { actingAs, type C, json, makeBookingApp, noWrite, opsContext, pathA, pathB, restrict, revokeLi, snap, type T, uuid, versionOf } from '../support/bookings-http.ts';

const opened: T[] = [];
afterEach(() => {
  for (const x of opened.splice(0)) x.cleanup();
});
type Ids = { proposalId: string; bookingId: string };
type Scenario = { name: string; build: (t: T) => Ids | Promise<Ids>; actors: string[] };

const SCENARIOS: Scenario[] = [
  { name: 'B pending', build: pathB.pending, actors: ['p-li-daughter', 'p-chen', 'p-zhou', 'p-wang'] },
  { name: 'B venue accepted', build: pathB.venueAccepted, actors: ['p-li-daughter', 'p-chen', 'p-zhou'] },
  { name: 'B granted', build: pathB.granted, actors: ['p-li-daughter', 'p-chen', 'p-zhou'] },
  { name: 'B confirmed', build: pathB.confirmed, actors: ['p-li-daughter', 'p-chen', 'p-zhou'] },
  {
    name: 'B confirmed, in window',
    build: (t) => {
      const x = pathB.confirmed(t);
      t.set(at('2026-12-21T15:30'));
      return x;
    },
    actors: ['p-li-daughter', 'p-chen'],
  },
  {
    name: 'B granted, requester restricted',
    build: (t) => {
      const x = pathB.granted(t);
      restrict(t, 'p-li-daughter');
      return x;
    },
    actors: ['p-li-daughter', 'p-chen'],
  },
  {
    name: 'B pending, companion restricted',
    build: (t) => {
      const x = pathB.pending(t);
      restrict(t, 'p-chen');
      return x;
    },
    actors: ['p-li-daughter', 'p-chen'],
  },
  {
    name: 'B confirmed, manager revoked in window',
    build: async (t) => {
      const x = pathB.confirmed(t);
      t.set(at('2026-12-21T15:30'));
      await revokeLi(t);
      return x;
    },
    actors: ['p-li-daughter', 'p-chen'],
  },
  { name: 'A pending', build: pathA.pending, actors: ['p-wang', 'p-chen', 'p-zhou'] },
  { name: 'A venue accepted', build: pathA.venueAccepted, actors: ['p-wang', 'p-chen'] },
  { name: 'A granted', build: pathA.granted, actors: ['p-wang', 'p-chen'] },
  { name: 'A confirmed', build: pathA.confirmed, actors: ['p-wang', 'p-chen'] },
  {
    name: 'A venue accepted, self-recipient restricted',
    build: (t) => {
      const x = pathA.venueAccepted(t);
      restrict(t, 'p-wang');
      return x;
    },
    actors: ['p-wang', 'p-chen'],
  },
];

async function fresh(s: Scenario, actor: string) {
  const t = makeBookingApp();
  opened.push(t);
  const ids = await s.build(t);
  return { t, ids, c: await actingAs(t, actor) };
}
/** Performs one action with suitable valid input for the CURRENT version (a fresh key for pay). */
function perform(t: T, c: C, bookingId: string, a: BookingActionName, n: number) {
  const v = versionOf(t, bookingId);
  const p = `/api/bookings/${bookingId}`;
  switch (a) {
    case 'venue_accept':
      return c.post(`${p}/venue`, { expectedVersion: v, decision: 'accept' });
    case 'venue_decline':
      return c.post(`${p}/venue`, { expectedVersion: v, decision: 'decline' });
    case 'consent_grant':
      return c.post(`${p}/consent`, { expectedVersion: v, decision: 'grant' });
    case 'consent_refuse':
      return c.post(`${p}/consent`, { expectedVersion: v, decision: 'refuse' });
    case 'consent_withdraw':
      return c.post(`${p}/consent`, { expectedVersion: v, decision: 'withdraw' });
    case 'pay':
      return c.post(`${p}/pay`, { expectedVersion: v, idempotencyKey: uuid(9000 + n) });
    case 'cancel':
      return c.post(`${p}/cancel`, { expectedVersion: v });
  }
}

describe('R3 / F-A1: every advertised action is valid; no unauthorized new transition is advertised or permitted', () => {
  for (const s of SCENARIOS) {
    for (const actor of s.actors) {
      it(`${s.name} — ${actor}`, async () => {
        const probe = await fresh(s, actor);
        const r = await noWrite(probe.t, async () => json(await probe.c.get(`/api/bookings/${probe.ids.bookingId}`)));
        const advertised = (r.status === 200 ? r.body.actions_allowed : []) as BookingActionName[];
        for (const a of advertised) expect(BOOKING_ACTIONS).toContain(a);
        let n = 0;
        for (const a of BOOKING_ACTIONS) {
          const { t, ids, c } = await fresh(s, actor);
          const before = snap(t);
          const res = await perform(t, c, ids.bookingId, a, n++);
          if (advertised.includes(a)) {
            expect(res.status, `${a} advertised but refused: ${await res.clone().text()}`).toBe(200);
          } else {
            expect(res.status, `${a} not advertised but permitted`).toBeGreaterThanOrEqual(400);
            expect(snap(t)).toEqual(before);
          }
        }
      }, 120_000); // builds 8 scratch apps; Windows CI is several times slower
    }
  }

  it('role boundaries: companions never get requester or consent actions; managers never get consent; others get nothing', async () => {
    const roleOf = async (s: Scenario, actor: string) => {
      const { t, ids, c } = await fresh(s, actor);
      void t;
      const r = await json(await c.get(`/api/bookings/${ids.bookingId}`));
      return r.status === 200 ? (r.body.actions_allowed as string[]) : null;
    };
    for (const s of SCENARIOS) {
      for (const actor of s.actors) {
        const acts = await roleOf(s, actor);
        if (actor === 'p-chen') for (const a of acts ?? []) expect(['venue_accept', 'venue_decline', 'cancel'], `${s.name} ${a}`).toContain(a);
        if (actor === 'p-li-daughter') for (const a of acts ?? []) expect(a.startsWith('consent_') || a.startsWith('venue_'), `${s.name} ${a}`).toBe(false);
        if (actor === 'p-zhou' || (actor === 'p-wang' && s.name.startsWith('B'))) expect(acts, `${s.name} ${actor}`).toBeNull();
      }
    }
    // Positive anchors (so an empty list everywhere cannot pass).
    expect(await roleOf(SCENARIOS[0]!, 'p-chen')).toEqual(['venue_accept', 'venue_decline', 'cancel']);
    expect(await roleOf(SCENARIOS[2]!, 'p-li-daughter')).toEqual(['pay', 'cancel']);
    expect(await roleOf(SCENARIOS[9]!, 'p-wang')).toEqual(['consent_grant', 'consent_refuse', 'cancel']);
    expect(await roleOf(SCENARIOS[12]!, 'p-wang')).toEqual(['consent_refuse', 'cancel']);
  }, 240_000); // ~35 scratch apps
});

describe('F-A1 (c)/(d), FC-B2-2: the idempotent replay of a confirmed payment', () => {
  it('authorized payer + original key → 200 with the normal projection and NO state change; a new key → 409', async () => {
    const t = makeBookingApp();
    opened.push(t);
    const { bookingId } = pathB.confirmed(t); // paid with KEY at version 3
    const li = await actingAs(t, 'p-li-daughter');
    const view = await json(await li.get(`/api/bookings/${bookingId}`));
    expect(view.body.actions_allowed).not.toContain('pay');
    const replay = await noWrite(t, async () => json(await li.post(`/api/bookings/${bookingId}/pay`, { expectedVersion: 3, idempotencyKey: KEY })));
    expect(replay).toEqual({ status: 200, body: view.body });
    expect(await noWrite(t, async () => json(await li.post(`/api/bookings/${bookingId}/pay`, { expectedVersion: 4, idempotencyKey: KEY2 })))).toEqual({
      status: 409,
      body: { error: 'already_confirmed' },
    });
  });

  it('the same replay: revoked → 404, restricted → 403, after cancellation → 409 booking_cancelled (all write nothing)', async () => {
    const mk = () => {
      const t = makeBookingApp();
      opened.push(t);
      return { t, ...pathB.confirmed(t) };
    };
    const body = { expectedVersion: 3, idempotencyKey: KEY };
    {
      const { t, bookingId } = mk();
      t.set(at('2026-12-21T15:30')); // in window: the booking stays confirmed after revocation
      await revokeLi(t);
      const li = await actingAs(t, 'p-li-daughter');
      expect(await noWrite(t, async () => json(await li.post(`/api/bookings/${bookingId}/pay`, body)))).toEqual({ status: 404, body: { error: 'not_found' } });
    }
    {
      const { t, bookingId } = mk();
      restrict(t, 'p-li-daughter');
      const li = await actingAs(t, 'p-li-daughter');
      expect(await noWrite(t, async () => json(await li.post(`/api/bookings/${bookingId}/pay`, body)))).toEqual({ status: 403, body: { error: 'requester_not_eligible' } });
    }
    {
      const { t, bookingId } = mk();
      expect(cancel(t.store, bookingId, 'p-chen').ok).toBe(true);
      const li = await actingAs(t, 'p-li-daughter');
      expect(await noWrite(t, async () => json(await li.post(`/api/bookings/${bookingId}/pay`, body)))).toEqual({ status: 409, body: { error: 'booking_cancelled' } });
    }
  }, 60_000);
});

describe('R1: OPS decisions are advertised only in the neutral OPS list, and each advertised one is valid', () => {
  const opsScenarios: Scenario[] = SCENARIOS.filter((s) => s.name.startsWith('B ') && !s.name.includes('revoked'));
  for (const s of opsScenarios) {
    it(`OPS — ${s.name}`, async () => {
      const t0 = makeBookingApp();
      opened.push(t0);
      const ids0 = await s.build(t0);
      const ops0 = await opsContext(t0);
      const items = (await json(await ops0.post('/api/ops/visit-consent/open', {}))).body.items as { booking_id: string; decisions_allowed: string[] }[];
      const advertised = items.find((i) => i.booking_id === ids0.bookingId)?.decisions_allowed ?? [];
      for (const d of ['grant', 'refuse', 'withdraw']) {
        const t = makeBookingApp();
        opened.push(t);
        const ids = await s.build(t);
        const ops = await opsContext(t);
        const before = snap(t);
        const res = await ops.post('/api/ops/visit-consent', { bookingId: ids.bookingId, expectedVersion: versionOf(t, ids.bookingId), decision: d });
        if (advertised.includes(d)) expect(res.status, `${d} advertised but refused`).toBe(200);
        else {
          expect(res.status, `${d} not advertised but permitted`).toBeGreaterThanOrEqual(400);
          expect(snap(t)).toEqual(before);
        }
      }
    }, 120_000);
  }

  it('party views never carry OPS decisions; Path A (own account) never appears in the OPS list', async () => {
    const t = makeBookingApp();
    opened.push(t);
    const a = pathA.venueAccepted(t);
    const b = pathB.venueAccepted(t);
    const li = await actingAs(t, 'p-li-daughter');
    const v = await json(await li.get(`/api/bookings/${b.bookingId}`));
    expect(v.body).not.toHaveProperty('decisions_allowed');
    for (const x of v.body.actions_allowed as string[]) expect(x.startsWith('consent_')).toBe(false);
    const ops = await opsContext(t);
    const items = (await json(await ops.post('/api/ops/visit-consent/open', {}))).body.items as { booking_id: string }[];
    expect(items.map((i) => i.booking_id)).toEqual([b.bookingId]);
    void a;
  });
});
