// Moderator API (M03 T5; M03_PLAN.md §5 O6–O7, §6, §7.4, §9; PR-003, PR-024, PR-036).
// Authority comes ONLY from the acting account's stored moderator role grant on an active,
// verified account (canModerate); the operator flag is never consulted. Separate from /api/ops.
// Grants, account state, cases and orders are re-read on every request.
//
// A prohibited case is reject-only: the accepted domain rule, store operation and database
// CHECK refuse approval whatever the client sends. `allowed_decisions` below is informational
// for the UI; the server-side checks stay authoritative.
//
// Data minimization (O7): no order id, no requester or recipient id or name, no decided_by,
// no screening id, no verification data, no exact location. Order content only for open cases.
// Codes (rule ids, reason codes, severities) are returned untranslated for the bilingual UI.
import { type Context, Hono } from 'hono';
import type { ModerationCaseRow } from '../../domain/fixture.ts';
import { APPROVE_REASONS, canModerate, REJECT_REASONS } from '../../domain/order-rules.ts';
import type { AccountState } from '../../domain/verification.ts';
import type { Store } from '../../store/db.ts';
import { decideModerationCase } from '../../store/orders.ts';
import { actingAccount } from '../acting.ts';
import type { AppEnv, AppServices } from '../app.ts';
import { attributionOf, BAD_BODY, readObjectBody, sendError } from './orders.ts';

type Actor = AccountState & { id: string };

/** Decisions the actor could make right now. Informational only; the server re-checks everything. */
function allowedDecisions(store: Store, kase: ModerationCaseRow, actor: Actor): ('approve' | 'reject')[] {
  const order = store.getOrder(kase.order_id);
  const decidable =
    order !== undefined &&
    kase.status === 'open' &&
    order.status === 'held' &&
    kase.order_revision === order.revision &&
    order.requester_account_id !== actor.id;
  if (!decidable) return [];
  return kase.severity === 'review' ? ['approve', 'reject'] : ['reject'];
}

/** Explicit allowlisted moderator projection of one case. */
export function moderatorProjection(store: Store, kase: ModerationCaseRow, actor: Actor) {
  const order = store.getOrder(kase.order_id)!;
  const screening = store.getScreening(kase.screening_id)!;
  const allowed = allowedDecisions(store, kase, actor);
  const base = {
    case_id: kase.id,
    case_status: kase.status,
    severity: kase.severity,
    allowed_decisions: allowed,
    reason_codes: {
      approve: allowed.includes('approve') ? [...APPROVE_REASONS] : [],
      reject: allowed.includes('reject') ? [...REJECT_REASONS] : [],
    },
    order_revision: kase.order_revision,
    rule_ids: JSON.parse(screening.rule_ids) as string[],
    rules_version: screening.rules_version,
    // Trusted attribution of the order itself, not the moderator's or a current authorization.
    relation: attributionOf(store, order),
  };
  if (kase.status !== 'open') {
    return { ...base, category: order.category, decision: kase.decision, reason_code: kase.reason_code, decided_at: kase.decided_at };
  }
  return {
    ...base,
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
  };
}

export const RECENT_DECISIONS_LIMIT = 10;

export function modRoutes({ store, now }: AppServices) {
  const routes = new Hono<AppEnv>();

  /** 401 without an acting account; 403 without moderator authority (before any lookup). */
  const moderator = (c: Context<AppEnv>): { actor: Actor } | { res: Response } => {
    const actor = actingAccount(c.get('session'), store);
    if (!actor) return { res: sendError(c, { error: 'no_persona' }) };
    if (!canModerate(actor, store.listRoleGrants())) return { res: sendError(c, { error: 'not_moderator' }) };
    return { actor };
  };

  routes.get('/cases', (c) => {
    const m = moderator(c);
    if ('res' in m) return m.res;
    const open = store.listCases('open').map((k) => moderatorProjection(store, k, m.actor));
    const recent = store
      .listCases('decided')
      .filter((k) => k.decided_by === m.actor.id)
      .sort((a, b) => (a.decided_at! < b.decided_at! ? 1 : a.decided_at! > b.decided_at! ? -1 : a.id.localeCompare(b.id)))
      .slice(0, RECENT_DECISIONS_LIMIT)
      .map((k) => moderatorProjection(store, k, m.actor));
    return c.json({ open, recent_decisions: recent });
  });

  routes.get('/cases/:id', (c) => {
    const m = moderator(c);
    if ('res' in m) return m.res;
    const kase = store.getCase(c.req.param('id'));
    if (!kase) return sendError(c, { error: 'not_found' });
    return c.json(moderatorProjection(store, kase, m.actor));
  });

  routes.post('/cases/:id/decision', async (c) => {
    const body = await readObjectBody(c);
    const m = moderator(c);
    if ('res' in m) return m.res;
    if (!body) return sendError(c, BAD_BODY);
    const r = decideModerationCase(store, { actorId: m.actor.id, caseId: c.req.param('id'), input: body, now: new Date(now()) });
    if (!r.ok) return sendError(c, r);
    // Re-read and project; the raw operation result (internal order row) is never returned.
    return c.json(moderatorProjection(store, store.getCase(r.case!.id)!, m.actor));
  });

  return routes;
}
