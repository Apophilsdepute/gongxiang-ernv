// M10 Batch 2 (AUTH-M10-B2; M10_PLAN.md §C.3): held reviews and review reports. Mounted at /api/mod/reviews.
// Order: not a moderator → 404; unknown → 404; historical involvement (author, booking parties, reporters) → 403;
// body → 400; state → 409; version → 409. Reporter identities are never shown.
import { Hono } from 'hono';
import { decideReview, modReviewQueue, parseReviewDecideBody } from '../../store/reviews.ts';
import type { AppEnv, AppServices } from '../app.ts';
import { m10Fail, noQuery } from './favorites.ts';
import { liveIdentity } from './messages.ts';

export function modReviewRoutes({ store, sessions, now }: AppServices) {
  const routes = new Hono<AppEnv>();
  const { who, unauth, writeBody } = liveIdentity({ store, sessions });

  routes.get('/', (c) => {
    const w = who(c);
    if (!w) return unauth(c);
    const q = modReviewQueue(store, w.account.id);
    if (q === null) return m10Fail(c, w.viewer, { ok: false, error: 'not_moderator' });
    if (!noQuery(c)) return m10Fail(c, w.viewer, { ok: false, error: 'invalid_query' });
    return c.json({ viewer: w.viewer, items: q });
  });

  routes.post('/:id/decide', async (c) => {
    const start = who(c);
    if (!start) return unauth(c);
    const b = await writeBody(c, start);
    if (!b.ok) return b.res;
    const r = decideReview(store, { mod: b.w.account.id, reviewId: c.req.param('id'), parse: () => parseReviewDecideBody(b.body), now: new Date(now()) });
    if (!r.ok) return m10Fail(c, b.w.viewer, r);
    return c.json({ viewer: b.w.viewer, review_id: r.reviewId, status: r.status });
  });

  return routes;
}
