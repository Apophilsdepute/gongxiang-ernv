// VI-2C (AUTH-VI-2C): messaging and notifications, presentation and send feedback. Additive; no accepted test is
// changed. Covers: single-line scrolling segments (no mid-word breaks, keyboard focus fully visible), avatars
// (no initial for booking threads), server unread counts, day separators from message timestamps, the pending,
// refused and uncertain send states with no automatic retry and an exact replay, synchronous duplicate guards,
// identity changes during a pending send, notification read semantics, reduced motion and page overflow.
import type { Page, Route } from '@playwright/test';
import { expect, LANGS, T, test, url } from './fixtures.ts';
import { m8Api, SEED, secondTab, switchViaUi } from './m08-support.ts';
import { actAs, confirmedA, expectNoOverflow } from './m07-support.ts';

const SEGMENTS = ['chats', 'requests', 'members', 'blocked'];

/** Every pill and tab in the row is on one line, its text is not broken inside a word, and it is >= 48 px tall. */
async function singleLine(page: Page, selector: string) {
  const rows = await page.locator(selector).evaluateAll((els) =>
    els.map((el) => {
      const r = el.getBoundingClientRect();
      const range = document.createRange();
      range.selectNodeContents(el);
      // Lines = clusters of text boxes whose vertical centres lie within half a line of each other (an inline-block
      // count sits a few pixels off the text baseline but on the same line).
      const half = parseFloat(getComputedStyle(el).lineHeight) / 2 || 10;
      const mids = [...range.getClientRects()].filter((q) => q.width > 0 && q.height > 0).map((q) => q.top + q.height / 2).sort((x, y) => x - y);
      let lines = 0;
      let last = -Infinity;
      for (const m of mids) if (m - last > half) (lines++, (last = m));
      return { text: (el.textContent ?? '').trim(), lines, height: r.height, ws: getComputedStyle(el).whiteSpace };
    }),
  );
  expect(rows.length).toBeGreaterThan(0);
  for (const r of rows) {
    expect(r.lines, `"${r.text}" on one line`).toBe(1);
    expect(r.ws, `"${r.text}" never wraps`).toBe('nowrap');
    expect(r.height, `"${r.text}" is a 48 px target`).toBeGreaterThanOrEqual(47.5);
  }
}

/** The focused element and its focus ring are fully inside its scrolling row; the page did not scroll. */
const focusInside = (page: Page) =>
  page.evaluate(() => {
    const e = document.activeElement as HTMLElement;
    const row = e.parentElement!;
    const a = e.getBoundingClientRect();
    const q = row.getBoundingClientRect();
    const cs = getComputedStyle(e);
    const ring = parseFloat(cs.outlineOffset) + parseFloat(cs.outlineWidth);
    return {
      id: e.getAttribute('data-testid'),
      inside: a.left - ring >= q.left - 0.5 && a.right + ring <= q.right + 0.5 && a.top - ring >= q.top - 0.5 && a.bottom + ring <= q.bottom + 0.5,
      ring: cs.outlineStyle === 'solid' && parseFloat(cs.outlineWidth) >= 2,
      scrollX: window.scrollX,
    };
  });

/** Holds the next POST to `pattern` until `release()`; counts every POST and records each body. */
async function holdPosts(page: Page, pattern: string) {
  const bodies: Record<string, unknown>[] = [];
  let release!: () => void;
  const gate = new Promise<void>((r) => (release = r));
  let held = 0;
  await page.route(pattern, async (route: Route) => {
    if (route.request().method() !== 'POST') return route.continue();
    bodies.push(route.request().postDataJSON() as Record<string, unknown>);
    if (held++ === 0) await gate;
    await route.continue();
  });
  return { bodies, release };
}

/** Two clicks in the same task: no re-render can happen between them (the synchronous guard is what stops the second). */
const clickTwiceNow = (page: Page, testId: string) => page.getByTestId(testId).first().evaluate((el) => {
  (el as HTMLElement).click();
  (el as HTMLElement).click();
});

for (const lang of LANGS) {
  test.describe(`VI-2C messaging [${lang}]`, () => {
    test('segments and notification categories: one line, no mid-word breaks, 48 px; keyboard focus fully visible; no overflow', async ({ page, baseURL }) => {
      await actAs(page, baseURL!, 'p-wang');
      await page.goto(url(lang, 'messages'));
      await expect(page.getByTestId('chat-list')).toBeVisible();
      await singleLine(page, '[data-testid^="seg-"]');
      await singleLine(page, '[data-testid^="top-seg-"]');
      await expectNoOverflow(page);
      await page.getByTestId('seg-chats').focus();
      for (const s of SEGMENTS.slice(1)) {
        await page.keyboard.press('Tab');
        await expect.poll(async () => (await focusInside(page)).id).toBe(`seg-${s}`);
        await expect.poll(async () => (await focusInside(page)).inside, { message: `seg-${s} fully visible with its ring` }).toBe(true);
        const g = await focusInside(page);
        expect(g.ring).toBe(true);
        expect(g.scrollX).toBe(0);
        await expect(page.getByTestId(`seg-${s}`)).toHaveAttribute('aria-pressed', 'false'); // focus alone selects nothing
      }
      await page.keyboard.press('Enter');
      await expect(page.getByTestId('seg-blocked')).toHaveAttribute('aria-pressed', 'true');
      await expectNoOverflow(page);

      await page.goto(url(lang, 'notifications'));
      await expect(page.getByTestId('center-list').or(page.getByTestId('center-empty'))).toBeVisible();
      await singleLine(page, '[data-testid^="center-cat-"]');
      await page.getByTestId('center-cat-social').focus();
      for (const c of ['services', 'messaging']) {
        await page.keyboard.press('Tab');
        await expect.poll(async () => (await focusInside(page)).id).toBe(`center-cat-${c}`);
        await expect.poll(async () => (await focusInside(page)).inside).toBe(true);
      }
      await expect(page.getByTestId('center-cat-rewards')).toBeDisabled(); // unchanged (D-RW-B2-1)
      await expectNoOverflow(page);
    });

    test('inbox rows: avatars hidden from assistive technology, the server unread count, no preview or time; booking threads get no initial', async ({ page, baseURL }) => {
      const booking = await confirmedA(baseURL!);
      const wang = await m8Api(baseURL!, 'p-wang');
      expect([200, 201]).toContain((await wang.post(`/api/messages/bookings/${booking}/thread`)).status);
      const inbox = (await wang.get('/api/messages/inbox')).body as { conversations: { thread_id: string; kind: string; unread: number }[] };
      const thread = (await wang.get(`/api/messages/threads/${SEED.conversation}`)).body as { messages: { body: string; at: string }[] };
      await wang.dispose();
      await actAs(page, baseURL!, 'p-wang');
      await page.goto(url(lang, 'messages'));
      for (const c of inbox.conversations) {
        const row = page.locator(`[data-testid="chat-item"][data-thread="${c.thread_id}"]`);
        await expect(row).toBeVisible();
        const avatar = row.locator('.msg-avatar');
        await expect(avatar).toHaveAttribute('aria-hidden', 'true');
        if (c.kind === 'booking') {
          await expect(avatar.locator('svg')).toHaveCount(1);
          expect((await avatar.textContent())!.trim()).toBe(''); // never a personal initial
        }
        if (c.unread > 0) await expect(row.getByTestId('chat-unread')).toContainText(T(lang, 'messages.unread', { n: c.unread }));
        else await expect(row.getByTestId('chat-unread')).toHaveCount(0);
      }
      const social = page.locator(`[data-testid="chat-item"][data-thread="${SEED.conversation}"]`);
      for (const m of thread.messages) await expect(social).not.toContainText(m.body.slice(0, 6)); // no preview (§C.1)
      await expect(social.locator('time')).toHaveCount(0); // no invented time
      await expectNoOverflow(page);
    });

    test('conversation: bubbles by side, one day separator per Beijing date from the timestamps, 48 px actions', async ({ page, baseURL }) => {
      await actAs(page, baseURL!, 'p-wang');
      const api = await m8Api(baseURL!, 'p-wang');
      const view = (await api.get(`/api/messages/threads/${SEED.conversation}`)).body as { messages: { mine: boolean; at: string }[] };
      await api.dispose();
      await page.goto(url(lang, `conversation/${SEED.conversation}`));
      await expect(page.getByTestId('msg')).toHaveCount(view.messages.length);
      const days = [...new Set(view.messages.map((m) => new Date(Date.parse(m.at) + 8 * 3_600_000).toISOString().slice(0, 10)))];
      await expect(page.getByTestId('msg-day')).toHaveCount(days.length);
      for (const [i, d] of days.entries()) await expect(page.getByTestId('msg-day').nth(i)).toHaveText(T(lang, 'vi2c.day', { date: d }));
      const sides = await page.getByTestId('msg').evaluateAll((els) => els.map((el) => el.getBoundingClientRect()).map((r) => ({ left: r.left, right: r.right })));
      const list = await page.getByTestId('msg-list').boundingBox();
      for (const [i, m] of view.messages.entries()) {
        if (m.mine) expect(Math.abs(sides[i]!.right - (list!.x + list!.width))).toBeLessThan(2);
        else expect(Math.abs(sides[i]!.left - list!.x)).toBeLessThan(2);
      }
      await expect(page.getByTestId('conv-title')).toHaveText('小林'); // the title text only (avatar outside)
      for (const id of ['msg-report', 'composer-send']) {
        const b = (await page.getByTestId(id).first().boundingBox())!;
        expect(b.height, id).toBeGreaterThanOrEqual(47.5);
      }
      await expect(page.getByTestId('composer-send')).toHaveAccessibleName(T(lang, 'conv.send'));
      await expectNoOverflow(page);
    });

    test('pending send: one request for two taps; "sending" until the server confirms; then the stored message, announced once', async ({ page, baseURL }) => {
      await actAs(page, baseURL!, 'p-wang');
      await page.goto(url(lang, `conversation/${SEED.conversation}`));
      await expect(page.getByTestId('msg')).toHaveCount(2);
      const hold = await holdPosts(page, '**/api/messages/threads/*/messages');
      await page.getByTestId('composer-text').fill('VI-2C 待确认（虚构）');
      await clickTwiceNow(page, 'composer-send');
      await expect(page.getByTestId('outbox-item')).toHaveCount(1);
      await expect(page.getByTestId('outbox-item')).toHaveAttribute('data-state', 'sending');
      await expect(page.getByTestId('outbox-item')).toContainText(T(lang, 'conv.sending'));
      await page.getByTestId('composer-send').click(); // a later tap on the emptied field during the pending send
      await expect(page.getByTestId('conv-note')).toHaveCount(0);
      await page.waitForTimeout(300);
      expect(hold.bodies).toHaveLength(1);
      await expect(page.getByTestId('msg-body').filter({ hasText: 'VI-2C 待确认' })).toHaveCount(0); // no success before the server
      await expect(page.getByTestId('conv-said')).toHaveText('');
      hold.release();
      await expect(page.getByTestId('msg-body').filter({ hasText: 'VI-2C 待确认' })).toHaveCount(1);
      await expect(page.getByTestId('outbox-item')).toHaveCount(0);
      await expect(page.getByTestId('conv-said')).toHaveText(T(lang, 'vi2c.send.sent'));
      expect(hold.bodies).toHaveLength(1);
    });

    test('refused send: "not sent" with the reason; no automatic retry; the manual retry replays the same client id', async ({ page, baseURL }) => {
      await actAs(page, baseURL!, 'p-wang');
      const api = await m8Api(baseURL!, 'p-wang');
      const viewer = ((await api.get('/api/messages/summary')).body as { viewer: string }).viewer;
      await api.dispose();
      await page.goto(url(lang, `conversation/${SEED.conversation}`));
      const ids: unknown[] = [];
      let refuse = true;
      await page.route('**/api/messages/threads/*/messages', async (route) => {
        if (route.request().method() !== 'POST') return route.continue();
        ids.push((route.request().postDataJSON() as { client_msg_id: string }).client_msg_id);
        if (refuse) return route.fulfill({ status: 429, json: { viewer, error: 'rate_limited' } }); // a definite refusal, as the server words it
        return route.continue();
      });
      await page.getByTestId('composer-text').fill('VI-2C 被拒（虚构）');
      await page.getByTestId('composer-send').click();
      const item = page.getByTestId('outbox-item');
      await expect(item).toHaveAttribute('data-state', 'failed');
      await expect(item).toHaveAttribute('data-outcome', 'refused');
      await expect(item).toContainText(T(lang, 'conv.failed'));
      await expect(item).toContainText('VI-2C 被拒'); // the text is kept for the retry
      await expect(page.getByTestId('conv-note')).toHaveText(T(lang, 'error.msg.rate'));
      await page.waitForTimeout(1200);
      expect(ids).toHaveLength(1); // no automatic retry
      refuse = false;
      await page.getByTestId('outbox-retry').click();
      await expect(page.getByTestId('msg-body').filter({ hasText: 'VI-2C 被拒' })).toHaveCount(1);
      expect(ids).toHaveLength(2);
      expect(ids[1]).toBe(ids[0]); // exact replay
    });

    test('uncertain send: never shown as a rejection; two taps on retry send one request; stored once', async ({ page, baseURL }) => {
      await actAs(page, baseURL!, 'p-wang');
      await page.goto(url(lang, `conversation/${SEED.conversation}`));
      const ids: unknown[] = [];
      let lose = true;
      let release!: () => void;
      const gate = new Promise<void>((r) => (release = r));
      await page.route('**/api/messages/threads/*/messages', async (route) => {
        if (route.request().method() !== 'POST') return route.continue();
        ids.push((route.request().postDataJSON() as { client_msg_id: string }).client_msg_id);
        if (lose) {
          lose = false;
          const res = await route.fetch(); // the server stores it, but the answer is lost
          void res;
          return route.abort();
        }
        await gate;
        return route.continue();
      });
      await page.getByTestId('composer-text').fill('VI-2C 不确定（虚构）');
      await page.getByTestId('composer-send').click();
      const item = page.getByTestId('outbox-item');
      await expect(item).toHaveAttribute('data-state', 'failed');
      await expect(item).toHaveAttribute('data-outcome', 'uncertain');
      await expect(item).toContainText(T(lang, 'vi2c.send.uncertain'));
      await expect(item).not.toContainText(T(lang, 'conv.failed'));
      await expect(page.getByTestId('conv-said')).toHaveText(T(lang, 'vi2c.send.uncertain'));
      await clickTwiceNow(page, 'outbox-retry');
      await page.waitForTimeout(300);
      expect(ids).toHaveLength(2);
      release();
      await expect(page.getByTestId('outbox-item')).toHaveCount(0);
      expect(ids[1]).toBe(ids[0]);
      const api = await m8Api(baseURL!, 'p-wang');
      const t = (await api.get(`/api/messages/threads/${SEED.conversation}`)).body as { messages: { body: string }[] };
      expect(t.messages.filter((m) => m.body === 'VI-2C 不确定（虚构）')).toHaveLength(1);
      await api.dispose();
    });

    test('identity change during a pending send: the old identity’s pending bubble and notice are discarded', async ({ page, baseURL, context }) => {
      await actAs(page, baseURL!, 'p-wang');
      await page.goto(url(lang, `conversation/${SEED.conversation}`));
      await expect(page.getByTestId('msg')).toHaveCount(2);
      const hold = await holdPosts(page, '**/api/messages/threads/*/messages');
      await page.getByTestId('composer-text').fill('VI-2C 身份切换（虚构）');
      await page.getByTestId('composer-send').click();
      await expect(page.getByTestId('outbox-item')).toHaveAttribute('data-state', 'sending');
      const tab2 = await secondTab(context);
      await switchViaUi(tab2, lang, /小陈/);
      await expect(page).toHaveURL(/#\/messages/, { timeout: 10_000 });
      hold.release();
      await page.waitForTimeout(800);
      await expect(page.getByTestId('outbox-item')).toHaveCount(0);
      await expect(page.getByTestId('conv-said')).toHaveCount(0);
      await expect(page.getByText('VI-2C 身份切换（虚构）')).toHaveCount(0);
      await tab2.close();
    });

    test('guards: accepting a request, sending a member request and marking notices read each send one request for two taps', async ({ page, baseURL }) => {
      await actAs(page, baseURL!, 'p-chen');
      await page.goto(url(lang, `conversation/${SEED.request}`));
      const accept = await holdPosts(page, '**/api/messages/threads/*/accept');
      await clickTwiceNow(page, 'conv-accept');
      await page.waitForTimeout(300);
      expect(accept.bodies, 'one accept request while the first is pending').toHaveLength(1);
      await expect(page.getByTestId('conv-accept')).toBeDisabled();
      await expect(page.getByTestId('conv-accept')).toHaveAttribute('aria-busy', 'true');
      accept.release();
      await expect(page.getByTestId('composer')).toBeVisible();
      expect(accept.bodies).toHaveLength(1);

      await page.goto(url(lang, 'messages'));
      await page.getByTestId('seg-members').click();
      const target = page.getByTestId('member-item').filter({ hasText: '小周' });
      await target.locator('input[type=radio]').check();
      await expect(page.getByTestId('request-to')).toHaveText(T(lang, 'vi2c.to', { name: '小周' }));
      await page.getByTestId('request-text').fill('VI-2C 请求（虚构）');
      const req = await holdPosts(page, '**/api/messages/requests');
      await clickTwiceNow(page, 'request-send');
      await page.waitForTimeout(300);
      expect(req.bodies, 'one request while the first is pending').toHaveLength(1);
      await expect(page.getByTestId('request-send')).toBeDisabled();
      req.release();
      await expect(page.getByTestId('request-note')).toHaveText(T(lang, 'messages.request.sent'));
      expect(req.bodies).toHaveLength(1);
    });

    test('notification centre: rows with the unread dot, the server counts; mark all read is one request and clears the dots', async ({ page, baseURL }) => {
      await actAs(page, baseURL!, 'p-wang');
      const api = await m8Api(baseURL!, 'p-wang');
      const s = (await api.get('/api/me/notification-center/summary')).body as { social_unread: number };
      await api.dispose();
      await page.goto(url(lang, 'notifications'));
      await expect(page.getByTestId('center-list')).toBeVisible();
      await expect(page.locator('[data-testid="center-item"][data-read="false"]')).toHaveCount(s.social_unread);
      await expect(page.getByTestId('center-unread')).toHaveCount(s.social_unread);
      await expect(page.locator('[data-testid="center-item"] .msg-avatar').first()).toHaveAttribute('aria-hidden', 'true');
      if (s.social_unread > 0) {
        await expect(page.getByTestId('center-count-social')).toHaveText(` ${s.social_unread}`);
        const read = await holdPosts(page, '**/api/me/notification-center/read');
        await clickTwiceNow(page, 'notice-read-all');
        await page.waitForTimeout(300);
        expect(read.bodies, 'one read request while the first is pending').toHaveLength(1);
        read.release();
        await expect(page.getByTestId('center-unread')).toHaveCount(0);
        expect(read.bodies).toHaveLength(1);
        await expect(page.getByTestId('center-count-social')).toHaveCount(0);
      }
      await expect(page.getByTestId('rw-center-link')).toBeVisible();
      await expectNoOverflow(page);
    });

    test('reduced motion: the sending spinner does not turn; focused segments are visible at once', async ({ page, baseURL }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await actAs(page, baseURL!, 'p-wang');
      await page.goto(url(lang, 'messages'));
      await page.getByTestId('seg-chats').focus();
      for (const s of SEGMENTS.slice(1)) {
        await page.keyboard.press('Tab');
        const g = await focusInside(page);
        expect(g.id).toBe(`seg-${s}`);
        expect(g.inside, `seg-${s} visible immediately`).toBe(true);
      }
      await page.goto(url(lang, `conversation/${SEED.conversation}`));
      const hold = await holdPosts(page, '**/api/messages/threads/*/messages');
      await page.getByTestId('composer-text').fill('VI-2C 减少动画（虚构）');
      await page.getByTestId('composer-send').click();
      const spin = page.getByTestId('outbox-item').locator('.spinner');
      await expect(spin).toHaveCount(1);
      const anim = await spin.evaluate((el) => getComputedStyle(el).animationName === 'none' || parseFloat(getComputedStyle(el).animationDuration) === 0);
      expect(anim).toBe(true);
      await expect(page.getByTestId('outbox-item')).toContainText(T(lang, 'conv.sending')); // the text carries the state
      hold.release();
      await expect(page.getByTestId('outbox-item')).toHaveCount(0);
    });
  });
}
