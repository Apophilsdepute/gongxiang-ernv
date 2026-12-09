// VI-2B (AUTH-VI-2B-FIX-1): keyboard focus in the horizontally scrolling category chips. A chip that receives
// keyboard focus is brought fully inside its row with its focus ring, without scrolling the page, without
// selecting it, and instantly under reduced motion; touch scrolling and tap selection are unchanged.
// Additive; no accepted test is changed.
import type { Page } from '@playwright/test';
import { expect, LANGS, test, url } from './fixtures.ts';
import { actAs, expectNoOverflow } from './m07-support.ts';

const ROW = '[data-testid="category-chips"]';
const VALUES = ['', 'chat', 'mahjong', 'park_walk', 'smartphone', 'reading', 'errand'];

/** Geometry of the focused element against its row: the chip and its focus ring inside the row's visible box. */
function focusGeometry(page: Page) {
  return page.evaluate(() => {
    const e = document.activeElement as HTMLElement;
    const row = e.parentElement!;
    const a = e.getBoundingClientRect();
    const q = row.getBoundingClientRect();
    const cs = getComputedStyle(e);
    const ring = parseFloat(cs.outlineOffset) + parseFloat(cs.outlineWidth);
    return {
      value: e.getAttribute('data-value'),
      inRow: row.getAttribute('data-testid'),
      chipInside: a.left >= q.left - 0.5 && a.right <= q.right + 0.5,
      ringInside: a.left - ring >= q.left - 0.5 && a.right + ring <= q.right + 0.5 && a.top - ring >= q.top - 0.5 && a.bottom + ring <= q.bottom + 0.5,
      ringShown: cs.outlineStyle === 'solid' && parseFloat(cs.outlineWidth) >= 2,
      pressed: e.getAttribute('aria-pressed'),
      scrollX: window.scrollX,
      scrollY: window.scrollY,
    };
  });
}

async function openDiscover(page: Page, baseURL: string, lang: (typeof LANGS)[number]) {
  // D-VI-4R-1 (bounded adaptation): from 1024 px every chip fits in its row (AUTH-VI-4R; checked in
  // vi4r-responsive.spec.ts), so the scrolling-row behaviour is exercised at a phone width in both projects.
  if (page.viewportSize()!.width >= 1024) await page.setViewportSize({ width: 375, height: 812 });
  await actAs(page, baseURL, 'p-chen');
  await page.goto(url(lang, 'discover'));
  await expect(page.getByTestId('listing-list')).toHaveAttribute('data-total', '5');
  const requests: string[] = [];
  page.on('request', (r) => {
    if (r.method() === 'GET' && new URL(r.url()).pathname === '/api/discover/orders') requests.push(r.url());
  });
  return requests;
}

for (const lang of LANGS) {
  test.describe(`VI-2B chip keyboard focus [${lang}]`, () => {
    test('Tab and Shift+Tab bring each focused chip fully into the row with its ring; focus alone selects nothing; Enter selects', async ({ page, baseURL }) => {
      const requests = await openDiscover(page, baseURL!, lang);
      const row = page.locator(ROW);
      expect(await row.evaluate((r) => r.scrollWidth > r.clientWidth), 'the row scrolls horizontally (continuation cue)').toBe(true);
      await row.locator('.filter-chip').first().focus();
      const y0 = await page.evaluate(() => window.scrollY);
      const step = async (expected: string) => {
        await expect.poll(async () => (await focusGeometry(page)).value).toBe(expected);
        await expect.poll(async () => { const g = await focusGeometry(page); return g.chipInside && g.ringInside; }, { message: `chip ${expected || 'all'} fully visible with its ring` }).toBe(true);
        const g = await focusGeometry(page);
        expect(g.inRow).toBe('category-chips');
        expect(g.ringShown, 'focus ring drawn').toBe(true);
        expect(g.pressed, 'focus does not select').toBe(expected === '' ? 'true' : 'false');
        expect(g.scrollX).toBe(0);
        expect(g.scrollY, 'no vertical page movement').toBe(y0);
      };
      for (let i = 1; i < VALUES.length; i++) {
        await page.keyboard.press('Tab');
        await step(VALUES[i]!);
      }
      for (let i = VALUES.length - 2; i >= 0; i--) {
        await page.keyboard.press('Shift+Tab');
        await step(VALUES[i]!);
      }
      expect(requests, 'focus alone sends no discovery request').toEqual([]);
      await expectNoOverflow(page);
      // Back to the last chip and activate it.
      for (let i = 1; i < VALUES.length; i++) await page.keyboard.press('Tab');
      await step('errand');
      await page.keyboard.press('Enter');
      await expect(row.locator('[data-value="errand"]')).toHaveAttribute('aria-pressed', 'true');
      await expect(row.locator('[data-value=""]')).toHaveAttribute('aria-pressed', 'false');
      await expect.poll(() => requests.some((u) => new URL(u).searchParams.get('category') === 'errand')).toBe(true);
      await expectNoOverflow(page);
    });

    test('under reduced motion the focused chip is fully visible at once (no animated scroll)', async ({ page, baseURL }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await openDiscover(page, baseURL!, lang);
      await page.locator(`${ROW} .filter-chip`).first().focus();
      for (let i = 1; i < VALUES.length; i++) {
        await page.keyboard.press('Tab');
        const g = await focusGeometry(page);
        expect(g.value).toBe(VALUES[i]);
        expect(g.chipInside && g.ringInside, `chip ${VALUES[i]} visible immediately`).toBe(true);
        expect(g.scrollX).toBe(0);
      }
      await expectNoOverflow(page);
    });

  });

  test.describe(`VI-2B chip touch [${lang}]`, () => {
    test.use({ hasTouch: true });
    test('touch: the row still scrolls with a swipe and a tap selects without moving the page', async ({ page, baseURL }) => {
      const requests = await openDiscover(page, baseURL!, lang);
      const row = page.locator(ROW);
      const box = (await row.boundingBox())!;
      const cdp = await page.context().newCDPSession(page);
      // Real touch swipes (touch events, not a programmatic scroll), until the row is at its end.
      const x = Math.round(box.x + box.width * 0.8);
      const y = Math.round(box.y + box.height / 2);
      const swipe = async () => {
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
        for (let i = 1; i <= 10; i++) {
          await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x - i * 25, y }] });
          await page.waitForTimeout(16);
        }
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
        await page.waitForTimeout(300);
      };
      for (let i = 0; i < 6 && (await row.evaluate((r) => r.scrollLeft + r.clientWidth < r.scrollWidth - 1)); i++) await swipe();
      await expect.poll(() => row.evaluate((r) => r.scrollLeft)).toBeGreaterThan(0);
      expect(await page.evaluate(() => window.scrollX)).toBe(0);
      const last = row.locator('[data-value="errand"]');
      await expect.poll(async () => { const b = (await last.boundingBox())!; return b.x + 20 <= box.x + box.width; }, { message: 'the swipe brought the last chip into view' }).toBe(true);
      const y0 = await page.evaluate(() => window.scrollY);
      const lb = (await last.boundingBox())!;
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: lb.x + 10, y: lb.y + lb.height / 2 }] });
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await expect(last).toHaveAttribute('aria-pressed', 'true');
      await expect.poll(() => requests.some((u) => new URL(u).searchParams.get('category') === 'errand')).toBe(true);
      expect(await page.evaluate(() => [window.scrollX, window.scrollY])).toEqual([0, y0]);
      await expectNoOverflow(page);
    });
  });
}
