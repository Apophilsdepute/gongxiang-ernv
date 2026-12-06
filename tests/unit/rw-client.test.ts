// RW-B2 (AUTH-RW-B2; RW_B2_REPORT.md §0.3): the rewards client helpers. Level names are localized from the level
// number (D-RW-B1-2); progress uses the server's growth and next threshold; the coupon suggestion is deterministic,
// never picks an expired coupon and has no side effect; the opt-out is in memory, per identity, and never survives
// an identity change; error codes map to bilingual messages; the routes parse.
import { beforeEach, describe, expect, it } from 'vitest';
import { dictionaries, type MessageKey } from '../../src/client/i18n.ts';
import { __resetIdentityForTests, advance, applySync, beginSync, capture, checkResponse } from '../../src/client/identity.ts';
import {
  type Coupon,
  endShopAttempt,
  levelName,
  levelProgress,
  rwErrorKey,
  rwKey,
  setSuggestionsHidden,
  shopAttemptId,
  slotOfItem,
  suggestCoupon,
  suggestionsHidden,
  throughSeq,
  wearable,
  yuan,
} from '../../src/client/rewards.ts';
import { parseLocation } from '../../src/client/router.ts';
import { COSMETICS, COUPONS, LEVEL_EXCLUSIVES, LEVEL_NAMES, SLOTS } from '../../src/domain/rewards.ts';

beforeEach(() => __resetIdentityForTests());
const adopt = (viewer: string) => {
  applySync(beginSync(), `true|${viewer}`, '0123456789abcdef.4');
  expect(checkResponse(capture(), { viewer }, '0123456789abcdef.4')).toBe('ok');
};
const coupon = (id: string, face: number, expires: string, status: Coupon['status'] = 'available'): Coupon => ({
  id,
  face_fen: face,
  min_spend_fen: face,
  issued_at: '2026-12-01T00:00:00.000Z',
  expires_at: expires,
  status,
});

describe('levels (D-RW-B1-2)', () => {
  it('every level 1…7 has a localized name in both languages; anything else has none', () => {
    for (let n = 1; n <= 7; n++) {
      expect(levelName('zh-CN', n)).toBe(LEVEL_NAMES[n - 1]!.zh);
      expect(levelName('en', n)).toBe(LEVEL_NAMES[n - 1]!.en);
    }
    for (const bad of [0, 8, 1.5, null, undefined, '3', -1]) expect(levelName('zh-CN', bad)).toBeNull();
  });

  it('progress runs inside the current level; the top level has no next threshold', () => {
    expect(levelProgress(0, 500)).toEqual({ percent: 0, remaining: 500 });
    expect(levelProgress(290, 500)).toEqual({ percent: 58, remaining: 210 });
    expect(levelProgress(500, 1500)).toEqual({ percent: 0, remaining: 1000 });
    expect(levelProgress(1000, 1500)).toEqual({ percent: 50, remaining: 500 });
    expect(levelProgress(30000, null)).toEqual({ percent: 100, remaining: null });
    expect(levelProgress(99999, null)).toEqual({ percent: 100, remaining: null });
  });
});

describe('coupon suggestion (OD-R09; C3)', () => {
  it('suggests the available coupon expiring first, then the larger face, then the id', () => {
    const a = coupon('rc-b', 500, '2027-03-01T00:00:00.000Z');
    const b = coupon('rc-a', 1000, '2027-03-01T00:00:00.000Z');
    const c = coupon('rc-c', 5000, '2027-04-01T00:00:00.000Z');
    expect(suggestCoupon([c, a, b])!.id).toBe('rc-a');
    expect(suggestCoupon([c, a])!.id).toBe('rc-b');
    const tie = [coupon('rc-z', 500, '2027-03-01T00:00:00.000Z'), coupon('rc-y', 500, '2027-03-01T00:00:00.000Z')];
    expect(suggestCoupon(tie)!.id).toBe('rc-y');
  });

  it('never suggests an expired coupon, and does not change its input', () => {
    const list = [coupon('rc-1', 5000, '2026-12-01T00:00:00.000Z', 'expired'), coupon('rc-2', 500, '2027-06-01T00:00:00.000Z')];
    const copy = JSON.parse(JSON.stringify(list));
    expect(suggestCoupon(list)!.id).toBe('rc-2');
    expect(list).toEqual(copy);
    expect(suggestCoupon([list[0]!])).toBeNull();
    expect(suggestCoupon([])).toBeNull();
  });

  it('the opt-out is per identity, in memory, and cleared by any identity change', () => {
    expect(suggestionsHidden()).toBe(false);
    setSuggestionsHidden(true); // no identity yet: nothing is recorded
    expect(suggestionsHidden()).toBe(false);
    adopt('mb-0000000000000001');
    setSuggestionsHidden(true);
    expect(suggestionsHidden()).toBe(true);
    advance(); // persona switch, logout or reset
    expect(suggestionsHidden()).toBe(false);
    adopt('mb-0000000000000001');
    expect(suggestionsHidden()).toBe(false);
    setSuggestionsHidden(true);
    setSuggestionsHidden(false);
    expect(suggestionsHidden()).toBe(false);
  });
});

describe('purchase attempts (review F3)', () => {
  it('an unknown outcome keeps the same client_id across remounts; a definitive answer or an identity change ends it', () => {
    let n = 0;
    const fresh = () => `id-${++n}`;
    adopt('mb-0000000000000001');
    const a = shopAttemptId('coupon_500', fresh);
    expect(shopAttemptId('coupon_500', fresh)).toBe(a); // retry after an unknown outcome (offline or no answer)
    expect(shopAttemptId('flower', fresh)).not.toBe(a); // each item is its own attempt
    endShopAttempt('coupon_500');
    const b = shopAttemptId('coupon_500', fresh);
    expect(b).not.toBe(a); // the next purchase is a new attempt
    advance(); // persona switch, logout or reset
    adopt('mb-0000000000000001');
    expect(shopAttemptId('coupon_500', fresh)).not.toBe(b); // nothing carries over to the new identity generation
  });

  it('with no identity nothing is remembered', () => {
    let n = 0;
    const fresh = () => `id-${++n}`;
    expect(shopAttemptId('coupon_500', fresh)).not.toBe(shopAttemptId('coupon_500', fresh));
  });
});

describe('catalogue labels and wardrobe', () => {
  it('every item, slot and journal kind has a label in both languages; unknown codes fall back', () => {
    const items = [...COUPONS.map((c) => c.item), ...COSMETICS.map((c) => c.item), ...LEVEL_EXCLUSIVES.map((c) => c.item)];
    const kinds = ['first_post', 'post', 'comment', 'week', 'first_settled', 'settled', 'milestone', 'shop_coupon', 'shop_cosmetic'];
    for (const [group, codes] of [['item', items], ['slot', [...SLOTS]], ['kind', kinds]] as const) {
      for (const code of codes) {
        const k = rwKey(group, code);
        expect(k).toBe(`rw.${group}.${code}`);
        expect(dictionaries['zh-CN'][k].length).toBeGreaterThan(0);
        expect(dictionaries.en[k].length).toBeGreaterThan(0);
      }
      expect(rwKey(group, 'nope')).toBe(`rw.${group}.other`);
      expect(rwKey(group, null)).toBe(`rw.${group}.other`);
      expect(rwKey(group, '__proto__')).toBe(`rw.${group}.other`);
    }
  });

  it('wearable items are owned cosmetics plus unlocked exclusives, each with its slot', () => {
    expect(wearable({ owned: ['flower', 'coupon_500'], exclusives: ['lv5_medal'] })).toEqual(['flower', 'lv5_medal']);
    expect(slotOfItem('cap')).toBe('head');
    expect(slotOfItem('lv7_hat')).toBe('head');
    expect(slotOfItem('coupon_500')).toBeNull();
  });

  it('yuan formatting', () => {
    expect(yuan(500)).toBe('5');
    expect(yuan(1050)).toBe('10.5');
    expect(yuan(Number.NaN)).toBe('—');
  });
});

describe('notices and errors', () => {
  it('through_seq is the highest seq actually shown (C8)', () => {
    expect(throughSeq([{ seq: 4 }, { seq: 9 }, { seq: 7 }])).toBe(9);
    expect(throughSeq([])).toBeNull();
    expect(throughSeq([{ seq: -1 }, { seq: 1.5 }])).toBeNull();
  });

  it('refusals map to bilingual messages; offline and missing answers use the shared messages', () => {
    const cases: [string, MessageKey][] = [
      ['insufficient_points', 'rw.err.insufficient'],
      ['already_owned', 'rw.err.alreadyOwned'],
      ['not_owned', 'rw.err.notOwned'],
      ['stale_revision', 'rw.err.stale'],
      ['something_new', 'rw.err.generic'],
    ];
    for (const [code, key] of cases) expect(rwErrorKey(409, code)).toBe(key);
    expect(rwErrorKey(0, null)).toBe('error.offline');
    expect(rwErrorKey(-1, null)).toBe('error.msg.neutral');
  });

  it('the two rewards routes parse; nothing else changes', () => {
    expect(parseLocation('#/rewards')).toEqual({ route: 'rewards', param: '' });
    expect(parseLocation('#/rewards-notices')).toEqual({ route: 'rewards-notices', param: '' });
    expect(parseLocation('#/rewards/x')).toEqual({ route: 'community', param: '' });
  });
});
