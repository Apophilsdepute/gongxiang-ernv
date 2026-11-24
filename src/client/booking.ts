// M06 Batch 3 (T5): client-side shapes and pure helpers for the booking screens (A01, 我的预约,
// OPS visit consent, the requester-only F02 panel, the D3 meeting-detail sheet).
//
// The client only DISPLAYS the server's allowlisted projections. Every button comes from the
// server's `actions_allowed` / `decisions_allowed` (R3); eligibility is never inferred client-side
// (B3-R4: Book only when booking-options.can_create is true). Nothing here is authorization.
//
// FC-B3-3 (uncertain payment): one UUIDv4 per unresolved payment attempt; a network error / 5xx
// never creates a new key and never retries automatically. "Check payment status" is a GET only;
// "Retry original payment request" is an explicit POST with the SAME key, offered only after an
// authorized read shows the booking still pending AND payable at the attempt's version.
//
// B3-R5 (D3 lifetime): the meeting detail lives only in the sheet's component state under an
// access token (booking, persona, epoch, open sequence); a late response for an invalidated token
// is dropped. It never enters storage, the URL, history or a shared cache.

export type BookingStatus = 'pending' | 'confirmed' | 'void' | 'cancelled';
export type SubStage = 'awaiting_venue' | 'awaiting_consent' | 'awaiting_payment' | 'stale' | null;
export type Phase = 'before_start' | 'in_window' | 'after_end' | null;
export type BookingAction = 'venue_accept' | 'venue_decline' | 'consent_grant' | 'consent_refuse' | 'consent_withdraw' | 'pay' | 'cancel';
export type RescheduleState = 'none' | 'one_used' | 'ended';

type Common = {
  booking_id: string;
  status: BookingStatus;
  end_reason: string | null;
  sub_stage: SubStage;
  phase: Phase;
  version: number;
  start_local: string;
  duration_min: number;
  amount_fen: number;
  category: string;
  place_type: string;
  area_code: string;
  venue_accepted: boolean;
  actions_allowed: BookingAction[];
  venue_label_zh: string;
  venue_label_en: string;
};
/** Requester / self-recipient projection (party venue label, consent and payment status). */
export type PartyBooking = Common & {
  proposal_id: string;
  recipient_display_name: string;
  companion_alias: string;
  consent_status: 'pending' | 'granted' | 'refused' | 'withdrawn';
  payment_status: 'not_paid' | 'paid_simulated' | 'released_simulated';
  reschedule_state: RescheduleState;
};
/** Companion projection: public venue label only; no requester/recipient identity, no D3. */
export type CompanionBooking = Common & { meeting_detail_available: boolean };
export type BookingView = PartyBooking | CompanionBooking;
export type BookingList = { items: BookingView[]; total: number };

export const isParty = (b: BookingView): b is PartyBooking => 'proposal_id' in b;
export const isCompanion = (b: BookingView): b is CompanionBooking => 'meeting_detail_available' in b;

export type VenueOption = { meeting_place_id: string; kind: 'home' | 'public'; label_zh: string; label_en: string };
export type BookingOptions = {
  proposal_id: string;
  expected_revision: number;
  can_create: boolean;
  unavailable_reason: string | null;
  live_booking_id: string | null;
  reschedule_state: RescheduleState;
  venues: VenueOption[];
};
/** The requester-only F02 summary on the proposal projection. */
export type BookingSummary = { id: string; status: BookingStatus; sub_stage: SubStage } | null;

export type OpsDecision = 'grant' | 'refuse' | 'withdraw';
export type OpsItem = {
  booking_id: string;
  version: number;
  status: BookingStatus;
  sub_stage: SubStage;
  phase: Phase;
  start_local: string;
  duration_min: number;
  category: string;
  place_type: string;
  area_code: string;
  venue_label_zh: string;
  venue_label_en: string;
  recipient_display_name: string;
  companion_alias: string;
  decisions_allowed: OpsDecision[];
};
export type OpsList = { items: OpsItem[]; total: number };
export type MeetingDetail = { booking_id: string; recipient_display_name: string; detail_zh: string; detail_en: string };

export const BOOKING_ID_RE = /^bk-[0-9a-f]{16}$/;
const UUID_V4_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

/** Structural check of a projection for THIS booking (never trust an unexpected body). */
export function isBookingView(d: unknown, id?: string): d is BookingView {
  if (typeof d !== 'object' || d === null) return false;
  const b = d as Partial<BookingView>;
  return typeof b.booking_id === 'string' && (id === undefined || b.booking_id === id) && Array.isArray(b.actions_allowed) && typeof b.version === 'number';
}

/** The one status label for a booking (server-derived fields only). */
export type BookingBadge = 'awaiting_venue' | 'awaiting_consent' | 'awaiting_payment' | 'stale' | 'confirmed' | 'in_window' | 'after_end' | 'cancelled' | 'void';
export function badgeOf(b: Pick<BookingView, 'status' | 'sub_stage' | 'phase'>): BookingBadge {
  if (b.status === 'pending') return b.sub_stage ?? 'stale';
  if (b.status === 'confirmed') return b.phase === 'in_window' ? 'in_window' : b.phase === 'after_end' ? 'after_end' : 'confirmed';
  return b.status;
}
export function summaryBadge(s: NonNullable<BookingSummary>): BookingBadge {
  return badgeOf({ status: s.status, sub_stage: s.sub_stage, phase: null });
}

export const allowed = (b: Pick<BookingView, 'actions_allowed'>, a: BookingAction) => b.actions_allowed.includes(a);

/** Unavailable reasons the panel can explain; anything else is shown generically. */
export const UNAVAILABLE_REASONS = [
  'booking_unavailable',
  'booking_exists',
  'booking_confirmed',
  'recipient_declined',
  'reschedule_required',
  'reschedule_used',
] as const;
export type UnavailableReason = (typeof UNAVAILABLE_REASONS)[number] | 'other';
export const reasonOf = (code: string | null): UnavailableReason | null =>
  code === null ? null : (UNAVAILABLE_REASONS as readonly string[]).includes(code) ? (code as UnavailableReason) : 'other';

/**
 * B3-R4: the Book action is offered ONLY for an agreed proposal whose server options say
 * can_create, with at least one server-listed venue. Never inferred from the absence of a booking.
 */
export function canOfferBook(proposalStatus: string, options: BookingOptions | null): boolean {
  return proposalStatus === 'agreed' && options !== null && options.can_create && options.venues.length > 0;
}

/**
 * FC-B3-2: `one_used` means one recipient decline has occurred — NOT that a rescheduling was
 * already exercised. The explanation therefore depends on the server's actual reason.
 */
export type OptionDNote = 'none' | 'after_first_decline' | 'reschedule_required' | 'reschedule_used' | 'ended';
export function optionDNote(o: Pick<BookingOptions, 'reschedule_state' | 'unavailable_reason'> | null): OptionDNote {
  if (!o) return 'none';
  if (o.reschedule_state === 'ended') return 'ended'; // two declines: the request is over
  const r = effectiveReason(o);
  if (r === 'reschedule_used') return 'reschedule_used';
  if (r === 'reschedule_required') return 'reschedule_required';
  return o.reschedule_state === 'one_used' ? 'after_first_decline' : 'none';
}

/**
 * The server answers `recipient_declined` both for the declined revision itself (Option D D-1, one
 * decline so far) and after the second decline. Only `reschedule_state` tells them apart: with a
 * single decline the declined terms simply cannot be booked again, which the user experiences as
 * "a new start time or duration is required".
 */
export function effectiveReason(o: Pick<BookingOptions, 'reschedule_state' | 'unavailable_reason'>): UnavailableReason | null {
  const r = reasonOf(o.unavailable_reason);
  return r === 'recipient_declined' && o.reschedule_state === 'one_used' ? 'reschedule_required' : r;
}

// ---- Payment attempt (FC-B3-3) -------------------------------------------------------------

type CryptoLike = { randomUUID?: () => string } | undefined;
/** A secure UUIDv4, or null (fail closed: no Math.random fallback, no insecure context). */
export function secureUuid(crypto: CryptoLike, isSecureContext: boolean): string | null {
  if (!isSecureContext || !crypto || typeof crypto.randomUUID !== 'function') return null;
  const k = crypto.randomUUID();
  return UUID_V4_RE.test(k) ? k : null;
}

/** One unresolved payment attempt: its key and the version it was submitted for. */
export type PayAttempt = { key: string; expectedVersion: number; bookingId: string };

export const isUncertain = (status: number) => status === 0 || status >= 500;

/** The outcome of the pay POST itself. */
export type PayPost = { kind: 'paid' } | { kind: 'refused' } | { kind: 'lost_access' } | { kind: 'uncertain' };
export function payPostOutcome(status: number, body: unknown, attempt: PayAttempt): PayPost {
  if (status === 200) return isBookingView(body, attempt.bookingId) && body.status === 'confirmed' ? { kind: 'paid' } : { kind: 'uncertain' };
  if (isUncertain(status) || (status >= 200 && status < 300)) return { kind: 'uncertain' };
  if (status === 401 || status === 404) return { kind: 'lost_access' };
  return { kind: 'refused' };
}

/**
 * Reconciliation of an uncertain payment through an AUTHORIZED READ (GET) only:
 * - confirmed                                      → paid (resolved; the attempt ends)
 * - pending, `pay` advertised, same version        → retry_allowed (explicit POST, SAME key)
 * - access lost (401/403/404)                      → lost_access (payment blocked)
 * - anything else (still unclear, changed, error)  → inconclusive (payment stays locked)
 */
export type PayReconcile = 'paid' | 'retry_allowed' | 'lost_access' | 'inconclusive';
export function reconcilePay(attempt: PayAttempt, status: number, body: unknown): PayReconcile {
  if (status === 401 || status === 403 || status === 404) return 'lost_access';
  if (status !== 200 || !isBookingView(body, attempt.bookingId)) return 'inconclusive';
  if (body.status === 'confirmed') return 'paid';
  if (body.status === 'pending' && allowed(body, 'pay') && body.version === attempt.expectedVersion) return 'retry_allowed';
  return 'inconclusive';
}

// ---- D3 lifetime (B3-R5) ------------------------------------------------------------------

export type D3Token = { bookingId: string; persona: string | null; epoch: number; seq: number };
export const sameToken = (a: D3Token | null, b: D3Token | null) =>
  a !== null && b !== null && a.bookingId === b.bookingId && a.persona === b.persona && a.epoch === b.epoch && a.seq === b.seq;

/** Whether an open D3 sheet must be discarded now. */
export function d3MustClose(x: {
  token: D3Token | null;
  current: { bookingId: string; persona: string | null; epoch: number };
  viewStatus: number | null;
  detailAvailable: boolean | null;
}): boolean {
  if (x.token === null) return false;
  if (x.token.bookingId !== x.current.bookingId || x.token.persona !== x.current.persona || x.token.epoch !== x.current.epoch) return true;
  if (x.viewStatus === 401 || x.viewStatus === 403 || x.viewStatus === 404) return true;
  return x.detailAvailable === false;
}

/** Shape check of the D3 payload for THIS booking. */
export const isMeetingDetail = (d: unknown, id: string): d is MeetingDetail =>
  typeof d === 'object' && d !== null && (d as MeetingDetail).booking_id === id && typeof (d as MeetingDetail).detail_zh === 'string';
