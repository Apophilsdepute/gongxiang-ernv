// M01 security patch: strict Host-header allowlist (DNS-rebinding protection).
// Allowed: 127.0.0.1 or localhost, on the server's own port or the Vite dev port 5173.
import { request as httpRequest } from 'node:http';
import type { Server } from 'node:http';
import { afterEach, describe, expect, it } from 'vitest';
import { startServer } from '../../src/server/main.ts';
import { makeTestApp, TEST_PASSCODE } from '../support/app.ts';

let t: ReturnType<typeof makeTestApp> | undefined;
afterEach(() => {
  t?.cleanup();
  t = undefined;
});

/** Raw HTTP request with an arbitrary Host header, as a DNS-rebinding page would send. */
function raw(port: number, path: string, host: string, opts: { method?: string; body?: string; origin?: string } = {}) {
  return new Promise<{ status: number; body: string }>((resolve, reject) => {
    const headers: Record<string, string> = { host };
    if (opts.body !== undefined) headers['content-type'] = 'application/json';
    if (opts.origin) headers.origin = opts.origin;
    const req = httpRequest({ host: '127.0.0.1', port, path, method: opts.method ?? 'GET', headers }, (res) => {
      let body = '';
      res.on('data', (d) => (body += d));
      res.on('end', () => resolve({ status: res.statusCode!, body }));
    });
    req.on('error', reject);
    req.end(opts.body);
  });
}

describe('Host header allowlist (in-process)', () => {
  const at = (host: string) => `http://${host}/api/health`;

  it('accepts localhost and 127.0.0.1 on the server port and the dev proxy port', async () => {
    t = makeTestApp();
    for (const host of ['localhost:8787', '127.0.0.1:8787', 'localhost:5173', '127.0.0.1:5173', 'LOCALHOST:8787']) {
      expect((await t.app.request(at(host))).status, host).toBe(200);
    }
  });

  it('rejects any other host, a missing port or another port with 421', async () => {
    t = makeTestApp();
    for (const host of [
      'evil.example:8787',
      'evil.example',
      'localhost',
      '127.0.0.1',
      'localhost:9999',
      '127.0.0.1.evil.example:8787',
      'localhost.evil.example:8787',
      '0.0.0.0:8787',
      '192.168.1.5:8787',
      '[::1]:8787',
    ]) {
      const res = await t.app.request(at(host));
      expect(res.status, host).toBe(421);
      expect(await res.json()).toEqual({ error: 'host_not_allowed' });
    }
  });
});

describe('simulated DNS rebinding against a real server', () => {
  async function boot() {
    t = makeTestApp();
    const { server, address } = await startServer({ ...t.config, port: 0 }, t.store);
    return { server: server as Server, port: address.port };
  }
  const close = (s: Server) => new Promise((r) => s.close(r));

  it('serves requests addressed to 127.0.0.1 or localhost on its own port', async () => {
    const { server, port } = await boot();
    try {
      expect((await raw(port, '/api/health', `127.0.0.1:${port}`)).status).toBe(200);
      expect((await raw(port, '/api/health', `localhost:${port}`)).status).toBe(200);
    } finally {
      await close(server);
    }
  });

  it('refuses a rebinding host for API reads, static files and login', async () => {
    const { server, port } = await boot();
    const evil = `attacker.example:${port}`;
    try {
      expect((await raw(port, '/api/health', evil)).status).toBe(421);
      expect((await raw(port, '/api/session', evil)).status).toBe(421);
      expect((await raw(port, '/', evil)).status).toBe(421);
      // Same-origin from the attacker's point of view: Origin matches its own Host. Still refused.
      const login = await raw(port, '/api/ops/login', evil, {
        method: 'POST',
        body: JSON.stringify({ passcode: TEST_PASSCODE }),
        origin: `http://${evil}`,
      });
      expect(login.status).toBe(421);
      expect(login.body).not.toContain('gx_sid');
    } finally {
      await close(server);
    }
  });

  it('a rebinding attempt does not count toward the login lockout', async () => {
    const { server, port } = await boot();
    try {
      for (let i = 0; i < 6; i++) {
        await raw(port, '/api/ops/login', `attacker.example:${port}`, {
          method: 'POST',
          body: JSON.stringify({ passcode: 'guess-guess-guess' }),
          origin: `http://attacker.example:${port}`,
        });
      }
      const ok = await raw(port, '/api/ops/login', `127.0.0.1:${port}`, {
        method: 'POST',
        body: JSON.stringify({ passcode: TEST_PASSCODE }),
        origin: `http://127.0.0.1:${port}`,
      });
      expect(ok.status).toBe(200);
    } finally {
      await close(server);
    }
  });
});

describe('dev proxy compatibility (Vite on 5173 keeps the browser Host)', () => {
  it('allows a same-origin login through the proxy and still rejects a cross-origin one', async () => {
    t = makeTestApp();
    const post = (origin: string) =>
      t!.app.request('http://localhost:5173/api/ops/login', {
        method: 'POST',
        headers: { 'content-type': 'application/json', origin },
        body: JSON.stringify({ passcode: TEST_PASSCODE }),
      });
    expect((await post('http://localhost:5173')).status).toBe(200);
    expect((await post('http://evil.example')).status).toBe(403);
  });
});
