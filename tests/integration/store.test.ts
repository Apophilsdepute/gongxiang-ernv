import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { checksum } from '../../src/domain/checksum.ts';
import { FIXTURE_TABLES, FIXTURE_VERSION, fixtureV1 } from '../../src/domain/fixture.ts';
import { EXCLUDED_TABLES, openStore, type Store } from '../../src/store/db.ts';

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
  it('seeds an empty database with fixture v1 and the isolated-demo marker', () => {
    expect(checksum(store.dumpFixtureTables())).toBe(checksum(fixtureV1()));
    expect(store.meta('environment')).toBe('isolated-demo');
    expect(store.meta('fixture_version')).toBe(FIXTURE_VERSION);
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

  it('keeps audit events append-only', () => {
    store.appendAudit({ actor: 'test', operation: 'probe', detail: '{}' });
    expect(() => store.db.exec("UPDATE audit_events SET operation = 'x'")).toThrow(/append-only/);
    expect(() => store.db.exec('DELETE FROM audit_events')).toThrow(/append-only/);
    expect(store.auditEvents()).toHaveLength(1);
  });
});
