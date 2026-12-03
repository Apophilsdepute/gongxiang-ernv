// M08 Batch 2 (AUTH-M08-B2; M08_PLAN.md §F, §E.4, IC-M8-3, IC-M8-8): moderator message-report review.
// Mounted at /api/mod/message-reports beside the unchanged M03 and M07 moderator routes.
//
// - Authority comes ONLY from the server-derived acting account's stored moderator grant and current
//   capability (canModerate), evaluated FRESH on every request and again inside the close transaction.
//   The operator flag is never consulted: an OPS session without a moderator persona gets 401.
// - Route order (§F.3, the M03 pattern): 401 → 403 not_moderator → 403 conflict_of_interest → 404.
// - Conflict of interest (§F.2): every account ever involved in the reported message's thread — members,
//   booking parties including a revoked or bound manager, historical senders, historical readers and
//   reporters. Conflicted reports are omitted from the list and refused on detail and close.
// - Evidence (§F.3): one message fragment and review metadata only; never names, handles, account ids,
//   booking ids, other messages, the reporter, whole-thread access or sanctions.
// - Every response carries the moderator's own `viewer`; close re-resolves the live identity after its
//   body read (liveIdentity, AUTH-M08-B1-FIX-1) and requires `expected_viewer`.
import { Hono } from 'hono';
import { parseCloseBody } from '../../domain/messaging.ts';
import { closeReport, isModerator, moderatorReport, moderatorReports } from '../../store/messaging.ts';
import type { AppEnv, AppServices } from '../app.ts';
import { fail, liveIdentity, queryEntries } from './messages.ts';

export function modMessageRoutes({ store, now, sessions }: AppServices) {
  const routes = new Hono<AppEnv>();
  const { who, unauth, writeBody } = liveIdentity({ store, sessions });

  routes.get('/', (c) => {
    const w = who(c);
    if (!w) return unauth(c);
    if (!isModerator(store, w.account.id)) return fail(c, w.viewer, { ok: false, error: 'not_moderator' });
    if (queryEntries(c).length > 0) return fail(c, w.viewer, { ok: false, error: 'invalid_query' });
    return c.json({ viewer: w.viewer, reports: moderatorReports(store, w.account.id) });
  });

  routes.get('/:id', (c) => {
    const w = who(c);
    if (!w) return unauth(c);
    if (!isModerator(store, w.account.id)) return fail(c, w.viewer, { ok: false, error: 'not_moderator' });
    const r = moderatorReport(store, w.account.id, c.req.param('id'));
    if (r === 'conflict') return fail(c, w.viewer, { ok: false, error: 'conflict_of_interest' });
    if (!r) return fail(c, w.viewer, { ok: false, error: 'not_found' });
    if (queryEntries(c).length > 0) return fail(c, w.viewer, { ok: false, error: 'invalid_query' });
    return c.json({ viewer: w.viewer, report: r });
  });

  routes.post('/:id/close', async (c) => {
    const s = who(c);
    if (!s) return unauth(c);
    const b = await writeBody(c, s);
    if (!b.ok) return b.res;
    const w = b.w; // fresh identity (FIX-1)
    const r = closeReport({ store, caller: w.account.id, now: new Date(now()) }, c.req.param('id'), () => parseCloseBody(b.body));
    if (!r.ok) return fail(c, w.viewer, r);
    const item = moderatorReport(store, w.account.id, r.reportId);
    if (!item || item === 'conflict') return c.json({ error: 'server_error' }, 500); // committed; never pretend otherwise
    return c.json({ viewer: w.viewer, report: item });
  });

  return routes;
}
