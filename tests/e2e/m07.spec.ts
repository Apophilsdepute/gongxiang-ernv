// M07 Batch 4 (AUTH-M07-B4 §13): browser tests for the visit UI — both languages (parameterized) at
// 375 px and 1280 px (the two Playwright projects). Every behaviour under test is driven through the
// real UI; preconditions (agreed proposal, confirmed booking, a clock position) use the accepted APIs,
// as in the M06 browser tests. Throwaway e2e server and database; every test starts from the reset
// baseline, which resets the demo clock. Nothing external is ever contacted (fixtures.ts aborts and
// fails any non-local request).
import type { Page, TestInfo } from '@playwright/test';
import { expect, LANGS, T, test, url } from './fixtures.ts';
import { resetToBaseline, operatorApi } from './fixtures.ts';
import {
  actAs,
  awaitingA,
  clockTo,
  confirmedA,
  confirmedB,
  dialogButton,
  expectNoOverflow,
  inProgressA,
  openBooking,
  otherDevice,
  panelState,
  personaApi,
  reauthorizeLi,
  revokeLi,
  visitAct,
} from './m07-support.ts';

const shot = (page: Page, info: TestInfo, lang: string, name: string) =>
  page.screenshot({ path: `test-results/screens/${info.project.name}/${lang}-${name}.png`, fullPage: true });

for (const lang of LANGS) {
  test.describe(`[${lang}] M07`, () => {
    test('@smoke normal visit: arrive → recipient grants arrival → check-in → check-out → requester confirms → completed, paid out', async ({ page, baseURL }, info) => {
      const id = await confirmedA(baseURL!);
      await clockTo(baseURL!, id, 'A');
      await actAs(page, baseURL!, 'p-chen');
      await openBooking(page, lang, id);
      await expect(panelState(page)).toHaveAttribute('data-state', 'scheduled');
      await visitAct(page, lang, 'arrive');
      await expect(panelState(page)).toHaveAttribute('data-state', 'arrived');
      await actAs(page, baseURL!, 'p-wang');
      await openBooking(page, lang, id);
      await expect(page.getByTestId('visit-panel')).toContainText(T(lang, 'visit.arrivalNote'));
      await visitAct(page, lang, 'arrival_grant');
      await expect(panelState(page)).toHaveAttribute('data-state', 'arrival_confirmed');
      await actAs(page, baseURL!, 'p-chen');
      await openBooking(page, lang, id);
      await visitAct(page, lang, 'check_in');
      await expect(panelState(page)).toHaveAttribute('data-state', 'in_progress');
      await visitAct(page, lang, 'check_out');
      await expect(panelState(page)).toHaveAttribute('data-state', 'awaiting_review');
      await expect(page.getByTestId('visit-money')).toHaveAttribute('data-money', 'held');
      await actAs(page, baseURL!, 'p-wang');
      await openBooking(page, lang, id);
      await expect(page.getByTestId('visit-review-note')).toBeVisible();
      await shot(page, info, lang, 'm07-01-awaiting-review');
      await expectNoOverflow(page);
      await visitAct(page, lang, 'confirm');
      await expect(panelState(page)).toHaveAttribute('data-effective', 'closed:completed');
      await expect(page.getByTestId('visit-status')).toContainText(T(lang, 'visit.closed.completed'));
      await expect(page.getByTestId('visit-money')).toHaveAttribute('data-money', 'paid_out');
      await shot(page, info, lang, 'm07-02-completed');
    });

    test('arrival refusal: the recipient refuses at arrival → closed, released; the companion can never check in', async ({ page, baseURL }, info) => {
      const id = await confirmedA(baseURL!);
      await clockTo(baseURL!, id, 'A');
      await actAs(page, baseURL!, 'p-chen');
      await openBooking(page, lang, id);
      await visitAct(page, lang, 'arrive');
      await expect(panelState(page)).toHaveAttribute('data-state', 'arrived');
      await actAs(page, baseURL!, 'p-wang');
      await openBooking(page, lang, id);
      await expect(page.getByTestId('visit-arrival-refuse')).toBeVisible();
      await visitAct(page, lang, 'arrival_refuse');
      await expect(panelState(page)).toHaveAttribute('data-effective', 'closed:arrival_refused');
      await expect(page.getByTestId('visit-refused')).toContainText(T(lang, 'visit.refusedNote'));
      await expect(page.getByTestId('visit-money')).toHaveAttribute('data-money', 'released');
      await shot(page, info, lang, 'm07-03-refused');
      await actAs(page, baseURL!, 'p-chen');
      await openBooking(page, lang, id);
      await expect(panelState(page)).toHaveAttribute('data-effective', 'closed:arrival_refused');
      await expect(page.getByTestId('visit-check-in')).toHaveCount(0);
      await expect(page.getByTestId('visit-arrive')).toHaveCount(0);
    });

    test('dispute → moderator: the requester disputes with a structured reason; the moderator releases; the requester sees the outcome', async ({ page, baseURL }, info) => {
      const id = await confirmedA(baseURL!);
      await awaitingA(baseURL!, id);
      await actAs(page, baseURL!, 'p-wang');
      await openBooking(page, lang, id);
      await visitAct(page, lang, 'dispute', async () => {
        await page.getByTestId('visit-dispute-reason').selectOption('visit_shorter_than_agreed');
      });
      await expect(panelState(page)).toHaveAttribute('data-state', 'disputed');
      await expect(page.getByTestId('visit-confirm')).toHaveCount(0);
      await actAs(page, baseURL!, 'p-moderator');
      await page.goto(url(lang, 'mod'));
      const item = page.locator(`[data-testid="modv-visit"][data-booking="${id}"]`);
      await expect(item).toBeVisible();
      await expect(item).toContainText(T(lang, 'dispute.reason.visit_shorter_than_agreed'));
      await shot(page, info, lang, 'm07-04-moderator-queue');
      await expectNoOverflow(page);
      await item.getByTestId('modv-release').click();
      await dialogButton(page, T(lang, 'modv.action.release')).click();
      await expect(page.getByTestId('modv-done')).toBeVisible();
      await expect(page.locator(`[data-testid="modv-visit"][data-booking="${id}"]`)).toHaveCount(0);
      await actAs(page, baseURL!, 'p-wang');
      await openBooking(page, lang, id);
      await expect(panelState(page)).toHaveAttribute('data-effective', 'closed:moderator_release');
      await expect(page.getByTestId('visit-money')).toHaveAttribute('data-money', 'released');
    });

    test('no-show: after S+30 the requester reports the companion did not come → closed, released', async ({ page, baseURL }, info) => {
      const id = await confirmedA(baseURL!);
      await clockTo(baseURL!, id, 'S', 30);
      await actAs(page, baseURL!, 'p-wang');
      await openBooking(page, lang, id);
      await visitAct(page, lang, 'no_show');
      await expect(panelState(page)).toHaveAttribute('data-effective', 'closed:companion_no_show');
      await expect(page.getByTestId('visit-status')).toContainText(T(lang, 'visit.closed.companion_no_show'));
      await expect(page.getByTestId('visit-money')).toHaveAttribute('data-money', 'released');
      await shot(page, info, lang, 'm07-05-no-show');
    });

    test('late cancellation: shortly before the start the requester cancels (accepted M06 path) → cancelled; no visit actions remain', async ({ page, baseURL }, info) => {
      const id = await confirmedA(baseURL!);
      await clockTo(baseURL!, id, 'A');
      await actAs(page, baseURL!, 'p-wang');
      await openBooking(page, lang, id);
      await page.getByTestId('bk-cancel').click();
      await dialogButton(page, T(lang, 'bk.action.cancel')).click();
      await expect(page.getByTestId('bk-banner')).toHaveAttribute('data-badge', 'cancelled');
      await expect(panelState(page)).toHaveAttribute('data-effective', 'cancelled');
      await expect(page.getByTestId('visit-arrive')).toHaveCount(0);
      await expect(page.getByTestId('visit-no-show')).toHaveCount(0);
      await shot(page, info, lang, 'm07-06-late-cancel');
    });
  });
}

// ---- Targeted scenarios (one language each; both viewports through the projects) ----------------

test('[zh-CN] OPS accountless arrival: the operator records the recipient\'s arrival decision in the neutral channel', async ({ page, baseURL }) => {
  const lang = 'zh-CN';
  const id = await confirmedB(baseURL!);
  await clockTo(baseURL!, id, 'A');
  const chen = await personaApi(baseURL!, 'p-chen');
  expect((await chen.post(`/api/bookings/${id}/visit/arrive`, { expectedVersion: 0 })).status).toBe(200);
  await chen.dispose();
  await actAs(page, baseURL!, 'p-li-daughter');
  await page.goto(url(lang, 'ops-visits'));
  // the clock and sweep do not clear the persona; only opening the arrival simulation does
  expect(((await (await page.request.get('/api/session')).json()) as { actingPersonaId: string | null }).actingPersonaId).toBe('p-li-daughter');
  await page.getByTestId('ops-arrival-open').click();
  const item = page.locator(`[data-testid="ops-arrival-item"][data-booking="${id}"]`);
  await expect(item).toHaveAttribute('data-state', 'arrived');
  await expect(page.getByTestId('ops-arrival')).not.toContainText('李');
  await expectNoOverflow(page);
  await item.getByTestId('ops-channel-arrival-grant').click();
  await dialogButton(page, T(lang, 'opsv.channel.arrival_grant')).click();
  await expect(page.getByTestId('ops-arrival-done')).toBeVisible();
  // the acting persona was cleared on the server: the manager could not be the actor
  expect(((await (await page.request.get('/api/session')).json()) as { actingPersonaId: string | null }).actingPersonaId).toBeNull();
  await actAs(page, baseURL!, 'p-chen');
  await openBooking(page, lang, id);
  await expect(panelState(page)).toHaveAttribute('data-state', 'arrival_confirmed');
});

test('[en] STOP and emergency: the simulated-emergency warning, an urgent structured incident, STOP → needs review; moderator urgent-first triage and close', async ({ page, baseURL }, info) => {
  const lang = 'en';
  const id = await confirmedA(baseURL!);
  await inProgressA(baseURL!, id);
  const chen = await personaApi(baseURL!, 'p-chen');
  expect((await chen.post(`/api/bookings/${id}/visit/incidents`, { category: 'other', severity: 'routine' })).status).toBe(200);
  await chen.dispose();
  await actAs(page, baseURL!, 'p-wang');
  await openBooking(page, lang, id);
  // emergency: the warning is shown before anything happens; cancelled here
  await page.getByTestId('visit-emergency').click();
  await expect(page.getByTestId('visit-emergency-warning')).toHaveText('Demo: no emergency service or contact was notified');
  await page.getByRole('dialog').getByRole('button', { name: T(lang, 'confirm.cancel') }).click();
  // an urgent structured incident (no free text exists in the form)
  await page.getByTestId('visit-file-incident').click();
  await page.getByTestId('visit-incident-category').selectOption('safety_concern');
  await page.getByTestId('visit-incident-severity').selectOption('urgent');
  await expect(page.getByTestId('visit-emergency-warning')).toBeVisible();
  await expect(page.getByRole('dialog').locator('textarea, input[type="text"]')).toHaveCount(0);
  await dialogButton(page, T(lang, 'visit.action.file_incident')).click();
  await expect(page.getByTestId('visit-done')).toHaveText(T(lang, 'visit.incident.done'));
  // STOP is always available to the recipient while the visit is open
  await visitAct(page, lang, 'stop');
  await expect(panelState(page)).toHaveAttribute('data-state', 'needs_review');
  await expect(page.getByTestId('visit-stop')).toBeVisible(); // still offered (recorded, never hidden)
  // the moderator: urgent first, triage then close
  await actAs(page, baseURL!, 'p-moderator');
  await page.goto(url(lang, 'mod'));
  const incidents = page.getByTestId('modv-incident');
  await expect(incidents).toHaveCount(2);
  await expect(incidents.first()).toHaveAttribute('data-severity', 'urgent');
  await expect(incidents.first().getByTestId('modv-demo-notice')).toHaveText('Demo: no emergency service or contact was notified');
  await shot(page, info, lang, 'm07-07-incidents');
  await incidents.first().getByTestId('modv-triage').click();
  await dialogButton(page, T(lang, 'modv.action.triage')).click();
  await expect(page.locator('[data-testid="modv-incident"][data-status="triaged"]')).toHaveCount(1);
  await page.locator('[data-testid="modv-incident"][data-status="triaged"]').getByTestId('modv-close').click();
  await dialogButton(page, T(lang, 'modv.action.close')).click();
  await expect(page.getByTestId('modv-incident')).toHaveCount(1);
  await expect(page.getByTestId('modv-incident').first()).toHaveAttribute('data-severity', 'routine');
});

test('[zh-CN] auto-settlement only after D AND an explicit sweep; a repeated targeted sweep is a harmless no-op', async ({ page, baseURL }, info) => {
  const lang = 'zh-CN';
  const id = await confirmedA(baseURL!);
  await awaitingA(baseURL!, id);
  await actAs(page, baseURL!, 'p-wang'); // an operator session acting as the requester: the booking's operator tools are shown
  await openBooking(page, lang, id);
  await expect(page.getByTestId('ops-booking-tools')).toBeVisible();
  await page.getByTestId('ops-clock-to-D').click();
  await expect(page.getByTestId('ops-clock')).toHaveAttribute('data-simulated', '1');
  await page.reload();
  await expect(panelState(page)).toHaveAttribute('data-state', 'awaiting_review'); // the clock alone settles nothing
  await page.getByTestId('ops-sweep-one').click();
  await expect(page.locator('[data-testid="ops-sweep-results"] li')).toHaveAttribute('data-outcome', 'settled');
  await expect(panelState(page)).toHaveAttribute('data-effective', 'closed:auto_settled');
  await expect(page.getByTestId('visit-money')).toHaveAttribute('data-money', 'paid_out');
  await shot(page, info, lang, 'm07-08-auto-settled');
  await expectNoOverflow(page);
  await page.getByTestId('ops-sweep-one').click();
  await expect(page.locator('[data-testid="ops-sweep-results"] li')).toHaveAttribute('data-outcome', 'skipped');
  await expect(page.getByTestId('visit-money')).toHaveAttribute('data-money', 'paid_out');
});

test('[en] revocation in the window, then re-authorization: history readable again, no M07 action except the non-blocking incident exception', async ({ page, baseURL }) => {
  const lang = 'en';
  const id = await confirmedB(baseURL!);
  await clockTo(baseURL!, id, 'A');
  const chen = await personaApi(baseURL!, 'p-chen');
  expect((await chen.post(`/api/bookings/${id}/visit/arrive`, { expectedVersion: 0 })).status).toBe(200);
  await chen.dispose();
  await actAs(page, baseURL!, 'p-li-daughter');
  await openBooking(page, lang, id);
  await revokeLi(baseURL!);
  await expect(page.getByTestId('bk-denied')).toBeVisible({ timeout: 10_000 }); // live re-read: access gone
  await reauthorizeLi(baseURL!);
  await actAs(page, baseURL!, 'p-li-daughter');
  await openBooking(page, lang, id);
  await expect(panelState(page)).toHaveAttribute('data-effective', 'closed:authority_revoked');
  await expect(page.getByTestId('visit-money')).toHaveAttribute('data-money', 'released');
  for (const a of ['arrive', 'arrival-grant', 'check-in', 'confirm', 'dispute', 'no-show', 'stop']) await expect(page.getByTestId(`visit-${a}`)).toHaveCount(0);
});

test('[zh-CN] D3 removal: an open meeting-detail sheet disappears as soon as the visit leaves the D3 states', async ({ page, baseURL }) => {
  const lang = 'zh-CN';
  const id = await confirmedB(baseURL!);
  await clockTo(baseURL!, id, 'A');
  await actAs(page, baseURL!, 'p-chen');
  await openBooking(page, lang, id);
  await page.getByTestId('bk-d3-open').click();
  await expect(page.getByTestId('bk-d3-detail')).toBeVisible();
  const detail = (await page.getByTestId('bk-d3-detail').innerText()).trim();
  expect(detail.length).toBeGreaterThan(0);
  // the recipient (accountless, OPS channel) stops before arrival → no longer a D3 state
  const op = await operatorApi(baseURL!);
  expect((await op.post('/api/ops/arrival-consent/open', { data: {} })).status()).toBe(200);
  expect((await op.post('/api/ops/arrival-consent/stop', { data: { bookingId: id, expectedVersion: 0 } })).status()).toBe(200);
  await op.dispose();
  await expect(page.getByTestId('bk-d3-sheet')).toHaveCount(0, { timeout: 10_000 });
  await expect(page.getByTestId('bk-d3-open')).toHaveCount(0);
  await expect(page.locator('main')).not.toContainText(detail); // the private detail is no longer rendered
});

test('[en] notices: own simulated notices only, labelled; a persona switch shows only the new persona\'s notices', async ({ page, baseURL }) => {
  const lang = 'en';
  const id = await confirmedA(baseURL!);
  await awaitingA(baseURL!, id);
  await actAs(page, baseURL!, 'p-wang');
  await page.goto(url(lang, 'notices'));
  await expect(page.getByTestId('notices-label')).toHaveText('Simulated notice, no SMS or WeChat sent');
  const items = page.getByTestId('notice-item');
  await expect(items.first()).toBeVisible();
  for (const el of await items.all()) await expect(el).toHaveAttribute('data-booking', id);
  await expect(page.locator('[data-testid="notice-item"][data-type="companion_arrived"]')).toHaveCount(1);
  await page.locator('[data-testid="notice-item"][data-type="companion_arrived"]').click();
  await expect(page).toHaveURL(new RegExp(`#/booking/${id}`));
  await actAs(page, baseURL!, 'p-zhou');
  await page.goto(url(lang, 'notices'));
  await expect(page.getByTestId('notices-empty')).toBeVisible();
  await actAs(page, baseURL!, 'p-moderator');
  await page.goto(url(lang, 'notices'));
  await expect(page.getByTestId('notices-empty')).toBeVisible();
});

test('[zh-CN] reset clears old M07 state: the open booking screen is dropped and the booking no longer exists', async ({ page, baseURL, browser }) => {
  const lang = 'zh-CN';
  const id = await confirmedA(baseURL!);
  await inProgressA(baseURL!, id);
  await actAs(page, baseURL!, 'p-chen');
  await openBooking(page, lang, id);
  const op = await operatorApi(baseURL!);
  await resetToBaseline(op);
  const clock = (await (await op.get('/api/ops/clock')).json()) as { simulated: boolean };
  expect(clock.simulated).toBe(false);
  await op.dispose();
  await expect(page.getByTestId('visit-panel')).toHaveCount(0, { timeout: 10_000 });
  await actAs(page, baseURL!, 'p-chen');
  await page.goto(url(lang, `booking/${id}`));
  await expect(page.getByTestId('bk-denied')).toBeVisible();
  void browser;
});

test('[en] stale expectedVersion: a confirmation on an outdated screen is refused, explained and re-read — never re-sent', async ({ page, baseURL }) => {
  const lang = 'en';
  const id = await confirmedA(baseURL!);
  await awaitingA(baseURL!, id);
  await actAs(page, baseURL!, 'p-wang');
  // keep this screen on its first (soon outdated) projection until the refusal is seen
  let cached: string | null = null;
  let freeze = true;
  let confirmPosts = 0;
  await page.route(`**/api/bookings/${id}/visit/confirm`, async (route) => {
    confirmPosts++;
    freeze = false; // the re-read AFTER the refusal must reach the server (review B4 L-7)
    await route.continue();
  });
  await page.route(`**/api/bookings/${id}`, async (route) => {
    if (route.request().method() !== 'GET') return route.continue();
    if (freeze && cached) return route.fulfill({ status: 200, contentType: 'application/json', body: cached });
    const r = await route.fetch();
    const body = await r.text();
    if (!cached) cached = body;
    return route.fulfill({ response: r, body });
  });
  await openBooking(page, lang, id);
  await expect(panelState(page)).toHaveAttribute('data-version', '4');
  // meanwhile, on another device, the same requester disputes (visit version 5)
  const wang = await personaApi(baseURL!, 'p-wang');
  expect((await wang.post(`/api/bookings/${id}/visit/dispute`, { expectedVersion: 4, reasonCode: 'other' })).status).toBe(200);
  await wang.dispose();
  await visitAct(page, lang, 'confirm');
  await expect(page.getByTestId('visit-error')).toHaveText(T(lang, 'visit.err.stale'));
  // the refusal's own re-read shows the authoritative state at once (well before the 3 s poll)
  await expect(panelState(page)).toHaveAttribute('data-state', 'disputed', { timeout: 2_500 });
  expect(confirmPosts).toBe(1); // exactly one POST: no automatic re-submission
});

test('[zh-CN] moderator: an open blocking incident offers release only; triage makes payout available', async ({ page, baseURL }) => {
  const lang = 'zh-CN';
  const id = await confirmedA(baseURL!);
  await awaitingA(baseURL!, id);
  const wang = await personaApi(baseURL!, 'p-wang');
  expect((await wang.post(`/api/bookings/${id}/visit/dispute`, { expectedVersion: 4, reasonCode: 'conduct_concern' })).status).toBe(200);
  expect((await wang.post(`/api/bookings/${id}/visit/incidents`, { category: 'conduct_concern', severity: 'routine' })).status).toBe(200);
  await wang.dispose();
  await actAs(page, baseURL!, 'p-moderator');
  await page.goto(url(lang, 'mod'));
  const visit = page.locator(`[data-testid="modv-visit"][data-booking="${id}"]`);
  await expect(visit.getByTestId('modv-payout-blocked')).toBeVisible();
  await expect(visit.getByTestId('modv-payout')).toHaveCount(0);
  await expect(visit.getByTestId('modv-release')).toBeVisible();
  await page.getByTestId('modv-incident').first().getByTestId('modv-triage').click();
  await dialogButton(page, T(lang, 'modv.action.triage')).click();
  await expect(visit.getByTestId('modv-payout')).toBeVisible();
  await visit.getByTestId('modv-payout').click();
  await dialogButton(page, T(lang, 'modv.action.payout')).click();
  await expect(visit).toHaveCount(0);
  const mod = await personaApi(baseURL!, 'p-moderator');
  expect((await mod.get(`/api/bookings/${id}/meeting-detail`)).status).toBe(404); // never D3 for the moderator
  await mod.dispose();
  await expect(page.locator('main')).not.toContainText('王阿姨');
});

void otherDevice;

test('[zh-CN] an open confirmation closes when the server no longer offers its action; nothing is sent (review B4 M-1)', async ({ page, baseURL }) => {
  const lang = 'zh-CN';
  const id = await confirmedA(baseURL!);
  await awaitingA(baseURL!, id);
  await actAs(page, baseURL!, 'p-wang');
  let confirmPosts = 0;
  await page.route(`**/api/bookings/${id}/visit/confirm`, async (route) => {
    confirmPosts++;
    await route.continue();
  });
  await openBooking(page, lang, id);
  await page.getByTestId('visit-confirm').click();
  await expect(page.getByRole('dialog')).toBeVisible();
  // another device disputes: the next poll shows `disputed`, where confirmation is no longer offered
  const wang = await personaApi(baseURL!, 'p-wang');
  expect((await wang.post(`/api/bookings/${id}/visit/dispute`, { expectedVersion: 4, reasonCode: 'other' })).status).toBe(200);
  await wang.dispose();
  await expect(panelState(page)).toHaveAttribute('data-state', 'disputed', { timeout: 10_000 });
  await expect(page.getByRole('dialog')).toHaveCount(0);
  expect(confirmPosts).toBe(0);
});

test('[en] STOP after check-in: the confirmation does not promise a release (the outcome is a moderator review)', async ({ page, baseURL }) => {
  const lang = 'en';
  const id = await confirmedA(baseURL!);
  await inProgressA(baseURL!, id);
  await actAs(page, baseURL!, 'p-wang');
  await openBooking(page, lang, id);
  await page.getByTestId('visit-stop').click();
  await expect(page.getByTestId('visit-review-note-stop')).toHaveText(T(lang, 'visit.confirm.review'));
  await expect(page.getByTestId('visit-release-note')).toHaveCount(0);
  await dialogButton(page, T(lang, 'visit.action.stop')).click();
  await expect(panelState(page)).toHaveAttribute('data-state', 'needs_review');
  await expect(page.getByTestId('visit-money')).toHaveAttribute('data-money', 'held');
});

// ---- AUTH-M07-B4-FIX-1: the M03 moderator rows under wider font metrics (CI-runner-like stress) ----
// Test-only font stress through the DOM style API (CSSOM; the production CSP is unchanged). Every text
// element under <main> is scaled by `k` from its own computed size, as the diagnostic probe did.
// FIX-2: deterministic. All earlier stress is removed first, every element's unscaled size is read
// before any is written, then exactly `k` is applied to every element. An element that a poll
// re-rendered between two scales can therefore never inherit an earlier scale and be scaled twice
// (k²). Every element present is scaled by exactly k, as before; the stress is never weaker.
async function scaleFonts(page: Page, k: number) {
  const applied = await page.evaluate((k) => {
    const els = [...document.querySelectorAll<HTMLElement>('main *')];
    for (const e of els) e.style.fontSize = '';
    const base = els.map((e) => parseFloat(getComputedStyle(e).fontSize));
    els.forEach((e, i) => (e.style.fontSize = `${base[i]! * k}px`));
    // self-check: every element now measures exactly k × its unscaled size
    return els.every((e, i) => Math.abs(parseFloat(getComputedStyle(e).fontSize) - base[i]! * k) < 0.01);
  }, k);
  expect(applied, `font stress ×${k} applied exactly`).toBe(true);
}
// FIX-2 failure context: page width plus every element under <main> that leaves the viewport or its
// enclosing card/section, with its section, test id, geometry and leading text.
async function layoutReport(page: Page) {
  return page.evaluate(() => {
    const out: string[] = [];
    for (const e of document.querySelectorAll<HTMLElement>('main *')) {
      const b = e.getBoundingClientRect();
      if (!b.width) continue;
      const card = e.parentElement?.closest('.card, section')?.getBoundingClientRect();
      if (b.right > window.innerWidth + 0.5 || b.left < -0.5 || (card && (b.right > card.right + 0.5 || b.left < card.left - 0.5))) {
        const sec = e.closest('section')?.getAttribute('data-testid') ?? '-';
        const id = e.getAttribute('data-testid') ?? e.tagName.toLowerCase();
        out.push(`${sec}/${id} L${b.left.toFixed(0)} R${b.right.toFixed(0)} card ${card ? `${card.left.toFixed(0)}–${card.right.toFixed(0)}` : '-'} "${e.innerText.replace(/\s+/g, ' ').slice(0, 40)}"`);
      }
    }
    return { sw: document.documentElement.scrollWidth, w: window.innerWidth, outside: out };
  });
}
for (const lang of LANGS) {
  test(`[${lang}] moderator desk under wider font metrics: the prohibited-service badge stays whole, View stays usable, no horizontal overflow (FIX-1)`, async ({ page, baseURL }, info) => {
    const id = await confirmedA(baseURL!);
    await awaitingA(baseURL!, id);
    const wang = await personaApi(baseURL!, 'p-wang');
    expect((await wang.post(`/api/bookings/${id}/visit/dispute`, { expectedVersion: 4, reasonCode: 'visit_shorter_than_agreed' })).status).toBe(200);
    await wang.dispose();
    await actAs(page, baseURL!, 'p-moderator');
    await page.goto(url(lang, 'mod'));
    await expect(page.getByTestId('modv-visit')).toBeVisible();
    const prohibited = page.locator('[data-testid="mod-open"] .badge.warn').first();
    await expect(prohibited).toBeVisible();
    const fullText = (await prohibited.innerText()).replace(/\s+/g, ' ').trim();
    expect(fullText).toBe(T(lang, 'severity.prohibited' as never));
    // FIX-2: the M07 queue's two decision controls (both offered: no blocking incident in this scenario)
    const payout = page.getByTestId('modv-visit').getByTestId('modv-payout');
    const release = page.getByTestId('modv-visit').getByTestId('modv-release');
    await expect(payout).toBeVisible();
    await expect(release).toBeVisible();
    const labels = { payout: T(lang, 'modv.action.payout'), release: T(lang, 'modv.action.release') };
    for (const k of [1, 1.08, 1.16, 1.25]) {
      await scaleFonts(page, k);
      const ctx = `[${lang} ${info.project.name} ×${k}]`;
      const rep = await layoutReport(page);
      const why = `${ctx} page ${rep.sw}/${rep.w}; outside their card or the viewport: ${rep.outside.join(' | ') || 'none'}`;
      expect(rep.sw, why).toBeLessThanOrEqual(rep.w);
      expect(rep.outside, why).toEqual([]);
      await expectNoOverflow(page);
      // the payout/release controls: inside their card, not overlapping, full labels, visible, touch-sized
      const b = await page.getByTestId('modv-visit').first().evaluate((card) => {
        const c = card.getBoundingClientRect();
        const one = (id: string) => {
          const e = card.querySelector<HTMLElement>(`[data-testid="${id}"]`)!;
          const r = e.getBoundingClientRect();
          return { inCard: r.left >= c.left - 0.5 && r.right <= c.right + 0.5, text: e.innerText.replace(/\s+/g, ' ').trim(), clipped: e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + 1, w: r.width, h: r.height, l: r.left, t: r.top, rt: r.right, b: r.bottom };
        };
        const p = one('modv-payout');
        const r = one('modv-release');
        const overlap = p.l < r.rt - 0.5 && r.l < p.rt - 0.5 && p.t < r.b - 0.5 && r.t < p.b - 0.5;
        return { p, r, overlap, inViewport: Math.max(p.rt, r.rt) <= window.innerWidth + 0.5 };
      });
      expect(
        { payoutInCard: b.p.inCard, releaseInCard: b.r.inCard, overlap: b.overlap, inViewport: b.inViewport, payoutClipped: b.p.clipped, releaseClipped: b.r.clipped, payoutText: b.p.text, releaseText: b.r.text },
        `${ctx} payout/release geometry ${JSON.stringify(b)}`,
      ).toEqual({ payoutInCard: true, releaseInCard: true, overlap: false, inViewport: true, payoutClipped: false, releaseClipped: false, payoutText: labels.payout, releaseText: labels.release });
      for (const x of [b.p, b.r]) {
        expect(x.w, `${ctx} control width`).toBeGreaterThanOrEqual(48);
        expect(x.h, `${ctx} control height (touch target)`).toBeGreaterThanOrEqual(48);
      }
      const r = await prohibited.evaluate((e) => ({ right: e.getBoundingClientRect().right, w: window.innerWidth, clipped: e.scrollWidth > e.clientWidth + 1, text: (e as HTMLElement).innerText.replace(/\s+/g, ' ').trim() }));
      expect(r.right, `badge right edge at ×${k}`).toBeLessThanOrEqual(r.w);
      expect(r.clipped, `badge clipped at ×${k}`).toBe(false);
      expect(r.text).toBe(fullText); // the complete wording, never truncated
      // geometry inside the row and the card (targeted review L-3): the badge/View column stays within its
      // row, View never overlaps the badge or the text column, and the row stays within the card
      const g = await page.locator('[data-testid="mod-open"] a.list-item').first().evaluate((row) => {
        const box = (e: Element | null) => e!.getBoundingClientRect();
        const card = box(row.closest('section'));
        const rowBox = box(row);
        const text = box(row.querySelector(':scope > span:first-child'));
        const end = box(row.querySelector('.list-end'));
        const badge = box(row.querySelector('.badge'));
        const view = box(row.querySelector('.chevron'));
        const overlap = (a: DOMRect, b: DOMRect) => a.left < b.right - 0.5 && b.left < a.right - 0.5 && a.top < b.bottom - 0.5 && b.top < a.bottom - 0.5;
        return {
          rowInCard: rowBox.right <= card.right + 0.5,
          endInRow: end.right <= rowBox.right + 0.5 && end.left >= rowBox.left - 0.5,
          viewInEnd: view.left >= end.left - 0.5 && view.right <= end.right + 0.5,
          viewOverlapsBadge: overlap(view, badge),
          viewOverlapsText: overlap(view, text),
          badgeOverlapsText: overlap(badge, text),
        };
      });
      expect(g, `row geometry at ×${k}`).toEqual({ rowInCard: true, endInRow: true, viewInEnd: true, viewOverlapsBadge: false, viewOverlapsText: false, badgeOverlapsText: false });
    }
    await shot(page, info, lang, 'm07-09-mod-desk-wide-fonts');
    // FIX-2: both decision controls stay usable under the stress: each opens its own confirmation;
    // cancelling sends nothing and leaves the visit unresolved
    let resolvePosts = 0;
    await page.route(`**/api/mod/visits/${id}/resolve`, async (route) => {
      resolvePosts++;
      await route.continue();
    });
    for (const [ctl, label] of [[payout, labels.payout], [release, labels.release]] as const) {
      await ctl.click();
      await expect(dialogButton(page, label)).toBeVisible();
      // the confirmation itself under the same ×1.25 stress (targeted review FIX-2 L-2): both of its
      // buttons stay inside the dialog with their full labels, and the page does not widen
      await scaleFonts(page, 1.25);
      const d = await page.getByRole('dialog').evaluate((dlg) => {
        const c = dlg.getBoundingClientRect();
        return [...dlg.querySelectorAll<HTMLElement>('button')].map((e) => {
          const r = e.getBoundingClientRect();
          return { text: e.innerText.replace(/\s+/g, ' ').trim(), inDialog: r.left >= c.left - 0.5 && r.right <= c.right + 0.5, inViewport: r.left >= -0.5 && r.right <= window.innerWidth + 0.5, clipped: e.scrollWidth > e.clientWidth + 1 };
        });
      });
      const dctx = `[${lang} ${info.project.name} ×1.25 dialog] ${JSON.stringify(d)}`;
      expect(d.map((x) => x.text), dctx).toEqual([T(lang, 'confirm.cancel'), label]);
      for (const x of d) expect({ inDialog: x.inDialog, inViewport: x.inViewport, clipped: x.clipped }, dctx).toEqual({ inDialog: true, inViewport: true, clipped: false });
      await expectNoOverflow(page);
      await page.getByRole('dialog').getByRole('button', { name: T(lang, 'confirm.cancel') }).click();
      await expect(page.getByRole('dialog')).toHaveCount(0);
    }
    expect(resolvePosts).toBe(0);
    await expect(page.getByTestId('modv-visit')).toHaveAttribute('data-state', 'disputed');
    // the View action stays visible and usable: it opens the case
    const row = page.locator('[data-testid="mod-open"] a.list-item').first();
    const view = row.locator('.chevron');
    await expect(view).toBeVisible();
    const caseId = await row.getAttribute('data-case');
    await view.click();
    await expect(page).toHaveURL(new RegExp(`#/mod/${caseId}`));
  });
}
