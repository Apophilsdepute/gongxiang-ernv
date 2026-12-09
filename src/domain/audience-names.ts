// AUTH-AUDIENCE-MVP: server-side generation of temporary FICTIONAL visitor identities. Visitors never type a name or
// pick an id; the server proposes a candidate, which they may regenerate before joining. Names are curated so they
// never equal a seeded persona's name (王阿姨, 李奶奶, 李女士, 小陈, 小周, 小林, the two reviewers) and never take one of
// the three portrait names (the client falls back to the initial avatar).
import { AREA_CODES } from './orders.ts';
import { AVAILABILITY_SLOTS, PROFILE_ACTIVITIES } from './companions.ts';

export const AUDIENCE_ROLES = ['student', 'family', 'elder'] as const;
export type AudienceRole = (typeof AUDIENCE_ROLES)[number];
export const isAudienceRole = (v: unknown): v is AudienceRole => typeof v === 'string' && (AUDIENCE_ROLES as readonly string[]).includes(v);

/** Every name a visitor can never receive (seeded personas, portrait names). */
export const RESERVED_NAMES: ReadonlySet<string> = new Set(['王阿姨', '李奶奶', '李女士', '小陈', '小周', '小林', '审核员 赵老师', '复核员 孙老师']);

const STUDENT_GIVEN = ['雨', '树', '禾', '溪', '安', '乐', '柚', '橙', '栗', '茉', '桃', '杉', '苗', '岚', '屿', '米', '果', '麦', '言', '舟', '航', '帆', '沐', '晴', '朗', '悦', '诺', '可', '亦', '云', '星', '叶', '竹', '松', '风', '夏', '冬', '北', '南', '远'];
const SURNAMES = ['张', '刘', '杨', '黄', '吴', '徐', '马', '胡', '郭', '何', '高', '罗', '郑', '梁', '谢', '宋', '唐', '许', '韩', '冯', '邓', '曹', '彭', '曾', '田', '董', '潘', '袁', '蒋', '蔡', '余', '杜', '叶', '程', '苏', '魏', '吕', '丁', '任', '沈', '姚', '卢', '姜', '崔', '钟', '谭', '陆', '汪', '范', '金', '石', '廖', '贾', '夏', '韦', '方'];

export const AREA_LABELS: Record<(typeof AREA_CODES)[number], string> = {
  'bj-haidian': '北京 · 海淀',
  'bj-chaoyang': '北京 · 朝阳',
  'bj-xicheng': '北京 · 西城',
  'bj-dongcheng': '北京 · 东城',
  'bj-fengtai': '北京 · 丰台',
};

const STUDENT_BLURBS = [
  '喜欢听长辈讲老北京的故事。',
  '会教智能手机，也爱陪人下棋。',
  '周末常去公园，散步聊天都可以。',
  '学中文系，读报念书很拿手。',
  '耐心好，愿意慢慢陪长辈学新东西。',
];
const ELDER_BLURBS = ['退休在家，想找年轻人聊聊天。', '爱打麻将，也想学学手机。', '天气好就去公园遛弯。', '喜欢读报，想有人一起聊聊新闻。'];
const FAMILY_BLURBS = ['工作忙，想给家里老人找个伴。', '人在外地，想让父母多些陪伴。', '想给老人安排每周的聊天陪伴。'];
const HEADLINES = ['愿意陪长辈聊天，也能教手机的基本用法。', '喜欢下棋和散步，说话慢、有耐心。', '读报念书、陪聊解闷都可以。', '会打麻将，周末有空陪长辈去公园。'];

/** A candidate identity (no ids: those are generated only at join). */
export type Candidate = {
  role: AudienceRole;
  displayName: string;
  age: number;
  areaCode: (typeof AREA_CODES)[number];
  bio: string;
  /** family only: the fictional person they arrange companionship for (no account). */
  recipientName?: string;
  recipientAge?: number;
  /** student only: the published companion profile. */
  profile?: { headline: string; activities: string[]; availability: string[]; serviceAreas: string[]; rateFen: number };
};

type Rand = (n: number) => number;
const pick = <T>(rand: Rand, xs: readonly T[]): T => xs[rand(xs.length)]!;
const pickSome = <T>(rand: Rand, xs: readonly T[], k: number): T[] => {
  const pool = [...xs];
  const out: T[] = [];
  while (out.length < k && pool.length > 0) out.push(pool.splice(rand(pool.length), 1)[0]!);
  return out;
};

export const FICTIONAL_TAG = '（体验账号 · 虚构人物）';

/** Proposes a fictional identity for `role`; `taken` are display names already in use (they are avoided). */
export function proposeCandidate(role: AudienceRole, rand: Rand, taken: ReadonlySet<string>): Candidate {
  const name = (make: () => string): string => {
    for (let i = 0; i < 40; i++) {
      const n = make();
      if (!RESERVED_NAMES.has(n) && !taken.has(n)) return n;
    }
    // Every simple name is in use: add a small distinguishing number.
    for (;;) {
      const n = `${make()}${2 + rand(98)}`;
      if (!RESERVED_NAMES.has(n) && !taken.has(n)) return n;
    }
  };
  const areaCode = pick(rand, AREA_CODES);
  if (role === 'student') {
    const displayName = name(() => `小${pick(rand, STUDENT_GIVEN)}`);
    return {
      role,
      displayName,
      age: 19 + rand(6),
      areaCode,
      bio: `虚构的北京在校大学生，${pick(rand, STUDENT_BLURBS)}${FICTIONAL_TAG}`,
      profile: {
        headline: pick(rand, HEADLINES),
        activities: pickSome(rand, PROFILE_ACTIVITIES, 2 + rand(2)),
        availability: pickSome(rand, AVAILABILITY_SLOTS, 1 + rand(2)),
        serviceAreas: [areaCode, ...pickSome(rand, AREA_CODES.filter((a) => a !== areaCode), 1)],
        rateFen: (5 + rand(4)) * 1000,
      },
    };
  }
  if (role === 'elder') {
    const displayName = name(() => `${pick(rand, SURNAMES)}${pick(rand, ['阿姨', '叔叔', '奶奶', '爷爷'])}`);
    return { role, displayName, age: 66 + rand(17), areaCode, bio: `${pick(rand, ELDER_BLURBS)}${FICTIONAL_TAG}` };
  }
  const surname = pick(rand, SURNAMES);
  const displayName = name(() => `${pick(rand, SURNAMES)}${pick(rand, ['女士', '先生'])}`);
  const recipientName = `${surname}${pick(rand, ['奶奶', '爷爷'])}`;
  return {
    role,
    displayName,
    age: 38 + rand(15),
    areaCode,
    bio: `${pick(rand, FAMILY_BLURBS)}${FICTIONAL_TAG}`,
    recipientName: RESERVED_NAMES.has(recipientName) ? `${surname}姥姥` : recipientName,
    recipientAge: 76 + rand(13),
  };
}

export const ROLE_LABELS: Record<AudienceRole, string> = {
  student: '体验学生 · 模拟认证',
  elder: '体验长者 · 模拟认证',
  family: '体验家属 · 模拟授权',
};
