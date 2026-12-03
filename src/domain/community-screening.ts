// M09 Batch 1 T1 (AUTH-M09-B1; M09_PLAN.md §C.3; OD-M9-22): deterministic screening of community posts,
// edits and comments. A transparent classroom rulebook, NOT production moderation and not AI; no external
// service is called and messages are never screened (OD-M8-19). Easily evaded (L-M9-4).
//
// Composition: the reused M03 tables via the additive screenFreeText (prohibited services and explicit
// off-platform payment stay reject-only: hold_prohibited → 422, no row), plus the community review rules
// below (privacy, harassment and off-platform contact mentions: hold_review, approvable only with an
// explicit false-positive finding, §C.3).
import { CATEGORY_REVIEW_RULE_ID, normalizeForScreening, REVIEW_RULE_IDS, RULES_VERSION, screenFreeText, type ScreeningOutcome } from './screening.ts';

export const COMMUNITY_RULES_VERSION = 'community-rules-v1';
/** Stored on every post revision and comment (§C.1). */
export const COMMUNITY_SCREENING_VERSION = `${COMMUNITY_RULES_VERSION}+${RULES_VERSION}`;

/**
 * `phrases` and `patterns` run on the normalized text (no whitespace or punctuation); `rawPatterns` run on the
 * NFKC-lowercased original, where word and digit-group boundaries still exist (review L4/L5).
 */
type CommunityRule = { id: string; phrases: readonly string[]; patterns: readonly RegExp[]; rawPatterns?: readonly RegExp[] };

/**
 * Community review-tier rules, written against the normalized text (NFKC, lowercase, no whitespace,
 * punctuation or symbols), so spaced or hyphenated digits and full-width digits are still matched.
 */
const COMMUNITY_RULES: readonly CommunityRule[] = [
  // Mainland mobile number: 11 digits starting 13–19, not part of a longer digit run.
  // On the raw text too, so a number directly followed by other digits after a separator is still matched.
  {
    id: 'R-PRIVATE-PHONE',
    phrases: [],
    patterns: [/(?<![0-9])1[3-9][0-9]{9}(?![0-9])/],
    rawPatterns: [/(?<![0-9])1[3-9][0-9](?:[\s\-.]?[0-9]){8}(?![0-9])/],
  },
  // 18-character resident identity number (last character a digit or x).
  {
    id: 'R-PRIVATE-ID',
    phrases: [],
    patterns: [/(?<![0-9])[1-9][0-9]{5}(?:19|20)[0-9]{2}(?:0[1-9]|1[0-2])(?:0[1-9]|[12][0-9]|3[01])[0-9]{3}[0-9x](?![0-9a-z])/],
  },
  // Door-number style address fragments with digits.
  {
    id: 'R-PRIVATE-ADDRESS',
    phrases: [],
    patterns: [/[0-9]+(?:号楼|栋|单元|室)/, /门牌号?[0-9]+/, /(?:room|apt|apartment|unit)[0-9]+/],
  },
  // A short, transparent fixture word list (zh/en).
  {
    id: 'R-HARASS',
    phrases: ['滚开', '闭嘴', '白痴', '蠢货', '废物', '傻瓜'],
    patterns: [],
    // English words only as whole words ("closer" is not "loser").
    rawPatterns: [/(?<![a-z])(?:idiot|stupid|shut\s*up|loser)(?![a-z])/],
  },
  // Off-platform contact mentions (PR-036: a mention is reviewed, not prohibited).
  {
    id: 'R-CONTACT-OFFPLATFORM',
    phrases: ['加微信', '加我微信', '微信号', '加qq', 'qq号', 'wechatid', 'addmeonwechat'],
    patterns: [/(?<![a-z])(?:vx|wx)(?![a-z])/],
  },
];

export const COMMUNITY_RULE_IDS: readonly string[] = COMMUNITY_RULES.map((r) => r.id);
/**
 * Rules whose hold may be approved only with an explicit `false_positive` finding and an acknowledgement
 * code per rule (§C.3 approval precondition 3).
 */
export const PROTECTED_RULE_IDS: readonly string[] = ['R-PRIVATE-PHONE', 'R-PRIVATE-ID', 'R-PRIVATE-ADDRESS', 'R-HARASS', 'R-CONTACT-OFFPLATFORM'];

export type CommunityScreening = { rules_version: string; outcome: ScreeningOutcome; rule_ids: string[] };

/** Screens one community text (post body or comment). Deterministic; never throws on text input. */
export function screenCommunityText(input: string): CommunityScreening {
  const base = screenFreeText(input);
  const text = normalizeForScreening(input);
  const raw = input.normalize('NFKC').toLowerCase();
  const ids = [...base.rule_ids];
  for (const rule of COMMUNITY_RULES) {
    if (rule.phrases.some((p) => text.includes(p)) || rule.patterns.some((re) => re.test(text)) || (rule.rawPatterns ?? []).some((re) => re.test(raw))) {
      ids.push(rule.id);
    }
  }
  const outcome: ScreeningOutcome = base.outcome === 'hold_prohibited' ? 'hold_prohibited' : ids.length > 0 ? 'hold_review' : 'pass';
  return { rules_version: COMMUNITY_SCREENING_VERSION, outcome, rule_ids: ids };
}

/** The public refusal category for a prohibited screening (422 `content_prohibited` `{rule_category}`). */
export function refusalCategory(ruleIds: readonly string[]): 'offplatform_payment' | 'prohibited_service' {
  return ruleIds.includes('R-OFFPLATFORM-PAY') ? 'offplatform_payment' : 'prohibited_service';
}

/** Rule ids a stored (pass or hold_review) revision or comment may carry: the reused mention rules plus the community rules. */
export const STORABLE_RULE_IDS: readonly string[] = [...REVIEW_RULE_IDS.filter((r) => r !== CATEGORY_REVIEW_RULE_ID), ...COMMUNITY_RULE_IDS];
