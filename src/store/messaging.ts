// M08 Batch 1 T3 + Batch 2 (AUTH-M08-B1, AUTH-M08-B2; M08_PLAN.md §C, §D, §E.4, §F, §K): the messaging store.
// Every entry point that writes runs in ONE transactionStrict with authorization re-evaluated INSIDE it
// (refusals roll back). Identity is always the server-derived acting account. Writes touch only the M08
// tables and id-only audit rows (IC-M8-6): never orders, proposals, bookings, consents, authorizations,
// visits, money, incidents, notifications or the demo clock (timestamps use the READ-ONLY effective-time
// helper). Booking threads (Batch 2) derive their readers LIVE from the accepted M06/M07 read helpers
// (bookingViewFor, loadVisitCtx, REL_ACTOR), imported read-only; no M06/M07 writer is ever called.
import { randomBytes } from 'node:crypto';
import { BOOKING_ID_RE } from '../domain/booking.ts';
import {
  type BookingLabel,
  type BookingReadOnlyReason,
  bookingChatPhase,
  canReadSocial,
  canonicalPair,
  decideBookingSend,
  decideClose,
  decideCreateRequest,
  decideSocialSend,
  decideTransition,
  isMember,
  MESSAGE_ID_RE,
  type MessageReportRow,
  otherMember,
  PENDING_OUTGOING_MAX,
  type PairBlocks,
  REPORT_ID_RE,
  type ReportCategory,
  type ReportOutcome,
  type SocialThread,
  THREAD_ID_RE,
  type ThreadRow,
  type Transition,
} from '../domain/messaging.ts';
import { type PageQuery, SEQ_MAX } from '../domain/messaging-text.ts';
import { canModerate } from '../domain/order-rules.ts';
import { REL_ACTOR } from '../domain/visits.ts';
import { bookingViewFor } from './bookings.ts';
import { effectiveTimeInTx } from './clock.ts';
import type { Store } from './db.ts';
import { appendAudit } from './schema.ts';
import { loadVisitCtx } from './visits.ts';
import { onReportFiledInTx } from './enforcement.ts';

const newId = (prefix: 'th' | 'ms' | 'bl' | 'mr') => `${prefix}-${randomBytes(8).toString('hex')}`;
const iso = (ms: number) => new Date(ms).toISOString();

export type Refusal = { ok: false; error: string; field?: string; threadId?: string; reason?: string };
const refuse = (error: string, extra: Omit<Refusal, 'ok' | 'error'> = {}): Refusal => ({ ok: false, error, ...extra });

// ---- Identity and lookups (read-only) -----------------------------------------------------------------

export function handleOf(store: Store, accountId: string): string | undefined {
  return (store.db.prepare('SELECT handle FROM member_handles WHERE account_id = ?').get(accountId) as { handle: string } | undefined)?.handle;
}
export function accountOfHandle(store: Store, handle: string): string | undefined {
  return (store.db.prepare('SELECT account_id FROM member_handles WHERE handle = ?').get(handle) as { account_id: string } | undefined)?.account_id;
}
const nameOf = (store: Store, accountId: string) => store.getPersona(accountId)?.display_name ?? '';

const activeBlock = (store: Store, blocker: string, blocked: string) =>
  store.db.prepare('SELECT 1 FROM blocks WHERE blocker_account_id = ? AND blocked_account_id = ? AND lifted_at IS NULL').get(blocker, blocked) !== undefined;
export function pairBlocks(store: Store, caller: string, other: string): PairBlocks {
  return { callerBlocksOther: activeBlock(store, caller, other), otherBlocksCaller: activeBlock(store, other, caller) };
}

function threadRow(store: Store, id: string): ThreadRow | undefined {
  if (!THREAD_ID_RE.test(id)) return undefined;
  const r = store.db.prepare('SELECT * FROM threads WHERE id = ?').get(id) as ThreadRow | undefined;
  return r ? { ...r } : undefined;
}
const asSocial = (t: ThreadRow): SocialThread => ({
  id: t.id,
  member_lo: t.member_lo!,
  member_hi: t.member_hi!,
  requester_account_id: t.requester_account_id!,
  state: t.state!,
  decided_by: t.decided_by,
  version: t.version,
});
function pairThread(store: Store, a: string, b: string): ThreadRow | undefined {
  const p = canonicalPair(a, b);
  if (!p) return undefined;
  const r = store.db.prepare("SELECT * FROM threads WHERE kind = 'social' AND member_lo = ? AND member_hi = ?").get(p.lo, p.hi) as ThreadRow | undefined;
  return r ? { ...r } : undefined;
}

/**
 * Live read authority (§D.1): a social member whom the other member has not blocked. Booking threads are
 * not readable in Batch 1 (their runtime is not authorized) — they answer exactly like an unknown id.
 */
export function readableSocial(store: Store, caller: string, id: string): { t: SocialThread; row: ThreadRow; other: string; blocks: PairBlocks } | undefined {
  const row = threadRow(store, id);
  if (!row || row.kind !== 'social') return undefined;
  const t = asSocial(row);
  if (!isMember(t, caller)) return undefined;
  const other = otherMember(t, caller);
  const blocks = pairBlocks(store, caller, other);
  if (!canReadSocial(t, caller, blocks)) return undefined;
  return { t, row, other, blocks };
}

// ---- Booking threads (Batch 2; §C.3, §D.2) — live, read-only derivation -----------------------------

type BookingView = NonNullable<ReturnType<typeof bookingViewFor>>;
/** Everything chat needs about one booking, derived NOW from the accepted M06/M07 read helpers. */
export type BookingChat = {
  bookingId: string;
  /** R(K): current readers and their role labels. */
  readers: Map<string, BookingLabel>;
  /** The reader's own accepted booking projection (titles and phase come only from it). */
  views: Map<string, BookingView>;
  /** The role label of any account that was ever a structural party (historical senders keep it). */
  roleOf: (accountId: string) => BookingLabel | null;
  phase: ReturnType<typeof bookingChatPhase>;
};

/** The ONE role-label rule (§C.3; OD-M8-7) for chat and moderator evidence: never a name, handle or id. */
function bookingRoleOf(ctx: NonNullable<ReturnType<typeof loadVisitCtx>>, a: string): BookingLabel | null {
  const b = ctx.booking;
  const self = ctx.recipientSelfAccountId;
  if (a === b.companion_account_id) return 'companion';
  if (self !== null && a === self) return b.requester_account_id === self ? 'requester_self' : 'recipient';
  if (a === b.requester_account_id && ctx.binding?.relation === 'manager') return 'family_manager';
  return null;
}

/**
 * R(K) = { companion; recipient self-account if any; the requester ONLY IF REL_ACTOR(requester) } ∩
 * { accounts for which bookingViewFor(K) is defined }. Excluded by construction: revoked, generation-B
 * and replacement managers (REL_ACTOR is false or they are not the bound requester), unbound legacy
 * requesters, unselected companions, unrelated accounts and the accountless recipient (no account).
 */
export function bookingChat(store: Store, bookingId: string, now: Date): BookingChat | undefined {
  if (!BOOKING_ID_RE.test(bookingId)) return undefined;
  const ctx = loadVisitCtx(store, bookingId);
  if (!ctx) return undefined;
  const b = ctx.booking;
  const self = ctx.recipientSelfAccountId;
  const roleOf = (a: string) => bookingRoleOf(ctx, a);
  const candidates = [b.companion_account_id];
  if (self !== null) candidates.push(self);
  if (REL_ACTOR(b.requester_account_id, ctx.facts)) candidates.push(b.requester_account_id);
  const readers = new Map<string, BookingLabel>();
  const views = new Map<string, BookingView>();
  for (const id of candidates) {
    if (readers.has(id)) continue;
    const label = roleOf(id);
    const acct = store.getAccountState(id);
    const view = acct && label ? bookingViewFor(store, acct, bookingId, now) : undefined;
    if (!label || !view) continue;
    readers.set(id, label);
    views.set(id, view);
  }
  const first = views.values().next().value as BookingView | undefined;
  const phase = first ? bookingChatPhase(String(first.effective_status), first.sub_stage ?? null) : ({ sendable: false, reason: 'booking_closed' } as const);
  return { bookingId, readers, views, roleOf, phase };
}

/** S(K) for one current reader: active (IC-M8-1), sendable phase, no block either way with another reader. */
function bookingSendFor(store: Store, chat: BookingChat, caller: string) {
  const blocked = [...chat.readers.keys()].some((o) => o !== caller && (activeBlock(store, caller, o) || activeBlock(store, o, caller)));
  return decideBookingSend({ callerActive: store.getAccountState(caller)?.status === 'active', phase: chat.phase, blockedWithReader: blocked });
}
type BookingAccessView = { can_send: boolean; read_only_reason: BookingReadOnlyReason | 'account_restricted' | 'send_not_allowed' | null };
function bookingAccess(store: Store, chat: BookingChat, caller: string): BookingAccessView {
  const d = bookingSendFor(store, chat, caller);
  if (d.ok) return { can_send: true, read_only_reason: null };
  return { can_send: false, read_only_reason: d.error === 'thread_read_only' ? d.reason : d.error };
}
/** The title the caller's OWN booking projection already shows: the companion alias for a party, the start for the companion. */
function bookingTitle(view: BookingView): string {
  return 'companion_alias' in view && typeof view.companion_alias === 'string' ? view.companion_alias : String(view.start_local);
}

/** A booking thread the caller can read now (a current member of R(K)), or undefined → identical 404. */
export function readableBooking(store: Store, caller: string, id: string, now: Date): { row: ThreadRow; chat: BookingChat; label: BookingLabel } | undefined {
  const row = threadRow(store, id);
  if (!row || row.kind !== 'booking' || row.booking_id === null) return undefined;
  const chat = bookingChat(store, row.booking_id, now);
  const label = chat?.readers.get(caller);
  return chat && label ? { row, chat, label } : undefined;
}

type Readable = ({ kind: 'social' } & NonNullable<ReturnType<typeof readableSocial>>) | ({ kind: 'booking' } & NonNullable<ReturnType<typeof readableBooking>>);
/** Live read authority for either kind (§D.1, §D.2). */
function readable(store: Store, caller: string, id: string, now: Date): Readable | undefined {
  const s = readableSocial(store, caller, id);
  if (s) return { kind: 'social', ...s };
  const b = readableBooking(store, caller, id, now);
  return b ? { kind: 'booking', ...b } : undefined;
}
const threadIdOf = (r: Readable) => (r.kind === 'social' ? r.t.id : r.row.id);

const maxSeq = (store: Store, threadId: string) => (store.db.prepare('SELECT coalesce(max(seq), 0) AS n FROM messages WHERE thread_id = ?').get(threadId) as { n: number }).n;
const lastRead = (store: Store, threadId: string, account: string) =>
  (store.db.prepare('SELECT last_read_seq FROM thread_reads WHERE thread_id = ? AND account_id = ?').get(threadId, account) as { last_read_seq: number } | undefined)?.last_read_seq ?? 0;
const unreadOf = (store: Store, threadId: string, account: string) =>
  (
    store.db
      .prepare('SELECT count(*) AS n FROM messages WHERE thread_id = ? AND seq > ? AND sender_account_id <> ?')
      .get(threadId, lastRead(store, threadId, account), account) as { n: number }
  ).n;

/** The thread's status as the caller may see it (a requester is never told that it was declined, only "not accepted"). */
export type SocialStatus = 'pending_outgoing' | 'pending_incoming' | 'accepted' | 'not_accepted' | 'declined_by_me';
function statusFor(t: SocialThread, caller: string): SocialStatus {
  const mine = t.requester_account_id === caller;
  if (t.state === 'accepted') return 'accepted';
  if (t.state === 'requested') return mine ? 'pending_outgoing' : 'pending_incoming';
  return mine ? 'not_accepted' : 'declined_by_me';
}

// ---- Projections (explicit key allowlists; no booking data in social items, no handles or account ids in booking items) ----

type StoredMessage = { id: string; seq: number; sender_account_id: string; body: string; created_at: string };
export type MessageItem = { id: string; seq: number; mine: boolean; sender_label: string; body: string; at: string };
/** Social: the sender's display name. Booking: the sender's ROLE label only (§E.4; OD-M8-7). */
const labelFor = (store: Store, r: Readable, sender: string) => (r.kind === 'social' ? nameOf(store, sender) : (r.chat.roleOf(sender) ?? 'participant'));
const messageItem = (store: Store, caller: string, r: Readable, m: StoredMessage): MessageItem => ({
  id: m.id,
  seq: m.seq,
  mine: m.sender_account_id === caller,
  sender_label: labelFor(store, r, m.sender_account_id),
  body: m.body,
  at: m.created_at,
});

export type ThreadHeader = { id: string; kind: 'social'; title: string; counterpart_handle: string; status: SocialStatus; version: number };
export type BookingThreadHeader = { id: string; kind: 'booking'; booking_id: string; title: string; version: number };
/** The per-viewer send state and social read receipt (OD-M8-21), returned at the top level (§E.4). */
export type ThreadAccess = {
  can_send: boolean;
  read_only_reason: string | null;
  /** The counterpart's read marker, once a SOCIAL conversation is accepted; always null for booking threads. */
  counterpart_read_seq: number | null;
};

function header(store: Store, caller: string, r: NonNullable<ReturnType<typeof readableSocial>>): ThreadHeader {
  return { id: r.t.id, kind: 'social', title: nameOf(store, r.other), counterpart_handle: handleOf(store, r.other) ?? '', status: statusFor(r.t, caller), version: r.t.version };
}
function access(store: Store, caller: string, r: NonNullable<ReturnType<typeof readableSocial>>): ThreadAccess {
  const send = decideSocialSend(r.t, caller, r.blocks);
  return {
    can_send: send.ok,
    read_only_reason: send.ok ? null : send.error,
    counterpart_read_seq: r.t.state === 'accepted' ? lastRead(store, r.t.id, r.other) : null,
  };
}

/** A request's status as its REQUESTER sees it (IC-M8-2): never "declined", only "not accepted". */
export type RequestStatus = 'pending' | 'accepted' | 'not_accepted';
const requestStatus = (s: SocialStatus): RequestStatus => (s === 'accepted' ? 'accepted' : s === 'pending_outgoing' ? 'pending' : 'not_accepted');

// ---- Reads ------------------------------------------------------------------------------------------

export function members(store: Store, caller: string) {
  const rows = store.db
    .prepare("SELECT h.handle, h.account_id, p.display_name FROM member_handles h JOIN personas p ON p.id = h.account_id WHERE p.kind = 'account' AND h.account_id <> ? ORDER BY h.handle")
    .all(caller) as { handle: string; account_id: string; display_name: string }[];
  return rows.map((r) => ({ handle: r.handle, display_name: r.display_name, blocked_by_me: activeBlock(store, caller, r.account_id) }));
}

function socialThreadsOf(store: Store, caller: string): ThreadRow[] {
  return (store.db.prepare("SELECT * FROM threads WHERE kind = 'social' AND (member_lo = ? OR member_hi = ?) ORDER BY id").all(caller, caller) as ThreadRow[]).map((r) => ({ ...r }));
}
/** Booking threads where the caller is a STRUCTURAL party; live authority (readableBooking) still decides. */
function bookingThreadIdsOf(store: Store, caller: string): string[] {
  return (
    store.db
      .prepare(
        `SELECT t.id FROM threads t JOIN bookings b ON b.id = t.booking_id JOIN recipient_profiles r ON r.id = b.recipient_id
         WHERE t.kind = 'booking' AND (b.companion_account_id = ? OR b.requester_account_id = ? OR r.self_account_id = ?) ORDER BY t.id`,
      )
      .all(caller, caller, caller) as { id: string }[]
  ).map((r) => r.id);
}

type SocialConversation = { thread_id: string; kind: 'social'; title: string; counterpart_handle: string; unread: number; last_seq: number; can_send: boolean; read_only_reason: string | null };
type BookingConversation = { thread_id: string; kind: 'booking'; booking_id: string; title: string; unread: number; last_seq: number; can_send: boolean; read_only_reason: string | null };

/**
 * The unified inbox (OD-M8-1, §C.1): the UNION of two independently authorized queries. Nothing groups,
 * merges or links rows by counterpart; booking items carry no handle, name or account id; social items
 * carry no booking data. Hidden at once when unreadable (blocked out, revoked, replaced).
 */
export function inbox(store: Store, caller: string, now: Date) {
  const conversations: (SocialConversation | BookingConversation)[] = [];
  const incoming: { thread_id: string; from_handle: string; from_name: string; at: string }[] = [];
  const outgoing: { thread_id: string; to_handle: string; to_name: string; status: 'pending' | 'not_accepted' }[] = [];
  for (const row of socialThreadsOf(store, caller)) {
    const r = readableSocial(store, caller, row.id);
    if (!r) continue;
    const st = statusFor(r.t, caller);
    if (st === 'accepted') {
      const h = header(store, caller, r);
      const a = access(store, caller, r);
      conversations.push({
        thread_id: r.t.id,
        kind: 'social',
        title: h.title,
        counterpart_handle: h.counterpart_handle,
        unread: unreadOf(store, r.t.id, caller),
        last_seq: maxSeq(store, r.t.id),
        can_send: a.can_send,
        read_only_reason: a.read_only_reason,
      });
    } else if (st === 'pending_incoming') {
      incoming.push({ thread_id: r.t.id, from_handle: handleOf(store, r.other) ?? '', from_name: nameOf(store, r.other), at: r.row.created_at });
    } else if (st === 'pending_outgoing' || st === 'not_accepted') {
      outgoing.push({ thread_id: r.t.id, to_handle: handleOf(store, r.other) ?? '', to_name: nameOf(store, r.other), status: st === 'pending_outgoing' ? 'pending' : 'not_accepted' });
    }
  }
  for (const id of bookingThreadIdsOf(store, caller)) {
    const r = readableBooking(store, caller, id, now);
    if (!r) continue;
    const a = bookingAccess(store, r.chat, caller);
    conversations.push({
      thread_id: r.row.id,
      kind: 'booking',
      booking_id: r.chat.bookingId,
      title: bookingTitle(r.chat.views.get(caller)!),
      unread: unreadOf(store, r.row.id, caller),
      last_seq: maxSeq(store, r.row.id),
      can_send: a.can_send,
      read_only_reason: a.read_only_reason,
    });
  }
  conversations.sort((a, b) => b.last_seq - a.last_seq || a.thread_id.localeCompare(b.thread_id));
  return { conversations, requests: { incoming, outgoing } };
}

export function declinedByMe(store: Store, caller: string) {
  const out: { thread_id: string; from_handle: string; from_name: string; version: number }[] = [];
  for (const row of socialThreadsOf(store, caller)) {
    const r = readableSocial(store, caller, row.id);
    if (r && statusFor(r.t, caller) === 'declined_by_me') out.push({ thread_id: r.t.id, from_handle: handleOf(store, r.other) ?? '', from_name: nameOf(store, r.other), version: r.t.version });
  }
  return out;
}

export function summary(store: Store, caller: string, now: Date) {
  const i = inbox(store, caller, now);
  return { unread_total: i.conversations.reduce((n, c) => n + c.unread, 0), requests_incoming: i.requests.incoming.length };
}

function page(store: Store, id: string, q: PageQuery): { rows: StoredMessage[]; hasMore: boolean } {
  const cols = 'id, seq, sender_account_id, body, created_at';
  if (q.before !== undefined) {
    const desc = store.db.prepare(`SELECT ${cols} FROM messages WHERE thread_id = ? AND seq < ? ORDER BY seq DESC LIMIT ?`).all(id, q.before, q.limit + 1) as StoredMessage[];
    return { hasMore: desc.length > q.limit, rows: desc.slice(0, q.limit).reverse() };
  }
  if (q.after !== undefined) {
    // With after_seq: the next page after the cursor (polling).
    const asc = store.db.prepare(`SELECT ${cols} FROM messages WHERE thread_id = ? AND seq > ? ORDER BY seq ASC LIMIT ?`).all(id, q.after, q.limit + 1) as StoredMessage[];
    return { hasMore: asc.length > q.limit, rows: asc.slice(0, q.limit) };
  }
  // Default: the latest page; has_more = older messages exist.
  const desc = store.db.prepare(`SELECT ${cols} FROM messages WHERE thread_id = ? ORDER BY seq DESC LIMIT ?`).all(id, q.limit + 1) as StoredMessage[];
  return { hasMore: desc.length > q.limit, rows: desc.slice(0, q.limit).reverse() };
}

export function readThread(store: Store, caller: string, id: string, q: PageQuery, now: Date) {
  const r = readable(store, caller, id, now);
  if (!r) return undefined;
  const p = page(store, threadIdOf(r), q);
  const messages = p.rows.map((m) => messageItem(store, caller, r, m));
  if (r.kind === 'social') {
    return {
      thread: header(store, caller, r) as ThreadHeader | BookingThreadHeader,
      members: [r.t.member_lo, r.t.member_hi].map((a) => ({ label: nameOf(store, a) })),
      messages,
      has_more: p.hasMore,
      ...access(store, caller, r),
    };
  }
  const labels = [...new Set(r.chat.readers.values())];
  return {
    thread: { id: r.row.id, kind: 'booking', booking_id: r.chat.bookingId, title: bookingTitle(r.chat.views.get(caller)!), version: r.row.version } as ThreadHeader | BookingThreadHeader,
    members: labels.map((label) => ({ label })),
    messages,
    has_more: p.hasMore,
    ...bookingAccess(store, r.chat, caller),
    counterpart_read_seq: null, // no booking read receipts (OD-M8-21)
  };
}

/**
 * GET /bookings/:bookingId/thread: a current reader learns whether the thread exists and whether they may
 * send. Never writes; never creates. Undefined → identical 404 (unknown, unrelated, revoked, replaced).
 */
export function bookingThreadFor(store: Store, caller: string, bookingId: string, now: Date) {
  const chat = bookingChat(store, bookingId, now);
  if (!chat || !chat.readers.has(caller)) return undefined;
  const row = store.db.prepare("SELECT id FROM threads WHERE kind = 'booking' AND booking_id = ?").get(chat.bookingId) as { id: string } | undefined;
  return { thread_id: row?.id ?? null, ...bookingAccess(store, chat, caller) };
}

// ---- Writes (each one transactionStrict) -----------------------------------------------------------------

/** The caller's restriction state is NOT carried here: it is read inside each transaction (AUTH-M08-B1-FIX-1). */
type W = { store: Store; caller: string; now: Date };
const audit = (store: Store, actor: string, operation: string, detail: Record<string, string>, at: number) =>
  appendAudit(store.db, { actor, operation, detail: JSON.stringify(detail), at: iso(at) });

/** Read-only effective time (G1-D), floored by the given timestamps. M08 never persists the high-water mark. */
const writeTime = (store: Store, now: Date, floors: readonly (string | null | undefined)[]) => effectiveTimeInTx(store, now.getTime(), floors);

export type CreateRequestResult =
  | { ok: true; replay: boolean; threadId: string; status: RequestStatus }
  | (Refusal & { counted: boolean });

/**
 * POST /requests (§D.4 request-creation precedence from step 4 on; the route has handled 401, the
 * viewer check and body validation). `refusalLocked` and `creationAllowed` are the limiter's current
 * answers, read by the route before the transaction (in-memory, single process).
 */
export function createRequest(
  w: W,
  p: { to: string; body: string; clientMsgId: string; refusalLocked: boolean; creationAllowed: boolean },
): CreateRequestResult {
  const { store, caller } = w;
  return store.transactionStrict((): CreateRequestResult => {
    const target = accountOfHandle(store, p.to);
    if (!target) return { ...refuse('not_found'), counted: true };
    if (target === caller) return { ...refuse('self_request'), counted: false };
    // Exact replay (IC-M8-2): same requester, key, target and normalized body → the stored outcome, only
    // while the caller can still read the thread; otherwise the same refusal a fresh attempt would get.
    const prior = store.db.prepare('SELECT thread_id, seq, body FROM messages WHERE sender_account_id = ? AND client_msg_id = ?').get(caller, p.clientMsgId) as
      | { thread_id: string; seq: number; body: string }
      | undefined;
    if (prior) {
      const row = threadRow(store, prior.thread_id);
      const exact = row?.kind === 'social' && prior.seq === 1 && row.requester_account_id === caller && otherMember(asSocial(row), caller) === target && prior.body === p.body;
      if (!exact) return { ...refuse('idempotency_key_reused'), counted: false };
      const r = readableSocial(store, caller, prior.thread_id);
      if (!r) return { ...refuse('request_not_allowed'), counted: false };
      return { ok: true, replay: true, threadId: r.t.id, status: requestStatus(statusFor(r.t, caller)) };
    }
    if (p.refusalLocked) return { ...refuse('rate_limited'), counted: false };
    const existing = pairThread(store, caller, target);
    // The caller's CURRENT restriction state, read inside this transaction (AUTH-M08-B1-FIX-1).
    const callerActive = store.getAccountState(caller)?.status === 'active';
    const d = decideCreateRequest({ caller, callerActive, thread: existing ? asSocial(existing) : undefined, blocks: pairBlocks(store, caller, target) });
    if (d.kind === 'refuse') return { ...refuse(d.error, d.threadId ? { threadId: d.threadId } : {}), counted: d.error !== 'blocked_by_you' };
    if (!p.creationAllowed) return { ...refuse('rate_limited'), counted: false };
    const pending = (store.db.prepare("SELECT count(*) AS n FROM threads WHERE kind = 'social' AND state = 'requested' AND requester_account_id = ?").get(caller) as { n: number }).n;
    if (pending >= PENDING_OUTGOING_MAX) return { ...refuse('too_many_pending_requests'), counted: true };

    const pair = canonicalPair(caller, target)!;
    const t = writeTime(store, w.now, []);
    const id = newId('th');
    store.db
      .prepare(
        `INSERT INTO threads (id, kind, member_lo, member_hi, requester_account_id, state, decided_by, decided_at, request_seq, booking_id, version, created_at, updated_at)
         VALUES (?, 'social', ?, ?, ?, 'requested', NULL, NULL, 1, NULL, 1, ?, ?)`,
      )
      .run(id, pair.lo, pair.hi, caller, iso(t), iso(t));
    store.db
      .prepare('INSERT INTO messages (id, thread_id, seq, sender_account_id, body, client_msg_id, created_at) VALUES (?, ?, 1, ?, ?, ?, ?)')
      .run(newId('ms'), id, caller, p.body, p.clientMsgId, iso(t));
    audit(store, caller, 'message_request_created', { thread_id: id }, t);
    return { ok: true, replay: false, threadId: id, status: 'pending' };
  });
}

export type TransitionResult = { ok: true; replay: boolean; threadId: string } | Refusal;

/** POST /threads/:id/{accept,decline,reconsider}. 404 for a non-reader; body parsed after the read check. */
export function transition(w: W, id: string, action: Transition, parse: () => { ok: true; expectedVersion: number } | Refusal): TransitionResult {
  const { store, caller } = w;
  return store.transactionStrict((): TransitionResult => {
    const r = readableSocial(store, caller, id);
    if (!r) return refuse('not_found');
    const body = parse();
    if (!body.ok) return body;
    const d = decideTransition(r.t, caller, action, body.expectedVersion);
    if (d.kind === 'refuse') return refuse(d.error);
    if (d.kind === 'replay') return { ok: true, replay: true, threadId: r.t.id };
    const t = writeTime(store, w.now, [r.row.updated_at]);
    store.db
      .prepare('UPDATE threads SET state = ?, decided_by = ?, decided_at = ?, version = ?, updated_at = ? WHERE id = ? AND version = ?')
      .run(d.to, caller, iso(t), r.t.version + 1, iso(t), r.t.id, r.t.version);
    const op = action === 'accept' ? 'message_request_accepted' : action === 'decline' ? 'message_request_declined' : 'message_request_reconsidered';
    audit(store, caller, op, { thread_id: r.t.id }, t);
    return { ok: true, replay: false, threadId: r.t.id };
  });
}

export type SendResult = { ok: true; replay: boolean; message: MessageItem } | Refusal;

/**
 * POST /threads/:id/messages (§D.4 steps 3–11), for both kinds. Social: restriction never applies
 * (IC-M8-1). Booking: the caller must be a CURRENT reader (else 404), then — after the exact-replay check —
 * the restriction, the phase and multi-party blocks are evaluated here, inside the transaction.
 */
export function sendMessage(
  w: W,
  id: string,
  parse: () => { ok: true; body: string; clientMsgId: string } | Refusal,
  messageAllowed: boolean,
): SendResult {
  const { store, caller } = w;
  return store.transactionStrict((): SendResult => {
    const r = readable(store, caller, id, w.now);
    if (!r) return refuse('not_found');
    const tid = threadIdOf(r);
    const body = parse();
    if (!body.ok) return body;
    const prior = store.db.prepare('SELECT * FROM messages WHERE sender_account_id = ? AND client_msg_id = ?').get(caller, body.clientMsgId) as
      | (StoredMessage & { thread_id: string })
      | undefined;
    if (prior) {
      // Exact replay only (same thread and normalized body); the read check above already passed.
      if (prior.thread_id !== tid || prior.body !== body.body) return refuse('idempotency_key_reused');
      return { ok: true, replay: true, message: messageItem(store, caller, r, prior) };
    }
    if (r.kind === 'social') {
      const send = decideSocialSend(r.t, caller, r.blocks);
      if (!send.ok) return refuse(send.error);
    } else {
      const send = bookingSendFor(store, r.chat, caller);
      if (!send.ok) return refuse(send.error, send.error === 'thread_read_only' ? { reason: send.reason } : {});
    }
    if (!messageAllowed) return refuse('rate_limited');
    const seq = maxSeq(store, tid) + 1;
    if (seq > SEQ_MAX) return refuse('thread_full');
    const last = (store.db.prepare('SELECT max(created_at) AS m FROM messages WHERE thread_id = ?').get(tid) as { m: string | null }).m;
    const t = writeTime(store, w.now, [last, r.row.updated_at]);
    const mid = newId('ms');
    store.db
      .prepare('INSERT INTO messages (id, thread_id, seq, sender_account_id, body, client_msg_id, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
      .run(mid, tid, seq, caller, body.body, body.clientMsgId, iso(t));
    return { ok: true, replay: false, message: { id: mid, seq, mine: true, sender_label: labelFor(store, r, caller), body: body.body, at: iso(t) } };
  });
}

export type MarkReadResult = { ok: true; lastReadSeq: number } | Refusal;

/** POST /threads/:id/read (both kinds): monotonic; a lower value keeps the current marker; beyond the last message → 400. */
export function markRead(w: W, id: string, parse: () => { ok: true; seq: number } | Refusal): MarkReadResult {
  const { store, caller } = w;
  return store.transactionStrict((): MarkReadResult => {
    const r = readable(store, caller, id, w.now);
    if (!r) return refuse('not_found');
    const tid = threadIdOf(r);
    const body = parse();
    if (!body.ok) return body;
    if (body.seq > maxSeq(store, tid)) return refuse('invalid_body', { field: 'seq' });
    const current = store.db.prepare('SELECT last_read_seq, updated_at FROM thread_reads WHERE thread_id = ? AND account_id = ?').get(tid, caller) as
      | { last_read_seq: number; updated_at: string }
      | undefined;
    if (current && body.seq <= current.last_read_seq) return { ok: true, lastReadSeq: current.last_read_seq };
    const t = iso(writeTime(store, w.now, [current?.updated_at]));
    if (current) store.db.prepare('UPDATE thread_reads SET last_read_seq = ?, updated_at = ? WHERE thread_id = ? AND account_id = ?').run(body.seq, t, tid, caller);
    else store.db.prepare('INSERT INTO thread_reads (thread_id, account_id, last_read_seq, updated_at) VALUES (?, ?, ?, ?)').run(tid, caller, body.seq, t);
    return { ok: true, lastReadSeq: body.seq };
  });
}

export type BookingThreadResult = { ok: true; created: boolean; threadId: string } | Refusal;

/**
 * POST /bookings/:bookingId/thread (§C.3): idempotent. A current reader gets the existing thread (no
 * write). Creating one requires CURRENT send eligibility S(K): restriction (403), phase (409
 * thread_read_only) and multi-party blocks (403 send_not_allowed) — all evaluated in this transaction.
 */
export function createBookingThread(w: W, bookingId: string, parse: () => { ok: true } | Refusal): BookingThreadResult {
  const { store, caller } = w;
  return store.transactionStrict((): BookingThreadResult => {
    const chat = bookingChat(store, bookingId, w.now);
    if (!chat || !chat.readers.has(caller)) return refuse('not_found');
    const body = parse();
    if (!body.ok) return body;
    const existing = store.db.prepare("SELECT id FROM threads WHERE kind = 'booking' AND booking_id = ?").get(chat.bookingId) as { id: string } | undefined;
    if (existing) return { ok: true, created: false, threadId: existing.id };
    const send = bookingSendFor(store, chat, caller);
    if (!send.ok) return refuse(send.error, send.error === 'thread_read_only' ? { reason: send.reason } : {});
    const t = writeTime(store, w.now, []);
    const id = newId('th');
    store.db
      .prepare(
        `INSERT INTO threads (id, kind, member_lo, member_hi, requester_account_id, state, decided_by, decided_at, request_seq, booking_id, version, created_at, updated_at)
         VALUES (?, 'booking', NULL, NULL, NULL, NULL, NULL, NULL, NULL, ?, 1, ?, ?)`,
      )
      .run(id, chat.bookingId, iso(t), iso(t));
    audit(store, caller, 'booking_thread_created', { thread_id: id, booking_id: chat.bookingId }, t);
    return { ok: true, created: true, threadId: id };
  });
}

export function blockList(store: Store, caller: string) {
  return (
    store.db
      .prepare(
        "SELECT h.handle, p.display_name FROM blocks b JOIN member_handles h ON h.account_id = b.blocked_account_id JOIN personas p ON p.id = b.blocked_account_id WHERE b.blocker_account_id = ? AND b.lifted_at IS NULL ORDER BY b.created_at, b.id",
      )
      .all(caller) as { handle: string; display_name: string }[]
  ).map((r) => ({ handle: r.handle, display_name: r.display_name }));
}

export type BlockResult = { ok: true; active: boolean } | Refusal;

/**
 * POST /blocks (idempotent). A pending request FROM the blocked account to the caller becomes declined in
 * the same transaction (§C.6). Nothing outside the M08 tables changes (bookings, money, consent untouched).
 */
export function block(w: W, handle: string): BlockResult {
  const { store, caller } = w;
  return store.transactionStrict((): BlockResult => {
    const target = accountOfHandle(store, handle);
    if (!target) return refuse('not_found');
    if (target === caller) return refuse('self_block');
    if (activeBlock(store, caller, target)) return { ok: true, active: true };
    const t = writeTime(store, w.now, []);
    const id = newId('bl');
    store.db.prepare('INSERT INTO blocks (id, blocker_account_id, blocked_account_id, created_at, lifted_at) VALUES (?, ?, ?, ?, NULL)').run(id, caller, target, iso(t));
    audit(store, caller, 'account_blocked', { block_id: id }, t);
    const pend = pairThread(store, caller, target);
    if (pend && pend.state === 'requested' && pend.requester_account_id === target) {
      const td = writeTime(store, w.now, [pend.updated_at]);
      store.db
        .prepare("UPDATE threads SET state = 'declined', decided_by = ?, decided_at = ?, version = ?, updated_at = ? WHERE id = ? AND version = ?")
        .run(caller, iso(td), pend.version + 1, iso(td), pend.id, pend.version);
      audit(store, caller, 'message_request_declined', { thread_id: pend.id }, td);
    }
    return { ok: true, active: true };
  });
}

/** POST /blocks/:handle/lift (idempotent). History is kept: the row gets lifted_at, it is never deleted. */
export function liftBlock(w: W, handle: string): BlockResult {
  const { store, caller } = w;
  return store.transactionStrict((): BlockResult => {
    const target = accountOfHandle(store, handle);
    if (!target) return refuse('not_found');
    if (target === caller) return refuse('self_block');
    const row = store.db.prepare('SELECT id, created_at FROM blocks WHERE blocker_account_id = ? AND blocked_account_id = ? AND lifted_at IS NULL').get(caller, target) as
      | { id: string; created_at: string }
      | undefined;
    if (!row) return { ok: true, active: false };
    const t = writeTime(store, w.now, [row.created_at]);
    store.db.prepare('UPDATE blocks SET lifted_at = ? WHERE id = ?').run(iso(t), row.id);
    audit(store, caller, 'account_block_lifted', { block_id: row.id }, t);
    return { ok: true, active: false };
  });
}

// ---- Reports and moderation (Batch 2; §F, IC-M8-8) ------------------------------------------------------

export type ReportResult = { ok: true; reportId: string; category: ReportCategory } | Refusal;

/**
 * POST /threads/:id/messages/:msgId/report (§F.1). The reporter must be a CURRENT reader of the thread
 * (else 404), the message must belong to that thread (else 404), must not be the reporter's own (400
 * self_report) and is reported at most once per reporter (409 report_exists). Restriction does not apply
 * (IC-M8-1). Nothing else happens: no sanction, no notice, no state change (OD-M8-17, OD-M8-19).
 */
export function fileReport(w: W, threadId: string, messageId: string, parse: () => { ok: true; category: ReportCategory } | Refusal): ReportResult {
  const { store, caller } = w;
  return store.transactionStrict((): ReportResult => {
    const r = readable(store, caller, threadId, w.now);
    if (!r || !MESSAGE_ID_RE.test(messageId)) return refuse('not_found');
    const m = store.db.prepare('SELECT id, sender_account_id, created_at FROM messages WHERE id = ? AND thread_id = ?').get(messageId, threadIdOf(r)) as
      | { id: string; sender_account_id: string; created_at: string }
      | undefined;
    if (!m) return refuse('not_found');
    const body = parse();
    if (!body.ok) return body;
    if (m.sender_account_id === caller) return refuse('self_report');
    if (store.db.prepare('SELECT 1 FROM message_reports WHERE message_id = ? AND reporter_account_id = ?').get(m.id, caller)) return refuse('report_exists');
    const t = writeTime(store, w.now, [m.created_at]);
    const id = newId('mr');
    store.db
      .prepare("INSERT INTO message_reports (id, message_id, reporter_account_id, category, status, outcome, closed_by, created_at, closed_at) VALUES (?, ?, ?, ?, 'open', NULL, NULL, ?, NULL)")
      .run(id, m.id, caller, body.category, iso(t));
    audit(store, caller, 'message_report_filed', { report_id: id }, t);
    // M10 Batch 2 (§C.5, §Q.5): additive risk-signal hook in the same transaction; the report itself is unchanged.
    onReportFiledInTx(store, { sourceKind: 'message_report', sourceId: id, reporter: caller, subject: m.sender_account_id, category: body.category, t });
    return { ok: true, reportId: id, category: body.category };
  });
}

/** Fresh moderator authority (canModerate on the stored grant and current capability); OPS alone never counts. */
export function isModerator(store: Store, accountId: string): boolean {
  const a = store.getAccountState(accountId);
  return a !== undefined && canModerate(a, store.listRoleGrants());
}

/**
 * I(thread) (§F.2, IC-M8-8): every account ever involved. Social: both members. Booking: the stored
 * requester (a revoked manager included), the companion, the recipient self-account and the BOUND manager.
 * Both kinds: every historical sender, every account with a read marker, and every reporter on the thread.
 * Losing participant access never removes an account from this set.
 */
function involvedIn(store: Store, threadId: string): Set<string> {
  const out = new Set<string>();
  const t = threadRow(store, threadId);
  if (!t) return out;
  if (t.kind === 'social') {
    out.add(t.member_lo!);
    out.add(t.member_hi!);
  } else if (t.booking_id) {
    const b = store.db
      .prepare(
        `SELECT b.requester_account_id AS req, b.companion_account_id AS comp, r.self_account_id AS self, m.manager_account_id AS mgr
         FROM bookings b JOIN recipient_profiles r ON r.id = b.recipient_id
         LEFT JOIN booking_authority ba ON ba.booking_id = b.id LEFT JOIN manager_authorizations m ON m.id = ba.manager_auth_id
         WHERE b.id = ?`,
      )
      .get(t.booking_id) as { req: string; comp: string; self: string | null; mgr: string | null } | undefined;
    for (const a of [b?.req, b?.comp, b?.self, b?.mgr]) if (a) out.add(a);
  }
  const ids = (sql: string) => (store.db.prepare(sql).all(threadId) as { a: string }[]).forEach((r) => out.add(r.a));
  ids('SELECT DISTINCT sender_account_id AS a FROM messages WHERE thread_id = ?');
  ids('SELECT DISTINCT account_id AS a FROM thread_reads WHERE thread_id = ?');
  ids('SELECT DISTINCT x.reporter_account_id AS a FROM message_reports x JOIN messages m ON m.id = x.message_id WHERE m.thread_id = ?');
  return out;
}

/** M10 follow-up (item 1): the historical involvement in the thread of a message report cited as evidence. */
export function messageReportInvolved(store: Store, reportId: string): Set<string> | null {
  const r = store.db.prepare('SELECT m.thread_id AS t FROM message_reports x JOIN messages m ON m.id = x.message_id WHERE x.id = ?').get(reportId) as { t: string } | undefined;
  return r ? involvedIn(store, r.t) : null;
}

/** §F.3 evidence: one message fragment and review metadata. No names, handles, ids of people or bookings, other messages or the reporter. */
export type ReportEvidence = {
  report_id: string;
  category: ReportCategory;
  status: 'open' | 'closed';
  outcome: ReportOutcome | null;
  reported_at: string;
  closed_at: string | null;
  thread_kind: 'social' | 'booking';
  message: { body: string; at: string; sender_role: BookingLabel | 'member' | 'participant' };
};
type ReportJoin = MessageReportRow & { thread_id: string; kind: 'social' | 'booking'; booking_id: string | null; body: string; message_at: string; sender: string };
const REPORT_SQL = `SELECT x.*, m.thread_id, t.kind, t.booking_id, m.body, m.created_at AS message_at, m.sender_account_id AS sender
  FROM message_reports x JOIN messages m ON m.id = x.message_id JOIN threads t ON t.id = m.thread_id`;

function senderRole(store: Store, x: ReportJoin): ReportEvidence['message']['sender_role'] {
  if (x.kind === 'social') return 'member';
  const ctx = x.booking_id ? loadVisitCtx(store, x.booking_id) : undefined;
  return (ctx && bookingRoleOf(ctx, x.sender)) ?? 'participant';
}
const evidence = (store: Store, x: ReportJoin): ReportEvidence => ({
  report_id: x.id,
  category: x.category,
  status: x.status,
  outcome: x.outcome,
  reported_at: x.created_at,
  closed_at: x.closed_at,
  thread_kind: x.kind,
  message: { body: x.body, at: x.message_at, sender_role: senderRole(store, x) },
});

/** The moderator queue: conflicted rows are OMITTED (§F.2). Open first, then oldest first. Caller authority is checked by the route. */
export function moderatorReports(store: Store, moderator: string): ReportEvidence[] {
  const rows = (store.db.prepare(`${REPORT_SQL} ORDER BY x.status = 'closed', x.created_at, x.id`).all() as ReportJoin[]).map((r) => ({ ...r }));
  return rows.filter((x) => !involvedIn(store, x.thread_id).has(moderator)).map((x) => evidence(store, x));
}

/** One report for a moderator: 'conflict' → 403 conflict_of_interest; undefined → 404. */
export function moderatorReport(store: Store, moderator: string, reportId: string): ReportEvidence | 'conflict' | undefined {
  if (!REPORT_ID_RE.test(reportId)) return undefined;
  const x = store.db.prepare(`${REPORT_SQL} WHERE x.id = ?`).get(reportId) as ReportJoin | undefined;
  if (!x) return undefined;
  if (involvedIn(store, x.thread_id).has(moderator)) return 'conflict';
  return evidence(store, { ...x });
}

export type CloseResult = { ok: true; replay: boolean; reportId: string } | Refusal;

/**
 * POST /api/mod/message-reports/:id/close (§F.3 order: 403 not_moderator → 403 conflict_of_interest →
 * 404 → 400 body → state). Authority and conflict are re-evaluated INSIDE the transaction. Close-only:
 * no sanction, no notice, no other state change.
 */
export function closeReport(w: W, reportId: string, parse: () => { ok: true; outcome: ReportOutcome } | Refusal): CloseResult {
  const { store, caller } = w;
  return store.transactionStrict((): CloseResult => {
    if (!isModerator(store, caller)) return refuse('not_moderator');
    const x = REPORT_ID_RE.test(reportId) ? (store.db.prepare(`${REPORT_SQL} WHERE x.id = ?`).get(reportId) as ReportJoin | undefined) : undefined;
    if (x && involvedIn(store, x.thread_id).has(caller)) return refuse('conflict_of_interest');
    if (!x) return refuse('not_found');
    const body = parse();
    if (!body.ok) return body;
    const d = decideClose(x, caller, body.outcome);
    if (d.kind === 'refuse') return refuse(d.error);
    if (d.kind === 'replay') return { ok: true, replay: true, reportId: x.id };
    const t = writeTime(store, w.now, [x.created_at]);
    store.db.prepare("UPDATE message_reports SET status = 'closed', outcome = ?, closed_by = ?, closed_at = ? WHERE id = ? AND status = 'open'").run(body.outcome, caller, iso(t), x.id);
    audit(store, caller, 'message_report_closed', { report_id: x.id }, t);
    return { ok: true, replay: false, reportId: x.id };
  });
}
