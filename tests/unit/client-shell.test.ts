// T8: client shell logic (no DOM needed) and static safety rules for client code.
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { createApi } from '../../src/client/api.ts';
import { translate } from '../../src/client/i18n.ts';
import { parseRoute, startRoute, TABS } from '../../src/client/router.ts';

const clientDir = join(import.meta.dirname, '../../src/client');
const clientFiles = readdirSync(clientDir, { recursive: true, encoding: 'utf8' })
  .filter((f) => /\.(ts|tsx|css|html)$/.test(f))
  .map((f) => ({ name: f, text: readFileSync(join(clientDir, f), 'utf8') }));

describe('router', () => {
  it('maps hashes to routes and falls back to the community tab', () => {
    expect(parseRoute('#/me')).toBe('me');
    expect(parseRoute('#/demo')).toBe('demo');
    expect(parseRoute('#/ops')).toBe('ops');
    expect(parseRoute('')).toBe('community');
    expect(parseRoute('#/unknown')).toBe('community');
  });

  it('has the four WeChat-style tabs in order', () => {
    expect(TABS.map((t) => translate('zh-CN', t.key))).toEqual(['社区', '发现', '消息', '我的']);
    expect(TABS.map((t) => translate('en', t.key))).toEqual(['Community', 'Discover', 'Messages', 'Me']);
  });

  it('defines the post-reset start screen: OPS for operators, 我的 otherwise', () => {
    expect(startRoute({ operator: true })).toBe('ops');
    expect(startRoute({ operator: false })).toBe('me');
  });
});

function fakeFetch(epochs: string[]) {
  let i = 0;
  return vi.fn(async () => {
    const epoch = epochs[Math.min(i++, epochs.length - 1)]!;
    return new Response('{"ok":true}', {
      status: 200,
      headers: { 'content-type': 'application/json', 'x-demo-epoch': epoch },
    });
  });
}

describe('api client', () => {
  it('sends same-origin JSON requests to relative /api paths', async () => {
    const f = fakeFetch(['0']);
    const api = createApi(f as unknown as typeof fetch);
    await api.post('/api/ops/switch', { personaId: 'p-wang' });
    expect(f).toHaveBeenCalledWith('/api/ops/switch', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'content-type': 'application/json' },
      body: '{"personaId":"p-wang"}',
    });
  });

  it('refuses any URL that is not a relative /api path', async () => {
    const api = createApi(fakeFetch(['0']) as unknown as typeof fetch);
    await expect(api.get('https://example.com/api/x')).rejects.toThrow(/relative/);
    await expect(api.get('//example.com/api/x')).rejects.toThrow(/relative/);
  });

  it('notifies once when the server reset epoch changes, not on the first response', async () => {
    const api = createApi(fakeFetch(['0', '0', '1', '1']) as unknown as typeof fetch);
    const changed = vi.fn();
    api.onEpochChange(changed);
    for (let i = 0; i < 4; i++) await api.get('/api/session');
    expect(changed).toHaveBeenCalledTimes(1);
  });

  it('turns a network failure into a friendly status-0 result', async () => {
    const api = createApi((async () => {
      throw new TypeError('fetch failed');
    }) as unknown as typeof fetch);
    expect(await api.get('/api/session')).toEqual({ status: 0, data: null });
  });
});

describe('client code safety rules', () => {
  it('never uses raw HTML injection', () => {
    for (const f of clientFiles) expect(f.text, f.name).not.toMatch(/dangerouslySetInnerHTML|innerHTML/);
  });

  it('keeps no client-side storage (reset must leave nothing stale)', () => {
    for (const f of clientFiles) {
      expect(f.text, f.name).not.toMatch(/localStorage|sessionStorage|indexedDB|document\.cookie/);
    }
  });

  it('calls fetch only from api.ts', () => {
    for (const f of clientFiles.filter((f) => f.name !== 'api.ts')) {
      expect(f.text, f.name).not.toMatch(/\bfetch\(/);
    }
  });

  it('loads nothing from external hosts', () => {
    for (const f of clientFiles) expect(f.text, f.name).not.toMatch(/https?:\/\/(?!127\.0\.0\.1|localhost)/);
  });

  it('shows the demo banner text and a [演示] page title', () => {
    const all = clientFiles.map((f) => f.text).join('\n');
    expect(all).toContain('演示环境 · 虚构数据 · 不涉及真实交易');
    expect(clientFiles.find((f) => f.name === 'index.html')?.text).toMatch(/<title>\[演示\]/);
  });
});
