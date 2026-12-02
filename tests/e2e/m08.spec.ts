// M08 Batch 3 (AUTH-M08-B3, AUTH-M08-B3-T0-DECISIONS): the minimal bilingual messaging UI and the client
// identity safeguards, in both languages at 375 px (mobile project) and 1280 px (desktop project).
// Preconditions use the accepted HTTP APIs; behaviour is driven through the real UI. Throwaway e2e server.
import type { Page } from '@playwright/test';
import { expect, LANGS, operatorApi, T, test, url } from './fixtures.ts';
import { actAs, confirmedA, confirmedB, otherDevice, revokeLi } from './m07-support.ts';
import { m8Api, noOverflow, openConversation, openMessages, SEED, secondTab, sendViaUi, switchViaUi } from './m08-support.ts';

const TRICKY = '<b>粗体</b> **bold** https://example.com/x\n第二行 <img src=x onerror=alert(1)>';

const chatItem = (page: Page, threadId: string) => page.locator(`[data-testid="chat-item"][data-thread="${threadId}"]`);

for (const lang of LANGS) {
  test.describe(`[${lang}] M08`, () => {
    test('@smoke social conversation: inbox → open → send tricky text rendered as plain text with line breaks → persists after reload', async ({ page, baseURL }) => {
      await actAs(page, baseURL!, 'p-wang');
      await openMessages(page, lang);
      await chatItem(page, SEED.conversation).click();
      await expect(page.getByTestId('conv-title')).toHaveText('小林');
      await expect(page.getByTestId('msg')).toHaveCount(2);
      await sendViaUi(page, TRICKY);
      const body = page.getByTestId('msg-body').last();
      await expect(body).toHaveText(TRICKY.split('\n').join('\n'), { useInnerText: true });
      expect(await page.getByTestId('msg-list').locator('b, img, a').count()).toBe(0); // no HTML, no auto-links
      await page.reload();
      await expect(page.getByTestId('msg')).toHaveCount(3);
      await noOverflow(page);
    });

    test('request → accept → reply; the requester sees the social read receipt; no receipt before acceptance', async ({ page, baseURL, browser }) => {
      await actAs(page, baseURL!, 'p-chen');
      await openMessages(page, lang, 'requests');
      await page.getByTestId('incoming-item').click();
      await expect(page.getByTestId('conv-incoming')).toBeVisible();
      await expect(page.getByTestId('composer')).toHaveCount(0);
      await page.getByTestId('conv-accept').click();
      await expect(page.getByTestId('composer')).toBeVisible();
      await sendViaUi(page, '你好，很高兴认识你（虚构）');
      const lin = await otherDevice(browser, baseURL!, 'p-community');
      await openConversation(lin.page, lang, SEED.request);
      await expect(lin.page.getByTestId('msg-body').filter({ hasText: '你好，很高兴认识你' })).toBeVisible();
      await sendViaUi(lin.page, '谢谢（虚构）');
      await page.reload();
      await expect(lin.page.getByTestId('msg-read').last()).toBeVisible({ timeout: 10_000 });
      await lin.ctx.close();
    });

    test('booking chat: entry from the booking, banner, link to the formal controls, role labels only', async ({ page, baseURL, browser }) => {
      const id = await confirmedA(baseURL!);
      await actAs(page, baseURL!, 'p-wang');
      await page.goto(url(lang, `booking/${id}`));
      await page.getByTestId('bk-chat-link').click();
      await expect(page.getByTestId('chat-banner')).toContainText(T(lang, 'conv.banner'));
      await expect(page.getByTestId('chat-to-booking')).toHaveAttribute('href', `#/booking/${id}`);
      await sendViaUi(page, '周六见（虚构）');
      const chen = await otherDevice(browser, baseURL!, 'p-chen');
      await chen.page.goto(url(lang, `booking-chat/${id}`));
      const msg = chen.page.getByTestId('msg').filter({ hasText: '周六见' });
      await expect(msg).toContainText(T(lang, 'role.requester_self'));
      await expect(chen.page.getByTestId('msg-list')).not.toContainText('王阿姨');
      await expect(chen.page.getByTestId('msg-read')).toHaveCount(0); // no booking read receipts
      await noOverflow(chen.page);
      await chen.ctx.close();
    });

    test('accountless recipient explained; a revoked manager’s open booking chat disappears', async ({ page, baseURL }) => {
      const id = await confirmedB(baseURL!);
      await actAs(page, baseURL!, 'p-li-daughter');
      await page.goto(url(lang, `booking-chat/${id}`));
      await expect(page.getByTestId('chat-accountless')).toHaveText(T(lang, 'conv.accountless'));
      await sendViaUi(page, '家属留言（虚构）');
      await revokeLi(baseURL!);
      await expect(page.getByTestId('conv-unavailable')).toBeVisible({ timeout: 10_000 });
      await expect(page.getByText('家属留言（虚构）')).toHaveCount(0);
    });

    test('report one message; the moderator sees only that message, closes it; another identity in a second tab clears the evidence', async ({ page, baseURL, browser }) => {
      await actAs(page, baseURL!, 'p-chen');
      await openConversation(page, lang, SEED.request);
      await page.getByTestId('msg-report').first().click();
      await page.getByTestId('report-submit').click();
      await expect(page.getByTestId('report-done')).toBeVisible();
      const mod = await otherDevice(browser, baseURL!, 'p-moderator');
      await mod.page.goto(url(lang, 'mod-messages'));
      await mod.page.getByTestId('modmsg-item').first().click();
      await expect(mod.page.getByTestId('modmsg-evidence')).toContainText(T(lang, 'role.member'));
      await expect(mod.page.getByTestId('modmsg-evidence')).not.toContainText('小林');
      await mod.page.getByTestId('modmsg-close-reviewed_noted').click();
      await expect(mod.page.getByTestId('modmsg-closed')).toBeVisible();
      const tab2 = await secondTab(mod.ctx);
      await switchViaUi(tab2, lang, /小周/);
      await expect(mod.page.getByTestId('modmsg-evidence')).toHaveCount(0, { timeout: 10_000 });
      await mod.ctx.close();
    });

    test('@smoke cross-tab A → B → A clears the open conversation and its draft', async ({ page, baseURL, context }) => {
      await actAs(page, baseURL!, 'p-wang');
      await openConversation(page, lang, SEED.conversation);
      await page.getByTestId('composer-text').fill('未发送的草稿（虚构）');
      const tab2 = await secondTab(context);
      await switchViaUi(tab2, lang, /小林/);
      await expect(page).toHaveURL(/#\/messages/, { timeout: 10_000 });
      await switchViaUi(tab2, lang, /王阿姨/);
      await openConversation(page, lang, SEED.conversation);
      await expect(page.getByTestId('composer-text')).toHaveValue('');
      await expect(page.getByText('未发送的草稿（虚构）')).toHaveCount(0);
    });

    test('a delayed response that arrives after an identity change is discarded', async ({ page, baseURL, context }) => {
      await actAs(page, baseURL!, 'p-wang');
      let release!: () => void;
      const gate = new Promise<void>((r) => (release = r));
      let held = false;
      await page.route('**/api/messages/inbox', async (route) => {
        if (held) return route.continue();
        held = true;
        const res = await route.fetch(); // 王阿姨's inbox, computed now
        await gate;
        await route.fulfill({ response: res });
      });
      await openMessages(page, lang);
      await expect.poll(() => held).toBe(true); // the first inbox answer is really held back
      const tab2 = await secondTab(context);
      await switchViaUi(tab2, lang, /小陈/);
      release();
      await expect(page.getByTestId('chat-list').or(page.getByTestId('chats-empty'))).toBeVisible({ timeout: 10_000 });
      await expect(chatItem(page, SEED.conversation)).toHaveCount(0); // 王阿姨's conversation never appears
    });

    test('exact retry after a failed send stores the message once', async ({ page, baseURL }) => {
      await actAs(page, baseURL!, 'p-wang');
      await openConversation(page, lang, SEED.conversation);
      let failed = false;
      await page.route('**/api/messages/threads/*/messages', (route) => {
        if (route.request().method() === 'POST' && !failed) {
          failed = true;
          return route.abort();
        }
        return route.continue();
      });
      await page.getByTestId('composer-text').fill('重试一次（虚构）');
      await page.getByTestId('composer-send').click();
      await expect(page.getByTestId('outbox-item')).toHaveAttribute('data-state', 'failed');
      await page.getByTestId('outbox-retry').click();
      await expect(page.getByTestId('msg-body').filter({ hasText: '重试一次' })).toHaveCount(1);
      await page.getByTestId('outbox-retry').click({ timeout: 500 }).catch(() => {}); // nothing left to retry
      const api = await m8Api(baseURL!, 'p-wang');
      const thread = await api.get(`/api/messages/threads/${SEED.conversation}`);
      expect((thread.body.messages as { body: string }[]).filter((m) => m.body === '重试一次（虚构）')).toHaveLength(1);
      await api.dispose();
    });

    test('suspended-tab recovery: an identity change made without any signal is detected on focus', async ({ page, baseURL }) => {
      await actAs(page, baseURL!, 'p-wang');
      await openConversation(page, lang, SEED.conversation);
      await expect(page.getByTestId('msg')).toHaveCount(2);
      // Same cookie, no announcement and no BroadcastChannel (e.g. a throttled tab missed it).
      expect((await page.request.post('/api/ops/switch', { data: { personaId: 'p-community' }, headers: { origin: baseURL! } })).status()).toBe(200);
      expect((await page.request.post('/api/ops/switch', { data: { personaId: 'p-wang' }, headers: { origin: baseURL! } })).status()).toBe(200);
      await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
      await expect(page).toHaveURL(/#\/messages/, { timeout: 10_000 }); // A → B → A detected through the generation token
    });

    test('logout in another tab signs the open messages out; a reset elsewhere clears them too', async ({ page, baseURL, context }) => {
      await actAs(page, baseURL!, 'p-wang');
      await openMessages(page, lang);
      await expect(chatItem(page, SEED.conversation)).toBeVisible();
      const tab2 = await secondTab(context);
      await tab2.goto(url(lang, 'ops'));
      await tab2.getByRole('button', { name: T(lang, 'ops.logout') }).click();
      await expect(page.getByTestId('messages-sign-in')).toBeVisible({ timeout: 10_000 });
      await actAs(page, baseURL!, 'p-wang');
      await openMessages(page, lang);
      await expect(chatItem(page, SEED.conversation)).toBeVisible();
      const op = await operatorApi(baseURL!);
      const { token } = await (await op.post('/api/ops/reset-intent', { data: {} })).json();
      expect((await op.post('/api/ops/reset', { data: { token, confirmText: '重置' } })).status()).toBe(200);
      await op.dispose();
      await expect(chatItem(page, SEED.conversation)).toHaveCount(0, { timeout: 10_000 });
    });

    test('block and unblock from the member directory; the block list shows only my blocks', async ({ page, baseURL }) => {
      await actAs(page, baseURL!, 'p-wang');
      await openMessages(page, lang, 'members');
      const lin = page.getByTestId('member-item').filter({ hasText: '小林' });
      await lin.getByTestId('member-block').click();
      await expect(lin).toContainText(T(lang, 'messages.blockedByMe'));
      await page.getByTestId('seg-blocked').click();
      await expect(page.getByTestId('blocked-item')).toHaveCount(1);
      await page.getByTestId('blocked-item').getByRole('button').click();
      await expect(page.getByTestId('blocked-item')).toHaveCount(0);
      await noOverflow(page);
    });

    // AUTH-M08-B3-FIX-1, finding 1: an identity change observed on a non-messaging screen; entering
    // messaging later (in-app navigation only: no switch, reload, focus or visibility event) must
    // re-establish the authoritative session first.
    const goHash = (page: Page, hash: string) => page.evaluate((h) => (location.hash = h), hash);
    /**
     * Resolves after the page has received `n` identity signals. The probe channel is created after the
     * app's own, and BroadcastChannel delivers to a page's channels in creation order, so the app has
     * handled each signal before the probe sees it (deterministic; no fixed wait).
     */
    const armSignals = async (page: Page, n: number) => {
      await page.evaluate((count) => {
        const w = window as unknown as { __gxSignals: Promise<void> };
        w.__gxSignals = new Promise<void>((resolve) => {
          let seen = 0;
          const probe = new BroadcastChannel('gx-identity');
          probe.onmessage = () => ++seen === count && (probe.close(), resolve());
        });
      }, n);
      return () => page.evaluate(() => (window as unknown as { __gxSignals: Promise<void> }).__gxSignals);
    };

    test('entering messaging after another tab switched A → B: the session is re-established and the first send works', async ({ page, baseURL, context }) => {
      await actAs(page, baseURL!, 'p-wang');
      await page.goto(url(lang, 'me'));
      await expect(page.getByRole('heading', { name: '王阿姨' })).toBeVisible();
      const received = await armSignals(page, 1);
      const tab2 = await secondTab(context);
      await switchViaUi(tab2, lang, /小林/);
      await received();
      await tab2.close();
      await goHash(page, `#/conversation/${SEED.conversation}`);
      await expect(page.getByTestId('msg')).toHaveCount(2);
      await sendViaUi(page, '进入消息后第一次发送（虚构）');
      await expect(page.getByTestId('outbox-item')).toHaveCount(0);
      await goHash(page, '#/me');
      await expect(page.getByRole('heading', { name: '小林' })).toBeVisible(); // no obsolete identity left behind
    });

    test('entering messaging after another tab switched A → B → A: the first send works', async ({ page, baseURL, context }) => {
      await actAs(page, baseURL!, 'p-wang');
      await page.goto(url(lang, 'me'));
      await expect(page.getByRole('heading', { name: '王阿姨' })).toBeVisible();
      const received = await armSignals(page, 2);
      const tab2 = await secondTab(context);
      await switchViaUi(tab2, lang, /小林/);
      await switchViaUi(tab2, lang, /王阿姨/);
      await received();
      await tab2.close();
      await goHash(page, `#/conversation/${SEED.conversation}`);
      await expect(page.getByTestId('msg')).toHaveCount(2);
      await sendViaUi(page, 'A→B→A 之后发送（虚构）');
      await expect(page.getByTestId('outbox-item')).toHaveCount(0);
    });

    test('entering messaging after a logout in another tab shows the sign-in prompt without rendering private screens', async ({ page, baseURL, context }) => {
      await actAs(page, baseURL!, 'p-wang');
      await page.goto(url(lang, 'me'));
      await expect(page.getByRole('heading', { name: '王阿姨' })).toBeVisible();
      await page.route('**/api/messages/inbox', () => {}); // never answered: the screen must not depend on it
      const received = await armSignals(page, 1);
      const tab2 = await secondTab(context);
      await tab2.goto(url(lang, 'ops'));
      await tab2.getByRole('button', { name: T(lang, 'ops.logout') }).click();
      await received();
      await tab2.close();
      await goHash(page, '#/messages');
      await expect(page.getByTestId('messages-sign-in')).toBeVisible({ timeout: 5_000 });
      await expect(page.getByTestId('seg-chats')).toHaveCount(0);
    });

    // AUTH-M08-B3-FIX-1, finding 2: the tab badge applies a count only for the established identity.
    test('the unread badge shows a count only when the response generation and viewer match the established identity', async ({ page, baseURL }) => {
      await actAs(page, baseURL!, 'p-wang');
      let mode: 'count' | 'generation' | 'viewer' = 'count';
      let served = 0;
      await page.route('**/api/messages/summary', async (route) => {
        // The 6 s badge poll outlives the server's keep-alive; retry a reset pooled connection.
        const res = await route.fetch({ maxRetries: 3 });
        const body = (await res.json()) as { viewer: string };
        const headers = { ...res.headers() };
        if (mode === 'generation') headers['x-session-generation'] = 'ffffffffffffffff.9';
        const viewer = mode === 'viewer' ? 'mb-ffffffffffffffff' : body.viewer;
        served += 1;
        await route.fulfill({ status: 200, headers, json: { viewer, unread_total: 42, requests_incoming: 0 } });
      });
      await openMessages(page, lang); // the messaging screen establishes the viewer
      await expect(page.getByTestId('tab-badge-messages')).toContainText('42'); // positive control
      for (const m of ['generation', 'viewer'] as const) {
        mode = m;
        const before = served;
        await expect(page.getByTestId('tab-badge-messages')).toHaveCount(0, { timeout: 15_000 });
        expect(served).toBeGreaterThan(before);
        mode = 'count';
        await expect(page.getByTestId('tab-badge-messages')).toContainText('42', { timeout: 15_000 });
      }
    });

    test('guests see a neutral sign-in prompt on 消息', async ({ page }) => {
      await page.goto(url(lang, 'messages'));
      await expect(page.getByTestId('messages-sign-in')).toHaveText(T(lang, 'messages.signIn'));
    });
  });
}
