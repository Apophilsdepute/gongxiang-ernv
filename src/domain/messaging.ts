// M08 Batch 1 T1 (AUTH-M08-B1; M08_PLAN.md §C, §D, §K): pure messaging rules. No I/O.
// Social threads follow the approved R2-S model (OD-M8-12): one request per account pair, a single
// quarantined request message (seq 1), and only the declining recipient may reconsider. Restrictions
// are action-specific (IC-M8-1). Free text is never interpreted: nothing here reads a message body
// except to validate it (messaging-text.ts).
import { IDEMPOTENCY_KEY_RE } from './booking.ts';
import { normalizeBody } from './messaging-text.ts';

// ---- Catalogues and identifiers ----------------------------------------------------------------

export const THREAD_KINDS = ['social', 'booking'] as const;
export type ThreadKind = (typeof THREAD_KINDS)[number];
export const SOCIAL_STATES = ['requested', 'accepted', 'declined'] as const;
export type SocialState = (typeof SOCIAL_STATES)[number];
/** PROPOSED catalogue (M08_PLAN.md §E.1), structured only — no free text in reports. */
export const REPORT_CATEGORIES = ['harassment', 'spam', 'scam_or_off_platform_payment', 'safety_concern', 'inappropriate', 'other'] as const;
export const REPORT_STATUSES = ['open', 'closed'] as const;
export const REPORT_OUTCOMES = ['reviewed_no_action', 'reviewed_noted'] as const;

export const THREAD_ID_RE = /^th-[0-9a-f]{16}$/;
export const MESSAGE_ID_RE = /^ms-[0-9a-f]{16}$/;
export const BLOCK_ID_RE = /^bl-[0-9a-f]{16}$/;
export const REPORT_ID_RE = /^mr-[0-9a-f]{16}$/;
/** Opaque member handle (OD-M8-10, D1): never a persona id, never shown in booking projections. */
export const HANDLE_RE = /^mb-[0-9a-f]{16}$/;
/** Client message id: a lowercase UUID v4, the same format as the M06 payment idempotency key. */
export const CLIENT_MSG_ID_RE = IDEMPOTENCY_KEY_RE;

// ---- Stored rows (fixture-v8; column names match SQLite) -------------------------------------------

export type ReportCategory = (typeof REPORT_CATEGORIES)[number];
export type MemberHandleRow = { account_id: string; handle: string };
export type ThreadRow = {
  id: string;
  kind: ThreadKind;
  member_lo: string | null;
  member_hi: string | null;
  requester_account_id: string | null;
  state: SocialState | null;
  decided_by: string | null;
  decided_at: string | null;
  request_seq: number | null;
  booking_id: string | null;
  version: number;
  created_at: string;
  updated_at: string;
};
export type MessageRow = {
  id: string;
  thread_id: string;
  seq: number;
  sender_account_id: string;
  body: string;
  client_msg_id: string;
  created_at: string;
};
export type ThreadReadRow = { thread_id: string; account_id: string; last_read_seq: number; updated_at: string };
export type BlockRow = { id: string; blocker_account_id: string; blocked_account_id: string; created_at: string; lifted_at: string | null };
export type MessageReportRow = {
  id: string;
  message_id: string;
  reporter_account_id: string;
  category: ReportCategory;
  status: (typeof REPORT_STATUSES)[number];
  outcome: (typeof REPORT_OUTCOMES)[number] | null;
  closed_by: string | null;
  created_at: string;
  closed_at: string | null;
};

/** Illustrative classroom limits (OD-M8-20; M08_PLAN.md §E.5). */
export const PENDING_OUTGOING_MAX = 5;

// ---- Pairs ----------------------------------------------------------------------------------------

/** Canonical unordered account pair (member_lo < member_hi), or null for a self-pair. */
export function canonicalPair(a: string, b: string): { lo: string; hi: string } | null {
  if (a === b) return null;
  return a < b ? { lo: a, hi: b } : { lo: b, hi: a };
}

export type SocialThread = {
  id: string;
  member_lo: string;
  member_hi: string;
  requester_account_id: string;
  state: SocialState;
  decided_by: string | null;
  version: number;
};

export const isMember = (t: Pick<SocialThread, 'member_lo' | 'member_hi'>, account: string) => account === t.member_lo || account === t.member_hi;
export function otherMember(t: Pick<SocialThread, 'member_lo' | 'member_hi'>, account: string): string {
  return account === t.member_lo ? t.member_hi : t.member_lo;
}

// ---- Blocks (OD-M8-13; M08_PLAN.md §C.6) ----------------------------------------------------------

/** Active blocks between one caller and one other account, each direction separately. */
export type PairBlocks = { callerBlocksOther: boolean; otherBlocksCaller: boolean };

/** Social read: a member reads unless the other member has blocked them (a mutual block hides it from both). */
export const canReadSocial = (t: SocialThread, caller: string, b: PairBlocks) => isMember(t, caller) && !b.otherBlocksCaller;

// ---- Action-specific restriction (IC-M8-1; M08_PLAN.md §D.3) -----------------------------------------

/** Every M08 action. Only those in RESTRICTED_REFUSED are refused to a restricted account. */
export const MESSAGING_ACTIONS = [
  'read',
  'create_request',
  'accept',
  'decline',
  'reconsider',
  'send_social',
  'mark_read',
  'block',
  'lift_block',
  'report',
  'create_booking_thread',
  'send_booking',
] as const;
export type MessagingAction = (typeof MESSAGING_ACTIONS)[number];
export const RESTRICTED_REFUSED: readonly MessagingAction[] = ['create_request', 'create_booking_thread', 'send_booking'];
export const restrictionRefuses = (action: MessagingAction, accountActive: boolean) => !accountActive && RESTRICTED_REFUSED.includes(action);

// ---- Request creation (§C.2 table, column "requests") ----------------------------------------------------

export type CreateRefusal =
  | 'account_restricted'
  | 'request_not_allowed'
  | 'blocked_by_you'
  | 'request_pending'
  | 'incoming_request_pending'
  | 'conversation_exists'
  | 'incoming_request_declined_by_you';

export type CreateDecision = { kind: 'create' } | { kind: 'refuse'; error: CreateRefusal; threadId?: string };

/**
 * Decides a NEW request from `caller` to `target` (an exact replay is handled before this, §K IC-M8-2).
 * Order: action-specific restriction; the target's block on the caller (uniform request_not_allowed,
 * indistinguishable from an earlier decline); the caller's own block on the target; then the pair state.
 * The thread id is returned only when the caller can read that thread.
 */
export function decideCreateRequest(x: { caller: string; callerActive: boolean; thread: SocialThread | undefined; blocks: PairBlocks }): CreateDecision {
  if (restrictionRefuses('create_request', x.callerActive)) return { kind: 'refuse', error: 'account_restricted' };
  if (x.blocks.otherBlocksCaller) return { kind: 'refuse', error: 'request_not_allowed' };
  if (x.blocks.callerBlocksOther) return { kind: 'refuse', error: 'blocked_by_you' };
  const t = x.thread;
  if (!t) return { kind: 'create' };
  const mine = t.requester_account_id === x.caller;
  switch (t.state) {
    case 'requested':
      return mine ? { kind: 'refuse', error: 'request_pending', threadId: t.id } : { kind: 'refuse', error: 'incoming_request_pending', threadId: t.id };
    case 'accepted':
      return { kind: 'refuse', error: 'conversation_exists', threadId: t.id };
    case 'declined':
      return mine ? { kind: 'refuse', error: 'request_not_allowed' } : { kind: 'refuse', error: 'incoming_request_declined_by_you', threadId: t.id };
  }
}

/** Refusals that count toward the refused-attempt limiter (IC-M8-7). `blocked_by_you` is the caller's own fact. */
export const COUNTED_REFUSALS: readonly string[] = [
  'not_found',
  'request_not_allowed',
  'account_restricted',
  'request_pending',
  'conversation_exists',
  'incoming_request_pending',
  'incoming_request_declined_by_you',
  'too_many_pending_requests',
];

// ---- Request transitions (accept / decline / reconsider) ----------------------------------------------

export type Transition = 'accept' | 'decline' | 'reconsider';
export type TransitionDecision =
  | { kind: 'apply'; to: SocialState }
  | { kind: 'replay' }
  | { kind: 'refuse'; error: 'invalid_transition' | 'stale_version' };

/** Each edge, with the version it starts from: a requested thread is always version 1, a declined one version 2. */
const EDGES: Record<Transition, { from: SocialState; to: SocialState; fromVersion: number }> = {
  accept: { from: 'requested', to: 'accepted', fromVersion: 1 },
  decline: { from: 'requested', to: 'declined', fromVersion: 1 },
  reconsider: { from: 'declined', to: 'accepted', fromVersion: 2 },
};

/**
 * Only the non-requester acts; `reconsider` only by the member who declined. An exact repeat by the
 * same member of the transition that produced the current state (version = expected + 1) replays
 * with no write; any other version mismatch is stale.
 */
export function decideTransition(t: SocialThread, caller: string, action: Transition, expectedVersion: number): TransitionDecision {
  const edge = EDGES[action];
  const actorOk = isMember(t, caller) && caller !== t.requester_account_id && (action !== 'reconsider' || t.decided_by === caller);
  // A replay only when THIS edge produced the current state: from its own start version, by the same member.
  if (actorOk && expectedVersion === edge.fromVersion && t.version === expectedVersion + 1 && t.state === edge.to && t.decided_by === caller) {
    return { kind: 'replay' };
  }
  if (!actorOk || t.state !== edge.from) return { kind: 'refuse', error: 'invalid_transition' };
  if (t.version !== expectedVersion) return { kind: 'refuse', error: 'stale_version' };
  return { kind: 'apply', to: edge.to };
}

// ---- Social send (§D.4 steps 7–8; restriction never applies to social sends, IC-M8-1) -------------------

export function decideSocialSend(t: SocialThread, caller: string, b: PairBlocks): { ok: true } | { ok: false; error: 'request_not_accepted' | 'send_not_allowed' } {
  if (t.state !== 'accepted') return { ok: false, error: 'request_not_accepted' };
  if (b.callerBlocksOther || b.otherBlocksCaller) return { ok: false, error: 'send_not_allowed' };
  return { ok: true };
}

// ---- Strict bodies (untrusted input) -------------------------------------------------------------

export type BodyFail = { ok: false; error: 'invalid_body'; field: string };
const fail = (field: string): BodyFail => ({ ok: false, error: 'invalid_body', field });
const isRecord = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);
const onlyKeys = (x: Record<string, unknown>, keys: readonly string[]) =>
  Object.keys(x).length === keys.length && Object.keys(x).every((k) => keys.includes(k));
const isPosInt = (x: unknown): x is number => typeof x === 'number' && Number.isInteger(x) && x >= 1 && x <= 1_000_000;

/**
 * §D.4 step 2 input: the `expected_viewer` of a write body. Malformed → 400 before any lookup;
 * a well-formed value is compared with the session's own handle by the caller of this function.
 */
export function readExpectedViewer(input: unknown): { ok: true; expectedViewer: string } | BodyFail {
  if (!isRecord(input)) return fail('body');
  const v = input.expected_viewer;
  if (typeof v !== 'string' || !HANDLE_RE.test(v)) return fail('expected_viewer');
  return { ok: true, expectedViewer: v };
}

export function parseRequestBody(input: unknown): { ok: true; to: string; body: string; clientMsgId: string } | BodyFail {
  if (!isRecord(input) || !onlyKeys(input, ['to', 'body', 'client_msg_id', 'expected_viewer'])) return fail('body');
  if (typeof input.to !== 'string' || !HANDLE_RE.test(input.to)) return fail('to');
  if (typeof input.client_msg_id !== 'string' || !CLIENT_MSG_ID_RE.test(input.client_msg_id)) return fail('client_msg_id');
  const text = normalizeBody(input.body);
  if (!text.ok) return fail('body');
  return { ok: true, to: input.to, body: text.body, clientMsgId: input.client_msg_id };
}

export function parseSendBody(input: unknown): { ok: true; body: string; clientMsgId: string } | BodyFail {
  if (!isRecord(input) || !onlyKeys(input, ['body', 'client_msg_id', 'expected_viewer'])) return fail('body');
  if (typeof input.client_msg_id !== 'string' || !CLIENT_MSG_ID_RE.test(input.client_msg_id)) return fail('client_msg_id');
  const text = normalizeBody(input.body);
  if (!text.ok) return fail('body');
  return { ok: true, body: text.body, clientMsgId: input.client_msg_id };
}

export function parseTransitionBody(input: unknown): { ok: true; expectedVersion: number } | BodyFail {
  if (!isRecord(input) || !onlyKeys(input, ['expected_version', 'expected_viewer'])) return fail('body');
  if (!isPosInt(input.expected_version)) return fail('expected_version');
  return { ok: true, expectedVersion: input.expected_version };
}

export function parseReadBody(input: unknown): { ok: true; seq: number } | BodyFail {
  if (!isRecord(input) || !onlyKeys(input, ['seq', 'expected_viewer'])) return fail('body');
  if (typeof input.seq !== 'number' || !Number.isInteger(input.seq) || input.seq < 0 || input.seq > 2000) return fail('seq');
  return { ok: true, seq: input.seq };
}

export function parseBlockBody(input: unknown): { ok: true; handle: string } | BodyFail {
  if (!isRecord(input) || !onlyKeys(input, ['handle', 'expected_viewer'])) return fail('body');
  if (typeof input.handle !== 'string' || !HANDLE_RE.test(input.handle)) return fail('handle');
  return { ok: true, handle: input.handle };
}

export function parseLiftBody(input: unknown): { ok: true } | BodyFail {
  if (!isRecord(input) || !onlyKeys(input, ['expected_viewer'])) return fail('body');
  return { ok: true };
}

// ---- Rate limits (IC-M8-7; in memory, per account, real clock) ---------------------------------------

export const RATE_LIMITS = {
  messages: [
    { max: 10, windowMs: 10_000 },
    { max: 60, windowMs: 60_000 },
  ],
  requestCreations: [
    { max: 3, windowMs: 10 * 60_000 },
    { max: 10, windowMs: 60 * 60_000 },
  ],
  refusedRequests: { max: 10, windowMs: 10 * 60_000, lockMs: 10 * 60_000 },
} as const;

type Window = { readonly max: number; readonly windowMs: number };

/**
 * Account-keyed counters. Counted only on COMMITTED new writes (messages, request creations) or on the
 * listed refusals; replays never count and are answered before any check. A restart or a reset epoch
 * change clears everything (single loopback process; not a security boundary — L-M8-2).
 */
export class MessagingLimiter {
  readonly #now: () => number;
  #epoch: string | null = null;
  #messages = new Map<string, number[]>();
  #creations = new Map<string, number[]>();
  #refusals = new Map<string, number[]>();
  #lockedUntil = new Map<string, number>();

  constructor(now: () => number) {
    this.#now = now;
  }

  /** Clears every counter when the demo reset epoch changes. */
  syncEpoch(epoch: string): void {
    if (this.#epoch !== null && this.#epoch !== epoch) {
      this.#messages.clear();
      this.#creations.clear();
      this.#refusals.clear();
      this.#lockedUntil.clear();
    }
    this.#epoch = epoch;
  }

  static #within(list: number[] | undefined, now: number, w: Window): number {
    return (list ?? []).filter((t) => t > now - w.windowMs).length;
  }

  static #record(map: Map<string, number[]>, account: string, now: number, keepMs: number): void {
    const list = (map.get(account) ?? []).filter((t) => t > now - keepMs);
    list.push(now);
    map.set(account, list);
  }

  messageAllowed(account: string): boolean {
    const now = this.#now();
    return RATE_LIMITS.messages.every((w) => MessagingLimiter.#within(this.#messages.get(account), now, w) < w.max);
  }
  recordMessage(account: string): void {
    MessagingLimiter.#record(this.#messages, account, this.#now(), 60_000);
  }

  creationAllowed(account: string): boolean {
    const now = this.#now();
    return RATE_LIMITS.requestCreations.every((w) => MessagingLimiter.#within(this.#creations.get(account), now, w) < w.max);
  }
  recordCreation(account: string): void {
    MessagingLimiter.#record(this.#creations, account, this.#now(), 60 * 60_000);
  }

  /** True while the refused-attempt lock is active for this account. */
  refusalLocked(account: string): boolean {
    const until = this.#lockedUntil.get(account);
    return until !== undefined && this.#now() < until;
  }
  recordRefusal(account: string): void {
    if (this.refusalLocked(account)) return; // probes during a lockout neither count nor extend it
    const now = this.#now();
    const w = RATE_LIMITS.refusedRequests;
    MessagingLimiter.#record(this.#refusals, account, now, w.windowMs);
    if (MessagingLimiter.#within(this.#refusals.get(account), now, w) >= w.max) {
      this.#lockedUntil.set(account, now + w.lockMs);
      this.#refusals.delete(account);
    }
  }
}

// ---- Batch 2 (AUTH-M08-B2): booking threads (§C.3, §D.2), reports and moderation (§F) --------------------

/** Role labels shown in booking threads (§C.3): never a name, handle or account id. */
export const BOOKING_LABELS = ['companion', 'recipient', 'requester_self', 'family_manager'] as const;
export type BookingLabel = (typeof BOOKING_LABELS)[number];
/** Why a current reader cannot send in a booking thread right now (viewer-visible; §D.4 step 7). */
export const BOOKING_READ_ONLY_REASONS = ['pending_stale', 'booking_ended', 'booking_closed', 'under_review'] as const;
export type BookingReadOnlyReason = (typeof BOOKING_READ_ONLY_REASONS)[number];

/**
 * The booking phase for chat (OD-M8-4), from the ACCEPTED enums only: `effective_status` (M07) and the M06
 * `sub_stage`. Sendable: pending (not stale), scheduled, visit_active, awaiting_review. Everything else is
 * read-only with a reason; an unknown value fails closed (read-only).
 */
export function bookingChatPhase(effectiveStatus: string, subStage: string | null): { sendable: true } | { sendable: false; reason: BookingReadOnlyReason } {
  if (effectiveStatus === 'pending') return subStage === 'stale' || subStage === null ? { sendable: false, reason: 'pending_stale' } : { sendable: true };
  if (effectiveStatus === 'scheduled' || effectiveStatus === 'visit_active' || effectiveStatus === 'awaiting_review') return { sendable: true };
  if (effectiveStatus === 'void' || effectiveStatus === 'cancelled') return { sendable: false, reason: 'booking_ended' };
  if (effectiveStatus === 'disputed' || effectiveStatus === 'needs_review') return { sendable: false, reason: 'under_review' };
  return { sendable: false, reason: 'booking_closed' }; // closed:* and anything unexpected
}

export type BookingSendRefusal =
  | { ok: false; error: 'account_restricted' }
  | { ok: false; error: 'thread_read_only'; reason: BookingReadOnlyReason }
  | { ok: false; error: 'send_not_allowed' };

/**
 * Booking-thread send or create eligibility for a CURRENT reader (§C.3 S(K); §D.4 steps 6–8): the
 * action-specific restriction (IC-M8-1), then the phase, then a block in either direction with any other
 * current reader (neutral: never says who blocked whom).
 */
export function decideBookingSend(x: { callerActive: boolean; phase: ReturnType<typeof bookingChatPhase>; blockedWithReader: boolean }): { ok: true } | BookingSendRefusal {
  if (restrictionRefuses('send_booking', x.callerActive)) return { ok: false, error: 'account_restricted' };
  if (!x.phase.sendable) return { ok: false, error: 'thread_read_only', reason: x.phase.reason };
  if (x.blockedWithReader) return { ok: false, error: 'send_not_allowed' };
  return { ok: true };
}

/** POST /bookings/:id/thread: `{expected_viewer}` only. */
export function parseBookingThreadBody(input: unknown): { ok: true } | BodyFail {
  if (!isRecord(input) || !onlyKeys(input, ['expected_viewer'])) return fail('body');
  return { ok: true };
}

/** POST …/messages/:msgId/report: `{category, expected_viewer}`; the category from the closed catalogue. */
export function parseReportBody(input: unknown): { ok: true; category: ReportCategory } | BodyFail {
  if (!isRecord(input) || !onlyKeys(input, ['category', 'expected_viewer'])) return fail('body');
  if (typeof input.category !== 'string' || !(REPORT_CATEGORIES as readonly string[]).includes(input.category)) return fail('category');
  return { ok: true, category: input.category as ReportCategory };
}

export type ReportOutcome = (typeof REPORT_OUTCOMES)[number];
/** POST /api/mod/message-reports/:id/close: `{outcome, expected_viewer}`; no sanction exists (OD-M8-17). */
export function parseCloseBody(input: unknown): { ok: true; outcome: ReportOutcome } | BodyFail {
  if (!isRecord(input) || !onlyKeys(input, ['outcome', 'expected_viewer'])) return fail('body');
  if (typeof input.outcome !== 'string' || !(REPORT_OUTCOMES as readonly string[]).includes(input.outcome)) return fail('outcome');
  return { ok: true, outcome: input.outcome as ReportOutcome };
}

/**
 * Close-only triage (OD-M8-17): open → closed once. An exact repeat by the same moderator with the same
 * outcome replays (no write); anything else on a closed report is an invalid transition.
 */
export function decideClose(r: Pick<MessageReportRow, 'status' | 'outcome' | 'closed_by'>, moderator: string, outcome: ReportOutcome): { kind: 'apply' } | { kind: 'replay' } | { kind: 'refuse'; error: 'invalid_transition' } {
  if (r.status === 'open') return { kind: 'apply' };
  if (r.closed_by === moderator && r.outcome === outcome) return { kind: 'replay' };
  return { kind: 'refuse', error: 'invalid_transition' };
}
