// M06 Batch 3 T6: browser tests for the booking UI (A01, 我的预约, OPS visit consent, the F02
// booking panel, the D3 meeting-detail sheet) — both languages, 375 px and 1280 px (projects).
// Every test starts from the fixture-v6 baseline on the throwaway e2e database (reset before each
// test, fixtures.ts). The e2e server clock starts at 2026-12-01 10:00 Beijing time (test-only).
// Uncertain writes and visit-phase UI states are simulated ONLY with Playwright route interception
// against this disposable server (B3-Q3); no production clock or server change. Exact ledger,
// audit and version invariants are proven by the accepted HTTP race and integration suites
// (FC-B3-1); here we assert what the user sees from authorized server responses.
import type { APIRequestContext, Browser, Page, TestInfo } from '@playwright/test';
import { request } from '@playwright/test';
import { FIXTURE_ORDER_REFS } from '../../src/domain/fixture.ts';
import { PERSONAS } from '../../src/domain/personas.ts';
import { expect, LANGS, operatorApi, PASSCODE, T, test, url } from './fixtures.ts';

const shot = (page: Page, info: TestInfo, lang: string, name: string) =>
  page.screenshot({ path: `test-results/screens/${info.project.name}/${lang}-${name}.png`, fullPage: true });
const REF = FIXTURE_ORDER_REFS as Record<string, string>;
const CHEN_PROFILE = 'cp-7e2b9c4f1a08d653';
const HOME_LI = 'mp-6a1f0c3d9b2e4802';
/** Every persona name and bio: never on a companion booking screen before confirmation. */
const COMPANION_FORBIDDEN = [...PERSONAS.map((p) => p.display_name), ...PERSONAS.map((p) => p.bio)];
const bookingIdOf = (page: Page) => new URL(page.url()).hash.replace('#/booking/', '');
const dialogButton = (page: Page, label: string) => page.getByRole('dialog').getByRole('button', { name: label });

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
/** An API client acting as one persona (setup moves by the other parties). */
async function personaApi(baseURL: string, personaId: string) {
  const api: APIRequestContext = await request.newContext({ baseURL, extraHTTPHeaders: { origin: baseURL } });
  expect((await api.post('/api/ops/login', { data: { passcode: PASSCODE } })).status()).toBe(200);
  expect((await api.post('/api/ops/switch', { data: { personaId } })).status()).toBe(200);
  const post = async (path: string, data: unknown = {}) => {
    const r = await api.post(path, { data });
    return { status: r.status(), body: (await r.json()) as Record<string, unknown> };
  };
  const get = async (path: string) => {
    const r = await api.get(path);
    return { status: r.status(), body: (await r.json()) as Record<string, unknown> };
  };
  return { post, get, dispose: () => api.dispose() };
}
/** OPS-simulated recipient decision for an accountless recipient, in the neutral context. */
async function opsDecide(baseURL: string, bookingId: string, version: number, decision: 'grant' | 'refuse' | 'withdraw') {
  const op = await operatorApi(baseURL);
  expect((await op.post('/api/ops/visit-consent/open', { data: {} })).status()).toBe(200);
  const r = await op.post('/api/ops/visit-consent', { data: { bookingId, expectedVersion: version, decision } });
  expect(r.status()).toBe(200);
  await op.dispose();
}
async function revokeLi(baseURL: string) {
  const op = await operatorApi(baseURL);
  expect((await op.post('/api/ops/recipient-confirmation/open', { data: {} })).status()).toBe(200);
  expect((await op.post('/api/ops/recipient-confirmation', { data: { authorizationId: 'ma-li-1', decision: 'revoke' } })).status()).toBe(200);
  await op.dispose();
}

/** Path B: 李女士 → 晨光 direct request (home, Xicheng, Mon 12-21 15:00, 90 min, ¥90), agreed. */
async function agreedPathB(baseURL: string) {
  const li = await personaApi(baseURL, 'p-li-daughter');
  const chen = await personaApi(baseURL, 'p-chen');
  const c = await li.post(`/api/companions/${CHEN_PROFILE}/proposals`, {
    recipientId: 'r-li', category: 'chat', placeType: 'home', areaCode: 'bj-xicheng', startLocal: '2026-12-21T15:00', durationMin: 90, priceFen: 9000,
  });
  expect(c.status).toBe(201);
  const id = c.body.proposal_id as string;
  expect((await chen.post(`/api/proposals/${id}/accept`, { expectedRevision: 1 })).status).toBe(200);
  return { id, li, chen, dispose: async () => (await li.dispose(), await chen.dispose()) };
}
/** Path A: 晨光 applies to 王阿姨's order o-wang-1 (public Haidian, Sat 12-19 10:00), agreed. */
async function agreedPathA(baseURL: string) {
  const chen = await personaApi(baseURL, 'p-chen');
  const wang = await personaApi(baseURL, 'p-wang');
  const c = await chen.post(`/api/discover/orders/${REF['o-wang-1']}/proposals`, { startLocal: '2026-12-19T10:00', durationMin: 120, priceFen: 8000 });
  expect(c.status).toBe(201);
  const id = c.body.proposal_id as string;
  expect((await wang.post(`/api/proposals/${id}/accept`, { expectedRevision: 1 })).status).toBe(200);
  return { id, chen, wang, dispose: async () => (await chen.dispose(), await wang.dispose()) };
}
/** A booking created by the requester's API client. */
async function bookVia(api: { post: (p: string, d?: unknown) => Promise<{ status: number; body: Record<string, unknown> }> }, proposalId: string, place: string, rev = 1) {
  const r = await api.post(`/api/proposals/${proposalId}/booking`, { expectedRevision: rev, meetingPlaceId: place });
  expect(r.status).toBe(201);
  return r.body.booking_id as string;
}
/** Path B booking up to "awaiting payment" (venue accepted, OPS consent granted). */
async function payableB(baseURL: string) {
  const b = await agreedPathB(baseURL);
  const bookingId = await bookVia(b.li, b.id, HOME_LI);
  expect((await b.chen.post(`/api/bookings/${bookingId}/venue`, { expectedVersion: 1, decision: 'accept' })).status).toBe(200);
  await opsDecide(baseURL, bookingId, 2, 'grant');
  return { ...b, bookingId };
}
async function confirmedB(baseURL: string) {
  const b = await payableB(baseURL);
  expect((await b.li.post(`/api/bookings/${b.bookingId}/pay`, { expectedVersion: 3, idempotencyKey: '3f2504e0-4f89-41d3-9a0c-0305e82c3301' })).status).toBe(200);
  return b;
}
async function expectCompanionPrivacy(page: Page) {
  const text = await page.locator('main').innerText();
  for (const s of COMPANION_FORBIDDEN) expect(text, s).not.toContain(s);
}

for (const lang of LANGS) {
  test.describe(`[${lang}] M06`, () => {
    test('@smoke Path B: manager books, companion accepts the place, OPS records consent, manager pays once; D3 for the companion only', async ({ page, baseURL, browser }, info) => {
      const b = await agreedPathB(baseURL!);
      await actAs(page, baseURL!, 'p-li-daughter');
      await page.goto(url(lang, `proposal/${b.id}`));
      const panel = page.getByTestId('bk-panel');
      await expect(panel).toContainText(T(lang, 'neg.notBooking'));
      await expect(page.getByTestId('bk-venue-option')).toHaveCount(1);
      await shot(page, info, lang, 'm06-01-panel-book');
      await page.getByTestId('bk-book').click();
      await dialogButton(page, T(lang, 'bk.action.book')).click();
      await expect(page).toHaveURL(/#\/booking\/bk-[0-9a-f]{16}$/);
      const bookingId = bookingIdOf(page);
      await expect(page.getByTestId('bk-banner')).toHaveAttribute('data-badge', 'awaiting_venue');
      await expect(page.getByTestId('bk-consent-card')).toHaveCount(0); // a manager never consents
      await expect(page.getByTestId('bk-amount')).toContainText(T(lang, 'bk.simulatedShort'));

      const chen = await otherDevice(browser, baseURL!, 'p-chen', info.project.name === 'desktop' ? 1280 : 375);
      await chen.page.goto(url(lang, `booking/${bookingId}`));
      await expect(chen.page.getByTestId('bk-banner')).toHaveAttribute('data-badge', 'awaiting_venue');
      await expectCompanionPrivacy(chen.page);
      await shot(chen.page, info, lang, 'm06-02-companion-venue');
      await chen.page.getByTestId('bk-venue-accept').click();
      await dialogButton(chen.page, T(lang, 'bk.action.venue_accept')).click();
      await expect(chen.page.getByTestId('bk-banner')).toHaveAttribute('data-badge', 'awaiting_consent');

      // The manager cannot record consent, even by a direct API call.
      expect((await b.li.post(`/api/bookings/${bookingId}/consent`, { expectedVersion: 2, decision: 'grant' })).status).toBe(404);

      const ops = await otherDevice(browser, baseURL!, 'p-li-daughter');
      await ops.page.goto(url(lang, 'ops'));
      await ops.page.getByTestId('ops-visit-consent-link').click();
      const item = ops.page.locator(`[data-testid="bk-ops-item"][data-booking="${bookingId}"]`);
      await expect(item).toBeVisible();
      await expect(item).not.toContainText('¥');
      await shot(ops.page, info, lang, 'm06-03-ops-consent');
      await item.getByTestId('bk-ops-grant').click();
      await dialogButton(ops.page, T(lang, 'bk.ops.grant')).click();
      await expect(ops.page.getByTestId('bk-ops-notice')).toHaveText(T(lang, 'bk.ops.done'));

      await page.reload();
      await expect(page.getByTestId('bk-banner')).toHaveAttribute('data-badge', 'awaiting_payment');
      const pays: string[] = [];
      page.on('request', (r) => r.method() === 'POST' && r.url().endsWith('/pay') && pays.push(r.postData() ?? ''));
      await page.getByTestId('bk-pay').click();
      await dialogButton(page, T(lang, 'bk.action.pay')).dblclick(); // double submission
      await expect(page.getByTestId('bk-banner')).toHaveAttribute('data-badge', 'confirmed');
      await expect(page.getByTestId('bk-payment-status')).toHaveAttribute('data-status', 'paid_simulated');
      await expect(page.getByTestId('bk-pay')).toHaveCount(0);
      expect(pays).toHaveLength(1);
      await shot(page, info, lang, 'm06-04-confirmed-requester');

      await chen.page.reload();
      await expect(chen.page.getByTestId('bk-banner')).toHaveAttribute('data-badge', 'confirmed');
      await expectCompanionPrivacy(chen.page); // still no names outside the sheet
      await chen.page.getByTestId('bk-d3-open').click();
      await expect(chen.page.getByTestId('bk-d3-name')).toHaveText('李奶奶');
      await expect(chen.page.getByTestId('bk-d3-detail')).toContainText(lang === 'en' ? 'Fictional demo' : '虚构');
      await shot(chen.page, info, lang, 'm06-05-d3-sheet');
      await chen.page.getByTestId('bk-d3-close').click();
      await expect(chen.page.getByTestId('bk-d3-sheet')).toHaveCount(0);

      // The requester's F02 summary on the proposal screen.
      await page.goto(url(lang, `proposal/${b.id}`));
      await expect(page.getByTestId('bk-summary')).toHaveAttribute('data-status', 'confirmed');
      await expect(page.getByTestId('bk-book')).toHaveCount(0);
      await expect(page.getByTestId('bk-d3-open')).toHaveCount(0);
      await chen.ctx.close();
      await ops.ctx.close();
      await b.dispose();
    });

    test('Path A: 王阿姨 books for herself and gives her own consent on the consent card; OPS never lists it', async ({ page, baseURL, browser }, info) => {
      const a = await agreedPathA(baseURL!);
      await actAs(page, baseURL!, 'p-wang');
      await page.goto(url(lang, `proposal/${a.id}`));
      await page.getByTestId('bk-book').click();
      await dialogButton(page, T(lang, 'bk.action.book')).click();
      await expect(page).toHaveURL(/#\/booking\/bk-/);
      const bookingId = bookingIdOf(page);
      expect((await a.chen.post(`/api/bookings/${bookingId}/venue`, { expectedVersion: 1, decision: 'accept' })).status).toBe(200);
      await page.reload();
      const card = page.getByTestId('bk-consent-card');
      await expect(card).toContainText(T(lang, 'bk.consentCard.body'));
      await shot(page, info, lang, 'm06-06-consent-card');
      await card.getByTestId('bk-consent-grant').click();
      await dialogButton(page, T(lang, 'bk.action.consent_grant')).click();
      await expect(page.getByTestId('bk-consent-status')).toHaveAttribute('data-status', 'granted');
      const ops = await otherDevice(browser, baseURL!, 'p-wang');
      await ops.page.goto(url(lang, 'ops-visit-consent'));
      await expect(ops.page.getByTestId('bk-ops-empty')).toBeVisible();
      await page.getByTestId('bk-pay').click();
      await dialogButton(page, T(lang, 'bk.action.pay')).click();
      await expect(page.getByTestId('bk-banner')).toHaveAttribute('data-badge', 'confirmed');
      await ops.ctx.close();
      await a.dispose();
    });

    test('Option D UI: refusal → reschedule needed; price-only is refused; a new start allows one booking; the second refusal ends the request', async ({ page, baseURL }, info) => {
      const b = await agreedPathB(baseURL!);
      const first = await bookVia(b.li, b.id, HOME_LI);
      expect((await b.chen.post(`/api/bookings/${first}/venue`, { expectedVersion: 1, decision: 'accept' })).status).toBe(200);
      await opsDecide(baseURL!, first, 2, 'refuse');
      await actAs(page, baseURL!, 'p-li-daughter');
      await page.goto(url(lang, `proposal/${b.id}`));
      await expect(page.getByTestId('bk-optiond')).toHaveAttribute('data-note', 'reschedule_required');
      await expect(page.getByTestId('bk-book')).toHaveCount(0); // never rebook on the declined revision
      await expect(page.getByTestId('bk-summary')).toHaveAttribute('data-status', 'void'); // history kept
      await shot(page, info, lang, 'm06-07-optiond-required');
      // A price-only re-agreement: still refused by the server, explained in the panel.
      expect((await b.chen.post(`/api/proposals/${b.id}/counter`, { expectedRevision: 1, priceFen: 9500 })).status).toBe(200);
      expect((await b.li.post(`/api/proposals/${b.id}/accept`, { expectedRevision: 2 })).status).toBe(200);
      await page.reload();
      await expect(page.getByTestId('bk-optiond')).toHaveAttribute('data-note', 'reschedule_required');
      await expect(page.getByTestId('bk-book')).toHaveCount(0);
      // A new start time, agreed by both: one more booking is possible.
      expect((await b.chen.post(`/api/proposals/${b.id}/counter`, { expectedRevision: 2, startLocal: '2026-12-22T15:00' })).status).toBe(200);
      expect((await b.li.post(`/api/proposals/${b.id}/accept`, { expectedRevision: 3 })).status).toBe(200);
      await page.reload();
      await expect(page.getByTestId('bk-optiond')).toHaveAttribute('data-note', 'after_first_decline');
      await expect(page.getByTestId('bk-optiond')).toContainText(T(lang, 'bk.optionD.afterFirstDecline'));
      await page.getByTestId('bk-book').click();
      await dialogButton(page, T(lang, 'bk.action.book')).click();
      await expect(page).toHaveURL(/#\/booking\/bk-/);
      const second = bookingIdOf(page);
      expect((await b.chen.post(`/api/bookings/${second}/venue`, { expectedVersion: 1, decision: 'accept' })).status).toBe(200);
      await opsDecide(baseURL!, second, 2, 'refuse');
      await page.goto(url(lang, `proposal/${b.id}`));
      await expect(page.getByTestId('neg-banner')).toHaveAttribute('data-banner', 'withdrawn');
      await expect(page.getByTestId('bk-optiond')).toHaveAttribute('data-note', 'ended');
      await expect(page.getByTestId('bk-book')).toHaveCount(0);
      await shot(page, info, lang, 'm06-08-optiond-ended');
      await b.dispose();
    });

    test('uncertain payment: committed-but-500 reconciles to paid; a lost request offers Retry with the SAME key; inconclusive locks payment', async ({ page, baseURL }, info) => {
      // (1) The server commits, the browser sees a 500: an authorized read shows it paid; no retry.
      {
        const b = await payableB(baseURL!);
        await actAs(page, baseURL!, 'p-li-daughter');
        const keys: string[] = [];
        await page.route(`**/api/bookings/${b.bookingId}/pay`, async (r) => {
          keys.push(JSON.parse(r.request().postData() ?? '{}').idempotencyKey);
          await r.fetch();
          await r.fulfill({ status: 500, contentType: 'application/json', body: '{"error":"server_error"}' });
        });
        await page.goto(url(lang, `booking/${b.bookingId}`));
        await page.getByTestId('bk-pay').click();
        await dialogButton(page, T(lang, 'bk.action.pay')).click();
        await expect(page.getByTestId('bk-banner')).toHaveAttribute('data-badge', 'confirmed');
        expect(keys).toHaveLength(1);
        await page.unroute(`**/api/bookings/${b.bookingId}/pay`);
        await b.dispose();
      }
      // (2) The request is lost before reaching the server: Check (GET) shows still payable; Retry
      // re-sends the original request with the SAME key.
      {
        const op = await operatorApi(baseURL!);
        const { token } = await (await op.post('/api/ops/reset-intent', { data: {} })).json();
        expect((await op.post('/api/ops/reset', { data: { token, confirmText: '重置' } })).status()).toBe(200);
        await op.dispose();
        const b = await payableB(baseURL!);
        await actAs(page, baseURL!, 'p-li-daughter');
        const keys: string[] = [];
        let drop = true;
        await page.route(`**/api/bookings/${b.bookingId}/pay`, async (r) => {
          keys.push(JSON.parse(r.request().postData() ?? '{}').idempotencyKey);
          if (drop) return r.abort('failed');
          return r.continue();
        });
        await page.goto(url(lang, `booking/${b.bookingId}`));
        await page.getByTestId('bk-pay').click();
        await dialogButton(page, T(lang, 'bk.action.pay')).click();
        await expect(page.getByTestId('bk-pay-state')).toHaveAttribute('data-state', 'retry_allowed');
        await expect(page.getByTestId('bk-pay')).toBeDisabled(); // no new attempt while unresolved
        await shot(page, info, lang, 'm06-09-pay-retry');
        drop = false;
        await page.getByTestId('bk-pay-retry').click();
        await expect(page.getByTestId('bk-banner')).toHaveAttribute('data-badge', 'confirmed');
        expect(keys).toHaveLength(2);
        expect(keys[1]).toBe(keys[0]);
        await page.unroute(`**/api/bookings/${b.bookingId}/pay`);
        await b.dispose();
      }
      // (3) The request is lost and the status cannot be read: payment stays locked, neutral text.
      {
        const op = await operatorApi(baseURL!);
        const { token } = await (await op.post('/api/ops/reset-intent', { data: {} })).json();
        expect((await op.post('/api/ops/reset', { data: { token, confirmText: '重置' } })).status()).toBe(200);
        await op.dispose();
        const b = await payableB(baseURL!);
        await actAs(page, baseURL!, 'p-li-daughter');
        await page.goto(url(lang, `booking/${b.bookingId}`));
        await expect(page.getByTestId('bk-pay')).toBeVisible();
        await page.route(`**/api/bookings/${b.bookingId}/pay`, (r) => r.abort('failed'));
        await page.route(`**/api/bookings/${b.bookingId}`, (r) =>
          r.request().method() === 'GET' ? r.fulfill({ status: 503, contentType: 'application/json', body: '{}' }) : r.continue(),
        );
        await page.getByTestId('bk-pay').click();
        await dialogButton(page, T(lang, 'bk.action.pay')).click();
        await expect(page.getByTestId('bk-pay-state')).toHaveAttribute('data-state', 'inconclusive');
        await expect(page.getByTestId('bk-pay-state')).toContainText(T(lang, 'bk.pay.inconclusive'));
        await expect(page.getByTestId('bk-pay-retry')).toHaveCount(0);
        await expect(page.getByTestId('bk-pay')).toBeDisabled();
        await b.dispose();
      }
    });

    test('an unresolved payment attempt survives leaving and reopening the screen: Check first, then the SAME key', async ({ page, baseURL }) => {
      const b = await payableB(baseURL!);
      await actAs(page, baseURL!, 'p-li-daughter');
      const keys: string[] = [];
      let drop = true;
      await page.route(`**/api/bookings/${b.bookingId}/pay`, async (r) => {
        keys.push(JSON.parse(r.request().postData() ?? '{}').idempotencyKey);
        return drop ? r.abort('failed') : r.continue();
      });
      await page.goto(url(lang, `booking/${b.bookingId}`));
      await page.getByTestId('bk-pay').click();
      await dialogButton(page, T(lang, 'bk.action.pay')).click();
      await expect(page.getByTestId('bk-pay-state')).toHaveAttribute('data-state', 'retry_allowed');
      await page.goto(url(lang, 'bookings'));
      await page.goto(url(lang, `booking/${b.bookingId}`));
      // Restored: locked, only a read-only check is offered; no new attempt can start.
      await expect(page.getByTestId('bk-pay-state')).toHaveAttribute('data-state', 'inconclusive');
      await expect(page.getByTestId('bk-pay')).toBeDisabled();
      await page.getByTestId('bk-pay-check').click();
      await expect(page.getByTestId('bk-pay-state')).toHaveAttribute('data-state', 'retry_allowed');
      drop = false;
      await page.getByTestId('bk-pay-retry').click();
      await expect(page.getByTestId('bk-banner')).toHaveAttribute('data-badge', 'confirmed');
      expect(keys).toHaveLength(2);
      expect(keys[1]).toBe(keys[0]);
      await b.dispose();
    });

    test('no secure UUID available: mock payment fails closed and sends nothing', async ({ page, baseURL }) => {
      const b = await payableB(baseURL!);
      await page.addInitScript(() => {
        Object.defineProperty(globalThis.crypto, 'randomUUID', { value: undefined, configurable: true });
      });
      await actAs(page, baseURL!, 'p-li-daughter');
      const pays: string[] = [];
      page.on('request', (r) => r.method() === 'POST' && r.url().endsWith('/pay') && pays.push(r.url()));
      await page.goto(url(lang, `booking/${b.bookingId}`));
      await page.getByTestId('bk-pay').click();
      await dialogButton(page, T(lang, 'bk.action.pay')).click();
      await expect(page.getByTestId('bk-pay-state')).toHaveAttribute('data-state', 'no_secure_key');
      await expect(page.getByTestId('bk-pay')).toBeDisabled();
      await page.waitForTimeout(300);
      expect(pays).toEqual([]);
      await b.dispose();
    });

    test('D3 lifetime: the sheet closes when availability ends (intercepted after-end projection); a late or refused detail never shows', async ({ page, baseURL }, info) => {
      const b = await confirmedB(baseURL!);
      await actAs(page, baseURL!, 'p-chen');
      await page.goto(url(lang, `booking/${b.bookingId}`));
      await page.getByTestId('bk-d3-open').click();
      await expect(page.getByTestId('bk-d3-detail')).toBeVisible();
      // Simulated scheduled end (B3-Q3): the next authorized poll reports after_end, no D3.
      await page.route(`**/api/bookings/${b.bookingId}`, async (r) => {
        if (r.request().method() !== 'GET') return r.continue();
        const res = await r.fetch();
        const body = await res.json();
        await r.fulfill({ response: res, json: { ...body, phase: 'after_end', meeting_detail_available: false, actions_allowed: [] } });
      });
      await expect(page.getByTestId('bk-d3-sheet')).toHaveCount(0, { timeout: 10_000 });
      await expect(page.getByTestId('bk-banner')).toHaveAttribute('data-badge', 'after_end');
      await expect(page.getByTestId('bk-d3-open')).toHaveCount(0);
      await page.unroute(`**/api/bookings/${b.bookingId}`);
      // A refused detail (an old link after the end) shows only the neutral unavailable state.
      await page.reload();
      await page.route(`**/api/bookings/${b.bookingId}/meeting-detail`, (r) => r.fulfill({ status: 404, contentType: 'application/json', body: '{"error":"not_found"}' }));
      await page.getByTestId('bk-d3-open').click();
      await expect(page.getByTestId('bk-d3-unavailable')).toHaveText(T(lang, 'bk.d3.unavailable'));
      await page.getByTestId('bk-d3-close').click();
      await page.unroute(`**/api/bookings/${b.bookingId}/meeting-detail`);
      // A late response for a sheet that was already closed is dropped.
      let release!: () => void;
      const gate = new Promise<void>((r) => (release = r));
      await page.route(`**/api/bookings/${b.bookingId}/meeting-detail`, async (r) => {
        await gate;
        await r.continue();
      });
      await page.getByTestId('bk-d3-open').click();
      await page.getByTestId('bk-d3-close').click();
      release();
      await page.waitForTimeout(500);
      await expect(page.getByTestId('bk-d3-detail')).toHaveCount(0);
      await expect(page.getByTestId('bk-d3-sheet')).toHaveCount(0);
      await shot(page, info, lang, 'm06-10-d3-closed');
      await b.dispose();
    });

    test('cancellation and revocation: the companion keeps the cancelled history with a neutral reason and no D3; the revoked manager loses access', async ({ page, baseURL, browser }) => {
      const b = await confirmedB(baseURL!);
      await actAs(page, baseURL!, 'p-chen');
      await page.goto(url(lang, `booking/${b.bookingId}`));
      await page.getByTestId('bk-d3-open').click();
      await expect(page.getByTestId('bk-d3-detail')).toBeVisible();
      const li = await otherDevice(browser, baseURL!, 'p-li-daughter');
      await li.page.goto(url(lang, `booking/${b.bookingId}`));
      await expect(li.page.getByTestId('bk-banner')).toHaveAttribute('data-badge', 'confirmed');
      await revokeLi(baseURL!);
      await expect(li.page.getByTestId('bk-denied')).toBeVisible({ timeout: 10_000 });
      await expect(page.getByTestId('bk-d3-sheet')).toHaveCount(0, { timeout: 10_000 }); // the poll removed availability
      await expect(page.getByTestId('bk-banner')).toHaveAttribute('data-badge', 'cancelled');
      await expect(page.getByTestId('bk-end-reason')).toHaveAttribute('data-reason', 'ended_by_requester_side');
      await expect(page.getByTestId('bk-d3-open')).toHaveCount(0);
      await expectCompanionPrivacy(page);
      await page.goto(url(lang, 'bookings'));
      await expect(page.locator(`[data-testid="bk-list-closed"] [data-booking="${b.bookingId}"]`)).toBeVisible();
      await li.ctx.close();
      await b.dispose();
    });

    test('OPS withdrawal of a confirmed visit before the start (and the in-window offer, intercepted): released, cancelled', async ({ page, baseURL, browser }, info) => {
      const b = await confirmedB(baseURL!);
      await actAs(page, baseURL!, 'p-li-daughter');
      await page.goto(url(lang, 'ops-visit-consent'));
      const item = page.locator(`[data-testid="bk-ops-item"][data-booking="${b.bookingId}"]`);
      await expect(item).toHaveAttribute('data-status', 'confirmed');
      await expect(item.getByTestId('bk-ops-withdraw')).toBeVisible();
      await expect(item.getByTestId('bk-ops-grant')).toHaveCount(0);
      // In-window display state (B3-Q3): only withdrawal is offered while the visit is underway.
      await page.route('**/api/ops/visit-consent/open', async (r) => {
        const res = await r.fetch();
        const body = await res.json();
        await r.fulfill({ response: res, json: { ...body, items: body.items.map((i: Record<string, unknown>) => ({ ...i, phase: 'in_window' })) } });
      });
      await page.reload();
      await expect(item).toContainText(T(lang, 'bk.badge.in_window'));
      await expect(item.getByTestId('bk-ops-withdraw')).toBeVisible();
      await shot(page, info, lang, 'm06-11-ops-withdraw');
      await page.unroute('**/api/ops/visit-consent/open');
      await page.reload();
      await item.getByTestId('bk-ops-withdraw').click();
      await dialogButton(page, T(lang, 'bk.ops.withdraw')).click();
      await expect(page.getByTestId('bk-ops-notice')).toHaveText(T(lang, 'bk.ops.done'));
      const li = await otherDevice(browser, baseURL!, 'p-li-daughter');
      await li.page.goto(url(lang, `booking/${b.bookingId}`));
      await expect(li.page.getByTestId('bk-banner')).toHaveAttribute('data-badge', 'cancelled');
      await expect(li.page.getByTestId('bk-payment-status')).toHaveAttribute('data-status', 'released_simulated');
      await li.ctx.close();
      await b.dispose();
    });

    test('我的预约 entry, OPS link, bilingual list; reset clears bookings', async ({ page, baseURL }, info) => {
      const b = await agreedPathB(baseURL!);
      await bookVia(b.li, b.id, HOME_LI);
      await actAs(page, baseURL!, 'p-li-daughter');
      await page.goto(url(lang, 'me'));
      await expect(page.getByTestId('entry-bookings')).toContainText(T(lang, 'me.entry.bookings'));
      await page.getByTestId('entry-bookings').click();
      await expect(page.getByTestId('bk-list-active').getByTestId('booking-card')).toHaveCount(1);
      await expect(page.getByTestId('booking-card')).toHaveAttribute('data-badge', 'awaiting_venue');
      await shot(page, info, lang, 'm06-12-list');
      const op = await operatorApi(baseURL!);
      const { token } = await (await op.post('/api/ops/reset-intent', { data: {} })).json();
      expect((await op.post('/api/ops/reset', { data: { token, confirmText: '重置' } })).status()).toBe(200);
      await op.dispose();
      await actAs(page, baseURL!, 'p-li-daughter');
      await page.goto(url(lang, 'bookings'));
      await expect(page.getByTestId('bk-list-empty')).toHaveText(T(lang, 'bk.list.empty'));
      await b.dispose();
    });
  });
}
