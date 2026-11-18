// M03 T2: order access, lifecycle transitions and pure moderation rules (M03_PLAN.md §5, §6).
// Non-negotiable: a prohibited case can never be approved, whatever the client sends.
import { describe, expect, it } from 'vitest';
import {
  canCreateOrderFor,
  canModerate,
  canModifyOrder,
  canReadOrder,
  checkCreateOrder,
  checkRequesterAction,
  type CaseRef,
  decideCase,
  type OrderRef,
  REJECT_REASONS,
  type RoleGrant,
  statusAfterEdit,
  statusAfterSubmit,
} from '../../src/domain/order-rules.ts';
import type { Actor, ManagerAuth, RecipientRef } from '../../src/domain/recipients.ts';

const req = { phone: 'passed', identity: 'passed' } as const;
const wang: Actor = { id: 'p-wang', age: 73, status: 'active', checks: { ...req } };
const liD: Actor = { id: 'p-li-daughter', age: 45, status: 'active', checks: { ...req } };
const chen: Actor = {
  id: 'p-chen',
  age: 21,
  status: 'active',
  checks: { ...req, student: 'passed', orientation: 'passed' },
};
const lin: Actor = { id: 'p-community', age: 30, status: 'active', checks: {} };
const zhao: Actor = { id: 'p-moderator', age: 38, status: 'active', checks: { ...req } };
const ACTORS = [wang, liD, chen, lin, zhao];

const rWang: RecipientRef = { id: 'r-wang', self_account_id: 'p-wang' };
const rLi: RecipientRef = { id: 'r-li', self_account_id: null };
const RECIPIENTS = { 'r-wang': rWang, 'r-li': rLi } as const;
const activeAuth: ManagerAuth = { id: 'ma-li-1', recipient_id: 'r-li', manager_account_id: 'p-li-daughter', status: 'active' };
const AUTHS = [activeAuth];
const REVOKED = [{ ...activeAuth, status: 'revoked' as const }];
const GRANTS: RoleGrant[] = [{ persona_id: 'p-moderator', role: 'moderator' }];

const order = (over: Partial<OrderRef> = {}): OrderRef => ({
  id: 'o-wang-1',
  requester_account_id: 'p-wang',
  recipient_id: 'r-wang',
  status: 'published',
  revision: 1,
  ...over,
});
const liOrder = (over: Partial<OrderRef> = {}) =>
  order({ id: 'o-li-1', requester_account_id: 'p-li-daughter', recipient_id: 'r-li', ...over });
const restricted = (a: Actor): Actor => ({ ...a, status: 'restricted' });
const identityPending = (a: Actor): Actor => ({ ...a, checks: { ...a.checks, identity: 'pending' } });

describe('creating an order for a recipient (reuses M02 canActForRecipient)', () => {
  it('王阿姨 for herself and 李女士 for 李奶奶', () => {
    expect(canCreateOrderFor(wang, rWang, AUTHS)).toBe(true);
    expect(canCreateOrderFor(liD, rLi, AUTHS)).toBe(true);
    expect(checkCreateOrder(wang, rWang, AUTHS)).toEqual({ ok: true });
  });
  it('unrelated recipients look nonexistent (P-04, O4)', () => {
    expect(checkCreateOrder(liD, rWang, AUTHS)).toEqual({ ok: false, error: 'not_found' });
    for (const a of [chen, lin, zhao]) {
      expect(checkCreateOrder(a, rLi, AUTHS)).toEqual({ ok: false, error: 'not_found' });
      expect(checkCreateOrder(a, rWang, AUTHS)).toEqual({ ok: false, error: 'not_found' });
    }
  });
  it('a revoked or ineligible manager cannot even see the recipient (I1)', () => {
    expect(checkCreateOrder(liD, rLi, REVOKED)).toEqual({ ok: false, error: 'not_found' });
    expect(checkCreateOrder(restricted(liD), rLi, AUTHS)).toEqual({ ok: false, error: 'not_found' });
    expect(checkCreateOrder(identityPending(liD), rLi, AUTHS)).toEqual({ ok: false, error: 'not_found' });
  });
  it('a restricted or unverified self-recipient is refused with requester_not_eligible (O3)', () => {
    expect(checkCreateOrder(restricted(wang), rWang, AUTHS)).toEqual({ ok: false, error: 'requester_not_eligible' });
    expect(checkCreateOrder(identityPending(wang), rWang, AUTHS)).toEqual({ ok: false, error: 'requester_not_eligible' });
  });
});

describe('reading and modifying orders (O1–O3)', () => {
  it('only the requesting account reads or modifies its order', () => {
    for (const a of ACTORS) {
      expect(canReadOrder(a, order(), rWang, AUTHS), a.id).toBe(a.id === 'p-wang');
      expect(canModifyOrder(a, order(), rWang, AUTHS), a.id).toBe(a.id === 'p-wang');
      expect(canReadOrder(a, liOrder(), rLi, AUTHS), a.id).toBe(a.id === 'p-li-daughter');
    }
  });
  it('the recipient passed must be the order recipient', () => {
    expect(canReadOrder(wang, order(), rLi, AUTHS)).toBe(false);
  });
  it('a manager loses read and write on revocation or eligibility loss (O2)', () => {
    expect(canReadOrder(liD, liOrder(), rLi, REVOKED)).toBe(false);
    expect(canReadOrder(restricted(liD), liOrder(), rLi, AUTHS)).toBe(false);
    expect(canReadOrder(identityPending(liD), liOrder(), rLi, AUTHS)).toBe(false);
    expect(canModifyOrder(liD, liOrder(), rLi, REVOKED)).toBe(false);
  });
  it('a restricted self-requester still reads but cannot modify (O3)', () => {
    expect(canReadOrder(restricted(wang), order(), rWang, AUTHS)).toBe(true);
    expect(canModifyOrder(restricted(wang), order(), rWang, AUTHS)).toBe(false);
  });
});

describe('checkRequesterAction: access, revision and transition table (§6)', () => {
  const check = (over: Partial<Parameters<typeof checkRequesterAction>[0]> = {}) =>
    checkRequesterAction({
      actor: wang,
      order: order(),
      recipient: rWang,
      auths: AUTHS,
      action: 'edit',
      expectedRevision: 1,
      ...over,
    });

  it('unrelated actor → not_found; restricted owner → requester_not_eligible', () => {
    expect(check({ actor: liD })).toEqual({ ok: false, error: 'not_found' });
    expect(check({ actor: restricted(wang) })).toEqual({ ok: false, error: 'requester_not_eligible' });
  });
  it('expectedRevision must be a positive integer and current (duplicate-submit protection)', () => {
    for (const bad of [undefined, null, '1', 0, -1, 1.5]) {
      expect(check({ expectedRevision: bad })).toEqual({ ok: false, error: 'invalid_field', field: 'expectedRevision' });
    }
    expect(check({ expectedRevision: 2 })).toEqual({ ok: false, error: 'stale_revision' });
  });

  const table: [OrderRef['status'], 'edit' | 'submit' | 'close', boolean][] = [
    ['draft', 'edit', true],
    ['draft', 'submit', true],
    ['draft', 'close', true],
    ['published', 'edit', true],
    ['published', 'submit', false],
    ['published', 'close', true],
    ['held', 'edit', true],
    ['held', 'submit', false],
    ['held', 'close', true],
    ['rejected', 'edit', false],
    ['rejected', 'submit', false],
    ['rejected', 'close', false],
    ['closed', 'edit', false],
    ['closed', 'submit', false],
    ['closed', 'close', false],
  ];
  for (const [status, action, allowed] of table) {
    it(`${status} + ${action} → ${allowed ? 'allowed' : 'invalid_transition'}`, () => {
      expect(check({ order: order({ status }), action })).toEqual(
        allowed ? { ok: true } : { ok: false, error: 'invalid_transition' },
      );
    });
  }
});

describe('status after submit and after edit (every edit of a submitted order is rescreened, OD-4)', () => {
  it('submit: pass → published; either hold → held', () => {
    expect(statusAfterSubmit('pass')).toBe('published');
    expect(statusAfterSubmit('hold_review')).toBe('held');
    expect(statusAfterSubmit('hold_prohibited')).toBe('held');
  });
  it('edit: draft stays draft (not screened); published/held follow the new screening', () => {
    expect(statusAfterEdit('draft', null)).toBe('draft');
    expect(statusAfterEdit('published', 'pass')).toBe('published');
    expect(statusAfterEdit('published', 'hold_prohibited')).toBe('held');
    expect(statusAfterEdit('held', 'pass')).toBe('published');
    expect(statusAfterEdit('held', 'hold_review')).toBe('held');
  });
  it('a submitted order cannot be edited without screening', () => {
    expect(() => statusAfterEdit('published', null)).toThrow(/screening/);
    expect(() => statusAfterEdit('held', null)).toThrow(/screening/);
  });
});

describe('canModerate: DB role grant + active + verified (OD-8); operator status is irrelevant', () => {
  it('only 赵老师 with the grant', () => {
    for (const a of ACTORS) expect(canModerate(a, GRANTS), a.id).toBe(a.id === 'p-moderator');
  });
  it('a restricted or unverified moderator loses moderation', () => {
    expect(canModerate(restricted(zhao), GRANTS)).toBe(false);
    expect(canModerate(identityPending(zhao), GRANTS)).toBe(false);
  });
  it('no grant → no moderation, even for a verified account', () => {
    expect(canModerate(zhao, [])).toBe(false);
  });
  it('forged role fields on the actor object grant nothing', () => {
    const forged = { ...lin, role: 'moderator', roles: ['moderator'], moderator: true } as unknown as Actor;
    expect(canModerate(forged, GRANTS)).toBe(false);
  });
});

describe('decideCase (pure moderation rules for T5)', () => {
  const prohibitedCase: CaseRef = { id: 'mc-li-2', order_id: 'o-li-2', order_revision: 1, severity: 'prohibited', status: 'open' };
  const reviewCase: CaseRef = { id: 'mc-wang-3', order_id: 'o-wang-3', order_revision: 1, severity: 'review', status: 'open' };
  const heldLi = liOrder({ id: 'o-li-2', status: 'held' });
  const heldWang = order({ id: 'o-wang-3', status: 'held' });
  const decide = (kase: CaseRef, o: OrderRef, input: unknown, actor: Actor = zhao) =>
    decideCase({ actor, grants: GRANTS, kase, order: o, input });

  it('approves a review case → published', () => {
    expect(decide(reviewCase, heldWang, { decision: 'approve', reasonCode: 'within_scope', orderRevision: 1 })).toEqual({
      ok: true,
      decision: 'approve',
      reason_code: 'within_scope',
      next_order_status: 'published',
    });
  });
  it('rejects either severity with a reject reason → rejected', () => {
    for (const [k, o] of [
      [prohibitedCase, heldLi],
      [reviewCase, heldWang],
    ] as const) {
      expect(decide(k, o, { decision: 'reject', reasonCode: 'out_of_scope_medical', orderRevision: 1 })).toEqual({
        ok: true,
        decision: 'reject',
        reason_code: 'out_of_scope_medical',
        next_order_status: 'rejected',
      });
    }
  });

  describe('NON-NEGOTIABLE: a prohibited case can never be approved', () => {
    const forgedInputs: unknown[] = [
      { decision: 'approve', reasonCode: 'within_scope', orderRevision: 1 },
      { decision: 'approve', reasonCode: 'within_scope', orderRevision: 1, severity: 'review' },
      { decision: 'approve', reasonCode: 'within_scope', orderRevision: 1, force: true, override: true },
      { decision: 'approve', reasonCode: 'within_scope', orderRevision: 1, outcome: 'pass', rule_ids: [] },
      { decision: 'approve', reasonCode: 'within_scope', orderRevision: 1, role: 'admin', operator: true },
    ];
    for (const input of forgedInputs) {
      it(`refuses ${JSON.stringify(input)}`, () => {
        expect(decide(prohibitedCase, heldLi, input)).toEqual({ ok: false, error: 'prohibited_not_approvable' });
      });
    }
    it('severity comes only from the stored case, never from the input', () => {
      expect(decide({ ...prohibitedCase }, heldLi, { decision: 'approve', reasonCode: 'within_scope', orderRevision: 1, kase: { severity: 'review' } })).toEqual({
        ok: false,
        error: 'prohibited_not_approvable',
      });
    });
  });

  it('only moderators decide', () => {
    for (const a of [wang, liD, chen, lin, restricted(zhao)]) {
      expect(decide(reviewCase, heldWang, { decision: 'approve', reasonCode: 'within_scope', orderRevision: 1 }, a)).toEqual({
        ok: false,
        error: 'not_moderator',
      });
    }
  });
  it('a moderator cannot decide a case on their own order', () => {
    const own = order({ id: 'o-zhao', requester_account_id: 'p-moderator', status: 'held' });
    expect(decide({ ...reviewCase, order_id: 'o-zhao' }, own, { decision: 'approve', reasonCode: 'within_scope', orderRevision: 1 })).toEqual({
      ok: false,
      error: 'conflict_of_interest',
    });
  });
  it('validates decision, reason and revision input', () => {
    expect(decide(reviewCase, heldWang, { decision: 'publish', reasonCode: 'within_scope', orderRevision: 1 })).toEqual({ ok: false, error: 'invalid_decision' });
    expect(decide(reviewCase, heldWang, { decision: 'approve', reasonCode: 'out_of_scope_medical', orderRevision: 1 })).toEqual({ ok: false, error: 'invalid_reason' });
    expect(decide(reviewCase, heldWang, { decision: 'reject', reasonCode: 'within_scope', orderRevision: 1 })).toEqual({ ok: false, error: 'invalid_reason' });
    expect(decide(reviewCase, heldWang, { decision: 'reject', reasonCode: 'free text note', orderRevision: 1 })).toEqual({ ok: false, error: 'invalid_reason' });
    expect(decide(reviewCase, heldWang, { decision: 'approve', reasonCode: 'within_scope' })).toEqual({ ok: false, error: 'invalid_field', field: 'orderRevision' });
    expect(decide(reviewCase, heldWang, null)).toEqual({ ok: false, error: 'invalid_decision' });
  });
  it('closed or superseded cases and non-held orders → case_not_open', () => {
    for (const status of ['decided', 'superseded'] as const) {
      expect(decide({ ...reviewCase, status }, heldWang, { decision: 'reject', reasonCode: 'other_policy', orderRevision: 1 })).toEqual({ ok: false, error: 'case_not_open' });
    }
    expect(decide(reviewCase, order({ id: 'o-wang-3', status: 'published' }), { decision: 'reject', reasonCode: 'other_policy', orderRevision: 1 })).toEqual({ ok: false, error: 'case_not_open' });
  });
  it('a stale order revision → stale_revision (requester edited in between)', () => {
    const edited = order({ id: 'o-wang-3', status: 'held', revision: 2 });
    expect(decide(reviewCase, edited, { decision: 'approve', reasonCode: 'within_scope', orderRevision: 1 })).toEqual({ ok: false, error: 'stale_revision' });
    expect(decide(reviewCase, edited, { decision: 'approve', reasonCode: 'within_scope', orderRevision: 2 })).toEqual({ ok: false, error: 'stale_revision' });
  });
  it('the case must belong to the order', () => {
    expect(decide(reviewCase, heldLi, { decision: 'reject', reasonCode: 'other_policy', orderRevision: 1 })).toEqual({ ok: false, error: 'not_found' });
  });
  it('lists the approved reject reasons, with no free text', () => {
    expect([...REJECT_REASONS]).toEqual([
      'out_of_scope_medical',
      'out_of_scope_medical_accompaniment',
      'out_of_scope_intimate',
      'out_of_scope_lifting',
      'out_of_scope_overnight',
      'financial_handling',
      'off_platform_payment',
      'other_policy',
    ]);
  });
});
