// M05 Batch 3 (T5): negotiation detail (#/proposal/<id>). 我的协商 is in Negotiations.tsx.
// - Shows only the caller's server projection (B3-IC3). Refreshes every ~3 s (useLive); any
//   401/403/404 is final for this screen, so a revoked manager's access is never recreated.
// - Buttons come only from the server's `actions_allowed`; the server re-checks every action.
// - B3-IC1: a mutation answered with no response, a timeout or a 5xx is never treated as a
//   failure. Every action is blocked while the outcome is reconciled from a fresh authorized
//   fetch; nothing is retried automatically, and an inconclusive result says so neutrally.
// - B3-IC2: there is no link to C03 from here (a reserved listing is not reachable there).
// - B3-IC4: agreement is "terms agreed — not a confirmed booking"; the M06 steps stay disabled.
import { useEffect, useRef, useState } from 'preact/hooks';
import { api } from '../api.ts';
import { ActionConfirm } from '../components/ActionConfirm.tsx';
import { useI18n } from '../i18n.ts';
import { useLive } from '../live.ts';
import {
  type Action,
  clampYuan,
  currentOf,
  dayStartTimes,
  isUncertain,
  type ProposalView,
  type Reconciled,
  reconcileAction,
  type Terms,
} from '../negotiation.ts';
import type { ScreenProps } from '../session.ts';
import {
  DurationPrice,
  M06Steps,
  negError,
  StateBanner,
  TermsCard,
  TermsFormShell,
  Timeline,
  UncertainNotice,
  yuan,
} from './negotiationViews.tsx';

type Pending = { before: ProposalView; action: Action; terms: Terms | null };

function Denied() {
  const { t } = useI18n();
  return (
    <div class="card empty" data-testid="neg-denied">
      <h2>{t('neg.denied.title')}</h2>
      <p>{t('neg.denied.body')}</p>
      <a class="btn secondary" href="#/negotiations">
        {t('neg.back')}
      </a>
    </div>
  );
}

export function Negotiation({ proposalId, refreshSession }: ScreenProps & { proposalId: string }) {
  const { t } = useI18n();
  const live = useLive<ProposalView>(`/api/proposals/${proposalId || '-'}`);
  const [override, setOverride] = useState<ProposalView | null>(null);
  const busy = useRef(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState<Exclude<Action, 'counter'> | null>(null);
  const [countering, setCountering] = useState(false);
  const [uncertain, setUncertain] = useState<'checking' | Reconciled['kind'] | null>(null);
  const [lost, setLost] = useState(false);
  const last = useRef<Pending | null>(null);

  useEffect(() => {
    if (live.status === 401) void refreshSession();
  }, [live.status]);
  // A newer poll result replaces the local result of the last action.
  useEffect(() => setOverride(null), [live.data]);

  if (lost || live.status === 404 || live.status === 401 || live.status === 403) return <Denied />;
  if (live.status === null) return <p class="muted">{t('common.loading')}</p>;
  if (live.status !== 200 || !live.data) return <p class="error">{t(live.status === 0 ? 'error.offline' : 'common.loadError')}</p>;
  const p = override ?? live.data;
  const cur = currentOf(p);
  const locked = pending || uncertain === 'checking' || uncertain === 'inconclusive';

  async function reconcile() {
    const l = last.current;
    if (!l) return;
    setUncertain('checking');
    const res = await api.get<ProposalView>(`/api/proposals/${l.before.proposal_id}`);
    const r = reconcileAction(l.before, l.action, l.terms, res.status, res.data);
    if (r.kind === 'lost_access') setLost(true);
    if ((r.kind === 'confirmed' || r.kind === 'not_applied') && res.data) setOverride(res.data);
    setUncertain(r.kind);
  }

  async function act(action: Action, extra: Record<string, unknown> = {}, terms: Terms | null = null) {
    if (busy.current || locked) return; // double-click and uncertain-outcome guard
    busy.current = true;
    setPending(true);
    setError(null);
    setUncertain(null);
    last.current = { before: p, action, terms };
    try {
      const res = await api.post<ProposalView>(`/api/proposals/${p.proposal_id}/${action}`, { expectedRevision: p.current_revision, ...extra });
      if (res.status === 200 && res.data) {
        setOverride(res.data);
        setConfirming(null);
        setCountering(false);
      } else if (isUncertain(res.status)) {
        setConfirming(null);
        setCountering(false);
        await reconcile();
      } else if (res.status === 401) {
        void refreshSession();
      } else if (res.status === 404) {
        setLost(true); // final: never recreated client-side
      } else {
        setError(negError(t, res.status, res.data));
        // A definitive refusal changed nothing; show the latest server state.
        const fresh = await api.get<ProposalView>(`/api/proposals/${p.proposal_id}`);
        if (fresh.status === 200 && fresh.data) setOverride(fresh.data);
        else if (fresh.status === 404) setLost(true);
      }
    } finally {
      busy.current = false;
      setPending(false);
    }
  }

  const allowed = (a: Action) => p.actions_allowed.includes(a);
  return (
    <>
      {live.failing && (
        <p class="error" role="status">
          {t('error.offline')}
        </p>
      )}
      <StateBanner p={p} />
      {uncertain && <UncertainNotice state={uncertain} onRefresh={() => void reconcile()} />}
      <TermsCard p={p} />
      {error && !confirming && (
        <p class="error" role="alert" data-testid="neg-error">
          {error}
        </p>
      )}
      {countering && cur ? (
        <CounterForm
          initial={{ startLocal: cur.start_local, durationMin: cur.duration_min, priceFen: cur.price_fen }}
          pending={pending}
          locked={locked}
          onCancel={() => setCountering(false)}
          onSubmit={(terms) => act('counter', terms, terms)}
        />
      ) : (
        <div class="btn-col" data-testid="neg-actions">
          {allowed('accept') && (
            <button type="button" class="btn" disabled={locked} onClick={() => setConfirming('accept')} data-testid="neg-accept">
              {t('neg.action.accept')}
            </button>
          )}
          {allowed('counter') && (
            <button type="button" class="btn secondary" disabled={locked} onClick={() => setCountering(true)} data-testid="neg-counter">
              {t('neg.action.counter')}
            </button>
          )}
          {allowed('reject') && (
            <button type="button" class="btn secondary" disabled={locked} onClick={() => setConfirming('reject')} data-testid="neg-reject">
              {t('neg.action.reject')}
            </button>
          )}
          {allowed('withdraw') && (
            <button type="button" class="btn secondary" disabled={locked} onClick={() => setConfirming('withdraw')} data-testid="neg-withdraw">
              {t('neg.action.withdraw')}
            </button>
          )}
        </div>
      )}
      <Timeline p={p} />
      <M06Steps />
      <a class="btn secondary" href="#/negotiations">
        {t('neg.back')}
      </a>
      {confirming && (
        <ActionConfirm
          title={
            confirming === 'accept'
              ? t('neg.confirm.accept.title', { n: p.current_revision })
              : t(confirming === 'reject' ? 'neg.confirm.reject.title' : 'neg.confirm.withdraw.title')
          }
          confirmLabel={t(`neg.action.${confirming}`)}
          danger={confirming !== 'accept'}
          pending={pending}
          error={error}
          onCancel={() => setConfirming(null)}
          onConfirm={() => void act(confirming)}
        >
          <p>{t(confirming === 'accept' ? 'neg.confirm.accept.body' : 'neg.confirm.final')}</p>
        </ActionConfirm>
      )}
    </>
  );
}

function CounterForm({
  initial,
  pending,
  locked,
  onCancel,
  onSubmit,
}: {
  initial: Terms;
  pending: boolean;
  locked: boolean;
  onCancel: () => void;
  onSubmit: (t: Terms) => void;
}) {
  const { t } = useI18n();
  const [date, setDate] = useState(initial.startLocal.slice(0, 10));
  const [time, setTime] = useState(initial.startLocal.slice(11, 16));
  const [duration, setDuration] = useState(initial.durationMin);
  const [price, setPrice] = useState(yuan(initial.priceFen));
  const times = dayStartTimes(duration);
  const terms: Terms = { startLocal: `${date}T${time}`, durationMin: duration, priceFen: clampYuan(price) * 100 };
  return (
    <TermsFormShell
      title={t('neg.counter.title')}
      pending={pending}
      canSubmit={!locked && /^\d{4}-\d{2}-\d{2}$/.test(date) && times.includes(time)}
      error={null}
      onSubmit={() => onSubmit(terms)}
      onCancel={onCancel}
      testId="neg-counter-form"
    >
      <label class="field">
        <span>{t('neg.form.date')}</span>
        <input type="date" value={date} onInput={(e) => setDate(e.currentTarget.value)} data-testid="neg-form-date" />
      </label>
      <label class="field">
        <span>{t('neg.form.time')}</span>
        <select value={time} onChange={(e) => setTime(e.currentTarget.value)} data-testid="neg-form-time">
          {!times.includes(time) && <option value="">{t('neg.form.choose')}</option>}
          {times.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
      </label>
      <DurationPrice duration={duration} priceYuan={price} onDuration={setDuration} onPrice={setPrice} />
    </TermsFormShell>
  );
}
