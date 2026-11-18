// Versioned fictional fixtures. Every person, check and authorization is fictional.
// fixture-v1 (M01) is FROZEN: the migration and rollback tests depend on it exactly.
// fixture-v2 (M02) adds mock verification, account status, recipient profiles and
// one seeded family-manager authorization. Field names match the SQLite columns.
import { type Persona, PERSONAS } from './personas.ts';
import type { AuthStatus } from './recipients.ts';
import type { AccountStatus, CheckResult, CheckType } from './verification.ts';

export const FIXTURE_V1_VERSION = 'fixture-v1';
/** The current baseline that seeding and reset restore. */
export const FIXTURE_VERSION = 'fixture-v2';

/**
 * Every table restored by reset, in insertion order (parents first).
 * A table added later must be listed here or in the store's explicit exclusion list
 * (enforced by a test).
 */
export const FIXTURE_TABLES = [
  'personas',
  'account_status',
  'mock_verifications',
  'recipient_profiles',
  'manager_authorizations',
] as const;
export type FixtureTable = (typeof FIXTURE_TABLES)[number];

/** Tables that fixture-v2 adds on top of fixture-v1 (all except personas). */
export const V2_TABLES = FIXTURE_TABLES.filter((t) => t !== 'personas') as Exclude<FixtureTable, 'personas'>[];

export type AccountStatusRow = { persona_id: string; status: AccountStatus; reason_code: string | null; since: string };
export type MockVerificationRow = {
  persona_id: string;
  check_type: CheckType;
  result: CheckResult;
  decided_at: string;
  evidence_ref_mock: string;
};
export type RecipientProfileRow = { id: string; persona_id: string; self_account_id: string | null; approx_area: string };
export type AuthOrigin = 'fixture_seed' | 'demo_simulation';
export type ManagerAuthorizationRow = {
  id: string;
  recipient_id: string;
  manager_account_id: string;
  status: AuthStatus;
  origin: AuthOrigin;
  created_at: string;
  effective_at: string | null;
  revoked_at: string | null;
};

export type FixtureV1Data = { personas: Persona[] };
export type FixtureData = {
  personas: Persona[];
  account_status: AccountStatusRow[];
  mock_verifications: MockVerificationRow[];
  recipient_profiles: RecipientProfileRow[];
  manager_authorizations: ManagerAuthorizationRow[];
};

/** FROZEN fixture-v1 baseline (M01). Fresh deep copy. */
export function fixtureV1(): FixtureV1Data {
  return { personas: PERSONAS.map((p) => ({ ...p })) };
}

/** Fixed timestamp for every seeded row, so the checksum is deterministic. */
export const FIXTURE_TIME = '2026-11-17T00:00:00.000Z';

const passed = (persona_id: string, checks: CheckType[]): MockVerificationRow[] =>
  checks.map((check_type) => ({
    persona_id,
    check_type,
    result: 'passed',
    decided_at: FIXTURE_TIME,
    evidence_ref_mock: `mock-ev-${persona_id.replace(/^p-/, '')}-${check_type}`,
  }));

const ACCOUNT_IDS = PERSONAS.filter((p) => p.kind === 'account').map((p) => p.id);

/** fixture-v2 baseline (M02 plan §4.4). Fresh deep copy. */
export function fixtureV2(): FixtureData {
  return {
    personas: PERSONAS.map((p) => ({ ...p })),
    account_status: ACCOUNT_IDS.map((persona_id) => ({
      persona_id,
      status: 'active',
      reason_code: null,
      since: FIXTURE_TIME,
    })),
    mock_verifications: [
      ...passed('p-wang', ['phone', 'identity']),
      ...passed('p-li-daughter', ['phone', 'identity']),
      ...passed('p-chen', ['phone', 'identity', 'student', 'orientation']),
      ...passed('p-zhou', ['phone', 'identity', 'student', 'orientation']),
      ...passed('p-moderator', ['phone', 'identity']),
    ],
    recipient_profiles: [
      { id: 'r-li', persona_id: 'p-li-recipient', self_account_id: null, approx_area: '北京' },
      { id: 'r-wang', persona_id: 'p-wang', self_account_id: 'p-wang', approx_area: '北京 · 海淀' },
    ],
    manager_authorizations: [
      {
        id: 'ma-li-1',
        recipient_id: 'r-li',
        manager_account_id: 'p-li-daughter',
        status: 'active',
        origin: 'fixture_seed',
        created_at: FIXTURE_TIME,
        effective_at: FIXTURE_TIME,
        revoked_at: null,
      },
    ],
  };
}
