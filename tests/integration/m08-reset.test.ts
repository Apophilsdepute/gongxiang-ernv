// M08 Batch 1 T2 (AUTH-M08-B1; M08_PLAN.md §E.3; N49): the fixture reset restores the six M08 tables to the
// seeds through the ordinary guards, removes runtime messaging rows, keeps every earlier checksum meaning,
// and rolls back completely on a tampered restore. Scratch databases only.
import { randomUUID } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { checksum } from '../../src/domain/checksum.ts';
import { fixtureV6, fixtureV10Core, V8_SEED_THREADS, v8MessagingSeeds } from '../../src/domain/fixture.ts';
import { exceptV10Additions } from '../support/m10-fixture-v9.ts';
import { openStore, type Store } from '../../src/store/db.ts';
import { resetToFixture } from '../../src/store/reset.ts';
import { coherenceProblems, foreignKeyViolations, m08CoherenceProblems } from '../../src/store/schema.ts';
import { databaseFingerprint } from '../../src/store/upgrade.ts';

let dir: string;
let store: Store;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'gx-m08-reset-'));
  store = openStore(dir);
});
afterEach(() => {
  if (store.db.isOpen) store.close();
  rmSync(dir, { recursive: true, force: true });
});

const T1 = '2026-12-01T02:05:00.000Z';
const run = (sql: string, ...a: (string | number | null)[]) => store.db.prepare(sql).run(...a);

/** Runtime messaging activity written through the ordinary guards. */
function mutate(): void {
  const c = V8_SEED_THREADS.conversation;
  run("INSERT INTO messages VALUES ('ms-00000000000000a1', ?, 3, 'p-community', '下周见（虚构）', ?, ?)", c, randomUUID(), T1);
  run('INSERT INTO thread_reads VALUES (?, ?, 3, ?)', c, 'p-wang', T1);
  run("INSERT INTO blocks VALUES ('bl-00000000000000a2', 'p-chen', 'p-community', ?, NULL)", T1);
  run("UPDATE threads SET state = 'declined', decided_by = 'p-chen', decided_at = ?, version = 2, updated_at = ? WHERE id = ?", T1, T1, V8_SEED_THREADS.request);
  run("INSERT INTO message_reports VALUES ('mr-00000000000000a3', 'ms-00000000000000a1', 'p-wang', 'spam', 'open', NULL, NULL, ?, NULL)", T1);
}

describe('N49: reset restores the messaging fixture', () => {
  it('removes runtime rows, restores the seeds and keeps every check and earlier checksum meaning', () => {
    mutate();
    expect(checksum(store.dumpM08Tables())).not.toBe(checksum(v8MessagingSeeds()));
    const result = resetToFixture(store, { actor: 'operator' });
    expect(result).toEqual({ fixtureVersion: 'fixture-v11', resetEpoch: 1 });
    expect(checksum(exceptV10Additions(store.dumpM08Tables()))).toBe(checksum(v8MessagingSeeds()));
    expect(checksum(store.dumpFixtureTables())).toBe(checksum(fixtureV10Core()));
    expect(m08CoherenceProblems(store.db)).toEqual([]);
    expect(coherenceProblems(store.db)).toEqual([]);
    expect(foreignKeyViolations(store.db)).toEqual([]);
    // Reopening a reset database passes every structure and coherence check.
    store.close();
    store = openStore(dir);
    expect(store.meta('fixture_version')).toBe('fixture-v11');
  });

  it('a reset is repeatable: two resets leave the same M08 content', () => {
    resetToFixture(store, { actor: 'operator' });
    const once = checksum(store.dumpM08Tables());
    mutate();
    resetToFixture(store, { actor: 'operator' });
    expect(checksum(store.dumpM08Tables())).toBe(once);
  });

  it('a tampered restore (an extra message) aborts the whole reset and changes nothing', () => {
    mutate();
    const before = databaseFingerprint(store.db);
    expect(() =>
      resetToFixture(store, {
        actor: 'operator',
        afterRestore: () =>
          run("INSERT INTO messages VALUES ('ms-00000000000000b1', ?, 3, 'p-wang', 'x', ?, ?)", V8_SEED_THREADS.conversation, randomUUID(), '2026-11-17T00:00:00.000Z'),
      }),
    ).toThrow(/M08 checksum mismatch/);
    expect(databaseFingerprint(store.db)).toBe(before);
  });

  it('the audit detail of a reset keeps its accepted shape (no message content)', () => {
    mutate();
    resetToFixture(store, { actor: 'operator' });
    const e = store.auditEvents().at(-1)!;
    expect(e.operation).toBe('demo_reset');
    expect(Object.keys(JSON.parse(e.detail)).sort()).toEqual(['checksum_after', 'checksum_before', 'fixture_version', 'reset_epoch']);
    expect(e.detail).not.toContain('下周见');
  });
});
