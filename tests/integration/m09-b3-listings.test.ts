// M09 Batch 3 (OD-M9-B3-T0, G1 and G2): the additive, read-only listing fields that the grant UI needs.
// G1: catalogue assets depicting a grantable recipient — the recipient herself (account side) and accountless
//     recipients (OPS) only; never a manager or a publisher; public projections unchanged.
// G2: the OPS publisher directory — active accounts with a member handle, moderators excluded, handle and
//     display name only; grant() still revalidates the publisher inside its transaction.
import { describe, expect, it } from 'vitest';
import { MEDIA_CATALOG } from '../../src/domain/media-catalog.ts';
import { makeBookingApp, restrict } from '../support/bookings-http.ts';
import { client } from '../support/client.ts';
import { as9, g, H, OPS_CTX, ops9 } from '../support/m09.ts';

const depicting = (r: string) =>
  MEDIA_CATALOG.filter((e) => e.subjects.includes(r))
    .map((e) => e.id)
    .sort();
type Rec = { id: string; relation?: string; assets?: { asset_id: string; kind: string; title: unknown }[] };
const ACCOUNT_ID_RE = /"p-[a-z-]+"|account_id/;

describe('G1: assets of grantable recipients', () => {
  it('the recipient herself sees exactly the catalogue assets depicting her, with id, kind and title only', async () => {
    const t = makeBookingApp();
    const body = (await g((await as9(t, 'p-wang')).c, '/api/media-authorizations')).body;
    const self = (body.recipients as Rec[]).find((r) => r.relation === 'self')!;
    expect(self.id).toBe('r-wang');
    expect(self.assets!.map((a) => a.asset_id).sort()).toEqual(depicting('r-wang'));
    for (const a of self.assets!) expect(Object.keys(a).sort()).toEqual(['asset_id', 'kind', 'title']);
    expect(depicting('r-wang').length).toBeGreaterThan(0);
  });

  it('a manager entry carries no assets; a publisher and an unrelated member get no recipient entries', async () => {
    const t = makeBookingApp();
    const li = (await g((await as9(t, 'p-li-daughter')).c, '/api/media-authorizations')).body;
    const managed = li.recipients as Rec[];
    expect(managed.length).toBeGreaterThan(0);
    for (const r of managed) {
      expect(r.relation).toBe('manager');
      expect(r).not.toHaveProperty('assets');
    }
    for (const p of ['p-chen', 'p-community', 'p-moderator']) {
      const b = (await g((await as9(t, p)).c, '/api/media-authorizations')).body;
      expect(b.recipients, p).toEqual([]);
      expect(JSON.stringify(b), p).not.toContain('"assets"');
    }
  });

  it('guests get 401 and no assets; public projections still use the neutral label for identifiable assets', async () => {
    const t = makeBookingApp();
    const guest = await g(client(t.app), '/api/media-authorizations');
    expect(guest.status).toBe(401);
    expect(JSON.stringify(guest.body)).not.toContain('assets');
    const feed = await g(client(t.app), '/api/community/feed');
    const titles = (feed.body.items as { media: { asset_id: string; title: unknown }[] }[]).flatMap((p) => p.media);
    const identifiable = titles.filter((m) => MEDIA_CATALOG.find((x) => x.id === m.asset_id)!.depicts_identifiable);
    expect(identifiable.length).toBeGreaterThan(0); // the seeded feed shows at least one depicting asset
    for (const m of identifiable) expect(m.title).not.toEqual(MEDIA_CATALOG.find((x) => x.id === m.asset_id)!.title);
  });

  it('OPS lists accountless recipients only, each with its depicting assets', async () => {
    const t = makeBookingApp();
    const list = (await g(await ops9(t), '/api/ops/media-authorizations')).body;
    const recs = list.recipients as Rec[];
    expect(recs.map((r) => r.id)).toEqual(['r-li']);
    expect(recs[0]!.assets!.map((a) => a.asset_id).sort()).toEqual(depicting('r-li'));
  });

  it('non-operators and operators acting as a persona are refused the OPS listing', async () => {
    const t = makeBookingApp();
    expect((await g(client(t.app), '/api/ops/media-authorizations')).status).toBe(403);
    const wang = await g((await as9(t, 'p-wang')).c, '/api/ops/media-authorizations'); // an operator session acting as a persona
    expect([wang.status, wang.body.error]).toEqual([409, 'context_requires_no_persona']);
    expect(wang.body).not.toHaveProperty('recipients');
    expect(wang.body).not.toHaveProperty('publishers');
  });
});

describe('G2: OPS publisher directory', () => {
  it('lists active member handles with display names only; moderators and restricted accounts are excluded; no account ids', async () => {
    const t = makeBookingApp();
    restrict(t, 'p-zhou');
    const list = (await g(await ops9(t), '/api/ops/media-authorizations')).body;
    const pubs = list.publishers as { handle: string; display_name: string }[];
    for (const p of pubs) expect(Object.keys(p).sort()).toEqual(['display_name', 'handle']);
    const handles = pubs.map((p) => p.handle);
    expect(handles).toContain(H['p-chen']);
    expect(handles).toContain(H['p-community']);
    expect(handles).not.toContain(H['p-moderator']);
    expect(handles).not.toContain(H['p-zhou']);
    expect(JSON.stringify(pubs)).not.toMatch(ACCOUNT_ID_RE);
  });

  it('every listed publisher passes grant(); the grant transaction still refuses an ineligible one', async () => {
    const t = makeBookingApp();
    const ops = await ops9(t);
    const pubs = (await g(ops, '/api/ops/media-authorizations')).body.publishers as { handle: string }[];
    const grant = (handle: string, n: number) =>
      ops.post('/api/ops/media-authorizations', {
        client_id: `00000000-0000-4000-8000-${n.toString(16).padStart(12, '0')}`,
        recipient_id: 'r-li',
        publisher_handle: handle,
        kinds: ['photo'],
        media_scope: 'all_depicting_at_grant',
        ...OPS_CTX,
      });
    expect(pubs.length).toBeGreaterThan(1);
    let n = 0;
    for (const p of pubs) {
      const r = await grant(p.handle, ++n);
      expect([200, 201, 409], p.handle).toContain(r.status); // 409 only for an existing active pair
      if (r.status === 409) expect(((await r.json()) as { error: string }).error).toBe('authorization_exists');
    }
    expect(((await (await grant(H['p-moderator']!, ++n)).json()) as { error: string }).error).toBe('publisher_not_eligible');
    restrict(t, 'p-community');
    expect(((await (await grant(H['p-community']!, ++n)).json()) as { error: string }).error).toBe('publisher_not_found');
  });

  it('the account-side listing has no publisher directory', async () => {
    const t = makeBookingApp();
    const b = (await g((await as9(t, 'p-wang')).c, '/api/media-authorizations')).body;
    expect(b).not.toHaveProperty('publishers');
  });
});
