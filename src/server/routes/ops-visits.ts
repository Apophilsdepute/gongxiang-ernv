// M07 Batch 2 CP-5: OPS visit routes (AUTH-M07-B2 OD-B2-4). Mounted under /api/ops AFTER the operator
// check (DEMO_MODE=1 and an operator session); each store call re-checks what it needs.
//
// Recipient channel (accountless recipients only; the neutral context with no acting persona):
//   POST /arrival-consent/open        enter the context; list accountless recipients' open visits
//   POST /arrival-consent/decision    V2 / V3  {bookingId, expectedVersion, decision: grant|refuse}
//   POST /arrival-consent/stop        STOP     {bookingId, expectedVersion}
//   POST /arrival-consent/emergency   V10      {bookingId, expectedVersion}
//   POST /arrival-consent/incidents   V14      {bookingId, category, severity}
// Desk (any eligible booking; explicit operator audit records):
//   GET  /clock, POST /clock          demo clock state; forward-only advance (§C.6)
//   POST /sweep                       V13: {} (everything due) or {bookingId} (AT-27 targeted re-delivery)
//   POST /visits/:id/no-show          V11 {expectedVersion}
//   POST /visits/:id/unavailable      V12 {expectedVersion}
// No price, no D3, no account ids beyond booking ids; nothing is sent anywhere.
import { type Context, Hono } from 'hono';
import { clockState, readDemoNow } from '../../store/clock.ts';
import {
  advanceDemoClock,
  arrivalDecisionOps,
  deskVisitAction,
  emergencyVisitOps,
  fileIncidentOps,
  opsArrivalItems,
  opsVisitView,
  stopVisitOps,
  sweepVisits,
  type VisitOpResult,
} from '../../store/visits.ts';
import type { AppEnv, AppServices } from '../app.ts';
import { readObjectBody, sendError } from './orders.ts';

export function opsVisitRoutes({ config, store, now, realNow }: AppServices) {
  const r = new Hono<AppEnv>();
  const respond = (c: Context<AppEnv>, res: VisitOpResult, at: Date) => {
    if (!res.ok) return sendError(c, res);
    const view = opsVisitView(store, res.bookingId, at);
    return view ? c.json(res.incidentId ? { ...view, incident_id: res.incidentId } : view) : c.json({ error: 'server_error' }, 500);
  };

  r.post('/arrival-consent/open', (c) => {
    c.get('session').actingPersonaId = null;
    const items = opsArrivalItems(store, new Date(now()));
    return c.json({ items, total: items.length });
  });
  const channel = (path: string, op: typeof stopVisitOps) =>
    r.post(`/arrival-consent/${path}`, async (c) => {
      const input = await readObjectBody(c);
      const at = new Date(now());
      return respond(c, op(store, { session: c.get('session'), config, input, now: at }), at);
    });
  channel('decision', arrivalDecisionOps);
  channel('stop', stopVisitOps);
  channel('emergency', emergencyVisitOps);
  channel('incidents', fileIncidentOps);

  r.get('/clock', (c) => {
    const wall = realNow();
    const state = clockState(store);
    const demo = readDemoNow(store, wall);
    return c.json({ wall_time: new Date(wall).toISOString(), demo_time: new Date(demo).toISOString(), offset_ms: state.offset_ms, high_water_ms: state.high_water_ms, simulated: state.offset_ms > 0 });
  });
  r.post('/clock', async (c) => {
    const input = await readObjectBody(c);
    const res = advanceDemoClock(store, { wallMs: realNow(), input });
    if (!res.ok) return sendError(c, res);
    const state = clockState(store);
    return c.json({ demo_time: new Date(res.demoMs).toISOString(), offset_ms: state.offset_ms, high_water_ms: state.high_water_ms, simulated: state.offset_ms > 0 });
  });

  r.post('/sweep', async (c) => {
    const input = await readObjectBody(c);
    const res = sweepVisits(store, { input, now: new Date(now()) });
    if (!res.ok) return sendError(c, res);
    return c.json({ results: res.results, total: res.results.length });
  });

  const desk = (path: string, action: 'no_show' | 'recipient_unavailable') =>
    r.post(`/visits/:id/${path}`, async (c) => {
      const input = await readObjectBody(c);
      const at = new Date(now());
      return respond(c, deskVisitAction(store, { session: c.get('session'), config, action, bookingId: c.req.param('id')!, input, now: at }), at);
    });
  desk('no-show', 'no_show');
  desk('unavailable', 'recipient_unavailable');

  return r;
}
