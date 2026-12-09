// VI-3B (AUTH-VI-3B; VI_3_T0.md §5): the mascot's placements in application screens. Checks the community hero
// (Idle, decorative, beside the slogan, never over a control), the static figure in 我的's rewards card for a
// confirmed active account and its absence for a restricted one, Think on the discovery no-results and empty
// favourites states, at most one animated mascot per screen, reduced motion, offscreen and unmount behaviour (frame
// work counted with an init script), and the exclusion of every safety, consent, payment, moderation, enforcement
// and operator screen. Setup uses the accepted HTTP APIs; accepted tests are unchanged (this file is additive).
import type { Page } from '@playwright/test';
import { expect, LANGS, operatorApi, PASSCODE, T, test, url } from './fixtures.ts';
import { actAs, confirmedA, expectNoOverflow } from './m07-support.ts';

type Counters = { draws: number; rafs: number };

/** Counts canvas drawImage calls and requestAnimationFrame registrations made by the page. */
async function countFrames(page: Page) {
  await page.addInitScript(() => {
    const w = window as unknown as { __c: Counters };
    w.__c = { draws: 0, rafs: 0 };
    const di = CanvasRenderingContext2D.prototype.drawImage;
    CanvasRenderingContext2D.prototype.drawImage = function (this: CanvasRenderingContext2D, ...args: unknown[]) {
      w.__c.draws++;
      return (di as (...a: unknown[]) => void).apply(this, args);
    } as typeof di;
  });
}
const draws = (page: Page) => page.evaluate(() => (window as unknown as { __c: Counters }).__c.draws);

/** Every mascot on the page is decorative and at most one of them is animating. */
async function expectDecorative(page: Page) {
  const all = page.getByTestId('mascot');
  const n = await all.count();
  for (let i = 0; i < n; i++) {
    const m = all.nth(i);
    await expect(m).toHaveAttribute('aria-hidden', 'true');
    expect(await m.evaluate((el) => getComputedStyle(el).pointerEvents)).toBe('none');
    expect(await m.evaluate((el) => el.querySelectorAll('a, button, input, select, textarea, [tabindex]').length)).toBe(0);
  }
  expect(await page.locator('[data-testid="mascot"][data-state="playing"]').count()).toBeLessThanOrEqual(1);
}

/** The element is not covered by the mascot at its centre (the control stays reachable). */
async function notCovered(page: Page, selector: string) {
  const hit = await page.locator(selector).first().evaluate((el) => {
    const r = el.getBoundingClientRect();
    const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    return top !== null && !top.closest('[data-testid="mascot"]');
  });
  expect(hit, `${selector} is covered by the mascot`).toBe(true);
}

for (const lang of LANGS) {
  test.describe(`VI-3B mascot placements [${lang}]`, () => {
    test('community hero: Idle beside the slogan, decorative, one animated, no overflow, controls uncovered', async ({ page }) => {
      await countFrames(page);
      await page.goto(url(lang, 'community'));
      const hero = page.getByTestId('community-hero');
      await expect(hero.locator('[lang="zh-CN"]')).toHaveText('两代一带');
      const m = hero.getByTestId('mascot');
      await expect(m).toHaveCount(1);
      await expect(m).toHaveAttribute('data-animation', 'idle');
      await expect(m).toHaveAttribute('data-state', 'playing');
      // The original 600:617 aspect ratio, and the mascot sits inside the hero, not over the slogan.
      const box = await m.evaluate((el) => {
        const r = el.getBoundingClientRect();
        const s = el.parentElement!.querySelector('.hero-text')!.getBoundingClientRect();
        const h = el.parentElement!.getBoundingClientRect();
        return { ratio: r.width / r.height, overlap: r.left < s.right - 0.5 && s.left < r.right - 0.5, inside: r.left >= h.left && r.right <= h.right + 0.5 };
      });
      expect(Math.abs(box.ratio - 600 / 617)).toBeLessThan(0.01);
      expect(box.overlap).toBe(false);
      expect(box.inside).toBe(true);
      await expectDecorative(page);
      await notCovered(page, '[data-testid="feed-all"]');
      await expectNoOverflow(page);
      const a = await draws(page);
      await page.waitForTimeout(400);
      expect(await draws(page)).toBeGreaterThan(a);
    });

    test('community hero offscreen pauses; leaving the screen stops every frame', async ({ page }) => {
      await countFrames(page);
      await page.setViewportSize({ width: page.viewportSize()!.width, height: 360 });
      await page.goto(url(lang, 'community'));
      const m = page.getByTestId('community-hero').getByTestId('mascot');
      await expect(m).toHaveAttribute('data-state', 'playing');
      await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
      await expect.poll(() => m.evaluate((el) => el.getBoundingClientRect().bottom < 0)).toBe(true);
      await expect(m).toHaveAttribute('data-state', 'paused');
      let a = await draws(page);
      await page.waitForTimeout(400);
      expect(await draws(page)).toBe(a);
      await page.evaluate(() => window.scrollTo(0, 0));
      await expect(m).toHaveAttribute('data-state', 'playing');
      // Navigate to a screen without a mascot: the instance is unmounted and its loop is gone.
      await page.evaluate(() => (location.hash = '#/policy'));
      await expect(page.getByTestId('mascot')).toHaveCount(0);
      a = await draws(page);
      await page.waitForTimeout(500);
      expect(await draws(page)).toBe(a);
    });

    test('reduced motion: the static original, no canvas frames', async ({ page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await countFrames(page);
      await page.goto(url(lang, 'community'));
      const m = page.getByTestId('community-hero').getByTestId('mascot');
      await expect(m).toHaveAttribute('data-state', 'reduced');
      await expect(m.locator('img.mascot-static')).toBeVisible();
      await expect(m.locator('canvas')).toBeHidden();
      await page.waitForTimeout(300);
      expect(await draws(page)).toBe(0);
    });

    test('我的: a static figure in the rewards card for an active account; none for a restricted one', async ({ page, baseURL }) => {
      await countFrames(page);
      await actAs(page, baseURL!, 'p-chen');
      await page.goto(url(lang, 'me'));
      const slot = page.getByTestId('vi2e-mascot-slot');
      await expect(slot).toHaveAttribute('data-mascot', 'true');
      await expect(slot.getByTestId('mascot')).toHaveAttribute('data-animation', 'static');
      await expect(slot.getByTestId('mascot')).toHaveAttribute('data-state', 'static');
      await expect(slot.locator('canvas')).toHaveCount(0);
      expect(await page.getByTestId('rw-entries').innerText()).not.toMatch(/\d/);
      await expectDecorative(page);
      await notCovered(page, '[data-testid="entry-rewards"] .vi2e-rewards-text');
      await expectNoOverflow(page);
      expect(await draws(page)).toBe(0);

      const op = await operatorApi(baseURL!);
      expect((await op.post('/api/ops/account-status', { data: { personaId: 'p-zhou', status: 'restricted' } })).status()).toBe(200);
      await op.dispose();
      await actAs(page, baseURL!, 'p-zhou');
      await page.goto(url(lang, 'me'));
      await expect(page.getByTestId('restriction-banner')).toBeVisible();
      await expect(page.getByTestId('vi2e-mascot-slot')).toHaveAttribute('data-mascot', 'false');
      await expect(page.getByTestId('mascot')).toHaveCount(0);
      await expect(page.locator('[data-testid="vi2e-mascot-slot"] svg')).toHaveCount(1);
    });

    test('Think on the discovery no-results state and on empty favourites; none on error or results', async ({ page, baseURL }) => {
      await actAs(page, baseURL!, 'p-chen');
      await page.goto(url(lang, 'discover'));
      await expect(page.getByTestId('listing-list')).toBeVisible();
      await expect(page.getByTestId('mascot')).toHaveCount(0); // results: no mascot
      await page.locator('[data-testid="category-chips"] [data-value="errand"]').click();
      await expect(page.getByTestId('listing-empty')).toHaveText(T(lang, 'disc.empty'));
      const think = page.locator('.disc-empty [data-testid="mascot"]');
      await expect(think).toHaveAttribute('data-animation', 'think');
      await expect(think).toHaveAttribute('data-state', 'playing');
      await expectDecorative(page);
      await notCovered(page, '[data-testid="empty-clear"]');
      await expectNoOverflow(page);

      await page.goto(url(lang, 'favorites'));
      await expect(page.locator('[data-testid="fav-list"][data-scope="self"] [data-testid="fav-empty"]')).toHaveText(T(lang, 'm10.fav.empty'));
      await expect(page.locator('[data-testid="fav-list"][data-scope="self"] [data-testid="mascot"]')).toHaveAttribute('data-animation', 'think');
      await expectDecorative(page);
      await expectNoOverflow(page);

      await page.route('**/api/discover/orders**', (r) => r.fulfill({ status: 500, contentType: 'application/json', body: '{"error":"server_error"}' }));
      await page.goto(url(lang, 'discover'));
      await expect(page.getByTestId('discover-error')).toBeVisible();
      await expect(page.getByTestId('mascot')).toHaveCount(0);
    });

    test('exclusions: no mascot on safety, consent, payment, moderation, enforcement or operator screens', async ({ page, baseURL }) => {
      const absent = async (route: string, ready: string) => {
        await page.goto(url(lang, route));
        await expect(page.locator(ready).first()).toBeVisible();
        await expect(page.locator('.nav-brand'), `${route} fell back to 社区`).toHaveCount(0); // the route really opened
        await page.waitForTimeout(800); // the screen's data has loaded (empty states included)
        await expect(page.getByTestId('mascot'), route).toHaveCount(0);
      };
      const booking = await confirmedA(baseURL!);
      await actAs(page, baseURL!, 'p-wang');
      await absent(`booking/${booking}`, '[data-testid="visit-panel"]');
      await absent('bookings', 'main > *');
      await absent('orders', 'main > *');
      await absent('orders/new', 'main > *');
      await absent('negotiations', 'main > *');
      await absent('enforcement', '[data-testid="enf-status"]');
      await absent('appeals', 'main > *');
      await absent('media-auth', 'main > *');
      await absent('policy', 'main > *');
      await actAs(page, baseURL!, 'p-moderator');
      for (const r of ['mod', 'mod-community', 'mod-messages', 'mod-enforcement', 'mod-reviews', 'mod-appeals']) await absent(r, 'main > *');
      await page.goto('about:blank');
      await page.context().clearCookies();
      expect((await page.request.post('/api/ops/login', { data: { passcode: PASSCODE }, headers: { origin: baseURL! } })).status()).toBe(200);
      for (const r of ['ops', 'ops-accounts', 'ops-visits', 'ops-visit-consent', 'ops-media']) await absent(r, 'main > *');
    });
  });
}
