// AUTH-AUDIENCE-MVP: 体验青助助 — the audience instance's welcome screen. Shown only when the server reports an
// audience session without a joined account. The visitor picks a role; the SERVER proposes a fictional identity
// (regenerate allowed) and creates the account on 加入. The client sends only the candidate token and the event
// code; it never sends an id or a name. Nothing is stored in the browser beyond the server's session cookie.
import { useEffect, useState } from 'preact/hooks';
import { api } from '../api.ts';
import { type MessageKey, useI18n } from '../i18n.ts';
import { Mascot } from '../mascot/Mascot.tsx';

type Role = 'student' | 'family' | 'elder';
type Status = { admission: 'open' | 'closed'; eventCodeRequired: boolean; full: boolean; joined: boolean };
type Candidate = {
  candidate: string;
  role: Role;
  displayName: string;
  age: number;
  area: string;
  bio: string;
  recipientName?: string;
  recipientAge?: number;
  headline?: string;
};

const ROLES: Role[] = ['student', 'family', 'elder'];
const ERRORS = new Set(['admission_closed', 'event_code_invalid', 'audience_full', 'rate_limited', 'candidate_expired']);

/** The event code from the QR link's fragment (`#code=…`), read once and kept in memory only. */
let codeFromLink: string | null = null;
export function captureEventCode(): void {
  const m = /(?:^#|[#&?])code=([A-Za-z0-9_-]{6,64})/.exec(location.hash);
  if (m) {
    codeFromLink = m[1]!;
    history.replaceState(history.state, '', location.pathname + location.search + '#/community');
  }
}

export function AudienceWelcome({ onJoined }: { onJoined: () => Promise<void> | void }) {
  const { t } = useI18n();
  const [status, setStatus] = useState<Status | null>(null);
  const [role, setRole] = useState<Role | null>(null);
  const [cand, setCand] = useState<Candidate | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<MessageKey | null>(null);
  const [code, setCode] = useState(codeFromLink ?? '');

  const loadStatus = async () => {
    const r = await api.get<Status>('/api/audience/status');
    if (r.status === 200 && r.data) setStatus(r.data);
  };
  useEffect(() => void loadStatus(), []);

  const propose = async (r: Role) => {
    setRole(r);
    setBusy(true);
    setError(null);
    const res = await api.get<Candidate>(`/api/audience/candidate?role=${r}`);
    setBusy(false);
    if (res.status === 200 && res.data) setCand(res.data);
    else setError(res.status === 429 ? 'aud.error.rate_limited' : 'aud.error.generic');
  };

  const join = async () => {
    if (!cand || busy) return;
    setBusy(true);
    setError(null);
    const res = await api.post<{ ok?: boolean; error?: string }>('/api/audience/join', { candidate: cand.candidate, eventCode: code.trim() });
    if (res.status === 200 || res.status === 201) {
      await onJoined();
      return;
    }
    setBusy(false);
    const e = res.data?.error;
    setError(e && ERRORS.has(e) ? (`aud.error.${e}` as MessageKey) : 'aud.error.generic');
    if (e === 'admission_closed' || e === 'audience_full') void loadStatus();
  };

  const closed = status?.admission === 'closed';
  return (
    <div class="aud-welcome" data-testid="aud-welcome">
      <div class="aud-hero">
        <Mascot animation="greeting" mode="once" size={128} class="aud-mascot" />
        <h1>{t('aud.title')}</h1>
        <p class="aud-subtitle">{t('aud.subtitle')}</p>
      </div>
      <p class="aud-notice" role="note" data-testid="aud-notice">
        {t('aud.notice')}
      </p>
      {status === null ? (
        <p class="muted">{t('common.loading')}</p>
      ) : status.full ? (
        <p class="notice" role="status">{t('aud.full')}</p>
      ) : closed ? (
        <div class="card">
          <p role="status">{t('aud.closed')}</p>
          <button class="btn secondary" type="button" onClick={() => void loadStatus()}>
            {t('aud.regenerate')}
          </button>
        </div>
      ) : !cand ? (
        <section aria-labelledby="aud-pick">
          <h2 id="aud-pick" class="aud-pick">{t('aud.pick')}</h2>
          <div class="aud-roles">
            {ROLES.map((r) => (
              <button key={r} type="button" class="aud-role" data-testid={`aud-role-${r}`} disabled={busy} aria-pressed={role === r} onClick={() => void propose(r)}>
                <span class="aud-role-title">{t(`aud.role.${r}` as MessageKey)}</span>
                <span class="aud-role-hint">{t(`aud.role.${r}.hint` as MessageKey)}</span>
              </button>
            ))}
          </div>
        </section>
      ) : (
        <section class="card aud-candidate" data-testid="aud-candidate" aria-live="polite">
          <p class="muted">{t('aud.candidate')}</p>
          <div class="aud-id">
            <span class="aud-avatar" aria-hidden="true">{cand.displayName.slice(0, 1)}</span>
            <div>
              <h2 data-testid="aud-name">{cand.displayName}</h2>
              <p class="muted">{t('aud.candidate.age', { age: cand.age, area: cand.area })}</p>
              <span class="badge">{t('aud.simulated')}</span>
            </div>
          </div>
          <p>{cand.bio}</p>
          {cand.headline && <p class="muted">{cand.headline}</p>}
          {cand.recipientName && <p>{t('aud.candidate.recipient', { name: cand.recipientName, age: cand.recipientAge ?? '' })}</p>}
          {status.eventCodeRequired && codeFromLink === null && (
            <label class="field">
              <span>{t('aud.code')}</span>
              <input data-testid="aud-code" value={code} maxLength={64} autoComplete="off" onInput={(e) => setCode((e.target as HTMLInputElement).value)} />
              <span class="muted">{t('aud.code.hint')}</span>
            </label>
          )}
          <div class="aud-actions">
            <button class="btn" type="button" data-testid="aud-join" disabled={busy} onClick={() => void join()}>
              {busy ? t('aud.joining') : t('aud.join')}
            </button>
            <button class="btn secondary" type="button" data-testid="aud-regenerate" disabled={busy} onClick={() => void propose(cand.role)}>
              {t('aud.regenerate')}
            </button>
            <button class="btn secondary" type="button" disabled={busy} onClick={() => (setCand(null), setRole(null))}>
              {t('aud.back')}
            </button>
          </div>
        </section>
      )}
      {error && (
        <p class="error" role="alert" data-testid="aud-error">
          {t(error)}
        </p>
      )}
    </div>
  );
}
