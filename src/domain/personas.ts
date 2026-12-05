// Fixture v1 personas (M00 D5; docs/master/03_PERSONAS_JOURNEYS.md §3.1).
// Every person here is fictional. No phones, ID numbers, addresses or photos.
// Field names match the SQLite columns so the same rows feed seed, reset and checksum.

export type PersonaKind = 'account' | 'recipient_profile';

export type Persona = {
  id: string;
  display_name: string;
  age: number;
  area_label: string;
  role_label: string;
  kind: PersonaKind;
  switchable: boolean;
  bio: string;
};

/**
 * FROZEN persona list of fixture-v1…v9 (M10_PLAN.md §E.2, §Q.7; AUTH-M10-B1 T0-Q4). Every historical
 * fixture function and checksum is built from this list; it never changes.
 */
export const PERSONAS_BASE: readonly Readonly<Persona>[] = [
  {
    id: 'p-wang',
    display_name: '王阿姨',
    age: 73,
    area_label: '北京 · 海淀',
    role_label: '直接下单的长者',
    kind: 'account',
    switchable: true,
    bio: '喜欢打麻将，想找年轻人聊聊天。（虚构人物）',
  },
  {
    id: 'p-li-recipient',
    display_name: '李奶奶',
    age: 80,
    area_label: '北京',
    role_label: '受助老人 · 无账号',
    kind: 'recipient_profile',
    switchable: false,
    bio: '不使用本应用，由女儿协助安排陪伴。（虚构人物）',
  },
  {
    id: 'p-li-daughter',
    display_name: '李女士',
    age: 45,
    area_label: '上海',
    role_label: '已授权家属',
    kind: 'account',
    switchable: true,
    bio: '在上海工作，为母亲李奶奶安排陪伴。（虚构人物）',
  },
  {
    id: 'p-chen',
    display_name: '小陈',
    age: 21,
    area_label: '北京',
    role_label: '已认证学生',
    kind: 'account',
    switchable: true,
    bio: '虚构的北京在校大学生，擅长教长辈用智能手机。（虚构人物）',
  },
  {
    id: 'p-zhou',
    display_name: '小周',
    age: 22,
    area_label: '北京',
    role_label: '学生 · 未被选中',
    kind: 'account',
    switchable: true,
    bio: '虚构的在校学生，申请过订单但未被选中。（虚构人物）',
  },
  {
    // PROPOSED name — confirm or rename with the project owner.
    id: 'p-community',
    display_name: '小林',
    age: 30,
    area_label: '北京',
    role_label: '社区会员',
    kind: 'account',
    switchable: true,
    bio: '喜欢浏览社区动态。（虚构人物）',
  },
  {
    // PROPOSED name — confirm or rename with the project owner.
    id: 'p-moderator',
    display_name: '审核员 赵老师',
    age: 38,
    area_label: '北京',
    role_label: '内容与纠纷审核',
    kind: 'account',
    switchable: true,
    bio: '负责审核内容与纠纷。（虚构人物）',
  },
];

/**
 * Personas added by fixture-v10 (M10, OD-M10-21, AUTH-M10-B1 T0-Q3): a second fictional moderator, so an
 * appeal can be decided by a moderator other than the original decider (I-17). Holds no booking, post,
 * thread, report, recipient or companion profile.
 */
export const V10_PERSONAS: readonly Readonly<Persona>[] = [
  {
    id: 'p-moderator-2',
    display_name: '复核员 孙老师',
    age: 41,
    area_label: '北京',
    role_label: '申诉复核',
    kind: 'account',
    switchable: true,
    bio: '负责独立复核申诉。（虚构人物）',
  },
];

/** The current persona list (fixture-v10): the frozen base plus the fixture-v10 additions. */
export const PERSONAS: readonly Readonly<Persona>[] = [...PERSONAS_BASE, ...V10_PERSONAS];
