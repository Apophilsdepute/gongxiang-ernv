// M07 (AUTH-M07-B1, bounded test support): turn a fixture-v7 database file into a genuine
// fixture-v6 database (exactly what an M06 install holds): drop every M07 table (and with it every
// M07 trigger), restore the four accepted M06 trigger bodies that fixture-v7 replaced, and relabel.
// Runtime-created M06 rows (bookings, consents, ledger) are kept as an M06 database would hold them;
// the M07 markers and bindings disappear with their tables. Scratch databases only.
// M08 (AUTH-M08-B1, narrow helper update): fresh databases are now seeded at fixture-v8, so the six
// M08 tables (and with them every M08 index and trigger, all of which live on M08 tables) are dropped
// first, child tables before parents; the rest is unchanged.
import { DatabaseSync } from 'node:sqlite';
import { stripV10Additions } from './m10-fixture-v9.ts';
import { stripV11Additions } from './m11-fixture-v10.ts';
import { FIXTURE_V6_VERSION, V7_TABLES, V8_TABLES, V9_TABLES } from '../../src/domain/fixture.ts';
import { V6_SCHEMA, V7_REPLACED_TRIGGERS } from '../../src/store/schema.ts';
import { v6SchemaProblems } from '../../src/store/upgrade.ts';

export function stripToFixtureV6(file: string): void {
  const db = new DatabaseSync(file, { enableForeignKeyConstraints: true });
  try {
    db.exec('BEGIN');
    stripV11Additions(db);
    stripV10Additions(db);
    for (const t of [...V8_TABLES, ...V9_TABLES].reverse()) db.exec(`DROP TABLE IF EXISTS "${t}"`);
    for (const t of [...V7_TABLES].reverse()) db.exec(`DROP TABLE IF EXISTS "${t}"`);
    for (const t of V7_REPLACED_TRIGGERS) db.exec(`DROP TRIGGER IF EXISTS "${t}"`);
    db.exec(V6_SCHEMA); // IF NOT EXISTS: re-creates only the four dropped triggers, with their M06 bodies
    db.prepare("UPDATE meta SET value = ? WHERE key = 'fixture_version'").run(FIXTURE_V6_VERSION);
    const problems = v6SchemaProblems(db);
    if (problems.length > 0) throw new Error(`stripToFixtureV6: not a genuine fixture-v6 schema (${problems.join('; ')})`);
    db.exec('COMMIT');
  } catch (e) {
    if (db.isTransaction) db.exec('ROLLBACK');
    throw e;
  } finally {
    db.close();
  }
}
