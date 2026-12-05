// M10 Batch 2 (AUTH-M10-B2; M10_PLAN.md §C.2, §Q.2, D-M10-B2-1): recurring plans. Mounted at /api/recurring-plans.
// A plan is an intention record: every instance is an ordinary, individually consented, paid and cancellable M05/M06
// proposal and booking. `offer-next` answers 409 `offer_not_yet_available` with an actionable `reason`
// (`previous_offer_live` | `live_request_exists`) while the preceding proposal is still live under the accepted M05
// rule. The companion's `leave` carries no plan data and answers 404 to anyone else.
import { Hono } from 'hono';
import { companionOffers, createPlan, endPlan, getPlan, leavePlan, listPlans, offerNext, skipNext } from '../../store/repeat.ts';
import type { AppEnv, AppServices } from '../app.ts';
import { m10Fail, noQuery } from './favorites.ts';
import { liveIdentity } from './messages.ts';

export function recurringRoutes({ store, sessions, now }: AppServices) {
  const routes = new Hono<AppEnv>();
  const { who, unauth, writeBody } = liveIdentity({ store, sessions });
  const clock = () => new Date(now());

  routes.get('/', (c) => {
    const w = who(c);
    if (!w) return unauth(c);
    if (!noQuery(c)) return m10Fail(c, w.viewer, { ok: false, error: 'invalid_query' });
    const r = listPlans(store, w.account.id, clock());
    if (!Array.isArray(r)) return m10Fail(c, w.viewer, r);
    return c.json({ viewer: w.viewer, plans: r });
  });

  // Q2 (AUTH-M10-B3): the caller's own offered proposals on active plans, as { proposal_id, plan_ref } only. Any
  // other caller (the owner, another companion, a moderator) simply has none. Registered before `/:id`.
  routes.get('/offers', (c) => {
    const w = who(c);
    if (!w) return unauth(c);
    if (!noQuery(c)) return m10Fail(c, w.viewer, { ok: false, error: 'invalid_query' });
    return c.json({ viewer: w.viewer, offers: companionOffers(store, w.account.id) });
  });

  routes.get('/:id', (c) => {
    const w = who(c);
    if (!w) return unauth(c);
    if (!noQuery(c)) return m10Fail(c, w.viewer, { ok: false, error: 'invalid_query' });
    const r = getPlan(store, w.account.id, c.req.param('id'), clock());
    if ('ok' in r) return m10Fail(c, w.viewer, r);
    return c.json({ viewer: w.viewer, plan: r });
  });

  routes.post('/', async (c) => {
    const start = who(c);
    if (!start) return unauth(c);
    const b = await writeBody(c, start);
    if (!b.ok) return b.res;
    const r = createPlan(store, { viewerId: b.w.account.id, body: b.body, now: clock() });
    if (!r.ok) return m10Fail(c, b.w.viewer, r);
    return c.json({ viewer: b.w.viewer, plan_id: r.planId, ...(r.replay ? { replay: true } : {}) }, r.replay ? 200 : 201);
  });

  routes.post('/:id/offer-next', async (c) => {
    const start = who(c);
    if (!start) return unauth(c);
    const b = await writeBody(c, start);
    if (!b.ok) return b.res;
    const r = offerNext(store, { viewerId: b.w.account.id, planId: c.req.param('id'), body: b.body, now: clock() });
    if (!r.ok) return m10Fail(c, b.w.viewer, r);
    return c.json({ viewer: b.w.viewer, instance_id: r.instanceId, proposal_id: r.proposalId, ...(r.replay ? { replay: true } : {}) }, r.replay ? 200 : 201);
  });

  routes.post('/:id/skip', async (c) => {
    const start = who(c);
    if (!start) return unauth(c);
    const b = await writeBody(c, start);
    if (!b.ok) return b.res;
    const r = skipNext(store, { viewerId: b.w.account.id, planId: c.req.param('id'), body: b.body, now: clock() });
    if (!r.ok) return m10Fail(c, b.w.viewer, r);
    return c.json({ viewer: b.w.viewer, instance_id: r.instanceId, slot_date: r.slotDate, ...(r.replay ? { replay: true } : {}) });
  });

  routes.post('/:id/end', async (c) => {
    const start = who(c);
    if (!start) return unauth(c);
    const b = await writeBody(c, start);
    if (!b.ok) return b.res;
    const r = endPlan(store, { viewerId: b.w.account.id, planId: c.req.param('id'), body: b.body, now: clock() });
    if (!r.ok) return m10Fail(c, b.w.viewer, r);
    return c.json({ viewer: b.w.viewer, status: r.status });
  });

  routes.post('/:id/leave', async (c) => {
    const start = who(c);
    if (!start) return unauth(c);
    const b = await writeBody(c, start);
    if (!b.ok) return b.res;
    const r = leavePlan(store, { viewerId: b.w.account.id, planId: c.req.param('id'), body: b.body, now: clock() });
    if (!r.ok) return m10Fail(c, b.w.viewer, r);
    return c.json({ viewer: b.w.viewer, ok: true });
  });

  return routes;
}
