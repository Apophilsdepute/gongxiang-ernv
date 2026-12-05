// M10 Batch 2 (AUTH-M10-B2; M10_PLAN.md §C.5, §Q.5): human review of enforcement items and moderator lifts.
// Mounted at /api/mod/enforcement. Error order (M09 pattern): not a moderator → 404 (identical for every
// non-moderator, before the identifier is examined); unknown → 404; historical conflict → 403; body → 400;
// state → 409 invalid_transition; version → 409 stale_version. Every write is ONE store transaction that re-reads the
// moderator authority. Writes are generation-bound (`liveIdentity`, X-Expected-Generation, expected_viewer).
import { Hono } from 'hono';
import { decideReviewItem, liftAction, modEnforcementItem, modEnforcementQueue, parseDecideBody } from '../../store/enforcement.ts';
import type { AppEnv, AppServices } from '../app.ts';
import { m10Fail, noQuery } from './favorites.ts';
import { liveIdentity } from './messages.ts';

export function modEnforcementRoutes({ store, sessions, now }: AppServices) {
  const routes = new Hono<AppEnv>();
  const { who, unauth, writeBody } = liveIdentity({ store, sessions });
  const clock = () => new Date(now());

  routes.get('/', (c) => {
    const w = who(c);
    if (!w) return unauth(c);
    const q = modEnforcementQueue(store, w.account.id, clock());
    if (q === null) return m10Fail(c, w.viewer, { ok: false, error: 'not_moderator' });
    if (!noQuery(c)) return m10Fail(c, w.viewer, { ok: false, error: 'invalid_query' });
    return c.json({ viewer: w.viewer, items: q });
  });

  routes.get('/:id', (c) => {
    const w = who(c);
    if (!w) return unauth(c);
    const r = modEnforcementItem(store, w.account.id, c.req.param('id'), clock());
    if (r === 'not_moderator' || r === undefined) return m10Fail(c, w.viewer, { ok: false, error: r ?? 'not_found' });
    if (r === 'conflict') return m10Fail(c, w.viewer, { ok: false, error: 'conflict_of_interest' });
    return c.json({ viewer: w.viewer, item: r });
  });

  routes.post('/:id/decide', async (c) => {
    const start = who(c);
    if (!start) return unauth(c);
    const b = await writeBody(c, start);
    if (!b.ok) return b.res;
    const r = decideReviewItem(store, { mod: b.w.account.id, itemId: c.req.param('id'), parse: () => parseDecideBody(b.body), now: clock() });
    if (!r.ok) return m10Fail(c, b.w.viewer, r);
    return c.json({ viewer: b.w.viewer, ok: true, item_id: r.itemId, action_id: r.actionId });
  });

  routes.post('/:id/lift', async (c) => {
    const start = who(c);
    if (!start) return unauth(c);
    const b = await writeBody(c, start);
    if (!b.ok) return b.res;
    const parse = () => (Object.keys(b.body).every((k) => k === 'expected_viewer') ? { ok: true as const } : { ok: false as const, error: 'invalid_body', field: 'body' });
    const r = liftAction(store, { mod: b.w.account.id, actionId: c.req.param('id'), parse, now: clock() });
    if (!r.ok) return m10Fail(c, b.w.viewer, r);
    return c.json({ viewer: b.w.viewer, ok: true, action_id: r.actionId, subject_status: r.status });
  });

  return routes;
}
