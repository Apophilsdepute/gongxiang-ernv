// T9/T9.5: pure client logic for D00 / OPS / 我的 (UI flows are covered by Playwright in T10).
import { describe, expect, it } from 'vitest';
import { translate } from '../../src/client/i18n.ts';
import { canConfirmReset, loginErrorKey, resetErrorKey } from '../../src/client/messages.ts';
import { isValidBio, MAX_BIO_CHARS, RESET_CONFIRM_WORDS } from '../../src/domain/access.ts';

describe('shared rules (domain, used by client and server)', () => {
  it('accepts a bio of up to 200 characters, counting emoji as one', () => {
    expect(MAX_BIO_CHARS).toBe(200);
    expect(isValidBio('字'.repeat(200))).toBe(true);
    expect(isValidBio('字'.repeat(201))).toBe(false);
    expect(isValidBio('😀'.repeat(200))).toBe(true);
    expect(isValidBio(42)).toBe(false);
    expect(isValidBio(undefined)).toBe(false);
  });

  it('has one reset confirmation word per interface language', () => {
    expect(RESET_CONFIRM_WORDS).toEqual({ 'zh-CN': '重置', en: 'RESET' });
  });
});

describe('reset confirmation', () => {
  it('enables confirm only for the exact word of the current language, ignoring spaces', () => {
    expect(canConfirmReset('重置', 'zh-CN')).toBe(true);
    expect(canConfirmReset(' 重置 ', 'zh-CN')).toBe(true);
    expect(canConfirmReset('RESET', 'en')).toBe(true);
    expect(canConfirmReset('', 'zh-CN')).toBe(false);
    expect(canConfirmReset('reset', 'en')).toBe(false);
    expect(canConfirmReset('重置吧', 'zh-CN')).toBe(false);
    expect(canConfirmReset('RESET', 'zh-CN')).toBe(false);
  });
});

describe('user-facing error messages (never raw errors)', () => {
  const zh = (k: Parameters<typeof translate>[1]) => translate('zh-CN', k);
  const en = (k: Parameters<typeof translate>[1]) => translate('en', k);

  it('explains each login failure in both languages', () => {
    expect(zh(loginErrorKey(401))).toBe('口令不正确');
    expect(en(loginErrorKey(401))).toBe('Incorrect passcode');
    expect(zh(loginErrorKey(429))).toMatch(/15 分钟/);
    expect(en(loginErrorKey(429))).toMatch(/15 minutes/);
    expect(zh(loginErrorKey(503))).toMatch(/未配置/);
    expect(zh(loginErrorKey(404))).toMatch(/演示模式/);
    expect(zh(loginErrorKey(0))).toMatch(/本地服务/);
    expect(zh(loginErrorKey(500))).toMatch(/稍后/);
  });

  it('explains each reset failure and says data is unchanged where true', () => {
    expect(zh(resetErrorKey(409))).toMatch(/已提交/);
    expect(zh(resetErrorKey(400))).toMatch(/重试/);
    expect(zh(resetErrorKey(500))).toMatch(/数据未改变/);
    expect(en(resetErrorKey(500))).toMatch(/data was not changed/);
    expect(zh(resetErrorKey(403))).toMatch(/操作员/);
    expect(zh(resetErrorKey(0))).toMatch(/本地服务/);
  });
});
