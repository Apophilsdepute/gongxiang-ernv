// Mock verification and derived capabilities (M02; PR-006, 011, 028, 033, 035).
// Every check here is simulated: no real phone, identity or student verification exists.
// Capabilities are derived from stored state on every request; they are never stored,
// cached in a session, or accepted from a client.

export const CHECK_TYPES = ['phone', 'identity', 'student', 'orientation'] as const;
export type CheckType = (typeof CHECK_TYPES)[number];

export const CHECK_RESULTS = ['passed', 'pending', 'failed'] as const;
export type CheckResult = (typeof CHECK_RESULTS)[number];

/** Only two account states exist (approved decision Q4). */
export const ACCOUNT_STATUSES = ['active', 'restricted'] as const;
export type AccountStatus = (typeof ACCOUNT_STATUSES)[number];

/** PR-006: companions are verified ADULT university students. */
export const ADULT_AGE = 18;

/** Trusted server-side state of a login-capable fictional account. */
export type AccountState = {
  /** From the stored persona row, never from client input. */
  age: number;
  status: AccountStatus;
  checks: Partial<Record<CheckType, CheckResult>>;
};

export type Capabilities = { social: boolean; requester: boolean; companion: boolean };

export const isCheckType = (x: unknown): x is CheckType => CHECK_TYPES.includes(x as CheckType);
export const isCheckResult = (x: unknown): x is CheckResult => CHECK_RESULTS.includes(x as CheckResult);
export const isAccountStatus = (x: unknown): x is AccountStatus =>
  ACCOUNT_STATUSES.includes(x as AccountStatus);

/**
 * social: any login-capable account, whatever its status (PR-036; restriction targets
 *   marketplace actions only, PR-035).
 * requester: active + phone + identity passed (PR-011, PR-028).
 * companion: active + adult + phone + identity + student + orientation passed (PR-006, PR-033).
 */
export function capabilitiesOf(s: AccountState): Capabilities {
  const passed = (c: CheckType) => s.checks[c] === 'passed';
  const active = s.status === 'active';
  const adult = Number.isInteger(s.age) && s.age >= ADULT_AGE;
  const requester = active && passed('phone') && passed('identity');
  return {
    social: true,
    requester,
    companion: requester && adult && passed('student') && passed('orientation'),
  };
}
