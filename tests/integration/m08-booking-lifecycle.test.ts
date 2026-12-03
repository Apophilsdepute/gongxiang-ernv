// M08 Batch 2 (AUTH-M08-B2; M08_PLAN.md §C.3 OD-M8-4/5, §D.4 step 7): the booking-chat phase matrix over the
// ACCEPTED M06/M07 enums (effective_status and sub_stage), driven by the accepted store steps and the
// accepted direct-SQL visit helpers. Sendable: pending (not stale), scheduled, visit_active,
// awaiting_review. Every other phase is read-only with a viewer-visible reason; history stays readable
// for current readers. N33–N35, N98. Scratch databases only.
import { afterEach, describe, expect, it } from 'vitest';
import type { BookingRow } from '../../src/domain/booking.ts';
import { decideVenue } from '../../src/store/bookings.ts';
import { acceptVenue, cancel, consent, fresh } from '../support/bookings.ts';
import { noWrite, pathA, pathB, type T } from '../support/bookings-http.ts';
import { as, HANDLE, key, type MC, thread } from '../support/m08.ts';
import { bt, cleanupApps, m8app, openBT, sendB, sent, threadFor } from '../support/m08-booking.ts';
import { steps, toAwaiting } from '../support/visits-http.ts';
import { advance, settle, toAwaitingReview, toDisputed } from '../support/visits.ts';

afterEach(cleanupApps);

const readOnly = (m: MC, reason: string) => ({ status: 409, body: { error: 'thread_read_only', viewer: m.viewer, reason } });
const viewOf = (t: T, m: MC, bookingId: string) => m.c.get(`/api/bookings/${bookingId}`).then(async (r) => (await r.json()) as { effective_status: string; sub_stage: string | null });

/** A confirmed Path A booking with an open thread and one message from each reader. */
async function confirmedWithHistory(t: T) {
  const { bookingId } = pathA.confirmed(t);
  const wang = await as(t, 'p-wang');
  const chen = await as(t, 'p-chen');
  const id = await threadFor(wang, bookingId);
  await sent(wang, id, '历史一（虚构）');
  await sent(chen, id, '历史二（虚构）');
  return { bookingId, id, wang, chen, b: fresh(t.store, bookingId) as BookingRow };
}

/** The phase as both readers see it, and the send outcome; history is still readable. */
async function expectPhase(t: T, x: Awaited<ReturnType<typeof confirmedWithHistory>>, effective: string, reason: string | null) {
  for (const m of [x.wang, x.chen]) {
    expect((await viewOf(t, m, x.bookingId)).effective_status).toBe(effective);
    const r = await thread(m, x.id);
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ can_send: reason === null, read_only_reason: reason });
    expect((r.body.messages as { body: string }[]).slice(0, 2).map((y) => y.body)).toEqual(['历史一（虚构）', '历史二（虚构）']);
    if (reason === null) expect((await sendB(m, x.id)).status).toBe(201);
    else expect(await noWrite(t, () => sendB(m, x.id))).toEqual(readOnly(m, reason));
  }
}

describe('N98: the real-enum phase matrix', () => {
  it('pending: awaiting_venue, awaiting_consent and awaiting_payment are sendable', async () => {
    const t = m8app();
    const { bookingId } = pathA.pending(t);
    const wang = await as(t, 'p-wang');
    const id = await threadFor(wang, bookingId);
    expect((await viewOf(t, wang, bookingId)).sub_stage).toBe('awaiting_venue');
    expect((await sendB(wang, id)).status).toBe(201);
    acceptVenue(t.store, bookingId);
    expect((await viewOf(t, wang, bookingId)).sub_stage).toBe('awaiting_consent');
    expect((await sendB(wang, id)).status).toBe(201);
    consent(t.store, bookingId, 'grant');
    expect((await viewOf(t, wang, bookingId)).sub_stage).toBe('awaiting_payment');
    expect((await sendB(wang, id)).status).toBe(201);
  });

  it('pending/stale (the start has passed) is read-only: pending_stale; creating then is refused too', async () => {
    const t = m8app();
    const { bookingId } = pathA.pending(t);
    const wang = await as(t, 'p-wang');
    const id = await threadFor(wang, bookingId);
    await sent(wang, id, '历史（虚构）');
    t.set(new Date('2026-12-22T03:00:00Z')); // after both starts (Path A 12-19 10:00, Path B 12-21 15:00)
    expect((await viewOf(t, wang, bookingId)).sub_stage).toBe('stale');
    expect(await noWrite(t, () => sendB(wang, id))).toEqual(readOnly(wang, 'pending_stale'));
    expect((await thread(wang, id)).body.messages).toHaveLength(1);
    const other = pathB.pending(t);
    const li = await as(t, 'p-li-daughter');
    expect(await noWrite(t, () => openBT(li, other.bookingId))).toEqual(readOnly(li, 'pending_stale'));
    expect((await bt(li, other.bookingId)).body).toEqual({ viewer: HANDLE['p-li-daughter'], thread_id: null, can_send: false, read_only_reason: 'pending_stale' });
  });

  it('void (venue declined) is read-only: booking_ended; no thread can be created', async () => {
    const t = m8app();
    const { bookingId } = pathA.pending(t);
    const wang = await as(t, 'p-wang');
    const id = await threadFor(wang, bookingId);
    const b = fresh(t.store, bookingId);
    expect(decideVenue(t.store, { actorId: 'p-chen', bookingId, input: { expectedVersion: b.version, decision: 'decline' }, now: new Date(t.clock.ms) }).ok).toBe(true);
    expect((await viewOf(t, wang, bookingId)).effective_status).toBe('void');
    expect(await noWrite(t, () => sendB(wang, id))).toEqual(readOnly(wang, 'booking_ended'));
    const other = pathB.pending(t);
    const ob = fresh(t.store, other.bookingId);
    decideVenue(t.store, { actorId: 'p-chen', bookingId: other.bookingId, input: { expectedVersion: ob.version, decision: 'decline' }, now: new Date(t.clock.ms) });
    const li = await as(t, 'p-li-daughter');
    expect(await noWrite(t, () => openBT(li, other.bookingId))).toEqual(readOnly(li, 'booking_ended'));
  });

  it('scheduled → visit_active → awaiting_review stay sendable (accepted store steps)', async () => {
    const t = m8app();
    const x = await confirmedWithHistory(t);
    await expectPhase(t, x, 'scheduled', null);
    steps.arrive(t.store, x.b);
    await expectPhase(t, x, 'visit_active', null);
    steps.grant(t.store, x.b);
    steps.checkIn(t.store, x.b);
    await expectPhase(t, x, 'visit_active', null);
    steps.checkOut(t.store, x.b);
    await expectPhase(t, x, 'awaiting_review', null);
  });

  it('cancelled is read-only: booking_ended', async () => {
    const t = m8app();
    const x = await confirmedWithHistory(t);
    expect(cancel(t.store, x.bookingId, 'p-wang').ok).toBe(true);
    await expectPhase(t, x, 'cancelled', 'booking_ended');
  });

  it('disputed and needs_review are read-only: under_review', async () => {
    const t = m8app();
    const x = await confirmedWithHistory(t);
    toDisputed(t.store, x.b);
    await expectPhase(t, x, 'disputed', 'under_review');
    const t2 = m8app();
    const y = await confirmedWithHistory(t2);
    toAwaitingReview(t2.store, y.b);
    advance(t2.store, y.b, 'needs_review', 2000);
    await expectPhase(t2, y, 'needs_review', 'under_review');
  });

  it('closed:* is read-only: booking_closed; history is kept for current readers (OD-M8-5)', async () => {
    const t = m8app();
    const x = await confirmedWithHistory(t);
    toAwaiting(t.store, x.b);
    settle(t.store, x.b, 'requester_confirmed', 2000);
    expect((await viewOf(t, x.wang, x.bookingId)).effective_status).toMatch(/^closed:/);
    await expectPhase(t, x, (await viewOf(t, x.wang, x.bookingId)).effective_status, 'booking_closed');
  });

  it('an exact replay still answers 200 in a read-only phase (IC-M8-2); a new key is refused', async () => {
    const t = m8app();
    const { bookingId } = pathA.confirmed(t);
    const wang = await as(t, 'p-wang');
    const id = await threadFor(wang, bookingId);
    const k = key();
    expect((await sendB(wang, id, '重放（虚构）', k)).status).toBe(201);
    cancel(t.store, bookingId, 'p-wang');
    expect((await noWrite(t, () => sendB(wang, id, '重放（虚构）', k))).status).toBe(200);
    expect((await sendB(wang, id, '重放（虚构）')).body).toMatchObject({ error: 'thread_read_only', reason: 'booking_ended' });
  });
});
