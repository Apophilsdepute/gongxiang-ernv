// T9.5: bilingual UI (zh-CN default, en). Central dictionary, URL-based persistence.
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { DEFAULT_LOCALE, dictionaries, LOCALES, localeSearch, parseLocale, translate } from '../../src/client/i18n.ts';

const clientDir = join(import.meta.dirname, '../../src/client');
const sources = readdirSync(clientDir, { recursive: true, encoding: 'utf8' })
  .filter((f) => /\.(ts|tsx)$/.test(f))
  .map((f) => ({ name: f.replaceAll('\\', '/'), text: readFileSync(join(clientDir, f), 'utf8') }));
const CJK = /[㐀-鿿＀-￯　-〿]/;

describe('locale selection', () => {
  it('defaults to Simplified Chinese', () => {
    expect(DEFAULT_LOCALE).toBe('zh-CN');
    expect(LOCALES).toEqual(['zh-CN', 'en']);
    expect(parseLocale('')).toBe('zh-CN');
    expect(parseLocale('?lang=fr')).toBe('zh-CN');
  });

  it('reads ?lang=en from the URL', () => {
    expect(parseLocale('?lang=en')).toBe('en');
    expect(parseLocale('?x=1&lang=en')).toBe('en');
    expect(parseLocale('?lang=zh-CN')).toBe('zh-CN');
  });

  it('writes the language into the URL query, keeping other parameters', () => {
    expect(localeSearch('', 'en')).toBe('?lang=en');
    expect(localeSearch('?x=1', 'en')).toBe('?x=1&lang=en');
    expect(localeSearch('?lang=en', 'zh-CN')).toBe('');
    expect(localeSearch('?x=1&lang=en', 'zh-CN')).toBe('?x=1');
  });
});

describe('dictionaries', () => {
  const zh = dictionaries['zh-CN'];
  const en = dictionaries.en;

  it('have exactly the same keys and no empty strings', () => {
    expect(Object.keys(en).sort()).toEqual(Object.keys(zh).sort());
    for (const [locale, d] of Object.entries(dictionaries)) {
      for (const [k, v] of Object.entries(d)) expect(v.trim(), `${locale}:${k}`).not.toBe('');
    }
  });

  it('have no untranslated Chinese left in English (except the switch to 中文)', () => {
    for (const [k, v] of Object.entries(en)) {
      if (k === 'lang.switch') continue;
      expect(v, k).not.toMatch(CJK);
    }
    expect(en['lang.switch']).toBe('中文');
    expect(zh['lang.switch']).toBe('English');
  });

  it('use the same {placeholders} in both languages', () => {
    const vars = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort();
    for (const k of Object.keys(zh) as (keyof typeof zh)[]) expect(vars(en[k]), k).toEqual(vars(zh[k]));
  });

  it('interpolate variables', () => {
    expect(translate('en', 'placeholder.notYet', { milestone: 'M09' })).toBe('Not available yet (planned for M09)');
    expect(translate('zh-CN', 'me.age', { age: 73 })).toBe('73 岁');
  });

  it('cover every key used in client code', () => {
    for (const f of sources) {
      for (const m of f.text.matchAll(/\bt\(\s*'([\w.]+)'/g)) {
        expect(Object.hasOwn(zh, m[1]!), `${f.name}: ${m[1]}`).toBe(true);
      }
    }
  });
});

describe('all interface text goes through the dictionary', () => {
  it('has no Chinese literals in client code outside i18n.ts', () => {
    for (const f of sources.filter((f) => f.name !== 'i18n.ts')) {
      const code = f.text.replace(/^\s*\/\/.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '');
      expect(code, f.name).not.toMatch(CJK);
    }
  });
});
