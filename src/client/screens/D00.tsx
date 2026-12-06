// D00 演示入口 (WF_D00): operator login, then choose a fictional persona.
// Persona names and role labels are fixture content and are shown as stored.
import { useEffect, useState } from 'preact/hooks';
import { api } from '../api.ts';
import { usePresentationDataset } from '../demoInfo.ts';
import { announceIdentityChange } from '../identity.ts';
import { type MessageKey, useI18n } from '../i18n.ts';
import { loginErrorKey } from '../messages.ts';
import { navigate } from '../router.ts';
import type { ScreenProps } from '../session.ts';

type PersonaItem = { id: string; display_name: string; role_label: string; switchable: boolean };

function LoginForm({ refreshSession }: Pick<ScreenProps, 'refreshSession'>) {
  const { t } = useI18n();
  const [passcode, setPasscode] = useState('');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<MessageKey | null>(null);

  async function submit(e: Event) {
    e.preventDefault();
    if (pending) return;
    setPending(true);
    setError(null);
    const res = await api.post('/api/ops/login', { passcode });
    setPending(false);
    setPasscode('');
    if (res.status === 200) {
      announceIdentityChange(); // M08 IC-M8-4: only after the server confirmed the new session
      await refreshSession();
    } else setError(loginErrorKey(res.status));
  }

  return (
    <form class="card" onSubmit={submit}>
      <h2>{t('d00.login.title')}</h2>
      <label class="field">
        <span>{t('d00.login.passcode')}</span>
        <input
          type="password"
          value={passcode}
          onInput={(e) => setPasscode(e.currentTarget.value)}
          autoComplete="current-password"
          required
        />
      </label>
      {error && <p class="error">{t(error)}</p>}
      <p />
      <button type="submit" class="btn" disabled={pending || passcode.length === 0}>
        {pending ? t('d00.login.pending') : t('d00.login.submit')}
      </button>
    </form>
  );
}

function PersonaPicker({ session, refreshSession }: ScreenProps) {
  const { t } = useI18n();
  const [personas, setPersonas] = useState<PersonaItem[] | null>(null);
  const [selected, setSelected] = useState<string | null>(session.actingPersonaId);
  const [error, setError] = useState<MessageKey | null>(null);
  const [pending, setPending] = useState(false);

  useEffect(() => {
    api.get<{ personas: PersonaItem[] }>('/api/ops/state').then((res) => {
      if (res.status === 200 && res.data) setPersonas(res.data.personas);
      else if (res.status === 403) void refreshSession();
      else setError('d00.pick.loadError');
    });
  }, []);

  async function enter() {
    if (!selected || pending) return;
    setPending(true);
    const res = await api.post('/api/ops/switch', { personaId: selected });
    setPending(false);
    if (res.status === 200) {
      announceIdentityChange(); // M08 IC-M8-4: only after the server confirmed the switch (also a re-selection)
      await refreshSession();
      navigate('me');
    } else if (res.status === 403) {
      await refreshSession();
    } else {
      setError('d00.pick.switchError');
    }
  }

  return (
    <>
      <h2 class="section-title">{t('d00.pick.title')}</h2>
      {personas === null && !error && <p class="muted">{t('common.loading')}</p>}
      {personas && (
        <ul class="persona-list">
          {personas.map((p) => (
            <li key={p.id}>
              <button
                type="button"
                class={selected === p.id ? 'persona selected' : 'persona'}
                disabled={!p.switchable}
                aria-pressed={selected === p.id}
                onClick={() => setSelected(p.id)}
              >
                {p.display_name} | {p.role_label}
                {!p.switchable && <small>{t('d00.pick.notSwitchable')}</small>}
              </button>
            </li>
          ))}
        </ul>
      )}
      {error && <p class="error">{t(error)}</p>}
      <p class="muted">{t('d00.pick.note')}</p>
      <button type="button" class="btn" disabled={!selected || pending} onClick={enter}>
        {pending ? t('d00.pick.entering') : t('d00.pick.enter')}
      </button>
      <a class="btn secondary" href="#/ops">
        {t('d00.toConsole')}
      </a>
    </>
  );
}

export function D00(props: ScreenProps) {
  const { t } = useI18n();
  const presentation = usePresentationDataset();
  return (
    <>
      {presentation && (
        <div class="card rw-presentation" role="note" data-testid="presentation-banner">
          <strong>{t('rwb3.banner.title')}</strong>
          <p class="muted">{t('rwb3.banner.body')}</p>
        </div>
      )}
      <div class="card">
        <h2>{t('d00.heading')}</h2>
        <p class="muted">{t('d00.subtitle')}</p>
      </div>
      {props.session.operator ? <PersonaPicker {...props} /> : <LoginForm refreshSession={props.refreshSession} />}
    </>
  );
}
