// M10 Batch 2 (AUTH-M10-B2; M10_PLAN.md §C.6, §Q.6): the appeal queue. Mounted at /api/mod/appeals. The deciding
// moderator is independent of the appealed decision (its moderator and everyone involved are excluded). Order:
// not a moderator → 404; unknown → 404; conflict → 403; body → 400; state → 409; version → 409.
import { Hono } from 'hono';
import { decideAppeal, modAppealQueue, parseAppealDecideBody } from '../../store/appeals.ts';
import type { AppEnv, AppServices } from '../app.ts';
import { m10Fail, noQuery } from './favorites.ts';
import { liveIdentity } from './messages.ts';

export function modAppealRoutes({ store, sessions, now }: AppServices) {
  const routes = new Hono<AppEnv>();
  const { who, unauth, writeBody } = liveIdentity({ store, sessions });

  routes.get('/', (c) => {
    const w = who(c);
    if (!w) return unauth(c);
    const q = modAppealQueue(store, w.account.id);
    if (q === null) return m10Fail(c, w.viewer, { ok: false, error: 'not_moderator' });
    if (!noQuery(c)) return m10Fail(c, w.viewer, { ok: false, error: 'invalid_query' });
    return c.json({ viewer: w.viewer, items: q });
  });

  routes.post('/:id/decide', async (c) => {
    const start = who(c);
    if (!start) return unauth(c);
    const b = await writeBody(c, start);
    if (!b.ok) return b.res;
    const r = decideAppeal(store, { mod: b.w.account.id, appealId: c.req.param('id'), parse: () => parseAppealDecideBody(b.body), now: new Date(now()) });
    if (!r.ok) return m10Fail(c, b.w.viewer, r);
    return c.json({ viewer: b.w.viewer, appeal_id: r.appealId, outcome: r.outcome, outcome_reason: r.outcome_reason });
  });

  return routes;
}
