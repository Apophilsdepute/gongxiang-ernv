// T10: browser regression tests in both interface languages, at 375px and 1280px (projects).
// Each test starts from fixture v1 on a throwaway database (see fixtures.ts).
import { type ChildProcess, spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Page, TestInfo } from '@playwright/test';
import { PERSONAS } from '../../src/domain/personas.ts';
import { expect, LANGS, operatorApi, PASSCODE, T, test, url } from './fixtures.ts';

const WANG_BIO = PERSONAS.find((p) => p.id === 'p-wang')!.bio;
const shot = (page: Page, info: TestInfo, lang: string, name: string) =>
  page.screenshot({ path: `test-results/screens/${info.project.name}/${lang}-${name}.png`, fullPage: true });

async function login(page: Page, lang: (typeof LANGS)[number]) {
  await page.goto(url(lang, 'demo'));
  await page.getByLabel(T(lang, 'd00.login.passcode')).fill(PASSCODE);
  await page.getByRole('button', { name: T(lang, 'd00.login.submit') }).click();
  await expect(page.getByText(T(lang, 'd00.pick.title'))).toBeVisible();
}

async function actAsWang(page: Page, lang: (typeof LANGS)[number]) {
  await login(page, lang);
  await page.getByRole('button', { name: /王阿姨/ }).click();
  await page.getByRole('button', { name: T(lang, 'd00.pick.enter') }).click();
  await expect(page.getByRole('heading', { name: '王阿姨' })).toBeVisible();
}

for (const lang of LANGS) {
  test.describe(`[${lang}]`, () => {
    test(`@smoke banner, language and title on every screen`, async ({ page }, info) => {
      for (const route of ['community', 'discover', 'messages', 'me', 'demo', 'ops']) {
        await page.goto(url(lang, route));
        await expect(page.getByText(T(lang, 'banner.text'))).toBeVisible();
        await expect(page.locator('html')).toHaveAttribute('lang', lang);
        await expect(page).toHaveTitle(T(lang, 'app.title'));
        await expect(page.getByRole('button', { name: T(lang, 'lang.aria') })).toBeVisible();
      }
      await page.goto(url(lang, 'me'));
      await shot(page, info, lang, '01-guest-me');
    });

    test('guests cannot use operator controls (UI and API)', async ({ page }, info) => {
      await page.goto(url(lang, 'ops'));
      await expect(page.getByText(T(lang, 'ops.notOperator.title')).first()).toBeVisible();
      await expect(page.getByRole('button', { name: T(lang, 'ops.reset') })).toHaveCount(0);
      await shot(page, info, lang, '02-guest-ops-denied');
      // Direct API calls from the guest browser session are refused, even with forged claims.
      expect((await page.request.get('/api/ops/state')).status()).toBe(403);
      const forged = await page.request.post('/api/ops/switch', {
        data: { personaId: 'p-wang' },
        headers: { origin: new URL(page.url()).origin, 'x-role': 'operator', cookie: 'role=operator' },
      });
      expect(forged.status()).toBe(403);
    });

    test('@smoke login, persona switch, bio persistence and confirmed reset', async ({ page }, info) => {
      // wrong passcode → friendly error
      await page.goto(url(lang, 'demo'));
      await page.getByLabel(T(lang, 'd00.login.passcode')).fill('not-the-passcode');
      await page.getByRole('button', { name: T(lang, 'd00.login.submit') }).click();
      await expect(page.getByText(T(lang, 'error.login.wrong'))).toBeVisible();

      await login(page, lang);
      await expect(page.getByRole('button', { name: /李奶奶/ })).toBeDisabled();
      await page.getByRole('button', { name: /王阿姨/ }).click();
      await shot(page, info, lang, '03-d00-personas');
      await page.getByRole('button', { name: T(lang, 'd00.pick.enter') }).click();
      await expect(page.getByRole('heading', { name: '王阿姨' })).toBeVisible();

      const bio = `${lang} e2e 下午打麻将`;
      await page.getByRole('button', { name: T(lang, 'me.bio.edit') }).click();
      await page.getByLabel(T(lang, 'me.bio.title')).fill(bio);
      await page.getByRole('button', { name: T(lang, 'me.bio.save') }).click();
      await expect(page.getByText(T(lang, 'me.bio.saved'))).toBeVisible();
      await page.reload();
      await expect(page.getByText(bio)).toBeVisible();
      await expect(page.locator('html')).toHaveAttribute('lang', lang);
      await shot(page, info, lang, '04-me-profile');

      await page.getByRole('link', { name: T(lang, 'ops.floating') }).click();
      await expect(page.getByTestId('current-persona')).toContainText('王阿姨');
      await shot(page, info, lang, '05-ops');
      const epochBefore = (await (await page.request.get('/api/ops/state')).json()).resetEpoch;

      await page.getByRole('button', { name: T(lang, 'ops.reset') }).click();
      const confirm = page.getByRole('button', { name: T(lang, 'reset.confirm') });
      await expect(confirm).toBeDisabled();
      await page.getByRole('dialog').getByRole('textbox').fill(lang === 'en' ? 'RESET' : '重置');
      await expect(confirm).toBeEnabled();
      await shot(page, info, lang, '06-reset-dialog');
      await confirm.dblclick();
      await expect(page.getByText(T(lang, 'notice.reset'))).toBeVisible();
      await expect(page.getByTestId('current-persona')).toContainText(T(lang, 'ops.none'));
      await shot(page, info, lang, '07-ops-after-reset');

      // exactly one reset for the double-click, and the bio is back to fixture v1
      const state = await (await page.request.get('/api/ops/state')).json();
      expect(state.resetEpoch).toBe(epochBefore + 1);
      const origin = new URL(page.url()).origin;
      await page.request.post('/api/ops/switch', { data: { personaId: 'p-wang' }, headers: { origin } });
      expect((await (await page.request.get('/api/me')).json()).bio).toBe(WANG_BIO);

      // nothing kept in browser storage
      expect(await page.evaluate(() => localStorage.length + sessionStorage.length)).toBe(0);
    });

    test('switching language keeps session, persona and unsaved text; reload keeps language', async ({ page }) => {
      const other = lang === 'en' ? 'zh-CN' : 'en';
      await actAsWang(page, lang);
      await page.getByRole('button', { name: T(lang, 'me.bio.edit') }).click();
      await page.getByLabel(T(lang, 'me.bio.title')).fill('unsaved draft 未保存');

      await page.getByRole('button', { name: T(lang, 'lang.aria') }).click();
      await expect(page.locator('html')).toHaveAttribute('lang', other);
      await expect(page.getByText(T(other, 'banner.text'))).toBeVisible();
      await expect(page.getByLabel(T(other, 'me.bio.title'))).toHaveValue('unsaved draft 未保存');
      await expect(page.getByRole('heading', { name: '王阿姨' })).toBeVisible();
      await expect(page.getByRole('link', { name: T(other, 'ops.floating') })).toBeVisible();
      expect(page.url().includes('lang=en')).toBe(other === 'en');

      await page.reload();
      await expect(page.locator('html')).toHaveAttribute('lang', other);
      await expect(page.getByRole('heading', { name: '王阿姨' })).toBeVisible();
      // the draft was never saved
      expect((await (await page.request.get('/api/me')).json()).bio).toBe(WANG_BIO);
    });

    test('@smoke a reset in one tab clears stale state in another tab', async ({ context }) => {
      const a = await context.newPage();
      await actAsWang(a, lang);
      const b = await context.newPage();
      await b.goto(url(lang, 'me'));
      await expect(b.getByRole('heading', { name: '王阿姨' })).toBeVisible();

      await a.goto(url(lang, 'ops'));
      await a.getByRole('button', { name: T(lang, 'ops.reset') }).click();
      await a.getByRole('dialog').getByRole('textbox').fill(lang === 'en' ? 'RESET' : '重置');
      await a.getByRole('button', { name: T(lang, 'reset.confirm') }).click();
      await expect(a.getByText(T(lang, 'notice.reset'))).toBeVisible();

      // tab B's next action is refused by the server and the tab returns to the start state
      await b.bringToFront();
      await b.getByRole('button', { name: T(lang, 'me.bio.edit') }).click();
      await b.getByLabel(T(lang, 'me.bio.title')).fill('stale tab edit');
      await b.getByRole('button', { name: T(lang, 'me.bio.save') }).click();
      await expect(b.getByText(T(lang, 'notice.reset'))).toBeVisible();
      await expect(b.getByRole('heading', { name: '王阿姨' })).toHaveCount(0);
      // and the stale edit never reached the database
      const origin = new URL(b.url()).origin;
      await b.request.post('/api/ops/switch', { data: { personaId: 'p-wang' }, headers: { origin } });
      expect((await (await b.request.get('/api/me')).json()).bio).toBe(WANG_BIO);
    });
  });
}

test('bio survives a full server restart (AC1)', async ({ browser }) => {
  const port = 8790;
  const root = mkdtempSync(join(tmpdir(), 'gx-e2e-restart-'));
  const start = () =>
    new Promise<ChildProcess>((resolve, reject) => {
      const child = spawn(process.execPath, ['tests/e2e/server.ts', '--port', String(port), '--root', root]);
      child.stdout!.on('data', (d) => String(d).includes('e2e server on') && resolve(child));
      child.on('exit', (code) => reject(new Error(`server exited ${code}`)));
    });
  const stop = (child: ChildProcess) => new Promise((r) => (child.on('exit', r), child.kill('SIGTERM')));
  const base = `http://127.0.0.1:${port}`;

  let server = await start();
  try {
    const ctx = await browser.newContext({ baseURL: base });
    const page = await ctx.newPage();
    await actAsWang(page, 'zh-CN');
    await page.getByRole('button', { name: T('zh-CN', 'me.bio.edit') }).click();
    await page.getByLabel(T('zh-CN', 'me.bio.title')).fill('重启后仍在');
    await page.getByRole('button', { name: T('zh-CN', 'me.bio.save') }).click();
    await expect(page.getByText(T('zh-CN', 'me.bio.saved'))).toBeVisible();
    await ctx.close();
    await stop(server);

    server = await start();
    const api = await operatorApi(base);
    await api.post('/api/ops/switch', { data: { personaId: 'p-wang' } });
    expect((await (await api.get('/api/me')).json()).bio).toBe('重启后仍在');
    await api.dispose();
  } finally {
    await stop(server);
    rmSync(root, { recursive: true, force: true });
  }
});
