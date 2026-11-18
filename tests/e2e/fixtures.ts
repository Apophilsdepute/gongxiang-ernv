// Shared Playwright fixtures: network isolation on every test, baseline reset before each.
import { type APIRequestContext, test as base, expect, request } from '@playwright/test';
import { dictionaries, type Locale, type MessageKey, translate } from '../../src/client/i18n.ts';
import { E2E_PASSCODE } from './constants.ts';

export { expect };
export const LANGS: Locale[] = ['zh-CN', 'en'];
export const PASSCODE = E2E_PASSCODE;

export const T = (lang: Locale, key: MessageKey, vars?: Record<string, string | number>) => translate(lang, key, vars);
export const url = (lang: Locale, route: string) => (lang === 'en' ? `/?lang=en#/${route}` : `/#/${route}`);
export { dictionaries };

/** Logs in through the API (same Origin) and restores fixture v1, so every test starts identical. */
export async function operatorApi(baseURL: string): Promise<APIRequestContext> {
  const api = await request.newContext({ baseURL, extraHTTPHeaders: { origin: baseURL } });
  expect((await api.post('/api/ops/login', { data: { passcode: E2E_PASSCODE } })).status()).toBe(200);
  return api;
}

export async function resetToBaseline(api: APIRequestContext): Promise<void> {
  const { token } = await (await api.post('/api/ops/reset-intent', { data: {} })).json();
  expect((await api.post('/api/ops/reset', { data: { token, confirmText: '重置' } })).status()).toBe(200);
}

export const test = base.extend<{ external: string[]; baseline: void }>({
  // Every non-local request from any page is aborted and recorded; the test fails if any happened.
  external: [
    async ({ context }, use) => {
      const external: string[] = [];
      await context.route('**/*', (route) => {
        const host = new URL(route.request().url()).hostname;
        if (host === '127.0.0.1' || host === 'localhost') return route.continue();
        external.push(route.request().url());
        return route.abort();
      });
      await use(external);
      expect(external, 'external network requests').toEqual([]);
    },
    { auto: true },
  ],
  baseline: [
    async ({ baseURL }, use) => {
      const api = await operatorApi(baseURL!);
      await resetToBaseline(api);
      await api.dispose();
      await use();
    },
    { auto: true },
  ],
});
