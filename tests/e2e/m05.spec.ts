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
      // B3-IC4: agreement is not a booking. M06 baseline (B3-Q2): the companion sees no booking
      // panel, only a link to its own bookings.
      await expect(page.getByTestId('bk-panel')).toHaveCount(0);
      await expect(page.getByTestId('bk-companion-link')).toContainText(T(lang, 'neg.notBooking'));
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
      // M06 baseline (B3-Q2): the requester's booking panel is server-driven (booking-options).
      await expect(page.getByTestId('bk-panel')).toContainText(T(lang, 'neg.notBooking'));
      await expect(page.getByTestId('bk-book')).toBeVisible();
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

    // M06 baseline (OD-M6-9 Option B; deviation D-M6B1-1): revocation now withdraws the manager's
    // live proposals for that recipient, so the companion sees a terminal 'withdrawn' state (was 'blocked').
    test('revocation: a revoked manager loses the screen for good; the companion sees the proposal withdrawn with exit only', async ({ page, baseURL, browser }, info) => {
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
      await expect(page.getByTestId('neg-banner')).toHaveAttribute('data-banner', 'withdrawn');
      await expect(page.getByTestId('neg-banner')).toContainText(T(lang, 'neg.banner.withdrawn'));
      await expect(page.getByTestId('neg-counter')).toHaveCount(0);
      await expect(page.getByTestId('neg-withdraw')).toHaveCount(0);
      await expect(page.getByTestId('neg-accept')).toHaveCount(0);
      await li.page.reload();
      await expect(li.page.getByTestId('neg-denied')).toBeVisible();
      await shot(page, info, lang, 'm05-09-withdrawn-by-revocation');
      await op.dispose();
      await li.ctx.close();
    });

    test('B3-IC1 uncertain write, reconciled: the counter committed but the browser got a 500 — one write, the latest state shown neutrally, no retry', async ({ page, baseURL }, info) => {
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
      await expect(page.getByTestId('neg-uncertain')).toHaveAttribute('data-state', 'reflected');
      await expect(page.getByTestId('neg-uncertain')).toHaveText(T(lang, 'neg.uncertain.reflected'));
      await expect(page.getByTestId('neg-revision')).toHaveText(T(lang, 'neg.terms.revision', { n: 2 }));
      await expect(page.getByTestId('neg-price')).toHaveText(T(lang, 'price.yuan', { yuan: 100 }));
      await page.waitForTimeout(500);
      expect(posts.filter((u) => u.endsWith('/counter'))).toHaveLength(1);
      await shot(page, info, lang, 'm05-10-uncertain-reflected');
    });

    test('B3-IC1 uncertain write, inconclusive: no response and no reconciliation → neutral message, actions locked, manual refresh confirms', async ({ page, baseURL }, info) => {
      await actAs(page, baseURL!, 'p-zhou');
      const id = await applyViaUi(page, lang, REF['o-wang-1']!);
      let blockReads = false;
      const posts: string[] = [];
      page.on('request', (r) => r.method() === 'POST' && posts.push(r.url()));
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
      await page.waitForTimeout(500);
      expect(posts.filter((u) => u.endsWith('/withdraw'))).toHaveLength(1); // no automatic retry
      blockReads = false;
      await page.getByTestId('neg-uncertain-refresh').click();
      await expect(notice).toHaveAttribute('data-state', 'reflected');
      await expect(page.getByTestId('neg-banner')).toHaveAttribute('data-banner', 'withdrawn');
      expect(posts.filter((u) => u.endsWith('/withdraw'))).toHaveLength(1);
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

    test('B3-IC1 uncertain create and duplicate clicks: one application, found in the own list and offered neutrally', async ({ page, baseURL }, info) => {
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
      const notice = page.getByTestId('neg-uncertain');
      await expect(notice).toHaveAttribute('data-state', 'found');
      await expect(notice).toContainText(T(lang, 'neg.uncertain.found'));
      await expect(submit).toBeDisabled(); // a matching negotiation exists: no second submission
      await page.waitForTimeout(500);
      expect(creates).toHaveLength(1);
      await page.getByTestId('neg-uncertain-open').click();
      await expect(page).toHaveURL(/#\/proposal\/ng-/);
      await page.goto(url(lang, 'negotiations'));
      await expect(page.locator('[data-testid="neg-list-live"] [data-testid="proposal-card"]')).toHaveCount(1);
      await shot(page, info, lang, 'm05-12-negotiations');
    });

    test('B3-IC1 uncertain create: an earlier closed identical application is never evidence; one made by another tab is offered neutrally', async ({ page, baseURL, browser }) => {
      await actAs(page, baseURL!, 'p-zhou');
      const oldId = await applyViaUi(page, lang, REF['o-wang-1']!);
      const tab2 = await apiAs(browser, baseURL!, 'p-zhou'); // the same person in another tab/device
      expect((await tab2.post(`/api/proposals/${oldId}/withdraw`, { expectedRevision: 1 })).status).toBe(200);
      const createPath = `**/api/discover/orders/${REF['o-wang-1']}/proposals`;
      // 1) Nothing reaches the server; only the old, withdrawn identical application exists.
      await page.route(createPath, (r) => r.abort());
      await page.goto(url(lang, `listing/${REF['o-wang-1']}`));
      await page.getByTestId('listing-apply').click();
      await page.getByTestId('c04-form-submit').click();
      const notice = page.getByTestId('neg-uncertain');
      await expect(notice).toHaveAttribute('data-state', 'not_found');
      await expect(notice).toHaveText(T(lang, 'neg.uncertain.notFound'));
      await expect(page.getByTestId('neg-uncertain-open')).toHaveCount(0);
      await expect(page).toHaveURL(/#\/listing\//);
      await expect(page.getByTestId('c04-form-submit')).toBeEnabled();
      // 2) Another tab creates the identical application while this request gets no response.
      await page.unroute(createPath);
      let otherId = '';
      await page.route(createPath, async (r) => {
        const made = await tab2.post(`/api/discover/orders/${REF['o-wang-1']}/proposals`, { startLocal: '2026-12-19T10:00', durationMin: 120, priceFen: 8000 });
        otherId = made.body.proposal_id as string;
        await r.abort();
      });
      await page.getByTestId('c04-form-submit').click();
      await expect(notice).toHaveAttribute('data-state', 'found');
      await expect(page.getByTestId('c04-form-submit')).toBeDisabled();
      await page.getByTestId('neg-uncertain-open').click();
      await expect(page).toHaveURL(new RegExp(`#/proposal/${otherId}$`));
      expect(otherId).not.toBe(oldId);
      await tab2.ctx.close();
    });

    test('B3-IC1 uncertain create with a failed pre-submit snapshot: a closed identical match keeps the form locked (inconclusive)', async ({ page, baseURL, browser }) => {
      await actAs(page, baseURL!, 'p-zhou');
      const oldId = await applyViaUi(page, lang, REF['o-wang-1']!);
      const tab2 = await apiAs(browser, baseURL!, 'p-zhou');
      expect((await tab2.post(`/api/proposals/${oldId}/withdraw`, { expectedRevision: 1 })).status).toBe(200);
      let snapshotFailed = false;
      await page.route('**/api/proposals', (r) => {
        if (!snapshotFailed) {
          snapshotFailed = true;
          return r.abort(); // the pre-submit snapshot
        }
        return r.continue();
      });
      const creates: string[] = [];
      page.on('request', (r) => r.method() === 'POST' && r.url().endsWith('/proposals') && creates.push(r.url()));
      await page.route(`**/api/discover/orders/${REF['o-wang-1']}/proposals`, (r) => r.abort());
      await page.goto(url(lang, `listing/${REF['o-wang-1']}`));
      await page.getByTestId('listing-apply').click();
      await page.getByTestId('c04-form-submit').click();
      const notice = page.getByTestId('neg-uncertain');
      await expect(notice).toHaveAttribute('data-state', 'inconclusive');
      await expect(page.getByTestId('c04-form-submit')).toBeDisabled();
      await page.getByTestId('neg-uncertain-refresh').click();
      await expect(notice).toHaveAttribute('data-state', 'inconclusive'); // still cannot be attributed
      await expect(page.getByTestId('c04-form-submit')).toBeDisabled();
      expect(creates).toHaveLength(1);
      await tab2.ctx.close();
    });

    test('F2: a change by the other party under an open accept dialog closes it; the newer revision is never accepted unseen', async ({ page, baseURL, browser }) => {
      const zhou = await apiAs(browser, baseURL!, 'p-zhou');
      const created = await zhou.post(`/api/discover/orders/${REF['o-wang-1']}/proposals`, { startLocal: '2026-12-19T10:00', durationMin: 120, priceFen: 8000 });
      const id = created.body.proposal_id as string;
      await actAs(page, baseURL!, 'p-wang');
      await page.goto(url(lang, `proposal/${id}`));
      await expect(page.getByTestId('neg-banner')).toHaveAttribute('data-banner', 'awaiting_me');
      const accepts: string[] = [];
      page.on('request', (r) => r.method() === 'POST' && r.url().endsWith('/accept') && accepts.push(r.url()));
      await page.getByTestId('neg-accept').click();
      await expect(page.getByRole('dialog')).toBeVisible();
      expect((await zhou.post(`/api/proposals/${id}/counter`, { expectedRevision: 1, startLocal: '2026-12-19T10:00', durationMin: 120, priceFen: 15000 })).status).toBe(200);
      await expect(page.getByRole('dialog')).toHaveCount(0, { timeout: 10_000 });
      await expect(page.getByTestId('neg-error')).toHaveText(T(lang, 'neg.err.changed'));
      await expect(page.getByTestId('neg-revision')).toHaveText(T(lang, 'neg.terms.revision', { n: 2 }));
      await expect(page.getByTestId('neg-price')).toHaveText(T(lang, 'price.yuan', { yuan: 150 }));
      expect(accepts).toEqual([]);
      await zhou.ctx.close();
    });

    test('F4: a poll answered before the accept but delivered after it does not bring back the old state', async ({ page, baseURL, browser }) => {
      const zhou = await apiAs(browser, baseURL!, 'p-zhou');
      const created = await zhou.post(`/api/discover/orders/${REF['o-wang-1']}/proposals`, { startLocal: '2026-12-19T10:00', durationMin: 120, priceFen: 8000 });
      const id = created.body.proposal_id as string;
      await actAs(page, baseURL!, 'p-wang');
      await page.goto(url(lang, `proposal/${id}`));
      await expect(page.getByTestId('neg-banner')).toHaveAttribute('data-banner', 'awaiting_me');
      let arm = false;
      let captured!: () => void;
      let release!: () => void;
      const capturedP = new Promise<void>((r) => (captured = r));
      const releaseP = new Promise<void>((r) => (release = r));
      await page.route(`**/api/proposals/${id}`, async (r) => {
        if (arm && r.request().method() === 'GET') {
          arm = false;
          const old = await r.fetch(); // the pre-accept state ...
          captured();
          await releaseP; // ... delivered only after the accept succeeded
          return r.fulfill({ response: old });
        }
        return r.continue();
      });
      await page.getByTestId('neg-accept').click();
      arm = true;
      await capturedP;
      const accepted = page.waitForResponse((r) => r.url().endsWith(`/${id}/accept`));
      await confirmDialog(page, T(lang, 'neg.action.accept')).click();
      expect((await accepted).status()).toBe(200);
      await expect(page.getByTestId('neg-banner')).toHaveAttribute('data-banner', 'agreed');
      release();
      await page.waitForTimeout(800);
      await expect(page.getByTestId('neg-banner')).toHaveAttribute('data-banner', 'agreed');
      await expect(page.getByTestId('neg-accept')).toHaveCount(0);
      await zhou.ctx.close();
    });

    test('F6: a counter time outside the order slot is refused by the server with a clear error; the form stays open', async ({ page, baseURL }) => {
      await actAs(page, baseURL!, 'p-zhou');
      const id = await applyViaUi(page, lang, REF['o-wang-1']!);
      await page.getByTestId('neg-counter').click();
      await expect(page.getByTestId('neg-counter-form-hint')).toHaveText(T(lang, 'neg.counter.serverCheck'));
      await page.getByTestId('neg-form-date').fill('2026-12-20');
      await page.getByTestId('neg-form-time').selectOption('14:00');
      await page.getByTestId('neg-counter-form-submit').click();
      await expect(page.getByTestId('neg-error')).toHaveText(T(lang, 'neg.err.schedule'));
      await expect(page.getByTestId('neg-counter-form')).toBeVisible();
      await expect(page.getByTestId('neg-revision')).toHaveText(T(lang, 'neg.terms.revision', { n: 1 }));
      expect(proposalIdOf(page)).toBe(id);
    });

    test('F3/F7: a typed price is kept as typed (invalid disables submit); no actable recipient is explained', async ({ page, baseURL }) => {
      await actAs(page, baseURL!, 'p-zhou');
      await page.goto(url(lang, `listing/${REF['o-wang-1']}`));
      await page.getByTestId('listing-apply').click();
      const price = page.getByTestId('neg-form-price');
      await price.fill('');
      await expect(page.getByTestId('neg-form-price-error')).toHaveText(T(lang, 'neg.form.priceInvalid', { min: 20, max: 500 }));
      await expect(page.getByTestId('c04-form-submit')).toBeDisabled();
      await price.pressSequentially('5');
      await expect(price).toHaveValue('5');
      await expect(page.getByTestId('c04-form-submit')).toBeDisabled();
      await price.fill('');
      await price.pressSequentially('100');
      await expect(price).toHaveValue('100');
      await expect(page.getByTestId('neg-form-price-error')).toHaveCount(0);
      await page.getByTestId('c04-form-submit').click();
      await expect(page).toHaveURL(/#\/proposal\/ng-/);
      await expect(page.getByTestId('neg-price')).toHaveText(T(lang, 'price.yuan', { yuan: 100 }));
      // F7: no fixture requester who may browse companions lacks an actable recipient (browsing
      // itself requires one), so the empty and failed recipient answers are simulated in the
      // browser only (test-only route; the server is unchanged).
      await actAs(page, baseURL!, 'p-wang');
      await page.route('**/api/me/recipients', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '[]' }));
      await page.goto(url(lang, `companion/${ZHOU}`));
      await page.getByTestId('profile-request').click();
      await expect(page.getByTestId('c05-no-recipients')).toHaveText(T(lang, 'neg.request.noRecipients'));
      await expect(page.getByTestId('c05-form-submit')).toBeDisabled();
      await page.unroute('**/api/me/recipients');
      await page.route('**/api/me/recipients', (r) => r.abort());
      await page.reload();
      await page.getByTestId('profile-request').click();
      await expect(page.getByTestId('c05-recipients-error')).toHaveText(T(lang, 'neg.request.recipientsError'));
      await expect(page.getByTestId('c05-form-submit')).toBeDisabled();
    });

    // M06 baseline (B3-Q2): the former disabled M06 placeholders are gone. The companion side shows
    // no booking panel, viewing it writes nothing, and reset still clears 我的协商.
    test('the companion proposal screen has no booking panel and writes nothing; reset clears 我的协商', async ({ page, baseURL }) => {
      await actAs(page, baseURL!, 'p-zhou');
      await applyViaUi(page, lang, REF['o-wang-1']!);
      const writes: string[] = [];
      page.on('request', (r) => r.method() !== 'GET' && writes.push(r.url()));
      await page.reload();
      await expect(page.getByTestId('bk-companion-link')).toContainText(T(lang, 'neg.notBooking'));
      await expect(page.getByTestId('bk-panel')).toHaveCount(0);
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
