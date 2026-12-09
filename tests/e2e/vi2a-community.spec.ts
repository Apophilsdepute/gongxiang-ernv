// VI-2A (AUTH-VI-2A): navigation and community. Checks the 发布 / Post sheet (guest, requester,
// non-requester, focus, Escape, navigation, a stale capabilities answer), the like contract (one request
// while pending, a confirmed pop only, restrained unlike, failure, a stale answer, reduced motion), the
// publication feedback (published, held for review, saved, failure, one request while pending, a notice
// that is single-use and identity-bound), the community hero and brand title, uncropped authorized media,
// the docked operator strip, label sizes and targets. Accepted tests are unchanged; this file is additive.
import type { Page, Route } from '@playwright/test';
import { expect, LANGS, T, test, url } from './fixtures.ts';
import { actAs } from './m07-support.ts';
import { noOverflow, secondTab, switchViaUi } from './m08-support.ts';
import { imageLoaded, openCommunity, P, postCard } from './m09-support.ts';

/** Holds matching requests until released; counts every matching request. */
async function hold(page: Page, pattern: string, method = 'POST') {
  let release!: () => void;
  const gate = new Promise<void>((r) => (release = r));
  const state = { count: 0 };
  await page.route(pattern, async (route: Route) => {
    if (route.request().method() !== method) return route.continue();
    state.count++;
    const res = await route.fetch();
    await gate;
    await route.fulfill({ response: res });
  });
  return { state, release };
}

/** Two clicks in the same task: the second one runs before any re-render. */
const doubleClick = (page: Page, testId: string) =>
  page.getByTestId(testId).evaluate((el) => {
    (el as HTMLElement).click();
    (el as HTMLElement).click();
  });

async function atLeast48(page: Page, selector: string) {
  const box = await page.locator(selector).first().boundingBox();
  expect(box, selector).not.toBeNull();
  expect(box!.height, `${selector} height`).toBeGreaterThanOrEqual(48);
  expect(box!.width, `${selector} width`).toBeGreaterThanOrEqual(48);
}

for (const lang of LANGS) {
  test.describe(`VI-2A community [${lang}]`, () => {
    test('tab bar: four accepted tab links plus a 发布 button (not a route); label sizes; targets', async ({ page }) => {
      await openCommunity(page, lang);
      const nav = page.getByRole('navigation', { name: T(lang, 'nav.main') });
      await expect(nav.getByRole('link')).toHaveCount(4);
      for (const key of ['tab.community', 'tab.discover', 'tab.messages', 'tab.me'] as const) {
        await expect(nav.getByRole('link', { name: T(lang, key), exact: true })).toBeVisible();
      }
      const publish = nav.getByRole('button', { name: T(lang, 'vi2a.publish') });
      await expect(publish).toHaveAttribute('aria-haspopup', 'dialog');
      await expect(publish).toHaveAttribute('aria-expanded', 'false');
      expect(await publish.evaluate((el) => el.tagName)).toBe('BUTTON');
      const size = await page.locator('.tab .tab-label').first().evaluate((el) => getComputedStyle(el).fontSize);
      expect(size).toBe(lang === 'en' ? '13px' : '16px');
      await atLeast48(page, '.tab');
      await atLeast48(page, '[data-testid="publish-open"]');
      await expect(nav.locator('svg[aria-hidden="true"]')).toHaveCount(5);
      await noOverflow(page);
    });

    test('guest sheet: both options unavailable with a generic reason; Escape closes and focus returns', async ({ page }) => {
      await openCommunity(page, lang);
      await page.getByTestId('publish-open').click();
      const sheet = page.getByRole('dialog', { name: T(lang, 'vi2a.sheet.title') });
      await expect(sheet).toBeVisible();
      await expect(page.getByTestId('publish-open')).toHaveAttribute('aria-expanded', 'true');
      await expect(sheet.getByRole('link')).toHaveCount(0);
      await expect(page.getByTestId('publish-post-reason')).toHaveText(T(lang, 'vi2a.sheet.guest'));
      await expect(page.getByTestId('publish-request-reason')).toHaveText(T(lang, 'vi2a.sheet.guest'));
      await expect(page.getByTestId('publish-post-unavailable')).toHaveAttribute('aria-disabled', 'true');
      await expect(page.getByTestId('publish-close')).toBeFocused();
      await page.keyboard.press('Escape');
      await expect(sheet).toHaveCount(0);
      await expect(page.getByTestId('publish-open')).toBeFocused();
      await noOverflow(page);
    });

    test('requester sheet: both links, focus stays inside, the request link opens the unchanged order form', async ({ page, baseURL }) => {
      await actAs(page, baseURL!, 'p-wang');
      await openCommunity(page, lang);
      await page.getByTestId('publish-open').click();
      const sheet = page.getByTestId('publish-sheet');
      await expect(sheet).toHaveAttribute('data-state', 'ready');
      await expect(page.getByTestId('publish-post')).toHaveAttribute('href', '#/compose');
      await expect(page.getByTestId('publish-request')).toHaveAttribute('href', '#/orders/new');
      for (let i = 0; i < 5; i++) {
        await page.keyboard.press('Tab');
        expect(await sheet.evaluate((el) => el.contains(document.activeElement))).toBe(true);
      }
      await page.getByTestId('publish-request').click();
      await expect(page).toHaveURL(/#\/orders\/new$/);
      await expect(page.getByTestId('publish-sheet')).toHaveCount(0);
    });

    test('non-requester sheet: post link only, the request option explains generically; the post link opens compose', async ({ page, baseURL }) => {
      await actAs(page, baseURL!, 'p-community');
      await openCommunity(page, lang);
      await page.getByTestId('publish-open').click();
      await expect(page.getByTestId('publish-sheet')).toHaveAttribute('data-state', 'ready');
      await expect(page.getByTestId('publish-request')).toHaveCount(0);
      await expect(page.getByTestId('publish-request-reason')).toHaveText(T(lang, 'vi2a.sheet.noRequester'));
      await page.getByTestId('publish-post').click();
      await expect(page).toHaveURL(/#\/compose$/);
      await expect(page.getByTestId('composer')).toBeVisible();
      await expect(page.getByTestId('publish-sheet')).toHaveCount(0);
    });

    test('a capabilities answer that arrives after an identity change is never applied; the sheet closes', async ({ page, baseURL, context }) => {
      await actAs(page, baseURL!, 'p-wang');
      await openCommunity(page, lang);
      await expect(page.getByTestId('feed-list')).toBeVisible();
      const held = await hold(page, '**/api/me', 'GET');
      await page.getByTestId('publish-open').click();
      await expect.poll(() => held.state.count).toBe(1);
      const tab2 = await secondTab(context);
      await switchViaUi(tab2, lang, /小林/);
      await page.bringToFront();
      await expect(page.getByTestId('publish-sheet')).toHaveCount(0, { timeout: 10_000 });
      held.release();
      await page.waitForTimeout(500);
      await expect(page.getByTestId('publish-sheet')).toHaveCount(0);
      await page.unroute('**/api/me');
      await page.getByTestId('publish-open').click();
      await expect(page.getByTestId('publish-sheet')).toHaveAttribute('data-state', 'ready');
      await expect(page.getByTestId('publish-request-reason')).toHaveText(T(lang, 'vi2a.sheet.noRequester')); // 小林, not 王阿姨
    });

    test('like: one request while pending; the pop only after a confirmed like; a restrained unlike', async ({ page, baseURL }) => {
      await actAs(page, baseURL!, 'p-community');
      await page.goto(url(lang, `post/${P.chenPark}`));
      await expect(page.getByTestId('post-like')).toHaveAttribute('aria-pressed', 'false');
      const held = await hold(page, `**/api/community/posts/${P.chenPark}/like`);
      await doubleClick(page, 'post-like');
      await expect(page.getByTestId('post-like')).toBeDisabled();
      await expect(page.getByTestId('post-like')).toHaveAttribute('aria-busy', 'true');
      await expect(page.locator('.heart-pop')).toHaveCount(0); // nothing before the confirmation
      await page.waitForTimeout(300);
      expect(held.state.count).toBe(1);
      held.release();
      await expect(page.getByTestId('post-like')).toHaveAttribute('aria-pressed', 'true');
      await expect(page.getByTestId('like-status')).toHaveText(T(lang, 'vi2a.like.done'));
      await expect(page.getByTestId('post-likes')).toHaveText(T(lang, 'm9.likes', { n: 2 }));
      await expect(page.locator('.heart-pop')).toHaveCount(1);
      expect(held.state.count).toBe(1);
      await page.getByTestId('post-like').click();
      await expect(page.getByTestId('post-like')).toHaveAttribute('aria-pressed', 'false');
      await expect(page.getByTestId('like-status')).toHaveText(T(lang, 'vi2a.unlike.done'));
      await expect(page.getByTestId('post-likes')).toHaveText(T(lang, 'm9.likes', { n: 1 }));
      await expect(page.locator('.heart-pop')).toHaveCount(0);
    });

    test('like: a refused request shows the existing error, no pop and the authoritative state', async ({ page, baseURL }) => {
      await actAs(page, baseURL!, 'p-community');
      await page.goto(url(lang, `post/${P.chenPark}`));
      await expect(page.getByTestId('post-like')).toBeVisible();
      await page.route(`**/api/community/posts/${P.chenPark}/like`, (r) => r.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ error: 'server_error' }) }));
      await page.getByTestId('post-like').click();
      await expect(page.getByTestId('post-note')).toBeVisible();
      await expect(page.getByTestId('post-like')).toHaveAttribute('aria-pressed', 'false');
      await expect(page.getByTestId('post-like')).toBeEnabled();
      await expect(page.getByTestId('like-status')).toHaveText('');
      await expect(page.locator('.heart-pop')).toHaveCount(0);
      await expect(page.getByTestId('post-likes')).toHaveText(T(lang, 'm9.likes', { n: 1 }));
    });

    test('like: an answer that arrives after an identity change shows nothing', async ({ page, baseURL, context }) => {
      await actAs(page, baseURL!, 'p-community');
      await page.goto(url(lang, `post/${P.chenPark}`));
      await expect(page.getByTestId('post-like')).toBeVisible();
      const held = await hold(page, `**/api/community/posts/${P.chenPark}/like`);
      await page.getByTestId('post-like').click();
      await expect.poll(() => held.state.count).toBe(1);
      const tab2 = await secondTab(context);
      await switchViaUi(tab2, lang, /小周/);
      await page.bringToFront();
      held.release();
      await expect(page.getByTestId('post-detail')).toBeVisible({ timeout: 10_000 });
      await page.waitForTimeout(500);
      await expect(page.getByTestId('like-status')).toHaveText('');
      await expect(page.locator('.heart-pop')).toHaveCount(0);
      await expect(page.getByTestId('post-like')).toHaveAttribute('aria-pressed', 'false'); // 小周's own state
    });

    test('reduced motion: the pop, the sheet entrance and the spinner do not animate', async ({ page, baseURL }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await actAs(page, baseURL!, 'p-community');
      await page.goto(url(lang, `post/${P.chenPark}`));
      await page.getByTestId('post-like').click();
      await expect(page.getByTestId('post-like')).toHaveAttribute('aria-pressed', 'true');
      await expect(page.locator('.heart-pop')).toHaveCount(1);
      expect(await page.locator('.heart-pop').evaluate((el) => getComputedStyle(el).animationName)).toBe('none');
      await page.getByTestId('publish-open').click();
      expect(await page.getByTestId('publish-sheet').evaluate((el) => getComputedStyle(el).animationName)).toBe('none');
    });

    test('publish: one request while pending, a spinner on the real request, then the published notice once', async ({ page, baseURL }) => {
      await actAs(page, baseURL!, 'p-community');
      await page.goto(url(lang, 'compose'));
      await page.getByTestId('compose-text').fill('今天去社区图书馆借了两本书。（虚构）');
      const held = await hold(page, '**/api/community/posts');
      await doubleClick(page, 'compose-submit');
      await expect(page.getByTestId('compose-submit')).toBeDisabled();
      await expect(page.getByTestId('compose-submit')).toHaveAttribute('aria-busy', 'true');
      await expect(page.getByTestId('compose-submit').locator('.spinner')).toBeVisible();
      await expect(page.getByTestId('compose-pending')).toHaveText(T(lang, 'vi2a.publishing'));
      await page.waitForTimeout(300);
      expect(held.state.count).toBe(1);
      held.release();
      await expect(page.getByTestId('post-detail')).toBeVisible();
      await expect(page.getByTestId('publish-notice')).toHaveText(T(lang, 'vi2a.notice.published'));
      await expect(page.getByTestId('publish-notice')).toHaveAttribute('role', 'status');
      expect(held.state.count).toBe(1);
      await page.reload();
      await expect(page.getByTestId('post-detail')).toBeVisible();
      await expect(page.getByTestId('publish-notice')).toHaveCount(0);
    });

    test('publish: a post held for review says so, never "published"; an edit says saved', async ({ page, baseURL }) => {
      await actAs(page, baseURL!, 'p-chen');
      await page.goto(url(lang, 'compose'));
      await page.getByTestId('compose-text').fill('需要帮忙可以打我电话 13900001111。（虚构）');
      await page.getByTestId('compose-submit').click();
      await expect(page.getByTestId('post-own-status')).toHaveAttribute('data-status', 'held_review');
      await expect(page.getByTestId('publish-notice')).toHaveText(T(lang, 'vi2a.notice.submitted'));
      await page.goto(url(lang, `post/${P.chenPark}/edit`));
      await page.getByTestId('compose-text').fill('今天陪王阿姨在公园散步，天气很好。（虚构）');
      await page.getByTestId('compose-submit').click();
      await expect(page.getByTestId('post-detail')).toHaveAttribute('data-post', P.chenPark);
      await expect(page.getByTestId('publish-notice')).toHaveText(T(lang, 'vi2a.notice.saved'));
    });

    test('publish: a failure shows the existing error and no success feedback', async ({ page, baseURL }) => {
      await actAs(page, baseURL!, 'p-community');
      await page.goto(url(lang, 'compose'));
      await page.getByTestId('compose-text').fill('一条不会成功的动态。（虚构）');
      await page.route('**/api/community/posts', (r) =>
        r.request().method() === 'POST' ? r.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ error: 'server_error' }) }) : r.continue(),
      );
      await page.getByTestId('compose-submit').click();
      await expect(page.getByTestId('compose-note')).toBeVisible();
      await expect(page).toHaveURL(/#\/compose$/);
      await expect(page.getByTestId('compose-submit')).toBeEnabled();
      await expect(page.getByTestId('publish-notice')).toHaveCount(0);
    });

    test('publish: a completion after an identity change neither navigates nor shows a notice', async ({ page, baseURL, context }) => {
      await actAs(page, baseURL!, 'p-community');
      await page.goto(url(lang, 'compose'));
      await page.getByTestId('compose-text').fill('切换身份前提交的动态。（虚构）');
      const held = await hold(page, '**/api/community/posts');
      await page.getByTestId('compose-submit').click();
      await expect.poll(() => held.state.count).toBe(1);
      const tab2 = await secondTab(context);
      await switchViaUi(tab2, lang, /小周/);
      await page.bringToFront();
      await expect(page).toHaveURL(/#\/community$/, { timeout: 10_000 });
      held.release();
      await page.waitForTimeout(800);
      await expect(page).toHaveURL(/#\/community$/);
      await expect(page.getByTestId('publish-notice')).toHaveCount(0);
    });

    test('community: brand title, hero with 两代一带, uncropped authorized media, no placeholder for text-only posts', async ({ page }) => {
      await openCommunity(page, lang);
      await expect(page.getByRole('heading', { level: 1, name: T(lang, 'tab.community') })).toBeVisible();
      await expect(page.locator('.nav-brand [aria-hidden="true"]')).toHaveText(T(lang, 'vi2a.brand'));
      const hero = page.getByTestId('community-hero');
      await expect(hero.locator('[lang="zh-CN"]')).toHaveText('两代一带');
      if (lang === 'en') await expect(hero.getByTestId('hero-slogan-en')).toHaveText('Two generations, one bond.');
      else await expect(hero.getByTestId('hero-slogan-en')).toHaveCount(0);
      await expect(hero.getByTestId('community-label')).toHaveText(T(lang, 'm9.label'));
      const card = postCard(page, P.chenPark);
      await expect(card.locator('img')).toHaveCount(1);
      await expect.poll(() => imageLoaded(page, `[data-testid="post-card"][data-post="${P.chenPark}"] img`)).toBe(true);
      const ratio = await card.locator('img').evaluate((img) => {
        const i = img as HTMLImageElement;
        return { natural: i.naturalWidth / i.naturalHeight, shown: i.clientWidth / i.clientHeight, fit: getComputedStyle(i).objectFit };
      });
      expect(Math.abs(ratio.natural - ratio.shown)).toBeLessThan(0.02);
      expect(ratio.fit).not.toBe('cover');
      await expect(postCard(page, P.wangMahjong).locator('img, [data-testid="m9-media"]')).toHaveCount(0);
      await noOverflow(page);
    });

    test('operator strip: docked above the tab bar, never over content, compact', async ({ page, baseURL }) => {
      await actAs(page, baseURL!, 'p-wang');
      await openCommunity(page, lang);
      await expect(page.getByTestId('feed-list')).toBeVisible();
      const strip = page.getByRole('link', { name: T(lang, 'ops.floating') });
      await expect(strip).toHaveAttribute('href', '#/ops');
      await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
      await page.waitForTimeout(200);
      const s = (await strip.boundingBox())!;
      const bar = (await page.locator('.tab-bar').boundingBox())!;
      const last = (await page.locator('main.content > *').last().boundingBox())!;
      expect(s.height).toBeGreaterThanOrEqual(48);
      expect(s.height).toBeLessThanOrEqual(64);
      expect(s.y + s.height).toBeLessThanOrEqual(bar.y + 1);
      // D-VI-4R-1 (bounded adaptation): from 1024 px the dock is a sidebar beside the content (AUTH-VI-4R), so
      // "never over content" is checked horizontally there; below 1024 px the original vertical check applies.
      const main = (await page.locator('main.content').boundingBox())!;
      if (page.viewportSize()!.width >= 1024) expect(s.x + s.width).toBeLessThanOrEqual(main.x + 1);
      else expect(last.y + last.height).toBeLessThanOrEqual(s.y + 1);
      await noOverflow(page);
    });

    test('an ordinary (non-operator) persona session never shows the operator strip on any tab', async ({ page, baseURL }) => {
      // A persona can act only through an operator session in this prototype, so the ordinary-user case is
      // exercised by answering the session read as a persona without operator rights (client visibility only).
      await actAs(page, baseURL!, 'p-wang');
      await page.route('**/api/session', async (route) => {
        const res = await route.fetch();
        const body = { ...(await res.json()), operator: false };
        await route.fulfill({ response: res, json: body });
      });
      for (const r of ['community', 'discover', 'messages', 'me', `post/${P.chenPark}`, 'compose']) {
        await page.goto(url(lang, r));
        await expect(page.locator('.tab-bar')).toBeVisible();
        await expect(page.locator('.floating-ops')).toHaveCount(0);
      }
    });

    test('with a viewport-shrinking on-screen keyboard, focused fields and every composer control stay reachable', async ({ page, baseURL }) => {
      // Worst case: a browser that shrinks the layout viewport for the keyboard (375 × 460 ≈ an 812 px phone with
      // a 350 px keyboard), as an operator so the strip is docked too.
      await page.setViewportSize({ width: 375, height: 460 });
      await actAs(page, baseURL!, 'p-community');
      const uncovered = (testId: string) =>
        page.getByTestId(testId).first().evaluate((el) => {
          el.scrollIntoView({ block: 'center' });
          const r = el.getBoundingClientRect();
          const hit = document.elementFromPoint(r.left + r.width / 2, r.top + Math.min(r.height / 2, 20));
          return hit !== null && (el === hit || el.contains(hit) || hit.contains(el));
        });
      const focusedVisible = (testId: string) =>
        page.getByTestId(testId).evaluate((el) => {
          const r = el.getBoundingClientRect();
          const dock = document.querySelector('.bottom-dock')!.getBoundingClientRect();
          const banner = document.querySelector('.demo-banner')!.getBoundingClientRect();
          return { top: r.top, bottomVisible: Math.min(r.bottom, dock.top) - Math.max(r.top, banner.bottom), dockTop: dock.top };
        });
      await page.goto(url(lang, 'compose'));
      await page.getByTestId('compose-text').focus();
      const c = await focusedVisible('compose-text');
      expect(c.bottomVisible, `compose text area visible above the dock (${JSON.stringify(c)})`).toBeGreaterThanOrEqual(48);
      for (const id of ['compose-text', 'media-choice', 'compose-submit']) expect(await uncovered(id), id).toBe(true);
      await page.goto(url(lang, `post/${P.chenPark}`));
      await page.getByTestId('comment-text').focus();
      const k = await focusedVisible('comment-text');
      expect(k.bottomVisible, `comment text area visible above the dock (${JSON.stringify(k)})`).toBeGreaterThanOrEqual(48);
      for (const id of ['comment-text', 'comment-send', 'post-like', 'post-report']) expect(await uncovered(id), id).toBe(true);
      await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
      const last = (await page.locator('main.content > *').last().boundingBox())!;
      const dock = (await page.locator('.bottom-dock').boundingBox())!;
      expect(last.y + last.height).toBeLessThanOrEqual(dock.y + 1);
    });

    test('the operator strip is operator-only and hidden on console screens', async ({ page, baseURL }) => {
      await openCommunity(page, lang);
      await expect(page.locator('.floating-ops')).toHaveCount(0);
      await actAs(page, baseURL!, 'p-wang');
      await page.goto(url(lang, 'ops'));
      await expect(page.locator('.floating-ops')).toHaveCount(0);
      await expect(page.locator('.tab-bar')).toHaveCount(0);
    });
  });
}
