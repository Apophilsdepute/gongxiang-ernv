// AUTH-AUDIENCE-MVP: the audience instance (temporary fictional visitor accounts). Server-enforced isolation,
// privilege exclusion, provisioning, admission, limits and presenter-configuration invariance.
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { RESERVED_NAMES, proposeCandidate } from '../../src/domain/audience-names.ts';
import { createApp } from '../../src/server/app.ts';
import { audienceConfig, loadConfig, presentationConfig } from '../../src/server/config.ts';
import { Bucket } from '../../src/server/routes/audience.ts';
import { countVisitors, provisionVisitor, setAdmission } from '../../src/store/audience.ts';
import { loadProfile } from '../../src/store/proposals.ts';
import { openStore } from '../../src/store/db.ts';

const ORIGIN = 'https://demo.example.test';
const cleanups: (() => void)[] = [];
afterEach(() => {
  while (cleanups.length) cleanups.pop()!();
});

function makeAudience(env: Record<string, string> = {}, open = true) {
  const root = mkdtempSync(join(tmpdir(), 'gx-aud-'));
  const config = audienceConfig({ AUDIENCE_ORIGIN: ORIGIN, AUDIENCE_EVENT_CODE: 'class-1217', ...env }, root);
  const store = openStore(config.dataDir);
  if (open) setAdmission(store, 'open');
  const { app } = createApp({ config, store });
  const cleanup = () => {
    try {
      store.close();
    } catch {
      /* already closed */
    }
    rmSync(root, { recursive: true, force: true });
  };
  cleanups.push(cleanup);
  return { app, store, config, root };
}

type App = ReturnType<typeof makeAudience>['app'];
function visitor(app: App, host = 'demo.example.test') {
  let sid: string | undefined;
  const send = async (method: string, path: string, body?: unknown, extra: Record<string, string> = {}) => {
    const h: Record<string, string> = { host, ...extra };
    if (method !== 'GET') {
      h['content-type'] = 'application/json';
      h.origin ??= ORIGIN;
      if (extra.origin) h.origin = extra.origin;
    }
    if (sid) h.cookie = `gx_sid=${sid}`;
    const res = await app.request(`http://${host}${path}`, { method, headers: h, body: body === undefined ? undefined : JSON.stringify(body) });
    for (const s of res.headers.getSetCookie()) {
      const m = s.match(/^gx_sid=([^;]*)/);
      if (m) sid = m[1];
    }
    const text = await res.text();
    return { status: res.status, body: (text ? JSON.parse(text) : {}) as Record<string, any>, headers: res.headers };
  };
  return {
    send,
    async join(role: 'student' | 'family' | 'elder', eventCode = 'class-1217') {
      const cand = await send('GET', `/api/audience/candidate?role=${role}`);
      expect(cand.status).toBe(200);
      const j = await send('POST', '/api/audience/join', { candidate: cand.body.candidate, eventCode });
      return { cand, j };
    },
  };
}

describe('audience configuration', () => {
  it('uses its own directory and port, never operator mode, and refuses DEMO_MODE=1', () => {
    const c = audienceConfig({ AUDIENCE_ORIGIN: ORIGIN }, '/proj');
    expect(c.dataDir).toBe(join('/proj', 'data-audience'));
    expect(c.port).toBe(8810);
    expect(c.demoMode).toBe(false);
    expect(c.host).toBe('127.0.0.1');
    expect(() => audienceConfig({ DEMO_MODE: '1', AUDIENCE_ORIGIN: ORIGIN }, '/proj')).toThrow(/DEMO_MODE/);
    expect(() => audienceConfig({ AUDIENCE_ORIGIN: 'http://demo.example.test' }, '/proj')).toThrow(/https/);
    expect(() => audienceConfig({ AUDIENCE_ORIGIN: `${ORIGIN}/` }, '/proj')).toThrow(/exact/);
  });
  it('leaves the presenter configurations unchanged', () => {
    const l = loadConfig({}, '/proj');
    const p = presentationConfig({}, '/proj');
    expect(l.audience).toBeUndefined();
    expect(p.audience).toBeUndefined();
    expect(p.dataDir).toBe(join('/proj', 'data-presentation'));
    expect(p.port).toBe(8803);
  });
});

describe('audience access control (server-enforced)', () => {
  it('serves no operator or moderator routes, even to a joined visitor', async () => {
    const { app } = makeAudience();
    const v = visitor(app);
    expect((await v.join('student')).j.status).toBe(201);
    for (const path of ['/api/ops/state', '/api/ops/clock', '/api/mod/queue', '/api/mod/community/queue', '/api/mod/enforcement', '/api/mod/message-reports', '/api/mod/reviews', '/api/mod/appeals']) {
      expect((await v.send('GET', path)).status, path).toBe(404);
    }
    expect((await v.send('POST', '/api/ops/login', { passcode: 'x'.repeat(20) })).status).toBe(404);
    expect((await v.send('POST', '/api/ops/switch', { personaId: 'p-wang' })).status).toBe(404);
    expect((await v.send('POST', '/api/ops/reset-intent', {})).status).toBe(404);
  });

  it('refuses every data route before joining', async () => {
    const { app } = makeAudience();
    const v = visitor(app);
    for (const path of ['/api/me', '/api/community/feed', '/api/messages/summary', '/api/discover/orders', '/api/companions', '/api/rewards/overview', '/api/orders']) {
      const r = await v.send('GET', path);
      expect(r.status, path).toBe(401);
      expect(r.body.error).toBe('audience_join_required');
    }
    expect((await v.send('GET', '/api/session')).body).toMatchObject({ operator: false, actingPersonaId: null, audience: true });
    expect((await v.send('GET', '/api/audience/status')).body).toMatchObject({ admission: 'open', joined: false, eventCodeRequired: true });
  });

  it('accepts no client-supplied identity and cannot act as a seeded NPC', async () => {
    const { app, store } = makeAudience();
    const v = visitor(app);
    const cand = await v.send('GET', '/api/audience/candidate?role=elder');
    for (const body of [{ candidate: 'p-wang', eventCode: 'class-1217' }, { candidate: cand.body.candidate, eventCode: 'class-1217', personaId: 'p-wang', displayName: '王阿姨' }]) {
      const r = await v.send('POST', '/api/audience/join', body);
      if (r.status === 201) expect(r.body.personaId).toMatch(/^p-v-[0-9a-f]{16}$/);
      else expect(r.status).toBe(400);
    }
    const me = await v.send('GET', '/api/me');
    expect(me.status).toBe(200);
    expect(JSON.stringify(me.body)).not.toContain('p-wang');
    expect(store.getPersona(me.body.id ?? me.body.persona?.id ?? (await v.send('GET', '/api/session')).body.actingPersonaId)!.display_name).toBe(cand.body.displayName);
  });

  it('rejects foreign hosts and foreign origins', async () => {
    const { app } = makeAudience();
    const evil = visitor(app, 'evil.example.test');
    expect((await evil.send('GET', '/api/session')).status).toBe(421);
    const v = visitor(app);
    const cand = await v.send('GET', '/api/audience/candidate?role=student');
    const r = await v.send('POST', '/api/audience/join', { candidate: cand.body.candidate, eventCode: 'class-1217' }, { origin: 'https://evil.example.test' });
    expect(r.status).toBe(403);
    expect(r.body.error).toBe('cross_origin_rejected');
  });

  it('sets a Secure, HttpOnly, SameSite=Strict session cookie behind HTTPS', async () => {
    const { app } = makeAudience();
    const r = await visitor(app).send('GET', '/api/session');
    const cookie = r.headers.getSetCookie().join(';');
    expect(cookie).toMatch(/gx_sid=/);
    expect(cookie).toMatch(/HttpOnly/);
    expect(cookie).toMatch(/Secure/);
    expect(cookie).toMatch(/SameSite=Strict/);
  });
});

describe('audience provisioning', () => {
  it('creates coherent, simulated accounts for every role that survive a reopen', async () => {
    const { app, store, config } = makeAudience();
    const ids: string[] = [];
    const id = (i: number) => ids[i]!;
    for (const role of ['student', 'family', 'elder'] as const) {
      const v = visitor(app);
      const { cand, j } = await v.join(role);
      expect(j.status).toBe(201);
      ids.push(j.body.personaId);
      const p = store.getPersona(j.body.personaId)!;
      expect(p.display_name).toBe(cand.body.displayName);
      expect(p.bio).toContain('虚构');
      expect(RESERVED_NAMES.has(p.display_name)).toBe(false);
      const ev = store.db.prepare('SELECT DISTINCT evidence_ref_mock AS e FROM mock_verifications WHERE persona_id = ?').all(j.body.personaId) as { e: string }[];
      expect(ev.map((r) => r.e)).toEqual(['audience-simulated']);
      expect(store.db.prepare('SELECT count(*) AS n FROM role_grants WHERE persona_id = ?').get(j.body.personaId)).toEqual({ n: 0 });
      expect((await v.send('GET', '/api/me')).status).toBe(200);
    }
    const cp = store.db.prepare('SELECT public_alias FROM companion_profiles WHERE persona_id = ?').get(id(0)) as { public_alias: string };
    expect(cp.public_alias).toBe('体验陪伴者');
    const ma = store.db.prepare('SELECT origin, status FROM manager_authorizations WHERE manager_account_id = ?').get(id(1));
    expect(ma).toEqual({ origin: 'demo_simulation', status: 'active' });
    expect(store.db.prepare('SELECT self_account_id FROM recipient_profiles WHERE persona_id = ?').get(id(2))).toEqual({ self_account_id: id(2) });
    store.close();
    const reopened = openStore(config.dataDir); // the integrity and coherence checks on open
    expect(countVisitors(reopened)).toBe(3);
    reopened.close();
  });

  it('is idempotent for a repeated submission and allows one account per session', async () => {
    const { app, store } = makeAudience();
    const v = visitor(app);
    const { cand, j } = await v.join('student');
    expect(j.status).toBe(201);
    const again = await v.send('POST', '/api/audience/join', { candidate: cand.body.candidate, eventCode: 'class-1217' });
    expect(again.status).toBe(200);
    expect(again.body.personaId).toBe(j.body.personaId);
    expect((await v.send('GET', '/api/audience/candidate?role=elder')).status).toBe(409);
    expect(countVisitors(store)).toBe(1);
  });

  it('creates exactly one account under concurrent duplicate submissions', async () => {
    const { app, store } = makeAudience();
    const v = visitor(app);
    await v.send('GET', '/api/session');
    const cand = await v.send('GET', '/api/audience/candidate?role=family');
    const rs = await Promise.all(Array.from({ length: 8 }, () => v.send('POST', '/api/audience/join', { candidate: cand.body.candidate, eventCode: 'class-1217' })));
    const ids = new Set(rs.filter((r) => r.status < 300).map((r) => r.body.personaId));
    expect(ids.size).toBe(1);
    expect(countVisitors(store)).toBe(1);
    expect(rs.every((r) => r.status < 500)).toBe(true);
  });

  it('a regenerated candidate supersedes the older one', async () => {
    const { app } = makeAudience();
    const v = visitor(app);
    const a = await v.send('GET', '/api/audience/candidate?role=elder');
    await v.send('GET', '/api/audience/candidate?role=elder');
    const r = await v.send('POST', '/api/audience/join', { candidate: a.body.candidate, eventCode: 'class-1217' });
    expect(r.status).toBe(409);
    expect(r.body.error).toBe('candidate_expired');
  });

  it('a candidate token is bound to the session that received it', async () => {
    const { app } = makeAudience();
    const a = visitor(app);
    const cand = await a.send('GET', '/api/audience/candidate?role=student');
    const b = visitor(app);
    await b.send('GET', '/api/session');
    expect((await b.send('POST', '/api/audience/join', { candidate: cand.body.candidate, eventCode: 'class-1217' })).status).toBe(409);
  });
});

describe('audience admission and limits', () => {
  it('refuses joins while admission is closed and with a wrong event code', async () => {
    const { app, store } = makeAudience({}, false);
    const v = visitor(app);
    expect((await v.join('student')).j.body.error).toBe('admission_closed');
    setAdmission(store, 'open');
    expect((await v.join('student', 'wrong-code')).j.body.error).toBe('event_code_invalid');
    expect((await v.join('student')).j.status).toBe(201);
    setAdmission(store, 'closed');
    expect((await v.send('GET', '/api/me')).status).toBe(200); // existing visitors carry on
  });

  it('enforces the global account cap', async () => {
    const { app, store } = makeAudience({ AUDIENCE_MAX_ACCOUNTS: '2' });
    expect((await visitor(app).join('elder')).j.status).toBe(201);
    expect((await visitor(app).join('elder')).j.status).toBe(201);
    const third = await visitor(app).join('elder');
    expect(third.j.status).toBe(403);
    expect(third.j.body.error).toBe('audience_full');
    expect(countVisitors(store)).toBe(2);
  });

  it('admits at least 60 visitors arriving at once from one shared address (no per-IP limit)', async () => {
    const { app, store } = makeAudience();
    const vs = Array.from({ length: 60 }, () => visitor(app));
    const rs = await Promise.all(vs.map((v, i) => v.join((['student', 'family', 'elder'] as const)[i % 3]!)));
    expect(rs.map((r) => r.j.status)).toEqual(Array(60).fill(201));
    expect(countVisitors(store)).toBe(60);
  }, 30_000);

  it('the global bucket refills over time', () => {
    let t = 0;
    const b = new Bucket(2, 1, () => t);
    expect([b.take(), b.take(), b.take()]).toEqual([true, true, false]);
    t = 1000;
    expect(b.take()).toBe(true);
  });

  it('every generated student profile passes the profile validation that applying and discovery use', () => {
    const { store } = makeAudience({ AUDIENCE_MAX_ACCOUNTS: '5000' });
    let seed = 7;
    const rand = (n: number) => ((seed = (seed * 48271) % 2147483647), seed % n);
    for (let i = 0; i < 400; i++) {
      const r = provisionVisitor(store, proposeCandidate('student', rand, new Set()), new Date().toISOString(), 5000);
      expect(r.ok).toBe(true);
      const cp = store.getCompanionProfileByPersona((r as { personaId: string }).personaId)!;
      expect(loadProfile(store, cp.id), cp.public_alias).toBeDefined();
    }
  });

  it('never proposes a reserved or already used name', () => {
    let seed = 1;
    const rand = (n: number) => ((seed = (seed * 48271) % 2147483647), seed % n);
    const taken = new Set<string>();
    for (let i = 0; i < 400; i++) {
      const c = proposeCandidate((['student', 'family', 'elder'] as const)[i % 3]!, rand, taken);
      expect(RESERVED_NAMES.has(c.displayName)).toBe(false);
      expect(taken.has(c.displayName)).toBe(false);
      taken.add(c.displayName);
    }
  });
});
