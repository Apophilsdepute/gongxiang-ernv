// M02 operator routes: simulated verification (Q2), simulated risk restriction (Q4),
// manager requests and the simulated recipient confirmation (Q1). Mounted inside the
// operator router, AFTER its operator check, so every route requires DEMO_MODE=1 and a
// server-side operator session. Nothing here performs a real check, consent, payment
// or external communication: each write only changes the isolated demo database.
// Every write and its audit record commit in one transaction (store.transaction).
import { randomBytes } from 'node:crypto';
import { Hono } from 'hono';
import {
  canActivateManager,
  canCreateManagerRequest,
  canUseConfirmationContext,
  isDecision,
  nextAuthStatus,
} from '../../domain/recipients.ts';
import { CHECK_TYPES, capabilitiesOf, isAccountStatus, isCheckResult, isCheckType } from '../../domain/verification.ts';
import { PERSONAS } from '../../domain/personas.ts';
import { canOperate } from '../../domain/access.ts';
import type { AppEnv, AppServices } from '../app.ts';
import { opsBookingViewFor, opsVisitConsentItems, recordConsentOps } from '../../store/bookings.ts';
import { revokeAuthorityInTx } from '../../store/visits.ts';
import { sendError } from './orders.ts';

type Body = Record<string, unknown> | null;
const readBody = async (c: { req: { json: () => Promise<unknown> } }): Promise<Body> =>
  (await c.req.json().catch(() => null)) as Body;
const isUniqueViolation = (e: unknown) => /UNIQUE constraint failed/.test((e as Error)?.message ?? '');

export function opsM02Routes({ config, store, now, sessions }: AppServices) {
  const r = new Hono<AppEnv>();
  const nowIso = () => new Date(now()).toISOString();
  const audit = (operation: string, detail: Record<string, unknown>) =>
    store.appendAudit({ actor: 'operator', operation, detail: JSON.stringify(detail) });
  const accountOf = (id: unknown) => (typeof id === 'string' ? store.getAccountState(id) : undefined);

  r.get('/accounts', (c) => {
    // Fixture order (same as D00 and /api/ops/state); accounts only.
    const accounts = PERSONAS.flatMap((f) => {
      const state = store.getAccountState(f.id);
      if (!state) return [];
      const checks = Object.fromEntries(
        store
          .listVerifications(f.id)
          .map((v) => [v.check_type, { result: v.result, decided_at: v.decided_at, evidence_ref_mock: v.evidence_ref_mock }]),
      );
      const display_name = store.getPersona(f.id)!.display_name;
      return [{ id: f.id, display_name, status: state.status, checks, capabilities: capabilitiesOf(state) }];
    });
    return c.json({ accounts, checkTypes: CHECK_TYPES });
  });

  r.post('/verification', async (c) => {
    const b = await readBody(c);
    if (!accountOf(b?.personaId)) return c.json({ error: 'invalid_persona' }, 400);
    if (!isCheckType(b?.checkType)) return c.json({ error: 'invalid_check_type' }, 400);
    if (!isCheckResult(b?.result)) return c.json({ error: 'invalid_result' }, 400);
    const [personaId, checkType, result] = [b!.personaId as string, b!.checkType, b!.result];
    store.transaction(() => {
      store.setCheck({
        personaId,
        checkType,
        result,
        decidedAt: nowIso(),
        evidenceRef: `mock-ev-op-${randomBytes(4).toString('hex')}`,
      });
      audit('mock_verification_set', { persona_id: personaId, check_type: checkType, result });
    });
    return c.json({ ok: true, personaId, checkType, result });
  });

  // M10 Batch 2 (AUTH-M10-B2, T0-Q1 / Batch 2 T0 item 3): the inherited M02 contract without a generation binding
  // (L-M8-15 scope), written through the enforcement ledger. The operator authority is RE-CHECKED on the live
  // session after the asynchronous body read (a logout, reset or replaced session meanwhile → 403, nothing
  // written), and the response reports the EFFECTIVE status: clearing the OPS restriction never lifts a
  // moderator or automated one, and `still_restricted` says so truthfully.
  r.post('/account-status', async (c) => {
    const b = await readBody(c);
    const live = sessions.get(c.get('sid'));
    if (!live || live !== c.get('session') || !canOperate(live, config)) return c.json({ error: 'forbidden' }, 403);
    if (!accountOf(b?.personaId)) return c.json({ error: 'invalid_persona' }, 400);
    if (!isAccountStatus(b?.status)) return c.json({ error: 'invalid_status' }, 400);
    const [personaId, status] = [b!.personaId as string, b!.status];
    const effective = store.transaction(() => {
      store.setAccountStatus({
        personaId,
        status,
        reasonCode: status === 'restricted' ? 'simulated_risk' : null,
        since: nowIso(),
      });
      audit('account_status_set', { persona_id: personaId, status });
      return store.getAccountState(personaId)!.status;
    });
    return c.json({ ok: true, personaId, status: effective, still_restricted: status === 'active' && effective === 'restricted' });
  });

  r.post('/manager-requests', async (c) => {
    const b = await readBody(c);
    const recipient = typeof b?.recipientId === 'string' ? store.getRecipient(b.recipientId) : undefined;
    if (!recipient) return c.json({ error: 'not_found' }, 404);
    const persona = typeof b?.managerId === 'string' ? store.getPersona(b.managerId) : undefined;
    if (!persona) return c.json({ error: 'invalid_persona' }, 400);
    const check = canCreateManagerRequest(
      { id: persona.id, kind: persona.kind, state: store.getAccountState(persona.id) ?? null },
      recipient,
    );
    if (!check.ok) return c.json({ error: check.error }, check.error === 'invalid_persona' ? 400 : 409);

    const id = `ma-${randomBytes(6).toString('hex')}`;
    store.transaction(() => {
      store.insertManagerAuth({
        id,
        recipient_id: recipient.id,
        manager_account_id: persona.id,
        status: 'pending',
        origin: 'demo_simulation',
        created_at: nowIso(),
        effective_at: null,
        revoked_at: null,
      });
      audit('manager_request_created', {
        simulated_actor: 'manager_request_simulation',
        authorization_id: id,
        recipient_id: recipient.id,
        from: null,
        to: 'pending',
      });
    });
    return c.json({ id, status: 'pending' }, 201);
  });

  // Entering the neutral confirmation context: the operator stops acting as any persona,
  // so no persona (least of all the manager) can be the actor of a confirmation.
  r.post('/recipient-confirmation/open', (c) => {
    c.get('session').actingPersonaId = null;
    const authorizations = store
      .listManagerAuths()
      .filter((a) => a.status !== 'revoked')
      .map((a) => {
        const recipient = store.getRecipient(a.recipient_id)!;
        return {
          id: a.id,
          recipient_id: a.recipient_id,
          recipient_display_name: store.getPersona(recipient.persona_id)!.display_name,
          manager_account_id: a.manager_account_id,
          manager_display_name: store.getPersona(a.manager_account_id)!.display_name,
          status: a.status,
          origin: a.origin,
        };
      });
    const recipients = store.listRecipients().map((r) => ({
      id: r.id,
      display_name: store.getPersona(r.persona_id)!.display_name,
      has_account: r.self_account_id !== null,
    }));
    return c.json({ authorizations, recipients });
  });

  r.post('/recipient-confirmation', async (c) => {
    if (!canUseConfirmationContext(c.get('session'), config)) {
      return c.json({ error: 'confirmation_context_required' }, 409);
    }
    const b = await readBody(c);
    if (!isDecision(b?.decision)) return c.json({ error: 'invalid_decision' }, 400);
    const decision = b!.decision;
    const authorizationId = typeof b?.authorizationId === 'string' ? b.authorizationId : '';

    // Synchronous from here: read, re-check and write in one serialized transaction.
    let outcome: { ok: true; status: string } | { ok: false; code: 404 | 409; error: string };
    try {
      outcome = store.transaction(() => {
        // The acting persona is re-checked under the lock, after the awaited body read.
        if (!canUseConfirmationContext(c.get('session'), config)) {
          return { ok: false as const, code: 409 as const, error: 'confirmation_context_required' };
        }
        const auths = store.listManagerAuths();
        const auth = auths.find((a) => a.id === authorizationId);
        if (!auth) return { ok: false as const, code: 404 as const, error: 'not_found' };
        const next = nextAuthStatus(auth.status, decision);
        if (next === null) return { ok: false as const, code: 409 as const, error: 'invalid_transition' };
        if (decision === 'confirm') {
          const state = store.getAccountState(auth.manager_account_id);
          const check = state ? canActivateManager(auth, state, auths) : { ok: false as const, error: 'manager_not_eligible' };
          if (!check.ok) return { ok: false as const, code: 409 as const, error: check.error };
        }
        // M06 (OD-M6-9 Option B; F1, F3): revoking an ACTIVE manager also ends that manager's
        // bookings and live proposals for this recipient, phase-aware, inside THIS transaction
        // (never a nested one). Any failure throws and the whole revocation rolls back.
        // M07 (AUTH-M07-B2 §9): the composed revocation dispatches each booking to exactly one of the
        // accepted M06 path or the M07 visit matrix, with ONE effective time for both and for this row.
        let at = nowIso();
        let composed = false;
        if (next === 'revoked' && auth.status === 'active') {
          at = revokeAuthorityInTx(store, { authorizationId: auth.id, managerId: auth.manager_account_id, recipientId: auth.recipient_id, now: new Date(now()) }).at.toISOString();
          composed = true;
        }
        store.setManagerAuthStatus(auth.id, next, at);
        const detail = {
          simulated_actor: 'recipient_confirmation_simulation',
          authorization_id: auth.id,
          recipient_id: auth.recipient_id,
          from: auth.status,
          to: next,
        };
        const operation = next === 'active' ? 'manager_authorization_activated' : 'manager_authorization_revoked';
        // The composed revocation stamps its route audit with the same effective time (review Low-3);
        // every other decision keeps the accepted M02 audit unchanged.
        if (composed) store.appendAudit({ actor: 'operator', operation, detail: JSON.stringify(detail), at });
        else audit(operation, detail);
        return { ok: true as const, status: next };
      });
    } catch (e) {
      // Defence in depth: the database index refuses a second active manager.
      if (isUniqueViolation(e)) return c.json({ error: 'active_manager_exists' }, 409);
      throw e;
    }
    if (!outcome.ok) return c.json({ error: outcome.error }, outcome.code);
    return c.json({ id: authorizationId, status: outcome.status });
  });

  // ---- M06 Batch 2 (R1, B2-Q2 Option C): OPS-simulated visit consent, accountless recipients only --
  // Entering the neutral context: the operator stops acting as any persona. Lists only bookings
  // with a currently actionable recipient decision (pending grant/refuse/withdraw, confirmed
  // withdrawal before or during the window). No price, no D3, no decline count, no account ids.
  r.post('/visit-consent/open', (c) => {
    c.get('session').actingPersonaId = null;
    const items = opsVisitConsentItems(store, new Date(now()));
    return c.json({ items, total: items.length });
  });

  // F-A2: the accepted recordConsentOps order applies: context (409) → body (400) → not_found.
  r.post('/visit-consent', async (c) => {
    const b = await readBody(c);
    const at = new Date(now());
    const res = recordConsentOps(store, { session: c.get('session'), config, input: b, now: at });
    if (!res.ok) return sendError(c, res);
    const view = opsBookingViewFor(store, res.booking.id, at);
    return view ? c.json(view) : c.json({ error: 'server_error' }, 500);
  });

  return r;
}
