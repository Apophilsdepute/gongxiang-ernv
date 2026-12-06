import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { loadConfig } from '../../src/server/config.ts';
import { startServer } from '../../src/server/main.ts';
import { makeTestApp } from '../support/app.ts';

let t: ReturnType<typeof makeTestApp>;
afterEach(() => t?.cleanup());

describe('config', () => {
  it('fixes host to 127.0.0.1 and data dir to <project>/data', () => {
    const c = loadConfig({ HOST: '0.0.0.0', DEMO_MODE: '1' }, '/proj');
    expect(c.host).toBe('127.0.0.1');
    expect(c.dataDir).toBe(join('/proj', 'data'));
    expect(c.port).toBe(8787);
  });

  it('turns demo mode on only for DEMO_MODE=1', () => {
    expect(loadConfig({ DEMO_MODE: '1' }, '/p').demoMode).toBe(true);
    expect(loadConfig({ DEMO_MODE: 'true' }, '/p').demoMode).toBe(false);
    expect(loadConfig({}, '/p').demoMode).toBe(false);
  });

  it('rejects an invalid PORT', () => {
    expect(() => loadConfig({ PORT: 'abc' }, '/p')).toThrow(/PORT/);
  });
});

describe('app skeleton', () => {
  it('reports health with the isolated-demo marker', async () => {
    t = makeTestApp();
    const res = await t.app.request('http://localhost:8787/api/health');
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      ok: true,
      environment: 'isolated-demo',
      fixtureVersion: 'fixture-v11', // OD-14; // M04 baseline (OD-M4-2/OD-M4-13) // M05 baseline (OD-M5-13) // M06 baseline (OD-M6-12) // M07 baseline (DV-5)
    });
  });

  it('sends a same-origin CSP and no-store on API responses', async () => {
    t = makeTestApp();
    const res = await t.app.request('http://localhost:8787/api/health');
    const csp = res.headers.get('content-security-policy') ?? '';
    expect(csp).toContain("default-src 'self'");
    expect(csp).toContain("connect-src 'self'");
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(res.headers.get('x-content-type-options')).toBe('nosniff');
  });

  it('returns JSON 404 for unknown API routes', async () => {
    t = makeTestApp();
    const res = await t.app.request('http://localhost:8787/api/nope');
    expect(res.status).toBe(404);
  });
});

describe('server binding', () => {
  it('listens on 127.0.0.1 only', async () => {
    t = makeTestApp();
    const { server, address } = await startServer({ ...t.config, port: 0 }, t.store);
    try {
      expect(address.address).toBe('127.0.0.1');
    } finally {
      await new Promise((r) => server.close(r));
    }
  });
});
