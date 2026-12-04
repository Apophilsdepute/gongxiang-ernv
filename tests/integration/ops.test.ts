// T6: operator persona switch, guarded reset, post-reset session/token invalidation.
import { afterEach, describe, expect, it } from 'vitest';
import { checksum } from '../../src/domain/checksum.ts';
import { fixtureV10Core } from '../../src/domain/fixture.ts';
import { PERSONAS } from '../../src/domain/personas.ts';
import { makeTestApp, TEST_PASSCODE } from '../support/app.ts';
import { client } from '../support/client.ts';

let t: ReturnType<typeof makeTestApp>;
afterEach(() => t?.cleanup());

async function operator() {
  const c = client(t.app);
  expect((await c.post('/api/ops/login', { passcode: TEST_PASSCODE })).status).toBe(200);
  return c;
}
async function intent(c: ReturnType<typeof client>) {
  const res = await c.post('/api/ops/reset-intent');
  expect(res.status).toBe(200);
  return ((await res.json()) as { token: string }).token;
}
const resetCount = () => t.store.auditEvents().filter((e) => e.operation === 'demo_reset').length;
const dataSum = () => checksum(t.store.dumpFixtureTables());

describe('operator-only routes refuse everyone else (P-16, AC3)', () => {
  const calls: [string, string, unknown?][] = [
    ['GET', '/api/ops/state'],
    ['POST', '/api/ops/switch', { personaId: 'p-wang' }],
    ['POST', '/api/ops/reset-intent'],
    ['POST', '/api/ops/reset', { token: 'x', confirmText: '重置' }],
  ];
  const forged = {
    cookie: 'role=operator; operator=1; isOperator=true',
    headers: { 'x-role': 'operator', 'x-operator': 'true' },
  };

  for (const [method, path, body] of calls) {
    it(`${method} ${path} → 403 for a guest, even with forged claims`, async () => {
      t = makeTestApp();
      const before = dataSum();
      const c = client(t.app);
      expect((await c.req(method, path, { body })).status).toBe(403);
      expect((await c.req(method, path, { body, ...forged })).status).toBe(403);
      expect(dataSum()).toBe(before);
      expect(resetCount()).toBe(0);
    });
  }

  it('a logged-out operator session is refused', async () => {
    t = makeTestApp();
    const c = await operator();
    await c.post('/api/ops/logout');
    expect((await c.get('/api/ops/state')).status).toBe(403);
  });

  it('every ops route is 404 when DEMO_MODE is not 1 (AC4)', async () => {
    t = makeTestApp({ DEMO_MODE: '0' });
    const c = client(t.app);
    for (const [method, path, body] of calls) {
      expect((await c.req(method, path, { body })).status).toBe(404);
    }
  });
});

describe('state and persona switch', () => {
  it('shows fixture version, epoch and the seven personas', async () => {
    t = makeTestApp();
    const c = await operator();
    const state = await (await c.get('/api/ops/state')).json();
    expect(state.fixtureVersion).toBe('fixture-v10'); // OD-14; // M04 baseline (OD-M4-2/OD-M4-13) // M05 baseline (OD-M5-13) // M06 baseline (OD-M6-12) // M07 baseline (DV-5)
    expect(state.resetEpoch).toBe(0);
    expect(state.actingPersonaId).toBeNull();
    expect(state.personas).toHaveLength(8);
    // same order as the fixture / D00 wireframe (王阿姨 first)
    expect(state.personas.map((p: { id: string }) => p.id)).toEqual(PERSONAS.map((p) => p.id));
    expect(state.personas.find((p: { id: string }) => p.id === 'p-li-recipient').switchable).toBe(false);
  });

  it('switches the operator session to a switchable persona', async () => {
    t = makeTestApp();
    const c = await operator();
    expect((await c.post('/api/ops/switch', { personaId: 'p-wang' })).status).toBe(200);
    expect(await c.session()).toEqual({ operator: true, actingPersonaId: 'p-wang' });
  });

  it('refuses the accountless recipient, unknown and malformed ids', async () => {
    t = makeTestApp();
    const c = await operator();
    for (const body of [{ personaId: 'p-li-recipient' }, { personaId: 'p-nobody' }, {}, { personaId: 7 }]) {
      expect((await c.post('/api/ops/switch', body)).status).toBe(400);
    }
    expect((await c.session()).actingPersonaId).toBeNull();
  });
});

describe('guarded reset', () => {
  it('requires a valid token and the confirmation text 重置', async () => {
    t = makeTestApp();
    t.store.updateBio('p-wang', 'edited');
    const before = dataSum();
    const c = await operator();
    const token = await intent(c);

    expect((await c.post('/api/ops/reset', { confirmText: '重置' })).status).toBe(400);
    expect((await c.post('/api/ops/reset', { token, confirmText: 'reset' })).status).toBe(400);
    expect((await c.post('/api/ops/reset', { token: 'made-up', confirmText: '重置' })).status).toBe(400);
    expect(dataSum()).toBe(before);
    expect(resetCount()).toBe(0);
  });

  it('accepts the English confirmation word RESET (bilingual UI) but not lowercase', async () => {
    t = makeTestApp();
    const c = await operator();
    const token = await intent(c);
    expect((await c.post('/api/ops/reset', { token, confirmText: 'reset' })).status).toBe(400);
    expect((await c.post('/api/ops/reset', { token, confirmText: 'RESET' })).status).toBe(200);
    expect(resetCount()).toBe(1);
  });

  it('rejects an expired token (60 s)', async () => {
    let now = 5_000_000;
    t = makeTestApp({}, { now: () => now });
    const c = await operator();
    const token = await intent(c);
    now += 61_000;
    expect((await c.post('/api/ops/reset', { token, confirmText: '重置' })).status).toBe(400);
    expect(resetCount()).toBe(0);
  });

  it("rejects another operator session's token", async () => {
    t = makeTestApp();
    const a = await operator();
    const b = await operator();
    const token = await intent(a);
    expect((await b.post('/api/ops/reset', { token, confirmText: '重置' })).status).toBe(400);
    expect(resetCount()).toBe(0);
  });

  it('restores fixture v1, writes one audit event and returns the start state (AC2)', async () => {
    t = makeTestApp();
    t.store.updateBio('p-wang', 'edited');
    const c = await operator();
    await c.post('/api/ops/switch', { personaId: 'p-wang' });
    const token = await intent(c);

    const res = await c.post('/api/ops/reset', { token, confirmText: '重置' });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ fixtureVersion: 'fixture-v10', resetEpoch: 1, start: 'ops' }); // OD-14; // M04 baseline (OD-M4-2/OD-M4-13) // M05 baseline (OD-M5-13) // M06 baseline (OD-M6-12) // M07 baseline (DV-5)
    expect(dataSum()).toBe(checksum(fixtureV10Core())); // M04 baseline (OD-M4-2/OD-M4-13) // M05 baseline (OD-M5-13) // M06 baseline (OD-M6-12)
    expect(resetCount()).toBe(1);
    // operator stays logged in, but no longer acts as anyone
    expect(await c.session()).toEqual({ operator: true, actingPersonaId: null });
  });

  it('a double submission resets exactly once (AC7)', async () => {
    t = makeTestApp();
    const c = await operator();
    const token = await intent(c);
    const statuses = (
      await Promise.all([
        c.post('/api/ops/reset', { token, confirmText: '重置' }),
        c.post('/api/ops/reset', { token, confirmText: '重置' }),
      ])
    ).map((r) => r.status);
    expect(statuses.sort()).toEqual([200, 409]);
    expect(resetCount()).toBe(1);
  });

  it('clears every session’s acting persona and every pending token', async () => {
    t = makeTestApp();
    const a = await operator();
    const b = await operator();
    await b.post('/api/ops/switch', { personaId: 'p-wang' });
    const staleToken = await intent(b);

    await a.post('/api/ops/reset', { token: await intent(a), confirmText: '重置' });

    expect(await b.session()).toEqual({ operator: true, actingPersonaId: null });
    expect((await b.post('/api/ops/reset', { token: staleToken, confirmText: '重置' })).status).toBe(400);
    expect(resetCount()).toBe(1);
  });

  it('sends the reset epoch on every API response', async () => {
    t = makeTestApp();
    const c = await operator();
    expect((await c.get('/api/health')).headers.get('x-demo-epoch')).toBe('0');
    await c.post('/api/ops/reset', { token: await intent(c), confirmText: '重置' });
    expect((await c.get('/api/health')).headers.get('x-demo-epoch')).toBe('1');
    expect((await client(t.app).get('/api/session')).headers.get('x-demo-epoch')).toBe('1');
  });

  it('reports a failed reset without changing data or sessions', async () => {
    t = makeTestApp();
    t.store.updateBio('p-wang', 'edited');
    const before = dataSum();
    const c = await operator();
    await c.post('/api/ops/switch', { personaId: 'p-wang' });
    const token = await intent(c);
    t.store.db.prepare("UPDATE meta SET value = 'other' WHERE key = 'environment'").run();

    const res = await c.post('/api/ops/reset', { token, confirmText: '重置' });
    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: 'reset_failed' });
    expect(dataSum()).toBe(before);
    expect((await c.session()).actingPersonaId).toBe('p-wang');
  });
});
