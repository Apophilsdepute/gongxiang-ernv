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
// fixture-v9 (M09) = fixture-v8 unchanged + fifteen community tables: the synthetic media catalogue, three
// simulated media authorizations (one revoked, with its takedown and withdrawn post), nine posts (two held
// for W4, one deleted), comments, likes, follows, one open report and social notices (M09_PLAN.md §E.2).
// fixture-v10 (M10) = fixture-v9 unchanged + the second fictional moderator (persona, active status, phone and
// identity checks, moderator grant, member handle; OD-M10-21) + thirteen EMPTY M10 tables (M10_PLAN.md §E.1,
// §E.2, §Q; OD-M10-22: no seeded reviews, plans, signals or enforcement rows).
import type { BookingRow, ConsentRow, LedgerRow, MeetingPlaceRow } from './booking.ts';
import type { CompanionProfileRow } from './companions.ts';
import type {
  CommunityPostRow,
  ContentDecisionRow,
  ContentReportRow,
  MemberFollowRow,
  PostCommentRow,
  PostLikeRow,
  PostMediaRow,
  PostRevisionRow,
} from './community.ts';
import { COMMUNITY_SCREENING_VERSION } from './community-screening.ts';
import {
  type MediaAssetRow,
  type MediaAssetSubjectRow,
  type MediaAuthorizationAssetRow,
  type MediaAuthorizationRow,
  type MediaTakedownRow,
  MOCK_EVIDENCE_LABEL,
  VISIBILITY_SCOPE,
} from './media-auth.ts';
import { catalogRows } from './media-catalog.ts';
import type { NoticeReadRow, SocialNotificationRow } from './notification-center.ts';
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
import type { AccountNoticeRow, AppealRow, EnforcementActionRow, EnforcementLiftRow, EnforcementReviewRow, RiskSignalRow } from './enforcement.ts';
import { type Persona, PERSONAS_BASE, V10_PERSONAS } from './personas.ts';
import type { FavoriteRow, RebookLinkRow, RecurringInstanceRow, RecurringPlanRow } from './repeat.ts';
import type { BookingReviewRow, ReviewDecisionRow, ReviewReportRow } from './reviews.ts';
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
export const FIXTURE_V9_VERSION = 'fixture-v9';
export const FIXTURE_V10_VERSION = 'fixture-v10';
export const FIXTURE_V11_VERSION = 'fixture-v11';
/** The current baseline that seeding and reset restore. */
export const FIXTURE_VERSION = FIXTURE_V11_VERSION;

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
  'media_assets',
  'media_asset_subjects',
  'media_authorizations',
  'media_authorization_assets',
  'community_posts',
  'post_revisions',
  'post_media',
  'post_comments',
  'post_likes',
  'member_follows',
  'content_reports',
  'content_decisions',
  'media_takedowns',
  'social_notifications',
  'notice_reads',
  'favorites',
  'rebook_links',
  'recurring_plans',
  'recurring_instances',
  'booking_reviews',
  'review_decisions',
  'review_reports',
  'risk_signals',
  'enforcement_actions',
  'enforcement_reviews',
  'appeals',
  'enforcement_lifts',
  'account_notices',
  'rw_policy',
  'rw_journal',
  'rw_coupons',
  'rw_entitlements',
  'rw_equipped',
  'rw_settings',
  'rw_reads',
  'rw_referral_codes',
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
/**
 * Tables that fixture-v9 adds on top of fixture-v8 (M09), parents first. Every M09 index and trigger is
 * defined on one of these tables, so dropping them removes every M09 object.
 */
export const V9_TABLES = [
  'media_assets',
  'media_asset_subjects',
  'media_authorizations',
  'media_authorization_assets',
  'community_posts',
  'post_revisions',
  'post_media',
  'post_comments',
  'post_likes',
  'member_follows',
  'content_reports',
  'content_decisions',
  'media_takedowns',
  'social_notifications',
  'notice_reads',
] as const;
/**
 * Tables that fixture-v10 adds on top of fixture-v9 (M10), parents first. Every M10 index and trigger is
 * defined on one of these tables, so dropping them removes every M10 object.
 */
export const V10_TABLES = [
  'favorites',
  'rebook_links',
  'recurring_plans',
  'recurring_instances',
  'booking_reviews',
  'review_decisions',
  'review_reports',
  'risk_signals',
  'enforcement_actions',
  'enforcement_reviews',
  'appeals',
  'enforcement_lifts',
  'account_notices',
] as const;
/** RW-B1 (fixture-v11): the eight rewards tables, parents first. Every rewards object is defined on one of them. */
export const V11_TABLES = [
  'rw_policy',
  'rw_journal',
  'rw_coupons',
  'rw_entitlements',
  'rw_equipped',
  'rw_settings',
  'rw_reads',
  'rw_referral_codes',
] as const;
export type RwPolicyRow = {
  version: number;
  effective_at: string;
  /** Activation watermark (RW_B1_T0.md §3.2): a source row is post-activation iff its rowid exceeds the mark. */
  post_rowid_mark: number;
  comment_rowid_mark: number;
  settlement_rowid_mark: number;
  created_at: string;
};
/** Earlier tables that fixture-v10 extends with counted rows (the second moderator; §E.3 step 6). */
export const V10_EXTENDED_TABLES = ['personas', 'account_status', 'mock_verifications', 'role_grants', 'member_handles'] as const;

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
/** The fixture-v8 shape (M08). */
export type FixtureV8Data = FixtureV7Data & {
  member_handles: MemberHandleRow[];
  threads: ThreadRow[];
  messages: MessageRow[];
  thread_reads: ThreadReadRow[];
  blocks: BlockRow[];
  message_reports: MessageReportRow[];
};
/** The fixture-v9 shape (M09). */
export type FixtureV9Data = FixtureV8Data & {
  media_assets: MediaAssetRow[];
  media_asset_subjects: MediaAssetSubjectRow[];
  media_authorizations: MediaAuthorizationRow[];
  media_authorization_assets: MediaAuthorizationAssetRow[];
  community_posts: CommunityPostRow[];
  post_revisions: PostRevisionRow[];
  post_media: PostMediaRow[];
  post_comments: PostCommentRow[];
  post_likes: PostLikeRow[];
  member_follows: MemberFollowRow[];
  content_reports: ContentReportRow[];
  content_decisions: ContentDecisionRow[];
  media_takedowns: MediaTakedownRow[];
  social_notifications: SocialNotificationRow[];
  notice_reads: NoticeReadRow[];
};
/** The current fixture shape (fixture-v10). */
export type FixtureData = FixtureV9Data & {
  favorites: FavoriteRow[];
  rebook_links: RebookLinkRow[];
  recurring_plans: RecurringPlanRow[];
  recurring_instances: RecurringInstanceRow[];
  booking_reviews: BookingReviewRow[];
  review_decisions: ReviewDecisionRow[];
  review_reports: ReviewReportRow[];
  risk_signals: RiskSignalRow[];
  enforcement_actions: EnforcementActionRow[];
  enforcement_reviews: EnforcementReviewRow[];
  appeals: AppealRow[];
  enforcement_lifts: EnforcementLiftRow[];
  account_notices: AccountNoticeRow[];
};

/** FROZEN fixture-v1 baseline (M01). Fresh deep copy. */
export function fixtureV1(): FixtureV1Data {
  return { personas: PERSONAS_BASE.map((p) => ({ ...p })) };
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

const ACCOUNT_IDS = PERSONAS_BASE.filter((p) => p.kind === 'account').map((p) => p.id);

/** fixture-v2 baseline (M02 plan §4.4). FROZEN. Fresh deep copy. */
export function fixtureV2(): FixtureV2Data {
  return {
    personas: PERSONAS_BASE.map((p) => ({ ...p })),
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
export function v8MessagingSeeds(): Pick<FixtureV8Data, 'member_handles' | 'threads' | 'messages' | 'thread_reads' | 'blocks' | 'message_reports'> {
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

/** fixture-v8 baseline (M08): fixture-v7 unchanged plus the messaging seeds. Shape unchanged (FROZEN). */
export function fixtureV8(): FixtureV8Data {
  return { ...fixtureV7(), ...v8MessagingSeeds() };
}

/** Seeded M09 ids (M09_PLAN.md §E.2). Fixed, so the fixture checksum is deterministic. */
export const V9_SEED = {
  assets: {
    wangPark: 'ma-1a2b3c4d5e6f7081',
    wangMahjong: 'ma-2b3c4d5e6f708192',
    liTea: 'ma-3c4d5e6f708192a3',
    liGarden: 'ma-4d5e6f708192a3b4',
    lake: 'ma-5e6f708192a3b4c5',
    cooking: 'ma-6f708192a3b4c5d6',
    /** Final release authorization: the AI-generated cooking-class photograph, a new asset (not a swap of `cooking`). */
    cookingPhoto: 'ma-b4c5d6e7f8091a2b',
  },
  auths: { wangToChen: 'pa-0b1c2d3e4f506172', liToChen: 'pa-1c2d3e4f50617283', wangToLinRevoked: 'pa-2d3e4f5061728394' },
  posts: {
    wangMahjong: 'po-0a1b2c3d4e5f6071',
    chenPark: 'po-1b2c3d4e5f607182',
    chenTea: 'po-2c3d4e5f60718293',
    linScenery: 'po-3d4e5f60718293a4',
    linCooking: 'po-4e5f60718293a4b5',
    heldPrivate: 'po-5f60718293a4b5c6',
    heldBenign: 'po-60718293a4b5c6d7',
    linWithdrawn: 'po-718293a4b5c6d7e8',
    zhouDeleted: 'po-8293a4b5c6d7e8f9',
  },
  comments: {
    chenOnWang: 'co-0c1d2e3f40516273',
    wangReply: 'co-1d2e3f4051627384',
    linOnChenPark: 'co-2e3f405162738495',
    zhouHeld: 'co-3f40516273849506',
    liOnChenTea: 'co-40516273849506a7',
  },
  report: 'cr-5162738495a6b7c8',
  takedown: 'tk-62738495a6b7c8d9',
} as const;

/** The fixture-v9 community seeds (M09_PLAN.md §E.2; OD-M9-28). Every text is fictional and marked （虚构）. */
export function v9CommunitySeeds(): Pick<FixtureData, (typeof V9_TABLES)[number]> {
  const at = (day: number, hour: number) => `2026-11-${String(day).padStart(2, '0')}T${String(hour).padStart(2, '0')}:00:00.000Z`;
  const A = V9_SEED.assets;
  const P = V9_SEED.posts;
  const C = V9_SEED.comments;
  const revokedAt = at(21, 9);
  const post = (id: string, author: string, n: number, extra: Partial<CommunityPostRow> = {}): CommunityPostRow => ({
    id,
    author_account_id: author,
    status: 'visible',
    media_withdrawn_at: null,
    version: 1,
    current_rev: 1,
    client_id: `0${n}000000-0000-4000-8000-00000000000${n}`,
    created_at: at(20, n),
    published_at: at(20, n),
    updated_at: at(20, n),
    ...extra,
  });
  const rev = (post_id: string, n: number, body: string, rule_ids: string[] = [], media_count = 0): PostRevisionRow => ({
    post_id,
    rev: 1,
    body,
    outcome: rule_ids.length === 0 ? 'pass' : 'hold_review',
    rule_ids: JSON.stringify(rule_ids),
    rules_version: COMMUNITY_SCREENING_VERSION,
    media_count,
    created_at: at(20, n),
  });
  const comment = (id: string, post_id: string, author: string, n: number, body: string, parent_id: string | null = null, rule_ids: string[] = []): PostCommentRow => ({
    id,
    post_id,
    parent_id,
    author_account_id: author,
    body,
    status: rule_ids.length === 0 ? 'visible' : 'held_review',
    version: 1,
    outcome: rule_ids.length === 0 ? 'pass' : 'hold_review',
    rule_ids: JSON.stringify(rule_ids),
    rules_version: COMMUNITY_SCREENING_VERSION,
    client_id: `1${n}000000-0000-4000-8000-00000000000${n}`,
    created_at: at(20, 12 + n),
    updated_at: at(20, 12 + n),
  });
  const auth = (id: string, recipient_id: string, publisher: string, n: number, extra: Partial<MediaAuthorizationRow>): MediaAuthorizationRow => ({
    id,
    recipient_id,
    publisher_account_id: publisher,
    kinds: '["photo"]',
    visibility_scope: VISIBILITY_SCOPE,
    media_scope: 'selected',
    asset_count: 1,
    status: 'active',
    granted_via: 'recipient_self',
    grantor_account_id: 'p-wang',
    client_id: `2${n}000000-0000-4000-8000-00000000000${n}`,
    revoked_via: null,
    revoked_by_account_id: null,
    granted_at: at(19, n),
    revoked_at: null,
    version: 1,
    mock_evidence: MOCK_EVIDENCE_LABEL,
    ...extra,
  });
  const notice = (n: number, recipient: string, kind: SocialNotificationRow['kind'], actor: string | null, post_id: string | null, comment_id: string | null, dedup_key: string, read: boolean): SocialNotificationRow => ({
    id: `sn-${String(n).padStart(2, '0')}a1b2c3d4e5f607`,
    recipient_account_id: recipient,
    kind,
    actor_account_id: actor,
    post_id,
    comment_id,
    dedup_key,
    created_at: at(22, n),
    read_at: read ? at(23, n) : null,
  });
  return {
    ...catalogRows(),
    media_authorizations: [
      auth(V9_SEED.auths.wangToChen, 'r-wang', 'p-chen', 1, {}),
      auth(V9_SEED.auths.liToChen, 'r-li', 'p-chen', 2, { media_scope: 'all_depicting_at_grant', asset_count: 2, granted_via: 'ops_simulated_recipient', grantor_account_id: null }),
      auth(V9_SEED.auths.wangToLinRevoked, 'r-wang', 'p-community', 3, {
        status: 'revoked',
        revoked_via: 'recipient_self',
        revoked_by_account_id: 'p-wang',
        revoked_at: revokedAt,
        version: 2,
      }),
    ],
    media_authorization_assets: [
      { authorization_id: V9_SEED.auths.wangToChen, asset_id: A.wangPark },
      { authorization_id: V9_SEED.auths.liToChen, asset_id: A.liTea },
      { authorization_id: V9_SEED.auths.liToChen, asset_id: A.liGarden },
      { authorization_id: V9_SEED.auths.wangToLinRevoked, asset_id: A.wangMahjong },
    ],
    community_posts: [
      post(P.wangMahjong, 'p-wang', 1),
      post(P.chenPark, 'p-chen', 2),
      post(P.chenTea, 'p-chen', 3),
      post(P.linScenery, 'p-community', 4),
      post(P.linCooking, 'p-community', 5),
      post(P.heldPrivate, 'p-zhou', 6, { status: 'held_review' }),
      post(P.heldBenign, 'p-li-daughter', 7, { status: 'held_review' }),
      post(P.linWithdrawn, 'p-community', 8, { media_withdrawn_at: revokedAt, version: 2, updated_at: revokedAt }),
      post(P.zhouDeleted, 'p-zhou', 9, { status: 'deleted', version: 2, updated_at: at(21, 10) }),
    ],
    post_revisions: [
      rev(P.wangMahjong, 1, '周六下午在活动室打了一场麻将，认识了两位新朋友，很开心！（虚构）'),
      rev(P.chenPark, 2, '今天陪王阿姨在公园散步，她给我讲了很多老北京的故事。（虚构）', [], 1),
      rev(P.chenTea, 3, '和李奶奶一起喝茶聊天，学会了泡茉莉花茶。（虚构）', [], 1),
      rev(P.linScenery, 4, '周末去湖边走了走，秋天的风景真好看。（虚构）', [], 1),
      rev(P.linCooking, 5, '参加了社区烹饪课，做了两道家常菜。（虚构）', [], 1),
      rev(P.heldPrivate, 6, '有需要的可以联系我：13812345678，住在幸福路18号3单元502室。（虚构）', ['R-PRIVATE-PHONE', 'R-PRIVATE-ADDRESS']),
      rev(P.heldBenign, 7, '周六下午虚构社区活动中心2号楼活动室有书法交流，欢迎大家来。（虚构）', ['R-PRIVATE-ADDRESS']),
      rev(P.linWithdrawn, 8, '和王阿姨在活动室打麻将的照片。（虚构）', [], 1),
      rev(P.zhouDeleted, 9, '这是一条已删除的帖子。（虚构）'),
    ],
    post_media: [
      { post_id: P.chenPark, rev: 1, position: 0, asset_id: A.wangPark },
      { post_id: P.chenTea, rev: 1, position: 0, asset_id: A.liTea },
      { post_id: P.linScenery, rev: 1, position: 0, asset_id: A.lake },
      { post_id: P.linCooking, rev: 1, position: 0, asset_id: A.cookingPhoto },
      { post_id: P.linWithdrawn, rev: 1, position: 0, asset_id: A.wangMahjong },
    ],
    post_comments: [
      comment(C.chenOnWang, P.wangMahjong, 'p-chen', 1, '王阿姨的麻将故事真有意思！（虚构）'),
      comment(C.wangReply, P.wangMahjong, 'p-wang', 2, '谢谢小陈，下次一起来玩。（虚构）', C.chenOnWang),
      comment(C.linOnChenPark, P.chenPark, 'p-community', 3, '公园的秋天真美。（虚构）'),
      comment(C.zhouHeld, P.linScenery, 'p-zhou', 4, '可以加微信交流摄影吗？（虚构）', null, ['R-CONTACT-OFFPLATFORM']),
      comment(C.liOnChenTea, P.chenTea, 'p-li-daughter', 5, '谢谢小陈陪我妈妈喝茶。（虚构）'),
    ],
    post_likes: [
      { post_id: P.wangMahjong, account_id: 'p-chen', active: 1, updated_at: at(21, 1) },
      { post_id: P.wangMahjong, account_id: 'p-community', active: 1, updated_at: at(21, 2) },
      { post_id: P.chenPark, account_id: 'p-wang', active: 1, updated_at: at(21, 3) },
      { post_id: P.chenTea, account_id: 'p-li-daughter', active: 1, updated_at: at(21, 4) },
      { post_id: P.linScenery, account_id: 'p-chen', active: 1, updated_at: at(21, 5) },
      { post_id: P.linCooking, account_id: 'p-wang', active: 0, updated_at: at(21, 6) },
    ],
    member_follows: [
      { follower_id: 'p-community', followee_id: 'p-chen', active: 1, updated_at: at(21, 1) },
      { follower_id: 'p-chen', followee_id: 'p-wang', active: 1, updated_at: at(21, 2) },
      { follower_id: 'p-wang', followee_id: 'p-chen', active: 1, updated_at: at(21, 3) },
      { follower_id: 'p-zhou', followee_id: 'p-community', active: 1, updated_at: at(21, 4) },
    ],
    content_reports: [
      {
        id: V9_SEED.report,
        target_post_id: null,
        target_comment_id: C.linOnChenPark,
        reporter_account_id: 'p-wang',
        category: 'spam',
        status: 'open',
        client_id: '30000000-0000-4000-8000-000000000001',
        created_at: at(21, 11),
        closed_at: null,
        closed_by: null,
        outcome: null,
      },
    ],
    content_decisions: [],
    media_takedowns: [
      { id: V9_SEED.takedown, authorization_id: V9_SEED.auths.wangToLinRevoked, post_id: P.linWithdrawn, status_at_takedown: 'visible', created_at: revokedAt },
    ],
    social_notifications: [
      notice(1, 'p-wang', 'post_liked', 'p-chen', P.wangMahjong, null, `like:${P.wangMahjong}:p-chen`, true),
      notice(2, 'p-wang', 'post_liked', 'p-community', P.wangMahjong, null, `like:${P.wangMahjong}:p-community`, false),
      notice(3, 'p-wang', 'post_commented', 'p-chen', P.wangMahjong, C.chenOnWang, `comment:${C.chenOnWang}`, true),
      notice(4, 'p-chen', 'comment_replied', 'p-wang', P.wangMahjong, C.wangReply, `reply:${C.wangReply}`, false),
      notice(5, 'p-chen', 'new_follower', 'p-community', null, null, 'follow:p-community:p-chen', false),
      notice(6, 'p-community', 'post_media_withdrawn', null, P.linWithdrawn, null, `withdrawn:${V9_SEED.takedown}`, false),
      notice(7, 'p-zhou', 'content_held', null, P.heldPrivate, null, `held:${P.heldPrivate}:1`, false),
      notice(8, 'p-chen', 'post_commented', 'p-community', P.chenPark, C.linOnChenPark, `comment:${C.linOnChenPark}`, true),
    ],
    notice_reads: [],
  };
}

/** fixture-v9 baseline (M09): fixture-v8 unchanged plus the community seeds. FROZEN. */
export function fixtureV9(): FixtureV9Data {
  return { ...fixtureV8(), ...v9CommunitySeeds() };
}

/** The opaque member handle of the fixture-v10 second moderator (OD-M8-10: one per account, not derived from the id). */
export const V10_MEMBER_HANDLES: Readonly<Record<string, string>> = {
  'p-moderator-2': 'mb-6e2c8a4f1d9b3570',
};

/**
 * The EXACT rows fixture-v10 adds to earlier tables (the second moderator; OD-M10-21, T0-Q3). The v9→v10
 * migration inserts exactly these; the accepted chain-preservation tests remove exactly these and nothing
 * else (tests/support/m10-fixture-v9.ts). Fresh deep copy.
 */
export function v10Seeds(): Pick<FixtureData, (typeof V10_EXTENDED_TABLES)[number]> {
  const ids = V10_PERSONAS.map((p) => p.id);
  return {
    personas: V10_PERSONAS.map((p) => ({ ...p })),
    account_status: ids.map((persona_id) => ({ persona_id, status: 'active', reason_code: null, since: FIXTURE_TIME })),
    mock_verifications: ids.flatMap((id) => passed(id, ['phone', 'identity'])),
    role_grants: ids.map((persona_id) => ({ persona_id, role: 'moderator', origin: 'fixture_seed', granted_at: FIXTURE_TIME })),
    member_handles: Object.entries(V10_MEMBER_HANDLES).map(([account_id, handle]) => ({ account_id, handle })),
  };
}

/** The thirteen M10 tables, empty (OD-M10-22). */
export function v10EmptyTables(): Pick<FixtureData, (typeof V10_TABLES)[number]> {
  return Object.fromEntries(V10_TABLES.map((t) => [t, []])) as unknown as Pick<FixtureData, (typeof V10_TABLES)[number]>;
}

/** fixture-v10 baseline (M10): fixture-v9 unchanged plus the second moderator's rows and the empty M10 tables. */
export function fixtureV10(): FixtureData {
  const base = fixtureV9();
  const add = v10Seeds();
  return {
    ...base,
    personas: [...base.personas, ...add.personas],
    account_status: [...base.account_status, ...add.account_status],
    mock_verifications: [...base.mock_verifications, ...add.mock_verifications],
    role_grants: [...base.role_grants, ...add.role_grants],
    member_handles: [...base.member_handles, ...add.member_handles],
    ...v10EmptyTables(),
  };
}

/** The current baseline restricted to the fixture-v6 table set (the audited reset checksum set; §Q.7). */
export function fixtureV10Core(): FixtureV6Data {
  const later = new Set<string>([...V7_TABLES, ...V8_TABLES, ...V9_TABLES, ...V10_TABLES]);
  return Object.fromEntries(Object.entries(fixtureV10()).filter(([k]) => !later.has(k))) as FixtureV6Data;
}

/**
 * RW-B1 (Q8 corrected): the policy effective time is data-derived, never a wall-clock constant: the latest
 * timestamp of any pre-existing earning source (posts, comments, settlements). It is informational only:
 * eligibility is decided by the rowid activation watermark (§3.2), never by a timestamp.
 */
export function v11EffectiveAt(base: FixtureData): string {
  const ts = [
    ...base.community_posts.map((p) => p.published_at),
    ...base.post_comments.map((c) => c.created_at),
    ...base.visit_settlements.map((v) => v.at),
  ].filter((x): x is string => typeof x === 'string');
  return ts.reduce((m, t) => (t > m ? t : m), FIXTURE_TIME);
}
export type FixtureV11Data = FixtureData & { rw_policy: RwPolicyRow[] } & Record<Exclude<(typeof V11_TABLES)[number], 'rw_policy'>, never[]>;
/** fixture-v11 baseline (RW-B1): fixture-v10 unchanged, one policy row, every other rewards table empty. */
export function fixtureV11(): FixtureV11Data {
  const base = fixtureV10();
  const at = v11EffectiveAt(base);
  return {
    ...base,
    // Seeded rows are inserted in array order into empty tables, so their maximum rowid is the row count
    // (deterministic: 9, 5, 0). Verified against the database by policy_mark_mismatch on seed and reset.
    rw_policy: [{ version: 1, effective_at: at, post_rowid_mark: base.community_posts.length,
      comment_rowid_mark: base.post_comments.length, settlement_rowid_mark: base.visit_settlements.length, created_at: at }],
    rw_journal: [], rw_coupons: [], rw_entitlements: [], rw_equipped: [], rw_settings: [], rw_reads: [], rw_referral_codes: [],
  };
}
