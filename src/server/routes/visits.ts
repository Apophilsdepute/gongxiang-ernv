// M07 Batch 2 CP-5: participant visit routes (M07_PLAN.md §C.4; AUTH-M07-B2).
//
// - The acting account comes only from the server-side session (401 no_persona).
// - Every write is ONE store call (one transactionStrict). This layer adds no authorization of its own.
// - A malformed or missing body is passed on as null; the store refuses it with invalid_field only AFTER
//   its party/authority check, so non-parties, unknown and malformed ids all receive the identical 404.
// - Responses are the caller's allowlisted booking projection (party or companion view).
// - Time: the request's candidate demo time is read after the body (synchronously before the store
//   call); the store computes the effective write time inside its transaction (G1-D).
// - V2/V3 for the recipient's own account use `arrival-decision` (the route list in M07_PLAN §F omits
//   the own-account channel; it is required by the approved V2/V3 actor RCPT).
import { type Context, Hono } from 'hono';
import { bookingViewFor } from '../../store/bookings.ts';
import type { Store } from '../../store/db.ts';
import {
  arrivalDecisionSelf,
  arriveVisit,
  checkInVisit,
  checkOutVisit,
  confirmVisit,
  disputeVisit,
  emergencyVisit,
  fileIncident,
  lateCheckOutVisit,
  noShowVisit,
  stopVisit,
  unavailableVisit,
  type VisitOpResult,
} from '../../store/visits.ts';
import { actingAccount } from '../acting.ts';
import type { AppEnv, AppServices } from '../app.ts';
import { readObjectBody, sendError } from './orders.ts';

type Op = (store: Store, p: { actorId: string | null; bookingId: string; input: unknown; now: Date }) => VisitOpResult;

/**
 * Per-action status overrides. `requester_restricted` is 409 for the START failure (V1/V4, OD-B2-3)
 * but the separately approved 403 for V6 confirmation (OD-M7-10).
 */
const OVERRIDES: Partial<Record<string, Record<string, 403>>> = { confirm: { requester_restricted: 403 } };

export function respondVisit(c: Context<AppEnv>, store: Store, r: VisitOpResult, now: Date, action: string) {
  if (!r.ok) {
    const status = OVERRIDES[action]?.[r.error];
    return status ? c.json({ error: r.error }, status) : sendError(c, r);
  }
  const actor = actingAccount(c.get('session'), store);
  const view = actor ? bookingViewFor(store, actor, r.bookingId, now) : undefined;
  if (!view) return c.json({ error: 'server_error' }, 500); // the write committed; never pretend it did not
  return c.json(r.incidentId ? { ...view, incident_id: r.incidentId } : view);
}

export function visitRoutes({ store, now }: AppServices) {
  const routes = new Hono<AppEnv>();
  const route = (path: string, action: string, op: Op) =>
    routes.post(`/:id/visit/${path}`, async (c) => {
      const body = await readObjectBody(c);
      const actorId = actingAccount(c.get('session'), store)?.id ?? null;
      if (!actorId) return sendError(c, { error: 'no_persona' });
      const at = new Date(now());
      return respondVisit(c, store, op(store, { actorId, bookingId: c.req.param('id')!, input: body, now: at }), at, action);
    });
  route('arrive', 'arrive', arriveVisit);
  route('arrival-decision', 'arrival_decision', arrivalDecisionSelf);
  route('check-in', 'check_in', checkInVisit);
  route('check-out', 'check_out', checkOutVisit);
  route('late-check-out', 'late_check_out', lateCheckOutVisit);
  route('confirm', 'confirm', confirmVisit);
  route('dispute', 'dispute', disputeVisit);
  route('stop', 'stop', stopVisit);
  route('emergency', 'emergency', emergencyVisit);
  route('no-show', 'no_show', noShowVisit);
  route('unavailable', 'recipient_unavailable', unavailableVisit);
  route('incidents', 'file_incident', fileIncident);
  return routes;
}
