// FROZEN replay of the M01 store as shipped at commit 8bfcaf1 (src/store/db.ts and
// src/store/reset.ts). Used ONLY by migration and rollback-compatibility tests to
// build genuine fixture-v1 databases and to replay M01's open/reset statements
// against M02 databases (plan §9.1, RB-1..RB-4). Do not "fix" or modernize this file:
// its value is that it does exactly what M01 does.
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { checksum } from '../../src/domain/checksum.ts';
import { fixtureV1 } from '../../src/domain/fixture.ts';

export const M01_SCHEMA = `
CREATE TABLE IF NOT EXISTS meta (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS personas (
  id           TEXT PRIMARY KEY,
  display_name TEXT NOT NULL,
  age          INTEGER NOT NULL,
  area_label   TEXT NOT NULL,
  role_label   TEXT NOT NULL,
  kind         TEXT NOT NULL CHECK (kind IN ('account', 'recipient_profile')),
  switchable   INTEGER NOT NULL CHECK (switchable IN (0, 1)),
  bio          TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS audit_events (
  seq       INTEGER PRIMARY KEY AUTOINCREMENT,
  at        TEXT NOT NULL,
  actor     TEXT NOT NULL,
  operation TEXT NOT NULL,
  detail    TEXT NOT NULL
);
CREATE TRIGGER IF NOT EXISTS audit_no_update BEFORE UPDATE ON audit_events
  BEGIN SELECT RAISE(ABORT, 'audit_events is append-only'); END;
CREATE TRIGGER IF NOT EXISTS audit_no_delete BEFORE DELETE ON audit_events
  BEGIN SELECT RAISE(ABORT, 'audit_events is append-only'); END;
`;

type PersonaRow = ReturnType<typeof fixtureV1>['personas'][number];

function m01InsertFixture(db: DatabaseSync): void {
  const ins = db.prepare(
    `INSERT INTO personas (id, display_name, age, area_label, role_label, kind, switchable, bio)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
  );
  for (const p of fixtureV1().personas) {
    ins.run(p.id, p.display_name, p.age, p.area_label, p.role_label, p.kind, p.switchable ? 1 : 0, p.bio);
  }
}

function m01Meta(db: DatabaseSync, key: string): string | undefined {
  return (db.prepare('SELECT value FROM meta WHERE key = ?').get(key) as { value: string } | undefined)?.value;
}

function m01Dump(db: DatabaseSync) {
  const rows = db.prepare('SELECT * FROM personas ORDER BY id').all() as (Omit<PersonaRow, 'switchable'> & {
    switchable: number;
  })[];
  return { personas: rows.map((r) => ({ ...r, switchable: r.switchable === 1 })) };
}

/** M01 openStore(): same options, same guard, same schema, same seed. Returns the open handle. */
export function m01Open(dataDir: string): DatabaseSync {
  mkdirSync(dataDir, { recursive: true });
  const db = new DatabaseSync(join(dataDir, 'demo.sqlite'), { timeout: 2000, enableForeignKeyConstraints: true });
  const tables = db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all() as { name: string }[];
  if (tables.length > 0) {
    const env = tables.some((t) => t.name === 'meta')
      ? (db.prepare("SELECT value FROM meta WHERE key = 'environment'").get() as { value: string } | undefined)
      : undefined;
    if (env?.value !== 'isolated-demo') {
      db.close();
      throw new Error('Refusing to open: database is not an isolated-demo database');
    }
  }
  db.exec(M01_SCHEMA);
  if (m01Meta(db, 'environment') === undefined) {
    db.exec('BEGIN IMMEDIATE');
    try {
      const setMeta = db.prepare('INSERT INTO meta (key, value) VALUES (?, ?)');
      setMeta.run('environment', 'isolated-demo');
      setMeta.run('fixture_version', 'fixture-v1');
      setMeta.run('reset_epoch', '0');
      m01InsertFixture(db);
      db.exec('COMMIT');
    } catch (e) {
      db.exec('ROLLBACK');
      throw e;
    }
  }
  return db;
}

/** M01 resetToFixture(): the exact statement sequence, including DELETE FROM personas. */
export function m01Reset(db: DatabaseSync): { resetEpoch: number } {
  const expected = checksum(fixtureV1());
  db.exec('BEGIN IMMEDIATE');
  try {
    if (m01Meta(db, 'environment') !== 'isolated-demo') {
      throw new Error('Reset refused: database is not marked isolated-demo');
    }
    const before = checksum(m01Dump(db));
    for (const table of ['personas']) db.exec(`DELETE FROM ${table}`);
    m01InsertFixture(db);
    const after = checksum(m01Dump(db));
    if (after !== expected) throw new Error('Reset aborted: checksum mismatch after restore');
    const resetEpoch = Number(m01Meta(db, 'reset_epoch') ?? '0') + 1;
    db.prepare("UPDATE meta SET value = ? WHERE key = 'reset_epoch'").run(String(resetEpoch));
    db.prepare("UPDATE meta SET value = ? WHERE key = 'fixture_version'").run('fixture-v1');
    db.prepare('INSERT INTO audit_events (at, actor, operation, detail) VALUES (?, ?, ?, ?)').run(
      new Date().toISOString(),
      'operator',
      'demo_reset',
      JSON.stringify({ fixture_version: 'fixture-v1', checksum_before: before, checksum_after: after, reset_epoch: resetEpoch }),
    );
    db.exec('COMMIT');
    return { resetEpoch };
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
}

/** Creates a genuine M01 fixture-v1 database in `dataDir`, optionally editing a bio, and closes it. */
export function createM01Database(dataDir: string, edit?: { personaId: string; bio: string }): void {
  const db = m01Open(dataDir);
  if (edit) db.prepare('UPDATE personas SET bio = ? WHERE id = ?').run(edit.bio, edit.personaId);
  db.close();
}
