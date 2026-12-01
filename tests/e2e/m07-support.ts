// M07 Batch 4 (AUTH-M07-B4 §13): browser-test helpers for the visit UI. Setup of the PRECONDITIONS
// (an agreed proposal, a confirmed booking) uses the accepted HTTP APIs as the M06 browser tests do;
// every behaviour under test is driven through the real UI. The throwaway e2e server and database
// only; every test starts from the reset baseline (fixtures.ts), which also resets the demo clock.
import type { APIRequestContext, Browser, Page } from '@playwright/test';
import { request } from '@playwright/test';
import { FIXTURE_ORDER_REFS } from '../../src/domain/fixture.ts';
import type { Locale, MessageKey } from '../../src/client/i18n.ts';
import { expect, operatorApi, PASSCODE, T, url } from './fixtures.ts';

const REF = FIXTURE_ORDER_REFS as Record<string, string>;
export const CHEN_PROFILE = 'cp-7e2b9c4f1a08d653';
export const HOME_LI = 'mp-6a1f0c3d9b2e4802';
export const HAIDIAN = 'mp-6a1f0c3d9b2e4811';

export const dialogButton = (page: Page, label: string) => page.getByRole('dialog').getByRole('button', { name: label });

/** The page's own session becomes an operator acting as `personaId` (the demo's persona switch). */
export async function actAs(page: Page, baseURL: string, personaId: string) {
  if (page.url() !== 'about:blank') await page.goto('about:blank');
  const headers = { origin: baseURL };
  expect((await page.request.post('/api/ops/login', { data: { passcode: PASSCODE }, headers })).status()).toBe(200);
  expect((await page.request.post('/api/ops/switch', { data: { personaId }, headers })).status()).toBe(200);
}
/** A second, isolated browser context (another device). */
export async function otherDevice(browser: Browser, baseURL: string, personaId: string | null, width = 375) {
  const ctx = await browser.newContext({ baseURL, viewport: { width, height: 812 } });
  await ctx.route('**/*', (r) => (['127.0.0.1', 'localhost'].includes(new URL(r.request().url()).hostname) ? r.continue() : r.abort()));
  const page = await ctx.newPage();
  if (personaId) await actAs(page, baseURL, personaId);
  else {
    const headers = { origin: baseURL };
    expect((await page.request.post('/api/ops/login', { data: { passcode: PASSCODE }, headers })).status()).toBe(200);
  }
  return { ctx, page };
}

export type PersonaApi = {
  post: (path: string, data?: unknown) => Promise<{ status: number; body: Record<string, unknown> }>;
  get: (path: string) => Promise<{ status: number; body: Record<string, unknown> }>;
  dispose: () => Promise<void>;
};
export async function personaApi(baseURL: string, personaId: string): Promise<PersonaApi> {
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

/** Path A: 晨光 → 王阿姨's order o-wang-1 (public Haidian, Sat 12-19 10:00, 120 min); 王阿姨 books, consents and pays. */
export async function confirmedA(baseURL: string): Promise<string> {
  const chen = await personaApi(baseURL, 'p-chen');
  const wang = await personaApi(baseURL, 'p-wang');
  const c = await chen.post(`/api/discover/orders/${REF['o-wang-1']}/proposals`, { startLocal: '2026-12-19T10:00', durationMin: 120, priceFen: 8000 });
  expect(c.status).toBe(201);
  const proposalId = c.body.proposal_id as string;
  expect((await wang.post(`/api/proposals/${proposalId}/accept`, { expectedRevision: 1 })).status).toBe(200);
  const b = await wang.post(`/api/proposals/${proposalId}/booking`, { expectedRevision: 1, meetingPlaceId: HAIDIAN });
  expect(b.status).toBe(201);
  const id = b.body.booking_id as string;
  expect((await chen.post(`/api/bookings/${id}/venue`, { expectedVersion: 1, decision: 'accept' })).status).toBe(200);
  expect((await wang.post(`/api/bookings/${id}/consent`, { expectedVersion: 2, decision: 'grant' })).status).toBe(200);
  expect((await wang.post(`/api/bookings/${id}/pay`, { expectedVersion: 3, idempotencyKey: '7c9e6679-7425-40de-944b-e07fc1f90ae7' })).status).toBe(200);
  await chen.dispose();
  await wang.dispose();
  return id;
}
/** Path B: 李女士 (manager) → 晨光 for accountless 李奶奶 (home, Mon 12-21 15:00, 90 min); OPS consent; paid. */
export async function confirmedB(baseURL: string): Promise<string> {
  const li = await personaApi(baseURL, 'p-li-daughter');
  const chen = await personaApi(baseURL, 'p-chen');
  const c = await li.post(`/api/companions/${CHEN_PROFILE}/proposals`, {
    recipientId: 'r-li', category: 'chat', placeType: 'home', areaCode: 'bj-xicheng', startLocal: '2026-12-21T15:00', durationMin: 90, priceFen: 9000,
  });
  expect(c.status).toBe(201);
  const proposalId = c.body.proposal_id as string;
  expect((await chen.post(`/api/proposals/${proposalId}/accept`, { expectedRevision: 1 })).status).toBe(200);
  const b = await li.post(`/api/proposals/${proposalId}/booking`, { expectedRevision: 1, meetingPlaceId: HOME_LI });
  expect(b.status).toBe(201);
  const id = b.body.booking_id as string;
  expect((await chen.post(`/api/bookings/${id}/venue`, { expectedVersion: 1, decision: 'accept' })).status).toBe(200);
  const op = await operatorApi(baseURL);
  expect((await op.post('/api/ops/visit-consent/open', { data: {} })).status()).toBe(200);
  expect((await op.post('/api/ops/visit-consent', { data: { bookingId: id, expectedVersion: 2, decision: 'grant' } })).status()).toBe(200);
  await op.dispose();
  expect((await li.post(`/api/bookings/${id}/pay`, { expectedVersion: 3, idempotencyKey: '3f2504e0-4f89-41d3-9a0c-0305e82c3301' })).status).toBe(200);
  await li.dispose();
  await chen.dispose();
  return id;
}

/** Advance the demo clock to one of the booking's points through the OPS API (setup only). */
export async function clockTo(baseURL: string, bookingId: string, to: 'A' | 'S' | 'E' | 'G' | 'D', plusMin = 0) {
  const op = await operatorApi(baseURL);
  expect((await op.post('/api/ops/clock', { data: { bookingId, to } })).status()).toBe(200);
  for (let i = 0; i < plusMin / 15; i++) expect((await op.post('/api/ops/clock', { data: { advance: '15m' } })).status()).toBe(200);
  await op.dispose();
}

/** Open the booking as the page's acting persona and wait for the visit panel. */
export async function openBooking(page: Page, lang: Locale, bookingId: string) {
  await page.goto(url(lang, `booking/${bookingId}`));
  await expect(page.getByTestId('visit-panel')).toBeVisible();
}
/** Click a visit action and confirm it in the dialog. */
export async function visitAct(page: Page, lang: Locale, action: string, before?: () => Promise<void>) {
  await page.getByTestId(`visit-${action.replaceAll('_', '-')}`).click();
  if (before) await before();
  await dialogButton(page, T(lang, `visit.action.${action}` as MessageKey)).click();
}
export const panelState = (page: Page) => page.getByTestId('visit-panel');

/** Path A up to awaiting_review at A (setup via the accepted visit APIs): visit version 4. */
export async function awaitingA(baseURL: string, id: string) {
  await clockTo(baseURL, id, 'A');
  const chen = await personaApi(baseURL, 'p-chen');
  const wang = await personaApi(baseURL, 'p-wang');
  expect((await chen.post(`/api/bookings/${id}/visit/arrive`, { expectedVersion: 0 })).status).toBe(200);
  expect((await wang.post(`/api/bookings/${id}/visit/arrival-decision`, { expectedVersion: 1, decision: 'grant' })).status).toBe(200);
  expect((await chen.post(`/api/bookings/${id}/visit/check-in`, { expectedVersion: 2 })).status).toBe(200);
  expect((await chen.post(`/api/bookings/${id}/visit/check-out`, { expectedVersion: 3 })).status).toBe(200);
  await chen.dispose();
  await wang.dispose();
}
/** Path A in progress at A: visit version 3. */
export async function inProgressA(baseURL: string, id: string) {
  await clockTo(baseURL, id, 'A');
  const chen = await personaApi(baseURL, 'p-chen');
  const wang = await personaApi(baseURL, 'p-wang');
  expect((await chen.post(`/api/bookings/${id}/visit/arrive`, { expectedVersion: 0 })).status).toBe(200);
  expect((await wang.post(`/api/bookings/${id}/visit/arrival-decision`, { expectedVersion: 1, decision: 'grant' })).status).toBe(200);
  expect((await chen.post(`/api/bookings/${id}/visit/check-in`, { expectedVersion: 2 })).status).toBe(200);
  await chen.dispose();
  await wang.dispose();
}
/** The M02 revocation of 李女士's authorization ma-li-1 (OPS simulated recipient confirmation). */
export async function revokeLi(baseURL: string) {
  const op = await operatorApi(baseURL);
  expect((await op.post('/api/ops/recipient-confirmation/open', { data: {} })).status()).toBe(200);
  expect((await op.post('/api/ops/recipient-confirmation', { data: { authorizationId: 'ma-li-1', decision: 'revoke' } })).status()).toBe(200);
  await op.dispose();
}
/** Re-authorization (generation B): a new manager request for 李女士, confirmed by the simulated recipient. */
export async function reauthorizeLi(baseURL: string) {
  const op = await operatorApi(baseURL);
  const r = await op.post('/api/ops/manager-requests', { data: { recipientId: 'r-li', managerId: 'p-li-daughter' } });
  expect(r.status()).toBe(201);
  const id = ((await r.json()) as { id: string }).id;
  expect((await op.post('/api/ops/recipient-confirmation/open', { data: {} })).status()).toBe(200);
  expect((await op.post('/api/ops/recipient-confirmation', { data: { authorizationId: id, decision: 'confirm' } })).status()).toBe(200);
  await op.dispose();
}
/** Responsive check: the page has no horizontal overflow at the current viewport (375 or 1280 px). */
export async function expectNoOverflow(page: Page) {
  const r = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, w: window.innerWidth }));
  expect(r.sw, `horizontal overflow ${r.sw} > ${r.w}`).toBeLessThanOrEqual(r.w);
}
