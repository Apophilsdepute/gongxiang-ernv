// VI-3C (AUTH-VI-3C; VI_3_T0.md §6–§7): the rewards and wardrobe presentation with the approved mascot runtime.
// Checks that every value shown is the server's (balance, growth, level, ladder, worn items), the hero's Greeting
// once per identity and then Idle, Celebrate only after the server's confirmed success for a purchase (never while
// pending, on a refusal, on an uncertain outcome or after an identity change), the delayed Walk while the first read
// is genuinely pending, reduced motion, no mascot for a restricted account or in the wardrobe (D-VI-3C-1), worn
// items as text with no stale display, and a text-only preview that never equips. Points are earned only through
// the accepted RW-B1 schedule (rw-support.ts). Accepted tests are unchanged (this file is additive).
import type { Page } from '@playwright/test';
import { expect, LANGS, operatorApi, T, test, url } from './fixtures.ts';
import { actAs, expectNoOverflow } from './m07-support.ts';
import { secondTab, switchViaUi } from './m08-support.ts';
import { EARNER, earn, rwApi } from './rw-support.ts';
import { LEVEL_NAMES, LEVEL_THRESHOLDS } from '../../src/domain/rewards.ts';

type Lang = (typeof LANGS)[number];
type Me = { balance: number; growth: number; level: number; equipped: Record<string, string>; owned: string[] };

const open = async (page: Page, lang: Lang, section?: string) => {
  await page.goto(url(lang, 'rewards'));
  await expect(page.getByTestId('rw-section-overview')).toBeVisible();
  await expect(page.getByTestId('rw-sync')).toHaveAttribute('data-synced', 'true');
  if (section) await page.getByTestId(`rw-sec-${section}`).click();
};
const nameOf = (lang: Lang, level: number) => (lang === 'en' ? LEVEL_NAMES[level - 1]!.en : LEVEL_NAMES[level - 1]!.zh);
async function serverMe(baseURL: string, persona: string): Promise<Me> {
  const api = await rwApi(baseURL, persona);
  const me = (await api.get('/api/rewards/me')).body as unknown as Me;
  await api.dispose();
  return me;
}
const hero = (page: Page) => page.getByTestId('vi3-hero');
const heroMascot = (page: Page) => hero(page).getByTestId('mascot');

for (const lang of LANGS) {
  test.describe(`VI-3C rewards presentation [${lang}]`, () => {
    test('overview: server values, the level ladder, Greeting once per identity then Idle, decorative, no overflow', async ({ page, baseURL }) => {
      const expected = await earn(baseURL!, EARNER, 2); // 96
      await actAs(page, baseURL!, EARNER);
      await open(page, lang);
      const me = await serverMe(baseURL!, EARNER);
      expect(me.balance).toBe(expected);
      await expect(page.getByTestId('rw-balance')).toHaveText(String(me.balance));
      await expect(page.getByTestId('rw-growth')).toHaveText(String(me.growth));
      await expect(page.getByTestId('vi3-hero-level')).toHaveText(nameOf(lang, me.level));
      const steps = page.getByTestId('vi3-ladder-step');
      await expect(steps).toHaveCount(LEVEL_THRESHOLDS.length);
      for (let i = 0; i < LEVEL_THRESHOLDS.length; i++) {
        await expect(steps.nth(i)).toContainText(nameOf(lang, i + 1));
        await expect(steps.nth(i)).toContainText(T(lang, 'vi3.ladder.min', { n: LEVEL_THRESHOLDS[i]! }));
      }
      await expect(page.locator('[data-testid="vi3-ladder-step"][aria-current="step"]')).toHaveAttribute('data-level', String(me.level));
      await expect(page.getByTestId('vi3-equipped-none')).toHaveText(T(lang, 'vi3.equipped.none'));
      await expect(page.getByTestId('vi3-art-pending')).toHaveText(T(lang, 'vi3.art.pending'));
      // Greeting once for this identity in this page session, ending on the accepted static original.
      await expect(heroMascot(page)).toHaveAttribute('data-animation', 'greeting');
      await expect(heroMascot(page)).toHaveAttribute('aria-hidden', 'true');
      expect(await heroMascot(page).evaluate((el) => getComputedStyle(el).pointerEvents)).toBe('none');
      await expect(heroMascot(page)).toHaveAttribute('data-state', 'done', { timeout: 8000 });
      await expect(page.locator('[data-testid="mascot"][data-state="playing"]')).toHaveCount(0);
      await expectNoOverflow(page);
      // Back to the screen in the same page session: Idle, not Greeting again.
      await page.evaluate(() => (location.hash = '#/me'));
      await expect(page.getByTestId('entry-rewards')).toBeVisible();
      await page.getByTestId('entry-rewards').click();
      await expect(heroMascot(page)).toHaveAttribute('data-animation', 'idle');
      await expect(heroMascot(page)).toHaveAttribute('data-state', 'playing');
      // A reload starts a new page session (nothing was stored).
      await page.reload();
      await expect(heroMascot(page)).toHaveAttribute('data-animation', 'greeting');
    });

    test('purchase: Celebrate only after the confirmed 2xx; never while pending, on a refusal or an uncertain outcome; one request', async ({ page, baseURL }) => {
      await earn(baseURL!, EARNER, 9); // 257
      await actAs(page, baseURL!, EARNER);
      await open(page, lang, 'shop');
      await expect(heroMascot(page)).toHaveAttribute('data-animation', /greeting|idle/);

      // An uncertain outcome (the connection fails): no celebration.
      await page.route('**/api/rewards/shop', (r) => r.abort());
      const coupon = page.locator('[data-testid="rw-shop-item"][data-item="coupon_500"]');
      await coupon.getByTestId('rw-buy').click();
      await expect(page.getByTestId('rw-note')).toHaveAttribute('data-kind', 'error');
      await expect(page.locator('[data-animation="celebrate"]')).toHaveCount(0);
      await page.unroute('**/api/rewards/shop');

      // A refusal from the server: no celebration.
      const viewer = ((await serverMe(baseURL!, EARNER)) as unknown as { viewer: string }).viewer;
      await page.route('**/api/rewards/shop', (r) => r.fulfill({ status: 409, contentType: 'application/json', body: JSON.stringify({ error: 'insufficient_points', viewer }) }));
      await coupon.getByTestId('rw-buy').click();
      await expect(page.getByTestId('rw-note')).toHaveText(T(lang, 'rw.err.insufficient'));
      await expect(page.locator('[data-animation="celebrate"]')).toHaveCount(0);
      await page.unroute('**/api/rewards/shop');

      // The real purchase, held while pending: a double tap sends one request and nothing celebrates before the answer.
      let requests = 0;
      let release!: () => void;
      const held = new Promise<void>((r) => (release = r));
      await page.route('**/api/rewards/shop', async (r) => {
        requests++;
        await held;
        await r.continue().catch(() => {});
      });
      await coupon.getByTestId('rw-buy').dblclick();
      await expect(coupon.getByTestId('rw-buy')).toHaveText(T(lang, 'rw.shop.buying'));
      await page.waitForTimeout(500);
      await expect(page.locator('[data-animation="celebrate"]')).toHaveCount(0);
      release();
      await expect(page.getByTestId('rw-note')).toHaveText(T(lang, 'rw.shop.bought', { item: T(lang, 'rw.item.coupon_500'), n: 250 }));
      await expect(heroMascot(page)).toHaveAttribute('data-animation', 'celebrate');
      expect(requests).toBe(1);
      const me = await serverMe(baseURL!, EARNER);
      expect(me.balance).toBe(7);
      await expect(page.getByTestId('rw-shop-balance')).toHaveText('7');
      // Offscreen it pauses (the accepted safeguard); in view it finishes once on the accepted static ending.
      await heroMascot(page).scrollIntoViewIfNeeded();
      await expect(heroMascot(page)).toHaveAttribute('data-state', 'done', { timeout: 8000 });
      await expectNoOverflow(page);
    });

    test('identity change while a purchase is pending: no celebration, nothing of the old person stays', async ({ page, context, baseURL }) => {
      await earn(baseURL!, EARNER, 9);
      await actAs(page, baseURL!, EARNER);
      await open(page, lang, 'shop');
      let release!: () => void;
      const held = new Promise<void>((r) => (release = r));
      await page.route('**/api/rewards/shop', async (r) => {
        await held;
        await r.continue().catch(() => {});
      });
      await page.locator('[data-testid="rw-shop-item"][data-item="coupon_500"]').getByTestId('rw-buy').click();
      const other = await secondTab(context);
      await switchViaUi(other, lang, /王阿姨/);
      await other.close();
      await page.bringToFront();
      // The new person's own balance from the server (the earning helpers may have given 王阿姨 points), never 小周's.
      const wang = await serverMe(baseURL!, 'p-wang');
      expect(wang.balance).not.toBe(257);
      await expect(page.getByTestId('rw-balance')).toHaveText(String(wang.balance));
      release();
      await page.waitForTimeout(800);
      await expect(page.locator('[data-animation="celebrate"]')).toHaveCount(0);
      await expect(page.getByTestId('rw-note')).toHaveCount(0);
    });

    test('wardrobe: owned, worn and preview kept distinct; the preview never equips; worn items shown as text, never stale', async ({ page, baseURL }) => {
      await earn(baseURL!, EARNER, 9);
      await actAs(page, baseURL!, EARNER);
      await open(page, lang, 'shop');
      await page.locator('[data-testid="rw-shop-item"][data-item="flower"]').getByTestId('rw-buy').click();
      await expect(page.locator('[data-testid="rw-shop-item"][data-item="flower"]').getByTestId('rw-owned')).toBeVisible();
      await page.getByTestId('rw-sec-wardrobe').click();
      // D-VI-3C-1, amended (AUTH-DEMO-FINAL-POLISH): no hero; one large mascot stage that draws only what is worn.
      await expect(page.getByTestId('vi3-hero')).toHaveCount(0);
      const stageMascot = page.getByTestId('rw-stage').getByTestId('mascot');
      await expect(page.getByTestId('mascot')).toHaveCount(1);
      await expect(stageMascot).toHaveAttribute('data-accessories', '');
      const own = page.locator('[data-testid="rw-owned-item"][data-item="flower"]');
      await expect(own.getByTestId('vi3-owned-badge')).toHaveText(T(lang, 'vi3.owned'));
      let equips = 0;
      page.on('request', (r) => r.url().includes('/api/rewards/equip') && equips++);
      await own.getByTestId('vi3-preview-open').click();
      const preview = page.getByTestId('vi3-preview');
      await expect(preview).toHaveAttribute('data-item', 'flower');
      await expect(preview).toContainText(T(lang, 'vi3.preview.badge'));
      await expect(preview).toContainText(T(lang, 'vi3.preview.notWorn', { slot: T(lang, 'rw.slot.hand') }));
      await expect(preview).toContainText(T(lang, 'vi3.preview.onCharacter'));
      await expect(stageMascot).toHaveAttribute('data-accessories', ''); // a preview is never drawn as worn
      await expect(own).toHaveAttribute('data-worn', 'false');
      await page.waitForTimeout(300);
      expect(equips).toBe(0);
      expect((await serverMe(baseURL!, EARNER)).equipped).toEqual({});
      await own.getByTestId('rw-equip').click();
      await expect(own).toHaveAttribute('data-worn', 'true');
      expect(equips).toBe(1);
      await expect(preview).toContainText(T(lang, 'vi3.preview.isWorn', { slot: T(lang, 'rw.slot.hand') }));
      await expect(page.getByTestId('mascot')).toHaveCount(1);
      await expect(stageMascot).toHaveAttribute('data-accessories', 'flower'); // drawn at once after the confirmed equip
      await expectNoOverflow(page);
      // The overview lists the worn item as text from the server's answer; nothing is drawn on the character.
      await page.getByTestId('rw-sec-overview').click();
      await expect(page.getByTestId('vi3-equipped-chip')).toHaveCount(1);
      await expect(page.getByTestId('vi3-equipped-chip')).toHaveAttribute('data-item', 'flower');
      await expect(page.getByTestId('vi3-equipped-chip')).toHaveText(T(lang, 'vi3.equipped.chip', { slot: T(lang, 'rw.slot.hand'), item: T(lang, 'rw.item.flower') }));
      expect((await serverMe(baseURL!, EARNER)).equipped).toEqual({ hand: 'flower' });
      // Removed through the server: the chip goes with the next authoritative answer (no stale worn item).
      const api = await rwApi(baseURL!, EARNER);
      expect((await api.post('/api/rewards/equip', { slot: 'hand', item: null })).status).toBe(200);
      await api.dispose();
      await expect(page.getByTestId('vi3-equipped-none')).toBeVisible({ timeout: 8000 });
      await expect(page.getByTestId('vi3-equipped-chip')).toHaveCount(0);
    });

    test('a restricted account: the values without any mascot', async ({ page, baseURL }) => {
      await earn(baseURL!, EARNER, 0);
      const op = await operatorApi(baseURL!);
      expect((await op.post('/api/ops/account-status', { data: { personaId: EARNER, status: 'restricted' } })).status()).toBe(200);
      await op.dispose();
      await actAs(page, baseURL!, EARNER);
      await open(page, lang);
      await expect(page.getByTestId('rw-balance')).toHaveText('50');
      await page.waitForTimeout(1000);
      await expect(hero(page)).toHaveAttribute('data-mascot', 'false');
      await expect(page.getByTestId('mascot')).toHaveCount(0);
      for (const s of ['shop', 'wallet', 'notices']) {
        await page.getByTestId(`rw-sec-${s}`).click();
        await expect(page.getByTestId('mascot')).toHaveCount(0);
      }
      await expectNoOverflow(page);
    });

    test('loading: Walk only while the first read is genuinely pending beyond 400 ms; none for a fast answer', async ({ page, baseURL }) => {
      await actAs(page, baseURL!, EARNER);
      // Warm the identity's enforcement read first, then hold only the rewards read.
      await open(page, lang);
      await page.goto(url(lang, 'me'));
      let release!: () => void;
      const held = new Promise<void>((r) => (release = r));
      await page.route('**/api/rewards/me', async (r) => {
        await held;
        await r.continue().catch(() => {});
      });
      await page.getByTestId('entry-rewards').click();
      const walk = page.getByTestId('vi3-loading-walk');
      await expect(walk).toBeVisible({ timeout: 4000 });
      await expect(walk.getByTestId('mascot')).toHaveAttribute('data-animation', 'walk');
      await expect(page.getByText(T(lang, 'common.loading'))).toBeVisible();
      release();
      await expect(page.getByTestId('rw-section-overview')).toBeVisible();
      await expect(walk).toHaveCount(0);
      await page.unroute('**/api/rewards/me');
      // A fast answer: no Walk at any point.
      await page.goto(url(lang, 'me'));
      const seen = page.waitForSelector('[data-testid="vi3-loading-walk"]', { timeout: 1500 }).then(
        () => true,
        () => false,
      );
      await page.getByTestId('entry-rewards').click();
      await expect(page.getByTestId('rw-section-overview')).toBeVisible();
      expect(await seen).toBe(false);
    });

    test('reduced motion: the static original in the hero and while loading; no canvas frames', async ({ page, baseURL }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await actAs(page, baseURL!, EARNER);
      await open(page, lang);
      await expect(heroMascot(page)).toHaveAttribute('data-state', 'reduced');
      await expect(heroMascot(page).locator('img.mascot-static')).toBeVisible();
      await expect(heroMascot(page).locator('canvas')).toBeHidden();
      await page.goto(url(lang, 'me'));
      let release!: () => void;
      const held = new Promise<void>((r) => (release = r));
      await page.route('**/api/rewards/me', async (r) => {
        await held;
        await r.continue().catch(() => {});
      });
      await page.getByTestId('entry-rewards').click();
      await expect(page.getByTestId('vi3-loading-walk').getByTestId('mascot')).toHaveAttribute('data-state', 'reduced', { timeout: 4000 });
      release();
      await expect(page.getByTestId('rw-section-overview')).toBeVisible();
    });
  });
}
