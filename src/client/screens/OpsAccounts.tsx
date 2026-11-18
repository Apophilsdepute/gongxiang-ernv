// OPS · 模拟核验与风险限制 (operator only): set simulated phone / identity / student /
// orientation results and the simulated risk restriction. Every change is validated,
// applied and audited by the server; this screen only shows what the server returns.
import { useEffect, useRef, useState } from 'preact/hooks';
import { api } from '../api.ts';
import { type MessageKey, useI18n } from '../i18n.ts';
import { checkResultKey, opsErrorKey } from '../messages.ts';
import type { ScreenProps } from '../session.ts';

type CheckInfo = { result: string; decided_at: string; evidence_ref_mock: string };
type Account = {
  id: string;
  display_name: string;
  status: 'active' | 'restricted';
  checks: Partial<Record<string, CheckInfo>>;
  capabilities: { social: boolean; requester: boolean; companion: boolean };
};

const CHECKS = [
  ['phone', 'check.phone'],
  ['identity', 'check.identity'],
  ['student', 'check.student'],
  ['orientation', 'check.orientation'],
] as const satisfies readonly (readonly [string, MessageKey])[];
const RESULTS = ['passed', 'pending', 'failed'] as const;

export function OpsAccounts({ session, refreshSession }: ScreenProps) {
  const { t } = useI18n();
  const [accounts, setAccounts] = useState<Account[] | null>(null);
  const [error, setError] = useState<MessageKey | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const inFlight = useRef(false); // blocks a second write before re-render disables the controls

  async function load() {
    const res = await api.get<{ accounts: Account[] }>('/api/ops/accounts');
    if (res.status === 200 && res.data) setAccounts(res.data.accounts);
    else if (res.status === 403) void refreshSession();
    else setError(opsErrorKey(res.status, undefined));
  }
  useEffect(() => {
    if (session.operator) void load();
  }, []);

  async function write(path: string, body: unknown, id: string) {
    if (inFlight.current) return;
    inFlight.current = true;
    setPending(true);
    setError(null);
    setSaved(null);
    const res = await api.post<{ error?: string }>(path, body);
    inFlight.current = false;
    setPending(false);
    if (res.status === 200) setSaved(id);
    else {
      setError(opsErrorKey(res.status, res.data?.error));
      if (res.status === 403) void refreshSession();
    }
    await load();
  }

  if (!session.operator) {
    return (
      <div class="card">
        <h2>{t('ops.notOperator.title')}</h2>
        <p>{t('ops.notOperator.body')}</p>
      </div>
    );
  }

  return (
    <>
      <div class="notice">{t('opsacc.note')}</div>
      {error && <p class="error">{t(error)}</p>}
      {accounts === null && !error && <p class="muted">{t('common.loading')}</p>}
      {accounts?.map((a) => (
        <div class="card" key={a.id} data-account={a.id}>
          <h2>{a.display_name}</h2>
          <p class={a.status === 'active' ? 'badge ok' : 'badge warn'}>
            {t(a.status === 'active' ? 'status.active' : 'status.restricted')}
          </p>
          {CHECKS.map(([check, label]) => {
            const info = a.checks[check];
            return (
              <label class="field" key={check}>
                <span>
                  {t(label)} · <span class="muted">{t(checkResultKey(info?.result ?? 'none'))}</span>
                </span>
                <select
                  aria-label={`${a.display_name} · ${t(label)}`}
                  value={info?.result ?? ''}
                  disabled={pending}
                  onChange={(e) =>
                    void write('/api/ops/verification', { personaId: a.id, checkType: check, result: e.currentTarget.value }, a.id)
                  }
                >
                  {!info && <option value="">{t('opsacc.choose')}</option>}
                  {RESULTS.map((r) => (
                    <option key={r} value={r}>
                      {t(checkResultKey(r))}
                    </option>
                  ))}
                </select>
                {info && (
                  <small class="muted">
                    {t('opsacc.evidence')}: {info.evidence_ref_mock}
                  </small>
                )}
              </label>
            );
          })}
          <p class="muted">
            {t('cap.requester')}: {t(a.capabilities.requester ? 'cap.yes' : 'cap.no')} · {t('cap.companion')}:{' '}
            {t(a.capabilities.companion ? 'cap.yes' : 'cap.no')}
          </p>
          <button
            type="button"
            class={a.status === 'active' ? 'btn danger' : 'btn secondary'}
            disabled={pending}
            onClick={() =>
              void write(
                '/api/ops/account-status',
                { personaId: a.id, status: a.status === 'active' ? 'restricted' : 'active' },
                a.id,
              )
            }
          >
            {t(a.status === 'active' ? 'opsacc.restrict' : 'opsacc.unrestrict')}
          </button>
          {saved === a.id && (
            <p class="muted" role="status">
              {t('opsacc.saved')}
            </p>
          )}
        </div>
      ))}
    </>
  );
}
