// M10 Batch 3 (PR-004; M10_PLAN.md §C.1, §Q.1): 我的收藏 (#/favorites) and the ♡ toggles on a companion profile.
// - Scope: the viewer's own favorites, or a managed recipient's while the viewer is live-authorized for them
//   (the server answers 404 otherwise; a hidden scope is never deleted). The scope list comes from the accepted
//   /api/me/recipients projection (managers only), so nothing here widens what the viewer may see.
// - Writes: PUT / DELETE /api/favorites/:profileId through `write` (generation and viewer bound).
import { useEffect, useState } from 'preact/hooks';
import { api } from '../api.ts';
import { useI18n } from '../i18n.ts';
import { type Favorite, m10ErrorKey, errOf, useM10, write } from '../m10.ts';
import type { ScreenProps } from '../session.ts';
import { hrefFor } from '../router.ts';
import { Loading } from './Community.tsx';

type Scope = { recipient: string | null; label: string };
type RecipientItem = { id: string; display_name: string; relation: string; can_act: boolean };

/** Own scope plus every recipient the viewer currently manages and may act for. */
function useScopes(): Scope[] | null {
  const { t } = useI18n();
  const [managed, setManaged] = useState<RecipientItem[] | null>(null);
  useEffect(() => {
    let alive = true;
    void api.get<RecipientItem[]>('/api/me/recipients').then((res) => {
      if (alive) setManaged(res.status === 200 && Array.isArray(res.data) ? res.data.filter((r) => r.relation === 'manager' && r.can_act && /^[a-z0-9-]{1,64}$/.test(r.id)) : []);
    });
    return () => {
      alive = false;
    };
  }, []);
  if (managed === null) return null;
  return [{ recipient: null, label: t('m10.fav.scopeSelf') }, ...managed.map((r) => ({ recipient: r.id, label: t('m10.fav.scopeFor', { name: r.display_name }) }))];
}

const favPath = (recipient: string | null) => (recipient === null ? '/api/favorites' : `/api/favorites?recipient=${encodeURIComponent(recipient)}`);
const favWritePath = (profileId: string, recipient: string | null) => `/api/favorites/${encodeURIComponent(profileId)}${recipient === null ? '' : `?recipient=${encodeURIComponent(recipient)}`}`;

function ScopeList({ scope }: { scope: Scope }) {
  const { t } = useI18n();
  const live = useM10<{ viewer: string; favorites: Favorite[] }>(favPath(scope.recipient));
  const [msg, setMsg] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  if (live.status !== 200 || !live.data) return <Loading status={live.status} />;
  async function remove(profileId: string) {
    if (pending) return;
    setPending(true);
    setMsg(null);
    const r = await write('DELETE', favWritePath(profileId, scope.recipient));
    setPending(false);
    if (r.kind === 'unavailable') return setMsg(t('error.msg.neutral'));
    if (r.kind !== 'done') return;
    if (r.status !== 200) setMsg(t(m10ErrorKey(r.status, errOf(r.data).code, errOf(r.data).field)));
    live.reload();
  }
  const items = live.data.favorites;
  return (
    <div class="card" data-testid="fav-list" data-scope={scope.recipient ?? 'self'}>
      <h2>{scope.label}</h2>
      {items.length === 0 && (
        <p class="muted" data-testid="fav-empty">
          {t('m10.fav.empty')}
        </p>
      )}
      {items.map((f) => (
        <div class="list-item" key={f.profile_id} data-testid="fav-item" data-profile={f.profile_id}>
          <a href={hrefFor('companion', f.profile_id)} data-testid="fav-open">
            <strong>{f.public_alias}</strong>
          </a>
          <button type="button" class="btn secondary small" disabled={pending} data-testid="fav-remove" onClick={() => void remove(f.profile_id)}>
            {t('m10.fav.remove')}
          </button>
        </div>
      ))}
      {msg && (
        <p class="error" role="status" data-testid="fav-error">
          {msg}
        </p>
      )}
    </div>
  );
}

export function Favorites(_: ScreenProps) {
  const { t } = useI18n();
  const scopes = useScopes();
  if (scopes === null) return <p class="muted">{t('common.loading')}</p>;
  return (
    <>
      <p class="muted">{t('m10.fav.hint')}</p>
      {scopes.map((s) => (
        <ScopeList key={s.recipient ?? 'self'} scope={s} />
      ))}
      <a class="btn secondary" href="#/discover">
        {t('m10.fav.discover')}
      </a>
    </>
  );
}

function Toggle({ profileId, scope }: { profileId: string; scope: Scope }) {
  const { t } = useI18n();
  const live = useM10<{ viewer: string; favorites: Favorite[] }>(favPath(scope.recipient));
  const [pending, setPending] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  if (live.status !== 200 || !live.data) return null;
  const on = live.data.favorites.some((f) => f.profile_id === profileId);
  async function toggle() {
    if (pending) return;
    setPending(true);
    setMsg(null);
    const r = await write(on ? 'DELETE' : 'PUT', favWritePath(profileId, scope.recipient));
    setPending(false);
    if (r.kind === 'unavailable') return setMsg(t('error.msg.neutral'));
    if (r.kind !== 'done') return;
    if (r.status !== 200) setMsg(t(m10ErrorKey(r.status, errOf(r.data).code, errOf(r.data).field)));
    live.reload();
  }
  return (
    <div class="row wrap" data-testid="fav-toggle-row" data-scope={scope.recipient ?? 'self'}>
      <span>{scope.label}</span>
      <button type="button" class={on ? 'btn small' : 'btn secondary small'} aria-pressed={on} disabled={pending} data-testid="fav-toggle" data-on={String(on)} onClick={() => void toggle()}>
        {on ? `♥ ${t('m10.fav.saved')}` : `♡ ${t('m10.fav.save')}`}
      </button>
      {msg && (
        <small class="error" role="status" data-testid="fav-toggle-error">
          {msg}
        </small>
      )}
    </div>
  );
}

/** The ♡ toggles on a companion profile: one per scope the viewer may use now. */
export function FavoriteToggles({ profileId }: { profileId: string }) {
  const { t } = useI18n();
  const scopes = useScopes();
  if (scopes === null || !/^[a-z0-9-]{1,64}$/.test(profileId)) return null;
  return (
    <div class="card" data-testid="fav-toggles">
      <h2>{t('m10.fav.title')}</h2>
      {scopes.map((s) => (
        <Toggle key={s.recipient ?? 'self'} profileId={profileId} scope={s} />
      ))}
    </div>
  );
}
