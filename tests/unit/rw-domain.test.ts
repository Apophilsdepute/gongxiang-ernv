// RW-B1 (AUTH-RW-B1; RW_B1_T0.md §4–§6): the pure rewards domain. It covers:
//   - the approved values (REWARD-002/-004/-010: 50 points = ¥1 coupon face value; the seven levels);
//   - the Beijing day and week windows;
//   - opaque code generation by rejection sampling;
//   - the exact-key request parsers;
//   - F1: no rw_/rwg_ object name in the V1–V10 schemas (trigger-name collision).
import { describe, expect, it } from 'vitest';
import {
  CODE_ALPHABET,
  CODE_LENGTH,
  COSMETICS,
  COUPONS,
  DAILY_CAP,
  EARN,
  EQUIPPABLE,
  LEVEL_THRESHOLDS,
  MILESTONES,
  beijingDay,
  beijingMonday,
  codeFromBytes,
  levelOf,
  nextThreshold,
  nonWhitespaceLength,
  parseEquip,
  parseReadCursor,
  parseSettings,
  parseShop,
  parseSync,
  priceOf,
  slotOf,
} from '../../src/domain/rewards.ts';
import { BASE_SCHEMA, V2_SCHEMA, V3_SCHEMA, V4_SCHEMA, V5_SCHEMA, V6_SCHEMA, V7_SCHEMA, V8_SCHEMA, V9_SCHEMA, V10_SCHEMA, V11_OBJECTS, V11_SCHEMA } from '../../src/store/schema.ts';

const V = 'p-zhou';
const UUID = '0f8fad5b-d9cb-469f-a165-70867728950e';

describe('approved values', () => {
  it('the seven levels and thresholds (REWARD-004)', () => {
    expect(LEVEL_THRESHOLDS).toEqual([0, 500, 1500, 3500, 7500, 15000, 30000]);
    expect([0, 499, 500, 1499, 1500, 3499, 3500, 7499, 7500, 14999, 15000, 29999, 30000, 10 ** 9].map(levelOf)).toEqual([1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7]);
    expect([0, 500, 29999, 30000].map(nextThreshold)).toEqual([500, 1500, 30000, null]);
  });
  it('the earning schedule, caps and milestones (REWARD-010, C2)', () => {
    expect(EARN).toEqual({ first_post: 30, post: 10, comment: 3, week: 20, first_settled: 50, settled: 20 });
    expect(DAILY_CAP).toEqual({ post: 2, comment: 5 });
    expect(MILESTONES.map((m) => [m.n, m.points])).toEqual([[5, 50], [10, 100], [25, 250], [50, 500]]);
  });
  it('coupons are 50 points per ¥1 of face value, never cash (REWARD-002)', () => {
    for (const c of COUPONS) expect(c.points * 2).toBe(c.face_fen);
    expect(COUPONS.map((c) => priceOf(c.item))).toEqual([250, 500, 1000, 2500]);
  });
  it('cosmetic and level-exclusive slots', () => {
    expect(COSMETICS.map((c) => [c.item, slotOf(c.item)])).toEqual([['flower', 'hand'], ['scarf', 'neck'], ['cap', 'head'], ['shell', 'shell']]);
    expect([slotOf('lv5_medal'), slotOf('lv7_hat'), slotOf('coupon_500'), slotOf('nope')]).toEqual(['neck', 'head', undefined, undefined]);
    expect(EQUIPPABLE).not.toContain('coupon_500');
  });
  it('the minimum length counts non-whitespace code points', () => {
    expect(nonWhitespaceLength(' 你 好\n世界 ')).toBe(4);
    expect(nonWhitespaceLength('😀😀')).toBe(2);
  });
});

describe('Beijing windows', () => {
  it('the day boundary is 16:00 UTC', () => {
    expect(beijingDay('2026-12-01T15:59:59.999Z')).toBe('2026-12-01');
    expect(beijingDay('2026-12-01T16:00:00.000Z')).toBe('2026-12-02');
  });
  it('the week starts on Monday in Beijing time', () => {
    // 2026-12-07 is a Monday.
    expect(beijingMonday('2026-12-06T15:59:59.999Z')).toBe('2026-11-30'); // Sunday 23:59 Beijing
    expect(beijingMonday('2026-12-06T16:00:00.000Z')).toBe('2026-12-07'); // Monday 00:00 Beijing
    expect(beijingMonday('2026-12-13T15:59:59.999Z')).toBe('2026-12-07');
  });
});

describe('opaque codes', () => {
  it('rejection sampling: bytes at or above the limit are skipped; the alphabet has no ambiguous characters', () => {
    expect(CODE_ALPHABET).not.toMatch(/[01ILO]/);
    const limit = 256 - (256 % CODE_ALPHABET.length);
    const bytes = new Uint8Array([255, limit, ...Array.from({ length: CODE_LENGTH }, (_, i) => i)]);
    const code = codeFromBytes(bytes)!;
    expect(code).toBe(CODE_ALPHABET.slice(0, CODE_LENGTH));
    expect(codeFromBytes(new Uint8Array([1, 2, 3]))).toBeNull();
    expect(codeFromBytes(new Uint8Array(40).fill(255))).toBeNull();
  });
  it('random codes match the pattern', () => {
    for (let i = 0; i < 50; i++) {
      const c = codeFromBytes(crypto.getRandomValues(new Uint8Array(32)));
      if (c !== null) expect(c).toMatch(new RegExp(`^[${CODE_ALPHABET}]{${CODE_LENGTH}}$`));
    }
  });
});

describe('request parsers (exact keys; expected_viewer required)', () => {
  it('sync', () => {
    expect(parseSync({ expected_viewer: V })).toEqual({ ok: true });
    for (const b of [{}, { expected_viewer: V, extra: 1 }, null, [], 'x']) expect(parseSync(b)).toMatchObject({ ok: false, error: 'invalid_body' });
  });
  it('shop', () => {
    expect(parseShop({ expected_viewer: V, client_id: UUID, item: 'scarf' })).toEqual({ ok: true, clientId: UUID, item: 'scarf' });
    expect(parseShop({ expected_viewer: V, client_id: 'x', item: 'scarf' })).toMatchObject({ field: 'client_id' });
    expect(parseShop({ expected_viewer: V, client_id: UUID, item: 'lv7_hat' })).toMatchObject({ field: 'item' }); // never purchasable
    expect(parseShop({ expected_viewer: V, client_id: UUID, item: 'scarf', points: 0 })).toMatchObject({ field: 'body' });
    expect(parseShop({ client_id: UUID, item: 'scarf' })).toMatchObject({ field: 'body' });
  });
  it('equip', () => {
    expect(parseEquip({ expected_viewer: V, slot: 'neck', item: 'scarf' })).toEqual({ ok: true, slot: 'neck', item: 'scarf' });
    expect(parseEquip({ expected_viewer: V, slot: 'neck', item: null })).toEqual({ ok: true, slot: 'neck', item: null });
    expect(parseEquip({ expected_viewer: V, slot: 'head', item: 'scarf' })).toMatchObject({ field: 'item' });
    expect(parseEquip({ expected_viewer: V, slot: 'tail', item: null })).toMatchObject({ field: 'slot' });
    expect(parseEquip({ expected_viewer: V, slot: 'neck', item: 'coupon_500' })).toMatchObject({ field: 'item' });
  });
  it('settings', () => {
    expect(parseSettings({ expected_viewer: V, expected_revision: 0, badge_visible: false })).toEqual({ ok: true, expectedRevision: 0, badgeVisible: false });
    expect(parseSettings({ expected_viewer: V, expected_revision: 2, goal_item: null })).toEqual({ ok: true, expectedRevision: 2, goalItem: null });
    expect(parseSettings({ expected_viewer: V, expected_revision: 0 })).toMatchObject({ field: 'body' });
    expect(parseSettings({ expected_viewer: V, expected_revision: -1, badge_visible: true })).toMatchObject({ field: 'expected_revision' });
    expect(parseSettings({ expected_viewer: V, expected_revision: 0, badge_visible: 'no' })).toMatchObject({ field: 'badge_visible' });
    expect(parseSettings({ expected_viewer: V, expected_revision: 0, goal_item: 'lv5_medal' })).toMatchObject({ field: 'goal_item' });
  });
  it('read cursor', () => {
    expect(parseReadCursor({ expected_viewer: V, through_seq: 7 })).toEqual({ ok: true, throughSeq: 7 });
    for (const s of [-1, 1.5, '7', Number.MAX_SAFE_INTEGER + 1]) expect(parseReadCursor({ expected_viewer: V, through_seq: s })).toMatchObject({ field: 'through_seq' });
  });
});

describe('F1: object names', () => {
  it('no rw_/rwg_ object exists in the V1–V10 schemas, and every V11 object carries one of those prefixes', () => {
    const earlier = [BASE_SCHEMA, V2_SCHEMA, V3_SCHEMA, V4_SCHEMA, V5_SCHEMA, V6_SCHEMA, V7_SCHEMA, V8_SCHEMA, V9_SCHEMA, V10_SCHEMA].join('\n');
    const names = [...earlier.matchAll(/CREATE (?:TABLE|UNIQUE INDEX|INDEX|TRIGGER|VIEW)(?: IF NOT EXISTS)? (\w+)/g)].map((m) => m[1]!);
    expect(names.length).toBeGreaterThan(100);
    expect(names.filter((n) => /^rwg?_/i.test(n))).toEqual([]);
    expect(V11_OBJECTS.length).toBeGreaterThan(0);
    for (const n of V11_OBJECTS) expect(n).toMatch(/^rwg?_/);
    for (const n of V11_OBJECTS) expect(names).not.toContain(n);
    expect(V11_SCHEMA).toMatch(/CREATE TABLE IF NOT EXISTS rw_journal/);
  });
});
