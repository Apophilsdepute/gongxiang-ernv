// Repository-level isolation checks (P-18, AT-22): no secrets tracked, no outbound code.
import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const root = join(import.meta.dirname, '../..');
const tracked = execFileSync('git', ['ls-files'], { cwd: root, encoding: 'utf8' })
  .split('\n')
  .filter(Boolean);

function sourceFiles(dir: string): string[] {
  return readdirSync(join(root, dir), { recursive: true, encoding: 'utf8' })
    .filter((f) => f.endsWith('.ts'))
    .map((f) => join(root, dir, f));
}

// Built by concatenation so this file does not match its own pattern.
const PASSCODE_VALUE = new RegExp('OPERATOR_' + 'PASSCODE=[^\\s`\'"]');

describe('repository hygiene', () => {
  it('does not track local env files', () => {
    expect(tracked.filter((f) => /(^|\/)\.env(\.local)?$/.test(f))).toEqual([]);
  });

  it('has no non-empty OPERATOR_PASSCODE value in any tracked file', () => {
    for (const f of tracked) {
      if (/\.(png|jpg|sqlite)$/.test(f)) continue;
      const text = readFileSync(join(root, f), 'utf8');
      expect(text, f).not.toMatch(PASSCODE_VALUE);
    }
  });

  it('server, store and domain code contain no outbound network calls', () => {
    const files = [...sourceFiles('src/server'), ...sourceFiles('src/store'), ...sourceFiles('src/domain')];
    for (const f of files) {
      // `import type` lines are erased at runtime, so they cannot make calls.
      const text = readFileSync(f, 'utf8').replace(/^import type .*$/gm, '');
      expect(text, f).not.toMatch(/\bfetch\(|node:https|node:net|node:dns|node:tls|\.request\(/);
    }
  });

  it('only the guarded reset (and the schema / open check) reference the M05 maintenance lock (§9.1)', () => {
    const allowed = new Set(['src/store/schema.ts', 'src/store/reset.ts', 'src/store/db.ts', 'src/store/upgrade.ts']);
    const files = sourceFiles('src').filter((f) => readFileSync(f, 'utf8').includes('maintenance_lock'));
    const rel = files.map((f) => f.slice(root.length + 1).replaceAll('\\', '/'));
    expect(rel.filter((f) => !allowed.has(f))).toEqual([]);
    // reset.ts is the only file that INSERTs the lock row.
    for (const f of sourceFiles('src')) {
      const text = readFileSync(f, 'utf8');
      if (/(INSERT|REPLACE)\s+(OR\s+\w+\s+)?INTO\s+["'`]?maintenance_lock/i.test(text)) expect(f.slice(root.length + 1).replaceAll('\\', '/')).toBe('src/store/reset.ts');
    }
  });

  it('B2-IC1: every production listing context states the trusted reservation (audited call sites)', () => {
    const rel = (f: string) => f.slice(root.length + 1).replaceAll('\\', '/');
    const src = sourceFiles('src').filter((f) => !f.endsWith('.d.ts'));
    // Files that BUILD a ListingContext must compute `reserved` from the store, never hard-code it.
    for (const f of src) {
      const text = readFileSync(f, 'utf8');
      expect(text, rel(f)).not.toMatch(/reserved:\s*false/);
    }
    const builders = src.filter((f) => /reserved:\s*orderReservedLive\(/.test(readFileSync(f, 'utf8'))).map(rel).sort();
    expect(builders).toEqual(['src/server/routes/discover.ts', 'src/server/routes/orders.ts', 'src/store/proposals.ts']);
    // Consumers of the listing rule outside the domain module: exactly the audited ones.
    const consumers = src
      .filter((f) => !rel(f).startsWith('src/domain/'))
      .filter((f) => /\b(isListable|isDiscoverableTo|discoverFor)\(/.test(readFileSync(f, 'utf8')))
      .map(rel)
      .sort();
    expect(consumers).toEqual(['src/server/routes/discover.ts', 'src/server/routes/orders.ts', 'src/store/proposals.ts']);
  });
});

