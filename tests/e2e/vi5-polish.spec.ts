// VI-5 (AUTH-VI-5): final polish checks. The approved app icon in the desktop sidebar only; the 我的 verification
// card across the desktop width with its rows in two columns; no horizontal overflow. Runs once, in both languages.
import { expect, LANGS, T, test, url } from './fixtures.ts';
import { actAs } from './m07-support.ts';
import { noOverflow } from './m08-support.ts';

test.beforeEach(({}, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop', 'sets its own viewport sizes; runs once');
});

for (const lang of LANGS) {
  test.describe(`[${lang}] VI-5 polish`, () => {
    test('the approved icon appears in the desktop sidebar beside the name, and not in the mobile tab bar', async ({ page, baseURL }) => {
      await actAs(page, baseURL!, 'p-chen');
      await page.setViewportSize({ width: 1280, height: 900 });
      await page.goto(url(lang, 'community'));
      const logo = page.locator('.side-brand-logo');
      await expect(logo).toBeVisible();
      const bg = await logo.evaluate((el) => getComputedStyle(el).backgroundImage);
      const src = /url\("?([^")]+)"?\)/.exec(bg)?.[1] ?? '';
      expect(src).toMatch(/icon-192/);
      const res = await page.request.get(src);
      expect(res.status()).toBe(200);
      expect(res.headers()['content-type']).toMatch(/image\/png/);
      await expect(page.locator('.side-brand img')).toHaveCount(0); // decorative, not an image element
      await expect(page.locator('.side-brand-name')).toHaveText(T(lang, 'vi2a.brand'));
      const l = (await logo.boundingBox())!;
      const n = (await page.locator('.side-brand-name').boundingBox())!;
      expect(n.x).toBeGreaterThanOrEqual(l.x + l.width - 1);
      await noOverflow(page);
      await page.setViewportSize({ width: 375, height: 800 });
      await expect(logo).toBeHidden();
      await noOverflow(page);
    });

    test('publishing: Escape closes the dialog even when focus is not inside it, and focus returns to 发布', async ({ page, baseURL }) => {
      await actAs(page, baseURL!, 'p-chen');
      for (const w of [375, 1280]) {
        await page.setViewportSize({ width: w, height: w < 768 ? 800 : 900 });
        await page.goto(url(lang, 'community'));
        await page.getByTestId('publish-open').click();
        const sheet = page.locator('.publish-sheet');
        await expect(sheet).toBeVisible();
        await expect(page.getByTestId('publish-close')).toBeFocused(); // focus moved in on opening
        await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur()); // focus leaves the dialog
        await page.keyboard.press('Escape');
        await expect(sheet).toHaveCount(0);
        await expect(page.getByTestId('publish-open')).toBeFocused();
      }
    });

    test('我的: the verification card spans the desktop width with its rows in two columns; one column on mobile', async ({ page, baseURL }) => {
      await actAs(page, baseURL!, 'p-chen');
      await page.setViewportSize({ width: 1280, height: 900 });
      await page.goto(url(lang, 'me'));
      const card = page.getByTestId('verification');
      await expect(card).toBeVisible();
      const c = (await card.boundingBox())!;
      const main = (await page.locator('main.content').boundingBox())!;
      expect(c.width).toBeGreaterThan(main.width * 0.85);
      const first = (await card.locator('.row').first().boundingBox())!;
      const cap = (await card.locator('.sub-title').boundingBox())!;
      expect(cap.x).toBeGreaterThan(first.x + first.width * 0.5); // the capabilities start the second column
      await noOverflow(page);
      await page.setViewportSize({ width: 375, height: 800 });
      const capM = (await card.locator('.sub-title').boundingBox())!;
      const firstM = (await card.locator('.row').first().boundingBox())!;
      expect(capM.y).toBeGreaterThan(firstM.y);
      expect(Math.abs(capM.x - firstM.x)).toBeLessThan(2);
      await noOverflow(page);
    });
  });
}
