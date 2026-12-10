// VI-4 (owner decisions: unified public identity; photography integration). Additive browser checks: one public
// name per persona with a portrait where a suitable one exists; catalogue photographs through the authorized media
// route at their natural aspect ratio, labelled AI-generated; activity photographs as category illustrations.
import type { Page } from '@playwright/test';
import { expect, LANGS, T, test, url } from './fixtures.ts';
import { actAs } from './m07-support.ts';
import { noOverflow } from './m08-support.ts';
import { imageLoaded, openCommunity, P, postCard } from './m09-support.ts';

const CHEN_PROFILE = 'cp-7e2b9c4f1a08d653';

const hasPortrait = (page: Page, selector: string) =>
  page.locator(selector).first().evaluate((e) => e.classList.contains('has-portrait') && getComputedStyle(e).backgroundImage.startsWith('url('));

for (const lang of LANGS) {
  test.describe(`[${lang}] VI-4 photography and identity`, () => {
    test('community: catalogue photograph served as WebP, natural ratio, AI label; portraits only where one exists', async ({ page }) => {
      const types: string[] = [];
      page.on('response', (r) => {
        if (new URL(r.url()).pathname.startsWith('/api/media/')) types.push(r.headers()['content-type'] ?? '');
      });
      await openCommunity(page, lang);
      const card = postCard(page, P.chenPark);
      await expect(card.locator('img')).toHaveCount(1);
      await expect.poll(() => imageLoaded(page, `[data-testid="post-card"][data-post="${P.chenPark}"] img`)).toBe(true);
      expect(types).toContain('image/webp');
      const ratio = await card.locator('img').evaluate((img) => {
        const i = img as HTMLImageElement;
        return { w: i.naturalWidth, natural: i.naturalWidth / i.naturalHeight, shown: i.clientWidth / i.clientHeight };
      });
      expect(ratio.w).toBe(641);
      expect(Math.abs(ratio.natural - ratio.shown)).toBeLessThan(0.02);
      await expect(card.locator('figcaption')).toContainText(T(lang, 'vi4.photo.ai'));
      // 小陈 authored this post: portrait. AUTH-DEMO-FINAL-POLISH: 王阿姨 now has her owner-approved AI portrait (a face
      // distinct from every other character); the initial stays in the DOM for assistive and fallback use.
      expect(await hasPortrait(page, `[data-testid="post-card"][data-post="${P.chenPark}"] .m9-avatar`)).toBe(true);
      expect(await hasPortrait(page, `[data-testid="post-card"][data-post="${P.wangMahjong}"] .m9-avatar`)).toBe(true);
      await expect(postCard(page, P.wangMahjong).locator('.m9-avatar')).toHaveText('王');
      await noOverflow(page);
    });

    test('discovery: the selected category shows its activity photograph with the AI label; 全部 shows none', async ({ page, baseURL }) => {
      await actAs(page, baseURL!, 'p-chen');
      await page.goto(url(lang, 'discover'));
      await expect(page.getByTestId('listing-list')).toHaveAttribute('data-total', '5');
      await expect(page.getByTestId('activity-photo')).toHaveCount(0);
      for (const v of ['chat', 'errand']) {
        await page.locator(`[data-testid="category-chips"] [data-value="${v}"]`).click();
        const photo = page.getByTestId('activity-photo');
        await expect(photo).toHaveAttribute('data-category', v);
        await expect.poll(() => imageLoaded(page, '[data-testid="activity-photo"] img')).toBe(true);
        await expect(photo.locator('figcaption')).toHaveText(T(lang, 'vi4.photo.label'));
      }
      await noOverflow(page);
    });

    test('companion profile: one public name (小陈) with its portrait and an activity photograph', async ({ page, baseURL }) => {
      await actAs(page, baseURL!, 'p-wang');
      await page.goto(url(lang, `companion/${CHEN_PROFILE}`));
      const detail = page.getByTestId('profile-detail');
      await expect(detail.getByTestId('profile-alias')).toHaveText('小陈');
      expect(await hasPortrait(page, '[data-testid="profile-detail"] .m9-avatar')).toBe(true);
      await expect(detail.getByTestId('activity-photo')).toHaveAttribute('data-category', 'smartphone');
      await expect(detail).not.toContainText('晨光同学');
      await noOverflow(page);
    });
  });
}
