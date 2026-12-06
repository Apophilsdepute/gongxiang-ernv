// M09 Batch 2 (AUTH-M09-B2; M09_PLAN.md §F; OD-M9-30…33, OD-M9-45): the in-app notification centre. The
// accepted M07 `GET /api/me/notifications` is unchanged; this router lives under its own mount. Read state is
// generation-bound like every other M09 mutation.
import { Hono } from 'hono';
import { readQuery } from '../../store/community.ts';
import { centerSummary, listCategory, markRead, parseRead } from '../../store/notification-center.ts';
import { rewardsNotices } from '../../store/rewards.ts';
import type { AppEnv, AppServices } from '../app.ts';
import { loginRequired, m09Fail, m09Identity } from './community.ts';
import { queryEntries } from './messages.ts';

export function notificationCenterRoutes({ store, sessions, now }: AppServices) {
  const routes = new Hono<AppEnv>();
  const { who, write } = m09Identity({ store, sessions }, () => {});
  const clock = () => new Date(now());

  routes.get('/', (c) => {
    const w = who(c);
    if (!w) return loginRequired(c);
    const q = readQuery(queryEntries(c), ['category', 'cursor']);
    if (q && q.category === 'rewards') {
      // RW-B1 (C8): the caller's rewards entries, newest first; the cursor is a journal `seq`. Read state moves only
      // through POST /api/rewards/read.
      if (q.cursor !== undefined && !/^[1-9][0-9]{0,15}$/.test(q.cursor)) return m09Fail(c, w.viewer, { ok: false, error: 'invalid_cursor' });
      return c.json({ viewer: w.viewer, category: 'rewards', ...rewardsNotices(store, w.account.id, q.cursor === undefined ? undefined : Number(q.cursor)) });
    }
    if (!q || (q.category !== 'social' && q.category !== 'services')) return m09Fail(c, w.viewer, { ok: false, error: 'invalid_query' });
    const page = listCategory(store, w.account.id, q.category, q.cursor, clock());
    if (page === 'invalid_cursor') return m09Fail(c, w.viewer, { ok: false, error: 'invalid_cursor' });
    return c.json({ viewer: w.viewer, category: q.category, ...page });
  });

  routes.get('/summary', (c) => {
    const w = who(c);
    if (!w) return loginRequired(c);
    if (queryEntries(c).length > 0) return m09Fail(c, w.viewer, { ok: false, error: 'invalid_query' });
    return c.json({ viewer: w.viewer, ...centerSummary(store, w.account.id, clock()) });
  });

  routes.post('/read', async (c) => {
    const r = await write(c);
    if (!r.ok) return r.res;
    const p = parseRead(r.body);
    if (!p.ok) return m09Fail(c, r.w.viewer, p);
    return c.json({ viewer: r.w.viewer, updated: markRead(store, r.w.account.id, p.v, clock()) });
  });

  return routes;
}
