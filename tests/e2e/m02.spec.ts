// M02 T7: browser tests for verification status, recipient access, the simulated recipient
// confirmation and the operator checks — both languages, 375 px and 1280 px (projects).
// Each test starts from fixture-v2 on the throwaway e2e database (see fixtures.ts).
import type { Browser, Page, TestInfo } from '@playwright/test';
import type { Locale } from '../../src/client/i18n.ts';
import { expect, LANGS, PASSCODE, T, test, url } from './fixtures.ts';

const shot = (page: Page, info: TestInfo, lang: string, name: string) =>
  page.screenshot({ path: `test-results/screens/${info.project.name}/${lang}-${name}.png`, fullPage: true });

async function loginOperator(page: Page, lang: Locale) {
  await page.goto(url(lang, 'demo'));
  await page.getByLabel(T(lang, 'd00.login.passcode')).fill(PASSCODE);
  await page.getByRole('button', { name: T(lang, 'd00.login.submit') }).click();
  await expect(page.getByText(T(lang, 'd00.pick.title'))).toBeVisible();
}

/** Enters a persona from D00 (the operator must already be logged in on this page). */
async function enterPersona(page: Page, lang: Locale, name: string) {
  await page.goto(url(lang, 'demo'));
  await page.getByRole('button', { name: new RegExp(name) }).click();
  await page.getByRole('button', { name: T(lang, 'd00.pick.enter') }).click();
  await expect(page.getByRole('heading', { name, exact: true })).toBeVisible();
}

/** A separate browser context = a separate server session (another device or browser). */
async function otherDevice(browser: Browser, baseURL: string, lang: Locale, persona: string) {
  const ctx = await browser.newContext({ baseURL, viewport: { width: 375, height: 812 } });
  await ctx.route('**/*', (r) => (['127.0.0.1', 'localhost'].includes(new URL(r.request().url()).hostname) ? r.continue() : r.abort()));
  const page = await ctx.newPage();
  await loginOperator(page, lang);
  await enterPersona(page, lang, persona);
  return { ctx, page };
}

const capRow = (page: Page, cap: string) => page.getByTestId('verification').locator(`[data-cap="${cap}"]`);

for (const lang of LANGS) {
  test.describe(`[${lang}] M02`, () => {
    test('@smoke 李女士 sees 李奶奶 with the seeded authorization label; nothing unauthorized is exposed', async ({ page }, info) => {
      await loginOperator(page, lang);
      await enterPersona(page, lang, '李女士');

      const verification = page.getByTestId('verification');
      await expect(verification.getByText(T(lang, 'sim.badge'))).toBeVisible();
      await expect(verification.locator('[data-check="identity"]')).toContainText(T(lang, 'result.passed'));
      await expect(capRow(page, 'requester')).toContainText(T(lang, 'cap.yes'));
      await expect(capRow(page, 'companion')).toContainText(T(lang, 'cap.no'));

      const item = page.locator('[data-recipient="r-li"]');
      await expect(item).toContainText('李奶奶');
      await expect(item).toContainText(T(lang, 'auth.fixture_seed'));
      await expect(page.locator('[data-recipient="r-wang"]')).toHaveCount(0);
      await shot(page, info, lang, 'm02-01-me-manager');

      await item.click();
      await expect(page.getByTestId('family-detail')).toContainText('李奶奶');
      await expect(page.getByTestId('family-detail')).toContainText('李女士');
      await expect(page.getByTestId('auth-label')).toHaveText(T(lang, 'auth.fixture_seed'));
      await expect(page.getByText(T(lang, 'family.distinct'))).toBeVisible();
      await shot(page, info, lang, 'm02-02-f02');

      // The server sends no evidence references to a persona, and refuses unrelated recipients.
      for (const path of ['/api/me', '/api/me/recipients', '/api/recipients/r-li']) {
        expect(await (await page.request.get(path)).text(), path).not.toMatch(/mock-ev|evidence/);
      }
      expect((await page.request.get('/api/recipients/r-wang')).status()).toBe(404);
      await page.goto(url(lang, 'family/r-wang'));
      await expect(page.getByTestId('family-denied')).toBeVisible();
      await expect(page.getByText('王阿姨')).toHaveCount(0);
    });

    test('@smoke revocation in 受助老人确认（模拟） removes access from an already-open F02', async ({ page, browser, baseURL }, info) => {
      const li = await otherDevice(browser, baseURL!, lang, '李女士');
      try {
        await li.page.goto(url(lang, 'family/r-li'));
        await expect(li.page.getByTestId('family-detail')).toBeVisible();

        await loginOperator(page, lang);
        await page.goto(url(lang, 'ops-confirm'));
        await expect(page.getByText(T(lang, 'confirm.note'))).toBeVisible();
        await expect(page.getByTestId('persona-cleared')).toBeVisible();
        const card = page.locator('[data-auth="ma-li-1"]');
        await expect(card).toContainText(T(lang, 'auth.fixture_seed'));
        await shot(page, info, lang, 'm02-03-confirm');
        await card.getByRole('button', { name: T(lang, 'confirm.revoke') }).click();
        await expect(page.getByText(T(lang, 'confirm.empty'))).toBeVisible();

        // The open screen on the other device refreshes and now shows "no access".
        await expect(li.page.getByTestId('family-denied')).toBeVisible({ timeout: 10_000 });
        await expect(li.page.getByTestId('family-detail')).toHaveCount(0);
        await li.page.goto(url(lang, 'me'));
        await expect(li.page.getByTestId('recipients').getByText(T(lang, 'rcp.empty'))).toBeVisible();
      } finally {
        await li.ctx.close();
      }
    });

    test('a manager request, the second-manager refusal and a demo confirmation', async ({ page }) => {
      await loginOperator(page, lang);
      await page.goto(url(lang, 'ops-confirm'));
      const form = page.locator('form');
      await form.getByRole('combobox').nth(1).selectOption('p-wang');
      await form.getByRole('button', { name: T(lang, 'confirm.request.submit') }).click();
      const pending = page.locator('[data-auth]').filter({ hasText: T(lang, 'confirm.status.pending') });
      await expect(pending).toHaveCount(1);

      // P-05: 李女士 is still active, so confirming 王阿姨 is refused with a friendly message.
      await pending.getByRole('button', { name: T(lang, 'confirm.confirm') }).click();
      await expect(page.getByRole('alert')).toHaveText(T(lang, 'opsErr.active_manager_exists'));

      await page.locator('[data-auth="ma-li-1"]').getByRole('button', { name: T(lang, 'confirm.revoke') }).click();
      await expect(page.locator('[data-auth="ma-li-1"]')).toHaveCount(0);
      await pending.getByRole('button', { name: T(lang, 'confirm.confirm') }).click();
      await expect(page.locator('[data-auth]').filter({ hasText: T(lang, 'auth.demo_simulation') })).toHaveCount(1);

      await enterPersona(page, lang, '王阿姨');
      await expect(page.locator('[data-recipient="r-li"]')).toContainText(T(lang, 'auth.demo_simulation'));
    });

    test('losing requester eligibility removes 李女士’s manager access', async ({ page, browser, baseURL }, info) => {
      const li = await otherDevice(browser, baseURL!, lang, '李女士');
      try {
        await li.page.goto(url(lang, 'family/r-li'));
        await expect(li.page.getByTestId('family-detail')).toBeVisible();

        await loginOperator(page, lang);
        await page.goto(url(lang, 'ops-accounts'));
        await expect(page.getByText(T(lang, 'opsacc.note'))).toBeVisible();
        const account = page.locator('[data-account="p-li-daughter"]');
        await account.getByRole('combobox', { name: `李女士 · ${T(lang, 'check.identity')}` }).selectOption('pending');
        await expect(account.getByRole('status')).toHaveText(T(lang, 'opsacc.saved'));
        await shot(page, info, lang, 'm02-04-ops-accounts');

        await expect(li.page.getByTestId('family-denied')).toBeVisible({ timeout: 10_000 });
        await li.page.goto(url(lang, 'me'));
        await expect(li.page.getByTestId('verification').locator('[data-check="identity"]')).toContainText(T(lang, 'result.pending'));
        await expect(li.page.getByTestId('recipients').getByText(T(lang, 'rcp.empty'))).toBeVisible();
      } finally {
        await li.ctx.close();
      }
    });

    test('小陈 loses companion eligibility when orientation is pending and regains it after reset', async ({ page }, info) => {
      await loginOperator(page, lang);
      await enterPersona(page, lang, '小陈');
      await expect(capRow(page, 'companion')).toContainText(T(lang, 'cap.yes'));

      await page.goto(url(lang, 'ops-accounts'));
      const account = page.locator('[data-account="p-chen"]');
      await account.getByRole('combobox', { name: `小陈 · ${T(lang, 'check.orientation')}` }).selectOption('pending');
      await expect(account.getByRole('status')).toHaveText(T(lang, 'opsacc.saved'));

      await enterPersona(page, lang, '小陈');
      await expect(capRow(page, 'companion')).toContainText(T(lang, 'cap.no'));
      await expect(page.getByTestId('verification').locator('[data-check="orientation"]')).toContainText(T(lang, 'result.pending'));
      await shot(page, info, lang, 'm02-05-me-chen-pending');

      await page.goto(url(lang, 'ops'));
      await page.getByRole('button', { name: T(lang, 'ops.reset') }).click();
      await page.getByRole('dialog').getByRole('textbox').fill(lang === 'en' ? 'RESET' : '重置');
      await page.getByRole('button', { name: T(lang, 'reset.confirm') }).click();
      await expect(page.getByText(T(lang, 'notice.reset'))).toBeVisible();

      await enterPersona(page, lang, '小陈');
      await expect(capRow(page, 'companion')).toContainText(T(lang, 'cap.yes'));
    });

    test('小林 stays social-only and cannot open any recipient', async ({ page }, info) => {
      await loginOperator(page, lang);
      await enterPersona(page, lang, '小林');
      for (const check of ['phone', 'identity', 'student', 'orientation']) {
        await expect(page.getByTestId('verification').locator(`[data-check="${check}"]`)).toContainText(T(lang, 'result.none'));
      }
      await expect(capRow(page, 'social')).toContainText(T(lang, 'cap.yes'));
      await expect(capRow(page, 'requester')).toContainText(T(lang, 'cap.no'));
      await expect(capRow(page, 'companion')).toContainText(T(lang, 'cap.no'));
      await expect(page.getByTestId('recipients').getByText(T(lang, 'rcp.empty'))).toBeVisible();
      await shot(page, info, lang, 'm02-06-me-lin');
      await page.goto(url(lang, 'family/r-li'));
      await expect(page.getByTestId('family-denied')).toBeVisible();
      await expect(page.getByText('李奶奶')).toHaveCount(0);
    });

    test('banner, language switch and title on every new screen', async ({ page }) => {
      await loginOperator(page, lang);
      await enterPersona(page, lang, '李女士');
      for (const route of ['family/r-li', 'ops-accounts', 'ops-confirm']) {
        await page.goto(url(lang, route));
        await expect(page.getByText(T(lang, 'banner.text'))).toBeVisible();
        await expect(page.locator('html')).toHaveAttribute('lang', lang);
        await expect(page).toHaveTitle(T(lang, 'app.title'));
        await expect(page.getByRole('button', { name: T(lang, 'lang.aria') })).toBeVisible();
      }
    });
  });
}
