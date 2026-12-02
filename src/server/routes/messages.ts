// M08 Batch 1 T3 (AUTH-M08-B1; M08_PLAN.md §D.4, §E.4, §K IC-M8-1…3, IC-M8-7): the social messaging API.
// Thin HTTP layer over src/store/messaging.ts. Identity comes only from the session; `viewer` in every
// response is the CALLER's own opaque handle and nothing else. Every write carries `expected_viewer`, checked
// before any lookup (409 viewer_changed). Successes are 200/201 JSON (never 204). Errors are
// {error, viewer[, field][, thread_id]} (401 carries no viewer). Unknown, unrelated, blocked-out and booking
// threads are indistinguishable (404). No booking-chat, report or moderator runtime exists in Batch 1.
// The status map is local to this file (orders.ts is untouched) because every messaging error carries `viewer`.
import { type Context, Hono } from 'hono';
import {
  COUNTED_REFUSALS,
  MessagingLimiter,
  parseBlockBody,
  parseLiftBody,
  parseReadBody,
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
  createRequest,
  declinedByMe,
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
import type { AppEnv, AppServices } from '../app.ts';
import { readObjectBody } from './orders.ts';

const STATUS: Record<string, 400 | 401 | 403 | 404 | 409 | 429> = {
  no_persona: 401,
  invalid_body: 400,
  invalid_query: 400,
  self_request: 400,
  self_block: 400,
  not_found: 404,
  account_restricted: 403,
  request_not_allowed: 403,
  send_not_allowed: 403,
  viewer_changed: 409,
  blocked_by_you: 409,
  request_pending: 409,
  incoming_request_pending: 409,
  incoming_request_declined_by_you: 409,
  conversation_exists: 409,
  too_many_pending_requests: 409,
  request_not_accepted: 409,
  invalid_transition: 409,
  stale_version: 409,
  idempotency_key_reused: 409,
  thread_full: 409,
  rate_limited: 429,
};

/** {error, viewer[, field][, thread_id]}; an unknown code is a 500 with no detail. */
function fail(c: Context, viewer: string | null, e: Refusal) {
  const status = STATUS[e.error];
  if (status === undefined) return c.json({ error: 'server_error' }, 500);
  const body: Record<string, string> = { error: e.error };
  if (viewer !== null && status !== 401) body.viewer = viewer;
  if (e.field !== undefined) body.field = e.field;
  if (e.threadId !== undefined) body.thread_id = e.threadId;
  return c.json(body, status);
}

/** Every key=value of the query string, in order, including repeats (strict pagination parsing). */
const queryEntries = (c: Context): [string, string][] => [...new URL(c.req.url).searchParams.entries()];

export function messageRoutes({ store, now, realNow, sessions }: AppServices) {
  const routes = new Hono<AppEnv>();
  const limiter = new MessagingLimiter(realNow);

  type Who = { account: { id: string; status: string }; viewer: string; epoch: string };
  /** The acting account, its handle and the reset epoch, or null (→ 401). The limiter follows the reset epoch. */
  const who = (c: Context<AppEnv>): Who | null => {
    const epoch = store.meta('reset_epoch') ?? '0';
    limiter.syncEpoch(epoch);
    const account = actingAccount(c.get('session'), store);
    if (!account) return null;
    const viewer = handleOf(store, account.id);
    return viewer ? { account, viewer, epoch } : null;
  };
  const unauth = (c: Context) => c.json({ error: 'no_persona' }, 401);
  const writer = (account: { id: string }) => ({ store, caller: account.id, now: new Date(now()) });

  /**
   * §D.4 step 2, re-evaluated AFTER the asynchronous body read (AUTH-M08-B1-FIX-1): the session object held
   * by this request may have been switched, deleted (login/logout) or cleared (reset) while the body was
   * arriving, so the identity is resolved again from the LIVE session store before anything else:
   *   - the request's session is no longer the live one for its cookie, or has no acting persona → 401;
   *   - the acting account or the reset epoch differs from when the request began → 409 viewer_changed;
   *   - `expected_viewer` is malformed → 400, or differs from the fresh handle → 409 viewer_changed.
   * All of these precede any lookup, so they reveal nothing. Returns the FRESH identity, which is the only
   * one a handler may use after this point; the restriction state is re-read inside the write transaction.
   */
  async function writeBody(c: Context<AppEnv>, start: Who): Promise<{ ok: true; body: Record<string, unknown>; w: Who } | { ok: false; res: Response }> {
    const body = await readObjectBody(c);
    if (sessions.get(c.get('sid')) !== c.get('session')) return { ok: false, res: unauth(c) };
    const w = who(c);
    if (!w) return { ok: false, res: unauth(c) };
    if (w.account.id !== start.account.id || w.epoch !== start.epoch) return { ok: false, res: fail(c, w.viewer, { ok: false, error: 'viewer_changed' }) };
    const v = readExpectedViewer(body);
    if (!v.ok) return { ok: false, res: fail(c, w.viewer, v) };
    if (v.expectedViewer !== w.viewer) return { ok: false, res: fail(c, w.viewer, { ok: false, error: 'viewer_changed' }) };
    return { ok: true, body: body!, w };
  }

  // ---- Reads ------------------------------------------------------------------------------------------

  routes.get('/summary', (c) => {
    const w = who(c);
    if (!w) return unauth(c);
    if (queryEntries(c).length > 0) return fail(c, w.viewer, { ok: false, error: 'invalid_query' });
    return c.json({ viewer: w.viewer, ...summary(store, w.account.id) });
  });

  routes.get('/inbox', (c) => {
    const w = who(c);
    if (!w) return unauth(c);
    if (queryEntries(c).length > 0) return fail(c, w.viewer, { ok: false, error: 'invalid_query' });
    return c.json({ viewer: w.viewer, ...inbox(store, w.account.id) });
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
    const probe = readThread(store, w.account.id, c.req.param('id'), { limit: 1 });
    if (!probe) return fail(c, w.viewer, { ok: false, error: 'not_found' });
    const q = parsePageQuery(queryEntries(c));
    if (!q) return fail(c, w.viewer, { ok: false, error: 'invalid_query' });
    const r = readThread(store, w.account.id, c.req.param('id'), q)!;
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
      return c.json({ viewer: w.viewer, ...readThread(store, w.account.id, r.threadId, { limit: 30 })! });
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

  return routes;
}
