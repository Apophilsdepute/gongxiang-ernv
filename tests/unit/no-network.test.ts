// Self-test for tests/support/no-network.ts (loaded for every Vitest file).
import { createServer } from 'node:http';
import { lookup } from 'node:dns/promises';
import type { AddressInfo } from 'node:net';
import { describe, expect, it } from 'vitest';
import { blockedAttempts } from '../support/no-network.ts';

describe('test network guard', () => {
  it('blocks fetch to an external host and records it', async () => {
    await expect(fetch('https://example.com/')).rejects.toThrow();
    expect(blockedAttempts).toContain('example.com');
  });

  it('blocks DNS lookups of external names', async () => {
    await expect(lookup('example.org')).rejects.toThrow(/blocked/);
  });

  it('allows loopback HTTP', async () => {
    const server = createServer((_req, res) => res.end('ok'));
    await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
    const { port } = server.address() as AddressInfo;
    try {
      const res = await fetch(`http://127.0.0.1:${port}/`);
      expect(await res.text()).toBe('ok');
    } finally {
      server.close();
    }
  });
});
