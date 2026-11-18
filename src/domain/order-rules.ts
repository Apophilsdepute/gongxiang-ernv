// Order access, lifecycle transitions and pure moderation rules (M03 T2; PR-001, 012, 022,
// 023, 024, 029, 030, 035; M03_PLAN.md §5–§6). Pure functions over trusted database state;
// the store and (later) routes call them on every request. Client input is only ever read
// for the specific fields named here; anything else it carries is ignored (O5).
import type { CaseSeverity, ScreeningOutcome } from './screening.ts';
import { type Actor, type Check, canActForRecipient, canReadRecipient, type ManagerAuth, type RecipientRef, relationTo } from './recipients.ts';
import { capabilitiesOf } from './verification.ts';

export const ORDER_STATUSES = ['draft', 'published', 'held', 'rejected', 'closed'] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];
export const CASE_STATUSES = ['open', 'decided', 'superseded'] as const;
export type CaseStatus = (typeof CASE_STATUSES)[number];
export const ROLES = ['moderator'] as const;
export type Role = (typeof ROLES)[number];

export const MOD_DECISIONS = ['approve', 'reject'] as const;
export type ModDecision = (typeof MOD_DECISIONS)[number];
export const APPROVE_REASONS = ['within_scope'] as const;
export const REJECT_REASONS = [
  'out_of_scope_medical',
  'out_of_scope_medical_accompaniment',
  'out_of_scope_intimate',
  'out_of_scope_lifting',
  'out_of_scope_overnight',
  'financial_handling',
  'off_platform_payment',
  'other_policy',
] as const;
export type ReasonCode = (typeof APPROVE_REASONS)[number] | (typeof REJECT_REASONS)[number];

export type RoleGrant = { persona_id: string; role: Role };
export type OrderRef = {
  id: string;
  requester_account_id: string;
  recipient_id: string;
  status: OrderStatus;
  revision: number;
};
export type CaseRef = {
  id: string;
  order_id: string;
  order_revision: number;
  severity: CaseSeverity;
  status: CaseStatus;
};

const isPositiveInt = (x: unknown): x is number => typeof x === 'number' && Number.isInteger(x) && x >= 1;

/** Plan §5: creating an order for a recipient is exactly M02's canActForRecipient. */
export function canCreateOrderFor(actor: Actor, recipient: RecipientRef, auths: readonly ManagerAuth[]): boolean {
  return canActForRecipient(actor, recipient, auths);
}

/**
 * The same rule with the error the API will return. A recipient the actor may not even
 * read (unrelated, revoked or ineligible manager) looks nonexistent (O4, I1). A self
 * recipient whose own account lacks requester eligibility gets requester_not_eligible (O3).
 */
export function checkCreateOrder(
  actor: Actor,
  recipient: RecipientRef,
  auths: readonly ManagerAuth[],
): Check<'not_found' | 'requester_not_eligible'> {
  if (relationTo(actor, recipient, auths) === null || !canReadRecipient(actor, recipient, auths)) {
    return { ok: false, error: 'not_found' };
  }
  if (!canCreateOrderFor(actor, recipient, auths)) return { ok: false, error: 'requester_not_eligible' };
  return { ok: true };
}

/** O1–O3: only the requesting account, and only while it may still read the recipient. */
export function canReadOrder(actor: Actor, order: OrderRef, recipient: RecipientRef, auths: readonly ManagerAuth[]): boolean {
  return (
    order.requester_account_id === actor.id &&
    order.recipient_id === recipient.id &&
    canReadRecipient(actor, recipient, auths)
  );
}

export function canModifyOrder(actor: Actor, order: OrderRef, recipient: RecipientRef, auths: readonly ManagerAuth[]): boolean {
  return (
    order.requester_account_id === actor.id &&
    order.recipient_id === recipient.id &&
    canActForRecipient(actor, recipient, auths)
  );
}

export type RequesterAction = 'edit' | 'submit' | 'close';
const ALLOWED_FROM: Record<RequesterAction, readonly OrderStatus[]> = {
  edit: ['draft', 'published', 'held'],
  submit: ['draft'],
  close: ['draft', 'published', 'held'],
};

/**
 * Access, optimistic revision and transition checks for a requester write (§6).
 * A repeated submit carries the old revision and is refused (duplicate-submit protection).
 */
export function checkRequesterAction(p: {
  actor: Actor;
  order: OrderRef;
  recipient: RecipientRef;
  auths: readonly ManagerAuth[];
  action: RequesterAction;
  expectedRevision: unknown;
}):
  | { ok: true }
  | { ok: false; error: 'not_found' | 'requester_not_eligible' | 'stale_revision' | 'invalid_transition' }
  | { ok: false; error: 'invalid_field'; field: 'expectedRevision' } {
  if (!canReadOrder(p.actor, p.order, p.recipient, p.auths)) return { ok: false, error: 'not_found' };
  if (!canModifyOrder(p.actor, p.order, p.recipient, p.auths)) return { ok: false, error: 'requester_not_eligible' };
  if (!isPositiveInt(p.expectedRevision)) return { ok: false, error: 'invalid_field', field: 'expectedRevision' };
  if (p.expectedRevision !== p.order.revision) return { ok: false, error: 'stale_revision' };
  if (!ALLOWED_FROM[p.action].includes(p.order.status)) return { ok: false, error: 'invalid_transition' };
  return { ok: true };
}

export function statusAfterSubmit(outcome: ScreeningOutcome): 'published' | 'held' {
  return outcome === 'pass' ? 'published' : 'held';
}

/** Drafts are not screened until submit; every edit of a submitted order is rescreened (OD-4). */
export function statusAfterEdit(status: OrderStatus, outcome: ScreeningOutcome | null): OrderStatus {
  if (status === 'draft') return 'draft';
  if (outcome === null) throw new Error('An edit of a submitted order requires a new screening');
  return statusAfterSubmit(outcome);
}

/** OD-8: authority only from a stored role grant, on an active, verified account. */
export function canModerate(actor: Actor, grants: readonly RoleGrant[]): boolean {
  const granted = grants.some((g) => g.persona_id === actor.id && g.role === 'moderator');
  return granted && capabilitiesOf(actor).requester;
}

export type DecideResult =
  | { ok: true; decision: ModDecision; reason_code: ReasonCode; next_order_status: 'published' | 'rejected' }
  | {
      ok: false;
      error:
        | 'not_moderator'
        | 'not_found'
        | 'invalid_decision'
        | 'invalid_reason'
        | 'conflict_of_interest'
        | 'case_not_open'
        | 'prohibited_not_approvable'
        | 'stale_revision';
    }
  | { ok: false; error: 'invalid_field'; field: 'orderRevision' };

/**
 * A moderator decision on a held order's open case (§6, §7.4). The case severity is read
 * ONLY from the stored case: a prohibited case can never be approved, whatever `input`
 * contains. The store additionally enforces this with a database CHECK.
 */
export function decideCase(p: {
  actor: Actor;
  grants: readonly RoleGrant[];
  kase: CaseRef;
  order: OrderRef;
  input: unknown;
}): DecideResult {
  if (!canModerate(p.actor, p.grants)) return { ok: false, error: 'not_moderator' };
  if (p.kase.order_id !== p.order.id) return { ok: false, error: 'not_found' };

  const input = (typeof p.input === 'object' && p.input !== null ? p.input : {}) as Record<string, unknown>;
  const decision = input.decision;
  if (!MOD_DECISIONS.includes(decision as ModDecision)) return { ok: false, error: 'invalid_decision' };
  const reasons: readonly string[] = decision === 'approve' ? APPROVE_REASONS : REJECT_REASONS;
  if (typeof input.reasonCode !== 'string' || !reasons.includes(input.reasonCode)) {
    return { ok: false, error: 'invalid_reason' };
  }
  if (!isPositiveInt(input.orderRevision)) return { ok: false, error: 'invalid_field', field: 'orderRevision' };

  if (p.order.requester_account_id === p.actor.id) return { ok: false, error: 'conflict_of_interest' };
  if (p.kase.status !== 'open' || p.order.status !== 'held') return { ok: false, error: 'case_not_open' };
  if (decision === 'approve' && p.kase.severity !== 'review') return { ok: false, error: 'prohibited_not_approvable' };
  if (input.orderRevision !== p.order.revision || p.kase.order_revision !== p.order.revision) {
    return { ok: false, error: 'stale_revision' };
  }
  return {
    ok: true,
    decision: decision as ModDecision,
    reason_code: input.reasonCode as ReasonCode,
    next_order_status: decision === 'approve' ? 'published' : 'rejected',
  };
}
