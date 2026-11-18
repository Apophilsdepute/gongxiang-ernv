// Maps server status codes to dictionary keys. Never show raw errors (screen map §5).
import { RESET_CONFIRM_WORDS } from '../domain/access.ts';
import type { Locale, MessageKey } from './i18n.ts';

export function canConfirmReset(typed: string, locale: Locale): boolean {
  return typed.trim() === RESET_CONFIRM_WORDS[locale];
}

export function loginErrorKey(status: number): MessageKey {
  switch (status) {
    case 401:
      return 'error.login.wrong';
    case 429:
      return 'error.login.locked';
    case 503:
      return 'error.login.notConfigured';
    case 404:
      return 'error.login.demoOff';
    case 0:
      return 'error.offline';
    default:
      return 'error.login.generic';
  }
}

export function resetErrorKey(status: number): MessageKey {
  switch (status) {
    case 409:
      return 'error.reset.duplicate';
    case 400:
      return 'error.reset.expired';
    case 403:
      return 'error.reset.forbidden';
    case 0:
      return 'error.offline';
    default:
      return 'error.reset.failed';
  }
}

// M02: server codes → text keys. Display only; the server decides every permission.
const AUTH_LABELS = {
  self: 'auth.self',
  fixture_seed: 'auth.fixture_seed',
  demo_simulation: 'auth.demo_simulation',
} as const satisfies Record<string, MessageKey>;

export function authLabelKey(code: string): MessageKey {
  return AUTH_LABELS[code as keyof typeof AUTH_LABELS] ?? 'auth.self';
}

const RESULTS = {
  passed: 'result.passed',
  pending: 'result.pending',
  failed: 'result.failed',
  none: 'result.none',
} as const satisfies Record<string, MessageKey>;

export function checkResultKey(code: string): MessageKey {
  return RESULTS[code as keyof typeof RESULTS] ?? 'result.none';
}

export function relationKey(code: string): MessageKey {
  return code === 'self' ? 'rcp.relation.self' : 'rcp.relation.manager';
}

const OPS_ERRORS = {
  active_manager_exists: 'opsErr.active_manager_exists',
  manager_not_eligible: 'opsErr.manager_not_eligible',
  self_link_not_allowed: 'opsErr.self_link_not_allowed',
  invalid_transition: 'opsErr.invalid_transition',
  confirmation_context_required: 'opsErr.confirmation_context_required',
  not_found: 'opsErr.not_found',
} as const satisfies Record<string, MessageKey>;

export function opsErrorKey(status: number, code: string | undefined): MessageKey {
  if (status === 0) return 'error.offline';
  if (status === 403) return 'error.reset.forbidden';
  return OPS_ERRORS[code as keyof typeof OPS_ERRORS] ?? 'opsErr.generic';
}
