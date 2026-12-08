// VI-2D Group 2 (AUTH-VI-2D): bookings and the visit. Checks the booking facts (activity, the labelled
// simulated amount, time, duration, the meeting place), each authoritative status on its own row (the
// recipient's own consent, the simulated payment, the visit state, the simulated money; none implies
// another), actions grouped by concern and exactly the server's actions_allowed, the manager never offered
// the recipient's consent, the companion never shown the recipient's identity, a payment shown only after
// the server confirmed it (one request for a double confirmation), the separate calm safety section, the
// rows of 我的预约, keyboard access and overflow. Setup uses the accepted HTTP APIs; accepted tests are
// unchanged (this file is additive).
import type { Page, Route } from '@playwright/test';
import { FIXTURE_ORDER_REFS } from '../../src/domain/fixture.ts';
import { expect, LANGS, T, test, url } from './fixtures.ts';
import { actAs, CHEN_PROFILE, dialogButton, expectNoOverflow, HAIDIAN, HOME_LI, inProgressA, confirmedA, personaApi } from './m07-support.ts';

const REF = FIXTURE_ORDER_REFS as Record<string, string>;

/** Path A up to a booking that awaits the companion's venue decision (version 1). */
async function awaitingVenue(baseURL: string): Promise<string> {
  const chen = await personaApi(baseURL, 'p-chen');
  const wang = await personaApi(baseURL, 'p-wang');
  const c = await chen.post(`/api/discover/orders/${REF['o-wang-1']}/proposals`, { startLocal: '2026-12-19T10:00', durationMin: 120, priceFen: 8000 });
  expect(c.status).toBe(201);
  const pid = c.body.proposal_id as string;
  expect((await wang.post(`/api/proposals/${pid}/accept`, { expectedRevision: 1 })).status).toBe(200);
  const b = await wang.post(`/api/proposals/${pid}/booking`, { expectedRevision: 1, meetingPlaceId: HAIDIAN });
  expect(b.status).toBe(201);
  await chen.dispose();
  await wang.dispose();
  return b.body.booking_id as string;
}

/** Path B (李女士 manages accountless 李奶奶) up to the venue accepted: awaiting the recipient's consent. */
async function managerAwaitingConsent(baseURL: string): Promise<string> {
  const li = await personaApi(baseURL, 'p-li-daughter');
  const chen = await personaApi(baseURL, 'p-chen');
  const c = await li.post(`/api/companions/${CHEN_PROFILE}/proposals`, {
    recipientId: 'r-li', category: 'chat', placeType: 'home', areaCode: 'bj-xicheng', startLocal: '2026-12-21T15:00', durationMin: 90, priceFen: 9000,
  });
  expect(c.status).toBe(201);
  const pid = c.body.proposal_id as string;
  expect((await chen.post(`/api/proposals/${pid}/accept`, { expectedRevision: 1 })).status).toBe(200);
  const b = await li.post(`/api/proposals/${pid}/booking`, { expectedRevision: 1, meetingPlaceId: HOME_LI });
  expect(b.status).toBe(201);
  const id = b.body.booking_id as string;
  expect((await chen.post(`/api/bookings/${id}/venue`, { expectedVersion: 1, decision: 'accept' })).status).toBe(200);
  await li.dispose();
  await chen.dispose();
  return id;
}

/** The server's actions_allowed for this persona and booking. */
async function serverActions(baseURL: string, persona: string, id: string): Promise<{ booking: string[]; visit: string[] }> {
  const p = await personaApi(baseURL, persona);
  const r = await p.get(`/api/bookings/${id}`);
  await p.dispose();
  const visit = (r.body.visit as { actions_allowed?: string[] } | undefined)?.actions_allowed ?? [];
  return { booking: [...(r.body.actions_allowed as string[])].sort(), visit: [...visit].sort() };
}

/** The booking action buttons rendered (bk-actions and the consent card), as action names. */
async function renderedBooking(page: Page): Promise<string[]> {
  const ids = await page.locator('[data-testid="bk-actions"] button, [data-testid="bk-consent-card"] button').evaluateAll((els) => els.map((e) => e.getAttribute('data-testid') ?? ''));
  return ids.map((id) => id.replace(/^bk-/, '').replace('-', '_')).sort();
}
async function renderedVisit(page: Page): Promise<string[]> {
  const ids = await page.getByTestId('visit-panel').locator('button[data-testid^="visit-"]').evaluateAll((els) => els.map((e) => e.getAttribute('data-testid') ?? ''));
  return ids.map((id) => id.replace(/^visit-/, '').replaceAll('-', '_')).sort();
}

for (const lang of LANGS) {
  test.describe(`VI-2D bookings and the visit [${lang}]`, () => {
    test('companion, awaiting the venue: facts, the venue group, exactly the server actions, no identity', async ({ page, baseURL }) => {
      const id = await awaitingVenue(baseURL!);
      await actAs(page, baseURL!, 'p-chen');
      await page.goto(url(lang, `booking/${id}`));
      const terms = page.getByTestId('bk-terms');
      await expect(terms.locator('.vi2d-head h2')).toHaveText(T(lang, 'category.mahjong'));
      await expect(terms.locator('.vi2d-amount-label')).toHaveText(T(lang, 'vi2d.bk.amount'));
      await expect(page.getByTestId('bk-amount')).toContainText(T(lang, 'bk.simulatedShort'));
      await expect(terms.locator('.vi2d-fact-label')).toHaveText([T(lang, 'neg.terms.start'), T(lang, 'order.duration'), T(lang, 'vi2d.bk.venue')]);
      await expect(page.getByTestId('bk-venue')).not.toBeEmpty();
      // The companion projection has no recipient identity and no consent or payment rows.
      await expect(page.getByTestId('bk-recipient')).toHaveCount(0);
      await expect(page.getByTestId('bk-consent-status')).toHaveCount(0);
      await expect(terms).not.toContainText('王阿姨');
      const allowed = await serverActions(baseURL!, 'p-chen', id);
      expect(await renderedBooking(page)).toEqual(allowed.booking);
      const venue = page.locator('[data-group="venue"]');
      await expect(venue.locator('.vi2d-group-label')).toHaveText(T(lang, 'vi2d.bk.group.venue'));
      await expect(venue.getByTestId('bk-venue-accept')).toHaveClass(/^btn$/);
      await expect(venue.getByTestId('bk-venue-decline')).toHaveClass(/danger-quiet/);
      await expect(page.getByTestId('bk-pay')).toHaveCount(0);
      await expectNoOverflow(page);
    });

    test('a manager is never offered the recipient’s own consent; consent and payment are separate rows', async ({ page, baseURL }) => {
      const id = await managerAwaitingConsent(baseURL!);
      await actAs(page, baseURL!, 'p-li-daughter');
      await page.goto(url(lang, `booking/${id}`));
      await expect(page.getByTestId('bk-banner')).toHaveAttribute('data-badge', 'awaiting_consent');
      await expect(page.getByTestId('bk-consent-status')).toHaveAttribute('data-status', 'pending');
      await expect(page.getByTestId('bk-payment-status')).toHaveAttribute('data-status', 'not_paid');
      await expect(page.getByTestId('bk-consent-status')).toHaveText(T(lang, 'bk.consent.pending'));
      await expect(page.getByTestId('bk-payment-status')).toHaveText(T(lang, 'bk.payment.not_paid'));
      await expect(page.getByTestId('bk-consent-card')).toHaveCount(0);
      const allowed = await serverActions(baseURL!, 'p-li-daughter', id);
      expect(allowed.booking).not.toContain('consent_grant');
      expect(await renderedBooking(page)).toEqual(allowed.booking);
      await expect(page.getByTestId('bk-terms').locator('.sub-title')).toHaveText(T(lang, 'vi2d.bk.status'));
      await expectNoOverflow(page);
    });

    test('the recipient consents, then pays: one request; paid only after the server answered', async ({ page, baseURL }) => {
      test.setTimeout(45_000);
      const id = await awaitingVenue(baseURL!);
      const chen = await personaApi(baseURL!, 'p-chen');
      expect((await chen.post(`/api/bookings/${id}/venue`, { expectedVersion: 1, decision: 'accept' })).status).toBe(200);
      await chen.dispose();
      await actAs(page, baseURL!, 'p-wang');
      await page.goto(url(lang, `booking/${id}`));
      // The recipient's own consent card, with exactly the server's actions.
      await expect(page.getByTestId('bk-consent-card')).toBeVisible();
      expect(await renderedBooking(page)).toEqual((await serverActions(baseURL!, 'p-wang', id)).booking);
      await page.getByTestId('bk-consent-grant').click();
      await dialogButton(page, T(lang, 'bk.action.consent_grant')).click();
      await expect(page.getByTestId('bk-consent-status')).toHaveAttribute('data-status', 'granted');
      // Consent does not imply payment.
      await expect(page.getByTestId('bk-payment-status')).toHaveAttribute('data-status', 'not_paid');
      await expect(page.locator('[data-group="pay"] .vi2d-group-label')).toHaveText(T(lang, 'vi2d.bk.group.pay'));
      let release!: () => void;
      const gate = new Promise<void>((r) => (release = r));
      let posts = 0;
      await page.route(`**/api/bookings/${id}/pay`, async (route: Route) => {
        posts++;
        await gate; // held before it reaches the server
        await route.continue();
      });
      await page.getByTestId('bk-pay').click();
      await dialogButton(page, T(lang, 'bk.action.pay')).click();
      await page.getByRole('dialog').getByRole('button').last().click({ force: true, timeout: 1000 }).catch(() => undefined);
      await page.waitForTimeout(3500); // more than one ~3 s poll
      await expect(page.getByTestId('bk-payment-status')).toHaveAttribute('data-status', 'not_paid');
      expect(posts).toBe(1);
      release();
      await expect(page.getByTestId('bk-payment-status')).toHaveAttribute('data-status', 'paid_simulated');
      expect(posts).toBe(1);
    });

    test('the visit: state and money as separate facts; safety actions in their own section', async ({ page, baseURL }) => {
      const id = await confirmedA(baseURL!);
      await inProgressA(baseURL!, id);
      for (const persona of ['p-chen', 'p-wang']) {
        await actAs(page, baseURL!, persona);
        await page.goto(url(lang, `booking/${id}`));
        const panel = page.getByTestId('visit-panel');
        await expect(panel).toHaveAttribute('data-state', 'in_progress');
        await expect(panel.locator('.vi2d-status')).toHaveCount(2);
        await expect(page.getByTestId('visit-money')).toHaveAttribute('data-money', 'held');
        const allowed = await serverActions(baseURL!, persona, id);
        expect(await renderedVisit(page)).toEqual(allowed.visit);
        const safety = page.getByTestId('vi2d-safety');
        const safetyIds = await safety.locator('button').evaluateAll((els) => els.map((e) => e.getAttribute('data-testid')));
        for (const s of safetyIds) expect(['visit-stop', 'visit-emergency', 'visit-file-incident']).toContain(s);
        expect(safetyIds.length).toBe(allowed.visit.filter((a) => ['stop', 'emergency', 'file_incident'].includes(a)).length);
        if (safetyIds.length > 0) {
          await expect(safety.locator('h3')).toHaveText(T(lang, 'vi2d.visit.safety'));
          await expect(safety).toContainText(T(lang, 'vi2d.visit.safetyNote'));
        }
        // Nothing in the progress group is a safety action.
        await expect(page.getByTestId('visit-actions').locator('[data-testid="visit-stop"], [data-testid="visit-emergency"]')).toHaveCount(0);
        await expectNoOverflow(page);
      }
      // The emergency confirmation keeps the approved demo warning; nothing is contacted.
      await actAs(page, baseURL!, 'p-chen');
      await page.goto(url(lang, `booking/${id}`));
      if (await page.getByTestId('visit-emergency').count()) {
        await page.getByTestId('visit-emergency').focus();
        await page.keyboard.press('Enter');
        await expect(page.getByTestId('visit-emergency-warning')).toHaveText(T(lang, 'visit.emergency.warning'));
        await page.getByRole('dialog').getByRole('button').first().click();
      }
    });

    test('我的预约: rows show the activity, the labelled amount and the server badge', async ({ page, baseURL }) => {
      await awaitingVenue(baseURL!);
      await actAs(page, baseURL!, 'p-wang');
      await page.goto(url(lang, 'bookings'));
      const row = page.getByTestId('bk-list-active').getByTestId('booking-card');
      await expect(row).toHaveCount(1);
      await expect(row).toHaveAttribute('data-badge', 'awaiting_venue');
      await expect(row.locator('.vi2d-pill')).toHaveText(T(lang, 'bk.badge.awaiting_venue'));
      await expect(row.locator('.vi2d-proposal-amount small')).toHaveText(T(lang, 'vi2d.bk.amountShort'));
      await expect(row.locator('.vi2d-proposal-amount strong')).toHaveText(T(lang, 'price.yuan', { yuan: 80 }));
      await expect(row.locator('svg')).toHaveAttribute('aria-hidden', 'true');
      await expectNoOverflow(page);
    });
  });
}
