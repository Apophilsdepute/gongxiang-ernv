// M09 Batch 3 (AUTH-M09-B3; M09_PLAN.md §H): the bilingual functional community UI, media authorization (self,
// protective manager withdrawal, OPS simulation), community moderation and 消息 → 通知, in both languages at
// 375 px (mobile project) and 1280 px (desktop project), with the client identity safeguards (cross-tab A → B,
// A → B → A, logout, reset, stale responses) and media revocation while a screen is open. Throwaway server.
import { expect, LANGS, operatorApi, PASSCODE, T, test, url } from './fixtures.ts';
import type { Page } from '@playwright/test';
import { MEDIA_CATALOG } from '../../src/domain/media-catalog.ts';
import { actAs, otherDevice } from './m07-support.ts';
import { noOverflow, openMessages, secondTab, switchViaUi } from './m08-support.ts';
import { A, AU, H, imageLoaded, m9Api, openCommunity, P, postCard } from './m09-support.ts';

/** The rendered social notices are exactly the persona's own, as the server lists them. */
async function expectOwnSocial(page: Page, baseURL: string, personaId: string) {
  const api = await m9Api(baseURL, personaId);
  const ids = ((await api.get('/api/me/notification-center?category=social')).body.items as { id: string }[]).map((i) => i.id).sort();
  await api.dispose();
  await expect
    .poll(async () => (await page.locator('[data-testid="center-item"]').evaluateAll((els) => els.map((e) => e.getAttribute('data-id')))).sort(), { timeout: 10_000 })
    .toEqual(ids);
}

for (const lang of LANGS) {
  test.describe(`[${lang}] M09`, () => {
    test('@smoke guest browses the feed and a post; no member controls; no private data', async ({ page }) => {
      await openCommunity(page, lang);
      await expect(page.getByTestId('community-label')).toHaveText(T(lang, 'm9.label'));
      await expect(postCard(page, P.linScenery)).toBeVisible();
      await expect(page.getByTestId('guest-hint')).toBeVisible();
      await expect(page.getByTestId('compose-link')).toHaveCount(0);
      await expect(page.getByTestId('feed-following')).toHaveCount(0);
      for (const hidden of [P.heldPrivate, P.heldBenign, P.linWithdrawn, P.zhouDeleted]) await expect(postCard(page, hidden)).toHaveCount(0);
      for (const cap of await page.locator('[data-testid="feed-list"] figcaption').allTextContents()) expect(cap).not.toMatch(/李奶奶|王阿姨/); // identifiable titles are neutral
      expect(await imageLoaded(page, `[data-post="${P.linScenery}"] img`)).toBe(true);
      await noOverflow(page);
      await postCard(page, P.wangMahjong).getByTestId('post-open').click();
      await expect(page.getByTestId('post-detail')).toBeVisible();
      await expect(page.getByTestId('comment-item').first()).toBeVisible();
      await expect(page.getByTestId('post-like')).toHaveCount(0);
      await expect(page.getByTestId('comment-composer')).toHaveCount(0);
      await noOverflow(page);
    });

    test('@smoke member: publish with an authorized image → like → comment → reply; following filter', async ({ page, baseURL }) => {
      await actAs(page, baseURL!, 'p-community');
      await openCommunity(page, lang);
      await page.getByTestId('compose-link').click();
      await expect(page.getByTestId('media-picker')).toBeVisible();
      await expect(page.locator(`[data-testid="media-choice"][data-asset="${A.wangPark}"]`)).toHaveCount(0); // not authorized for 小林
      await page.getByTestId('compose-text').fill('今天在湖边看到了很多候鸟。（虚构）\n第二行 <b>不是粗体</b>');
      await page.locator(`[data-testid="media-choice"][data-asset="${A.lake}"] input`).check();
      await page.getByTestId('compose-submit').click();
      await expect(page.getByTestId('post-detail')).toBeVisible();
      await expect(page.getByTestId('post-body')).toContainText('<b>不是粗体</b>');
      expect(await page.getByTestId('post-body').locator('b').count()).toBe(0);
      await page.getByTestId('post-like').click();
      await expect(page.getByTestId('post-like')).toHaveAttribute('aria-pressed', 'true');
      await page.getByTestId('comment-text').fill('补充一句。（虚构）');
      await page.getByTestId('comment-send').click();
      await expect(page.getByTestId('comment-item').filter({ hasText: '补充一句' })).toBeVisible();
      await page.getByTestId('comment-item').filter({ hasText: '补充一句' }).getByTestId('comment-reply').click();
      await page.getByTestId('comment-text').fill('回复自己。（虚构）');
      await page.getByTestId('comment-send').click();
      await expect(page.getByTestId('reply-list').getByText('回复自己。（虚构）')).toBeVisible();
      await noOverflow(page);
      await openCommunity(page, lang);
      await page.getByTestId('feed-following').click();
      await expect(postCard(page, P.chenPark)).toBeVisible(); // 小林 follows 小陈
      await expect(postCard(page, P.wangMahjong)).toHaveCount(0);
    });

    test('screening: a held post is labelled for its author; a prohibited edit is refused and nothing changes', async ({ page, baseURL }) => {
      await actAs(page, baseURL!, 'p-chen');
      await page.goto(url(lang, 'compose'));
      await page.getByTestId('compose-text').fill('需要帮忙可以打我电话 13900001111。（虚构）');
      await page.getByTestId('compose-submit').click();
      await expect(page.getByTestId('post-own-status')).toHaveAttribute('data-status', 'held_review');
      await page.goto(url(lang, `post/${P.chenPark}/edit`));
      await page.getByTestId('compose-text').fill('有事私下付款就行。（虚构）');
      await page.getByTestId('compose-submit').click();
      await expect(page.getByTestId('compose-note')).toContainText(T(lang, 'm9.reason.offplatform_payment'));
      await page.goto(url(lang, 'me-posts'));
      await expect(page.locator('[data-testid="own-post"][data-status="held_review"]')).toHaveCount(1);
      await expect(page.locator(`[data-testid="own-post"][data-post="${P.chenPark}"]`)).toHaveAttribute('data-status', 'visible');
      await noOverflow(page);
    });

    test('profile: follow and unfollow; 发起私信请求 preselects the member in the unchanged M08 composer and sends nothing', async ({ page, baseURL, context }) => {
      await actAs(page, baseURL!, 'p-community');
      await page.goto(url(lang, `member/${H['p-wang']}`));
      await expect(page.getByTestId('member-name')).toHaveText('王阿姨');
      await page.getByTestId('member-follow').click();
      await expect(page.getByTestId('member-follow')).toHaveAttribute('aria-pressed', 'true');
      await page.getByTestId('member-follow').click();
      await expect(page.getByTestId('member-follow')).toHaveAttribute('aria-pressed', 'false');
      await page.getByTestId('member-request').click();
      await expect(page).toHaveURL(/#\/messages/);
      await expect(page.getByTestId('seg-members')).toHaveAttribute('aria-pressed', 'true');
      const wangRow = page.getByTestId('member-item').filter({ hasText: '王阿姨' });
      await expect(wangRow.locator('input[type=radio]')).toBeChecked();
      await expect(page.getByTestId('request-text')).toHaveValue('');
      const lin = await m9Api(baseURL!, 'p-community');
      const outgoing = (await lin.get('/api/messages/inbox')).body.requests as { outgoing: { to_name: string }[] };
      expect(outgoing.outgoing.filter((o) => o.to_name === '王阿姨')).toHaveLength(0); // nothing was sent
      await lin.dispose();
      // Single use: leaving the 成员 segment and returning does not preselect again.
      await page.getByTestId('seg-chats').click();
      await page.getByTestId('seg-members').click();
      await expect(page.getByTestId('member-item').filter({ hasText: '王阿姨' }).locator('input[type=radio]')).not.toBeChecked();
      // Not persistent: a reload or an identity change shows no preselection.
      await page.reload();
      await page.getByTestId('seg-members').click();
      await expect(page.getByTestId('member-item').filter({ hasText: '王阿姨' }).locator('input[type=radio]')).not.toBeChecked();
      await page.goto(url(lang, `member/${H['p-wang']}`));
      await page.getByTestId('member-request').click();
      const tab2 = await secondTab(context);
      await switchViaUi(tab2, lang, /小陈/);
      await page.bringToFront();
      await openMessages(page, lang, 'members');
      await expect(page.getByTestId('member-item').filter({ hasText: '王阿姨' }).locator('input[type=radio]')).not.toBeChecked();
      await noOverflow(page);
    });

    test('@smoke recipient grants a selected image; the publisher can attach it; revocation takes the post down and notifies', async ({ page, baseURL, browser }) => {
      await actAs(page, baseURL!, 'p-wang');
      await page.goto(url(lang, 'media-auth'));
      await expect(page.getByTestId('media-auth-label')).toHaveText(T(lang, 'm9.auth.label'));
      const form = page.getByTestId('grant-form');
      await form.getByTestId('grant-publisher').selectOption({ label: '小林' });
      await form.getByTestId('grant-scope-selected').check();
      await expect(form.getByTestId('grant-asset')).toHaveCount(MEDIA_CATALOG.filter((e) => e.subjects.includes('r-wang')).length);
      await form.locator(`[data-testid="grant-asset"][data-asset="${A.wangPark}"] input`).check();
      await form.getByTestId('grant-submit').click();
      await expect(form.getByTestId('grant-note')).toHaveText(T(lang, 'm9.auth.granted'));
      const lin = await otherDevice(browser, baseURL!, 'p-community', page.viewportSize()!.width);
      await lin.page.goto(url(lang, 'compose'));
      await lin.page.getByTestId('compose-text').fill('和王阿姨在公园。（虚构）');
      await lin.page.locator(`[data-testid="media-choice"][data-asset="${A.wangPark}"] input`).check();
      await lin.page.getByTestId('compose-submit').click();
      await expect(lin.page.getByTestId('post-detail')).toBeVisible();
      expect(await imageLoaded(lin.page, '[data-testid="post-detail"] img')).toBe(true);
      const postUrl = lin.page.url();
      await page.reload();
      const item = page.getByTestId('auth-item').filter({ hasText: '小林' }).and(page.locator('[data-status="active"]'));
      await item.getByTestId('auth-revoke').click();
      await expect(page.getByTestId('auth-note')).toHaveText(T(lang, 'm9.auth.revokedNote', { n: 1 }));
      // The author's open post shows the withdrawal on its next read; the image is no longer rendered.
      await expect(lin.page.getByTestId('media-withdrawn')).toBeVisible({ timeout: 10_000 });
      await expect(lin.page.getByTestId('post-own-status')).toContainText(T(lang, 'm9.status.withdrawn'));
      await lin.page.goto(url(lang, 'notifications'));
      const notice = lin.page.locator('[data-testid="center-item"][data-kind="post_media_withdrawn"][data-read="false"]').first(); // newest first
      await notice.click(); // actorless notice → its own post
      await expect(lin.page).toHaveURL(new RegExp(`${postUrl.split('#')[1]!.replace(/[/]/g, '\\/')}$`));
      await lin.ctx.close();
      await noOverflow(page);
    });

    test('manager: cannot grant, can withdraw; a viewer with the post open loses it on the next read', async ({ page, baseURL, browser }) => {
      const viewer = await otherDevice(browser, baseURL!, 'p-wang', page.viewportSize()!.width);
      await viewer.page.goto(url(lang, `post/${P.chenTea}`));
      await expect(viewer.page.getByTestId('post-detail')).toBeVisible();
      await actAs(page, baseURL!, 'p-li-daughter');
      await page.goto(url(lang, 'media-auth'));
      await expect(page.getByTestId('grant-form')).toHaveCount(0);
      await expect(page.getByTestId('manager-hint')).toBeVisible();
      await page.locator(`[data-testid="auth-item"][data-auth="${AU.liToChen}"]`).getByTestId('auth-revoke').click();
      await expect(page.getByTestId('auth-note')).toBeVisible();
      await expect(page.locator(`[data-testid="auth-item"][data-auth="${AU.liToChen}"]`)).toHaveAttribute('data-status', 'revoked');
      await expect(viewer.page.getByTestId('m9-unavailable')).toBeVisible({ timeout: 10_000 });
      await expect(viewer.page.getByTestId('post-detail')).toHaveCount(0);
      await viewer.ctx.close();
      await noOverflow(page);
    });

    test('OPS simulation: accountless recipients only, publisher list from the server, grant and revoke; a persona must be cleared first', async ({ page, baseURL }) => {
      await page.request.post('/api/ops/login', { data: { passcode: PASSCODE }, headers: { origin: baseURL! } });
      await page.goto(url(lang, 'ops'));
      await page.getByTestId('ops-media-link').click();
      await expect(page.getByTestId('ops-media-label')).toBeVisible();
      const form = page.getByTestId('grant-form');
      await expect(form).toHaveCount(1);
      await expect(form).toHaveAttribute('data-recipient', 'r-li');
      const options = await form.getByTestId('grant-publisher').locator('option').allTextContents();
      expect(options.some((o) => o.includes('赵老师'))).toBe(false); // moderators are not offered
      await form.getByTestId('grant-publisher').selectOption({ label: '小林' });
      await form.getByTestId('grant-scope-selected').check();
      await form.locator(`[data-testid="grant-asset"][data-asset="${A.liGarden}"] input`).check();
      await form.getByTestId('grant-submit').click();
      await expect(form.getByTestId('grant-note')).toHaveText(T(lang, 'm9.auth.granted'));
      const row = page.getByTestId('auth-item').filter({ hasText: '小林' });
      await expect(row).toHaveAttribute('data-status', 'active');
      await row.getByTestId('auth-revoke').click();
      await expect(page.getByTestId('auth-item').filter({ hasText: '小林' })).toHaveAttribute('data-status', 'revoked');
      await noOverflow(page);
      await page.request.post('/api/ops/switch', { data: { personaId: 'p-chen' }, headers: { origin: baseURL! } });
      await page.goto(url(lang, 'ops-media'));
      await expect(page.getByTestId('ops-media-persona')).toBeVisible();
    });

    test('moderator: queue, evidence with a live-authorized image, false-positive approval and removal with a reason', async ({ page, baseURL }) => {
      const wang = await m9Api(baseURL!, 'p-wang');
      expect((await wang.post('/api/community/reports', { client_id: '00000000-0000-4000-8000-00000000a001', target_kind: 'post', target_id: P.chenTea, category: 'other' })).status).toBe(201);
      await wang.dispose();
      await actAs(page, baseURL!, 'p-moderator');
      await page.goto(url(lang, 'me'));
      await page.getByTestId('entry-mod-community').click();
      await expect(page.getByTestId('mod-queue')).toBeVisible();
      await page.locator(`[data-testid="queue-item"][data-id="${P.chenTea}"]`).click();
      const ev = page.getByTestId('mod-evidence');
      await expect(ev.getByTestId('evidence-asset')).toHaveAttribute('data-auth', 'active');
      expect(await imageLoaded(page, '[data-testid="evidence-asset"] img')).toBe(true);
      await expect(ev).not.toContainText('王阿姨'); // no reporter identity
      await ev.getByTestId('mod-action').selectOption('keep');
      await ev.getByTestId('mod-decide').click();
      await expect(page.getByTestId('mod-note')).toHaveText(T(lang, 'm9.mod.decided'));
      await page.locator(`[data-testid="queue-item"][data-id="${P.heldBenign}"]`).click();
      await ev.getByTestId('mod-action').selectOption('approve');
      await expect(ev.getByTestId('mod-decide')).toBeDisabled(); // a protected rule needs the explicit finding
      await ev.getByTestId('mod-finding').check();
      await ev.getByTestId('mod-decide').click();
      await expect(page.getByTestId('mod-note')).toHaveText(T(lang, 'm9.mod.decided'));
      await page.locator(`[data-testid="queue-item"][data-id="${P.heldPrivate}"]`).click();
      await ev.getByTestId('mod-action').selectOption('remove');
      await ev.getByTestId('mod-reason').selectOption('private_information');
      await ev.getByTestId('mod-decide').click();
      await expect(page.getByTestId('mod-note')).toHaveText(T(lang, 'm9.mod.decided'));
      await expect(page.locator(`[data-testid="queue-item"][data-id="${P.heldPrivate}"]`)).toHaveCount(0);
      await noOverflow(page);
      await openCommunity(page, lang);
      await expect(postCard(page, P.heldBenign)).toBeVisible();
    });

    test('notifications: categories, counts, open-to-read, mark all read; the 消息 tab badge is the unchanged M08 count', async ({ page, baseURL }) => {
      await actAs(page, baseURL!, 'p-chen');
      await openMessages(page, lang);
      await page.getByTestId('top-seg-notifications').click();
      await expect(page).toHaveURL(/#\/notifications/);
      const api = await m9Api(baseURL!, 'p-chen');
      const s = (await api.get('/api/me/notification-center/summary')).body as { social_unread: number; messaging: { unread_total: number; requests_incoming: number } };
      const m08 = (await api.get('/api/messages/summary')).body as { unread_total: number; requests_incoming: number };
      expect(s.social_unread).toBeGreaterThan(1);
      await expect(page.getByTestId('center-count-social')).toHaveText(` ${s.social_unread}`);
      const badge = m08.unread_total + m08.requests_incoming;
      if (badge > 0) await expect(page.getByTestId('tab-badge-messages')).toContainText(String(badge));
      else await expect(page.getByTestId('tab-badge-messages')).toHaveCount(0);
      // The badge never includes notification counts: it shows exactly the M08 count (or nothing).
      await expect(page.getByTestId('center-cat-rewards')).toBeDisabled();
      const follower = page.locator('[data-testid="center-item"][data-kind="new_follower"][data-read="false"]').first();
      await follower.click();
      await expect(page).toHaveURL(/#\/member\/mb-/);
      await page.goto(url(lang, 'notifications'));
      await expect(page.getByTestId('center-count-social')).toHaveText(` ${s.social_unread - 1}`);
      await page.getByTestId('notice-read-all').click();
      await expect(page.getByTestId('center-count-social')).toHaveCount(0);
      await expect(page.locator('[data-testid="center-item"][data-read="false"]')).toHaveCount(0);
      await page.getByTestId('center-cat-messaging').click();
      await expect(page.getByTestId('center-messaging')).toBeVisible();
      await page.getByTestId('center-cat-services').click();
      await expect(page.getByTestId('center-list').or(page.getByTestId('center-empty'))).toBeVisible();
      await api.dispose();
      await noOverflow(page);
    });

    test('cross-tab: A → B discards a compose draft; A → B → A on notifications shows no foreign items; logout and reset elsewhere', async ({ page, baseURL, context }) => {
      await actAs(page, baseURL!, 'p-wang');
      await page.goto(url(lang, 'compose'));
      await page.getByTestId('compose-text').fill('未发布的草稿（虚构）');
      const tab2 = await secondTab(context);
      await switchViaUi(tab2, lang, /小林/);
      await expect(page).toHaveURL(/#\/community/, { timeout: 10_000 });
      await expect(page.getByText('未发布的草稿（虚构）')).toHaveCount(0);
      await page.goto(url(lang, 'notifications'));
      await expect(page.getByTestId('center-list')).toBeVisible();
      await switchViaUi(tab2, lang, /王阿姨/);
      await switchViaUi(tab2, lang, /小陈/);
      await page.bringToFront();
      await expectOwnSocial(page, baseURL!, 'p-chen'); // exactly 小陈's items: nothing from 小林 or 王阿姨
      await tab2.goto(url(lang, 'ops'));
      await tab2.getByRole('button', { name: T(lang, 'ops.logout') }).click();
      await page.bringToFront();
      await expect(page.getByTestId('m9-sign-in')).toBeVisible({ timeout: 10_000 });
      await actAs(page, baseURL!, 'p-community');
      await openCommunity(page, lang);
      await expect(page.getByTestId('compose-link')).toBeVisible();
      const op = await operatorApi(baseURL!);
      const { token } = await (await op.post('/api/ops/reset-intent', { data: {} })).json();
      expect((await op.post('/api/ops/reset', { data: { token, confirmText: '重置' } })).status()).toBe(200);
      await op.dispose();
      await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
      await expect(page).toHaveURL(/#\/(me|ops)/, { timeout: 10_000 });
    });

    test('a delayed notification answer that arrives after an identity change is discarded', async ({ page, baseURL, context }) => {
      await actAs(page, baseURL!, 'p-chen');
      let release!: () => void;
      const gate = new Promise<void>((r) => (release = r));
      let held = false;
      await page.route('**/api/me/notification-center?category=social*', async (route) => {
        if (held) return route.continue();
        held = true;
        const res = await route.fetch();
        await gate;
        await route.fulfill({ response: res });
      });
      await page.goto(url(lang, 'notifications'));
      await expect.poll(() => held).toBe(true);
      const tab2 = await secondTab(context);
      await switchViaUi(tab2, lang, /小周/);
      release();
      await page.bringToFront();
      await expect(page.getByTestId('center-list').or(page.getByTestId('center-empty'))).toBeVisible({ timeout: 10_000 });
      await expectOwnSocial(page, baseURL!, 'p-zhou'); // 小陈's held-back answer never appears
    });
  });
}
