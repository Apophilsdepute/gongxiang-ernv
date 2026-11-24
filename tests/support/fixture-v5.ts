// M06 (bounded test support): turn a FRESH fixture-v6 database file into a genuine fixture-v5
// database (exactly what an M05 install seeds): drop every M06 object and relabel. Used only by
// pre-M06 regression tests that build a "fresh v5 database" and then relabel or tamper with it,
// so their original intent is preserved now that fresh databases are seeded at fixture-v6.
// Scratch databases only.
import { DatabaseSync } from 'node:sqlite';
import { FIXTURE_V5_VERSION, V6_TABLES } from '../../src/domain/fixture.ts';
import { V6_OBJECTS } from '../../src/store/schema.ts';

export function stripToFixtureV5(file: string): void {
  const db = new DatabaseSync(file, { enableForeignKeyConstraints: true });
  try {
    db.exec('BEGIN');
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
