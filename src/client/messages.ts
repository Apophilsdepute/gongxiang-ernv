// Maps server status codes to dictionary keys. Never show raw errors (screen map §5).
import { RESET_CONFIRM_WORDS } from '../domain/access.ts';
import { dictionaries, type Locale, type MessageKey, type T } from './i18n.ts';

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

// M03 (T6): the API returns stable codes (statuses, categories, areas, rule ids, severities,
// reason codes, error codes); the client maps them to zh/en text here. An unknown code gets a
// neutral "unknown (code)" label instead of a wrong explanation.
const CODE_KINDS = {
  orderStatus: 'code.unknown',
  category: 'code.unknown',
  area: 'code.unknown',
  city: 'code.unknown',
  place: 'code.unknown',
  schedule: 'code.unknown',
  band: 'code.unknown',
  outcome: 'code.unknown',
  rule: 'rule.unknown',
  mstate: 'code.unknown',
  severity: 'code.unknown',
  reason: 'reason.unknown',
  'mod.caseStatus': 'code.unknown',
  'mod.relation': 'code.unknown',
  // M04 (T5)
  avail: 'code.unknown',
  listingStatus: 'code.unknown',
  mapArea: 'code.unknown',
} as const satisfies Record<string, MessageKey>;
export type CodeKind = keyof typeof CODE_KINDS;

/** Translated label for an API code, or a neutral fallback that shows the code. */
export function codeLabel(t: T, kind: CodeKind, code: string | null | undefined): string {
  const key = `${kind}.${code ?? ''}`;
  return Object.hasOwn(dictionaries['zh-CN'], key) ? t(key as MessageKey) : t(CODE_KINDS[kind], { code: String(code ?? '') });
}

/** Form fields the API may name in an error, and their labels. */
const FIELD_LABELS = {
  recipientId: 'form.recipient',
  category: 'form.category',
  description: 'form.description',
  duration_min: 'form.duration',
  price_fen: 'form.price',
  schedule_kind: 'form.scheduleKind',
  fixed_start: 'form.startTime',
  window_from: 'form.windowFrom',
  window_to: 'form.windowTo',
  window_band: 'form.band',
  place_type: 'form.place',
  area_code: 'form.area',
} as const satisfies Record<string, MessageKey>;

const ERROR_KEYS = {
  incomplete_order: 'form.err.incomplete',
  invalid_field: 'form.err.invalid',
  schedule_out_of_range: 'form.err.schedule',
  contact_info_not_allowed: 'form.err.contact',
  stale_revision: 'form.err.stale',
  invalid_transition: 'form.err.transition',
  requester_not_eligible: 'form.err.notEligible',
  payload_too_large: 'form.err.tooLarge',
  prohibited_not_approvable: 'mod.err.prohibited',
  case_not_open: 'mod.err.notOpen',
  conflict_of_interest: 'mod.err.conflict',
  invalid_reason: 'mod.err.reason',
  not_moderator: 'mod.denied.title',
  not_found: 'order.denied.title',
  no_persona: 'orders.noPersona',
} as const satisfies Record<string, MessageKey>;

/**
 * Human-readable message for an API failure, plus the form field it concerns (if any).
 * Never shows raw server text; unknown codes fall back to a generic "nothing changed".
 */
export function apiErrorMessage(
  t: T,
  status: number,
  data: unknown,
): { message: string; field: keyof typeof FIELD_LABELS | null } {
  if (status === 0) return { message: t('error.offline'), field: null };
  const body = (typeof data === 'object' && data !== null ? data : {}) as { error?: unknown; field?: unknown };
  const code = typeof body.error === 'string' ? body.error : '';
  const field = typeof body.field === 'string' && Object.hasOwn(FIELD_LABELS, body.field) ? (body.field as keyof typeof FIELD_LABELS) : null;
  const key: MessageKey =
    Object.hasOwn(ERROR_KEYS, code) ? ERROR_KEYS[code as keyof typeof ERROR_KEYS]
    : status === 401 ? 'orders.noPersona'
    : status === 404 ? 'order.denied.title'
    : status === 413 ? 'form.err.tooLarge'
    : 'form.err.generic';
  if ((key === 'form.err.invalid' || key === 'form.err.incomplete') && field === null) {
    return { message: t('form.err.generic'), field: null };
  }
  return { message: t(key, { field: field ? t(FIELD_LABELS[field]) : '' }), field };
}

// ---- M08 Batch 3: messaging ------------------------------------------------------------------------------

/**
 * Neutral copy for a messaging refusal. Only facts about the caller's OWN action are distinguished; a block,
 * decline or restriction of anyone else is never revealed (every other code maps to the generic copy).
 */
export function messagingErrorKey(status: number, code: unknown): MessageKey {
  if (status === 0) return 'error.offline';
  switch (code) {
    case 'rate_limited':
      return 'error.msg.rate';
    case 'report_exists':
      return 'error.msg.reportExists';
    case 'request_pending':
      return 'error.msg.requestPending';
    case 'conversation_exists':
      return 'error.msg.conversationExists';
    case 'incoming_request_pending':
      return 'error.msg.incomingPending';
    case 'incoming_request_declined_by_you':
      return 'error.msg.declinedByYou';
    case 'blocked_by_you':
      return 'error.msg.blockedByYou';
    case 'too_many_pending_requests':
      return 'error.msg.tooMany';
    case 'account_restricted':
      return 'error.msg.restricted';
    case 'invalid_body':
      return 'conv.tooLong';
    case 'not_found':
      return 'conv.unavailable';
    default:
      return 'error.msg.generic';
  }
}

/** The viewer-visible read-only reason, or the neutral fallback for anything unknown. */
export function readOnlyKey(reason: string | null): MessageKey {
  switch (reason) {
    case 'request_not_accepted':
    case 'send_not_allowed':
    case 'account_restricted':
    case 'pending_stale':
    case 'booking_ended':
    case 'booking_closed':
    case 'under_review':
      return `reason.${reason}` as MessageKey;
    default:
      return 'reason.send_not_allowed';
  }
}

/** Role label for a booking message sender (never a name); unknown labels fall back neutrally. */
export function roleKey(label: string): MessageKey {
  return (['companion', 'recipient', 'requester_self', 'family_manager', 'member'] as const).includes(label as 'member') ? (`role.${label}` as MessageKey) : 'role.participant';
}
