// M08 Batch 1 T3 (AUTH-M08-B1; M08_PLAN.md §C.2, §C.4, §C.6, §C.7, §D, §E.4, §K): the social messaging store.
// Every entry point that writes runs in ONE transactionStrict with authorization re-evaluated INSIDE it
// (refusals roll back). Identity is always the server-derived acting account. Writes touch only the M08
// tables and id-only audit rows (IC-M8-6): never orders, proposals, bookings, consents, authorizations,
// visits, money, incidents, notifications or the demo clock (timestamps use the READ-ONLY effective-time
// helper). Booking threads exist structurally but are NOT readable or writable in Batch 1: every booking
// thread answers like an unknown id.
import { randomBytes } from 'node:crypto';
import {
  canReadSocial,
  canonicalPair,
  decideCreateRequest,
  decideSocialSend,
  decideTransition,
  isMember,
  otherMember,
  PENDING_OUTGOING_MAX,
  type PairBlocks,
  type SocialThread,
  THREAD_ID_RE,
  type ThreadRow,
  type Transition,
} from '../domain/messaging.ts';
import { type PageQuery, SEQ_MAX } from '../domain/messaging-text.ts';
import { effectiveTimeInTx } from './clock.ts';
import type { Store } from './db.ts';
import { appendAudit } from './schema.ts';

const newId = (prefix: 'th' | 'ms' | 'bl') => `${prefix}-${randomBytes(8).toString('hex')}`;
const iso = (ms: number) => new Date(ms).toISOString();

export type Refusal = { ok: false; error: string; field?: string; threadId?: string };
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

// ---- Projections (explicit key allowlists; no booking data, no account ids) ---------------------------

export type MessageItem = { id: string; seq: number; mine: boolean; sender_label: string; body: string; at: string };
const messageItem = (store: Store, caller: string, m: { id: string; seq: number; sender_account_id: string; body: string; created_at: string }): MessageItem => ({
  id: m.id,
  seq: m.seq,
  mine: m.sender_account_id === caller,
  sender_label: nameOf(store, m.sender_account_id),
  body: m.body,
  at: m.created_at,
});

export type ThreadHeader = { id: string; kind: 'social'; title: string; counterpart_handle: string; status: SocialStatus; version: number };
/** The per-viewer send state and social read receipt (OD-M8-21), returned at the top level (§E.4). */
export type ThreadAccess = {
  can_send: boolean;
  read_only_reason: 'request_not_accepted' | 'send_not_allowed' | null;
  /** The counterpart's read marker, once the conversation is accepted; null otherwise. */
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

export function inbox(store: Store, caller: string) {
  const conversations: { thread_id: string; kind: 'social'; title: string; counterpart_handle: string; unread: number; last_seq: number; can_send: boolean; read_only_reason: string | null }[] = [];
  const incoming: { thread_id: string; from_handle: string; from_name: string; at: string }[] = [];
  const outgoing: { thread_id: string; to_handle: string; to_name: string; status: 'pending' | 'not_accepted' }[] = [];
  for (const row of socialThreadsOf(store, caller)) {
    const r = readableSocial(store, caller, row.id);
    if (!r) continue; // hidden at once when unreadable (blocked out)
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

export function summary(store: Store, caller: string) {
  const i = inbox(store, caller);
  return { unread_total: i.conversations.reduce((n, c) => n + c.unread, 0), requests_incoming: i.requests.incoming.length };
}

export function readThread(store: Store, caller: string, id: string, q: PageQuery) {
  const r = readableSocial(store, caller, id);
  if (!r) return undefined;
  let rows: { id: string; seq: number; sender_account_id: string; body: string; created_at: string }[];
  let hasMore: boolean;
  const cols = 'id, seq, sender_account_id, body, created_at';
  if (q.before !== undefined) {
    const desc = store.db.prepare(`SELECT ${cols} FROM messages WHERE thread_id = ? AND seq < ? ORDER BY seq DESC LIMIT ?`).all(id, q.before, q.limit + 1) as typeof rows;
    hasMore = desc.length > q.limit;
    rows = desc.slice(0, q.limit).reverse();
  } else {
    // Default: the latest page. With after_seq: the next page after the cursor (polling).
    if (q.after !== undefined) {
      const asc = store.db.prepare(`SELECT ${cols} FROM messages WHERE thread_id = ? AND seq > ? ORDER BY seq ASC LIMIT ?`).all(id, q.after, q.limit + 1) as typeof rows;
      hasMore = asc.length > q.limit;
      rows = asc.slice(0, q.limit);
    } else {
      const desc = store.db.prepare(`SELECT ${cols} FROM messages WHERE thread_id = ? ORDER BY seq DESC LIMIT ?`).all(id, q.limit + 1) as typeof rows;
      hasMore = desc.length > q.limit; // older messages exist
      rows = desc.slice(0, q.limit).reverse();
    }
  }
  return {
    thread: header(store, caller, r),
    members: [r.t.member_lo, r.t.member_hi].map((a) => ({ label: nameOf(store, a) })),
    messages: rows.map((m) => messageItem(store, caller, m)),
    has_more: hasMore,
    ...access(store, caller, r),
  };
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

/** POST /threads/:id/messages (§D.4 steps 3–11; restriction never applies to social sends, IC-M8-1). */
export function sendMessage(
  w: W,
  id: string,
  parse: () => { ok: true; body: string; clientMsgId: string } | Refusal,
  messageAllowed: boolean,
): SendResult {
  const { store, caller } = w;
  return store.transactionStrict((): SendResult => {
    const r = readableSocial(store, caller, id);
    if (!r) return refuse('not_found');
    const body = parse();
    if (!body.ok) return body;
    const prior = store.db.prepare('SELECT * FROM messages WHERE sender_account_id = ? AND client_msg_id = ?').get(caller, body.clientMsgId) as
      | { id: string; thread_id: string; seq: number; sender_account_id: string; body: string; created_at: string }
      | undefined;
    if (prior) {
      // Exact replay only (same thread and normalized body); the read check above already passed.
      if (prior.thread_id !== r.t.id || prior.body !== body.body) return refuse('idempotency_key_reused');
      return { ok: true, replay: true, message: messageItem(store, caller, prior) };
    }
    const send = decideSocialSend(r.t, caller, r.blocks);
    if (!send.ok) return refuse(send.error);
    if (!messageAllowed) return refuse('rate_limited');
    const seq = maxSeq(store, r.t.id) + 1;
    if (seq > SEQ_MAX) return refuse('thread_full');
    const last = (store.db.prepare('SELECT max(created_at) AS m FROM messages WHERE thread_id = ?').get(r.t.id) as { m: string | null }).m;
    const t = writeTime(store, w.now, [last, r.row.updated_at]);
    const mid = newId('ms');
    store.db
      .prepare('INSERT INTO messages (id, thread_id, seq, sender_account_id, body, client_msg_id, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
      .run(mid, r.t.id, seq, caller, body.body, body.clientMsgId, iso(t));
    return { ok: true, replay: false, message: { id: mid, seq, mine: true, sender_label: nameOf(store, caller), body: body.body, at: iso(t) } };
  });
}

export type MarkReadResult = { ok: true; lastReadSeq: number } | Refusal;

/** POST /threads/:id/read: monotonic; a lower value keeps the current marker; beyond the last message → 400. */
export function markRead(w: W, id: string, parse: () => { ok: true; seq: number } | Refusal): MarkReadResult {
  const { store, caller } = w;
  return store.transactionStrict((): MarkReadResult => {
    const r = readableSocial(store, caller, id);
    if (!r) return refuse('not_found');
    const body = parse();
    if (!body.ok) return body;
    if (body.seq > maxSeq(store, r.t.id)) return refuse('invalid_body', { field: 'seq' });
    const current = store.db.prepare('SELECT last_read_seq, updated_at FROM thread_reads WHERE thread_id = ? AND account_id = ?').get(r.t.id, caller) as
      | { last_read_seq: number; updated_at: string }
      | undefined;
    if (current && body.seq <= current.last_read_seq) return { ok: true, lastReadSeq: current.last_read_seq };
    const t = iso(writeTime(store, w.now, [current?.updated_at]));
    if (current) store.db.prepare('UPDATE thread_reads SET last_read_seq = ?, updated_at = ? WHERE thread_id = ? AND account_id = ?').run(body.seq, t, r.t.id, caller);
    else store.db.prepare('INSERT INTO thread_reads (thread_id, account_id, last_read_seq, updated_at) VALUES (?, ?, ?, ?)').run(r.t.id, caller, body.seq, t);
    return { ok: true, lastReadSeq: body.seq };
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
