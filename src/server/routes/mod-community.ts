// M09 Batch 2 (AUTH-M09-B2; M09_PLAN.md §C.3, §D I-6; OD-M9-24, OD-M9-25, OD-M9-44): community moderation.
// Only an active moderator acts here. The conflict of interest is historical and answered BEFORE existence
// (403 conflict_of_interest); conflicted items are omitted from the queue. Evidence is the exact §C.3
// projection: never reporter identities, author names or handles, recipient names or ids, or moderator ids.
import { type Context, Hono } from 'hono';
import { decide, modEvidenceFor, modQueue, parseDecide, readQuery, type TargetKind } from '../../store/community.ts';
import { isModerator } from '../../store/messaging.ts';
import type { AppEnv, AppServices } from '../app.ts';
import { loginRequired, m09Fail, m09Identity } from './community.ts';
import { queryEntries, type Who } from './messages.ts';

const kindOf = (k: string): TargetKind | null => (k === 'post' || k === 'comment' ? k : null);

export function modCommunityRoutes({ store, sessions, now }: AppServices) {
  const routes = new Hono<AppEnv>();
  const { who, write } = m09Identity({ store, sessions }, () => {});
  const moderator = (w: Who) => w.account.status === 'active' && isModerator(store, w.account.id);
  const guard = (c: Context<AppEnv>): Who | Response => {
    const w = who(c);
    if (!w) return loginRequired(c);
    if (!moderator(w)) return m09Fail(c, w.viewer, { ok: false, error: 'not_moderator' });
    return w;
  };

  routes.get('/', (c) => {
    const w = guard(c);
    if (w instanceof Response) return w;
    const q = readQuery(queryEntries(c), ['cursor']);
    if (!q) return m09Fail(c, w.viewer, { ok: false, error: 'invalid_query' });
    const page = modQueue(store, w.account.id, q.cursor);
    if (page === 'invalid_cursor') return m09Fail(c, w.viewer, { ok: false, error: 'invalid_cursor' });
    return c.json({ viewer: w.viewer, ...page });
  });

  routes.get('/:kind/:id', (c) => {
    const w = guard(c);
    if (w instanceof Response) return w;
    const kind = kindOf(c.req.param('kind'));
    if (!kind || queryEntries(c).length > 0) return m09Fail(c, w.viewer, { ok: false, error: 'not_found' });
    const e = modEvidenceFor(store, w.account.id, kind, c.req.param('id'));
    if (e === 'conflict') return m09Fail(c, w.viewer, { ok: false, error: 'conflict_of_interest' });
    if (e === undefined) return m09Fail(c, w.viewer, { ok: false, error: 'not_found' });
    return c.json({ viewer: w.viewer, item: e });
  });

  routes.post('/:kind/:id/decide', async (c) => {
    const r = await write(c);
    if (!r.ok) return r.res;
    if (!moderator(r.w)) return m09Fail(c, r.w.viewer, { ok: false, error: 'not_moderator' });
    const kind = kindOf(c.req.param('kind'));
    if (!kind) return m09Fail(c, r.w.viewer, { ok: false, error: 'not_found' });
    const p = parseDecide(r.body);
    if (!p.ok) return m09Fail(c, r.w.viewer, p);
    const res = decide({ store, caller: r.w.account.id, now: new Date(now()) }, kind, c.req.param('id'), p.v);
    if (!res.ok) return m09Fail(c, r.w.viewer, res, res.error === 'media_not_authorized' ? 409 : res.error === 'invalid_transition' ? 400 : undefined);
    const t = res.target;
    return c.json({ viewer: r.w.viewer, target: { kind: t.kind, id: t.id, status: t.status, version: t.version } });
  });

  return routes;
}
