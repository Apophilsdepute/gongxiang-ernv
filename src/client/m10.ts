// M10 Batch 3 (AUTH-M10-B3; M10_PLAN.md §H; report §0.4, §0.10): the client side of favorites, rebooking,
// recurring plans, reviews, account status, appeals, moderator enforcement, reviews and appeals, and the policy.
// - Reads: the accepted M09 identity-bound poll (`useM9Live`, member mode): every M10 response carries `viewer`,
//   an answer for another identity is never applied, 401/403/404 are final for the screen.
// - Writes: POST through the accepted M08 `mutate` (X-Expected-Generation + expected_viewer, stale discard).
//   The favorites routes are PUT/DELETE: `api.putBound` / `api.deleteBound` (D-M10-B3-1, additive in api.ts), with
//   the identical identity checks.
// - Nothing here is authorization: the server decides; this keeps stale private data off the screen.
import { useRef } from 'preact/hooks';
import { api } from './api.ts';
import { dictionaries, type MessageKey } from './i18n.ts';
import { advance, canMutate, type Capture, capture, checkResponse, currentViewer, isCurrent, onIdentityChange, requestResync } from './identity.ts';
import { type MutResult, mutate, newClientMsgId } from './messaging.ts';
import { useM9Live } from './community.ts';

export const newClientId = newClientMsgId;

// ---- Server shapes ---------------------------------------------------------------------------------------------

export type Favorite = { profile_id: string; public_alias: string; created_at: string };
export type RebookPrefill = { profile_id: string; recipient_id: string; category: string; place_type: string; area_code: string; duration_min: number; price_fen: number };
export type InstanceState =
  | 'skipped'
  | 'offered'
  | 'agreed'
  | 'booking_pending'
  | 'confirmed'
  | 'completed'
  | 'ended_other'
  | 'refused'
  | 'withdrawn'
  | 'expired'
  | 'cancelled';
export type Plan = {
  id: string;
  status: 'active' | 'ended';
  ended_reason: string | null;
  version: number;
  recipient_id: string;
  profile_id: string;
  category: string;
  weekday: number;
  start_hm: string;
  duration_min: number;
  place_type: string;
  max_instances: number;
  end_date: string | null;
  created_at: string;
  instances: { id: string; seq: number; slot_date: string; state: InstanceState; proposal_id: string | null; booking_id: string | null }[];
  next: { available: boolean; reason: string | null; slot_date: string | null };
};
export type Removal = { decision_id: string; reason_code: string | null; appeal_deadline: string; appealable: boolean; appeal: AppealRef | null };
export type AppealRef = { id: string; status: string; outcome: string | null };
export type ReviewView = {
  viewer: string;
  eligibility: { state: 'open' | 'not_eligible' | 'not_a_reviewer' | 'dispute_open' | 'window_closed' | 'submitted' | 'account_restricted'; side: ReviewSide | null; window_ends_at: string | null };
  own: { id: string; side: ReviewSide; stars: number; tags: string[]; text: string | null; status: 'pending_review' | 'submitted' | 'published' | 'removed'; created_at: string; removal?: Removal } | null;
  counterpart: { submitted: boolean; review?: { id: string; stars: number; tags: string[]; text: string | null; month: string } };
};
export type ReviewSide = 'client_to_companion' | 'companion_to_client';
export type PublicReviews =
  | { viewer: string; state: 'few_reviews' }
  | { viewer: string; state: 'shown'; aggregate: { count: number; average: number; tags: Record<string, number> }; items: { stars: number; tags: string[]; text: string | null; month: string }[]; next_cursor: string | null };
export type OwnAction = {
  id: string;
  kind: string;
  reason_code: string | null;
  starts_at: string;
  ends_at: string | null;
  active: boolean;
  lifted: { basis: string; at: string } | null;
  appealable: boolean;
  appeal_deadline: string | null;
  appeal: AppealRef | null;
};
export type OwnEnforcement = { status: 'active' | 'restricted'; actions: OwnAction[] };
export type EligibleAppeal = {
  target_kind: 'content_decision' | 'review_decision';
  target_id: string;
  content_kind: 'post' | 'comment' | 'review';
  reason_code: string | null;
  decided_at: string;
  appeal_deadline: string;
  appealable: boolean;
  appeal: AppealRef | null;
};
export type AppealView = { id: string; target_kind: string; target_id: string; status: string; outcome: string | null; outcome_reason: string | null; created_at: string; decided_at: string | null };
export type EvidenceCandidate = { kind: 'incident' | 'content_decision' | 'message_report' | 'review'; id: string; category: string | null; at: string; target?: { kind: 'post' | 'comment'; id: string } };
export type ModItem = {
  id: string;
  trigger: string;
  priority: number;
  status: string;
  version: number;
  created_at: string;
  subject: { display_name: string; status: string };
  action: { id: string; kind: string; origin: string; starts_at: string; ends_at: string | null; active: boolean } | null;
  incident: { id: string; category: string; severity: string; status: string } | null;
  signals: { source_kind: string; qualified: boolean; counted: boolean; at: string; cluster: number }[];
  decision: { decision: string; decided_at: string } | null;
  evidence_candidates?: EvidenceCandidate[];
};
export type ModReview = { id: string; side: ReviewSide; status: string; version: number; stars: number; tags: string[]; text: string | null; rule_ids: string[]; created_at: string; reports: { id: string; reason: string; created_at: string }[] };
export type ModAppeal = { id: string; target_kind: string; version: number; statement: string; created_at: string; target: Record<string, string | null> };

// ---- Reads -----------------------------------------------------------------------------------------------------

/** An identity-bound polled read of an M10 member route (every M10 member response carries `viewer`). */
export const useM10 = <T>(path: string | null) => useM9Live<T>(path, 'member');

// ---- Writes ----------------------------------------------------------------------------------------------------

/** PUT/DELETE with the same identity binding and stale discard as the accepted `mutate` (POST). */
async function mutateMethod<T>(method: 'PUT' | 'DELETE', path: string, body: Record<string, unknown>, cap: Capture): Promise<MutResult<T>> {
  const viewer = currentViewer();
  if (!canMutate(cap) || viewer === null) return { kind: 'unavailable' };
  const send = method === 'PUT' ? api.putBound : api.deleteBound;
  const res = await send<T>(path, { ...body, expected_viewer: viewer }, cap.server);
  if (!isCurrent(cap)) return { kind: 'stale' };
  if (res.status === 401 || (res.status === 409 && (res.data as { error?: string } | null)?.error === 'viewer_changed')) {
    advance();
    requestResync();
    return { kind: 'stale' };
  }
  const check = res.data === null ? 'missing' : checkResponse(cap, res.data, res.generation);
  if (check === 'stale' || check === 'mismatch') return { kind: 'stale' };
  if (check === 'missing') return { kind: 'done', status: res.status === 0 ? 0 : -1, data: null };
  return { kind: 'done', status: res.status, data: res.data };
}

export function write<T>(method: 'POST' | 'PUT' | 'DELETE', path: string, body: Record<string, unknown> = {}, cap: Capture = capture()): Promise<MutResult<T>> {
  return method === 'POST' ? mutate<T>(path, body, cap) : mutateMethod<T>(method, path, body, cap);
}

// ---- The "make recurring" handoff ----------------------------------------------------------------------------

/**
 * A single-use, in-memory, identity-bound plan prefill (the M09 G3 pattern): set on a booking, taken by the plan
 * form. Dropped on any identity change, never persisted, never sends anything.
 */
let planPrefill: { p: RebookPrefill; cap: Capture } | null = null;
onIdentityChange(() => {
  planPrefill = null;
});
export function setPlanPrefill(p: RebookPrefill): void {
  planPrefill = { p, cap: capture() };
}
export function takePlanPrefill(): RebookPrefill | null {
  const x = planPrefill;
  planPrefill = null;
  return x && isCurrent(x.cap) ? x.p : null;
}

// ---- Presentation helpers ---------------------------------------------------------------------------------------

const ID = (prefix: string) => new RegExp(`^${prefix}-[0-9a-f]{16}$`);
export const isId = (prefix: string, v: unknown): v is string => typeof v === 'string' && ID(prefix).test(v);

/** Code → dictionary key with a generic fallback (unknown codes never break the screen). */
export function codeKey(group: string, code: string | null | undefined): MessageKey {
  const k = `m10.${group}.${code ?? ''}`;
  return (code && Object.hasOwn(dictionaries['zh-CN'], k) ? k : `m10.${group}.other`) as MessageKey;
}

const ERROR_KEYS: Record<string, MessageKey> = {
  account_restricted: 'm10.err.restricted',
  not_found: 'm10.err.unavailable',
  not_moderator: 'm10.err.unavailable',
  conflict_of_interest: 'm10.err.conflict',
  stale_version: 'm10.err.version',
  invalid_transition: 'm10.err.transition',
  review_exists: 'm10.err.reviewExists',
  review_not_eligible: 'm10.err.reviewNotEligible',
  dispute_open: 'm10.err.disputeOpen',
  window_closed: 'm10.err.windowClosed',
  report_exists: 'm10.err.reportExists',
  appeal_exists: 'm10.err.appealExists',
  appeal_window_closed: 'm10.err.appealWindowClosed',
  offer_not_yet_available: 'm10.err.offerNotYet',
  plan_ended: 'm10.err.planEnded',
  rebook_unavailable: 'm10.err.rebookUnavailable',
  duplicate_proposal: 'm10.err.duplicate',
  companion_not_eligible: 'm10.err.companionNotEligible',
  requester_not_eligible: 'm10.err.requesterNotEligible',
  content_prohibited: 'm10.err.prohibited',
  evidence_required: 'm10.err.evidence',
  rate_limited: 'm10.err.rate',
  invalid_body: 'm10.err.invalid',
  schedule_out_of_range: 'm10.errField.startLocal',
};
/**
 * The message for a refused M10 write. `invalid_field` names the term the server checked against the companion's
 * current profile (activity, place, area, time, duration, price), so the person learns which part to change.
 */
export function m10ErrorKey(status: number, code: unknown, field?: unknown): MessageKey {
  if (status === 0) return 'error.offline';
  if (status === -1) return 'error.msg.neutral';
  if (code === 'invalid_field') return codeKey('errField', typeof field === 'string' ? field : null);
  return (typeof code === 'string' && ERROR_KEYS[code]) || 'm10.err.generic';
}
export const errOf = (data: unknown): { code: unknown; reason: unknown; field: unknown } => ({
  code: (data as { error?: unknown } | null)?.error,
  reason: (data as { reason?: unknown } | null)?.reason,
  field: (data as { field?: unknown } | null)?.field,
});

/** Beijing-time date (YYYY-MM-DD) of an ISO instant: the demo shows every time in Beijing time. */
export const beijingDate = (iso: string) => new Date(Date.parse(iso) + 8 * 3_600_000).toISOString().slice(0, 10);

/**
 * The version a person was shown when they opened an item, kept until they ask for a refresh. A write carries it, so
 * a change made in between is refused as stale instead of being applied silently. After `refresh()` the next NEW
 * response (a different object from the one on screen when it was called) supplies the version again.
 */
export function useShownVersion(data: unknown, current: number | null): { version: number | null; refresh: () => void } {
  const shown = useRef<number | null>(null);
  const staleData = useRef<unknown>(undefined);
  if (current !== null && shown.current === null && data !== staleData.current) shown.current = current;
  return {
    version: shown.current,
    refresh: () => {
      shown.current = null;
      staleData.current = data;
    },
  };
}
