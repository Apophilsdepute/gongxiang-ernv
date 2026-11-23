// M06 T2 (Blocker 4, F3, B19): no refusal ever commits; every injected fault after partial work
// restores the database exactly (checksum through a separate connection, audit count included).
// Scratch databases only.
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { openStore, type Store } from '../../src/store/db.ts';
import { applyManagerRevocationInTx, createBooking, payBooking, recordConsentOps, recordConsentSelf } from '../../src/store/bookings.ts';
import { acceptVenue, agreedPathA, agreedPathB, book, confirmBooking, consent, fresh, KEY, NOW, OPS, PLACES, reagree } from '../support/bookings.ts';
import { snapshotOf } from '../support/snapshot.ts';

let dir: string;
let store: Store;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'gx-m06-atom-'));
  store = openStore(dir);
});
afterEach(() => {
  store.close();
  rmSync(dir, { recursive: true, force: true });
});
const boom = () => {
  throw new Error('injected fault');
};
function restoredAfterFault(fn: () => unknown) {
  const before = snapshotOf(dir);
  expect(fn).toThrow(/injected fault/);
  expect(snapshotOf(dir)).toEqual(before);
  expect(store.db.isTransaction).toBe(false);
}

describe('transactionStrict (B19)', () => {
  it('a refusal returned AFTER a write is rolled back', () => {
    const before = snapshotOf(dir);
    const r = store.transactionStrict(() => {
      store.appendAudit({ actor: 'test', operation: 'should_not_persist', detail: '{}' });
      return { ok: false as const, error: 'late_refusal' };
    });
    expect(r).toEqual({ ok: false, error: 'late_refusal' });
    expect(snapshotOf(dir)).toEqual(before);
  });
  it('refuses to nest; applyManagerRevocationInTx refuses to run outside a transaction', () => {
    expect(() => store.transaction(() => store.transactionStrict(() => ({ ok: true })))).toThrow(/refusing to nest/);
    expect(() => applyManagerRevocationInTx(store, { managerId: 'p-li-daughter', recipientId: 'r-li', now: NOW })).toThrow(/inside the caller's transaction/);
  });
  it('source scan: every exported booking entry point uses transactionStrict; the revocation hook never opens a transaction', () => {
    const src = readFileSync(new URL('../../src/store/bookings.ts', import.meta.url), 'utf8');
    for (const fn of ['createBooking', 'decideVenue', 'recordConsentSelf', 'recordConsentOps', 'payBooking', 'cancelBooking']) {
      const body = src.slice(src.indexOf(`export function ${fn}(`));
      expect(body.slice(0, 400), fn).toMatch(/store\.transactionStrict</);
    }
    const hook = src.slice(src.indexOf('export function applyManagerRevocationInTx('));
    expect(hook).not.toMatch(/\.transaction(Strict)?\(/);
  });
});

describe('fault injection: every partial write is rolled back', () => {
  it('create: a fault after the lazy void leaves the stale row pending and no new booking', () => {
    const id = agreedPathB(store);
    const old = book(store, id, PLACES.homeLi);
    reagree(store, id, 'p-li-daughter', 'p-chen', { startLocal: '2026-12-22T15:00' });
    restoredAfterFault(() =>
      createBooking(store, { actorId: 'p-li-daughter', proposalId: id, input: { expectedRevision: 2, meetingPlaceId: PLACES.homeLi }, now: NOW, hooks: { afterLazyVoid: boom } }),
    );
    expect(fresh(store, old.id).status).toBe('pending');
  });

  it('pay: a fault after the charge insert leaves no charge and the booking pending', () => {
    const id = agreedPathB(store);
    const b = book(store, id, PLACES.homeLi);
    acceptVenue(store, b.id);
    consent(store, b.id, 'grant');
    const v = fresh(store, b.id).version;
    restoredAfterFault(() =>
      payBooking(store, { actorId: 'p-li-daughter', bookingId: b.id, input: { expectedVersion: v, idempotencyKey: KEY }, now: NOW, hooks: { afterChargeInsert: boom } }),
    );
    expect(fresh(store, b.id).status).toBe('pending');
  });

  it('withdrawal of a confirmed visit: a fault after the release leaves no release and the booking confirmed', () => {
    const id = agreedPathB(store);
    const b = confirmBooking(store, id, PLACES.homeLi);
    restoredAfterFault(() =>
      recordConsentOps(store, { ...OPS, input: { bookingId: b.id, expectedVersion: b.version, decision: 'withdraw' }, now: NOW, hooks: { afterReleaseInsert: boom } }),
    );
    expect(fresh(store, b.id).status).toBe('confirmed');
  });

  for (const hook of ['afterConsentInsert', 'afterBookingWrite', 'afterProposalWrite'] as const) {
    it(`second recipient decline (Option D layer b): a fault ${hook} restores booking, proposal and reservation`, () => {
      const a = agreedPathA(store); // Path A: the proposal holds the order reservation
      const d1 = book(store, a, PLACES.haidian);
      acceptVenue(store, d1.id);
      consent(store, d1.id, 'refuse');
      reagree(store, a, 'p-wang', 'p-chen', { durationMin: 90 });
      const d2 = book(store, a, PLACES.haidian);
      acceptVenue(store, d2.id);
      const proposalBefore = store.getProposal(a);
      restoredAfterFault(() =>
        recordConsentSelf(store, { actorId: 'p-wang', bookingId: d2.id, input: { expectedVersion: fresh(store, d2.id).version, decision: 'refuse' }, now: NOW, hooks: { [hook]: boom } }),
      );
      expect(store.getProposal(a)).toEqual(proposalBefore);
      expect(fresh(store, d2.id).status).toBe('pending');
    });
  }

  for (const step of ['voids', 'cancels', 'audits', 'proposals', 'authorization'] as const) {
    it(`revocation (F3): a fault after step "${step}" restores the authorization, bookings, ledger, proposals and audit`, () => {
      const id = agreedPathB(store);
      const confirmed = confirmBooking(store, id, PLACES.homeLi);
      const other = agreedPathA(store); // unrelated: must never be touched
      void other;
      restoredAfterFault(() =>
        store.transaction(() => {
          applyManagerRevocationInTx(store, {
            managerId: 'p-li-daughter',
            recipientId: 'r-li',
            now: NOW,
            hooks: { afterStep: (s) => (s === step ? boom() : undefined) },
          });
          // The M02 route's own write follows the hook; a fault after it must also roll back.
          store.setManagerAuthStatus('ma-li-1', 'revoked', NOW.toISOString());
          if (step === 'authorization') boom();
        }),
      );
      expect(store.listManagerAuths().find((x) => x.id === 'ma-li-1')!.status).toBe('active');
      expect(fresh(store, confirmed.id).status).toBe('confirmed');
      expect(store.getProposal(id)!.status).toBe('agreed');
    });
  }
});
