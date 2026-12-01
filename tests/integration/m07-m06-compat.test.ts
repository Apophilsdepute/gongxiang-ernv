// M07 Batch 1 T2 (AUTH-M07-B1; IC-M7-1; DV-8): the accepted M06 write paths under the fixture-v7
// guards. N89 — every M06 path writes EXACTLY the approved M07 record delta (M07_PLAN.md §D.8; void
// paths write no settlement and no cancellation-timing row); N90 — no release can be written without
// its settlement basis; N91 — a fault after the marker rolls the whole M06 operation back. The M06
// outcomes themselves (status, end reason, ledger kinds) are asserted alongside. N88 is the full
// accepted M06 suite running unchanged except DV-5/DV-9 (see M07_BATCH1_REPORT.md). Scratch only.
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { V7_TABLES } from '../../src/domain/fixture.ts';
import { openStore, type Store } from '../../src/store/db.ts';
import { applyManagerRevocationInTx, cancelBooking, createBooking, decideVenue, listLedger, recordConsentSelf } from '../../src/store/bookings.ts';
import { coherenceProblems } from '../../src/store/schema.ts';
import { acceptVenue, agreedPathA, agreedPathB, at, book, cancel, confirmBooking, consent, fresh, KEY2, NOW, pay, PLACES, reagree } from '../support/bookings.ts';

let dir: string;
let store: Store;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'gx-m07-compat-'));
  store = openStore(dir);
});
afterEach(() => {
  store.close();
  rmSync(dir, { recursive: true, force: true });
});

type Rows = Record<string, Record<string, unknown>[]>;
const m07 = (): Rows => store.dumpM07Tables() as unknown as Rows;
/** The M07 rows an operation adds (M07 tables are append-only here; nothing may disappear). */
function delta(fn: () => unknown): Rows {
  const before = m07();
  fn();
  const after = m07();
  const out: Rows = {};
  for (const t of V7_TABLES) {
    const seen = new Set(before[t]!.map((r) => JSON.stringify(r)));
    for (const r of before[t]!) expect(after[t]!.map((x) => JSON.stringify(x)), `${t} row removed`).toContain(JSON.stringify(r));
    const added = after[t]!.filter((r) => !seen.has(JSON.stringify(r)));
    if (added.length > 0) out[t] = added;
  }
  return out;
}
const ok = <T extends { ok: boolean }>(r: T): Extract<T, { ok: true }> => {
  if (!r.ok) throw new Error(JSON.stringify(r));
  return r as Extract<T, { ok: true }>;
};
const revoke = (now: Date) =>
  store.transaction(() => {
    applyManagerRevocationInTx(store, { managerId: 'p-li-daughter', recipientId: 'r-li', now });
    store.setManagerAuthStatus('ma-li-1', 'revoked', now.toISOString());
  });
const kinds = (id: string) => listLedger(store, id).map((x) => x.kind);

describe('N89: exact M07 record delta per accepted M06 path (§D.8)', () => {
  it('createBooking: +1 booking_authority (self for Path A, the active ma-li-1 for Path B), nothing else', () => {
    const pa = agreedPathA(store);
    let id = '';
    const d = delta(() => (id = book(store, pa, PLACES.haidian).id));
    expect(d).toEqual({ booking_authority: [{ booking_id: id, relation: 'self', manager_auth_id: null, source: 'at_creation', bound_at: NOW.toISOString() }] });
    const pb = agreedPathB(store);
    const d2 = delta(() => (id = book(store, pb, PLACES.homeLi).id));
    expect(d2).toEqual({ booking_authority: [{ booking_id: id, relation: 'manager', manager_auth_id: 'ma-li-1', source: 'at_creation', bound_at: NOW.toISOString() }] });
  });
  it('venue accept, consent grant and pay (U1/U2/U4): no M07 row', () => {
    const b = book(store, agreedPathA(store), PLACES.haidian);
    expect(delta(() => acceptVenue(store, b.id))).toEqual({});
    expect(delta(() => ok(consent(store, b.id, 'grant')))).toEqual({});
    expect(delta(() => ok(pay(store, b.id)))).toEqual({});
    expect(fresh(store, b.id).status).toBe('confirmed');
  });
  it('every VOID of a pending booking: no settlement and no timing row', () => {
    // venue declined
    const v1 = book(store, agreedPathB(store), PLACES.homeLi);
    expect(delta(() => ok(decideVenue(store, { actorId: v1.companion_account_id, bookingId: v1.id, input: { expectedVersion: v1.version, decision: 'decline' }, now: NOW })))).toEqual({});
    expect(fresh(store, v1.id)).toMatchObject({ status: 'void', end_reason: 'venue_declined' });
    // consent refused, and consent withdrawn while still pending (Path A, own account)
    const pa = agreedPathA(store);
    const v2 = book(store, pa, PLACES.haidian);
    acceptVenue(store, v2.id);
    expect(delta(() => ok(consent(store, v2.id, 'refuse')))).toEqual({});
    expect(fresh(store, v2.id)).toMatchObject({ status: 'void', end_reason: 'consent_refused' });
  });
  it('void: consent withdrawn while the booking is still pending (OPS channel) — no M07 row', () => {
    const v3 = book(store, agreedPathB(store), PLACES.homeLi);
    acceptVenue(store, v3.id);
    ok(consent(store, v3.id, 'grant'));
    expect(delta(() => ok(consent(store, v3.id, 'withdraw')))).toEqual({});
    expect(fresh(store, v3.id)).toMatchObject({ status: 'void', end_reason: 'consent_withdrawn' });
  });
  it('void: party cancellation while pending (requester and companion), stale lazy void, revocation of a pending booking', () => {
    const pb = agreedPathB(store);
    const v1 = book(store, pb, PLACES.homeLi);
    expect(delta(() => ok(cancel(store, v1.id, 'p-li-daughter')))).toEqual({});
    expect(fresh(store, v1.id)).toMatchObject({ status: 'void', end_reason: 'requester_cancelled' });
    const v2 = book(store, pb, PLACES.homeLi);
    expect(delta(() => ok(cancel(store, v2.id, 'p-chen')))).toEqual({});
    expect(fresh(store, v2.id)).toMatchObject({ status: 'void', end_reason: 'companion_cancelled' });
    // stale: the agreed terms change, then a new booking lazily voids the stale one (only the NEW binding appears)
    const pa = agreedPathA(store);
    const stale = book(store, pa, PLACES.haidian);
    reagree(store, pa, 'p-wang', 'p-chen', { startLocal: '2026-12-19T10:00', durationMin: 120, priceFen: 9000 });
    let fresh2 = '';
    const d = delta(() => (fresh2 = ok(createBooking(store, { actorId: 'p-wang', proposalId: pa, input: { expectedRevision: 2, meetingPlaceId: PLACES.haidian }, now: NOW })).booking.id));
    expect(Object.keys(d)).toEqual(['booking_authority']);
    expect(d.booking_authority!.map((r) => r.booking_id)).toEqual([fresh2]);
    expect(fresh(store, stale.id)).toMatchObject({ status: 'void', end_reason: 'terms_changed' });
    // revocation of a pending booking
    const v3 = book(store, pb, PLACES.homeLi);
    expect(delta(() => revoke(NOW))).toEqual({});
    expect(fresh(store, v3.id).status).toBe('void');
  });
  it('party cancellation of a confirmed booking ≥ 24 h before the start: +1 party_cancel_early marker, +1 early timing row', () => {
    const b = confirmBooking(store, agreedPathA(store), PLACES.haidian);
    const d = delta(() => ok(cancel(store, b.id, 'p-wang')));
    expect(d).toEqual({
      visit_settlements: [{ booking_id: b.id, outcome: 'release', basis: 'party_cancel_early', decided_by: 'p-wang', at: NOW.toISOString() }],
      booking_closures: [{ booking_id: b.id, timing: 'early', emergency: 0, by_role: 'requester', at: NOW.toISOString() }],
    });
    expect(fresh(store, b.id)).toMatchObject({ status: 'cancelled', end_reason: 'requester_cancelled' });
    expect(kinds(b.id)).toEqual(['charge', 'release']);
  });
  it('companion cancellation < 24 h before the start: +1 party_cancel_late marker, +1 late timing row', () => {
    const b = confirmBooking(store, agreedPathA(store), PLACES.haidian);
    const late = at('2026-12-19T09:00'); // one hour before the start
    const d = delta(() => ok(cancelBooking(store, { actorId: 'p-chen', bookingId: b.id, input: { expectedVersion: fresh(store, b.id).version }, now: late })));
    expect(d).toEqual({
      visit_settlements: [{ booking_id: b.id, outcome: 'release', basis: 'party_cancel_late', decided_by: 'p-chen', at: late.toISOString() }],
      booking_closures: [{ booking_id: b.id, timing: 'late', emergency: 0, by_role: 'companion', at: late.toISOString() }],
    });
    expect(fresh(store, b.id).end_reason).toBe('companion_cancelled');
  });
  it('code review 1: a party cancellation inside the sub-second window at exactly 24 h succeeds (domain and SQL agree)', () => {
    for (const ms of [1, 500, 999, 1000]) {
      const s = openStore(mkdtempSync(join(tmpdir(), 'gx-m07-edge-')));
      try {
        const b = confirmBooking(s, agreedPathA(s), PLACES.haidian);
        const t = new Date(b.start_min * 60_000 - 24 * 3600_000 + ms);
        const r = cancelBooking(s, { actorId: 'p-wang', bookingId: b.id, input: { expectedVersion: fresh(s, b.id).version }, now: t });
        expect(r.ok, String(ms)).toBe(true);
        expect((s.db.prepare('SELECT basis FROM visit_settlements WHERE booking_id = ?').get(b.id) as { basis: string }).basis).toBe(ms < 1000 ? 'party_cancel_early' : 'party_cancel_late');
      } finally {
        s.close();
      }
    }
  }, 20_000); // AUTH-M07-B1-CI-1: explicit per-test timeout (Windows runner)
  it('recipient withdrawal of a confirmed booking (before and inside the window): +1 consent_withdrawn_prior marker, NO timing row', () => {
    const b = confirmBooking(store, agreedPathA(store), PLACES.haidian);
    expect(delta(() => ok(consent(store, b.id, 'withdraw')))).toEqual({
      visit_settlements: [{ booking_id: b.id, outcome: 'release', basis: 'consent_withdrawn_prior', decided_by: 'p-wang', at: NOW.toISOString() }],
    });
    expect(fresh(store, b.id)).toMatchObject({ status: 'cancelled', end_reason: 'consent_withdrawn' });
    const c = confirmBooking(store, agreedPathB(store), PLACES.homeLi, KEY2);
    const inWindow = at('2026-12-21T15:10');
    const d = delta(() => ok(consent(store, c.id, 'withdraw', inWindow)));
    expect(d).toEqual({ visit_settlements: [{ booking_id: c.id, outcome: 'release', basis: 'consent_withdrawn_prior', decided_by: 'operator', at: inWindow.toISOString() }] });
  });
  it('revocation before the start of a confirmed booking: +1 authority_revoked_prestart marker, NO timing row', () => {
    const b = confirmBooking(store, agreedPathB(store), PLACES.homeLi, KEY2);
    expect(delta(() => revoke(NOW))).toEqual({
      visit_settlements: [{ booking_id: b.id, outcome: 'release', basis: 'authority_revoked_prestart', decided_by: 'system', at: NOW.toISOString() }],
    });
    expect(fresh(store, b.id)).toMatchObject({ status: 'cancelled', end_reason: 'manager_authority_revoked' });
  });
  it('revocation inside or after the window keeps the accepted M06 behaviour in Batch 1: audit only, no M07 row', () => {
    const b = confirmBooking(store, agreedPathB(store), PLACES.homeLi, KEY2);
    const audits = store.auditEvents().length;
    expect(delta(() => revoke(at('2026-12-21T15:10')))).toEqual({});
    expect(fresh(store, b.id).status).toBe('confirmed');
    expect(kinds(b.id)).toEqual(['charge']);
    expect(store.auditEvents().slice(audits).map((e) => e.operation)).toContain('booking_authority_lapsed');
    expect(coherenceProblems(store.db)).toEqual([]);
  }, 20_000); // AUTH-M07-B1-CI-1: explicit per-test timeout (Windows runner)
});

describe('N90: no release without its settlement basis', () => {
  const src = (f: string) => readFileSync(join(process.cwd(), 'src/store', f), 'utf8');
  it('insertLedger is the only application writer of mock_ledger_entries, and every release call names its basis', () => {
    for (const f of readdirSync(join(process.cwd(), 'src/store')).filter((x) => x.endsWith('.ts'))) {
      const text = src(f);
      const writes = (text.match(/insertRow\(store, 'mock_ledger_entries'/g) ?? []).length;
      expect(writes, f).toBe(f === 'bookings.ts' ? 1 : 0);
      if (f !== 'schema.ts') expect(text.includes('INSERT INTO mock_ledger_entries'), f).toBe(false);
    }
    const bookings = src('bookings.ts');
    const releaseCalls = bookings.match(/insertLedger\([^;]*'release'[^;]*\);/g) ?? [];
    expect(releaseCalls).toHaveLength(3); // withdrawal, party cancel, revocation
    for (const c of releaseCalls) expect(c).toMatch(/'release', null, [^,]+, \{ basis: preVisitBasisFor\([^)]+\), decidedBy: [^}]+\}\);$/);
    expect(bookings).toContain("if (!settlement) throw new Error('insertLedger: a release requires its settlement basis');");
  });
});

describe('N91: a fault after the marker and release rolls the whole M06 operation back', () => {
  const boom = () => {
    throw new Error('injected fault');
  };
  it('party cancellation: no marker, no release, no timing row; the booking stays confirmed', () => {
    const b = confirmBooking(store, agreedPathA(store), PLACES.haidian);
    const before = m07();
    expect(() => cancelBooking(store, { actorId: 'p-wang', bookingId: b.id, input: { expectedVersion: fresh(store, b.id).version }, now: NOW, hooks: { afterReleaseInsert: boom } })).toThrow(/injected fault/);
    expect(m07()).toEqual(before);
    expect(fresh(store, b.id).status).toBe('confirmed');
    expect(kinds(b.id)).toEqual(['charge']);
  });
  it('recipient withdrawal: no marker, no release; the booking stays confirmed', () => {
    const b = confirmBooking(store, agreedPathA(store), PLACES.haidian);
    const before = m07();
    expect(() =>
      recordConsentSelf(store, { actorId: 'p-wang', bookingId: b.id, input: { expectedVersion: fresh(store, b.id).version, decision: 'withdraw' }, now: NOW, hooks: { afterReleaseInsert: boom } }),
    ).toThrow(/injected fault/);
    expect(m07()).toEqual(before);
    expect(fresh(store, b.id).status).toBe('confirmed');
  });
  it('revocation (inside the M02 transaction): the whole revocation rolls back, marker included', () => {
    const b = confirmBooking(store, agreedPathB(store), PLACES.homeLi, KEY2);
    const before = m07();
    expect(() =>
      store.transaction(() => {
        applyManagerRevocationInTx(store, { managerId: 'p-li-daughter', recipientId: 'r-li', now: NOW, hooks: { afterStep: (s) => (s === 'cancels' ? boom() : undefined) } });
      }),
    ).toThrow(/injected fault/);
    expect(m07()).toEqual(before);
    expect(fresh(store, b.id).status).toBe('confirmed');
    expect(store.listManagerAuths().find((m) => m.id === 'ma-li-1')!.status).toBe('active');
  });
});
