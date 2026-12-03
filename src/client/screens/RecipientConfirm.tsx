// OPS · 受助老人确认（模拟）(approved decision Q1). Opening this screen asks the server to
// clear the operator's acting persona: no persona — least of all the manager — can be
// the actor of a recipient confirmation. Each decision represents a confirmation
// obtained independently outside the app; it is never real consent or verification,
// and it is only a family-manager authorization, not consent to any visit.
import { useEffect, useRef, useState } from 'preact/hooks';
import { api } from '../api.ts';
import { announceIdentityChange } from '../identity.ts';
import { type MessageKey, useI18n } from '../i18n.ts';
import { authLabelKey, opsErrorKey } from '../messages.ts';
import type { ScreenProps } from '../session.ts';

type Auth = {
  id: string;
  recipient_id: string;
  recipient_display_name: string;
  manager_account_id: string;
  manager_display_name: string;
  status: 'pending' | 'active';
  origin: string;
};
type RecipientOption = { id: string; display_name: string; has_account: boolean };
type OpenResult = { authorizations: Auth[]; recipients: RecipientOption[] };
type AccountOption = { id: string; display_name: string };

export function RecipientConfirm({ session, refreshSession }: ScreenProps) {
  const { t } = useI18n();
  const [data, setData] = useState<OpenResult | null>(null);
  const [accounts, setAccounts] = useState<AccountOption[]>([]);
  const [error, setError] = useState<MessageKey | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const inFlight = useRef(false); // blocks a double submission before re-render
  const [recipientId, setRecipientId] = useState('');
  const [managerId, setManagerId] = useState('');

  async function open() {
    const res = await api.post<OpenResult>('/api/ops/recipient-confirmation/open');
    if (res.status === 200 && res.data) {
      const opened = res.data;
      setData(opened);
      // Default to the first recipient the server listed (never a hard-coded id).
      setRecipientId((current) =>
        opened.recipients.some((r) => r.id === current) ? current : (opened.recipients[0]?.id ?? ''),
      );
    } else setError(opsErrorKey(res.status, undefined));
    if (res.status === 200) announceIdentityChange(); // M08 IC-M8-4: the server cleared the acting persona
    await refreshSession(); // the acting persona is now cleared on the server
  }

  useEffect(() => {
    if (!session.operator) return;
    void open();
    api.get<{ accounts: AccountOption[] }>('/api/ops/accounts').then((res) => {
      if (res.status === 200 && res.data) setAccounts(res.data.accounts);
    });
  }, []);

  async function submit(path: string, body: unknown, doneId: string) {
    if (inFlight.current) return;
    inFlight.current = true;
    setPending(true);
    setError(null);
    setDone(null);
    const res = await api.post<{ error?: string }>(path, body);
    inFlight.current = false;
    setPending(false);
    if (res.status === 200 || res.status === 201) setDone(doneId);
    else setError(opsErrorKey(res.status, res.data?.error));
    await open();
  }

  if (!session.operator) {
    return (
      <div class="card">
        <h2>{t('ops.notOperator.title')}</h2>
        <p>{t('ops.notOperator.body')}</p>
      </div>
    );
  }

  const decide = (a: Auth, decision: 'confirm' | 'revoke') =>
    submit('/api/ops/recipient-confirmation', { authorizationId: a.id, decision }, a.id);

  return (
    <>
      <div class="card sim-panel">
        <p class="sim-badge">{t('confirm.note')}</p>
        <p>{t('confirm.actor')}</p>
        <p class="muted">{t('confirm.scope')}</p>
        {/* Only claimed once the server has confirmed the context was opened. */}
        {data && (
          <p class="muted" data-testid="persona-cleared">
            {t('confirm.personaCleared')}
          </p>
        )}
      </div>
      {error && (
        <p class="error" role="alert">
          {t(error)}
        </p>
      )}
      <h2 class="section-title">{t('confirm.listTitle')}</h2>
      {data === null && !error && <p class="muted">{t('common.loading')}</p>}
      {data?.authorizations.length === 0 && <p class="muted">{t('confirm.empty')}</p>}
      {data?.authorizations.map((a) => (
        <div class="card" key={a.id} data-auth={a.id}>
          <div class="row">
            <strong>{a.recipient_display_name}</strong>
            <span class={a.status === 'active' ? 'badge ok' : 'badge'}>
              {t(a.status === 'active' ? 'confirm.status.active' : 'confirm.status.pending')}
            </span>
          </div>
          <p>
            {t('confirm.manager')}: {a.manager_display_name}
          </p>
          {a.status === 'active' && <p class="muted">{t(authLabelKey(a.origin))}</p>}
          <div class="btn-row">
            {a.status === 'pending' && (
              <>
                <button type="button" class="btn" disabled={pending} onClick={() => decide(a, 'confirm')}>
                  {t('confirm.confirm')}
                </button>
                <button type="button" class="btn secondary" disabled={pending} onClick={() => decide(a, 'revoke')}>
                  {t('confirm.decline')}
                </button>
              </>
            )}
            {a.status === 'active' && (
              <button type="button" class="btn danger" disabled={pending} onClick={() => decide(a, 'revoke')}>
                {t('confirm.revoke')}
              </button>
            )}
          </div>
          {done === a.id && (
            <p class="muted" role="status">
              {t('confirm.done')}
            </p>
          )}
        </div>
      ))}
      <form
        class="card"
        onSubmit={(e) => {
          e.preventDefault();
          if (managerId && recipientId) void submit('/api/ops/manager-requests', { recipientId, managerId }, 'request');
        }}
      >
        <h2>{t('confirm.request.title')}</h2>
        <label class="field">
          <span>{t('confirm.request.recipient')}</span>
          <select value={recipientId} onChange={(e) => setRecipientId(e.currentTarget.value)}>
            {data?.recipients.map((r) => (
              <option key={r.id} value={r.id}>
                {r.display_name}
              </option>
            ))}
          </select>
        </label>
        <label class="field">
          <span>{t('confirm.request.manager')}</span>
          <select value={managerId} onChange={(e) => setManagerId(e.currentTarget.value)}>
            <option value="">{t('opsacc.choose')}</option>
            {accounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.display_name}
              </option>
            ))}
          </select>
        </label>
        <p />
        <button type="submit" class="btn secondary" disabled={pending || !managerId || !recipientId}>
          {t('confirm.request.submit')}
        </button>
        {done === 'request' && (
          <p class="muted" role="status">
            {t('confirm.done')}
          </p>
        )}
      </form>
    </>
  );
}
