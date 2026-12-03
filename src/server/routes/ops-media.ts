// M09 Batch 2 (AUTH-M09-B2; M09_PLAN.md §D.1, §D I-7; OD-M9-18): the labelled OPS simulation of an
// ACCOUNTLESS recipient's own grant and revocation (「模拟受助老人本人确认」). Mounted only in demo mode, behind
// the operator-generation guard; responses carry `context`, never `viewer`. OPS is never a moderator.
import { Hono } from 'hono';
import { CommunityLimiter } from '../../store/community.ts';
import { grant, listForOps, managerView, parseGrantBody, parseRevokeBody, revoke } from '../../store/media-auth.ts';
import type { AppEnv, AppServices } from '../app.ts';
import { OPS_CONTEXT, operatorGeneration } from '../operator-generation.ts';
import { m09Fail } from './community.ts';
import { queryEntries } from './messages.ts';

const OPS_KEY = 'ops';

export function opsMediaRoutes({ store, sessions, config, now, realNow }: AppServices) {
  const routes = new Hono<AppEnv>();
  const limiter = new CommunityLimiter(realNow);
  const { start, opsWriteBody } = operatorGeneration({ store, sessions, config }, (e) => limiter.syncEpoch(e));
  const failOps = (c: Parameters<typeof m09Fail>[0], e: Parameters<typeof m09Fail>[2]) => {
    const res = m09Fail(c, null, e);
    return res.status >= 400 && res.status !== 500 ? c.json({ ...e, ok: undefined, context: OPS_CONTEXT }, res.status as 400) : res;
  };

  routes.get('/', (c) => {
    const s = start(c);
    if ('ok' in s) return s.res;
    if (queryEntries(c).length > 0) return c.json({ error: 'invalid_query', context: OPS_CONTEXT }, 400);
    return c.json({ context: OPS_CONTEXT, ...listForOps(store) });
  });

  routes.post('/', async (c) => {
    const s = start(c);
    if ('ok' in s) return s.res;
    const r = await opsWriteBody(c, s);
    if (!r.ok) return r.res;
    const p = parseGrantBody(r.body, 'expected_context');
    if (!p.ok) return failOps(c, p);
    const res = grant({ store, caller: null, now: new Date(now()) }, p.v, limiter.allows(OPS_KEY, 'grant'));
    if (!res.ok) return failOps(c, res);
    if (!res.replay) limiter.record(OPS_KEY, 'grant');
    return c.json({ context: OPS_CONTEXT, authorization: managerView(store, res.authorization) }, res.replay ? 200 : 201);
  });

  routes.post('/:id/revoke', async (c) => {
    const s = start(c);
    if ('ok' in s) return s.res;
    const r = await opsWriteBody(c, s);
    if (!r.ok) return r.res;
    const p = parseRevokeBody(r.body, 'expected_context');
    if (!p.ok) return failOps(c, p);
    const res = revoke({ store, caller: null, now: new Date(now()) }, c.req.param('id'), p.expectedVersion);
    if (!res.ok) return failOps(c, res);
    return c.json({ context: OPS_CONTEXT, authorization: managerView(store, res.authorization), withdrawn_post_count: res.withdrawn });
  });

  return routes;
}
