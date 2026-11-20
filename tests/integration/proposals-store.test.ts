// M05 T2: transactional negotiation engine over the real fixture-v5 data (M05_PLAN.md §1.1,
// §3.3–§3.5, §9.2–§9.4; AT-07, AT-14, P-07; OD-M5-3…9, 13, 17, 18; BC-1, BC-2).
// Scratch databases only. Every refused operation is checked to be non-mutating through an
// independent read-only connection snapshot plus audit counts (BC-2).
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { FIXTURE_ORDER_REFS } from '../../src/domain/fixture.ts';
import { capabilitiesOf } from '../../src/domain/verification.ts';
import { openStore, type Store } from '../../src/store/db.ts';
import { closeOrder, editOrder } from '../../src/store/orders.ts';
import {
  acceptProposal,
  counterProposal,
  createFromOrder,
  createFromProfile,
  orderReservedLive,
  type ProposalOpResult,
  rejectProposal,
  withdrawProposal,
} from '../../src/store/proposals.ts';
import { resetToFixture } from '../../src/store/reset.ts';
import { foreignKeyViolations } from '../../src/store/schema.ts';
import { snapshotOf } from '../support/snapshot.ts';

let dir: string;
let store: Store;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'gx-m05-'));
  store = openStore(dir);
});
afterEach(() => {
  store.close();
  rmSync(dir, { recursive: true, force: true });
});

const beijing = (local: string) => new Date(Date.parse(`${local}:00Z`) - 8 * 3_600_000);
const NOW = beijing('2026-12-01T10:00');
const REF = FIXTURE_ORDER_REFS as Record<string, string>;
const zhouProfile = () => store.getCompanionProfileByPersona('p-zhou')!.id;
const chenProfile = () => store.getCompanionProfileByPersona('p-chen')!.id;

const terms = (startLocal: string, durationMin: number, priceFen: number) => ({ startLocal, durationMin, priceFen });
const apply = (actorId: string | null, ref: string, input: unknown, now = NOW) => createFromOrder(store, { actorId, ref, input, now });
const request = (actorId: string | null, profileId: string, input: unknown, now = NOW) => createFromProfile(store, { actorId, profileId, input, now });
const counter = (actorId: string | null, proposalId: string, input: unknown, now = NOW) => counterProposal(store, { actorId, proposalId, input, now });
const accept = (actorId: string | null, proposalId: string, expectedRevision: unknown, now = NOW) =>
  acceptProposal(store, { actorId, proposalId, input: { expectedRevision }, now });
const reject = (actorId: string | null, proposalId: string, expectedRevision: unknown, now = NOW) =>
  rejectProposal(store, { actorId, proposalId, input: { expectedRevision }, now });
const withdraw = (actorId: string | null, proposalId: string, expectedRevision: unknown, now = NOW) =>
  withdrawProposal(store, { actorId, proposalId, input: { expectedRevision }, now });

function ok(r: ProposalOpResult) {
  if (!r.ok) throw new Error(`expected ok, got ${JSON.stringify(r)}`);
  return r.proposal;
}
/** BC-2: the refusal wrote nothing (independent connection snapshot + audit count/max seq). */
function refusedWithoutMutation(fn: () => ProposalOpResult, error: string) {
  const before = snapshotOf(dir);
  const r = fn();
  expect(r).toMatchObject({ ok: false, error });
  expect(snapshotOf(dir)).toEqual(before);
  return r;
}
const accs = (id: string) => store.listAcceptances(id).map((a) => `${a.revision_no}:${a.party}`);
const ops = () => store.auditEvents().map((e) => e.operation);
const restrict = (personaId: string) =>
  store.setAccountStatus({ personaId, status: 'restricted', reasonCode: 'simulated_risk', since: '2026-12-01T00:00:00.000Z' });
const activate = (personaId: string) => store.setAccountStatus({ personaId, status: 'active', reasonCode: null, since: '2026-12-01T00:00:00.000Z' });

describe('AT-07 / AT-14: ¥80 → ¥100, both parties accept the identical revision', () => {
  it('小周 applies to o-wang-1 at ¥80, counters ¥100; a stale accept is refused; accept of rev 2 agrees', () => {
    const p1 = ok(apply('p-zhou', REF['o-wang-1']!, terms('2026-12-19T10:00', 120, 8000)));
    expect(p1).toMatchObject({ origin: 'order', status: 'open', current_revision: 1, reserved: 0, order_id: 'o-wang-1' });
    expect(accs(p1.id)).toEqual(['1:companion']);

    const p2 = ok(counter('p-zhou', p1.id, { expectedRevision: 1, priceFen: 10000 }));
    expect(p2).toMatchObject({ status: 'open', current_revision: 2 });

    refusedWithoutMutation(() => accept('p-wang', p1.id, 1), 'stale_revision');

    const agreed = ok(accept('p-wang', p1.id, 2));
    expect(agreed).toMatchObject({ status: 'agreed', current_revision: 2, agreed_revision: 2, reserved: 1 });
    expect(accs(p1.id)).toEqual(['1:companion', '2:companion', '2:requester']);
    const revs = store.listRevisions(p1.id);
    expect(revs.map((r) => [r.revision_no, r.proposed_by, r.price_fen])).toEqual([
      [1, 'companion', 8000],
      [2, 'companion', 10000],
    ]);
    expect(orderReservedLive(store, 'o-wang-1', NOW)).toBe(true);
    expect(ops()).toEqual(['proposal_created', 'proposal_countered', 'proposal_accepted', 'proposal_agreed']);
    expect(foreignKeyViolations(store.db)).toEqual([]);
  });

  it('repeating an accept of the agreed revision is an idempotent no-op (no row, no audit)', () => {
    const p = ok(apply('p-zhou', REF['o-wang-1']!, terms('2026-12-19T10:00', 120, 8000)));
    ok(accept('p-wang', p.id, 1));
    const before = snapshotOf(dir);
    expect(accept('p-wang', p.id, 1)).toMatchObject({ ok: true, noop: true });
    expect(accept('p-zhou', p.id, 1)).toMatchObject({ ok: true, noop: true });
    expect(snapshotOf(dir)).toEqual(before);
  });
});

describe('convergence: Path B produces an equivalent agreed object (AT-07, PR-008)', () => {
  it('王阿姨 → 星河同学 Sat 12-19 14:00, 120 min, ¥100; 小周 accepts', () => {
    const b = ok(
      request('p-wang', zhouProfile(), {
        recipientId: 'r-wang',
        category: 'mahjong',
        placeType: 'public',
        areaCode: 'bj-chaoyang',
        ...terms('2026-12-19T14:00', 120, 10000),
      }),
    );
    expect(b).toMatchObject({ origin: 'profile', profile_id: zhouProfile(), companion_account_id: 'p-zhou', requester_account_id: 'p-wang' });
    expect(accs(b.id)).toEqual(['1:requester']);
    const agreedB = ok(accept('p-zhou', b.id, 1));
    expect(agreedB).toMatchObject({ status: 'agreed', agreed_revision: 1, reserved: 0 });

    const a = ok(apply('p-zhou', REF['o-wang-1']!, terms('2026-12-19T10:00', 120, 10000)));
    const agreedA = ok(accept('p-wang', a.id, 1));
    // Same shape, same functions, same M06-facing fields.
    expect(Object.keys(agreedA).sort()).toEqual(Object.keys(agreedB).sort());
    for (const x of [agreedA, agreedB]) {
      const rev = store.listRevisions(x.id).find((r) => r.revision_no === x.agreed_revision)!;
      expect(Object.keys(rev).sort()).toEqual(
        ['created_at', 'duration_min', 'price_fen', 'proposal_id', 'proposed_by', 'proposed_by_account', 'revision_no', 'start_local'].sort(),
      );
      expect(accs(x.id).filter((s) => s.startsWith(`${x.agreed_revision}:`)).sort()).toEqual([`${x.agreed_revision}:companion`, `${x.agreed_revision}:requester`]);
    }
  });
});

describe('P-07: changing the start time invalidates the agreement (flexible o-li-1)', () => {
  it('reopen keeps the reservation; old revision refused; re-agreement on rev 2', () => {
    const p = ok(apply('p-chen', REF['o-li-1']!, terms('2026-12-21T14:30', 90, 6000)));
    ok(accept('p-li-daughter', p.id, 1));
    const reopened = ok(counter('p-chen', p.id, { expectedRevision: 1, startLocal: '2026-12-21T15:00' }));
    expect(reopened).toMatchObject({ status: 'open', current_revision: 2, agreed_revision: null, reserved: 1 });
    expect(ops()).toContain('agreement_invalidated');
    refusedWithoutMutation(() => accept('p-li-daughter', p.id, 1), 'stale_revision');
    expect(ok(accept('p-li-daughter', p.id, 2))).toMatchObject({ status: 'agreed', agreed_revision: 2, reserved: 1 });
  });

  it('flexible bounds are enforced on application and on counter', () => {
    for (const bad of ['2026-12-23T14:30', '2026-12-21T13:30', '2026-12-22T16:45', '2026-12-19T14:30', '2026-12-21T17:00']) {
      refusedWithoutMutation(() => apply('p-chen', REF['o-li-1']!, terms(bad, 90, 6000)), 'schedule_out_of_range');
    }
    const p = ok(apply('p-chen', REF['o-li-1']!, terms('2026-12-21T14:30', 90, 6000)));
    refusedWithoutMutation(() => counter('p-li-daughter', p.id, { expectedRevision: 1, startLocal: '2026-12-21T17:00' }), 'schedule_out_of_range');
    refusedWithoutMutation(() => counter('p-li-daughter', p.id, { expectedRevision: 1, priceFen: 6000 }), 'invalid_field');
  });

  it('a fixed order keeps its slot: a different start time is refused', () => {
    const p = ok(apply('p-zhou', REF['o-wang-1']!, terms('2026-12-19T10:00', 120, 8000)));
    refusedWithoutMutation(() => counter('p-wang', p.id, { expectedRevision: 1, startLocal: '2026-12-19T10:30' }), 'schedule_out_of_range');
    refusedWithoutMutation(() => apply('p-chen', REF['o-wang-1']!, terms('2026-12-19T11:00', 120, 8000)), 'schedule_out_of_range');
  });
});

describe('order reservation and exclusivity (OD-M5-6, §3.2 I5/I6)', () => {
  it('a reopened agreement keeps the order reserved; competitors cannot apply; withdrawal releases it', () => {
    const p = ok(apply('p-chen', REF['o-li-1']!, terms('2026-12-21T14:30', 90, 6000)));
    ok(accept('p-li-daughter', p.id, 1));
    ok(counter('p-chen', p.id, { expectedRevision: 1, priceFen: 7000 }));
    refusedWithoutMutation(() => apply('p-zhou', REF['o-li-1']!, terms('2026-12-20T14:00', 90, 6000)), 'not_found');
    ok(withdraw('p-li-daughter', p.id, 2));
    expect(store.getProposal(p.id)).toMatchObject({ status: 'withdrawn', reserved: 0, agreed_revision: null });
    expect(orderReservedLive(store, 'o-li-1', NOW)).toBe(false);
    expect(ok(apply('p-zhou', REF['o-li-1']!, terms('2026-12-20T14:00', 90, 6000)))).toMatchObject({ status: 'open' });
  });

  it('the first agreement lapses every competing live proposal (order_matched)', () => {
    const z = ok(apply('p-zhou', REF['o-li-1']!, terms('2026-12-20T14:00', 90, 6000)));
    const c = ok(apply('p-chen', REF['o-li-1']!, terms('2026-12-21T14:30', 90, 6000)));
    ok(accept('p-li-daughter', c.id, 1));
    expect(store.getProposal(z.id)).toMatchObject({ status: 'lapsed', close_reason: 'order_matched', reserved: 0 });
    refusedWithoutMutation(() => accept('p-li-daughter', z.id, 1), 'invalid_transition');
    refusedWithoutMutation(() => withdraw('p-zhou', z.id, 1), 'invalid_transition');
  });

  it('a duplicate live application is refused with the existing id', () => {
    const p = ok(apply('p-zhou', REF['o-li-1']!, terms('2026-12-20T14:00', 90, 6000)));
    const r = refusedWithoutMutation(() => apply('p-zhou', REF['o-li-1']!, terms('2026-12-21T14:00', 90, 6000)), 'duplicate_proposal');
    expect(r).toMatchObject({ existingId: p.id });
  });
});

describe('M03 hook (OD-M5-7): order edit or close lapses live proposals in the same transaction', () => {
  it('editing a published order lapses its proposals and releases the reservation', () => {
    const p = ok(apply('p-zhou', REF['o-wang-1']!, terms('2026-12-19T10:00', 120, 8000)));
    ok(accept('p-wang', p.id, 1));
    const o = store.getOrder('o-wang-1')!;
    const r = editOrder(store, { actorId: 'p-wang', orderId: 'o-wang-1', input: { expectedRevision: o.revision, price_fen: 9000 }, now: NOW });
    expect(r.ok).toBe(true);
    expect(store.getProposal(p.id)).toMatchObject({ status: 'lapsed', close_reason: 'order_changed', reserved: 0, agreed_revision: null });
    refusedWithoutMutation(() => counter('p-zhou', p.id, { expectedRevision: 1, priceFen: 9000 }), 'invalid_transition');
  });

  it('closing an order lapses its proposals', () => {
    const p = ok(apply('p-chen', REF['o-li-1']!, terms('2026-12-21T14:30', 90, 6000)));
    const o = store.getOrder('o-li-1')!;
    expect(closeOrder(store, { actorId: 'p-li-daughter', orderId: 'o-li-1', input: { expectedRevision: o.revision }, now: NOW }).ok).toBe(true);
    expect(store.getProposal(p.id)).toMatchObject({ status: 'lapsed', close_reason: 'order_closed' });
    expect(ops().slice(-2)).toEqual(['order_closed', 'proposal_lapsed']); // cause before effect
  });

  it('a refused M03 edit lapses nothing', () => {
    const p = ok(apply('p-chen', REF['o-li-1']!, terms('2026-12-21T14:30', 90, 6000)));
    expect(editOrder(store, { actorId: 'p-li-daughter', orderId: 'o-li-1', input: { expectedRevision: 999, price_fen: 9000 }, now: NOW }).ok).toBe(false);
    expect(store.getProposal(p.id)).toMatchObject({ status: 'open' });
  });
});

describe('Path B binding profile constraints (OD-M5-17) and create refusals', () => {
  const body = (over: Record<string, unknown> = {}) => ({
    recipientId: 'r-wang',
    category: 'mahjong',
    placeType: 'public',
    areaCode: 'bj-chaoyang',
    ...terms('2026-12-19T14:00', 120, 10000),
    ...over,
  });
  it('refuses areas, activities and slots outside the profile', () => {
    refusedWithoutMutation(() => request('p-wang', zhouProfile(), body({ areaCode: 'bj-haidian' })), 'invalid_field');
    refusedWithoutMutation(() => request('p-wang', zhouProfile(), body({ category: 'smartphone' })), 'invalid_field');
    refusedWithoutMutation(() => request('p-wang', zhouProfile(), body({ startLocal: '2026-12-21T14:00' })), 'schedule_out_of_range');
    refusedWithoutMutation(() => request('p-wang', zhouProfile(), body({ category: 'park_walk', placeType: 'home', durationMin: 60, startLocal: '2026-12-19T09:00' })), 'invalid_field');
  });
  it('refuses ineligible requesters, unknown/foreign recipients, unknown or non-public profiles', () => {
    refusedWithoutMutation(() => request(null, zhouProfile(), body()), 'no_persona');
    refusedWithoutMutation(() => request('p-zhou', chenProfile(), body()), 'requester_not_eligible');
    refusedWithoutMutation(() => request('p-community', zhouProfile(), body()), 'requester_not_eligible');
    refusedWithoutMutation(() => request('p-wang', zhouProfile(), body({ recipientId: 'r-li' })), 'not_found');
    refusedWithoutMutation(() => request('p-wang', zhouProfile(), body({ recipientId: 'r-nope' })), 'not_found');
    refusedWithoutMutation(() => request('p-wang', 'cp-0000000000000000', body()), 'not_found');
    refusedWithoutMutation(() => request('p-wang', 'o-wang-1', body()), 'not_found');
    store.setCheck({ personaId: 'p-zhou', checkType: 'orientation', result: 'pending', decidedAt: 'x', evidenceRef: 'mock-ev-test' });
    refusedWithoutMutation(() => request('p-wang', zhouProfile(), body()), 'not_found');
  });
  it('B1-L7: a second authorized requester for the same recipient gets a GENERIC duplicate_proposal (no foreign id, no raw UNIQUE error); the owner still gets her id; expired rows of the other account are swept', () => {
    // 李女士 becomes the active manager of r-wang as well (王阿姨 keeps her self account).
    store.insertManagerAuth({ id: 'ma-test-wang', recipient_id: 'r-wang', manager_account_id: 'p-li-daughter', status: 'active', origin: 'demo_simulation', created_at: 'x', effective_at: 'x', revoked_at: null });
    const mine = ok(request('p-wang', zhouProfile(), body()));
    const generic = refusedWithoutMutation(() => request('p-li-daughter', zhouProfile(), body({ priceFen: 9000 })), 'duplicate_proposal');
    expect(generic).toEqual({ ok: false, error: 'duplicate_proposal' }); // no id or metadata of 王阿姨's proposal (B1-L7)
    expect(JSON.stringify(generic)).not.toContain(mine.id);
    // The owner's own retry still identifies her proposal.
    expect(refusedWithoutMutation(() => request('p-wang', zhouProfile(), body({ priceFen: 9000 })), 'duplicate_proposal')).toEqual({
      ok: false,
      error: 'duplicate_proposal',
      existingId: mine.id,
    });
    // An unauthorized requester (revoked manager / unrelated account) keeps the privacy-safe refusals.
    refusedWithoutMutation(() => request('p-community', zhouProfile(), body()), 'requester_not_eligible');
    store.setManagerAuthStatus('ma-test-wang', 'revoked', 'x');
    refusedWithoutMutation(() => request('p-li-daughter', zhouProfile(), body()), 'not_found');
    store.setManagerAuthStatus('ma-test-wang', 'active', 'x');
    const later = beijing('2026-12-19T15:00'); // 王阿姨's proposal has expired
    const theirs = ok(request('p-li-daughter', zhouProfile(), body({ startLocal: '2026-12-20T14:00' }), later));
    expect(store.getProposal(mine.id)).toMatchObject({ status: 'lapsed', close_reason: 'expired' });
    expect(theirs).toMatchObject({ requester_account_id: 'p-li-daughter', status: 'open' });
  });

  it('refuses forged body keys and duplicates', () => {
    refusedWithoutMutation(() => request('p-wang', zhouProfile(), body({ status: 'agreed' })), 'invalid_field');
    refusedWithoutMutation(() => request('p-wang', zhouProfile(), body({ note: '我母亲姓张' })), 'invalid_field');
    const b = ok(request('p-wang', zhouProfile(), body()));
    expect(refusedWithoutMutation(() => request('p-wang', zhouProfile(), body({ priceFen: 9000 })), 'duplicate_proposal')).toMatchObject({ existingId: b.id });
  });
});

describe('create-A refusals (authorize before mutation, §9.2)', () => {
  it('refuses guests, non-companions, unknown/held refs and bad terms without writing', () => {
    const t = terms('2026-12-19T10:00', 120, 8000);
    refusedWithoutMutation(() => apply(null, REF['o-wang-1']!, t), 'no_persona');
    for (const who of ['p-wang', 'p-li-daughter', 'p-community', 'p-moderator']) {
      refusedWithoutMutation(() => apply(who, REF['o-wang-1']!, t), 'companion_not_eligible');
    }
    refusedWithoutMutation(() => apply('p-zhou', 'l-0000000000000000', t), 'not_found');
    refusedWithoutMutation(() => apply('p-zhou', 'o-wang-1', t), 'not_found');
    refusedWithoutMutation(() => apply('p-zhou', REF['o-wang-3']!, terms('2026-12-21T15:00', 60, 5000)), 'not_found'); // held
    refusedWithoutMutation(() => apply('p-zhou', REF['o-wang-2']!, t), 'not_found'); // draft
    refusedWithoutMutation(() => apply('p-zhou', REF['o-wang-1']!, { ...t, status: 'agreed' }), 'invalid_field');
    refusedWithoutMutation(() => apply('p-zhou', REF['o-wang-1']!, { ...t, durationMin: 45 }), 'invalid_field');
  });

  it('a companion-eligible account without a companion profile cannot apply', () => {
    for (const c of ['student', 'orientation'] as const) {
      store.setCheck({ personaId: 'p-community', checkType: c, result: 'passed', decidedAt: 'x', evidenceRef: 'mock-ev-test' });
    }
    for (const c of ['phone', 'identity'] as const) {
      store.setCheck({ personaId: 'p-community', checkType: c, result: 'passed', decidedAt: 'x', evidenceRef: 'mock-ev-test' });
    }
    expect(capabilitiesOf(store.getAccountState('p-community')!).companion).toBe(true);
    refusedWithoutMutation(() => apply('p-community', REF['o-wang-1']!, terms('2026-12-19T10:00', 120, 8000)), 'companion_profile_required');
  });
});

describe('party actions: non-parties, forged bodies, exits vs progress (§3.4, OD-M5-8)', () => {
  it('non-parties, moderator, unknown and malformed ids all get the same not_found, without writing', () => {
    const p = ok(apply('p-zhou', REF['o-wang-1']!, terms('2026-12-19T10:00', 120, 8000)));
    for (const who of ['p-chen', 'p-community', 'p-moderator', 'p-li-daughter']) {
      refusedWithoutMutation(() => accept(who, p.id, 1), 'not_found');
      refusedWithoutMutation(() => withdraw(who, p.id, 1), 'not_found');
      refusedWithoutMutation(() => reject(who, p.id, 1), 'not_found');
      refusedWithoutMutation(() => counter(who, p.id, { expectedRevision: 1, priceFen: 9000 }), 'not_found');
    }
    const forNonParty = accept('p-chen', p.id, 1);
    expect(accept('p-chen', 'ng-0000000000000000', 1)).toEqual(forNonParty);
    expect(accept('p-chen', 'not-an-id', 1)).toEqual(forNonParty);
    refusedWithoutMutation(() => accept(null, p.id, 1), 'no_persona');
  });

  it('forged action bodies are refused', () => {
    const p = ok(apply('p-zhou', REF['o-wang-1']!, terms('2026-12-19T10:00', 120, 8000)));
    for (const input of [{ expectedRevision: 1, status: 'agreed' }, { expectedRevision: 1, party: 'companion' }, { expectedRevision: '1' }, {}, null]) {
      refusedWithoutMutation(() => acceptProposal(store, { actorId: 'p-wang', proposalId: p.id, input, now: NOW }), 'invalid_field');
    }
    refusedWithoutMutation(() => counter('p-wang', p.id, { expectedRevision: 1, priceFen: 9000, reserved: 1 }), 'invalid_field');
  });

  it('reject belongs to the awaiting party; the proposer must withdraw', () => {
    const p = ok(apply('p-zhou', REF['o-wang-1']!, terms('2026-12-19T10:00', 120, 8000)));
    refusedWithoutMutation(() => reject('p-zhou', p.id, 1), 'invalid_transition');
    expect(ok(reject('p-wang', p.id, 1))).toMatchObject({ status: 'rejected', reserved: 0 });
  });

  it('a restricted companion may only exit; the counterparty cannot progress but may exit', () => {
    const p = ok(apply('p-zhou', REF['o-wang-1']!, terms('2026-12-19T10:00', 120, 8000)));
    restrict('p-zhou');
    refusedWithoutMutation(() => counter('p-zhou', p.id, { expectedRevision: 1, priceFen: 9000 }), 'companion_not_eligible');
    refusedWithoutMutation(() => accept('p-wang', p.id, 1), 'proposal_unavailable');
    refusedWithoutMutation(() => counter('p-wang', p.id, { expectedRevision: 1, priceFen: 9000 }), 'proposal_unavailable');
    activate('p-zhou');
    expect(ok(accept('p-wang', p.id, 1))).toMatchObject({ status: 'agreed' }); // reversible (derived)
    restrict('p-zhou');
    expect(ok(withdraw('p-zhou', p.id, 1))).toMatchObject({ status: 'withdrawn' });
  });

  it('a revoked manager gets not_found; the companion can exit but not progress', () => {
    const p = ok(apply('p-chen', REF['o-li-1']!, terms('2026-12-21T14:30', 90, 6000)));
    store.setManagerAuthStatus('ma-li-1', 'revoked', '2026-12-01T03:00:00.000Z');
    refusedWithoutMutation(() => accept('p-li-daughter', p.id, 1), 'not_found');
    refusedWithoutMutation(() => withdraw('p-li-daughter', p.id, 1), 'not_found');
    refusedWithoutMutation(() => counter('p-chen', p.id, { expectedRevision: 1, priceFen: 7000 }), 'proposal_unavailable');
    expect(ok(withdraw('p-chen', p.id, 1))).toMatchObject({ status: 'withdrawn' });
  });

  it('a restricted self-requester can read-only exit but not progress', () => {
    const p = ok(apply('p-zhou', REF['o-wang-1']!, terms('2026-12-19T10:00', 120, 8000)));
    restrict('p-wang');
    refusedWithoutMutation(() => accept('p-wang', p.id, 1), 'requester_not_eligible');
    expect(ok(reject('p-wang', p.id, 1))).toMatchObject({ status: 'rejected' });
  });

  it('Path B: the profile owner losing eligibility blocks the requester (source and counterparty)', () => {
    const b = ok(
      request('p-wang', zhouProfile(), { recipientId: 'r-wang', category: 'mahjong', placeType: 'public', areaCode: 'bj-chaoyang', ...terms('2026-12-19T14:00', 120, 10000) }),
    );
    store.setCheck({ personaId: 'p-zhou', checkType: 'orientation', result: 'pending', decidedAt: 'x', evidenceRef: 'mock-ev-test' });
    refusedWithoutMutation(() => counter('p-wang', b.id, { expectedRevision: 1, priceFen: 9000 }), 'proposal_unavailable');
    refusedWithoutMutation(() => accept('p-zhou', b.id, 1), 'companion_not_eligible');
    expect(ok(withdraw('p-wang', b.id, 1))).toMatchObject({ status: 'withdrawn' });
  });
});

describe('expiry (OD-M5-14, OD-M5-18, §9.4)', () => {
  it('flexible: an expired reservation is released by the next authorized application', () => {
    const t1 = beijing('2026-12-20T13:00');
    const p = ok(apply('p-chen', REF['o-li-1']!, terms('2026-12-20T14:30', 90, 6000), t1));
    ok(accept('p-li-daughter', p.id, 1, t1));
    const t2 = beijing('2026-12-20T16:00');
    expect(orderReservedLive(store, 'o-li-1', t2)).toBe(false); // derived at once
    for (const fn of [
      () => withdraw('p-li-daughter', p.id, 1, t2),
      () => withdraw('p-chen', p.id, 1, t2),
      () => counter('p-chen', p.id, { expectedRevision: 1, priceFen: 7000 }, t2),
      () => accept('p-li-daughter', p.id, 1, t2),
    ]) {
      refusedWithoutMutation(fn, 'proposal_unavailable');
    }
    // A failed validation after the listing check writes nothing: the expired row stays live.
    refusedWithoutMutation(() => apply('p-zhou', REF['o-li-1']!, terms('2026-12-23T15:00', 90, 6000), t2), 'schedule_out_of_range');
    expect(store.getProposal(p.id)).toMatchObject({ status: 'agreed', reserved: 1 });

    const auditBefore = store.auditEvents().length;
    const z = ok(apply('p-zhou', REF['o-li-1']!, terms('2026-12-21T15:00', 90, 6000), t2));
    expect(store.getProposal(p.id)).toMatchObject({ status: 'lapsed', close_reason: 'expired', reserved: 0, agreed_revision: null });
    const added = store.auditEvents().slice(auditBefore);
    expect(added.map((e) => [e.actor, e.operation])).toEqual([
      ['system', 'proposal_lapsed'],
      ['p-zhou', 'proposal_created'],
    ]);
    expect(z.status).toBe('open');
  });

  it('a failure after the sweep rolls the sweep back too (atomic with the authorized write)', () => {
    const t1 = beijing('2026-12-20T13:00');
    const p = ok(apply('p-chen', REF['o-li-1']!, terms('2026-12-20T14:30', 90, 6000), t1));
    ok(accept('p-li-daughter', p.id, 1, t1));
    const t2 = beijing('2026-12-20T16:00');
    store.db.exec(`CREATE TEMP TRIGGER fail_insert BEFORE INSERT ON main.proposals BEGIN SELECT RAISE(ABORT, 'injected fault'); END;`);
    const before = snapshotOf(dir);
    expect(() => apply('p-zhou', REF['o-li-1']!, terms('2026-12-21T15:00', 90, 6000), t2)).toThrow(/injected fault/);
    expect(snapshotOf(dir)).toEqual(before);
    expect(store.getProposal(p.id)).toMatchObject({ status: 'agreed', reserved: 1 });
    store.db.exec('DROP TRIGGER temp.fail_insert');
  });

  it('fixed: an already-expired fixed order never becomes available again', () => {
    const p = ok(apply('p-zhou', REF['o-wang-1']!, terms('2026-12-19T10:00', 120, 8000)));
    ok(accept('p-wang', p.id, 1));
    const t = beijing('2026-12-19T10:30');
    refusedWithoutMutation(() => apply('p-chen', REF['o-wang-1']!, terms('2026-12-19T10:00', 120, 8000), t), 'not_found');
    expect(store.getProposal(p.id)).toMatchObject({ status: 'agreed', reserved: 1 }); // stale, ignored by derived listing
    expect(orderReservedLive(store, 'o-wang-1', t)).toBe(false);
  });
});

describe('privacy of the audit trail and reset', () => {
  it('M05 audit details hold ids, enums and numbers only — never names, descriptions or terms text', () => {
    const p = ok(apply('p-zhou', REF['o-wang-1']!, terms('2026-12-19T10:00', 120, 8000)));
    ok(counter('p-wang', p.id, { expectedRevision: 1, priceFen: 9000 }));
    ok(accept('p-zhou', p.id, 2));
    ok(counter('p-zhou', p.id, { expectedRevision: 2, priceFen: 9500 }));
    ok(withdraw('p-wang', p.id, 3));
    for (const e of store.auditEvents()) {
      expect(e.detail).not.toMatch(/[一-鿿]/);
      const d = JSON.parse(e.detail) as Record<string, unknown>;
      for (const [k, v] of Object.entries(d)) {
        expect(['proposal_id', 'origin', 'order_id', 'profile_id', 'revision', 'by', 'from', 'reason', 'agreed_revision', 'previous_revision']).toContain(k);
        expect(typeof v === 'string' || typeof v === 'number').toBe(true);
      }
    }
  });

  it('reset removes every negotiation row, releases the lock and restores the baseline', () => {
    const p = ok(apply('p-zhou', REF['o-wang-1']!, terms('2026-12-19T10:00', 120, 8000)));
    ok(accept('p-wang', p.id, 1));
    resetToFixture(store, { actor: 'operator' });
    for (const t of ['proposals', 'proposal_revisions', 'proposal_acceptances', 'maintenance_lock']) {
      expect((store.db.prepare(`SELECT count(*) AS n FROM ${t}`).get() as { n: number }).n, t).toBe(0);
    }
    expect(foreignKeyViolations(store.db)).toEqual([]);
  });
});
