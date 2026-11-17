// T9: pure client logic for D00 / OPS / 我的 (UI flows are covered by Playwright in T10).
import { describe, expect, it } from 'vitest';
import { canConfirmReset, loginErrorMessage, resetErrorMessage } from '../../src/client/messages.ts';
import { isValidBio, MAX_BIO_CHARS, RESET_CONFIRM_TEXT } from '../../src/domain/access.ts';

describe('shared rules (domain, used by client and server)', () => {
  it('accepts a bio of up to 200 characters, counting emoji as one', () => {
    expect(MAX_BIO_CHARS).toBe(200);
    expect(isValidBio('字'.repeat(200))).toBe(true);
    expect(isValidBio('字'.repeat(201))).toBe(false);
    expect(isValidBio('😀'.repeat(200))).toBe(true);
    expect(isValidBio(42)).toBe(false);
    expect(isValidBio(undefined)).toBe(false);
  });

  it('uses 重置 as the reset confirmation word', () => {
    expect(RESET_CONFIRM_TEXT).toBe('重置');
  });
});

describe('reset confirmation', () => {
  it('enables confirm only for the exact word, ignoring surrounding spaces', () => {
    expect(canConfirmReset('重置')).toBe(true);
    expect(canConfirmReset(' 重置 ')).toBe(true);
    expect(canConfirmReset('')).toBe(false);
    expect(canConfirmReset('reset')).toBe(false);
    expect(canConfirmReset('重置吧')).toBe(false);
  });
});

describe('user-facing error messages (never raw errors)', () => {
  it('explains each login failure in Chinese', () => {
    expect(loginErrorMessage(401)).toBe('口令不正确');
    expect(loginErrorMessage(429)).toMatch(/15 分钟/);
    expect(loginErrorMessage(503)).toMatch(/未配置/);
    expect(loginErrorMessage(404)).toMatch(/演示模式/);
    expect(loginErrorMessage(0)).toMatch(/本地服务/);
    expect(loginErrorMessage(500)).toMatch(/稍后/);
  });

  it('explains each reset failure and says data is unchanged where true', () => {
    expect(resetErrorMessage(409)).toMatch(/已提交/);
    expect(resetErrorMessage(400)).toMatch(/重试/);
    expect(resetErrorMessage(500)).toMatch(/数据未改变/);
    expect(resetErrorMessage(403)).toMatch(/操作员/);
    expect(resetErrorMessage(0)).toMatch(/本地服务/);
  });
});
