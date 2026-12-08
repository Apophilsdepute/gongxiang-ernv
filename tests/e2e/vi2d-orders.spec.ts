// VI-2D Group 1 (AUTH-VI-2D): orders and negotiations. Checks the activity-first order detail (one
// status badge, the labelled budget, the facts), the one-page order form in three titled sections (no
// wizard, nothing stored), the negotiation terms card (the amount labelled latest-proposed or agreed from
// the server's status only), actions only from the server's actions_allowed, a pending state only while
// the real request is pending, one request for a double confirmation, an uncertain outcome never shown as
// agreement and never retried, the companion-side privacy, the proposal rows, keyboard access, reduced
// motion and overflow. Setup uses the accepted HTTP APIs; accepted tests are unchanged (this file is additive).
import type { Page, Route } from '@playwright/test';
import { FIXTURE_ORDER_REFS } from '../../src/domain/fixture.ts';
import type { Locale } from '../../src/client/i18n.ts';
import { expect, LANGS, T, test, url } from './fixtures.ts';
import { actAs, dialogButton, expectNoOverflow, personaApi } from './m07-support.ts';

const REF = FIXTURE_ORDER_REFS as Record<string, string>;

/** 晨光 applies to o-wang-4 (¥60, 90 min); 王阿姨 counters (¥80, 120 min): it now awaits 晨光. */
async function counterSeed(baseURL: string): Promise<string> {
  const chen = await personaApi(baseURL, 'p-chen');
  const wang = await personaApi(baseURL, 'p-wang');
  const c = await chen.post(`/api/discover/orders/${REF['o-wang-4']}/proposals`, { startLocal: '2026-12-20T10:00', durationMin: 90, priceFen: 6000 });
  expect(c.status).toBe(201);
  const id = c.body.proposal_id as string;
  const k = await wang.post(`/api/proposals/${id}/counter`, { expectedRevision: 1, startLocal: '2026-12-20T10:00', durationMin: 120, priceFen: 8000 });
  expect(k.status).toBe(200);
  await chen.dispose();
  await wang.dispose();
  return id;
}

/** Holds matching POSTs BEFORE they reach the server until released; counts them. */
async function hold(page: Page, pattern: string) {
  let release!: () => void;
  const gate = new Promise<void>((r) => (release = r));
  const state = { count: 0 };
  await page.route(pattern, async (route: Route) => {
    if (route.request().method() !== 'POST') return route.continue();
    state.count++;
    await gate;
    await route.continue();
  });
  return { state, release };
}

/** The action buttons rendered in neg-actions, as action names. */
async function renderedActions(page: Page): Promise<string[]> {
  const ids = await page.getByTestId('neg-actions').locator('button').evaluateAll((els) => els.map((e) => e.getAttribute('data-testid') ?? ''));
  return ids.map((id) => id.replace('neg-', '')).sort();
}

for (const lang of LANGS) {
  test.describe(`VI-2D orders and negotiations [${lang}]`, () => {
    test('order detail: activity header, one status badge, the labelled budget and the facts', async ({ page, baseURL }) => {
      await actAs(page, baseURL!, 'p-wang');
      await page.goto(url(lang, 'order/o-wang-1'));
      const d = page.getByTestId('order-detail');
      await expect(d.locator('.vi2d-head h2')).toHaveText(T(lang, 'category.mahjong'));
      await expect(d.locator('[data-status]')).toHaveCount(1);
      await expect(d.locator('[data-status="published"]')).toHaveText(T(lang, 'orderStatus.published'));
      const amount = d.locator('.vi2d-amount');
      await expect(amount.locator('.vi2d-amount-label')).toHaveText(T(lang, 'vi2d.order.budget'));
      await expect(amount.locator('.price-figure')).toHaveText(/^¥\d+$/);
      await expect(amount).toContainText(T(lang, 'price.illustrative'));
      const labels = await d.locator('.vi2d-fact-label').allTextContents();
      expect(labels).toEqual([T(lang, 'order.schedule'), T(lang, 'order.duration'), T(lang, 'order.area'), T(lang, 'order.place'), T(lang, 'order.recipient')]);
      await expect(d.getByRole('group', { name: T(lang, 'vi2d.facts.aria') })).toBeVisible();
      // Decorative icons only: no icon carries text or is exposed.
      for (const svg of await d.locator('svg').all()) await expect(svg).toHaveAttribute('aria-hidden', 'true');
      // The order's own actions are unchanged and come from can_modify.
      await expect(page.getByTestId('order-edit')).toBeVisible();
      await expect(page.getByTestId('order-close')).toHaveClass(/danger-quiet/);
      await expectNoOverflow(page);
    });

    test('a held order keeps its warning badge; the applicants header counts the server list', async ({ page, baseURL }) => {
      await counterSeed(baseURL!);
      await actAs(page, baseURL!, 'p-wang');
      await page.goto(url(lang, 'order/o-wang-3'));
      await expect(page.getByTestId('order-detail').locator('[data-status="held"]')).toHaveClass(/badge warn/);
      await page.goto(url(lang, 'order/o-wang-4'));
      const e03 = page.getByTestId('e03');
      await expect(e03.getByTestId('proposal-card')).toHaveCount(1);
      await expect(e03.locator('h2')).toContainText('(1)');
      const card = e03.getByTestId('proposal-card');
      await expect(card).toHaveAttribute('data-banner', 'awaiting_other');
      await expect(card.locator('.vi2d-pill')).toHaveText(T(lang, 'neg.banner.awaiting_other'));
      await expect(card.locator('.vi2d-proposal-amount small')).toHaveText(T(lang, 'vi2d.amount.latest'));
      await expect(card.locator('.vi2d-proposal-amount strong')).toHaveText(T(lang, 'price.yuan', { yuan: 80 }));
      await expectNoOverflow(page);
    });

    test('the order form is one page with three titled sections; nothing is stored locally', async ({ page, baseURL }) => {
      await actAs(page, baseURL!, 'p-wang');
      await page.goto(url(lang, 'orders/new'));
      const form = page.getByTestId('order-form');
      await expect(form).toBeVisible();
      const steps = await form.locator('h2.vi2d-step').allTextContents();
      expect(steps).toEqual([T(lang, 'vi2d.form.what'), T(lang, 'vi2d.form.when'), T(lang, 'vi2d.form.pay')]);
      // Every section is present at once (no wizard, no step navigation).
      for (const id of ['vi2d-form-what', 'vi2d-form-when', 'vi2d-form-pay']) await expect(page.getByTestId(id)).toBeVisible();
      const what = page.getByTestId('vi2d-form-what');
      await expect(what.locator('legend')).toHaveText([T(lang, 'form.recipient'), T(lang, 'form.category'), T(lang, 'form.description')]);
      await expect(page.getByTestId('vi2d-form-when').locator('legend')).toHaveText([T(lang, 'form.duration'), T(lang, 'form.scheduleKind'), T(lang, 'form.area'), T(lang, 'form.place')]);
      const pay = page.getByTestId('vi2d-form-pay');
      await expect(pay.locator('legend')).toHaveText([T(lang, 'form.price')]);
      await expect(pay.getByTestId('order-submit')).toBeVisible();
      await expect(pay.getByTestId('order-save-draft')).toBeVisible();
      // Keyboard: a category choice is reachable and toggles with the keyboard.
      const chat = page.getByRole('button', { name: T(lang, 'category.chat'), exact: true });
      await chat.focus();
      await page.keyboard.press('Enter');
      await expect(chat).toHaveAttribute('aria-pressed', 'true');
      await page.getByLabel(T(lang, 'form.description')).fill('只是测试');
      expect(await page.evaluate(() => [localStorage.length, sessionStorage.length])).toEqual([0, 0]);
      await expectNoOverflow(page);
    });

    test('negotiation: amount labelled from the server status; actions only from actions_allowed', async ({ page, baseURL }) => {
      const id = await counterSeed(baseURL!);
      // The requester (awaiting the other side): no accept, the latest proposed amount.
      await actAs(page, baseURL!, 'p-wang');
      await page.goto(url(lang, `proposal/${id}`));
      const terms = page.getByTestId('neg-terms');
      await expect(page.getByTestId('neg-banner')).toHaveAttribute('data-banner', 'awaiting_other');
      await expect(terms.locator('.vi2d-amount-label')).toHaveText(T(lang, 'vi2d.amount.latest'));
      await expect(page.getByTestId('neg-price')).toHaveText(T(lang, 'price.yuan', { yuan: 80 }));
      await expect(page.getByTestId('neg-reference')).toHaveText(T(lang, 'neg.ref.requester', { price: 60 }));
      await expect(page.getByTestId('neg-start')).toHaveText('2026-12-20 10:00');
      await expect(page.getByTestId('neg-duration')).toHaveText(T(lang, 'duration.minutes', { n: 120 }));
      // Exactly the server's actions_allowed, no more and no fewer (accept is not offered here).
      const wang = await personaApi(baseURL!, 'p-wang');
      const proj = await wang.get(`/api/proposals/${id}`);
      await wang.dispose();
      expect(proj.body.actions_allowed).not.toContain('accept');
      expect(await renderedActions(page)).toEqual([...(proj.body.actions_allowed as string[])].sort());
      await expect(page.getByTestId('neg-withdraw')).toHaveClass(/danger-quiet/);
      await expectNoOverflow(page);
      // The companion: accept offered; the requester's and elder's details are not shown.
      await actAs(page, baseURL!, 'p-chen');
      await page.goto(url(lang, `proposal/${id}`));
      await expect(page.getByTestId('neg-accept')).toBeVisible();
      await expect(page.getByTestId('neg-companion-privacy')).toHaveText(T(lang, 'neg.companionSide'));
      await expect(page.getByTestId('neg-counterpart')).toHaveCount(0);
      await expect(page.getByTestId('neg-terms')).not.toContainText('王阿姨');
      // Primary action first in the group.
      await expect(page.getByTestId('neg-actions').locator('button').first()).toHaveAttribute('data-testid', 'neg-accept');
      const chen = await personaApi(baseURL!, 'p-chen');
      const cproj = await chen.get(`/api/proposals/${id}`);
      await chen.dispose();
      expect(await renderedActions(page)).toEqual([...(cproj.body.actions_allowed as string[])].sort());
      await page.getByTestId('neg-accept').click();
      await dialogButton(page, T(lang, 'neg.action.accept')).click();
      await expect(page.getByTestId('neg-banner')).toHaveAttribute('data-banner', 'agreed');
      await expect(terms.locator('.vi2d-amount-label')).toHaveText(T(lang, 'vi2d.amount.agreed'));
      await expectNoOverflow(page);
    });

    test('a double confirmation sends one request; agreement is shown only after the server answered', async ({ page, baseURL }) => {
      test.setTimeout(45_000);
      const id = await counterSeed(baseURL!);
      await actAs(page, baseURL!, 'p-chen');
      await page.goto(url(lang, `proposal/${id}`));
      const held = await hold(page, `**/api/proposals/${id}/accept`);
      await page.getByTestId('neg-accept').click();
      const confirm = dialogButton(page, T(lang, 'neg.action.accept'));
      await confirm.click();
      await page.getByRole('dialog').getByRole('button').last().click({ force: true, timeout: 1000 }).catch(() => undefined);
      await expect.poll(() => held.state.count).toBe(1);
      // Still pending (the server has not received it): over more than one ~3 s poll, nothing claims agreement.
      await expect(dialogButton(page, T(lang, 'confirm.pending'))).toBeDisabled();
      await page.waitForTimeout(3500);
      await expect(page.getByTestId('neg-terms').locator('.vi2d-amount-label')).toHaveText(T(lang, 'vi2d.amount.latest'));
      await expect(page.getByTestId('neg-banner')).toHaveAttribute('data-banner', 'awaiting_me');
      held.release();
      await expect(page.getByTestId('neg-banner')).toHaveAttribute('data-banner', 'agreed');
      expect(held.state.count).toBe(1);
    });

    test('an uncertain answer is reconciled, never shown as agreement first and never retried', async ({ page, baseURL }) => {
      const id = await counterSeed(baseURL!);
      await actAs(page, baseURL!, 'p-chen');
      await page.goto(url(lang, `proposal/${id}`));
      let posts = 0;
      // The server never receives the request; the browser sees a gateway error.
      await page.route(`**/api/proposals/${id}/accept`, async (route) => {
        posts++;
        await route.fulfill({ status: 502, body: '' });
      });
      await page.getByTestId('neg-accept').click();
      await dialogButton(page, T(lang, 'neg.action.accept')).click();
      await expect(page.getByTestId('neg-uncertain')).toHaveAttribute('data-state', 'not_applied');
      await expect(page.getByTestId('neg-terms').locator('.vi2d-amount-label')).toHaveText(T(lang, 'vi2d.amount.latest'));
      await expect(page.getByTestId('neg-banner')).toHaveAttribute('data-banner', 'awaiting_me');
      await page.waitForTimeout(500);
      expect(posts).toBe(1);
    });

    test('我的协商: rows show the activity, the labelled amount and the server state', async ({ page, baseURL }) => {
      await counterSeed(baseURL!);
      await actAs(page, baseURL!, 'p-chen');
      await page.goto(url(lang, 'negotiations'));
      const row = page.getByTestId('neg-list-live').getByTestId('proposal-card');
      await expect(row).toHaveCount(1);
      await expect(row.locator('.disc-cat-icon svg')).toHaveAttribute('aria-hidden', 'true');
      await expect(row.locator('.vi2d-pill')).toHaveText(T(lang, 'neg.banner.awaiting_me'));
      await expect(row.locator('.vi2d-proposal-amount small')).toHaveText(T(lang, 'vi2d.amount.latest'));
      // The companion side never names the requester.
      await expect(row).not.toContainText('王阿姨');
      await expectNoOverflow(page);
    });
  });
}

test.describe('VI-2D motion', () => {
  test.use({ reducedMotion: 'reduce' });
  test('reduced motion: the counter form spinner does not spin', async ({ page, baseURL }) => {
    const lang: Locale = 'zh-CN';
    const id = await counterSeed(baseURL!);
    await actAs(page, baseURL!, 'p-chen');
    await page.goto(url(lang, `proposal/${id}`));
    const held = await hold(page, `**/api/proposals/${id}/counter`);
    await page.getByTestId('neg-counter').click();
    await expect(page.getByTestId('neg-counter-form-note')).toHaveText(T(lang, 'neg.form.submitNote'));
    await page.getByTestId('neg-form-price').fill('90');
    await page.getByTestId('neg-counter-form-submit').click();
    const submit = page.getByTestId('neg-counter-form-submit');
    await expect(submit).toHaveAttribute('aria-busy', 'true');
    await expect(submit.locator('.spinner')).toHaveCSS('animation-name', 'none');
    held.release();
    await expect(page.getByTestId('neg-revision')).toHaveText(T(lang, 'neg.terms.revision', { n: 3 }));
    expect(held.state.count).toBe(1);
  });
});
