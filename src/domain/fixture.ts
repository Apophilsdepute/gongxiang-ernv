// Versioned fictional fixtures. Every person, check and authorization is fictional.
// fixture-v1 (M01) is FROZEN: the migration and rollback tests depend on it exactly.
// fixture-v2 (M02) adds mock verification, account status, recipient profiles and
// one seeded family-manager authorization. Field names match the SQLite columns.
// fixture-v3 (M03) = fixture-v2 unchanged + one moderator role grant, five fictional
// orders, their screenings and two open moderation cases (M03_PLAN.md §4, §8.1).
import type { CaseStatus, ModDecision, OrderStatus, ReasonCode, Role } from './order-rules.ts';
import type { OrderFields } from './orders.ts';
import { type Persona, PERSONAS } from './personas.ts';
import type { AuthStatus } from './recipients.ts';
import { type CaseSeverity, RULES_VERSION, type ScreeningOutcome } from './screening.ts';
import type { AccountStatus, CheckResult, CheckType } from './verification.ts';

export const FIXTURE_V1_VERSION = 'fixture-v1';
export const FIXTURE_V2_VERSION = 'fixture-v2';
/** The current baseline that seeding and reset restore. */
export const FIXTURE_VERSION = 'fixture-v3';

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
  'role_grants',
  'orders',
  'order_screenings',
  'moderation_cases',
] as const;
export type FixtureTable = (typeof FIXTURE_TABLES)[number];

/** Tables that fixture-v2 adds on top of fixture-v1 (M02). Same type as in M02. */
export const V2_TABLES: ('account_status' | 'mock_verifications' | 'recipient_profiles' | 'manager_authorizations')[] = [
  'account_status',
  'mock_verifications',
  'recipient_profiles',
  'manager_authorizations',
];
/** Tables that fixture-v3 adds on top of fixture-v2 (M03), parents first. */
export const V3_TABLES = ['role_grants', 'orders', 'order_screenings', 'moderation_cases'] as const;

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

export type RoleGrantRow = { persona_id: string; role: Role; origin: 'fixture_seed'; granted_at: string };
export type OrderRow = OrderFields & {
  id: string;
  requester_account_id: string;
  recipient_id: string;
  status: OrderStatus;
  revision: number;
  created_at: string;
  updated_at: string;
  submitted_at: string | null;
};
export type OrderScreeningRow = {
  id: string;
  order_id: string;
  order_revision: number;
  rules_version: string;
  outcome: ScreeningOutcome;
  /** JSON array of rule ids only (never text). */
  rule_ids: string;
  screened_at: string;
};
export type ModerationCaseRow = {
  id: string;
  order_id: string;
  order_revision: number;
  screening_id: string;
  severity: CaseSeverity;
  status: CaseStatus;
  decision: ModDecision | null;
  reason_code: ReasonCode | null;
  decided_by: string | null;
  decided_at: string | null;
};

export type FixtureV1Data = { personas: Persona[] };
export type FixtureV2Data = {
  personas: Persona[];
  account_status: AccountStatusRow[];
  mock_verifications: MockVerificationRow[];
  recipient_profiles: RecipientProfileRow[];
  manager_authorizations: ManagerAuthorizationRow[];
};
export type FixtureData = FixtureV2Data & {
  role_grants: RoleGrantRow[];
  orders: OrderRow[];
  order_screenings: OrderScreeningRow[];
  moderation_cases: ModerationCaseRow[];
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

/** fixture-v2 baseline (M02 plan §4.4). FROZEN. Fresh deep copy. */
export function fixtureV2(): FixtureV2Data {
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

/** A seeded order row, with keys in the orders table's column order (dump comparisons). */
const seededOrder = (
  o: Pick<OrderRow, 'id' | 'requester_account_id' | 'recipient_id' | 'status'> & Partial<OrderFields>,
): OrderRow => ({
  id: o.id,
  requester_account_id: o.requester_account_id,
  recipient_id: o.recipient_id,
  status: o.status,
  revision: 1,
  category: o.category ?? 'chat',
  description: o.description ?? '',
  duration_min: o.duration_min ?? null,
  price_fen: o.price_fen ?? null,
  schedule_kind: o.schedule_kind ?? null,
  fixed_start: o.fixed_start ?? null,
  window_from: o.window_from ?? null,
  window_to: o.window_to ?? null,
  window_band: o.window_band ?? null,
  place_type: o.place_type ?? null,
  city_code: 'beijing',
  area_code: o.area_code ?? null,
  created_at: FIXTURE_TIME,
  updated_at: FIXTURE_TIME,
  submitted_at: o.status === 'draft' ? null : FIXTURE_TIME,
});

const screening = (id: string, order_id: string, outcome: ScreeningOutcome, rule_ids: string[]): OrderScreeningRow => ({
  id,
  order_id,
  order_revision: 1,
  rules_version: RULES_VERSION,
  outcome,
  rule_ids: JSON.stringify(rule_ids),
  screened_at: FIXTURE_TIME,
});

const openCase = (id: string, order_id: string, screening_id: string, severity: CaseSeverity): ModerationCaseRow => ({
  id,
  order_id,
  order_revision: 1,
  screening_id,
  severity,
  status: 'open',
  decision: null,
  reason_code: null,
  decided_by: null,
  decided_at: null,
});

/**
 * fixture-v3 baseline (M03_PLAN.md §4, §8.1). fixture-v2 unchanged, plus fictional orders.
 * Schedule constants are the owner-approved OD-11 values (presentation 2026-12-17, Beijing).
 * Fresh deep copy.
 */
export function fixtureV3(): FixtureData {
  return {
    ...fixtureV2(),
    role_grants: [{ persona_id: 'p-moderator', role: 'moderator', origin: 'fixture_seed', granted_at: FIXTURE_TIME }],
    orders: [
      seededOrder({
        id: 'o-wang-1',
        requester_account_id: 'p-wang',
        recipient_id: 'r-wang',
        status: 'published',
        category: 'mahjong',
        description: '想找年轻人周六上午一起打麻将，聊聊天。',
        duration_min: 120,
        price_fen: 8000,
        schedule_kind: 'fixed',
        fixed_start: '2026-12-19T10:00',
        place_type: 'public',
        area_code: 'bj-haidian',
      }),
      seededOrder({
        id: 'o-wang-2',
        requester_account_id: 'p-wang',
        recipient_id: 'r-wang',
        status: 'draft',
        category: 'smartphone',
        description: '想学用手机和孙子视频通话。',
      }),
      seededOrder({
        id: 'o-wang-3',
        requester_account_id: 'p-wang',
        recipient_id: 'r-wang',
        status: 'held',
        category: 'errand',
        description: '周一下午陪我去菜市场买菜，路程不远。',
        duration_min: 60,
        price_fen: 5000,
        schedule_kind: 'fixed',
        fixed_start: '2026-12-21T15:00',
        place_type: 'public',
        area_code: 'bj-haidian',
      }),
      seededOrder({
        id: 'o-li-1',
        requester_account_id: 'p-li-daughter',
        recipient_id: 'r-li',
        status: 'published',
        category: 'chat',
        description: '妈妈喜欢聊老北京的故事，希望有人下午来家里陪她聊天。',
        duration_min: 90,
        price_fen: 6000,
        schedule_kind: 'flexible',
        window_from: '2026-12-20',
        window_to: '2026-12-22',
        window_band: 'afternoon',
        place_type: 'home',
        area_code: 'bj-xicheng',
      }),
      seededOrder({
        id: 'o-li-2',
        requester_account_id: 'p-li-daughter',
        recipient_id: 'r-li',
        status: 'held',
        category: 'chat',
        description: '希望帮忙喂药，并搀扶上下床。',
        duration_min: 120,
        price_fen: 10000,
        schedule_kind: 'flexible',
        window_from: '2026-12-22',
        window_to: '2026-12-22',
        window_band: 'afternoon',
        place_type: 'home',
        area_code: 'bj-xicheng',
      }),
    ],
    order_screenings: [
      screening('os-wang-1', 'o-wang-1', 'pass', []),
      screening('os-wang-3', 'o-wang-3', 'hold_review', ['R-CATEGORY-REVIEW']),
      screening('os-li-1', 'o-li-1', 'pass', []),
      screening('os-li-2', 'o-li-2', 'hold_prohibited', ['R-MED', 'R-LIFT']),
    ],
    moderation_cases: [
      openCase('mc-wang-3', 'o-wang-3', 'os-wang-3', 'review'),
      openCase('mc-li-2', 'o-li-2', 'os-li-2', 'prohibited'),
    ],
  };
}
