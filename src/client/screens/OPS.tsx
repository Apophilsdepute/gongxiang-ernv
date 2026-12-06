// OPS 演示控制台 (WF_OPS): fixture version, current persona, switch, guarded reset.
import { useEffect, useRef, useState } from 'preact/hooks';
import { RESET_CONFIRM_WORDS } from '../../domain/access.ts';
import { api } from '../api.ts';
import { usePresentationDataset } from '../demoInfo.ts';
import { announceIdentityChange } from '../identity.ts';
import { ConfirmDialog } from '../components/ConfirmDialog.tsx';
import { type MessageKey, useI18n } from '../i18n.ts';
import { resetErrorKey } from '../messages.ts';
import { navigate } from '../router.ts';
import type { ScreenProps } from '../session.ts';

type OpsState = {
  fixtureVersion: string;
  resetEpoch: number;
  actingPersonaId: string | null;
  personas: { id: string; display_name: string; role_label: string }[];
};

function NotOperator() {
  const { t } = useI18n();
  return (
    <div class="card">
      <h2>{t('ops.notOperator.title')}</h2>
      <p>{t('ops.notOperator.body')}</p>
      <a class="btn" href="#/demo">
        {t('ops.notOperator.link')}
      </a>
    </div>
  );
}

function Console({ refreshSession }: ScreenProps) {
  const { t, locale } = useI18n();
  const [state, setState] = useState<OpsState | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const presentation = usePresentationDataset();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<MessageKey | null>(null);
  const inFlight = useRef(false); // blocks a second submission before re-render

  useEffect(() => {
    api.get<OpsState>('/api/ops/state').then((res) => {
      if (res.status === 200 && res.data) setState(res.data);
      else if (res.status === 403) void refreshSession();
    });
  }, []);

  async function confirmReset() {
    if (inFlight.current) return;
    inFlight.current = true;
    setPending(true);
    setError(null);
    const intent = await api.post<{ token: string }>('/api/ops/reset-intent');
    const res = intent.data
      ? await api.post('/api/ops/reset', { token: intent.data.token, confirmText: RESET_CONFIRM_WORDS[locale] })
      : intent;
    inFlight.current = false;
    setPending(false);
    // On success the reset epoch changes and App resets all client state.
    if (res.status === 200) {
      announceIdentityChange(); // M08 IC-M8-4: only after the server confirmed the reset
      setDialogOpen(false);
    }
    else {
      setError(resetErrorKey(res.status));
      if (res.status === 403) void refreshSession();
    }
  }

  async function logout() {
    const out = await api.post('/api/ops/logout');
    if (out.status === 200) announceIdentityChange(); // M08 IC-M8-4: only after the server confirmed the logout
    await refreshSession();
    navigate('me');
  }

  const acting = state?.personas.find((p) => p.id === state.actingPersonaId);
  return (
    <>
      {presentation && (
        <div class="card rw-presentation" role="note" data-testid="presentation-banner">
          <strong>{t('rwb3.banner.title')}</strong>
          <p class="muted">{t('rwb3.banner.body')}</p>
        </div>
      )}
      <div class="card">
        <h2>{t('ops.heading')}</h2>
        <p class="muted">{t('ops.subtitle')}</p>
      </div>
      <div class="card">
        <div class="row">
          <span>{t('ops.fixtureVersion')}</span>
          <strong>{state?.fixtureVersion ?? '…'}</strong>
        </div>
        <div class="row" data-testid="current-persona">
          <span>{t('ops.currentPersona')}</span>
          <strong>{state ? (acting ? acting.display_name : t('ops.none')) : '…'}</strong>
        </div>
      </div>
      <a class="btn" href="#/demo">
        {t('ops.switch')}
      </a>
      <a class="btn secondary" href="#/ops-accounts">
        {t('ops.accountsLink')}
      </a>
      <a class="btn secondary" href="#/ops-confirm">
        {t('ops.confirmLink')}
      </a>
      {/* M06 (B3-Q1): simulated recipient visit consent for accountless recipients only. */}
      <a class="btn secondary" href="#/ops-visit-consent" data-testid="ops-visit-consent-link">
        {t('ops.visitConsentLink')}
      </a>
      {/* M07 (Batch 4): demo clock, due settlements and the accountless arrival simulation. */}
      <a class="btn secondary" href="#/ops-visits" data-testid="ops-visits-link">
        {t('ops.visitsLink')}
      </a>
      {/* M09 (Batch 3; OD-M9-B3-T0 G4): entry link only — simulated media authorization for accountless recipients. */}
      <a class="btn secondary" href="#/ops-media" data-testid="ops-media-link">
        {t('ops.mediaLink')}
      </a>
      <div class="card">
        <p>{t('ops.persist')}</p>
      </div>
      <button type="button" class="btn danger" onClick={() => setDialogOpen(true)}>
        {t('ops.reset')}
      </button>
      <p class="muted">{t('ops.resetNote')}</p>
      <button type="button" class="btn secondary" onClick={logout}>
        {t('ops.logout')}
      </button>
      {dialogOpen && (
        <ConfirmDialog
          pending={pending}
          error={error && t(error)}
          onCancel={() => {
            setDialogOpen(false);
            setError(null);
          }}
          onConfirm={confirmReset}
        />
      )}
    </>
  );
}

export function OPS(props: ScreenProps) {
  // The server also refuses every /api/ops call from non-operators (403).
  return props.session.operator ? <Console {...props} /> : <NotOperator />;
}
