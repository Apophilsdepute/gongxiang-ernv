// Bilingual interface (T9.5): Simplified Chinese (default) and English.
// Every piece of interface text lives here. Fictional content (names, bios,
// role labels from the fixture) is shown as stored and is never translated.
// The language is kept in the URL (?lang=en), not in browser storage.
import { createContext } from 'preact';
import { useContext } from 'preact/hooks';

export const LOCALES = ['zh-CN', 'en'] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = 'zh-CN';

const zh = {
  'app.title': '[演示] 共享儿女 · 虚构数据',
  'banner.text': '演示环境 · 虚构数据 · 不涉及真实交易',
  'banner.aria': '演示环境提示',
  'lang.switch': 'English',
  'lang.aria': '切换语言 / Switch language',
  'nav.back': '‹ 返回',
  'nav.backAria': '返回',
  'nav.main': '主导航',
  'tab.community': '社区',
  'tab.discover': '发现',
  'tab.messages': '消息',
  'tab.me': '我的',
  'title.demo': '演示入口',
  'title.ops': '演示控制台',
  'common.loading': '正在加载…',
  'placeholder.community.title': '社区动态',
  'placeholder.community.detail': '这里将展示虚构的社区故事与动态。',
  'placeholder.discover.title': '发现陪伴',
  'placeholder.discover.detail': '这里将展示虚构的陪伴订单与陪伴者资料。',
  'placeholder.messages.title': '消息',
  'placeholder.messages.detail': '这里将展示站内消息与消息请求。',
  'placeholder.notYet': '本功能尚未开放（计划于 {milestone} 实现）',
  'ops.floating': '返回演示控制台',
  'notice.reset': '演示数据已重置为初始测试数据（fixture-v1）· 当前无模拟身份',
  'd00.heading': '演示入口',
  'd00.subtitle': '仅限演示操作员 · 演示环境 · 所有用户均为虚构',
  'd00.login.title': '操作员登录',
  'd00.login.passcode': '操作员口令',
  'd00.login.submit': '登录',
  'd00.login.pending': '正在登录…',
  'd00.pick.title': '选择模拟身份',
  'd00.pick.notSwitchable': '无账号 · 不可切换（由家属代办）',
  'd00.pick.note': '切换身份仅限隔离演示环境',
  'd00.pick.enter': '进入模拟场景',
  'd00.pick.entering': '正在进入…',
  'd00.pick.loadError': '无法加载虚构身份列表',
  'd00.pick.switchError': '无法切换到该身份',
  'd00.toConsole': '演示控制台',
  'ops.notOperator.title': '仅限演示操作员',
  'ops.notOperator.body': '此页面只对已登录的演示操作员开放。',
  'ops.notOperator.link': '前往演示入口',
  'ops.heading': '演示控制台',
  'ops.subtitle': '授权重置 · 仅限开发团队测试环境',
  'ops.fixtureVersion': '当前数据集版本',
  'ops.currentPersona': '当前模拟身份',
  'ops.none': '无',
  'ops.switch': '切换虚构角色',
  'ops.persist': '当前数据会正常持久化，服务器重启后仍然保留。',
  'ops.reset': '重置为初始测试数据',
  'ops.resetNote': '重置需要再次确认；仅作用于本机演示数据库',
  'ops.logout': '退出操作员',
  'reset.title': '重置为初始测试数据？',
  'reset.body': '所有虚构数据将恢复为 fixture-v1，演示中的修改会被清除，所有模拟身份将退出。此操作不可撤销。',
  'reset.typePrompt': '请输入“{word}”以确认',
  'reset.cancel': '取消',
  'reset.confirm': '确认重置',
  'reset.pending': '正在重置…',
  'error.login.wrong': '口令不正确',
  'error.login.locked': '尝试次数过多，已锁定 15 分钟',
  'error.login.notConfigured': '本机未配置操作员口令（见 .env.local）',
  'error.login.demoOff': '演示模式未开启（DEMO_MODE=1）',
  'error.login.generic': '暂时无法登录，请稍后再试',
  'error.offline': '无法连接本地服务，请确认演示服务已启动',
  'error.reset.duplicate': '重置已提交，请勿重复操作',
  'error.reset.expired': '确认已过期，请重试',
  'error.reset.forbidden': '仅限演示操作员，请重新登录',
  'error.reset.failed': '重置失败，数据未改变',
  'me.guest.title': '当前为访客',
  'me.guest.body': '本演示中的所有人物与数据均为虚构。',
  'me.guest.link': '演示入口（仅限演示操作员）',
  'me.none.title': '当前无模拟身份',
  'me.none.body': '请在演示入口选择一个虚构身份。',
  'me.none.link': '选择模拟身份',
  'me.age': '{age} 岁',
  'me.fictional': '虚构人物 · 仅用于课堂演示',
  'me.bio.title': '个人简介',
  'me.bio.counter': '{count} / {max} 字',
  'me.bio.tooLong': '最多 {max} 字',
  'me.bio.cancel': '取消',
  'me.bio.save': '保存',
  'me.bio.saving': '正在保存…',
  'me.bio.saved': '已保存',
  'me.bio.edit': '编辑简介',
  'me.bio.failed': '保存失败，请检查内容后重试',
} as const;

export type MessageKey = keyof typeof zh;
type Dictionary = Record<MessageKey, string>;

// A missing or extra key here is a TypeScript error: English must cover every key.
const en: Dictionary = {
  'app.title': '[Demo] Gongxiang Ernv · Fictional data',
  'banner.text': 'Demo environment · Fictional data · No real transactions',
  'banner.aria': 'Demo environment notice',
  'lang.switch': '中文',
  'lang.aria': 'Switch language',
  'nav.back': '‹ Back',
  'nav.backAria': 'Back',
  'nav.main': 'Main navigation',
  'tab.community': 'Community',
  'tab.discover': 'Discover',
  'tab.messages': 'Messages',
  'tab.me': 'Me',
  'title.demo': 'Demo entry',
  'title.ops': 'Demo console',
  'common.loading': 'Loading…',
  'placeholder.community.title': 'Community',
  'placeholder.community.detail': 'Fictional community stories and posts will appear here.',
  'placeholder.discover.title': 'Discover companions',
  'placeholder.discover.detail': 'Fictional companionship requests and companion profiles will appear here.',
  'placeholder.messages.title': 'Messages',
  'placeholder.messages.detail': 'In-app messages and message requests will appear here.',
  'placeholder.notYet': 'Not available yet (planned for {milestone})',
  'ops.floating': 'Back to demo console',
  'notice.reset': 'Demo data reset to the initial test data (fixture-v1) · No persona selected',
  'd00.heading': 'Demo entry',
  'd00.subtitle': 'Demo operators only · Demo environment · All users are fictional',
  'd00.login.title': 'Operator login',
  'd00.login.passcode': 'Operator passcode',
  'd00.login.submit': 'Log in',
  'd00.login.pending': 'Logging in…',
  'd00.pick.title': 'Choose a fictional persona',
  'd00.pick.notSwitchable': 'No account · cannot be selected (managed by family)',
  'd00.pick.note': 'Persona switching works only in the isolated demo',
  'd00.pick.enter': 'Enter scenario',
  'd00.pick.entering': 'Entering…',
  'd00.pick.loadError': 'Could not load the persona list',
  'd00.pick.switchError': 'Could not switch to this persona',
  'd00.toConsole': 'Demo console',
  'ops.notOperator.title': 'Demo operators only',
  'ops.notOperator.body': 'This page is only available to a logged-in demo operator.',
  'ops.notOperator.link': 'Go to demo entry',
  'ops.heading': 'Demo console',
  'ops.subtitle': 'Authorized reset · Team test environment only',
  'ops.fixtureVersion': 'Data set version',
  'ops.currentPersona': 'Current persona',
  'ops.none': 'None',
  'ops.switch': 'Switch persona',
  'ops.persist': 'Data is saved normally and survives a server restart.',
  'ops.reset': 'Reset to initial test data',
  'ops.resetNote': 'Reset asks for confirmation and only affects this computer’s demo database',
  'ops.logout': 'Log out operator',
  'reset.title': 'Reset to the initial test data?',
  'reset.body':
    'All fictional data returns to fixture-v1, changes made during the demo are erased and every persona is signed out. This cannot be undone.',
  'reset.typePrompt': 'Type “{word}” to confirm',
  'reset.cancel': 'Cancel',
  'reset.confirm': 'Confirm reset',
  'reset.pending': 'Resetting…',
  'error.login.wrong': 'Incorrect passcode',
  'error.login.locked': 'Too many attempts. Locked for 15 minutes',
  'error.login.notConfigured': 'No operator passcode is set on this computer (see .env.local)',
  'error.login.demoOff': 'Demo mode is off (DEMO_MODE=1)',
  'error.login.generic': 'Cannot log in right now. Please try again later',
  'error.offline': 'Cannot reach the local service. Check that the demo server is running',
  'error.reset.duplicate': 'Reset already submitted. Please do not repeat it',
  'error.reset.expired': 'Confirmation expired. Please try again',
  'error.reset.forbidden': 'Demo operators only. Please log in again',
  'error.reset.failed': 'Reset failed; the data was not changed',
  'me.guest.title': 'You are browsing as a guest',
  'me.guest.body': 'Every person and all data in this demo are fictional.',
  'me.guest.link': 'Demo entry (operators only)',
  'me.none.title': 'No persona selected',
  'me.none.body': 'Choose a fictional persona in the demo entry.',
  'me.none.link': 'Choose a persona',
  'me.age': 'age {age}',
  'me.fictional': 'Fictional person · classroom demo only',
  'me.bio.title': 'About me',
  'me.bio.counter': '{count} / {max} characters',
  'me.bio.tooLong': 'At most {max} characters',
  'me.bio.cancel': 'Cancel',
  'me.bio.save': 'Save',
  'me.bio.saving': 'Saving…',
  'me.bio.saved': 'Saved',
  'me.bio.edit': 'Edit',
  'me.bio.failed': 'Save failed. Check the text and try again',
};

export const dictionaries: Record<Locale, Dictionary> = { 'zh-CN': zh, en };

export function translate(locale: Locale, key: MessageKey, vars: Record<string, string | number> = {}): string {
  return dictionaries[locale][key].replace(/\{(\w+)\}/g, (m, name: string) =>
    name in vars ? String(vars[name]) : m,
  );
}

export function parseLocale(search: string): Locale {
  const lang = new URLSearchParams(search).get('lang');
  return (LOCALES as readonly string[]).includes(lang ?? '') ? (lang as Locale) : DEFAULT_LOCALE;
}

/** URL query string with the language set (the default language is left out). */
export function localeSearch(search: string, locale: Locale): string {
  const params = new URLSearchParams(search);
  if (locale === DEFAULT_LOCALE) params.delete('lang');
  else params.set('lang', locale);
  const q = params.toString();
  return q ? `?${q}` : '';
}

export type T = (key: MessageKey, vars?: Record<string, string | number>) => string;

export const I18nContext = createContext<{ locale: Locale; t: T; setLocale: (l: Locale) => void }>({
  locale: DEFAULT_LOCALE,
  t: (key, vars) => translate(DEFAULT_LOCALE, key, vars),
  setLocale: () => {},
});

export const useI18n = () => useContext(I18nContext);
