// M03 T3: fixture-v3 seed, database-level protections and the 9-table atomic reset
// (M03_PLAN.md §4, §4.1, §8.1, §10.3). Scratch databases only; never the owner's data/.
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { checksum } from '../../src/domain/checksum.ts';
import { FIXTURE_TABLES, FIXTURE_TIME, fixtureV3, fixtureV4, fixtureV6, fixtureV10Core, V3_TABLES } from '../../src/domain/fixture.ts';
import { validateForSubmit } from '../../src/domain/orders.ts';
import { screenOrder, severityOf } from '../../src/domain/screening.ts';
import { openStore, type Store } from '../../src/store/db.ts';
import { resetToFixture } from '../../src/store/reset.ts';
import { foreignKeyViolations } from '../../src/store/schema.ts';
import { canonical } from '../support/canonical.ts';

let dir: string;
let store: Store;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'gx-v3-'));
  store = openStore(dir);
});
afterEach(() => {
  store.close();
  rmSync(dir, { recursive: true, force: true });
});

const run = (sql: string, ...args: (string | number | null)[]) => store.db.prepare(sql).run(...args);

describe('fixture-v3 seed', () => {
  it('seeds all fixture tables exactly, labelled with the current fixture, FK-consistent, no audit events', () => {
    expect(FIXTURE_TABLES).toHaveLength(63); // M04 baseline (OD-M4-2/OD-M4-13): 9 M03 tables + 2 M04 tables; // M05 baseline (OD-M5-13): + 3 M05 tables // M06 baseline (OD-M6-12): + 4 M06 tables // M07 baseline (DV-5)
    expect(canonical(store.dumpFixtureTables())).toEqual(canonical(fixtureV10Core())); // M04 baseline (OD-M4-2/OD-M4-13) // M05 baseline (OD-M5-13) // M06 baseline (OD-M6-12)
    expect(store.meta('fixture_version')).toBe('fixture-v10'); // M04 baseline (OD-M4-2/OD-M4-13) // M05 baseline (OD-M5-13) // M06 baseline (OD-M6-12) // M07 baseline (DV-5)
    expect(foreignKeyViolations(store.db)).toEqual([]);
    expect(store.auditEvents()).toEqual([]);
  });

  it('has the approved OD-11 schedule constants (§8.1)', () => {
    const o = (id: string) => store.getOrder(id)!;
    expect(o('o-wang-1')).toMatchObject({ status: 'published', category: 'mahjong', schedule_kind: 'fixed', fixed_start: '2026-12-19T10:00', duration_min: 120, price_fen: 8000 });
    expect(o('o-li-1')).toMatchObject({ status: 'published', schedule_kind: 'flexible', window_from: '2026-12-20', window_to: '2026-12-22', window_band: 'afternoon', duration_min: 90, price_fen: 6000 });
    expect(o('o-wang-3')).toMatchObject({ status: 'held', category: 'errand', fixed_start: '2026-12-21T15:00', duration_min: 60, price_fen: 5000 });
    expect(o('o-li-2')).toMatchObject({ status: 'held', window_from: '2026-12-22', window_to: '2026-12-22', window_band: 'afternoon', duration_min: 120, price_fen: 10000 });
    expect(o('o-wang-2')).toMatchObject({ status: 'draft', category: 'smartphone', schedule_kind: null, submitted_at: null });
  });

  it('seeds exactly two open cases: mc-li-2 prohibited (R-MED, R-LIFT) and mc-wang-3 review (R-CATEGORY-REVIEW)', () => {
    const open = store.listCases('open');
    expect(open.map((c) => [c.id, c.order_id, c.severity])).toEqual([
      ['mc-li-2', 'o-li-2', 'prohibited'],
      ['mc-wang-3', 'o-wang-3', 'review'],
    ]);
    expect(JSON.parse(store.getScreening('os-li-2')!.rule_ids)).toEqual(['R-MED', 'R-LIFT']);
    expect(JSON.parse(store.getScreening('os-wang-3')!.rule_ids)).toEqual(['R-CATEGORY-REVIEW']);
  });

  it('every seeded screening equals what the current rules produce (fixture integrity)', () => {
    for (const s of fixtureV3().order_screenings) {
      const order = fixtureV3().orders.find((o) => o.id === s.order_id)!;
      const r = screenOrder(order);
      expect([r.outcome, r.rule_ids, r.rules_version], s.id).toEqual([s.outcome, JSON.parse(s.rule_ids), s.rules_version]);
    }
    for (const c of fixtureV3().moderation_cases) {
      const s = fixtureV3().order_screenings.find((x) => x.id === c.screening_id)!;
      expect(severityOf(s.outcome)).toBe(c.severity);
    }
  });

  it('every seeded submitted order is complete and schedule-valid on the presentation day (2026-12-17)', () => {
    for (const o of fixtureV3().orders.filter((x) => x.status !== 'draft')) {
      expect(validateForSubmit(o, new Date('2026-12-17T02:00:00Z')), o.id).toEqual({ ok: true });
    }
  });

  it('grants the moderator role only to 赵老师, a login-capable account', () => {
    expect(store.listRoleGrants()).toEqual([{ persona_id: 'p-moderator', role: 'moderator', origin: 'fixture_seed', granted_at: FIXTURE_TIME }, { persona_id: 'p-moderator-2', role: 'moderator', origin: 'fixture_seed', granted_at: FIXTURE_TIME }]);
    expect(store.getPersona('p-moderator')?.kind).toBe('account');
  });

  it('fixture ids are disjoint from runtime ids (o-/os-/mc- + 16 hex) (§4.1)', () => {
    const f = fixtureV3();
    const ids = [...f.orders, ...f.order_screenings, ...f.moderation_cases].map((r) => r.id);
    for (const id of ids) {
      expect(id).toMatch(/^[a-z0-9-]{1,64}$/);
      expect(id).not.toMatch(/^(o|os|mc)-[0-9a-f]{16}$/);
    }
  });

  it('contains no phone-, e-mail-, ID- or address-shaped data in order text (fictional data only)', () => {
    const text = JSON.stringify(fixtureV3().orders);
    expect(text).not.toMatch(/\d{7,}/);
    expect(text).not.toMatch(/[\w.+-]+@[\w-]+\.[\w.]+/);
    expect(text).not.toMatch(/号楼|单元|门牌|\d+室/);
  });
});

describe('schema: no address or contact column exists; every M03 foreign key is NO ACTION', () => {
  it('order columns contain no address/phone/contact/coordinate fields', () => {
    const cols = (store.db.prepare('PRAGMA table_info(orders)').all() as { name: string }[]).map((c) => c.name);
    expect(cols.filter((c) => /address|addr|phone|tel|contact|wechat|email|lat|lng|lon|coord|street|room/i.test(c))).toEqual([]);
  });
  it('RB3-3: PRAGMA foreign_key_list reports NO ACTION for every M03 foreign key', () => {
    const fks = V3_TABLES.flatMap((t) =>
      (store.db.prepare(`PRAGMA foreign_key_list(${t})`).all() as { on_delete: string; on_update: string }[]).map((r) => ({ t, ...r })),
    );
    expect(fks.length).toBeGreaterThanOrEqual(7);
    for (const fk of fks) expect([fk.t, fk.on_delete, fk.on_update]).toEqual([fk.t, 'NO ACTION', 'NO ACTION']);
  });
});

describe('database-level protections (defence in depth)', () => {
  it('NON-NEGOTIABLE: a prohibited case can never record an approval', () => {
    expect(() =>
      run("UPDATE moderation_cases SET status = 'decided', decision = 'approve', reason_code = 'within_scope', decided_by = 'p-moderator', decided_at = 'x' WHERE id = 'mc-li-2'"),
    ).toThrow(/CHECK constraint failed/);
    expect(store.getCase('mc-li-2')).toMatchObject({ status: 'open', decision: null });
  });
  it('a prohibited case cannot be relabelled as review (severity immutable)', () => {
    expect(() => run("UPDATE moderation_cases SET severity = 'review' WHERE id = 'mc-li-2'")).toThrow(/immutable/);
    expect(() =>
      run("UPDATE moderation_cases SET severity = 'review', status = 'decided', decision = 'approve', reason_code = 'within_scope', decided_by = 'p-moderator', decided_at = 'x' WHERE id = 'mc-li-2'"),
    ).toThrow();
    expect(store.getCase('mc-li-2')?.severity).toBe('prohibited');
  });
  it('a new case must carry the severity of its screening', () => {
    run("UPDATE moderation_cases SET status = 'superseded' WHERE id = 'mc-li-2'");
    expect(() =>
      run("INSERT INTO moderation_cases (id, order_id, order_revision, screening_id, severity, status) VALUES ('mc-x', 'o-li-2', 1, 'os-li-2', 'review', 'open')"),
    ).toThrow(/must match its screening/);
  });
  it('screenings are immutable', () => {
    expect(() => run("UPDATE order_screenings SET outcome = 'pass' WHERE id = 'os-li-2'")).toThrow(/immutable/);
  });
  it('at most one open case per order', () => {
    expect(() =>
      run("INSERT INTO moderation_cases (id, order_id, order_revision, screening_id, severity, status) VALUES ('mc-y', 'o-li-2', 1, 'os-li-2', 'prohibited', 'open')"),
    ).toThrow(/UNIQUE constraint failed/);
  });
  it('a decided case needs decision, reason, decider and time; approve needs within_scope', () => {
    expect(() => run("UPDATE moderation_cases SET status = 'decided' WHERE id = 'mc-wang-3'")).toThrow(/CHECK/);
    expect(() =>
      run("UPDATE moderation_cases SET status = 'decided', decision = 'approve', reason_code = 'other_policy', decided_by = 'p-moderator', decided_at = 'x' WHERE id = 'mc-wang-3'"),
    ).toThrow(/CHECK/);
    expect(() =>
      run("UPDATE moderation_cases SET status = 'decided', decision = 'reject', reason_code = 'free text', decided_by = 'p-moderator', decided_at = 'x' WHERE id = 'mc-wang-3'"),
    ).toThrow(/CHECK/);
  });
  it('orders reject out-of-catalog values, incomplete submitted rows and inconsistent schedules', () => {
    const bad = [
      "UPDATE orders SET category = 'medical_care' WHERE id = 'o-wang-1'",
      "UPDATE orders SET price_fen = 1900 WHERE id = 'o-wang-1'",
      "UPDATE orders SET price_fen = 8050 WHERE id = 'o-wang-1'",
      "UPDATE orders SET duration_min = 45 WHERE id = 'o-wang-1'",
      "UPDATE orders SET city_code = 'shanghai' WHERE id = 'o-wang-1'",
      "UPDATE orders SET area_code = NULL WHERE id = 'o-wang-1'",
      "UPDATE orders SET window_band = 'morning' WHERE id = 'o-wang-1'",
      "UPDATE orders SET fixed_start = '2026-12-20T10:00' WHERE id = 'o-li-1'",
      "UPDATE orders SET category = 'park_walk', place_type = 'home' WHERE id = 'o-wang-1'",
      `UPDATE orders SET description = '${'聊'.repeat(121)}' WHERE id = 'o-wang-1'`,
      "UPDATE orders SET status = 'published' WHERE id = 'o-wang-2'",
      "UPDATE orders SET status = 'archived' WHERE id = 'o-wang-1'",
    ];
    for (const sql of bad) expect(() => run(sql), sql).toThrow(/CHECK constraint failed/);
  });
  it('role grants must reference an existing persona and an approved role', () => {
    expect(() => run("INSERT INTO role_grants VALUES ('p-nobody', 'moderator', 'fixture_seed', 'x')")).toThrow(/FOREIGN KEY/);
    expect(() => run("INSERT INTO role_grants VALUES ('p-chen', 'admin', 'fixture_seed', 'x')")).toThrow(/CHECK/);
  });
});

describe('reset over fixture-v3 (AC9, P-17)', () => {
  function editEveryV3Table() {
    run("UPDATE orders SET description = '编辑过', revision = 2 WHERE id = 'o-wang-2'");
    run("UPDATE moderation_cases SET status = 'superseded' WHERE id = 'mc-wang-3'");
    run("INSERT INTO order_screenings (id, order_id, order_revision, rules_version, outcome, rule_ids, screened_at) VALUES ('os-extra', 'o-wang-2', 2, 'screening-rules-v1', 'pass', '[]', 'x')");
    run("DELETE FROM role_grants");
    run("UPDATE personas SET bio = '改' WHERE id = 'p-chen'");
  }

  it('restores all nine tables to fixture-v3 with exactly one audit event', () => {
    editEveryV3Table();
    for (const t of [...V3_TABLES, 'personas'] as const) {
      expect(checksum({ [t]: store.dumpFixtureTables()[t] }), t).not.toBe(checksum({ [t]: fixtureV4()[t] })); // M04 baseline (OD-M4-2/OD-M4-13)
    }
    expect(resetToFixture(store, { actor: 'operator' })).toEqual({ fixtureVersion: 'fixture-v10', resetEpoch: 1 }); // M04 baseline (OD-M4-2/OD-M4-13) // M05 baseline (OD-M5-13) // M06 baseline (OD-M6-12) // M07 baseline (DV-5)
    expect(canonical(store.dumpFixtureTables())).toEqual(canonical(fixtureV10Core())); // M04 baseline (OD-M4-2/OD-M4-13) // M05 baseline (OD-M5-13) // M06 baseline (OD-M6-12)
    expect(foreignKeyViolations(store.db)).toEqual([]);
    expect(store.auditEvents().map((e) => e.operation)).toEqual(['demo_reset']);
  });

  it('restores runtime-created orders, screenings and cases away (children first)', () => {
    run("INSERT INTO orders (id, requester_account_id, recipient_id, status, revision, category, description, city_code, created_at, updated_at) VALUES ('o-0123456789abcdef', 'p-wang', 'r-wang', 'draft', 1, 'chat', '', 'beijing', 'x', 'x')");
    resetToFixture(store, { actor: 'operator' });
    expect(store.getOrder('o-0123456789abcdef')).toBeUndefined();
    expect(canonical(store.dumpFixtureTables())).toEqual(canonical(fixtureV10Core())); // M04 baseline (OD-M4-2/OD-M4-13) // M05 baseline (OD-M5-13) // M06 baseline (OD-M6-12)
  });

  it('changes nothing in any table when a fault happens mid-reset', () => {
    editEveryV3Table();
    const before = checksum(store.dumpFixtureTables());
    const meta = [store.meta('reset_epoch'), store.meta('fixture_version')];
    expect(() =>
      resetToFixture(store, {
        actor: 'operator',
        afterRestore: () => {
          throw new Error('injected fault');
        },
      }),
    ).toThrow(/injected fault/);
    expect(checksum(store.dumpFixtureTables())).toBe(before);
    expect([store.meta('reset_epoch'), store.meta('fixture_version')]).toEqual(meta);
    expect(store.auditEvents()).toEqual([]);
  });
});
