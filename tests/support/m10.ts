// M10 Batch 2 test support (AUTH-M10-B2, new): store-level builders for closed visits, incidents and reports,
// plus an HTTP client binding for the M10 write paths. Scratch databases only; every row is fictional.
import type { BookingRow } from '../../src/domain/booking.ts';
import type { Store } from '../../src/store/db.ts';
import { V10_MEMBER_HANDLES, V8_MEMBER_HANDLES } from '../../src/domain/fixture.ts';
import { confirmVisit, fileIncident } from '../../src/store/visits.ts';
import { actingAs, type C, json, type T } from './bookings-http.ts';
import { atE, confirmedManaged, confirmedSelf, okResult, toAwaiting, vver } from './visits-http.ts';

export { atE, atS, scratchStore, type Scratch } from './visits-http.ts';

/** Path A (王阿姨 self, companion 小陈): confirmed → visit → requester confirmation; the visit closes `completed`. */
export function closedSelf(store: Store): BookingRow {
  const b = confirmedSelf(store);
  toAwaiting(store, b);
  okResult(confirmVisit(store, { actorId: 'p-wang', bookingId: b.id, input: { expectedVersion: vver(store, b.id) }, now: atE(b, 30) }), 'confirm');
  return b;
}
/** Path B (李女士 for accountless 李奶奶): closed by the manager's confirmation. */
export function closedManaged(store: Store): BookingRow {
  const b = confirmedManaged(store);
  toAwaiting(store, b);
  okResult(confirmVisit(store, { actorId: 'p-li-daughter', bookingId: b.id, input: { expectedVersion: vver(store, b.id) }, now: atE(b, 30) }), 'confirm');
  return b;
}

export function incidentBy(store: Store, actor: string, b: BookingRow, category: string, severity: 'urgent' | 'routine', now: Date): string {
  const r = fileIncident(store, { actorId: actor, bookingId: b.id, input: { category, severity }, now });
  if (!r.ok) throw new Error(`incident refused: ${JSON.stringify(r)}`);
  return (r as unknown as { incidentId: string }).incidentId;
}

export const rows = <R = Record<string, unknown>>(store: Store, sql: string, ...a: (string | number | null)[]) => store.db.prepare(sql).all(...a) as R[];
export const row = <R = Record<string, unknown>>(store: Store, sql: string, ...a: (string | number | null)[]) => store.db.prepare(sql).get(...a) as R | undefined;
export const n = (store: Store, table: string, where = '1 = 1', ...a: (string | number)[]) =>
  (store.db.prepare(`SELECT count(*) AS n FROM ${table} WHERE ${where}`).get(...a) as { n: number }).n;
export const statusOf = (store: Store, id: string) => row<{ status: string; reason_code: string | null }>(store, 'SELECT status, reason_code FROM account_status WHERE persona_id = ?', id)!;

let seq = 0;
export const uuid4 = () => `00000000-0000-4000-8000-${(++seq).toString(16).padStart(12, '0')}`;

// ---- HTTP --------------------------------------------------------------------------------------------------

export async function generation(c: C): Promise<string> {
  return (await c.get('/api/session')).headers.get('x-session-generation') ?? '';
}
export const H: Readonly<Record<string, string>> = { ...V8_MEMBER_HANDLES, ...V10_MEMBER_HANDLES };
/** POST/PUT/DELETE with the current generation token (unless given) and the caller's expected_viewer. */
export type U = { c: C; persona: string; viewer: string };
export async function as10(t: T, persona: string): Promise<U> {
  return { c: await actingAs(t, persona), persona, viewer: H[persona]! };
}
export type J = { status: number; body: Record<string, unknown> };
export async function w(u: U, method: 'POST' | 'PUT' | 'DELETE', path: string, body: Record<string, unknown> = {}, o: { generation?: string; noViewer?: boolean } = {}): Promise<J> {
  const g = o.generation ?? (await generation(u.c));
  return json(await u.c.req(method, path, { body: o.noViewer ? body : { expected_viewer: u.viewer, ...body }, headers: { 'x-expected-generation': g } }));
}
export const get = async (c: C, path: string): Promise<J> => json(await c.get(path));
