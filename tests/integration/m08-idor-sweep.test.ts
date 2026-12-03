// M08 Batch 2 (AUTH-M08-B2; M08_PLAN.md §G, §I.2 N60): IDOR sweep over every Batch 2 route × every fixture
// persona × own, foreign, unknown and malformed identifiers. A non-reader gets the identical caller-only 404
// on every thread route and nothing is written; a message must belong to the thread named in the path;
// moderator routes refuse non-moderators before any lookup. Scratch databases only.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { agreedPathB, confirmBooking, KEY2, PLACES } from '../support/bookings.ts';
import { json, noWrite, pathA, type T } from '../support/bookings-http.ts';
import { as, HANDLE, key, type MC, post, SEED } from '../support/m08.ts';
import { cleanupApps, m8app, modClose, modGet, notFound, reportMsg, sent, threadFor } from '../support/m08-booking.ts';

const PERSONAS = ['p-wang', 'p-chen', 'p-zhou', 'p-community', 'p-li-daughter', 'p-moderator'];
const UNKNOWN = { booking: 'bk-0000000000000000', thread: 'th-0000000000000000', message: 'ms-0000000000000000', report: 'mr-0000000000000000' };
const MALFORMED = ['x', '..', '%2e%2e', 'th-', 'TH-0000000000000000', 'th-00000000000000000', "th-0' OR '1'='1"];

let t: T;
let A: { booking: string; thread: string; message: string };
let B: { booking: string; thread: string; message: string; report: string };
const readersOf: Record<string, string[]> = {};

beforeAll(async () => {
  t = m8app();
  const a = pathA.confirmed(t);
  const b = { bookingId: confirmBooking(t.store, agreedPathB(t.store), PLACES.homeLi, KEY2).id }; // a distinct payment key
  const wang = await as(t, 'p-wang');
  const li = await as(t, 'p-li-daughter');
  const chen = await as(t, 'p-chen');
  const ta = await threadFor(wang, a.bookingId);
  const tb = await threadFor(li, b.bookingId);
  const ma = await sent(wang, ta);
  const mb = await sent(li, tb);
  const r = await reportMsg(chen, tb, mb.id);
  A = { booking: a.bookingId, thread: ta, message: ma.id };
  B = { booking: b.bookingId, thread: tb, message: mb.id, report: r.body.report_id as string };
  readersOf[ta] = ['p-wang', 'p-chen'];
  readersOf[tb] = ['p-li-daughter', 'p-chen'];
});
afterAll(cleanupApps);

/** Every Batch 2 thread-scoped route for one (booking, thread, message) target. */
function threadRoutes(m: MC, booking: string, thread: string, message: string): [string, () => Promise<{ status: number; body: Record<string, unknown> }>][] {
  return [
    ['GET booking thread', async () => json(await m.c.get(`/api/messages/bookings/${booking}/thread`))],
    ['POST booking thread', () => post(m, `/bookings/${booking}/thread`)],
    ['GET thread', async () => json(await m.c.get(`/api/messages/threads/${thread}`))],
    ['send', () => post(m, `/threads/${thread}/messages`, { body: '探测（虚构）', client_msg_id: key() })],
    ['read', () => post(m, `/threads/${thread}/read`, { seq: 1 })],
    ['report', () => reportMsg(m, thread, message)],
    ['accept', () => post(m, `/threads/${thread}/accept`, { expected_version: 1 })],
  ];
}

describe('N60: every persona × every Batch 2 route', () => {
  it('non-readers get the identical 404 on every route of both booking threads, and nothing is written', async () => {
    for (const p of PERSONAS) {
      const m = await as(t, p);
      for (const target of [A, B]) {
        if (readersOf[target.thread]!.includes(p)) continue;
        for (const [name, call] of threadRoutes(m, target.booking, target.thread, target.message)) {
          expect(await noWrite(t, call), `${p} ${name}`).toEqual(notFound(m));
        }
      }
    }
  });

  it('readers cannot cross-reference: a message must belong to the thread in the path; foreign and unknown ids are 404', async () => {
    const chen = await as(t, 'p-chen'); // reader of both threads
    expect(await noWrite(t, () => reportMsg(chen, A.thread, B.message))).toEqual(notFound(chen));
    expect(await noWrite(t, () => reportMsg(chen, B.thread, A.message))).toEqual(notFound(chen));
    expect(await noWrite(t, () => reportMsg(chen, SEED.request, B.message))).toEqual(notFound(chen));
    for (const [name, call] of threadRoutes(chen, UNKNOWN.booking, UNKNOWN.thread, UNKNOWN.message)) expect(await noWrite(t, call), name).toEqual(notFound(chen));
    for (const bad of MALFORMED) {
      for (const [name, call] of threadRoutes(chen, encodeURIComponent(bad), encodeURIComponent(bad), encodeURIComponent(bad))) {
        const r = await noWrite(t, call);
        expect([404], `${name} ${bad} ${JSON.stringify(r)}`).toContain(r.status);
      }
    }
  });

  it('a booking id never opens a thread and a thread id never opens a booking', async () => {
    const wang = await as(t, 'p-wang');
    expect(await json(await wang.c.get(`/api/messages/threads/${A.booking}`))).toEqual(notFound(wang));
    expect(await json(await wang.c.get(`/api/messages/bookings/${A.thread}/thread`))).toEqual(notFound(wang));
  });

  it('moderator routes: every non-moderator persona gets 403 not_moderator for own, foreign, unknown and malformed ids; the moderator gets 404 for unknown and malformed', async () => {
    for (const p of PERSONAS.filter((x) => x !== 'p-moderator')) {
      const m = await as(t, p);
      for (const id of [B.report, UNKNOWN.report, 'x']) {
        expect(await modGet(m, id), `${p} ${id}`).toEqual({ status: 403, body: { error: 'not_moderator', viewer: HANDLE[p] } });
        expect(await noWrite(t, () => modClose(m, id)), `${p} ${id}`).toEqual({ status: 403, body: { error: 'not_moderator', viewer: HANDLE[p] } });
      }
    }
    const mod = await as(t, 'p-moderator');
    for (const id of [UNKNOWN.report, 'x', B.message, B.thread]) {
      expect(await modGet(mod, id), id).toEqual({ status: 404, body: { error: 'not_found', viewer: HANDLE['p-moderator'] } });
      expect(await noWrite(t, () => modClose(mod, id)), id).toEqual({ status: 404, body: { error: 'not_found', viewer: HANDLE['p-moderator'] } });
    }
  });
});
