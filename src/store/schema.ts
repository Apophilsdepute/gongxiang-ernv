// SQLite schema and fixture row writers for the isolated demo database.
// BASE_SCHEMA is the M01 schema (unchanged). V2_SCHEMA adds the M02 tables.
// Every M02 foreign key uses SQLite's default NO ACTION (no CASCADE / SET NULL):
// a reset that does not know these tables fails as a whole instead of half-succeeding
// (M02 plan §4.3, §9.1).
import type { DatabaseSync } from 'node:sqlite';
import type { FixtureData } from '../domain/fixture.ts';

export const BASE_SCHEMA = `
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

export const V2_SCHEMA = `
CREATE TABLE IF NOT EXISTS account_status (
  persona_id  TEXT PRIMARY KEY REFERENCES personas(id),
  status      TEXT NOT NULL CHECK (status IN ('active', 'restricted')),
  reason_code TEXT,
  since       TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS mock_verifications (
  persona_id        TEXT NOT NULL REFERENCES personas(id),
  check_type        TEXT NOT NULL CHECK (check_type IN ('phone', 'identity', 'student', 'orientation')),
  result            TEXT NOT NULL CHECK (result IN ('passed', 'pending', 'failed')),
  decided_at        TEXT NOT NULL,
  evidence_ref_mock TEXT NOT NULL,
  PRIMARY KEY (persona_id, check_type)
);
CREATE TABLE IF NOT EXISTS recipient_profiles (
  id              TEXT PRIMARY KEY,
  persona_id      TEXT NOT NULL REFERENCES personas(id),
  self_account_id TEXT REFERENCES personas(id),
  approx_area     TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS manager_authorizations (
  id                 TEXT PRIMARY KEY,
  recipient_id       TEXT NOT NULL REFERENCES recipient_profiles(id),
  manager_account_id TEXT NOT NULL REFERENCES personas(id),
  status             TEXT NOT NULL CHECK (status IN ('pending', 'active', 'revoked')),
  origin             TEXT NOT NULL CHECK (origin IN ('fixture_seed', 'demo_simulation')),
  created_at         TEXT NOT NULL,
  effective_at       TEXT,
  revoked_at         TEXT
);
CREATE UNIQUE INDEX IF NOT EXISTS one_active_manager_per_recipient
  ON manager_authorizations (recipient_id) WHERE status = 'active';
`;

/** Rows of these tables are deleted children-first; insertion is the reverse. */
const DELETE_ORDER = [
  'manager_authorizations',
  'recipient_profiles',
  'mock_verifications',
  'account_status',
  'personas',
] as const;

export type DeletableTable = (typeof DELETE_ORDER)[number];

/** Deletes rows of the given fixture tables in foreign-key-safe order. */
export function deleteFixtureRows(db: DatabaseSync, tables: readonly DeletableTable[]): void {
  for (const t of DELETE_ORDER) if (tables.includes(t)) db.exec(`DELETE FROM ${t}`);
}

/** Inserts the given parts of a fixture, parents first. Missing parts are skipped. */
export function insertFixture(db: DatabaseSync, data: Partial<FixtureData>): void {
  const run = (sql: string, rows: readonly unknown[][]) => {
    const stmt = db.prepare(sql);
    for (const r of rows) stmt.run(...(r as (string | number | null)[]));
  };
  run(
    `INSERT INTO personas (id, display_name, age, area_label, role_label, kind, switchable, bio)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    (data.personas ?? []).map((p) => [p.id, p.display_name, p.age, p.area_label, p.role_label, p.kind, p.switchable ? 1 : 0, p.bio]),
  );
  run(
    'INSERT INTO account_status (persona_id, status, reason_code, since) VALUES (?, ?, ?, ?)',
    (data.account_status ?? []).map((r) => [r.persona_id, r.status, r.reason_code, r.since]),
  );
  run(
    `INSERT INTO mock_verifications (persona_id, check_type, result, decided_at, evidence_ref_mock)
     VALUES (?, ?, ?, ?, ?)`,
    (data.mock_verifications ?? []).map((r) => [r.persona_id, r.check_type, r.result, r.decided_at, r.evidence_ref_mock]),
  );
  run(
    'INSERT INTO recipient_profiles (id, persona_id, self_account_id, approx_area) VALUES (?, ?, ?, ?)',
    (data.recipient_profiles ?? []).map((r) => [r.id, r.persona_id, r.self_account_id, r.approx_area]),
  );
  run(
    `INSERT INTO manager_authorizations
       (id, recipient_id, manager_account_id, status, origin, created_at, effective_at, revoked_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    (data.manager_authorizations ?? []).map((r) => [
      r.id,
      r.recipient_id,
      r.manager_account_id,
      r.status,
      r.origin,
      r.created_at,
      r.effective_at,
      r.revoked_at,
    ]),
  );
}

/** Rows reported by PRAGMA foreign_key_check (empty = consistent). */
export function foreignKeyViolations(db: DatabaseSync): unknown[] {
  return db.prepare('PRAGMA foreign_key_check').all();
}

export type AuditInput = { actor: string; operation: string; detail: string };

export function appendAudit(db: DatabaseSync, e: AuditInput): void {
  db.prepare('INSERT INTO audit_events (at, actor, operation, detail) VALUES (?, ?, ?, ?)').run(
    new Date().toISOString(),
    e.actor,
    e.operation,
    e.detail,
  );
}
