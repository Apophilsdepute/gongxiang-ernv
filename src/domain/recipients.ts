// Recipient access and family-manager authorization rules (M02; PR-001, 002, 012,
// 022, 023, 029, 030). Pure functions: the server must call these on every request.
// Manager authorization is activated only by a SIMULATED recipient confirmation
// recorded by the demo operator outside any persona (approved decision Q1); it never
// represents real consent or verification, and it is not visit consent (M06).
import { canOperate } from './access.ts';
import type { PersonaKind } from './personas.ts';
import { type AccountState, capabilitiesOf } from './verification.ts';

export type Actor = AccountState & { id: string };
export type RecipientRef = { id: string; self_account_id: string | null };

export const AUTH_STATUSES = ['pending', 'active', 'revoked'] as const;
export type AuthStatus = (typeof AUTH_STATUSES)[number];

export type ManagerAuth = {
  id: string;
  recipient_id: string;
  manager_account_id: string;
  status: AuthStatus;
};

export type Relation = 'self' | 'manager' | null;
export type Check<E extends string> = { ok: true } | { ok: false; error: E };

export const DECISIONS = ['confirm', 'revoke'] as const;
export type Decision = (typeof DECISIONS)[number];
export const isDecision = (x: unknown): x is Decision => DECISIONS.includes(x as Decision);

/** Raw relationship. Only ACTIVE authorizations for this recipient count (I3). */
export function relationTo(actor: { id: string }, recipient: RecipientRef, auths: readonly ManagerAuth[]): Relation {
  if (recipient.self_account_id !== null && recipient.self_account_id === actor.id) return 'self';
  const managing = auths.some(
    (a) => a.status === 'active' && a.recipient_id === recipient.id && a.manager_account_id === actor.id,
  );
  return managing ? 'manager' : null;
}

/**
 * Self: own record, readable whatever the account's capabilities or status (N1).
 * Manager: needs an active authorization AND requester eligibility (I1).
 */
export function canReadRecipient(actor: Actor, recipient: RecipientRef, auths: readonly ManagerAuth[]): boolean {
  const relation = relationTo(actor, recipient, auths);
  if (relation === 'self') return true;
  return relation === 'manager' && capabilitiesOf(actor).requester;
}

/** Acting for a recipient (e.g. creating orders in M03) always needs requester eligibility (I2). */
export function canActForRecipient(actor: Actor, recipient: RecipientRef, auths: readonly ManagerAuth[]): boolean {
  return relationTo(actor, recipient, auths) !== null && capabilitiesOf(actor).requester;
}

/** Operator tool: create a PENDING manager request. A second active manager is blocked at activation. */
export function canCreateManagerRequest(
  manager: { id: string; kind: PersonaKind; state: AccountState | null },
  recipient: RecipientRef,
): Check<'invalid_persona' | 'self_link_not_allowed' | 'manager_not_eligible'> {
  if (manager.kind !== 'account' || manager.state === null) return { ok: false, error: 'invalid_persona' };
  if (recipient.self_account_id === manager.id) return { ok: false, error: 'self_link_not_allowed' };
  if (!capabilitiesOf(manager.state).requester) return { ok: false, error: 'manager_not_eligible' };
  return { ok: true };
}

/** Simulated recipient confirmation: pending → active. Eligibility is re-checked now. */
export function canActivateManager(
  auth: ManagerAuth,
  managerState: AccountState,
  auths: readonly ManagerAuth[],
): Check<'invalid_transition' | 'manager_not_eligible' | 'active_manager_exists'> {
  if (nextAuthStatus(auth.status, 'confirm') === null) return { ok: false, error: 'invalid_transition' };
  if (!capabilitiesOf(managerState).requester) return { ok: false, error: 'manager_not_eligible' };
  const other = auths.some((a) => a.id !== auth.id && a.recipient_id === auth.recipient_id && a.status === 'active');
  if (other) return { ok: false, error: 'active_manager_exists' };
  return { ok: true };
}

/** pending → active (confirm); pending | active → revoked (revoke). revoked is terminal. */
export function nextAuthStatus(status: AuthStatus, decision: Decision): AuthStatus | null {
  if (decision === 'confirm') return status === 'pending' ? 'active' : null;
  return status === 'revoked' ? null : 'revoked';
}

/** The confirmation context: an operator in demo mode with NO acting persona (P-06). */
export function canUseConfirmationContext(
  session: { operator: boolean; actingPersonaId: string | null } | null,
  config: { demoMode: boolean },
): boolean {
  return canOperate(session, config) && session !== null && session.actingPersonaId === null;
}
