// M10 Batch 2 (AUTH-M10-B2; M10_PLAN.md §C.3, §Q.3, §Q.4, I-10): bilateral reviews.
//   GET/POST /api/bookings/:id/review       — the booking's own review state; submission (generation-bound)
//   GET      /api/companions/:id/reviews    — the public projection: nothing below 3 released reviews; items carry
//                                              stars, tags, text and a coarse month only (cursor-paged)
//   POST     /api/reviews/:id/report        — the companion reports a released review about them
// Access to the public projection mirrors the accepted profile read exactly (own profile, or an eligible browser
// and a public profile); every other case is the same 404 or 403 the profile read gives.
import { Hono } from 'hono';
import { isProfileOwner, isProfilePublic } from '../../domain/companions.ts';
import { parseReviewBody, parseReviewReportBody, publicReviews, reportReview, reviewViewFor, submitReview } from '../../store/reviews.ts';
import type { AppEnv, AppServices } from '../app.ts';
import { m10Fail, noQuery } from './favorites.ts';
import { loadProfile, viewerCanBrowseCompanions } from './companions.ts';
import { liveIdentity } from './messages.ts';

export function bookingReviewRoutes({ store, sessions, now }: AppServices) {
  const routes = new Hono<AppEnv>();
  const { who, unauth, writeBody } = liveIdentity({ store, sessions });
  const clock = () => new Date(now());

  routes.get('/:id/review', (c) => {
    const w = who(c);
    if (!w) return unauth(c);
    if (!noQuery(c)) return m10Fail(c, w.viewer, { ok: false, error: 'invalid_query' });
    const v = reviewViewFor(store, w.account.id, c.req.param('id'), clock());
    if (!v) return m10Fail(c, w.viewer, { ok: false, error: 'not_found' });
    return c.json({ viewer: w.viewer, ...v });
  });

  routes.post('/:id/review', async (c) => {
    const start = who(c);
    if (!start) return unauth(c);
    const b = await writeBody(c, start);
    if (!b.ok) return b.res;
    const r = submitReview(store, { authorId: b.w.account.id, bookingId: c.req.param('id'), parse: () => parseReviewBody(b.body), now: clock() });
    if (!r.ok) return m10Fail(c, b.w.viewer, r);
    return c.json({ viewer: b.w.viewer, review_id: r.reviewId, status: r.status, ...(r.replay ? { replay: true } : {}) }, r.replay ? 200 : 201);
  });

  return routes;
}

export function publicReviewRoutes({ store, sessions }: AppServices) {
  const routes = new Hono<AppEnv>();
  const { who, unauth } = liveIdentity({ store, sessions });

  routes.get('/:profileId/reviews', (c) => {
    const w = who(c);
    if (!w) return unauth(c);
    const id = c.req.param('profileId');
    const actor = store.getAccountState(w.account.id)!;
    const own = loadProfile(store, store.getCompanionProfileByPersona(actor.id));
    const isOwn = own !== undefined && own.id === id && isProfileOwner(actor, own);
    if (!isOwn && !viewerCanBrowseCompanions(store, actor)) return m10Fail(c, w.viewer, { ok: false, error: 'requester_not_eligible' });
    const q = [...new URL(c.req.url).searchParams.entries()];
    if (q.length > 1 || (q.length === 1 && q[0]![0] !== 'cursor')) return m10Fail(c, w.viewer, { ok: false, error: 'invalid_query' });
    const p = isOwn ? own : /^[a-z0-9-]{1,64}$/.test(id) ? loadProfile(store, store.getCompanionProfile(id)) : undefined;
    if (!p || (!isOwn && !isProfilePublic(p, store.getAccountState(p.persona_id)))) return m10Fail(c, w.viewer, { ok: false, error: 'not_found' });
    const r = publicReviews(store, p.persona_id, q.length === 1 ? q[0]![1] : null);
    if (r === 'invalid_cursor') return m10Fail(c, w.viewer, { ok: false, error: 'invalid_cursor' });
    return c.json({ viewer: w.viewer, ...r });
  });

  return routes;
}

export function reviewReportRoutes({ store, sessions, now }: AppServices) {
  const routes = new Hono<AppEnv>();
  const { who, unauth, writeBody } = liveIdentity({ store, sessions });

  routes.post('/:id/report', async (c) => {
    const start = who(c);
    if (!start) return unauth(c);
    const b = await writeBody(c, start);
    if (!b.ok) return b.res;
    const r = reportReview(store, { reporterId: b.w.account.id, reviewId: c.req.param('id'), parse: () => parseReviewReportBody(b.body), now: new Date(now()) });
    if (!r.ok) return m10Fail(c, b.w.viewer, r);
    return c.json({ viewer: b.w.viewer, report_id: r.reportId, ...(r.replay ? { replay: true } : {}) }, r.replay ? 200 : 201);
  });

  return routes;
}
