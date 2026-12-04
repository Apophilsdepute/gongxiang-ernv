// M10 Batch 1 T1 (AUTH-M10-B1; M10_PLAN.md §C.3, §Q.3, §Q.4): pure review rules. No I/O.
// Sides, states and transitions, input validation, the double-blind release rule, the window and its
// dispute pause, the public projection threshold and the dedicated review-privacy screen. Illustrative
// parameters only.
import { COMMUNITY_SCREENING_VERSION, screenCommunityText, STORABLE_RULE_IDS } from './community-screening.ts';

export const REVIEW_SIDES = ['client_to_companion', 'companion_to_client'] as const;
export type ReviewSide = (typeof REVIEW_SIDES)[number];
export const REVIEW_AUTHOR_ROLES = ['recipient_self', 'manager', 'companion'] as const;
export type ReviewAuthorRole = (typeof REVIEW_AUTHOR_ROLES)[number];
export const REVIEW_STATUSES = ['held', 'sealed', 'released', 'removed', 'void'] as const;
export type ReviewStatus = (typeof REVIEW_STATUSES)[number];
export const REVIEW_DECISION_ACTIONS = ['approve_held', 'reject_held', 'keep', 'remove', 'restore'] as const;
export type ReviewDecisionAction = (typeof REVIEW_DECISION_ACTIONS)[number];
export const REVIEW_REMOVE_REASONS = ['private_information', 'harassment', 'offplatform_payment', 'prohibited_service', 'not_about_visit', 'other'] as const;
export const REVIEW_REPORT_REASONS = ['private_information', 'harassment', 'false_or_misleading', 'not_about_visit', 'other'] as const;
export const REVIEW_REPORT_STATUSES = ['open', 'closed'] as const;
export const REVIEW_REPORT_OUTCOMES = ['kept', 'removed'] as const;
/** Close reasons that open a review window (§C.3). */
export const REVIEW_ELIGIBLE_CLOSE_REASONS = ['completed', 'auto_settled', 'moderator_payout'] as const;

export const REVIEW_TEXT_MAX = 200;
export const REVIEW_TAGS_MAX = 3;
export const REVIEW_WINDOW_DAYS = 7;
export const REPUTATION_MIN_REVIEWS = 3;

/** Fixed tag lists per side (bilingual labels live in the client i18n). */
export const REVIEW_TAGS: Readonly<Record<ReviewSide, readonly string[]>> = {
  client_to_companion: ['punctual', 'patient', 'friendly', 'helpful', 'good_listener', 'respectful'],
  companion_to_client: ['welcoming', 'clear_arrangements', 'respectful', 'punctual'],
};
export const ALL_REVIEW_TAGS: readonly string[] = [...new Set(Object.values(REVIEW_TAGS).flat())];

export type BookingReviewRow = {
  id: string;
  booking_id: string;
  side: ReviewSide;
  author_account_id: string;
  author_role: ReviewAuthorRole;
  stars: number;
  tags: string;
  text: string | null;
  outcome: 'pass' | 'hold_review';
  rule_ids: string;
  rules_version: string;
  status: ReviewStatus;
  version: number;
  client_id: string;
  created_at: string;
  updated_at: string;
  released_at: string | null;
};
export type ReviewDecisionRow = {
  id: string;
  review_id: string;
  target_version: number;
  moderator_account_id: string;
  action: ReviewDecisionAction;
  reason_code: string | null;
  appeal_deadline: string | null;
  created_at: string;
};
export type ReviewReportRow = {
  id: string;
  review_id: string;
  reporter_account_id: string;
  reason: (typeof REVIEW_REPORT_REASONS)[number];
  status: (typeof REVIEW_REPORT_STATUSES)[number];
  client_id: string;
  created_at: string;
  closed_by: string | null;
  closed_at: string | null;
  outcome: (typeof REVIEW_REPORT_OUTCOMES)[number] | null;
};

/** The only legal status edges (§Q.3). Submission enters `held` or `sealed`. */
export const REVIEW_TRANSITIONS: Readonly<Record<ReviewStatus, readonly ReviewStatus[]>> = {
  held: ['sealed', 'removed'],
  sealed: ['released', 'void'],
  released: ['removed'],
  removed: ['released'],
  void: [],
};
export const canTransitionReview = (from: ReviewStatus, to: ReviewStatus): boolean => REVIEW_TRANSITIONS[from].includes(to);

export const isReviewEligibleClose = (reason: string | null): boolean => reason !== null && (REVIEW_ELIGIBLE_CLOSE_REASONS as readonly string[]).includes(reason);

export type ReviewInput = { side: ReviewSide; stars: unknown; tags: unknown; text: unknown };
export type ReviewInputError = 'stars' | 'tags' | 'text';

/** Structural validation of a submission (§C.3): stars 1–5, ≤ 3 distinct tags of the side, text only client side. */
export function validateReviewInput(i: ReviewInput): { ok: true; stars: number; tags: string[]; text: string | null } | { ok: false; field: ReviewInputError } {
  if (typeof i.stars !== 'number' || !Number.isInteger(i.stars) || i.stars < 1 || i.stars > 5) return { ok: false, field: 'stars' };
  if (!Array.isArray(i.tags) || i.tags.length > REVIEW_TAGS_MAX || new Set(i.tags).size !== i.tags.length) return { ok: false, field: 'tags' };
  if (!i.tags.every((t) => typeof t === 'string' && REVIEW_TAGS[i.side].includes(t))) return { ok: false, field: 'tags' };
  let text: string | null = null;
  if (i.text !== undefined && i.text !== null) {
    if (i.side === 'companion_to_client') return { ok: false, field: 'text' };
    if (typeof i.text !== 'string') return { ok: false, field: 'text' };
    const t = i.text.trim();
    if (t.length > 0) {
      if ([...t].length > REVIEW_TEXT_MAX || t.includes('\r') || t.includes('\0')) return { ok: false, field: 'text' };
      text = t;
    }
  }
  return { ok: true, stars: i.stars, tags: [...(i.tags as string[])], text };
}

// ---- review-privacy screen (§Q.4) ----------------------------------------------------------------------

export const REVIEW_PRIVACY_RULES_VERSION = 'review-privacy-v1';
type PrivacyRule = { id: string; patterns: readonly RegExp[] };

/** Surnames of the fictional fixture personas and a short common list (a name followed by an honorific). */
const SURNAMES = '王李陈周林赵孙张刘杨黄吴徐朱胡郭何高马罗';
const HONORIFICS = '阿姨|奶奶|爷爷|叔叔|伯伯|大爷|大妈|老师|先生|女士|小姐|同学|老人|阿婆|阿公';

const PRIVACY_RULES: readonly PrivacyRule[] = [
  {
    id: 'RV-PRIV-NAME',
    patterns: [
      new RegExp(`[${SURNAMES}](?:${HONORIFICS})`),
      new RegExp(`(?:小|老)[${SURNAMES}]`),
      /(?<![a-z])(?:mr|mrs|ms|miss|grandma|granny|grandpa|auntie|uncle)\.?\s+[a-z]/,
    ],
  },
  {
    id: 'RV-PRIV-RELATION',
    patterns: [/女儿|儿子|母亲|父亲|妈妈|爸爸|老伴|孙子|孙女|外孙|家属|儿媳|女婿|老公|老婆/, /(?<![a-z])(?:daughter|son|mother|father|mom|mum|dad|grandchild|grandson|granddaughter|husband|wife|family)(?![a-z])/],
  },
  {
    id: 'RV-PRIV-PLACE',
    patterns: [
      /海淀|朝阳|东城|西城|丰台|昌平|通州|顺义|大兴|石景山|门头沟|房山|怀柔|平谷|密云|延庆|上海|北京/,
      /小区|街道|路口|胡同|单元|号楼|医院|养老院|社区中心|公园/,
      /[0-9一二三四五六七八九十]+(?:号|楼|栋|室|层|路|街|巷)/,
      /(?<![a-z])(?:road|street|avenue|apartment|hospital|district|building)(?![a-z])/,
      /[0-9]{3,}/,
    ],
  },
  { id: 'RV-PRIV-AGE', patterns: [/[0-9一二三四五六七八九十]+岁/, /(?<![a-z])aged?\s*[0-9]+/, /[0-9]+\s*(?:years?|yrs?)\s*old/] },
  {
    id: 'RV-PRIV-HEALTH',
    patterns: [
      /病|癌|药|失智|痴呆|阿尔茨海默|中风|残疾|轮椅|抑郁|焦虑|糖尿病|高血压|手术|住院|诊断|听力|视力/,
      /(?<![a-z])(?:dementia|alzheimer|cancer|stroke|diabetes|depression|anxiety|disab\w*|wheelchair|medication|medicine|diagnos\w*|surgery|hospitali[sz]\w*)(?![a-z])/,
    ],
  },
  { id: 'RV-PRIV-CONTACT', patterns: [/[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/, /微信|wechat|(?<![a-z])qq(?![a-z])|电话|手机号|phone/] },
];

export const REVIEW_PRIVACY_RULE_IDS: readonly string[] = PRIVACY_RULES.map((r) => r.id);
/** Rule ids a stored review may carry: the storable community ids plus the privacy ids. */
export const REVIEW_STORABLE_RULE_IDS: readonly string[] = [...STORABLE_RULE_IDS, ...REVIEW_PRIVACY_RULE_IDS];
/** The combined version stored on a review (community screening + privacy screen). */
export const REVIEW_SCREENING_VERSION = `${COMMUNITY_SCREENING_VERSION}+${REVIEW_PRIVACY_RULES_VERSION}`;

/** The dedicated privacy screen alone: any match is a hold, never a refusal and never automatic release. */
export function screenReviewPrivacy(text: string): string[] {
  const raw = text.normalize('NFKC').toLowerCase();
  return PRIVACY_RULES.filter((r) => r.patterns.some((re) => re.test(raw))).map((r) => r.id);
}

export type ReviewScreening = { outcome: 'pass' | 'hold_review' | 'refused'; rule_ids: string[]; rules_version: string };

/**
 * Screens review text (§C.3, §Q.4): the accepted free-text and community screening first (prohibited →
 * refused, nothing stored), then the privacy screen. Tag-only reviews (null text) skip both.
 */
export function screenReviewText(text: string | null): ReviewScreening {
  if (text === null) return { outcome: 'pass', rule_ids: [], rules_version: REVIEW_SCREENING_VERSION };
  const base = screenCommunityText(text);
  if (base.outcome === 'hold_prohibited') return { outcome: 'refused', rule_ids: base.rule_ids, rules_version: REVIEW_SCREENING_VERSION };
  const ids = [...base.rule_ids, ...screenReviewPrivacy(text)];
  return { outcome: ids.length > 0 ? 'hold_review' : 'pass', rule_ids: ids, rules_version: REVIEW_SCREENING_VERSION };
}

/** The status a fresh submission enters (§Q.3). */
export const submissionStatus = (s: ReviewScreening): 'held' | 'sealed' | null => (s.outcome === 'refused' ? null : s.outcome === 'hold_review' ? 'held' : 'sealed');

// ---- window and release (§Q.3) -------------------------------------------------------------------------

const DAY = 86_400_000;

/** Window end: closure + REVIEW_WINDOW_DAYS, plus the time spent under an open dispute. */
export function reviewWindowEndMs(closedAtIso: string, pausedMs: number): number {
  return Date.parse(closedAtIso) + REVIEW_WINDOW_DAYS * DAY + Math.max(0, pausedMs);
}

/**
 * Double-blind release: every `sealed` review of a booking releases when both sides are sealed, or when the
 * window has closed; never while a dispute is open. A `held` review never counts as submitted.
 */
export function releaseDue(f: { sides: Partial<Record<ReviewSide, ReviewStatus>>; disputeOpen: boolean; windowEndMs: number; nowMs: number }): boolean {
  if (f.disputeOpen) return false;
  const sealed = REVIEW_SIDES.filter((s) => f.sides[s] === 'sealed');
  if (sealed.length === 0) return false;
  return sealed.length === 2 || f.nowMs >= f.windowEndMs;
}

export const submissionOpen = (f: { disputeOpen: boolean; windowEndMs: number; nowMs: number }): 'open' | 'dispute_open' | 'window_closed' =>
  f.disputeOpen ? 'dispute_open' : f.nowMs >= f.windowEndMs ? 'window_closed' : 'open';

/** §Q.4: the public projection shows neither aggregate nor items below the threshold. */
export const publicProjectionVisible = (releasedClientReviews: number): boolean => releasedClientReviews >= REPUTATION_MIN_REVIEWS;

/** Coarse month only (I-10). */
export const reviewMonth = (iso: string): string => iso.slice(0, 7);
