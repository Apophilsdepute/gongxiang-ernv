// 我的: the acting persona's profile and editable 个人简介.
// Name, role label, area and bio are fictional content: shown as stored, never translated.
import { useEffect, useState } from 'preact/hooks';
import { isValidBio, MAX_BIO_CHARS } from '../../domain/access.ts';
import { api } from '../api.ts';
import { type MessageKey, useI18n } from '../i18n.ts';
import type { ScreenProps } from '../session.ts';

type Me = { id: string; display_name: string; age: number; area_label: string; role_label: string; bio: string };

function NoPersona({ operator }: { operator: boolean }) {
  const { t } = useI18n();
  return (
    <div class="card empty">
      <h2>{t(operator ? 'me.none.title' : 'me.guest.title')}</h2>
      <p>{t(operator ? 'me.none.body' : 'me.guest.body')}</p>
      <a class={operator ? 'btn' : 'btn secondary'} href="#/demo">
        {t(operator ? 'me.none.link' : 'me.guest.link')}
      </a>
    </div>
  );
}

function Profile({ refreshSession }: ScreenProps) {
  const { t } = useI18n();
  const [me, setMe] = useState<Me | null>(null);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<MessageKey | null>(null);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    api.get<Me>('/api/me').then((res) => {
      if (res.status === 200 && res.data) setMe(res.data);
      else void refreshSession();
    });
  }, []);

  async function save() {
    if (pending || !isValidBio(draft)) return;
    setPending(true);
    setError(null);
    const res = await api.patch<{ bio: string }>('/api/me/bio', { bio: draft });
    setPending(false);
    if (res.status === 200 && res.data && me) {
      setMe({ ...me, bio: res.data.bio });
      setEditing(false);
      setSaved(true);
    } else if (res.status === 401) {
      void refreshSession();
    } else {
      setError(res.status === 0 ? 'error.offline' : 'me.bio.failed');
    }
  }

  if (!me) return <p class="muted">{t('common.loading')}</p>;
  const length = [...draft].length;
  return (
    <>
      <div class="card">
        <h2>{me.display_name}</h2>
        <p>
          {me.role_label} · {t('me.age', { age: me.age })} · {me.area_label}
        </p>
        <p class="muted">{t('me.fictional')}</p>
      </div>
      <div class="card">
        <h2>{t('me.bio.title')}</h2>
        {editing ? (
          <>
            <label class="field">
              <span class="muted">{t('me.bio.counter', { count: length, max: MAX_BIO_CHARS })}</span>
              <textarea
                value={draft}
                maxLength={MAX_BIO_CHARS * 2}
                onInput={(e) => setDraft(e.currentTarget.value)}
                disabled={pending}
                aria-label={t('me.bio.title')}
              />
            </label>
            {length > MAX_BIO_CHARS && <p class="error">{t('me.bio.tooLong', { max: MAX_BIO_CHARS })}</p>}
            {error && <p class="error">{t(error)}</p>}
            <p />
            <div class="btn-row">
              <button type="button" class="btn secondary" onClick={() => setEditing(false)} disabled={pending}>
                {t('me.bio.cancel')}
              </button>
              <button type="button" class="btn" onClick={save} disabled={pending || !isValidBio(draft)}>
                {pending ? t('me.bio.saving') : t('me.bio.save')}
              </button>
            </div>
          </>
        ) : (
          <>
            <p class="bio">{me.bio}</p>
            {saved && <p class="muted">{t('me.bio.saved')}</p>}
            <button
              type="button"
              class="btn secondary"
              onClick={() => {
                setDraft(me.bio);
                setSaved(false);
                setEditing(true);
              }}
            >
              {t('me.bio.edit')}
            </button>
          </>
        )}
      </div>
    </>
  );
}

export function MeScreen(props: ScreenProps) {
  return props.session.actingPersonaId ? <Profile {...props} /> : <NoPersona operator={props.session.operator} />;
}
