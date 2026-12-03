// M09 Batch 3 (M09_PLAN.md §H, §D.1; OD-M9-18): OPS 模拟受助老人本人确认 — simulated media authorization for
// ACCOUNTLESS recipients only, behind the operator-generation guard. The operator must have no acting persona
// (the server answers context_requires_no_persona otherwise). Recipients, their depicting assets and the
// publisher choices come only from the OPS listing (OD-M9-B3-T0 G1, G2); the grant transaction revalidates
// everything. Writes are bound to the established generation token; a persona switch, logout or reset during
// an operation discards it and remounts this panel. Simulation only: no real consent is recorded.
import { useState } from 'preact/hooks';
import { type AuthView, errCode, m9ErrorKey, type OpsAuthList, opsMutate, useM9Live } from '../community.ts';
import { useI18n } from '../i18n.ts';
import type { ScreenProps } from '../session.ts';
import { AuthList, GrantForm } from './MediaAuth.tsx';

export function OpsMediaAuth({ session }: ScreenProps) {
  const { t } = useI18n();
  const eligible = session.operator && !session.actingPersonaId;
  const live = useM9Live<OpsAuthList>(eligible ? '/api/ops/media-authorizations' : null, 'ops');
  const [note, setNote] = useState<string | null>(null);
  if (!session.operator) return <p class="muted" data-testid="ops-media-denied">{t('ops.notOperator.title')}</p>;
  if (session.actingPersonaId) return <p class="notice" data-testid="ops-media-persona">{t('m9.ops.clearPersona')}</p>;
  if (live.status !== 200 || !live.data) return <p class="muted">{t(live.status === null ? 'common.loading' : 'm9.ops.changed')}</p>;
  const data = live.data;
  async function grant(body: Record<string, unknown>): Promise<string | null> {
    const r = await opsMutate('/api/ops/media-authorizations', body);
    live.reload();
    if (r.kind === 'unavailable') return t('error.msg.neutral');
    if (r.kind === 'stale') return null;
    return r.status === 201 || r.status === 200 ? t('m9.auth.granted') : t(m9ErrorKey(r.status, errCode(r.data)));
  }
  async function revoke(a: AuthView) {
    const r = await opsMutate<{ withdrawn_post_count: number }>(`/api/ops/media-authorizations/${a.id}/revoke`, { expected_version: a.version });
    if (r.kind === 'done') setNote(r.status === 200 ? t('m9.auth.revokedNote', { n: r.data?.withdrawn_post_count ?? 0 }) : t(m9ErrorKey(r.status, errCode(r.data))));
    live.reload();
  }
  return (
    <>
      <p class="sim-badge" data-testid="ops-media-label">
        {t('m9.ops.label')}
      </p>
      {data.recipients.map((r) => (
        <GrantForm key={r.id} recipient={r} publishers={data.publishers} submit={grant} />
      ))}
      <h2 class="section-title">{t('m9.ops.list')}</h2>
      <AuthList list={data.authorizations} canRevoke={() => true} revoke={(a) => void revoke(a)} testid="ops-auth-list" />
      {note && (
        <p class="notice" role="status" data-testid="auth-note">
          {note}
        </p>
      )}
    </>
  );
}
