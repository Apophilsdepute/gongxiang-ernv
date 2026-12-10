// RW-B2 (AUTH-RW-B2; RW_B2_REPORT.md §0.3): the bilingual rewards client in both languages at 375 px (mobile
// project) and 1280 px (desktop project). Points are earned only through the accepted RW-B1 schedule (rw-support.ts);
// every rewards behaviour is driven through the real UI and checked against the server's own answers.
import { expect, LANGS, T, test, url } from './fixtures.ts';
import { actAs, expectNoOverflow } from './m07-support.ts';
import { secondTab, switchViaUi } from './m08-support.ts';
import { advanceDays, EARNER, earn, rwApi } from './rw-support.ts';
import { COSMETICS, COUPONS, LEVEL_NAMES } from '../../src/domain/rewards.ts';

const open = async (page: import('@playwright/test').Page, lang: (typeof LANGS)[number], section?: string) => {
  await page.goto(url(lang, 'rewards'));
  await expect(page.getByTestId('rw-section-overview')).toBeVisible();
  // The opening sync has completed for this identity.
  await expect(page.getByTestId('rw-sync')).toHaveAttribute('data-synced', 'true');
  if (section) await page.getByTestId(`rw-sec-${section}`).click();
};
const nameOf = (lang: (typeof LANGS)[number], level: number) => (lang === 'en' ? LEVEL_NAMES[level - 1]!.en : LEVEL_NAMES[level - 1]!.zh);

for (const lang of LANGS) {
  test.describe(`[${lang}] RW-B2 rewards`, () => {
    test('@smoke B1 overview: points and growth shown separately, the localized level and progress, the own code, history; empty states before', async ({ page, baseURL }) => {
      await actAs(page, baseURL!, EARNER);
      // Empty state first: nothing earned yet (the seeded activity predates the activation watermark).
      await page.goto(url(lang, 'me'));
      await page.getByTestId('entry-rewards').click();
      await expect(page).toHaveURL(/#\/rewards/);
      await expect(page.getByTestId('rw-sync')).toHaveAttribute('data-synced', 'true');
      await expect(page.getByTestId('rw-balance')).toHaveText('0');
      await expect(page.getByTestId('rw-history-empty')).toBeVisible();
      await expectNoOverflow(page);

      const expected = await earn(baseURL!, EARNER, 2); // 50 + 2 × 23 = 96
      await page.getByTestId('rw-sync').click();
      await expect(page.getByTestId('rw-balance')).toHaveText(String(expected));
      await expect(page.getByTestId('rw-growth')).toHaveText(String(expected));
      const api = await rwApi(baseURL!, EARNER);
      const me = (await api.get('/api/rewards/me')).body as { balance: number; growth: number; level: number; code: string };
      await api.dispose();
      expect(me.balance).toBe(expected);
      await expect(page.getByTestId('rw-level-name')).toHaveText(nameOf(lang, me.level));
      await expect(page.getByTestId('rw-level')).toHaveAttribute('data-level', '1');
      await expect(page.getByTestId('rw-next')).toHaveText(T(lang, 'rw.levelNext', { n: 500 - expected, name: nameOf(lang, 2) }));
      await expect(page.getByTestId('rw-code')).toHaveText(me.code);
      expect(me.code).toMatch(/^[23456789ABCDEFGHJKMNPQRSTUVWXYZ]{10}$/);
      await expect(page.locator('[data-testid="rw-entry"][data-kind="first_post"]')).toHaveCount(1);
      await expect(page.locator('[data-testid="rw-entry"][data-kind="week"]')).toHaveCount(3);
      await expect(page.getByTestId('rw-demo')).toBeVisible();
      await expectNoOverflow(page);
    });

    test('@smoke B2 shop: redeem a ¥5 coupon; points fall, growth stays; the goal is set and cleared; the wallet lists it', async ({ page, baseURL }) => {
      const expected = await earn(baseURL!, EARNER, 9); // 50 + 9 × 23 = 257
      await actAs(page, baseURL!, EARNER);
      await open(page, lang);
      await expect(page.getByTestId('rw-balance')).toHaveText(String(expected));

      // Goal: set the ¥5 coupon as the goal, then clear it.
      await page.getByTestId('rw-goal-select').selectOption('coupon_500');
      await page.getByTestId('rw-goal-save').click();
      await expect(page.getByTestId('rw-goal-item')).toHaveText(T(lang, 'rw.item.coupon_500'));
      await expect(page.getByTestId('rw-goal-progress')).toHaveText(T(lang, 'rw.goal.progress', { have: 250, need: 250 }));
      await page.getByTestId('rw-goal-clear').click();
      await expect(page.getByTestId('rw-goal-none')).toBeVisible();

      await page.getByTestId('rw-sec-shop').click();
      const item = page.locator('[data-testid="rw-shop-item"][data-item="coupon_500"]');
      await expect(item).toHaveAttribute('data-affordable', 'true');
      await expect(page.locator('[data-testid="rw-shop-item"][data-item="coupon_1000"]')).toHaveAttribute('data-affordable', 'false');
      await item.getByTestId('rw-buy').click();
      await expect(page.getByTestId('rw-note')).toHaveText(T(lang, 'rw.shop.bought', { item: T(lang, 'rw.item.coupon_500'), n: 250 }));
      await expect(page.getByTestId('rw-shop-balance')).toHaveText(String(expected - 250));
      // Now nothing else is affordable (the insufficient-points state).
      await expect(item.getByTestId('rw-buy')).toBeDisabled();
      await expect(item.getByTestId('rw-buy')).toHaveText(T(lang, 'rw.shop.short'));

      await page.getByTestId('rw-sec-overview').click();
      await expect(page.getByTestId('rw-balance')).toHaveText(String(expected - 250));
      await expect(page.getByTestId('rw-growth')).toHaveText(String(expected));
      await expect(page.locator('[data-testid="rw-entry"][data-kind="shop_coupon"]')).toHaveCount(1);

      await page.getByTestId('rw-sec-wallet').click();
      await expect(page.getByTestId('rw-coupon')).toHaveCount(1);
      await expect(page.getByTestId('rw-coupon')).toHaveAttribute('data-status', 'available');
      await expect(page.getByTestId('rw-suggest-coupon')).toBeVisible();
      await expectNoOverflow(page);

      const api = await rwApi(baseURL!, EARNER);
      const me = (await api.get('/api/rewards/me')).body as { balance: number; growth: number; coupons: unknown[] };
      await api.dispose();
      expect(me).toMatchObject({ balance: expected - 250, growth: expected });
      expect(me.coupons).toHaveLength(1);
    });

    test('B3 insufficient points and empty states: nothing is affordable at 0; wallet, wardrobe and notices are empty', async ({ page, baseURL }) => {
      await actAs(page, baseURL!, EARNER);
      await open(page, lang, 'shop');
      await expect(page.getByTestId('rw-shop-balance')).toHaveText('0');
      await expect(page.getByTestId('rw-buy')).toHaveCount(COUPONS.length + COSMETICS.length); // never vacuous (review F5)
      for (const b of await page.getByTestId('rw-buy').all()) {
        await expect(b).toBeDisabled();
        await expect(b).toHaveText(T(lang, 'rw.shop.short'));
      }
      await page.getByTestId('rw-sec-wallet').click();
      await expect(page.getByTestId('rw-wallet-empty')).toBeVisible();
      await expect(page.getByTestId('rw-suggest-none')).toBeVisible();
      await page.getByTestId('rw-sec-wardrobe').click();
      await expect(page.getByTestId('rw-owned-empty')).toBeVisible();
      await expect(page.locator('[data-testid="rw-exclusive"][data-unlocked="false"]')).toHaveCount(2);
      await page.getByTestId('rw-sec-notices').click();
      await expect(page.getByTestId('rw-notices-empty')).toBeVisible();
      await expectNoOverflow(page);
      // The server refuses an unaffordable purchase with no write (the backend stays authoritative).
      const api = await rwApi(baseURL!, EARNER);
      const r = await api.post('/api/rewards/shop', { client_id: '11111111-1111-4111-8111-111111111111', item: 'coupon_500' });
      expect(r.status).toBe(409);
      expect(r.body.error).toBe('insufficient_points');
      const me = (await api.get('/api/rewards/me')).body as { balance: number; coupons: unknown[]; journal: unknown[] };
      expect([me.balance, me.coupons.length, me.journal.length]).toEqual([0, 0, 0]); // nothing was written
      await api.dispose();
    });

    test('B4 wallet: the suggestion is informational and can be turned off; a coupon expires on the demo clock and is never suggested', async ({ page, baseURL }) => {
      await earn(baseURL!, EARNER, 9);
      await actAs(page, baseURL!, EARNER);
      await open(page, lang, 'shop');
      await page.locator('[data-testid="rw-shop-item"][data-item="coupon_500"]').getByTestId('rw-buy').click();
      await expect(page.getByTestId('rw-note')).toHaveAttribute('data-kind', 'ok');
      await page.getByTestId('rw-sec-wallet').click();
      await expect(page.getByTestId('rw-suggest-coupon')).toBeVisible();
      // A wallet suggestion with its minimum-spend condition, never presented as a guaranteed checkout discount (§B).
      await expect(page.getByTestId('rw-suggest-coupon')).toContainText(lang === 'en' ? 'minimum spend of ¥5' : '满 ¥5 可用');
      await expect(page.getByTestId('rw-suggest-coupon')).toContainText(lang === 'en' ? 'not a guaranteed checkout discount' : '不保证结账时的实际优惠');
      await expect(page.getByTestId('rw-suggest-coupon')).toHaveAttribute('data-id', (await page.getByTestId('rw-coupon').getAttribute('data-id'))!);
      await expect(page.getByTestId('rw-suggest')).toContainText(T(lang, 'rw.suggest.info'));
      await page.getByTestId('rw-suggest-toggle').click();
      await expect(page.getByTestId('rw-suggest-off')).toBeVisible();
      await expect(page.getByTestId('rw-suggest-coupon')).toHaveCount(0);
      await page.getByTestId('rw-suggest-toggle').click();
      await expect(page.getByTestId('rw-suggest-coupon')).toBeVisible();

      await advanceDays(baseURL!, 91); // past the 90-day validity on the demo clock
      await page.getByTestId('rw-sync').click();
      await expect(page.getByTestId('rw-coupon')).toHaveAttribute('data-status', 'expired');
      await expect(page.getByTestId('rw-coupon-status')).toHaveText(T(lang, 'rw.coupon.expired'));
      await expect(page.getByTestId('rw-suggest-none')).toBeVisible();
      await expectNoOverflow(page);
    });

    test('B5 wardrobe: redeem a placeholder item, wear it, take it off; level exclusives stay locked', async ({ page, baseURL }) => {
      await earn(baseURL!, EARNER, 7); // 50 + 7 × 23 = 211
      await actAs(page, baseURL!, EARNER);
      await open(page, lang, 'shop');
      const flower = page.locator('[data-testid="rw-shop-item"][data-item="flower"]');
      await flower.getByTestId('rw-buy').click();
      await expect(flower.getByTestId('rw-owned')).toBeVisible();
      await page.getByTestId('rw-sec-wardrobe').click();
      const own = page.locator('[data-testid="rw-owned-item"][data-item="flower"]');
      await own.getByTestId('rw-equip').click();
      await expect(own).toHaveAttribute('data-worn', 'true');
      await expect(page.locator('[data-testid="rw-slot"][data-slot="hand"]')).toHaveAttribute('data-item', 'flower');
      await expect(page.getByTestId('rw-slots')).toContainText(T(lang, 'rw.wear.placeholderNote'));
      await page.locator('[data-testid="rw-slot"][data-slot="hand"]').getByTestId('rw-unequip').click();
      await expect(page.locator('[data-testid="rw-slot"][data-slot="hand"]')).toHaveAttribute('data-item', '');
      await expect(page.locator('[data-testid="rw-exclusive"][data-unlocked="false"]')).toHaveCount(2);
      // D-VI-3C-1, amended (AUTH-DEMO-FINAL-POLISH): only the approved mascot and item illustrations, all loaded;
      // nothing is drawn as worn once the flower is taken off.
      const srcs = await page.locator('img').evaluateAll((els) => els.map((e) => [(e as HTMLImageElement).getAttribute('src') ?? '', (e as HTMLImageElement).complete && (e as HTMLImageElement).naturalWidth > 0] as const));
      for (const [src] of srcs) expect(src).toMatch(/\/(tortue_[a-z0-9_]+|flower|scarf|cap|shell|lv5-medal|lv7-hat)(-[\w-]+)?\.webp$/);
      await expect(page.getByTestId('rw-stage').getByTestId('mascot')).toHaveAttribute('data-accessories', '');
      await expectNoOverflow(page);
    });

    test('B6 social badge: the localized level name next to the author; hidden at once when the owner hides it', async ({ page, baseURL }) => {
      await earn(baseURL!, EARNER, 0);
      const zhou = await rwApi(baseURL!, EARNER);
      const viewer = ((await zhou.get('/api/messages/summary')).body as { viewer: string }).viewer;
      await zhou.dispose();
      await actAs(page, baseURL!, 'p-wang');
      await page.goto(url(lang, 'community'));
      const card = page.locator('[data-testid="post-card"]').filter({ has: page.locator(`a[href="#/member/${viewer}"]`) }).first();
      await expect(card.getByTestId('level-badge')).toHaveText(nameOf(lang, 1));
      await expectNoOverflow(page);

      await actAs(page, baseURL!, EARNER);
      await open(page, lang);
      await expect(page.getByTestId('rw-badge')).toHaveAttribute('data-visible', 'true');
      await page.getByTestId('rw-badge-toggle').click();
      await expect(page.getByTestId('rw-badge')).toHaveAttribute('data-visible', 'false');

      await actAs(page, baseURL!, 'p-wang');
      await page.goto(url(lang, 'community'));
      await expect(card).toBeVisible();
      await expect(card.getByTestId('level-badge')).toHaveCount(0);
    });

    test('B7 notices: the rewards category with its unread count, opened from the notification centre; mark all read', async ({ page, baseURL }) => {
      await earn(baseURL!, EARNER, 1); // first_post, week, comment, week: 4 entries
      await actAs(page, baseURL!, EARNER);
      await open(page, lang);
      await expect(page.getByTestId('rw-unread-count')).toHaveText(' 4');
      await page.goto(url(lang, 'notifications'));
      await expect(page.getByTestId('center-cat-rewards')).toBeDisabled(); // the accepted M09 assertion stays true
      await expect(page.getByTestId('rw-center-count')).toHaveText('4');
      await page.getByTestId('rw-center-link').click();
      await expect(page).toHaveURL(/#\/rewards-notices/);
      await expect(page.locator('[data-testid="rw-notice"][data-read="false"]')).toHaveCount(4);
      await page.getByTestId('rw-read-all').click();
      await expect(page.locator('[data-testid="rw-notice"][data-read="false"]')).toHaveCount(0);
      await expect(page.getByTestId('rw-unread-count')).toHaveCount(0);
      await page.goto(url(lang, 'notifications'));
      await expect(page.getByTestId('rw-center-count')).toHaveCount(0);
      await expectNoOverflow(page);
    });

    test('B8 identity change: another tab switches the person; the old person’s code and balance never stay on screen', async ({ page, context, baseURL }) => {
      await earn(baseURL!, EARNER, 0);
      await actAs(page, baseURL!, EARNER);
      await open(page, lang);
      const zhouCode = (await page.getByTestId('rw-code').textContent())!;
      expect(zhouCode).toMatch(/^[A-Z2-9]{10}$/);
      const other = await secondTab(context);
      await switchViaUi(other, lang, /王阿姨/);
      await other.close();
      await page.bringToFront();
      // The screen is discarded for the old identity, then shows only the new person's own data.
      await expect(page.getByTestId('rw-balance')).toHaveText('0');
      await expect(page.getByTestId('rw-code').or(page.getByTestId('rw-code-none'))).toBeVisible(); // the code card rendered (review F5)
      await expect(page.getByTestId('rw-code')).not.toHaveText(zhouCode);
      await expect(page.getByText(zhouCode)).toHaveCount(0);
    });
  });
}
