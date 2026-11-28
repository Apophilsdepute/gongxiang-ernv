// M06 T2: OD-M6-9 Option B through the REAL M02 revocation route (M06_PLAN.md §7; F1, F3).
// Revoking 李女士 (manager of accountless 李奶奶) also ends her bookings and live proposals for
// that recipient, phase-aware, inside the existing M02 transaction. Scratch databases only.
import { afterEach, describe, expect, it } from 'vitest';
import { createFromProfile, orderReservedLive } from '../../src/store/proposals.ts';
import { listLedger, meetingDetail, recordConsentOps } from '../../src/store/bookings.ts';
import { makeTestApp, TEST_PASSCODE } from '../support/app.ts';
import {
  acceptVenue,
  agreedPathB,
  at,
  book,
  CHEN_PROFILE,
  confirmBooking,
  consent,
  fresh,
  NOW,
  OPS,
  PLACES,
  reagree,
} from '../support/bookings.ts';
import { client } from '../support/client.ts';

let t: ReturnType<typeof makeTestApp>;
let clock = NOW.getTime();
afterEach(() => t?.cleanup());
const setup = () => {
  clock = NOW.getTime();
  t = makeTestApp({}, { now: () => clock });
  return t.store;
};

async function revokeLiManager(nowMs: number) {
  clock = nowMs;
  const c = client(t.app);
  expect((await c.post('/api/ops/login', { passcode: TEST_PASSCODE })).status).toBe(200);
  expect((await c.post('/api/ops/recipient-confirmation/open')).status).toBe(200);
  const res = await c.post('/api/ops/recipient-confirmation', { authorizationId: 'ma-li-1', decision: 'revoke' });
  return { status: res.status, body: await res.json() };
}
const opsOf = (op: string) => t.store.auditEvents().filter((e) => e.operation === op).map((e) => JSON.parse(e.detail));

describe('OD-M6-9 Option B: revocation is phase-aware and atomic with the M02 revocation', () => {
  it('T1: before venue acceptance → booking void(manager_authority_revoked), proposal withdrawn by the system', async () => {
    const store = setup();
    const id = agreedPathB(store);
    const b = book(store, id, PLACES.homeLi);
    expect((await revokeLiManager(NOW.getTime())).status).toBe(200);
    expect(fresh(store, b.id)).toMatchObject({ status: 'void', end_reason: 'manager_authority_revoked' });
    expect(store.getProposal(id)).toMatchObject({ status: 'withdrawn', reserved: 0, agreed_revision: null });
    expect(opsOf('proposal_withdrawn').at(-1)).toMatchObject({ proposal_id: id, by: 'system', reason: 'manager_authority_revoked' });
  });

  it('T2: after the recipient’s grant (awaiting payment) → void; no ledger row; the consent row is kept', async () => {
    const store = setup();
    const id = agreedPathB(store);
    const b = book(store, id, PLACES.homeLi);
    acceptVenue(store, b.id);
    consent(store, b.id, 'grant');
    await revokeLiManager(NOW.getTime());
    expect(fresh(store, b.id)).toMatchObject({ status: 'void', end_reason: 'manager_authority_revoked' });
    expect(listLedger(store, b.id)).toEqual([]);
    expect(store.db.prepare('SELECT count(*) AS n FROM visit_consents WHERE booking_id = ?').get(b.id)).toEqual({ n: 1 });
  });

  it('T3: a stale booking is voided with its true reason; the open (countered) proposal is withdrawn', async () => {
    const store = setup();
    const id = agreedPathB(store);
    const b = book(store, id, PLACES.homeLi);
    const { counterProposal } = await import('../../src/store/proposals.ts');
    counterProposal(store, { actorId: 'p-chen', proposalId: id, input: { expectedRevision: 1, priceFen: 9500 }, now: NOW });
    await revokeLiManager(NOW.getTime());
    expect(fresh(store, b.id)).toMatchObject({ status: 'void', end_reason: 'terms_changed' });
    expect(store.getProposal(id)!.status).toBe('withdrawn');
  });

  it('T4: an expired pending booking → void(expired); proposal lapsed as expired, not withdrawn', async () => {
    const store = setup();
    const id = agreedPathB(store);
    const b = book(store, id, PLACES.homeLi);
    await revokeLiManager(at('2026-12-21T15:30').getTime());
    expect(fresh(store, b.id)).toMatchObject({ status: 'void', end_reason: 'expired' });
    expect(store.getProposal(id)).toMatchObject({ status: 'lapsed', close_reason: 'expired' });
  });

  it('T5: an already-terminal proposal gets no second transition', async () => {
    const store = setup();
    const id = agreedPathB(store);
    const { withdrawProposal } = await import('../../src/store/proposals.ts');
    withdrawProposal(store, { actorId: 'p-chen', proposalId: id, input: { expectedRevision: 1 }, now: NOW });
    const before = store.getProposal(id);
    const n = opsOf('proposal_withdrawn').length;
    await revokeLiManager(NOW.getTime());
    expect(store.getProposal(id)).toEqual(before);
    expect(opsOf('proposal_withdrawn')).toHaveLength(n);
  });

  it('T6: Path B slot freed; the replacement comes only from a NEW authorized requester (never the companion)', async () => {
    const store = setup();
    agreedPathB(store);
    await revokeLiManager(NOW.getTime());
    const input = { recipientId: 'r-li', category: 'chat', placeType: 'home', areaCode: 'bj-xicheng', startLocal: '2026-12-22T15:00', durationMin: 90, priceFen: 9000 };
    // The revoked manager can act for no recipient any more (accepted M05 refusal order: 403 first).
    expect(createFromProfile(store, { actorId: 'p-li-daughter', profileId: CHEN_PROFILE, input, now: NOW })).toMatchObject({ ok: false, error: 'requester_not_eligible' });
    expect(createFromProfile(store, { actorId: 'p-chen', profileId: CHEN_PROFILE, input, now: NOW })).toMatchObject({ ok: false });
    // A newly activated manager (simulated recipient confirmation) may create the replacement.
    store.transaction(() => {
      store.insertManagerAuth({ id: 'ma-li-2', recipient_id: 'r-li', manager_account_id: 'p-wang', status: 'active', origin: 'demo_simulation', created_at: 'x', effective_at: 'x', revoked_at: null });
    });
    expect(createFromProfile(store, { actorId: 'p-wang', profileId: CHEN_PROFILE, input, now: NOW }).ok).toBe(true);
  });

  it('T7: Path A — a revoked requester’s order is NOT re-listed (unchanged isListable)', async () => {
    const store = setup();
    // o-li-1 (published, home, Xicheng) belongs to 李女士; 小陈 applies; she accepts.
    const { createFromOrder, acceptProposal } = await import('../../src/store/proposals.ts');
    const { FIXTURE_ORDER_REFS } = await import('../../src/domain/fixture.ts');
    const { isDiscoverableTo } = await import('../../src/domain/discovery.ts');
    const c = createFromOrder(store, { actorId: 'p-chen', ref: FIXTURE_ORDER_REFS['o-li-1']!, input: { startLocal: '2026-12-21T14:30', durationMin: 90, priceFen: 6000 }, now: NOW });
    if (!c.ok) throw new Error(JSON.stringify(c));
    acceptProposal(store, { actorId: 'p-li-daughter', proposalId: c.proposal.id, input: { expectedRevision: 1 }, now: NOW });
    expect(orderReservedLive(store, 'o-li-1', NOW)).toBe(true);
    await revokeLiManager(NOW.getTime());
    expect(store.getProposal(c.proposal.id)).toMatchObject({ status: 'withdrawn', reserved: 0 });
    expect(orderReservedLive(store, 'o-li-1', NOW)).toBe(false);
    const order = store.getOrder('o-li-1')!;
    const ctx = { order, requester: store.getAccountState(order.requester_account_id), recipient: store.getRecipient('r-li'), auths: store.listManagerAuths(), now: NOW, reserved: false };
    expect(isDiscoverableTo(store.getAccountState('p-zhou')!, ctx)).toBe(false);
  });

  it('T8: confirmed before the start → one release to the original payer, cancelled, proposal withdrawn, D3 gone', async () => {
    const store = setup();
    const id = agreedPathB(store);
    const b = confirmBooking(store, id, PLACES.homeLi);
    expect(meetingDetail(store, { actorId: 'p-chen', bookingId: b.id, now: NOW }).ok).toBe(true);
    await revokeLiManager(NOW.getTime());
    expect(fresh(store, b.id)).toMatchObject({ status: 'cancelled', end_reason: 'manager_authority_revoked' });
    expect(listLedger(store, b.id).map((x) => [x.kind, x.amount_fen, x.payer_account_id])).toEqual([
      ['charge', 9000, 'p-li-daughter'],
      ['release', 9000, 'p-li-daughter'],
    ]);
    expect(store.getProposal(id)!.status).toBe('withdrawn');
    expect(meetingDetail(store, { actorId: 'p-chen', bookingId: b.id, now: NOW })).toEqual({ ok: false, error: 'not_found' });
  });

  // AUTH-M07-B2 (OD-B2-2; superseded by OD-M7-23 / DV-6), expectation-only. Original title:
  // "T9: confirmed, revoked inside the visit window → no booking or ledger write; D3 suspended; OPS withdrawal still works".
  it('T9: confirmed, revoked inside the visit window → M07: visit closed/authority_revoked with release; booking row unchanged; D3 suspended; OPS withdrawal now visit_started', async () => {
    const store = setup();
    const id = agreedPathB(store);
    const b = confirmBooking(store, id, PLACES.homeLi);
    const inWindow = at('2026-12-21T15:30');
    await revokeLiManager(inWindow.getTime());
    expect(fresh(store, b.id)).toMatchObject({ status: 'confirmed', version: b.version });
    expect(listLedger(store, b.id).map((x) => x.kind)).toEqual(['charge', 'release']);
    expect(store.db.prepare('SELECT state, close_reason, version FROM visits WHERE booking_id = ?').get(b.id)).toEqual({ state: 'closed', close_reason: 'authority_revoked', version: 1 });
    expect(opsOf('booking_authority_lapsed')).toEqual([{ booking_id: b.id, phase: 'in_window' }]);
    expect(store.getProposal(id)).toMatchObject({ status: 'lapsed', close_reason: 'expired' });
    expect(meetingDetail(store, { actorId: 'p-chen', bookingId: b.id, now: inWindow })).toEqual({ ok: false, error: 'not_found' });
    const w = recordConsentOps(store, { ...OPS, input: { bookingId: b.id, expectedVersion: b.version, decision: 'withdraw' }, now: inWindow });
    expect(w).toEqual({ ok: false, error: 'visit_started' });
    expect(listLedger(store, b.id).map((x) => x.kind)).toEqual(['charge', 'release']);
  });

  // AUTH-M07-B2 (OD-B2-2; superseded by OD-M7-23 / DV-6), expectation-only. Original title:
  // "T9b: revoked after the scheduled end → no write, no release; held charge left for M07; withdrawal refused".
  it('T9b: revoked after the scheduled end → M07: visit closed/authority_revoked with release; booking row unchanged; withdrawal refused', async () => {
    const store = setup();
    const id = agreedPathB(store);
    const b = confirmBooking(store, id, PLACES.homeLi);
    const after = at('2026-12-21T17:00');
    await revokeLiManager(after.getTime());
    expect(fresh(store, b.id).status).toBe('confirmed');
    expect(listLedger(store, b.id).map((x) => x.kind)).toEqual(['charge', 'release']);
    expect(store.db.prepare('SELECT state, close_reason FROM visits WHERE booking_id = ?').get(b.id)).toEqual({ state: 'closed', close_reason: 'authority_revoked' });
    expect(opsOf('booking_authority_lapsed')).toEqual([{ booking_id: b.id, phase: 'after_end' }]);
    expect(recordConsentOps(store, { ...OPS, input: { bookingId: b.id, expectedVersion: b.version, decision: 'withdraw' }, now: after })).toMatchObject({
      ok: false,
      error: 'visit_window_ended',
    });
  });

  it('T11: an open proposal with no booking is withdrawn too (closes B2-L4)', async () => {
    const store = setup();
    const c = createFromProfile(store, {
      actorId: 'p-li-daughter',
      profileId: CHEN_PROFILE,
      input: { recipientId: 'r-li', category: 'chat', placeType: 'home', areaCode: 'bj-xicheng', startLocal: '2026-12-21T15:00', durationMin: 90, priceFen: 9000 },
      now: NOW,
    });
    if (!c.ok) throw new Error('create');
    await revokeLiManager(NOW.getTime());
    expect(store.getProposal(c.proposal.id)!.status).toBe('withdrawn');
  });

  it('a pending (never active) authorization being revoked touches no booking or proposal', async () => {
    const store = setup();
    const id = agreedPathB(store);
    reagree(store, id, 'p-li-daughter', 'p-chen', { priceFen: 9100 });
    store.transaction(() =>
      store.insertManagerAuth({ id: 'ma-wang-x', recipient_id: 'r-wang', manager_account_id: 'p-li-daughter', status: 'pending', origin: 'demo_simulation', created_at: 'x', effective_at: null, revoked_at: null }),
    );
    clock = NOW.getTime();
    const c = client(t.app);
    await c.post('/api/ops/login', { passcode: TEST_PASSCODE });
    await c.post('/api/ops/recipient-confirmation/open');
    const before = store.getProposal(id);
    expect((await c.post('/api/ops/recipient-confirmation', { authorizationId: 'ma-wang-x', decision: 'revoke' })).status).toBe(200);
    expect(store.getProposal(id)).toEqual(before);
  });
});
