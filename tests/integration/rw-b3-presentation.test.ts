// RW-B3 (AUTH-RW-B3; EXT-003; docs/engineering/RW_B3_T0.md §5): the presentation-dataset builder. Every build runs in
// a temporary project root of its own; nothing here touches <project>/data, the browser-test database or any
// installation of the owner.
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { checksum } from '../../src/domain/checksum.ts';
import { buildInto } from '../../src/presentation/cli.ts';
import { type DatasetSummary, MARKER_FILE, MARKER_KIND, firstMondayAfter, type Send } from '../../src/presentation/dataset.ts';
import { createApp } from '../../src/server/app.ts';
import { loadConfig, presentationConfig } from '../../src/server/config.ts';
import { openStore, type Store } from '../../src/store/db.ts';
import { makeTestApp, TEST_PASSCODE } from '../support/app.ts';
import { client } from '../support/client.ts';

const roots: string[] = [];
const newRoot = () => {
  const r = mkdtempSync(join(tmpdir(), 'gx-rwb3-'));
  roots.push(r);
  return r;
};
afterAll(() => {
  for (const r of roots) rmSync(r, { recursive: true, force: true });
});

/** Every managed table's rows (the accepted dumps reset verifies), as one checksum. */
const allTables = (store: Store) =>
  checksum({ ...store.dumpFixtureTables(), ...store.dumpM07Tables(), ...store.dumpM08Tables(), ...store.dumpM09Tables(), ...store.dumpM10Tables(), ...store.dumpM11Tables() } as Parameters<typeof checksum>[0]);

/** The outcomes the scenario script produces (RW_B3_REPORT.md §2). Dates and opaque ids are not part of them. */
const EXPECTED_PERSONAS = {
  'p-wang': { balance: 22, growth: 272, level: 1, journal: { comment: 4, first_post: 1, first_settled: 1, milestone: 1, post: 1, settled: 4, shop_coupon: 1, week: 2 }, coupons: ['500:available'], owned: [], equipped: {}, goal: null, badge_visible: true },
  'p-li-daughter': { balance: 19, growth: 269, level: 1, journal: { comment: 3, first_post: 1, first_settled: 1, milestone: 1, post: 1, settled: 4, shop_coupon: 1, week: 2 }, coupons: ['500:available'], owned: [], equipped: {}, goal: null, badge_visible: true },
  'p-chen': { balance: 272, growth: 472, level: 1, journal: { comment: 4, first_post: 1, first_settled: 1, milestone: 2, post: 1, settled: 9, shop_cosmetic: 1, week: 2 }, coupons: [], owned: ['flower'], equipped: { hand: 'flower' }, goal: 'shell', badge_visible: true },
  'p-zhou': { balance: 86, growth: 86, level: 1, journal: { comment: 2, first_post: 1, post: 1, week: 2 }, coupons: [], owned: [], equipped: {}, goal: null, badge_visible: false },
  'p-community': { balance: 76, growth: 76, level: 1, journal: { comment: 2, first_post: 1, week: 2 }, coupons: [], owned: [], equipped: {}, goal: null, badge_visible: true },
};

describe('RW-B3 presentation dataset', () => {
  let rootA: string;
  let first: DatasetSummary;

  it('builds only into <root>/data-presentation, through the API, with the recorded outcomes', async () => {
    rootA = newRoot();
    first = await buildInto(presentationConfig({}, rootA));
    expect(existsSync(join(rootA, 'data')), 'the ordinary data directory is never created').toBe(false);
    expect(readdirSync(rootA)).toEqual(['data-presentation']);
    expect(first.fixture_version).toBe('fixture-v11');
    expect({ visits: first.visits_completed, posts: first.posts, comments: first.comments, likes: first.likes }).toEqual({ visits: 10, posts: 9, comments: 15, likes: 3 });
    expect(first.personas).toEqual(EXPECTED_PERSONAS);
    const marker = JSON.parse(readFileSync(join(rootA, 'data-presentation', MARKER_FILE), 'utf8')) as { kind: string; status: string; summary: DatasetSummary };
    expect(marker.kind).toBe(MARKER_KIND);
    expect(marker.status).toBe('complete');
    expect(marker.summary).toEqual(first);
  }, 60_000);

  it('is coherent: the database reopens (integrity and every coherence check), visits settled, rewards earned not seeded', () => {
    const store = openStore(join(rootA, 'data-presentation')); // refuses to open on any integrity or coherence problem
    try {
      const db = store.db;
      const n = (sql: string) => (db.prepare(sql).get() as { n: number }).n;
      expect(n("SELECT count(*) AS n FROM visit_settlements WHERE outcome = 'payout' AND basis = 'requester_confirmed'")).toBe(10);
      expect(n('SELECT count(*) AS n FROM visit_settlements')).toBe(10);
      expect(n("SELECT count(*) AS n FROM mock_payouts WHERE amount_fen > 0")).toBe(10);
      // Every journal row is an earn from a real source row past the activation mark, or a spend of a real purchase.
      const rows = db.prepare('SELECT * FROM rw_journal ORDER BY seq').all() as { account_id: string; entry_type: string; source_kind: string; source_ref: string; points: number; growth: number }[];
      for (const j of rows) {
        if (j.source_kind === 'first_settled' || j.source_kind === 'settled') {
          const [booking, role] = j.source_ref.split(':');
          expect(['requester', 'companion']).toContain(role);
          expect(n(`SELECT count(*) AS n FROM visit_settlements s JOIN bookings b ON b.id = s.booking_id WHERE s.booking_id = '${booking}' AND s.outcome = 'payout' AND b.${role}_account_id = '${j.account_id}'`)).toBe(1);
        }
        else if (j.source_kind === 'first_post' || j.source_kind === 'post') expect(n(`SELECT count(*) AS n FROM community_posts WHERE id = '${j.source_ref}' AND author_account_id = '${j.account_id}'`)).toBe(1);
        else if (j.source_kind === 'comment') expect(n(`SELECT count(*) AS n FROM post_comments WHERE id = '${j.source_ref}' AND author_account_id = '${j.account_id}'`)).toBe(1);
        else if (j.source_kind === 'shop_coupon') expect(n(`SELECT count(*) AS n FROM rw_coupons WHERE id = '${j.source_ref}' AND owner_account_id = '${j.account_id}'`)).toBe(1);
        else if (j.source_kind === 'shop_cosmetic') expect(n(`SELECT count(*) AS n FROM rw_entitlements WHERE id = '${j.source_ref}' AND owner_account_id = '${j.account_id}'`)).toBe(1);
        else expect(['week', 'milestone']).toContain(j.source_kind);
        expect(j.entry_type).toBe(j.source_kind.startsWith('shop_') ? 'spend' : 'earn');
      }
      for (const [account, p] of Object.entries(EXPECTED_PERSONAS)) {
        const mine = rows.filter((j) => j.account_id === account);
        expect(mine.reduce((s, j) => s + j.points, 0)).toBe(p.balance);
        expect(mine.filter((j) => j.entry_type === 'earn').reduce((s, j) => s + j.growth, 0)).toBe(p.growth);
      }
      // No account outside the seeded personas (EXT-002 is not authorized).
      expect(n("SELECT count(DISTINCT account_id) AS n FROM rw_journal WHERE account_id NOT IN ('p-wang','p-li-daughter','p-chen','p-zhou','p-community')")).toBe(0);
    } finally {
      store.close();
    }
  });

  it('keeps every safeguard: a purchase beyond the balance is refused and changes nothing', async () => {
    const config = { ...presentationConfig({ PORT: '8787' }, rootA), demoMode: true, operatorPasscode: TEST_PASSCODE };
    const store = openStore(config.dataDir);
    try {
      const { app } = createApp({ config, store });
      const c = client(app);
      expect((await c.post('/api/ops/login', { passcode: TEST_PASSCODE })).status).toBe(200);
      expect((await c.post('/api/ops/switch', { personaId: 'p-wang' })).status).toBe(200);
      const generation = (await c.get('/api/session')).headers.get('x-session-generation')!;
      const viewer = ((await (await c.get('/api/messages/summary')).json()) as { viewer: string }).viewer;
      const before = allTables(store);
      const r = await c.post('/api/rewards/shop', { expected_viewer: viewer, client_id: '6f1c2b3a-4d5e-4f60-8a7b-9c0d1e2f3a4b', item: 'coupon_5000' }, { headers: { 'x-expected-generation': generation } });
      expect(r.status).toBe(409);
      expect(((await r.json()) as { error: string }).error).toBe('insufficient_points');
      expect(allTables(store)).toBe(before);
    } finally {
      store.close();
    }
  });

  it('is repeatable: a second build in another root gives the identical summary', async () => {
    const second = await buildInto(presentationConfig({}, newRoot()));
    expect(second).toEqual(first);
  }, 60_000);

  it('rebuilds in place through the OPS reset first, with the same outcome', async () => {
    const again = await buildInto(presentationConfig({}, rootA));
    expect(again).toEqual(first);
  }, 60_000);

  it('the ordinary OPS reset returns the presentation database to the fixture-v11 contents', async () => {
    const config = { ...presentationConfig({ PORT: '8787' }, rootA), demoMode: true, operatorPasscode: TEST_PASSCODE };
    const store = openStore(config.dataDir);
    const freshRoot = newRoot();
    const fresh = openStore(join(freshRoot, 'fresh'));
    try {
      const { app } = createApp({ config, store });
      const c = client(app);
      expect((await c.post('/api/ops/login', { passcode: TEST_PASSCODE })).status).toBe(200);
      expect(allTables(store)).not.toBe(allTables(fresh));
      const token = ((await (await c.post('/api/ops/reset-intent', {})).json()) as { token: string }).token;
      expect((await c.post('/api/ops/reset', { token, confirmText: '重置' })).status).toBe(200);
      expect(allTables(store)).toBe(allTables(fresh));
      const clock = (await (await c.get('/api/ops/clock')).json()) as { offset_ms: number; high_water_ms: number };
      expect([clock.offset_ms, clock.high_water_ms]).toEqual([0, 0]);
    } finally {
      store.close();
      fresh.close();
    }
  });

  it('refuses a non-empty directory it did not create, and an ordinary configuration; nothing is changed', async () => {
    const root = newRoot();
    const dir = join(root, 'data-presentation');
    mkdirSync(dir);
    writeFileSync(join(dir, 'unrelated.txt'), 'keep me');
    await expect(buildInto(presentationConfig({}, root))).rejects.toThrow(/Refusing to build/);
    expect(readdirSync(dir)).toEqual(['unrelated.txt']);
    const plain = newRoot();
    await expect(buildInto(loadConfig({}, plain))).rejects.toThrow(/not a presentation configuration/);
    expect(readdirSync(plain)).toEqual([]);
  });

  it('a build that fails part-way leaves a "building" marker, and the next build of that directory succeeds', async () => {
    const root = newRoot();
    const config = presentationConfig({}, root);
    const dir = join(root, 'data-presentation');
    let checkIns = 0;
    const refuseThirdCheckIn = (send: Send): Send => (url, init) =>
      url.endsWith('/visit/check-in') && ++checkIns === 3 ? new Response(JSON.stringify({ error: 'injected' }), { status: 500 }) : send(url, init);
    await expect(buildInto(config, undefined, refuseThirdCheckIn)).rejects.toThrow(/visit 3 .*check-in: HTTP 500/);
    expect((JSON.parse(readFileSync(join(dir, MARKER_FILE), 'utf8')) as { status: string }).status).toBe('building');
    const again = await buildInto(config);
    expect(again).toEqual(first);
    expect((JSON.parse(readFileSync(join(dir, MARKER_FILE), 'utf8')) as { status: string }).status).toBe('complete');
  }, 60_000);

  it('the builder holds no database handle: it imports nothing from the store or node:sqlite', () => {
    const src = readFileSync(new URL('../../src/presentation/dataset.ts', import.meta.url), 'utf8');
    const imports = [...src.matchAll(/^import .* from '([^']+)';$/gm)].map((m) => m[1]);
    expect(imports.sort()).toEqual(['node:crypto', 'node:fs', 'node:path']);
  });

  it('weeks start on the first Monday after the build time (Beijing)', () => {
    expect(firstMondayAfter('2026-12-06T10:00:00.000Z')).toBe('2026-12-07'); // Sunday 18:00 Beijing
    expect(firstMondayAfter('2026-12-06T17:00:00.000Z')).toBe('2026-12-14'); // Monday 01:00 Beijing
    expect(firstMondayAfter('2026-12-09T03:00:00.000Z')).toBe('2026-12-14');
  });
});

describe('RW-B3 /api/demo-info (labels only)', () => {
  it('is false on the ordinary server and true only in the presentation configuration', async () => {
    const t = makeTestApp();
    try {
      const c = client(t.app);
      expect(await (await c.get('/api/demo-info')).json()).toEqual({ presentation_dataset: false });
    } finally {
      t.cleanup();
    }
    const root = newRoot();
    const config = presentationConfig({}, root);
    expect(config.dataDir).toBe(join(root, 'data-presentation'));
    expect(config.port).toBe(8803);
    expect(config.host).toBe('127.0.0.1');
    const store = openStore(config.dataDir);
    try {
      const { app } = createApp({ config, store });
      const r = await app.request('http://localhost:8803/api/demo-info');
      expect(await r.json()).toEqual({ presentation_dataset: true });
    } finally {
      store.close();
    }
  });
});
