// M08 Batch 3 T1 (AUTH-M08-B3-T0-DECISIONS: Proposal S + Option B): the server session generation and the
// mandatory request-generation binding on every M08 mutation. A request whose `X-Expected-Generation` is
// missing or malformed fails closed (400 generation_required) before any lookup; a valid but stale token
// (after A → B → A, same-persona re-selection, reset, or from a replaced session) gets 409 viewer_changed;
// nothing is written, audited or counted. `X-Session-Generation` exposes only the caller's own opaque token.
// Scratch databases only.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { SessionStore } from '../../src/server/session.ts';
import { actingAs, type C, json, pathA, type T } from '../support/bookings-http.ts';
import { client, ORIGIN } from '../support/client.ts';
import { as, generationOf, HANDLE, key, SEED } from '../support/m08.ts';
import { cleanupApps, m8app, reportMsg, sent, threadFor } from '../support/m08-booking.ts';

afterEach(cleanupApps);

const TOKEN = /^[0-9a-f]{16}\.(0|[1-9][0-9]{0,8})$/;
/** A raw (unbound) client POST with an explicit generation header (or none). */
const raw = async (c: C, path: string, body: Record<string, unknown>, generation?: string) =>
  json(await c.post(path, body, generation === undefined ? {} : { headers: { 'x-expected-generation': generation } }));
const sendBody = (viewer: string) => ({ body: '代际测试（虚构）', client_msg_id: key(), expected_viewer: viewer });
const SEND = `/api/messages/threads/${SEED.conversation}/messages`;
const state = (t: T) => JSON.stringify({ m8: t.store.dumpM08Tables(), audits: t.store.auditEvents().length });

describe('SessionStore generation (Proposal S)', () => {
  it('advances on every successful assignment (switch, re-select, clear, reset) and distinguishes sessions', () => {
    const s = new SessionStore();
    const a = s.get(s.create({ operator: true }))!;
    const b = s.get(s.create({ operator: true }))!;
    const ga = s.generationToken(a)!;
    expect(ga).toMatch(TOKEN);
    expect(ga.split('.')[1]).toBe('0');
    expect(s.generationToken(b)!.split('.')[0]).not.toBe(ga.split('.')[0]); // distinct session instances
    a.actingPersonaId = 'p-wang';
    a.actingPersonaId = 'p-wang'; // re-selection advances too
    a.actingPersonaId = null;
    expect(s.generationToken(a)!.split('.')[1]).toBe('3');
    s.clearActingPersonas();
    expect(s.generationToken(a)!.split('.')[1]).toBe('4');
    expect(s.generationToken(b)!.split('.')[1]).toBe('1');
    expect(JSON.parse(JSON.stringify(a))).toEqual({ operator: true, actingPersonaId: null }); // public shape unchanged
    expect(s.generationToken({ operator: true, actingPersonaId: null })).toBeNull(); // a foreign object never matches
  });
});

describe('Option B response contract', () => {
  it('/api/session carries the caller’s own opaque token (never the cookie), unchanged JSON; tokens differ per session and per identity', async () => {
    const t = m8app();
    const c = await actingAs(t, 'p-community');
    const res = await c.get('/api/session');
    const g1 = res.headers.get('x-session-generation')!;
    expect(g1).toMatch(TOKEN);
    expect(g1).not.toContain(c.sid!);
    expect(await res.json()).toEqual({ operator: true, actingPersonaId: 'p-community' });
    expect((await c.post('/api/ops/switch', { personaId: 'p-community' })).status).toBe(200);
    expect(await generationOf(c)).not.toBe(g1);
    const other = await actingAs(t, 'p-community');
    expect((await generationOf(other)).split('.')[0]).not.toBe(g1.split('.')[0]);
    const guest = client(t.app);
    expect((await guest.get('/api/session')).headers.get('x-session-generation')).toMatch(TOKEN);
  });

  it('messaging reads are stamped with the token of the identity they were computed for', async () => {
    const t = m8app();
    const c = await actingAs(t, 'p-community');
    const g = await generationOf(c);
    expect((await c.get('/api/messages/summary')).headers.get('x-session-generation')).toBe(g);
  });

  it('a failed switch (400) does not advance the generation', async () => {
    const t = m8app();
    const c = await actingAs(t, 'p-community');
    const g = await generationOf(c);
    expect((await c.post('/api/ops/switch', { personaId: 'p-nobody' })).status).toBe(400);
    expect(await generationOf(c)).toBe(g);
    expect((await raw(c, SEND, sendBody(HANDLE['p-community']!), g)).status).toBe(201);
  });
});

describe('Option B request contract on M08 mutations', () => {
  it('the correct token succeeds; a missing or malformed token fails closed (400) before any lookup, writing nothing', async () => {
    const t = m8app();
    const c = await actingAs(t, 'p-community');
    const g = await generationOf(c);
    const before = state(t);
    const refused = { status: 400, body: { error: 'generation_required', viewer: HANDLE['p-community'] } };
    for (const bad of [undefined, '', 'x', g.toUpperCase(), `${g}0000000000`, g.replace('.', '-'), `${g.split('.')[0]}.01`]) {
      expect(await raw(c, SEND, sendBody(HANDLE['p-community']!), bad), String(bad)).toEqual(refused);
      // before any lookup: an unknown thread answers the same 400, not 404
      expect(await raw(c, '/api/messages/threads/th-0000000000000000/messages', sendBody(HANDLE['p-community']!), bad), String(bad)).toEqual(refused);
    }
    expect(state(t)).toBe(before);
    expect((await raw(c, SEND, sendBody(HANDLE['p-community']!), g)).status).toBe(201);
  });

  it('a stale token is refused 409 after A → B → A, same-persona re-selection, reset then re-selection, and from a replaced session', async () => {
    const t = m8app();
    const c = await actingAs(t, 'p-community');
    const viewer = HANDLE['p-community']!;
    const stale = { status: 409, body: { error: 'viewer_changed', viewer } };
    // A → B → A
    let g = await generationOf(c);
    await c.post('/api/ops/switch', { personaId: 'p-wang' });
    await c.post('/api/ops/switch', { personaId: 'p-community' });
    expect(await raw(c, SEND, sendBody(viewer), g)).toEqual(stale);
    // same-persona re-selection
    g = await generationOf(c);
    await c.post('/api/ops/switch', { personaId: 'p-community' });
    expect(await raw(c, SEND, sendBody(viewer), g)).toEqual(stale);
    // reset, then the same persona selected again
    g = await generationOf(c);
    const intent = (await (await c.post('/api/ops/reset-intent', {})).json()) as { token: string };
    expect((await c.post('/api/ops/reset', { token: intent.token, confirmText: '重置' })).status).toBe(200);
    await c.post('/api/ops/switch', { personaId: 'p-community' });
    expect(await raw(c, SEND, sendBody(viewer), g)).toEqual(stale);
    // a token from a replaced session (logout, login, same persona again)
    g = await generationOf(c);
    await c.post('/api/ops/logout', {});
    const again = await actingAs(t, 'p-community');
    const afterReset = state(t); // the reset above legitimately changed the database
    expect(await raw(again, SEND, sendBody(viewer), g)).toEqual(stale);
    expect(state(t)).toBe(afterReset);
  });

  it('a refused stale operation consumes no rate budget', async () => {
    const t = m8app();
    const c = await actingAs(t, 'p-community');
    const viewer = HANDLE['p-community']!;
    for (let i = 0; i < 9; i++) expect((await raw(c, SEND, sendBody(viewer), await generationOf(c))).status).toBe(201);
    const old = await generationOf(c);
    await c.post('/api/ops/switch', { personaId: 'p-community' });
    expect((await raw(c, SEND, sendBody(viewer), old)).status).toBe(409);
    expect((await raw(c, SEND, sendBody(viewer), await generationOf(c))).status).toBe(201); // the 10th still fits
  });

  it('every booking, report and moderator mutation route enforces the binding (stale → 409, missing → 400), writing nothing', async () => {
    const t = m8app();
    const { bookingId } = pathA.pending(t);
    const wang = await as(t, 'p-wang');
    const chen = await as(t, 'p-chen');
    const id = await threadFor(wang, bookingId);
    const m = await sent(wang, id);
    const r = await reportMsg(chen, SEED.request, (t.store.db.prepare('SELECT id FROM messages WHERE thread_id = ? AND seq = 1').get(SEED.request) as { id: string }).id);
    const reportId = r.body.report_id as string;
    const cases: [string, string, Record<string, unknown>][] = [
      ['p-wang', `/api/messages/bookings/${bookingId}/thread`, { expected_viewer: HANDLE['p-wang'] }],
      ['p-wang', `/api/messages/threads/${id}/messages`, sendBody(HANDLE['p-wang']!)],
      ['p-wang', `/api/messages/threads/${id}/read`, { seq: 1, expected_viewer: HANDLE['p-wang'] }],
      ['p-chen', `/api/messages/threads/${id}/messages/${m.id}/report`, { category: 'spam', expected_viewer: HANDLE['p-chen'] }],
      ['p-chen', '/api/messages/blocks', { handle: HANDLE['p-wang'], expected_viewer: HANDLE['p-chen'] }],
      ['p-chen', `/api/messages/blocks/${HANDLE['p-wang']}/lift`, { expected_viewer: HANDLE['p-chen'] }],
      ['p-chen', `/api/messages/threads/${SEED.request}/accept`, { expected_version: 1, expected_viewer: HANDLE['p-chen'] }],
      ['p-community', '/api/messages/requests', { to: HANDLE['p-zhou'], body: '你好（虚构）', client_msg_id: key(), expected_viewer: HANDLE['p-community'] }],
      ['p-moderator', `/api/mod/message-reports/${reportId}/close`, { outcome: 'reviewed_noted', expected_viewer: HANDLE['p-moderator'] }],
    ];
    for (const [persona, path, body] of cases) {
      const c = await actingAs(t, persona);
      const old = await generationOf(c);
      await c.post('/api/ops/switch', { personaId: 'p-zhou' });
      await c.post('/api/ops/switch', { personaId: persona });
      const before = state(t);
      expect(await raw(c, path, body, old), path).toEqual({ status: 409, body: { error: 'viewer_changed', viewer: HANDLE[persona] } });
      expect(await raw(c, path, body), path).toEqual({ status: 400, body: { error: 'generation_required', viewer: HANDLE[persona] } });
      expect(state(t), path).toBe(before);
    }
  });

  it('M01–M07 endpoints do not require the header; reads never do', async () => {
    const t = m8app();
    const c = await actingAs(t, 'p-wang');
    expect((await c.req('PATCH', '/api/me/bio', { body: { bio: '代际（虚构）' } })).status).toBe(200); // an accepted M02 write, no header
    expect((await c.get('/api/messages/inbox')).status).toBe(200);
  });
});

describe('a deleted session’s token is never presented as current (review M3)', () => {
  it('logout while a mutation is parked at its body read → 401 with NO X-Session-Generation header; nothing written', async () => {
    const t = m8app();
    const c = await actingAs(t, 'p-community');
    const generation = await generationOf(c);
    const before = state(t);
    let started!: () => void;
    const reading = new Promise<void>((r) => (started = r));
    let open!: () => void;
    const gate = new Promise<void>((r) => (open = r));
    let sent = false;
    const bytes = new TextEncoder().encode(JSON.stringify(sendBody(HANDLE['p-community']!)));
    const stream = new ReadableStream<Uint8Array>({
      async pull(ctrl) {
        if (sent) return;
        started();
        await gate;
        sent = true;
        ctrl.enqueue(bytes);
        ctrl.close();
      },
    });
    const pending = t.app.request(
      new Request(ORIGIN + SEND, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'content-length': String(bytes.length), origin: ORIGIN, cookie: `gx_sid=${c.sid}`, 'x-expected-generation': generation },
        body: stream,
        duplex: 'half',
      } as RequestInit),
    );
    await reading;
    expect((await c.post('/api/ops/logout', {})).status).toBe(200);
    open();
    const res = await pending;
    expect(res.status).toBe(401);
    expect(res.headers.get('x-session-generation')).toBeNull();
    expect(await res.json()).toEqual({ error: 'no_persona' });
    expect(state(t)).toBe(before);
  });
});

describe('no asynchronous gap after the final identity check', () => {
  it('in every M08 write handler, `writeBody` is the only await before the synchronous store call', () => {
    for (const f of ['src/server/routes/messages.ts', 'src/server/routes/mod-messages.ts']) {
      const src = readFileSync(join(process.cwd(), f), 'utf8');
      const handlers = src.split(/routes\.(?:post|get)\(/).slice(1);
      for (const h of handlers) {
        const body = h.slice(0, h.indexOf('\n  });'));
        const awaits = body.match(/\bawait\b[^;]*/g) ?? [];
        expect(awaits.every((a) => /await writeBody\(/.test(a)), `${f}: ${awaits.join(' | ')}`).toBe(true);
      }
    }
  });
  it('inside liveIdentity, the body read is the only await (no gap after the fresh identity checks)', () => {
    const src = readFileSync(join(process.cwd(), 'src/server/routes/messages.ts'), 'utf8');
    const fn = src.slice(src.indexOf('export function liveIdentity('), src.indexOf('export function messageRoutes('));
    expect(fn.match(/\bawait\b[^;]*/g)).toEqual(['await readObjectBody(c)']);
  });
});
