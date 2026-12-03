// M09 Batch 2 (AUTH-M09-B2; M09_PLAN.md §C.2, §E.4; OD-M9-18, OD-M9-19): simulated standing media
// authorization for account holders. A recipient with an account grants and revokes for herself; a family
// manager can never grant, and may withdraw only while CURRENTLY holding an active manager authorization
// (protective only). Every grant is labelled as a simulation, never a real consent document.
import { Hono } from 'hono';
import { CommunityLimiter } from '../../store/community.ts';
import { grant, listForAccount, managerView, parseGrantBody, parseRevokeBody, revoke } from '../../store/media-auth.ts';
import type { AppEnv, AppServices } from '../app.ts';
import { loginRequired, m09Fail, m09Identity } from './community.ts';
import { queryEntries } from './messages.ts';

export function mediaAuthRoutes({ store, sessions, now, realNow }: AppServices) {
  const routes = new Hono<AppEnv>();
  const limiter = new CommunityLimiter(realNow);
  const { who, write } = m09Identity({ store, sessions }, (e) => limiter.syncEpoch(e));

  routes.get('/', (c) => {
    const w = who(c);
    if (!w) return loginRequired(c);
    if (queryEntries(c).length > 0) return m09Fail(c, w.viewer, { ok: false, error: 'invalid_query' });
    return c.json({ viewer: w.viewer, ...listForAccount(store, w.account.id) });
  });

  routes.post('/', async (c) => {
    const r = await write(c);
    if (!r.ok) return r.res;
    const p = parseGrantBody(r.body, 'expected_viewer');
    if (!p.ok) return m09Fail(c, r.w.viewer, p);
    const res = grant({ store, caller: r.w.account.id, now: new Date(now()) }, p.v, limiter.allows(r.w.account.id, 'grant'));
    if (!res.ok) return m09Fail(c, r.w.viewer, res);
    if (!res.replay) limiter.record(r.w.account.id, 'grant');
    return c.json({ viewer: r.w.viewer, authorization: managerView(store, res.authorization) }, res.replay ? 200 : 201);
  });

  routes.post('/:id/revoke', async (c) => {
    const r = await write(c);
    if (!r.ok) return r.res;
    const p = parseRevokeBody(r.body, 'expected_viewer');
    if (!p.ok) return m09Fail(c, r.w.viewer, p);
    const res = revoke({ store, caller: r.w.account.id, now: new Date(now()) }, c.req.param('id'), p.expectedVersion);
    if (!res.ok) return m09Fail(c, r.w.viewer, res);
    return c.json({ viewer: r.w.viewer, authorization: managerView(store, res.authorization), withdrawn_post_count: res.withdrawn });
  });

  return routes;
}
