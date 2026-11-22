// Restricted order discovery API (M04 T3; M04_PLAN.md §4–§6, §8–§9; PR-005, 006, 007, 020,
// 022, 023, 033). Thin read-only HTTP layer over the accepted Batch 1 domain rules
// (src/domain/discovery.ts) and fixture-v4 storage.
//
// Order of checks on every request (D1, D4):
//   1. acting account from the server-side session only         → 401 no_persona
//   2. viewer gate (currently eligible companion), BEFORE lookup → 403 companion_not_eligible
//   3. strict query validation                                   → 400 invalid_filter
//   4. per-order rules re-evaluated from the database: published, requester still authorized
//      (M03 OD-9), schedule not expired, not own-side
// Detail lookups that fail for ANY reason (unknown, malformed, draft, held, rejected, closed,
// expired, own-side, authority lost) take the same path to the same 404 as every other
// not_found in this API (D3). Responses are the explicit structured allowlists of T1: opaque
// ref + structured fields only; never ids, names, descriptions or moderation data (AC5).
// There are no write routes here: any other method falls through to the app's 404.
import { type Context, Hono } from 'hono';
import {
  canBrowseOrders,
  DISCOVERY_FILTER_KEYS,
  type DiscoveryCandidate,
  discoverFor,
  discoveryDetail,
  isDiscoverableTo,
  LISTING_REF_RE,
  type ListingContext,
  parseDiscoveryFilter,
} from '../../domain/discovery.ts';
import type { OrderRow } from '../../domain/fixture.ts';
import type { Actor } from '../../domain/recipients.ts';
import type { Store } from '../../store/db.ts';
import { actingAccount } from '../acting.ts';
import type { AppEnv, AppServices } from '../app.ts';
import { readObjectBody, sendError } from './orders.ts';
import { createFromOrder, orderReservedLive } from '../../store/proposals.ts';
import { respondProposal } from './proposals.ts';

/** Query pairs of the request URL (decoded; repeated keys preserved so they can be refused). */
export function queryPairs(c: Context): [string, string][] {
  return [...new URL(c.req.url).searchParams.entries()];
}

/**
 * `invalid_filter` with a field name only if it is an approved key; a forged or unknown key is
 * never echoed back to the client.
 */
export function filterError(field: string, approved: readonly string[]) {
  return { error: 'invalid_filter', field: approved.includes(field) ? field : 'query' } as const;
}

function listingContext(store: Store, order: OrderRow, now: Date): ListingContext {
  return {
    order,
    requester: store.getAccountState(order.requester_account_id),
    recipient: store.getRecipient(order.recipient_id),
    auths: store.listManagerAuths(),
    now,
    // M05 T4 (B2-D2/B2-IC1): a live, unexpired negotiation hides the order from list, map
    // buckets and C03 alike (one context feeds all three).
    reserved: orderReservedLive(store, order.id, now),
  };
}

export function discoverRoutes({ store, now }: AppServices) {
  const routes = new Hono<AppEnv>();
  const clock = () => new Date(now());

  /** Steps 1–2: the viewer, or the error response. Runs before any record lookup. */
  const viewer = (c: Context<AppEnv>): { actor: Actor } | { denied: Response } => {
    const actor = actingAccount(c.get('session'), store);
    if (!actor) return { denied: sendError(c, { error: 'no_persona' }) };
    if (!canBrowseOrders(actor)) return { denied: sendError(c, { error: 'companion_not_eligible' }) };
    return { actor };
  };

  routes.get('/orders', (c) => {
    const v = viewer(c);
    if ('denied' in v) return v.denied;
    const parsed = parseDiscoveryFilter(queryPairs(c));
    if (!parsed.ok) return sendError(c, filterError(parsed.field, DISCOVERY_FILTER_KEYS));
    const at = clock();
    const candidates: DiscoveryCandidate[] = store
      .listPublishedOrders()
      .map((order) => ({ ctx: listingContext(store, order, at), ref: store.getOrderRef(order.id) }));
    // One filtered set feeds both the list (items) and the district buckets (areas) (AC1).
    return c.json(discoverFor(v.actor, candidates, parsed.filter));
  });

  routes.get('/orders/:ref', (c) => {
    const v = viewer(c);
    if ('denied' in v) return v.denied;
    // The C03 detail takes no query parameters at all; anything supplied is refused, before lookup.
    const extra = queryPairs(c);
    if (extra.length > 0) return sendError(c, filterError(extra[0]![0], []));
    const notFound = () => sendError(c, { error: 'not_found' });
    const ref = c.req.param('ref');
    if (!LISTING_REF_RE.test(ref)) return notFound();
    const orderId = store.orderIdForRef(ref);
    const order = orderId === undefined ? undefined : store.getOrder(orderId);
    if (!order || !isDiscoverableTo(v.actor, listingContext(store, order, clock()))) return notFound();
    return c.json(discoveryDetail(order, ref));
  });

  // M05 Batch 2 (T3): Path A — an eligible companion applies to a listing (C04). Every check,
  // including eligibility, discoverability, reservation and terms, runs inside the store's
  // single BEGIN IMMEDIATE transaction (BC-1); a refusal writes nothing (BC-2).
  routes.post('/orders/:ref/proposals', async (c) => {
    const body = await readObjectBody(c);
    const actorId = actingAccount(c.get('session'), store)?.id ?? null;
    if (!actorId) return sendError(c, { error: 'no_persona' });
    const at = clock();
    return respondProposal(c, store, createFromOrder(store, { actorId, ref: c.req.param('ref'), input: body, now: at }), at, 201);
  });

  return routes;
}
