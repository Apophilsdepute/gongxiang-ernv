// Requester order API (M03 T4; M03_PLAN.md §5–§7, §9; PR-001, 003, 005, 012, 021–024).
// Thin HTTP layer over the accepted Batch 1 store operations (src/store/orders.ts), which
// re-check authorization, revision, transition, screening and audit inside one transaction.
// The actor comes only from the server-side session. Responses are explicit allowlisted
// projections; raw database rows are never serialized.
//
// Response contract for the (future) bilingual UI: the API returns stable codes, never
// translated text — screening `rule_ids` (screening.ts), moderation `reason_code`
// (order-rules.ts REJECT_REASONS/APPROVE_REASONS) and error codes. The client maps them to
// zh/en labels, as for every other error code in this project.
import { type Context, Hono } from 'hono';
import type { OrderRow } from '../../domain/fixture.ts';
import { isListable } from '../../domain/discovery.ts';
import { canModifyOrder, canReadOrder } from '../../domain/order-rules.ts';
import type { Store } from '../../store/db.ts';
import { closeOrder, createOrderDraft, editOrder, type OrderOpResult, submitOrder } from '../../store/orders.ts';
import { orderReservedLive } from '../../store/proposals.ts';
import { actingAccount } from '../acting.ts';
import type { AppEnv, AppServices } from '../app.ts';

const STATUS: Record<string, 400 | 401 | 403 | 404 | 409> = {
  no_persona: 401,
  requester_not_eligible: 403,
  not_moderator: 403,
  conflict_of_interest: 403,
  not_found: 404,
  invalid_field: 400,
  incomplete_order: 400,
  schedule_out_of_range: 400,
  contact_info_not_allowed: 400,
  invalid_decision: 400,
  invalid_reason: 400,
  stale_revision: 409,
  invalid_transition: 409,
  case_not_open: 409,
  prohibited_not_approvable: 409,
  // M04 (T3/T4): restricted discovery and read-only companion profiles.
  companion_not_eligible: 403,
  invalid_filter: 400,
  // M05 (Batch 2 T3): negotiation.
  companion_profile_required: 403,
  duplicate_proposal: 409,
  proposal_unavailable: 409,
  revision_limit: 409,
  // M06 (Batch 2 T3): booking, consent, mock payment (OD-M6-*; B2-Q4: mock decline → 409).
  recipient_not_eligible: 403,
  booking_unavailable: 409,
  booking_exists: 409,
  booking_confirmed: 409,
  order_booked: 409,
  recipient_declined: 409,
  reschedule_required: 409,
  reschedule_used: 409,
  stale_version: 409,
  venue_not_agreed: 409,
  visit_window_ended: 409,
  visit_started: 409,
  consent_required: 409,
  schedule_conflict: 409,
  already_confirmed: 409,
  booking_cancelled: 409,
  idempotency_key_reused: 409,
  mock_payment_declined: 409,
  confirmation_context_required: 409,
  // M07 (Batch 2, AUTH-M07-B2; §C.4, §C.7, §D.5; OD-B2-3). requester_restricted is 409 for the START
  // failure; the visit routes answer V6's requester_restricted with the approved 403.
  arrival_not_open: 409,
  visit_closeout_pending: 409,
  no_show_too_early: 409,
  unavailable_too_early: 409,
  check_out_still_open: 409,
  review_window_closed: 409,
  visit_closed: 409,
  visit_state_changed: 409,
  visit_settled: 409,
  payout_on_hold: 409,
  requester_restricted: 409,
  incident_open: 409,
  clock_not_forward: 409,
};

/** Maps a domain/store error to the standard `{error[, field]}` response. Unknown codes → 500. */
export function sendError(c: Context, e: { error: string; field?: string; existingId?: string }) {
  const status = STATUS[e.error];
  if (status === undefined) return c.json({ error: 'server_error' }, 500);
  // M05 B2-IC2: an existing proposal id is passed on ONLY for a duplicate refusal, and the store
  // sets it only when that proposal belongs to the caller. Nothing else is ever echoed.
  // M06: likewise for booking_exists, which the store returns only after requester authorization.
  if ((e.error === 'duplicate_proposal' || e.error === 'booking_exists') && typeof e.existingId === 'string') {
    return c.json({ error: e.error, existing_id: e.existingId }, status);
  }
  return c.json(e.field === undefined ? { error: e.error } : { error: e.error, field: e.field }, status);
}

/** Parsed JSON object body, or null for absent, malformed or non-object JSON. */
export async function readObjectBody(c: Context): Promise<Record<string, unknown> | null> {
  const body = await c.req.json().catch(() => null);
  return typeof body === 'object' && body !== null && !Array.isArray(body) ? (body as Record<string, unknown>) : null;
}

export const BAD_BODY = { error: 'invalid_field', field: 'body' } as const;

/** Whether the order was requested by the recipient's own account (attribution only). */
export function attributionOf(store: Store, order: OrderRow): 'self' | 'manager' {
  return store.getRecipient(order.recipient_id)?.self_account_id === order.requester_account_id ? 'self' : 'manager';
}

/**
 * The moderation state that applies to the order's CURRENT lifecycle:
 * - held: the open case (superseded cases never appear);
 * - rejected: the rejecting decision (a decision increments the order revision, so the case
 *   is found by its decision, not by revision equality);
 * - published right after an approval (no edit since): approved;
 * - anything else: none.
 */
function moderationView(store: Store, order: OrderRow) {
  const cases = store.listCases().filter((k) => k.order_id === order.id);
  if (order.status === 'held') {
    const open = cases.find((k) => k.status === 'open');
    return open ? { state: 'pending_review' as const, severity: open.severity, reason_code: null } : null;
  }
  const decided = cases
    .filter((k) => k.status === 'decided')
    .sort((a, b) => (a.decided_at! < b.decided_at! ? 1 : a.decided_at! > b.decided_at! ? -1 : b.order_revision - a.order_revision))[0];
  if (order.status === 'rejected' && decided?.decision === 'reject') {
    return { state: 'rejected' as const, severity: decided.severity, reason_code: decided.reason_code };
  }
  if (order.status === 'published' && decided?.decision === 'approve' && decided.order_revision + 1 === order.revision) {
    return { state: 'approved' as const, severity: decided.severity, reason_code: decided.reason_code };
  }
  return null;
}

/** Latest screening, shown only while the order is in a screened state. */
function screeningView(store: Store, order: OrderRow) {
  if (order.status === 'draft' || order.status === 'closed') return null;
  const latest = store.listScreenings(order.id).filter((s) => s.order_revision <= order.revision).at(-1);
  return latest ? { outcome: latest.outcome, rule_ids: JSON.parse(latest.rule_ids) as string[], rules_version: latest.rules_version } : null;
}

/**
 * OD-M4-15 (B3-O1, owner-approved): whether the order is CURRENTLY listed to verified companions,
 * computed with the accepted `isListable` rule (published, requester still authorized, schedule
 * still open). It says nothing about whether any companion has viewed it, and it adds no
 * companion-side data: only a boolean about the requester's own order.
 */
export function discoverableNow(store: Store, order: OrderRow, now: Date): boolean {
  return isListable({
    order,
    requester: store.getAccountState(order.requester_account_id),
    recipient: store.getRecipient(order.recipient_id),
    auths: store.listManagerAuths(),
    now,
    // M05 T4 (B2-D2/B2-IC1): the E01 indicator follows the same reservation rule as discovery.
    reserved: orderReservedLive(store, order.id, now),
  });
}

/** Explicit allowlisted requester projection. */
export function requesterProjection(store: Store, order: OrderRow, canModify: boolean, now: Date) {
  const recipient = store.getRecipient(order.recipient_id)!;
  return {
    id: order.id,
    status: order.status,
    revision: order.revision,
    recipient: {
      id: recipient.id,
      display_name: store.getPersona(recipient.persona_id)!.display_name,
      relation: attributionOf(store, order),
    },
    category: order.category,
    description: order.description,
    duration_min: order.duration_min,
    price_fen: order.price_fen,
    schedule_kind: order.schedule_kind,
    fixed_start: order.fixed_start,
    window_from: order.window_from,
    window_to: order.window_to,
    window_band: order.window_band,
    place_type: order.place_type,
    city_code: order.city_code,
    area_code: order.area_code,
    created_at: order.created_at,
    updated_at: order.updated_at,
    submitted_at: order.submitted_at,
    can_modify: canModify,
    discoverable: discoverableNow(store, order, now),
    screening: screeningView(store, order),
    moderation: moderationView(store, order),
  };
}

export function orderRoutes({ store, now }: AppServices) {
  const routes = new Hono<AppEnv>();
  const clock = () => new Date(now());

  /** Re-reads the order after a write and projects it for the (unchanged) acting account. */
  const respond = (c: Context<AppEnv>, r: OrderOpResult, status: 200 | 201 = 200) => {
    if (!r.ok) return sendError(c, r);
    const actor = actingAccount(c.get('session'), store)!;
    const order = store.getOrder(r.order.id)!;
    const recipient = store.getRecipient(order.recipient_id)!;
    return c.json(requesterProjection(store, order, canModifyOrder(actor, order, recipient, store.listManagerAuths()), clock()), status);
  };

  routes.get('/', (c) => {
    const actor = actingAccount(c.get('session'), store);
    if (!actor) return sendError(c, { error: 'no_persona' });
    const auths = store.listManagerAuths();
    const at = clock();
    const views = store.listOrdersByRequester(actor.id).flatMap((o) => {
      const recipient = store.getRecipient(o.recipient_id);
      if (!recipient || !canReadOrder(actor, o, recipient, auths)) return [];
      return [requesterProjection(store, o, canModifyOrder(actor, o, recipient, auths), at)];
    });
    return c.json(views);
  });

  routes.get('/:id', (c) => {
    const actor = actingAccount(c.get('session'), store);
    if (!actor) return sendError(c, { error: 'no_persona' });
    const order = store.getOrder(c.req.param('id'));
    const recipient = order && store.getRecipient(order.recipient_id);
    const auths = store.listManagerAuths();
    // Unrelated and nonexistent orders take the same path to the same 404 (O4).
    if (!order || !recipient || !canReadOrder(actor, order, recipient, auths)) return sendError(c, { error: 'not_found' });
    return c.json(requesterProjection(store, order, canModifyOrder(actor, order, recipient, auths), clock()));
  });

  routes.post('/', async (c) => {
    const body = await readObjectBody(c);
    const actorId = actingAccount(c.get('session'), store)?.id ?? null;
    if (!actorId) return sendError(c, { error: 'no_persona' });
    if (!body) return sendError(c, BAD_BODY);
    return respond(c, createOrderDraft(store, { actorId, input: body, now: clock() }), 201);
  });

  const write = (op: typeof editOrder) => async (c: Context<AppEnv>) => {
    const body = await readObjectBody(c);
    const actorId = actingAccount(c.get('session'), store)?.id ?? null;
    if (!actorId) return sendError(c, { error: 'no_persona' });
    if (!body) return sendError(c, BAD_BODY);
    return respond(c, op(store, { actorId, orderId: c.req.param('id')!, input: body, now: clock() }));
  };
  routes.patch('/:id', write(editOrder));
  routes.post('/:id/submit', write(submitOrder));
  routes.post('/:id/close', write(closeOrder));

  return routes;
}
