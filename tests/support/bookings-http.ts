// M06 Batch 2 test support: a scratch app with a movable clock, persona/operator clients, the
// BC-2 no-write check over HTTP, and scenario builders that reuse the accepted Batch 1 helpers.
// Scratch databases only; never the owner's data or any Windows install.
import { expect } from 'vitest';
import { makeTestApp, TEST_PASSCODE } from './app.ts';
import { client } from './client.ts';
import { snapshotOf } from './snapshot.ts';
import { acceptVenue, agreedPathA, agreedPathB, book, confirmBooking, consent, NOW, PLACES } from './bookings.ts';

export type C = ReturnType<typeof client>;
export type T = ReturnType<typeof makeTestApp> & { clock: { ms: number }; set: (d: Date) => void };

export function makeBookingApp(): T {
  const clock = { ms: NOW.getTime() };
  const t = makeTestApp({}, { now: () => clock.ms });
  return Object.assign(t, { clock, set: (d: Date) => void (clock.ms = d.getTime()) });
}

export async function actingAs(t: T, personaId: string): Promise<C> {
  const c = client(t.app);
  expect((await c.post('/api/ops/login', { passcode: TEST_PASSCODE })).status).toBe(200);
  expect((await c.post('/api/ops/switch', { personaId })).status).toBe(200);
  return c;
}
export async function operatorOnly(t: T): Promise<C> {
  const c = client(t.app);
  expect((await c.post('/api/ops/login', { passcode: TEST_PASSCODE })).status).toBe(200);
  return c;
}
/** An operator in the neutral visit-consent context (no acting persona). */
export async function opsContext(t: T): Promise<C> {
  const c = await operatorOnly(t);
  expect((await c.post('/api/ops/visit-consent/open', {})).status).toBe(200);
  return c;
}
export const json = async (res: Response) => ({ status: res.status, body: (await res.json()) as Record<string, unknown> });
export const snap = (t: T) => snapshotOf(t.config.dataDir);
/** BC-2 over HTTP: the request writes nothing (independent-connection snapshot + audit). */
export async function noWrite<R>(t: T, fn: () => Promise<R>): Promise<R> {
  const before = snap(t);
  const r = await fn();
  expect(snap(t)).toEqual(before);
  return r;
}

/** Revokes 李女士's authorization for 李奶奶 through the REAL M02 route. */
export async function revokeLi(t: T): Promise<void> {
  const op = await operatorOnly(t);
  expect((await op.post('/api/ops/recipient-confirmation/open', {})).status).toBe(200);
  expect((await op.post('/api/ops/recipient-confirmation', { authorizationId: 'ma-li-1', decision: 'revoke' })).status).toBe(200);
}
export const restrict = (t: T, personaId: string) =>
  t.store.setAccountStatus({ personaId, status: 'restricted', reasonCode: 'simulated_risk', since: 'x' });

/** Path B (accountless 李奶奶, manager 李女士, companion 晨光): booking states. */
export const pathB = {
  agreed: (t: T) => ({ proposalId: agreedPathB(t.store) }),
  pending: (t: T) => {
    const proposalId = agreedPathB(t.store);
    return { proposalId, bookingId: book(t.store, proposalId, PLACES.homeLi).id };
  },
  venueAccepted: (t: T) => {
    const proposalId = agreedPathB(t.store);
    const b = book(t.store, proposalId, PLACES.homeLi);
    acceptVenue(t.store, b.id);
    return { proposalId, bookingId: b.id };
  },
  granted: (t: T) => {
    const proposalId = agreedPathB(t.store);
    const b = book(t.store, proposalId, PLACES.homeLi);
    acceptVenue(t.store, b.id);
    consent(t.store, b.id, 'grant');
    return { proposalId, bookingId: b.id };
  },
  confirmed: (t: T) => {
    const proposalId = agreedPathB(t.store);
    return { proposalId, bookingId: confirmBooking(t.store, proposalId, PLACES.homeLi).id };
  },
};
/** Path A (self 王阿姨 on her order o-wang-1, companion 晨光, public Haidian, Sat 12-19 10:00). */
export const pathA = {
  agreed: (t: T) => ({ proposalId: agreedPathA(t.store) }),
  pending: (t: T) => {
    const proposalId = agreedPathA(t.store);
    return { proposalId, bookingId: book(t.store, proposalId, PLACES.haidian).id };
  },
  venueAccepted: (t: T) => {
    const proposalId = agreedPathA(t.store);
    const b = book(t.store, proposalId, PLACES.haidian);
    acceptVenue(t.store, b.id);
    return { proposalId, bookingId: b.id };
  },
  granted: (t: T) => {
    const proposalId = agreedPathA(t.store);
    const b = book(t.store, proposalId, PLACES.haidian);
    acceptVenue(t.store, b.id);
    consent(t.store, b.id, 'grant');
    return { proposalId, bookingId: b.id };
  },
  confirmed: (t: T) => {
    const proposalId = agreedPathA(t.store);
    return { proposalId, bookingId: confirmBooking(t.store, proposalId, PLACES.haidian).id };
  },
};
export const versionOf = (t: T, bookingId: string) =>
  (t.store.db.prepare('SELECT version FROM bookings WHERE id = ?').get(bookingId) as { version: number }).version;
export const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
