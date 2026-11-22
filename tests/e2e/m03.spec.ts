// M03 T7: browser tests for E01/E02/order detail and the MOD desk — both languages, 375 px
// and 1280 px (projects). Every test starts from the fixture-v3 baseline on the throwaway
// e2e database (reset before each test, see fixtures.ts). The e2e server's clock is fixed
// to 2026-12-01 10:00 Beijing time (tests/e2e/server.ts; test-only).
import type { Browser, Page, TestInfo } from '@playwright/test';
import type { Locale } from '../../src/client/i18n.ts';
import { expect, LANGS, operatorApi, PASSCODE, T, test, url } from './fixtures.ts';

const shot = (page: Page, info: TestInfo, lang: string, name: string) =>
  page.screenshot({ path: `test-results/screens/${info.project.name}/${lang}-${name}.png`, fullPage: true });

/** Operator login + persona switch through the API in THIS page's session (same cookies). */
async function actAs(page: Page, baseURL: string, personaId: string) {
  // B3-DEC-M03-FLAKE (owner-authorized, 2026-11-22): leave the app first so no in-flight poll that
  // was sent with the pre-login session cookie can answer after the login and replace the new
  // operator cookie (login rotates the session id). Same pattern as the M05 helper; no assertion changed.
  if (page.url() !== 'about:blank') await page.goto('about:blank');
  const headers = { origin: baseURL };
  expect((await page.request.post('/api/ops/login', { data: { passcode: PASSCODE }, headers })).status()).toBe(200);
  expect((await page.request.post('/api/ops/switch', { data: { personaId }, headers })).status()).toBe(200);
}

/** A separate browser context = a separate server session. */
async function otherDevice(browser: Browser, baseURL: string, personaId: string) {
  const ctx = await browser.newContext({ baseURL, viewport: { width: 375, height: 812 } });
  await ctx.route('**/*', (r) => (['127.0.0.1', 'localhost'].includes(new URL(r.request().url()).hostname) ? r.continue() : r.abort()));
  const page = await ctx.newPage();
  await actAs(page, baseURL, personaId);
  return { ctx, page };
}

const btn = (page: Page, name: string) => page.getByRole('button', { name, exact: true });

/** Fills E02 with a complete fixed-time request (the test clock makes 2026-12-12 valid). */
async function fillRequest(page: Page, lang: Locale, o: { category: string; description: string; place?: 'home' | 'public' }) {
  await btn(page, T(lang, `category.${o.category}` as never)).click();
  await btn(page, T(lang, 'duration.minutes', { n: 120 })).click();
  await btn(page, T(lang, 'schedule.fixed')).click();
  await page.getByLabel(T(lang, 'form.date'), { exact: true }).fill('2026-12-12');
  await page.getByLabel(T(lang, 'form.startTime')).selectOption('14:00');
  await page.getByLabel(T(lang, 'form.area')).selectOption('bj-haidian');
  await btn(page, T(lang, `place.${o.place ?? 'public'}` as never)).click();
  await page.getByLabel(T(lang, 'form.price')).fill('80');
  await page.getByLabel(T(lang, 'form.description')).fill(o.description);
}

async function ordersCount(page: Page): Promise<number> {
  return (await (await page.request.get('/api/orders')).json()).length;
}

/** Creates and submits an order through the API as the page's persona; returns its case id. */
async function submitViaApi(page: Page, baseURL: string, fields: Record<string, unknown>) {
  const headers = { origin: baseURL };
  const created = await (
    await page.request.post('/api/orders', {
      headers,
      data: { recipientId: 'r-wang', category: 'chat', duration_min: 60, price_fen: 5000, schedule_kind: 'fixed', fixed_start: '2026-12-12T15:00', place_type: 'public', area_code: 'bj-haidian', ...fields },
    })
  ).json();
  const submitted = await (await page.request.post(`/api/orders/${created.id}/submit`, { headers, data: { expectedRevision: 1 } })).json();
  return { orderId: created.id as string, status: submitted.status as string };
}

for (const lang of LANGS) {
  test.describe(`[${lang}] M03`, () => {
    test('@smoke 王阿姨 sees her entry and publishes a safe Mahjong request', async ({ page, baseURL }, info) => {
      await actAs(page, baseURL!, 'p-wang');
      await page.goto(url(lang, 'me'));
      await expect(page.getByTestId('entry-orders')).toBeVisible();
      await expect(page.getByTestId('entry-mod')).toHaveCount(0);
      await shot(page, info, lang, 'm03-01-me-entry');

      await page.getByTestId('entry-orders').click();
      await expect(page.locator('[data-group="published"] [data-order="o-wang-1"]')).toBeVisible();
      await expect(page.locator('[data-group="held"] [data-order="o-wang-3"]')).toBeVisible();
      await expect(page.locator('[data-group="draft"] [data-order="o-wang-2"]')).toBeVisible();
      await shot(page, info, lang, 'm03-02-orders');

      await page.getByTestId('order-create').click();
      await expect(page.getByTestId('order-form')).toBeVisible();
      await expect(page.getByText(T(lang, 'privacy.area'))).toBeVisible();
      await fillRequest(page, lang, { category: 'mahjong', description: '周六下午一起打麻将' });
      await shot(page, info, lang, 'm03-03-form');
      await page.getByTestId('order-submit').click();

      const detail = page.getByTestId('order-detail');
      await expect(detail.locator('[data-status="published"]')).toBeVisible();
      await expect(page.getByTestId('screening').locator('[data-outcome="pass"]')).toHaveText(T(lang, 'outcome.pass'));
      await expect(detail).toContainText(T(lang, 'category.mahjong'));
      await expect(detail).toContainText('¥80');
      await shot(page, info, lang, 'm03-04-detail-published');
    });

    test('a medication request is held with the right rule label; contact details are refused unsaved', async ({ page, baseURL }, info) => {
      await actAs(page, baseURL!, 'p-wang');
      const before = await ordersCount(page);
      for (const contact of ['电话 13800138000', '微信号abcdef']) {
        await page.goto(url(lang, 'orders/new'));
        await fillRequest(page, lang, { category: 'chat', description: contact });
        await page.getByTestId('order-submit').click();
        await expect(page.getByTestId('form-error')).toHaveText(T(lang, 'form.err.contact'));
        expect(await ordersCount(page)).toBe(before);
      }
      await shot(page, info, lang, 'm03-05-contact-refused');

      await page.goto(url(lang, 'orders/new'));
      await fillRequest(page, lang, { category: 'chat', description: '希望帮忙喂药' });
      await page.getByTestId('order-submit').click();
      await expect(page.getByTestId('order-detail').locator('[data-status="held"]')).toHaveText(T(lang, 'orderStatus.held'));
      await expect(page.getByTestId('rules').locator('[data-rule="R-MED"]')).toHaveText(T(lang, 'rule.R-MED'));
      await expect(page.getByTestId('moderation').locator('[data-mstate="pending_review"]')).toBeVisible();
      await expect(page.getByText(T(lang, 'moderation.prohibitedHint'))).toBeVisible();
      await shot(page, info, lang, 'm03-06-held-medication');
    });

    test('李女士 creates for 李奶奶 only; editing a published request into intimate care holds it at once', async ({ page, baseURL }, info) => {
      await actAs(page, baseURL!, 'p-li-daughter');
      await page.goto(url(lang, 'orders/new'));
      const choices = page.locator('[data-choice^="recipient-"]');
      await expect(choices).toHaveCount(1);
      await expect(choices).toContainText('李奶奶');
      await expect(page.getByText('王阿姨')).toHaveCount(0);
      await fillRequest(page, lang, { category: 'chat', description: '陪妈妈聊聊天', place: 'home' });
      await page.getByTestId('order-submit').click();
      await expect(page.getByTestId('order-detail')).toContainText('李奶奶');
      await expect(page.getByTestId('order-detail').locator('[data-status="published"]')).toBeVisible();

      await page.goto(url(lang, 'orders/o-li-1/edit'));
      await expect(page.getByText(T(lang, 'form.rescreenNote'))).toBeVisible();
      await page.getByLabel(T(lang, 'form.description')).fill('帮忙洗澡');
      await page.getByTestId('order-save-rescreen').click();
      await expect(page.getByTestId('order-detail').locator('[data-status="held"]')).toBeVisible();
      await expect(page.getByTestId('rules').locator('[data-rule="R-INTIMATE"]')).toBeVisible();
      await shot(page, info, lang, 'm03-07-edit-held');
    });

    test('@smoke 赵老师 approves the borderline errand and can only reject the prohibited case', async ({ page, baseURL }, info) => {
      await actAs(page, baseURL!, 'p-moderator');
      await page.goto(url(lang, 'me'));
      await expect(page.getByTestId('entry-mod')).toBeVisible();
      await page.getByTestId('entry-mod').click();
      await expect(page.getByTestId('mod-notice')).toHaveText(T(lang, 'mod.notice'));
      await expect(page.locator('[data-case]')).toHaveCount(2);
      await shot(page, info, lang, 'm03-08-mod-desk');

      // Prohibited: no Approve button; reject with a reason.
      await page.locator('[data-case="mc-li-2"]').click();
      await expect(page.getByTestId('case-detail').locator('[data-severity="prohibited"]')).toHaveText(T(lang, 'severity.prohibited'));
      await expect(page.getByTestId('case-approve')).toHaveCount(0);
      await expect(page.getByText(T(lang, 'mod.prohibitedOnly'))).toBeVisible();
      await expect(page.getByTestId('case-detail')).not.toContainText('李');
      await shot(page, info, lang, 'm03-09-case-prohibited');
      await expect(page.getByTestId('case-reject')).toBeDisabled();
      await page.getByTestId('case-reason').selectOption('out_of_scope_medical');
      await page.getByTestId('case-reject').click();
      await page.getByRole('dialog').getByRole('button', { name: T(lang, 'mod.reject') }).click();
      await expect(page.getByTestId('case-decision')).toContainText(T(lang, 'reason.out_of_scope_medical'));

      // Borderline errand: approve.
      await page.goto(url(lang, 'mod/mc-wang-3'));
      await expect(page.getByTestId('case-approve')).toBeVisible();
      await page.getByTestId('case-approve').click();
      await page.getByRole('dialog').getByRole('button', { name: T(lang, 'mod.approve') }).click();
      await expect(page.getByText(T(lang, 'mod.decided'))).toBeVisible();
      await expect(page.getByTestId('case-no-decision')).toBeVisible();

      // The requesters see the results.
      await actAs(page, baseURL!, 'p-wang');
      await page.goto(url(lang, 'order/o-wang-3'));
      await expect(page.getByTestId('order-detail').locator('[data-status="published"]')).toBeVisible();
      await expect(page.getByTestId('moderation').locator('[data-mstate="approved"]')).toBeVisible();
      await actAs(page, baseURL!, 'p-li-daughter');
      await page.goto(url(lang, 'order/o-li-2'));
      await expect(page.getByTestId('order-detail').locator('[data-status="rejected"]')).toBeVisible();
      await expect(page.getByTestId('moderation').locator('[data-reason="out_of_scope_medical"]')).toBeVisible();
      await shot(page, info, lang, 'm03-10-requester-rejected');
    });

    test('explicit medical accompaniment and off-platform payment are reject-only; a contextual mention is approvable', async ({ page, baseURL }, info) => {
      await actAs(page, baseURL!, 'p-wang');
      for (const description of ['想找人陪同就医', '线下付款，别走平台']) await submitViaApi(page, baseURL!, { description });
      await submitViaApi(page, baseURL!, { category: 'park_walk', description: '医生朋友推荐去公园散步' });
      await actAs(page, baseURL!, 'p-moderator');
      await page.goto(url(lang, 'mod'));
      const prohibited = page.locator('[data-case]').filter({ has: page.locator('[data-severity="prohibited"]') });
      await expect(prohibited).toHaveCount(3); // seeded mc-li-2 + the two new ones
      const ids = await prohibited.evaluateAll((els) => els.map((e) => e.getAttribute('data-case')));
      for (const id of ids) {
        await page.goto(url(lang, `mod/${id}`));
        await expect(page.getByTestId('case-reject')).toBeVisible();
        await expect(page.getByTestId('case-approve')).toHaveCount(0);
      }
      const review = page.locator('[data-case]').filter({ has: page.locator('[data-severity="review"]') });
      await page.goto(url(lang, 'mod'));
      await expect(review).toHaveCount(2); // seeded mc-wang-3 + the doctor mention
      await page.goto(url(lang, 'mod'));
      await page.locator('[data-case]').filter({ hasText: T(lang, 'rule.R-MEDICAL-MENTION') }).click();
      await expect(page.getByTestId('case-approve')).toBeVisible();
      await page.getByTestId('case-approve').click();
      await page.getByRole('dialog').getByRole('button', { name: T(lang, 'mod.approve') }).click();
      await expect(page.getByText(T(lang, 'mod.decided'))).toBeVisible();
      await shot(page, info, lang, 'm03-11-mention-approved');
    });

    test('小林 and 小陈 have no order entry; direct and malformed URLs reveal nothing', async ({ page, baseURL }) => {
      for (const persona of ['p-community', 'p-chen']) {
        await actAs(page, baseURL!, persona);
        await page.goto(url(lang, 'me'));
        await expect(page.getByTestId('verification')).toBeVisible();
        await expect(page.getByTestId('entry-orders')).toHaveCount(0);
        await expect(page.getByTestId('entry-mod')).toHaveCount(0);
        for (const route of ['order/o-li-1', 'order/o-wang-1', 'order/o-does-not-exist', 'order/..%2F..', 'orders/o-li-1/edit']) {
          await page.goto(url(lang, route));
          await expect(page.getByTestId('order-denied')).toBeVisible();
          await expect(page.getByText('李奶奶')).toHaveCount(0);
          await expect(page.getByText('王阿姨')).toHaveCount(0);
        }
        await page.goto(url(lang, 'mod/mc-li-2'));
        await expect(page.getByTestId('mod-denied')).toBeVisible();
        await page.goto(url(lang, 'orders/new'));
        await expect(page.getByTestId('no-recipient')).toBeVisible();
      }
    });

    test('revoking 李女士 removes access from her already-open order screen', async ({ browser, baseURL }) => {
      const li = await otherDevice(browser, baseURL!, 'p-li-daughter');
      try {
        await li.page.goto(url(lang, 'order/o-li-1'));
        await expect(li.page.getByTestId('order-detail')).toContainText('李奶奶');
        const op = await operatorApi(baseURL!);
        expect((await op.post('/api/ops/recipient-confirmation/open', { data: {} })).status()).toBe(200);
        expect((await op.post('/api/ops/recipient-confirmation', { data: { authorizationId: 'ma-li-1', decision: 'revoke' } })).status()).toBe(200);
        await op.dispose();
        await expect(li.page.getByTestId('order-denied')).toBeVisible({ timeout: 10_000 });
        await expect(li.page.getByText('李奶奶')).toHaveCount(0);
        await expect(li.page.getByText(T(lang, 'order.denied.title'))).toBeVisible();
      } finally {
        await li.ctx.close();
      }
    });

    test('a moderator who loses authority loses an already-open case screen', async ({ browser, baseURL }) => {
      const zhao = await otherDevice(browser, baseURL!, 'p-moderator');
      try {
        await zhao.page.goto(url(lang, 'mod/mc-li-2'));
        await expect(zhao.page.getByTestId('case-description')).toBeVisible();
        const op = await operatorApi(baseURL!);
        expect((await op.post('/api/ops/account-status', { data: { personaId: 'p-moderator', status: 'restricted' } })).status()).toBe(200);
        await op.dispose();
        await expect(zhao.page.getByTestId('mod-denied')).toBeVisible({ timeout: 10_000 });
        await expect(zhao.page.getByTestId('case-description')).toHaveCount(0);
      } finally {
        await zhao.ctx.close();
      }
    });

    // Owner review finding (Batch 3): E02 loaded its data once and kept showing it after
    // access was lost. The form now re-checks like the other screens (~3 s, useLive).
    test('revoking 李女士 removes her already-open edit form and its data; her write is refused', async ({ browser, baseURL }) => {
      const li = await otherDevice(browser, baseURL!, 'p-li-daughter');
      try {
        await li.page.goto(url(lang, 'orders/o-li-1/edit'));
        await expect(li.page.getByLabel(T(lang, 'form.description'))).toHaveValue(/老北京/);
        const op = await operatorApi(baseURL!);
        expect((await op.post('/api/ops/recipient-confirmation/open', { data: {} })).status()).toBe(200);
        expect((await op.post('/api/ops/recipient-confirmation', { data: { authorizationId: 'ma-li-1', decision: 'revoke' } })).status()).toBe(200);
        await op.dispose();
        await expect(li.page.getByTestId('order-denied')).toBeVisible({ timeout: 10_000 });
        await expect(li.page.getByTestId('order-form')).toHaveCount(0);
        expect(await li.page.content()).not.toContain('老北京');
        expect(await li.page.content()).not.toContain('李奶奶');
        // The stale session's write is refused like a nonexistent order (no hint, nothing saved).
        const res = await li.page.request.patch('/api/orders/o-li-1', { headers: { origin: baseURL! }, data: { expectedRevision: 1, description: 'x' } });
        expect(res.status()).toBe(404);
      } finally {
        await li.ctx.close();
      }
    });

    test('revoking 李女士 removes 李奶奶 from her already-open new-request form; typed text stays', async ({ browser, baseURL }) => {
      const li = await otherDevice(browser, baseURL!, 'p-li-daughter');
      try {
        await li.page.goto(url(lang, 'orders/new'));
        await expect(li.page.locator('[data-choice="recipient-r-li"]')).toHaveAttribute('aria-pressed', 'true');
        await li.page.getByLabel(T(lang, 'form.description')).fill('还没保存的文字');
        const before = await ordersCount(li.page);
        const op = await operatorApi(baseURL!);
        expect((await op.post('/api/ops/recipient-confirmation/open', { data: {} })).status()).toBe(200);
        expect((await op.post('/api/ops/recipient-confirmation', { data: { authorizationId: 'ma-li-1', decision: 'revoke' } })).status()).toBe(200);
        await op.dispose();
        await expect(li.page.getByTestId('no-recipient')).toBeVisible({ timeout: 10_000 });
        await expect(li.page.locator('[data-choice^="recipient-"]')).toHaveCount(0);
        await expect(li.page.getByText('李奶奶')).toHaveCount(0);
        await expect(li.page.getByLabel(T(lang, 'form.description'))).toHaveValue('还没保存的文字');
        await expect(li.page.getByTestId('order-submit')).toBeDisabled();
        await expect(li.page.getByTestId('order-save-draft')).toBeDisabled();
        expect(before).toBeGreaterThan(0);
        expect(await ordersCount(li.page)).toBe(0); // her orders are hidden too; none was created
      } finally {
        await li.ctx.close();
      }
    });

    test('requester eligibility follows the server on an open edit form; the draft survives', async ({ page, baseURL }) => {
      await actAs(page, baseURL!, 'p-wang');
      await page.goto(url(lang, 'orders/o-wang-1/edit'));
      const desc = page.getByLabel(T(lang, 'form.description'));
      await desc.fill('还没保存：改成周日');
      const op = await operatorApi(baseURL!);
      try {
        expect((await op.post('/api/ops/account-status', { data: { personaId: 'p-wang', status: 'restricted' } })).status()).toBe(200);
        // The server still lets a restricted self-requester read, with can_modify: false.
        await expect(page.getByTestId('order-readonly')).toBeVisible({ timeout: 10_000 });
        await expect(page.getByTestId('order-form')).toHaveCount(0);
        const refused = await page.request.patch('/api/orders/o-wang-1', { headers: { origin: baseURL! }, data: { expectedRevision: 1, description: 'x' } });
        expect(refused.status()).toBe(403);
        expect((await op.post('/api/ops/account-status', { data: { personaId: 'p-wang', status: 'active' } })).status()).toBe(200);
        await expect(page.getByTestId('order-form')).toBeVisible({ timeout: 10_000 });
        await expect(desc).toHaveValue('还没保存：改成周日'); // kept in memory, never replaced by a refresh
        const stored = await (await page.request.get('/api/orders/o-wang-1')).json();
        expect(stored).toMatchObject({ revision: 1, status: 'published', description: '想找年轻人周六上午一起打麻将，聊聊天。' });
      } finally {
        await op.dispose();
      }
    });

    test('a successful refresh keeps unsaved text; a network failure shows a notice and keeps the draft', async ({ page, baseURL }) => {
      await actAs(page, baseURL!, 'p-wang');
      await page.goto(url(lang, 'orders/o-wang-1/edit'));
      const desc = page.getByLabel(T(lang, 'form.description'));
      await expect(desc).toHaveValue(/打麻将/);
      await desc.fill('没保存的新描述');
      const isPoll = (r: { url(): string; request(): { method(): string } }) => r.url().endsWith('/api/orders/o-wang-1') && r.request().method() === 'GET';
      expect((await page.waitForResponse(isPoll, { timeout: 10_000 })).status()).toBe(200);
      await expect(desc).toHaveValue('没保存的新描述');
      await page.route('**/api/orders/o-wang-1', (r) => (r.request().method() === 'GET' ? r.abort() : r.continue()));
      await expect(page.getByTestId('form-offline')).toBeVisible({ timeout: 10_000 });
      await expect(desc).toHaveValue('没保存的新描述');
      await page.unroute('**/api/orders/o-wang-1');
      await expect(page.getByTestId('form-offline')).toHaveCount(0, { timeout: 10_000 });
      await expect(desc).toHaveValue('没保存的新描述');
    });

    test('operator reset returns requests and moderation cases to the fixture-v3 baseline', async ({ page, baseURL }) => {
      await actAs(page, baseURL!, 'p-moderator');
      const headers = { origin: baseURL! };
      expect((await page.request.post('/api/mod/cases/mc-wang-3/decision', { headers, data: { decision: 'approve', reasonCode: 'within_scope', orderRevision: 1 } })).status()).toBe(200);
      await page.goto(url(lang, 'mod'));
      await expect(page.locator('[data-case]')).toHaveCount(1);

      await page.goto(url(lang, 'ops'));
      await page.getByRole('button', { name: T(lang, 'ops.reset') }).click();
      await page.getByRole('dialog').getByRole('textbox').fill(lang === 'en' ? 'RESET' : '重置');
      await page.getByRole('button', { name: T(lang, 'reset.confirm') }).click();
      await expect(page.getByText(T(lang, 'notice.reset'))).toBeVisible();

      await actAs(page, baseURL!, 'p-moderator');
      await page.goto(url(lang, 'mod'));
      await expect(page.locator('[data-case]')).toHaveCount(2);
      await expect(page.locator('[data-recent]')).toHaveCount(0);
      await actAs(page, baseURL!, 'p-wang');
      await page.goto(url(lang, 'orders'));
      await expect(page.locator('[data-group="held"] [data-order="o-wang-3"]')).toBeVisible();
    });

    test('double clicks cannot duplicate a submission or a moderation decision', async ({ page, baseURL }) => {
      await actAs(page, baseURL!, 'p-wang');
      const before = await ordersCount(page);
      await page.goto(url(lang, 'orders/new'));
      await fillRequest(page, lang, { category: 'reading', description: '一起读报纸' });
      await page.getByTestId('order-submit').dblclick();
      await expect(page.getByTestId('order-detail')).toBeVisible();
      expect(await ordersCount(page)).toBe(before + 1);

      await actAs(page, baseURL!, 'p-moderator');
      await page.goto(url(lang, 'mod/mc-wang-3'));
      await page.getByTestId('case-approve').click();
      await page.getByRole('dialog').getByRole('button', { name: T(lang, 'mod.approve') }).dblclick();
      await expect(page.getByText(T(lang, 'mod.decided'))).toBeVisible();
      const q = await (await page.request.get('/api/mod/cases')).json();
      expect(q.recent_decisions).toHaveLength(1);
      await expect(page.getByTestId('case-error')).toHaveCount(0);
    });

    test('switching language keeps an unsaved form; script-like text stays inert', async ({ page, baseURL }, info) => {
      await actAs(page, baseURL!, 'p-wang');
      await page.goto(url(lang, 'orders/new'));
      await btn(page, T(lang, 'category.chat')).click();
      await page.getByLabel(T(lang, 'form.description')).fill('还没保存的说明');
      await page.getByLabel(T(lang, 'form.price')).fill('66');
      const other: Locale = lang === 'en' ? 'zh-CN' : 'en';
      await page.getByRole('button', { name: T(lang, 'lang.aria') }).click();
      await expect(page.locator('html')).toHaveAttribute('lang', other);
      await expect(page.getByLabel(T(other, 'form.description'))).toHaveValue('还没保存的说明');
      await expect(page.getByLabel(T(other, 'form.price'))).toHaveValue('66');
      await expect(btn(page, T(other, 'category.chat'))).toHaveAttribute('aria-pressed', 'true');

      const markup = '<script>window.__m03xss=1</script><img src=x onerror="window.__m03xss=2"><b>粗体</b>';
      const { orderId } = await submitViaApi(page, baseURL!, { description: markup });
      await page.goto(url(lang, `order/${orderId}`));
      await expect(page.getByTestId('order-description')).toHaveText(markup);
      await expect(page.getByTestId('order-description').locator('script, img, b')).toHaveCount(0);
      expect(await page.evaluate(() => (window as unknown as { __m03xss?: number }).__m03xss)).toBeUndefined();
      await shot(page, info, lang, 'm03-12-inert-markup');
    });

    test('banner and simulated labels on every new screen', async ({ page, baseURL }) => {
      await actAs(page, baseURL!, 'p-moderator');
      const screens: [string, string | null][] = [
        ['mod', 'mod-notice'],
        ['mod/mc-li-2', 'mod-notice'],
      ];
      for (const [route, testId] of screens) {
        await page.goto(url(lang, route));
        await expect(page.getByText(T(lang, 'banner.text'))).toBeVisible();
        if (testId) await expect(page.getByTestId(testId)).toBeVisible();
        await expect(page.getByRole('button', { name: T(lang, 'lang.aria') })).toBeVisible();
      }
      await actAs(page, baseURL!, 'p-wang');
      for (const route of ['orders', 'orders/new', 'order/o-wang-1', 'orders/o-wang-1/edit']) {
        await page.goto(url(lang, route));
        await expect(page.getByText(T(lang, 'banner.text'))).toBeVisible();
        await expect(page.getByText(T(lang, 'sim.order')).first()).toBeVisible();
        await expect(page.locator('html')).toHaveAttribute('lang', lang);
        await expect(page).toHaveTitle(T(lang, 'app.title'));
        // No horizontal overflow at this viewport.
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
      }
      await page.goto(url(lang, 'order/o-wang-1'));
      await expect(page.getByText(T(lang, 'screen.note'))).toBeVisible();
    });
  });
}

