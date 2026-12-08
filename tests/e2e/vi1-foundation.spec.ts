// VI-1: global visual foundation (AUTH-VI-1). Checks the rendered tokens, contrast pairs including
// interactive states, the keyboard focus ring, reduced motion, overflow and targets on the shell
// screens, the local icons and the title. Accepted tests are unchanged; this file is additive.
import type { Page } from '@playwright/test';
import { expect, LANGS, PASSCODE, T, test, url } from './fixtures.ts';

/** The supplied tokens (the owner's palette, unchanged). */
const TOKENS: Record<string, string> = {
  '--qzz-brand': '#2FA36B',
  '--qzz-action': '#1F7A4E',
  '--qzz-soft': '#DDF3E7',
  '--qzz-paper': '#FFFDFB',
  '--qzz-canvas': '#F8FAF8',
  '--qzz-ink': '#1F2A24',
  '--qzz-muted': '#6B746F',
  '--qzz-divider': '#E6ECE8',
  '--qzz-danger': '#9E302C',
  '--qzz-focus': '#1F7A4E',
};

async function asOperator(page: Page, baseURL: string, personaId?: string): Promise<void> {
  const headers = { origin: baseURL };
  expect((await page.request.post('/api/ops/login', { data: { passcode: PASSCODE }, headers })).status()).toBe(200);
  if (personaId) {
    expect((await page.request.post('/api/ops/switch', { data: { personaId }, headers })).status()).toBe(200);
  }
}

/**
 * Contrast of an element's text (or, with `prop`, another colour property) against its effective
 * background: the first opaque background among itself and its ancestors.
 */
async function contrast(page: Page, selector: string, prop: 'color' | 'border-top-color' | 'outline-color' = 'color') {
  return page.locator(selector).first().evaluate((el, p) => {
    const parse = (c: string) => {
      const m = c.match(/rgba?\(([^)]+)\)/);
      if (!m) throw new Error(`unparsed colour ${c}`);
      const [r = 0, g = 0, b = 0, a = 1] = m[1]!.split(/[ ,/]+/).filter(Boolean).map(Number);
      return { r, g, b, a };
    };
    const lum = ({ r, g, b }: { r: number; g: number; b: number }) => {
      const f = (v: number) => {
        const s = v / 255;
        return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
      };
      return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
    };
    let bgEl: Element | null = p === 'color' || p === 'border-top-color' ? el : el.parentElement;
    let bg = { r: 255, g: 255, b: 255, a: 1 };
    while (bgEl) {
      const c = parse(getComputedStyle(bgEl).backgroundColor);
      if (c.a === 1) {
        bg = c;
        break;
      }
      bgEl = bgEl.parentElement;
    }
    const fg = parse(getComputedStyle(el).getPropertyValue(p));
    const hi = Math.max(lum(fg), lum(bg));
    const lo = Math.min(lum(fg), lum(bg));
    return Math.round(((hi + 0.05) / (lo + 0.05)) * 100) / 100;
  }, prop);
}

for (const lang of LANGS) {
  test.describe(`VI-1 foundation [${lang}]`, () => {
    test('title, theme colour, tokens and local icons', async ({ page }) => {
      await page.goto(url(lang, 'me'));
      await expect(page).toHaveTitle(T(lang, 'app.title'));
      expect(await page.title()).toMatch(lang === 'en' ? /^\[Demo\] Qingzhuzhu/ : /^\[演示\] 青助助/);
      await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute('content', '#1F7A4E');

      const tokens = await page.evaluate((names) => {
        const s = getComputedStyle(document.documentElement);
        return Object.fromEntries(names.map((n) => [n, s.getPropertyValue(n).trim().toUpperCase()]));
      }, Object.keys(TOKENS));
      expect(tokens).toEqual(Object.fromEntries(Object.entries(TOKENS).map(([k, v]) => [k, v.toUpperCase()])));
      expect(await page.evaluate(() => getComputedStyle(document.body).fontSize)).toBe('18px');

      const icons = await page.locator('link[rel="icon"], link[rel="apple-touch-icon"]').evaluateAll((ls) =>
        ls.map((l) => (l as HTMLLinkElement).href),
      );
      expect(icons.length).toBe(5);
      const origin = new URL(page.url()).origin;
      for (const href of icons) {
        expect(new URL(href).origin, href).toBe(origin);
        const res = await page.request.get(href);
        expect(res.status(), href).toBe(200);
        expect(res.headers()['content-type'], href).toMatch(/^image\//);
      }
    });

    test('contrast of the shell pairs', async ({ page }) => {
      await page.goto(url(lang, 'me'));
      await expect(page.locator('.tab.active')).toBeVisible();
      expect(await contrast(page, 'body'), 'body text on canvas').toBeGreaterThanOrEqual(7);
      expect(await contrast(page, '.demo-banner'), 'banner').toBeGreaterThanOrEqual(4.5);
      expect(await contrast(page, '.nav-title'), 'nav title').toBeGreaterThanOrEqual(4.5);
      expect(await contrast(page, '.tab.active'), 'active tab').toBeGreaterThanOrEqual(4.5);
      expect(await contrast(page, '.tab:not(.active)'), 'inactive tab').toBeGreaterThanOrEqual(4.5);
      expect(await contrast(page, '.lang-switch'), 'language switch text').toBeGreaterThanOrEqual(4.5);
      expect(await contrast(page, '.lang-switch', 'border-top-color'), 'language switch boundary').toBeGreaterThanOrEqual(3);
      const muted = page.locator('.card .muted');
      if ((await muted.count()) > 0) {
        expect(await contrast(page, '.card .muted'), 'muted in a card').toBeGreaterThanOrEqual(4.5);
      }
    });

    test('contrast of buttons in their states', async ({ page, baseURL }) => {
      await asOperator(page, baseURL!);
      await page.goto(url(lang, 'ops'));
      const primary = '.btn:not(.secondary):not(.danger):not(:disabled)';
      const secondary = '.btn.secondary:not(:disabled)';
      const danger = '.btn.danger:not(:disabled)';
      await expect(page.locator(danger).first()).toBeVisible();
      for (const [name, sel] of [
        ['primary', primary],
        ['secondary', secondary],
        ['danger', danger],
      ] as const) {
        if ((await page.locator(sel).count()) === 0) continue;
        expect(await contrast(page, sel), `${name}`).toBeGreaterThanOrEqual(4.5);
        await page.locator(sel).first().hover();
        expect(await contrast(page, sel), `${name} hover`).toBeGreaterThanOrEqual(4.5);
        await page.locator(sel).first().focus();
        expect(await contrast(page, sel), `${name} focus`).toBeGreaterThanOrEqual(4.5);
        await page.mouse.move(0, 0);
      }
    });

    test('a visible focus ring on keyboard focus', async ({ page }) => {
      await page.goto(url(lang, 'me'));
      await expect(page.locator('.lang-switch')).toBeVisible();
      let found = false;
      for (let i = 0; i < 12 && !found; i++) {
        await page.keyboard.press('Tab');
        found = await page.evaluate(() => document.activeElement?.classList.contains('lang-switch') ?? false);
      }
      expect(found, 'the language switch is reachable by keyboard').toBe(true);
      const ring = await page.locator('.lang-switch').evaluate((el) => {
        const s = getComputedStyle(el);
        return { style: s.outlineStyle, width: parseFloat(s.outlineWidth), matches: el.matches(':focus-visible') };
      });
      expect(ring.matches).toBe(true);
      expect(ring.style).toBe('solid');
      expect(ring.width).toBeGreaterThanOrEqual(2);
      expect(await contrast(page, '.lang-switch', 'outline-color'), 'focus ring').toBeGreaterThanOrEqual(3);

      // The tab links get the ring too, drawn inside the bar.
      let onTab = false;
      for (let i = 0; i < 40 && !onTab; i++) {
        await page.keyboard.press('Tab');
        onTab = await page.evaluate(() => document.activeElement?.classList.contains('tab') ?? false);
      }
      expect(onTab, 'a tab is reachable by keyboard').toBe(true);
      const tabRing = await page.evaluate(() => {
        const s = getComputedStyle(document.activeElement as HTMLElement);
        return { style: s.outlineStyle, width: parseFloat(s.outlineWidth) };
      });
      expect(tabRing.style).toBe('solid');
      expect(tabRing.width).toBeGreaterThanOrEqual(2);
    });

    test('reduced motion removes transitions', async ({ page, baseURL }) => {
      await asOperator(page, baseURL!);
      await page.goto(url(lang, 'ops'));
      const btn = page.locator('.btn').first();
      await expect(btn).toBeVisible();
      const duration = () => btn.evaluate((el) => getComputedStyle(el).transitionDuration);
      expect(await duration()).not.toMatch(/^0s(, 0s)*$/);
      await page.emulateMedia({ reducedMotion: 'reduce' });
      expect(await duration()).toMatch(/^0s(, 0s)*$/);
    });

    test('shell screens: no horizontal overflow and 48 px targets', async ({ page, baseURL }) => {
      const noOverflow = async (where: string) => {
        const o = await page.evaluate(() => ({
          sw: document.documentElement.scrollWidth,
          cw: document.documentElement.clientWidth,
        }));
        expect(o.sw, `overflow on ${where}`).toBeLessThanOrEqual(o.cw);
      };
      const atLeast48 = async (selector: string) => {
        const boxes = await page.locator(selector).evaluateAll((els) =>
          els.map((e) => {
            const r = e.getBoundingClientRect();
            return { w: r.width, h: r.height };
          }),
        );
        expect(boxes.length, selector).toBeGreaterThan(0);
        for (const b of boxes) {
          expect(b.h, `${selector} height`).toBeGreaterThanOrEqual(48);
          expect(b.w, `${selector} width`).toBeGreaterThanOrEqual(48);
        }
      };

      await page.goto(url(lang, 'me'));
      await expect(page.locator('.tab-bar')).toBeVisible();
      await noOverflow('me (guest)');
      await atLeast48('.tab');
      await atLeast48('.lang-switch');

      await asOperator(page, baseURL!, 'p-wang');
      await page.goto(url(lang, 'orders/new'));
      await page.reload(); // a hash-only navigation keeps the guest session in the page
      await expect(page.locator('.nav-back')).toBeVisible();
      await expect(page.locator('.floating-ops')).toBeVisible();
      await noOverflow('order form');
      await atLeast48('.nav-back');
      await atLeast48('.floating-ops');

      for (const route of ['community', 'discover', 'messages', 'me']) {
        await page.goto(url(lang, route));
        await expect(page.locator('.tab.active')).toBeVisible();
        await noOverflow(route);
      }
    });
  });
}
