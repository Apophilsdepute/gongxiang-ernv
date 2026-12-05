// M10 Batch 3 (AUTH-M10-B3; report §0.5, §0.10): the bilingual functional M10 client — favorites, book again,
// recurring plans (create, offer, skip, end; the companion's Leave), double-blind reviews, public reputation,
// review reports, the restriction banner and account status, moderator enforcement with evidence, appeals and
// their independent decision, review moderation, and the policy page — in both languages at 375 px (mobile
// project) and 1280 px (desktop project). Preconditions use the accepted HTTP APIs; behaviour is driven in the UI.
import { randomUUID } from 'node:crypto';
import type { Page } from '@playwright/test';
import { expect, LANGS, T, test, url } from './fixtures.ts';
import { actAs, CHEN_PROFILE, expectNoOverflow, revokeLi } from './m07-support.ts';
import { closedA, closedB, closeIncident, fillDate, m10Api, urgentIncidentA } from './m10-support.ts';

const planBody = () => ({
  client_id: randomUUID(),
  recipient_id: 'r-li',
  profile_id: CHEN_PROFILE,
  category: 'chat',
  weekday: 1,
  start_hm: '15:00',
  duration_min: 90,
  place_type: 'home',
  max_instances: 3,
});

/** 李女士 creates a plan through the API (setup) and returns its id. */
async function planViaApi(baseURL: string): Promise<string> {
  const li = await m10Api(baseURL, 'p-li-daughter');
  const r = await li.post('/api/recurring-plans', planBody());
  expect(r.status).toBe(201);
  await li.dispose();
  return r.body.plan_id as string;
}

async function reviewViaApi(baseURL: string, persona: string, bookingId: string, body: Record<string, unknown>) {
  const a = await m10Api(baseURL, persona);
  const r = await a.post(`/api/bookings/${bookingId}/review`, { client_id: randomUUID(), ...body });
  expect([200, 201]).toContain(r.status);
  await a.dispose();
  return r.body;
}

const services = async (page: Page, lang: Parameters<typeof url>[0]) => {
  await page.goto(url(lang, 'notifications'));
  await page.getByTestId('center-cat-services').click();
};

for (const lang of LANGS) {
  test.describe(`[${lang}] M10`, () => {
    test('@smoke E1 favorites and book again: ♡ the companion, see it in 我的收藏, send a new request from a completed visit', async ({ page, baseURL }) => {
      const id = await closedB(baseURL!);
      await actAs(page, baseURL!, 'p-li-daughter');
      await page.goto(url(lang, `companion/${CHEN_PROFILE}`));
      const self = page.locator('[data-testid="fav-toggle-row"][data-scope="self"]');
      await expect(self.getByTestId('fav-toggle')).toHaveAttribute('data-on', 'false');
      await self.getByTestId('fav-toggle').click();
      await expect(self.getByTestId('fav-toggle')).toHaveAttribute('data-on', 'true');
      await expectNoOverflow(page);

      await page.goto(url(lang, 'me'));
      await page.getByTestId('entry-favorites').click();
      await expect(page.locator(`[data-testid="fav-list"][data-scope="self"] [data-testid="fav-item"][data-profile="${CHEN_PROFILE}"]`)).toBeVisible();
      await expectNoOverflow(page);

      await page.goto(url(lang, `booking/${id}`));
      await expect(page.getByTestId('bk-review-link')).toBeVisible();
      await page.getByTestId('bk-rebook').click();
      await fillDate(page, 'bk-rebook-date', '2026-12-28');
      await page.getByTestId('bk-rebook-time').selectOption('15:00');
      await page.getByTestId('bk-rebook-send').click();
      await expect(page.getByTestId('bk-rebook-done')).toBeVisible();
      await page.getByTestId('bk-rebook-proposal').click();
      await expect(page).toHaveURL(/#\/proposal\/ng-[0-9a-f]{16}$/);
      await expect(page.getByTestId('policy-link')).toBeVisible();
      await expectNoOverflow(page);
    });

    test('E2 make recurring: the plan form from the booking, offer the next visit; the next one waits for the previous', async ({ page, baseURL }) => {
      const id = await closedB(baseURL!);
      await actAs(page, baseURL!, 'p-li-daughter');
      await page.goto(url(lang, `booking/${id}`));
      await page.getByTestId('bk-make-recurring').click();
      await expect(page).toHaveURL(/#\/plans$/);
      await expect(page.getByTestId('plan-create')).toBeVisible();
      await page.getByTestId('plan-weekday').selectOption('1'); // Mondays; the first offer is the next Monday
      await page.getByTestId('plan-time').selectOption('15:00');
      await page.getByTestId('plan-count').selectOption('3');
      await expectNoOverflow(page);
      await page.getByTestId('plan-create-submit').click();
      await expect(page).toHaveURL(/#\/plan\/rp-[0-9a-f]{16}$/);
      await expect(page.getByTestId('plan-detail')).toHaveAttribute('data-status', 'active');
      await expect(page.getByTestId('plan-next')).toHaveAttribute('data-available', 'true');
      await page.getByTestId('plan-offer-next').click();
      await expect(page.getByTestId('plan-msg')).toContainText(T(lang, 'm10.plan.offered'));
      await expect(page.locator('[data-testid="plan-instance"][data-state="offered"]')).toHaveCount(1);
      await expect(page.getByTestId('plan-next')).toHaveAttribute('data-available', 'false');
      await expect(page.getByTestId('plan-next-reason')).toHaveText(T(lang, 'm10.next.previous_offer_live'));
      await expectNoOverflow(page);
      // The plan is not a booking: the instance opens the ordinary M05 request.
      await page.getByTestId('plan-instance-proposal').click();
      await expect(page).toHaveURL(/#\/proposal\/ng-[0-9a-f]{16}$/);
    });

    test('E3 skip and end a plan; another persona cannot open it', async ({ page, baseURL }) => {
      await closedB(baseURL!);
      const planId = await planViaApi(baseURL!);
      await actAs(page, baseURL!, 'p-li-daughter');
      await page.goto(url(lang, `plan/${planId}`));
      await page.getByTestId('plan-skip').click();
      await expect(page.getByTestId('plan-msg')).toHaveText(T(lang, 'm10.plan.skipped'));
      await expect(page.locator('[data-testid="plan-instance"][data-state="skipped"]')).toHaveCount(1);
      await page.getByTestId('plan-end').click();
      await expect(page.getByTestId('plan-end-confirm')).toBeVisible();
      await expectNoOverflow(page);
      await page.getByTestId('plan-end-yes').click();
      await expect(page.getByTestId('plan-detail')).toHaveAttribute('data-status', 'ended');
      await expect(page.getByTestId('plan-status')).toContainText(T(lang, 'm10.planEnd.owner_end'));
      await page.goto(url(lang, 'plans'));
      await expect(page.locator(`[data-testid="plan-item"][data-id="${planId}"]`)).toHaveAttribute('data-status', 'ended');

      await actAs(page, baseURL!, 'p-wang');
      await page.goto(url(lang, `plan/${planId}`));
      await expect(page.getByTestId('m9-unavailable')).toBeVisible();
      await expect(page.getByTestId('plan-detail')).toHaveCount(0);
    });

    test('E4 the companion opens the recurring offer from 通知 and leaves the plan; the owner sees it ended', async ({ page, baseURL }) => {
      await closedB(baseURL!);
      const planId = await planViaApi(baseURL!);
      const li = await m10Api(baseURL!, 'p-li-daughter');
      const plan = await li.get(`/api/recurring-plans/${planId}`);
      expect((await li.post(`/api/recurring-plans/${planId}/offer-next`, { client_id: randomUUID(), expected_version: (plan.body.plan as { version: number }).version, area_code: 'bj-xicheng' })).status).toBe(201);
      await li.dispose();

      await actAs(page, baseURL!, 'p-chen');
      await services(page, lang);
      const item = page.locator('[data-testid="center-item"][data-kind="recurring_offer"]');
      await expect(item).toHaveCount(1);
      await expect(item).toContainText(T(lang, 'm10.n.recurring_offer'));
      await item.click();
      await expect(page).toHaveURL(/#\/proposal\/ng-[0-9a-f]{16}$/);
      await expect(page.getByTestId('plan-leave-card')).toBeVisible();
      await expectNoOverflow(page);
      await page.getByTestId('plan-leave').click();
      await page.getByTestId('plan-leave-yes').click();
      await expect(page.getByTestId('plan-left')).toBeVisible();
      await page.reload();
      await expect(page.getByTestId('plan-leave-card')).toHaveCount(0);

      await actAs(page, baseURL!, 'p-li-daughter');
      await page.goto(url(lang, `plan/${planId}`));
      await expect(page.getByTestId('plan-detail')).toHaveAttribute('data-status', 'ended');
      await expect(page.getByTestId('plan-status')).toContainText(T(lang, 'm10.planEnd.companion_left'));
    });

    test('@smoke E5 double-blind reviews: each side writes; nothing is shown until both are in; then both are released', async ({ page, baseURL }) => {
      const id = await closedA(baseURL!);
      await actAs(page, baseURL!, 'p-wang');
      await page.goto(url(lang, `booking/${id}`));
      await page.getByTestId('bk-review-link').click();
      await expect(page).toHaveURL(new RegExp(`#/review/${id}$`));
      await expect(page.getByTestId('review-eligibility')).toHaveAttribute('data-state', 'open');
      await page.locator('[data-testid="review-star"][data-value="5"]').click();
      await page.locator('[data-testid="review-tag"][data-tag="punctual"]').click();
      await page.locator('[data-testid="review-tag"][data-tag="patient"]').click();
      await expectNoOverflow(page);
      await page.getByTestId('review-submit').click();
      await expect(page.getByTestId('review-own')).toHaveAttribute('data-status', 'submitted');
      await expect(page.getByTestId('review-counterpart')).toHaveAttribute('data-shown', 'false');

      await actAs(page, baseURL!, 'p-chen');
      await page.goto(url(lang, `review/${id}`));
      await expect(page.getByTestId('review-form')).toHaveAttribute('data-side', 'companion_to_client');
      await expect(page.getByTestId('review-text')).toHaveCount(0); // companion → client reviews are tags only
      await page.locator('[data-testid="review-star"][data-value="4"]').click();
      await page.locator('[data-testid="review-tag"][data-tag="welcoming"]').click();
      await page.getByTestId('review-submit').click();
      await expect(page.getByTestId('review-own')).toHaveAttribute('data-status', 'published');
      await expect(page.getByTestId('review-counterpart')).toHaveAttribute('data-shown', 'true');

      await actAs(page, baseURL!, 'p-wang');
      await page.goto(url(lang, `review/${id}`));
      await expect(page.getByTestId('review-own')).toHaveAttribute('data-status', 'published');
      // The companion's review of the client is visible to its author and moderators only (§Q.3): the client
      // learns only that it was submitted, never its stars, tags or content.
      await expect(page.getByTestId('review-counterpart')).toHaveAttribute('data-submitted', 'true');
      await expect(page.getByTestId('review-counterpart')).toHaveAttribute('data-shown', 'false');
      await expect(page.getByTestId('review-counterpart')).not.toContainText(T(lang, 'm10.tag.welcoming'));
      await expect(page.getByTestId('review-report-open')).toHaveCount(0); // only the subject companion reports
      await expectNoOverflow(page);

      // Book again is checked live against the companion's current profile: mahjong is not among 小陈's
      // activities, so the request is refused with that reason and nothing is created.
      await page.getByTestId('review-back').click();
      await page.getByTestId('bk-rebook').click();
      await fillDate(page, 'bk-rebook-date', '2026-12-28');
      await page.getByTestId('bk-rebook-time').selectOption('14:00');
      await page.getByTestId('bk-rebook-send').click();
      await expect(page.getByTestId('bk-rebook-error')).toHaveText(T(lang, 'm10.errField.category'));
      await expect(page.getByTestId('bk-rebook-done')).toHaveCount(0);
    });

    test('E6 public reputation stays hidden below three reviews; manager-scoped favorites disappear when the authorization ends', async ({ page, baseURL }) => {
      await actAs(page, baseURL!, 'p-li-daughter');
      await page.goto(url(lang, `companion/${CHEN_PROFILE}`));
      await expect(page.getByTestId('public-reviews')).toHaveAttribute('data-state', 'few_reviews');
      await expect(page.getByTestId('public-review')).toHaveCount(0);
      const forLi = page.locator('[data-testid="fav-toggle-row"][data-scope="r-li"]');
      await forLi.getByTestId('fav-toggle').click();
      await expect(forLi.getByTestId('fav-toggle')).toHaveAttribute('data-on', 'true');
      await page.goto(url(lang, 'favorites'));
      await expect(page.locator('[data-testid="fav-list"][data-scope="r-li"] [data-testid="fav-item"]')).toHaveCount(1);
      await expect(page.locator('[data-testid="fav-list"][data-scope="self"] [data-testid="fav-item"]')).toHaveCount(0);
      await expectNoOverflow(page);

      await revokeLi(baseURL!);
      await page.goto(url(lang, 'me'));
      await page.goto(url(lang, 'favorites'));
      await expect(page.locator('[data-testid="fav-list"][data-scope="self"]')).toBeVisible();
      await expect(page.locator('[data-testid="fav-list"][data-scope="r-li"]')).toHaveCount(0);
    });

    test('E7 the companion reports the released client review once; the moderator keeps it', async ({ page, baseURL }) => {
      const id = await closedA(baseURL!);
      await reviewViaApi(baseURL!, 'p-wang', id, { stars: 2, tags: ['punctual'], text: '时间安排得不太合适。' });
      await reviewViaApi(baseURL!, 'p-chen', id, { stars: 5, tags: ['welcoming'] });

      await actAs(page, baseURL!, 'p-chen');
      await page.goto(url(lang, `review/${id}`));
      await expect(page.getByTestId('review-counterpart')).toHaveAttribute('data-shown', 'true');
      await page.getByTestId('review-report-open').click();
      await page.getByTestId('review-report-reason').selectOption('false_or_misleading');
      await page.getByTestId('review-report-submit').click();
      await expect(page.getByTestId('review-reported')).toBeVisible();
      await page.reload();
      await page.getByTestId('review-report-open').click();
      await page.getByTestId('review-report-reason').selectOption('other');
      await page.getByTestId('review-report-submit').click();
      await expect(page.getByTestId('review-report-error')).toHaveText(T(lang, 'm10.err.reportExists'));

      await actAs(page, baseURL!, 'p-moderator');
      await page.goto(url(lang, 'mod'));
      await page.getByTestId('mod-reviews-link').click();
      const item = page.getByTestId('mrv-item');
      await expect(item).toHaveCount(1);
      await expect(item.getByTestId('mrv-reports')).toContainText(T(lang, 'm10.rreport.false_or_misleading'));
      await expectNoOverflow(page);
      await item.getByTestId('mrv-action').selectOption('keep');
      await item.getByTestId('mrv-decide').click();
      await expect(page.getByTestId('mrv-note')).toHaveText(T(lang, 'm10.mod.decided'));
      await expect(page.getByTestId('mrv-item')).toHaveCount(0);
    });

    test('E8 an urgent safety incident restricts the companion: banner, account status and notice; nobody else is affected; a moderator lifts it', async ({ page, baseURL }) => {
      await urgentIncidentA(baseURL!);
      await actAs(page, baseURL!, 'p-chen');
      await page.goto(url(lang, 'me'));
      await expect(page.getByTestId('restriction-banner')).toBeVisible();
      await expectNoOverflow(page);
      await page.getByTestId('restriction-banner-link').click();
      await expect(page).toHaveURL(/#\/enforcement$/);
      await expect(page.getByTestId('enf-status')).toHaveAttribute('data-status', 'restricted');
      const action = page.locator('[data-testid="enf-action"][data-kind="temporary_risk"]');
      await expect(action).toHaveAttribute('data-active', 'true');
      await expect(action).not.toContainText('王阿姨');
      await expectNoOverflow(page);
      await services(page, lang);
      await page.locator('[data-testid="center-item"][data-kind="restriction_applied"]').click();
      await expect(page).toHaveURL(/#\/enforcement$/);

      await actAs(page, baseURL!, 'p-wang');
      await page.goto(url(lang, 'me'));
      await expect(page.getByTestId('m10-entries')).toBeVisible();
      await expect(page.getByTestId('restriction-banner')).toHaveCount(0);

      // An uninvolved moderator lifts the temporary action early (it addresses the action, not the review item).
      await actAs(page, baseURL!, 'p-moderator');
      await page.goto(url(lang, 'mod-enforcement'));
      await page.locator('[data-testid="enf-queue-item"][data-status="open"]').first().click();
      await expect(page.getByTestId('enf-item-action')).toHaveAttribute('data-active', 'true');
      await page.getByTestId('enf-lift').click();
      await expect(page.getByTestId('enf-note')).toHaveText(T(lang, 'm10.mod.lifted'));
      await actAs(page, baseURL!, 'p-chen');
      await page.goto(url(lang, 'enforcement'));
      await expect(page.getByTestId('enf-status')).toHaveAttribute('data-status', 'active');
      await expect(page.locator('[data-testid="enf-action"][data-kind="temporary_risk"]')).toHaveAttribute('data-active', 'false');
    });

    test('@smoke E9 a moderator confirms a suspension from an evidence candidate; the subject appeals; an independent moderator reverses', async ({ page, baseURL }) => {
      const { incidentId } = await urgentIncidentA(baseURL!);
      await closeIncident(baseURL!, incidentId);

      await actAs(page, baseURL!, 'p-moderator');
      await page.goto(url(lang, 'mod'));
      await page.getByTestId('mod-enforcement-link').click();
      await page.locator('[data-testid="enf-queue-item"][data-status="open"]').first().click();
      const item = page.getByTestId('enf-item');
      await expect(item).not.toContainText('王阿姨');
      await item.getByTestId('enf-decision').selectOption('confirm_suspension');
      await item.getByTestId('enf-reason').selectOption('safety');
      await expect(item.locator('[data-testid="enf-evidence"] option').nth(1)).toBeAttached();
      await item.getByTestId('enf-evidence').selectOption({ index: 1 });
      await item.getByTestId('enf-duration').selectOption('7');
      await expectNoOverflow(page);
      // The decision's answer is held back while the moderator closes and re-opens the item (a new selection):
      // the late completion must neither close the new selection nor report on it (AUTH-M09-POSTMERGE-FIX-1 rule).
      let release!: () => void;
      const held = new Promise<void>((r) => (release = r));
      await page.route('**/api/mod/enforcement/*/decide', async (route) => {
        const res = await route.fetch({ maxRetries: 3 });
        await held;
        await route.fulfill({ response: res });
      });
      await item.getByTestId('enf-decide').click();
      const queued = page.locator('[data-testid="enf-queue-item"][data-status="open"]').first();
      await queued.click();
      await expect(page.getByTestId('enf-item')).toHaveCount(0);
      await queued.click();
      await expect(page.getByTestId('enf-item')).toBeVisible();
      release();
      await expect(page.getByTestId('enf-item-decision')).toBeVisible(); // the queue and item refresh; the decision is recorded
      await expect(page.getByTestId('enf-item')).toBeVisible();
      await expect(page.getByTestId('enf-note')).toHaveCount(0);
      await page.unroute('**/api/mod/enforcement/*/decide');

      await actAs(page, baseURL!, 'p-chen');
      await page.goto(url(lang, 'enforcement'));
      const susp = page.locator('[data-testid="enf-action"][data-kind="suspension"]');
      await expect(susp).toHaveAttribute('data-appealable', 'true');
      await susp.getByTestId('appeal-open').click();
      await susp.getByTestId('appeal-text').fill('这次是误会，我当时一直在公共场所。');
      await susp.getByTestId('appeal-submit').click();
      await expect(susp.getByTestId('appeal-filed').or(susp.getByTestId('appeal-state'))).toBeVisible();
      await page.reload();
      await expect(page.locator('[data-testid="enf-action"][data-kind="suspension"] [data-testid="appeal-state"]')).toHaveAttribute('data-status', 'pending');

      // The deciding moderator is never offered their own decision's appeal.
      await actAs(page, baseURL!, 'p-moderator');
      await page.goto(url(lang, 'mod-appeals'));
      await expect(page.getByTestId('map-empty')).toBeVisible();

      await actAs(page, baseURL!, 'p-moderator-2');
      await page.goto(url(lang, 'mod'));
      await page.getByTestId('mod-appeals-link').click();
      const ap = page.getByTestId('map-item');
      await expect(ap).toHaveAttribute('data-kind', 'enforcement');
      await expect(ap.getByTestId('map-statement')).toContainText('这次是误会');
      await expectNoOverflow(page);
      await ap.getByTestId('map-reverse').click();
      await expect(page.getByTestId('map-note')).toHaveText(T(lang, 'm10.mod.decided'));

      await actAs(page, baseURL!, 'p-chen');
      await page.goto(url(lang, 'enforcement'));
      const done = page.locator('[data-testid="enf-action"][data-kind="suspension"] [data-testid="appeal-state"]');
      await expect(done).toHaveAttribute('data-outcome', 'reversed');
      await done.getByTestId('appeal-link').click();
      await expect(page.getByTestId('appeal-detail')).toHaveAttribute('data-outcome', 'reversed');
    });

    test('E10 a held review is rejected; the author appeals; reversal cannot restore text that still fails the privacy screen', async ({ page, baseURL }) => {
      const id = await closedA(baseURL!);
      await reviewViaApi(baseURL!, 'p-wang', id, { stars: 1, tags: [], text: '小陈的住址在某某路（虚构）' });

      await actAs(page, baseURL!, 'p-wang');
      await page.goto(url(lang, `review/${id}`));
      await expect(page.getByTestId('review-own')).toHaveAttribute('data-status', 'pending_review');

      await actAs(page, baseURL!, 'p-moderator');
      await page.goto(url(lang, 'mod-reviews'));
      const held = page.locator('[data-testid="mrv-item"][data-status="held"]');
      await expect(held.getByTestId('mrv-rules')).not.toHaveText(/—$/);
      await held.getByTestId('mrv-action').selectOption('reject_held');
      await held.getByTestId('mrv-reason').selectOption('private_information');
      await held.getByTestId('mrv-decide').click();
      await expect(page.getByTestId('mrv-note')).toHaveText(T(lang, 'm10.mod.decided'));

      await actAs(page, baseURL!, 'p-wang');
      await page.goto(url(lang, `review/${id}`));
      const removal = page.getByTestId('review-removal');
      await expect(removal).toHaveAttribute('data-appealable', 'true');
      await expect(removal).toContainText(T(lang, 'm10.reason.private_information'));
      await removal.getByTestId('appeal-open').click();
      await removal.getByTestId('appeal-text').fill('我愿意删去地址后重新提交。');
      await removal.getByTestId('appeal-submit').click();
      await expect(removal.getByTestId('appeal-state')).toHaveAttribute('data-status', 'pending');
      await page.goto(url(lang, 'appeals'));
      const listed = page.locator('[data-testid="appeal-item"][data-content="review"]');
      await expect(listed.getByTestId('appeal-state')).toHaveAttribute('data-status', 'pending');
      await expectNoOverflow(page);

      await actAs(page, baseURL!, 'p-moderator-2');
      await page.goto(url(lang, 'mod-appeals'));
      await page.getByTestId('map-item').getByTestId('map-reverse').click();
      await expect(page.getByTestId('map-note')).toHaveText(T(lang, 'm10.mod.decided'));

      await actAs(page, baseURL!, 'p-wang');
      await page.goto(url(lang, 'appeals'));
      await page.locator('[data-testid="appeal-item"][data-content="review"]').getByTestId('appeal-link').click();
      await expect(page.getByTestId('appeal-detail')).toHaveAttribute('data-outcome', 'reversed_restore_blocked');
      await expect(page.getByTestId('appeal-outcome-text')).toHaveText(T(lang, 'm10.outcomeText.reversed_restore_blocked'));
      await page.goto(url(lang, `review/${id}`));
      await expect(page.getByTestId('review-own')).toHaveAttribute('data-status', 'removed');
    });

    test('E11 the platform rules: reachable from 我的 and the order form, bilingual, no overflow', async ({ page, baseURL }) => {
      await actAs(page, baseURL!, 'p-li-daughter');
      await page.goto(url(lang, 'orders/new'));
      await page.getByTestId('policy-link').click();
      await expect(page).toHaveURL(/#\/policy$/);
      await expect(page.getByTestId('policy-section')).toHaveCount(5);
      for (const s of ['booking', 'reviews', 'restrictions', 'appeals', 'complaints'])
        await expect(page.locator(`[data-testid="policy-section"][data-section="${s}"]`)).toContainText(T(lang, `m10.policy.${s}.title` as Parameters<typeof T>[1]));
      await expectNoOverflow(page);
      await page.goto(url(lang, 'me'));
      await page.getByTestId('entry-policy').click();
      await expect(page).toHaveURL(/#\/policy$/);
      await expect(page.locator('h1, .nav-title').first()).toBeVisible();
    });
  });
}
