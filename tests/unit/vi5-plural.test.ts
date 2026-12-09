// VI-5: English number agreement in the dictionary ("{n|one|other}"), with the Chinese text unchanged.
import { describe, expect, it } from 'vitest';
import { dictionaries, translate } from '../../src/client/i18n.ts';

describe('VI-5 plural agreement', () => {
  it('picks the singular for exactly 1 and the plural otherwise', () => {
    expect(translate('en', 'm9.likes', { n: 1 })).toBe('1 like');
    expect(translate('en', 'm9.likes', { n: 0 })).toBe('0 likes');
    expect(translate('en', 'm9.likes', { n: 2 })).toBe('2 likes');
    expect(translate('en', 'm9.comments', { n: 1 })).toBe('1 comment');
    expect(translate('en', 'm9.comments', { n: 12 })).toBe('12 comments');
  });

  it('leaves an unknown variable and plain substitutions as before', () => {
    expect(translate('en', 'm9.likes')).toBe('{n} {n|like|likes}');
    expect(translate('zh-CN', 'm9.likes', { n: 1 })).not.toMatch(/\{|\|/);
  });

  it('every plural form names a variable that the same string also substitutes', () => {
    for (const [key, text] of Object.entries(dictionaries.en)) {
      for (const m of text.matchAll(/\{(\w+)\|[^|{}]*\|[^|{}]*\}/g)) {
        expect(text.includes(`{${m[1]}}`), key).toBe(true);
      }
    }
  });

  it('no user-facing string refers to a development milestone', () => {
    const unused = new Set(['listing.applyNote', 'comp.requestNote', 'neg.m06.title', 'neg.m06.note']);
    for (const d of [dictionaries['zh-CN'], dictionaries.en]) {
      for (const [key, text] of Object.entries(d)) if (!unused.has(key)) expect(text, key).not.toMatch(/\bM(0\d|1[01])\b/);
    }
  });
});
