// M09 Batch 3 (M09_PLAN.md §H, §C.2; OD-M9-18/19): 媒体授权 (#/media-auth). Simulated standing authorization,
// labelled 模拟授权 · 非真实同意书.
// - A recipient with her own account grants and revokes for herself. The asset choices for a selected scope
//   come ONLY from the server's listing for her own recipient entry (OD-M9-B3-T0 G1); publisher choices come
//   from the existing M08 member directory. The server revalidates everything in the grant transaction.
// - A family manager with a currently active manager authorization may only WITHDRAW (protective); the screen
//   offers no grant for a manager entry and the server refuses one (not_recipient_self).
// - A publisher sees the grants naming them (no grantor identity beyond the label).
import { useState } from 'preact/hooks';
import { type AccountAuthList, type AssetChoice, type AuthView, errCode, m9ErrorKey, newClientId, titleOf, useM9Live } from '../community.ts';
import { useI18n } from '../i18n.ts';
import { type Members, mutate, useMsgLive } from '../messaging.ts';
import type { ScreenProps } from '../session.ts';
import { beijingTime } from '../visit.ts';
import { Loading, modeOf } from './Community.tsx';

export type GrantDraft = { publisher: string; kinds: ('photo' | 'video')[]; scope: 'all_depicting_at_grant' | 'selected'; assets: string[] };

/** The grant body; `selected` sends only asset ids that the server listed for this recipient. */
export function grantBody(recipientId: string, d: GrantDraft, listed: readonly AssetChoice[], clientId: string) {
  const allowed = new Set(listed.map((a) => a.asset_id));
  const assets = d.assets.filter((a) => allowed.has(a));
  return {
    client_id: clientId,
    recipient_id: recipientId,
    publisher_handle: d.publisher,
    kinds: [...d.kinds].sort(),
    media_scope: d.scope,
    ...(d.scope === 'selected' ? { asset_ids: assets } : {}),
  };
}

export function GrantForm({
  recipient,
  publishers,
  submit,
}: {
  recipient: { id: string; display_name: string; assets: AssetChoice[] };
  publishers: { handle: string; display_name: string }[];
  submit: (body: Record<string, unknown>) => Promise<string | null>;
}) {
  const { t, locale } = useI18n();
  const [d, setD] = useState<GrantDraft>({ publisher: '', kinds: ['photo'], scope: 'all_depicting_at_grant', assets: [] });
  const [clientId, setClientId] = useState(newClientId);
  const [note, setNote] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const toggleKind = (k: 'photo' | 'video') => setD((x) => ({ ...x, kinds: x.kinds.includes(k) ? x.kinds.filter((y) => y !== k) : [...x.kinds, k] }));
  const toggleAsset = (a: string) => setD((x) => ({ ...x, assets: x.assets.includes(a) ? x.assets.filter((y) => y !== a) : [...x.assets, a] }));
  const ready = d.publisher !== '' && d.kinds.length > 0 && (d.scope === 'all_depicting_at_grant' || d.assets.length > 0);
  async function go() {
    if (!ready || pending) return;
    setPending(true);
    const res = await submit(grantBody(recipient.id, d, recipient.assets, clientId));
    setPending(false);
    setNote(res);
    if (res === t('m9.auth.granted')) {
      setClientId(newClientId());
      setD({ publisher: '', kinds: ['photo'], scope: 'all_depicting_at_grant', assets: [] });
    }
  }
  return (
    <div class="card" data-testid="grant-form" data-recipient={recipient.id}>
      <h2>{t('m9.auth.grantFor', { name: recipient.display_name })}</h2>
      <label class="field">
        <span>{t('m9.auth.publisher')}</span>
        <select data-testid="grant-publisher" value={d.publisher} onChange={(e) => setD((x) => ({ ...x, publisher: e.currentTarget.value }))}>
          <option value="">{t('m9.auth.choosePublisher')}</option>
          {publishers.map((p) => (
            <option key={p.handle} value={p.handle}>
              {p.display_name}
            </option>
          ))}
        </select>
      </label>
      <fieldset class="field">
        <legend>{t('m9.auth.kinds')}</legend>
        {(['photo', 'video'] as const).map((k) => (
          <label key={k} class="m9-check">
            <input type="checkbox" data-testid={`grant-kind-${k}`} checked={d.kinds.includes(k)} onChange={() => toggleKind(k)} /> {t(k === 'photo' ? 'm9.kind.photo' : 'm9.kind.video')}
          </label>
        ))}
      </fieldset>
      <fieldset class="field">
        <legend>{t('m9.auth.scope')}</legend>
        <label class="m9-check">
          <input type="radio" name={`scope-${recipient.id}`} data-testid="grant-scope-all" checked={d.scope === 'all_depicting_at_grant'} onChange={() => setD((x) => ({ ...x, scope: 'all_depicting_at_grant' }))} /> {t('m9.auth.scopeAll')}
        </label>
        <label class="m9-check">
          <input type="radio" name={`scope-${recipient.id}`} data-testid="grant-scope-selected" checked={d.scope === 'selected'} onChange={() => setD((x) => ({ ...x, scope: 'selected' }))} /> {t('m9.auth.scopeSelected')}
        </label>
        {d.scope === 'selected' && (
          <div data-testid="grant-assets">
            {recipient.assets.length === 0 ? (
              <p class="muted">{t('m9.compose.noMedia')}</p>
            ) : (
              recipient.assets.map((a) => (
                <label key={a.asset_id} class="m9-check" data-testid="grant-asset" data-asset={a.asset_id}>
                  <input type="checkbox" checked={d.assets.includes(a.asset_id)} onChange={() => toggleAsset(a.asset_id)} /> {titleOf(a.title, locale)}
                </label>
              ))
            )}
          </div>
        )}
      </fieldset>
      {!ready && (
        <p class="muted" id={`grant-need-${recipient.id}`} data-testid="grant-need">
          {t('vi5.auth.needFields')}
        </p>
      )}
      <button type="button" class="btn" data-testid="grant-submit" disabled={!ready || pending} aria-describedby={ready ? undefined : `grant-need-${recipient.id}`} onClick={() => void go()}>
        {t('m9.auth.grant')}
      </button>
      {note && (
        <p class="notice" role="status" data-testid="grant-note">
          {note}
        </p>
      )}
    </div>
  );
}

export function AuthList({ list, canRevoke, revoke, testid }: { list: AuthView[]; canRevoke: (a: AuthView) => boolean; revoke?: (a: AuthView) => void; testid: string }) {
  const { t, locale } = useI18n();
  if (list.length === 0) return <p class="muted" data-testid={`${testid}-empty`}>{t('m9.auth.none')}</p>;
  return (
    <div class="card" data-testid={testid}>
      {list.map((a) => (
        <div class="row m9-auth" key={a.id} data-testid="auth-item" data-auth={a.id} data-status={a.status}>
          <span>
            <strong>{a.recipient_display_name}</strong>
            {a.publisher && <small> → {a.publisher.display_name}</small>}
            <small class="muted">
              {a.kinds.map((k) => t(k === 'photo' ? 'm9.kind.photo' : 'm9.kind.video')).join(' / ')}
              {a.media_scope ? ` · ${t(a.media_scope === 'selected' ? 'm9.auth.scopeSelected' : 'm9.auth.scopeAll')}` : ''}
              {a.asset_titles.length > 0 ? ` · ${a.asset_titles.map((x) => titleOf(x, locale)).join(', ')}` : ''}
            </small>
            <small class="muted">
              {t(a.status === 'active' ? 'm9.auth.active' : 'm9.auth.revoked')} · {beijingTime(a.status === 'active' ? a.granted_at : a.revoked_at)}
              {a.revoked_via ? ` · ${t(a.revoked_via === 'manager_withdrawal' ? 'm9.auth.viaManager' : a.revoked_via === 'ops_simulated_recipient' ? 'm9.auth.viaOps' : 'm9.auth.viaSelf')}` : ''}
            </small>
          </span>
          {a.status === 'active' && canRevoke(a) && revoke && (
            <button type="button" class="btn danger small" data-testid="auth-revoke" onClick={() => revoke(a)}>
              {t('m9.auth.revoke')}
            </button>
          )}
        </div>
      ))}
    </div>
  );
}

export function MediaAuth({ session }: ScreenProps) {
  const { t } = useI18n();
  const member = modeOf(session) === 'member';
  const live = useM9Live<AccountAuthList>(member ? '/api/media-authorizations' : null, 'member');
  const self = live.data?.recipients.find((r) => r.relation === 'self');
  const members = useMsgLive<Members>(member && self ? '/api/messages/members' : null, 15000);
  const [note, setNote] = useState<string | null>(null);
  if (!member) return <Loading status={401} />;
  if (live.status !== 200 || !live.data) return <Loading status={live.status} />;
  const data = live.data;
  const relation = new Map(data.recipients.map((r) => [r.id, r.relation]));
  async function grant(body: Record<string, unknown>): Promise<string | null> {
    const r = await mutate('/api/media-authorizations', body);
    live.reload();
    if (r.kind === 'unavailable') return t('error.msg.neutral');
    if (r.kind !== 'done') return null;
    return r.status === 201 || r.status === 200 ? t('m9.auth.granted') : t(m9ErrorKey(r.status, errCode(r.data)));
  }
  async function revoke(a: AuthView) {
    const r = await mutate<{ withdrawn_post_count: number }>(`/api/media-authorizations/${a.id}/revoke`, { expected_version: a.version });
    if (r.kind === 'done') setNote(r.status === 200 ? t('m9.auth.revokedNote', { n: r.data?.withdrawn_post_count ?? 0 }) : t(m9ErrorKey(r.status, errCode(r.data))));
    live.reload();
  }
  const publishers = members.status === 200 && members.data ? members.data.members.filter((m) => !m.blocked_by_me) : [];
  return (
    <>
      <p class="sim-badge" data-testid="media-auth-label">
        {t('m9.auth.label')}
      </p>
      {self && self.assets && <GrantForm recipient={{ id: self.id, display_name: self.display_name, assets: self.assets }} publishers={publishers} submit={grant} />}
      {data.recipients.some((r) => r.relation === 'manager') && (
        <p class="muted" data-testid="manager-hint">
          {t('m9.auth.managerHint')}
        </p>
      )}
      <h2 class="section-title">{t('m9.auth.forMine')}</h2>
      <AuthList list={data.for_my_recipients} canRevoke={(a) => a.recipient_id !== undefined && relation.has(a.recipient_id)} revoke={(a) => void revoke(a)} testid="auth-for-mine" />
      <h2 class="section-title">{t('m9.auth.toMe')}</h2>
      <AuthList list={data.granted_to_me} canRevoke={() => false} testid="auth-to-me" />
      {note && (
        <p class="notice" role="status" data-testid="auth-note">
          {note}
        </p>
      )}
    </>
  );
}
