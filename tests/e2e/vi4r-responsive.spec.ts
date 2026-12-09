// VI-4R (AUTH-VI-4R): responsive integration. The same app and the same business logic at every width:
// mobile (< 768 px) keeps the accepted bottom tab bar; tablet (768–1023 px) drops the phone frame and keeps the
// bottom bar; desktop (>= 1024 px) places the same navigation in a sidebar and adapts the screens.
// These checks set their own viewport sizes, so they run once (in the desktop project), in both languages.
import type { Page } from '@playwright/test';
import { expect, LANGS, T, test, url } from './fixtures.ts';
import { actAs } from './m07-support.ts';
import { noOverflow, SEED } from './m08-support.ts';

const WIDTHS = [320, 375, 768, 1024, 1280, 1440, 1920] as const;
const heightOf = (w: number) => (w < 768 ? 800 : w < 1024 ? 1024 : 900);
const box = async (page: Page, selector: string) => (await page.locator(selector).first().boundingBox())!;

test.beforeEach(({}, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop', 'sets its own viewport sizes; runs once');
});

for (const lang of LANGS) {
  test.describe(`[${lang}] VI-4R responsive`, () => {
    test('shell at 320–1920 px: banner on top, navigation reachable, no horizontal overflow', async ({ page, baseURL }) => {
      await actAs(page, baseURL!, 'p-chen');
      for (const w of WIDTHS) {
        await page.setViewportSize({ width: w, height: heightOf(w) });
        for (const r of ['community', 'discover', 'messages', 'me', 'rewards', 'compose']) {
          await page.goto(url(lang, r));
          await expect(page.locator('main.content > *').first()).toBeVisible();
          await noOverflow(page);
        }
        await page.goto(url(lang, 'community'));
        await expect(page.getByTestId('feed-list')).toBeVisible();
        const banner = await box(page, '.demo-banner');
        expect(banner.y, `${w}: banner on top`).toBeLessThanOrEqual(0.5);
        await expect(page.locator('.demo-banner')).toHaveText(T(lang, 'banner.text'));
        const tabs = page.locator('.tab-bar a.tab');
        await expect(tabs).toHaveCount(4);
        const first = (await tabs.nth(0).boundingBox())!;
        const second = (await tabs.nth(1).boundingBox())!;
        const main = await box(page, 'main.content');
        if (w >= 1024) {
          // Sidebar: the same navigation element at the left, tabs stacked, content beside it.
          const dock = await box(page, '.bottom-dock');
          expect(dock.x, `${w}: sidebar at the left`).toBeLessThanOrEqual(0.5);
          expect(dock.height, `${w}: sidebar full height`).toBeGreaterThan(heightOf(w) * 0.8);
          expect(second.y, `${w}: tabs stacked`).toBeGreaterThan(first.y + first.height - 1);
          expect(main.x, `${w}: content beside the sidebar`).toBeGreaterThanOrEqual(dock.x + dock.width - 1);
          await expect(page.locator('.side-brand')).toBeVisible();
        } else {
          // Bottom tab bar, as accepted; no phone frame from 768 px.
          expect(Math.abs(second.y - first.y), `${w}: tabs in a row`).toBeLessThan(2);
          expect(first.y + first.height, `${w}: bar at the bottom`).toBeGreaterThan(heightOf(w) - 80);
          await expect(page.locator('.side-brand')).toBeHidden();
          if (w >= 768) expect((await box(page, '.app')).width, `${w}: no phone frame`).toBeGreaterThan(430);
        }
        expect(first.height, `${w}: 48 px targets`).toBeGreaterThanOrEqual(47.5);
      }
    });

    test('desktop sidebar: keyboard reaches every tab with a visible focus ring; Enter navigates; the active tab is marked', async ({ page, baseURL }) => {
      await actAs(page, baseURL!, 'p-chen');
      await page.setViewportSize({ width: 1280, height: 900 });
      await page.goto(url(lang, 'community'));
      await expect(page.getByTestId('feed-list')).toBeVisible();
      await expect(page.locator('.tab-bar a.tab[aria-current="page"]')).toHaveAttribute('href', '#/community');
      const discover = page.locator('.tab-bar a.tab[href="#/discover"]');
      await discover.focus();
      await page.keyboard.press('Shift+Tab');
      await page.keyboard.press('Tab');
      await expect(discover).toBeFocused();
      const ring = await discover.evaluate((e) => getComputedStyle(e).outlineStyle + ' ' + getComputedStyle(e).outlineWidth);
      expect(ring).toBe('solid 3px');
      await page.keyboard.press('Enter');
      await expect(page).toHaveURL(/#\/discover$/);
      await expect(page.locator('.tab-bar a.tab[aria-current="page"]')).toHaveAttribute('href', '#/discover');
      // Every sidebar control is reachable by Tab from the page content.
      const reached = new Set<string>();
      for (let i = 0; i < 80 && reached.size < 5; i++) {
        await page.keyboard.press('Tab');
        const id = await page.evaluate(() => {
          const a = document.activeElement as HTMLElement | null;
          if (!a?.closest('.tab-bar')) return '';
          return a.getAttribute('href') ?? a.getAttribute('data-testid') ?? '';
        });
        if (id) reached.add(id);
      }
      expect([...reached].sort()).toEqual(['#/community', '#/discover', '#/me', '#/messages', 'publish-open'].sort());
    });

    test('publishing: a centred dialog on desktop and tablet, a bottom sheet on mobile; Escape closes and returns focus', async ({ page, baseURL }) => {
      await actAs(page, baseURL!, 'p-chen');
      for (const w of [375, 768, 1280]) {
        await page.setViewportSize({ width: w, height: heightOf(w) });
        await page.goto(url(lang, 'community'));
        await page.getByTestId('publish-open').click();
        const sheet = page.locator('.publish-sheet');
        await expect(sheet).toBeVisible();
        const b = (await sheet.boundingBox())!;
        if (w < 768) expect(b.y + b.height).toBeGreaterThan(heightOf(w) - 2);
        else {
          expect(Math.abs(b.x + b.width / 2 - w / 2)).toBeLessThan(2);
          expect(b.width).toBeLessThanOrEqual(480);
        }
        await page.keyboard.press('Escape');
        await expect(sheet).toHaveCount(0);
        await expect(page.getByTestId('publish-open')).toBeFocused();
      }
    });

    test('community feed: one column on mobile and tablet, two on desktop, three at 1440 px and wider', async ({ page, baseURL }) => {
      await actAs(page, baseURL!, 'p-chen');
      for (const [w, cols] of [[375, 1], [768, 1], [1280, 2], [1920, 3]] as const) {
        await page.setViewportSize({ width: w, height: heightOf(w) });
        await page.goto(url(lang, 'community'));
        await expect(page.getByTestId('post-card').first()).toBeVisible();
        const xs = await page.getByTestId('post-card').evaluateAll((els) => [...new Set(els.map((e) => Math.round(e.getBoundingClientRect().x)))]);
        expect(xs.length, `${w}`).toBe(cols);
        await noOverflow(page);
      }
    });

    test('discovery: cards in columns on desktop; the map beside its selection; the toggle and filters unchanged', async ({ page, baseURL }) => {
      await actAs(page, baseURL!, 'p-chen');
      await page.setViewportSize({ width: 1280, height: 900 });
      await page.goto(url(lang, 'discover'));
      const cards = page.locator('[data-testid="listing-list"] [data-testid="listing-card"]');
      await expect(cards.first()).toBeVisible();
      if ((await cards.count()) >= 2) {
        const a = (await cards.nth(0).boundingBox())!;
        const b = (await cards.nth(1).boundingBox())!;
        expect(Math.abs(a.y - b.y)).toBeLessThan(2); // side by side
      }
      // Every category chip is fully visible at desktop width (no hidden continuation).
      const chipRow = page.getByTestId('category-chips');
      expect(await chipRow.evaluate((r) => r.scrollWidth <= r.clientWidth + 1)).toBe(true);
      await page.locator('[data-testid="view-toggle"] [data-view="map"]').click();
      await expect(page.getByTestId('listing-map')).toBeVisible();
      await expect(page.getByTestId('listing-list')).toHaveCount(0);
      const map = await box(page, '[data-testid="district-map"]');
      const hint = (await page.getByTestId('listing-map').locator(':scope > p').first().boundingBox())!;
      expect(hint.x).toBeGreaterThan(map.x + map.width - 1); // beside, not below
      await noOverflow(page);
      // Mobile keeps the accepted stacked arrangement.
      await page.setViewportSize({ width: 375, height: 800 });
      const mapM = await box(page, '[data-testid="district-map"]');
      const hintM = (await page.getByTestId('listing-map').locator(':scope > p').first().boundingBox())!;
      expect(hintM.y).toBeGreaterThan(mapM.y + mapM.height - 1);
      await noOverflow(page);
    });

    test('messaging: the inbox beside the open thread on desktop; one screen at a time below 1024 px; sending is unchanged', async ({ page, baseURL }) => {
      await actAs(page, baseURL!, 'p-wang');
      await page.setViewportSize({ width: 1280, height: 900 });
      await page.goto(url(lang, 'messages'));
      await expect(page.getByTestId('split-pane')).toBeVisible();
      await expect(page.getByTestId('split-hint')).toHaveText(T(lang, 'vi4r.split.hint'));
      await expect(page.getByTestId('chat-list')).toHaveCount(1);
      await page.getByTestId('chat-list').locator(`a[href="#/conversation/${SEED.conversation}"]`).click();
      await expect(page).toHaveURL(new RegExp(`#/conversation/${SEED.conversation}$`));
      await expect(page.getByTestId('chat-list')).toBeVisible(); // the inbox stays
      await expect(page.getByTestId('msg-list')).toBeVisible();
      const list = await box(page, '.split-list');
      const detail = await box(page, '.split-detail');
      expect(detail.x).toBeGreaterThan(list.x + list.width - 1);
      // Send through the same composer: one request, the message appears once.
      let posts = 0;
      page.on('request', (r) => {
        if (r.method() === 'POST' && /\/api\/messages\/threads\/[^/]+\/messages$/.test(new URL(r.url()).pathname)) posts++;
      });
      const before = await page.getByTestId('msg').count();
      await page.getByTestId('composer-text').fill('VI-4R');
      await page.getByTestId('composer-send').click();
      await expect(page.getByTestId('msg')).toHaveCount(before + 1);
      expect(posts).toBe(1);
      await noOverflow(page);
      // Below 1024 px the thread is its own screen, as accepted.
      for (const w of [375, 768]) {
        await page.setViewportSize({ width: w, height: heightOf(w) });
        await expect(page.getByTestId('split-pane')).toHaveCount(0);
        await expect(page.getByTestId('msg-list')).toBeVisible();
        await expect(page.getByTestId('chat-list')).toHaveCount(0);
        await noOverflow(page);
      }
    });

    test('我的 dashboard in two columns on desktop with the header across; compose at a form width; state survives a resize', async ({ page, baseURL }) => {
      await actAs(page, baseURL!, 'p-chen');
      await page.setViewportSize({ width: 1280, height: 900 });
      await page.goto(url(lang, 'me'));
      await expect(page.getByTestId('m10-entries')).toBeVisible();
      const head = await box(page, '.vi2e-head');
      const main = await box(page, 'main.content');
      expect(head.width).toBeGreaterThan(main.width * 0.8);
      const xs = await page.locator('main.content > .vi2e-section').evaluateAll((els) => [...new Set(els.map((e) => Math.round(e.getBoundingClientRect().x)))]);
      expect(xs.length).toBe(2);
      await page.goto(url(lang, 'compose'));
      const field = page.locator('main.content textarea').first();
      await expect(field).toBeVisible();
      expect((await box(page, 'main.content')).width).toBeLessThanOrEqual(720);
      await field.fill('跨宽度保留的草稿');
      await page.setViewportSize({ width: 375, height: 800 });
      await expect(field).toHaveValue('跨宽度保留的草稿');
      await page.setViewportSize({ width: 1920, height: 900 });
      await expect(field).toHaveValue('跨宽度保留的草稿');
      await noOverflow(page);
    });
  });
}
