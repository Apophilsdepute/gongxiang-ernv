// T7: persona bio API (acting persona only) and persistence across server restarts (AC1).
import { mkdtempSync, rmSync } from 'node:fs';
import type { Server } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { loadConfig } from '../../src/server/config.ts';
import { startServer } from '../../src/server/main.ts';
import { openStore } from '../../src/store/db.ts';
import { makeTestApp, TEST_PASSCODE } from '../support/app.ts';
import { client } from '../support/client.ts';

let t: ReturnType<typeof makeTestApp> | undefined;
afterEach(() => {
  t?.cleanup();
  t = undefined;
});

async function actingAs(personaId: string) {
  const c = client(t!.app);
  expect((await c.post('/api/ops/login', { passcode: TEST_PASSCODE })).status).toBe(200);
  expect((await c.post('/api/ops/switch', { personaId })).status).toBe(200);
  return c;
}
const patchBio = (c: ReturnType<typeof client>, body: unknown) =>
  c.req('PATCH', '/api/me/bio', { body });

describe('GET /api/me', () => {
  it('is 401 without an acting persona', async () => {
    t = makeTestApp();
    expect((await client(t.app).get('/api/me')).status).toBe(401);
  });

  it("returns the acting persona's public fields", async () => {
    t = makeTestApp();
    const c = await actingAs('p-wang');
    const res = await c.get('/api/me');
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ id: 'p-wang', display_name: '王阿姨', age: 73 });
  });

  it('is 401 again after a reset clears the acting persona', async () => {
    t = makeTestApp();
    const c = await actingAs('p-wang');
    const intent = await (await c.post('/api/ops/reset-intent')).json();
    await c.post('/api/ops/reset', { token: intent.token, confirmText: '重置' });
    expect((await c.get('/api/me')).status).toBe(401);
  });
});

describe('PATCH /api/me/bio', () => {
  it('is 401 for a guest and changes nothing', async () => {
    t = makeTestApp();
    const res = await patchBio(client(t.app), { bio: 'x' });
    expect(res.status).toBe(401);
    expect(t.store.getPersona('p-wang')?.bio).not.toBe('x');
  });

  it('edits only the acting persona, ignoring any personaId in the body', async () => {
    t = makeTestApp();
    const chenBefore = t.store.getPersona('p-chen')?.bio;
    const c = await actingAs('p-wang');
    const res = await patchBio(c, { bio: '下午想打麻将', personaId: 'p-chen' });
    expect(res.status).toBe(200);
    expect(t.store.getPersona('p-wang')?.bio).toBe('下午想打麻将');
    expect(t.store.getPersona('p-chen')?.bio).toBe(chenBefore);
  });

  it('accepts 200 characters and rejects 201 or a non-string', async () => {
    t = makeTestApp();
    const c = await actingAs('p-wang');
    expect((await patchBio(c, { bio: '字'.repeat(200) })).status).toBe(200);
    expect((await patchBio(c, { bio: '字'.repeat(201) })).status).toBe(400);
    expect((await patchBio(c, { bio: 42 })).status).toBe(400);
    expect((await patchBio(c, {})).status).toBe(400);
    expect(t.store.getPersona('p-wang')?.bio).toBe('字'.repeat(200));
  });

  it('rejects a cross-origin edit', async () => {
    t = makeTestApp();
    const c = await actingAs('p-wang');
    const res = await c.req('PATCH', '/api/me/bio', {
      body: { bio: 'evil' },
      headers: { origin: 'http://evil.example' },
    });
    expect(res.status).toBe(403);
  });
});

describe('persistence across a real server restart (AC1)', () => {
  it('keeps an edited bio after stopping and starting the server', async () => {
    const root = mkdtempSync(join(tmpdir(), 'gx-restart-'));
    const config = { ...loadConfig({ DEMO_MODE: '1', OPERATOR_PASSCODE: TEST_PASSCODE }, root), port: 0 };

    async function boot() {
      const store = openStore(config.dataDir);
      const { server, address } = await startServer(config, store);
      const base = `http://127.0.0.1:${address.port}`;
      let cookie = '';
      const call = async (method: string, path: string, body?: unknown) => {
        const res = await fetch(base + path, {
          method,
          headers: {
            cookie,
            ...(body !== undefined && { 'content-type': 'application/json', origin: base }),
          },
          body: body === undefined ? undefined : JSON.stringify(body),
        });
        for (const s of res.headers.getSetCookie()) cookie = s.split(';')[0]!;
        return res;
      };
      const stop = () =>
        new Promise<void>((r) => (server as Server).close(() => (store.close(), r())));
      return { call, stop };
    }

    try {
      const first = await boot();
      await first.call('POST', '/api/ops/login', { passcode: TEST_PASSCODE });
      await first.call('POST', '/api/ops/switch', { personaId: 'p-wang' });
      expect((await first.call('PATCH', '/api/me/bio', { bio: '重启后仍在' })).status).toBe(200);
      await first.stop();

      const second = await boot();
      // sessions are in memory, so log in again after the restart
      await second.call('POST', '/api/ops/login', { passcode: TEST_PASSCODE });
      await second.call('POST', '/api/ops/switch', { personaId: 'p-wang' });
      const me = await (await second.call('GET', '/api/me')).json();
      expect(me.bio).toBe('重启后仍在');
      await second.stop();
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});
