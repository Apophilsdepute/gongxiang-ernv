// M04 T6: browser tests for C01/C02/C03/C05 and the role-aware 发现 tab — both languages,
// 375 px and 1280 px (projects). Every test starts from the fixture-v4 baseline on the
// throwaway e2e database (reset before each test, see fixtures.ts). The e2e server's clock
// is fixed to 2026-12-01 10:00 Beijing time (tests/e2e/server.ts; test-only), so all five
// seeded published orders are discoverable.
import type { Browser, Page, TestInfo } from '@playwright/test';
import { FIXTURE_ORDER_REFS } from '../../src/domain/fixture.ts';
import { PERSONAS } from '../../src/domain/personas.ts';
import { AREA_CODES } from '../../src/domain/orders.ts';
import { expect, LANGS, operatorApi, PASSCODE, T, test, url } from './fixtures.ts';

const shot = (page: Page, info: TestInfo, lang: string, name: string) =>
  page.screenshot({ path: `test-results/screens/${info.project.name}/${lang}-${name}.png`, fullPage: true });

const REF = FIXTURE_ORDER_REFS as Record<string, string>;
const PUBLISHED = ['o-wang-1', 'o-li-1', 'o-wang-4', 'o-li-3', 'o-wang-5'];
const CHEN = 'cp-7e2b9c4f1a08d653';
const ZHOU = 'cp-b40d6a1e93f7c285';
/** Every stored order description (fixture-v4) and every private persona name / area label. */
const PRIVATE_TEXT = [
  '想找年轻人周六上午一起打麻将，聊聊天。',
  '妈妈喜欢聊老北京的故事，希望有人下午来家里陪她聊天。',
  '希望帮忙喂药，并搀扶上下床。',
  '周一下午陪我去菜市场买菜，路程不远。',
  '想学用手机和孙子视频通话。',
  '想找年轻人一起读报纸，聊聊每天的新闻。',
  '天气好的时候想在公园里慢慢散步，聊聊天。',
  '想学用手机拍照，再学会发语音消息。',
  // VI-4 owner decision (unified public identity): the companions' own public names (小陈, 小周) are shown on their
  // profiles; every other persona name stays private, and the retired aliases never appear.
  ...PERSONAS.filter((p) => p.id !== 'p-chen' && p.id !== 'p-zhou').map((p) => p.display_name),
  '晨光同学',
  '星河同学',
  ...PERSONAS.map((p) => p.bio),
];

async function actAs(page: Page, baseURL: string, personaId: string) {
  // Leave any open screen first: a still-polling screen holding the pre-login session cookie
  // could otherwise race the new operator session (login rotates the session id).
  if (page.url() !== 'about:blank') await page.goto('about:blank');
  const headers = { origin: baseURL };
  expect((await page.request.post('/api/ops/login', { data: { passcode: PASSCODE }, headers })).status()).toBe(200);
  expect((await page.request.post('/api/ops/switch', { data: { personaId }, headers })).status()).toBe(200);
}

async function otherDevice(browser: Browser, baseURL: string, personaId: string) {
  const ctx = await browser.newContext({ baseURL, viewport: { width: 375, height: 812 } });
  await ctx.route('**/*', (r) => (['127.0.0.1', 'localhost'].includes(new URL(r.request().url()).hostname) ? r.continue() : r.abort()));
  const page = await ctx.newPage();
  await actAs(page, baseURL, personaId);
  return { ctx, page };
}

/** Text of the main content area (banner/nav/tab bar excluded). */
const mainText = (page: Page) => page.locator('main').innerText();
async function expectNoPrivateText(page: Page) {
  const text = await mainText(page);
  for (const s of PRIVATE_TEXT) expect(text, s).not.toContain(s);
  expect(text).not.toMatch(/\b(o|r|p|os|mc)-[a-z]+-\d\b/);
}
const cardRefs = async (page: Page, scope: string) =>
  (await page.locator(`${scope} [data-testid="listing-card"]`).evaluateAll((els) => els.map((e) => e.getAttribute('data-ref')!))).sort();
const refsFor = (ids: string[]) => ids.map((id) => REF[id]!).sort();

for (const lang of LANGS) {
  test.describe(`[${lang}] M04`, () => {
    test('@smoke companion sees the C01 list and the C02 map with identical results', async ({ page, baseURL }, info) => {
      await actAs(page, baseURL!, 'p-chen');
      await page.goto(url(lang, 'discover'));
      const list = page.getByTestId('listing-list');
      await expect(list).toHaveAttribute('data-total', '5');
      expect(await cardRefs(page, '[data-testid="listing-list"]')).toEqual(refsFor(PUBLISHED));
      await expect(page.getByText(T(lang, 'disc.sim'))).toBeVisible();
      await expectNoPrivateText(page);
      await shot(page, info, lang, 'm04-01-c01-list');

      await page.locator('[data-view="map"]').click();
      await expect(page.getByTestId('district-map')).toBeVisible();
      await expect(page.getByText(T(lang, 'map.title'))).toBeVisible();
      let sum = 0;
      for (const area of AREA_CODES) {
        const bubble = page.locator(`[data-testid="district-map"] [data-area="${area}"]`);
        const n = Number(await bubble.getAttribute('data-count'));
        sum += n;
        await bubble.click();
        await expect(page.getByTestId('map-selection')).toHaveAttribute('data-area', area);
        const mapRefs = await cardRefs(page, '[data-testid="map-selection"]');
        expect(mapRefs.length, area).toBe(n);
        // The same refs the API returns for the area filter (list = map, AC1).
        const api = await (await page.request.get(`/api/discover/orders?area=${area}`)).json();
        expect(mapRefs, area).toEqual(api.items.map((i: { ref: string }) => i.ref).sort());
      }
      expect(sum).toBe(5);
      await page.locator('[data-testid="district-map"] [data-area="bj-xicheng"]').click();
      await shot(page, info, lang, 'm04-02-c02-map');
      // No external tile or geocoding request was made (the `external` fixture fails the test otherwise).
    });

    test('filters narrow the list; an inverted date range is flagged and never sent', async ({ page, baseURL }, info) => {
      await actAs(page, baseURL!, 'p-zhou');
      const sent: string[] = [];
      page.on('request', (r) => r.url().includes('/api/discover/orders') && sent.push(new URL(r.url()).search));
      await page.goto(url(lang, 'discover'));
      await expect(page.getByTestId('listing-list')).toHaveAttribute('data-total', '5');
      await page.getByTestId('order-filters').locator('summary').click();
      const listRefs = () => cardRefs(page, '[data-testid="listing-list"]');
      await page.getByTestId('filter-category').selectOption('mahjong');
      await expect.poll(listRefs).toEqual(refsFor(['o-wang-1']));
      await page.getByTestId('filter-category').selectOption('');
      await page.getByTestId('filter-place').selectOption('home');
      await expect.poll(listRefs).toEqual(refsFor(['o-li-1']));
      await page.getByTestId('filter-place').selectOption('');
      await page.getByTestId('filter-area').selectOption('bj-fengtai');
      await expect.poll(listRefs).toEqual(refsFor(['o-wang-5']));
      await page.getByTestId('filter-area').selectOption('');
      await page.getByTestId('filter-from').fill('2026-12-21');
      await expect.poll(listRefs).toEqual(refsFor(['o-li-1', 'o-li-3', 'o-wang-5']));
      await page.getByTestId('filter-to').fill('2026-12-20');
      await expect(page.getByTestId('range-invalid')).toHaveText(T(lang, 'disc.filter.invalid'));
      await shot(page, info, lang, 'm04-03-filters');
      await page.getByTestId('filter-clear').click();
      await expect.poll(listRefs).toEqual(refsFor(PUBLISHED));
      expect(sent.some((s) => s.includes('from=2026-12-21') && s.includes('to=2026-12-20'))).toBe(false);
      await page.getByTestId('filter-category').selectOption('errand');
      await expect(page.getByTestId('listing-empty')).toHaveText(T(lang, 'disc.empty'));
    });

    test('@smoke C03 shows structured fields only, the privacy line, and an apply button that only opens the C04 form', async ({ page, baseURL }, info) => { // M05 baseline (B3-D2): superseded disabled-M05-button expectation
      await actAs(page, baseURL!, 'p-chen');
      await page.goto(url(lang, 'discover'));
      await page.locator(`[data-ref="${REF['o-li-1']}"]`).first().click();
      const detail = page.getByTestId('listing-detail');
      await expect(detail).toHaveAttribute('data-ref', REF['o-li-1']!);
      await expect(page.getByTestId('listing-privacy')).toHaveText(T(lang, 'listing.privacy'));
      await expect(detail).toContainText(T(lang, 'category.chat'));
      await expect(detail).toContainText(T(lang, 'area.bj-xicheng'));
      await expectNoPrivateText(page);
      const apply = page.getByTestId('listing-apply');
      await expect(apply).toBeEnabled(); // M05 baseline (B3-D2): superseded disabled-M05-button expectation
      await expect(apply).toHaveText(T(lang, 'listing.apply'));
      await shot(page, info, lang, 'm04-04-c03-detail');
      const writes: string[] = [];
      page.on('request', (r) => r.method() !== 'GET' && writes.push(`${r.method()} ${r.url()}`));
      // Dispatch the click on the button element itself (a coordinate click could land on the
      // floating operator pill that overlays it on some layouts). Opening C04 writes nothing.
      await apply.evaluate((b) => (b as HTMLButtonElement).click());
      await expect(page.getByTestId('c04-form')).toBeVisible(); // M05 baseline (B3-D2): superseded disabled-M05-button expectation
      await page.waitForTimeout(300);
      expect(writes).toEqual([]);
      await expect(page).toHaveURL(new RegExp(`#/listing/${REF['o-li-1']}$`));
      await expectNoPrivateText(page);
    });

    test('an open C03 and the list drop an order as soon as its requester edits it into review', async ({ page, baseURL, browser }, info) => {
      await actAs(page, baseURL!, 'p-chen');
      await page.goto(url(lang, `listing/${REF['o-wang-1']}`));
      await expect(page.getByTestId('listing-detail')).toBeVisible();
      const wang = await otherDevice(browser, baseURL!, 'p-wang');
      const res = await wang.page.request.patch('/api/orders/o-wang-1', {
        headers: { origin: baseURL! },
        data: { expectedRevision: 1, description: '希望帮忙喂药，并搀扶上下床。' },
      });
      expect((await res.json()).status).toBe('held');
      await expect(page.getByTestId('listing-denied')).toBeVisible({ timeout: 8000 });
      await expect(page.getByText(T(lang, 'listing.denied.title'))).toBeVisible();
      await expect(page.getByTestId('listing-detail')).toHaveCount(0);
      await shot(page, info, lang, 'm04-05-c03-gone');
      await page.goto(url(lang, 'discover'));
      await expect(page.getByTestId('listing-list')).toHaveAttribute('data-total', '4');
      await expect(page.locator(`[data-ref="${REF['o-wang-1']}"]`)).toHaveCount(0);
      await wang.ctx.close();
    });

    test('a companion who loses eligibility loses the open list at once', async ({ page, baseURL }) => {
      await actAs(page, baseURL!, 'p-zhou');
      await page.goto(url(lang, 'discover'));
      await expect(page.getByTestId('listing-list')).toHaveAttribute('data-total', '5');
      const op = await operatorApi(baseURL!);
      expect((await op.post('/api/ops/verification', { data: { personaId: 'p-zhou', checkType: 'orientation', result: 'pending' } })).status()).toBe(200);
      await expect(page.getByTestId('discover-locked')).toBeVisible({ timeout: 8000 });
      await expect(page.locator('[data-testid="listing-card"]')).toHaveCount(0);
      await op.dispose();
    });

    test('@smoke requester browses C05 profiles by public display name (VI-4 unified public identity); the booking request only opens the form', async ({ page, baseURL }, info) => { // M05 baseline (B3-D2): superseded disabled-M05-button expectation
      await actAs(page, baseURL!, 'p-wang');
      await page.goto(url(lang, 'discover'));
      const list = page.getByTestId('profile-list');
      await expect(list).toHaveAttribute('data-total', '2');
      await expect(list.getByText('小陈')).toBeVisible();
      await expect(list.getByText('小周')).toBeVisible();
      await expect(page.getByTestId('listing-list')).toHaveCount(0);
      await expectNoPrivateText(page);
      await shot(page, info, lang, 'm04-06-c05-directory');
      await page.getByTestId('companion-filters').locator('summary').click();
      await page.getByTestId('filter-activity').selectOption('mahjong');
      await expect(list).toHaveAttribute('data-total', '1');
      await expect(page.locator(`[data-profile="${ZHOU}"]`)).toBeVisible();
      await page.locator(`[data-profile="${ZHOU}"]`).click();
      const detail = page.getByTestId('profile-detail');
      await expect(detail).toHaveAttribute('data-profile', ZHOU);
      await expect(detail.getByTestId('profile-alias')).toHaveText('小周');
      await expect(page.getByTestId('profile-rate')).toHaveText(T(lang, 'comp.rate', { price: T(lang, 'price.yuan', { yuan: '50' }) }));
      await expect(detail.locator('[data-eligibility="simulated_verified"]')).toBeVisible();
      await expectNoPrivateText(page);
      const request = page.getByTestId('profile-request');
      await expect(request).toBeEnabled(); // M05 baseline (B3-D2): superseded disabled-M05-button expectation
      await shot(page, info, lang, 'm04-07-c05-profile');
      const writes: string[] = [];
      page.on('request', (r) => r.method() !== 'GET' && writes.push(`${r.method()} ${r.url()}`));
      await request.evaluate((b) => (b as HTMLButtonElement).click());
      await expect(page.getByTestId('c05-form')).toBeVisible(); // M05 baseline (B3-D2): superseded disabled-M05-button expectation
      await page.waitForTimeout(300);
      expect(writes).toEqual([]);
      // (The open form lists the requester's OWN recipients by name, which is the requester's own
      // data; the profile-privacy scan above, taken before the form opened, is unchanged.)
    });

    test('the companion’s own profile is read-only', async ({ page, baseURL }, info) => {
      await actAs(page, baseURL!, 'p-chen');
      await page.goto(url(lang, 'discover'));
      await page.getByTestId('own-profile-link').click();
      const own = page.getByTestId('own-profile');
      await expect(own).toHaveAttribute('data-profile', CHEN);
      await expect(own.getByTestId('profile-alias')).toHaveText('小陈');
      await expect(own.locator('[data-listing="listed"]')).toHaveText(T(lang, 'listingStatus.listed'));
      await expect(page.getByTestId('own-profile-visibility')).toHaveAttribute('data-visible', 'true');
      await expect(page.getByTestId('own-profile-readonly')).toHaveText(T(lang, 'comp.own.readOnly'));
      await expect(page.locator('main input, main textarea, main select')).toHaveCount(0);
      await expect(page.locator('main button:not([disabled])')).toHaveCount(0);
      await expectNoPrivateText(page);
      await shot(page, info, lang, 'm04-08-own-profile');
    });

    test('basic member, moderator and guest get the locked state and never request discovery data', async ({ page, baseURL }, info) => {
      const calls: string[] = [];
      page.on('request', (r) => /\/api\/(discover|companions)/.test(r.url()) && calls.push(r.url()));
      await page.goto(url(lang, 'discover'));
      await expect(page.getByTestId('discover-locked')).toContainText(T(lang, 'disc.locked.noPersona'));
      for (const persona of ['p-community', 'p-moderator']) {
        await actAs(page, baseURL!, persona);
        await page.goto(url(lang, 'discover'));
        await page.reload();
        await expect(page.getByTestId('discover-locked')).toContainText(T(lang, 'disc.locked.body'));
        if (persona === 'p-community') await shot(page, info, lang, 'm04-09-locked');
      }
      expect(calls).toEqual([]);
      // Direct URLs reveal nothing either (the server refuses; the screen shows the generic state).
      for (const route of [`listing/${REF['o-wang-1']}`, 'listing/l-ffffffffffffffff', `companion/${CHEN}`, 'listing/o-wang-1']) {
        await page.goto(url(lang, route));
        await expect(page.locator('[data-testid="listing-denied"], [data-testid="profile-denied"]')).toBeVisible();
        await expectNoPrivateText(page);
      }
    });

    test('a companion cannot open profiles and a requester cannot open listings, even by direct URL', async ({ page, baseURL }) => {
      await actAs(page, baseURL!, 'p-chen');
      await page.goto(url(lang, `companion/${ZHOU}`));
      await expect(page.getByTestId('profile-denied')).toBeVisible();
      await actAs(page, baseURL!, 'p-wang');
      await page.goto(url(lang, `listing/${REF['o-li-1']}`));
      await expect(page.getByTestId('listing-denied')).toBeVisible();
      await expectNoPrivateText(page);
      // A requester is refused by the companion gate before any lookup (own-side exclusion is
      // covered by the integration tests).
      expect((await page.request.get(`/api/discover/orders/${REF['o-wang-1']}`)).status()).toBe(403);
    });

    test('requester sees the OD-M4-15 visibility indicator on E01 and the order detail', async ({ page, baseURL }, info) => {
      await actAs(page, baseURL!, 'p-wang');
      await page.goto(url(lang, 'orders'));
      const badge = (id: string) => page.locator(`[data-order="${id}"] [data-testid="order-discoverable"]`);
      await expect(badge('o-wang-1')).toHaveAttribute('data-discoverable', 'true');
      await expect(badge('o-wang-1')).toHaveText(T(lang, 'order.discoverable.yes'));
      await expect(badge('o-wang-2')).toHaveAttribute('data-discoverable', 'false');
      await expect(badge('o-wang-3')).toHaveText(T(lang, 'order.discoverable.no'));
      await shot(page, info, lang, 'm04-10-e01-indicator');
      await page.goto(url(lang, 'order/o-wang-1'));
      await expect(page.getByTestId('order-discoverable')).toHaveText(T(lang, 'order.discoverable.yes'));
      // Closing it switches the indicator to the neutral label at once (write response carries it).
      await page.getByTestId('order-close').click();
      await page.getByRole('dialog').getByRole('button', { name: T(lang, 'order.close'), exact: true }).click();
      await expect(page.getByTestId('order-discoverable')).toHaveAttribute('data-discoverable', 'false');
      await expect(page.getByTestId('order-discoverable')).toHaveText(T(lang, 'order.discoverable.no'));
    });

    test('banner, simulated labels and language switch on every M04 screen', async ({ page, baseURL }) => {
      await actAs(page, baseURL!, 'p-chen');
      for (const route of ['discover', `listing/${REF['o-li-3']}`, 'companion-profile']) {
        await page.goto(url(lang, route));
        await expect(page.getByText(T(lang, 'banner.text'))).toBeVisible();
        await expect(page.locator('html')).toHaveAttribute('lang', lang);
        await expect(page.locator('main .sim-badge').first()).toBeVisible();
        await expect(page.getByRole('button', { name: T(lang, 'lang.aria') })).toBeVisible();
      }
      // The page never scrolls sideways (375 px and 1280 px projects).
      for (const route of ['discover', `listing/${REF['o-li-1']}`, 'companion-profile']) {
        await page.goto(url(lang, route));
        await page.waitForLoadState('networkidle');
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
      }
      await actAs(page, baseURL!, 'p-wang');
      await page.goto(url(lang, `companion/${CHEN}`));
      await expect(page.getByTestId('profile-detail')).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    });
  });
}
