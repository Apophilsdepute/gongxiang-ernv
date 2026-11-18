// T5: server-managed sessions and operator login (M00 D3; P-15, P-16).
import { afterEach, describe, expect, it, vi } from 'vitest';
import { makeTestApp, TEST_PASSCODE } from '../support/app.ts';
import { client } from '../support/client.ts';

let t: ReturnType<typeof makeTestApp>;
afterEach(() => {
  t?.cleanup();
  vi.restoreAllMocks();
});

async function loggedIn() {
  const c = client(t.app);
  const res = await c.post('/api/ops/login', { passcode: TEST_PASSCODE });
  expect(res.status).toBe(200);
  return c;
}

describe('sessions', () => {
  it('gives every visitor an opaque HttpOnly SameSite=Strict session cookie', async () => {
    t = makeTestApp();
    const res = await t.app.request('http://localhost:8787/api/session');
    const cookie = res.headers.get('set-cookie') ?? '';
    expect(cookie).toMatch(/^gx_sid=[A-Za-z0-9_-]{43};/);
    expect(cookie).toMatch(/HttpOnly/);
    expect(cookie).toMatch(/SameSite=Strict/);
    expect(cookie).toMatch(/Path=\//);
    expect(await res.json()).toEqual({ operator: false, actingPersonaId: null });
  });

  it('keeps the same session across requests', async () => {
    t = makeTestApp();
    const c = client(t.app);
    await c.get('/api/session');
    const first = c.sid;
    await c.get('/api/session');
    expect(c.sid).toBe(first);
  });
});

describe('operator login', () => {
  it('grants operator with the correct passcode and rotates the session id', async () => {
    t = makeTestApp();
    const c = client(t.app);
    await c.get('/api/session');
    const before = c.sid;
    const res = await c.post('/api/ops/login', { passcode: TEST_PASSCODE });
    expect(res.status).toBe(200);
    expect(c.sid).not.toBe(before);
    expect(await c.session()).toEqual({ operator: true, actingPersonaId: null });
    // the pre-login session id is no longer valid
    const old = client(t.app);
    old.sid = before;
    expect((await old.session()).operator).toBe(false);
  });

  it('rejects a wrong passcode with 401', async () => {
    t = makeTestApp();
    const c = client(t.app);
    expect((await c.post('/api/ops/login', { passcode: 'wrong-passcode-123' })).status).toBe(401);
    expect((await c.session()).operator).toBe(false);
  });

  it('rejects malformed login bodies with 400', async () => {
    t = makeTestApp();
    const c = client(t.app);
    expect((await c.post('/api/ops/login', { operator: true })).status).toBe(400);
    expect((await c.post('/api/ops/login', { passcode: 123 })).status).toBe(400);
    expect((await c.session()).operator).toBe(false);
  });

  it('locks login for 15 minutes after 5 failures, even with the right passcode', async () => {
    let now = 1_000_000;
    t = makeTestApp({}, { now: () => now });
    const c = client(t.app);
    for (let i = 0; i < 5; i++) {
      expect((await c.post('/api/ops/login', { passcode: 'nope-nope-nope' })).status).toBe(401);
    }
    expect((await c.post('/api/ops/login', { passcode: TEST_PASSCODE })).status).toBe(429);
    // a fresh session does not escape the lock
    expect((await client(t.app).post('/api/ops/login', { passcode: TEST_PASSCODE })).status).toBe(429);
    now += 15 * 60 * 1000 + 1;
    expect((await c.post('/api/ops/login', { passcode: TEST_PASSCODE })).status).toBe(200);
  });

  it('disables login when the configured passcode is missing or under 12 characters', async () => {
    t = makeTestApp({ OPERATOR_PASSCODE: 'short' });
    const res = await client(t.app).post('/api/ops/login', { passcode: 'short' });
    expect(res.status).toBe(503);
    t.cleanup();
    t = makeTestApp({ OPERATOR_PASSCODE: '' });
    expect((await client(t.app).post('/api/ops/login', { passcode: '' })).status).toBe(503);
  });

  it('does not exist when DEMO_MODE is not 1', async () => {
    t = makeTestApp({ DEMO_MODE: undefined });
    expect((await client(t.app).post('/api/ops/login', { passcode: TEST_PASSCODE })).status).toBe(404);
  });

  it('never logs the passcode', async () => {
    t = makeTestApp();
    const spies = (['log', 'info', 'warn', 'error', 'debug'] as const).map((m) =>
      vi.spyOn(console, m).mockImplementation(() => {}),
    );
    await client(t.app).post('/api/ops/login', { passcode: TEST_PASSCODE });
    await client(t.app).post('/api/ops/login', { passcode: 'wrong-but-secret-xyz' });
    for (const s of spies) {
      expect(JSON.stringify(s.mock.calls)).not.toMatch(/test-passcode|wrong-but-secret/);
    }
  });

  it('logout ends operator status', async () => {
    t = makeTestApp();
    const c = await loggedIn();
    expect((await c.post('/api/ops/logout')).status).toBe(200);
    expect((await c.session()).operator).toBe(false);
  });
});

describe('forged operator claims are ignored (P-15, P-16)', () => {
  const forgeries: [string, { cookie?: string; headers?: Record<string, string>; path?: string }][] = [
    ['cookie role=operator', { cookie: 'role=operator' }],
    ['cookie operator=1', { cookie: 'operator=1' }],
    ['cookie isOperator=true', { cookie: 'isOperator=true' }],
    ['header X-Role', { headers: { 'x-role': 'operator' } }],
    ['header X-Operator', { headers: { 'x-operator': 'true' } }],
    ['query ?role=operator', { path: '/api/session?role=operator&operator=1' }],
  ];

  for (const [name, f] of forgeries) {
    it(name, async () => {
      t = makeTestApp();
      const c = client(t.app);
      const res = await c.get(f.path ?? '/api/session', { cookie: f.cookie, headers: f.headers });
      expect((await res.json()).operator).toBe(false);
    });
  }

  it('a guessed session id gets a new non-operator session', async () => {
    t = makeTestApp();
    const c = client(t.app);
    c.sid = 'A'.repeat(43);
    expect((await c.session()).operator).toBe(false);
    expect(c.sid).not.toBe('A'.repeat(43));
  });

  it('a tampered operator session id is not operator', async () => {
    t = makeTestApp();
    const op = await loggedIn();
    const sid = op.sid!;
    const tampered = client(t.app);
    tampered.sid = sid.slice(0, -1) + (sid.endsWith('A') ? 'B' : 'A');
    expect((await tampered.session()).operator).toBe(false);
  });
});

describe('cross-site request protection', () => {
  it('rejects a POST from another origin', async () => {
    t = makeTestApp();
    const res = await client(t.app).post(
      '/api/ops/login',
      { passcode: TEST_PASSCODE },
      { headers: { origin: 'http://evil.example' } },
    );
    expect(res.status).toBe(403);
  });

  it('rejects a POST without an Origin header', async () => {
    t = makeTestApp();
    const res = await t.app.request('http://localhost:8787/api/ops/login', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ passcode: TEST_PASSCODE }),
    });
    expect(res.status).toBe(403);
  });

  it('rejects a non-JSON POST body', async () => {
    t = makeTestApp();
    const res = await client(t.app).post('/api/ops/login', undefined, {
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
    });
    expect(res.status).toBe(415);
  });
});
