// M03 T1: order catalog, field validation, Asia/Shanghai schedule rules and the contact/privacy
// guard (M03_PLAN.md §4, §7.1, §7.3, §8, §8.1). Pure functions; the clock is injected.
import { describe, expect, it } from 'vitest';
import {
  AREA_CODES,
  BOOKING_HORIZON_DAYS,
  containsContactInfo,
  DURATIONS,
  emptyOrderFields,
  MAX_DESCRIPTION_CHARS,
  ORDER_CATEGORIES,
  type OrderFields,
  parseOrderPatch,
  shanghaiDate,
  validateFields,
  validateForSubmit,
} from '../../src/domain/orders.ts';

/** 2026-12-01 10:00 Beijing time = 02:00Z (the fixed API/e2e test clock, plan §8.1). */
const NOW = new Date('2026-12-01T02:00:00Z');

const fixed = (over: Partial<OrderFields> = {}): OrderFields => ({
  ...emptyOrderFields('mahjong'),
  description: '一起打麻将',
  duration_min: 120,
  price_fen: 8000,
  schedule_kind: 'fixed',
  fixed_start: '2026-12-19T10:00',
  place_type: 'public',
  area_code: 'bj-haidian',
  ...over,
});
const flexible = (over: Partial<OrderFields> = {}): OrderFields => ({
  ...emptyOrderFields('chat'),
  duration_min: 90,
  price_fen: 6000,
  schedule_kind: 'flexible',
  window_from: '2026-12-20',
  window_to: '2026-12-22',
  window_band: 'afternoon',
  place_type: 'home',
  area_code: 'bj-xicheng',
  ...over,
});

describe('catalog (OD-1, OD-6, OD-7)', () => {
  it('has the six approved categories and nothing prohibited', () => {
    expect([...ORDER_CATEGORIES]).toEqual(['chat', 'mahjong', 'park_walk', 'smartphone', 'reading', 'errand']);
  });
  it('has the approved durations, horizon, description limit and Beijing district areas', () => {
    expect([...DURATIONS]).toEqual([60, 90, 120, 180]);
    expect(BOOKING_HORIZON_DAYS).toBe(60);
    expect(MAX_DESCRIPTION_CHARS).toBe(120);
    expect([...AREA_CODES]).toEqual(['bj-haidian', 'bj-chaoyang', 'bj-xicheng', 'bj-dongcheng', 'bj-fengtai']);
  });
});

describe('shanghaiDate (UTC+8, no DST)', () => {
  it('rolls over at 16:00Z', () => {
    expect(shanghaiDate(new Date('2026-12-16T15:59:59Z'))).toBe('2026-12-16');
    expect(shanghaiDate(new Date('2026-12-16T16:00:00Z'))).toBe('2026-12-17');
  });
});

describe('parseOrderPatch: untrusted input → typed patch; unknown or forged keys are ignored (O5)', () => {
  it('accepts known fields and price in fen', () => {
    const r = parseOrderPatch({ category: 'chat', description: 'x', duration_min: 60, price_fen: 5000, area_code: 'bj-fengtai' });
    expect(r).toEqual({
      ok: true,
      patch: { category: 'chat', description: 'x', duration_min: 60, price_fen: 5000, area_code: 'bj-fengtai' },
    });
  });
  it('ignores status, requesterId, role, revision, outcome, severity and other unknown keys', () => {
    const r = parseOrderPatch({
      category: 'chat',
      status: 'published',
      requester_account_id: 'p-chen',
      requesterId: 'p-chen',
      role: 'moderator',
      revision: 99,
      outcome: 'pass',
      severity: 'review',
      city_code: 'shanghai',
    });
    expect(r).toEqual({ ok: true, patch: { category: 'chat' } });
  });
  it('allows null to clear an optional field', () => {
    expect(parseOrderPatch({ duration_min: null })).toEqual({ ok: true, patch: { duration_min: null } });
  });
  const bad: [string, unknown][] = [
    ['category', 'medical_care'],
    ['category', null],
    ['description', 42],
    ['duration_min', 45],
    ['duration_min', '60'],
    ['price_fen', 1900],
    ['price_fen', 50100],
    ['price_fen', 8050],
    ['price_fen', 80.5],
    ['schedule_kind', 'weekly'],
    ['fixed_start', '2026-12-19 10:00'],
    ['fixed_start', '2026-02-30T10:00'],
    ['window_from', '2026/12/20'],
    ['window_band', 'night'],
    ['place_type', 'hospital'],
    ['area_code', 'bj-unknown'],
  ];
  for (const [field, value] of bad) {
    it(`rejects ${field}=${JSON.stringify(value)}`, () => {
      expect(parseOrderPatch({ [field]: value })).toEqual({ ok: false, error: 'invalid_field', field });
    });
  }
  it('rejects a non-object body', () => {
    expect(parseOrderPatch('x')).toEqual({ ok: false, error: 'invalid_field', field: 'body' });
    expect(parseOrderPatch(null)).toEqual({ ok: false, error: 'invalid_field', field: 'body' });
    expect(parseOrderPatch([])).toEqual({ ok: false, error: 'invalid_field', field: 'body' });
  });
});

describe('validateFields (drafts and submitted orders)', () => {
  it('accepts a minimal draft (category only)', () => {
    expect(validateFields(emptyOrderFields('smartphone'))).toEqual({ ok: true });
  });
  it('rejects a description over 120 characters (emoji count as one)', () => {
    expect(validateFields({ ...emptyOrderFields('chat'), description: '聊'.repeat(120) })).toEqual({ ok: true });
    expect(validateFields({ ...emptyOrderFields('chat'), description: '😀'.repeat(121) })).toEqual({
      ok: false,
      error: 'invalid_field',
      field: 'description',
    });
  });
  it('park_walk requires a public place (§7.1)', () => {
    expect(validateFields({ ...fixed(), category: 'park_walk', place_type: 'home' })).toEqual({
      ok: false,
      error: 'invalid_field',
      field: 'place_type',
    });
    expect(validateFields({ ...fixed(), category: 'park_walk', place_type: 'public' })).toEqual({ ok: true });
  });
  it('a fixed schedule may not carry window fields, and a flexible one no fixed start', () => {
    expect(validateFields(fixed({ window_band: 'morning' }))).toMatchObject({ ok: false, field: 'schedule_kind' });
    expect(validateFields(flexible({ fixed_start: '2026-12-20T15:00' }))).toMatchObject({ ok: false, field: 'schedule_kind' });
  });
  it('refuses contact information before anything is saved (OD-5)', () => {
    expect(validateFields({ ...emptyOrderFields('chat'), description: '电话 138 0013 8000' })).toEqual({
      ok: false,
      error: 'contact_info_not_allowed',
    });
  });
});

describe('validateForSubmit: completeness (§4.2 invariant)', () => {
  it('accepts complete fixed and flexible orders', () => {
    expect(validateForSubmit(fixed(), NOW)).toEqual({ ok: true });
    expect(validateForSubmit(flexible(), NOW)).toEqual({ ok: true });
  });
  it('an empty description is allowed', () => {
    expect(validateForSubmit(fixed({ description: '' }), NOW)).toEqual({ ok: true });
  });
  for (const f of ['duration_min', 'price_fen', 'schedule_kind', 'place_type', 'area_code'] as const) {
    it(`missing ${f} → incomplete_order`, () => {
      // Without a schedule kind, no schedule field may be set (consistency rule).
      const over = f === 'schedule_kind' ? { schedule_kind: null, fixed_start: null } : { [f]: null };
      expect(validateForSubmit(fixed(over), NOW)).toEqual({ ok: false, error: 'incomplete_order', field: f });
    });
  }
  it('a schedule field without a schedule kind is inconsistent', () => {
    expect(validateFields(fixed({ schedule_kind: null }))).toEqual({ ok: false, error: 'invalid_field', field: 'schedule_kind' });
  });
  it('fixed without fixed_start, flexible without window → incomplete_order', () => {
    expect(validateForSubmit(fixed({ fixed_start: null }), NOW)).toMatchObject({ error: 'incomplete_order', field: 'fixed_start' });
    expect(validateForSubmit(flexible({ window_band: null }), NOW)).toMatchObject({ error: 'incomplete_order', field: 'window_band' });
    expect(validateForSubmit(flexible({ window_to: null }), NOW)).toMatchObject({ error: 'incomplete_order', field: 'window_to' });
  });
  it('re-runs field validation (contact guard) at submit', () => {
    expect(validateForSubmit(fixed({ description: 'abc@example.com' }), NOW)).toEqual({
      ok: false,
      error: 'contact_info_not_allowed',
    });
  });
});

describe('fixed schedule rules (OD-6): D+1…D+60, 08:00–19:30 on a 30-min grid, end ≤ 20:00', () => {
  const out = { ok: false, error: 'schedule_out_of_range', field: 'fixed_start' };
  it('date window relative to the Beijing date', () => {
    expect(validateForSubmit(fixed({ fixed_start: '2026-12-02T10:00' }), NOW)).toEqual({ ok: true }); // D+1
    expect(validateForSubmit(fixed({ fixed_start: '2026-12-01T18:00' }), NOW)).toEqual(out); // today
    expect(validateForSubmit(fixed({ fixed_start: '2027-01-30T10:00' }), NOW)).toEqual({ ok: true }); // D+60
    expect(validateForSubmit(fixed({ fixed_start: '2027-01-31T10:00' }), NOW)).toEqual(out); // D+61
  });
  it('uses the Beijing date, not the UTC date', () => {
    // 2026-12-01T17:00Z is already 2026-12-02 01:00 in Beijing: 12-02 is "today" there.
    const late = new Date('2026-12-01T17:00:00Z');
    expect(validateForSubmit(fixed({ fixed_start: '2026-12-02T10:00' }), late)).toEqual(out);
    expect(validateForSubmit(fixed({ fixed_start: '2026-12-03T10:00' }), late)).toEqual({ ok: true });
  });
  it('start time bounds and grid', () => {
    expect(validateForSubmit(fixed({ fixed_start: '2026-12-19T08:00', duration_min: 60 }), NOW)).toEqual({ ok: true });
    expect(validateForSubmit(fixed({ fixed_start: '2026-12-19T07:30', duration_min: 60 }), NOW)).toEqual(out);
    expect(validateForSubmit(fixed({ fixed_start: '2026-12-19T10:15' }), NOW)).toEqual(out);
    expect(validateForSubmit(fixed({ fixed_start: '2026-12-19T19:00', duration_min: 60 }), NOW)).toEqual({ ok: true });
    expect(validateForSubmit(fixed({ fixed_start: '2026-12-19T19:30', duration_min: 60 }), NOW)).toEqual(out); // ends 20:30
    expect(validateForSubmit(fixed({ fixed_start: '2026-12-19T18:00', duration_min: 120 }), NOW)).toEqual({ ok: true }); // ends 20:00
    expect(validateForSubmit(fixed({ fixed_start: '2026-12-19T18:30', duration_min: 120 }), NOW)).toEqual(out);
  });
});

describe('flexible schedule rules (OD-6): ≤14-day window inside D+1…D+60; duration fits the band', () => {
  const out = (field: string) => ({ ok: false, error: 'schedule_out_of_range', field });
  it('window bounds', () => {
    expect(validateForSubmit(flexible({ window_from: '2026-12-02', window_to: '2026-12-15' }), NOW)).toEqual({ ok: true }); // 14 days
    expect(validateForSubmit(flexible({ window_from: '2026-12-02', window_to: '2026-12-16' }), NOW)).toEqual(out('window_to')); // 15 days
    expect(validateForSubmit(flexible({ window_from: '2026-12-22', window_to: '2026-12-20' }), NOW)).toEqual(out('window_to'));
    expect(validateForSubmit(flexible({ window_from: '2026-12-01', window_to: '2026-12-03' }), NOW)).toEqual(out('window_from'));
    expect(validateForSubmit(flexible({ window_from: '2027-01-29', window_to: '2027-01-31' }), NOW)).toEqual(out('window_to'));
  });
  it('a single-day window is allowed', () => {
    expect(validateForSubmit(flexible({ window_from: '2026-12-22', window_to: '2026-12-22' }), NOW)).toEqual({ ok: true });
  });
  it('180 minutes fits both bands (morning 09–12, afternoon 14–18)', () => {
    expect(validateForSubmit(flexible({ duration_min: 180, window_band: 'morning' }), NOW)).toEqual({ ok: true });
    expect(validateForSubmit(flexible({ duration_min: 180, window_band: 'afternoon' }), NOW)).toEqual({ ok: true });
  });
});

describe('approved fixture schedules (§8.1) are valid on every edit day 2026-10-23 … 2026-12-18 (Beijing)', () => {
  const seeded: [string, OrderFields][] = [
    ['o-wang-1', fixed()],
    ['o-li-1', flexible()],
    ['o-wang-3', fixed({ category: 'errand', duration_min: 60, price_fen: 5000, fixed_start: '2026-12-21T15:00' })],
    ['o-li-2', flexible({ duration_min: 120, price_fen: 10000, window_from: '2026-12-22', window_to: '2026-12-22' })],
  ];
  const beijingNoon = (d: string) => new Date(`${d}T04:00:00Z`);
  for (const day of ['2026-10-23', '2026-11-19', '2026-12-01', '2026-12-17', '2026-12-18']) {
    for (const [id, f] of seeded) {
      it(`${id} on ${day}`, () => {
        expect(validateForSubmit(f, beijingNoon(day))).toEqual({ ok: true });
      });
    }
  }
  it('o-wang-1 can no longer be edited unchanged from 2026-12-19 (expected after the class)', () => {
    expect(validateForSubmit(seeded[0]![1], beijingNoon('2026-12-19'))).toMatchObject({ error: 'schedule_out_of_range' });
  });
  it('the edit window does not start before 2026-10-23', () => {
    expect(validateForSubmit(seeded[1]![1], beijingNoon('2026-10-22'))).toMatchObject({ error: 'schedule_out_of_range' });
  });
});

describe('containsContactInfo (§7.3 contact matrix)', () => {
  const blocked = [
    '13800138000',
    '电话 138 0013 8000',
    '138-0013-8000',
    '１３８００１３８０００',
    '一三八零零一三八零零零',
    '2026-12-19 13800138000',
    // Owner final review: only REAL calendar dates are exempt from the phone check.
    '9999-99-99',
    '1380-01-38',
    '2026-02-30',
    '2026.13.01',
    '2026.00.10',
    '2026.12.19 13800138000',
    '座机 6212 3456',
    'abc@example.com',
    'mail me at a.b@qq.com',
    'www.example.com',
    'https://x.cn/abc',
    'see example.com for details',
    'vx: abc123',
    '微信号：wang_ayi88',
    '加我wechat id ayi2026',
    'QQ 12345678',
    '3号楼2单元',
    '住在5栋302室',
    '中关村大街27号',
    '门牌我再告诉你',
    // Owner review correction (Batch 1): purely alphabetic WeChat ids and address-context gaps.
    '微信号abcdef',
    '微信号 abcdef',
    'wx abcdef',
    'WX abcdefg',
    '加我微信 wangayi',
    'wechat id ayiwang',
    '望京小区12号',
    '幸福家园3号',
    '住在3-2-301',
    '302号房',
  ];
  for (const t of blocked) {
    it(`blocks ${JSON.stringify(t)}`, () => expect(containsContactInfo(t)).toBe(true));
  }
  const allowed = [
    '下午两点',
    '2小时',
    '12月19号下午',
    '周六上午10:00到12:00',
    '14:00-16:00',
    '加微信聊天不方便，就在平台上说',
    '教我设置手机锁屏密码和微信字体大小',
    'wechat friends and family',
    '一二三四五',
    '我们住在3楼',
    '',
    // Owner review correction: these must stay allowed.
    '2026-12-19',
    '2026.12.19 下午',
    '2026/12/19',
    '2026-2-3',
    '2028-02-29',
    '地铁10号线附近',
    '公园3号门见',
    '微信video',
    'wechat identity check',
    '第一单元课程',
  ];
  for (const t of allowed) {
    it(`allows ${JSON.stringify(t)}`, () => expect(containsContactInfo(t)).toBe(false));
  }
});
