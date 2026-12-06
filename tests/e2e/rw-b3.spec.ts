// RW-B3 (AUTH-RW-B3; RW_B3_T0.md §5): the presentation-dataset labels in both languages at 375 px (mobile project)
// and 1280 px (desktop project). The browser-test server is the ORDINARY server, so it must show no label. The
// presentation flag itself is tested on the server side (tests/integration/rw-b3-presentation.test.ts); here a
// test-side route answer for /api/demo-info checks only how the client renders the labels (precedent: B3-D3).
import type { Page } from '@playwright/test';
import { expect, LANGS, T, test, url } from './fixtures.ts';
import { actAs, expectNoOverflow } from './m07-support.ts';

const presentationOn = (page: Page) =>
  page.route('**/api/demo-info', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ presentation_dataset: true }) }));

const openRewards = async (page: Page, lang: (typeof LANGS)[number]) => {
  await page.goto(url(lang, 'rewards'));
  await expect(page.getByTestId('rw-section-overview')).toBeVisible();
  await expect(page.getByTestId('rw-sync')).toHaveAttribute('data-synced', 'true');
};

for (const lang of LANGS) {
  test.describe(`[${lang}] RW-B3 presentation labels`, () => {
    test('the ordinary server shows no presentation label anywhere', async ({ page, baseURL }) => {
      expect(await (await page.request.get('/api/demo-info')).json()).toEqual({ presentation_dataset: false });
      await page.goto(url(lang, 'demo'));
      await expect(page.getByRole('heading', { level: 2, name: T(lang, 'd00.heading') })).toBeVisible();
      await actAs(page, baseURL!, 'p-chen');
      await openRewards(page, lang);
      await expect(page.getByTestId('rw-referral')).toBeVisible();
      await expect(page.getByTestId('rw-referral-journey')).toHaveCount(0);
      await page.goto(url(lang, 'ops'));
      await expect(page.getByRole('heading', { level: 2, name: T(lang, 'ops.heading') })).toBeVisible();
      await expect(page.getByTestId('presentation-banner')).toHaveCount(0);
      await page.goto(url(lang, 'demo'));
      await expect(page.getByRole('heading', { level: 2, name: T(lang, 'd00.heading') })).toBeVisible();
      await expect(page.getByTestId('presentation-banner')).toHaveCount(0);
    });

    test('presentation mode: the banner on D00 and OPS, and the S1-b journey labelled as a demonstration', async ({ page, baseURL }) => {
      await presentationOn(page);
      await actAs(page, baseURL!, 'p-chen');
      await page.goto(url(lang, 'demo'));
      const banner = page.getByTestId('presentation-banner');
      await expect(banner).toContainText(T(lang, 'rwb3.banner.title'));
      await expect(banner).toContainText(T(lang, 'rwb3.banner.body'));
      await expectNoOverflow(page);

      await page.goto(url(lang, 'ops'));
      await expect(page.getByRole('heading', { level: 2, name: T(lang, 'ops.heading') })).toBeVisible();
      await expect(page.getByTestId('presentation-banner')).toContainText(T(lang, 'rwb3.banner.title'));
      await expectNoOverflow(page);

      await page.goto(url(lang, 'demo'));
      await actAs(page, baseURL!, 'p-chen');
      await openRewards(page, lang);
      const journey = page.getByTestId('rw-referral-journey');
      await expect(journey).toContainText(T(lang, 'rwb3.journey.title'));
      await expect(journey.locator('li')).toHaveText([T(lang, 'rwb3.journey.s1'), T(lang, 'rwb3.journey.s2'), T(lang, 'rwb3.journey.s3')]);
      await expect(journey).toContainText(T(lang, 'rwb3.journey.note'));
      // The functional code is still the ordinary one; the journey adds no control of any kind.
      await expect(page.getByTestId('rw-code')).toBeVisible();
      await expect(journey.locator('button, a, input, select')).toHaveCount(0);
      await expectNoOverflow(page);
    });
  });
}
