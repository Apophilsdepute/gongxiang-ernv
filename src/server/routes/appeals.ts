// M10 Batch 2 (AUTH-M10-B2; M10_PLAN.md §C.6, §Q.6): appeals. Mounted at /api/appeals. The appellant files and reads
// their own appeal only (404 otherwise); a restriction never blocks an appeal.
import { Hono } from 'hono';
import { eligibleAppeals, fileAppeal, ownAppeal } from '../../store/appeals.ts';
import type { AppEnv, AppServices } from '../app.ts';
import { m10Fail, noQuery } from './favorites.ts';
import { liveIdentity } from './messages.ts';

export function appealRoutes({ store, sessions, now }: AppServices) {
  const routes = new Hono<AppEnv>();
  const { who, unauth, writeBody } = liveIdentity({ store, sessions });

  routes.post('/', async (c) => {
    const start = who(c);
    if (!start) return unauth(c);
    const b = await writeBody(c, start);
    if (!b.ok) return b.res;
    const r = fileAppeal(store, { appellantId: b.w.account.id, body: b.body, now: new Date(now()) });
    if (!r.ok) return m10Fail(c, b.w.viewer, r);
    return c.json({ viewer: b.w.viewer, appeal_id: r.appealId, ...(r.replay ? { replay: true } : {}) }, r.replay ? 200 : 201);
  });

  // G3 (AUTH-M10-B3): the caller's own appealable removals. Listing is never authorization: POST revalidates.
  routes.get('/eligible', (c) => {
    const w = who(c);
    if (!w) return unauth(c);
    if (!noQuery(c)) return m10Fail(c, w.viewer, { ok: false, error: 'invalid_query' });
    return c.json({ viewer: w.viewer, items: eligibleAppeals(store, w.account.id, new Date(now())) });
  });

  routes.get('/:id', (c) => {
    const w = who(c);
    if (!w) return unauth(c);
    if (!noQuery(c)) return m10Fail(c, w.viewer, { ok: false, error: 'invalid_query' });
    const a = ownAppeal(store, w.account.id, c.req.param('id'));
    if (!a) return m10Fail(c, w.viewer, { ok: false, error: 'not_found' });
    return c.json({ viewer: w.viewer, appeal: a });
  });

  return routes;
}
