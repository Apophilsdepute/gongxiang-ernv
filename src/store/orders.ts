// Transactional order persistence and audit (M03 T3; M03_PLAN.md §5–§7, §9 semantics).
// Each operation reloads trusted state inside ONE BEGIN IMMEDIATE transaction, applies the
// pure domain rules (order-rules.ts, orders.ts, screening.ts), writes, and appends its audit
// event(s) in the same transaction: everything commits together or not at all.
// No HTTP here: the T4/T5 routes (not yet authorized) will call these functions.
//
// Privacy: audit `detail` holds ids and enums only, never description text (OD-5). A
// description that contains contact data is refused before anything is written.
import { randomBytes } from 'node:crypto';
import type { ModerationCaseRow, OrderRow } from '../domain/fixture.ts';
import {
  canModerate,
  checkCreateOrder,
  checkRequesterAction,
  decideCase,
  type OrderStatus,
  statusAfterEdit,
  statusAfterSubmit,
} from '../domain/order-rules.ts';
import { emptyOrderFields, type OrderFields, parseOrderPatch, validateFields, validateForSubmit } from '../domain/orders.ts';
import { RULES_VERSION, type ScreeningOutcome, screenOrder, severityOf } from '../domain/screening.ts';
import type { Store } from './db.ts';
import { lapseLiveProposalsForOrder, orderHasConfirmedBooking } from './proposals.ts';
import { insertFixture, ORDER_COLUMNS } from './schema.ts';
import { newListingRef } from './upgrade.ts';

export type OpError = { ok: false; error: string; field?: string };
export type OrderOpResult = { ok: true; order: OrderRow; case: ModerationCaseRow | null } | OpError;

const newId = (prefix: 'o' | 'os' | 'mc') => `${prefix}-${randomBytes(8).toString('hex')}`;
const iso = (d: Date) => d.toISOString();
const asRecord = (x: unknown): Record<string, unknown> =>
  typeof x === 'object' && x !== null && !Array.isArray(x) ? (x as Record<string, unknown>) : {};

function fieldsOf(o: OrderRow): OrderFields {
  return {
    category: o.category,
    description: o.description,
    duration_min: o.duration_min,
    price_fen: o.price_fen,
    schedule_kind: o.schedule_kind,
    fixed_start: o.fixed_start,
    window_from: o.window_from,
    window_to: o.window_to,
    window_band: o.window_band,
    place_type: o.place_type,
    city_code: o.city_code,
    area_code: o.area_code,
  };
}

function insertOrder(store: Store, row: OrderRow): void {
  store.db
    .prepare(`INSERT INTO orders (${ORDER_COLUMNS.join(', ')}) VALUES (${ORDER_COLUMNS.map(() => '?').join(', ')})`)
    .run(...ORDER_COLUMNS.map((c) => row[c]));
}

function updateOrder(store: Store, row: OrderRow): void {
  const cols = ORDER_COLUMNS.filter((c) => c !== 'id');
  store.db
    .prepare(`UPDATE orders SET ${cols.map((c) => `${c} = ?`).join(', ')} WHERE id = ?`)
    .run(...cols.map((c) => row[c]), row.id);
}

function audit(store: Store, actor: string, operation: string, detail: Record<string, string | number | string[] | null>): void {
  store.appendAudit({ actor, operation, detail: JSON.stringify(detail) });
}

/** Marks the order's open case (if any) superseded; the requester changed the order. */
function supersedeOpenCase(store: Store, orderId: string): void {
  store.db.prepare("UPDATE moderation_cases SET status = 'superseded' WHERE order_id = ? AND status = 'open'").run(orderId);
}

/**
 * Screens the order's current content at its (new) revision, records the screening and, for
 * a hold, opens a case whose severity the database re-checks against the screening.
 */
function screenAndRecord(
  store: Store,
  order: OrderRow,
  now: Date,
): { status: 'published' | 'held'; kase: ModerationCaseRow | null; ruleIds: string[]; outcome: ScreeningOutcome } {
  const result = screenOrder({ category: order.category, description: order.description });
  const screeningId = newId('os');
  store.db
    .prepare(
      `INSERT INTO order_screenings (id, order_id, order_revision, rules_version, outcome, rule_ids, screened_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(screeningId, order.id, order.revision, result.rules_version, result.outcome, JSON.stringify(result.rule_ids), iso(now));
  const severity = severityOf(result.outcome);
  let kase: ModerationCaseRow | null = null;
  if (severity !== null) {
    kase = {
      id: newId('mc'),
      order_id: order.id,
      order_revision: order.revision,
      screening_id: screeningId,
      severity,
      status: 'open',
      decision: null,
      reason_code: null,
      decided_by: null,
      decided_at: null,
    };
    store.db
      .prepare(
        `INSERT INTO moderation_cases (id, order_id, order_revision, screening_id, severity, status)
         VALUES (?, ?, ?, ?, ?, 'open')`,
      )
      .run(kase.id, kase.order_id, kase.order_revision, kase.screening_id, kase.severity);
  }
  return { status: statusAfterSubmit(result.outcome), kase, ruleIds: result.rule_ids, outcome: result.outcome };
}

/** Loads the acting account, the order and its recipient for a requester write. */
function loadForRequester(store: Store, actorId: string | null, orderId: string) {
  const actor = actorId ? store.getAccountState(actorId) : undefined;
  if (!actor) return { error: { ok: false, error: 'no_persona' } as OpError };
  const order = store.getOrder(orderId);
  const recipient = order ? store.getRecipient(order.recipient_id) : undefined;
  if (!order || !recipient) return { error: { ok: false, error: 'not_found' } as OpError };
  return { actor, order, recipient, auths: store.listManagerAuths() };
}

/** Creates a draft for a recipient the actor may act for (PR-001, PR-012). */
export function createOrderDraft(store: Store, p: { actorId: string | null; input: unknown; now: Date }): OrderOpResult {
  return store.transaction(() => {
    const actor = p.actorId ? store.getAccountState(p.actorId) : undefined;
    if (!actor) return { ok: false, error: 'no_persona' };
    const input = asRecord(p.input);
    const recipient = typeof input.recipientId === 'string' ? store.getRecipient(input.recipientId) : undefined;
    if (!recipient) return { ok: false, error: 'not_found' };
    const access = checkCreateOrder(actor, recipient, store.listManagerAuths());
    if (!access.ok) return access;

    const parsed = parseOrderPatch(p.input);
    if (!parsed.ok) return parsed;
    if (parsed.patch.category === undefined) return { ok: false, error: 'invalid_field', field: 'category' };
    const fields: OrderFields = { ...emptyOrderFields(parsed.patch.category), ...parsed.patch };
    const valid = validateFields(fields);
    if (!valid.ok) return valid;

    const at = iso(p.now);
    const order: OrderRow = {
      ...fields,
      id: newId('o'),
      requester_account_id: actor.id,
      recipient_id: recipient.id,
      status: 'draft',
      revision: 1,
      created_at: at,
      updated_at: at,
      submitted_at: null,
    };
    insertOrder(store, order);
    // M04 (OD-M4-3): every order gets its opaque listing ref atomically with its creation.
    insertFixture(store.db, { order_refs: [{ order_id: order.id, ref: newListingRef() }] });
    audit(store, actor.id, 'order_created', { order_id: order.id, recipient_id: recipient.id, revision: 1 });
    return { ok: true, order, case: null };
  });
}

/** Edits an order. A submitted (published/held) order is rescreened in the same transaction (OD-4). */
export function editOrder(store: Store, p: { actorId: string | null; orderId: string; input: unknown; now: Date }): OrderOpResult {
  return store.transaction(() => {
    const l = loadForRequester(store, p.actorId, p.orderId);
    if ('error' in l) return l.error!;
    const input = asRecord(p.input);
    const access = checkRequesterAction({ ...l, action: 'edit', expectedRevision: input.expectedRevision });
    if (!access.ok) return access;
    // M06 (B16, OD-M6-16): a booked order is frozen. Refused here, BEFORE any write (BC-2);
    // the bk_freeze_order trigger is the database backstop.
    if (orderHasConfirmedBooking(store, l.order.id)) return { ok: false, error: 'order_booked' };

    const parsed = parseOrderPatch(p.input);
    if (!parsed.ok) return parsed;
    const fields: OrderFields = { ...fieldsOf(l.order), ...parsed.patch };
    const draft = l.order.status === 'draft';
    const valid = draft ? validateFields(fields) : validateForSubmit(fields, p.now);
    if (!valid.ok) return valid;

    const next: OrderRow = { ...l.order, ...fields, revision: l.order.revision + 1, updated_at: iso(p.now) };
    let kase: ModerationCaseRow | null = null;
    if (draft) {
      updateOrder(store, next);
      audit(store, l.actor.id, 'order_updated', { order_id: next.id, revision: next.revision });
    } else {
      supersedeOpenCase(store, next.id);
      updateOrder(store, next);
      const s = screenAndRecord(store, next, p.now);
      next.status = statusAfterEdit(l.order.status, s.outcome);
      next.submitted_at = iso(p.now);
      updateOrder(store, next);
      kase = s.kase;
      // M05 (OD-M5-7): an edit of a submitted order lapses its live proposals in this transaction.
      lapseLiveProposalsForOrder(store, next.id, 'order_changed', p.now);
      audit(store, l.actor.id, 'order_updated', { order_id: next.id, revision: next.revision });
      audit(store, l.actor.id, 'order_submitted', {
        order_id: next.id,
        revision: next.revision,
        outcome: s.outcome,
        rule_ids: s.ruleIds,
        rules_version: RULES_VERSION,
        status: next.status,
      });
    }
    return { ok: true, order: next, case: kase };
  });
}

/** Submits a draft: completeness + schedule rules, then screening (§6). */
export function submitOrder(store: Store, p: { actorId: string | null; orderId: string; input: unknown; now: Date }): OrderOpResult {
  return store.transaction(() => {
    const l = loadForRequester(store, p.actorId, p.orderId);
    if ('error' in l) return l.error!;
    const access = checkRequesterAction({ ...l, action: 'submit', expectedRevision: asRecord(p.input).expectedRevision });
    if (!access.ok) return access;
    const valid = validateForSubmit(fieldsOf(l.order), p.now);
    if (!valid.ok) return valid;

    const next: OrderRow = { ...l.order, revision: l.order.revision + 1, updated_at: iso(p.now), submitted_at: iso(p.now) };
    updateOrder(store, next);
    const s = screenAndRecord(store, next, p.now);
    next.status = s.status;
    updateOrder(store, next);
    audit(store, l.actor.id, 'order_submitted', {
      order_id: next.id,
      revision: next.revision,
      outcome: s.outcome,
      rule_ids: s.ruleIds,
      rules_version: RULES_VERSION,
      status: next.status,
    });
    return { ok: true, order: next, case: s.kase };
  });
}

/** Closes a draft, published or held order; an open case is superseded. */
export function closeOrder(store: Store, p: { actorId: string | null; orderId: string; input: unknown; now: Date }): OrderOpResult {
  return store.transaction(() => {
    const l = loadForRequester(store, p.actorId, p.orderId);
    if ('error' in l) return l.error!;
    const access = checkRequesterAction({ ...l, action: 'close', expectedRevision: asRecord(p.input).expectedRevision });
    if (!access.ok) return access;
    if (orderHasConfirmedBooking(store, l.order.id)) return { ok: false, error: 'order_booked' }; // M06 (B16)
    supersedeOpenCase(store, l.order.id);
    const next: OrderRow = { ...l.order, status: 'closed', revision: l.order.revision + 1, updated_at: iso(p.now) };
    updateOrder(store, next);
    audit(store, l.actor.id, 'order_closed', { order_id: next.id, revision: next.revision, from: l.order.status });
    // M05 (OD-M5-7): closing an order lapses its live proposals in this transaction.
    lapseLiveProposalsForOrder(store, next.id, 'order_closed', p.now);
    return { ok: true, order: next, case: null };
  });
}

/**
 * A moderator decision (pure rules in decideCase). Moderation authority comes only from the
 * acting persona's stored role grant; a prohibited case is never approvable (domain rule +
 * database CHECK). The audit actor is the moderator persona, never "operator".
 */
export function decideModerationCase(
  store: Store,
  p: { actorId: string | null; caseId: string; input: unknown; now: Date },
): OrderOpResult {
  return store.transaction(() => {
    const actor = p.actorId ? store.getAccountState(p.actorId) : undefined;
    if (!actor) return { ok: false, error: 'no_persona' };
    const grants = store.listRoleGrants();
    // Authority first, so a non-moderator cannot learn whether a case id exists.
    if (!canModerate(actor, grants)) return { ok: false, error: 'not_moderator' };
    const kase = store.getCase(p.caseId);
    const order = kase ? store.getOrder(kase.order_id) : undefined;
    if (!kase || !order) return { ok: false, error: 'not_found' };
    const decided = decideCase({ actor, grants, kase, order, input: p.input });
    if (!decided.ok) return decided;

    const at = iso(p.now);
    store.db
      .prepare(
        `UPDATE moderation_cases SET status = 'decided', decision = ?, reason_code = ?, decided_by = ?, decided_at = ?
         WHERE id = ? AND status = 'open'`,
      )
      .run(decided.decision, decided.reason_code, actor.id, at, kase.id);
    const next: OrderRow = { ...order, status: decided.next_order_status as OrderStatus, revision: order.revision + 1, updated_at: at };
    updateOrder(store, next);
    audit(store, actor.id, 'moderation_decided', {
      case_id: kase.id,
      order_id: order.id,
      revision: kase.order_revision,
      decision: decided.decision,
      reason_code: decided.reason_code,
    });
    return { ok: true, order: next, case: store.getCase(kase.id)! };
  });
}
