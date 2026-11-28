// M06 Batch 2 T4: projections, leak scans, read access separate from D3 (R2) and the requester-only
// F02 booking summary (R5, B2-Q1 Option A). Scratch databases only.
import { afterEach, describe, expect, it } from 'vitest';
import { BOOKING_SUMMARY_KEYS, type BookingRow, selectSummaryBooking } from '../../src/domain/booking.ts';
import { v6MeetingPlaces } from '../../src/domain/fixture.ts';
import type { ProposalRow } from '../../src/domain/negotiation.ts';
import { counterProposal } from '../../src/store/proposals.ts';
import { acceptVenue, at, book, cancel, consent, KEY, NOW, PLACES, reagree } from '../support/bookings.ts';
import { actingAs, type C, json, makeBookingApp, noWrite, opsContext, pathA, pathB, restrict, revokeLi, type T } from '../support/bookings-http.ts';

let t: T;
afterEach(() => {
  t?.cleanup();
  t = undefined as unknown as T;
});
const app = () => (t = makeBookingApp());

/** Every identifying string a companion must not see before confirmation (and never outside D3). */
const IDENTITIES = ['李奶奶', '王阿姨', '李女士', 'p-li-daughter', 'p-li-recipient', 'p-wang', 'r-li', 'r-wang'];
const places = v6MeetingPlaces();
const PARTY_LABELS = places.filter((m) => m.kind === 'home').flatMap((m) => [m.label_party_zh, m.label_party_en]);
const D3_TEXTS = places.flatMap((m) => [m.detail_zh, m.detail_en]);
const text = async (c: C, path: string, method: 'GET' | 'POST' = 'GET', body?: unknown) => {
  const r = method === 'GET' ? await c.get(path) : await c.post(path, body);
  return { status: r.status, raw: await r.text() };
};

describe('leak scans (§9.3)', () => {
  it('the companion never sees requester/recipient identity, party labels or D3 text outside the meeting-detail sheet', async () => {
    app();
    const { proposalId, bookingId } = pathB.pending(t);
    const chen = await actingAs(t, 'p-chen');
    const seen: string[] = [];
    const scan = async (path: string, method: 'GET' | 'POST' = 'GET', body?: unknown) => {
      const r = await text(chen, path, method, body);
      seen.push(r.raw);
      return r;
    };
    await scan('/api/bookings');
    await scan(`/api/bookings/${bookingId}`);
    await scan(`/api/proposals/${proposalId}`);
    await scan(`/api/bookings/${bookingId}/venue`, 'POST', { expectedVersion: 1, decision: 'accept' });
    consent(t.store, bookingId, 'grant');
    const li = await actingAs(t, 'p-li-daughter');
    expect((await li.post(`/api/bookings/${bookingId}/pay`, { expectedVersion: 3, idempotencyKey: KEY })).status).toBe(200);
    // After confirmation the booking projection is still identity-free; only D3 carries the name.
    await scan('/api/bookings');
    await scan(`/api/bookings/${bookingId}`);
    for (const raw of seen) {
      for (const s of [...IDENTITIES, ...PARTY_LABELS, ...D3_TEXTS]) expect(raw, s).not.toContain(s);
    }
    const d3 = await text(chen, `/api/bookings/${bookingId}/meeting-detail`);
    expect(d3.status).toBe(200);
    expect(d3.raw).toContain('李奶奶');
    expect(D3_TEXTS.some((s) => d3.raw.includes(s))).toBe(true);
  });

  it('D3 text appears in no other response of any actor; OPS responses carry no amount, price, decline count or account id', async () => {
    app();
    const { proposalId, bookingId } = pathB.confirmed(t);
    const raws: string[] = [];
    for (const p of ['p-li-daughter', 'p-chen', 'p-zhou', 'p-wang']) {
      const c = await actingAs(t, p);
      for (const path of ['/api/bookings', `/api/bookings/${bookingId}`, `/api/proposals/${proposalId}`, `/api/proposals/${proposalId}/booking-options`]) {
        raws.push((await text(c, path)).raw);
      }
    }
    const ops = await opsContext(t);
    const open = await text(ops, '/api/ops/visit-consent/open', 'POST', {});
    raws.push(open.raw);
    for (const raw of raws) for (const s of D3_TEXTS) expect(raw).not.toContain(s);
    expect(open.raw).not.toMatch(/amount|price|fen|decline|p-li-daughter|p-chen|p-wang|account/);
    const w = await text(ops, '/api/ops/visit-consent', 'POST', { bookingId, expectedVersion: 4, decision: 'withdraw' });
    expect(w.status).toBe(200);
    expect(w.raw).not.toMatch(/amount|price|fen|decline|p-li-daughter|p-chen|account/);
    for (const s of D3_TEXTS) expect(w.raw).not.toContain(s);
  });

  it('the companion proposal projection never carries the F02 booking summary', async () => {
    app();
    const { proposalId } = pathB.confirmed(t);
    const chen = await actingAs(t, 'p-chen');
    expect((await json(await chen.get(`/api/proposals/${proposalId}`))).body).not.toHaveProperty('booking');
    const list = (await json(await chen.get('/api/proposals'))).body.items as Record<string, unknown>[];
    for (const v of list) expect(v).not.toHaveProperty('booking');
  });
});

describe('R2: booking read access is separate from D3', () => {
  it('after a cancellation: both parties still read the cancelled booking; D3 is 404; meeting_detail_available is false', async () => {
    app();
    const { bookingId } = pathB.confirmed(t);
    expect(cancel(t.store, bookingId, 'p-chen').ok).toBe(true);
    const chen = await actingAs(t, 'p-chen');
    const li = await actingAs(t, 'p-li-daughter');
    expect((await json(await chen.get(`/api/bookings/${bookingId}`))).body).toMatchObject({ status: 'cancelled', meeting_detail_available: false, actions_allowed: [] });
    expect((await json(await li.get(`/api/bookings/${bookingId}`))).body).toMatchObject({ status: 'cancelled', payment_status: 'released_simulated' });
    expect(await noWrite(t, async () => json(await chen.get(`/api/bookings/${bookingId}/meeting-detail`)))).toEqual({ status: 404, body: { error: 'not_found' } });
  });

  it('a restricted requester keeps read access but loses payment progress (pay not advertised, refused 403)', async () => {
    app();
    const { bookingId } = pathB.granted(t);
    restrict(t, 'p-li-daughter');
    const li = await actingAs(t, 'p-li-daughter');
    const v = await json(await li.get(`/api/bookings/${bookingId}`));
    expect(v).toMatchObject({ status: 200, body: { consent_status: 'granted', actions_allowed: ['cancel'] } });
    expect(await noWrite(t, async () => json(await li.post(`/api/bookings/${bookingId}/pay`, { expectedVersion: 3, idempotencyKey: KEY })))).toEqual({
      status: 403,
      body: { error: 'requester_not_eligible' },
    });
  });

  it('after the scheduled end: the parties still read the booking (phase after_end); D3 is 404', async () => {
    app();
    const { bookingId } = pathB.confirmed(t);
    t.set(at('2026-12-21T16:31'));
    const chen = await actingAs(t, 'p-chen');
    const li = await actingAs(t, 'p-li-daughter');
    expect((await json(await chen.get(`/api/bookings/${bookingId}`))).body).toMatchObject({ status: 'confirmed', phase: 'after_end', meeting_detail_available: false });
    expect((await json(await li.get(`/api/bookings/${bookingId}`))).body).toMatchObject({ phase: 'after_end' });
    expect((await json(await chen.get(`/api/bookings/${bookingId}/meeting-detail`))).status).toBe(404);
  });

  it('the companion never learns WHY the requester side ended a booking: revocation, refusal, withdrawal and requester cancellation look identical', async () => {
    const seen = new Set<unknown>();
    for (const end of ['revoke', 'refuse', 'withdraw', 'requester'] as const) {
      app();
      const { bookingId } = end === 'refuse' ? pathB.venueAccepted(t) : pathB.confirmed(t);
      if (end === 'revoke') await revokeLi(t);
      if (end === 'refuse') consent(t.store, bookingId, 'refuse');
      if (end === 'withdraw') consent(t.store, bookingId, 'withdraw');
      if (end === 'requester') cancel(t.store, bookingId, 'p-li-daughter');
      const chen = await actingAs(t, 'p-chen');
      const body = (await json(await chen.get(`/api/bookings/${bookingId}`))).body;
      expect(body.end_reason, end).toBe('ended_by_requester_side');
      seen.add(body.end_reason);
      // The parties still see the true reason.
      if (end !== 'revoke') {
        const li = await actingAs(t, 'p-li-daughter');
        expect((await json(await li.get(`/api/bookings/${bookingId}`))).body.end_reason).not.toBe('ended_by_requester_side');
      }
      t.cleanup();
      t = undefined as unknown as T;
    }
    expect(seen.size).toBe(1);
    app();
    const { bookingId } = pathB.confirmed(t);
    cancel(t.store, bookingId, 'p-chen');
    const chen = await actingAs(t, 'p-chen');
    expect((await json(await chen.get(`/api/bookings/${bookingId}`))).body.end_reason).toBe('companion_cancelled'); // its own action
  });

  it('a revoked manager loses read access at once (404, absent from the list); the companion keeps the cancelled history', async () => {
    app();
    const { bookingId } = pathB.confirmed(t);
    await revokeLi(t);
    const li = await actingAs(t, 'p-li-daughter');
    expect(await json(await li.get(`/api/bookings/${bookingId}`))).toEqual({ status: 404, body: { error: 'not_found' } });
    expect((await json(await li.get('/api/bookings'))).body.total).toBe(0);
    const chen = await actingAs(t, 'p-chen');
    expect((await json(await chen.get(`/api/bookings/${bookingId}`))).body).toMatchObject({ status: 'cancelled', end_reason: 'ended_by_requester_side' });
    expect((await chen.get(`/api/bookings/${bookingId}/meeting-detail`)).status).toBe(404);
  });

  it('a restricted requester on a confirmed booking suspends D3 while both parties keep reading', async () => {
    app();
    const { bookingId } = pathB.confirmed(t);
    restrict(t, 'p-li-daughter');
    const chen = await actingAs(t, 'p-chen');
    const li = await actingAs(t, 'p-li-daughter');
    expect((await json(await chen.get(`/api/bookings/${bookingId}`))).body).toMatchObject({ status: 'confirmed', meeting_detail_available: false });
    expect((await chen.get(`/api/bookings/${bookingId}/meeting-detail`)).status).toBe(404);
    expect((await json(await li.get(`/api/bookings/${bookingId}`))).body).toMatchObject({ status: 'confirmed', actions_allowed: ['cancel'] });
  });
});

describe('R5: deterministic requester-only F02 summary', () => {
  const summary = async (proposalId: string) => {
    const c = await actingAs(t, t.store.getProposal(proposalId)!.requester_account_id);
    const b = (await json(await c.get(`/api/proposals/${proposalId}`))).body.booking as Record<string, unknown> | null;
    if (b !== null) expect(Object.keys(b).sort()).toEqual([...BOOKING_SUMMARY_KEYS].sort());
    return b;
  };

  it('none → null; pending → awaiting_venue; stale after a counter → the stale row; cancelled → cancelled', async () => {
    app();
    const { proposalId } = pathB.agreed(t);
    expect(await summary(proposalId)).toBeNull();
    const b = book(t.store, proposalId, PLACES.homeLi);
    expect(await summary(proposalId)).toEqual({ id: b.id, status: 'pending', sub_stage: 'awaiting_venue' });
    counterProposal(t.store, { actorId: 'p-chen', proposalId, input: { expectedRevision: 1, priceFen: 9500 }, now: NOW });
    expect(await summary(proposalId)).toEqual({ id: b.id, status: 'pending', sub_stage: 'stale' });
  });

  it('a reschedule shows the new live booking, not the declined one; a cancelled confirmed booking shows cancelled', async () => {
    app();
    const { proposalId } = pathB.agreed(t);
    const first = book(t.store, proposalId, PLACES.homeLi);
    acceptVenue(t.store, first.id);
    consent(t.store, first.id, 'refuse');
    expect(await summary(proposalId)).toEqual({ id: first.id, status: 'void', sub_stage: null });
    reagree(t.store, proposalId, 'p-li-daughter', 'p-chen', { startLocal: '2026-12-22T15:00' });
    const second = book(t.store, proposalId, PLACES.homeLi);
    expect(await summary(proposalId)).toEqual({ id: second.id, status: 'pending', sub_stage: 'awaiting_venue' });

    const { proposalId: p2, bookingId } = pathA.confirmed(t);
    expect(await summary(p2)).toEqual({ id: bookingId, status: 'confirmed', sub_stage: null });
    t.set(at('2026-12-19T10:30')); // the proposal lapses at the start; the booking stays confirmed
    expect(await summary(p2)).toEqual({ id: bookingId, status: 'confirmed', sub_stage: null });
    // AUTH-M07-B2 (OD-B2-1, setup only): the demo clock never reads backwards in one process (G2), so the
    // cancellation part runs in a fresh, identical context at NOW instead of moving back.
    t.cleanup();
    app();
    const again = pathA.confirmed(t);
    expect(await summary(again.proposalId)).toEqual({ id: again.bookingId, status: 'confirmed', sub_stage: null });
    cancel(t.store, again.bookingId, 'p-wang');
    expect(await summary(again.proposalId)).toEqual({ id: again.bookingId, status: 'cancelled', sub_stage: null });
  });

  it('selection order and ties (unit): confirmed > live pending > latest by updated_at, created_at, then id', () => {
    const p = { id: 'ng-1', status: 'agreed', agreed_revision: 2, current_revision: 2 } as unknown as ProposalRow;
    const row = (id: string, o: Partial<BookingRow>) =>
      ({ id, proposal_id: 'ng-1', status: 'void', revision_no: 1, start_min: 99_999_999, updated_at: '2026-12-01T00:00:00.000Z', created_at: '2026-12-01T00:00:00.000Z', ...o }) as BookingRow;
    const now = new Date('2026-12-01T02:00:00Z');
    const a = row('bk-a', {});
    const b = row('bk-b', {});
    expect(selectSummaryBooking([a, b], p, true, now)!.id).toBe('bk-b'); // id DESC on a full tie
    const newer = row('bk-0', { updated_at: '2026-12-01T01:00:00.000Z' });
    expect(selectSummaryBooking([a, b, newer], p, true, now)!.id).toBe('bk-0');
    const live = row('bk-live', { status: 'pending', revision_no: 2 });
    expect(selectSummaryBooking([newer, live], p, true, now)!.id).toBe('bk-live');
    const conf = row('bk-conf', { status: 'confirmed' });
    expect(selectSummaryBooking([live, conf], p, true, now)!.id).toBe('bk-conf');
    expect(selectSummaryBooking([], p, true, now)).toBeUndefined();
  });

  it('the summary GET is read-only', async () => {
    app();
    const { proposalId } = pathB.venueAccepted(t);
    counterProposal(t.store, { actorId: 'p-chen', proposalId, input: { expectedRevision: 1, priceFen: 9500 }, now: NOW });
    const li = await actingAs(t, 'p-li-daughter');
    await noWrite(t, () => li.get(`/api/proposals/${proposalId}`));
    await noWrite(t, () => li.get('/api/proposals'));
  });
});
