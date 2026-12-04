// M06 T2: the booking engine end to end on a scratch database (M06_PLAN.md §4–§7, §9; C1;
// AUTH-M06-B1 clarifications). Every refusal is checked to leave the database byte-identical
// with an unchanged audit count (BC-2), using a separate read-only connection.
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { checksum } from '../../src/domain/checksum.ts';
import { openStore, type Store } from '../../src/store/db.ts';
import {
  applyManagerRevocationInTx,
  createBooking,
  decideVenue,
  listConsents,
  listLedger,
  meetingDetail,
  payBooking,
  recordConsentOps,
  recordConsentSelf,
} from '../../src/store/bookings.ts';
import {
  acceptVenue,
  agreedPathA,
  agreedPathB,
  at,
  book,
  cancel,
  confirmBooking,
  consent,
  countRows,
  fresh,
  KEY,
  KEY2,
  KEY3,
  NOW,
  OPS,
  pay,
  PLACES,
} from '../support/bookings.ts';
import { acceptProposal, createFromProfile } from '../../src/store/proposals.ts';
import { snapshotOf } from '../support/snapshot.ts';

let dir: string;
let store: Store;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'gx-m06-store-'));
  store = openStore(dir);
});
afterEach(() => {
  store.close();
  rmSync(dir, { recursive: true, force: true });
});

/** Runs `fn`, expects a refusal with `error`, and proves nothing at all was written (BC-2). */
function refusedUnchanged(fn: () => { ok: boolean; error?: string }, error: string) {
  const before = snapshotOf(dir);
  const r = fn();
  expect(r).toMatchObject({ ok: false, error });
  expect(snapshotOf(dir)).toEqual(before);
}

describe('happy paths: both entry paths use the same engine', () => {
  it('Path B (accountless 李奶奶): OPS consent, manager pays, one charge, confirmed', () => {
    const id = agreedPathB(store);
    const b = book(store, id, PLACES.homeLi);
    expect(b).toMatchObject({ status: 'pending', version: 1, consent_seq: 0, amount_fen: 9000, duration_min: 90 });
    acceptVenue(store, b.id);
    const g = consent(store, b.id, 'grant');
    expect(g).toMatchObject({ ok: true, booking: { consent_seq: 1, status: 'pending' } });
    expect(listConsents(store, b.id)).toMatchObject([{ seq: 1, decision: 'grant', method: 'operator_simulation', actor: 'operator' }]);
    const r = pay(store, b.id);
    expect(r).toMatchObject({ ok: true, booking: { status: 'confirmed' } });
    expect(listLedger(store, b.id)).toMatchObject([{ kind: 'charge', amount_fen: 9000, payer_account_id: 'p-li-daughter', idempotency_key: KEY }]);
    const ops = store.auditEvents().filter((e) => e.operation === 'visit_consent_recorded');
    expect(JSON.parse(ops[0]!.detail)).toMatchObject({ simulated_actor: 'recipient_visit_consent_simulation', method: 'operator_simulation' });
  });

  it('Path A (self 王阿姨): own-account consent, self pays, confirmed', () => {
    const id = agreedPathA(store);
    const b = confirmBooking(store, id, PLACES.haidian);
    expect(listConsents(store, b.id)).toMatchObject([{ method: 'self_account', actor: 'p-wang' }]);
    expect(listLedger(store, b.id)).toMatchObject([{ kind: 'charge', payer_account_id: 'p-wang', amount_fen: 8000 }]);
  });

  it('M06 audit events use the injected clock and carry ids/enums only', () => {
    const id = agreedPathB(store);
    confirmBooking(store, id, PLACES.homeLi);
    const m06 = store.auditEvents().filter((e) => /booking|consent|mock_payment/.test(e.operation));
    for (const e of m06) {
      expect(e.at).toBe(NOW.toISOString());
      expect(e.detail).not.toMatch(/虚构|Fictional|李奶奶|王阿姨|[0-9a-f]{8}-[0-9a-f]{4}-4/);
    }
  });
});

describe('create: refusals write nothing', () => {
  it('not_found for non-requesters; 403 for a restricted requester; stale revision; venue mismatches', () => {
    const id = agreedPathB(store);
    const input = { expectedRevision: 1, meetingPlaceId: PLACES.homeLi };
    for (const actorId of ['p-chen', 'p-zhou', 'p-wang', 'p-community', 'p-moderator']) {
      refusedUnchanged(() => createBooking(store, { actorId, proposalId: id, input, now: NOW }), 'not_found');
    }
    refusedUnchanged(() => createBooking(store, { actorId: null, proposalId: id, input, now: NOW }), 'no_persona');
    refusedUnchanged(() => createBooking(store, { actorId: 'p-li-daughter', proposalId: 'ng-ffffffffffffffff', input, now: NOW }), 'not_found');
    refusedUnchanged(() => createBooking(store, { actorId: 'p-li-daughter', proposalId: id, input: { ...input, expectedRevision: 2 }, now: NOW }), 'stale_revision');
    refusedUnchanged(() => createBooking(store, { actorId: 'p-li-daughter', proposalId: id, input: { ...input, extra: 1 }, now: NOW }), 'invalid_field');
    // B4: another recipient's home, or a public venue for a home proposal.
    for (const place of [PLACES.homeWang, PLACES.xicheng, 'mp-ffffffffffffffff']) {
      refusedUnchanged(() => createBooking(store, { actorId: 'p-li-daughter', proposalId: id, input: { ...input, meetingPlaceId: place }, now: NOW }), 'invalid_field');
    }
    store.setAccountStatus({ personaId: 'p-li-daughter', status: 'restricted', reasonCode: 'simulated_risk', since: 'x' });
    refusedUnchanged(() => createBooking(store, { actorId: 'p-li-daughter', proposalId: id, input, now: NOW }), 'requester_not_eligible');
  });

  it('pre-acceptance correction: non-parties get the identical not_found for malformed and valid bodies, existing or not', () => {
    const id = agreedPathB(store);
    const valid = { expectedRevision: 1, meetingPlaceId: PLACES.homeLi };
    const malformed: unknown[] = [null, 'x', [], {}, { ...valid, extra: 1 }, { expectedRevision: 'one', meetingPlaceId: PLACES.homeLi }, { expectedRevision: 1, meetingPlaceId: 'not-a-venue' }];
    const targets = [id, 'ng-ffffffffffffffff', 'not-a-proposal-id'];
    for (const actorId of ['p-chen', 'p-zhou', 'p-wang', 'p-community', 'p-moderator']) {
      for (const proposalId of targets) {
        for (const input of [valid, ...malformed]) {
          const before = snapshotOf(dir);
          expect(createBooking(store, { actorId, proposalId, input, now: NOW })).toEqual({ ok: false, error: 'not_found' });
          expect(snapshotOf(dir)).toEqual(before);
        }
      }
    }
    // The requester on an unknown proposal id: also not_found, never a body error.
    for (const input of malformed) {
      refusedUnchanged(() => createBooking(store, { actorId: 'p-li-daughter', proposalId: 'ng-ffffffffffffffff', input, now: NOW }), 'not_found');
    }
    // A requester who lost authority (revoked manager) is a non-party: not_found for any body.
    store.transaction(() => {
      applyManagerRevocationInTx(store, { managerId: 'p-li-daughter', recipientId: 'r-li', now: NOW });
      store.setManagerAuthStatus('ma-li-1', 'revoked', NOW.toISOString());
    });
    for (const input of [valid, ...malformed]) {
      refusedUnchanged(() => createBooking(store, { actorId: 'p-li-daughter', proposalId: id, input, now: NOW }), 'not_found');
    }
  });

  it('pre-acceptance correction: the authorized requester still gets 400 invalid_field for each malformed body; a restricted one gets 403 first', () => {
    const id = agreedPathB(store);
    for (const [input, field] of [
      [{ expectedRevision: 1, meetingPlaceId: PLACES.homeLi, extra: 1 }, 'body'],
      [{ expectedRevision: 'one', meetingPlaceId: PLACES.homeLi }, 'expectedRevision'],
      [{ expectedRevision: 1, meetingPlaceId: 'not-a-venue' }, 'meetingPlaceId'],
      [null, 'body'],
    ] as const) {
      const before = snapshotOf(dir);
      const r = createBooking(store, { actorId: 'p-li-daughter', proposalId: id, input, now: NOW });
      expect(r).toEqual({ ok: false, error: 'invalid_field', field });
      expect(snapshotOf(dir)).toEqual(before);
    }
    store.setAccountStatus({ personaId: 'p-li-daughter', status: 'restricted', reasonCode: 'simulated_risk', since: 'x' });
    refusedUnchanged(() => createBooking(store, { actorId: 'p-li-daughter', proposalId: id, input: { extra: 1 }, now: NOW }), 'requester_not_eligible');
  });

  it('public venue must be in the proposal area; an open (not agreed) proposal cannot be booked; a live booking blocks a second', () => {
    const id = agreedPathA(store); // public, Haidian
    refusedUnchanged(() => createBooking(store, { actorId: 'p-wang', proposalId: id, input: { expectedRevision: 1, meetingPlaceId: PLACES.dongcheng }, now: NOW }), 'invalid_field');
    const b = book(store, id, PLACES.haidian);
    const r = createBooking(store, { actorId: 'p-wang', proposalId: id, input: { expectedRevision: 1, meetingPlaceId: PLACES.haidian }, now: NOW });
    expect(r).toEqual({ ok: false, error: 'booking_exists', existingId: b.id });
  });

  it('a proposal whose start has passed is booking_unavailable', () => {
    const id = agreedPathA(store);
    refusedUnchanged(
      () => createBooking(store, { actorId: 'p-wang', proposalId: id, input: { expectedRevision: 1, meetingPlaceId: PLACES.haidian }, now: at('2026-12-19T10:00') }),
      'booking_unavailable',
    );
  });
});

describe('venue: only the companion; decline voids; repeat is stale', () => {
  it('requester, other companion, recipient get not_found; decline voids; a new booking may then be created', () => {
    const id = agreedPathB(store);
    const b = book(store, id, PLACES.homeLi);
    for (const actorId of ['p-li-daughter', 'p-zhou', 'p-wang']) {
      refusedUnchanged(() => decideVenue(store, { actorId, bookingId: b.id, input: { expectedVersion: 1, decision: 'accept' }, now: NOW }), 'not_found');
    }
    const d = decideVenue(store, { actorId: 'p-chen', bookingId: b.id, input: { expectedVersion: 1, decision: 'decline' }, now: NOW });
    expect(d).toMatchObject({ ok: true, booking: { status: 'void', end_reason: 'venue_declined' } });
    refusedUnchanged(() => decideVenue(store, { actorId: 'p-chen', bookingId: b.id, input: { expectedVersion: 1, decision: 'accept' }, now: NOW }), 'stale_version');
    expect(book(store, id, PLACES.homeLi).status).toBe('pending'); // venue declines are not recipient declines
  });
});

describe('consent channel (OD-M6-2; channels mutually exclusive per recipient)', () => {
  it('accountless 李奶奶: manager, companion, any persona get not_found on the self route; OPS only', () => {
    const id = agreedPathB(store);
    const b = book(store, id, PLACES.homeLi);
    acceptVenue(store, b.id);
    for (const actorId of ['p-li-daughter', 'p-chen', 'p-wang', 'p-zhou']) {
      refusedUnchanged(() => recordConsentSelf(store, { actorId, bookingId: b.id, input: { expectedVersion: 2, decision: 'grant' }, now: NOW }), 'not_found');
    }
    // OPS while acting as a persona, or not an operator, or demo mode off → refused.
    for (const session of [{ operator: true, actingPersonaId: 'p-li-daughter' }, { operator: false, actingPersonaId: null }, null]) {
      refusedUnchanged(
        () => recordConsentOps(store, { session, config: { demoMode: true }, input: { bookingId: b.id, expectedVersion: 2, decision: 'grant' }, now: NOW }),
        'confirmation_context_required',
      );
    }
    refusedUnchanged(
      () => recordConsentOps(store, { ...OPS, config: { demoMode: false }, input: { bookingId: b.id, expectedVersion: 2, decision: 'grant' }, now: NOW }),
      'confirmation_context_required',
    );
    expect(consent(store, b.id, 'grant').ok).toBe(true);
  });

  it('self 王阿姨: OPS is not_found (her own account is the only channel); consent before venue is refused', () => {
    const id = agreedPathA(store);
    const b = book(store, id, PLACES.haidian);
    refusedUnchanged(() => recordConsentSelf(store, { actorId: 'p-wang', bookingId: b.id, input: { expectedVersion: 1, decision: 'grant' }, now: NOW }), 'venue_not_agreed');
    acceptVenue(store, b.id);
    refusedUnchanged(() => recordConsentOps(store, { ...OPS, input: { bookingId: b.id, expectedVersion: 2, decision: 'grant' }, now: NOW }), 'not_found');
    refusedUnchanged(() => recordConsentSelf(store, { actorId: 'p-chen', bookingId: b.id, input: { expectedVersion: 2, decision: 'grant' }, now: NOW }), 'not_found');
    refusedUnchanged(() => recordConsentSelf(store, { actorId: 'p-wang', bookingId: b.id, input: { expectedVersion: 2, decision: 'grant', method: 'operator_simulation' }, now: NOW }), 'invalid_field');
    expect(consent(store, b.id, 'grant').ok).toBe(true);
    refusedUnchanged(() => recordConsentSelf(store, { actorId: 'p-wang', bookingId: b.id, input: { expectedVersion: 3, decision: 'grant' }, now: NOW }), 'invalid_transition');
  });

  it('a restricted self-recipient may refuse but not grant (OD-M6-18)', () => {
    const id = agreedPathA(store);
    const b = book(store, id, PLACES.haidian);
    acceptVenue(store, b.id);
    store.setAccountStatus({ personaId: 'p-wang', status: 'restricted', reasonCode: 'simulated_risk', since: 'x' });
    refusedUnchanged(() => recordConsentSelf(store, { actorId: 'p-wang', bookingId: b.id, input: { expectedVersion: 2, decision: 'grant' }, now: NOW }), 'recipient_not_eligible');
    expect(recordConsentSelf(store, { actorId: 'p-wang', bookingId: b.id, input: { expectedVersion: 2, decision: 'refuse' }, now: NOW })).toMatchObject({
      ok: true,
      booking: { status: 'void', end_reason: 'consent_refused' },
    });
  });
});

describe('pay (C1): authority before the idempotency key; one charge', () => {
  function granted() {
    const id = agreedPathB(store);
    const b = book(store, id, PLACES.homeLi);
    acceptVenue(store, b.id);
    consent(store, b.id, 'grant');
    return fresh(store, b.id);
  }

  it('not the payer → not_found (also with the original key after confirmation)', () => {
    const b = granted();
    for (const actorId of ['p-chen', 'p-zhou', 'p-wang', 'p-community']) {
      refusedUnchanged(() => payBooking(store, { actorId, bookingId: b.id, input: { expectedVersion: b.version, idempotencyKey: KEY }, now: NOW }), 'not_found');
    }
    expect(pay(store, b.id).ok).toBe(true);
    refusedUnchanged(() => payBooking(store, { actorId: 'p-chen', bookingId: b.id, input: { expectedVersion: 4, idempotencyKey: KEY }, now: NOW }), 'not_found');
  });

  it('pay before consent → consent_required; stale version; malformed key', () => {
    const id = agreedPathB(store);
    const b = book(store, id, PLACES.homeLi);
    acceptVenue(store, b.id);
    refusedUnchanged(() => pay(store, b.id), 'consent_required');
    consent(store, b.id, 'grant');
    refusedUnchanged(() => payBooking(store, { actorId: 'p-li-daughter', bookingId: b.id, input: { expectedVersion: 1, idempotencyKey: KEY }, now: NOW }), 'stale_version');
    refusedUnchanged(() => payBooking(store, { actorId: 'p-li-daughter', bookingId: b.id, input: { expectedVersion: 3, idempotencyKey: 'abc' }, now: NOW }), 'invalid_field');
  });

  it('replay with the original key → 200, ledger unchanged; a different key → already_confirmed', () => {
    const b = granted();
    expect(pay(store, b.id, KEY).ok).toBe(true);
    const before = snapshotOf(dir);
    const r = payBooking(store, { actorId: 'p-li-daughter', bookingId: b.id, input: { expectedVersion: 1, idempotencyKey: KEY }, now: NOW });
    expect(r).toMatchObject({ ok: true, replay: true, booking: { status: 'confirmed' } });
    expect(snapshotOf(dir)).toEqual(before);
    refusedUnchanged(() => pay(store, b.id, KEY2), 'already_confirmed');
    expect(countRows(store, 'mock_ledger_entries', "booking_id = ? AND kind = 'charge'", b.id)).toBe(1);
  });

  it('original key after cancellation → booking_cancelled; after revocation → not_found; while restricted → 403', () => {
    const b = granted();
    pay(store, b.id, KEY);
    store.setAccountStatus({ personaId: 'p-li-daughter', status: 'restricted', reasonCode: 'simulated_risk', since: 'x' });
    refusedUnchanged(() => pay(store, b.id, KEY), 'requester_not_eligible');
    store.setAccountStatus({ personaId: 'p-li-daughter', status: 'active', reasonCode: null, since: 'x' });
    expect(cancel(store, b.id, 'p-li-daughter').ok).toBe(true);
    refusedUnchanged(() => pay(store, b.id, KEY), 'booking_cancelled');
    store.transaction(() => store.setManagerAuthStatus('ma-li-1', 'revoked', 'x'));
    refusedUnchanged(() => pay(store, b.id, KEY), 'not_found');
  });

  it("a key used on another payer's booking → generic idempotency_key_reused (global uniqueness kept)", () => {
    const a = agreedPathA(store);
    const ba = confirmBooking(store, a, PLACES.haidian, KEY);
    const b = granted();
    const r = payBooking(store, { actorId: 'p-li-daughter', bookingId: b.id, input: { expectedVersion: b.version, idempotencyKey: KEY }, now: NOW });
    expect(r).toEqual({ ok: false, error: 'idempotency_key_reused' });
    expect(JSON.stringify(r)).not.toContain(ba.id);
    expect(pay(store, b.id, KEY3).ok).toBe(true);
  });

  it('an injected decline writes nothing; the booking stays payable', () => {
    const b = granted();
    refusedUnchanged(
      () => payBooking(store, { actorId: 'p-li-daughter', bookingId: b.id, input: { expectedVersion: b.version, idempotencyKey: KEY }, now: NOW, adapter: () => 'declined' }),
      'mock_payment_declined',
    );
    expect(pay(store, b.id).ok).toBe(true);
  });

  it('an injected adapter exception rolls back and throws (500 at the route)', () => {
    const b = granted();
    const before = snapshotOf(dir);
    expect(() =>
      payBooking(store, {
        actorId: 'p-li-daughter',
        bookingId: b.id,
        input: { expectedVersion: b.version, idempotencyKey: KEY },
        now: NOW,
        adapter: () => {
          throw new Error('adapter down');
        },
      }),
    ).toThrow(/adapter down/);
    expect(snapshotOf(dir)).toEqual(before);
  });

  it('overlapping confirmed booking for the same companion → schedule_conflict (B14)', () => {
    const a = agreedPathA(store, 'p-chen'); // Sat 12-19 10:00–12:00
    confirmBooking(store, a, PLACES.haidian, KEY);
    // 晨光同学 has weekday availability only; a second Path A booking at the same time needs another order.
    // Same recipient instead: a Path B for 王阿姨 at the same time via 星河同学 (weekend availability).
    const r = store.db.prepare("SELECT id FROM companion_profiles WHERE persona_id = 'p-zhou'").get() as { id: string };
    const c = createFromProfile(store, {
      actorId: 'p-wang',
      profileId: r.id,
      input: { recipientId: 'r-wang', category: 'chat', placeType: 'public', areaCode: 'bj-chaoyang', startLocal: '2026-12-19T11:00', durationMin: 60, priceFen: 5000 },
      now: NOW,
    });
    expect(c.ok).toBe(true);
    const pid = (c as { proposal: { id: string } }).proposal.id;
    acceptProposal(store, { actorId: 'p-zhou', proposalId: pid, input: { expectedRevision: 1 }, now: NOW });
    const b = book(store, pid, PLACES.chaoyang);
    acceptVenue(store, b.id);
    consent(store, b.id, 'grant');
    refusedUnchanged(() => pay(store, b.id, KEY2), 'schedule_conflict');
  });
});

describe('cancel (OD-M6-10/17)', () => {
  it('pending: requester or companion voids; proposal stays agreed', () => {
    const id = agreedPathB(store);
    const b = book(store, id, PLACES.homeLi);
    refusedUnchanged(() => cancel(store, b.id, 'p-zhou'), 'not_found');
    expect(cancel(store, b.id, 'p-chen')).toMatchObject({ ok: true, booking: { status: 'void', end_reason: 'companion_cancelled' } });
    expect(store.getProposal(id)!.status).toBe('agreed');
  });

  it('confirmed before start: one matching release, cancelled, proposal withdrawn by the system', () => {
    const id = agreedPathA(store);
    const b = confirmBooking(store, id, PLACES.haidian);
    expect(cancel(store, b.id, 'p-wang')).toMatchObject({ ok: true, booking: { status: 'cancelled', end_reason: 'requester_cancelled' } });
    expect(listLedger(store, b.id).map((x) => [x.kind, x.amount_fen, x.payer_account_id])).toEqual([
      ['charge', 8000, 'p-wang'],
      ['release', 8000, 'p-wang'],
    ]);
    expect(store.getProposal(id)).toMatchObject({ status: 'withdrawn', reserved: 0 });
  });

  it('confirmed at or after the start: visit_started (M07 owns the lifecycle)', () => {
    const id = agreedPathA(store);
    const b = confirmBooking(store, id, PLACES.haidian);
    refusedUnchanged(() => cancel(store, b.id, 'p-wang', at('2026-12-19T10:00')), 'visit_started');
    refusedUnchanged(() => cancel(store, b.id, 'p-chen', at('2026-12-19T13:00')), 'visit_started');
  });
});

describe('D3 meeting detail gate (OD-M6-7)', () => {
  it('only the confirmed, eligible companion, until the scheduled end; identical not_found otherwise', () => {
    const id = agreedPathB(store);
    const b = book(store, id, PLACES.homeLi);
    acceptVenue(store, b.id);
    consent(store, b.id, 'grant');
    expect(meetingDetail(store, { actorId: 'p-chen', bookingId: b.id, now: NOW })).toEqual({ ok: false, error: 'not_found' }); // before confirmation
    pay(store, b.id);
    const ok = meetingDetail(store, { actorId: 'p-chen', bookingId: b.id, now: NOW });
    expect(ok).toMatchObject({ ok: true, recipient_display_name: '李奶奶' });
    for (const actorId of ['p-li-daughter', 'p-zhou', 'p-wang', 'p-community', 'p-moderator', null]) {
      expect(meetingDetail(store, { actorId, bookingId: b.id, now: NOW }), String(actorId)).toEqual({ ok: false, error: 'not_found' });
    }
    expect(meetingDetail(store, { actorId: 'p-chen', bookingId: b.id, now: at('2026-12-21T16:30') })).toEqual({ ok: false, error: 'not_found' });
    expect(meetingDetail(store, { actorId: 'p-chen', bookingId: b.id, now: at('2026-12-21T16:29') }).ok).toBe(true);
    store.setAccountStatus({ personaId: 'p-chen', status: 'restricted', reasonCode: 'simulated_risk', since: 'x' });
    expect(meetingDetail(store, { actorId: 'p-chen', bookingId: b.id, now: NOW })).toEqual({ ok: false, error: 'not_found' });
    store.setAccountStatus({ personaId: 'p-chen', status: 'active', reasonCode: null, since: 'x' });
    store.setAccountStatus({ personaId: 'p-li-daughter', status: 'restricted', reasonCode: 'simulated_risk', since: 'x' });
    expect(meetingDetail(store, { actorId: 'p-chen', bookingId: b.id, now: NOW })).toEqual({ ok: false, error: 'not_found' }); // derived hold
  });

  it('a cancelled booking’s old link is not_found (P-03)', () => {
    const id = agreedPathA(store);
    const b = confirmBooking(store, id, PLACES.haidian);
    expect(meetingDetail(store, { actorId: 'p-chen', bookingId: b.id, now: NOW }).ok).toBe(true);
    cancel(store, b.id, 'p-chen');
    expect(meetingDetail(store, { actorId: 'p-chen', bookingId: b.id, now: NOW })).toEqual({ ok: false, error: 'not_found' });
  });
});

describe('fixture and reset (PR-044)', () => {
  it('reset clears bookings, consents and ledger and restores the venue catalogue', async () => {
    const { resetToFixture } = await import('../../src/store/reset.ts');
    const { fixtureV6, fixtureV10Core } = await import('../../src/domain/fixture.ts');
    const id = agreedPathB(store);
    confirmBooking(store, id, PLACES.homeLi);
    resetToFixture(store, { actor: 'operator' });
    expect(checksum(store.dumpFixtureTables())).toBe(checksum(fixtureV10Core()));
    for (const t of ['bookings', 'visit_consents', 'mock_ledger_entries']) expect(countRows(store, t), t).toBe(0);
    expect(countRows(store, 'meeting_places')).toBe(7);
  });
});
