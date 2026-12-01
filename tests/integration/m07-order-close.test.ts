// M07 Batch 2 CP-2: the system-only order close (§D.6, OD-M7-20) and the requester's own close/edit.
// N64 (as clarified by AUTH-M07-B2 / OD-B2-5), N65, N69 (static + runtime, D-6), N70.
// Scratch databases only.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { Store } from '../../src/store/db.ts';
import { closeOrder, editOrder } from '../../src/store/orders.ts';
import { createFromOrder, lapseUnbookedLiveProposalsForOrderInTx } from '../../src/store/proposals.ts';
import { confirmVisit } from '../../src/store/visits.ts';
import { FIXTURE_ORDER_REFS } from '../../src/domain/fixture.ts';
import { agreedPathA, confirmBooking, KEY, PLACES } from '../support/bookings.ts';
import { atE, coherent, count, okResult, type Scratch, scratchStore, toAwaiting, unchanged } from '../support/visits-http.ts';

let s: Scratch;
afterEach(() => s?.cleanup());

const ORDER = 'o-wang-1';
const orderRow = (store: Store) => ({ ...(store.db.prepare('SELECT * FROM orders WHERE id = ?').get(ORDER) as Record<string, unknown>) });
const proposalRow = (store: Store, id: string) => ({ ...(store.db.prepare('SELECT * FROM proposals WHERE id = ?').get(id) as Record<string, unknown>) });

/** Path A on order o-wang-1, plus a second companion's live proposal (made before the agreement) and an open case. */
function bookedOrder() {
  s = scratchStore();
  const { store } = s;
  const other = createFromOrder(store, { actorId: 'p-zhou', ref: FIXTURE_ORDER_REFS[ORDER]!, input: { startLocal: '2026-12-19T10:00', durationMin: 120, priceFen: 8000 }, now: new Date('2026-12-01T01:00:00Z') });
  const otherId = other.ok ? other.proposal.id : null;
  const proposalId = agreedPathA(store);
  const b = confirmBooking(store, proposalId, PLACES.haidian, KEY);
  // an open moderation case on the order (direct-SQL setup on the scratch database only)
  store.db.prepare("INSERT INTO order_screenings (id, order_id, order_revision, rules_version, outcome, rule_ids, screened_at) VALUES ('os-test-1', ?, 99, 'r1', 'hold_review', '[]', 'x')").run(ORDER);
  store.db.prepare("INSERT INTO moderation_cases (id, order_id, order_revision, screening_id, severity, status) VALUES ('mc-test-1', ?, 99, 'os-test-1', 'review', 'open')").run(ORDER);
  return { store, b, proposalId, otherId };
}

describe('N70: the system close after the visit closes', () => {
  it('closes the order (status, revision + 1, updated_at only), supersedes the open case and leaves the booked proposal byte-identical', () => {
    const { store, b, proposalId, otherId } = bookedOrder();
    expect(otherId).not.toBeNull();
    // §D.6 question resolved: through the application paths no OTHER live proposal can remain on a booked
    // order, because the accepted M05 agreement already lapses them (order_matched).
    expect(store.getProposal(otherId!)).toMatchObject({ status: 'lapsed', close_reason: 'order_matched' });
    const otherBefore = proposalRow(store, otherId!);
    toAwaiting(store, b);
    const before = orderRow(store);
    const booked = proposalRow(store, proposalId);
    const at = atE(b, 30);
    okResult(confirmVisit(store, { actorId: 'p-wang', bookingId: b.id, input: { expectedVersion: 4 }, now: at }));
    const after = orderRow(store);
    expect(after).toEqual({ ...before, status: 'closed', revision: (before.revision as number) + 1, updated_at: at.toISOString() });
    expect(proposalRow(store, proposalId)).toEqual(booked);
    expect(proposalRow(store, otherId!)).toEqual(otherBefore); // not lapsed a second time
    expect(store.getCase('mc-test-1')?.status).toBe('superseded');
    const closes = store.auditEvents().filter((e) => e.operation === 'order_closed_by_system');
    expect(closes).toHaveLength(1);
    expect(JSON.parse(closes[0]!.detail)).toEqual({ order_id: ORDER, revision: (before.revision as number) + 1, from: 'published', booking_id: b.id });
    expect(closes[0]!.actor).toBe('system');
    coherent(store);
  });
});

describe('the system-close lapse helper (§D.6): other live proposals lapse, booked proposals are excluded', () => {
  it('lapses a live unbooked proposal as order_closed and never touches a proposal with a confirmed booking', () => {
    s = scratchStore();
    const { store } = s;
    const live = createFromOrder(store, { actorId: 'p-zhou', ref: FIXTURE_ORDER_REFS['o-li-1']!, input: { startLocal: '2026-12-20T14:30', durationMin: 90, priceFen: 6000 }, now: new Date('2026-12-01T01:00:00Z') });
    if (!live.ok) throw new Error(JSON.stringify(live));
    const at = new Date('2026-12-01T03:00:00Z');
    expect(store.transaction(() => lapseUnbookedLiveProposalsForOrderInTx(store, 'o-li-1', at))).toBe(1);
    expect(store.getProposal(live.proposal.id)).toMatchObject({ status: 'lapsed', close_reason: 'order_closed' });
    const { proposalId } = (() => {
      const id = agreedPathA(store);
      confirmBooking(store, id, PLACES.haidian, KEY);
      return { proposalId: id };
    })();
    const booked = proposalRow(store, proposalId);
    expect(store.getProposal(proposalId)?.status).toBe('agreed'); // live, but booked
    expect(store.transaction(() => lapseUnbookedLiveProposalsForOrderInTx(store, ORDER, at))).toBe(0);
    expect(proposalRow(store, proposalId)).toEqual(booked);
    expect(() => lapseUnbookedLiveProposalsForOrderInTx(store, ORDER, at)).toThrow(/inside the caller's transaction/);
  });
});

describe('N64 (clarified, OD-B2-5) and N65: the requester cannot close or edit a booked order', () => {
  it('while the visit is open → 409 order_booked; after the system close → stale_revision (old revision) or invalid_transition (current); nothing changes', () => {
    const { store, b } = bookedOrder();
    toAwaiting(store, b);
    const rev1 = orderRow(store).revision as number;
    expect(unchanged(s, () => closeOrder(store, { actorId: 'p-wang', orderId: ORDER, input: { expectedRevision: rev1 }, now: atE(b, 10) }))).toEqual({ ok: false, error: 'order_booked' });
    okResult(confirmVisit(store, { actorId: 'p-wang', bookingId: b.id, input: { expectedVersion: 4 }, now: atE(b, 30) }));
    const rev2 = orderRow(store).revision as number;
    expect(rev2).toBe(rev1 + 1);
    const tables = () => ({
      order: orderRow(store),
      proposals: store.db.prepare('SELECT * FROM proposals ORDER BY id').all(),
      cases: store.db.prepare('SELECT * FROM moderation_cases ORDER BY id').all(),
      booking: store.db.prepare('SELECT * FROM bookings WHERE id = ?').get(b.id),
      visit: store.db.prepare('SELECT * FROM visits WHERE booking_id = ?').get(b.id),
      settlements: count(store, 'visit_settlements'),
      ledger: count(store, 'mock_ledger_entries'),
    });
    const t0 = tables();
    expect(unchanged(s, () => closeOrder(store, { actorId: 'p-wang', orderId: ORDER, input: { expectedRevision: rev1 }, now: atE(b, 40) }))).toEqual({ ok: false, error: 'stale_revision' });
    expect(unchanged(s, () => closeOrder(store, { actorId: 'p-wang', orderId: ORDER, input: { expectedRevision: rev2 }, now: atE(b, 40) }))).toEqual({ ok: false, error: 'invalid_transition' });
    // N65: an edit after the system close is refused
    const edit = unchanged(s, () => editOrder(store, { actorId: 'p-wang', orderId: ORDER, input: { expectedRevision: rev2, priceFen: 9000 }, now: atE(b, 40) }));
    expect(edit.ok).toBe(false);
    expect(tables()).toEqual(t0);
  });
});

describe('N69 (D-6): systemCloseOrderForVisitInTx is private, transaction-only and has exactly one caller', () => {
  const src = readFileSync(join(process.cwd(), 'src/store/visits.ts'), 'utf8');
  it('static: not exported; its first statement asserts an open transaction; the only call site is inside closeVisitInTx; no other module names it', () => {
    expect(src).toMatch(/\nfunction systemCloseOrderForVisitInTx\(/);
    expect(src).not.toMatch(/export\s+(function\s+)?systemCloseOrderForVisitInTx|export\s*\{[^}]*systemCloseOrderForVisitInTx/);
    const def = src.indexOf('\nfunction systemCloseOrderForVisitInTx(');
    const body = src.slice(def, src.indexOf('\n}\n', def));
    expect(body.split('\n')[2]).toMatch(/if \(!store\.db\.isTransaction\) throw new Error/);
    const calls = [...src.matchAll(/(?<!function )systemCloseOrderForVisitInTx\(/g)].map((m) => m.index!);
    expect(calls).toHaveLength(1);
    const caller = src.lastIndexOf('\nfunction ', calls[0]!);
    expect(src.slice(caller, caller + 40)).toMatch(/function closeVisitInTx\(/);
    const closeBody = src.slice(caller, src.indexOf('\n}\n', caller));
    expect(closeBody.split('\n')[2]).toMatch(/if \(!store\.db\.isTransaction\) throw new Error/);
    const walk = (d: string): string[] =>
      readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(d, e.name)) : e.name.endsWith('.ts') || e.name.endsWith('.tsx') ? [join(d, e.name)] : []));
    const others = walk(join(process.cwd(), 'src')).filter((f) => !f.endsWith(join('store', 'visits.ts')) && readFileSync(f, 'utf8').includes('systemCloseOrderForVisitInTx'));
    expect(others).toEqual([]);
  });

  it('runtime: the enclosing closing operation, run outside its transaction, refuses at its first in-transaction assertion and writes nothing', () => {
    const { store, b } = bookedOrder();
    toAwaiting(store, b);
    // A store double whose transactionStrict does NOT open a transaction (test-only).
    const outside = Object.create(store, { transactionStrict: { value: <T>(fn: () => T) => fn() } }) as Store;
    expect(store.db.isTransaction).toBe(false);
    expect(() => unchanged(s, () => confirmVisit(outside, { actorId: 'p-wang', bookingId: b.id, input: { expectedVersion: 4 }, now: atE(b, 30) }))).toThrow(/must run inside the caller's transaction/);
    expect(count(store, 'visit_settlements')).toBe(0);
    expect(orderRow(store).status).toBe('published');
    // NOTE (reported separately): this runtime evidence is the closing operation's own refusal; the
    // private helper's identical assertion is verified statically above, not by executing it directly.
  });
});
