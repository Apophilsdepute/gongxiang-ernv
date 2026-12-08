// AUTH-VI-2C-FIX-1: notification read semantics. Opening an unread notification marks THAT notification read
// (accepted at 536966d). A read still pending for notification A must not suppress the read of a different
// notification B; a second activation of the same pending read is still ignored; 全部已读 keeps its cursor; an
// identity change while a read is pending leaves no stale state and does not rebind the read to the new identity.
// Additive; no accepted test is changed.
import type { Locator, Page, Route } from '@playwright/test';
import { expect, LANGS, test, url } from './fixtures.ts';
import { m8Api, secondTab, switchViaUi } from './m08-support.ts';
import { actAs } from './m07-support.ts';

const READ = '**/api/me/notification-center/read';

/** Holds the FIRST read POST until `release()`; every later one goes straight through. Records each body. */
async function holdFirstRead(page: Page) {
  const bodies: Record<string, unknown>[] = [];
  let release!: () => void;
  const gate = new Promise<void>((r) => (release = r));
  await page.route(READ, async (route: Route) => {
    if (route.request().method() !== 'POST') return route.continue();
    const n = bodies.push(route.request().postDataJSON() as Record<string, unknown>);
    if (n === 1) await gate;
    await route.continue();
  });
  return { bodies, release };
}

/**
 * Opens an unread notification the way a person does, without leaving the list: a link is opened in a new tab
 * (Ctrl/⌘-click; the list's own click handler still runs), an item without a link uses its 标为已读 button.
 */
async function open(item: Locator) {
  const tag = await item.evaluate((e) => e.tagName);
  if (tag === 'A') await item.click({ modifiers: ['ControlOrMeta'] });
  else await item.getByTestId('center-mark').click();
}

/** Closes the tabs that Ctrl/⌘-click opens from `page` (popups only; other tabs of the context are left alone). */
const closePopups = (page: Page) => page.on('popup', (p) => void p.close().catch(() => {}));
const ids = (bodies: Record<string, unknown>[]) => bodies.map((b) => JSON.stringify(b.ids ?? b.through ?? null));

async function socialUnread(baseURL: string, persona: string) {
  const api = await m8Api(baseURL, persona);
  const s = (await api.get('/api/me/notification-center/summary')).body as { social_unread: number };
  await api.dispose();
  return s.social_unread;
}

for (const lang of LANGS) {
  test.describe(`VI-2C FIX-1 notification reads [${lang}]`, () => {
    test('a pending read of A does not suppress the read of a different notification B; the same pending read is not repeated', async ({ page, baseURL }) => {
      closePopups(page);
      await actAs(page, baseURL!, 'p-chen');
      const before = await socialUnread(baseURL!, 'p-chen');
      expect(before, 'the fixture gives 小陈 at least two unread social notices').toBeGreaterThanOrEqual(2);
      await page.goto(url(lang, 'notifications'));
      const unread = page.locator('[data-testid="center-item"][data-read="false"]');
      await expect(unread).toHaveCount(before);
      const [a, b] = await unread.evaluateAll((els) => els.slice(0, 2).map((e) => e.getAttribute('data-id')!));
      const itemA = page.locator(`[data-testid="center-item"][data-id="${a}"]`);
      const itemB = page.locator(`[data-testid="center-item"][data-id="${b}"]`);
      const reads = await holdFirstRead(page);

      await open(itemA); // held
      await expect.poll(() => reads.bodies.length).toBe(1);
      await open(itemA); // the same pending read: ignored
      await open(itemB); // a different notification: must be sent
      await expect.poll(() => ids(reads.bodies), { timeout: 5_000 }).toEqual([JSON.stringify([a]), JSON.stringify([b])]);
      // B is read (authoritatively, after its own response) while A is still pending.
      await expect(itemB).toHaveAttribute('data-read', 'true');
      await expect(itemA).toHaveAttribute('data-read', 'false');
      await expect(page.getByTestId('center-count-social')).toHaveText(` ${before - 1}`);

      reads.release();
      await expect(itemA).toHaveAttribute('data-read', 'true');
      expect(ids(reads.bodies), 'exactly one read per notification').toEqual([JSON.stringify([a]), JSON.stringify([b])]);
      expect(await socialUnread(baseURL!, 'p-chen'), 'the server count').toBe(before - 2);
      await expect(page.locator('[data-testid="center-item"][data-read="false"]')).toHaveCount(before - 2);
      if (before - 2 > 0) await expect(page.getByTestId('center-count-social')).toHaveText(` ${before - 2}`);
      else await expect(page.getByTestId('center-count-social')).toHaveCount(0);
    });

    test('全部已读 while a single read is pending: both requests are sent; the cursor clears every item', async ({ page, baseURL }) => {
      closePopups(page);
      await actAs(page, baseURL!, 'p-chen');
      const before = await socialUnread(baseURL!, 'p-chen');
      expect(before).toBeGreaterThanOrEqual(2);
      await page.goto(url(lang, 'notifications'));
      const unread = page.locator('[data-testid="center-item"][data-read="false"]');
      await expect(unread).toHaveCount(before);
      const a = await unread.first().getAttribute('data-id');
      const reads = await holdFirstRead(page);
      await open(page.locator(`[data-testid="center-item"][data-id="${a}"]`));
      await expect.poll(() => reads.bodies.length).toBe(1);
      await page.getByTestId('notice-read-all').click();
      await expect.poll(() => reads.bodies.length).toBe(2);
      expect(typeof reads.bodies[1]!.through, 'read-all carries the cursor of the newest item shown').toBe('string');
      reads.release();
      await expect(page.getByTestId('center-unread')).toHaveCount(0);
      expect(reads.bodies).toHaveLength(2);
      expect(await socialUnread(baseURL!, 'p-chen')).toBe(0);
      await expect(page.getByTestId('center-count-social')).toHaveCount(0);
    });

    test('identity change while a read is pending: no stale state, no read rebound to the new identity', async ({ page, baseURL, context }) => {
      closePopups(page);
      await actAs(page, baseURL!, 'p-wang');
      const before = await socialUnread(baseURL!, 'p-wang');
      expect(before).toBeGreaterThanOrEqual(1);
      await page.goto(url(lang, 'notifications'));
      const unread = page.locator('[data-testid="center-item"][data-read="false"]');
      await expect(unread).toHaveCount(before);
      const wangIds = await page.locator('[data-testid="center-item"]').evaluateAll((els) => els.map((e) => e.getAttribute('data-id')!));
      const reads = await holdFirstRead(page);
      await open(unread.first());
      await expect.poll(() => reads.bodies.length).toBe(1);
      const tab2 = await secondTab(context);
      await switchViaUi(tab2, lang, /小陈/);
      // The screen re-reads for the new identity (it stays on its route): 王阿姨's private items disappear.
      const shownIds = () => page.locator('[data-testid="center-item"]').evaluateAll((els) => els.map((e) => e.getAttribute('data-id')!));
      await expect.poll(async () => (await shownIds()).filter((id) => wangIds.includes(id)), { timeout: 10_000 }).toEqual([]);
      reads.release();
      await page.waitForTimeout(800);
      await tab2.close();
      // The stale completion changes nothing: no 王阿姨 item reappears, no notice, and the read is not applied.
      expect((await shownIds()).filter((id) => wangIds.includes(id))).toEqual([]);
      await expect(page.locator('.notice[role="status"]')).toHaveCount(0);
      expect(await socialUnread(baseURL!, 'p-wang'), 'the stale read is not applied for 王阿姨').toBe(before);
      expect(reads.bodies).toHaveLength(1);
    });
  });
}
