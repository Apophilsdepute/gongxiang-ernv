// M07 Batch 4 (AUTH-M07-B4): client-side shapes and pure helpers for the visit screens (visit sheet,
// completion/dispute, OPS visit desk, moderator queue, notices).
//
// The client only DISPLAYS the server's allowlisted projections. Every button comes from a server hint
// (`visit.actions_allowed`, `channel_actions`, `allowed_actions`); the server re-checks every request,
// so nothing here is authorization. Times are the server's own instants, shown in Beijing time; the
// demo timing policy is never recomputed here (it is illustrative, O-05/O-06 OPEN).
import { DISPUTE_REASONS, INCIDENT_CATEGORIES, INCIDENT_SEVERITIES } from '../domain/visits.ts';
import type { BookingView } from './booking.ts';
import { dictionaries, type MessageKey } from './i18n.ts';

export { DISPUTE_REASONS, INCIDENT_CATEGORIES, INCIDENT_SEVERITIES };

export type VisitState = 'scheduled' | 'arrived' | 'arrival_confirmed' | 'in_progress' | 'awaiting_review' | 'disputed' | 'needs_review' | 'closed';
export const VISIT_ACTIONS = [
  'arrive',
  'arrival_grant',
  'arrival_refuse',
  'check_in',
  'check_out',
  'late_check_out',
  'confirm',
  'dispute',
  'stop',
  'emergency',
  'no_show',
  'recipient_unavailable',
  'file_incident',
] as const;
export type VisitAction = (typeof VISIT_ACTIONS)[number];
export type Money = 'none' | 'held' | 'released' | 'paid_out';
export type Deadlines = { arrival_opens: string; start: string; end: string; closeout: string; review: string | null };
export type VisitView = { state: VisitState | null; version: number; phase: string | null; deadlines: Deadlines | null; actions_allowed: VisitAction[] };
export type M07Fields = { effective_status: string; visit: VisitView; money: Money };
export type M07Booking = BookingView & M07Fields;

/** Structural check of the M07 part of a booking projection (never trust an unexpected body). */
export function hasM07(b: unknown): b is M07Booking {
  if (typeof b !== 'object' || b === null) return false;
  const x = b as Partial<M07Booking>;
  return typeof x.effective_status === 'string' && typeof x.money === 'string' && typeof x.visit === 'object' && x.visit !== null && Array.isArray(x.visit.actions_allowed) && typeof x.visit.version === 'number';
}

/**
 * Ordering of two projections of ONE booking: M06 actions bump the booking version, M07 actions only
 * the visit version. A newer own result must never be replaced by an older poll (and vice versa).
 */
export function rankOf(b: Pick<BookingView, 'version'> & Partial<M07Fields>): [number, number] {
  return [b.version, b.visit?.version ?? 0];
}
export function isOlder(a: Pick<BookingView, 'version'> & Partial<M07Fields>, b: Pick<BookingView, 'version'> & Partial<M07Fields>): boolean {
  const [av, avv] = rankOf(a);
  const [bv, bvv] = rankOf(b);
  return av < bv || (av === bv && avv < bvv);
}

/** Route and body of each visit action (the displayed visit version is sent as expectedVersion). */
export const VISIT_ENDPOINT: Record<VisitAction, { path: string; extra?: Record<string, string>; versioned: boolean }> = {
  arrive: { path: 'arrive', versioned: true },
  arrival_grant: { path: 'arrival-decision', extra: { decision: 'grant' }, versioned: true },
  arrival_refuse: { path: 'arrival-decision', extra: { decision: 'refuse' }, versioned: true },
  check_in: { path: 'check-in', versioned: true },
  check_out: { path: 'check-out', versioned: true },
  late_check_out: { path: 'late-check-out', versioned: true },
  confirm: { path: 'confirm', versioned: true },
  dispute: { path: 'dispute', versioned: true },
  stop: { path: 'stop', versioned: true },
  emergency: { path: 'emergency', versioned: true },
  no_show: { path: 'no-show', versioned: true },
  recipient_unavailable: { path: 'unavailable', versioned: true },
  file_incident: { path: 'incidents', versioned: false },
};
export function visitRequest(action: VisitAction, version: number, fields: Record<string, string> = {}): { path: string; body: Record<string, unknown> } {
  const e = VISIT_ENDPOINT[action];
  const body: Record<string, unknown> = { ...(e.versioned ? { expectedVersion: version } : {}), ...(e.extra ?? {}), ...fields };
  return { path: e.path, body };
}

/** Actions that need an explicit, clearly worded confirmation of a safety or money consequence. */
export const DANGER_ACTIONS: ReadonlySet<VisitAction> = new Set(['arrival_refuse', 'stop', 'emergency', 'no_show', 'recipient_unavailable', 'dispute']);

/**
 * A dictionary key built from a server enum, or the fallback when the value is unknown (a future
 * server value must never break a screen; review B4 Info-8).
 */
export function dynKey(key: string, fallback: MessageKey): MessageKey {
  return Object.hasOwn(dictionaries['zh-CN'], key) && Object.hasOwn(dictionaries.en, key) ? (key as MessageKey) : fallback;
}

/** The localized status label of a booking's visit (server fields only). */
export function visitStatusKey(b: Pick<M07Booking, 'effective_status' | 'visit'>): MessageKey {
  const s = b.effective_status;
  if (s.startsWith('closed:')) return dynKey(`visit.closed.${s.slice('closed:'.length)}`, 'visit.state.closed');
  if (s === 'visit_active' && b.visit.state) return dynKey(`visit.state.${b.visit.state}`, 'visit.state.visit_active');
  return dynKey(`visit.state.${s}`, 'visit.state.visit_active');
}
export const moneyKey = (m: Money) => dynKey(`visit.money.${m}`, 'visit.money.none');

/** "MM-DD HH:mm" in Beijing time (UTC+8, no DST) from a server instant; independent of the browser zone. */
export function beijingTime(iso: string | null | undefined): string {
  if (typeof iso !== 'string') return '—';
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return '—';
  return new Date(ms + 8 * 3_600_000).toISOString().slice(5, 16).replace('T', ' ');
}

/** Server refusal codes of the visit, OPS and moderator routes → localized explanations. */
const VISIT_ERRORS: Record<string, MessageKey> = {
  stale_version: 'visit.err.stale',
  visit_state_changed: 'visit.err.stale',
  stale_revision: 'visit.err.stale',
  visit_closed: 'visit.err.closed',
  visit_settled: 'visit.err.settled',
  visit_closeout_pending: 'visit.err.closeoutPending',
  visit_window_ended: 'visit.err.windowEnded',
  arrival_not_open: 'visit.err.arrivalNotOpen',
  no_show_too_early: 'visit.err.tooEarly',
  unavailable_too_early: 'visit.err.tooEarly',
  check_out_still_open: 'visit.err.checkoutOpen',
  review_window_closed: 'visit.err.reviewClosed',
  incident_open: 'visit.err.incidentOpen',
  payout_on_hold: 'visit.err.payoutOnHold',
  requester_restricted: 'visit.err.restricted',
  companion_not_eligible: 'visit.err.restricted',
  recipient_not_eligible: 'visit.err.restricted',
  conflict_of_interest: 'visit.err.conflict',
  clock_not_forward: 'visit.err.clockNotForward',
  invalid_transition: 'visit.err.transition',
  invalid_field: 'visit.err.invalid',
  confirmation_context_required: 'visit.err.context',
  not_found: 'visit.err.notFound',
};
export function visitErrorKey(status: number, data: unknown): MessageKey {
  const code = typeof data === 'object' && data !== null ? (data as { error?: unknown }).error : undefined;
  if (typeof code === 'string' && Object.hasOwn(VISIT_ERRORS, code)) return VISIT_ERRORS[code]!;
  if (status === 0 || status >= 500) return 'visit.err.uncertain';
  if (status === 401) return 'orders.noPersona';
  return 'visit.err.generic';
}

// ---- OPS and moderator projections ------------------------------------------------------------

export type OpsVisitItem = {
  booking_id: string;
  start_local: string;
  duration_min: number;
  effective_status: string;
  visit_state: VisitState | null;
  visit_version: number;
  recipient_channel: 'operator_simulation' | 'self_account';
  channel_actions: VisitAction[];
};
export type ClockView = { demo_time: string; offset_ms: number; high_water_ms: number; simulated: boolean; wall_time?: string };
export type SweepResult = { booking_id: string; outcome: 'settled' | 'needs_review' | 'skipped'; reason: string };
export const CLOCK_ADVANCES = ['15m', '1h', '1d'] as const;
export const CLOCK_TARGETS = ['A', 'S', 'E', 'G', 'D'] as const;

export type ModVisitItem = {
  booking_id: string;
  effective_status: string;
  visit_state: VisitState | null;
  visit_version: number;
  review_reason: string | null;
  dispute: { reason_code: string; status: string; resolution: string | null } | null;
  blocking_incidents: { open: number; triaged: number };
  settlement: 'none' | 'payout' | 'release';
  money: Money;
  allowed_actions: ('payout' | 'release')[];
  payout_blocked_by: 'incident_open' | null;
  conflict_of_interest: boolean;
};
export type ModIncidentItem = {
  incident_id: string;
  booking_id: string;
  category: string;
  severity: 'urgent' | 'routine';
  status: 'open' | 'triaged' | 'closed';
  blocking: boolean;
  post_settlement: boolean;
  reporter_role: string;
  created_at: string;
  updated_at: string;
  effective_status: string;
  settlement: 'none' | 'payout' | 'release';
  allowed_actions: ('triage' | 'close')[];
  demo_notice: string | null;
  conflict_of_interest: boolean;
};
export type ModQueue = { incidents: ModIncidentItem[]; visits: ModVisitItem[] };

export type NoticeItem = { id: string; booking_id: string; type: string; at: string };
export type NoticeList = { items: NoticeItem[]; total: number };

/** A short, non-identifying reference for an opaque booking id (the last 6 hex digits). */
export const shortRef = (id: string) => id.slice(-6);
