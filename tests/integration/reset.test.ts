import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { checksum } from '../../src/domain/checksum.ts';
import { fixtureV10Core } from '../../src/domain/fixture.ts';
import { openStore, type Store } from '../../src/store/db.ts';
import { resetToFixture } from '../../src/store/reset.ts';

let dataDir: string;
let store: Store;
const fixtureSum = checksum(fixtureV10Core()); // OD-14: current baseline; // M04 baseline (OD-M4-2/OD-M4-13): now fixture-v4 // M05 baseline (OD-M5-13) // M06 baseline (OD-M6-12)
const current = () => checksum(store.dumpFixtureTables());

beforeEach(() => {
  dataDir = mkdtempSync(join(tmpdir(), 'gx-reset-'));
  store = openStore(dataDir);
  store.updateBio('p-wang', '已修改');
  store.updateBio('p-chen', '也修改了');
});

afterEach(() => {
  store.close();
  rmSync(dataDir, { recursive: true, force: true });
});

describe('resetToFixture', () => {
  it('restores every fixture table to the current fixture and writes one audit event', () => {
    const before = current();
    expect(before).not.toBe(fixtureSum);

    const result = resetToFixture(store, { actor: 'operator' });

    expect(current()).toBe(fixtureSum);
    expect(result).toEqual({ fixtureVersion: 'fixture-v10', resetEpoch: 1 }); // M04 baseline (OD-M4-2/OD-M4-13) // M05 baseline (OD-M5-13) // M06 baseline (OD-M6-12) // M07 baseline (DV-5)
    expect(store.meta('reset_epoch')).toBe('1');
    const events = store.auditEvents();
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({ actor: 'operator', operation: 'demo_reset' });
    expect(JSON.parse(events[0]!.detail)).toEqual({
      fixture_version: 'fixture-v10', // M04 baseline (OD-M4-2/OD-M4-13) // M05 baseline (OD-M5-13) // M06 baseline (OD-M6-12) // M07 baseline (DV-5)
      checksum_before: before,
      checksum_after: fixtureSum,
      reset_epoch: 1,
    });
  });

  it('survives reopen after reset', () => {
    resetToFixture(store, { actor: 'operator' });
    store.close();
    store = openStore(dataDir);
    expect(current()).toBe(fixtureSum);
    expect(store.meta('reset_epoch')).toBe('1');
  });

  it('changes nothing when a fault happens mid-reset (P-17, AT-24)', () => {
    const before = current();
    expect(() =>
      resetToFixture(store, {
        actor: 'operator',
        afterRestore: () => {
          throw new Error('injected fault');
        },
      }),
    ).toThrow('injected fault');

    expect(current()).toBe(before);
    expect(store.meta('reset_epoch')).toBe('0');
    expect(store.auditEvents()).toHaveLength(0);
    expect(store.db.isTransaction).toBe(false);
  });

  it('rolls back when restored data does not match the fixture checksum', () => {
    const before = current();
    expect(() =>
      resetToFixture(store, {
        actor: 'operator',
        afterRestore: () => store.updateBio('p-zhou', '被篡改'),
      }),
    ).toThrow(/checksum/);

    expect(current()).toBe(before);
    expect(store.auditEvents()).toHaveLength(0);
  });

  it('refuses to run on a database without the isolated-demo marker', () => {
    store.db.prepare("UPDATE meta SET value = 'something-else' WHERE key = 'environment'").run();
    const before = current();

    expect(() => resetToFixture(store, { actor: 'operator' })).toThrow(/isolated-demo/);
    expect(current()).toBe(before);
    expect(store.auditEvents()).toHaveLength(0);
  });

  it('increments the reset epoch on each successful reset', () => {
    resetToFixture(store, { actor: 'operator' });
    const second = resetToFixture(store, { actor: 'operator' });
    expect(second.resetEpoch).toBe(2);
    expect(store.auditEvents()).toHaveLength(2);
  });
});
