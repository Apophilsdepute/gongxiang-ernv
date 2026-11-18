// M02 T1: mock verification and derived capabilities (PR-006, 011, 028, 033, 035; AT-06).
import { describe, expect, it } from 'vitest';
import {
  ADULT_AGE,
  type AccountState,
  CHECK_TYPES,
  capabilitiesOf,
  isAccountStatus,
  isCheckResult,
  isCheckType,
} from '../../src/domain/verification.ts';

const allPassed = { phone: 'passed', identity: 'passed', student: 'passed', orientation: 'passed' } as const;
const chen: AccountState = { age: 21, status: 'active', checks: { ...allPassed } };
const wang: AccountState = { age: 73, status: 'active', checks: { phone: 'passed', identity: 'passed' } };
const lin: AccountState = { age: 30, status: 'active', checks: {} };

describe('capabilitiesOf', () => {
  it('makes a fully verified adult student companion-eligible (小陈 baseline)', () => {
    expect(capabilitiesOf(chen)).toEqual({ social: true, requester: true, companion: true });
  });

  it('requires an adult: age 17 with all four checks passed is not a companion (PR-006)', () => {
    expect(capabilitiesOf({ ...chen, age: 17 }).companion).toBe(false);
    expect(capabilitiesOf({ ...chen, age: ADULT_AGE }).companion).toBe(true);
    expect(ADULT_AGE).toBe(18);
  });

  it('treats a non-integer or missing age as not adult', () => {
    for (const age of [Number.NaN, 18.5, -1, Number.POSITIVE_INFINITY]) {
      expect(capabilitiesOf({ ...chen, age }).companion, String(age)).toBe(false);
    }
  });

  it('removes companion eligibility when any single check is missing, pending or failed (AT-06)', () => {
    for (const check of CHECK_TYPES) {
      const missing = { ...chen.checks };
      delete missing[check];
      expect(capabilitiesOf({ ...chen, checks: missing }).companion, `${check} missing`).toBe(false);
      for (const result of ['pending', 'failed'] as const) {
        const checks = { ...chen.checks, [check]: result };
        expect(capabilitiesOf({ ...chen, checks }).companion, `${check} ${result}`).toBe(false);
      }
    }
  });

  it('makes phone + identity a requester, without companion (王阿姨)', () => {
    expect(capabilitiesOf(wang)).toEqual({ social: true, requester: true, companion: false });
  });

  it('removes requester when phone or identity is not passed', () => {
    expect(capabilitiesOf({ ...wang, checks: { phone: 'passed' } }).requester).toBe(false);
    expect(capabilitiesOf({ ...wang, checks: { phone: 'passed', identity: 'pending' } }).requester).toBe(false);
    expect(capabilitiesOf({ ...wang, checks: { phone: 'failed', identity: 'passed' } }).requester).toBe(false);
  });

  it('does not require adulthood for requester (minor policy stays open, O-08)', () => {
    expect(capabilitiesOf({ ...wang, age: 17 }).requester).toBe(true);
  });

  it('leaves a restricted account social only (PR-035, PR-036)', () => {
    expect(capabilitiesOf({ ...chen, status: 'restricted' })).toEqual({
      social: true,
      requester: false,
      companion: false,
    });
  });

  it('gives an account without checks social capability only (小林)', () => {
    expect(capabilitiesOf(lin)).toEqual({ social: true, requester: false, companion: false });
  });

  it('ignores extra fields a caller might inject', () => {
    const forged = { ...lin, role: 'companion', capabilities: { companion: true } } as AccountState;
    expect(capabilitiesOf(forged)).toEqual({ social: true, requester: false, companion: false });
  });
});

describe('verification guards', () => {
  it('accepts only the four check types', () => {
    for (const c of CHECK_TYPES) expect(isCheckType(c)).toBe(true);
    for (const x of ['email', 'Phone', '', null, undefined, 1, {}]) expect(isCheckType(x)).toBe(false);
  });

  it('accepts only passed / pending / failed', () => {
    for (const r of ['passed', 'pending', 'failed']) expect(isCheckResult(r)).toBe(true);
    for (const x of ['ok', 'PASSED', '', null, true]) expect(isCheckResult(x)).toBe(false);
  });

  it('accepts only active / restricted (no new account states)', () => {
    expect(isAccountStatus('active')).toBe(true);
    expect(isAccountStatus('restricted')).toBe(true);
    for (const x of ['suspended', 'banned', '', null]) expect(isAccountStatus(x)).toBe(false);
  });
});
