// M06 Batch 2 T3: booking HTTP API over the accepted Batch 1 engine (src/store/bookings.ts;
// M06_PLAN.md §9.1–§9.3; AUTH-M06-B2: Revision 1 R1–R5, Final Addendum F-A1–F-A4, FC-B2-1/2).
//
// - The acting account comes only from the server-side session (401 no_persona).
// - Every write is ONE store call (one transactionStrict). This layer adds no authorization of its
//   own, so it can neither widen nor narrow the accepted matrix (§9.2).
// - R4: a missing or malformed body is passed on as null; the store refuses it with invalid_field
//   only AFTER its party/authority check, so non-parties, unknown and malformed ids all receive
//   the identical 404.
// - Every GET is read-only (no lazy void, no audit), also for stale bookings.
// - Responses are the allowlisted projections only (party / companion). FC-B2-2: an idempotent
//   payment replay answers 200 with the normal projection; no `replay` field is exposed.
// - D3 (meeting detail) is a separate gate from reading the booking (R2): every refusal is 404.
// - Cache-Control: no-store is set for every /api response by the app middleware (F-A4).
import { type Context, Hono } from 'hono';
import { BOOKING_ID_RE } from '../../domain/booking.ts';
import {
  type BookingOpResult,
  bookingViewFor,
  cancelBooking,
  decideVenue,
  listBookingViewsFor,
  meetingDetail,
  payBooking,
  recordConsentSelf,
} from '../../store/bookings.ts';
import type { Store } from '../../store/db.ts';
import { actingAccount } from '../acting.ts';
import type { AppEnv, AppServices } from '../app.ts';
import { readObjectBody, sendError } from './orders.ts';

/** Maps a store write result to the caller's fresh projection, or the error. */
export function respondBooking(c: Context<AppEnv>, store: Store, r: BookingOpResult, now: Date, status: 200 | 201 = 200) {
  if (!r.ok) return sendError(c, r);
  const actor = actingAccount(c.get('session'), store);
  const view = actor ? bookingViewFor(store, actor, r.booking.id, now) : undefined;
  // The write committed; never pretend it did not (unreachable for a party's own write).
  return view ? c.json(view, status) : c.json({ error: 'server_error' }, 500);
}

export function bookingRoutes({ store, now }: AppServices) {
  const routes = new Hono<AppEnv>();
  const clock = () => new Date(now());
  const hasQuery = (c: Context) => new URL(c.req.url).searchParams.size > 0;

  routes.get('/', (c) => {
    const actor = actingAccount(c.get('session'), store);
    if (!actor) return sendError(c, { error: 'no_persona' });
    if (hasQuery(c)) return sendError(c, { error: 'invalid_filter', field: 'query' });
    const items = listBookingViewsFor(store, actor, clock());
    return c.json({ items, total: items.length });
  });

  routes.get('/:id', (c) => {
    const actor = actingAccount(c.get('session'), store);
    if (!actor) return sendError(c, { error: 'no_persona' });
    const id = c.req.param('id');
    const view = BOOKING_ID_RE.test(id) && !hasQuery(c) ? bookingViewFor(store, actor, id, clock()) : undefined;
    return view ? c.json(view) : sendError(c, { error: 'not_found' });
  });

  // D3 (OD-M6-7): only the confirmed, eligible companion, until the scheduled end; one 404 otherwise.
  routes.get('/:id/meeting-detail', (c) => {
    const actor = actingAccount(c.get('session'), store);
    if (!actor) return sendError(c, { error: 'no_persona' });
    const id = c.req.param('id');
    const r = hasQuery(c) ? undefined : meetingDetail(store, { actorId: actor.id, bookingId: id, now: clock() });
    if (!r || !r.ok) return sendError(c, { error: 'not_found' });
    return c.json({ booking_id: id, recipient_display_name: r.recipient_display_name, detail_zh: r.detail_zh, detail_en: r.detail_en });
  });

  const write = (op: typeof decideVenue) => async (c: Context<AppEnv>) => {
    const body = await readObjectBody(c);
    const actorId = actingAccount(c.get('session'), store)?.id ?? null;
    if (!actorId) return sendError(c, { error: 'no_persona' });
    const at = clock();
    return respondBooking(c, store, op(store, { actorId, bookingId: c.req.param('id')!, input: body, now: at }), at);
  };
  routes.post('/:id/venue', write(decideVenue));
  routes.post('/:id/consent', write(recordConsentSelf));
  routes.post('/:id/pay', write(payBooking));
  routes.post('/:id/cancel', write(cancelBooking));

  return routes;
}
