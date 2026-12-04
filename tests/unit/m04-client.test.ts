// M04 T5: client routing and query helpers for discovery and companion profiles.
// The client only displays server data; these helpers make sure only catalog values and
// well-formed ids ever reach the API or a link (the server re-checks everything anyway).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  cardsOfBucket,
  companionQuery,
  type DiscoveryResult,
  EMPTY_COMPANION_FILTER,
  EMPTY_ORDER_FILTER,
  orderQuery,
  rangeInverted,
} from '../../src/client/discover.ts';
import { dictionaries } from '../../src/client/i18n.ts';
import { hrefFor, parseLocation } from '../../src/client/router.ts';

describe('M04 routes', () => {
  it('parses C03, C05 and the own-profile route; malformed ids keep the route but are dropped', () => {
    expect(parseLocation('#/discover')).toEqual({ route: 'discover', param: '' });
    expect(parseLocation('#/listing/l-3c9e1a7b5d20f846')).toEqual({ route: 'listing', param: 'l-3c9e1a7b5d20f846' });
    expect(parseLocation('#/companion/cp-7e2b9c4f1a08d653')).toEqual({ route: 'companion', param: 'cp-7e2b9c4f1a08d653' });
    expect(parseLocation('#/companion-profile')).toEqual({ route: 'companion-profile', param: '' });
    for (const h of ['#/listing/..', '#/listing/<script>', '#/listing/a b', '#/companion/' + 'x'.repeat(65)]) {
      expect(parseLocation(h).param, h).toBe('');
    }
    expect(parseLocation('#/listing/l-1/extra').route).toBe('community');
    expect(parseLocation('#/companion-profile/cp-7e2b9c4f1a08d653').route).toBe('community');
  });
  it('builds links only from simple ids', () => {
    expect(hrefFor('listing', 'l-3c9e1a7b5d20f846')).toBe('#/listing/l-3c9e1a7b5d20f846');
    expect(hrefFor('companion', 'cp-7e2b9c4f1a08d653')).toBe('#/companion/cp-7e2b9c4f1a08d653');
    expect(hrefFor('listing', '../api')).toBe('#/me');
  });
});

describe('filter queries contain only catalog values and valid ranges', () => {
  it('orders: approved keys in a fixed order; unknown values dropped; inverted ranges never sent', () => {
    expect(orderQuery(EMPTY_ORDER_FILTER)).toBe('');
    expect(orderQuery({ category: 'mahjong', area: 'bj-haidian', place: 'public', from: '2026-12-19', to: '2026-12-22' })).toBe(
      '?category=mahjong&area=bj-haidian&place=public&from=2026-12-19&to=2026-12-22',
    );
    expect(orderQuery({ category: 'medical_care', area: 'x&role=companion', place: 'street', from: '12/19', to: '' })).toBe('');
    const inverted = { ...EMPTY_ORDER_FILTER, from: '2026-12-22', to: '2026-12-19' };
    expect(rangeInverted(inverted)).toBe(true);
    expect(orderQuery(inverted)).toBe('');
  });
  it('companions: activity (pass categories only) and area', () => {
    expect(companionQuery(EMPTY_COMPANION_FILTER)).toBe('');
    expect(companionQuery({ activity: 'chat', area: 'bj-xicheng' })).toBe('?activity=chat&area=bj-xicheng');
    expect(companionQuery({ activity: 'errand', area: 'nowhere' })).toBe('');
  });
});

describe('map selection uses the same response as the list', () => {
  it('cards of a bucket are exactly the items whose refs the bucket lists', () => {
    const item = (ref: string, area: string) =>
      ({ ref, area_code: area, category: 'chat', duration_min: 60, price_fen: 5000, price_kind: 'requester_proposed', schedule_kind: 'fixed', fixed_start: '2026-12-19T10:00', window_from: null, window_to: null, window_band: null, place_type: 'public', city_code: 'beijing' }) as const;
    const r: DiscoveryResult = {
      items: [item('l-1', 'bj-haidian'), item('l-2', 'bj-xicheng'), item('l-3', 'bj-haidian')],
      areas: [{ area_code: 'bj-haidian', count: 2, refs: ['l-1', 'l-3'] }, { area_code: 'bj-xicheng', count: 1, refs: ['l-2'] }],
      total: 3,
    };
    expect(cardsOfBucket(r, 'bj-haidian').map((c) => c.ref)).toEqual(['l-1', 'l-3']);
    expect(cardsOfBucket(r, 'bj-fengtai')).toEqual([]);
  });
});

describe('privacy of the discovery views (source checks)', () => {
  const dir = join(import.meta.dirname, '../../src/client/screens');
  const files = ['Discover.tsx', 'Listing.tsx', 'Companion.tsx', 'discoverViews.tsx'].map((f) => readFileSync(join(dir, f), 'utf8'));
  it('never reference a description, recipient, requester, persona or address field', () => {
    for (const src of files) expect(src).not.toMatch(/\.(description|recipient|requester|persona_id|address|display_name_private)\b/);
  });
  it('M05 actions are rendered disabled with no handler or link', () => {
    const views = files[3]!;
    expect(views).toMatch(/<button type="button" class="btn" disabled aria-disabled="true"/);
    expect(views.slice(views.indexOf('function DisabledFutureAction'), views.indexOf('export function EligibilityBadge'))).not.toMatch(/onClick|href=/);
  });
  it('the reset notice names the current fixture version', () => {
    // M06 baseline (B1-L1 fix, Batch 3; deviation D-M6B3-1): reset restores fixture-v6.
    expect(dictionaries['zh-CN']['notice.reset']).toContain('fixture-v10'); // M07 baseline (DV-5, B1-D1)
    expect(dictionaries.en['notice.reset']).toContain('fixture-v10'); // M07 baseline (DV-5, B1-D1)
  });
});
