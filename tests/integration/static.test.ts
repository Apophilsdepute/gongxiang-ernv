// T8: the built client is served by Hono (classroom mode), with the same security headers.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { makeTestApp } from '../support/app.ts';

let t: ReturnType<typeof makeTestApp> | undefined;
afterEach(() => {
  t?.cleanup();
  t = undefined;
});

function withBuiltClient() {
  t = makeTestApp({}, {
    beforeCreate: (root) => {
      const dir = join(root, 'dist', 'client');
      mkdirSync(join(dir, 'assets'), { recursive: true });
      writeFileSync(join(dir, 'index.html'), '<!doctype html><title>[演示] test</title>');
      writeFileSync(join(dir, 'assets', 'app.js'), 'console.log(1)');
    },
  });
  return t;
}

describe('static client serving', () => {
  it('serves index.html at / with CSP', async () => {
    const { app } = withBuiltClient();
    const res = await app.request('http://localhost:8787/');
    expect(res.status).toBe(200);
    expect(await res.text()).toContain('[演示]');
    expect(res.headers.get('content-security-policy')).toContain("default-src 'self'");
  });

  it('serves built assets', async () => {
    const { app } = withBuiltClient();
    expect((await app.request('http://localhost:8787/assets/app.js')).status).toBe(200);
  });

  it('never serves files outside the client build (e.g. the database)', async () => {
    const { app } = withBuiltClient();
    for (const p of ['/../../data/demo.sqlite', '/%2e%2e/%2e%2e/data/demo.sqlite', '/data/demo.sqlite']) {
      const res = await app.request('http://localhost:8787' + p);
      expect(res.status, p).toBe(404);
    }
  });

  it('keeps API 404s as JSON', async () => {
    const { app } = withBuiltClient();
    const res = await app.request('http://localhost:8787/api/missing');
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: 'not_found' });
  });
});
