// M07 Batch 4 (AUTH-M07-B4 §13): browser tests for the visit UI — both languages (parameterized) at
// 375 px and 1280 px (the two Playwright projects). Every behaviour under test is driven through the
// real UI; preconditions (agreed proposal, confirmed booking, a clock position) use the accepted APIs,
// as in the M06 browser tests. Throwaway e2e server and database; every test starts from the reset
// baseline, which resets the demo clock. Nothing external is ever contacted (fixtures.ts aborts and
// fails any non-local request).
import type { Page, TestInfo } from '@playwright/test';
import { expect, LANGS, T, test, url } from './fixtures.ts';
import { actAs, clockTo, confirmedA, openBooking, panelState, visitAct } from './m07-support.ts';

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
      await visitAct(page, lang, 'confirm');
      await expect(panelState(page)).toHaveAttribute('data-effective', 'closed:completed');
      await expect(page.getByTestId('visit-status')).toContainText(T(lang, 'visit.closed.completed'));
      await expect(page.getByTestId('visit-money')).toHaveAttribute('data-money', 'paid_out');
      await shot(page, info, lang, 'm07-02-completed');
    });
  });
}

void url;
