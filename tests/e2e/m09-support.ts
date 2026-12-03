// M09 Batch 3: browser-test helpers. Preconditions use the accepted HTTP APIs (generation-bound, as the
// server requires); every behaviour under test is driven through the real UI. Throwaway e2e server only.
import type { Page } from '@playwright/test';
import type { Locale } from '../../src/client/i18n.ts';
import { V8_MEMBER_HANDLES, V9_SEED } from '../../src/domain/fixture.ts';
import { url } from './fixtures.ts';
import { m8Api } from './m08-support.ts';

export const P = V9_SEED.posts;
export const AU = V9_SEED.auths;
export const A = V9_SEED.assets;
export const H = V8_MEMBER_HANDLES;

/** A persona API whose writes carry the generation token and `expected_viewer` (M09 mutations). */
export const m9Api = m8Api;

export const openCommunity = (page: Page, lang: Locale, route = 'community') => page.goto(url(lang, route));
export const postCard = (page: Page, id: string) => page.locator(`[data-testid="post-card"][data-post="${id}"]`);

/** True once the image element finished loading real bytes (the media route answered 200). */
export const imageLoaded = (page: Page, selector: string) =>
  page.locator(selector).first().evaluate((img) => (img as HTMLImageElement).complete && (img as HTMLImageElement).naturalWidth > 0);
