// M10 Batch 2 (AUTH-M10-B2; M10_PLAN.md §C.1, §Q.1, §Q.7): favorites and direct rebooking, plus the M10 error map
// shared by every M10 route file.
//
// Every M10 read and write resolves the acting account through `liveIdentity` (session generation, reset epoch);
// every write additionally requires `X-Expected-Generation` and `expected_viewer` (the M08 Option B contract).
// Rebook submissions call the accepted `createFromProfile` (same rules) and write the link in its transaction;
// the accepted companions route is unchanged.
import { type Context, Hono } from 'hono';
import type { Refusal } from '../../store/enforcement.ts';
import { listFavorites, rebook, rebookPrefill, setFavorite } from '../../store/repeat.ts';
import type { AppEnv, AppServices } from '../app.ts';
import { liveIdentity } from './messages.ts';

const M10_STATUS: Record<string, 400 | 401 | 403 | 404 | 409 | 422 | 429> = {
  no_persona: 401,
  invalid_body: 400,
  invalid_field: 400,
  invalid_query: 400,
  invalid_cursor: 400,
  generation_required: 400,
  schedule_out_of_range: 400,
  not_found: 404,
  not_moderator: 404,
  conflict_of_interest: 403,
  account_restricted: 403,
  not_a_reviewer: 403,
  requester_not_eligible: 403,
  companion_not_eligible: 409,
  companion_profile_required: 409,
  proposal_unavailable: 409,
  viewer_changed: 409,
  invalid_transition: 409,
  stale_version: 409,
  idempotency_key_reused: 409,
  review_exists: 409,
  review_not_eligible: 409,
  dispute_open: 409,
  window_closed: 409,
  report_exists: 409,
  appeal_exists: 409,
  appeal_window_closed: 409,
  duplicate_proposal: 409,
  offer_not_yet_available: 409,
  plan_ended: 409,
  rebook_unavailable: 409,
  content_prohibited: 422,
  evidence_required: 422,
  rate_limited: 429,
};

/** {error, viewer[, field][, reason]}; an unknown code is a 500 with no detail. */
export function m10Fail(c: Context, viewer: string | null, e: Refusal & { reason?: string }) {
  const status = M10_STATUS[e.error];
  if (status === undefined) return c.json({ error: 'server_error' }, 500);
  const body: Record<string, string> = { error: e.error };
  if (viewer !== null && status !== 401) body.viewer = viewer;
  if (e.field !== undefined) body.field = e.field;
  if (e.reason !== undefined) body.reason = e.reason;
  return c.json(body, status);
}

export const noQuery = (c: Context): boolean => new URL(c.req.url).searchParams.size === 0;

/** Exactly zero or one `recipient` query parameter. */
function recipientQuery(c: Context): { ok: true; recipient: string | null } | { ok: false } {
  const q = [...new URL(c.req.url).searchParams.entries()];
  if (q.length === 0) return { ok: true, recipient: null };
  if (q.length === 1 && q[0]![0] === 'recipient' && /^[a-z0-9-]{1,64}$/.test(q[0]![1])) return { ok: true, recipient: q[0]![1] };
  return { ok: false };
}

export function favoriteRoutes({ store, sessions, now }: AppServices) {
  const routes = new Hono<AppEnv>();
  const { who, unauth, writeBody } = liveIdentity({ store, sessions });
  const clock = () => new Date(now());

  routes.get('/', (c) => {
    const w = who(c);
    if (!w) return unauth(c);
    const q = recipientQuery(c);
    if (!q.ok) return m10Fail(c, w.viewer, { ok: false, error: 'invalid_query' });
    const r = listFavorites(store, w.account.id, q.recipient);
    if (!Array.isArray(r)) return m10Fail(c, w.viewer, r);
    return c.json({ viewer: w.viewer, favorites: r });
  });

  for (const [method, on] of [['put', true], ['delete', false]] as const) {
    routes[method]('/:profileId', async (c) => {
      const start = who(c);
      if (!start) return unauth(c);
      const q = recipientQuery(c);
      if (!q.ok) return m10Fail(c, start.viewer, { ok: false, error: 'invalid_query' });
      const b = await writeBody(c, start);
      if (!b.ok) return b.res;
      if (Object.keys(b.body).some((k) => k !== 'expected_viewer')) return m10Fail(c, b.w.viewer, { ok: false, error: 'invalid_body', field: 'body' });
      const r = setFavorite(store, { viewerId: b.w.account.id, profileId: c.req.param('profileId'), recipientId: q.recipient, on, now: clock() });
      if (!r.ok) return m10Fail(c, b.w.viewer, r);
      return c.json({ viewer: b.w.viewer, favorite: r.favorite, noop: r.noop });
    });
  }

  return routes;
}

/** Mounted at /api/bookings beside the accepted booking and visit routers (no path overlap). */
export function rebookRoutes({ store, sessions, now }: AppServices) {
  const routes = new Hono<AppEnv>();
  const { who, unauth, writeBody } = liveIdentity({ store, sessions });
  const clock = () => new Date(now());

  routes.get('/:id/rebook', (c) => {
    const w = who(c);
    if (!w) return unauth(c);
    if (!noQuery(c)) return m10Fail(c, w.viewer, { ok: false, error: 'invalid_query' });
    const r = rebookPrefill(store, w.account.id, c.req.param('id'), clock());
    if ('ok' in r) return m10Fail(c, w.viewer, r);
    return c.json({ viewer: w.viewer, prefill: r });
  });

  routes.post('/:id/rebook', async (c) => {
    const start = who(c);
    if (!start) return unauth(c);
    const b = await writeBody(c, start);
    if (!b.ok) return b.res;
    const r = rebook(store, { viewerId: b.w.account.id, bookingId: c.req.param('id'), body: b.body, now: clock() });
    if (!r.ok) return m10Fail(c, b.w.viewer, r);
    return c.json({ viewer: b.w.viewer, proposal_id: r.proposalId }, 201);
  });

  return routes;
}
