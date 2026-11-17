// SQLite adapter (built-in node:sqlite). Holds fictional demo data only.
import { mkdirSync } from 'node:fs';
import { isAbsolute, join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { FIXTURE_VERSION, type FixtureData, fixtureV1 } from '../domain/fixture.ts';
import type { Persona } from '../domain/personas.ts';

/** Tables deliberately NOT restored by reset. Anything else must be in FIXTURE_TABLES. */
export const EXCLUDED_TABLES = ['meta', 'audit_events', 'sqlite_sequence'] as const;

export const DB_FILE_NAME = 'demo.sqlite';

const SCHEMA = `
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

type PersonaRow = Omit<Persona, 'switchable'> & { switchable: number };

export type AuditInput = { actor: string; operation: string; detail: string };
export type AuditEvent = AuditInput & { seq: number; at: string };

export type Store = ReturnType<typeof openStore>;

/** Opens (and if empty, seeds) `<dataDir>/demo.sqlite`. The store never opens any other path. */
export function openStore(dataDir: string) {
  if (!isAbsolute(dataDir)) throw new Error('Data directory must be an absolute path');
  mkdirSync(dataDir, { recursive: true });
  const db = new DatabaseSync(join(dataDir, DB_FILE_NAME), {
    timeout: 2000,
    enableForeignKeyConstraints: true,
  });

  try {
    assertEmptyOrDemo(db);
  } catch (e) {
    db.close();
    throw e;
  }
  db.exec(SCHEMA);

  const meta = (key: string): string | undefined =>
    (db.prepare('SELECT value FROM meta WHERE key = ?').get(key) as { value: string } | undefined)
      ?.value;

  if (meta('environment') === undefined) {
    db.exec('BEGIN IMMEDIATE');
    try {
      const setMeta = db.prepare('INSERT INTO meta (key, value) VALUES (?, ?)');
      setMeta.run('environment', 'isolated-demo');
      setMeta.run('fixture_version', FIXTURE_VERSION);
      setMeta.run('reset_epoch', '0');
      insertFixture(db, fixtureV1());
      db.exec('COMMIT');
    } catch (e) {
      db.exec('ROLLBACK');
      throw e;
    }
  }

  return {
    db,
    meta,
    close: () => db.close(),

    getPersona(id: string): Persona | undefined {
      const row = db.prepare('SELECT * FROM personas WHERE id = ?').get(id) as
        | PersonaRow
        | undefined;
      return row && toPersona(row);
    },

    updateBio(id: string, bio: string): void {
      db.prepare('UPDATE personas SET bio = ? WHERE id = ?').run(bio, id);
    },

    dumpFixtureTables(): FixtureData {
      const rows = db.prepare('SELECT * FROM personas ORDER BY id').all() as PersonaRow[];
      return { personas: rows.map(toPersona) };
    },

    tableNames(): string[] {
      return (
        db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all() as {
          name: string;
        }[]
      ).map((r) => r.name);
    },

    appendAudit(e: AuditInput): void {
      appendAudit(db, e);
    },

    auditEvents(): AuditEvent[] {
      return db.prepare('SELECT * FROM audit_events ORDER BY seq').all() as AuditEvent[];
    },
  };
}

/** Accept only a brand-new empty file or a database already marked isolated-demo. Never modify anything else. */
function assertEmptyOrDemo(db: DatabaseSync): void {
  const tables = db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all() as {
    name: string;
  }[];
  if (tables.length === 0) return;
  const hasMeta = tables.some((t) => t.name === 'meta');
  const env = hasMeta
    ? (db.prepare("SELECT value FROM meta WHERE key = 'environment'").get() as
        | { value: string }
        | undefined)
    : undefined;
  if (env?.value !== 'isolated-demo') {
    throw new Error('Refusing to open: database is not an isolated-demo database');
  }
}

export function appendAudit(db: DatabaseSync, e: AuditInput): void {
  db.prepare('INSERT INTO audit_events (at, actor, operation, detail) VALUES (?, ?, ?, ?)').run(
    new Date().toISOString(),
    e.actor,
    e.operation,
    e.detail,
  );
}

export function insertFixture(db: DatabaseSync, data: FixtureData): void {
  const ins = db.prepare(
    `INSERT INTO personas (id, display_name, age, area_label, role_label, kind, switchable, bio)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
  );
  for (const p of data.personas) {
    ins.run(p.id, p.display_name, p.age, p.area_label, p.role_label, p.kind, p.switchable ? 1 : 0, p.bio);
  }
}

function toPersona(row: PersonaRow): Persona {
  return { ...row, switchable: row.switchable === 1 };
}
