// M08 Batch 2 test support: booking-thread, report and moderator-report helpers over HTTP, scenario setup
// for the distinct account-holding recipient, and invariant snapshots. Scratch databases only.
import { expect } from 'vitest';
import type { Store } from '../../src/store/db.ts';
import { json, makeBookingApp, type T } from './bookings-http.ts';
import { HANDLE, key, type J, type MC, post } from './m08.ts';

const opened: T[] = [];
export function m8app(): T {
  const t = makeBookingApp();
  opened.push(t);
  return t;
}
export function cleanupApps(): void {
  for (const x of opened.splice(0)) x.cleanup();
}

export const bt = async (m: MC, bookingId: string): Promise<J> => json(await m.c.get(`/api/messages/bookings/${bookingId}/thread`));
export const openBT = (m: MC, bookingId: string, extra: Record<string, unknown> = {}) => post(m, `/bookings/${bookingId}/thread`, extra);
export const sendB = (m: MC, threadId: string, body = '预约会话（虚构）', k = key()) => post(m, `/threads/${threadId}/messages`, { body, client_msg_id: k });
export const reportMsg = (m: MC, threadId: string, messageId: string, category = 'harassment') => post(m, `/threads/${threadId}/messages/${messageId}/report`, { category });
export const modList = async (m: MC): Promise<J> => json(await m.c.get('/api/mod/message-reports'));
export const modGet = async (m: MC, id: string): Promise<J> => json(await m.c.get(`/api/mod/message-reports/${id}`));
export const modClose = async (m: MC, id: string, outcome = 'reviewed_no_action', viewer = m.viewer): Promise<J> =>
  json(await m.c.post(`/api/mod/message-reports/${id}/close`, { outcome, expected_viewer: viewer }));

/** The caller-only 404 every non-reader receives (identical for unknown, unrelated, revoked and replaced). */
export const notFound = (m: MC) => ({ status: 404, body: { error: 'not_found', viewer: m.viewer } });

/** Opens (creating if needed) the booking thread as `m` and returns its id. */
export async function threadFor(m: MC, bookingId: string): Promise<string> {
  const r = await openBT(m, bookingId);
  expect([200, 201], JSON.stringify(r)).toContain(r.status);
  return r.body.thread_id as string;
}
export async function sent(m: MC, threadId: string, body?: string): Promise<{ id: string; seq: number }> {
  const r = await sendB(m, threadId, body);
  expect(r.status, JSON.stringify(r)).toBe(201);
  return r.body.message as { id: string; seq: number };
}

/**
 * Test-only scenario (scratch database): 李奶奶's recipient profile gains her OWN account, so a Path B
 * booking has a distinct account-holding recipient alongside the manager. No fixture or schema change.
 */
export function distinctRecipient(store: Store, account = 'p-community'): void {
  store.db.prepare("UPDATE recipient_profiles SET self_account_id = ? WHERE id = 'r-li'").run(account);
}

/** Generation B: a new active authorization of the same manager (accepted M07 test pattern). */
export function reauthorize(store: Store, manager = 'p-li-daughter', id = 'ma-li-2'): void {
  store.transaction(() =>
    store.insertManagerAuth({ id, recipient_id: 'r-li', manager_account_id: manager, status: 'active', origin: 'demo_simulation', created_at: '2026-12-01T03:00:00.000Z', effective_at: '2026-12-01T03:00:00.000Z', revoked_at: null }),
  );
}

/** Every non-M08 table, row for row (IC-M8-6 / N88): M01–M07 state, the demo clock and the audit log. */
const M08_TABLES = new Set(['member_handles', 'threads', 'messages', 'thread_reads', 'blocks', 'message_reports']);
export function nonM08State(store: Store, opts: { withAudit?: boolean } = {}): Record<string, unknown[]> {
  const names = (store.db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name").all() as { name: string }[])
    .map((r) => r.name)
    .filter((n) => !M08_TABLES.has(n) && (opts.withAudit || n !== 'audit_events'));
  return Object.fromEntries(names.map((n) => [n, store.db.prepare(`SELECT * FROM "${n}" ORDER BY rowid`).all().map((r) => ({ ...(r as object) }))]));
}
export const auditOps = (store: Store) => store.auditEvents().map((e) => e.operation);
export const lastAudit = (store: Store) => store.auditEvents().at(-1)!;

/** Strict key allowlist assertion. */
export const keysOf = (o: unknown) => Object.keys(o as object).sort();
/** No opaque handle except the caller's own viewer, and none of the listed strings, anywhere in `body`. */
export function leaksNothing(body: Record<string, unknown>, viewer: string, forbidden: readonly string[]): void {
  const s = JSON.stringify({ ...body, viewer: undefined });
  expect(s.match(/mb-[0-9a-f]{16}/g), 'no member handle').toBeNull();
  for (const f of forbidden) expect(s, f).not.toContain(f);
  void viewer;
}
export { HANDLE };
