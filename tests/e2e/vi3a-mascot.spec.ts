// VI-3A (AUTH-VI-3A): the mascot runtime, exercised in a private harness (tests/mascot-harness), never through an
// application route or a user-facing control. The harness is built with Vite's API into a temporary directory and
// served from a reserved host by request interception; every other request is refused and recorded.
// Frame activity is measured by counting CanvasRenderingContext2D.drawImage calls and requestAnimationFrame
// registrations (an init script), so lifecycle claims rest on what the page actually does.
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { extname, join } from 'node:path';
import preact from '@preact/preset-vite';
import { expect, test, type Page } from '@playwright/test';
import { build } from 'vite';

const HOST = 'http://mascot-harness.invalid';
const ANIMS = ['idle', 'blink', 'greeting', 'celebrate', 'speaking', 'laugh', 'walk', 'think'] as const;
const TYPES: Record<string, string> = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp' };
let out = '';

test.beforeAll(async () => {
  out = mkdtempSync(join(tmpdir(), 'vi3a-harness-'));
  await build({
    configFile: false,
    logLevel: 'silent',
    root: join(import.meta.dirname, '..', 'mascot-harness'),
    plugins: [preact()],
    build: { outDir: out, emptyOutDir: true },
  });
});
test.afterAll(() => {
  if (out) rmSync(out, { recursive: true, force: true });
});

type Counters = { draws: number; rafs: number };
async function open(page: Page, opts: { failAsset?: string } = {}) {
  const foreign: string[] = [];
  await page.addInitScript(() => {
    const w = window as unknown as { __c: Counters };
    w.__c = { draws: 0, rafs: 0 };
    const di = CanvasRenderingContext2D.prototype.drawImage;
    CanvasRenderingContext2D.prototype.drawImage = function (this: CanvasRenderingContext2D, ...args: unknown[]) {
      w.__c.draws++;
      return (di as (...a: unknown[]) => void).apply(this, args);
    } as typeof di;
    const raf = window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame = (cb) => {
      w.__c.rafs++;
      return raf(cb);
    };
  });
  await page.route('**/*', async (route) => {
    const url = route.request().url();
    if (!url.startsWith(HOST)) {
      foreign.push(url);
      return route.abort();
    }
    const path = new URL(url).pathname;
    if (opts.failAsset && path.includes(opts.failAsset)) return route.fulfill({ status: 404, body: '' });
    const file = join(out, path === '/' ? 'index.html' : path);
    try {
      return route.fulfill({ status: 200, contentType: TYPES[extname(file)] ?? 'application/octet-stream', body: readFileSync(file) });
    } catch {
      return route.fulfill({ status: 404, body: '' });
    }
  });
  await page.goto(`${HOST}/`);
  await page.waitForFunction(() => typeof (window as unknown as { harness?: unknown }).harness === 'object');
  return foreign;
}
const show = (page: Page, items: object[]) => page.evaluate((i) => (window as unknown as { harness: { show(x: object[]): void } }).harness.show(i), items);
const counters = (page: Page) => page.evaluate(() => ({ ...(window as unknown as { __c: Counters }).__c }));
async function rate(page: Page, ms = 600) {
  const a = await counters(page);
  await page.waitForTimeout(ms);
  const b = await counters(page);
  return { draws: b.draws - a.draws, rafs: b.rafs - a.rafs };
}
const mascots = (page: Page) => page.getByTestId('mascot');

test.describe('VI-3A mascot runtime (private harness)', () => {
  test('all eight animations play from the 18 bundled originals, with no external request', async ({ page }) => {
    const foreign = await open(page);
    const assets: string[] = [];
    page.on('request', (r) => r.url().endsWith('.webp') && assets.push(new URL(r.url()).pathname));
    await show(page, ANIMS.map((a) => ({ animation: a, size: 150, exclusive: false })));
    for (const [i, a] of ANIMS.entries()) {
      await expect(mascots(page).nth(i)).toHaveAttribute('data-state', 'playing');
      await expect(mascots(page).nth(i)).toHaveAttribute('data-animation', a);
      await expect(mascots(page).nth(i).locator('canvas')).toBeVisible();
    }
    expect(new Set(assets.map((p) => p.replace(/-[\w-]{8}\.webp$/, '').replace(/^.*\//, ''))).size).toBe(18);
    const sizes = await page.evaluate(() =>
      [...document.querySelectorAll('canvas')].map((c) => {
        const d = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data;
        let ink = 0;
        for (let k = 3; k < d.length; k += 4) if (d[k]! > 8) ink++;
        return ink;
      }),
    );
    for (const ink of sizes) expect(ink).toBeGreaterThan(1000);
    expect(foreign).toEqual([]);
  });

  test('decorative and inert: aria-hidden, not focusable, no pointer interception, fixed 600:617 box', async ({ page }) => {
    await open(page);
    await show(page, [{ animation: 'idle', size: 200 }]);
    const m = mascots(page).first();
    await expect(m).toHaveAttribute('aria-hidden', 'true');
    await expect(m).toHaveAttribute('data-state', 'playing');
    const info = await m.evaluate((el) => {
      const r = el.getBoundingClientRect();
      const c = el.querySelector('canvas')!.getBoundingClientRect();
      return {
        pe: getComputedStyle(el).pointerEvents,
        focusables: el.querySelectorAll('a,button,input,[tabindex]').length,
        w: r.width,
        h: r.height,
        cw: c.width,
        cl: c.left - r.left,
      };
    });
    expect(info.pe).toBe('none');
    expect(info.focusables).toBe(0);
    expect(info.w).toBeCloseTo(200, 0);
    expect(info.h).toBeCloseTo((200 * 617) / 600, 0);
    // The drawing surface overhangs each side by 12/600 of the box (Greeting's wave), unclipped.
    expect(info.cw).toBeCloseTo((200 * 624) / 600, 0);
    expect(info.cl).toBeCloseTo((-200 * 12) / 600, 0);
  });

  test('responsive: never wider than its container; the backing store follows the device pixel ratio (cap 2)', async ({ page }) => {
    await open(page);
    await page.evaluate(() => (document.getElementById('root')!.style.width = '160px'));
    await show(page, [{ animation: 'think', size: 400, exclusive: false }, { animation: 'blink', size: 90, exclusive: false }]);
    await expect(mascots(page).nth(0)).toHaveAttribute('data-state', 'playing');
    await expect(mascots(page).nth(1)).toHaveAttribute('data-state', 'playing');
    const dims = await page.evaluate(() =>
      [...document.querySelectorAll('[data-testid=mascot]')].map((el) => {
        const c = el.querySelector('canvas')!;
        return { w: el.getBoundingClientRect().width, h: el.getBoundingClientRect().height, bw: c.width, bh: c.height, css: c.clientWidth, dpr: devicePixelRatio };
      }),
    );
    expect(dims[0]!.w).toBeLessThanOrEqual(160);
    expect(dims[1]!.w).toBeCloseTo(90, 0);
    for (const d of dims) {
      expect(d.h / d.w).toBeCloseTo(617 / 600, 2);
      expect(d.bw).toBe(Math.round(d.css * Math.min(2, d.dpr)));
      expect(d.bh).toBe(Math.round((d.bw * 617) / 624));
    }
  });

  test('high-DPI: the backing store doubles at device pixel ratio 2 and stays capped at 2 above it', async ({ browser }) => {
    for (const scale of [2, 3]) {
      const ctx = await browser.newContext({ deviceScaleFactor: scale, viewport: { width: 375, height: 812 } });
      const page = await ctx.newPage();
      await open(page);
      await show(page, [{ animation: 'idle', size: 200 }]);
      await expect(mascots(page).first()).toHaveAttribute('data-state', 'playing');
      const bw = await page.evaluate(() => document.querySelector('canvas')!.width);
      expect(bw).toBe(Math.round(((200 * 624) / 600) * 2));
      await ctx.close();
    }
  });

  test('one loop per instance; unmount cancels it; 20 remounts do not accumulate loops', async ({ page }) => {
    await open(page);
    await show(page, [{ animation: 'idle', size: 150 }]);
    await expect(mascots(page).first()).toHaveAttribute('data-state', 'playing');
    const single = await rate(page);
    expect(single.draws).toBeGreaterThan(0);
    for (let i = 0; i < 20; i++) {
      await show(page, []);
      await show(page, [{ animation: i % 2 ? 'idle' : 'walk', size: 150 }]);
    }
    await show(page, [{ animation: 'idle', size: 150, mode: 'loop' }]);
    await expect(mascots(page).first()).toHaveAttribute('data-state', 'playing');
    const after = await rate(page);
    // Same work per second as a single instance (generous bounds for timer jitter), never 20×.
    expect(after.rafs).toBeLessThan(single.rafs * 2 + 5);
    expect(after.draws).toBeLessThan(single.draws * 2 + 30);
    await show(page, []);
    await page.waitForTimeout(100);
    const gone = await rate(page, 400);
    expect(gone).toEqual({ draws: 0, rafs: 0 });
  });

  test('pauses offscreen and resumes when scrolled into view', async ({ page }) => {
    await open(page);
    await show(page, [{ animation: 'walk', size: 120, spacer: 3000 }]);
    const m = mascots(page).first();
    await expect(m).toHaveAttribute('data-state', 'paused');
    expect(await rate(page, 400)).toEqual({ draws: 0, rafs: 0 });
    await m.scrollIntoViewIfNeeded();
    await expect(m).toHaveAttribute('data-state', 'playing');
    expect((await rate(page, 400)).draws).toBeGreaterThan(0);
    await page.evaluate(() => window.scrollTo(0, 0));
    await expect(m).toHaveAttribute('data-state', 'paused');
    expect(await rate(page, 400)).toEqual({ draws: 0, rafs: 0 });
  });

  test('pauses while the document is hidden', async ({ page }) => {
    await open(page);
    await show(page, [{ animation: 'speaking', size: 120 }]);
    const m = mascots(page).first();
    await expect(m).toHaveAttribute('data-state', 'playing');
    await page.evaluate(() => {
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await expect(m).toHaveAttribute('data-state', 'paused');
    expect(await rate(page, 400)).toEqual({ draws: 0, rafs: 0 });
    await page.evaluate(() => {
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => false });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await expect(m).toHaveAttribute('data-state', 'playing');
  });

  test('reduced motion: the unchanged static original, no canvas loop and no accents', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await open(page);
    await show(page, ANIMS.map((a) => ({ animation: a, size: 120, exclusive: false })));
    for (const [i, a] of ANIMS.entries()) {
      const m = mascots(page).nth(i);
      await expect(m).toHaveAttribute('data-state', 'reduced');
      await expect(m.locator('canvas')).toBeHidden();
      const src = await m.locator('img').getAttribute('src');
      expect(src).toContain(a === 'greeting' || a === 'celebrate' ? 'tortue_full_body' : 'tortue_fullbod2');
    }
    expect(await rate(page, 500)).toEqual({ draws: 0, rafs: 0 });
    // Switching reduced motion off at runtime starts the animation; on again stops it.
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await expect(mascots(page).first()).toHaveAttribute('data-state', 'playing');
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await expect(mascots(page).first()).toHaveAttribute('data-state', 'reduced');
    await page.waitForTimeout(100);
    expect(await rate(page, 400)).toEqual({ draws: 0, rafs: 0 });
  });

  test('an asset failure falls back to the static original without an error or a loop', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    await open(page, { failAsset: 'tortue_v3' });
    await show(page, [{ animation: 'laugh', size: 140 }]);
    const m = mascots(page).first();
    await expect(m).toHaveAttribute('data-state', 'fallback');
    await expect(m.locator('img')).toBeVisible();
    expect(await m.locator('img').getAttribute('src')).toContain('tortue_fullbod2');
    expect(await rate(page, 400)).toEqual({ draws: 0, rafs: 0 });
    expect(errors).toEqual([]);
  });

  test('static: the artist original only (relaxed by default, raised on request)', async ({ page }) => {
    await open(page);
    await show(page, [{ animation: 'static', size: 120 }, { animation: 'static', pose: 'raised', size: 120 }]);
    await expect(mascots(page).nth(0)).toHaveAttribute('data-state', 'static');
    await expect(mascots(page).locator('canvas')).toHaveCount(0);
    expect(await mascots(page).nth(0).locator('img').getAttribute('src')).toContain('tortue_fullbod2');
    expect(await mascots(page).nth(1).locator('img').getAttribute('src')).toContain('tortue_full_body');
    expect(await rate(page, 300)).toEqual({ draws: 0, rafs: 0 });
  });

  test('once: one Greeting cycle (2.8 s), then rest on the static relaxed original with the loop stopped', async ({ page }) => {
    await open(page);
    await show(page, [{ animation: 'greeting', mode: 'once', size: 140 }]);
    const m = mascots(page).first();
    await expect(m).toHaveAttribute('data-state', 'playing');
    const t0 = Date.now();
    await expect(m).toHaveAttribute('data-state', 'done', { timeout: 8000 });
    expect(Date.now() - t0).toBeGreaterThan(2000);
    expect(await m.locator('img').getAttribute('src')).toContain('tortue_fullbod2');
    expect(await rate(page, 400)).toEqual({ draws: 0, rafs: 0 });
  });

  test('one animated mascot per screen: a later instance renders static; the slot frees on unmount', async ({ page }) => {
    await open(page);
    await show(page, [{ animation: 'idle', size: 120 }, { animation: 'think', size: 120 }]);
    await expect(mascots(page).nth(0)).toHaveAttribute('data-state', 'playing');
    await expect(mascots(page).nth(1)).toHaveAttribute('data-state', 'static');
    expect(await mascots(page).nth(1).locator('img').getAttribute('src')).toContain('tortue_fullbod2');
    await show(page, []);
    await show(page, [{ animation: 'think', size: 120 }]);
    await expect(mascots(page).first()).toHaveAttribute('data-state', 'playing');
  });
});
