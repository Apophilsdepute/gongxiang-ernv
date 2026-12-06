// M02 T3: fixture-v2 schema, accessors, kind-checked writes, foreign keys and reset (plan §4, §8.1).
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { checksum } from '../../src/domain/checksum.ts';
import { FIXTURE_TIME, fixtureV2, fixtureV6, fixtureV10Core, V2_TABLES } from '../../src/domain/fixture.ts';
import { openStore, type Store } from '../../src/store/db.ts';
import { resetToFixture } from '../../src/store/reset.ts';
import { foreignKeyViolations } from '../../src/store/schema.ts';
import { canonical } from '../support/canonical.ts';

let dir: string;
let store: Store;
const dump = () => checksum(store.dumpFixtureTables());
const LATER = '2026-11-18T09:00:00.000Z';

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'gx-store2-'));
  store = openStore(dir);
});
afterEach(() => {
  store.close();
  rmSync(dir, { recursive: true, force: true });
});

describe('fixture-v2 seed', () => {
  it('seeds all fixture tables exactly and labels the database with the current fixture (fixture-v4; OD-14, M04 OD-M4-2)', () => {
    expect(canonical(store.dumpFixtureTables())).toEqual(canonical(fixtureV10Core())); // M04 baseline (OD-M4-2/OD-M4-13) // M05 baseline (OD-M5-13) // M06 baseline (OD-M6-12)
    expect(store.meta('fixture_version')).toBe('fixture-v11'); // M04 baseline (OD-M4-2/OD-M4-13) // M05 baseline (OD-M5-13) // M06 baseline (OD-M6-12) // M07 baseline (DV-5)
    expect(foreignKeyViolations(store.db)).toEqual([]);
    expect(store.auditEvents()).toEqual([]);
  });

  it('uses NO ACTION for every M02 foreign key (RB-5, plan §4.3)', () => {
    const fks = V2_TABLES.flatMap((t) =>
      (store.db.prepare(`PRAGMA foreign_key_list(${t})`).all() as { table: string; on_delete: string; on_update: string }[]).map(
        (r) => ({ t, ...r }),
      ),
    );
    expect(fks.length).toBe(6);
    for (const fk of fks) {
      expect(fk.on_delete, `${fk.t} → ${fk.table}`).toBe('NO ACTION');
      expect(fk.on_update, `${fk.t} → ${fk.table}`).toBe('NO ACTION');
    }
  });
});

describe('opening an existing fixture-v2 database', () => {
  it('restores missing M01 base objects such as the audit append-only triggers (as M01 did on every open)', () => {
    store.db.exec('DROP TRIGGER audit_no_delete');
    store.close();
    store = openStore(dir);
    store.appendAudit({ actor: 'test', operation: 'probe', detail: '{}' });
    expect(() => store.db.exec('DELETE FROM audit_events')).toThrow(/append-only/);
  });

  it('refuses to open, unchanged, when an M02 table is missing', () => {
    store.db.exec('DROP TABLE manager_authorizations');
    store.close();
    const file = join(dir, 'demo.sqlite');
    const before = readFileSync(file);
    expect(() => openStore(dir)).toThrow(/missing.*manager_authorizations/);
    expect(readFileSync(file).equals(before)).toBe(true);
    // Give afterEach a fresh, open store to close.
    rmSync(dir, { recursive: true, force: true });
    dir = mkdtempSync(join(tmpdir(), 'gx-store2-'));
    store = openStore(dir);
  });
});

describe('accessors', () => {
  it('returns trusted account state (age from the persona row) for accounts only', () => {
    expect(store.getAccountState('p-chen')).toEqual({
      id: 'p-chen',
      age: 21,
      status: 'active',
      checks: { phone: 'passed', identity: 'passed', student: 'passed', orientation: 'passed' },
    });
    expect(store.getAccountState('p-community')).toEqual({ id: 'p-community', age: 30, status: 'active', checks: {} });
    expect(store.getAccountState('p-li-recipient')).toBeUndefined();
    // Deny by default: an account without a status row is treated as restricted.
    store.db.prepare("DELETE FROM account_status WHERE persona_id = 'p-wang'").run();
    expect(store.getAccountState('p-wang')?.status).toBe('restricted');
    expect(store.getAccountState('p-unknown')).toBeUndefined();
  });

  it('returns recipients and manager authorizations', () => {
    expect(store.getRecipient('r-li')).toEqual(fixtureV2().recipient_profiles[0]);
    expect(store.getRecipient('r-none')).toBeUndefined();
    expect(store.listRecipients()).toEqual(fixtureV2().recipient_profiles);
    expect(store.listManagerAuths()).toEqual(fixtureV2().manager_authorizations);
  });
});

describe('kind-checked writes', () => {
  it('records a mock check and account status for an account', () => {
    store.setCheck({ personaId: 'p-chen', checkType: 'orientation', result: 'pending', decidedAt: LATER, evidenceRef: 'mock-ev-op-1' });
    store.setAccountStatus({ personaId: 'p-li-daughter', status: 'restricted', reasonCode: 'simulated_risk', since: LATER });
    expect(store.getAccountState('p-chen')?.checks.orientation).toBe('pending');
    expect(store.getAccountState('p-li-daughter')?.status).toBe('restricted');
  });

  it('refuses checks, status or manager roles for the recipient-only record and unknown ids', () => {
    const before = dump();
    for (const id of ['p-li-recipient', 'p-unknown']) {
      expect(() =>
        store.setCheck({ personaId: id, checkType: 'phone', result: 'passed', decidedAt: LATER, evidenceRef: 'mock-ev-x' }),
      ).toThrow(/invalid_persona/);
      expect(() => store.setAccountStatus({ personaId: id, status: 'active', reasonCode: null, since: LATER })).toThrow(
        /invalid_persona/,
      );
      expect(() =>
        store.insertManagerAuth({
          id: `ma-${id}`,
          recipient_id: 'r-wang',
          manager_account_id: id,
          status: 'pending',
          origin: 'demo_simulation',
          created_at: LATER,
          effective_at: null,
          revoked_at: null,
        }),
      ).toThrow(/invalid_persona/);
    }
    expect(dump()).toBe(before);
  });

  it('rejects out-of-range enum values at the database level', () => {
    expect(() => store.db.exec("UPDATE account_status SET status = 'suspended' WHERE persona_id = 'p-wang'")).toThrow(/CHECK/);
    expect(() => store.db.exec("UPDATE mock_verifications SET result = 'ok' WHERE persona_id = 'p-wang'")).toThrow(/CHECK/);
    expect(() => store.db.exec("UPDATE manager_authorizations SET status = 'approved'")).toThrow(/CHECK/);
  });

  it('makes a second ACTIVE manager for one recipient impossible in the database (P-05)', () => {
    const second = {
      id: 'ma-li-2',
      recipient_id: 'r-li',
      manager_account_id: 'p-wang',
      status: 'pending' as const,
      origin: 'demo_simulation' as const,
      created_at: LATER,
      effective_at: null,
      revoked_at: null,
    };
    store.insertManagerAuth(second);
    expect(() => store.setManagerAuthStatus('ma-li-2', 'active', LATER)).toThrow(/UNIQUE/);
    expect(() =>
      store.db.exec(
        `INSERT INTO manager_authorizations VALUES ('ma-raw','r-li','p-moderator','active','demo_simulation','${LATER}','${LATER}',NULL)`,
      ),
    ).toThrow(/UNIQUE/);
    expect(store.listManagerAuths().filter((a) => a.status === 'active').map((a) => a.id)).toEqual(['ma-li-1']);

    store.setManagerAuthStatus('ma-li-1', 'revoked', LATER);
    store.setManagerAuthStatus('ma-li-2', 'active', LATER);
    const byId = Object.fromEntries(store.listManagerAuths().map((a) => [a.id, a]));
    expect(byId['ma-li-1']).toMatchObject({ status: 'revoked', revoked_at: LATER });
    expect(byId['ma-li-2']).toMatchObject({ status: 'active', effective_at: LATER });
  });
});

describe('reset over fixture-v2 (AC9, P-17)', () => {
  function editEveryTable() {
    store.updateBio('p-wang', '已修改');
    store.setAccountStatus({ personaId: 'p-chen', status: 'restricted', reasonCode: 'simulated_risk', since: LATER });
    store.setCheck({ personaId: 'p-zhou', checkType: 'orientation', result: 'failed', decidedAt: LATER, evidenceRef: 'mock-ev-op-2' });
    store.db.prepare("UPDATE recipient_profiles SET approx_area = '北京 · 朝阳' WHERE id = 'r-wang'").run();
    store.setManagerAuthStatus('ma-li-1', 'revoked', LATER);
    store.insertManagerAuth({
      id: 'ma-li-2',
      recipient_id: 'r-li',
      manager_account_id: 'p-wang',
      status: 'pending',
      origin: 'demo_simulation',
      created_at: LATER,
      effective_at: null,
      revoked_at: null,
    });
  }

  it('restores every table to fixture-v2 with exactly one audit event', () => {
    editEveryTable();
    for (const t of [...V2_TABLES, 'personas'] as const) {
      expect(checksum({ [t]: store.dumpFixtureTables()[t] }), t).not.toBe(checksum({ [t]: fixtureV2()[t] }));
    }
    const result = resetToFixture(store, { actor: 'operator' });
    expect(result).toEqual({ fixtureVersion: 'fixture-v11', resetEpoch: 1 }); // OD-14: current baseline; // M04 baseline (OD-M4-2/OD-M4-13) // M05 baseline (OD-M5-13) // M06 baseline (OD-M6-12) // M07 baseline (DV-5)
    expect(canonical(store.dumpFixtureTables())).toEqual(canonical(fixtureV10Core())); // M04 baseline (OD-M4-2/OD-M4-13) // M05 baseline (OD-M5-13) // M06 baseline (OD-M6-12)
    expect(foreignKeyViolations(store.db)).toEqual([]);
    expect(store.auditEvents().map((e) => e.operation)).toEqual(['demo_reset']);
  });

  it('changes nothing in any of the five tables when a fault happens mid-reset', () => {
    editEveryTable();
    const before = store.dumpFixtureTables();
    expect(() =>
      resetToFixture(store, {
        actor: 'operator',
        afterRestore: () => {
          throw new Error('injected fault');
        },
      }),
    ).toThrow('injected fault');
    expect(store.dumpFixtureTables()).toEqual(before);
    expect(store.meta('reset_epoch')).toBe('0');
    expect(store.auditEvents()).toEqual([]);
  });

  it('keeps fixed seeded timestamps after reset (deterministic checksum)', () => {
    editEveryTable();
    resetToFixture(store, { actor: 'operator' });
    expect(store.listManagerAuths()[0]!.created_at).toBe(FIXTURE_TIME);
  });
});
