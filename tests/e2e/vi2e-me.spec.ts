// VI-2E (AUTH-VI-2E): 我的 (the personal dashboard) and its secondary screens. Checks that every persona sees
// exactly the shortcuts its served facts allow (recipients with can_act, the moderator role, the companion's
// discovery flag), that every shortcut targets an existing route, the guest and operator cards, the restricted
// presentation (banner directly below the identity header), the read-only own companion page, the family
// boundaries, identity changes, a rewards entry that reads and syncs nothing, keyboard access, 48 px targets,
// reduced motion and the bio's genuine pending state. Setup uses the accepted HTTP APIs; accepted tests are
// unchanged (this file is additive).
import type { Page, Route } from '@playwright/test';
import { expect, LANGS, operatorApi, PASSCODE, T, test, url } from './fixtures.ts';
import { actAs, expectNoOverflow, personaApi } from './m07-support.ts';

const PERSONAS = ['p-wang', 'p-li-daughter', 'p-chen', 'p-zhou', 'p-community', 'p-moderator'] as const;

/** The accepted destination of each dashboard entry (all existing routes). */
const HREF: Record<string, string> = {
  'entry-orders': '#/orders',
  'entry-negotiations': '#/negotiations',
  'entry-bookings': '#/bookings',
  'entry-favorites': '#/favorites',
  'entry-plans': '#/plans',
  'entry-companion-profile': '#/companion-profile',
  'entry-messages': '#/messages',
  'entry-notices': '#/notices',
  'entry-me-posts': '#/me-posts',
  'entry-media-auth': '#/media-auth',
  'entry-rewards': '#/rewards',
  'entry-enforcement': '#/enforcement',
  'entry-appeals': '#/appeals',
  'entry-policy': '#/policy',
  'entry-mod': '#/mod',
  'entry-mod-community': '#/mod-community',
};
const ALWAYS = ['entry-negotiations', 'entry-bookings', 'entry-favorites', 'entry-plans', 'entry-messages', 'entry-notices', 'entry-me-posts', 'entry-media-auth', 'entry-rewards', 'entry-enforcement', 'entry-appeals', 'entry-policy'];

/** The entries the served facts allow for this persona (the same conditions the screen uses). */
async function expectedEntries(baseURL: string, persona: string): Promise<string[]> {
  const p = await personaApi(baseURL, persona);
  const me = (await p.get('/api/me')).body as { roles?: string[]; discovery?: { orders: boolean } };
  const rcp = (await p.get('/api/me/recipients')).body as unknown as { can_act: boolean }[];
  await p.dispose();
  const out = [...ALWAYS];
  if (rcp.some((r) => r.can_act)) out.push('entry-orders');
  if (me.discovery?.orders === true) out.push('entry-companion-profile');
  if ((me.roles ?? []).includes('moderator')) out.push('entry-mod', 'entry-mod-community');
  return out.sort();
}

async function renderedEntries(page: Page): Promise<string[]> {
  return (await page.locator('main [data-testid^="entry-"]').evaluateAll((els) => els.map((e) => e.getAttribute('data-testid') ?? ''))).sort();
}

async function openMe(page: Page, lang: (typeof LANGS)[number]) {
  await page.goto(url(lang, 'me'));
  await expect(page.getByTestId('vi2e-head')).toBeVisible();
  await expect(page.getByTestId('recipients')).toBeVisible();
}

for (const lang of LANGS) {
  test.describe(`VI-2E personal dashboard [${lang}]`, () => {
    test('guest and operator without a persona: only the accepted cards, no dashboard', async ({ page, baseURL }) => {
      await page.goto(url(lang, 'me'));
      await expect(page.getByRole('heading', { name: T(lang, 'me.guest.title') })).toBeVisible();
      await expect(page.getByTestId('vi2e-head')).toHaveCount(0);
      await expect(page.locator('main [data-testid^="entry-"]')).toHaveCount(0);
      await expect(page.getByTestId('rw-entries')).toHaveCount(0);
      await expectNoOverflow(page);
      expect((await page.request.post('/api/ops/login', { data: { passcode: PASSCODE }, headers: { origin: baseURL! } })).status()).toBe(200);
      await page.goto('about:blank');
      await page.goto(url(lang, 'me'));
      await expect(page.getByRole('heading', { name: T(lang, 'me.none.title') })).toBeVisible();
      await expect(page.getByTestId('vi2e-head')).toHaveCount(0);
      await expect(page.locator('main [data-testid^="entry-"]')).toHaveCount(0);
    });

    test('each persona sees exactly the server-allowed shortcuts, each to its accepted route', async ({ page, baseURL }) => {
      const seen: Record<string, string[]> = {};
      for (const persona of PERSONAS) {
        await actAs(page, baseURL!, persona);
        await openMe(page, lang);
        const expected = await expectedEntries(baseURL!, persona);
        if (expected.includes('entry-orders')) await expect(page.getByTestId('entry-orders')).toBeVisible();
        if (expected.includes('entry-mod')) await expect(page.getByTestId('entry-mod')).toBeVisible();
        expect(await renderedEntries(page), persona).toEqual(expected);
        for (const id of expected) await expect(page.getByTestId(id), `${persona} ${id}`).toHaveAttribute('href', HREF[id]!);
        // No other link on the dashboard leaves the authorized set (family rows and the banner link aside).
        const hrefs = await page.locator('main a[href]').evaluateAll((els) => els.map((e) => e.getAttribute('href') ?? ''));
        for (const h of hrefs) expect(Object.values(HREF).includes(h) || /^#\/family\/[a-z0-9-]+$/.test(h) || h === '#/enforcement', `${persona} ${h}`).toBe(true);
        await expectNoOverflow(page);
        seen[persona] = expected;
      }
      // The fixture's own facts, stated: the manager may order, the companion has a profile, the moderator moderates,
      // and the community member has none of the three.
      expect(seen['p-li-daughter']).toContain('entry-orders');
      expect(seen['p-chen']).toContain('entry-companion-profile');
      expect(seen['p-moderator']).toContain('entry-mod');
      for (const id of ['entry-orders', 'entry-companion-profile', 'entry-mod', 'entry-mod-community']) expect(seen['p-community']).not.toContain(id);
    });

    test('a restricted account: the served status in the header and the banner directly below it', async ({ page, baseURL }) => {
      const op = await operatorApi(baseURL!);
      expect((await op.post('/api/ops/account-status', { data: { personaId: 'p-zhou', status: 'restricted' } })).status()).toBe(200);
      await op.dispose();
      await actAs(page, baseURL!, 'p-zhou');
      await openMe(page, lang);
      await expect(page.getByTestId('restriction-banner')).toBeVisible();
      await expect(page.getByTestId('vi2e-status')).toHaveText(T(lang, 'status.restricted'));
      const next = await page.getByTestId('vi2e-head').evaluate((el) => el.nextElementSibling?.getAttribute('data-testid'));
      expect(next).toBe('restriction-banner');
      await expect(page.getByTestId('restriction-banner-link')).toHaveAttribute('href', '#/enforcement');
      await expectNoOverflow(page);
      // An active account shows no banner and the active status.
      await actAs(page, baseURL!, 'p-wang');
      await openMe(page, lang);
      await expect(page.getByTestId('vi2e-status')).toHaveText(T(lang, 'status.active'));
      await expect(page.getByTestId('restriction-banner')).toHaveCount(0);
    });

    test('the companion page shortcut opens the existing read-only own profile; others are not offered it', async ({ page, baseURL }) => {
      const writes: string[] = [];
      page.on('request', (r) => {
        if (r.url().includes('/api/') && r.method() !== 'GET') writes.push(`${r.method()} ${r.url()}`);
      });
      await actAs(page, baseURL!, 'p-chen');
      writes.length = 0;
      await openMe(page, lang);
      await page.getByTestId('entry-companion-profile').click();
      await expect(page).toHaveURL(/#\/companion-profile$/);
      await expect(page.getByTestId('own-profile')).toBeVisible();
      await expect(page.getByTestId('own-profile-readonly')).toBeVisible();
      await expect(page.locator('main textarea, main input')).toHaveCount(0);
      expect(writes).toEqual([]);
      await actAs(page, baseURL!, 'p-community');
      await openMe(page, lang);
      await expect(page.getByTestId('entry-companion-profile')).toHaveCount(0);
    });

    test('family: the manager sees the served recipient and authorization, and no action on its behalf', async ({ page, baseURL }) => {
      await actAs(page, baseURL!, 'p-li-daughter');
      await openMe(page, lang);
      const row = page.locator('[data-recipient="r-li"]');
      await expect(row).toHaveAttribute('href', '#/family/r-li');
      await row.click();
      await expect(page.getByTestId('family-detail')).toBeVisible();
      await expect(page.getByTestId('auth-label')).toHaveText(T(lang, 'auth.fixture_seed'));
      await expect(page.getByText(T(lang, 'family.distinct'))).toBeVisible();
      await expect(page.locator('main button')).toHaveCount(0);
      await expectNoOverflow(page);
      // Another persona has no row for 李奶奶 and is refused the detail.
      await actAs(page, baseURL!, 'p-wang');
      await openMe(page, lang);
      await expect(page.locator('[data-recipient="r-li"]')).toHaveCount(0);
      await page.goto(url(lang, 'family/r-li'));
      await expect(page.getByTestId('family-denied')).toBeVisible();
      await expect(page.getByTestId('family-detail')).toHaveCount(0);
    });

    test('an identity change shows the new identity only, with its own shortcuts', async ({ page, baseURL }) => {
      await actAs(page, baseURL!, 'p-wang');
      await openMe(page, lang);
      await expect(page.getByRole('heading', { name: '王阿姨' })).toBeVisible();
      // The same browser switches persona; the next visit to 我的 shows only the new identity.
      expect((await page.request.post('/api/ops/switch', { data: { personaId: 'p-moderator' }, headers: { origin: baseURL! } })).status()).toBe(200);
      await page.goto(url(lang, 'community'));
      await page.goto(url(lang, 'me'));
      await expect(page.getByRole('heading', { name: '审核员 赵老师' })).toBeVisible();
      await expect(page.getByRole('heading', { name: '王阿姨' })).toHaveCount(0);
      await expect(page.getByTestId('vi2e-avatar')).toHaveText('审');
      expect(await renderedEntries(page)).toEqual(await expectedEntries(baseURL!, 'p-moderator'));
    });

    test('the rewards entry shows no figures and opening 我的 reads or syncs no rewards data', async ({ page, baseURL }) => {
      const rewards: string[] = [];
      page.on('request', (r) => {
        if (r.url().includes('/api/rewards')) rewards.push(`${r.method()} ${r.url()}`);
      });
      await actAs(page, baseURL!, 'p-chen');
      await openMe(page, lang);
      await page.waitForTimeout(3500); // at least one live-poll cycle of the dashboard
      expect(rewards).toEqual([]);
      const card = page.getByTestId('rw-entries');
      await expect(card).toContainText(T(lang, 'rw.title'));
      expect(await card.innerText()).not.toMatch(/\d/);
      await expect(page.getByTestId('vi2e-mascot-slot')).toHaveAttribute('aria-hidden', 'true');
      await expect(page.getByTestId('entry-rewards')).toHaveAttribute('href', '#/rewards');
    });

    test('keyboard, 48 px targets and reduced motion', async ({ page, baseURL }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await actAs(page, baseURL!, 'p-li-daughter');
      await openMe(page, lang);
      for (const box of await page.locator('main [data-testid^="entry-"], main [data-recipient]').evaluateAll((els) => els.map((e) => e.getBoundingClientRect().height))) {
        expect(box).toBeGreaterThanOrEqual(48);
      }
      const tile = page.getByTestId('entry-bookings');
      expect(await tile.evaluate((e) => getComputedStyle(e).transitionDuration.split(',').every((d) => parseFloat(d) === 0))).toBe(true);
      let reached = false;
      for (let i = 0; i < 80 && !reached; i++) {
        await page.keyboard.press('Tab');
        reached = (await page.evaluate(() => document.activeElement?.getAttribute('data-testid'))) === 'entry-bookings';
      }
      expect(reached).toBe(true);
      const outline = await tile.evaluate((e) => getComputedStyle(e).outlineStyle);
      expect(outline).not.toBe('none');
      await page.keyboard.press('Enter');
      await expect(page).toHaveURL(/#\/bookings$/);
    });

    test('bio save: a genuine pending state, saved only after the server answers', async ({ page, baseURL }) => {
      await actAs(page, baseURL!, 'p-wang');
      await openMe(page, lang);
      let release!: () => void;
      const gate = new Promise<void>((r) => (release = r));
      let held = 0;
      await page.route('**/api/me/bio', async (route: Route) => {
        held++;
        await gate; // held before it reaches the server
        await route.continue();
      });
      await page.getByRole('button', { name: T(lang, 'me.bio.edit') }).click();
      await page.getByLabel(T(lang, 'me.bio.title')).fill('VI-2E 简介');
      await page.getByRole('button', { name: T(lang, 'me.bio.save') }).click();
      const busy = page.getByRole('button', { name: T(lang, 'me.bio.saving') });
      await expect(busy).toBeDisabled();
      await expect(busy).toHaveAttribute('aria-busy', 'true');
      await expect(page.getByText(T(lang, 'me.bio.saved'), { exact: true })).toHaveCount(0);
      release();
      await expect(page.getByText(T(lang, 'me.bio.saved'), { exact: true })).toBeVisible();
      await expect(page.getByText('VI-2E 简介')).toBeVisible();
      expect(held).toBe(1);
    });
  });
}
