// AUTH-DEMO-POLISH: browser checks for the bounded visual corrections (the fixture database; the enrichment layer
// itself is covered by tests/integration/demo-enrichment.test.ts):
//  - the desktop messaging list column has no horizontal overflow (no stray scrollbar);
//  - the district schematic draws five outlines whose counts add up to the list, with the schematic label;
//  - the wardrobe slots carry slot symbols and no obsolete "visual integration later" copy;
//  - initial avatars (no portrait) carry a stable tint; portraits are unchanged.
import { expect, LANGS, T, test, url } from './fixtures.ts';
import { actAs } from './m07-support.ts';
import { earn } from './rw-support.ts';

for (const lang of LANGS) {
  test.describe(`[${lang}] demo polish`, () => {
    test('messaging: the desktop list column never scrolls sideways', async ({ page, baseURL }, testInfo) => {
      test.skip(testInfo.project.name !== 'desktop', 'the split pane exists from 1024 px');
      await actAs(page, baseURL!, 'p-wang');
      await page.goto(url(lang, 'messages'));
      await page.getByTestId('chat-item').first().click();
      await expect(page.locator('.split-list')).toBeVisible();
      const [sw, cw] = await page.locator('.split-list').evaluate((e) => [e.scrollWidth, e.clientWidth]);
      expect(sw).toBeLessThanOrEqual(cw);
    });

    test('discovery map: five district outlines, counts equal the list, labelled as a schematic', async ({ page, baseURL }) => {
      await actAs(page, baseURL!, 'p-chen');
      await page.goto(url(lang, 'discover'));
      await expect(page.getByTestId('listing-card').first()).toBeVisible();
      const cards = await page.getByTestId('listing-card').count();
      await page.getByTestId('view-toggle').locator('[data-view="map"]').click();
      const map = page.getByTestId('district-map');
      await expect(map).toBeVisible();
      await expect(map.locator('[data-area] path')).toHaveCount(5);
      await expect(map.locator('figcaption')).toHaveText(T(lang, 'map.title'));
      const sum = await map.locator('[data-area]').evaluateAll((e) => e.reduce((n, x) => n + Number(x.getAttribute('data-count') ?? 0), 0));
      expect(sum).toBe(cards);
    });

    test('wardrobe: empty-slot symbols, item artwork and no obsolete copy', async ({ page, baseURL }) => {
      await earn(baseURL!, 'p-zhou', 9);
      await actAs(page, baseURL!, 'p-zhou');
      await page.goto(url(lang, 'rewards'));
      await page.getByTestId('rw-sec-wardrobe').click();
      const slots = page.getByTestId('rw-slot');
      await expect(slots).toHaveCount(4);
      await expect(page.locator('.rw-slot-icon')).toHaveCount(4);
      await expect(page.getByTestId('rw-slots')).toContainText(T(lang, 'rw.wear.placeholderNote'));
      await expect(page.locator('body')).not.toContainText(lang === 'en' ? 'arrives with visual integration' : '视觉整合阶段');
      await expect(page.getByTestId('rw-stage').getByTestId('mascot')).toHaveCount(1); // AUTH-DEMO-FINAL-POLISH
      await expect(page.locator('[data-testid="rw-exclusive"] [data-testid="rw-art"]')).toHaveCount(2);
    });

    test('avatars: an initial avatar is tinted, a portrait keeps its photograph', async ({ page, baseURL }) => {
      await actAs(page, baseURL!, 'p-wang');
      // AUTH-DEMO-FINAL-POLISH: every fixture community author now has a portrait; the moderator account has none.
      await page.goto(url(lang, 'member/mb-0f8c5e1b9a3d6742'));
      const initial = page.locator('.m9-avatar:not(.has-portrait)').first();
      await expect(initial).toBeVisible();
      expect(await initial.evaluate((e) => (e as HTMLElement).style.backgroundColor)).toMatch(/^rgb/);
      await page.goto(url(lang, ''));
      const portrait = page.locator('.m9-avatar.has-portrait').first();
      await expect(portrait).toBeVisible();
      expect(await portrait.evaluate((e) => getComputedStyle(e).backgroundImage)).toMatch(/^url\(/);
    });
  });
}
