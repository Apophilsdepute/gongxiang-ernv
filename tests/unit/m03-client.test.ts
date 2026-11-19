// M03 T6: client routing, code → bilingual label mapping, error mapping and E02 form helpers.
// Display logic only; the server decides every permission and outcome.
import { describe, expect, it } from 'vitest';
import { dictionaries, type Locale, translate } from '../../src/client/i18n.ts';
import { apiErrorMessage, codeLabel } from '../../src/client/messages.ts';
import { liveGate } from '../../src/client/live.ts';
import { EMPTY_FORM, formFromOrder, payloadFromForm, priceFen, START_TIMES } from '../../src/client/order-form.ts';
import { hrefFor, parseLocation, parseParam, parseRoute } from '../../src/client/router.ts';
import { canShowApprove } from '../../src/client/screens/Mod.tsx';
import { APPROVE_REASONS, ORDER_STATUSES, REJECT_REASONS } from '../../src/domain/order-rules.ts';
import { AREA_CODES, CITY_CODES, ORDER_CATEGORIES, PLACE_TYPES, SCHEDULE_KINDS, WINDOW_BANDS } from '../../src/domain/orders.ts';
import { ALL_RULE_IDS, CASE_SEVERITIES, SCREENING_OUTCOMES } from '../../src/domain/screening.ts';

const tOf = (locale: Locale) => (key: Parameters<typeof translate>[1], vars?: Record<string, string | number>) => translate(locale, key, vars);

describe('M03 routes', () => {
  it('parses the six new routes with their parameters', () => {
    expect(parseLocation('#/orders')).toEqual({ route: 'orders', param: '' });
    expect(parseLocation('#/orders/new')).toEqual({ route: 'order-new', param: '' });
    expect(parseLocation('#/orders/o-wang-1/edit')).toEqual({ route: 'order-edit', param: 'o-wang-1' });
    expect(parseLocation('#/order/o-0123456789abcdef')).toEqual({ route: 'order', param: 'o-0123456789abcdef' });
    expect(parseLocation('#/mod')).toEqual({ route: 'mod', param: '' });
    expect(parseLocation('#/mod/mc-li-2')).toEqual({ route: 'mod-case', param: 'mc-li-2' });
  });

  it('keeps the route but drops a malformed id (shown as "no access", never sent as typed)', () => {
    for (const h of ['#/order/..', '#/order/a b', '#/order/<script>', '#/order/' + 'x'.repeat(65), '#/order/']) {
      expect(parseLocation(h), h).toEqual({ route: 'order', param: '' });
    }
    expect(parseLocation('#/orders/%2e%2e/edit')).toEqual({ route: 'order-edit', param: '' });
    expect(parseLocation('#/mod/mc%20x')).toEqual({ route: 'mod-case', param: '' });
  });

  it('falls back to the community tab for unknown shapes', () => {
    for (const h of ['#/orders/x', '#/orders/new/x', '#/orders/o-1/delete', '#/order', '#/order/a/b', '#/mod/a/b', '#/orderz', '#/ops/accounts']) {
      expect(parseRoute(h), h).toBe('community');
    }
  });

  it('keeps every M01/M02 route and parameter behaviour', () => {
    expect(parseRoute('#/me')).toBe('me');
    expect(parseRoute('#/family/r-li')).toBe('family');
    expect(parseParam('#/family/r-li')).toBe('r-li');
    expect(parseParam('#/family/r-li/extra')).toBe('');
    expect(parseRoute('#/ops-confirm')).toBe('ops-confirm');
  });

  it('builds hrefs only for simple ids', () => {
    expect(hrefFor('order', 'o-wang-1')).toBe('#/order/o-wang-1');
    expect(hrefFor('order-edit', 'o-wang-1')).toBe('#/orders/o-wang-1/edit');
    expect(hrefFor('mod-case', 'mc-li-2')).toBe('#/mod/mc-li-2');
    expect(hrefFor('order', '../x')).toBe('#/me');
  });
});

describe('every API code has zh and en labels (no silent wrong explanation)', () => {
  const kinds: [Parameters<typeof codeLabel>[1], readonly string[]][] = [
    ['orderStatus', ORDER_STATUSES],
    ['category', ORDER_CATEGORIES],
    ['area', AREA_CODES],
    ['city', CITY_CODES],
    ['place', PLACE_TYPES],
    ['schedule', SCHEDULE_KINDS],
    ['band', Object.keys(WINDOW_BANDS)],
    ['outcome', SCREENING_OUTCOMES],
    ['rule', ALL_RULE_IDS],
    ['mstate', ['pending_review', 'rejected', 'approved']],
    ['severity', CASE_SEVERITIES],
    ['reason', [...APPROVE_REASONS, ...REJECT_REASONS]],
    ['mod.caseStatus', ['open', 'decided', 'superseded']],
    ['mod.relation', ['self', 'manager']],
  ];
  for (const [kind, codes] of kinds) {
    it(`${kind}: ${codes.length} codes`, () => {
      for (const code of codes) {
        expect(Object.hasOwn(dictionaries['zh-CN'], `${kind}.${code}`), `${kind}.${code}`).toBe(true);
        expect(Object.hasOwn(dictionaries.en, `${kind}.${code}`), `${kind}.${code}`).toBe(true);
      }
    });
  }

  it('an unknown code gets a neutral fallback showing the code, never another explanation', () => {
    expect(codeLabel(tOf('zh-CN'), 'rule', 'R-FUTURE')).toBe('其他规则（R-FUTURE）');
    expect(codeLabel(tOf('en'), 'reason', 'new_code')).toBe('Other (new_code)');
    expect(codeLabel(tOf('en'), 'orderStatus', 'archived')).toBe('Unknown (archived)');
    expect(codeLabel(tOf('en'), 'category', 'toString')).toBe('Unknown (toString)');
  });

  it('translates the prohibited severity as reject-only in both languages', () => {
    expect(codeLabel(tOf('zh-CN'), 'severity', 'prohibited')).toContain('仅可驳回');
    expect(codeLabel(tOf('en'), 'severity', 'prohibited')).toContain('reject only');
  });
});

describe('apiErrorMessage', () => {
  const t = tOf('en');
  it('maps codes and fields to readable messages, never raw server text', () => {
    expect(apiErrorMessage(t, 400, { error: 'contact_info_not_allowed' }).message).toContain('Nothing was saved');
    expect(apiErrorMessage(t, 400, { error: 'incomplete_order', field: 'duration_min' })).toEqual({ message: 'Please fill in “Duration”', field: 'duration_min' });
    expect(apiErrorMessage(t, 400, { error: 'schedule_out_of_range', field: 'fixed_start' }).field).toBe('fixed_start');
    expect(apiErrorMessage(t, 409, { error: 'stale_revision' }).message).toContain('changed elsewhere');
    expect(apiErrorMessage(t, 409, { error: 'prohibited_not_approvable' }).message).toBe('A prohibited request cannot be approved');
    expect(apiErrorMessage(t, 403, { error: 'requester_not_eligible' }).message).toContain('cannot create or change');
    expect(apiErrorMessage(t, 413, { error: 'payload_too_large' }).message).toContain('Too much content');
    expect(apiErrorMessage(t, 0, null).message).toBe(translate('en', 'error.offline'));
    expect(apiErrorMessage(t, 500, { error: 'server_error', detail: 'SQLITE secret' }).message).toBe('Action failed; nothing was changed.');
    expect(apiErrorMessage(t, 400, { error: 'invalid_field', field: 'evil' })).toEqual({ message: 'Action failed; nothing was changed.', field: null });
  });
});

describe('E02 form helpers', () => {
  it('offers the approved start times 08:00 … 19:30 every 30 minutes', () => {
    expect(START_TIMES[0]).toBe('08:00');
    expect(START_TIMES.at(-1)).toBe('19:30');
    expect(START_TIMES).toHaveLength(24);
  });

  it('builds fixed and flexible payloads with only the schedule fields of the chosen kind', () => {
    const base = { ...EMPTY_FORM, category: 'mahjong', duration: '120', price: '80', area: 'bj-haidian', place: 'public', description: '打麻将' };
    expect(payloadFromForm({ ...base, kind: 'fixed', date: '2026-12-12', time: '14:00', from: '2026-12-20', band: 'morning' })).toEqual({
      category: 'mahjong',
      description: '打麻将',
      duration_min: 120,
      price_fen: 8000,
      schedule_kind: 'fixed',
      fixed_start: '2026-12-12T14:00',
      window_from: null,
      window_to: null,
      window_band: null,
      place_type: 'public',
      area_code: 'bj-haidian',
    });
    expect(payloadFromForm({ ...base, kind: 'flexible', date: '2026-12-12', time: '14:00', from: '2026-12-20', to: '2026-12-22', band: 'afternoon' })).toMatchObject({
      schedule_kind: 'flexible',
      fixed_start: null,
      window_from: '2026-12-20',
      window_to: '2026-12-22',
      window_band: 'afternoon',
    });
    expect(payloadFromForm(EMPTY_FORM)).not.toHaveProperty('category');
    expect(payloadFromForm(EMPTY_FORM)).toMatchObject({ schedule_kind: null, duration_min: null, price_fen: null });
  });

  it('never sends client authority fields', () => {
    const p = payloadFromForm({ ...EMPTY_FORM, category: 'chat' });
    for (const k of ['status', 'requester_account_id', 'revision', 'outcome', 'role', 'recipientId']) expect(p).not.toHaveProperty(k);
  });

  it('converts yuan to fen and lets the server reject anything else', () => {
    expect(priceFen('80')).toBe(8000);
    expect(priceFen(' ')).toBeNull();
    expect(priceFen('abc')).toBe(-1);
    expect(priceFen('80.5')).toBe(8050); // server refuses: not whole yuan
  });

  it('round-trips an order into the form', () => {
    const f = formFromOrder({
      recipient: { id: 'r-li' },
      category: 'chat',
      description: 'x',
      duration_min: 90,
      price_fen: 6000,
      schedule_kind: 'flexible',
      fixed_start: null,
      window_from: '2026-12-20',
      window_to: '2026-12-22',
      window_band: 'afternoon',
      place_type: 'home',
      area_code: 'bj-xicheng',
    });
    expect(f).toMatchObject({ recipientId: 'r-li', duration: '90', price: '60', kind: 'flexible', from: '2026-12-20', band: 'afternoon' });
  });
});

describe('moderation desk: the Approve button', () => {
  it('is never shown for a prohibited case, even if a list wrongly contained approve', () => {
    expect(canShowApprove({ severity: 'prohibited', allowed_decisions: ['reject'] })).toBe(false);
    expect(canShowApprove({ severity: 'prohibited', allowed_decisions: ['approve', 'reject'] })).toBe(false);
  });
  it('is shown for a review case only when the server allows it', () => {
    expect(canShowApprove({ severity: 'review', allowed_decisions: ['approve', 'reject'] })).toBe(true);
    expect(canShowApprove({ severity: 'review', allowed_decisions: [] })).toBe(false);
  });
});

describe('live refresh ordering (owner review correction: stale requester forms)', () => {
  it('ignores an answer older than the last one applied', () => {
    const g = liveGate();
    const [a, b] = [g.issue(), g.issue()];
    expect(g.accept(b, 200)).toBe(true);
    expect(g.accept(a, 200)).toBe(false);
  });
  for (const status of [401, 403, 404]) {
    it(`applies nothing after a final ${status}, not even a late or newer 200`, () => {
      const g = liveGate();
      const [a, b, c] = [g.issue(), g.issue(), g.issue()];
      expect(g.accept(b, status)).toBe(true);
      expect(g.accept(a, 200)).toBe(false);
      expect(g.accept(c, 200)).toBe(false);
    });
  }
  it('a transient failure is not final: the next answer is applied', () => {
    const g = liveGate();
    expect(g.accept(g.issue(), 0)).toBe(true);
    expect(g.accept(g.issue(), 503)).toBe(true);
    expect(g.accept(g.issue(), 200)).toBe(true);
  });
});
