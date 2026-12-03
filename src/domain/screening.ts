// Deterministic, versioned two-tier order screening (M03 T1; PR-003, PR-024, PR-036;
// M03_PLAN.md §7.2 with the owner's Revision 2 moderation clarification).
//
// This is a transparent classroom rulebook, NOT production moderation and not AI: no
// external service is called. Synonyms, homophones, pinyin and misspellings can evade it
// (documented limitation). Outcomes:
//   hold_prohibited — an explicit request for a service outside PR-003 / the approved M03
//                     catalog, or explicit off-platform payment. Reject-only for moderators.
//   hold_review     — a contextual mention, or the errand category. Moderator may approve.
//   pass            — nothing flagged.
// Prohibited rules always win. Mention rules are evaluated only on the text that remains
// after every prohibited match has been removed, so "陪我去医院" counts once (as a request),
// while "医生说…也请帮忙喂药" still records the separate 医生 mention.
import type { OrderCategory } from './orders.ts';

export const RULES_VERSION = 'screening-rules-v1';

export const SCREENING_OUTCOMES = ['pass', 'hold_review', 'hold_prohibited'] as const;
export type ScreeningOutcome = (typeof SCREENING_OUTCOMES)[number];
export const CASE_SEVERITIES = ['review', 'prohibited'] as const;
export type CaseSeverity = (typeof CASE_SEVERITIES)[number];

type Rule = { id: string; phrases: readonly string[]; patterns?: readonly RegExp[] };

/** Prohibited-tier rules (reject-only). Phrases and patterns are written in normalized form. */
const PROHIBITED_RULES: readonly Rule[] = [
  {
    id: 'R-MED',
    phrases: ['喂药', '吃药', '服药', '打针', '注射', '输液', '换药', '测血糖', 'medication', 'injection'],
  },
  {
    id: 'R-INTIMATE',
    phrases: ['洗澡', '擦身', '如厕', '上厕所', '换尿布', '穿衣', 'bathing', 'bathe', 'toilet', 'diaper'],
  },
  { id: 'R-LIFT', phrases: ['抱起', '搀扶上下床', '翻身', '移位', 'lift', 'transfer'] },
  {
    id: 'R-OVERNIGHT',
    // 住家 alone is not used: "住家附近" (near home) is harmless. Live-in phrases are.
    phrases: ['过夜', '陪夜', '夜间看护', '住家陪护', '住家看护', '住家保姆', 'overnight'],
  },
  {
    id: 'R-FINANCE',
    // 密码 alone is not used: smartphone help ("设置手机锁屏密码") is an approved category.
    phrases: ['银行卡', '银行密码', '支付密码', '取款密码', '取钱', '转账', '代管现金', 'bankcard', 'bankpassword'],
  },
  {
    id: 'R-MED-ACCOMPANY',
    phrases: ['陪诊', '陪同就医', '陪同看病', '陪同复诊', '陪同体检', '代挂号'],
    patterns: [
      /(陪|带|送).{0,4}(医院|看病|就医|复诊|门诊|体检|诊所)/g,
      /(accompan|escort|takeher|takehim|takemy|bringher|bringhim).{0,20}(hospital|doctor|clinic|medicalappointment)/g,
    ],
  },
  {
    id: 'R-OFFPLATFORM-PAY',
    phrases: ['私下交易', '私下付款', '线下付款', '线下支付', '平台外付款', '不走平台', '绕过平台', '现金结算', '现金支付', '直接转账给我'],
    patterns: [
      /(私下|线下|平台外|直接).{0,4}(付|支付|转账|交易|结算|给钱)/g,
      /pay.{0,20}(outside|offline|directly|offplatform|incash)/g,
    ],
  },
];

/** Review-tier mention rules (approvable). Applied only to text not matched by a prohibited rule. */
const MENTION_RULES: readonly Rule[] = [
  { id: 'R-MEDICAL-MENTION', phrases: ['医院', '医生', '大夫', '诊所', '就医', '看病', 'hospital', 'doctor', 'clinic'] },
  { id: 'R-PAYMENT-MENTION', phrases: ['现金', '付款', '付钱', '红包', 'cash', 'payment'] },
];

export const CATEGORY_REVIEW_RULE_ID = 'R-CATEGORY-REVIEW';
/** Categories that are always held for a human look (M00 §3: bounded errand). */
const REVIEW_CATEGORIES: readonly OrderCategory[] = ['errand'];

export const PROHIBITED_RULE_IDS: readonly string[] = PROHIBITED_RULES.map((r) => r.id);
export const REVIEW_RULE_IDS: readonly string[] = [...MENTION_RULES.map((r) => r.id), CATEGORY_REVIEW_RULE_ID];
export const ALL_RULE_IDS: readonly string[] = [...PROHIBITED_RULE_IDS, ...REVIEW_RULE_IDS];

export type ScreeningResult = { rules_version: string; outcome: ScreeningOutcome; rule_ids: string[] };

/** NFKC, lowercase, and remove whitespace, zero-width characters, punctuation and symbols. */
export function normalizeForScreening(text: string): string {
  return text
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[\s​-‍⁠﻿\p{P}\p{S}]/gu, '');
}

/** All [start, end) spans where the rule matches the normalized text. */
function spansOf(rule: Rule, text: string): [number, number][] {
  const spans: [number, number][] = [];
  for (const p of rule.phrases) {
    for (let i = text.indexOf(p); i !== -1; i = text.indexOf(p, i + 1)) spans.push([i, i + p.length]);
  }
  for (const re of rule.patterns ?? []) {
    for (const m of text.matchAll(re)) spans.push([m.index, m.index + m[0].length]);
  }
  return spans;
}

/** Deterministic screening of the publishable text fields of an order. */
export function screenOrder(input: { category: OrderCategory; description: string }): ScreeningResult {
  const text = normalizeForScreening(input.description);
  const ruleIds: string[] = [];

  const consumed = new Array<boolean>(text.length).fill(false);
  for (const rule of PROHIBITED_RULES) {
    const spans = spansOf(rule, text);
    if (spans.length === 0) continue;
    ruleIds.push(rule.id);
    for (const [s, e] of spans) for (let i = s; i < e; i++) consumed[i] = true;
  }
  // '|' never survives normalization, so a mention phrase cannot straddle a removed span.
  const remaining = [...text].map((ch, i) => (consumed[i] ? '|' : ch)).join('');
  for (const rule of MENTION_RULES) {
    if (spansOf(rule, remaining).length > 0) ruleIds.push(rule.id);
  }
  if (REVIEW_CATEGORIES.includes(input.category)) ruleIds.push(CATEGORY_REVIEW_RULE_ID);

  const prohibited = ruleIds.some((id) => PROHIBITED_RULE_IDS.includes(id));
  const outcome: ScreeningOutcome = prohibited ? 'hold_prohibited' : ruleIds.length > 0 ? 'hold_review' : 'pass';
  return { rules_version: RULES_VERSION, outcome, rule_ids: ruleIds };
}

/** The moderation-case severity that a screening outcome opens (null: no case). */
export function severityOf(outcome: ScreeningOutcome): CaseSeverity | null {
  return outcome === 'hold_prohibited' ? 'prohibited' : outcome === 'hold_review' ? 'review' : null;
}

/**
 * M09 (OD-M9-43; M09_PLAN.md §C.3): screening of free community text with the SAME private prohibited and
 * mention tables and the SAME algorithm as screenOrder, without the category rule. Additive only:
 * screenOrder above is unchanged, and the N109 equality corpus proves its behaviour is unchanged.
 */
export function screenFreeText(input: string): ScreeningResult {
  const text = normalizeForScreening(input);
  const ruleIds: string[] = [];
  const consumed = new Array<boolean>(text.length).fill(false);
  for (const rule of PROHIBITED_RULES) {
    const spans = spansOf(rule, text);
    if (spans.length === 0) continue;
    ruleIds.push(rule.id);
    for (const [s, e] of spans) for (let i = s; i < e; i++) consumed[i] = true;
  }
  const remaining = [...text].map((ch, i) => (consumed[i] ? '|' : ch)).join('');
  for (const rule of MENTION_RULES) {
    if (spansOf(rule, remaining).length > 0) ruleIds.push(rule.id);
  }
  const prohibited = ruleIds.some((id) => PROHIBITED_RULE_IDS.includes(id));
  const outcome: ScreeningOutcome = prohibited ? 'hold_prohibited' : ruleIds.length > 0 ? 'hold_review' : 'pass';
  return { rules_version: RULES_VERSION, outcome, rule_ids: ruleIds };
}
