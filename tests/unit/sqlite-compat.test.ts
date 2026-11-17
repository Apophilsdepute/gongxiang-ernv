// T0 compatibility check: proves the built-in node:sqlite module does what M01 relies on,
// on whatever OS runs the tests (Linux and Windows in CI).
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

let dir: string;
let file: string;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'gx-sqlite-'));
  file = join(dir, 'compat.sqlite');
  const db = new DatabaseSync(file);
  db.exec('CREATE TABLE p (id TEXT PRIMARY KEY, bio TEXT NOT NULL)');
  db.prepare('INSERT INTO p VALUES (?, ?)').run('a', 'original');
  db.close();
});

afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

const rows = (db: DatabaseSync) => db.prepare('SELECT id, bio FROM p ORDER BY id').all();

describe('node:sqlite on this platform', () => {
  it('persists an edit across close and reopen of a file database', () => {
    const db = new DatabaseSync(file);
    db.prepare('UPDATE p SET bio = ? WHERE id = ?').run('edited', 'a');
    db.close();

    const reopened = new DatabaseSync(file);
    expect(rows(reopened)).toEqual([{ id: 'a', bio: 'edited' }]);
    reopened.close();
  });

  it('rolls back every change in a failed transaction', () => {
    const db = new DatabaseSync(file);
    db.exec('BEGIN IMMEDIATE');
    db.exec('DELETE FROM p');
    db.prepare('INSERT INTO p VALUES (?, ?)').run('b', 'partial');
    db.exec('ROLLBACK');

    expect(db.isTransaction).toBe(false);
    expect(rows(db)).toEqual([{ id: 'a', bio: 'original' }]);
    db.close();
  });

  it('blocks a second connection from writing during a write transaction', () => {
    const db = new DatabaseSync(file);
    const other = new DatabaseSync(file, { timeout: 50 });
    db.exec('BEGIN IMMEDIATE');

    expect(() => other.exec('BEGIN IMMEDIATE')).toThrow(/locked/i);

    db.exec('ROLLBACK');
    other.close();
    db.close();
  });
});
