// M09 Batch 1 T1/T3 (AUTH-M09-B1; M09_PLAN.md §C.3; OD-M9-22, OD-M9-43): community screening, and N109:
// the additive screenFreeText export leaves screenOrder unchanged. The pinned baseline corpus
// (docs/engineering/M09_SCREENING_CORPUS.json, copied verbatim to tests/fixtures/) is verified by both of
// its digests, then every one of the 143 recorded inputs and 816 cross-product cases is re-screened.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  COMMUNITY_RULE_IDS,
  COMMUNITY_SCREENING_VERSION,
  PROTECTED_RULE_IDS,
  refusalCategory,
  screenCommunityText,
  STORABLE_RULE_IDS,
} from '../../src/domain/community-screening.ts';
import { v9CommunitySeeds } from '../../src/domain/fixture.ts';
import { RULES_VERSION, screenFreeText, screenOrder } from '../../src/domain/screening.ts';

const root = join(import.meta.dirname, '..', '..');
const FIXTURE = join(root, 'tests', 'fixtures', 'm09-screening-corpus.json');
const PINNED = join(root, 'docs', 'engineering', 'M09_SCREENING_CORPUS.json');

type Item = { input: { category: string; description: string }; expected: { rules_version: string; outcome: string; rule_ids: string[] } };
type Corpus = {
  baseline_commit: string;
  rules_version: string;
  recorded: { count: number; sha256: string };
  cross_product: { categories: string[]; descriptions: number; count: number; sha256: string };
  recorded_items: Item[];
  cross_items: Item[];
};
const sha = (s: string) => createHash('sha256').update(s, 'utf8').digest('hex');
/** Python json.dumps(sort_keys=True, ensure_ascii=False, separators=(',', ':')) for plain JSON values. */
const sortedJson = (v: unknown): string =>
  Array.isArray(v)
    ? `[${v.map(sortedJson).join(',')}]`
    : v !== null && typeof v === 'object'
      ? `{${Object.keys(v)
          .sort()
          .map((k) => `${JSON.stringify(k)}:${sortedJson((v as Record<string, unknown>)[k])}`)
          .join(',')}}`
      : JSON.stringify(v);

const corpus = JSON.parse(readFileSync(FIXTURE, 'utf8')) as Corpus;

describe('N109: screenOrder is unchanged (pinned baseline corpus)', () => {
  it('the test copy is byte-identical to the pinned document and both digests match', () => {
    expect(readFileSync(FIXTURE)).toEqual(readFileSync(PINNED));
    expect(corpus.baseline_commit).toBe('5b5c7b3054ad026cbbf86c8cdf0c2113b7f9dd0d');
    expect(corpus.rules_version).toBe(RULES_VERSION);
    expect(corpus.recorded_items).toHaveLength(143);
    expect(corpus.recorded.count).toBe(143);
    expect(sha(sortedJson(corpus.recorded_items))).toBe(corpus.recorded.sha256);
    expect(corpus.recorded.sha256).toBe('667fd5d97427111ebbaf658dbdfc2307a33476febea4805feef3453712d0eb07');
    expect(corpus.cross_items).toHaveLength(816);
    expect(corpus.cross_product.count).toBe(816);
    expect(corpus.cross_product.categories.length * corpus.cross_product.descriptions).toBe(816);
    expect(sha(JSON.stringify(corpus.cross_items))).toBe(corpus.cross_product.sha256);
    expect(corpus.cross_product.sha256).toBe('db3334fdbd23edb63666363869487e068809065d7af014828e448d418b3754ff');
  });

  it('all 143 recorded inputs screen exactly as recorded', () => {
    const diffs = corpus.recorded_items.filter((i) => JSON.stringify(screenOrder(i.input as never)) !== JSON.stringify(i.expected));
    expect(diffs).toEqual([]);
  });

  it('all 816 cross-product cases screen exactly as recorded', () => {
    const diffs = corpus.cross_items.filter((i) => JSON.stringify(screenOrder(i.input as never)) !== JSON.stringify(i.expected));
    expect(diffs).toEqual([]);
  });

  it('screenFreeText equals screenOrder without the category rule on every corpus description', () => {
    for (const i of [...corpus.recorded_items, ...corpus.cross_items]) {
      const order = screenOrder(i.input as never);
      const free = screenFreeText(i.input.description);
      const ids = order.rule_ids.filter((r) => r !== 'R-CATEGORY-REVIEW');
      expect(free.rule_ids).toEqual(ids);
      if (order.outcome === 'hold_prohibited') expect(free.outcome).toBe('hold_prohibited');
      else expect(free.outcome).toBe(ids.length > 0 ? 'hold_review' : 'pass');
    }
  });
});

describe('community screening (§C.3)', () => {
  const cases: [string, string, string[]][] = [
    ['phone number, spaced and full-width digits', '电话 138 1234 5678', ['R-PRIVATE-PHONE']],
    ['full-width phone', '联系１３８１２３４５６７８', ['R-PRIVATE-PHONE']],
    ['resident identity number', '身份证110105194912310021', ['R-PRIVATE-ID']],
    ['door number', '住在3号楼2单元', ['R-PRIVATE-ADDRESS']],
    ['English address', 'Room 502', ['R-PRIVATE-ADDRESS']],
    ['harassment word', '你这个白痴', ['R-HARASS']],
    ['off-platform contact', '加我微信聊', ['R-CONTACT-OFFPLATFORM']],
    ['phone followed by other digits (review L4)', '联系电话 13812345678 9点以后打', ['R-PRIVATE-PHONE']],
    ['dashed phone followed by digits (review L4)', '手机：138-1234-5678 / 3天内回复', ['R-PRIVATE-PHONE']],
    ['English insult as a word', 'you are a LOSER', ['R-HARASS']],
    ['VX mention', '我的VX是12345', ['R-CONTACT-OFFPLATFORM']],
  ];
  for (const [what, text, ids] of cases) {
    it(`holds for review: ${what}`, () => {
      const r = screenCommunityText(text);
      expect(r.outcome).toBe('hold_review');
      expect(r.rule_ids).toEqual(ids);
      expect(r.rules_version).toBe(COMMUNITY_SCREENING_VERSION);
    });
  }

  it('passes ordinary fictional text; a longer digit run is not a phone; vx inside a word is not a mention', () => {
    for (const t of ['今天去公园散步（虚构）', '订单号 213812345678901', 'the vxlan setup', '一起打麻将吧', 'I live closer to the park']) {
      expect(screenCommunityText(t)).toEqual({ rules_version: COMMUNITY_SCREENING_VERSION, outcome: 'pass', rule_ids: [] });
    }
  });

  it('prohibited services and explicit off-platform payment stay reject-only (hold_prohibited)', () => {
    const r = screenCommunityText('可以私下微信转账给我');
    expect(r.outcome).toBe('hold_prohibited');
    expect(refusalCategory(r.rule_ids)).toBe(r.rule_ids.includes('R-OFFPLATFORM-PAY') ? 'offplatform_payment' : 'prohibited_service');
    expect(screenCommunityText('陪她去医院看病').outcome).toBe('hold_prohibited');
  });

  it('rule id sets: every community rule is protected; storable ids exclude prohibited ids and the category rule', () => {
    expect([...COMMUNITY_RULE_IDS].sort()).toEqual([...PROTECTED_RULE_IDS].sort());
    expect(STORABLE_RULE_IDS).not.toContain('R-CATEGORY-REVIEW');
    for (const id of COMMUNITY_RULE_IDS) expect(STORABLE_RULE_IDS).toContain(id);
  });

  it('every seeded revision and comment stores exactly its current screening result', () => {
    const s = v9CommunitySeeds();
    for (const r of [...s.post_revisions, ...s.post_comments]) {
      const x = screenCommunityText(r.body);
      expect({ outcome: r.outcome, rule_ids: r.rule_ids, rules_version: r.rules_version }).toEqual({
        outcome: x.outcome,
        rule_ids: JSON.stringify(x.rule_ids),
        rules_version: x.rules_version,
      });
    }
  });
});
