// M05 negotiation HTTP API (Batch 2 T3; M05_PLAN.md §3.3–§3.6, §4, §9.2; AUTH-M05-B2: B2-D1,
// B2-IC2–IC4). A thin layer over the accepted Batch 1 engine (src/store/proposals.ts):
//
// - The acting account comes only from the server-side session (401 no_persona).
// - Every write calls ONE store operation, which runs every database-dependent check inside the
//   same BEGIN IMMEDIATE transaction as the mutation (BC-1). This layer adds no authorization of
//   its own beyond the session, so it can neither widen nor narrow the accepted matrix.
// - Reads never write: projections use read-only store helpers only (BC-2; no expiry sweep on GET).
// - Non-parties, unknown and malformed ids take the same path to the same 404 (B2-IC3).
// - Responses are the explicit Batch 1 allowlisted projections: the companion side never sees
//   order ids, account ids, requester/recipient identity or descriptions; the requester side
//   sees the companion only by public alias. No free text exists.
// - `existingId` appears only on a duplicate refusal of the caller's OWN proposal (B2-IC2,
//   enforced in the store and passed through unchanged here).
import { type Context, Hono } from 'hono';
import {
  allowedActions,
  companionProposalView,
  isProgressBlocked,
  type Party,
  PROPOSAL_ID_RE,
  type ProposalRow,
  type ReferencePrice,
  requesterProposalView,
} from '../../domain/negotiation.ts';
import type { Actor } from '../../domain/recipients.ts';
import { canReadOrder } from '../../domain/order-rules.ts';
import { capabilitiesOf } from '../../domain/verification.ts';
import type { Store } from '../../store/db.ts';
import {
  acceptProposal,
  actionContext,
  counterProposal,
  loadProfile,
  partyOf,
  type ProposalOpResult,
  rejectProposal,
  withdrawProposal,
} from '../../store/proposals.ts';
import { bookingOptionsFor, bookingSummaryFor, createBooking } from '../../store/bookings.ts';
import { actingAccount } from '../acting.ts';
import { respondBooking } from './bookings.ts';
import type { AppEnv, AppServices } from '../app.ts';
import { readObjectBody, sendError } from './orders.ts';

/** The caller's projection of one proposal, or undefined if it cannot be built (fail closed). */
export function proposalViewFor(store: Store, actor: Actor, p: ProposalRow, now: Date) {
  const party: Party | null = partyOf(store, actor, p);
  if (party === null) return undefined;
  const ctx = actionContext(store, party, p, now);
  if (!ctx) return undefined;
  const revisions = store.listRevisions(p.id);
  const acceptances = store.listAcceptances(p.id);
  const derived = { now, allowed: allowedActions(ctx), blocked: isProgressBlocked(ctx) };

  let reference: ReferencePrice;
  if (p.origin === 'order') {
    const order = p.order_id === null ? undefined : store.getOrder(p.order_id);
    if (!order || order.price_fen === null) return undefined;
    reference = { price_fen: order.price_fen, kind: 'requester_proposed', unit: 'per_order' };
  } else {
    const prof = loadProfile(store, p.profile_id);
    if (!prof) return undefined;
    reference = { price_fen: prof.rate_fen, kind: 'companion_reference', unit: 'per_hour' };
  }

  if (party === 'companion') {
    const listingRef = p.order_id === null ? null : (store.getOrderRef(p.order_id) ?? null);
    return companionProposalView(p, revisions, acceptances, { listingRef, reference }, derived);
  }
  const recipient = store.getRecipient(p.recipient_id);
  const recipientPersona = recipient ? store.getPersona(recipient.persona_id) : undefined;
  const profileRow = store.getCompanionProfileByPersona(p.companion_account_id);
  const profile = profileRow ? loadProfile(store, profileRow.id) : undefined;
  if (!recipient || !recipientPersona || !profile) return undefined;
  const companionState = store.getAccountState(p.companion_account_id);
  const view = requesterProposalView(
    p,
    revisions,
    acceptances,
    {
      recipient: { id: recipient.id, display_name: recipientPersona.display_name },
      companion: {
        profile_id: profile.id,
        display_name: profile.public_alias,
        eligibility: companionState !== undefined && capabilitiesOf(companionState).companion ? 'simulated_verified' : 'not_currently_eligible',
      },
      reference,
    },
    derived,
  );
  // M06 B2-Q1 (R5): requester-only F02 booking summary {id, status, sub_stage} or null.
  return { ...view, booking: bookingSummaryFor(store, p, now) };
}

/** Maps a store result to the HTTP response: the caller's fresh projection, or the error. */
export function respondProposal(c: Context<AppEnv>, store: Store, r: ProposalOpResult, now: Date, status: 200 | 201 = 200) {
  if (!r.ok) return sendError(c, r);
  const actor = actingAccount(c.get('session'), store);
  const p = store.getProposal(r.proposal.id);
  const view = actor && p ? proposalViewFor(store, actor, p, now) : undefined;
  // The write committed. If the caller's view cannot be built (should be unreachable for a fresh
  // write by a party), never pretend nothing happened: answer a generic server error, not 404.
  return view ? c.json(view, status) : c.json({ error: 'server_error' }, 500);
}

export function proposalRoutes({ store, now }: AppServices) {
  const routes = new Hono<AppEnv>();
  const clock = () => new Date(now());

  routes.get('/', (c) => {
    const actor = actingAccount(c.get('session'), store);
    if (!actor) return sendError(c, { error: 'no_persona' });
    if (new URL(c.req.url).searchParams.size > 0) return sendError(c, { error: 'invalid_filter', field: 'query' });
    const at = clock();
    const items = store.listProposalsForAccount(actor.id).flatMap((p) => {
      const v = proposalViewFor(store, actor, p, at);
      return v ? [v] : [];
    });
    return c.json({ items, total: items.length });
  });

  routes.get('/:id', (c) => {
    const actor = actingAccount(c.get('session'), store);
    if (!actor) return sendError(c, { error: 'no_persona' });
    const notFound = () => sendError(c, { error: 'not_found' });
    const id = c.req.param('id');
    if (!PROPOSAL_ID_RE.test(id)) return notFound();
    if (new URL(c.req.url).searchParams.size > 0) return notFound();
    const p = store.getProposal(id);
    const view = p ? proposalViewFor(store, actor, p, clock()) : undefined;
    return view ? c.json(view) : notFound();
  });

  const action = (op: typeof acceptProposal) => async (c: Context<AppEnv>) => {
    const body = await readObjectBody(c);
    const actorId = actingAccount(c.get('session'), store)?.id ?? null;
    if (!actorId) return sendError(c, { error: 'no_persona' });
    const at = clock();
    // A null body (absent, malformed or non-object JSON) is passed on: the store refuses it with
    // invalid_field AFTER its own party check, so a non-party still receives the identical 404.
    return respondProposal(c, store, op(store, { actorId, proposalId: c.req.param('id')!, input: body, now: at }), at);
  };
  routes.post('/:id/counter', action(counterProposal));
  routes.post('/:id/accept', action(acceptProposal));
  routes.post('/:id/reject', action(rejectProposal));
  routes.post('/:id/withdraw', action(withdrawProposal));

  // ---- M06 Batch 2 (T3): booking from an agreed proposal (requester with authority only) ----
  routes.get('/:id/booking-options', (c) => {
    const actorId = actingAccount(c.get('session'), store)?.id ?? null;
    if (!actorId) return sendError(c, { error: 'no_persona' });
    if (new URL(c.req.url).searchParams.size > 0) return sendError(c, { error: 'not_found' });
    const r = bookingOptionsFor(store, { actorId, proposalId: c.req.param('id'), now: clock() });
    return r.ok ? c.json(r.options) : sendError(c, r);
  });
  routes.post('/:id/booking', async (c) => {
    const body = await readObjectBody(c);
    const actorId = actingAccount(c.get('session'), store)?.id ?? null;
    if (!actorId) return sendError(c, { error: 'no_persona' });
    const at = clock();
    // R4: a null body is passed on; createBooking checks party and authority first (23b84ad).
    return respondBooking(c, store, createBooking(store, { actorId, proposalId: c.req.param('id'), input: body, now: at }), at, 201);
  });

  return routes;
}

/**
 * E03 (B2-D1): the requester's applicant list for their own order, behind the exact M03
 * canReadOrder gate (the requesting account, still able to read the recipient). Unrelated,
 * nonexistent and unreadable orders take the same path to the same 404 as GET /api/orders/:id.
 */
export function orderProposalsHandler(store: Store, now: () => number) {
  return (c: Context<AppEnv>) => {
    const actor = actingAccount(c.get('session'), store);
    if (!actor) return sendError(c, { error: 'no_persona' });
    const order = store.getOrder(c.req.param('id')!);
    const recipient = order && store.getRecipient(order.recipient_id);
    if (!order || !recipient || !canReadOrder(actor, order, recipient, store.listManagerAuths())) {
      return sendError(c, { error: 'not_found' });
    }
    // Strict input, as on the other negotiation reads: no query parameters (decided after the gate,
    // so non-owners still receive the identical 404).
    if (new URL(c.req.url).searchParams.size > 0) return sendError(c, { error: 'invalid_filter', field: 'query' });
    const at = new Date(now());
    const items = store.listProposalsForOrder(order.id).flatMap((p) => {
      const v = proposalViewFor(store, actor, p, at);
      return v ? [v] : [];
    });
    return c.json({ items, total: items.length });
  };
}
