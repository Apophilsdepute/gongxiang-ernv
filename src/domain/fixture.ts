// Versioned fictional fixtures. Every person, check and authorization is fictional.
// fixture-v1 (M01) is FROZEN: the migration and rollback tests depend on it exactly.
// fixture-v2 (M02) adds mock verification, account status, recipient profiles and
// one seeded family-manager authorization. Field names match the SQLite columns.
// fixture-v3 (M03) = fixture-v2 unchanged + one moderator role grant, five fictional
// orders, their screenings and two open moderation cases (M03_PLAN.md §4, §8.1). FROZEN.
// fixture-v4 (M04) = fixture-v3 unchanged + exactly three vetted published orders (and their
// pass screenings), opaque listing refs for every seeded order and two read-only companion
// profiles with vetted public aliases (M04_PLAN.md §7; OD-M4-2, 3, 8, 13). FROZEN.
// fixture-v5 (M05) = fixture-v4 unchanged + three EMPTY negotiation tables (proposals,
// proposal_revisions, proposal_acceptances). No accepted row and no date changes (OD-M5-13). FROZEN.
// fixture-v6 (M06) = fixture-v5 unchanged + vetted FICTIONAL meeting places (two homes, five public
// venues) and three EMPTY tables (bookings, visit_consents, mock_ledger_entries). No date changes
// (OD-M6-12). Every venue text is marked 虚构/Fictional; public labels never name a person (F2). FROZEN.
// fixture-v7 (M07) = fixture-v6 unchanged + eleven EMPTY visit-lifecycle tables and the single
// demo_clock row (offset 0, high-water 0). No bookings, visits or dates are seeded (OD-M7-13). FROZEN.
// fixture-v8 (M08) = fixture-v7 unchanged + six messaging tables: one opaque member handle per account,
// one pending stranger request (小林 → 小陈) and one accepted conversation (小林 ↔ 王阿姨) with two
// fictional messages (OD-M8-24). No blocks, reads, reports or booking threads are seeded.
import type { BookingRow, ConsentRow, LedgerRow, MeetingPlaceRow } from './booking.ts';
import type { CompanionProfileRow } from './companions.ts';
import type { BlockRow, MemberHandleRow, MessageReportRow, MessageRow, ThreadReadRow, ThreadRow } from './messaging.ts';
import type { AcceptanceRow, ProposalRow, RevisionRow } from './negotiation.ts';
import type {
  ArrivalConsentRow,
  BookingAuthorityRow,
  BookingClosureRow,
  DemoClockRow,
  DisputeRow,
  IncidentRow,
  LateRecordRow,
  NotificationRow,
  PayoutRow,
  SettlementRow,
  VisitRow,
} from './visits.ts';
import type { CaseStatus, ModDecision, OrderStatus, ReasonCode, Role } from './order-rules.ts';
import type { OrderFields } from './orders.ts';
import { type Persona, PERSONAS } from './personas.ts';
import type { AuthStatus } from './recipients.ts';
import { type CaseSeverity, RULES_VERSION, type ScreeningOutcome } from './screening.ts';
import type { AccountStatus, CheckResult, CheckType } from './verification.ts';

export const FIXTURE_V1_VERSION = 'fixture-v1';
export const FIXTURE_V2_VERSION = 'fixture-v2';
export const FIXTURE_V3_VERSION = 'fixture-v3';
export const FIXTURE_V4_VERSION = 'fixture-v4';
export const FIXTURE_V5_VERSION = 'fixture-v5';
export const FIXTURE_V6_VERSION = 'fixture-v6';
export const FIXTURE_V7_VERSION = 'fixture-v7';
export const FIXTURE_V8_VERSION = 'fixture-v8';
/** The current baseline that seeding and reset restore. */
export const FIXTURE_VERSION = FIXTURE_V8_VERSION;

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
  'order_refs',
  'companion_profiles',
  'proposals',
  'proposal_revisions',
  'proposal_acceptances',
  'meeting_places',
  'bookings',
  'visit_consents',
  'mock_ledger_entries',
  'booking_authority',
  'visits',
  'arrival_consents',
  'visit_settlements',
  'mock_payouts',
  'booking_closures',
  'disputes',
  'incidents',
  'visit_late_records',
  'mock_notifications',
  'demo_clock',
  'member_handles',
  'threads',
  'messages',
  'thread_reads',
  'blocks',
  'message_reports',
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
/** Tables that fixture-v4 adds on top of fixture-v3 (M04), parents first. */
export const V4_TABLES = ['order_refs', 'companion_profiles'] as const;
/** Tables that fixture-v5 adds on top of fixture-v4 (M05), parents first. All empty in the fixture. */
export const V5_TABLES = ['proposals', 'proposal_revisions', 'proposal_acceptances'] as const;
/** Tables that fixture-v6 adds on top of fixture-v5 (M06), parents first. Only meeting_places is seeded. */
export const V6_TABLES = ['meeting_places', 'bookings', 'visit_consents', 'mock_ledger_entries'] as const;
/** Tables that fixture-v7 adds on top of fixture-v6 (M07). Only demo_clock is seeded (one row). */
export const V7_TABLES = [
  'booking_authority',
  'visits',
  'arrival_consents',
  'visit_settlements',
  'mock_payouts',
  'booking_closures',
  'disputes',
  'incidents',
  'visit_late_records',
  'mock_notifications',
  'demo_clock',
] as const;
/**
 * Tables that fixture-v8 adds on top of fixture-v7 (M08), parents first. Every M08 index and trigger is
 * defined on one of these tables (M08_BATCH1_REPORT.md §0.2), so dropping them removes every M08 object.
 */
export const V8_TABLES = ['member_handles', 'threads', 'messages', 'thread_reads', 'blocks', 'message_reports'] as const;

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
export type FixtureV3Data = FixtureV2Data & {
  role_grants: RoleGrantRow[];
  orders: OrderRow[];
  order_screenings: OrderScreeningRow[];
  moderation_cases: ModerationCaseRow[];
};
export type OrderRefRow = { order_id: string; ref: string };
/** The fixture-v4 shape (M04). */
export type FixtureV4Data = FixtureV3Data & {
  order_refs: OrderRefRow[];
  companion_profiles: CompanionProfileRow[];
};
/** The fixture-v5 shape (M05). */
export type FixtureV5Data = FixtureV4Data & {
  proposals: ProposalRow[];
  proposal_revisions: RevisionRow[];
  proposal_acceptances: AcceptanceRow[];
};
/** The fixture-v6 shape (M06). */
export type FixtureV6Data = FixtureV5Data & {
  meeting_places: MeetingPlaceRow[];
  bookings: BookingRow[];
  visit_consents: ConsentRow[];
  mock_ledger_entries: LedgerRow[];
};
/** The fixture-v7 shape (M07). */
export type FixtureV7Data = FixtureV6Data & {
  booking_authority: BookingAuthorityRow[];
  visits: VisitRow[];
  arrival_consents: ArrivalConsentRow[];
  visit_settlements: SettlementRow[];
  mock_payouts: PayoutRow[];
  booking_closures: BookingClosureRow[];
  disputes: DisputeRow[];
  incidents: IncidentRow[];
  visit_late_records: LateRecordRow[];
  mock_notifications: NotificationRow[];
  demo_clock: DemoClockRow[];
};
/** The current fixture shape (fixture-v8). */
export type FixtureData = FixtureV7Data & {
  member_handles: MemberHandleRow[];
  threads: ThreadRow[];
  messages: MessageRow[];
  thread_reads: ThreadReadRow[];
  blocks: BlockRow[];
  message_reports: MessageReportRow[];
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
export function fixtureV3(): FixtureV3Data {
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

/** The exactly three published orders fixture-v4 adds (OD-M4-13). Vetted fictional text. */
export const V4_ADDED_ORDER_IDS = ['o-wang-4', 'o-li-3', 'o-wang-5'] as const;

/**
 * Fixed, non-semantic opaque listing refs for every seeded order (OD-M4-3). Runtime orders get
 * `l-` + 16 random hex characters. A ref is not an access token.
 */
export const FIXTURE_ORDER_REFS: Readonly<Record<string, string>> = {
  'o-wang-1': 'l-3c9e1a7b5d20f846',
  'o-wang-2': 'l-8f14b2c6d07e9a35',
  'o-wang-3': 'l-a2d7e05f91c43b68',
  'o-li-1': 'l-5b60f3e8c2a7d194',
  'o-li-2': 'l-e71c4a9d0b36f258',
  'o-wang-4': 'l-1d93b7f0a6e5c842',
  'o-li-3': 'l-c48e2f6a93d1b07e',
  'o-wang-5': 'l-0f7a5d3c8e9b2164',
};

/**
 * fixture-v4 additions (M04_PLAN.md §7). Descriptions, aliases and headlines are vetted:
 * no persona or recipient name, surname, relationship, address, landmark, contact or medical
 * detail. Descriptions are never shown in M04 discovery (OD-M4-4); they are vetted anyway.
 */
function v4AddedOrders(): OrderRow[] {
  return [
    seededOrder({
      id: 'o-wang-4',
      requester_account_id: 'p-wang',
      recipient_id: 'r-wang',
      status: 'published',
      category: 'reading',
      description: '想找年轻人一起读报纸，聊聊每天的新闻。',
      duration_min: 90,
      price_fen: 6000,
      schedule_kind: 'fixed',
      fixed_start: '2026-12-20T10:00',
      place_type: 'public',
      area_code: 'bj-chaoyang',
    }),
    seededOrder({
      id: 'o-li-3',
      requester_account_id: 'p-li-daughter',
      recipient_id: 'r-li',
      status: 'published',
      category: 'park_walk',
      description: '天气好的时候想在公园里慢慢散步，聊聊天。',
      duration_min: 60,
      price_fen: 5000,
      schedule_kind: 'flexible',
      window_from: '2026-12-19',
      window_to: '2026-12-21',
      window_band: 'morning',
      place_type: 'public',
      area_code: 'bj-dongcheng',
    }),
    seededOrder({
      id: 'o-wang-5',
      requester_account_id: 'p-wang',
      recipient_id: 'r-wang',
      status: 'published',
      category: 'smartphone',
      description: '想学用手机拍照，再学会发语音消息。',
      duration_min: 60,
      price_fen: 4000,
      schedule_kind: 'fixed',
      fixed_start: '2026-12-22T14:00',
      place_type: 'public',
      area_code: 'bj-fengtai',
    }),
  ];
}

/** Rows fixture-v4 adds to existing M03 tables (the v3→v4 upgrade inserts exactly these). */
export function v4AddedOrderRows(): { orders: OrderRow[]; order_screenings: OrderScreeningRow[] } {
  return {
    orders: v4AddedOrders(),
    order_screenings: [
      screening('os-wang-4', 'o-wang-4', 'pass', []),
      screening('os-li-3', 'o-li-3', 'pass', []),
      screening('os-wang-5', 'o-wang-5', 'pass', []),
    ],
  };
}

/** Two read-only seeded profiles (OD-M4-8). Opaque ids; public aliases distinct from persona names. */
export function v4CompanionProfiles(): CompanionProfileRow[] {
  return [
    {
      id: 'cp-7e2b9c4f1a08d653',
      persona_id: 'p-chen',
      public_alias: '晨光同学',
      headline: '喜欢陪长辈聊天，也擅长教智能手机的基本用法。',
      activities: JSON.stringify(['smartphone', 'chat', 'reading']),
      rate_fen: 6000,
      rate_unit: 'per_hour',
      availability: JSON.stringify(['weekday_afternoon']),
      service_areas: JSON.stringify(['bj-haidian', 'bj-xicheng']),
      listing_status: 'listed',
      updated_at: FIXTURE_TIME,
    },
    {
      id: 'cp-b40d6a1e93f7c285',
      persona_id: 'p-zhou',
      public_alias: '星河同学',
      headline: '会打麻将和下棋，休息日可以陪长辈去公园散步。',
      activities: JSON.stringify(['mahjong', 'park_walk', 'chat']),
      rate_fen: 5000,
      rate_unit: 'per_hour',
      availability: JSON.stringify(['weekend_morning', 'weekend_afternoon']),
      service_areas: JSON.stringify(['bj-chaoyang', 'bj-dongcheng']),
      listing_status: 'listed',
      updated_at: FIXTURE_TIME,
    },
  ];
}

/** FROZEN fixture-v4 baseline: fixture-v3 unchanged plus the M04 additions. Fresh deep copy. */
export function fixtureV4(): FixtureV4Data {
  const v3 = fixtureV3();
  const added = v4AddedOrderRows();
  const orders = [...v3.orders, ...added.orders];
  return {
    ...v3,
    orders,
    order_screenings: [...v3.order_screenings, ...added.order_screenings],
    order_refs: orders.map((o) => ({ order_id: o.id, ref: FIXTURE_ORDER_REFS[o.id]! })),
    companion_profiles: v4CompanionProfiles(),
  };
}

/** FROZEN fixture-v5 baseline (M05): fixture-v4 unchanged plus three empty negotiation tables. */
export function fixtureV5(): FixtureV5Data {
  return { ...fixtureV4(), proposals: [], proposal_revisions: [], proposal_acceptances: [] };
}

const home = (id: string, recipient_id: string, code: string, area: [string, string], name: string): MeetingPlaceRow => ({
  id,
  kind: 'home',
  recipient_id,
  area_code: null,
  label_public_zh: `【虚构】${area[0]} · 住宅地点 ${code}`,
  label_public_en: `[Fictional] ${area[1]} · Residence ${code}`,
  label_party_zh: `【虚构】${name}家中 · ${area[0]}（住宅地点 ${code}）`,
  label_party_en: `[Fictional] ${name}'s home · ${area[1]} (Residence ${code})`,
  detail_zh: `【虚构·演示】示例社区 · 住宅地点 ${code} · 非真实地址，仅供课堂演示 · 联系方式（虚构）：仅限应用内模拟消息`,
  detail_en: `[Fictional demo] Example community · Residence ${code} · not a real address, classroom demo only · contact (fictional): simulated in-app messages only`,
});
const venue = (id: string, area_code: string, zh: string, en: string, detailZh: string, detailEn: string): MeetingPlaceRow => ({
  id,
  kind: 'public',
  recipient_id: null,
  area_code,
  label_public_zh: zh,
  label_public_en: en,
  label_party_zh: zh,
  label_party_en: en,
  detail_zh: detailZh,
  detail_en: detailEn,
});

/**
 * The vetted fictional venue catalogue (OD-M6-12, OD-M6-14, F2). Home labels for the public
 * (companion) audience carry only the district and a code; the party label adds the recipient's
 * fictional name. D3 details are obviously fictional logistics, never a real-looking address.
 */
export function v6MeetingPlaces(): MeetingPlaceRow[] {
  return [
    home('mp-6a1f0c3d9b2e4801', 'r-wang', 'H1', ['海淀区', 'Haidian'], '王阿姨'),
    home('mp-6a1f0c3d9b2e4802', 'r-li', 'H2', ['西城区', 'Xicheng'], '李奶奶'),
    venue(
      'mp-6a1f0c3d9b2e4811',
      'bj-haidian',
      '【虚构】海淀示例公园 · 南门广场 · 海淀区',
      '[Fictional] Haidian Example Park · South Gate Plaza · Haidian',
      '【虚构·演示】南门广场东侧长椅处见面 · 非真实地点，仅供课堂演示',
      '[Fictional demo] Meet at the benches east of the South Gate Plaza · not a real place, classroom demo only',
    ),
    venue(
      'mp-6a1f0c3d9b2e4812',
      'bj-chaoyang',
      '【虚构】朝阳示例社区活动中心 · 一层大厅 · 朝阳区',
      '[Fictional] Chaoyang Example Community Centre · Ground-floor Hall · Chaoyang',
      '【虚构·演示】一层大厅服务台旁见面 · 非真实地点，仅供课堂演示',
      '[Fictional demo] Meet beside the ground-floor help desk · not a real place, classroom demo only',
    ),
    venue(
      'mp-6a1f0c3d9b2e4813',
      'bj-dongcheng',
      '【虚构】东城示例公园 · 东门广场 · 东城区',
      '[Fictional] Dongcheng Example Park · East Gate Plaza · Dongcheng',
      '【虚构·演示】东门广场左侧长椅处见面 · 非真实地点，仅供课堂演示',
      '[Fictional demo] Meet at the benches left of the East Gate Plaza · not a real place, classroom demo only',
    ),
    venue(
      'mp-6a1f0c3d9b2e4814',
      'bj-fengtai',
      '【虚构】丰台示例图书馆 · 阅览区入口 · 丰台区',
      '[Fictional] Fengtai Example Library · Reading Area Entrance · Fengtai',
      '【虚构·演示】阅览区入口处见面 · 非真实地点，仅供课堂演示',
      '[Fictional demo] Meet at the reading-area entrance · not a real place, classroom demo only',
    ),
    venue(
      'mp-6a1f0c3d9b2e4815',
      'bj-xicheng',
      '【虚构】西城示例茶室 · 大堂 · 西城区',
      '[Fictional] Xicheng Example Tea House · Lobby · Xicheng',
      '【虚构·演示】大堂靠窗座位处见面 · 非真实地点，仅供课堂演示',
      '[Fictional demo] Meet at the window seats in the lobby · not a real place, classroom demo only',
    ),
  ];
}

/** FROZEN fixture-v6 baseline (M06): fixture-v5 unchanged plus the venue catalogue and three empty tables. */
export function fixtureV6(): FixtureV6Data {
  return { ...fixtureV5(), meeting_places: v6MeetingPlaces(), bookings: [], visit_consents: [], mock_ledger_entries: [] };
}

/** The single seeded demo-clock row (OD-M7-5): no offset, no high-water mark. */
export const v7DemoClock = (): DemoClockRow[] => [{ id: 1, offset_ms: 0, high_water_ms: 0 }];

/** FROZEN fixture-v7 baseline (M07): fixture-v6 unchanged plus empty M07 tables and the demo-clock row. */
export function fixtureV7(): FixtureV7Data {
  return {
    ...fixtureV6(),
    booking_authority: [],
    visits: [],
    arrival_consents: [],
    visit_settlements: [],
    mock_payouts: [],
    booking_closures: [],
    disputes: [],
    incidents: [],
    visit_late_records: [],
    mock_notifications: [],
    demo_clock: v7DemoClock(),
  };
}

/** The opaque member handles (OD-M8-10, D1): one per account, never derived from a persona id. */
export const V8_MEMBER_HANDLES: Readonly<Record<string, string>> = {
  'p-wang': 'mb-3a7d1c9e5b0f2486',
  'p-li-daughter': 'mb-9e4b2f6a1d7c0358',
  'p-chen': 'mb-5c0e8a3f7b2d9164',
  'p-zhou': 'mb-d1f6b3a8c4e70259',
  'p-community': 'mb-7b2a9d4e0c6f1835',
  'p-moderator': 'mb-0f8c5e1b9a3d6742',
};

/** The two seeded social threads (OD-M8-24). Members are stored as the canonical pair (lo < hi). */
export const V8_SEED_THREADS = {
  request: 'th-4c9a2e7f1b6d0835',
  conversation: 'th-8e1d5b3a9c7f2064',
} as const;

/** The fixture-v8 messaging seeds (OD-M8-24). Every text is fictional and marked （虚构）. */
export function v8MessagingSeeds(): Pick<FixtureData, 'member_handles' | 'threads' | 'messages' | 'thread_reads' | 'blocks' | 'message_reports'> {
  const t = FIXTURE_TIME;
  return {
    member_handles: Object.entries(V8_MEMBER_HANDLES).map(([account_id, handle]) => ({ account_id, handle })),
    threads: [
      {
        id: V8_SEED_THREADS.request,
        kind: 'social',
        member_lo: 'p-chen',
        member_hi: 'p-community',
        requester_account_id: 'p-community',
        state: 'requested',
        decided_by: null,
        decided_at: null,
        request_seq: 1,
        booking_id: null,
        version: 1,
        created_at: t,
        updated_at: t,
      },
      {
        id: V8_SEED_THREADS.conversation,
        kind: 'social',
        member_lo: 'p-community',
        member_hi: 'p-wang',
        requester_account_id: 'p-community',
        state: 'accepted',
        decided_by: 'p-wang',
        decided_at: t,
        request_seq: 1,
        booking_id: null,
        version: 2,
        created_at: t,
        updated_at: t,
      },
    ],
    messages: [
      {
        id: 'ms-2b7e4a9c1d5f0386',
        thread_id: V8_SEED_THREADS.request,
        seq: 1,
        sender_account_id: 'p-community',
        body: '你好！我在社区看到你会教长辈用智能手机，想请教一下怎么教家里老人视频通话。（虚构）',
        client_msg_id: '6f1c2a8e-3b4d-4e5f-9a0b-1c2d3e4f5a6b',
        created_at: t,
      },
      {
        id: 'ms-9d3f6b1e8a2c4057',
        thread_id: V8_SEED_THREADS.conversation,
        seq: 1,
        sender_account_id: 'p-community',
        body: '王阿姨好，我是社区的小林。周六下午活动室有麻将交流，您有兴趣一起来吗？（虚构）',
        client_msg_id: '0a9b8c7d-6e5f-4a3b-8c2d-1e0f9a8b7c6d',
        created_at: t,
      },
      {
        id: 'ms-5a8c0e2f7b4d9163',
        thread_id: V8_SEED_THREADS.conversation,
        seq: 2,
        sender_account_id: 'p-wang',
        body: '好呀，周六下午我有空，到时候见。（虚构）',
        client_msg_id: '4e5f6a7b-8c9d-4e0f-a1b2-c3d4e5f6a7b8',
        created_at: t,
      },
    ],
    thread_reads: [],
    blocks: [],
    message_reports: [],
  };
}

/** fixture-v8 baseline (M08): fixture-v7 unchanged plus the messaging seeds. */
export function fixtureV8(): FixtureData {
  return { ...fixtureV7(), ...v8MessagingSeeds() };
}
