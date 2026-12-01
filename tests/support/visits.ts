// M07 Batch 1 test support (AUTH-M07-B1): builds visit-lifecycle states by DIRECT SQL on scratch
// databases, so the fixture-v7 guards can be exercised without any Batch 2 store or route code.
// Every row is fictional; times are expressed in minutes relative to the booking's start.
import type { BookingRow } from '../../src/domain/booking.ts';
import type { Store } from '../../src/store/db.ts';
import { getBooking } from '../../src/store/bookings.ts';
import { agreedPathA, agreedPathB, confirmBooking, fresh, KEY2, PLACES } from './bookings.ts';

let seq = 0;
const hex = () => (++seq).toString(16).padStart(16, '0');
export const newId = (prefix: 'ac' | 'in' | 'lr' | 'nt') => `${prefix}-${hex()}`;

/** ISO time `offsetMin` minutes after the booking's start (negative = before). */
export const tAt = (b: Pick<BookingRow, 'start_min'>, offsetMin: number) => new Date((b.start_min + offsetMin) * 60_000).toISOString();

export const run = (store: Store, sql: string, ...args: (string | number | null)[]) => store.db.prepare(sql).run(...args);
export const one = <T = Record<string, unknown>>(store: Store, sql: string, ...args: (string | number | null)[]) =>
  store.db.prepare(sql).get(...args) as T | undefined;
export const count = (store: Store, table: string, where = '1 = 1', ...args: (string | number)[]) =>
  (store.db.prepare(`SELECT count(*) AS n FROM ${table} WHERE ${where}`).get(...args) as { n: number }).n;

/** Runs `fn` in a transaction that is always rolled back; `fn` must throw `pattern`. */
export function refused(store: Store, fn: () => void, pattern: RegExp = /./): void {
  store.db.exec('BEGIN');
  try {
    let err: unknown;
    try {
      fn();
    } catch (e) {
      err = e;
    }
    if (!err) throw new Error(`expected a database refusal matching ${pattern}`);
    if (!pattern.test((err as Error).message)) throw new Error(`refused with "${(err as Error).message}", expected ${pattern}`);
  } finally {
    store.db.exec('ROLLBACK');
  }
}

/** Path A: 王阿姨 (own account, self-recipient) — confirmed booking, Sat 12-19 10:00, 120 min, ¥80. */
export function confirmedA(store: Store): BookingRow {
  return confirmBooking(store, agreedPathA(store), PLACES.haidian);
}
/** Path B: 李奶奶 (accountless) managed by 李女士 (ma-li-1) — confirmed home visit, Mon 12-21 15:00, 90 min. */
export function confirmedB(store: Store): BookingRow {
  return confirmBooking(store, agreedPathB(store), PLACES.homeLi, KEY2);
}

export type VisitState = 'arrived' | 'arrival_confirmed' | 'in_progress' | 'awaiting_review' | 'disputed' | 'needs_review' | 'closed';
export const visitOf = (store: Store, id: string) => one<Record<string, unknown> & { state: VisitState; version: number }>(store, 'SELECT * FROM visits WHERE booking_id = ?', id);

/** V1 by direct SQL: the companion arrives `atMin` minutes after the start. */
export function arrive(store: Store, b: BookingRow, atMin = -10): void {
  const t = tAt(b, atMin);
  run(
    store,
    `INSERT INTO visits (booking_id, state, version, last_action, last_actor, arrived_at, created_at, updated_at)
     VALUES (?, 'arrived', 1, 'arrive', ?, ?, ?, ?)`,
    b.id,
    b.companion_account_id,
    t,
    t,
    t,
  );
}

/** An arrival-consent row through the booking's genuine recipient channel (self account, or OPS for 李奶奶). */
export function arrivalDecision(store: Store, b: BookingRow, decision: 'grant' | 'refuse' | 'withdraw', atMin: number, o: { method?: string; actor?: string } = {}): void {
  const self = (one<{ self_account_id: string | null }>(store, 'SELECT self_account_id FROM recipient_profiles WHERE id = ?', b.recipient_id))!.self_account_id;
  const next = count(store, 'arrival_consents', 'booking_id = ?', b.id) + 1;
  run(
    store,
    'INSERT INTO arrival_consents (id, booking_id, seq, decision, method, actor, at) VALUES (?, ?, ?, ?, ?, ?, ?)',
    newId('ac'),
    b.id,
    next,
    decision,
    o.method ?? (self ? 'self_account' : 'operator_simulation'),
    o.actor ?? self ?? 'operator',
    tAt(b, atMin),
  );
}

/** A non-closing visit transition by direct SQL (version + 1; timestamps as the state requires). */
export function advance(store: Store, b: BookingRow, to: Exclude<VisitState, 'arrived' | 'closed'>, atMin: number, o: { reviewReason?: string; deadlineMin?: number } = {}): void {
  const t = tAt(b, atMin);
  const sets = ['state = ?', 'version = version + 1', "last_action = 'test'", 'last_actor = ?', 'updated_at = ?'];
  const args: (string | number | null)[] = [to, b.companion_account_id, t];
  if (to === 'in_progress') sets.push('checked_in_at = ?'), args.push(t);
  if (to === 'awaiting_review') sets.push('checked_out_at = ?', 'review_deadline = ?'), args.push(t, tAt(b, o.deadlineMin ?? atMin + 1440));
  if (to === 'needs_review') sets.push('review_reason = ?'), args.push(o.reviewReason ?? 'checkout_missing');
  run(store, `UPDATE visits SET ${sets.join(', ')} WHERE booking_id = ?`, ...args, b.id);
}

/** arrive → grant → confirmed → check-in → check-out: the visit awaits review (D = check-out + 24 h). */
export function toAwaitingReview(store: Store, b: BookingRow, o: { checkoutMin?: number } = {}): void {
  arrive(store, b, -10);
  arrivalDecision(store, b, 'grant', -9);
  advance(store, b, 'arrival_confirmed', -9);
  advance(store, b, 'in_progress', 0);
  advance(store, b, 'awaiting_review', o.checkoutMin ?? 100);
}

/** awaiting_review → disputed plus the open dispute row. */
export function toDisputed(store: Store, b: BookingRow): void {
  toAwaitingReview(store, b);
  advance(store, b, 'disputed', 200);
  run(
    store,
    "INSERT INTO disputes (booking_id, reason_code, status, resolution, opened_by, opened_at) VALUES (?, 'service_not_provided', 'open', NULL, ?, ?)",
    b.id,
    b.requester_account_id,
    tAt(b, 200),
  );
}

/** A settlement marker (fires vst_cascade for visit-bound bases). */
export function settle(store: Store, b: BookingRow, basis: string, atMin: number, decidedBy = 'test-actor'): void {
  const outcome = ['requester_confirmed', 'auto_window', 'moderator_payout'].includes(basis) ? 'payout' : 'release';
  run(store, 'INSERT INTO visit_settlements (booking_id, outcome, basis, decided_by, at) VALUES (?, ?, ?, ?, ?)', b.id, outcome, basis, decidedBy, tAt(b, atMin));
}

export function incident(
  store: Store,
  b: BookingRow,
  o: { role?: string; reporter?: string; blocking?: 0 | 1; post?: 0 | 1; status?: string; atMin?: number; id?: string } = {},
): string {
  const id = o.id ?? newId('in');
  const t = tAt(b, o.atMin ?? 150);
  run(
    store,
    `INSERT INTO incidents (id, booking_id, reporter_account_id, reporter_role, category, severity, status, blocking, post_settlement, created_at, updated_at)
     VALUES (?, ?, ?, ?, 'conduct_concern', 'routine', ?, ?, ?, ?, ?)`,
    id,
    b.id,
    o.reporter ?? b.companion_account_id,
    o.role ?? 'companion',
    o.status ?? 'open',
    o.blocking ?? 1,
    o.post ?? 0,
    t,
    t,
  );
  return id;
}

export const latest = (store: Store, id: string) => getBooking(store, id) ?? fresh(store, id);
