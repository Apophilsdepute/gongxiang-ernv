// M04 T2: fixture-v4 seed, vetted fixture content, database-level protections of the M04
// tables, atomic refs on order creation, reset, and the T1 rules over the real seeded data
// (M04_PLAN.md §4, §5, §5.1, §7, §9; OD-M4-2, 3, 4, 8, 11, 12, 13). Scratch databases only.
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { checksum } from '../../src/domain/checksum.ts';
import { parseProfileRow, profileView } from '../../src/domain/companions.ts';
import { type DiscoveryCandidate, discoverFor, LISTING_REF_RE } from '../../src/domain/discovery.ts';
import {
  FIXTURE_ORDER_REFS,
  FIXTURE_TABLES,
  fixtureV3,
  fixtureV4, fixtureV6, fixtureV10Core,
  V3_TABLES,
  V4_ADDED_ORDER_IDS,
  V4_TABLES,
  v4AddedOrderRows,
  v4CompanionProfiles,
} from '../../src/domain/fixture.ts';
import { containsContactInfo, validateForSubmit } from '../../src/domain/orders.ts';
import { PERSONAS } from '../../src/domain/personas.ts';
import { screenOrder } from '../../src/domain/screening.ts';
import { capabilitiesOf } from '../../src/domain/verification.ts';
import { openStore, type Store } from '../../src/store/db.ts';
import { closeOrder, createOrderDraft, submitOrder } from '../../src/store/orders.ts';
import { resetToFixture } from '../../src/store/reset.ts';
import { foreignKeyViolations } from '../../src/store/schema.ts';
import { canonical } from '../support/canonical.ts';

let dir: string;
let store: Store;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'gx-v4-'));
  store = openStore(dir);
});
afterEach(() => {
  store.close();
  rmSync(dir, { recursive: true, force: true });
});

const run = (sql: string, ...args: (string | number | null)[]) => store.db.prepare(sql).run(...args);
/** 2026-12-01 10:00 Beijing: the e2e clock. */
const E2E_NOW = new Date('2026-12-01T02:00:00Z');
const beijing = (local: string) => new Date(Date.parse(`${local}:00Z`) - 8 * 3_600_000);

/** The T1 discovery query over the store's real data (what Batch 2's API will do). */
function discover(viewerId: string, now: Date) {
  const viewer = store.getAccountState(viewerId)!;
  const auths = store.listManagerAuths();
  const candidates: DiscoveryCandidate[] = store.listPublishedOrders().map((order) => ({
    ctx: { order, requester: store.getAccountState(order.requester_account_id), recipient: store.getRecipient(order.recipient_id), auths, now, reserved: false }, // M05 baseline (OD-M5-6): no proposals in the M04 fixture scenarios
    ref: store.getOrderRef(order.id),
  }));
  return discoverFor(viewer, candidates, {});
}

describe('fixture-v4 seed', () => {
  it('seeds all eleven tables exactly, labelled fixture-v4, FK-consistent, no audit events', () => {
    expect(FIXTURE_TABLES).toHaveLength(71); // M05 baseline (OD-M5-13): + 3 M05 tables // M06 baseline (OD-M6-12): + 4 M06 tables // M07 baseline (DV-5)
    expect(canonical(store.dumpFixtureTables())).toEqual(canonical(fixtureV10Core())); // M05 baseline (OD-M5-13) // M06 baseline (OD-M6-12)
    expect(store.meta('fixture_version')).toBe('fixture-v11'); // M05 baseline (OD-M5-13) // M06 baseline (OD-M6-12) // M07 baseline (DV-5)
    expect(foreignKeyViolations(store.db)).toEqual([]);
    expect(store.auditEvents()).toEqual([]);
  });

  it('preserves every fixture-v3 row exactly; adds only three orders, their screenings, refs and two profiles', () => {
    const v3 = fixtureV3();
    const v4 = fixtureV4();
    for (const t of Object.keys(v3) as (keyof typeof v3)[]) {
      const added = t === 'orders' ? V4_ADDED_ORDER_IDS.length : t === 'order_screenings' ? 3 : 0;
      expect(v4[t].length, t).toBe(v3[t].length + added);
      for (const row of v3[t]) expect(v4[t] as unknown[], t).toContainEqual(row);
    }
    expect(v4.orders.find((o) => o.id === 'o-li-1')!.description).toBe('妈妈喜欢聊老北京的故事，希望有人下午来家里陪她聊天。');
    expect(V4_TABLES.map((t) => v4[t].length)).toEqual([8, 2]);
  });

  it('OD-M4-13: exactly three added published orders in Chaoyang, Dongcheng and Fengtai, by existing authorized requesters', () => {
    const added = v4AddedOrderRows().orders;
    expect(added.map((o) => [o.id, o.status, o.area_code, o.requester_account_id, o.recipient_id])).toEqual([
      ['o-wang-4', 'published', 'bj-chaoyang', 'p-wang', 'r-wang'],
      ['o-li-3', 'published', 'bj-dongcheng', 'p-li-daughter', 'r-li'],
      ['o-wang-5', 'published', 'bj-fengtai', 'p-wang', 'r-wang'],
    ]);
  });

  it('the added orders pass the current screening rules, and are complete and schedule-valid on the presentation day', () => {
    const { orders, order_screenings } = v4AddedOrderRows();
    for (const o of orders) {
      const r = screenOrder(o);
      const s = order_screenings.find((x) => x.order_id === o.id)!;
      expect([r.outcome, r.rule_ids, r.rules_version], o.id).toEqual([s.outcome, JSON.parse(s.rule_ids), s.rules_version]);
      expect(r.outcome).toBe('pass');
      expect(validateForSubmit(o, new Date('2026-12-17T02:00:00Z')), o.id).toEqual({ ok: true });
    }
  });

  it('every seeded order has exactly its fixed, opaque ref; runtime-shaped ids never collide with fixture ids', () => {
    const refs = store.dumpFixtureTables().order_refs;
    expect(refs).toHaveLength(fixtureV4().orders.length);
    for (const o of fixtureV4().orders) expect(store.getOrderRef(o.id), o.id).toBe(FIXTURE_ORDER_REFS[o.id]);
    for (const r of refs) {
      expect(r.ref).toMatch(LISTING_REF_RE);
      expect(r.ref).not.toContain(r.order_id.replace(/^o-/, '').split('-')[0]!);
    }
    expect(new Set(refs.map((r) => r.ref)).size).toBe(refs.length);
    for (const id of [...V4_ADDED_ORDER_IDS, 'os-wang-4', 'os-li-3', 'os-wang-5']) expect(id).not.toMatch(/^(o|os)-[0-9a-f]{16}$/);
  });
});

describe('vetted fictional content (§5.1, refinement a)', () => {
  const NAMES = PERSONAS.map((p) => p.display_name);
  const SURNAMES = ['王', '李', '陈', '周', '林', '赵', '张'];
  const RELATIONSHIPS = ['妈妈', '母亲', '父亲', '爸爸', '女儿', '儿子', '奶奶', '爷爷', '阿姨', '孙'];
  const AREA_LABELS = [...new Set(PERSONAS.map((p) => p.area_label)), '北京 · 海淀'];
  const MEDICAL = ['药', '医院', '看病', '护理', '搀扶', '洗澡', '针', '体检'];

  it('the three added descriptions contain no names, surnames, relationships, area labels, contact or medical details', () => {
    for (const o of v4AddedOrderRows().orders) {
      for (const bad of [...NAMES, ...SURNAMES, ...RELATIONSHIPS, ...AREA_LABELS, ...MEDICAL]) {
        expect(o.description, `${o.id}: ${bad}`).not.toContain(bad);
      }
      expect(containsContactInfo(o.description), o.id).toBe(false);
      expect(o.description).not.toMatch(/\d/);
    }
  });

  it('public aliases are distinct from every persona name; aliases and headlines are vetted and contact-free', () => {
    for (const p of v4CompanionProfiles()) {
      const owner = PERSONAS.find((x) => x.id === p.persona_id)!;
      expect(parseProfileRow(p, owner.display_name), p.id).toMatchObject({ ok: true });
      for (const name of NAMES) {
        expect(p.public_alias.includes(name) || name.includes(p.public_alias), `${p.id} vs ${name}`).toBe(false);
        expect(p.headline, `${p.id} headline`).not.toContain(name);
      }
      for (const bad of [...SURNAMES, ...RELATIONSHIPS.filter((r) => r !== '孙'), ...MEDICAL]) {
        expect(p.public_alias + p.headline, `${p.id}: ${bad}`).not.toContain(bad);
      }
      expect(p.id).toMatch(/^cp-[0-9a-f]{16}$/);
    }
    expect(new Set(v4CompanionProfiles().map((p) => p.public_alias)).size).toBe(2);
  });

  it('both profile owners are companion-eligible in the fixture; no profile exists for anyone else', () => {
    expect(store.listCompanionProfiles().map((p) => p.persona_id).sort()).toEqual(['p-chen', 'p-zhou']);
    for (const p of store.listCompanionProfiles()) expect(capabilitiesOf(store.getAccountState(p.persona_id)!).companion).toBe(true);
    expect(store.getCompanionProfileByPersona('p-wang')).toBeUndefined();
  });
});

describe('the approved rules over the seeded data (T1 × T2)', () => {
  it('at the e2e clock a companion sees exactly the five published orders, one per district, by opaque ref', () => {
    const r = discover('p-chen', E2E_NOW);
    expect(r.items.map((c) => c.ref).sort()).toEqual(
      ['o-wang-1', 'o-li-1', 'o-wang-4', 'o-li-3', 'o-wang-5'].map((id) => FIXTURE_ORDER_REFS[id]).sort(),
    );
    expect(r.areas.map((a) => [a.area_code, a.count])).toEqual([
      ['bj-haidian', 1],
      ['bj-chaoyang', 1],
      ['bj-xicheng', 1],
      ['bj-dongcheng', 1],
      ['bj-fengtai', 1],
    ]);
  });

  it('on the presentation day (2026-12-17) all five are still visible; after the last band end none are', () => {
    expect(discover('p-zhou', beijing('2026-12-17T10:00')).total).toBe(5);
    expect(discover('p-zhou', beijing('2026-12-21T11:59')).total).toBe(3); // o-wang-1, o-wang-4 started; o-li-3 still open
    expect(discover('p-zhou', beijing('2026-12-21T12:00')).total).toBe(2); // o-li-3 morning band ended
    expect(discover('p-zhou', beijing('2026-12-22T17:59')).total).toBe(1); // o-li-1 afternoon band still open
    expect(discover('p-zhou', beijing('2026-12-22T18:00')).total).toBe(0);
  });

  it('requesters, basic members and the moderator get nothing; revoking the manager hides 李女士’s orders (OD-9)', () => {
    for (const id of ['p-wang', 'p-li-daughter', 'p-community', 'p-moderator']) expect(discover(id, E2E_NOW).total, id).toBe(0);
    store.setManagerAuthStatus('ma-li-1', 'revoked', 'x');
    const refs = discover('p-chen', E2E_NOW).items.map((c) => c.ref);
    expect(refs).not.toContain(FIXTURE_ORDER_REFS['o-li-1']);
    expect(refs).not.toContain(FIXTURE_ORDER_REFS['o-li-3']);
    expect(refs).toHaveLength(3);
  });

  it('AC5: no stored description, private name, id or area label reaches any discovery or profile output — even an identifying one typed by a requester', () => {
    const draft = createOrderDraft(store, {
      actorId: 'p-wang',
      now: E2E_NOW,
      input: { recipientId: 'r-wang', category: 'chat', description: '我母亲姓张，小名阿芳', duration_min: 60, price_fen: 5000, schedule_kind: 'fixed', fixed_start: '2026-12-10T10:00', place_type: 'public', area_code: 'bj-haidian' },
    });
    expect(draft.ok).toBe(true);
    if (!draft.ok) return;
    expect(submitOrder(store, { actorId: 'p-wang', orderId: draft.order.id, input: { expectedRevision: 1 }, now: E2E_NOW })).toMatchObject({ ok: true, order: { status: 'published' } });
    const result = discover('p-chen', E2E_NOW);
    expect(result.total).toBe(6);
    const profiles = store.listCompanionProfiles().map((row) => {
      const parsed = parseProfileRow(row, store.getPersona(row.persona_id)!.display_name);
      if (!parsed.ok) throw new Error(row.id);
      return profileView(parsed.profile, store.getAccountState(row.persona_id));
    });
    const text = JSON.stringify({ result, profiles });
    const descriptions = store.dumpFixtureTables().orders.map((o) => o.description).filter((d) => d.length > 0);
    // VI-4 owner decision (unified public identity): companion profiles show their owner's public display name.
    const companionNames = new Set(store.listCompanionProfiles().map((r) => store.getPersona(r.persona_id)!.display_name));
    for (const leak of [...descriptions, '我母亲姓张', '阿芳', ...PERSONAS.map((p) => p.display_name).filter((n) => !companionNames.has(n)), ...PERSONAS.map((p) => p.area_label)]) {
      expect(text, leak).not.toContain(leak);
    }
    expect(text).not.toMatch(/"(o|r|p)-[a-z0-9-]+"/);
    expect(text).not.toMatch(/"[^"]*(address|phone|contact|lat|lng|coord|evidence|description|persona|recipient|requester|age)[^"]*":/i);
    expect(text).toContain('小陈');
    expect(text).not.toContain('晨光同学');
  });
});

describe('opaque refs are created atomically with every new order (OD-M4-3)', () => {
  it('createOrderDraft writes exactly one random ref; a refused create writes none', () => {
    const before = store.dumpFixtureTables().order_refs.length;
    const r = createOrderDraft(store, { actorId: 'p-wang', now: E2E_NOW, input: { recipientId: 'r-wang', category: 'chat' } });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const ref = store.getOrderRef(r.order.id)!;
    expect(ref).toMatch(LISTING_REF_RE);
    expect(Object.values(FIXTURE_ORDER_REFS)).not.toContain(ref);
    expect(store.orderIdForRef(ref)).toBe(r.order.id);
    expect(store.dumpFixtureTables().order_refs).toHaveLength(before + 1);
    // A refused create (another recipient) writes neither an order nor a ref.
    expect(createOrderDraft(store, { actorId: 'p-wang', now: E2E_NOW, input: { recipientId: 'r-li', category: 'chat' } })).toEqual({ ok: false, error: 'not_found' });
    expect(store.dumpFixtureTables().order_refs).toHaveLength(before + 1);
  });

  it('the ref survives edits and close (it is the order’s stable listing identity)', () => {
    const ref = store.getOrderRef('o-wang-1');
    expect(closeOrder(store, { actorId: 'p-wang', orderId: 'o-wang-1', input: { expectedRevision: 1 }, now: E2E_NOW }).ok).toBe(true);
    expect(store.getOrderRef('o-wang-1')).toBe(ref);
  });
});

describe('database-level protections of the M04 tables (defence in depth)', () => {
  const profileSql = (over: Record<string, string | number>) => {
    const v = { id: 'cp-0123456789abcdef', persona_id: 'p-wang', public_alias: '测试同学', headline: 'x', activities: '["chat"]', rate_fen: 6000, rate_unit: 'per_hour', availability: '["weekday_morning"]', service_areas: '["bj-haidian"]', listing_status: 'listed', updated_at: 'x', ...over };
    return () =>
      run(
        'INSERT INTO companion_profiles (id, persona_id, public_alias, headline, activities, rate_fen, rate_unit, availability, service_areas, listing_status, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        v.id, v.persona_id, v.public_alias, v.headline, v.activities, v.rate_fen, v.rate_unit, v.availability, v.service_areas, v.listing_status, v.updated_at,
      );
  };

  it('companion profiles are read-only: every UPDATE is refused (OD-M4-8)', () => {
    for (const set of ["rate_fen = 9000", "listing_status = 'paused'", "public_alias = '小陈'", "headline = 'x'"]) {
      expect(() => run(`UPDATE companion_profiles SET ${set} WHERE persona_id = 'p-chen'`), set).toThrow(/read-only/);
    }
    expect(canonical({ c: store.listCompanionProfiles() })).toEqual(canonical({ c: v4CompanionProfiles() }));
  });

  it('a valid new row is accepted; catalog, alias and owner violations are refused', () => {
    expect(profileSql({})).not.toThrow();
    run("DELETE FROM companion_profiles WHERE id = 'cp-0123456789abcdef'");
    const refused: [string, Record<string, string | number>, RegExp][] = [
      ['errand activity', { activities: '["errand"]' }, /invalid companion profile/],
      ['empty activities', { activities: '[]' }, /invalid companion profile/],
      ['duplicate activity', { activities: '["chat","chat"]' }, /invalid companion profile/],
      ['not json', { activities: 'chat' }, /invalid companion profile/],
      ['bad slot', { availability: '["night"]' }, /invalid companion profile/],
      ['bad area', { service_areas: '["sh-pudong"]' }, /invalid companion profile/],
      ['alias = persona name', { public_alias: '王阿姨' }, /invalid companion profile/],
      ['alias contains persona name', { public_alias: '王阿姨同学' }, /invalid companion profile/],
      ['alias inside persona name', { public_alias: '阿姨' }, /invalid companion profile/],
      ['recipient-only persona', { persona_id: 'p-li-recipient', public_alias: '秋叶同学' }, /invalid companion profile/],
      ['rate too low', { rate_fen: 1900 }, /CHECK/],
      ['rate too high', { rate_fen: 20100 }, /CHECK/],
      ['rate not whole yuan', { rate_fen: 6050 }, /CHECK/],
      ['unit', { rate_unit: 'per_visit' }, /CHECK/],
      ['status', { listing_status: 'hidden' }, /CHECK/],
      ['semantic id', { id: 'cp-wang' }, /CHECK/],
      ['blank alias', { public_alias: '  ' }, /CHECK/],
      ['second profile for one persona', { persona_id: 'p-chen', public_alias: '测试同学' }, /UNIQUE/],
      ['unknown persona', { persona_id: 'p-nobody' }, /invalid companion profile|FOREIGN KEY/],
    ];
    for (const [label, over, err] of refused) expect(profileSql(over), label).toThrow(err);
  });

  it('order refs: opaque format, unique, one per order, immutable, foreign-keyed', () => {
    expect(() => run("UPDATE order_refs SET ref = 'l-ffffffffffffffff' WHERE order_id = 'o-wang-1'")).toThrow(/immutable/);
    expect(() => run("INSERT INTO order_refs VALUES ('o-wang-1', 'l-ffffffffffffffff')")).toThrow(/UNIQUE|PRIMARY/);
    expect(() => run(`INSERT INTO order_refs VALUES ('o-nobody', 'l-ffffffffffffffff')`)).toThrow(/FOREIGN KEY/);
    for (const ref of ['o-wang-1', 'l-wang', 'l-FFFFFFFFFFFFFFFF', 'l-0123456789abcdef0', FIXTURE_ORDER_REFS['o-li-1']!]) {
      run("INSERT INTO orders (id, requester_account_id, recipient_id, status, revision, category, description, city_code, created_at, updated_at) VALUES ('o-0123456789abcdef', 'p-wang', 'r-wang', 'draft', 1, 'chat', '', 'beijing', 'x', 'x')");
      expect(() => run('INSERT INTO order_refs VALUES (?, ?)', 'o-0123456789abcdef', ref), ref).toThrow(/CHECK|UNIQUE/);
      run("DELETE FROM orders WHERE id = 'o-0123456789abcdef'");
    }
  });

  it('no address/contact/coordinate/eligibility column exists; every M04 foreign key is NO ACTION', () => {
    for (const t of V4_TABLES) {
      const cols = (store.db.prepare(`PRAGMA table_info(${t})`).all() as { name: string }[]).map((c) => c.name);
      expect(cols.filter((c) => /address|addr|phone|tel|contact|wechat|email|lat|lng|lon|coord|street|room|eligib|verified|age|description/i.test(c)), t).toEqual([]);
      for (const fk of store.db.prepare(`PRAGMA foreign_key_list(${t})`).all() as { on_delete: string; on_update: string }[]) {
        expect([t, fk.on_delete, fk.on_update]).toEqual([t, 'NO ACTION', 'NO ACTION']);
      }
    }
  });
});

describe('reset over fixture-v4 (AC8, P-17)', () => {
  it('restores refs and profiles, removes runtime orders with their refs, one audit event', () => {
    const r = createOrderDraft(store, { actorId: 'p-wang', now: E2E_NOW, input: { recipientId: 'r-wang', category: 'chat' } });
    expect(r.ok).toBe(true);
    run("DELETE FROM companion_profiles WHERE persona_id = 'p-zhou'");
    run("UPDATE orders SET description = '改过' WHERE id = 'o-wang-4'");
    for (const t of [...V4_TABLES, 'orders'] as const) {
      expect(checksum({ [t]: store.dumpFixtureTables()[t] }), t).not.toBe(checksum({ [t]: fixtureV4()[t] }));
    }
    expect(resetToFixture(store, { actor: 'operator' })).toEqual({ fixtureVersion: 'fixture-v11', resetEpoch: 1 }); // M05 baseline (OD-M5-13) // M06 baseline (OD-M6-12) // M07 baseline (DV-5)
    expect(canonical(store.dumpFixtureTables())).toEqual(canonical(fixtureV10Core())); // M05 baseline (OD-M5-13) // M06 baseline (OD-M6-12)
    expect(foreignKeyViolations(store.db)).toEqual([]);
    expect(store.auditEvents().map((e) => e.operation)).toEqual(['order_created', 'demo_reset']);
  });

  it('a fault mid-reset changes nothing (all eleven tables)', () => {
    run("DELETE FROM companion_profiles WHERE persona_id = 'p-zhou'");
    const before = checksum(store.dumpFixtureTables());
    expect(() =>
      resetToFixture(store, {
        actor: 'operator',
        afterRestore: () => {
          throw new Error('injected fault');
        },
      }),
    ).toThrow(/injected fault/);
    expect(checksum(store.dumpFixtureTables())).toBe(before);
    expect(store.meta('reset_epoch')).toBe('0');
  });

  it('the M03 tables still match the frozen v3 rows plus exactly the v4 additions after reset', () => {
    resetToFixture(store, { actor: 'operator' });
    const dump = store.dumpFixtureTables();
    const added = v4AddedOrderRows();
    for (const t of V3_TABLES) {
      const extra = t === 'orders' ? added.orders : t === 'order_screenings' ? added.order_screenings : t === 'role_grants' ? fixtureV10Core().role_grants.slice(1) : [];
      expect(checksum({ [t]: dump[t] }), t).toBe(checksum({ [t]: [...fixtureV3()[t], ...extra] }));
    }
  });
});
