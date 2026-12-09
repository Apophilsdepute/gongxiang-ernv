// AUTH-VI-2E-FIX-1: the VI-2E identity-header status badge must fit inside the header under wider font metrics.
// Hosted CI 48159033740 found English mobile 我的 for a restricted account at 400 px on a 375 px viewport: the
// badge kept the global no-wrap rule and its served status ("Account restricted (simulated)") did not fit beside
// the avatar. The local default sans-serif (Inter) is narrower and hid it.
//
// Deterministic wide metrics: the app's own font variable is set (CSSOM, allowed by the CSP) to "DejaVu Sans" and
// the body letter spacing to 0.06em, which widens text even where DejaVu Sans is absent. A probe measures the
// one-line width of the served status under those metrics, so each test proves that the stress is effective before
// it checks the layout. Accepted tests are unchanged (this file is additive).
import type { Page } from '@playwright/test';
import { expect, LANGS, operatorApi, T, test, url } from './fixtures.ts';
import { actAs, expectNoOverflow } from './m07-support.ts';

export const WIDE_FONT = '"DejaVu Sans", sans-serif';
export const WIDE_SPACING = '0.06em';

async function widen(page: Page) {
  await page.evaluate(
    ({ font, spacing }) => {
      document.documentElement.style.setProperty('--qzz-font', font);
      document.body.style.setProperty('letter-spacing', spacing);
    },
    { font: WIDE_FONT, spacing: WIDE_SPACING },
  );
}

/** The width the badge's text needs on one line, with the badge's own computed font, padding and spacing. */
async function oneLineWidth(page: Page): Promise<number> {
  return page.getByTestId('vi2e-status').evaluate((el) => {
    const cs = getComputedStyle(el);
    const probe = document.createElement('span');
    probe.textContent = el.textContent;
    for (const p of ['font-family', 'font-size', 'font-weight', 'letter-spacing', 'padding-left', 'padding-right']) probe.style.setProperty(p, cs.getPropertyValue(p));
    probe.style.setProperty('white-space', 'nowrap');
    probe.style.setProperty('position', 'absolute');
    probe.style.setProperty('visibility', 'hidden');
    document.body.appendChild(probe);
    const w = probe.getBoundingClientRect().width;
    probe.remove();
    return w;
  });
}

/** The badge is wholly visible inside the header text column: nothing clipped, hidden, ellipsized or outside. */
async function expectBadgeWhole(page: Page, text: string) {
  const badge = page.getByTestId('vi2e-status');
  await expect(badge).toHaveText(text);
  const m = await badge.evaluate((el) => {
    const cs = getComputedStyle(el);
    const r = el.getBoundingClientRect();
    const head = el.closest('[data-testid="vi2e-head"]')!.getBoundingClientRect();
    const col = el.closest('.vi2e-head-text')!.getBoundingClientRect();
    return {
      overflow: cs.overflow,
      textOverflow: cs.textOverflow,
      visibility: cs.visibility,
      display: cs.display,
      clipped: el.scrollWidth > el.clientWidth + 1,
      left: r.left,
      right: r.right,
      headLeft: head.left,
      headRight: head.right,
      colRight: col.right,
      width: r.width,
    };
  });
  expect(m.display).not.toBe('none');
  expect(m.visibility).toBe('visible');
  expect(m.overflow).toBe('visible');
  expect(m.textOverflow).not.toBe('ellipsis');
  expect(m.clipped, 'badge content clipped').toBe(false);
  expect(m.width).toBeGreaterThan(0);
  expect(m.left).toBeGreaterThanOrEqual(m.headLeft);
  expect(m.right, 'badge extends past the header text column').toBeLessThanOrEqual(m.colRight + 0.5);
  expect(m.right).toBeLessThanOrEqual(m.headRight);
}

async function restrict(baseURL: string, personaId: string) {
  const op = await operatorApi(baseURL);
  expect((await op.post('/api/ops/account-status', { data: { personaId, status: 'restricted' } })).status()).toBe(200);
  await op.dispose();
}

async function openMe(page: Page, lang: (typeof LANGS)[number]) {
  await page.goto(url(lang, 'me'));
  await expect(page.getByTestId('vi2e-head')).toBeVisible();
}

for (const lang of LANGS) {
  test.describe(`VI-2E FIX-1 header badge under wide font metrics [${lang}]`, () => {
    for (const persona of ['p-zhou', 'p-chen', 'p-li-daughter'] as const) {
      test(`a restricted ${persona}: the whole status is visible, the banner stays directly below, no page overflow`, async ({ page, baseURL }) => {
        await restrict(baseURL!, persona);
        await actAs(page, baseURL!, persona);
        await openMe(page, lang);
        await expect(page.getByTestId('restriction-banner')).toBeVisible();
        await widen(page);
        // The stress is effective: the one-line status is wider than the column it must fit in (English), so a
        // no-wrap badge would overflow; in Chinese the short status fits and must simply stay intact.
        const need = await oneLineWidth(page);
        const col = await page.locator('[data-testid="vi2e-head"] .vi2e-head-text').evaluate((el) => el.getBoundingClientRect().width);
        if (lang === 'en' && (page.viewportSize()?.width ?? 0) <= 375) expect(need, 'wide metrics do not stress the badge').toBeGreaterThan(col);
        await expectBadgeWhole(page, T(lang, 'status.restricted'));
        await expect(page.getByTestId('vi2e-status')).toHaveClass(/\bbadge\b/);
        await expect(page.getByTestId('vi2e-status')).toHaveClass(/\bwarn\b/);
        expect(await page.getByTestId('vi2e-head').evaluate((el) => el.nextElementSibling?.getAttribute('data-testid'))).toBe('restriction-banner');
        await expectNoOverflow(page);
      });
    }

    test('an active account: the status badge and header are unchanged in kind and fit, no page overflow', async ({ page, baseURL }) => {
      await actAs(page, baseURL!, 'p-wang');
      await openMe(page, lang);
      await widen(page);
      await expect(page.getByTestId('restriction-banner')).toHaveCount(0);
      await expectBadgeWhole(page, T(lang, 'status.active'));
      await expect(page.getByTestId('vi2e-status')).toHaveClass(/\bok\b/);
      await expectNoOverflow(page);
    });

    test('the moderator header (long role lines) fits under wide metrics', async ({ page, baseURL }) => {
      await actAs(page, baseURL!, 'p-moderator');
      await openMe(page, lang);
      await widen(page);
      await expectBadgeWhole(page, T(lang, 'status.active'));
      await expectNoOverflow(page);
    });
  });
}
