// Batch 2 owner-approved correction: the shared Hono error handler (src/server/app.ts) answers
// the established 16 KB body limit with 413 {"error":"payload_too_large"} on EVERY API route
// (M01, M02 and M03), while any unexpected exception still gets the sanitized generic 500.
// Scratch databases only.
import { afterEach, describe, expect, it } from 'vitest';
import { checksum } from '../../src/domain/checksum.ts';
import { makeTestApp, TEST_PASSCODE } from '../support/app.ts';
import { client } from '../support/client.ts';

let t: ReturnType<typeof makeTestApp>;
afterEach(() => t?.cleanup());

const LIMIT = 16 * 1024;
const snapshot = () => checksum({ ...t.store.dumpFixtureTables(), audit: t.store.auditEvents(), epoch: [{ e: t.store.meta('reset_epoch') }] });
const json = async (res: Response) => ({ status: res.status, body: await res.json() });

/** The security and demo headers every /api response must keep (M01). */
function expectApiHeaders(res: Response) {
  expect(res.headers.get('content-security-policy')).toContain("default-src 'self'");
  expect(res.headers.get('x-content-type-options')).toBe('nosniff');
  expect(res.headers.get('cache-control')).toBe('no-store');
  expect(res.headers.get('x-demo-epoch')).toBe('0');
  expect(res.headers.get('content-type')).toMatch(/^application\/json/);
}

describe('oversized requests → 413 payload_too_large on older routes too', () => {
  it('M01 operator login: 413, generic body, headers intact, nothing changes', async () => {
    t = makeTestApp();
    const c = client(t.app);
    const before = snapshot();
    const res = await c.post('/api/ops/login', { passcode: TEST_PASSCODE, filler: 'x'.repeat(LIMIT) });
    expect(res.status).toBe(413);
    expectApiHeaders(res);
    expect(await res.json()).toEqual({ error: 'payload_too_large' });
    expect(snapshot()).toBe(before);
    // The oversized login did not log the session in.
    expect(await c.session()).toEqual({ operator: false, actingPersonaId: null });
  });

  it('M01 bio edit and M02 operator verification: 413 and no change', async () => {
    t = makeTestApp();
    const c = client(t.app);
    expect((await c.post('/api/ops/login', { passcode: TEST_PASSCODE })).status).toBe(200);
    expect((await c.post('/api/ops/switch', { personaId: 'p-wang' })).status).toBe(200);
    const before = snapshot();
    const bio = await c.req('PATCH', '/api/me/bio', { body: { bio: 'x', filler: 'x'.repeat(LIMIT) } });
    expect(await json(bio)).toEqual({ status: 413, body: { error: 'payload_too_large' } });
    const ver = await c.post('/api/ops/verification', { personaId: 'p-chen', checkType: 'phone', result: 'failed', filler: 'x'.repeat(LIMIT) });
    expect(await json(ver)).toEqual({ status: 413, body: { error: 'payload_too_large' } });
    expect(snapshot()).toBe(before);
    expect(t.store.getPersona('p-wang')?.bio).not.toBe('x');
  });

  it('the 16 KB limit itself is unchanged: a body just under it is processed normally', async () => {
    t = makeTestApp();
    const c = client(t.app);
    // Wrong passcode + filler, total < 16 KB → the normal 401 path, not 413.
    const body = { passcode: 'wrong-passcode-123', filler: 'x'.repeat(LIMIT - 200) };
    expect(JSON.stringify(body).length).toBeLessThan(LIMIT);
    const res = await c.post('/api/ops/login', body);
    expect(res.status).not.toBe(413);
    expect(res.status).toBe(401);
    const over = await c.post('/api/ops/login', { passcode: 'wrong-passcode-123', filler: 'x'.repeat(LIMIT) });
    expect(over.status).toBe(413);
  });

  it('origin and content-type guards still run first and are unchanged', async () => {
    t = makeTestApp();
    const c = client(t.app);
    const cross = await c.post('/api/ops/login', { passcode: TEST_PASSCODE }, { headers: { origin: 'http://evil.example' } });
    expect(await json(cross)).toEqual({ status: 403, body: { error: 'cross_origin_rejected' } });
    const plain = await c.post('/api/ops/login', { passcode: TEST_PASSCODE }, { headers: { 'content-type': 'text/plain' } });
    expect(plain.status).toBe(415);
  });
});

describe('unexpected exceptions still get the sanitized generic 500', () => {
  it('no message, stack trace or SQLite detail is exposed; headers intact; nothing written', async () => {
    t = makeTestApp();
    const c = client(t.app);
    expect((await c.post('/api/ops/login', { passcode: TEST_PASSCODE })).status).toBe(200);
    expect((await c.post('/api/ops/switch', { personaId: 'p-wang' })).status).toBe(200);
    const before = snapshot();
    // Inject an unexpected failure inside a route (e.g. a database error).
    t.store.listManagerAuths = () => {
      throw new Error('SQLITE_CORRUPT: secret internal detail at /data/demo.sqlite');
    };
    const res = await c.get('/api/orders');
    expect(res.status).toBe(500);
    expectApiHeaders(res);
    const text = await res.text();
    expect(JSON.parse(text)).toEqual({ error: 'server_error' });
    expect(text).not.toMatch(/SQLITE|secret|demo\.sqlite|Error|at /);
    expect(snapshot()).toBe(before);
  });
});
