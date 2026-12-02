// M08 Batch 2 (AUTH-M08-B2; M08_PLAN.md §C.3, OD-M8-6, §K IC-M8-2): booking-chat authority follows LIVE
// manager authority. A revoked manager loses read, badge, send, replay and report rights at once (REAL M02
// revocation route); generation-B and replacement managers never gain chat access (no A1 extension); an
// unbound legacy requester is never a reader; unselected applicants and unrelated accounts get the
// identical 404. N32, N94–N97, N110–N114. Scratch databases only.
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { afterEach, describe, expect, it } from 'vitest';
import { FIXTURE_ORDER_REFS } from '../../src/domain/fixture.ts';
import { openStore } from '../../src/store/db.ts';
import { bookingThreadFor, createBookingThread, inbox, readThread } from '../../src/store/messaging.ts';
import { createFromOrder } from '../../src/store/proposals.ts';
import { agreedPathB, confirmBooking, KEY2, NOW, PLACES } from '../support/bookings.ts';
import { noWrite, pathA, pathB, revokeLi } from '../support/bookings-http.ts';
import { stripToFixtureV6 } from '../support/fixture-v6.ts';
import { as, get, HANDLE, key, markRead, type MC, thread } from '../support/m08.ts';
import { bt, cleanupApps, distinctRecipient, m8app, notFound, openBT, reauthorize, reportMsg, sendB, sent, threadFor } from '../support/m08-booking.ts';

afterEach(cleanupApps);

/** A confirmed Path B booking with a thread; the manager and the companion have each written once. */
async function managedThread(distinct = false) {
  const t = m8app();
  if (distinct) distinctRecipient(t.store, 'p-community');
  const { bookingId } = pathB.confirmed(t);
  const li = await as(t, 'p-li-daughter');
  const chen = await as(t, 'p-chen');
  const id = await threadFor(li, bookingId);
  const k = key();
  expect((await sendB(li, id, '家属（虚构）', k)).status).toBe(201);
  const fromChen = await sent(chen, id, '同学（虚构）');
  return { t, bookingId, id, li, chen, liKey: k, fromChen };
}

async function everyRouteIs404(m: MC, bookingId: string, id: string, messageId: string, replayKey: string) {
  expect(await bt(m, bookingId)).toEqual(notFound(m));
  expect(await openBT(m, bookingId)).toEqual(notFound(m));
  expect(await thread(m, id)).toEqual(notFound(m));
  expect(await sendB(m, id)).toEqual(notFound(m));
  expect(await sendB(m, id, '家属（虚构）', replayKey)).toEqual(notFound(m)); // IC-M8-2: no replay after lost read
  expect(await markRead(m, id, 1)).toEqual(notFound(m));
  expect(await reportMsg(m, id, messageId)).toEqual(notFound(m));
  expect(JSON.stringify((await get(m, '/inbox')).body)).not.toContain(id);
}

describe('N32 / N95: revocation removes the manager at once', () => {
  it('the revoked manager gets the identical 404 everywhere, no badge and no replay; the companion keeps the history read-only', async () => {
    const x = await managedThread();
    expect((await get(x.li, '/summary')).body).toMatchObject({ unread_total: 1 });
    await revokeLi(x.t);
    await everyRouteIs404(x.li, x.bookingId, x.id, x.fromChen.id, x.liKey);
    expect((await get(x.li, '/summary')).body).toMatchObject({ unread_total: 0 });
    const r = await thread(x.chen, x.id);
    expect(r.status).toBe(200);
    expect(r.body.members).toEqual([{ label: 'companion' }]);
    expect((r.body.messages as { sender_label: string }[]).map((m) => m.sender_label)).toEqual(['family_manager', 'companion']); // history keeps its role label
    expect(r.body).toMatchObject({ can_send: false, read_only_reason: 'booking_ended' }); // revocation cancelled the scheduled booking
  });

  it('a distinct account-holding recipient keeps reading after the manager is revoked', async () => {
    const x = await managedThread(true);
    const self = await as(x.t, 'p-community');
    await revokeLi(x.t);
    expect((await thread(self, x.id)).body.members).toEqual([{ label: 'companion' }, { label: 'recipient' }]);
    await everyRouteIs404(x.li, x.bookingId, x.id, x.fromChen.id, x.liKey);
  });
});

describe('N94 / N96: generation-B and replacement managers gain nothing in chat (no A1 extension, OD-M8-6)', () => {
  it('generation B: the re-authorized manager still reads the booking history (A1 unchanged) but has no chat access', async () => {
    const x = await managedThread();
    await revokeLi(x.t);
    reauthorize(x.t.store, 'p-li-daughter');
    expect((await x.li.c.get(`/api/bookings/${x.bookingId}`)).status).toBe(200); // the accepted A1 booking read
    await everyRouteIs404(x.li, x.bookingId, x.id, x.fromChen.id, x.liKey);
  });

  it('a replacement manager for the same recipient never reads the earlier booking chat', async () => {
    const x = await managedThread();
    await revokeLi(x.t);
    reauthorize(x.t.store, 'p-wang', 'ma-li-9');
    const wang = await as(x.t, 'p-wang');
    await everyRouteIs404(wang, x.bookingId, x.id, x.fromChen.id, key());
  });
});

describe('unselected and unrelated accounts', () => {
  it('an unselected applicant to the same order and every unrelated persona get the identical 404', async () => {
    const t = m8app();
    const applied = createFromOrder(t.store, { actorId: 'p-zhou', ref: FIXTURE_ORDER_REFS['o-wang-1']!, input: { startLocal: '2026-12-19T10:00', durationMin: 120, priceFen: 8000 }, now: NOW });
    expect(applied.ok).toBe(true);
    const { bookingId } = pathA.confirmed(t);
    const wang = await as(t, 'p-wang');
    const id = await threadFor(wang, bookingId);
    const m = await sent(wang, id);
    for (const p of ['p-zhou', 'p-community', 'p-moderator', 'p-li-daughter']) await everyRouteIs404(await as(t, p), bookingId, id, m.id, key());
  });

  it('a pending Path B booking: revocation voids it and removes the manager; nothing is created by reading', async () => {
    const t = m8app();
    const { bookingId } = pathB.pending(t);
    const li = await as(t, 'p-li-daughter');
    const chen = await as(t, 'p-chen');
    const id = await threadFor(li, bookingId);
    await revokeLi(t);
    expect(await bt(li, bookingId)).toEqual(notFound(li));
    expect(await noWrite(t, () => bt(chen, bookingId))).toEqual({ status: 200, body: { viewer: HANDLE['p-chen'], thread_id: id, can_send: false, read_only_reason: 'booking_ended' } });
  });
});

describe('N95: an unbound legacy requester (v6 → v7 back-fill) is never a reader', () => {
  it('a binding back-filled as unbound: the manager has no chat access; the companion reads and may create', () => {
    const dir = mkdtempSync(join(tmpdir(), 'gx-m08-unbound-'));
    try {
      const s0 = openStore(dir);
      const b = confirmBooking(s0, agreedPathB(s0), PLACES.homeLi, KEY2);
      s0.close();
      const file = join(dir, 'demo.sqlite');
      stripToFixtureV6(file);
      // The accepted M07 technique: no authorization interval covers the booking's creation → unbound.
      const raw = new DatabaseSync(file, { enableForeignKeyConstraints: true });
      raw.prepare("UPDATE manager_authorizations SET effective_at = '2026-12-31T00:00:00.000Z' WHERE id = 'ma-li-1'").run();
      raw.close();
      const s = openStore(dir); // upgrade v6 → v7 → v8
      try {
        expect(s.db.prepare('SELECT relation FROM booking_authority WHERE booking_id = ?').get(b.id)).toEqual({ relation: 'unbound' });
        const now = new Date('2026-12-02T00:00:00Z');
        expect(bookingThreadFor(s, 'p-li-daughter', b.id, now)).toBeUndefined();
        expect(createBookingThread({ store: s, caller: 'p-li-daughter', now }, b.id, () => ({ ok: true }))).toEqual({ ok: false, error: 'not_found' });
        expect(bookingThreadFor(s, 'p-chen', b.id, now)).toMatchObject({ thread_id: null });
        const c = createBookingThread({ store: s, caller: 'p-chen', now }, b.id, () => ({ ok: true }));
        expect(c).toMatchObject({ ok: true, created: true });
        const id = (c as { threadId: string }).threadId;
        expect(readThread(s, 'p-chen', id, { limit: 30 }, now)!.members).toEqual([{ label: 'companion' }]);
        expect(readThread(s, 'p-li-daughter', id, { limit: 30 }, now)).toBeUndefined();
        expect(inbox(s, 'p-li-daughter', now).conversations.some((x) => x.thread_id === id)).toBe(false);
      } finally {
        s.close();
      }
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
