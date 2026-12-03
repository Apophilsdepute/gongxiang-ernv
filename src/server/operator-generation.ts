// M09 Batch 2 (AUTH-M09-B2; M09_PLAN.md §D.1; OD-M9-35): the operator-generation guard for the OPS recipient-
// simulation context, which has NO acting persona (so the M08 `liveIdentity` cannot serve it; messages.ts is
// unchanged). It binds an OPS mutation to the session's generation token exactly as `liveIdentity` binds an
// account mutation: a persona switch, clearing a persona, a reset, a logout or a replaced session between
// the start of the request and the end of its body read invalidates it.
import type { Context } from 'hono';
import { canOperate } from '../domain/access.ts';
import type { AppEnv, AppServices } from './app.ts';
import { readObjectBody } from './routes/orders.ts';
import { GENERATION_TOKEN_RE } from './session.ts';

export const OPS_CONTEXT = 'ops_recipient_simulation';
export type OpsWho = { epoch: string; generation: string };
type Fail = { ok: false; res: Response };

export function operatorGeneration({ store, sessions, config }: Pick<AppServices, 'store' | 'sessions' | 'config'>, onEpoch: (epoch: string) => void = () => {}) {
  const opsWho = (c: Context<AppEnv>): OpsWho | { error: 'forbidden' | 'context_requires_no_persona' } => {
    const epoch = store.meta('reset_epoch') ?? '0';
    onEpoch(epoch);
    const session = c.get('session');
    const generation = sessions.generationToken(session);
    if (generation) c.header('X-Session-Generation', generation);
    if (!canOperate(session, config) || !generation) return { error: 'forbidden' };
    if (session.actingPersonaId != null) return { error: 'context_requires_no_persona' };
    return { epoch, generation };
  };
  const refuse = (c: Context, error: string, status: 400 | 401 | 403 | 409) => c.json({ error, context: OPS_CONTEXT }, status);
  const start = (c: Context<AppEnv>): OpsWho | Fail => {
    const w = opsWho(c);
    if ('error' in w) return { ok: false, res: w.error === 'forbidden' ? c.json({ error: 'forbidden' }, 403) : refuse(c, w.error, 409) };
    return w;
  };
  async function opsWriteBody(c: Context<AppEnv>, s: OpsWho): Promise<{ ok: true; body: Record<string, unknown> } | Fail> {
    const body = await readObjectBody(c);
    if (sessions.get(c.get('sid')) !== c.get('session')) {
      c.header('X-Session-Generation', undefined);
      return { ok: false, res: c.json({ error: 'login_required' }, 401) };
    }
    const w = opsWho(c);
    if ('error' in w || w.epoch !== s.epoch || w.generation !== s.generation) return { ok: false, res: refuse(c, 'operator_context_changed', 409) };
    const expected = c.req.header('x-expected-generation');
    if (expected === undefined || !GENERATION_TOKEN_RE.test(expected)) return { ok: false, res: refuse(c, 'generation_required', 400) };
    if (expected !== w.generation) return { ok: false, res: refuse(c, 'operator_context_changed', 409) };
    if (body === null || body === undefined) return { ok: false, res: c.json({ error: 'invalid_body', field: 'body', context: OPS_CONTEXT }, 400) };
    if ('expected_viewer' in body) return { ok: false, res: c.json({ error: 'invalid_body', field: 'expected_viewer', context: OPS_CONTEXT }, 400) };
    if (body.expected_context !== OPS_CONTEXT) return { ok: false, res: c.json({ error: 'invalid_body', field: 'expected_context', context: OPS_CONTEXT }, 400) };
    return { ok: true, body };
  }
  return { start, opsWriteBody };
}
