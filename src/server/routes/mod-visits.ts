// M07 Batch 3 (AUTH-M07-B3): moderator queue, visit resolution (V8p/V8r) and incident triage/close (V15).
// Mounted under /api/mod beside the unchanged M03 case routes.
//
// - Authority comes ONLY from the server-derived acting account's stored moderator grant (canModerate),
//   re-read inside every mutation transaction. The operator flag is never consulted.
// - Every caller WITHOUT current moderator authority — no acting persona, an operator-only session,
//   a participant, a restricted or ungranted account — receives the identical 404 `not_found`, before
//   the body, the identifier or any record is examined (N35). (The M03 /cases routes keep 401/403.)
// - Every write is ONE store call (one transactionStrict); this layer adds no authorization of its own.
// - Responses are explicit moderator allowlists (store/visits.ts), re-read after the write: never raw
//   rows, never D3, names, account ids, contact data, consent text, verification data or free text.
// - GET /queue is database-read-only (demo_clock included); its action hints are never authority.
import { Hono } from 'hono';
import {
  moderatorIncidentAction,
  moderatorIncidentItem,
  moderatorQueue,
  moderatorResolveVisit,
  moderatorVisitItem,
} from '../../store/visits.ts';
import { actingAccount } from '../acting.ts';
import type { AppEnv, AppServices } from '../app.ts';
import { readObjectBody, sendError } from './orders.ts';

export function modVisitRoutes({ store, now }: AppServices) {
  const routes = new Hono<AppEnv>();
  const actorIdOf = (session: AppEnv['Variables']['session']) => actingAccount(session, store)?.id ?? null;

  routes.get('/queue', (c) => {
    const q = moderatorQueue(store, actorIdOf(c.get('session')));
    if (!q) return sendError(c, { error: 'not_found' });
    return c.json(q);
  });

  routes.post('/visits/:id/resolve', async (c) => {
    const body = await readObjectBody(c);
    const actorId = actorIdOf(c.get('session'));
    const r = moderatorResolveVisit(store, { actorId, bookingId: c.req.param('id'), input: body, now: new Date(now()) });
    if (!r.ok) return sendError(c, r);
    const item = moderatorVisitItem(store, actorId, r.bookingId);
    if (!item) return c.json({ error: 'server_error' }, 500); // the write committed; never pretend it did not
    return c.json(item);
  });

  for (const action of ['triage', 'close'] as const) {
    routes.post(`/incidents/:id/${action}`, async (c) => {
      const body = await readObjectBody(c);
      const actorId = actorIdOf(c.get('session'));
      const r = moderatorIncidentAction(store, { actorId, incidentId: c.req.param('id')!, action, input: body, now: new Date(now()) });
      if (!r.ok) return sendError(c, r);
      const item = moderatorIncidentItem(store, actorId, r.incidentId);
      if (!item) return c.json({ error: 'server_error' }, 500);
      return c.json(item);
    });
  }

  return routes;
}
