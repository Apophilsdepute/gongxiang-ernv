// M07 Batch 4 (AUTH-M07-B4 §7): OPS 到访与演示时间 (#/ops-visits) and the per-booking operator tools.
// - DEMO_MODE and an operator session are enforced by the server on every /api/ops call; this UI adds
//   no authority. The operator flag never gives moderator settlement or triage powers (that UI is
//   in the moderator desk and its server routes ignore the operator flag).
// - Clock: forward-only advances; the demo-time indicator; advancing settles NOTHING by itself — the
//   sweep is a separate, explicit button. Security timers stay on real time (server).
// - Arrival channel: accountless recipients only (the server lists and checks them); opening it clears
//   the acting persona on the server, so no persona (least of all a family manager) is the actor.
// - No prices, meeting details or account identifiers are shown; booking ids only as a short reference.
import { useEffect, useRef, useState } from 'preact/hooks';
import { api } from '../api.ts';
import { announceIdentityChange } from '../identity.ts';
import { ActionConfirm } from '../components/ActionConfirm.tsx';
import { type MessageKey, useI18n } from '../i18n.ts';
import type { ScreenProps } from '../session.ts';
import {
  beijingTime,
  CLOCK_ADVANCES,
  CLOCK_TARGETS,
  type ClockView,
  INCIDENT_CATEGORIES,
  INCIDENT_SEVERITIES,
  type M07Booking,
  type OpsVisitItem,
  shortRef,
  type SweepResult,
  type VisitAction,
  visitErrorKey,
  visitStatusKey,
} from '../visit.ts';
import { startText } from './negotiationViews.tsx';

type T = ReturnType<typeof useI18n>['t'];
const sweepLine = (t: T, r: SweepResult) =>
  t('opsv.sweep.result', { ref: shortRef(r.booking_id), outcome: t(`opsv.sweep.outcome.${r.outcome}` as MessageKey) });

/** Shared request runner: one request at a time, localized refusal, never an automatic retry. */
function useRunner() {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<MessageKey | null>(null);
  const busy = useRef(false);
  async function run<R>(fn: () => Promise<{ status: number; data: R | null }>): Promise<R | null> {
    if (busy.current) return null;
    busy.current = true;
    setPending(true);
    setError(null);
    try {
      const res = await fn();
      if (res.status === 200) return res.data;
      setError(visitErrorKey(res.status, res.data));
      return null;
    } finally {
      busy.current = false;
      setPending(false);
    }
  }
  return { pending, error, setError, run };
}

/** The demo clock card (GET on mount; forward-only advances). */
export function ClockCard({ bookingTargets, onChanged }: { bookingTargets?: { bookingId: string; review: boolean }; onChanged?: () => void }) {
  const { t } = useI18n();
  const [clock, setClock] = useState<ClockView | null>(null);
  const { pending, error, run } = useRunner();
  const load = async () => {
    const res = await api.get<ClockView>('/api/ops/clock');
    if (res.status === 200 && res.data) setClock(res.data);
  };
  useEffect(() => {
    void load();
  }, []);
  async function advance(body: Record<string, string>) {
    const r = await run(() => api.post<ClockView>('/api/ops/clock', body));
    if (r) setClock((c) => ({ ...(c ?? r), ...r }));
    onChanged?.();
  }
  return (
    <div class="card" data-testid="ops-clock" data-simulated={clock?.simulated ? '1' : '0'}>
      <h2>{t('opsv.clock.title')}</h2>
      <p data-testid="ops-clock-now">
        {t('opsv.clock.now', { time: clock ? beijingTime(clock.demo_time) : '…' })}{' '}
        <span class={clock?.simulated ? 'badge warn' : 'badge'}>{t(clock?.simulated ? 'opsv.clock.simulated' : 'opsv.clock.real')}</span>
      </p>
      <p class="muted">{t('opsv.clock.note')}</p>
      {error && (
        <p class="error" role="alert" data-testid="ops-clock-error">
          {t(error)}
        </p>
      )}
      <div class={bookingTargets ? 'btn-col' : 'btn-row'}>
        {bookingTargets
          ? CLOCK_TARGETS.filter((p) => p !== 'D' || bookingTargets.review).map((p) => (
              <button key={p} type="button" class="btn secondary" disabled={pending} onClick={() => void advance({ bookingId: bookingTargets.bookingId, to: p })} data-testid={`ops-clock-to-${p}`}>
                {t('opsv.clock.to', { point: t(`opsv.point.${p}` as MessageKey) })}
              </button>
            ))
          : CLOCK_ADVANCES.map((a) => (
              <button key={a} type="button" class="btn secondary" disabled={pending} onClick={() => void advance({ advance: a })} data-testid={`ops-clock-${a}`}>
                {t(`opsv.clock.${a}` as MessageKey)}
              </button>
            ))}
      </div>
    </div>
  );
}

/** Sweep (V13): everything due, or one booking (AT-27 targeted re-delivery). */
export function SweepCard({ bookingId, onChanged }: { bookingId?: string; onChanged?: () => void }) {
  const { t } = useI18n();
  const [results, setResults] = useState<SweepResult[] | null>(null);
  const { pending, error, run } = useRunner();
  async function sweep() {
    const r = await run(() => api.post<{ results: SweepResult[] }>('/api/ops/sweep', bookingId ? { bookingId } : {}));
    if (r) setResults(r.results);
    onChanged?.();
  }
  return (
    <div class="card" data-testid="ops-sweep">
      <h2>{t('opsv.sweep.title')}</h2>
      <button type="button" class="btn secondary" disabled={pending} onClick={() => void sweep()} data-testid={bookingId ? 'ops-sweep-one' : 'ops-sweep-run'}>
        {t(bookingId ? 'opsv.sweep.one' : 'opsv.sweep.run')}
      </button>
      {error && (
        <p class="error" role="alert">
          {t(error)}
        </p>
      )}
      {results && (
        <ul class="plain" data-testid="ops-sweep-results">
          {results.length === 0 && <li class="muted">{t('opsv.sweep.none')}</li>}
          {results.map((r) => (
            <li key={r.booking_id} data-booking={r.booking_id} data-outcome={r.outcome}>
              {sweepLine(t, r)}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/**
 * Booking-specific operator tools on the A01 screen (shown only to an operator session acting as a
 * persona there): clock to this booking's A/S/E/G/D, a targeted sweep, and the desk no-show /
 * recipient-unavailable records (any booking; explicit operator audit on the server).
 */
export function OpsBookingTools({ b, onChanged }: { b: M07Booking; onChanged: () => Promise<unknown> }) {
  const { t } = useI18n();
  const [confirming, setConfirming] = useState<'no-show' | 'unavailable' | null>(null);
  const [version, setVersion] = useState(0); // the visit version displayed when the dialog opened
  const [done, setDone] = useState(false);
  const { pending, error, setError, run } = useRunner();
  async function desk(path: 'no-show' | 'unavailable') {
    const r = await run(() => api.post(`/api/ops/visits/${b.booking_id}/${path}`, { expectedVersion: version }));
    setConfirming(null);
    setDone(r !== null);
    await onChanged();
  }
  const changed = () => void onChanged();
  return (
    <section class="sim-panel" data-testid="ops-booking-tools">
      <p class="sim-badge">{t('opsv.desk.title')}</p>
      <ClockCard bookingTargets={{ bookingId: b.booking_id, review: b.visit.deadlines?.review != null }} onChanged={changed} />
      <SweepCard bookingId={b.booking_id} onChanged={changed} />
      <div class="card">
        <div class="btn-col">
          <button type="button" class="btn secondary" disabled={pending} onClick={() => (setError(null), setVersion(b.visit.version), setConfirming('no-show'))} data-testid="ops-desk-no-show">
            {t('opsv.desk.no_show')}
          </button>
          <button type="button" class="btn secondary" disabled={pending} onClick={() => (setError(null), setVersion(b.visit.version), setConfirming('unavailable'))} data-testid="ops-desk-unavailable">
            {t('opsv.desk.recipient_unavailable')}
          </button>
        </div>
        {done && (
          <p class="notice" role="status" data-testid="ops-desk-done">
            {t('opsv.done')}
          </p>
        )}
        {error && !confirming && (
          <p class="error" role="alert" data-testid="ops-desk-error">
            {t(error)}
          </p>
        )}
      </div>
      {confirming && (
        <ActionConfirm
          title={t(confirming === 'no-show' ? 'opsv.desk.no_show' : 'opsv.desk.recipient_unavailable')}
          confirmLabel={t(confirming === 'no-show' ? 'opsv.desk.no_show' : 'opsv.desk.recipient_unavailable')}
          danger
          pending={pending}
          error={error ? t(error) : null}
          onCancel={() => setConfirming(null)}
          onConfirm={() => void desk(confirming)}
        >
          <p>{t('visit.confirm.release')}</p>
        </ActionConfirm>
      )}
    </section>
  );
}

const CHANNEL_PATH: Partial<Record<VisitAction, { path: string; extra?: Record<string, string> }>> = {
  arrival_grant: { path: 'decision', extra: { decision: 'grant' } },
  arrival_refuse: { path: 'decision', extra: { decision: 'refuse' } },
  stop: { path: 'stop' },
  emergency: { path: 'emergency' },
  file_incident: { path: 'incidents' },
};

/** The accountless-recipient arrival channel (neutral context; the server clears the persona). */
function ArrivalChannel({ refreshSession }: Pick<ScreenProps, 'refreshSession'>) {
  const { t } = useI18n();
  const [items, setItems] = useState<OpsVisitItem[] | null>(null);
  const [confirming, setConfirming] = useState<{ item: OpsVisitItem; action: VisitAction } | null>(null);
  const [done, setDone] = useState(false);
  const [category, setCategory] = useState<string>(INCIDENT_CATEGORIES[0]);
  const [severity, setSeverity] = useState<string>('routine');
  const [openError, setOpenError] = useState(false);
  const { pending, error, setError, run } = useRunner();
  async function open() {
    const res = await api.post<{ items: OpsVisitItem[] }>('/api/ops/arrival-consent/open');
    if (res.status === 200 && res.data && Array.isArray(res.data.items)) {
      setItems(res.data.items);
      setOpenError(false);
    } else setOpenError(true); // never an endless "loading" (review B4 L-5)
    if (res.status === 200) announceIdentityChange(); // M08 IC-M8-4: the server cleared the acting persona
    await refreshSession(); // the acting persona is now cleared on the server
  }
  // Opened only on an explicit click: opening clears the acting persona on the server, so the clock and
  // sweep on this screen can be used without losing the persona the operator is demonstrating.
  async function act(item: OpsVisitItem, action: VisitAction) {
    const e = CHANNEL_PATH[action];
    if (!e) return;
    const body: Record<string, unknown> =
      action === 'file_incident' ? { bookingId: item.booking_id, category, severity } : { bookingId: item.booking_id, expectedVersion: item.visit_version, ...(e.extra ?? {}) };
    const r = await run(() => api.post(`/api/ops/arrival-consent/${e.path}`, body));
    setConfirming(null);
    setDone(r !== null);
    await open();
  }
  return (
    <div class="card" data-testid="ops-arrival">
      <h2>{t('opsv.arrival.title')}</h2>
      <p class="muted">{t('opsv.arrival.scope')}</p>
      {done && (
        <p class="notice" role="status" data-testid="ops-arrival-done">
          {t('opsv.done')}
        </p>
      )}
      {error && !confirming && (
        <p class="error" role="alert" data-testid="ops-arrival-error">
          {t(error)}
        </p>
      )}
      {openError && (
        <p class="error" role="alert" data-testid="ops-arrival-load-error">
          {t('common.loadError')}
        </p>
      )}
      {items === null && (
        <button type="button" class="btn secondary" onClick={() => void open()} data-testid="ops-arrival-open">
          {t('opsv.arrival.open')}
        </button>
      )}
      {items?.length === 0 && (
        <p class="muted" data-testid="ops-arrival-empty">
          {t('opsv.arrival.empty')}
        </p>
      )}
      {items?.map((i) => (
        <div class="card" key={i.booking_id} data-testid="ops-arrival-item" data-booking={i.booking_id} data-state={i.visit_state ?? ''}>
          <p>
            <strong>{t('opsv.arrival.item', { ref: shortRef(i.booking_id), start: startText(i.start_local) })}</strong>
          </p>
          <p>{t(visitStatusKey({ effective_status: i.effective_status, visit: { state: i.visit_state, version: i.visit_version, phase: null, deadlines: null, actions_allowed: [] } }))}</p>
          <div class="btn-col">
            {i.channel_actions
              .filter((a) => CHANNEL_PATH[a])
              .map((a) => (
                <button
                  key={a}
                  type="button"
                  class={a === 'arrival_grant' ? 'btn' : a === 'emergency' || a === 'stop' ? 'btn danger' : 'btn secondary'}
                  disabled={pending}
                  onClick={() => (setError(null), setDone(false), setConfirming({ item: i, action: a }))}
                  data-testid={`ops-channel-${a.replaceAll('_', '-')}`}
                >
                  {t(`opsv.channel.${a}` as MessageKey)}
                </button>
              ))}
          </div>
        </div>
      ))}
      {confirming && (
        <ActionConfirm
          title={t(`opsv.channel.${confirming.action}` as MessageKey)}
          confirmLabel={t(`opsv.channel.${confirming.action}` as MessageKey)}
          danger={confirming.action !== 'arrival_grant' && confirming.action !== 'file_incident'}
          pending={pending}
          error={error ? t(error) : null}
          onCancel={() => setConfirming(null)}
          onConfirm={() => void act(confirming.item, confirming.action)}
        >
          <p>{t('bk.ops.actor')}</p>
          {(confirming.action === 'emergency' || (confirming.action === 'file_incident' && severity === 'urgent')) && (
            <p class="notice warn" role="note" data-testid="visit-emergency-warning">
              {t('visit.emergency.warning')}
            </p>
          )}
          {confirming.action === 'file_incident' && (
            <>
              <label class="field">
                <span>{t('visit.incident.category')}</span>
                <select value={category} onChange={(e) => setCategory((e.target as HTMLSelectElement).value)} data-testid="ops-incident-category">
                  {INCIDENT_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {t(`incident.category.${c}` as MessageKey)}
                    </option>
                  ))}
                </select>
              </label>
              <label class="field">
                <span>{t('visit.incident.severity')}</span>
                <select value={severity} onChange={(e) => setSeverity((e.target as HTMLSelectElement).value)} data-testid="ops-incident-severity">
                  {INCIDENT_SEVERITIES.map((s) => (
                    <option key={s} value={s}>
                      {t(`incident.severity.${s}` as MessageKey)}
                    </option>
                  ))}
                </select>
              </label>
            </>
          )}
        </ActionConfirm>
      )}
    </div>
  );
}

export function OpsVisits({ session, refreshSession }: ScreenProps) {
  const { t } = useI18n();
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
      <div class="card sim-panel">
        <p class="sim-badge">{t('opsv.note')}</p>
      </div>
      <ClockCard />
      <SweepCard />
      <ArrivalChannel refreshSession={refreshSession} />
    </>
  );
}
