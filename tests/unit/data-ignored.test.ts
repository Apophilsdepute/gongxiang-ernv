// M02 T3: local demo data and pre-upgrade backups must never be committed (plan §8.3).
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const root = join(import.meta.dirname, '../..');

describe('local demo data stays out of git', () => {
  it('ignores data/demo.sqlite and data/backups/*', () => {
    const paths = ['data/demo.sqlite', 'data/backups/demo-fixture-v1-20261118T100000Z-abcdef01.sqlite'];
    const ignored = execFileSync('git', ['check-ignore', '--no-index', ...paths], { cwd: root, encoding: 'utf8' })
      .split('\n')
      .filter(Boolean);
    expect(ignored).toEqual(paths);
  });
});
