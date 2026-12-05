// M10 Batch 1 T1 (AUTH-M10-B1; M10_PLAN.md §C.1, §C.2, §Q.1, §Q.2): pure favorite and recurrence rules.
// No I/O. A plan is an intention record, never a commitment (I-5): nothing here creates a proposal, booking,
// consent, charge or obligation. An instance's effective state is DERIVED from the accepted M05–M07 records
// (one source of truth, §Q.2) and never stored.
import { DURATIONS, ORDER_CATEGORIES, PLACE_TYPES } from './orders.ts';

export type FavoriteRow = {
  id: string;
  owner_account_id: string;
  recipient_id: string | null;
  profile_id: string;
  created_at: string;
  removed_at: string | null;
};
export type RebookLinkRow = { proposal_id: string; source_booking_id: string; created_at: string };

/** §Q.1: self scope (recipient NULL) or manager scope (acting for that recipient). */
export const favoriteScope = (f: Pick<FavoriteRow, 'recipient_id'>): 'self' | 'manager' => (f.recipient_id === null ? 'self' : 'manager');
export const isActiveFavorite = (f: Pick<FavoriteRow, 'removed_at'>): boolean => f.removed_at === null;
/**
 * §Q.1 visibility of a favorite to a viewer: only its owner; a manager favorite only while that manager may act
 * for the recipient now. Hidden rows are never deleted and never counted.
 */
export function favoriteVisibleTo(f: Pick<FavoriteRow, 'owner_account_id' | 'recipient_id' | 'removed_at'>, viewer: string, managerMayAct: (recipientId: string) => boolean): boolean {
  if (f.removed_at !== null || f.owner_account_id !== viewer) return false;
  return f.recipient_id === null || managerMayAct(f.recipient_id);
}

export const PLAN_STATUSES = ['active', 'ended'] as const;
export type PlanStatus = (typeof PLAN_STATUSES)[number];
export const PLAN_ENDED_BY = ['owner', 'companion', 'system'] as const;
export const PLAN_END_REASONS = ['owner_end', 'companion_left', 'count_reached', 'end_date_reached', 'authority_lost'] as const;
export type PlanEndReason = (typeof PLAN_END_REASONS)[number];
/** The required `ended_by` of each end reason. */
export const END_REASON_BY: Readonly<Record<PlanEndReason, (typeof PLAN_ENDED_BY)[number]>> = {
  owner_end: 'owner',
  companion_left: 'companion',
  count_reached: 'system',
  end_date_reached: 'system',
  authority_lost: 'system',
};
/** Illustrative (§C.2). */
export const RECURRENCE_MAX_INSTANCES = 6;

export type RecurringPlanRow = {
  id: string;
  owner_account_id: string;
  recipient_id: string;
  profile_id: string;
  category: (typeof ORDER_CATEGORIES)[number];
  weekday: number;
  start_hm: string;
  duration_min: number;
  place_type: (typeof PLACE_TYPES)[number];
  max_instances: number;
  end_date: string | null;
  status: PlanStatus;
  ended_by: (typeof PLAN_ENDED_BY)[number] | null;
  ended_reason: PlanEndReason | null;
  version: number;
  client_id: string;
  created_at: string;
  updated_at: string;
};
export type RecurringInstanceRow = {
  id: string;
  plan_id: string;
  seq: number;
  slot_date: string;
  proposal_id: string | null;
  skipped_at: string | null;
  version: number;
  client_id: string;
  created_at: string;
  updated_at: string;
};

export const INSTANCE_STATES = [
  'pending',
  'skipped',
  'offered',
  'agreed',
  'booking_pending',
  'confirmed',
  'completed',
  'ended_other',
  'refused',
  'withdrawn',
  'expired',
  'cancelled',
] as const;
export type InstanceState = (typeof INSTANCE_STATES)[number];
/** §Q.2: outstanding instances block the next offer. */
export const OUTSTANDING_STATES: readonly InstanceState[] = ['offered', 'agreed', 'booking_pending'];

const PAYOUT_CLOSES = ['completed', 'auto_settled', 'moderator_payout'];

export type InstanceFacts = {
  skipped: boolean;
  proposalStatus: 'open' | 'agreed' | 'rejected' | 'withdrawn' | 'lapsed' | null;
  booking: { status: 'pending' | 'confirmed' | 'void' | 'cancelled'; endReason: string | null } | null;
  visitCloseReason: string | null;
  slotPassed: boolean;
};

/** The derived effective state (§Q.2 table). */
export function deriveInstanceState(f: InstanceFacts): InstanceState {
  if (f.skipped) return 'skipped';
  if (f.proposalStatus === null) return f.slotPassed ? 'expired' : 'pending';
  if (f.booking !== null) {
    const b = f.booking;
    if (b.status === 'cancelled') return 'cancelled';
    if (b.status === 'void') return b.endReason === 'consent_refused' ? 'refused' : 'ended_other';
    if (b.status === 'pending') return 'booking_pending';
    if (f.visitCloseReason !== null) return PAYOUT_CLOSES.includes(f.visitCloseReason) ? 'completed' : 'ended_other';
    return 'confirmed';
  }
  switch (f.proposalStatus) {
    case 'open':
      return f.slotPassed ? 'expired' : 'offered';
    case 'agreed':
      return f.slotPassed ? 'expired' : 'agreed';
    case 'rejected':
      return 'refused';
    case 'withdrawn':
      return 'withdrawn';
    case 'lapsed':
      return 'expired';
  }
}

export const isOutstanding = (s: InstanceState): boolean => OUTSTANDING_STATES.includes(s);
/** §C.2 / OD-M10-6: one outstanding instance at a time. */
export const canOfferNext = (siblings: readonly InstanceState[]): boolean => !siblings.some(isOutstanding);

/**
 * §Q.2 plan end: only an `offered` instance is withdrawn (owner) or declined (companion leave); an agreed
 * proposal or any booking is never cancelled by ending a plan.
 */
export function planEndEffect(s: InstanceState, by: 'owner' | 'companion' | 'system'): 'withdraw' | 'decline' | 'untouched' {
  if (s !== 'offered' || by === 'system') return 'untouched';
  return by === 'owner' ? 'withdraw' : 'decline';
}

export type PlanInput = { category: unknown; weekday: unknown; start_hm: unknown; duration_min: unknown; place_type: unknown; max_instances: unknown; end_date: unknown };
const HM = /^(?:[01][0-9]|2[0-3]):[0-5][0-9]$/;
const DATE = /^[0-9]{4}-(?:0[1-9]|1[0-2])-(?:0[1-9]|[12][0-9]|3[01])$/;

/** Structural plan validation. */
export function validatePlanInput(i: PlanInput): { ok: true } | { ok: false; field: keyof PlanInput } {
  if (typeof i.category !== 'string' || !(ORDER_CATEGORIES as readonly string[]).includes(i.category)) return { ok: false, field: 'category' };
  if (typeof i.weekday !== 'number' || !Number.isInteger(i.weekday) || i.weekday < 0 || i.weekday > 6) return { ok: false, field: 'weekday' };
  if (typeof i.start_hm !== 'string' || !HM.test(i.start_hm)) return { ok: false, field: 'start_hm' };
  if (typeof i.duration_min !== 'number' || !(DURATIONS as readonly number[]).includes(i.duration_min)) return { ok: false, field: 'duration_min' };
  if (typeof i.place_type !== 'string' || !(PLACE_TYPES as readonly string[]).includes(i.place_type)) return { ok: false, field: 'place_type' };
  if (typeof i.max_instances !== 'number' || !Number.isInteger(i.max_instances) || i.max_instances < 1 || i.max_instances > RECURRENCE_MAX_INSTANCES)
    return { ok: false, field: 'max_instances' };
  if (i.end_date !== null && i.end_date !== undefined && (typeof i.end_date !== 'string' || !DATE.test(i.end_date) || Number.isNaN(Date.parse(i.end_date))))
    return { ok: false, field: 'end_date' };
  return { ok: true };
}

/** The first date ≥ `fromDate` (YYYY-MM-DD) falling on `weekday` (0 = Sunday). Calendar arithmetic only. */
export function nextSlotDate(fromDate: string, weekday: number): string {
  const d = new Date(`${fromDate}T00:00:00.000Z`);
  const delta = (weekday - d.getUTCDay() + 7) % 7;
  return new Date(d.getTime() + delta * 86_400_000).toISOString().slice(0, 10);
}

/** §C.2: the plan ends automatically when the count or end date is reached. */
export function autoEndReason(p: Pick<RecurringPlanRow, 'max_instances' | 'end_date'>, offeredCount: number, nextSlot: string | null): 'count_reached' | 'end_date_reached' | null {
  if (offeredCount >= p.max_instances) return 'count_reached';
  if (p.end_date !== null && nextSlot !== null && nextSlot > p.end_date) return 'end_date_reached';
  return null;
}
