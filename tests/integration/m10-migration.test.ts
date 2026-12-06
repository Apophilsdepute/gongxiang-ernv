// M10 Batch 1 T2/T3 (AUTH-M10-B1; M10_PLAN.md §E.3, §Q.7; T0-Q3, T0-Q5): fixture-v9 → fixture-v10 upgrade with a
// verified pre-upgrade backup, preservation of every earlier row, the second moderator seeded exactly (T0-Q3),
// the inherited OPS restrictions converted into ledger actions (account_status itself unchanged), rollback on
// injected faults, refusal of malformed, incoherent or unsupported databases, the historical chain and fresh
// fixture-v10 initialization. Genuine fixture-v9 databases are produced by stripToFixtureV9. Scratch databases only.
// It also holds the negative tests of the test-support exclusion exceptV10Additions (AUTH-M10-B1 condition): a missing,
// duplicated or modified seeded row, or any changed historical row, is still detected; the strip refuses a partial state.
import { createHash } from 'node:crypto';
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { checksum } from '../../src/domain/checksum.ts';
import { fixtureV9, fixtureV10, V10_TABLES, V11_TABLES, v10EmptyTables, v10Seeds } from '../../src/domain/fixture.ts';
import { openStore, type Store } from '../../src/store/db.ts';
import { coherenceProblems, foreignKeyViolations, m08CoherenceProblems, m09CoherenceProblems, m10CoherenceProblems } from '../../src/store/schema.ts';
import {
  databaseFingerprint,
  type UpgradeHooks,
  V10_BACKUP_META,
  v7SchemaProblems,
  v8SchemaProblems,
  v9SchemaProblems,
  v10SchemaProblems,
} from '../../src/store/upgrade.ts';
import { stripToFixtureV8 } from '../support/m09-fixture-v8.ts';
import { exceptV10Additions, stripToFixtureV9 } from '../support/m10-fixture-v9.ts';

const BUDGET = 20_000; // explicit per-test budget for the new migration tests (Windows runner; L-B2-2 unchanged)

let dir: string;
let open: Store | undefined;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'gx-m10-mig-'));
});
afterEach(() => {
  if (open?.db.isOpen) open.close();
  open = undefined;
  rmSync(dir, { recursive: true, force: true });
});

const dbFile = () => join(dir, 'demo.sqlite');
const backups = () => {
  try {
    return readdirSync(join(dir, 'backups')).sort();
  } catch {
    return [];
  }
};
const sha256 = (file: string) => createHash('sha256').update(readFileSync(file)).digest('hex');
function withRaw<T>(file: string, fn: (db: DatabaseSync) => T, readOnly = true): T {
  const db = new DatabaseSync(file, { readOnly, enableForeignKeyConstraints: true });
  try {
    return fn(db);
  } finally {
    db.close();
  }
}
const fingerprintOf = (file: string) => withRaw(file, (db) => databaseFingerprint(db));
const versionOf = (file: string) => withRaw(file, (db) => (db.prepare("SELECT value FROM meta WHERE key = 'fixture_version'").get() as { value: string }).value);
/** Every non-M10 table except meta and the append-only audit log, as stored. */
const earlierTables = (file: string) =>
  withRaw(file, (db) => {
    const names = (db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT IN ('meta', 'sqlite_sequence', 'audit_events')").all() as { name: string }[])
      .map((r) => r.name)
      .filter((n) => !([...V10_TABLES, ...V11_TABLES] as readonly string[]).includes(n));
    return Object.fromEntries(names.map((n) => [n, db.prepare(`SELECT * FROM "${n}"`).all()]));
  });
const sums = (t: Record<string, unknown[]>) => Object.fromEntries(Object.entries(t).map(([k, v]) => [k, checksum({ [k]: v as never })]));

/** A genuine fixture-v9 database with live state: two inherited OPS restrictions, one with a non-ISO `since`. */
function liveV9(): void {
  const s = openStore(dir);
  // Live booking-side state through the accepted store paths is covered by the chain tests; here the
  // inherited M02 restriction rows are the M10-relevant state.
  s.close();
  stripToFixtureV9(dbFile());
  withRaw(
    dbFile(),
    (db) => {
      db.prepare("UPDATE account_status SET status = 'restricted', reason_code = 'ops_demo', since = '2026-11-20T08:00:00.000Z' WHERE persona_id = 'p-zhou'").run();
      db.prepare("UPDATE account_status SET status = 'restricted', reason_code = NULL, since = 'legacy-since' WHERE persona_id = 'p-community'").run();
    },
    false,
  );
}

describe('fixture-v9 → fixture-v10 upgrade', () => {
  it(
    'preserves every earlier row, seeds exactly the second moderator, converts inherited restrictions, records a verified backup and audits once',
    () => {
      liveV9();
      expect(versionOf(dbFile())).toBe('fixture-v9');
      const before = earlierTables(dbFile());
      const fpBefore = fingerprintOf(dbFile());

      open = openStore(dir, { upgradeV10Hooks: { now: () => new Date('2026-12-04T01:00:00.000Z') } });
      expect(open.meta('fixture_version')).toBe('fixture-v11');
      const after = earlierTables(dbFile());
      // Every earlier row is unchanged; the five extended tables differ by exactly the checked seeded rows.
      expect(sums(exceptV10Additions(after))).toEqual(sums(before));
      for (const [t, rows] of Object.entries(v10Seeds())) expect(after[t]!.length - before[t]!.length, t).toBe(rows.length);
      expect(open.getAccountState('p-moderator-2')).toEqual({ id: 'p-moderator-2', age: 41, status: 'active', checks: { identity: 'passed', phone: 'passed' } });
      expect(open.db.prepare("SELECT role FROM role_grants WHERE persona_id = 'p-moderator-2'").all().map((r) => (r as { role: string }).role)).toEqual(['moderator']);

      // Conversion: one migration action per inherited restriction, reason and `since` kept, status rows unchanged.
      const acts = open.dumpM10Tables().enforcement_actions;
      expect(acts.map((a) => [a.subject_account_id, a.kind, a.origin, a.reason_code, a.starts_at, a.created_at]).sort()).toEqual([
        ['p-community', 'ops_simulated', 'migration', null, 'legacy-since', '2026-12-04T01:00:00.000Z'],
        ['p-zhou', 'ops_simulated', 'migration', 'ops_demo', '2026-11-20T08:00:00.000Z', '2026-12-04T01:00:00.000Z'],
      ]);
      for (const a of acts) expect(a.id).toMatch(/^ea-[0-9a-f]{16}$/);
      const rest = { ...open.dumpM10Tables() } as Record<string, unknown[]>;
      delete rest.enforcement_actions;
      for (const rows of Object.values(rest)) expect(rows).toEqual([]);
      expect(open.getAccountState('p-zhou')?.status).toBe('restricted');
      expect(open.getAccountState('p-community')?.status).toBe('restricted');

      const files = backups().filter((f) => !f.startsWith('demo-fixture-v10-'));
      expect(files).toHaveLength(1);
      expect(files[0]).toMatch(/^demo-fixture-v9-/);
      const backupFile = join(dir, 'backups', files[0]!);
      expect(open.meta(V10_BACKUP_META.file)).toBe(`backups/${files[0]}`);
      expect(open.meta(V10_BACKUP_META.sha256)).toBe(sha256(backupFile));
      expect(fingerprintOf(backupFile)).toBe(fpBefore);
      withRaw(backupFile, (b) => expect([...v7SchemaProblems(b), ...v8SchemaProblems(b), ...v9SchemaProblems(b)]).toEqual([]));

      const audits = (open.db.prepare("SELECT detail FROM audit_events WHERE operation = 'fixture_upgrade' ORDER BY seq").all() as { detail: string }[]).map(
        (a) => JSON.parse(a.detail),
      );
      expect(audits.filter((a) => a.to === 'fixture-v10')).toEqual([
        { from: 'fixture-v9', to: 'fixture-v10', backup_file: `backups/${files[0]}`, backup_sha256: sha256(backupFile), inherited_restrictions_converted: 2 },
      ]);
      expect([...v7SchemaProblems(open.db), ...v8SchemaProblems(open.db), ...v9SchemaProblems(open.db), ...v10SchemaProblems(open.db)]).toEqual([]);
      expect([
        ...foreignKeyViolations(open.db),
        ...coherenceProblems(open.db),
        ...m08CoherenceProblems(open.db),
        ...m09CoherenceProblems(open.db),
        ...m10CoherenceProblems(open.db),
      ]).toEqual([]);

      // An inherited restriction is cleared by the unchanged OPS write (ops_clear lift of the migration action).
      open.setAccountStatus({ personaId: 'p-zhou', status: 'active', reasonCode: null, since: '2026-12-04T02:00:00.000Z' });
      expect(open.getAccountState('p-zhou')?.status).toBe('active');
      expect(open.dumpM10Tables().enforcement_lifts.map((l) => l.basis)).toEqual(['ops_clear']);
      expect(m10CoherenceProblems(open.db)).toEqual([]);

      // The next open is a no-op: no new backup, no new audit event.
      open.close();
      open = openStore(dir);
      expect(backups()).toHaveLength(2);
      expect((open.db.prepare("SELECT count(*) AS n FROM audit_events WHERE operation = 'fixture_upgrade'").get() as { n: number }).n).toBe(audits.length);
    },
    BUDGET,
  );

  for (const at of ['beforeLock', 'afterCreateTables', 'afterSeedNewTables'] as const) {
    it(
      `a fault at ${at} leaves the fixture-v9 database identical, keeps the verified backup, and the next start upgrades`,
      () => {
        liveV9();
        const fp = fingerprintOf(dbFile());
        const hooks: UpgradeHooks = {
          [at]: () => {
            throw new Error(`injected ${at}`);
          },
        };
        expect(() => openStore(dir, { upgradeV10Hooks: hooks })).toThrow(`injected ${at}`);
        expect(fingerprintOf(dbFile())).toBe(fp);
        expect(versionOf(dbFile())).toBe('fixture-v9');
        expect(backups()).toHaveLength(1);
        open = openStore(dir);
        expect(open.meta('fixture_version')).toBe('fixture-v11');
        expect(open.dumpM10Tables().enforcement_actions).toHaveLength(2);
      },
      BUDGET,
    );
  }

  it(
    'a corrupt backup aborts before the lock, unchanged',
    () => {
      liveV9();
      const fp = fingerprintOf(dbFile());
      const hooks: UpgradeHooks = { writeBackup: (_db, target) => withRaw(target, () => undefined, false) };
      expect(() => openStore(dir, { upgradeV10Hooks: hooks })).toThrow(/still fixture-v9/);
      expect(fingerprintOf(dbFile())).toBe(fp);
    },
    BUDGET,
  );

  it(
    'a leftover M10 table with rows, or a differently shaped one, aborts the upgrade unchanged',
    () => {
      liveV9();
      withRaw(dbFile(), (db) => db.exec("CREATE TABLE favorites (id TEXT, owner_account_id TEXT); INSERT INTO favorites VALUES ('a', 'b')"), false);
      const fp = fingerprintOf(dbFile());
      expect(() => openStore(dir)).toThrow(/unexpected rows in leftover table favorites.*still fixture-v9/);
      expect(fingerprintOf(dbFile())).toBe(fp);
      withRaw(dbFile(), (db) => db.exec('DELETE FROM favorites'), false);
      expect(() => openStore(dir)).toThrow(/fixture-v10 schema mismatch.*still fixture-v9/);
      expect(versionOf(dbFile())).toBe('fixture-v9');
    },
    BUDGET,
  );

  it(
    'an inherited reason code longer than the ledger allows is refused explicitly, unchanged (review L2)',
    () => {
      liveV9();
      withRaw(dbFile(), (db) => db.prepare("UPDATE account_status SET reason_code = ? WHERE persona_id = 'p-zhou'").run('x'.repeat(201)), false);
      const fp = fingerprintOf(dbFile());
      expect(() => openStore(dir)).toThrow(/reason code of p-zhou exceeds 200 characters.*still fixture-v9/);
      expect(fingerprintOf(dbFile())).toBe(fp);
    },
    BUDGET,
  );

  it(
    'clearing a converted restriction with a future-dated inherited since writes a lift dated now (review L3)',
    () => {
      liveV9();
      withRaw(dbFile(), (db) => db.prepare("UPDATE account_status SET since = '2099-01-01T00:00:00.000Z' WHERE persona_id = 'p-zhou'").run(), false);
      open = openStore(dir);
      const before = Date.now();
      open.setAccountStatus({ personaId: 'p-zhou', status: 'active', reasonCode: null, since: new Date().toISOString() });
      const lift = open.dumpM10Tables().enforcement_lifts[0]!;
      expect(Date.parse(lift.at)).toBeGreaterThanOrEqual(before - 1000);
      expect(Date.parse(lift.at)).toBeLessThan(before + 60_000);
      expect(open.getAccountState('p-zhou')?.status).toBe('active');
    },
    BUDGET,
  );

  it(
    'a pre-existing second-moderator persona aborts the upgrade unchanged (never overwritten)',
    () => {
      liveV9();
      withRaw(
        dbFile(),
        (db) => db.prepare("INSERT INTO personas (id, display_name, age, area_label, role_label, kind, switchable, bio) VALUES ('p-moderator-2', 'x', 40, 'x', 'x', 'recipient_profile', 0, 'x')").run(),
        false,
      );
      const fp = fingerprintOf(dbFile());
      expect(() => openStore(dir)).toThrow(/persona p-moderator-2 already exists.*still fixture-v9/);
      expect(fingerprintOf(dbFile())).toBe(fp);
    },
    BUDGET,
  );

  it(
    'a tampered fixture-v9 database is refused by the UNCHANGED v9 check, before any backup',
    () => {
      liveV9();
      withRaw(dbFile(), (db) => db.exec('CREATE TRIGGER sneaky AFTER INSERT ON post_likes BEGIN SELECT 1; END'), false);
      const fp = fingerprintOf(dbFile());
      expect(() => openStore(dir)).toThrow(/fixture-v9 schema mismatch \(unexpected trigger sneaky\)/);
      expect(fingerprintOf(dbFile())).toBe(fp);
      expect(backups()).toEqual([]);
    },
    BUDGET,
  );

  it(
    'an incoherent fixture-v9 database (M09 rules) is refused before any backup, unchanged',
    () => {
      liveV9();
      withRaw(dbFile(), (db) => db.prepare("INSERT INTO meta (key, value) VALUES ('m09_catalogue_seed', 'seeding')").run(), false);
      const fp = fingerprintOf(dbFile());
      expect(() => openStore(dir)).toThrow(/M09 coherence check failed/);
      expect(fingerprintOf(dbFile())).toBe(fp);
      expect(backups()).toEqual([]);
    },
    BUDGET,
  );

  it(
    'the historical chain fixture-v8 → v9 → v10 writes one verified backup per step',
    () => {
      openStore(dir).close();
      stripToFixtureV8(dbFile());
      expect(versionOf(dbFile())).toBe('fixture-v8');
      open = openStore(dir);
      expect(open.meta('fixture_version')).toBe('fixture-v11');
      const files = backups();
      expect(files.filter((f) => f.startsWith('demo-fixture-v8-'))).toHaveLength(1);
      expect(files.filter((f) => f.startsWith('demo-fixture-v9-'))).toHaveLength(1);
      const tos = (open.db.prepare("SELECT detail FROM audit_events WHERE operation = 'fixture_upgrade' ORDER BY seq").all() as { detail: string }[]).map(
        (a) => JSON.parse(a.detail).to,
      );
      expect(tos).toEqual(['fixture-v9', 'fixture-v10', 'fixture-v11']);
      expect(open.getAccountState('p-moderator-2')?.status).toBe('active');
    },
    BUDGET,
  );
});

describe('fresh fixture-v10 and refusals', () => {
  it('a fresh database is seeded directly at fixture-v10 with no backup and passes every check', () => {
    open = openStore(dir);
    expect(open.meta('fixture_version')).toBe('fixture-v11');
    expect(backups()).toEqual([]);
    expect(checksum(open.dumpM10Tables())).toBe(checksum(v10EmptyTables()));
    expect(open.getAccountState('p-moderator-2')?.status).toBe('active');
    expect([...v7SchemaProblems(open.db), ...v8SchemaProblems(open.db), ...v9SchemaProblems(open.db), ...v10SchemaProblems(open.db), ...m10CoherenceProblems(open.db)]).toEqual([]);
  });

  const tamper: [string, string, RegExp][] = [
    ['an unexpected trigger on an M10 table', 'CREATE TRIGGER sneaky AFTER INSERT ON favorites BEGIN SELECT 1; END', /fixture-v10 schema mismatch \(unexpected trigger sneaky\)/],
    ['a view naming an M10 table', 'CREATE VIEW peek AS SELECT text FROM booking_reviews', /fixture-v10 schema mismatch \(unexpected view peek\)/],
    ['a trigger elsewhere reaching into an M10 table', 'CREATE TRIGGER copy AFTER INSERT ON audit_events BEGIN DELETE FROM appeals WHERE 0; END', /fixture-v10 schema mismatch \(unexpected trigger copy\)/],
    ['a dropped M10 guard', 'DROP TRIGGER ea_no_update', /fixture-v10 database is missing ea_no_update/],
    ['a dropped partial unique index', 'DROP INDEX fv_active_self', /fixture-v10 database is missing fv_active_self/],
    ['a weakened M09 trigger', 'DROP TRIGGER IF EXISTS pm_insert_guard', /fixture-v9 (schema mismatch|database is missing)/],
    [
      'a restricted account without any ledger action',
      "UPDATE account_status SET status = 'restricted' WHERE persona_id = 'p-chen'",
      /M10 coherence check failed \(restricted_without_action:p-chen\)/,
    ],
    [
      'an active account with an active ledger action',
      "INSERT INTO enforcement_actions VALUES ('ea-00000000000000aa', 'p-chen', 'ops_simulated', 'ops', 'marketplace', NULL, '2026-12-04T00:00:00.000Z', NULL, NULL, NULL, NULL, NULL, NULL, '2026-12-04T00:00:00.000Z')",
      /M10 coherence check failed \(active_with_active_action:p-chen\)/,
    ],
  ];
  for (const [what, sql, err] of tamper) {
    it(`refuses a fixture-v10 database with ${what}, unchanged`, () => {
      openStore(dir).close();
      withRaw(dbFile(), (db) => db.exec(sql), false);
      const fp = fingerprintOf(dbFile());
      expect(() => openStore(dir)).toThrow(err);
      expect(fingerprintOf(dbFile())).toBe(fp);
    });
  }

  it('an unknown or future fixture version is refused with no backup and no change', () => {
    openStore(dir).close();
    for (const v of ['fixture-v12', 'fixture-v99', 'fixture-v10 ', 'Fixture-v10']) {
      withRaw(dbFile(), (db) => db.prepare("UPDATE meta SET value = ? WHERE key = 'fixture_version'").run(v), false);
      const fp = fingerprintOf(dbFile());
      expect(() => openStore(dir)).toThrow(/unknown fixture version/);
      expect(fingerprintOf(dbFile())).toBe(fp);
    }
    expect(backups()).toEqual([]);
  });

  it('a fixture-v9-labelled database that already holds the M10 tables is refused by the v9 open path, unchanged', () => {
    openStore(dir).close();
    withRaw(dbFile(), (db) => db.prepare("UPDATE meta SET value = 'fixture-v9' WHERE key = 'fixture_version'").run(), false);
    const fp = fingerprintOf(dbFile());
    expect(() => openStore(dir)).toThrow(/still fixture-v9/);
    expect(fingerprintOf(dbFile())).toBe(fp);
  });

  it('a database not marked isolated-demo is refused, unchanged', () => {
    withRaw(dbFile(), (db) => db.exec('CREATE TABLE other (x TEXT)'), false);
    const fp = fingerprintOf(dbFile());
    expect(() => openStore(dir)).toThrow(/not an isolated-demo database/);
    expect(fingerprintOf(dbFile())).toBe(fp);
  });
});

const EXT = ['personas', 'account_status', 'mock_verifications', 'role_grants', 'member_handles'] as const;
const pick = (d: Record<string, unknown>) => Object.fromEntries(EXT.map((t) => [t, d[t]]));
const clone = <T>(x: T): T => structuredClone(x);

describe('exceptV10Additions (test support; AUTH-M10-B1 condition): only the exact seeded additions are excluded', () => {
  it('removes exactly the seeded rows: fixture-v10 minus additions equals fixture-v9 on the extended tables', () => {
    expect(checksum(exceptV10Additions(pick(fixtureV10())) as never)).toBe(checksum(pick(fixtureV9()) as never));
    // Stored form (switchable as 0/1, other key order) is accepted too.
    const stored = pick(fixtureV10()) as Record<string, Record<string, unknown>[]>;
    stored.personas = stored.personas!.map((p) => Object.fromEntries(Object.entries({ ...p, switchable: p.switchable ? 1 : 0 }).reverse()));
    expect(exceptV10Additions(stored).personas).toHaveLength(fixtureV9().personas.length);
  });

  it('passes other tables through untouched', () => {
    const x = { orders: [{ id: 'o-1' }], audit_events: [] };
    expect(exceptV10Additions(x)).toEqual(x);
  });

  it.each(EXT)('refuses a MISSING seeded row in %s', (t) => {
    const d = pick(fixtureV10()) as Record<string, Record<string, unknown>[]>;
    const seeded = new Set((v10Seeds()[t] as unknown[]).map((r) => JSON.stringify(r)));
    d[t] = d[t]!.filter((r) => !seeded.has(JSON.stringify(r)));
    expect(() => exceptV10Additions(d)).toThrow(/does not hold exactly the seeded fixture-v10 additions/);
  });

  it.each(EXT)('refuses a DUPLICATED seeded row in %s', (t) => {
    const d = pick(fixtureV10()) as Record<string, unknown[]>;
    d[t] = [...d[t]!, clone((v10Seeds()[t] as unknown[])[0])];
    expect(() => exceptV10Additions(d)).toThrow(/does not hold exactly/);
  });

  it('refuses a MODIFIED seeded row (any column) and an extra row of the added account', () => {
    const mods: [string, (r: Record<string, unknown>) => void][] = [
      ['personas', (r) => (r.display_name = '复核员 别人')],
      ['account_status', (r) => (r.status = 'restricted')],
      ['mock_verifications', (r) => (r.result = 'failed')],
      ['role_grants', (r) => (r.granted_at = '2026-12-01T00:00:00.000Z')],
      ['member_handles', (r) => (r.handle = 'mb-0000000000000000')],
    ];
    for (const [t, mod] of mods) {
      const d = clone(pick(fixtureV10())) as Record<string, Record<string, unknown>[]>;
      const row = d[t]!.find((r) => Object.values(r).includes('p-moderator-2'))!;
      mod(row);
      expect(() => exceptV10Additions(d), t).toThrow(/does not hold exactly/);
    }
    const d = clone(pick(fixtureV10())) as Record<string, Record<string, unknown>[]>;
    d.role_grants!.push({ persona_id: 'p-moderator-2', role: 'operator', origin: 'fixture_seed', granted_at: '2026-11-17T00:00:00.000Z' });
    expect(() => exceptV10Additions(d)).toThrow(/does not hold exactly/);
  });

  it('a changed, missing or added HISTORICAL row survives the exclusion and is detected by the caller', () => {
    const want = checksum(pick(fixtureV9()) as never);
    const changed = clone(pick(fixtureV10())) as Record<string, Record<string, unknown>[]>;
    changed.account_status!.find((r) => r.persona_id === 'p-chen')!.status = 'restricted';
    expect(checksum(exceptV10Additions(changed) as never)).not.toBe(want);
    const missing = clone(pick(fixtureV10())) as Record<string, Record<string, unknown>[]>;
    missing.personas = missing.personas!.filter((p) => p.id !== 'p-wang');
    expect(checksum(exceptV10Additions(missing) as never)).not.toBe(want);
    const added = clone(pick(fixtureV10())) as Record<string, Record<string, unknown>[]>;
    added.member_handles!.push({ account_id: 'p-x', handle: 'mb-1111111111111111' });
    expect(checksum(exceptV10Additions(added) as never)).not.toBe(want);
  });
});

describe('stripToFixtureV9 (test support)', () => {
  const file = dbFile;

  it('is idempotent on an already-stripped file and refuses a partially stripped one, unchanged', () => {
    openStore(dir).close();
    stripToFixtureV9(file());
    stripToFixtureV9(file()); // no M10 table and no added row: nothing to do
    openStore(dir).close(); // upgrades again
    const db = new DatabaseSync(file(), { enableForeignKeyConstraints: true });
    db.prepare("INSERT INTO maintenance_lock (id, purpose) VALUES (1, 'fixture_reset')").run();
    db.prepare("DELETE FROM member_handles WHERE account_id = 'p-moderator-2'").run();
    db.prepare('DELETE FROM maintenance_lock').run();
    const fp = databaseFingerprint(db);
    db.close();
    expect(() => stripToFixtureV9(file())).toThrow(/member_handles does not hold exactly/);
    const db2 = new DatabaseSync(file(), { readOnly: true });
    expect(databaseFingerprint(db2)).toBe(fp);
    db2.close();
  });
});
