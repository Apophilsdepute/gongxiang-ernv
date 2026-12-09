// AUTH-AUDIENCE-MVP: the audience instance in the browser (zh/en × 375/1280): welcome, regenerate, join, the
// in-memory tutorial (complete and skip), two visitors seeing each other, refresh keeping the identity, the event
// code, and no operator console. This spec starts its OWN audience server (built audience world in a temporary
// project) on a fixed loopback port per project; the shared browser-test server is not used.
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { type BrowserContext, expect, type Page, test } from '@playwright/test';
import { buildAudience } from '../../src/audience/cli.ts';
import { type Locale, type MessageKey, translate } from '../../src/client/i18n.ts';
import { audienceConfig } from '../../src/server/config.ts';
import { startServer } from '../../src/server/main.ts';
import { setAdmission } from '../../src/store/audience.ts';
import { openStore, type Store } from '../../src/store/db.ts';

const CODE = 'e2e-class-code';
const LANGS: Locale[] = ['zh-CN', 'en'];
const T = (lang: Locale, key: MessageKey) => translate(lang, key);
const repo = fileURLToPath(new URL('../..', import.meta.url));

let base = '';
let root = '';
let store: Store | undefined;
let server: { close: (cb?: () => void) => unknown } | undefined;

test.beforeAll(async ({}, info) => {
  const port = info.project.name === 'desktop' ? 8822 : 8821;
  base = `http://127.0.0.1:${port}`;
  root = mkdtempSync(join(tmpdir(), 'gx-aud-e2e-'));
  const config = { ...audienceConfig({ AUDIENCE_ORIGIN: base, AUDIENCE_EVENT_CODE: CODE, PORT: String(port) }, root), clientDir: join(repo, 'dist', 'client') };
  await buildAudience(config);
  store = openStore(config.dataDir);
  setAdmission(store, 'open');
  server = (await startServer(config, store)).server;
});
test.afterAll(async () => {
  await new Promise<void>((r) => (server ? server.close(() => r()) : r()));
  store?.close();
  rmSync(root, { recursive: true, force: true });
});

async function isolate(context: BrowserContext) {
  await context.route('**/*', (route) => {
    const host = new URL(route.request().url()).hostname;
    return host === '127.0.0.1' || host === 'localhost' ? route.continue() : route.abort();
  });
}

const entry = (lang: Locale, code: string | null = CODE) => `${base}/${lang === 'en' ? '?lang=en' : ''}${code ? `#code=${code}` : ''}`;

async function joinAs(page: Page, lang: Locale, role: 'student' | 'family' | 'elder') {
  await page.goto(entry(lang));
  await expect(page.getByTestId('aud-welcome')).toBeVisible();
  await expect(page.getByTestId('aud-notice')).toHaveText(T(lang, 'aud.notice'));
  await page.getByTestId(`aud-role-${role}`).click();
  const name = await page.getByTestId('aud-name').textContent();
  await page.getByTestId('aud-join').click();
  await expect(page.getByTestId('aud-coach')).toBeVisible();
  return name!;
}

async function noOverflow(page: Page) {
  const r = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, w: window.innerWidth }));
  expect(r.sw, `horizontal overflow ${r.sw} > ${r.w}`).toBeLessThanOrEqual(r.w);
}

for (const lang of LANGS) {
  test.describe(`[${lang}] audience`, () => {
    test('welcome, regenerate, join, and the four-step tutorial kept in memory only', async ({ page, context }) => {
      await isolate(context);
      await page.goto(entry(lang));
      await expect(page.getByRole('heading', { level: 1, name: T(lang, 'aud.title') })).toBeVisible();
      await noOverflow(page);
      await page.getByTestId('aud-role-elder').click();
      await expect(page.getByTestId('aud-candidate')).toBeVisible();
      await page.getByTestId('aud-regenerate').click();
      await expect(page.getByTestId('aud-name')).not.toBeEmpty();
      await noOverflow(page);
      await page.getByTestId('aud-join').click();
      const coach = page.getByTestId('aud-coach');
      for (const [step, route] of [[1, 'community'], [2, 'discover'], [3, 'messages'], [4, 'me']] as const) {
        await expect(coach).toHaveAttribute('data-step', String(step));
        await expect(page.locator('.app')).toHaveAttribute('data-route', route);
        await expect(page.getByTestId('aud-coach-skip')).toBeVisible();
        await noOverflow(page);
        if (step < 4) await page.getByTestId('aud-coach-next').click();
      }
      await page.getByTestId('aud-coach-done').click();
      await expect(coach).toHaveCount(0);
      await expect(page.getByTestId('aud-strip')).toHaveText(T(lang, 'aud.notice.short'));
      expect(await page.evaluate(() => localStorage.length + sessionStorage.length)).toBe(0);
      // A refresh keeps the identity (the server session cookie) and does not restart the tutorial.
      await page.reload();
      await expect(page.getByTestId('aud-strip')).toBeVisible();
      await expect(page.getByTestId('aud-welcome')).toHaveCount(0);
      await expect(coach).toHaveCount(0);
    });

    test('skip the tutorial; no operator console; the server refuses operator routes', async ({ page, context }) => {
      await isolate(context);
      await joinAs(page, lang, 'student');
      await page.getByTestId('aud-coach-skip').click();
      await expect(page.getByTestId('aud-coach')).toHaveCount(0);
      await page.goto(`${base}/${lang === 'en' ? '?lang=en' : ''}#/ops`);
      await expect(page.locator('.app')).toHaveAttribute('data-route', 'community');
      expect((await page.request.get(`${base}/api/ops/state`)).status()).toBe(404);
      expect((await page.request.get(`${base}/api/mod/queue`)).status()).toBe(404);
    });

    test('two visitors see each other in the shared community', async ({ browser }) => {
      const ca = await browser.newContext({ viewport: test.info().project.use.viewport ?? undefined });
      const cb = await browser.newContext({ viewport: test.info().project.use.viewport ?? undefined });
      await isolate(ca);
      await isolate(cb);
      const a = await ca.newPage();
      const b = await cb.newPage();
      const nameA = await joinAs(a, lang, 'family');
      await a.getByTestId('aud-coach-skip').click();
      const text = `体验帖子 ${Date.now()}`;
      const generation = (await a.request.get(`${base}/api/session`)).headers()['x-session-generation']!;
      const viewer = (await (await a.request.get(`${base}/api/messages/summary`)).json()).viewer;
      const post = await a.request.post(`${base}/api/community/posts`, {
        headers: { origin: base, 'x-expected-generation': generation },
        data: { client_id: crypto.randomUUID(), body: text, media: [], expected_viewer: viewer },
      });
      expect(post.status()).toBe(201);
      await joinAs(b, lang, 'student');
      await b.getByTestId('aud-coach-skip').click();
      await expect(b.getByText(text)).toBeVisible();
      await expect(b.getByText(nameA).first()).toBeVisible();
      await ca.close();
      await cb.close();
    });

    test('a link without the event code asks for it and refuses a wrong one', async ({ page, context }) => {
      await isolate(context);
      await page.goto(entry(lang, null));
      await page.getByTestId('aud-role-elder').click();
      await page.getByTestId('aud-code').fill('wrong-code');
      await page.getByTestId('aud-join').click();
      await expect(page.getByTestId('aud-error')).toHaveText(T(lang, 'aud.error.event_code_invalid'));
      await page.getByTestId('aud-code').fill(CODE);
      await page.getByTestId('aud-join').click();
      await expect(page.getByTestId('aud-coach')).toBeVisible();
    });
  });
}
