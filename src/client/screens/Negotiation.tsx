// M05 Batch 3 (T5): negotiation detail (#/proposal/<id>). 我的协商 is in Negotiations.tsx.
// - Shows only the caller's server projection (B3-IC3). Refreshes every ~3 s (useLive); any
//   401/403/404 is final for this screen, so a revoked manager's access is never recreated.
// - Buttons come only from the server's `actions_allowed`; the server re-checks every action.
// - B3-IC1: a mutation answered with no response, a timeout or a 5xx is never treated as a
//   failure. Every action is blocked while the outcome is reconciled from a fresh authorized
//   fetch; nothing is retried automatically, and an inconclusive result says so neutrally.
// - B3-IC2: there is no link to C03 from here (a reserved listing is not reachable there).
// - B3-IC4: agreement is "terms agreed — not a confirmed booking".
// - M06 Batch 3: the requester sees the F02 booking panel (server summary + server booking
//   options); the companion sees only a link to its own bookings. No booking data is derived here.
import { useEffect, useRef, useState } from 'preact/hooks';
import { api } from '../api.ts';
import { ActionConfirm } from '../components/ActionConfirm.tsx';
import { useI18n } from '../i18n.ts';
import { useLive } from '../live.ts';
import {
  type Action,
  compareViews,
  currentOf,
  dayStartTimes,
  isUncertain,
  isUnreadableSuccess,
  parseYuan,
  pickView,
  type ProposalView,
  reconcileAction,
  type Terms,
} from '../negotiation.ts';
import type { ScreenProps } from '../session.ts';
import {
  DurationPrice,
  negError,
  StateBanner,
  TermsCard,
  TermsFormShell,
  Timeline,
  UncertainNotice,
  type UncertainState,
  yuan,
} from './negotiationViews.tsx';
import { BookingPanel, CompanionBookingsLink } from './bookingViews.tsx';
import { PolicyLink } from './Policy.tsx';
import { LeavePlan } from './RecurringPlan.tsx';

/** What the user opened a dialog or form on: the action is sent for exactly this revision (F2). */
type Opened = { revision: number; status: ProposalView['status'] };
type Pending = { proposalId: string; me: ProposalView['my_party']; expectedRevision: number; action: Action; terms: Terms | null };
const isProjection = (d: unknown, id: string): d is ProposalView =>
  typeof d === 'object' && d !== null && (d as ProposalView).proposal_id === id && Array.isArray((d as ProposalView).revisions);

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
  /** The projection returned by the user's own last action or reconciliation (F4). */
  const [own, setOwn] = useState<ProposalView | null>(null);
  const busy = useRef(false);
  const checking = useRef(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState<(Opened & { action: Exclude<Action, 'counter'> }) | null>(null);
  const [countering, setCountering] = useState<Opened | null>(null);
  const [uncertain, setUncertain] = useState<UncertainState | null>(null);
  const [lost, setLost] = useState(false);
  const last = useRef<Pending | null>(null);

  // F4: a delayed poll never replaces a newer result of the user's own action.
  const view = pickView(live.status === 200 ? live.data : null, own);

  useEffect(() => {
    if (live.status === 401) void refreshSession();
  }, [live.status]);
  // Once a poll is provably at least as new as the own result, the poll takes over again.
  useEffect(() => {
    if (own && live.data) {
      const o = compareViews(live.data, own);
      if (o === 'newer' || o === 'same') setOwn(null);
    }
  }, [live.data]);
  // F2: if the negotiation changes under an open dialog or form, close it instead of silently
  // retargeting the action at a revision the user has not reviewed.
  useEffect(() => {
    if (!view || pending) return;
    const opened = confirming ?? countering;
    if (opened && (opened.revision !== view.current_revision || opened.status !== view.status)) {
      setConfirming(null);
      setCountering(null);
      setError(t('neg.err.changed'));
    }
  }, [view?.current_revision, view?.status, pending]);

  if (lost || live.status === 404 || live.status === 401 || live.status === 403) return <Denied />;
  if (live.status === null) return <p class="muted">{t('common.loading')}</p>;
  if (!view) return <p class="error">{t(live.status === 0 ? 'error.offline' : 'common.loadError')}</p>;
  const p = view;
  const cur = currentOf(p);
  const locked = pending || uncertain === 'checking' || uncertain === 'inconclusive';

  async function reconcile() {
    const l = last.current;
    if (!l || checking.current) return;
    checking.current = true;
    setUncertain('checking');
    try {
      const res = await api.get<ProposalView>(`/api/proposals/${l.proposalId}`);
      const r = reconcileAction(l, l.action, l.terms, res.status, isProjection(res.data, l.proposalId) ? res.data : null);
      if (r.kind === 'lost_access') setLost(true); // final: never recreated client-side
      if ((r.kind === 'reflected' || r.kind === 'not_applied') && isProjection(res.data, l.proposalId)) setOwn(res.data);
      setUncertain(r.kind);
    } finally {
      checking.current = false;
    }
  }

  async function act(action: Action, opened: Opened, extra: Record<string, unknown> = {}, terms: Terms | null = null) {
    if (busy.current || checking.current || locked) return; // double-click and uncertain-outcome guard
    busy.current = true;
    setPending(true);
    setError(null);
    setUncertain(null);
    last.current = { proposalId: p.proposal_id, me: p.my_party, expectedRevision: opened.revision, action, terms };
    try {
      const res = await api.post<ProposalView>(`/api/proposals/${p.proposal_id}/${action}`, { expectedRevision: opened.revision, ...extra });
      const ok = res.status === 200 && isProjection(res.data, p.proposal_id);
      if (ok) {
        setOwn(res.data);
        setConfirming(null);
        setCountering(null);
      } else if (isUncertain(res.status) || isUnreadableSuccess(res.status, ok)) {
        setConfirming(null);
        setCountering(null);
        await reconcile();
      } else if (res.status === 401) {
        void refreshSession();
      } else if (res.status === 404) {
        setLost(true); // final: never recreated client-side
      } else {
        setError(negError(t, res.status, res.data));
        // A definitive refusal changed nothing. A stale or unavailable proposal closes the dialog
        // and shows the latest state; a refused field (400) keeps the form open to correct it.
        if (res.status !== 400) {
          setConfirming(null);
          setCountering(null);
        }
        const fresh = await api.get<ProposalView>(`/api/proposals/${p.proposal_id}`);
        if (fresh.status === 200 && isProjection(fresh.data, p.proposal_id)) setOwn(fresh.data);
        else if (fresh.status === 404) setLost(true);
      }
    } finally {
      busy.current = false;
      setPending(false);
    }
  }

  const allowed = (a: Action) => p.actions_allowed.includes(a);
  const open = (action: Exclude<Action, 'counter'>) => {
    setError(null);
    setConfirming({ action, revision: p.current_revision, status: p.status });
  };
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
          onCancel={() => setCountering(null)}
          onSubmit={(terms) => act('counter', countering, terms, terms)}
        />
      ) : (
        <div class="btn-col vi2d-actions" data-testid="neg-actions">
          {allowed('accept') && (
            <button type="button" class="btn" disabled={locked} onClick={() => open('accept')} data-testid="neg-accept">
              {t('neg.action.accept')}
            </button>
          )}
          {allowed('counter') && (
            <button
              type="button"
              class="btn secondary"
              disabled={locked}
              onClick={() => (setError(null), setCountering({ revision: p.current_revision, status: p.status }))}
              data-testid="neg-counter"
            >
              {t('neg.action.counter')}
            </button>
          )}
          {allowed('reject') && (
            <button type="button" class="btn secondary danger-quiet" disabled={locked} onClick={() => open('reject')} data-testid="neg-reject">
              {t('neg.action.reject')}
            </button>
          )}
          {allowed('withdraw') && (
            <button type="button" class="btn secondary danger-quiet" disabled={locked} onClick={() => open('withdraw')} data-testid="neg-withdraw">
              {t('neg.action.withdraw')}
            </button>
          )}
        </div>
      )}
      <Timeline p={p} />
      {p.my_party === 'requester' ? <BookingPanel p={p} /> : <CompanionBookingsLink />}
      {/* M10 (Batch 3; Q2): the companion's Leave for a recurring offer, from the server's own offers list only —
          the same on every entry point (notification, list, direct link). */}
      {p.my_party === 'companion' && <LeavePlan proposalId={proposalId} />}
      <PolicyLink />
      <a class="btn secondary" href="#/negotiations">
        {t('neg.back')}
      </a>
      {confirming && (
        <ActionConfirm
          title={
            confirming.action === 'accept'
              ? t('neg.confirm.accept.title', { n: confirming.revision })
              : t(confirming.action === 'reject' ? 'neg.confirm.reject.title' : 'neg.confirm.withdraw.title')
          }
          confirmLabel={t(`neg.action.${confirming.action}`)}
          danger={confirming.action !== 'accept'}
          pending={pending}
          error={error}
          onCancel={() => setConfirming(null)}
          onConfirm={() => void act(confirming.action, confirming)}
        >
          <p>{t(confirming.action === 'accept' ? 'neg.confirm.accept.body' : 'neg.confirm.final')}</p>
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
  const [price, setPrice] = useState(String(yuan(initial.priceFen)));
  const times = dayStartTimes(duration);
  const priceYuan = parseYuan(price);
  const terms: Terms = { startLocal: `${date}T${time}`, durationMin: duration, priceFen: (priceYuan ?? 0) * 100 };
  return (
    <TermsFormShell
      title={t('neg.counter.title')}
      pending={pending}
      canSubmit={!locked && priceYuan !== null && /^\d{4}-\d{2}-\d{2}$/.test(date) && times.includes(time)}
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
      <DurationPrice duration={duration} priceText={price} onDuration={setDuration} onPrice={setPrice} />
      {/* F6: the companion projection intentionally has no schedule window (B3-IC3), so the server
          decides whether a time fits the order or profile; a refusal is shown as a clear error. */}
      <p class="muted" data-testid="neg-counter-form-hint">
        {t('neg.counter.serverCheck')}
      </p>
    </TermsFormShell>
  );
}
