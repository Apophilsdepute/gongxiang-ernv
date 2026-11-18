// M03 T5: moderator HTTP API (M03_PLAN.md §5 O6–O7, §6, §7.2, §7.4, §9, §11; owner
// clarifications A–D). Scratch databases only; fixed clock 2026-12-01 10:00 Beijing time.
// NON-NEGOTIABLE: a prohibited case is reject-only, whatever the client sends.
import { afterEach, describe, expect, it } from 'vitest';
import { checksum } from '../../src/domain/checksum.ts';
import { makeTestApp, TEST_PASSCODE } from '../support/app.ts';
import { client } from '../support/client.ts';

const NOW = Date.parse('2026-12-01T02:00:00Z');
let t: ReturnType<typeof makeTestApp>;
afterEach(() => t?.cleanup());
const app = () => (t = makeTestApp({}, { now: () => NOW }));

type C = ReturnType<typeof client>;
async function actingAs(personaId: string): Promise<C> {
  const c = client(t.app);
  expect((await c.post('/api/ops/login', { passcode: TEST_PASSCODE })).status).toBe(200);
  expect((await c.post('/api/ops/switch', { personaId })).status).toBe(200);
  return c;
}
async function operatorOnly(): Promise<C> {
  const c = client(t.app);
  expect((await c.post('/api/ops/login', { passcode: TEST_PASSCODE })).status).toBe(200);
  return c;
}
const json = async (res: Response) => ({ status: res.status, body: await res.json() });
const snapshot = () => checksum({ ...t.store.dumpFixtureTables(), audit: t.store.auditEvents() });
const LATER = '2026-11-18T09:00:00.000Z';
const decide = (c: C, caseId: string, body: unknown) => c.post(`/api/mod/cases/${caseId}/decision`, body);
const APPROVE = { decision: 'approve', reasonCode: 'within_scope', orderRevision: 1 };
const REJECT = (reasonCode: string, orderRevision = 1) => ({ decision: 'reject', reasonCode, orderRevision });

/** A requester submits through the T4 API; returns the order id and its open case id. */
async function submitAs(personaId: string, recipientId: string, fields: Record<string, unknown>) {
  const c = await actingAs(personaId);
  const created = await json(
    await c.post('/api/orders', {
      recipientId,
      category: 'chat',
      duration_min: 60,
      price_fen: 5000,
      schedule_kind: 'fixed',
      fixed_start: '2026-12-12T15:00',
      place_type: 'public',
      area_code: 'bj-haidian',
      ...fields,
    }),
  );
  expect(created.status).toBe(201);
  const submitted = await json(await c.post(`/api/orders/${created.body.id}/submit`, { expectedRevision: 1 }));
  expect(submitted.status).toBe(200);
  return { orderId: created.body.id as string, caseId: t.store.openCaseForOrder(created.body.id)?.id, requester: c };
}

const OPEN_KEYS = [
  'allowed_decisions',
  'area_code',
  'case_id',
  'case_status',
  'category',
  'city_code',
  'description',
  'duration_min',
  'fixed_start',
  'order_revision',
  'place_type',
  'price_fen',
  'reason_codes',
  'relation',
  'rule_ids',
  'rules_version',
  'schedule_kind',
  'severity',
  'window_band',
  'window_from',
  'window_to',
];
const DECIDED_KEYS = [
  'allowed_decisions',
  'case_id',
  'case_status',
  'category',
  'decided_at',
  'decision',
  'order_revision',
  'reason_code',
  'reason_codes',
  'relation',
  'rule_ids',
  'rules_version',
  'severity',
];
function allKeys(x: unknown, out: string[] = []): string[] {
  if (Array.isArray(x)) x.forEach((v) => allKeys(v, out));
  else if (x && typeof x === 'object') for (const [k, v] of Object.entries(x)) (out.push(k), allKeys(v, out));
  return out;
}

describe('baseline queue (W7 seeds)', () => {
  it('has exactly two open cases: mc-wang-3 approvable and mc-li-2 reject-only', async () => {
    app();
    const z = await actingAs('p-moderator');
    const q = await json(await z.get('/api/mod/cases'));
    expect(q.status).toBe(200);
    expect(q.body.recent_decisions).toEqual([]);
    expect(q.body.open.map((k: { case_id: string; severity: string; allowed_decisions: string[]; relation: string }) => [k.case_id, k.severity, k.allowed_decisions, k.relation])).toEqual([
      ['mc-li-2', 'prohibited', ['reject'], 'manager'],
      ['mc-wang-3', 'review', ['approve', 'reject'], 'self'],
    ]);
    const li2 = q.body.open[0];
    expect(li2).toMatchObject({ rule_ids: ['R-MED', 'R-LIFT'], order_revision: 1, reason_codes: { approve: [], reject: expect.arrayContaining(['out_of_scope_medical']) } });
  });
});

describe('decisions', () => {
  it('赵老师 approves the borderline errand → the requester sees it published; audit scoped to ids/enums', async () => {
    app();
    const z = await actingAs('p-moderator');
    const r = await json(await decide(z, 'mc-wang-3', APPROVE));
    expect(r).toMatchObject({ status: 200, body: { case_id: 'mc-wang-3', case_status: 'decided', decision: 'approve', reason_code: 'within_scope', allowed_decisions: [] } });
    const wang = await actingAs('p-wang');
    expect((await json(await wang.get('/api/orders/o-wang-3'))).body).toMatchObject({ status: 'published', moderation: { state: 'approved' } });
    const [e] = t.store.auditEvents();
    expect(e).toMatchObject({ actor: 'p-moderator', operation: 'moderation_decided' });
    expect(JSON.parse(e!.detail)).toEqual({ case_id: 'mc-wang-3', order_id: 'o-wang-3', revision: 1, decision: 'approve', reason_code: 'within_scope' });
  });

  it('赵老师 rejects the prohibited case with a valid reason → 李女士 sees rejected + reason', async () => {
    app();
    const z = await actingAs('p-moderator');
    expect((await decide(z, 'mc-li-2', REJECT('out_of_scope_medical'))).status).toBe(200);
    const li = await actingAs('p-li-daughter');
    expect((await json(await li.get('/api/orders/o-li-2'))).body).toMatchObject({
      status: 'rejected',
      moderation: { state: 'rejected', reason_code: 'out_of_scope_medical' },
    });
    const recent = (await json(await z.get('/api/mod/cases'))).body.recent_decisions;
    expect(recent.map((k: { case_id: string }) => k.case_id)).toEqual(['mc-li-2']);
  });

  it('rejection needs an allowed reason code; invalid input is refused without change', async () => {
    app();
    const z = await actingAs('p-moderator');
    const before = snapshot();
    expect(await json(await decide(z, 'mc-wang-3', { decision: 'reject', orderRevision: 1 }))).toEqual({ status: 400, body: { error: 'invalid_reason' } });
    expect(await json(await decide(z, 'mc-wang-3', { decision: 'reject', reasonCode: '自由文本', orderRevision: 1 }))).toEqual({ status: 400, body: { error: 'invalid_reason' } });
    expect(await json(await decide(z, 'mc-wang-3', { decision: 'publish', reasonCode: 'within_scope', orderRevision: 1 }))).toEqual({ status: 400, body: { error: 'invalid_decision' } });
    expect(await json(await decide(z, 'mc-wang-3', { decision: 'approve', reasonCode: 'within_scope' }))).toEqual({
      status: 400,
      body: { error: 'invalid_field', field: 'orderRevision' },
    });
    expect(await json(await decide(z, 'mc-wang-3', ['approve']))).toEqual({ status: 400, body: { error: 'invalid_field', field: 'body' } });
    expect(await json(await decide(z, 'mc-nope', APPROVE))).toEqual({ status: 404, body: { error: 'not_found' } });
    expect(await json(await z.get('/api/mod/cases/mc-nope'))).toEqual({ status: 404, body: { error: 'not_found' } });
    expect(snapshot()).toBe(before);
  });
});

describe('NON-NEGOTIABLE: prohibited cases are reject-only', () => {
  const forged: [string, unknown][] = [
    ['plain approval', APPROVE],
    ['severity: review', { ...APPROVE, severity: 'review' }],
    ['force / override', { ...APPROVE, force: true, override: true }],
    ['outcome: pass + empty rule ids', { ...APPROVE, outcome: 'pass', rule_ids: [], ruleIds: [] }],
    ['nested case objects', { ...APPROVE, case: { severity: 'review' }, kase: { severity: 'review', status: 'open' } }],
  ];
  for (const [label, body] of forged) {
    it(`${label} → 409 prohibited_not_approvable, nothing changes`, async () => {
      app();
      const z = await actingAs('p-moderator');
      const before = snapshot();
      const res = await z.req('POST', '/api/mod/cases/mc-li-2/decision?severity=review&force=true', {
        body,
        headers: { 'x-severity': 'review', 'x-role': 'admin' },
        cookie: 'severity=review',
      });
      expect(await json(res)).toEqual({ status: 409, body: { error: 'prohibited_not_approvable' } });
      expect(snapshot()).toBe(before);
      expect(t.store.getOrder('o-li-2')?.status).toBe('held');
    });
  }

  for (const [label, description] of [
    ['explicit medical-appointment accompaniment', '想找人陪同就医'],
    ['explicit off-platform payment', '线下付款，别走平台'],
  ] as const) {
    it(`${label} is reject-only end to end`, async () => {
      app();
      const { caseId, orderId } = await submitAs('p-wang', 'r-wang', { description });
      const z = await actingAs('p-moderator');
      const view = await json(await z.get(`/api/mod/cases/${caseId}`));
      expect(view.body).toMatchObject({ severity: 'prohibited', allowed_decisions: ['reject'], reason_codes: { approve: [] } });
      const before = snapshot();
      expect(await json(await decide(z, caseId!, { ...APPROVE, orderRevision: 2 }))).toEqual({ status: 409, body: { error: 'prohibited_not_approvable' } });
      expect(snapshot()).toBe(before);
      expect((await decide(z, caseId!, REJECT('other_policy', 2))).status).toBe(200);
      expect(t.store.getOrder(orderId)?.status).toBe('rejected');
    });
  }

  it('harmless medical and payment mentions stay reviewable and approvable', async () => {
    app();
    for (const fields of [
      { category: 'park_walk', description: '医生朋友推荐去公园散步' },
      { category: 'chat', description: '奶奶喜欢聊以前用现金买菜的故事' },
    ]) {
      const { caseId, orderId } = await submitAs('p-wang', 'r-wang', fields);
      const z = await actingAs('p-moderator');
      expect((await json(await z.get(`/api/mod/cases/${caseId}`))).body).toMatchObject({ severity: 'review', allowed_decisions: ['approve', 'reject'] });
      expect((await decide(z, caseId!, { ...APPROVE, orderRevision: 2 })).status).toBe(200);
      expect(t.store.getOrder(orderId)?.status).toBe('published');
    }
  });

  it('a prohibited order revised into compliant content is rescreened and publishes; the old case cannot be decided', async () => {
    app();
    const li = await actingAs('p-li-daughter');
    const r = await json(await li.req('PATCH', '/api/orders/o-li-2', { body: { expectedRevision: 1, description: '陪奶奶在公园散步聊天' } }));
    expect(r.body.status).toBe('published');
    const z = await actingAs('p-moderator');
    const before = snapshot();
    expect(await json(await decide(z, 'mc-li-2', REJECT('other_policy')))).toEqual({ status: 409, body: { error: 'case_not_open' } });
    expect(snapshot()).toBe(before);
    expect((await json(await z.get('/api/mod/cases'))).body.open.map((k: { case_id: string }) => k.case_id)).toEqual(['mc-wang-3']);
  });

  it('editing a reviewable order into prohibited content removes its approval eligibility at once', async () => {
    app();
    const wang = await actingAs('p-wang');
    await wang.req('PATCH', '/api/orders/o-wang-3', { body: { expectedRevision: 1, description: '买菜后陪同就医' } });
    const z = await actingAs('p-moderator');
    const before = snapshot();
    expect(await json(await decide(z, 'mc-wang-3', APPROVE))).toEqual({ status: 409, body: { error: 'case_not_open' } });
    const fresh = t.store.openCaseForOrder('o-wang-3')!;
    expect((await json(await z.get(`/api/mod/cases/${fresh.id}`))).body).toMatchObject({ severity: 'prohibited', allowed_decisions: ['reject'] });
    expect(await json(await decide(z, fresh.id, { ...APPROVE, orderRevision: 2 }))).toEqual({ status: 409, body: { error: 'prohibited_not_approvable' } });
    expect(snapshot()).toBe(before);
  });
});

describe('authority: role grant + active, verified account; the operator flag is irrelevant', () => {
  const routes = (caseId: string) =>
    [
      ['GET', '/api/mod/cases', undefined],
      ['GET', `/api/mod/cases/${caseId}`, undefined],
      ['POST', `/api/mod/cases/${caseId}/decision`, APPROVE],
    ] as const;

  it('non-moderators get 403 on every route, also for unknown case ids (existence not revealed)', async () => {
    app();
    const before = snapshot();
    for (const persona of ['p-wang', 'p-li-daughter', 'p-chen', 'p-zhou', 'p-community']) {
      const c = await actingAs(persona);
      for (const id of ['mc-wang-3', 'mc-nope']) {
        for (const [method, path, body] of routes(id)) {
          expect(await json(await c.req(method, path, { body })), `${persona} ${method} ${path}`).toEqual({ status: 403, body: { error: 'not_moderator' } });
        }
      }
    }
    expect(snapshot()).toBe(before);
  });

  it('an operator without an acting persona gets 401 no_persona; forged role headers/cookies grant nothing', async () => {
    app();
    const op = await operatorOnly();
    const before = snapshot();
    for (const [method, path, body] of routes('mc-wang-3')) {
      expect(await json(await op.req(method, path, { body, headers: { 'x-role': 'moderator' }, cookie: 'role=moderator' }))).toEqual({ status: 401, body: { error: 'no_persona' } });
    }
    const lin = await actingAs('p-community');
    expect((await lin.req('GET', '/api/mod/cases?role=moderator', { headers: { 'x-role': 'moderator' } })).status).toBe(403);
    expect(snapshot()).toBe(before);
  });

  it('a restricted or identity-pending moderator is refused; restoring access restores moderation', async () => {
    app();
    const z = await actingAs('p-moderator');
    t.store.setAccountStatus({ personaId: 'p-moderator', status: 'restricted', reasonCode: 'simulated_risk', since: LATER });
    expect((await z.get('/api/mod/cases')).status).toBe(403);
    expect((await decide(z, 'mc-wang-3', APPROVE)).status).toBe(403);
    t.store.setAccountStatus({ personaId: 'p-moderator', status: 'active', reasonCode: null, since: LATER });
    t.store.setCheck({ personaId: 'p-moderator', checkType: 'identity', result: 'pending', decidedAt: LATER, evidenceRef: 'mock-ev-test' });
    expect((await z.get('/api/mod/cases')).status).toBe(403);
    expect((await decide(z, 'mc-wang-3', APPROVE)).status).toBe(403);
    t.store.setCheck({ personaId: 'p-moderator', checkType: 'identity', result: 'passed', decidedAt: LATER, evidenceRef: 'mock-ev-test' });
    expect((await z.get('/api/mod/cases')).status).toBe(200);
    // Only the operator-tool writes above changed state; no moderation write happened.
    expect(t.store.auditEvents().filter((e) => e.operation === 'moderation_decided')).toEqual([]);
    expect(t.store.getCase('mc-wang-3')?.status).toBe('open');
  });

  it('/api/mod is separate from /api/ops: moderator persona cannot use operator-only state without an operator session', async () => {
    app();
    const plain = client(t.app);
    expect((await plain.get('/api/mod/cases')).status).toBe(401);
    expect((await plain.get('/api/ops/state')).status).toBe(403);
  });
});

describe('privacy projection (O7)', () => {
  it('has exactly the approved keys and no requester/recipient identity anywhere', async () => {
    app();
    const z = await actingAs('p-moderator');
    await decide(z, 'mc-wang-3', APPROVE);
    const list = await json(await z.get('/api/mod/cases'));
    const one = await json(await z.get('/api/mod/cases/mc-li-2'));
    const decided = await json(await z.get('/api/mod/cases/mc-wang-3'));
    expect(Object.keys(one.body).sort()).toEqual(OPEN_KEYS);
    expect(Object.keys(decided.body).sort()).toEqual(DECIDED_KEYS);
    for (const k of [...list.body.open, ...list.body.recent_decisions]) {
      expect(Object.keys(k).sort()).toEqual(k.case_status === 'open' ? OPEN_KEYS : DECIDED_KEYS);
    }
    const all = [list.body, one.body, decided.body];
    expect(allKeys(all).filter((k) => /requester|recipient|order_id|decided_by|display_name|evidence|screening_id|persona|address|phone/i.test(k))).toEqual([]);
    const text = JSON.stringify(all);
    expect(text).not.toMatch(/王阿姨|李女士|李奶奶|赵老师|"p-[a-z-]+"|"r-[a-z]+"|o-wang|o-li|ma-li|mock-ev/);
  });

  it('decided and superseded cases carry no order description', async () => {
    app();
    const li = await actingAs('p-li-daughter');
    await li.req('PATCH', '/api/orders/o-li-2', { body: { expectedRevision: 1, description: '陪奶奶在公园散步聊天' } });
    const z = await actingAs('p-moderator');
    const sup = await json(await z.get('/api/mod/cases/mc-li-2'));
    expect(sup.body.case_status).toBe('superseded');
    expect(sup.body).not.toHaveProperty('description');
    expect(JSON.stringify(sup.body)).not.toContain('公园散步');
  });
});

describe('stale cases, concurrency and audit', () => {
  it('a requester edit between viewing and deciding makes the decision stale (case superseded)', async () => {
    app();
    const z = await actingAs('p-moderator');
    const view = await json(await z.get('/api/mod/cases/mc-wang-3'));
    expect(view.body.allowed_decisions).toEqual(['approve', 'reject']);
    const wang = await actingAs('p-wang');
    await wang.req('PATCH', '/api/orders/o-wang-3', { body: { expectedRevision: 1, description: '周一下午陪我去超市买菜' } });
    const before = snapshot();
    expect(await json(await decide(z, 'mc-wang-3', { ...APPROVE, orderRevision: view.body.order_revision }))).toEqual({ status: 409, body: { error: 'case_not_open' } });
    const fresh = t.store.openCaseForOrder('o-wang-3')!;
    expect(await json(await decide(z, fresh.id, APPROVE))).toEqual({ status: 409, body: { error: 'stale_revision' } });
    expect(snapshot()).toBe(before);
  });

  it('a decided case cannot be decided again', async () => {
    app();
    const z = await actingAs('p-moderator');
    expect((await decide(z, 'mc-wang-3', APPROVE)).status).toBe(200);
    const before = snapshot();
    expect(await json(await decide(z, 'mc-wang-3', REJECT('other_policy')))).toEqual({ status: 409, body: { error: 'case_not_open' } });
    expect(snapshot()).toBe(before);
  });

  it('two concurrent decisions → exactly one succeeds and one moderation audit event exists', async () => {
    app();
    const z1 = await actingAs('p-moderator');
    const z2 = await actingAs('p-moderator');
    const [a, b] = await Promise.all([decide(z1, 'mc-wang-3', APPROVE), decide(z2, 'mc-wang-3', REJECT('other_policy'))]);
    expect([a.status, b.status].sort()).toEqual([200, 409]);
    expect(await (a.status === 409 ? a : b).json()).toEqual({ error: 'case_not_open' });
    expect(t.store.auditEvents().filter((e) => e.operation === 'moderation_decided')).toHaveLength(1);
  });

  it('every decision audit is scoped: moderator actor, ids and enums only, never a description', async () => {
    app();
    const z = await actingAs('p-moderator');
    await decide(z, 'mc-wang-3', APPROVE);
    await decide(z, 'mc-li-2', REJECT('out_of_scope_lifting'));
    const events = t.store.auditEvents().filter((e) => e.operation === 'moderation_decided');
    expect(events).toHaveLength(2);
    for (const e of events) {
      expect(e.actor).toBe('p-moderator');
      expect(Object.keys(JSON.parse(e.detail)).sort()).toEqual(['case_id', 'decision', 'order_id', 'reason_code', 'revision']);
      expect(e.detail).not.toMatch(/喂药|买菜|搀扶/);
    }
  });

  it('a moderator cannot decide a case on an order they requested (conflict of interest)', async () => {
    app();
    // Simulate 赵老师 managing 李奶奶 (operator-approved demo authorization), then authoring an order.
    t.store.setManagerAuthStatus('ma-li-1', 'revoked', LATER);
    t.store.insertManagerAuth({ id: 'ma-0123456789abcdef', recipient_id: 'r-li', manager_account_id: 'p-moderator', status: 'active', origin: 'demo_simulation', created_at: LATER, effective_at: LATER, revoked_at: null });
    const { caseId } = await submitAs('p-moderator', 'r-li', { category: 'errand', description: '买菜' });
    const z = await actingAs('p-moderator');
    expect((await json(await z.get(`/api/mod/cases/${caseId}`))).body.allowed_decisions).toEqual([]);
    const before = snapshot();
    expect(await json(await decide(z, caseId!, { ...APPROVE, orderRevision: 2 }))).toEqual({ status: 403, body: { error: 'conflict_of_interest' } });
    expect(snapshot()).toBe(before);
  });
});
