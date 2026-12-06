// M09 Batch 1 T2 (AUTH-M09-B1, new test support): turn a FRESH fixture-v9 database file (which may hold
// live M01–M08 rows created through the accepted write paths, messages included) into a genuine fixture-v8
// database: drop the fifteen M09 tables (children first; every M09 index and trigger lives on them) and
// relabel. The unchanged v7 and v8 closed-world checks must then pass. Scratch databases only.
import { DatabaseSync } from 'node:sqlite';
import { stripV10Additions } from './m10-fixture-v9.ts';
import { stripV11Additions } from './m11-fixture-v10.ts';
import { FIXTURE_V8_VERSION, V9_TABLES } from '../../src/domain/fixture.ts';
import { v7SchemaProblems, v8SchemaProblems } from '../../src/store/upgrade.ts';

export function stripToFixtureV8(file: string): void {
  const db = new DatabaseSync(file, { enableForeignKeyConstraints: true });
  try {
    db.exec('BEGIN');
    stripV11Additions(db);
    stripV10Additions(db);
    for (const t of [...V9_TABLES].reverse()) db.exec(`DROP TABLE IF EXISTS "${t}"`);
    db.prepare("UPDATE meta SET value = ? WHERE key = 'fixture_version'").run(FIXTURE_V8_VERSION);
    const problems = [...v7SchemaProblems(db), ...v8SchemaProblems(db)];
    if (problems.length > 0) throw new Error(`stripToFixtureV8: not a genuine fixture-v8 schema (${problems.join('; ')})`);
    db.exec('COMMIT');
  } catch (e) {
    if (db.isTransaction) db.exec('ROLLBACK');
    throw e;
  } finally {
    db.close();
  }
}
