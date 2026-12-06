import { mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { checksum } from '../../src/domain/checksum.ts';
import { FIXTURE_TABLES, fixtureV1, fixtureV6, fixtureV10Core } from '../../src/domain/fixture.ts';
import { DB_FILE_NAME, EXCLUDED_TABLES, openStore, type Store } from '../../src/store/db.ts';

let dataDir: string;
let store: Store;

beforeEach(() => {
  dataDir = mkdtempSync(join(tmpdir(), 'gx-store-'));
  store = openStore(dataDir);
});

afterEach(() => {
  store.close();
  rmSync(dataDir, { recursive: true, force: true });
});

describe('store', () => {
  it('seeds an empty database with the current fixture and the isolated-demo marker', () => {
    expect(checksum(store.dumpFixtureTables())).toBe(checksum(fixtureV10Core())); // OD-14; // M04 baseline (OD-M4-2/OD-M4-13) // M05 baseline (OD-M5-13) // M06 baseline (OD-M6-12)
    expect(store.meta('environment')).toBe('isolated-demo');
    expect(store.meta('fixture_version')).toBe('fixture-v11'); // M04 baseline (OD-M4-2/OD-M4-13) // M05 baseline (OD-M5-13) // M06 baseline (OD-M6-12) // M07 baseline (DV-5)
    expect(store.meta('reset_epoch')).toBe('0');
  });

  it('keeps an edited bio after close and reopen, without reseeding', () => {
    store.updateBio('p-wang', '今天想下午打麻将');
    store.close();

    store = openStore(dataDir);
    expect(store.getPersona('p-wang')?.bio).toBe('今天想下午打麻将');
  });

  it('returns personas with the same shape as the fixture', () => {
    expect(store.getPersona('p-li-recipient')).toEqual(
      fixtureV1().personas.find((p) => p.id === 'p-li-recipient'),
    );
    expect(store.getPersona('p-unknown')).toBeUndefined();
  });

  it('registers every table as fixture-managed or explicitly excluded (P-17 guard)', () => {
    const tables = store.tableNames();
    const known = new Set<string>([...FIXTURE_TABLES, ...EXCLUDED_TABLES]);
    for (const t of tables) expect(known.has(t), `unregistered table: ${t}`).toBe(true);
    for (const t of FIXTURE_TABLES) expect(tables).toContain(t);
  });

  it('creates only demo.sqlite (plus SQLite side files) inside the data directory', () => {
    const files = readdirSync(dataDir).filter((f) => !/-(wal|shm|journal)$/.test(f));
    expect(files).toEqual([DB_FILE_NAME]);
  });

  it('keeps audit events append-only', () => {
    store.appendAudit({ actor: 'test', operation: 'probe', detail: '{}' });
    expect(() => store.db.exec("UPDATE audit_events SET operation = 'x'")).toThrow(/append-only/);
    expect(() => store.db.exec('DELETE FROM audit_events')).toThrow(/append-only/);
    expect(store.auditEvents()).toHaveLength(1);
  });
});

describe('store refuses anything but the isolated demo database', () => {
  let dir: string;
  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'gx-guard-'));
  });
  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  const tablesIn = (file: string) => {
    const db = new DatabaseSync(file);
    const names = (db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all() as {
      name: string;
    }[]).map((r) => r.name);
    db.close();
    return names;
  };

  it('rejects a relative data directory', () => {
    expect(() => openStore('data')).toThrow(/absolute/);
  });

  it('rejects an existing non-demo database and leaves it untouched', () => {
    const file = join(dir, DB_FILE_NAME);
    const foreign = new DatabaseSync(file);
    foreign.exec('CREATE TABLE customers (id INTEGER PRIMARY KEY)');
    foreign.close();

    expect(() => openStore(dir)).toThrow(/isolated-demo/);
    expect(tablesIn(file)).toEqual(['customers']);
  });

  it('rejects a database whose environment marker is not isolated-demo', () => {
    const s = openStore(dir);
    s.db.prepare("UPDATE meta SET value = 'production' WHERE key = 'environment'").run();
    s.close();

    expect(() => openStore(dir)).toThrow(/isolated-demo/);
  });
});
