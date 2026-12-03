// M08 Batch 3: browser-test helpers. Preconditions (seeded threads, bookings) use the accepted HTTP APIs;
// every behaviour under test is driven through the real UI. Throwaway e2e server and database only.
import type { APIRequestContext, BrowserContext, Page } from '@playwright/test';
import { request } from '@playwright/test';
import type { Locale } from '../../src/client/i18n.ts';
import { V8_SEED_THREADS } from '../../src/domain/fixture.ts';
import { expect, PASSCODE, T, url } from './fixtures.ts';

export const SEED = V8_SEED_THREADS;

/** An API context acting as a persona whose M08 writes carry the current generation token (Option B). */
export async function m8Api(baseURL: string, personaId: string) {
  const api: APIRequestContext = await request.newContext({ baseURL, extraHTTPHeaders: { origin: baseURL } });
  expect((await api.post('/api/ops/login', { data: { passcode: PASSCODE } })).status()).toBe(200);
  expect((await api.post('/api/ops/switch', { data: { personaId } })).status()).toBe(200);
  const generation = async () => (await api.get('/api/session')).headers()['x-session-generation']!;
  const viewer = async () => ((await (await api.get('/api/messages/summary')).json()) as { viewer: string }).viewer;
  const post = async (path: string, data: Record<string, unknown> = {}) => {
    const r = await api.post(path, { data: { ...data, expected_viewer: await viewer() }, headers: { 'x-expected-generation': await generation() } });
    return { status: r.status(), body: (await r.json()) as Record<string, unknown> };
  };
  const get = async (path: string) => {
    const r = await api.get(path);
    return { status: r.status(), body: (await r.json()) as Record<string, unknown> };
  };
  return { post, get, dispose: () => api.dispose() };
}

/** Switches the persona of the page's (shared-cookie) session through the real D00 UI. */
export async function switchViaUi(page: Page, lang: Locale, name: RegExp) {
  await page.goto(url(lang, 'demo'));
  await page.getByRole('button', { name }).click();
  await page.getByRole('button', { name: T(lang, 'd00.pick.enter') }).click();
  await expect(page).toHaveURL(/#\/me/);
}

/** Opens the 消息 tab and a segment. */
export async function openMessages(page: Page, lang: Locale, segment: 'chats' | 'requests' | 'members' | 'blocked' = 'chats') {
  await page.goto(url(lang, 'messages'));
  await page.getByTestId(`seg-${segment}`).click();
}

export const openConversation = (page: Page, lang: Locale, threadId: string) => page.goto(url(lang, `conversation/${threadId}`));

/** Sends a message through the composer and waits for it to appear as a stored message. */
export async function sendViaUi(page: Page, text: string) {
  await page.getByTestId('composer-text').fill(text);
  await page.getByTestId('composer-send').click();
  await expect(page.getByTestId('msg-body').filter({ hasText: text.split('\n')[0]! })).toHaveCount(1);
}

/** No horizontal overflow at the current viewport. */
export async function noOverflow(page: Page) {
  const { scroll, width } = await page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, width: window.innerWidth }));
  expect(scroll).toBeLessThanOrEqual(width);
}

/** A second tab of the SAME browser context (shared cookie and BroadcastChannel). */
export const secondTab = (ctx: BrowserContext) => ctx.newPage();
