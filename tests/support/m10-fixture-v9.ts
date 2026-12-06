// M10 Batch 1 T2 (AUTH-M10-B1, new test support; T0-Q6): fixture-v10 ⇄ fixture-v9 helpers for scratch databases.
//
// stripV10Additions(db)   — inside the caller's transaction: drop the thirteen M10 tables (children first; every
//                           M10 index and trigger lives on them) and delete EXACTLY the second moderator's seeded
//                           rows (T0-Q3). Refuses if those rows are not exactly the seeded ones.
// stripToFixtureV9(file)  — turn a FRESH fixture-v10 database file into a genuine fixture-v9 one (relabelled; the
//                           unchanged v7, v8 and v9 closed-world checks must then pass).
// exceptV10Additions(t)   — for row comparisons after a database went through v9→v10: removes the second
//                           moderator's rows from the five extended tables, but only after verifying they are
//                           present exactly once each and EQUAL to v10Seeds() (no missing, duplicated or
//                           modified row is accepted); every other row passes through unchanged and is still
//                           compared exactly by the caller. Other tables pass through unchanged.
import type { DatabaseSync } from 'node:sqlite';
import { DatabaseSync as Db } from 'node:sqlite';
import { FIXTURE_V9_VERSION, V10_EXTENDED_TABLES, V10_TABLES, v10Seeds } from '../../src/domain/fixture.ts';
import { V10_PERSONAS } from '../../src/domain/personas.ts';
import { v7SchemaProblems, v8SchemaProblems, v9SchemaProblems } from '../../src/store/upgrade.ts';
import { stripV11Additions } from './m11-fixture-v10.ts';

const ADDED_IDS = new Set(V10_PERSONAS.map((p) => p.id));
/** The column that names the account a row of an extended table belongs to. */
const OWNER: Readonly<Record<(typeof V10_EXTENDED_TABLES)[number], string>> = {
  personas: 'id',
  account_status: 'persona_id',
  mock_verifications: 'persona_id',
  role_grants: 'persona_id',
  member_handles: 'account_id',
};
const isExtended = (t: string): t is (typeof V10_EXTENDED_TABLES)[number] => (V10_EXTENDED_TABLES as readonly string[]).includes(t);

/** Canonical text of a row: sorted keys, booleans as SQLite integers (personas.switchable). */
function canon(row: unknown): string {
  const r = row as Record<string, unknown>;
  const out: Record<string, unknown> = {};
  for (const k of Object.keys(r).sort()) {
    const v = r[k];
    out[k] = typeof v === 'boolean' ? (v ? 1 : 0) : typeof v === 'bigint' ? Number(v) : v;
  }
  return JSON.stringify(out);
}

/** Verifies that `rows` of extended table `t` hold the seeded additions exactly once and unchanged. */
function checkAdditions(t: (typeof V10_EXTENDED_TABLES)[number], rows: readonly unknown[]): void {
  const col = OWNER[t];
  const added = rows.filter((r) => ADDED_IDS.has((r as Record<string, unknown>)[col] as string)).map(canon).sort();
  const seeded = (v10Seeds()[t] as readonly unknown[]).map(canon).sort();
  if (added.length !== seeded.length || added.some((a, i) => a !== seeded[i])) {
    throw new Error(`exceptV10Additions: ${t} does not hold exactly the seeded fixture-v10 additions (found ${added.length}, expected ${seeded.length})`);
  }
}

export function exceptV10Additions<T extends Record<string, unknown>>(tables: T): T {
  const out: Record<string, unknown> = {};
  for (const [t, rows] of Object.entries(tables)) {
    if (!isExtended(t) || !Array.isArray(rows)) {
      out[t] = rows;
      continue;
    }
    checkAdditions(t, rows);
    const col = OWNER[t];
    out[t] = rows.filter((r) => !ADDED_IDS.has((r as Record<string, unknown>)[col] as string));
  }
  return out as T;
}

/**
 * Inside the caller's transaction. Idempotent: a database already stripped (no M10 table and none of the added
 * rows; accepted tests strip the same file twice) is left as it is. Anything in between is refused.
 */
export function stripV10Additions(db: DatabaseSync): void {
  for (const t of [...V10_TABLES].reverse()) db.exec(`DROP TABLE IF EXISTS "${t}"`);
  // A table that no longer exists (member_handles in an already-stripped pre-v8 file) holds no addition.
  const exists = (t: string) => db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?").get(t) !== undefined;
  const rows = Object.fromEntries(V10_EXTENDED_TABLES.map((t) => [t, exists(t) ? db.prepare(`SELECT * FROM "${t}"`).all() : []]));
  const present = V10_EXTENDED_TABLES.filter((t) => rows[t]!.some((r) => ADDED_IDS.has((r as Record<string, unknown>)[OWNER[t]] as string)));
  if (present.length === 0) return;
  for (const t of V10_EXTENDED_TABLES) checkAdditions(t, rows[t]!);
  // member_handles is delete-guarded outside a reset (M08); the strip runs under the same transaction-scoped lock.
  db.prepare("INSERT INTO maintenance_lock (id, purpose) VALUES (1, 'fixture_reset')").run();
  for (const t of ['member_handles', 'role_grants', 'mock_verifications', 'account_status', 'personas'] as const) {
    const del = db.prepare(`DELETE FROM "${t}" WHERE "${OWNER[t]}" = ?`);
    for (const id of ADDED_IDS) del.run(id);
  }
  db.prepare('DELETE FROM maintenance_lock').run();
}

export function stripToFixtureV9(file: string): void {
  const db = new Db(file, { enableForeignKeyConstraints: true });
  try {
    db.exec('BEGIN');
    stripV11Additions(db);
    stripV10Additions(db);
    db.prepare("UPDATE meta SET value = ? WHERE key = 'fixture_version'").run(FIXTURE_V9_VERSION);
    const problems = [...v7SchemaProblems(db), ...v8SchemaProblems(db), ...v9SchemaProblems(db)];
    if (problems.length > 0) throw new Error(`stripToFixtureV9: not a genuine fixture-v9 schema (${problems.join('; ')})`);
    const fk = db.prepare('PRAGMA foreign_key_check').all();
    if (fk.length > 0) throw new Error('stripToFixtureV9: foreign key check failed');
    db.exec('COMMIT');
  } catch (e) {
    if (db.isTransaction) db.exec('ROLLBACK');
    throw e;
  } finally {
    db.close();
  }
}
