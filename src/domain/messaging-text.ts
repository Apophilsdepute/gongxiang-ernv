// M08 Batch 1 T1 (AUTH-M08-B1; M08_PLAN.md §E.4): pure validation of untrusted message text and of
// pagination cursors. No I/O. Message text is user-supplied free text: it is validated and
// normalized here, stored as plain text, and rendered only as text (never HTML, links or markdown).

export const BODY_MAX_CHARS = 500;
export const BODY_MAX_LINES = 20;
/** Structural cap on a thread's sequence numbers (M08_PLAN.md §E.1, §E.5). */
export const SEQ_MAX = 2000;
export const PAGE_DEFAULT = 30;
export const PAGE_MAX = 50;

/** Control characters other than LF (\p{Cc}). */
const CONTROL = /[\p{Cc}]/u;
/** Format characters (\p{Cf}): bidi controls, zero-width characters, BOM, … — except U+200D (emoji ZWJ). */
const FORMAT = /[\p{Cf}]/u;
const ZWJ = '\u200d';
/** Well-formed UTF-16: no unpaired surrogate (checked without the `u` flag, code unit by code unit). */
const LONE_SURROGATE = /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/;
/** Characters that render as nothing on their own: whitespace, ZWJ, combining marks, Hangul fillers. */
const INVISIBLE = /^[\s\u200d\p{M}\u115f\u1160\u3164\uffa0\u2800]$/u;
/** Private-use characters (no meaning shared between users; a smuggling channel). */
const PRIVATE_USE = /^\p{Co}$/u;
/** Variation selectors (BMP and supplementary). */
const VARIATION_SELECTOR = /^[\ufe00-\ufe0f\u{e0100}-\u{e01ef}]$/u;
/** Combining marks. */
const MARK = /^\p{M}$/u;
/** At most this many combining marks may follow one base character. */
export const MAX_MARKS_PER_BASE = 4;
/** Line/paragraph separators (Zl/Zp). */
const SEPARATORS = /[\u2028\u2029]/u;
/** Noncharacters: U+FDD0–U+FDEF and the last two code points of every plane. */
function isNoncharacter(cp: number): boolean {
  return (cp >= 0xfdd0 && cp <= 0xfdef) || (cp & 0xfffe) === 0xfffe;
}

export type TextResult = { ok: true; body: string } | { ok: false };

/**
 * Normalizes and validates a message body: CRLF → LF, trim; then 1–500 code points, at most 20 lines,
 * well-formed UTF-16, no control character except LF, no format character except ZWJ, no U+2028/2029,
 * no noncharacter, not whitespace-only. Returns the normalized text that is stored and compared.
 */
export function normalizeBody(input: unknown): TextResult {
  if (typeof input !== 'string') return { ok: false };
  if (LONE_SURROGATE.test(input)) return { ok: false };
  const normalized = input.replace(/\r\n/g, '\n');
  // Every character is validated BEFORE trimming, so a leading or trailing BOM, separator or control
  // character is refused instead of being silently removed (B1 code review finding 5).
  for (const ch of normalized) {
    if (ch === '\n') continue;
    if (CONTROL.test(ch)) return { ok: false };
    if (FORMAT.test(ch) && ch !== ZWJ) return { ok: false };
    if (SEPARATORS.test(ch)) return { ok: false };
    if (isNoncharacter(ch.codePointAt(0)!)) return { ok: false };
  }
  const text = normalized.trim();
  if (text.length === 0) return { ok: false };
  const codePoints = [...text];
  if (codePoints.length > BODY_MAX_CHARS) return { ok: false };
  if (text.split('\n').length > BODY_MAX_LINES) return { ok: false };
  // Nothing visible: only whitespace, ZWJ, combining marks, Hangul fillers or the braille blank.
  if (codePoints.every((ch) => INVISIBLE.test(ch))) return { ok: false };
  // Smuggling and stacking (B1 adversarial review finding 4): no private-use character; a variation
  // selector only directly after a visible base character and never two in a row; at most
  // MAX_MARKS_PER_BASE combining marks (variation selectors included) after one base character.
  let prev: string | undefined;
  let marks = 0;
  for (const ch of codePoints) {
    if (PRIVATE_USE.test(ch)) return { ok: false };
    const vs = VARIATION_SELECTOR.test(ch);
    const mark = vs || MARK.test(ch);
    if (vs && (prev === undefined || VARIATION_SELECTOR.test(prev) || INVISIBLE.test(prev))) return { ok: false };
    marks = mark ? marks + 1 : 0;
    if (marks > MAX_MARKS_PER_BASE) return { ok: false };
    prev = ch;
  }
  return { ok: true, body: text };
}

/** A sequence cursor: canonical decimal (no sign, no leading zero), 0…SEQ_MAX. */
export function parseSeq(value: string): number | null {
  if (!/^(0|[1-9][0-9]{0,3})$/.test(value)) return null;
  const n = Number(value);
  return n <= SEQ_MAX ? n : null;
}

export type PageQuery = { after?: number; before?: number; limit: number };

/**
 * Strict pagination query: only `after_seq`, `before_seq` and `limit`, each at most once; never both
 * cursors; `limit` 1…50 (default 30). `entries` must contain every occurrence of every key.
 */
export function parsePageQuery(entries: readonly (readonly [string, string])[]): PageQuery | null {
  const seen = new Set<string>();
  const q: PageQuery = { limit: PAGE_DEFAULT };
  for (const [k, v] of entries) {
    if (seen.has(k)) return null;
    seen.add(k);
    if (k === 'after_seq' || k === 'before_seq') {
      const n = parseSeq(v);
      if (n === null) return null;
      if (k === 'after_seq') q.after = n;
      else q.before = n;
    } else if (k === 'limit') {
      if (!/^[1-9][0-9]?$/.test(v)) return null;
      const n = Number(v);
      if (n > PAGE_MAX) return null;
      q.limit = n;
    } else {
      return null;
    }
  }
  if (q.after !== undefined && q.before !== undefined) return null;
  return q;
}
