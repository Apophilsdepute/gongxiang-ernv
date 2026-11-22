// M05 Batch 3 T6: browser tests for C04, the C05 direct request, E03, the negotiation screen and
// 我的协商 — both languages, 375 px and 1280 px (projects). Every test starts from the fixture-v5
// baseline on the throwaway e2e database (reset before each test, fixtures.ts). The e2e server's
// clock is fixed to 2026-12-01 10:00 Beijing time (tests/e2e/server.ts; test-only).
// Uncertain writes are simulated ONLY with Playwright route interception against this disposable
// server (B3-D3): the real server commits, then the browser receives a 500 or no response.
import type { Browser, Page, Route, TestInfo } from '@playwright/test';
import { FIXTURE_ORDER_REFS } from '../../src/domain/fixture.ts';
import { PERSONAS } from '../../src/domain/personas.ts';
import { expect, LANGS, operatorApi, PASSCODE, T, test, url } from './fixtures.ts';

const shot = (page: Page, info: TestInfo, lang: string, name: string) =>
  page.screenshot({ path: `test-results/screens/${info.project.name}/${lang}-${name}.png`, fullPage: true });
const REF = FIXTURE_ORDER_REFS as Record<string, string>;
const ZHOU = 'cp-b40d6a1e93f7c285';
/** Every stored order description and every private persona name / bio (never on companion screens). */
const ORDER_TEXT = [
  '想找年轻人周六上午一起打麻将，聊聊天。',
  '妈妈喜欢聊老北京的故事，希望有人下午来家里陪她聊天。',
  '想找年轻人一起读报纸，聊聊每天的新闻。',
  '天气好的时候想在公园里慢慢散步，聊聊天。',
  '想学用手机拍照，再学会发语音消息。',
];
const COMPANION_FORBIDDEN = [...ORDER_TEXT, ...PERSONAS.map((p) => p.display_name), ...PERSONAS.map((p) => p.bio)];

async function actAs(page: Page, baseURL: string, personaId: string) {
  if (page.url() !== 'about:blank') await page.goto('about:blank');
  const headers = { origin: baseURL };
  expect((await page.request.post('/api/ops/login', { data: { passcode: PASSCODE }, headers })).status()).toBe(200);
  expect((await page.request.post('/api/ops/switch', { data: { personaId }, headers })).status()).toBe(200);
}
async function otherDevice(browser: Browser, baseURL: string, personaId: string, width = 375) {
  const ctx = await browser.newContext({ baseURL, viewport: { width, height: 812 } });
  await ctx.route('**/*', (r) => (['127.0.0.1', 'localhost'].includes(new URL(r.request().url()).hostname) ? r.continue() : r.abort()));
  const page = await ctx.newPage();
  await actAs(page, baseURL, personaId);
  return { ctx, page };
}
/** A write by another persona through the API (used for the counterparty's moves). */
async function apiAs(browser: Browser, baseURL: string, personaId: string) {
  const d = await otherDevice(browser, baseURL, personaId);
  const post = async (path: string, data: unknown) => {
    const res = await d.page.request.post(path, { data, headers: { origin: baseURL } });
    return { status: res.status(), body: await res.json() };
  };
  return { ...d, post };
}
const mainText = (page: Page) => page.locator('main').innerText();
async function expectCompanionPrivacy(page: Page) {
  const text = await mainText(page);
  for (const s of COMPANION_FORBIDDEN) expect(text, s).not.toContain(s);
  expect(text).not.toMatch(/\b(o|r|p)-[a-z]+-\d\b/);
}
const confirmDialog = (page: Page, label: string) => page.getByRole('dialog').getByRole('button', { name: label });
const proposalIdOf = (page: Page) => new URL(page.url()).hash.replace('#/proposal/', '');

/** Path A through the UI: open C03 for a ref and submit C04. Returns the new proposal id. */
async function applyViaUi(page: Page, lang: (typeof LANGS)[number], ref: string, opts: { date?: string; time?: string; price?: number } = {}) {
  await page.goto(url(lang, `listing/${ref}`));
  await page.getByTestId('listing-apply').click();
  await expect(page.getByTestId('c04-form')).toBeVisible();
  if (opts.date) await page.getByTestId('c04-date').selectOption(opts.date);
  if (opts.time) await page.getByTestId('c04-time').selectOption(opts.time);
  if (opts.price !== undefined) await page.getByTestId('neg-form-price').fill(String(opts.price));
  await expect(page.getByTestId('c04-form-note')).toHaveText(T(lang, 'neg.form.submitNote'));
  await page.getByTestId('c04-form-submit').click();
  await expect(page).toHaveURL(/#\/proposal\/ng-[0-9a-f]{16}$/);
  return proposalIdOf(page);
}

for (const lang of LANGS) {
  test.describe(`[${lang}] M05`, () => {
    test('@smoke AT-07 Path A: apply at ¥80, counter to ¥100, the requester accepts the identical revision', async ({ page, baseURL, browser }, info) => {
      await actAs(page, baseURL!, 'p-zhou');
      await page.goto(url(lang, 'discover'));
      await page.locator(`[data-ref="${REF['o-wang-1']}"]`).first().click();
      await page.getByTestId('listing-apply').click();
      await expect(page.getByTestId('c04-fixed')).toContainText('2026-12-19 10:00');
      await expect(page.getByTestId('neg-form-price')).toHaveValue('80');
      await shot(page, info, lang, 'm05-01-c04-apply');
      await page.getByTestId('c04-form-submit').click();
      await expect(page).toHaveURL(/#\/proposal\/ng-/);
      await expect(page.getByTestId('neg-banner')).toHaveAttribute('data-banner', 'awaiting_other');
      await expect(page.getByTestId('neg-price')).toHaveText(T(lang, 'price.yuan', { yuan: 80 }));
      await expectCompanionPrivacy(page);

      await page.getByTestId('neg-counter').click();
      await page.getByTestId('neg-form-price').fill('100');
      await page.getByTestId('neg-counter-form-submit').click();
      await expect(page.getByTestId('neg-revision')).toHaveText(T(lang, 'neg.terms.revision', { n: 2 }));
      await expect(page.getByTestId('neg-price')).toHaveText(T(lang, 'price.yuan', { yuan: 100 }));
      const id = proposalIdOf(page);

      const wang = await otherDevice(browser, baseURL!, 'p-wang', info.project.name === 'desktop' ? 1280 : 375);
      await wang.page.goto(url(lang, 'order/o-wang-1'));
      const e03 = wang.page.getByTestId('e03');
      await expect(e03.locator(`[data-proposal="${id}"]`)).toBeVisible();
      await expect(e03).toContainText('星河同学');
      await shot(wang.page, info, lang, 'm05-02-e03-applicants');
      await e03.locator(`[data-proposal="${id}"]`).click();
      await expect(wang.page.getByTestId('neg-banner')).toHaveAttribute('data-banner', 'awaiting_me');
      await expect(wang.page.getByTestId('neg-counterpart')).toContainText('星河同学');
      await wang.page.getByTestId('neg-accept').click();
      await confirmDialog(wang.page, T(lang, 'neg.action.accept')).click();
      await expect(wang.page.getByTestId('neg-banner')).toHaveAttribute('data-banner', 'agreed');
      await expect(wang.page.getByTestId('neg-banner')).toHaveText(T(lang, 'neg.banner.agreed'));
      await shot(wang.page, info, lang, 'm05-03-agreed-requester');

      await page.reload();
      await expect(page.getByTestId('neg-banner')).toHaveAttribute('data-banner', 'agreed');
      await expect(page.getByTestId('neg-price')).toHaveText(T(lang, 'price.yuan', { yuan: 100 }));
      await expect(page.locator('[data-testid="neg-rev"][data-rev="2"] [data-testid="neg-rev-accepted"]')).toContainText(T(lang, 'neg.party.requester'));
      await expect(page.locator('[data-testid="neg-rev"][data-rev="1"] [data-testid="neg-rev-accepted"]')).not.toContainText(T(lang, 'neg.party.requester'));
      // B3-IC4: agreement is not a booking; the M06 steps are genuinely disabled.
      for (const s of ['m06-consent', 'm06-payment', 'm06-confirm', 'm06-address']) await expect(page.getByTestId(s)).toBeDisabled();
      await expectCompanionPrivacy(page);
      await shot(page, info, lang, 'm05-04-agreed-companion');
      await wang.ctx.close();
    });

    test('Path B convergence: a direct request to 星河同学, accepted by the companion, gives the same agreed summary', async ({ page, baseURL, browser }, info) => {
      await actAs(page, baseURL!, 'p-wang');
      await page.goto(url(lang, `companion/${ZHOU}`));
      await page.getByTestId('profile-request').click();
      await page.getByTestId('c05-category').selectOption('mahjong');
      await page.getByTestId('c05-area').selectOption('bj-chaoyang');
      await page.getByTestId('c05-date').fill('2026-12-19');
      await page.getByTestId('neg-form-duration').selectOption('120');
      await page.getByTestId('c05-time').selectOption('14:00');
      await expect(page.getByTestId('neg-form-price')).toHaveValue('100'); // rate ¥50/h × 2 h
      await shot(page, info, lang, 'm05-05-c05-request');
      await page.getByTestId('c05-form-submit').click();
      await expect(page).toHaveURL(/#\/proposal\/ng-/);
      const id = proposalIdOf(page);
      await expect(page.getByTestId('neg-reference')).toHaveText(T(lang, 'neg.ref.companion', { price: 50 }));

      const zhou = await otherDevice(browser, baseURL!, 'p-zhou');
      await zhou.page.goto(url(lang, 'negotiations'));
      await zhou.page.locator(`[data-proposal="${id}"]`).click();
      await expect(zhou.page.getByTestId('neg-banner')).toHaveAttribute('data-banner', 'awaiting_me');
      await zhou.page.getByTestId('neg-accept').click();
      await confirmDialog(zhou.page, T(lang, 'neg.action.accept')).click();
      await expect(zhou.page.getByTestId('neg-banner')).toHaveAttribute('data-banner', 'agreed');
      await expectCompanionPrivacy(zhou.page);
      await page.reload();
      await expect(page.getByTestId('neg-banner')).toHaveAttribute('data-banner', 'agreed');
      for (const s of ['m06-consent', 'm06-payment', 'm06-confirm', 'm06-address']) await expect(page.getByTestId(s)).toBeDisabled();
      await zhou.ctx.close();
    });

    test('P-07 and stale revision: a new start time reopens the agreement; an accept of the old revision is refused and reloads', async ({ page, baseURL, browser }, info) => {
      await actAs(page, baseURL!, 'p-chen');
      const id = await applyViaUi(page, lang, REF['o-li-1']!, { date: '2026-12-21', time: '14:30' });
      const li = await apiAs(browser, baseURL!, 'p-li-daughter');
      expect((await li.post(`/api/proposals/${id}/accept`, { expectedRevision: 1 })).status).toBe(200);
      await page.reload();
      await expect(page.getByTestId('neg-banner')).toHaveAttribute('data-banner', 'agreed');

      // 李女士 opens the agreed proposal, then her screen is held on revision 1 (stale) until she acts.
      await li.page.goto(url(lang, `proposal/${id}`));
      await expect(li.page.getByTestId('neg-banner')).toHaveAttribute('data-banner', 'agreed');
      let stale: string | null = await (await li.page.request.get(`/api/proposals/${id}`)).text();
      await li.page.route(`**/api/proposals/${id}`, (r: Route) =>
        r.request().method() === 'GET' && stale !== null ? r.fulfill({ status: 200, contentType: 'application/json', body: stale }) : r.continue(),
      );

      await page.getByTestId('neg-counter').click();
      await page.getByTestId('neg-form-time').selectOption('15:00');
      await page.getByTestId('neg-counter-form-submit').click();
      await expect(page.getByTestId('neg-banner')).toHaveAttribute('data-banner', 'reopened');
      await expect(page.getByTestId('neg-banner')).toHaveText(T(lang, 'neg.banner.reopened'));
      await expect(page.getByTestId('neg-start')).toHaveText('2026-12-21 15:00');
      await expect(page.getByTestId('neg-rev-superseded')).toHaveText(T(lang, 'neg.timeline.superseded'));
      await shot(page, info, lang, 'm05-06-reopened-companion');

      // Her stale screen offers "propose new terms"; she proposes 16:00 on revision 1 → 409 stale.
      li.page.on('request', (r) => {
        if (r.method() === 'POST') stale = null; // fresh reads from now on
      });
      await li.page.getByTestId('neg-counter').click();
      await li.page.getByTestId('neg-form-time').selectOption('16:00');
      await li.page.getByTestId('neg-counter-form-submit').click();
      await expect(li.page.getByTestId('neg-error')).toHaveText(T(lang, 'neg.err.stale'));
      await expect(li.page.getByTestId('neg-banner')).toHaveAttribute('data-banner', 'reopened');
      await expect(li.page.getByTestId('neg-start')).toHaveText('2026-12-21 15:00');
      await shot(li.page, info, lang, 'm05-07-stale-refused');
      await li.ctx.close();
    });

    test('reservation: an agreed order disappears from discovery; the companion is sent to the negotiation, not to C03; withdrawal re-lists', async ({ page, baseURL, browser }, info) => {
      await actAs(page, baseURL!, 'p-chen');
      const id = await applyViaUi(page, lang, REF['o-li-1']!, { date: '2026-12-21', time: '14:30' });
      const li = await apiAs(browser, baseURL!, 'p-li-daughter');
      expect((await li.post(`/api/proposals/${id}/accept`, { expectedRevision: 1 })).status).toBe(200);
      // No link from the negotiation to C03 (B3-IC2).
      await page.reload();
      await expect(page.getByTestId('neg-banner')).toHaveAttribute('data-banner', 'agreed');
      await expect(page.locator('main a[href*="#/listing/"]')).toHaveCount(0);
      // C03 is unavailable; the companion is offered his own negotiation instead.
      await page.goto(url(lang, `listing/${REF['o-li-1']}`));
      await expect(page.getByTestId('listing-denied')).toBeVisible();
      await page.getByTestId('listing-own-negotiation').click();
      await expect(page).toHaveURL(new RegExp(`#/proposal/${id}$`));
      await shot(page, info, lang, 'm05-08-reserved-redirect');

      const zhou = await otherDevice(browser, baseURL!, 'p-zhou');
      await zhou.page.goto(url(lang, 'discover'));
      await expect(zhou.page.getByTestId('listing-list')).toHaveAttribute('data-total', '4');
      await expect(zhou.page.locator(`[data-ref="${REF['o-li-1']}"]`)).toHaveCount(0);
      // Another companion is told nothing about the negotiation.
      await zhou.page.goto(url(lang, `listing/${REF['o-li-1']}`));
      await expect(zhou.page.getByTestId('listing-denied')).toBeVisible();
      await expect(zhou.page.getByTestId('listing-own-negotiation')).toHaveCount(0);

      expect((await li.post(`/api/proposals/${id}/withdraw`, { expectedRevision: 1 })).status).toBe(200);
      await zhou.page.goto(url(lang, 'discover'));
      await expect(zhou.page.getByTestId('listing-list')).toHaveAttribute('data-total', '5');
      await zhou.ctx.close();
      await li.ctx.close();
    });

    test('revocation: a revoked manager loses the screen for good; the companion sees a blocked state with exit only', async ({ page, baseURL, browser }, info) => {
      await actAs(page, baseURL!, 'p-chen');
      const id = await applyViaUi(page, lang, REF['o-li-1']!, { date: '2026-12-21', time: '14:30' });
      const li = await otherDevice(browser, baseURL!, 'p-li-daughter');
      await li.page.goto(url(lang, `proposal/${id}`));
      await expect(li.page.getByTestId('neg-banner')).toHaveAttribute('data-banner', 'awaiting_me');
      const op = await operatorApi(baseURL!);
      expect((await op.post('/api/ops/recipient-confirmation/open', { data: {} })).status()).toBe(200);
      expect((await op.post('/api/ops/recipient-confirmation', { data: { authorizationId: 'ma-li-1', decision: 'revoke' } })).status()).toBe(200);
      await expect(li.page.getByTestId('neg-denied')).toBeVisible({ timeout: 10_000 });
      await expect(li.page.getByTestId('neg-accept')).toHaveCount(0);
      await page.reload();
      await expect(page.getByTestId('neg-banner')).toHaveAttribute('data-banner', 'blocked');
      await expect(page.getByTestId('neg-banner')).toContainText(T(lang, 'neg.banner.blocked'));
      await expect(page.getByTestId('neg-counter')).toHaveCount(0);
      await expect(page.getByTestId('neg-withdraw')).toBeVisible();
      await shot(page, info, lang, 'm05-09-blocked');
      await op.dispose();
      await li.ctx.close();
    });

    test('B3-IC1 uncertain write, reconciled: the counter committed but the browser got a 500 — one write, confirmed state, no retry', async ({ page, baseURL }, info) => {
      await actAs(page, baseURL!, 'p-zhou');
      const id = await applyViaUi(page, lang, REF['o-wang-1']!);
      const posts: string[] = [];
      page.on('request', (r) => r.method() === 'POST' && posts.push(r.url()));
      await page.route(`**/api/proposals/${id}/counter`, async (r) => {
        await r.fetch(); // the real server commits
        await r.fulfill({ status: 500, contentType: 'application/json', body: '{"error":"server_error"}' });
      });
      await page.getByTestId('neg-counter').click();
      await page.getByTestId('neg-form-price').fill('100');
      await page.getByTestId('neg-counter-form-submit').click();
      await expect(page.getByTestId('neg-uncertain')).toHaveAttribute('data-state', 'confirmed');
      await expect(page.getByTestId('neg-revision')).toHaveText(T(lang, 'neg.terms.revision', { n: 2 }));
      await expect(page.getByTestId('neg-price')).toHaveText(T(lang, 'price.yuan', { yuan: 100 }));
      await page.waitForTimeout(500);
      expect(posts.filter((u) => u.endsWith('/counter'))).toHaveLength(1);
      await shot(page, info, lang, 'm05-10-uncertain-confirmed');
    });

    test('B3-IC1 uncertain write, inconclusive: no response and no reconciliation → neutral message, actions locked, manual refresh confirms', async ({ page, baseURL }, info) => {
      await actAs(page, baseURL!, 'p-zhou');
      const id = await applyViaUi(page, lang, REF['o-wang-1']!);
      let blockReads = false;
      await page.route(`**/api/proposals/${id}`, (r) => (blockReads && r.request().method() === 'GET' ? r.abort() : r.continue()));
      await page.route(`**/api/proposals/${id}/withdraw`, async (r) => {
        await r.fetch(); // committed on the server
        blockReads = true; // ... and every following read fails
        await r.abort();
      });
      await page.getByTestId('neg-withdraw').click();
      await confirmDialog(page, T(lang, 'neg.action.withdraw')).click();
      const notice = page.getByTestId('neg-uncertain');
      await expect(notice).toHaveAttribute('data-state', 'inconclusive');
      await expect(notice).toContainText(T(lang, 'neg.uncertain.inconclusive'));
      await expect(page.getByTestId('neg-uncertain-list')).toHaveAttribute('href', '#/negotiations');
      for (const b of await page.locator('[data-testid="neg-actions"] button').all()) await expect(b).toBeDisabled();
      await shot(page, info, lang, 'm05-11-uncertain-inconclusive');
      blockReads = false;
      await page.getByTestId('neg-uncertain-refresh').click();
      await expect(notice).toHaveAttribute('data-state', 'confirmed');
      await expect(page.getByTestId('neg-banner')).toHaveAttribute('data-banner', 'withdrawn');
    });

    test('B3-IC1 uncertain write during revocation: the reconciliation finds no access and the screen locks', async ({ page, baseURL, browser }) => {
      const chen = await apiAs(browser, baseURL!, 'p-chen');
      const created = await chen.post(`/api/discover/orders/${REF['o-li-1']}/proposals`, { startLocal: '2026-12-21T14:30', durationMin: 90, priceFen: 6000 });
      expect(created.status).toBe(201);
      const id = created.body.proposal_id as string;
      await actAs(page, baseURL!, 'p-li-daughter');
      await page.goto(url(lang, `proposal/${id}`));
      await expect(page.getByTestId('neg-banner')).toHaveAttribute('data-banner', 'awaiting_me');
      const op = await operatorApi(baseURL!);
      await page.route(`**/api/proposals/${id}/accept`, async (r) => {
        expect((await op.post('/api/ops/recipient-confirmation/open', { data: {} })).status()).toBe(200);
        expect((await op.post('/api/ops/recipient-confirmation', { data: { authorizationId: 'ma-li-1', decision: 'revoke' } })).status()).toBe(200);
        await r.fulfill({ status: 503, contentType: 'application/json', body: '{"error":"server_error"}' });
      });
      await page.getByTestId('neg-accept').click();
      await confirmDialog(page, T(lang, 'neg.action.accept')).click();
      await expect(page.getByTestId('neg-denied')).toBeVisible();
      await op.dispose();
      await chen.ctx.close();
    });

    test('B3-IC1 uncertain create and duplicate clicks: one application, reconciled from the own list, opened once', async ({ page, baseURL }, info) => {
      await actAs(page, baseURL!, 'p-zhou');
      const creates: string[] = [];
      page.on('request', (r) => r.method() === 'POST' && r.url().endsWith('/proposals') && creates.push(r.url()));
      await page.route(`**/api/discover/orders/${REF['o-wang-1']}/proposals`, async (r) => {
        await r.fetch(); // committed
        await r.fulfill({ status: 502, contentType: 'application/json', body: '{}' });
      });
      await page.goto(url(lang, `listing/${REF['o-wang-1']}`));
      await page.getByTestId('listing-apply').click();
      const submit = page.getByTestId('c04-form-submit');
      await submit.evaluate((b) => {
        (b as HTMLButtonElement).click();
        (b as HTMLButtonElement).click();
      });
      await expect(page).toHaveURL(/#\/proposal\/ng-/);
      await page.waitForTimeout(500);
      expect(creates).toHaveLength(1);
      await page.goto(url(lang, 'negotiations'));
      await expect(page.locator('[data-testid="neg-list-live"] [data-testid="proposal-card"]')).toHaveCount(1);
      await shot(page, info, lang, 'm05-12-negotiations');
    });

    test('M06 steps are genuinely disabled and inert; reset clears 我的协商', async ({ page, baseURL }) => {
      await actAs(page, baseURL!, 'p-zhou');
      await applyViaUi(page, lang, REF['o-wang-1']!);
      await expect(page.getByTestId('neg-m06')).toContainText(T(lang, 'neg.notBooking'));
      const writes: string[] = [];
      page.on('request', (r) => r.method() !== 'GET' && writes.push(r.url()));
      for (const s of ['m06-consent', 'm06-payment', 'm06-confirm', 'm06-address']) {
        const b = page.getByTestId(s);
        await expect(b).toBeDisabled();
        await expect(page.getByTestId(`${s}-note`)).toHaveText(T(lang, 'neg.m06.note'));
        await b.evaluate((el) => (el as HTMLButtonElement).click());
      }
      await page.waitForTimeout(300);
      expect(writes).toEqual([]);
      const op = await operatorApi(baseURL!);
      const { token } = await (await op.post('/api/ops/reset-intent', { data: {} })).json();
      expect((await op.post('/api/ops/reset', { data: { token, confirmText: '重置' } })).status()).toBe(200);
      await op.dispose();
      await actAs(page, baseURL!, 'p-zhou');
      await page.goto(url(lang, 'negotiations'));
      await expect(page.getByTestId('neg-list-empty')).toBeVisible();
    });

    test('我 tab entry and bilingual labels on the negotiation screens', async ({ page, baseURL }) => {
      await actAs(page, baseURL!, 'p-zhou');
      await page.goto(url(lang, 'me'));
      await page.getByTestId('entry-negotiations').click();
      await expect(page).toHaveURL(/#\/negotiations$/);
      await expect(page.locator('.nav-bar')).toContainText(T(lang, 'title.negotiations'));
      await expect(page.getByText(T(lang, 'neg.sim'))).toBeVisible();
      await expect(page.getByText(T(lang, 'banner.text'))).toBeVisible();
    });
  });
}
