// VI-2B (AUTH-VI-2B): discovery and companion profiles. Checks the category shortcuts (one shared filter
// state with the accepted selects: the same request either way, other filters kept, 全部 clears only that
// field, the panel starts closed, the active-filter count), list = map after a shortcut, the empty state and
// its clear action, the loading placeholders, the error and unavailable states, the favorite heart (one
// request while pending, the pop only after a confirmed add, none on removal or refusal, nothing after an
// identity change, reduced motion), the guest and member boundaries, the read-only own profile, the
// alias-initial avatars, targets, focus and overflow. Accepted tests are unchanged; this file is additive.
import type { Page, Route } from '@playwright/test';
import { FIXTURE_ORDER_REFS } from '../../src/domain/fixture.ts';
import { expect, LANGS, T, test, url } from './fixtures.ts';
import { actAs, CHEN_PROFILE, expectNoOverflow } from './m07-support.ts';
import { secondTab, switchViaUi } from './m08-support.ts';

const REF = FIXTURE_ORDER_REFS as Record<string, string>;
const CATEGORIES = ['chat', 'mahjong', 'park_walk', 'smartphone', 'reading', 'errand'] as const;
const ACTIVITIES = ['chat', 'mahjong', 'park_walk', 'smartphone', 'reading'] as const;

/** Records the query string of every discovery list request. */
function recordQueries(page: Page, path: string) {
  const seen: string[] = [];
  page.on('request', (r) => {
    const u = new URL(r.url());
    if (r.method() === 'GET' && u.pathname === path) seen.push(u.search);
  });
  return seen;
}

/** Holds matching requests (after the server answered) until released; counts them. */
async function hold(page: Page, pattern: string, method: string) {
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

const selfToggle = (page: Page) => page.locator('[data-testid="fav-toggle-row"][data-scope="self"] [data-testid="fav-toggle"]');

async function atLeast48(page: Page, selector: string) {
  const boxes = await page.locator(selector).evaluateAll((els) => els.map((e) => e.getBoundingClientRect()).map((r) => ({ w: r.width, h: r.height })));
  expect(boxes.length, selector).toBeGreaterThan(0);
  for (const b of boxes) {
    expect(b.h, `${selector} height`).toBeGreaterThanOrEqual(48);
    expect(b.w, `${selector} width`).toBeGreaterThanOrEqual(48);
  }
}

for (const lang of LANGS) {
  test.describe(`VI-2B discovery [${lang}]`, () => {
    test('category chips: one per supported category plus 全部, no counts; the filter panel starts closed', async ({ page, baseURL }) => {
      await actAs(page, baseURL!, 'p-chen');
      await page.goto(url(lang, 'discover'));
      await expect(page.getByTestId('listing-list')).toHaveAttribute('data-total', '5');
      const chips = page.locator('[data-testid="category-chips"] .filter-chip');
      expect(await chips.evaluateAll((els) => els.map((e) => e.getAttribute('data-value')))).toEqual(['', ...CATEGORIES]);
      await expect(chips.first()).toHaveText(T(lang, 'vi2b.chips.all'));
      await expect(chips.first()).toHaveAttribute('aria-pressed', 'true');
      for (const c of CATEGORIES) await expect(page.locator(`[data-testid="category-chips"] [data-value="${c}"]`)).toHaveText(T(lang, `category.${c}` as never));
      await expect(page.getByTestId('category-chips')).toHaveAttribute('role', 'group');
      expect(await page.getByTestId('order-filters').evaluate((d) => (d as HTMLDetailsElement).open)).toBe(false);
      await expect(page.locator('.filter-count')).toHaveCount(0);
      await atLeast48(page, '[data-testid="category-chips"] .filter-chip');
      await atLeast48(page, '[data-view]');
      await atLeast48(page, '[data-testid="order-filters"] > summary');
      await expectNoOverflow(page);
    });

    test('a chip and the category select are one state: the same request, other filters kept, 全部 clears only that field', async ({ page, baseURL }) => {
      await actAs(page, baseURL!, 'p-chen');
      await page.goto(url(lang, 'discover'));
      await expect(page.getByTestId('listing-list')).toHaveAttribute('data-total', '5');
      const queries = recordQueries(page, '/api/discover/orders');
      // Through the select.
      await page.getByTestId('order-filters').locator('summary').click();
      await page.getByTestId('filter-category').selectOption('chat');
      await expect(page.getByTestId('listing-list')).toHaveAttribute('data-total', '1');
      await expect.poll(() => queries.at(-1)).toBe('?category=chat');
      const viaSelect = queries.at(-1);
      await expect(page.locator('[data-testid="category-chips"] [data-value="chat"]')).toHaveAttribute('aria-pressed', 'true');
      await page.getByTestId('filter-category').selectOption('');
      await expect(page.getByTestId('listing-list')).toHaveAttribute('data-total', '5');
      // Through the chip: the identical request; the select follows.
      await page.locator('[data-testid="category-chips"] [data-value="chat"]').click();
      await expect(page.getByTestId('listing-list')).toHaveAttribute('data-total', '1');
      await expect.poll(() => queries.at(-1)).toBe(viaSelect);
      await expect(page.getByTestId('filter-category')).toHaveValue('chat');
      // Another filter stays when the chip changes, and 全部 clears only the category.
      await page.getByTestId('filter-area').selectOption('bj-xicheng');
      await expect(page.getByTestId('listing-list')).toHaveAttribute('data-total', '1');
      await page.locator('[data-testid="category-chips"] [data-value="park_walk"]').click();
      await expect(page.getByTestId('listing-list')).toHaveAttribute('data-total', '0');
      await expect.poll(() => queries.at(-1)).toBe('?category=park_walk&area=bj-xicheng');
      await expect(page.locator('.filter-count')).toHaveText('2');
      await page.locator('[data-testid="category-chips"] [data-value=""]').click();
      await expect(page.getByTestId('filter-category')).toHaveValue('');
      await expect(page.getByTestId('filter-area')).toHaveValue('bj-xicheng');
      await expect.poll(() => queries.at(-1)).toBe('?area=bj-xicheng');
      await expect(page.locator('.filter-count')).toHaveText('1');
      // The accepted clear button still clears everything.
      await page.getByTestId('filter-clear').click();
      await expect(page.getByTestId('listing-list')).toHaveAttribute('data-total', '5');
      await expect(page.locator('[data-testid="category-chips"] [data-value=""]')).toHaveAttribute('aria-pressed', 'true');
      await expect(page.locator('.filter-count')).toHaveCount(0);
    });

    test('list = map after a chip; the selected district lists the same cards', async ({ page, baseURL }) => {
      await actAs(page, baseURL!, 'p-chen');
      await page.goto(url(lang, 'discover'));
      await page.locator('[data-testid="category-chips"] [data-value="chat"]').click();
      await expect(page.getByTestId('listing-list')).toHaveAttribute('data-total', '1');
      const listRefs = await page.locator('[data-testid="listing-list"] [data-testid="listing-card"]').evaluateAll((e) => e.map((x) => x.getAttribute('data-ref')));
      await page.locator('[data-view="map"]').click();
      await expect(page.getByTestId('listing-map')).toHaveAttribute('data-total', '1');
      const counts = await page.locator('[data-testid="district-map"] [data-area]').evaluateAll((e) => e.reduce((n, x) => n + Number(x.getAttribute('data-count') ?? 0), 0));
      expect(counts).toBe(1);
      await page.locator('[data-testid="district-map"] [data-area="bj-xicheng"]').click();
      const mapRefs = await page.locator('[data-testid="map-selection"] [data-testid="listing-card"]').evaluateAll((e) => e.map((x) => x.getAttribute('data-ref')));
      expect(mapRefs).toEqual(listRefs);
      expect(listRefs).toEqual([REF['o-li-1']]);
      await expectNoOverflow(page);
    });

    test('cards: activity, proposed price, duration and area; the price is labelled proposed and illustrative', async ({ page, baseURL }) => {
      await actAs(page, baseURL!, 'p-chen');
      await page.goto(url(lang, 'discover'));
      const card = page.locator(`[data-testid="listing-card"][data-ref="${REF['o-li-1']}"]`);
      await expect(card.locator('.disc-cat')).toHaveText(T(lang, 'category.chat'));
      await expect(card.locator('.price-figure')).toBeVisible();
      await expect(card.locator('.disc-price-note')).toHaveText(T(lang, 'vi2b.price.proposed'));
      await expect(card).toContainText(T(lang, 'area.bj-xicheng'));
      await expect(card.locator('svg[aria-hidden="true"]')).toHaveCount(3);
      // The detail keeps the accepted fields and privacy line.
      await card.click();
      const detail = page.getByTestId('listing-detail');
      await expect(detail.locator('h2')).toHaveText(T(lang, 'category.chat'));
      await expect(detail.locator('.listing-price small')).toHaveText(T(lang, 'vi2b.price.proposed'));
      await expect(detail.locator('.fact')).toHaveCount(4);
      await expect(page.getByTestId('listing-privacy')).toHaveText(T(lang, 'listing.privacy'));
      await expectNoOverflow(page);
    });

    test('empty result: the accepted text, a clear-filters action that restores the list', async ({ page, baseURL }) => {
      await actAs(page, baseURL!, 'p-chen');
      await page.goto(url(lang, 'discover'));
      await expect(page.getByTestId('empty-clear')).toHaveCount(0);
      await page.locator('[data-testid="category-chips"] [data-value="errand"]').click();
      await expect(page.getByTestId('listing-empty')).toHaveText(T(lang, 'disc.empty'));
      await expect(page.getByTestId('empty-clear')).toHaveText(T(lang, 'vi2b.empty.clear'));
      await atLeast48(page, '[data-testid="empty-clear"]');
      await page.getByTestId('empty-clear').click();
      await expect(page.getByTestId('listing-list')).toHaveAttribute('data-total', '5');
      await expect(page.getByTestId('empty-clear')).toHaveCount(0);
    });

    test('loading placeholders only while the request is pending; no links, prices or text; then the real list', async ({ page, baseURL }) => {
      await actAs(page, baseURL!, 'p-chen');
      const held = await hold(page, '**/api/discover/orders', 'GET');
      await page.goto(url(lang, 'discover'));
      const sk = page.getByTestId('discover-skeleton');
      await expect(sk).toBeVisible();
      await expect(sk.locator('a, button, .price-figure')).toHaveCount(0);
      expect((await sk.locator('.skeleton-card').allInnerTexts()).join('').trim()).toBe('');
      await expect(sk.locator('[role="status"]')).toHaveText(T(lang, 'disc.loading'));
      await expect(page.getByTestId('listing-card')).toHaveCount(0);
      held.release();
      await expect(page.getByTestId('listing-list')).toHaveAttribute('data-total', '5');
      await expect(sk).toHaveCount(0);
    });

    test('error and unavailable are distinct from loading and empty', async ({ page, baseURL }) => {
      await actAs(page, baseURL!, 'p-chen');
      await page.route('**/api/discover/orders', (r) => r.fulfill({ status: 500, contentType: 'application/json', body: '{"error":"server_error"}' }));
      await page.goto(url(lang, 'discover'));
      await expect(page.getByTestId('discover-error')).toHaveText(T(lang, 'common.loadError'));
      await expect(page.getByTestId('discover-skeleton')).toHaveCount(0);
      await expect(page.getByTestId('listing-empty')).toHaveCount(0);
      await page.unrouteAll({ behavior: 'ignoreErrors' });
      await page.goto(url(lang, 'listing/zz-not-a-listing'));
      await expect(page.getByTestId('listing-denied')).toBeVisible();
      await expect(page.getByTestId('listing-detail')).toHaveCount(0);
      await expect(page.getByTestId('discover-skeleton')).toHaveCount(0);
    });

    test('guest and basic member: the locked state, no chips, no discovery requests', async ({ page, baseURL }) => {
      const queries = [...recordQueries(page, '/api/discover/orders'), ...recordQueries(page, '/api/companions')];
      const any: string[] = [];
      page.on('request', (r) => /\/api\/(discover|companions)/.test(r.url()) && any.push(r.url()));
      await page.goto(url(lang, 'discover'));
      await expect(page.getByTestId('discover-locked')).toBeVisible();
      await expect(page.locator('[data-testid="category-chips"], [data-testid="activity-chips"]')).toHaveCount(0);
      await actAs(page, baseURL!, 'p-community');
      await page.goto(url(lang, 'discover'));
      await expect(page.getByTestId('discover-locked')).toBeVisible();
      await expect(page.locator('[data-testid="category-chips"], [data-testid="activity-chips"]')).toHaveCount(0);
      await page.waitForTimeout(500);
      expect(any).toEqual([]);
      expect(queries).toEqual([]);
    });

    test('companion directory: activity chips share the select state; alias-initial avatars; verified mark', async ({ page, baseURL }) => {
      await actAs(page, baseURL!, 'p-wang');
      await page.goto(url(lang, 'discover'));
      const list = page.getByTestId('profile-list');
      await expect(list).toHaveAttribute('data-total', '2');
      const chips = page.locator('[data-testid="activity-chips"] .filter-chip');
      expect(await chips.evaluateAll((els) => els.map((e) => e.getAttribute('data-value')))).toEqual(['', ...ACTIVITIES]);
      for (const card of await page.locator('[data-testid="profile-card"]').all()) {
        const alias = await card.getByTestId('profile-alias').innerText();
        await expect(card.locator('.m9-avatar')).toHaveText([...alias][0]!);
        await expect(card.locator('.m9-avatar')).toHaveAttribute('aria-hidden', 'true');
      }
      await expect(list.locator('.verified-mark')).toHaveCount(2);
      const queries = recordQueries(page, '/api/companions');
      await page.locator('[data-testid="activity-chips"] [data-value="mahjong"]').click();
      await expect(list).toHaveAttribute('data-total', '1');
      await expect.poll(() => queries.at(-1)).toBe('?activity=mahjong');
      await page.getByTestId('companion-filters').locator('summary').click();
      await expect(page.getByTestId('filter-activity')).toHaveValue('mahjong');
      await page.getByTestId('filter-activity').selectOption('');
      await expect(list).toHaveAttribute('data-total', '2');
      await expect(page.locator('[data-testid="activity-chips"] [data-value=""]')).toHaveAttribute('aria-pressed', 'true');
      await expectNoOverflow(page);
    });

    test('profile: the heart sits directly below the header; the accepted rate text is unchanged', async ({ page, baseURL }) => {
      await actAs(page, baseURL!, 'p-li-daughter');
      await page.goto(url(lang, `companion/${CHEN_PROFILE}`));
      const detail = page.getByTestId('profile-detail');
      await expect(selfToggle(page)).toBeVisible();
      const order = await detail.evaluate((d) => [...d.querySelectorAll('.profile-head, .bio, [data-testid="fav-toggles"], .chip-group')].map((e) => e.className || e.getAttribute('data-testid')));
      expect(order.slice(0, 3)).toEqual(['profile-head', 'bio', 'fav-toggles']);
      await expect(detail.locator('.profile-head .m9-avatar')).toHaveText('小'); // VI-4 unified public identity: the initial of 小陈
      await expect(page.getByTestId('profile-rate')).toHaveText(T(lang, 'comp.rate', { price: T(lang, 'price.yuan', { yuan: '60' }) }));
      await atLeast48(page, '[data-testid="fav-toggle"]');
      await expectNoOverflow(page);
    });

    test('favorite: one request while pending; the pop only after a confirmed add; a quiet removal', async ({ page, baseURL }) => {
      await actAs(page, baseURL!, 'p-li-daughter');
      await page.goto(url(lang, `companion/${CHEN_PROFILE}`));
      await expect(selfToggle(page)).toHaveAttribute('data-on', 'false');
      const held = await hold(page, `**/api/favorites/${CHEN_PROFILE}`, 'PUT');
      await selfToggle(page).evaluate((el) => {
        (el as HTMLElement).click();
        (el as HTMLElement).click();
      });
      await expect(selfToggle(page)).toBeDisabled();
      await expect(selfToggle(page)).toHaveAttribute('aria-busy', 'true');
      await expect(selfToggle(page).locator('.spinner')).toBeVisible();
      await expect(page.locator('.heart-pop')).toHaveCount(0);
      await page.waitForTimeout(300);
      expect(held.state.count).toBe(1);
      held.release();
      await expect(selfToggle(page)).toHaveAttribute('data-on', 'true');
      await expect(selfToggle(page)).toHaveAttribute('aria-pressed', 'true');
      await expect(page.locator('[data-scope="self"] [data-testid="fav-status"]')).toHaveText(T(lang, 'vi2b.fav.added'));
      await expect(page.locator('.heart-pop')).toHaveCount(1);
      expect(held.state.count).toBe(1);
      await page.unrouteAll({ behavior: 'ignoreErrors' });
      await selfToggle(page).click();
      await expect(selfToggle(page)).toHaveAttribute('data-on', 'false');
      await expect(page.locator('[data-scope="self"] [data-testid="fav-status"]')).toHaveText(T(lang, 'vi2b.fav.removed'));
      await expect(page.locator('.heart-pop')).toHaveCount(0);
    });

    test('favorite: a refused request shows the existing error, no pop and the authoritative state', async ({ page, baseURL }) => {
      await actAs(page, baseURL!, 'p-li-daughter');
      await page.goto(url(lang, `companion/${CHEN_PROFILE}`));
      await expect(selfToggle(page)).toHaveAttribute('data-on', 'false');
      await page.route(`**/api/favorites/${CHEN_PROFILE}`, (r) =>
        r.request().method() === 'PUT' ? r.fulfill({ status: 500, contentType: 'application/json', body: '{"error":"server_error"}' }) : r.continue(),
      );
      await selfToggle(page).click();
      await expect(page.getByTestId('fav-toggle-error')).toBeVisible();
      await expect(selfToggle(page)).toHaveAttribute('data-on', 'false');
      await expect(selfToggle(page)).toBeEnabled();
      await expect(page.locator('[data-scope="self"] [data-testid="fav-status"]')).toHaveText('');
      await expect(page.locator('.heart-pop')).toHaveCount(0);
    });

    test('favorite: an answer that arrives after an identity change shows nothing', async ({ page, baseURL, context }) => {
      await actAs(page, baseURL!, 'p-li-daughter');
      await page.goto(url(lang, `companion/${CHEN_PROFILE}`));
      await expect(selfToggle(page)).toHaveAttribute('data-on', 'false');
      const held = await hold(page, `**/api/favorites/${CHEN_PROFILE}`, 'PUT');
      await selfToggle(page).click();
      await expect.poll(() => held.state.count).toBe(1);
      const tab2 = await secondTab(context);
      await switchViaUi(tab2, lang, /王阿姨/);
      await page.bringToFront();
      held.release();
      await expect(page.getByTestId('profile-detail')).toBeVisible({ timeout: 10_000 });
      await page.waitForTimeout(1000);
      await expect(page.locator('[data-testid="fav-status"]:not(:empty)')).toHaveCount(0);
      await expect(page.locator('.heart-pop')).toHaveCount(0);
      await expect(page.getByTestId('fav-toggle-error')).toHaveCount(0);
    });

    test('reduced motion: the heart pop and the placeholders do not animate', async ({ page, baseURL }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await actAs(page, baseURL!, 'p-li-daughter');
      await page.goto(url(lang, `companion/${CHEN_PROFILE}`));
      await selfToggle(page).click();
      await expect(selfToggle(page)).toHaveAttribute('data-on', 'true');
      await expect(page.locator('.heart-pop')).toHaveCount(1);
      expect(await page.locator('.heart-pop').evaluate((el) => getComputedStyle(el).animationName)).toBe('none');
      const held = await hold(page, '**/api/companions', 'GET');
      await page.goto(url(lang, 'discover'));
      await expect.poll(() => held.state.count).toBe(1);
      await expect(page.getByTestId('discover-skeleton')).toBeVisible();
      expect(await page.locator('.skeleton-line').first().evaluate((el) => getComputedStyle(el).animationName)).toBe('none');
      held.release();
    });

    test('favorites list: alias avatars; removal sends one request; keyboard focus is visible', async ({ page, baseURL }) => {
      await actAs(page, baseURL!, 'p-li-daughter');
      await page.goto(url(lang, `companion/${CHEN_PROFILE}`));
      await selfToggle(page).click();
      await expect(selfToggle(page)).toHaveAttribute('data-on', 'true');
      await page.goto(url(lang, 'favorites'));
      const item = page.locator(`[data-testid="fav-list"][data-scope="self"] [data-testid="fav-item"][data-profile="${CHEN_PROFILE}"]`);
      await expect(item.locator('.m9-avatar')).toHaveText('小'); // VI-4 unified public identity
      const held = await hold(page, `**/api/favorites/${CHEN_PROFILE}`, 'DELETE');
      await item.getByTestId('fav-remove').evaluate((el) => {
        (el as HTMLElement).click();
        (el as HTMLElement).click();
      });
      await page.waitForTimeout(300);
      expect(held.state.count).toBe(1);
      held.release();
      await expect(page.locator('[data-testid="fav-list"][data-scope="self"] [data-testid="fav-empty"]')).toHaveText(T(lang, 'm10.fav.empty'));
      // Keyboard focus on a discovery chip shows the global focus ring.
      await page.goto(url(lang, 'discover'));
      await page.locator('[data-testid="activity-chips"] .filter-chip').first().focus();
      await page.keyboard.press('Tab');
      const outline = await page.evaluate(() => getComputedStyle(document.activeElement!).outlineStyle);
      expect(outline).not.toBe('none');
      await expectNoOverflow(page);
    });

    test('own profile: read only — no inputs, no enabled buttons; avatar from the public alias', async ({ page, baseURL }) => {
      await actAs(page, baseURL!, 'p-chen');
      await page.goto(url(lang, 'companion-profile'));
      const own = page.getByTestId('own-profile');
      await expect(own.locator('.profile-head .m9-avatar')).toHaveText('小'); // VI-4 unified public identity
      await expect(own.locator('[data-listing="listed"]')).toHaveText(T(lang, 'listingStatus.listed'));
      await expect(page.getByTestId('own-profile-readonly')).toHaveText(T(lang, 'comp.own.readOnly'));
      await expect(page.locator('main input, main textarea, main select')).toHaveCount(0);
      await expect(page.locator('main button:not([disabled])')).toHaveCount(0);
      await expect(page.getByTestId('fav-toggles')).toHaveCount(0);
      await expectNoOverflow(page);
    });
  });
}
