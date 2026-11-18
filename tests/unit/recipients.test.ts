// M02 T2: recipient access and manager-authorization rules
// (PR-001, 002, 012, 022, 023, 029, 030; P-04, P-05, P-06; AT-18; invariants I1–I3).
import { describe, expect, it } from 'vitest';
import {
  type Actor,
  canActForRecipient,
  canActivateManager,
  canCreateManagerRequest,
  canReadRecipient,
  canUseConfirmationContext,
  isDecision,
  type ManagerAuth,
  nextAuthStatus,
  type RecipientRef,
  relationTo,
} from '../../src/domain/recipients.ts';

const verified = { phone: 'passed', identity: 'passed' } as const;
const daughter: Actor = { id: 'p-li-daughter', age: 45, status: 'active', checks: { ...verified } };
const wang: Actor = { id: 'p-wang', age: 73, status: 'active', checks: { ...verified } };
const chen: Actor = {
  id: 'p-chen',
  age: 21,
  status: 'active',
  checks: { ...verified, student: 'passed', orientation: 'passed' },
};
const lin: Actor = { id: 'p-community', age: 30, status: 'active', checks: {} };

const rLi: RecipientRef = { id: 'r-li', self_account_id: null };
const rWang: RecipientRef = { id: 'r-wang', self_account_id: 'p-wang' };

const active: ManagerAuth = { id: 'ma-li-1', recipient_id: 'r-li', manager_account_id: 'p-li-daughter', status: 'active' };
const auths: ManagerAuth[] = [active];

describe('relationTo / canReadRecipient / canActForRecipient', () => {
  it('lets the active manager read and act for the assigned recipient', () => {
    expect(relationTo(daughter, rLi, auths)).toBe('manager');
    expect(canReadRecipient(daughter, rLi, auths)).toBe(true);
    expect(canActForRecipient(daughter, rLi, auths)).toBe(true);
  });

  it('denies a manager any unrelated recipient (P-04)', () => {
    expect(relationTo(daughter, rWang, auths)).toBeNull();
    expect(canReadRecipient(daughter, rWang, auths)).toBe(false);
    expect(canActForRecipient(daughter, rWang, auths)).toBe(false);
  });

  it('denies unrelated accounts, including a verified companion (P-04)', () => {
    for (const a of [chen, lin, wang]) {
      expect(canReadRecipient(a, rLi, auths), a.id).toBe(false);
      expect(canActForRecipient(a, rLi, auths), a.id).toBe(false);
    }
  });

  it('ignores an active authorization that belongs to a different recipient', () => {
    const other: ManagerAuth = { ...active, id: 'x', recipient_id: 'r-wang' };
    expect(canReadRecipient(daughter, rLi, [other])).toBe(false);
  });

  it('grants nothing for pending or revoked authorizations (I3, AT-18)', () => {
    for (const status of ['pending', 'revoked'] as const) {
      const list = [{ ...active, status }];
      expect(relationTo(daughter, rLi, list), status).toBeNull();
      expect(canReadRecipient(daughter, rLi, list), status).toBe(false);
      expect(canActForRecipient(daughter, rLi, list), status).toBe(false);
    }
  });

  it('removes BOTH manager read and act when requester eligibility is lost (I1)', () => {
    const lost: Actor[] = [
      { ...daughter, checks: { phone: 'passed', identity: 'pending' } },
      { ...daughter, checks: { phone: 'failed', identity: 'passed' } },
      { ...daughter, checks: {} },
      { ...daughter, status: 'restricted' },
    ];
    for (const a of lost) {
      expect(canReadRecipient(a, rLi, auths), JSON.stringify(a)).toBe(false);
      expect(canActForRecipient(a, rLi, auths), JSON.stringify(a)).toBe(false);
    }
  });

  it('lets an account read its own recipient profile regardless of capabilities (N1)', () => {
    expect(relationTo(wang, rWang, [])).toBe('self');
    expect(canReadRecipient(wang, rWang, [])).toBe(true);
    expect(canActForRecipient(wang, rWang, [])).toBe(true);
  });

  it('never lets self read imply self act (I2)', () => {
    for (const a of [{ ...wang, status: 'restricted' as const }, { ...wang, checks: { phone: 'passed' as const } }]) {
      expect(canReadRecipient(a, rWang, []), JSON.stringify(a)).toBe(true);
      expect(canActForRecipient(a, rWang, []), JSON.stringify(a)).toBe(false);
    }
  });

  it('gives an accountless recipient no self relation for anyone', () => {
    const noSelf = { ...lin, id: 'p-li-recipient' };
    expect(relationTo(noSelf, rLi, [])).toBeNull();
  });
});

describe('canCreateManagerRequest', () => {
  const candidate = (a: Actor, kind: 'account' | 'recipient_profile' = 'account') => ({
    id: a.id,
    kind,
    state: kind === 'account' ? a : null,
  });

  it('accepts a requester-eligible account for an accountless recipient', () => {
    expect(canCreateManagerRequest(candidate(daughter), rLi)).toEqual({ ok: true });
  });

  it('allows a request even while another manager is active (P-05 is enforced at activation)', () => {
    expect(canCreateManagerRequest(candidate(wang), rLi)).toEqual({ ok: true });
  });

  it('rejects a recipient-only record or missing state as manager', () => {
    expect(canCreateManagerRequest(candidate(lin, 'recipient_profile'), rLi)).toEqual({
      ok: false,
      error: 'invalid_persona',
    });
  });

  it('rejects linking a recipient to its own self account', () => {
    expect(canCreateManagerRequest(candidate(wang), rWang)).toEqual({ ok: false, error: 'self_link_not_allowed' });
  });

  it('rejects a manager who is not requester-eligible', () => {
    expect(canCreateManagerRequest(candidate(lin), rLi)).toEqual({ ok: false, error: 'manager_not_eligible' });
    expect(canCreateManagerRequest(candidate({ ...daughter, status: 'restricted' }), rLi)).toEqual({
      ok: false,
      error: 'manager_not_eligible',
    });
  });
});

describe('canActivateManager', () => {
  const pendingWang: ManagerAuth = { id: 'ma-2', recipient_id: 'r-li', manager_account_id: 'p-wang', status: 'pending' };

  it('activates a pending request when no manager is active', () => {
    expect(canActivateManager(pendingWang, wang, [{ ...active, status: 'revoked' }, pendingWang])).toEqual({ ok: true });
  });

  it('refuses a second active manager for the same recipient (P-05)', () => {
    expect(canActivateManager(pendingWang, wang, [active, pendingWang])).toEqual({
      ok: false,
      error: 'active_manager_exists',
    });
  });

  it('does not count an active manager of a different recipient', () => {
    const elsewhere: ManagerAuth = { ...active, id: 'ma-9', recipient_id: 'r-wang' };
    expect(canActivateManager(pendingWang, wang, [elsewhere, pendingWang])).toEqual({ ok: true });
  });

  it('re-checks eligibility at activation time', () => {
    expect(canActivateManager(pendingWang, { ...wang, status: 'restricted' }, [pendingWang])).toEqual({
      ok: false,
      error: 'manager_not_eligible',
    });
  });

  it('only activates pending requests', () => {
    for (const status of ['active', 'revoked'] as const) {
      expect(canActivateManager({ ...pendingWang, status }, wang, []), status).toEqual({
        ok: false,
        error: 'invalid_transition',
      });
    }
  });
});

describe('nextAuthStatus', () => {
  it('follows pending → active → revoked, pending → revoked; revoked is terminal', () => {
    expect(nextAuthStatus('pending', 'confirm')).toBe('active');
    expect(nextAuthStatus('pending', 'revoke')).toBe('revoked');
    expect(nextAuthStatus('active', 'revoke')).toBe('revoked');
    expect(nextAuthStatus('active', 'confirm')).toBeNull();
    expect(nextAuthStatus('revoked', 'confirm')).toBeNull();
    expect(nextAuthStatus('revoked', 'revoke')).toBeNull();
  });

  it('accepts only confirm / revoke decisions', () => {
    expect(isDecision('confirm')).toBe(true);
    expect(isDecision('revoke')).toBe(true);
    for (const x of ['approve', 'activate', '', null, 1]) expect(isDecision(x)).toBe(false);
  });
});

describe('canUseConfirmationContext (P-06)', () => {
  const on = { demoMode: true };

  it('allows only an operator with no acting persona in demo mode', () => {
    expect(canUseConfirmationContext({ operator: true, actingPersonaId: null }, on)).toBe(true);
  });

  it('refuses while any persona is acting — including the manager themself', () => {
    for (const id of ['p-li-daughter', 'p-wang', 'p-chen']) {
      expect(canUseConfirmationContext({ operator: true, actingPersonaId: id }, on), id).toBe(false);
    }
  });

  it('refuses non-operators, missing sessions and demo mode off', () => {
    expect(canUseConfirmationContext({ operator: false, actingPersonaId: null }, on)).toBe(false);
    expect(canUseConfirmationContext(null, on)).toBe(false);
    expect(canUseConfirmationContext({ operator: true, actingPersonaId: null }, { demoMode: false })).toBe(false);
  });
});
