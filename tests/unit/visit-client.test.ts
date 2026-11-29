// M07 Batch 4 (AUTH-M07-B4): pure client helpers for the visit UI (display only; never authorization).
import { describe, expect, it } from 'vitest';
import { dictionaries, type MessageKey } from '../../src/client/i18n.ts';
import { VISIT_CLOSE_REASONS, VISIT_VIEW_ACTIONS, NOTIFICATION_TYPES, REVIEW_REASONS } from '../../src/domain/visits.ts';
import {
  beijingTime,
  dynKey,
  DISPUTE_REASONS,
  hasM07,
  INCIDENT_CATEGORIES,
  isOlder,
  VISIT_ACTIONS,
  VISIT_ENDPOINT,
  visitErrorKey,
  visitRequest,
  visitStatusKey,
} from '../../src/client/visit.ts';

const has = (k: string) => Object.hasOwn(dictionaries['zh-CN'], k) && Object.hasOwn(dictionaries.en, k);

describe('client visit helpers', () => {
  it('the client action list is exactly the server view-action list, each with a route', () => {
    expect([...VISIT_ACTIONS].sort()).toEqual([...VISIT_VIEW_ACTIONS].sort());
    for (const a of VISIT_ACTIONS) expect(VISIT_ENDPOINT[a].path).toMatch(/^[a-z-]+$/);
  });

  it('requests carry the DISPLAYED visit version (never a newer one) and only approved fields', () => {
    expect(visitRequest('check_in', 3)).toEqual({ path: 'check-in', body: { expectedVersion: 3 } });
    expect(visitRequest('arrival_refuse', 1)).toEqual({ path: 'arrival-decision', body: { expectedVersion: 1, decision: 'refuse' } });
    expect(visitRequest('dispute', 4, { reasonCode: 'other' })).toEqual({ path: 'dispute', body: { expectedVersion: 4, reasonCode: 'other' } });
    expect(visitRequest('file_incident', 9, { category: 'other', severity: 'urgent' })).toEqual({ path: 'incidents', body: { category: 'other', severity: 'urgent' } });
  });

  it('ordering by (booking version, visit version): an older poll never replaces a newer own result', () => {
    const v = (version: number, vv: number) => ({ version, visit: { state: null, version: vv, phase: null, deadlines: null, actions_allowed: [] } });
    expect(isOlder(v(4, 1), v(4, 2))).toBe(true);
    expect(isOlder(v(4, 2), v(4, 2))).toBe(false);
    expect(isOlder(v(3, 9), v(4, 0))).toBe(true);
    expect(isOlder({ version: 4 }, { version: 4 })).toBe(false);
  });

  it('Beijing time from server instants, independent of the browser zone', () => {
    expect(beijingTime('2026-12-19T02:00:00.000Z')).toBe('12-19 10:00');
    expect(beijingTime('2026-12-18T16:30:00.000Z')).toBe('12-19 00:30');
    expect(beijingTime(null)).toBe('—');
    expect(beijingTime('nonsense')).toBe('—');
  });

  it('every status, reason, notice type and refusal code the server can return has text in both languages', () => {
    for (const r of VISIT_CLOSE_REASONS) expect(has(visitStatusKey({ effective_status: `closed:${r}`, visit: { state: 'closed', version: 1, phase: null, deadlines: null, actions_allowed: [] } })), r).toBe(true);
    for (const s of ['scheduled', 'arrived', 'arrival_confirmed', 'in_progress'] as const) {
      expect(has(visitStatusKey({ effective_status: s === 'scheduled' ? 'scheduled' : 'visit_active', visit: { state: s, version: 1, phase: null, deadlines: null, actions_allowed: [] } }))).toBe(true);
    }
    for (const s of ['awaiting_review', 'disputed', 'needs_review', 'pending', 'void', 'cancelled']) expect(has(`visit.state.${s}`), s).toBe(true);
    for (const r of REVIEW_REASONS) expect(has(`review.reason.${r}`), r).toBe(true);
    for (const n of NOTIFICATION_TYPES) expect(has(`notice.type.${n}`), n).toBe(true);
    for (const r of DISPUTE_REASONS) expect(has(`dispute.reason.${r}`), r).toBe(true);
    for (const c of INCIDENT_CATEGORIES) expect(has(`incident.category.${c}`), c).toBe(true);
    for (const a of VISIT_ACTIONS) expect(has(`visit.action.${a}`), a).toBe(true);
    const codes = ['stale_version', 'visit_state_changed', 'visit_closed', 'visit_settled', 'visit_closeout_pending', 'visit_window_ended', 'arrival_not_open', 'no_show_too_early', 'unavailable_too_early', 'check_out_still_open', 'review_window_closed', 'incident_open', 'payout_on_hold', 'requester_restricted', 'conflict_of_interest', 'clock_not_forward', 'invalid_transition'];
    for (const c of codes) expect(visitErrorKey(409, { error: c }), c).not.toBe('visit.err.generic');
    expect(visitErrorKey(0, null)).toBe('visit.err.uncertain');
    expect(visitErrorKey(503, { error: 'x' })).toBe('visit.err.uncertain');
    expect(visitErrorKey(409, { error: '__proto__' })).toBe('visit.err.generic');
    expect(has('visit.emergency.warning' as MessageKey)).toBe(true);
    expect(dictionaries['zh-CN']['visit.emergency.warning']).toBe('演示：未联系任何紧急服务或联系人');
    expect(dictionaries.en['visit.emergency.warning']).toBe('Demo: no emergency service or contact was notified');
    expect(dictionaries['zh-CN']['notices.label']).toBe('模拟通知 · 未发送短信/微信');
    expect(dictionaries.en['notices.label']).toBe('Simulated notice, no SMS or WeChat sent');
  });

  it('hasM07 accepts only a well-formed projection', () => {
    expect(hasM07({ effective_status: 'scheduled', money: 'held', visit: { version: 0, actions_allowed: [] } })).toBe(true);
    for (const x of [null, {}, { effective_status: 'x', money: 'held' }, { effective_status: 'x', money: 'held', visit: { version: '1', actions_allowed: [] } }]) expect(hasM07(x)).toBe(false);
  });

  it('dynKey: a future/unknown server enum falls back instead of breaking the screen', () => {
    expect(dynKey('notice.type.visit_completed', 'notices.label')).toBe('notice.type.visit_completed');
    expect(dynKey('notice.type.some_future_type', 'notices.label')).toBe('notices.label');
    expect(dynKey('__proto__', 'notices.label')).toBe('notices.label');
  });
});
