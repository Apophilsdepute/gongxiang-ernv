// Order catalog, field validation, schedule rules and the contact/privacy guard
// (M03 T1; PR-001, 003, 005, 021, 023, 037; M03_PLAN.md §4, §7.1, §7.3, §8).
// Pure functions. All values are fictional classroom illustrations, not commercial policy.
// The clock is always passed in (`now`), so tests are deterministic.

export const ORDER_CATEGORIES = ['chat', 'mahjong', 'park_walk', 'smartphone', 'reading', 'errand'] as const;
export type OrderCategory = (typeof ORDER_CATEGORIES)[number];

export const DURATIONS = [60, 90, 120, 180] as const;
export const PLACE_TYPES = ['home', 'public'] as const;
export const SCHEDULE_KINDS = ['fixed', 'flexible'] as const;
export const WINDOW_BANDS = { morning: { start: 9 * 60, end: 12 * 60 }, afternoon: { start: 14 * 60, end: 18 * 60 } } as const;
export type WindowBand = keyof typeof WINDOW_BANDS;
export const CITY_CODES = ['beijing'] as const;
/** District-level approximate areas only (PR-020, PR-023); no coordinates, no addresses. */
export const AREA_CODES = ['bj-haidian', 'bj-chaoyang', 'bj-xicheng', 'bj-dongcheng', 'bj-fengtai'] as const;

export const MAX_DESCRIPTION_CHARS = 120;
/** Illustrative whole-yuan range, stored in fen (OD-7). No fee field exists (PR-037). */
export const PRICE_MIN_FEN = 2000;
export const PRICE_MAX_FEN = 50000;
export const BOOKING_HORIZON_DAYS = 60;
export const MAX_WINDOW_DAYS = 14;
export const FIXED_EARLIEST_START = 8 * 60;
export const FIXED_LATEST_START = 19 * 60 + 30;
export const DAY_END = 20 * 60;
export const START_GRID_MINUTES = 30;
/** Beijing time (Asia/Shanghai) is UTC+8 all year; China has no daylight saving time. */
export const DEMO_UTC_OFFSET_MINUTES = 8 * 60;

/** Every editable order field (the SQLite columns). There is no address or contact field. */
export type OrderFields = {
  category: OrderCategory;
  description: string;
  duration_min: number | null;
  price_fen: number | null;
  schedule_kind: (typeof SCHEDULE_KINDS)[number] | null;
  /** 'YYYY-MM-DDTHH:mm', Beijing local time. */
  fixed_start: string | null;
  /** 'YYYY-MM-DD', Beijing local dates. */
  window_from: string | null;
  window_to: string | null;
  window_band: WindowBand | null;
  place_type: (typeof PLACE_TYPES)[number] | null;
  city_code: (typeof CITY_CODES)[number];
  area_code: (typeof AREA_CODES)[number] | null;
};

/** Fields a client may set. city_code is not client-settable (Beijing only, PR-007). */
export const EDITABLE_FIELDS = [
  'category',
  'description',
  'duration_min',
  'price_fen',
  'schedule_kind',
  'fixed_start',
  'window_from',
  'window_to',
  'window_band',
  'place_type',
  'area_code',
] as const satisfies readonly (keyof OrderFields)[];
type EditableField = (typeof EDITABLE_FIELDS)[number];
export type OrderPatch = Partial<Pick<OrderFields, EditableField>>;

export type FieldCheck =
  | { ok: true }
  | { ok: false; error: 'invalid_field' | 'incomplete_order' | 'schedule_out_of_range'; field: string }
  | { ok: false; error: 'contact_info_not_allowed' };

export function emptyOrderFields(category: OrderCategory): OrderFields {
  return {
    category,
    description: '',
    duration_min: null,
    price_fen: null,
    schedule_kind: null,
    fixed_start: null,
    window_from: null,
    window_to: null,
    window_band: null,
    place_type: null,
    city_code: 'beijing',
    area_code: null,
  };
}

const includes = <T>(list: readonly T[], x: unknown): x is T => list.includes(x as T);

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const DATETIME_RE = /^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})$/;

/** A real calendar date in 'YYYY-MM-DD' form. */
export function isDate(x: unknown): x is string {
  if (typeof x !== 'string') return false;
  const m = DATE_RE.exec(x);
  if (!m) return false;
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  return d.toISOString().slice(0, 10) === x;
}

/** 'YYYY-MM-DDTHH:mm' with a real date and a valid 24-hour time. */
export function isLocalDateTime(x: unknown): x is string {
  if (typeof x !== 'string') return false;
  const m = DATETIME_RE.exec(x);
  return m !== null && isDate(m[1]) && Number(m[2]) <= 23 && Number(m[3]) <= 59;
}

/** The current calendar date in Beijing. */
export function shanghaiDate(now: Date): string {
  return new Date(now.getTime() + DEMO_UTC_OFFSET_MINUTES * 60_000).toISOString().slice(0, 10);
}

export function addDays(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

const daysBetween = (from: string, to: string) =>
  Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);

const fieldValid: Record<EditableField, (v: unknown) => boolean> = {
  category: (v) => includes(ORDER_CATEGORIES, v),
  description: (v) => typeof v === 'string',
  duration_min: (v) => v === null || includes(DURATIONS, v),
  price_fen: (v) =>
    v === null ||
    (typeof v === 'number' && Number.isInteger(v) && v % 100 === 0 && v >= PRICE_MIN_FEN && v <= PRICE_MAX_FEN),
  schedule_kind: (v) => v === null || includes(SCHEDULE_KINDS, v),
  fixed_start: (v) => v === null || isLocalDateTime(v),
  window_from: (v) => v === null || isDate(v),
  window_to: (v) => v === null || isDate(v),
  window_band: (v) => v === null || (typeof v === 'string' && Object.hasOwn(WINDOW_BANDS, v)),
  place_type: (v) => v === null || includes(PLACE_TYPES, v),
  area_code: (v) => v === null || includes(AREA_CODES, v),
};

/**
 * Untrusted client input → a typed patch. Only EDITABLE_FIELDS are read; anything else
 * (status, requester, role, revision, outcome, severity, city…) is ignored (O5).
 */
export function parseOrderPatch(
  input: unknown,
): { ok: true; patch: OrderPatch } | { ok: false; error: 'invalid_field'; field: string } {
  if (typeof input !== 'object' || input === null || Array.isArray(input)) {
    return { ok: false, error: 'invalid_field', field: 'body' };
  }
  const patch: Record<string, unknown> = {};
  for (const f of EDITABLE_FIELDS) {
    if (!Object.hasOwn(input, f)) continue;
    const v = (input as Record<string, unknown>)[f];
    if (!fieldValid[f](v)) return { ok: false, error: 'invalid_field', field: f };
    patch[f] = v;
  }
  return { ok: true, patch: patch as OrderPatch };
}

const charCount = (s: string) => [...s].length;

/**
 * Shape and consistency checks that apply to every saved order, drafts included,
 * plus the contact guard (OD-5). Never echoes the description back.
 */
export function validateFields(f: OrderFields): FieldCheck {
  for (const k of EDITABLE_FIELDS) {
    if (!fieldValid[k](f[k])) return { ok: false, error: 'invalid_field', field: k };
  }
  if (!includes(CITY_CODES, f.city_code)) return { ok: false, error: 'invalid_field', field: 'city_code' };
  if (charCount(f.description) > MAX_DESCRIPTION_CHARS) return { ok: false, error: 'invalid_field', field: 'description' };
  if (f.category === 'park_walk' && f.place_type === 'home') {
    return { ok: false, error: 'invalid_field', field: 'place_type' };
  }
  const fixedSet = f.fixed_start !== null;
  const windowSet = f.window_from !== null || f.window_to !== null || f.window_band !== null;
  const consistent =
    f.schedule_kind === 'fixed' ? !windowSet : f.schedule_kind === 'flexible' ? !fixedSet : !fixedSet && !windowSet;
  if (!consistent) return { ok: false, error: 'invalid_field', field: 'schedule_kind' };
  if (containsContactInfo(f.description)) return { ok: false, error: 'contact_info_not_allowed' };
  return { ok: true };
}

const minutesOf = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));

/** Everything required to submit (§4.2), and the schedule rules against Beijing "today" (§8). */
export function validateForSubmit(f: OrderFields, now: Date): FieldCheck {
  const base = validateFields(f);
  if (!base.ok) return base;
  for (const k of ['duration_min', 'price_fen', 'schedule_kind', 'place_type', 'area_code'] as const) {
    if (f[k] === null) return { ok: false, error: 'incomplete_order', field: k };
  }
  const required = f.schedule_kind === 'fixed' ? (['fixed_start'] as const) : (['window_from', 'window_to', 'window_band'] as const);
  for (const k of required) {
    if (f[k] === null) return { ok: false, error: 'incomplete_order', field: k };
  }

  const today = shanghaiDate(now);
  const min = addDays(today, 1);
  const max = addDays(today, BOOKING_HORIZON_DAYS);
  const duration = f.duration_min!;
  const out = (field: string): FieldCheck => ({ ok: false, error: 'schedule_out_of_range', field });

  if (f.schedule_kind === 'fixed') {
    const [date, time] = f.fixed_start!.split('T') as [string, string];
    const start = minutesOf(time);
    if (date < min || date > max) return out('fixed_start');
    if (start < FIXED_EARLIEST_START || start > FIXED_LATEST_START || start % START_GRID_MINUTES !== 0) {
      return out('fixed_start');
    }
    if (start + duration > DAY_END) return out('fixed_start');
    return { ok: true };
  }

  const from = f.window_from!;
  const to = f.window_to!;
  if (from < min || from > max) return out('window_from');
  if (to < from || to > max || daysBetween(from, to) + 1 > MAX_WINDOW_DAYS) return out('window_to');
  const band = WINDOW_BANDS[f.window_band!];
  if (duration > band.end - band.start) return out('duration_min');
  return { ok: true };
}

// ---------------------------------------------------------------------------------------
// Contact / private-data guard (§7.3, OD-5). The text is refused before anything is
// saved or logged. Patterns run on NFKC + lowercase text.

const CN_DIGITS: Record<string, string> = {
  〇: '0', 零: '0', 一: '1', 二: '2', 三: '3', 四: '4', 五: '5', 六: '6', 七: '7', 八: '8', 九: '9',
};
const CONTACT_PATTERNS: readonly RegExp[] = [
  // e-mail
  /[a-z0-9._%+-]+@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}/,
  // URL or bare domain
  /(https?:\/\/|www\.)/,
  /\b[a-z0-9-]+\.(com|cn|net|org|top|xyz|io|cc|me|info)\b/,
  // WeChat / QQ id: a cue followed by ":" and a token, or by a token that contains a digit
  /(微信|威信|薇信|v信|weixin|wechat|vx|wx|qq)(号|id)?\s*:\s*[a-z0-9_-]{4,}/,
  /(微信|威信|薇信|v信|weixin|wechat|vx|wx|qq)\s*(号|id)?\s*(?=[a-z0-9_-]*\d)[a-z][a-z0-9_-]{4,}/,
  // Purely alphabetic WeChat ids (owner review correction). The id shape — a letter, then
  // 5–19 letters/digits/_/- — is a classroom detection heuristic, not an authoritative or
  // exhaustive validation of real WeChat ids.
  //   an explicit id label + id: 微信号abcdef, wechat id ayiwang ("wechat identity" stays allowed)
  /(微信|威信|薇信|v信|weixin|wechat|vx|wx|qq)\s*(号|id\b)\s*[a-z][a-z0-9_-]{5,19}/,
  //   a Chinese WeChat cue directly followed by an ASCII id: 加我微信 wangayi (微信字体 stays allowed)
  /(微信|威信|薇信|v信)\s*[a-z][a-z0-9_-]{5,19}/,
  //   stand-alone vx/wx slang + id: wx abcdef (bare "wechat friends" stays allowed)
  /(?<![a-z])(vx|wx)\s*[a-z][a-z0-9_-]{5,19}/,
  // exact-address cues (a number only counts with an address context word, so dates such
  // as 12月19号, metro lines such as 10号线 and gates such as 3号门 stay allowed)
  /\d+\s*(号楼|栋|幢|单元|室|号院|弄)/,
  /(路|街|道|巷|胡同|里)\s*\d+\s*号/,
  /(小区|社区|大院|大厦|公寓|花园|家园|村)\s*\d+\s*号/,
  /\d+\s*(号房|房间)/,
  //   building-unit-room numbering such as 3-2-301 (ISO dates such as 2026-12-19 cannot match)
  /(?<!\d)\d{1,3}-\d{1,2}-\d{3,4}(?!\d)/,
  /门牌/,
];

/** Date-shaped text (2026-12-19, 2026.12.19, 2026/12/19); only real calendar dates are exempt. */
const FULL_DATE = /(?<!\d)(\d{4})[-./](\d{1,2})[-./](\d{1,2})(?!\d)/g;

/** Removes REAL calendar dates before phone counting; invalid ones (9999-99-99) are kept. */
const withoutRealDates = (t: string) =>
  t.replace(FULL_DATE, (m, y: string, mo: string, d: string) =>
    isDate(`${y}-${mo.padStart(2, '0')}-${d.padStart(2, '0')}`) ? ' ' : m,
  );

/** True if the text looks like it contains a phone number, e-mail, URL, WeChat/QQ id or exact address. */
export function containsContactInfo(text: string): boolean {
  const t = text.normalize('NFKC').toLowerCase();
  // Phone-like: 7+ digits once separators are removed and Chinese numerals mapped.
  const digits = [...withoutRealDates(t)]
    .map((ch) => CN_DIGITS[ch] ?? ch)
    .join('')
    .replace(/[\s\-.()（）+]/g, '');
  if (/\d{7,}/.test(digits)) return true;
  return CONTACT_PATTERNS.some((re) => re.test(t));
}
