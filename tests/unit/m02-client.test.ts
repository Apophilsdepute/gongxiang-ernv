// M02 T6: client routing for the new screens and display-only label mapping.
// The client never computes permissions: these helpers only map server codes to text keys.
import { describe, expect, it } from 'vitest';
import { translate } from '../../src/client/i18n.ts';
import { authLabelKey, checkResultKey, opsErrorKey, relationKey } from '../../src/client/messages.ts';
import { parseParam, parseRoute } from '../../src/client/router.ts';

describe('M02 routes', () => {
  it('parses the F02 route with its recipient id, and the two operator sub-screens', () => {
    expect(parseRoute('#/family/r-li')).toBe('family');
    expect(parseParam('#/family/r-li')).toBe('r-li');
    expect(parseParam('#/family/')).toBe('');
    expect(parseParam('#/me')).toBe('');
    expect(parseRoute('#/ops-accounts')).toBe('ops-accounts');
    expect(parseRoute('#/ops-confirm')).toBe('ops-confirm');
  });

  it('keeps unknown or malformed routes on the community tab', () => {
    expect(parseRoute('#/family-x')).toBe('community');
    expect(parseRoute('#/ops/accounts')).toBe('community');
  });

  it('only accepts simple recipient ids as the parameter', () => {
    expect(parseParam('#/family/r-li?x=1')).toBe('');
    expect(parseParam('#/family/../me')).toBe('');
    expect(parseParam('#/family/r-li/extra')).toBe('');
  });
});

describe('server codes → interface text (both languages)', () => {
  it('maps authorization labels, including the seeded and demo-confirmed codes', () => {
    expect(translate('zh-CN', authLabelKey('fixture_seed'))).toBe('管理授权：演示初始数据（模拟）');
    expect(translate('en', authLabelKey('demo_simulation'))).toMatch(/confirmed during the demo \(simulated\)/);
    expect(translate('zh-CN', authLabelKey('self'))).toBe('本人资料');
    expect(authLabelKey('something-else')).toBe('auth.self');
  });

  it('maps check results and relations', () => {
    expect(translate('zh-CN', checkResultKey('passed'))).toBe('已通过（模拟）');
    expect(translate('en', checkResultKey('none'))).toBe('Not submitted');
    expect(translate('zh-CN', relationKey('manager'))).toBe('唯一管理人（家属）');
    expect(translate('en', relationKey('self'))).toBe('Myself');
  });

  it('turns operator-API failures into friendly messages, never raw errors', () => {
    expect(translate('zh-CN', opsErrorKey(409, 'active_manager_exists'))).toMatch(/已有一位有效管理人/);
    expect(translate('en', opsErrorKey(409, 'confirmation_context_required'))).toMatch(/Leave the persona first/);
    expect(opsErrorKey(409, 'manager_not_eligible')).toBe('opsErr.manager_not_eligible');
    expect(opsErrorKey(0, undefined)).toBe('error.offline');
    expect(opsErrorKey(403, undefined)).toBe('error.reset.forbidden');
    expect(opsErrorKey(500, 'server_error')).toBe('opsErr.generic');
    expect(opsErrorKey(400, 'made_up')).toBe('opsErr.generic');
  });
});
