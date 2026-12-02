// M08 Batch 1 T1 (AUTH-M08-B1; M08_PLAN.md §E.4): message text validation and pagination (N19, N105, N106).
import { describe, expect, it } from 'vitest';
import { BODY_MAX_CHARS, normalizeBody, PAGE_DEFAULT, parsePageQuery, parseSeq, SEQ_MAX } from '../../src/domain/messaging-text.ts';

const ok = (s: unknown) => {
  const r = normalizeBody(s);
  if (!r.ok) throw new Error(`expected ok for ${JSON.stringify(s)}`);
  return r.body;
};
const bad = (s: unknown) => expect(normalizeBody(s).ok, JSON.stringify(s)).toBe(false);

describe('normalizeBody', () => {
  it('accepts ordinary bilingual text, emoji and ZWJ sequences; trims and normalizes CRLF', () => {
    expect(ok('你好，周末一起打麻将吗？（虚构）')).toBe('你好，周末一起打麻将吗？（虚构）');
    expect(ok('  hello\r\nworld  ')).toBe('hello\nworld');
    expect(ok('👨\u200d👩\u200d👧 family')).toBe('👨\u200d👩\u200d👧 family');
    expect(ok('<script>alert(1)</script>')).toBe('<script>alert(1)</script>'); // stored as plain text; rendered as text only
    expect(ok("'; DROP TABLE messages; --")).toBe("'; DROP TABLE messages; --");
  });

  it('counts code points, not UTF-16 units: 500 astral characters pass, 501 fail', () => {
    expect(normalizeBody('😀'.repeat(BODY_MAX_CHARS)).ok).toBe(true);
    bad('😀'.repeat(BODY_MAX_CHARS + 1));
    expect(normalizeBody('a'.repeat(BODY_MAX_CHARS)).ok).toBe(true);
    bad('a'.repeat(BODY_MAX_CHARS + 1));
  });

  it('allows at most 20 lines', () => {
    expect(normalizeBody(Array(20).fill('x').join('\n')).ok).toBe(true);
    bad(Array(21).fill('x').join('\n'));
  });

  it('refuses non-strings, empty and whitespace-only text', () => {
    for (const v of [undefined, null, 1, {}, [], '', '   ', '\n\n', ' \r\n ', '\u3000']) bad(v);
  });

  it('N105: refuses control characters (except LF), tab, CR, DEL and C1', () => {
    for (const ch of ['\u0000', '\u0007', '\t', '\u000b', '\u000c', '\u001b', '\u007f', '\u0085', '\u009f']) bad(`a${ch}b`);
    bad('a\rb'); // a lone CR survives CRLF normalization and is refused
  });

  it('N105: refuses format characters (bidi, zero-width, BOM, ALM) except ZWJ', () => {
    for (const ch of ['\u202a', '\u202b', '\u202c', '\u202d', '\u202e', '\u2066', '\u2067', '\u2068', '\u2069', '\u200e', '\u200f', '\u061c', '\u200b', '\u200c', '\u2060', '\ufeff', '\u00ad']) {
      bad(`a${ch}b`);
    }
  });

  it('N105: refuses line/paragraph separators, noncharacters and unpaired surrogates', () => {
    for (const s of ['a\u2028b', 'a\u2029b', 'a\ufdd0b', 'a\ufffeb', 'a\uffffb', 'a\u{1fffe}b', 'a\u{10ffff}b', 'a\ud800b', 'a\udc00b', '\ud83d']) bad(s);
  });
});

describe('N106: cursors and pagination', () => {
  it('parseSeq accepts canonical decimals 0…2000 only', () => {
    expect(parseSeq('0')).toBe(0);
    expect(parseSeq('1')).toBe(1);
    expect(parseSeq(String(SEQ_MAX))).toBe(SEQ_MAX);
    for (const v of ['', '-1', '+1', '01', '1.0', '1e3', ' 1', '1 ', '2001', '99999', '0x10', 'NaN', '１']) expect(parseSeq(v), v).toBeNull();
  });

  it('parsePageQuery: strict keys, one cursor at most, bounded limit', () => {
    expect(parsePageQuery([])).toEqual({ limit: PAGE_DEFAULT });
    expect(parsePageQuery([['after_seq', '5']])).toEqual({ after: 5, limit: PAGE_DEFAULT });
    expect(parsePageQuery([['before_seq', '9'], ['limit', '50']])).toEqual({ before: 9, limit: 50 });
    for (const q of [
      [['after_seq', '1'], ['before_seq', '2']],
      [['limit', '0']],
      [['limit', '51']],
      [['limit', '05']],
      [['after_seq', '1'], ['after_seq', '2']],
      [['cursor', '1']],
      [['after_seq', '-1']],
    ] as [string, string][][]) {
      expect(parsePageQuery(q), JSON.stringify(q)).toBeNull();
    }
  });
});

describe('B1 code review finding 5: nothing invisible, nothing silently trimmed', () => {
  it('refuses bodies made only of ZWJ, combining marks or Hangul fillers, and a leading/trailing BOM', () => {
    for (const s of ['\u200d', '\u200d\u200d\n\u200d', '\u0301', '\u3164', '\u115f\u1160', '\uffa0', '\ufeffhi', 'hi\ufeff']) bad(s);
  });
  it('still accepts visible text with combining marks and emoji ZWJ sequences', () => {
    expect(ok('e\u0301t\u00e9')).toBe('e\u0301t\u00e9');
    expect(ok('\ud83d\udc68\u200d\ud83d\udc69')).toBe('\ud83d\udc68\u200d\ud83d\udc69');
  });
});

describe('B1 adversarial review finding 4: smuggling and stacking characters', () => {
  it('refuses the braille blank, private-use characters, stray or repeated variation selectors and mark floods', () => {
    for (const s of [
      '\u2800',
      'a\ue000b',
      'a\u{f0000}',
      '\ufe0fhi',
      'a\ufe0f\ufe0f',
      'a\u{e0100}\u{e0101}\u{e0102}',
      'hi \u{e0100}',
      'e\u0301\u0301\u0301\u0301\u0301',
    ]) bad(s);
  });
  it('accepts real emoji presentation, keycaps, ZWJ sequences and stacked Vietnamese diacritics', () => {
    for (const s of ['\u2764\ufe0f', '1\ufe0f\u20e3', '\ud83d\udc69\u200d\u2764\ufe0f\u200d\ud83d\udc68', 'Vi\u00ea\u0323t', 'e\u0301\u0302\u0323\u0304']) {
      expect(normalizeBody(s).ok, JSON.stringify(s)).toBe(true);
    }
  });
});

