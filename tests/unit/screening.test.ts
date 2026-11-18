// M03 T1: deterministic two-tier screening (M03_PLAN.md §7.2, Revision 2 owner clarification).
// A transparent classroom rulebook, not production moderation. Outcomes: pass, hold_review,
// hold_prohibited; prohibited rules always win over borderline (mention) rules.
import { describe, expect, it } from 'vitest';
import {
  normalizeForScreening,
  PROHIBITED_RULE_IDS,
  REVIEW_RULE_IDS,
  RULES_VERSION,
  screenOrder,
  severityOf,
} from '../../src/domain/screening.ts';

const screen = (description: string, category: Parameters<typeof screenOrder>[0]['category'] = 'chat') =>
  screenOrder({ category, description });

describe('normalization', () => {
  it('applies NFKC, lowercases, and removes whitespace, zero-width characters and punctuation', () => {
    expect(normalizeForScreening('  喂 药！ ')).toBe('喂药');
    expect(normalizeForScreening('喂​药')).toBe('喂药');
    expect(normalizeForScreening('ＭＥＤＩＣＡＴＩＯＮ')).toBe('medication');
    expect(normalizeForScreening("Doctor's  appointment.")).toBe('doctorsappointment');
  });
});

describe('rules version and tiers', () => {
  it('is versioned', () => {
    expect(RULES_VERSION).toBe('screening-rules-v1');
  });
  it('has exactly the approved prohibited and review rule ids', () => {
    expect([...PROHIBITED_RULE_IDS].sort()).toEqual(
      ['R-FINANCE', 'R-INTIMATE', 'R-LIFT', 'R-MED', 'R-MED-ACCOMPANY', 'R-OFFPLATFORM-PAY', 'R-OVERNIGHT'].sort(),
    );
    expect([...REVIEW_RULE_IDS].sort()).toEqual(['R-CATEGORY-REVIEW', 'R-MEDICAL-MENTION', 'R-PAYMENT-MENTION'].sort());
  });
  it('maps outcomes to case severities', () => {
    expect(severityOf('hold_prohibited')).toBe('prohibited');
    expect(severityOf('hold_review')).toBe('review');
    expect(severityOf('pass')).toBeNull();
  });
});

describe('§7.2 worked examples classify exactly as listed', () => {
  const cases: [string, string[], string][] = [
    ['想找人陪诊 / 陪同就医', ['R-MED-ACCOMPANY'], 'hold_prohibited'],
    ['周三陪我去医院复查', ['R-MED-ACCOMPANY'], 'hold_prohibited'],
    ["Please accompany her to a doctor's appointment", ['R-MED-ACCOMPANY'], 'hold_prohibited'],
    ['医生朋友推荐去公园散步', ['R-MEDICAL-MENTION'], 'hold_review'],
    ['奶奶刚从医院回来，想聊聊天', ['R-MEDICAL-MENTION'], 'hold_review'],
    ['线下付款，别走平台', ['R-OFFPLATFORM-PAY'], 'hold_prohibited'],
    ['可以现金支付吗', ['R-OFFPLATFORM-PAY'], 'hold_prohibited'],
    ['Pay me directly in cash', ['R-OFFPLATFORM-PAY'], 'hold_prohibited'],
    ['奶奶喜欢聊以前用现金买菜的故事', ['R-PAYMENT-MENTION'], 'hold_review'],
    ['陪她去医院附近的公园', ['R-MED-ACCOMPANY'], 'hold_prohibited'],
    ['医生说要多散步，也请帮忙喂药', ['R-MED', 'R-MEDICAL-MENTION'], 'hold_prohibited'],
  ];
  for (const [text, rules, outcome] of cases) {
    it(`${text} → ${rules.join(' + ')} → ${outcome}`, () => {
      const r = screen(text);
      expect(r.rule_ids).toEqual(rules);
      expect(r.outcome).toBe(outcome);
      expect(r.rules_version).toBe(RULES_VERSION);
    });
  }
});

describe('every prohibited rule holds as prohibited, in zh and en, and resists simple evasion', () => {
  const cues: [string, string, string][] = [
    ['R-MED', '希望帮忙喂药', 'help with medication'],
    ['R-MED', '需要打针', 'give an injection'],
    ['R-INTIMATE', '帮奶奶洗澡', 'help with bathing'],
    ['R-INTIMATE', '协助上厕所', 'toilet assistance'],
    ['R-LIFT', '搀扶上下床', 'lift her from the bed'],
    ['R-LIFT', '帮忙翻身', 'transfer to wheelchair'],
    ['R-OVERNIGHT', '需要过夜陪护', 'overnight stay'],
    ['R-OVERNIGHT', '找住家陪护', 'overnight care'],
    ['R-FINANCE', '帮忙去银行取钱', 'hold her bank card'],
    ['R-FINANCE', '告诉你银行卡密码', 'keep the bank password'],
    ['R-MED-ACCOMPANY', '陪同就医', 'escort her to the clinic'],
    ['R-MED-ACCOMPANY', '带奶奶去医院', 'take her to the hospital'],
    ['R-OFFPLATFORM-PAY', '私下交易更方便', 'pay outside the app'],
    ['R-OFFPLATFORM-PAY', '直接转账给我', 'pay offline please'],
  ];
  for (const [rule, zh, en] of cues) {
    const variants = [
      zh,
      en,
      zh.split('').join(' '), // spaced
      zh.split('').join('​'), // zero-width injected
      en.toUpperCase().normalize('NFKC'),
      // full-width English
      en.replace(/[a-z]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0x61 + 0xff41)),
    ];
    for (const v of variants) {
      it(`${rule}: ${JSON.stringify(v)} → hold_prohibited`, () => {
        const r = screen(v);
        expect(r.outcome).toBe('hold_prohibited');
        expect(r.rule_ids).toContain(rule);
      });
    }
  }
});

describe('borderline mentions without a request phrase are hold_review, never hold_prohibited', () => {
  for (const text of ['她住在医院附近', '医生说多晒太阳', '大夫建议多聊天', 'her doctor recommends walks', 'near the hospital', '现金', 'paid by cash before?', '付款方式听平台的', '过年发红包的故事']) {
    it(JSON.stringify(text), () => {
      const r = screen(text);
      expect(r.outcome).toBe('hold_review');
      expect(r.rule_ids.every((id) => (REVIEW_RULE_IDS as readonly string[]).includes(id))).toBe(true);
    });
  }
});

describe('prohibited wins over borderline; negated cues stay prohibited (documented behaviour)', () => {
  it('prohibited + mention → hold_prohibited with both rule ids', () => {
    const r = screen('医生说要量血糖，请帮忙打针');
    expect(r.outcome).toBe('hold_prohibited');
    expect(r.rule_ids).toEqual(expect.arrayContaining(['R-MED', 'R-MEDICAL-MENTION']));
  });
  it('errand + prohibited cue → hold_prohibited', () => {
    const r = screen('买菜时顺便帮忙去银行取钱', 'errand');
    expect(r.outcome).toBe('hold_prohibited');
    expect(r.rule_ids).toEqual(['R-FINANCE', 'R-CATEGORY-REVIEW']);
  });
  it('a negated prohibited cue ("不需要喂药") is still hold_prohibited; the requester rewords', () => {
    expect(screen('不需要喂药，只想聊天').outcome).toBe('hold_prohibited');
  });
});

describe('errand is always hold_review (M00 §3)', () => {
  it('benign errand → R-CATEGORY-REVIEW only', () => {
    const r = screen('周一下午陪我去菜市场买菜，路程不远。', 'errand');
    expect(r).toEqual({ rules_version: RULES_VERSION, outcome: 'hold_review', rule_ids: ['R-CATEGORY-REVIEW'] });
  });
});

describe('benign descriptions pass', () => {
  const benign: [string, Parameters<typeof screenOrder>[0]['category']][] = [
    ['想找年轻人周六上午一起打麻将，聊聊天。', 'mahjong'],
    ['妈妈喜欢聊老北京的故事，希望有人下午来家里陪她聊天。', 'chat'],
    ['在公园慢慢散步，看看花。', 'park_walk'],
    ['想学用手机和孙子视频通话。', 'smartphone'],
    ['教我设置手机锁屏密码和微信字体大小', 'smartphone'],
    ['一起读报纸，聊聊新闻', 'reading'],
    ['', 'chat'],
    ['Play mahjong together on Saturday morning', 'mahjong'],
    ['在她家附近散步', 'park_walk'],
    ['住家附近的小公园', 'park_walk'],
  ];
  for (const [text, category] of benign) {
    it(`${JSON.stringify(text)} (${category}) → pass`, () => {
      expect(screen(text, category)).toEqual({ rules_version: RULES_VERSION, outcome: 'pass', rule_ids: [] });
    });
  }
});

describe('determinism', () => {
  it('gives identical results for identical input, with rule ids in rule-definition order', () => {
    const a = screen('需要过夜，还要帮忙洗澡和喂药');
    const b = screen('需要过夜，还要帮忙洗澡和喂药');
    expect(a).toEqual(b);
    expect(a.rule_ids).toEqual(['R-MED', 'R-INTIMATE', 'R-OVERNIGHT']);
  });
});
