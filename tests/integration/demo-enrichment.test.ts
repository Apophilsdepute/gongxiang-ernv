// AUTH-DEMO-POLISH: the demonstration enrichment layer (src/demo/enrich.ts), built on top of the unchanged
// presentation dataset in a temporary project root. Nothing here touches <project>/data or any owner installation.
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { CONVERSATIONS, NPCS, POSTS, REQUESTS } from '../../src/demo/content.ts';
import { enrichDemo, type EnrichmentSummary, NPC_ALIAS, npcId, provisionNpcs } from '../../src/demo/enrich.ts';
import { buildInto } from '../../src/presentation/cli.ts';
import { MARKER_FILE } from '../../src/presentation/dataset.ts';
import { createApp } from '../../src/server/app.ts';
import { presentationConfig } from '../../src/server/config.ts';
import { openStore, type Store } from '../../src/store/db.ts';

const roots: string[] = [];
afterAll(() => {
  for (const r of roots) rmSync(r, { recursive: true, force: true });
});

async function buildEnriched(): Promise<{ root: string; enrichment: EnrichmentSummary }> {
  const root = mkdtempSync(join(tmpdir(), 'gx-enrich-'));
  roots.push(root);
  let enrichment!: EnrichmentSummary;
  await buildInto(presentationConfig({}, root), undefined, undefined, async (store, cfg, passcode) => (enrichment = await enrichDemo(store, cfg, { passcode })));
  return { root, enrichment };
}

/** GET as an ordinary in-process session acting as `persona` (no operator). */
function viewer(store: Store, root: string, persona: string) {
  const { app, sessions } = createApp({ config: presentationConfig({}, root), store });
  const sid = sessions.create({ actingPersonaId: persona });
  return async (path: string) => {
    const r = await app.request(`http://localhost:8803${path}`, { headers: { cookie: `gx_sid=${sid}` } });
    return { status: r.status, body: (await r.json()) as Record<string, unknown> };
  };
}

describe('demo enrichment layer', () => {
  let a: { root: string; enrichment: EnrichmentSummary };

  it('populates the world through the API, within the target ranges', async () => {
    a = await buildEnriched();
    const e = a.enrichment;
    expect(e.npc_accounts).toBe(NPCS.length);
    expect(e.posts).toBe(POSTS.length);
    expect(e.open_requests).toBe(REQUESTS.length);
    expect(e.conversations).toBe(CONVERSATIONS.length);
    expect(e.wardrobe).not.toContain('chen:scarf'); // AUTH-DEMO-FINAL-POLISH: 小陈 keeps her earned points
    const store = openStore(join(a.root, 'data-presentation')); // reopens: integrity and every coherence check
    try {
      const n = (sql: string) => (store.db.prepare(sql).get() as { n: number }).n;
      const accounts = n("SELECT count(*) AS n FROM personas p WHERE kind = 'account' AND NOT EXISTS (SELECT 1 FROM role_grants g WHERE g.persona_id = p.id)");
      expect(accounts).toBeGreaterThanOrEqual(35);
      expect(accounts).toBeLessThanOrEqual(45);
      expect(n("SELECT count(*) AS n FROM companion_profiles WHERE listing_status = 'listed'")).toBeGreaterThanOrEqual(15);
      expect(n("SELECT count(*) AS n FROM community_posts WHERE status = 'visible'")).toBeGreaterThanOrEqual(50);
      expect(n('SELECT count(*) AS n FROM post_likes')).toBeGreaterThanOrEqual(200);
      expect(n('SELECT count(*) AS n FROM post_comments')).toBeGreaterThanOrEqual(100);
      expect(n("SELECT count(*) AS n FROM threads WHERE kind = 'social'")).toBeGreaterThanOrEqual(25);
      expect(n('SELECT count(*) AS n FROM messages')).toBeGreaterThanOrEqual(200);
      // Nothing held for review or refused: every NPC post and comment is visible.
      expect(n("SELECT count(*) AS n FROM community_posts WHERE author_account_id GLOB 'p-n-*' AND status <> 'visible'")).toBe(0);
      expect(n("SELECT count(*) AS n FROM post_comments WHERE author_account_id GLOB 'p-n-*' AND status <> 'visible'")).toBe(0);
    } finally {
      store.close();
    }
    const marker = JSON.parse(readFileSync(join(a.root, 'data-presentation', MARKER_FILE), 'utf8')) as { status: string; enrichment: EnrichmentSummary };
    expect(marker.status).toBe('complete');
    expect(marker.enrichment).toEqual(a.enrichment);
    // 小陈: a real spendable balance (earned, never set), the flower owned and worn, a level and growth from activity.
    const chen = await viewer(openStore(join(a.root, 'data-presentation')), a.root, 'p-chen')('/api/rewards/me');
    expect(chen.status).toBe(200);
    const balance = chen.body.balance as number;
    expect(balance).toBeGreaterThanOrEqual(250);
    expect(balance).toBeLessThanOrEqual(400);
    expect(chen.body.owned).toContain('flower');
    expect(chen.body.equipped).toMatchObject({ hand: 'flower' });
    expect(chen.body.level as number).toBeGreaterThanOrEqual(2);
  }, 120_000);

  it('gives NPCs no privilege, simulated verification only, and an internal alias that never shows their name', () => {
    const store = openStore(join(a.root, 'data-presentation'));
    try {
      const db = store.db;
      expect(db.prepare("SELECT count(*) AS n FROM role_grants WHERE persona_id GLOB 'p-n-*'").get()).toEqual({ n: 0 });
      const evidence = db.prepare("SELECT DISTINCT evidence_ref_mock AS e FROM mock_verifications WHERE persona_id GLOB 'p-n-*'").all() as { e: string }[];
      expect(evidence.map((r) => r.e)).toEqual(['demo-enrichment-simulated']);
      const origins = db.prepare("SELECT DISTINCT origin FROM manager_authorizations WHERE manager_account_id GLOB 'p-n-*'").all() as { origin: string }[];
      expect(origins.map((r) => r.origin)).toEqual(['demo_simulation']);
      const profiles = db.prepare("SELECT c.public_alias AS alias, p.display_name AS name FROM companion_profiles c JOIN personas p ON p.id = c.persona_id WHERE p.id GLOB 'p-n-*'").all() as {
        alias: string;
        name: string;
      }[];
      for (const p of profiles) {
        expect(p.alias).toBe(NPC_ALIAS);
        expect(p.alias.includes(p.name)).toBe(false);
      }
      // Ids are deterministic (a rebuild gives the same people the same ids).
      expect(db.prepare('SELECT display_name FROM personas WHERE id = ?').get(npcId('liuJg'))).toEqual({ display_name: '刘建国' });
      // Provisioning refuses to run twice.
      expect(() => provisionNpcs(store, new Date().toISOString())).toThrow(/already exist/);
    } finally {
      store.close();
    }
  });

  it('fills discovery: list, area counts and filters agree, before and after a restart', async () => {
    for (const round of [1, 2]) {
      const store = openStore(join(a.root, 'data-presentation')); // round 2 = a fresh process-equivalent reopen
      try {
        const get = viewer(store, a.root, 'p-chen');
        const all = await get('/api/discover/orders');
        expect(all.status, `round ${round}`).toBe(200);
        const total = all.body.total as number;
        const areas = all.body.areas as { area_code: string; count: number }[];
        expect(total).toBeGreaterThanOrEqual(20);
        expect(areas.reduce((s, x) => s + x.count, 0)).toBe(total);
        const haidian = areas.find((x) => x.area_code === 'bj-haidian')!.count;
        expect(haidian).toBeGreaterThanOrEqual(8);
        for (const x of areas) expect((await get(`/api/discover/orders?area=${x.area_code}`)).body.total).toBe(x.count);
        // Companions: every listed profile, by display name (the internal alias is never projected).
        const comp = await viewer(store, a.root, 'p-wang')('/api/companions');
        expect((comp.body.items as unknown[]).length).toBeGreaterThanOrEqual(15);
        expect(JSON.stringify(comp.body)).not.toContain(NPC_ALIAS);
      } finally {
        store.close();
      }
    }
  });

  it('gives the principal personas conversations and pending requests, and NPCs never act after the build', async () => {
    const store = openStore(join(a.root, 'data-presentation'));
    try {
      for (const p of ['p-wang', 'p-li-daughter', 'p-chen', 'p-zhou', 'p-community']) {
        const inbox = await viewer(store, a.root, p)('/api/messages/inbox');
        expect((inbox.body.conversations as unknown[]).length, p).toBeGreaterThanOrEqual(2);
      }
      const before = (store.db.prepare('SELECT count(*) AS n FROM messages').get() as { n: number }).n;
      await viewer(store, a.root, 'p-chen')('/api/messages/inbox');
      expect((store.db.prepare('SELECT count(*) AS n FROM messages').get() as { n: number }).n).toBe(before);
    } finally {
      store.close();
    }
  });
});
