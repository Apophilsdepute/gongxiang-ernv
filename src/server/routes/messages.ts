// M08 Batch 1 T3 + Batch 2 (AUTH-M08-B1, AUTH-M08-B2; M08_PLAN.md §C.3, §D.4, §E.4, §F, §K IC-M8-1…3, IC-M8-7):
// the messaging API. Thin HTTP layer over src/store/messaging.ts. Identity comes only from the session;
// `viewer` in every response is the CALLER's own opaque handle and nothing else. Every write carries
// `expected_viewer`, and every write re-resolves the live identity AFTER its asynchronous body read
// (`liveIdentity`, AUTH-M08-B1-FIX-1), which the moderator report routes reuse. Successes are 200/201 JSON
// (never 204). Errors are {error, viewer[, field][, thread_id][, reason]} (401 carries no viewer). Unknown,
// unrelated, blocked-out, revoked and replaced callers are indistinguishable (404). The status map is local
// to this file (orders.ts is untouched) because every messaging error carries `viewer`.
import { type Context, Hono } from 'hono';
import {
  COUNTED_REFUSALS,
  MessagingLimiter,
  parseBlockBody,
  parseBookingThreadBody,
  parseLiftBody,
  parseReadBody,
  parseReportBody,
  parseRequestBody,
  parseSendBody,
  parseTransitionBody,
  readExpectedViewer,
  type Transition,
} from '../../domain/messaging.ts';
import { parsePageQuery } from '../../domain/messaging-text.ts';
import {
  block,
  blockList,
  bookingThreadFor,
  createBookingThread,
  createRequest,
  declinedByMe,
  fileReport,
  handleOf,
  inbox,
  liftBlock,
  markRead,
  members,
  readThread,
  type Refusal,
  sendMessage,
  summary,
  transition,
} from '../../store/messaging.ts';
import { actingAccount } from '../acting.ts';
import { GENERATION_TOKEN_RE } from '../session.ts';
import type { AppEnv, AppServices } from '../app.ts';
import { readObjectBody } from './orders.ts';

const STATUS: Record<string, 400 | 401 | 403 | 404 | 409 | 429> = {
  no_persona: 401,
  invalid_body: 400,
  invalid_query: 400,
  generation_required: 400,
  self_request: 400,
  self_block: 400,
  self_report: 400,
  not_found: 404,
  account_restricted: 403,
  request_not_allowed: 403,
  send_not_allowed: 403,
  not_moderator: 403,
  conflict_of_interest: 403,
  viewer_changed: 409,
  blocked_by_you: 409,
  request_pending: 409,
  incoming_request_pending: 409,
  incoming_request_declined_by_you: 409,
  conversation_exists: 409,
  too_many_pending_requests: 409,
  request_not_accepted: 409,
  thread_read_only: 409,
  invalid_transition: 409,
  stale_version: 409,
  idempotency_key_reused: 409,
  report_exists: 409,
  thread_full: 409,
  rate_limited: 429,
};

/** {error, viewer[, field][, thread_id][, reason]}; an unknown code is a 500 with no detail. */
export function fail(c: Context, viewer: string | null, e: Refusal) {
  const status = STATUS[e.error];
  if (status === undefined) return c.json({ error: 'server_error' }, 500);
  const body: Record<string, string> = { error: e.error };
  if (viewer !== null && status !== 401) body.viewer = viewer;
  if (e.field !== undefined) body.field = e.field;
  if (e.threadId !== undefined) body.thread_id = e.threadId;
  if (e.reason !== undefined) body.reason = e.reason;
  return c.json(body, status);
}

/** Every key=value of the query string, in order, including repeats (strict pagination parsing). */
export const queryEntries = (c: Context): [string, string][] => [...new URL(c.req.url).searchParams.entries()];

export type Who = { account: { id: string; status: string }; viewer: string; epoch: string; generation: string };

/** Request header carrying the client's identity snapshot for a mutation (Option B). */
const EXPECTED_GENERATION = 'x-expected-generation';
/** Response header: the generation token of the identity snapshot THIS response represents. */
const SESSION_GENERATION = 'X-Session-Generation';

/**
 * The live caller identity shared by every M08 route (messaging and moderator reports).
 *
 * `who` = the acting account, its handle, the reset epoch and the session's generation token (or null →
 * 401). It stamps the response with that snapshot's token, so a response never carries a newer token
 * than the identity it was computed for.
 *
 * `writeBody` is §D.4 step 2, re-evaluated AFTER the asynchronous body read (AUTH-M08-B1-FIX-1, and the
 * session generation of AUTH-M08-B3-T0-DECISIONS): the session object held by this request may have been
 * switched (even A → B → A), re-selected, deleted (login/logout) or cleared (reset) while the body was
 * arriving, so the identity is resolved again from the LIVE session store first:
 *   - the request's session is no longer the live one for its cookie → 401 (and no generation token is
 *     returned for the deleted session); no acting persona → 401;
 *   - the acting account, the reset epoch or the session generation differs from when the request began
 *     → 409 viewer_changed;
 *   - the `X-Expected-Generation` header is missing or malformed → 400 generation_required (fail closed),
 *     or differs from the fresh generation → 409 viewer_changed;
 *   - `expected_viewer` is malformed → 400, or differs from the fresh handle → 409 viewer_changed.
 * All of these precede any lookup, so they reveal nothing. It returns the FRESH identity, the only one a
 * handler may use afterwards; no `await` follows it before the synchronous store transaction, where
 * restriction, membership, blocks, phase and moderator authority are re-read. The header is a
 * stale-operation safeguard, not a credential and not a substitute for live authorization.
 */
export function liveIdentity({ store, sessions }: Pick<AppServices, 'store' | 'sessions'>, onEpoch: (epoch: string) => void = () => {}) {
  const who = (c: Context<AppEnv>): Who | null => {
    const epoch = store.meta('reset_epoch') ?? '0';
    onEpoch(epoch);
    const session = c.get('session');
    const generation = sessions.generationToken(session);
    if (generation) c.header(SESSION_GENERATION, generation);
    const account = actingAccount(session, store);
    if (!account || !generation) return null;
    const viewer = handleOf(store, account.id);
    return viewer ? { account, viewer, epoch, generation } : null;
  };
  const unauth = (c: Context) => c.json({ error: 'no_persona' }, 401);
  async function writeBody(c: Context<AppEnv>, start: Who): Promise<{ ok: true; body: Record<string, unknown>; w: Who } | { ok: false; res: Response }> {
    const body = await readObjectBody(c);
    if (sessions.get(c.get('sid')) !== c.get('session')) {
      c.header(SESSION_GENERATION, undefined); // the deleted session's token is never presented as current
      return { ok: false, res: unauth(c) };
    }
    const w = who(c);
    if (!w) return { ok: false, res: unauth(c) };
    if (w.account.id !== start.account.id || w.epoch !== start.epoch || w.generation !== start.generation) {
      return { ok: false, res: fail(c, w.viewer, { ok: false, error: 'viewer_changed' }) };
    }
    const expected = c.req.header(EXPECTED_GENERATION);
    if (expected === undefined || !GENERATION_TOKEN_RE.test(expected)) return { ok: false, res: fail(c, w.viewer, { ok: false, error: 'generation_required' }) };
    if (expected !== w.generation) return { ok: false, res: fail(c, w.viewer, { ok: false, error: 'viewer_changed' }) };
    const v = readExpectedViewer(body);
    if (!v.ok) return { ok: false, res: fail(c, w.viewer, v) };
    if (v.expectedViewer !== w.viewer) return { ok: false, res: fail(c, w.viewer, { ok: false, error: 'viewer_changed' }) };
    return { ok: true, body: body!, w };
  }
  return { who, unauth, writeBody };
}

export function messageRoutes({ store, now, realNow, sessions }: AppServices) {
  const routes = new Hono<AppEnv>();
  const limiter = new MessagingLimiter(realNow);
  const { who, unauth, writeBody } = liveIdentity({ store, sessions }, (e) => limiter.syncEpoch(e));
  const writer = (account: { id: string }) => ({ store, caller: account.id, now: new Date(now()) });
  const clock = () => new Date(now());

  // ---- Reads ------------------------------------------------------------------------------------------

  routes.get('/summary', (c) => {
    const w = who(c);
    if (!w) return unauth(c);
    if (queryEntries(c).length > 0) return fail(c, w.viewer, { ok: false, error: 'invalid_query' });
    return c.json({ viewer: w.viewer, ...summary(store, w.account.id, clock()) });
  });

  routes.get('/inbox', (c) => {
    const w = who(c);
    if (!w) return unauth(c);
    if (queryEntries(c).length > 0) return fail(c, w.viewer, { ok: false, error: 'invalid_query' });
    return c.json({ viewer: w.viewer, ...inbox(store, w.account.id, clock()) });
  });

  routes.get('/requests', (c) => {
    const w = who(c);
    if (!w) return unauth(c);
    const q = queryEntries(c);
    if (q.length !== 1 || q[0]![0] !== 'status' || q[0]![1] !== 'declined') return fail(c, w.viewer, { ok: false, error: 'invalid_query' });
    return c.json({ viewer: w.viewer, declined: declinedByMe(store, w.account.id) });
  });

  routes.get('/members', (c) => {
    const w = who(c);
    if (!w) return unauth(c);
    if (queryEntries(c).length > 0) return fail(c, w.viewer, { ok: false, error: 'invalid_query' });
    return c.json({ viewer: w.viewer, members: members(store, w.account.id) });
  });

  routes.get('/blocks', (c) => {
    const w = who(c);
    if (!w) return unauth(c);
    if (queryEntries(c).length > 0) return fail(c, w.viewer, { ok: false, error: 'invalid_query' });
    return c.json({ viewer: w.viewer, blocked: blockList(store, w.account.id) });
  });

  routes.get('/threads/:id', (c) => {
    const w = who(c);
    if (!w) return unauth(c);
    // Read authorization first (§D.4 step 3), so an unreadable id answers 404 whatever the query.
    const probe = readThread(store, w.account.id, c.req.param('id'), { limit: 1 }, clock());
    if (!probe) return fail(c, w.viewer, { ok: false, error: 'not_found' });
    const q = parsePageQuery(queryEntries(c));
    if (!q) return fail(c, w.viewer, { ok: false, error: 'invalid_query' });
    const r = readThread(store, w.account.id, c.req.param('id'), q, clock())!;
    return c.json({ viewer: w.viewer, ...r });
  });

  // ---- Writes -----------------------------------------------------------------------------------------

  routes.post('/requests', async (c) => {
    const s = who(c);
    if (!s) return unauth(c);
    const b = await writeBody(c, s);
    if (!b.ok) return b.res;
    const w = b.w; // fresh identity (FIX-1)
    const p = parseRequestBody(b.body);
    if (!p.ok) return fail(c, w.viewer, p);
    const id = w.account.id;
    const r = createRequest(writer(w.account), { ...p, refusalLocked: limiter.refusalLocked(id), creationAllowed: limiter.creationAllowed(id) });
    if (!r.ok) {
      // Counted only for the approved refusals (IC-M8-7), after the transaction has rolled back.
      if (r.counted && COUNTED_REFUSALS.includes(r.error)) limiter.recordRefusal(id);
      return fail(c, w.viewer, r);
    }
    if (!r.replay) limiter.recordCreation(id); // committed new creations only
    return c.json({ viewer: w.viewer, thread_id: r.threadId, status: r.status }, r.replay ? 200 : 201);
  });

  for (const action of ['accept', 'decline', 'reconsider'] as const satisfies readonly Transition[]) {
    routes.post(`/threads/:id/${action}`, async (c) => {
      const s = who(c);
      if (!s) return unauth(c);
      const b = await writeBody(c, s);
      if (!b.ok) return b.res;
      const w = b.w; // fresh identity (FIX-1)
      const r = transition(writer(w.account), c.req.param('id'), action, () => parseTransitionBody(b.body));
      if (!r.ok) return fail(c, w.viewer, r);
      return c.json({ viewer: w.viewer, ...readThread(store, w.account.id, r.threadId, { limit: 30 }, clock())! });
    });
  }

  routes.post('/threads/:id/messages', async (c) => {
    const s = who(c);
    if (!s) return unauth(c);
    const b = await writeBody(c, s);
    if (!b.ok) return b.res;
    const w = b.w; // fresh identity (FIX-1)
    const r = sendMessage(writer(w.account), c.req.param('id'), () => parseSendBody(b.body), limiter.messageAllowed(w.account.id));
    if (!r.ok) return fail(c, w.viewer, r);
    if (!r.replay) limiter.recordMessage(w.account.id); // committed new messages only
    return c.json({ viewer: w.viewer, message: r.message }, r.replay ? 200 : 201);
  });

  routes.post('/threads/:id/read', async (c) => {
    const s = who(c);
    if (!s) return unauth(c);
    const b = await writeBody(c, s);
    if (!b.ok) return b.res;
    const w = b.w; // fresh identity (FIX-1)
    const r = markRead(writer(w.account), c.req.param('id'), () => parseReadBody(b.body));
    if (!r.ok) return fail(c, w.viewer, r);
    return c.json({ viewer: w.viewer, last_read_seq: r.lastReadSeq });
  });

  routes.post('/blocks', async (c) => {
    const s = who(c);
    if (!s) return unauth(c);
    const b = await writeBody(c, s);
    if (!b.ok) return b.res;
    const w = b.w; // fresh identity (FIX-1)
    const p = parseBlockBody(b.body);
    if (!p.ok) return fail(c, w.viewer, p);
    const r = block(writer(w.account), p.handle);
    if (!r.ok) return fail(c, w.viewer, r);
    return c.json({ viewer: w.viewer, active: r.active });
  });

  routes.post('/blocks/:handle/lift', async (c) => {
    const s = who(c);
    if (!s) return unauth(c);
    const b = await writeBody(c, s);
    if (!b.ok) return b.res;
    const w = b.w; // fresh identity (FIX-1)
    const p = parseLiftBody(b.body);
    if (!p.ok) return fail(c, w.viewer, p);
    const r = liftBlock(writer(w.account), c.req.param('handle'));
    if (!r.ok) return fail(c, w.viewer, r);
    return c.json({ viewer: w.viewer, active: r.active });
  });

  // ---- Batch 2: booking threads and reports (AUTH-M08-B2) -----------------------------------------------

  /** A current reader (§C.3 R(K)) learns the thread id (or null) and whether they may send. Never creates. */
  routes.get('/bookings/:bookingId/thread', (c) => {
    const w = who(c);
    if (!w) return unauth(c);
    const r = bookingThreadFor(store, w.account.id, c.req.param('bookingId'), clock());
    if (!r) return fail(c, w.viewer, { ok: false, error: 'not_found' });
    if (queryEntries(c).length > 0) return fail(c, w.viewer, { ok: false, error: 'invalid_query' });
    return c.json({ viewer: w.viewer, ...r });
  });

  /** Idempotent: an existing thread → 200 (no write); a new one needs current send eligibility → 201. */
  routes.post('/bookings/:bookingId/thread', async (c) => {
    const s = who(c);
    if (!s) return unauth(c);
    const b = await writeBody(c, s);
    if (!b.ok) return b.res;
    const w = b.w; // fresh identity (FIX-1)
    const r = createBookingThread(writer(w.account), c.req.param('bookingId'), () => parseBookingThreadBody(b.body));
    if (!r.ok) return fail(c, w.viewer, r);
    const view = bookingThreadFor(store, w.account.id, c.req.param('bookingId'), clock());
    if (!view) return c.json({ error: 'server_error' }, 500); // committed; never pretend otherwise
    return c.json({ viewer: w.viewer, ...view, thread_id: r.threadId }, r.created ? 201 : 200);
  });

  /** §F.1: a current reader reports one message of that thread, once; no sanction or other effect. */
  routes.post('/threads/:id/messages/:msgId/report', async (c) => {
    const s = who(c);
    if (!s) return unauth(c);
    const b = await writeBody(c, s);
    if (!b.ok) return b.res;
    const w = b.w; // fresh identity (FIX-1)
    const r = fileReport(writer(w.account), c.req.param('id'), c.req.param('msgId'), () => parseReportBody(b.body));
    if (!r.ok) return fail(c, w.viewer, r);
    return c.json({ viewer: w.viewer, report_id: r.reportId, category: r.category, status: 'open' }, 201);
  });

  return routes;
}
