// M08 Batch 1 test support: persona clients for the social messaging API with the caller's own handle
// (`viewer`), request helpers, and direct read-only lookups. Scratch databases only.
import { expect } from 'vitest';
import { V8_MEMBER_HANDLES, V8_SEED_THREADS } from '../../src/domain/fixture.ts';
import { actingAs, type C, json, type T } from './bookings-http.ts';

export const HANDLE: Readonly<Record<string, string>> = V8_MEMBER_HANDLES;
export const SEED = V8_SEED_THREADS;
export type MC = { c: C; viewer: string; persona: string };
export type J = { status: number; body: Record<string, unknown> };

export async function as(t: T, persona: string): Promise<MC> {
  return { c: await actingAs(t, persona), viewer: HANDLE[persona]!, persona };
}
let n = 0;
/** A fresh lowercase UUID v4 for a client message id (deterministic per test run). */
export const key = () => `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`;

export const get = async (m: MC, path: string): Promise<J> => json(await m.c.get(`/api/messages${path}`));
export const post = async (m: MC, path: string, body: Record<string, unknown> = {}, viewer: string = m.viewer): Promise<J> =>
  json(await m.c.post(`/api/messages${path}`, { ...body, expected_viewer: viewer }));

export const request = (m: MC, toPersona: string, body = '你好（虚构）', k = key()) => post(m, '/requests', { to: HANDLE[toPersona], body, client_msg_id: k });
export const act = (m: MC, id: string, action: 'accept' | 'decline' | 'reconsider', version: number) => post(m, `/threads/${id}/${action}`, { expected_version: version });
export const send = (m: MC, id: string, body = '消息（虚构）', k = key()) => post(m, `/threads/${id}/messages`, { body, client_msg_id: k });
export const markRead = (m: MC, id: string, seq: number) => post(m, `/threads/${id}/read`, { seq });
export const thread = (m: MC, id: string, query = '') => get(m, `/threads/${id}${query}`);
export const blockP = (m: MC, persona: string) => post(m, '/blocks', { handle: HANDLE[persona] });
export const liftP = (m: MC, persona: string) => post(m, `/blocks/${HANDLE[persona]}/lift`);

/** The pair thread id between two personas (or undefined), read directly. */
export const pairId = (t: T, a: string, b: string) =>
  (
    t.store.db
      .prepare("SELECT id FROM threads WHERE kind = 'social' AND member_lo = min(?, ?) AND member_hi = max(?, ?)")
      .get(a, b, a, b) as { id: string } | undefined
  )?.id;
export const stateOf = (t: T, id: string) => t.store.db.prepare('SELECT state, decided_by, version FROM threads WHERE id = ?').get(id) as { state: string; decided_by: string | null; version: number };
export const countOf = (t: T, table: string) => (t.store.db.prepare(`SELECT count(*) AS n FROM ${table}`).get() as { n: number }).n;

/** A brand-new accepted conversation between two personas, created through the API. */
export async function accepted(t: T, from: string, to: string): Promise<{ id: string; a: MC; b: MC }> {
  const a = await as(t, from);
  const b = await as(t, to);
  const r = await request(a, to);
  expect(r.status).toBe(201);
  const id = r.body.thread_id as string;
  expect((await act(b, id, 'accept', 1)).status).toBe(200);
  return { id, a, b };
}
