// M02 T5: operator-only simulated verification, risk restriction, manager requests and
// the simulated recipient confirmation (Q1, Q2, Q4; P-05, P-06; AT-06, AT-18).
import { afterEach, describe, expect, it } from 'vitest';
import { fixtureV2, fixtureV6, fixtureV10Core } from '../../src/domain/fixture.ts';
import { makeTestApp, TEST_PASSCODE } from '../support/app.ts';
import { canonical } from '../support/canonical.ts';
import { client } from '../support/client.ts';

let t: ReturnType<typeof makeTestApp>;
afterEach(() => t?.cleanup());

type C = ReturnType<typeof client>;
async function operator(): Promise<C> {
  const c = client(t.app);
  expect((await c.post('/api/ops/login', { passcode: TEST_PASSCODE })).status).toBe(200);
  return c;
}
async function actingAs(personaId: string): Promise<C> {
  const c = await operator();
  expect((await c.post('/api/ops/switch', { personaId })).status).toBe(200);
  return c;
}
const json = async (res: Response) => ({ status: res.status, body: await res.json() });
const audits = (op?: string) => t.store.auditEvents().filter((e) => !op || e.operation === op);
const auth = (id: string) => t.store.listManagerAuths().find((a) => a.id === id);
const failAudits = () =>
  t.store.db.exec(
    "CREATE TRIGGER test_audit_fail BEFORE INSERT ON audit_events BEGIN SELECT RAISE(ABORT, 'audit unavailable (test)'); END;",
  );
async function context(): Promise<C> {
  const c = await operator();
  expect((await c.post('/api/ops/recipient-confirmation/open')).status).toBe(200);
  return c;
}
async function request(c: C, recipientId: string, managerId: string) {
  return json(await c.post('/api/ops/manager-requests', { recipientId, managerId }));
}
const decide = (c: C, authorizationId: string, decision: string) =>
  c.post('/api/ops/recipient-confirmation', { authorizationId, decision });

const ROUTES: [string, string, unknown?][] = [
  ['GET', '/api/ops/accounts'],
  ['POST', '/api/ops/verification', { personaId: 'p-chen', checkType: 'orientation', result: 'pending' }],
  ['POST', '/api/ops/account-status', { personaId: 'p-chen', status: 'restricted' }],
  ['POST', '/api/ops/manager-requests', { recipientId: 'r-li', managerId: 'p-wang' }],
  ['POST', '/api/ops/recipient-confirmation/open'],
  ['POST', '/api/ops/recipient-confirmation', { authorizationId: 'ma-li-1', decision: 'revoke' }],
];

describe('guards on every new operator route', () => {
  it('guests get 403, even with forged role claims; nothing changes', async () => {
    t = makeTestApp();
    const before = canonical(t.store.dumpFixtureTables());
    const c = client(t.app);
    for (const [method, path, body] of ROUTES) {
      expect((await c.req(method, path, { body })).status, path).toBe(403);
      const forged = { cookie: 'role=operator; operator=1', headers: { 'x-role': 'operator', 'x-operator': 'true' } };
      expect((await c.req(method, path, { body, ...forged })).status, path).toBe(403);
    }
    expect(canonical(t.store.dumpFixtureTables())).toEqual(before);
    expect(audits()).toEqual([]);
  });

  it('every new route is 404 when DEMO_MODE is not 1', async () => {
    t = makeTestApp({ DEMO_MODE: '0' });
    const c = client(t.app);
    for (const [method, path, body] of ROUTES) expect((await c.req(method, path, { body })).status, path).toBe(404);
  });

  it('cross-origin and non-JSON writes are refused by the existing guard', async () => {
    t = makeTestApp();
    const c = await operator();
    const body = { personaId: 'p-chen', checkType: 'orientation', result: 'pending' };
    expect((await c.req('POST', '/api/ops/verification', { body, headers: { origin: 'http://evil.example' } })).status).toBe(403);
    expect((await c.req('POST', '/api/ops/verification', { body, headers: { 'content-type': 'text/plain' } })).status).toBe(415);
    expect(t.store.getAccountState('p-chen')?.checks.orientation).toBe('passed');
  });
});

describe('GET /api/ops/accounts (operator-only projection)', () => {
  it('lists the six accounts with checks, evidence references, status and capabilities', async () => {
    t = makeTestApp();
    const { status, body } = await json(await (await operator()).get('/api/ops/accounts'));
    expect(status).toBe(200);
    expect(body.accounts.map((a: { id: string }) => a.id)).toEqual(
      fixtureV10Core().personas.filter((p) => p.kind === 'account').map((p) => p.id),
    );
    expect(body.accounts.find((a: { id: string }) => a.id === 'p-chen')).toMatchObject({
      display_name: '小陈',
      status: 'active',
      capabilities: { social: true, requester: true, companion: true },
      checks: { orientation: { result: 'passed', evidence_ref_mock: 'mock-ev-chen-orientation' } },
    });
  });
});

describe('POST /api/ops/verification (simulated check, Q2)', () => {
  it('records the result, audits it without evidence, and takes effect on the persona at once (AT-06)', async () => {
    t = makeTestApp();
    const chen = await actingAs('p-chen');
    const op = await operator();
    const res = await json(await op.post('/api/ops/verification', { personaId: 'p-chen', checkType: 'orientation', result: 'pending' }));
    expect(res).toEqual({ status: 200, body: { ok: true, personaId: 'p-chen', checkType: 'orientation', result: 'pending' } });
    expect((await (await chen.get('/api/me')).json()).capabilities.companion).toBe(false);

    const [e] = audits('mock_verification_set');
    expect(e).toMatchObject({ actor: 'operator' });
    expect(JSON.parse(e!.detail)).toEqual({ persona_id: 'p-chen', check_type: 'orientation', result: 'pending' });
    expect(e!.detail).not.toMatch(/mock-ev/);
  });

  it('rejects the recipient-only record, unknown personas and invalid values; nothing changes', async () => {
    t = makeTestApp();
    const op = await operator();
    const before = canonical(t.store.dumpFixtureTables());
    const cases: [unknown, string][] = [
      [{ personaId: 'p-li-recipient', checkType: 'phone', result: 'passed' }, 'invalid_persona'],
      [{ personaId: 'p-nobody', checkType: 'phone', result: 'passed' }, 'invalid_persona'],
      [{ personaId: 42, checkType: 'phone', result: 'passed' }, 'invalid_persona'],
      [{ personaId: 'p-chen', checkType: 'email', result: 'passed' }, 'invalid_check_type'],
      [{ personaId: 'p-chen', checkType: 'phone', result: 'ok' }, 'invalid_result'],
    ];
    for (const [body, error] of cases) {
      expect(await json(await op.post('/api/ops/verification', body)), JSON.stringify(body)).toEqual({ status: 400, body: { error } });
    }
    expect(canonical(t.store.dumpFixtureTables())).toEqual(before);
    expect(audits()).toEqual([]);
  });
});

describe('POST /api/ops/account-status (simulated risk restriction, Q4)', () => {
  it('restricting 李女士 removes her manager access on the next request; lifting restores it', async () => {
    t = makeTestApp();
    const li = await actingAs('p-li-daughter');
    const op = await operator();
    expect((await op.post('/api/ops/account-status', { personaId: 'p-li-daughter', status: 'restricted' })).status).toBe(200);
    expect((await li.get('/api/recipients/r-li')).status).toBe(404);
    expect(JSON.parse(audits('account_status_set')[0]!.detail)).toEqual({ persona_id: 'p-li-daughter', status: 'restricted' });
    expect((await op.post('/api/ops/account-status', { personaId: 'p-li-daughter', status: 'active' })).status).toBe(200);
    expect((await li.get('/api/recipients/r-li')).status).toBe(200);
  });

  it('accepts only active/restricted and only accounts', async () => {
    t = makeTestApp();
    const op = await operator();
    expect(await json(await op.post('/api/ops/account-status', { personaId: 'p-chen', status: 'suspended' }))).toEqual({
      status: 400,
      body: { error: 'invalid_status' },
    });
    expect(await json(await op.post('/api/ops/account-status', { personaId: 'p-li-recipient', status: 'restricted' }))).toEqual({
      status: 400,
      body: { error: 'invalid_persona' },
    });
    expect(audits()).toEqual([]);
  });
});

describe('POST /api/ops/manager-requests (pending only)', () => {
  it('creates a PENDING request even while another manager is active, and audits it', async () => {
    t = makeTestApp();
    const res = await request(await operator(), 'r-li', 'p-wang');
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ status: 'pending' });
    expect(auth(res.body.id)).toMatchObject({ recipient_id: 'r-li', manager_account_id: 'p-wang', status: 'pending', origin: 'demo_simulation' });
    expect(auth('ma-li-1')?.status).toBe('active');
    expect(JSON.parse(audits('manager_request_created')[0]!.detail)).toEqual({
      simulated_actor: 'manager_request_simulation',
      authorization_id: res.body.id,
      recipient_id: 'r-li',
      from: null,
      to: 'pending',
    });
  });

  it('refuses unknown recipients, non-accounts, ineligible managers and self-links', async () => {
    t = makeTestApp();
    const op = await operator();
    expect(await request(op, 'r-nowhere', 'p-wang')).toEqual({ status: 404, body: { error: 'not_found' } });
    expect(await request(op, 'r-li', 'p-li-recipient')).toEqual({ status: 400, body: { error: 'invalid_persona' } });
    expect(await request(op, 'r-li', 'p-nobody')).toEqual({ status: 400, body: { error: 'invalid_persona' } });
    expect(await request(op, 'r-li', 'p-community')).toEqual({ status: 409, body: { error: 'manager_not_eligible' } });
    expect(await request(op, 'r-wang', 'p-wang')).toEqual({ status: 409, body: { error: 'self_link_not_allowed' } });
    expect(t.store.listManagerAuths()).toHaveLength(1);
    expect(audits()).toEqual([]);
  });
});

describe('simulated recipient confirmation (Q1)', () => {
  it('/open clears the operator’s acting persona and lists open authorizations', async () => {
    t = makeTestApp();
    const c = await actingAs('p-li-daughter');
    const res = await json(await c.post('/api/ops/recipient-confirmation/open'));
    expect(res.status).toBe(200);
    expect(res.body.authorizations).toEqual([
      {
        id: 'ma-li-1',
        recipient_id: 'r-li',
        recipient_display_name: '李奶奶',
        manager_account_id: 'p-li-daughter',
        manager_display_name: '李女士',
        status: 'active',
        origin: 'fixture_seed',
      },
    ]);
    expect(res.body.recipients).toEqual([
      { id: 'r-li', display_name: '李奶奶', has_account: false },
      { id: 'r-wang', display_name: '王阿姨', has_account: true },
    ]);
    expect(await c.session()).toEqual({ operator: true, actingPersonaId: null });
  });

  it('refuses any decision while a persona is acting — including the manager herself (P-06)', async () => {
    t = makeTestApp();
    for (const persona of ['p-li-daughter', 'p-wang', 'p-chen']) {
      const c = await actingAs(persona);
      for (const decision of ['revoke', 'confirm']) {
        expect(await json(await decide(c, 'ma-li-1', decision)), persona).toEqual({
          status: 409,
          body: { error: 'confirmation_context_required' },
        });
      }
    }
    expect(auth('ma-li-1')?.status).toBe('active');
    expect(audits()).toEqual([]);
  });

  it('ignores forged actor fields; the audit records the operator and the simulated actor', async () => {
    t = makeTestApp();
    const c = await context();
    const res = await c.post('/api/ops/recipient-confirmation', {
      authorizationId: 'ma-li-1',
      decision: 'revoke',
      actor: 'p-li-recipient',
      simulated_actor: 'real_recipient',
    });
    expect(res.status).toBe(200);
    const [e] = audits('manager_authorization_revoked');
    expect(e!.actor).toBe('operator');
    expect(JSON.parse(e!.detail)).toEqual({
      simulated_actor: 'recipient_confirmation_simulation',
      authorization_id: 'ma-li-1',
      recipient_id: 'r-li',
      from: 'active',
      to: 'revoked',
    });
  });

  it('revocation removes 李女士’s access on her next request (AT-18)', async () => {
    t = makeTestApp();
    const li = await actingAs('p-li-daughter');
    expect((await li.get('/api/recipients/r-li')).status).toBe(200);
    expect(await json(await decide(await context(), 'ma-li-1', 'revoke'))).toEqual({
      status: 200,
      body: { id: 'ma-li-1', status: 'revoked' },
    });
    expect((await li.get('/api/recipients/r-li')).status).toBe(404);
    expect((await (await li.get('/api/me/recipients')).json())).toEqual([]);
  });

  it('a second active manager is refused (P-05); after revocation the pending one activates', async () => {
    t = makeTestApp();
    const op = await context();
    const { body } = await request(op, 'r-li', 'p-wang');
    expect(await json(await decide(op, body.id, 'confirm'))).toEqual({ status: 409, body: { error: 'active_manager_exists' } });
    expect(auth(body.id)?.status).toBe('pending');

    await decide(op, 'ma-li-1', 'revoke');
    expect(await json(await decide(op, body.id, 'confirm'))).toEqual({ status: 200, body: { id: body.id, status: 'active' } });
    const wang = await actingAs('p-wang');
    expect((await json(await wang.get('/api/recipients/r-li'))).body).toMatchObject({
      relation: 'manager',
      authorization_label: 'demo_simulation',
      manager_display_name: '王阿姨',
    });
  });

  it('re-checks eligibility at activation time', async () => {
    t = makeTestApp();
    const op = await context();
    await decide(op, 'ma-li-1', 'revoke');
    const { body } = await request(op, 'r-li', 'p-wang');
    await op.post('/api/ops/account-status', { personaId: 'p-wang', status: 'restricted' });
    expect(await json(await decide(op, body.id, 'confirm'))).toEqual({ status: 409, body: { error: 'manager_not_eligible' } });
    expect(auth(body.id)?.status).toBe('pending');
  });

  it('two parallel activations for one recipient leave exactly one active manager', async () => {
    t = makeTestApp();
    const op = await context();
    await decide(op, 'ma-li-1', 'revoke');
    const a = (await request(op, 'r-li', 'p-wang')).body.id;
    const b = (await request(op, 'r-li', 'p-moderator')).body.id;
    const results = await Promise.all([decide(op, a, 'confirm'), decide(op, b, 'confirm')]);
    expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
    expect(t.store.listManagerAuths().filter((x) => x.recipient_id === 'r-li' && x.status === 'active')).toHaveLength(1);
    expect(audits('manager_authorization_activated')).toHaveLength(1);
  });

  it('rejects invalid transitions, unknown ids and bad decisions', async () => {
    t = makeTestApp();
    const op = await context();
    expect(await json(await decide(op, 'ma-li-1', 'confirm'))).toEqual({ status: 409, body: { error: 'invalid_transition' } });
    await decide(op, 'ma-li-1', 'revoke');
    expect(await json(await decide(op, 'ma-li-1', 'revoke'))).toEqual({ status: 409, body: { error: 'invalid_transition' } });
    expect(await json(await decide(op, 'ma-li-1', 'confirm'))).toEqual({ status: 409, body: { error: 'invalid_transition' } });
    expect(await json(await decide(op, 'ma-nope', 'revoke'))).toEqual({ status: 404, body: { error: 'not_found' } });
    expect(await json(await decide(op, 'ma-li-1', 'approve'))).toEqual({ status: 400, body: { error: 'invalid_decision' } });
    expect(audits('manager_authorization_revoked')).toHaveLength(1);
  });
});

describe('state changes and their audit records are atomic', () => {
  it('if the audit record cannot be written, no state change is kept (all four writes)', async () => {
    t = makeTestApp();
    const op = await context();
    const pending = (await request(op, 'r-li', 'p-wang')).body.id as string;
    const before = canonical(t.store.dumpFixtureTables());
    const auditCount = audits().length;
    failAudits();

    expect((await op.post('/api/ops/verification', { personaId: 'p-chen', checkType: 'orientation', result: 'pending' })).status).toBe(500);
    expect((await op.post('/api/ops/account-status', { personaId: 'p-chen', status: 'restricted' })).status).toBe(500);
    expect((await op.post('/api/ops/manager-requests', { recipientId: 'r-li', managerId: 'p-moderator' })).status).toBe(500);
    expect((await decide(op, 'ma-li-1', 'revoke')).status).toBe(500);
    expect((await decide(op, pending, 'revoke')).status).toBe(500);

    expect(canonical(t.store.dumpFixtureTables())).toEqual(before);
    expect(audits()).toHaveLength(auditCount);
    expect(t.store.db.isTransaction).toBe(false);
  });
});

describe('reset restores everything changed through the operator APIs', () => {
  it('returns all five tables to fixture-v2', async () => {
    t = makeTestApp();
    const op = await context();
    await op.post('/api/ops/verification', { personaId: 'p-chen', checkType: 'orientation', result: 'failed' });
    await op.post('/api/ops/account-status', { personaId: 'p-wang', status: 'restricted' });
    await decide(op, 'ma-li-1', 'revoke');
    await request(op, 'r-li', 'p-moderator');
    const token = (await (await op.post('/api/ops/reset-intent')).json()).token;
    expect((await op.post('/api/ops/reset', { token, confirmText: 'RESET' })).status).toBe(200);
    expect(canonical(t.store.dumpFixtureTables())).toEqual(canonical(fixtureV10Core())); // OD-14: current baseline; // M04 baseline (OD-M4-2/OD-M4-13) // M05 baseline (OD-M5-13) // M06 baseline (OD-M6-12)
  });
});
