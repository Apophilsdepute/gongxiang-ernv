// M10 Batch 1 T2/T3 (AUTH-M10-B1; OD-M10-22, §Q.7): the fixture reset restores the thirteen M10 tables EMPTY,
// keeps the second moderator's seeded rows, re-derives a coherent status (the ledger is emptied with it), verifies
// the M10 checksum and coherence separately, and stays all-or-nothing. Scratch databases only.
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { checksum } from '../../src/domain/checksum.ts';
import { fixtureV10, fixtureV10Core, v10EmptyTables } from '../../src/domain/fixture.ts';
import { openStore, type Store } from '../../src/store/db.ts';
import { resetToFixture } from '../../src/store/reset.ts';
import { m10CoherenceProblems } from '../../src/store/schema.ts';
import { databaseFingerprint } from '../../src/store/upgrade.ts';

let dir: string;
let s: Store;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'gx-m10-reset-'));
  s = openStore(dir);
});
afterEach(() => {
  if (s.db.isOpen) s.close();
  rmSync(dir, { recursive: true, force: true });
});

const now = () => new Date().toISOString();
function dirty(): void {
  s.db
    .prepare("INSERT INTO favorites VALUES ('fv-0000000000000001', 'p-wang', NULL, 'cp-7e2b9c4f1a08d653', ?, NULL)")
    .run(now());
  s.setAccountStatus({ personaId: 'p-chen', status: 'restricted', reasonCode: 'demo', since: now() });
  s.setAccountStatus({ personaId: 'p-zhou', status: 'restricted', reasonCode: 'demo', since: now() });
  s.setAccountStatus({ personaId: 'p-zhou', status: 'active', reasonCode: null, since: now() });
}

describe('fixture reset with the M10 tables', () => {
  it('restores the M10 tables empty, the second moderator seeded, every status active, coherent and checksummed', () => {
    dirty();
    const m10 = s.dumpM10Tables();
    expect(m10.favorites).toHaveLength(1);
    expect(m10.enforcement_actions).toHaveLength(2);
    expect(m10.enforcement_lifts).toHaveLength(1);

    expect(resetToFixture(s, { actor: 'operator' })).toEqual({ fixtureVersion: 'fixture-v10', resetEpoch: 1 });
    expect(checksum(s.dumpM10Tables())).toBe(checksum(v10EmptyTables()));
    expect(checksum(s.dumpFixtureTables())).toBe(checksum(fixtureV10Core()));
    expect(s.getAccountState('p-chen')?.status).toBe('active');
    expect(s.getAccountState('p-moderator-2')?.status).toBe('active');
    expect(s.dumpM08Tables().member_handles).toEqual(fixtureV10().member_handles.slice().sort((a, b) => a.account_id.localeCompare(b.account_id)));
    expect(m10CoherenceProblems(s.db)).toEqual([]);
    const detail = JSON.parse((s.db.prepare("SELECT detail FROM audit_events WHERE operation = 'demo_reset'").get() as { detail: string }).detail);
    expect(detail.fixture_version).toBe('fixture-v10');
  });

  it('a row left in an M10 table after the restore aborts the reset, unchanged', () => {
    dirty();
    const fp = databaseFingerprint(s.db);
    expect(() =>
      resetToFixture(s, {
        actor: 'operator',
        afterRestore: () =>
          s.db.prepare("INSERT INTO favorites VALUES ('fv-0000000000000002', 'p-wang', NULL, 'cp-7e2b9c4f1a08d653', ?, NULL)").run(now()),
      }),
    ).toThrow(/M10 checksum mismatch/);
    expect(databaseFingerprint(s.db)).toBe(fp);
  });

  it('an incoherent restore (a restricted account without a ledger action) aborts the reset, unchanged', () => {
    dirty();
    const fp = databaseFingerprint(s.db);
    expect(() =>
      resetToFixture(s, {
        actor: 'operator',
        afterRestore: () => s.db.prepare("UPDATE account_status SET status = 'restricted' WHERE persona_id = 'p-wang'").run(),
      }),
    ).toThrow(/Reset aborted/);
    expect(databaseFingerprint(s.db)).toBe(fp);
  });
});
