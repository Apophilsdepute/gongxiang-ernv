// M02 T4: persona-facing APIs — /api/me additions, /api/me/recipients, /api/recipients/:id
// (PR-001, 002, 011, 012, 022, 023, 029, 030, 035; P-04, P-15; AT-18; invariants I1–I8).
import { afterEach, describe, expect, it } from 'vitest';
import { fixtureV2 } from '../../src/domain/fixture.ts';
import { canReadRecipient } from '../../src/domain/recipients.ts';
import { makeTestApp, TEST_PASSCODE } from '../support/app.ts';
import { client } from '../support/client.ts';

let t: ReturnType<typeof makeTestApp>;
afterEach(() => t?.cleanup());

const LATER = '2026-11-18T09:00:00.000Z';
const ACCOUNTS = fixtureV2().personas.filter((p) => p.kind === 'account').map((p) => p.id);
const RECIPIENTS = fixtureV2().recipient_profiles.map((r) => r.id);

async function actingAs(personaId: string) {
  const c = client(t.app);
  expect((await c.post('/api/ops/login', { passcode: TEST_PASSCODE })).status).toBe(200);
  expect((await c.post('/api/ops/switch', { personaId })).status).toBe(200);
  return c;
}
const json = async (res: Response) => ({ status: res.status, body: await res.json() });
const setIdentity = (personaId: string, result: 'passed' | 'pending') =>
  t.store.setCheck({ personaId, checkType: 'identity', result, decidedAt: LATER, evidenceRef: 'mock-ev-test' });
const restrict = (personaId: string, status: 'active' | 'restricted' = 'restricted') =>
  t.store.setAccountStatus({ personaId, status, reasonCode: status === 'restricted' ? 'simulated_risk' : null, since: LATER });

describe('GET /api/me: server-derived verification and capabilities', () => {
  it('returns statuses and capabilities for 小陈, never evidence references', async () => {
    t = makeTestApp();
    const c = await actingAs('p-chen');
    const res = await c.get('/api/me');
    const text = await res.clone().text();
    expect(await res.json()).toMatchObject({
      id: 'p-chen',
      status: 'active',
      verification: { phone: 'passed', identity: 'passed', student: 'passed', orientation: 'passed' },
      capabilities: { social: true, requester: true, companion: true },
    });
    expect(text).not.toMatch(/mock-ev|evidence/);
  });

  it("shows 'none' for checks that were never recorded (小林: social only)", async () => {
    t = makeTestApp();
    const c = await actingAs('p-community');
    expect(await (await c.get('/api/me')).json()).toMatchObject({
      verification: { phone: 'none', identity: 'none', student: 'none', orientation: 'none' },
      capabilities: { social: true, requester: false, companion: false },
    });
  });

  it('reflects a restriction or lost check on the very next request (I4)', async () => {
    t = makeTestApp();
    const c = await actingAs('p-chen');
    t.store.setCheck({ personaId: 'p-chen', checkType: 'orientation', result: 'pending', decidedAt: LATER, evidenceRef: 'x' });
    expect((await (await c.get('/api/me')).json()).capabilities.companion).toBe(false);
    restrict('p-chen');
    expect(await (await c.get('/api/me')).json()).toMatchObject({
      status: 'restricted',
      capabilities: { social: true, requester: false, companion: false },
    });
  });

  it('lets a restricted account still edit its own bio (N2)', async () => {
    t = makeTestApp();
    const c = await actingAs('p-chen');
    restrict('p-chen');
    expect((await c.req('PATCH', '/api/me/bio', { body: { bio: '受限也能改简介' } })).status).toBe(200);
  });
});

describe('account-only session principals (I7)', () => {
  it('a session forced onto the recipient-only record 李奶奶 gets 401 everywhere', async () => {
    t = makeTestApp();
    const c = await actingAs('p-wang');
    t.sessions.get(c.sid)!.actingPersonaId = 'p-li-recipient';
    for (const path of ['/api/me', '/api/me/recipients', '/api/recipients/r-li', '/api/recipients/r-wang']) {
      expect((await c.get(path)).status, path).toBe(401);
    }
    expect((await c.req('PATCH', '/api/me/bio', { body: { bio: 'x' } })).status).toBe(401);
    expect(t.store.getPersona('p-li-recipient')?.bio).toBe(fixtureV2().personas[1]!.bio);
  });

  it('a guest gets 401 on every persona route', async () => {
    t = makeTestApp();
    const c = client(t.app);
    for (const path of ['/api/me', '/api/me/recipients', '/api/recipients/r-li']) {
      expect(await json(await c.get(path)), path).toEqual({ status: 401, body: { error: 'no_persona' } });
    }
  });
});

describe('recipient list and detail', () => {
  it('李女士 sees 李奶奶 as the seeded active manager', async () => {
    t = makeTestApp();
    const c = await actingAs('p-li-daughter');
    expect(await json(await c.get('/api/me/recipients'))).toEqual({
      status: 200,
      body: [
        {
          id: 'r-li',
          display_name: '李奶奶',
          has_account: false,
          relation: 'manager',
          can_act: true,
          authorization_label: 'fixture_seed',
        },
      ],
    });
    expect(await json(await c.get('/api/recipients/r-li'))).toEqual({
      status: 200,
      body: {
        id: 'r-li',
        display_name: '李奶奶',
        has_account: false,
        approx_area: '北京',
        relation: 'manager',
        can_act: true,
        manager_display_name: '李女士',
        authorization_label: 'fixture_seed',
      },
    });
  });

  it('王阿姨 sees her own recipient profile (self)', async () => {
    t = makeTestApp();
    const c = await actingAs('p-wang');
    expect((await json(await c.get('/api/me/recipients'))).body).toEqual([
      { id: 'r-wang', display_name: '王阿姨', has_account: true, relation: 'self', can_act: true, authorization_label: 'self' },
    ]);
    expect((await json(await c.get('/api/recipients/r-wang'))).body).toMatchObject({
      relation: 'self',
      manager_display_name: null,
      authorization_label: 'self',
    });
  });

  it('denies unrelated recipients with a 404 byte-identical to a nonexistent id (P-04, I6)', async () => {
    t = makeTestApp();
    const c = await actingAs('p-li-daughter');
    const unrelated = await c.get('/api/recipients/r-wang');
    const missing = await c.get('/api/recipients/r-does-not-exist');
    expect(unrelated.status).toBe(404);
    expect(missing.status).toBe(404);
    expect(await unrelated.text()).toBe(await missing.text());
    expect([...unrelated.headers.entries()].filter(([k]) => k !== 'date')).toEqual(
      [...missing.headers.entries()].filter(([k]) => k !== 'date'),
    );
  });

  it('gives companions and community members no recipients at all', async () => {
    t = makeTestApp();
    for (const id of ['p-chen', 'p-zhou', 'p-community', 'p-moderator']) {
      const c = await actingAs(id);
      expect((await json(await c.get('/api/me/recipients'))).body, id).toEqual([]);
      expect((await c.get('/api/recipients/r-li')).status, id).toBe(404);
      expect((await c.get('/api/recipients/r-wang')).status, id).toBe(404);
    }
  });
});

describe('immediate denial after eligibility loss, restriction or revocation (I1, AT-18)', () => {
  const variants: [string, () => void, () => void][] = [
    ['identity set to pending', () => setIdentity('p-li-daughter', 'pending'), () => setIdentity('p-li-daughter', 'passed')],
    ['restricted', () => restrict('p-li-daughter'), () => restrict('p-li-daughter', 'active')],
  ];
  for (const [label, lose, restore] of variants) {
    it(`李女士 ${label}: r-li disappears and returns 404; restored → 200`, async () => {
      t = makeTestApp();
      const c = await actingAs('p-li-daughter');
      expect((await c.get('/api/recipients/r-li')).status).toBe(200);
      lose();
      expect((await c.get('/api/recipients/r-li')).status).toBe(404);
      expect((await json(await c.get('/api/me/recipients'))).body).toEqual([]);
      restore();
      expect((await c.get('/api/recipients/r-li')).status).toBe(200);
    });
  }

  it('revoking the authorization removes access on the next request', async () => {
    t = makeTestApp();
    const c = await actingAs('p-li-daughter');
    expect((await c.get('/api/recipients/r-li')).status).toBe(200);
    t.store.setManagerAuthStatus('ma-li-1', 'revoked', LATER);
    expect((await c.get('/api/recipients/r-li')).status).toBe(404);
    expect((await json(await c.get('/api/me/recipients'))).body).toEqual([]);
  });

  for (const [label, lose] of [
    ['identity pending', () => setIdentity('p-wang', 'pending')],
    ['restricted', () => restrict('p-wang')],
  ] as const) {
    it(`王阿姨 ${label}: still reads her own profile, but can_act is false (I2, N1)`, async () => {
      t = makeTestApp();
      const c = await actingAs('p-wang');
      lose();
      expect((await json(await c.get('/api/recipients/r-wang'))).body).toMatchObject({ relation: 'self', can_act: false });
      expect((await json(await c.get('/api/me/recipients'))).body).toMatchObject([{ id: 'r-wang', can_act: false }]);
    });
  }
});

describe('role and persona spoofing is ignored (P-15, I5)', () => {
  const forged = {
    headers: { 'x-role': 'manager', 'x-persona-id': 'p-li-daughter', 'x-capabilities': 'requester,companion' },
    cookie: 'role=manager; personaId=p-li-daughter; capabilities=companion',
  };
  it('forged query, headers and cookies do not change any persona response', async () => {
    t = makeTestApp();
    const c = await actingAs('p-chen');
    for (const path of ['/api/me', '/api/me/recipients', '/api/recipients/r-li']) {
      const plain = await c.get(path);
      const spoofed = await c.get(`${path}?role=manager&personaId=p-li-daughter&relation=manager`, forged);
      expect(spoofed.status, path).toBe(plain.status);
      expect(await spoofed.text(), path).toBe(await plain.text());
    }
  });

  it('a forged bio body cannot target another persona', async () => {
    t = makeTestApp();
    const c = await actingAs('p-chen');
    const res = await c.req('PATCH', '/api/me/bio', { body: { bio: '只改自己的', personaId: 'p-li-daughter', id: 'p-wang' } });
    expect(res.status).toBe(200);
    expect(t.store.getPersona('p-chen')?.bio).toBe('只改自己的');
    expect(t.store.getPersona('p-li-daughter')?.bio).toBe(fixtureV2().personas[2]!.bio);
  });
});

describe('route results equal the domain rule in every state (I8)', () => {
  const states: [string, () => void][] = [
    ['baseline', () => {}],
    ['李女士 identity pending', () => setIdentity('p-li-daughter', 'pending')],
    ['李女士 restricted', () => restrict('p-li-daughter')],
    ['王阿姨 restricted', () => restrict('p-wang')],
    ['ma-li-1 revoked', () => t.store.setManagerAuthStatus('ma-li-1', 'revoked', LATER)],
  ];
  for (const [label, apply] of states) {
    it(label, async () => {
      t = makeTestApp();
      apply();
      for (const id of ACCOUNTS) {
        const c = await actingAs(id);
        const listed = ((await (await c.get('/api/me/recipients')).json()) as { id: string }[]).map((r) => r.id);
        for (const rid of RECIPIENTS) {
          const expected = canReadRecipient(t.store.getAccountState(id)!, t.store.getRecipient(rid)!, t.store.listManagerAuths());
          expect((await c.get(`/api/recipients/${rid}`)).status, `${id} → ${rid}`).toBe(expected ? 200 : 404);
          expect(listed.includes(rid), `${id} lists ${rid}`).toBe(expected);
        }
      }
    });
  }
});
