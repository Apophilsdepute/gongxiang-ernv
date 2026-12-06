// RW-B2 (AUTH-RW-B2): browser-test helpers. PRECONDITIONS (posts, comments, the demo clock) use the accepted HTTP
// APIs, as the M07–M10 browser tests do; every rewards behaviour under test is driven through the real UI.
// Points are earned only through the accepted RW-B1 schedule (no test-only grant exists): one post (first_post 30
// + week 20), then one comment on a different member's post in each later Beijing week (comment 3 + week 20).
// The community rate limits use the real clock, so each test stays within 3 posts and 10 comments per account.
// Throwaway e2e server and database only; every test starts from the reset baseline (fixtures.ts).
import { randomUUID } from 'node:crypto';
import { expect, operatorApi } from './fixtures.ts';
import { m8Api } from './m08-support.ts';

export const rwApi = m8Api;
/** The earner: 小周 has no visible post of his own in the fixture, so every seeded visible post is someone else's. */
export const EARNER = 'p-zhou';

async function advanceDays(baseURL: string, days: number) {
  const op = await operatorApi(baseURL);
  for (let i = 0; i < days; i++) expect((await op.post('/api/ops/clock', { data: { advance: '1d' } })).status()).toBe(200);
  await op.dispose();
}
export const advanceWeeks = (baseURL: string, weeks: number) => advanceDays(baseURL, 7 * weeks);
export { advanceDays };

/** Visible posts by members other than `persona` (enough for one comment per week). */
async function othersPosts(baseURL: string, persona: string, need: number): Promise<string[]> {
  const me = await rwApi(baseURL, persona);
  const viewer = ((await me.get('/api/messages/summary')).body as { viewer: string }).viewer;
  const list = async () =>
    ((await me.get('/api/community/feed')).body.items as { id: string; author: { handle: string } }[]).filter((p) => p.author.handle !== viewer).map((p) => p.id);
  let ids = await list();
  for (const helper of ['p-wang', 'p-community', 'p-chen']) {
    if (ids.length >= need) break;
    const h = await rwApi(baseURL, helper);
    for (let i = 0; i < 3 && ids.length + i < need; i++) {
      const r = await h.post('/api/community/posts', { client_id: randomUUID(), body: `${helper}的社区分享第${i + 1}篇：今天天气很好（虚构）`, media: [] });
      expect(r.status, JSON.stringify(r.body)).toBe(201);
    }
    await h.dispose();
    ids = await list();
  }
  await me.dispose();
  expect(ids.length).toBeGreaterThanOrEqual(need);
  return ids.slice(0, need);
}

/**
 * `persona` earns through the accepted schedule: a first post (30 + week 20 = 50), then `weeks` later weeks with one
 * comment each (3 + week 20 = 23). Returns the expected balance (the server is the authority; the test checks it).
 */
export async function earn(baseURL: string, persona: string, weeks: number): Promise<number> {
  expect(weeks).toBeLessThanOrEqual(10);
  const posts = await othersPosts(baseURL, persona, weeks);
  const me = await rwApi(baseURL, persona);
  const p = await me.post('/api/community/posts', { client_id: randomUUID(), body: '第一次在社区分享：周末去公园散步了（虚构）', media: [] });
  expect(p.status, JSON.stringify(p.body)).toBe(201);
  for (let w = 0; w < weeks; w++) {
    await advanceWeeks(baseURL, 1);
    const c = await me.post(`/api/community/posts/${posts[w]}/comments`, { client_id: randomUUID(), body: `第${w + 1}周的留言：写得真好（虚构）` });
    expect(c.status, JSON.stringify(c.body)).toBe(201);
  }
  await me.dispose();
  return 50 + 23 * weeks;
}
