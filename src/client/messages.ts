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
