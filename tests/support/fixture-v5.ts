// M06 (bounded test support): turn a FRESH fixture-v6 database file into a genuine fixture-v5
// database (exactly what an M05 install seeds): drop every M06 object and relabel. Used only by
// pre-M06 regression tests that build a "fresh v5 database" and then relabel or tamper with it,
// so their original intent is preserved now that fresh databases are seeded at fixture-v6.
// Scratch databases only.
// M07 (AUTH-M07-B1, narrow helper update): fresh databases are now seeded at fixture-v7, so the
// M07 tables (and with them every M07 trigger) are dropped first; the rest is unchanged.
// M08 (AUTH-M08-B1, narrow helper update): the six M08 tables (and every M08 object on them) are
// dropped first, before the M07 tables; the rest is unchanged.
import { DatabaseSync } from 'node:sqlite';
import { stripV10Additions } from './m10-fixture-v9.ts';
import { stripV11Additions } from './m11-fixture-v10.ts';
import { FIXTURE_V5_VERSION, V6_TABLES, V7_TABLES, V8_TABLES, V9_TABLES } from '../../src/domain/fixture.ts';
import { V6_OBJECTS } from '../../src/store/schema.ts';

export function stripToFixtureV5(file: string): void {
  const db = new DatabaseSync(file, { enableForeignKeyConstraints: true });
  try {
    db.exec('BEGIN');
    stripV11Additions(db);
    stripV10Additions(db);
    for (const t of [...V8_TABLES, ...V9_TABLES].reverse()) db.exec(`DROP TABLE IF EXISTS "${t}"`);
    for (const t of [...V7_TABLES].reverse()) db.exec(`DROP TABLE IF EXISTS "${t}"`);
    const kinds = db.prepare("SELECT type, name FROM sqlite_master WHERE name = ?");
    for (const name of V6_OBJECTS) {
      const o = kinds.get(name) as { type: string; name: string } | undefined;
      if (o?.type === 'trigger') db.exec(`DROP TRIGGER "${name}"`);
    }
    for (const name of V6_OBJECTS) {
      const o = kinds.get(name) as { type: string; name: string } | undefined;
      if (o?.type === 'index') db.exec(`DROP INDEX "${name}"`);
    }
    for (const t of [...V6_TABLES].reverse()) db.exec(`DROP TABLE IF EXISTS "${t}"`);
    db.prepare("UPDATE meta SET value = ? WHERE key = 'fixture_version'").run(FIXTURE_V5_VERSION);
    db.exec('COMMIT');
  } finally {
    db.close();
  }
}
