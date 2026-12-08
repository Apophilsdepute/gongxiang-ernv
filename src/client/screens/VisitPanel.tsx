// M07 Batch 4 (AUTH-M07-B4 §4–§6): the visit sheet inside the accepted A01 booking screen.
// - Shows only the server's M07 projection (effective_status, visit, money) of the caller's own view.
// - Every button comes from `visit.actions_allowed`; the server re-checks everything (R3).
// - The displayed `visit.version` is sent as expectedVersion. A stale, time or state refusal shows a
//   localized explanation and re-reads the booking: a mutation is NEVER re-sent automatically.
// - One request at a time (busy ref + disabled buttons); an uncertain result is never retried.
// - Disputes and incidents use the approved enums only (no free text; never blocking flags).
// - Emergency and urgent incidents show the approved demo warning; nothing is ever contacted.
import { useEffect, useRef, useState } from 'preact/hooks';
import { api } from '../api.ts';
import { ActionConfirm } from '../components/ActionConfirm.tsx';
import { isBookingView } from '../booking.ts';
import { Icon } from '../components/Icon.tsx';
import { type MessageKey, useI18n } from '../i18n.ts';
import {
  beijingTime,
  DANGER_ACTIONS,
  dynKey,
  DISPUTE_REASONS,
  INCIDENT_CATEGORIES,
  INCIDENT_SEVERITIES,
  type M07Booking,
  moneyKey,
  type VisitAction,
  visitErrorKey,
  visitRequest,
  visitStatusKey,
} from '../visit.ts';

const ORDER: VisitAction[] = [
  'arrive',
  'arrival_grant',
  'arrival_refuse',
  'check_in',
  'check_out',
  'late_check_out',
  'confirm',
  'dispute',
  'no_show',
  'recipient_unavailable',
  'stop',
  'emergency',
  'file_incident',
];
/** VI-2D: the safety actions, shown in their own calm section (the same server actions, nothing added). */
const SAFETY: ReadonlySet<VisitAction> = new Set(['stop', 'emergency', 'file_incident']);
/** Actions whose accepted outcome is a mock release in EVERY state they are offered in. */
const RELEASING: ReadonlySet<VisitAction> = new Set(['arrival_refuse', 'no_show', 'recipient_unavailable']);
/** STOP releases only before check-in (scheduled → M06 withdrawal; arrived / arrival_confirmed → close). */
const STOP_RELEASES: ReadonlySet<string> = new Set(['scheduled', 'arrived', 'arrival_confirmed']);

type Props = {
  b: M07Booking;
  /** Another write (e.g. an M06 action) is in flight on this screen. */
  locked: boolean;
  onView: (v: M07Booking) => void;
  onLost: () => void;
  refresh: () => Promise<unknown>;
};

export function VisitPanel({ b, locked, onView, onLost, refresh }: Props) {
  const { t } = useI18n();
  // The dialog keeps the visit version DISPLAYED when it was opened (review B4 M-1): that version is sent.
  const [dialog, setDialog] = useState<{ action: VisitAction; version: number } | null>(null);
  const confirming = dialog?.action ?? null;
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<MessageKey | null>(null);
  const [done, setDone] = useState<MessageKey | null>(null);
  const [reason, setReason] = useState<string>(DISPUTE_REASONS[0]);
  const [category, setCategory] = useState<string>(INCIDENT_CATEGORIES[0]);
  const [severity, setSeverity] = useState<string>('routine');
  const busy = useRef(false);
  const v = b.visit;
  // An open dialog whose action the server no longer offers (the state moved on) is closed.
  useEffect(() => {
    if (dialog && !busy.current && !v.actions_allowed.includes(dialog.action)) setDialog(null);
  }, [v.version, v.actions_allowed.join(',')]);
  const confirmed = b.status === 'confirmed';
  if (!confirmed && b.status !== 'cancelled') return null; // nothing to show before confirmation
  const actions = ORDER.filter((a) => v.actions_allowed.includes(a));
  const progress = actions.filter((a) => !SAFETY.has(a));
  const safety = actions.filter((a) => SAFETY.has(a));
  const disabled = pending || locked;

  async function act(action: VisitAction, version: number) {
    if (busy.current || locked) return;
    busy.current = true;
    setPending(true);
    setError(null);
    setDone(null);
    try {
      const fields: Record<string, string> = action === 'dispute' ? { reasonCode: reason } : action === 'file_incident' ? { category, severity } : {};
      const req = visitRequest(action, version, fields);
      const res = await api.post<M07Booking>(`/api/bookings/${b.booking_id}/visit/${req.path}`, req.body);
      setDialog(null);
      if (res.status === 200 && isBookingView(res.data, b.booking_id)) {
        onView(res.data as M07Booking);
        setDone(action === 'file_incident' ? 'visit.incident.done' : 'visit.done');
      } else if (res.status === 404 || res.status === 401) onLost();
      else {
        setError(visitErrorKey(res.status, res.data)); // explained, then the authoritative state is re-read
        await refresh();
      }
    } finally {
      busy.current = false;
      setPending(false);
    }
  }

  const dl = v.deadlines;
  const closedReason = b.effective_status.startsWith('closed:') ? b.effective_status.slice(7) : null;
  return (
    <div class="card vi2d-visit" data-testid="visit-panel" data-state={v.state ?? ''} data-effective={b.effective_status} data-version={v.version}>
      <h2>{t('visit.panel.title')}</h2>
      {/* VI-2D: the visit state and the simulated money are separate facts (no tracker). */}
      <ul class="vi2d-status-list">
        <li class="vi2d-status" data-testid="visit-status" data-status={b.effective_status}>
          <Icon name="clock" size={20} />
          <strong>{t(visitStatusKey(b))}</strong>
        </li>
        <li class="vi2d-status" data-testid="visit-money" data-money={b.money}>
          <Icon name="check" size={20} />
          <span>{t(moneyKey(b.money))}</span>
        </li>
      </ul>
      {v.state === 'arrived' && <p class="muted">{t('visit.arrivalNote')}</p>}
      {closedReason === 'arrival_refused' && (
        <p class="notice warn" data-testid="visit-refused">
          {t('visit.refusedNote')}
        </p>
      )}
      {v.state === 'awaiting_review' && <p class="muted" data-testid="visit-review-note">{t('visit.reviewNote')}</p>}
      {dl && confirmed && v.state !== 'closed' && (
        <details data-testid="visit-deadlines">
          <summary>{t('visit.deadlines.title')}</summary>
          <ul class="plain">
            <li>
              {t('visit.deadlines.arrival_opens')}: {beijingTime(dl.arrival_opens)}
            </li>
            <li>
              {t('visit.deadlines.start')}: {beijingTime(dl.start)}
            </li>
            <li>
              {t('visit.deadlines.end')}: {beijingTime(dl.end)}
            </li>
            <li>
              {t('visit.deadlines.closeout')}: {beijingTime(dl.closeout)}
            </li>
            {dl.review && (
              <li data-testid="visit-review-deadline">
                {t('visit.deadlines.review')}: {beijingTime(dl.review)}
              </li>
            )}
          </ul>
        </details>
      )}
      {done && (
        <p class="notice ok" role="status" data-testid="visit-done">
          {t(done)}
        </p>
      )}
      {error && !confirming && (
        <p class="error" role="alert" data-testid="visit-error">
          {t(error)}
        </p>
      )}
      {progress.length > 0 && (
        <div class="btn-col vi2d-actions" data-testid="visit-actions">
          {progress.map((a) => (
            <VisitButton key={a} a={a} disabled={disabled} onOpen={() => (setError(null), setDone(null), setDialog({ action: a, version: v.version }))} />
          ))}
        </div>
      )}
      {safety.length > 0 && (
        <section class="vi2d-safety" data-testid="vi2d-safety" aria-labelledby="vi2d-safety-title">
          <h3 class="sub-title" id="vi2d-safety-title">
            {t('vi2d.visit.safety')}
          </h3>
          <p class="muted">{t('vi2d.visit.safetyNote')}</p>
          <div class="btn-col">
            {safety.map((a) => (
              <VisitButton key={a} a={a} disabled={disabled} onOpen={() => (setError(null), setDone(null), setDialog({ action: a, version: v.version }))} />
            ))}
          </div>
        </section>
      )}
      {confirming && (
        <ActionConfirm
          title={t('visit.confirm.title', { action: t(`visit.action.${confirming}` as MessageKey) })}
          confirmLabel={t(`visit.action.${confirming}` as MessageKey)}
          danger={DANGER_ACTIONS.has(confirming)}
          pending={pending}
          error={error ? t(error) : null}
          onCancel={() => (setDialog(null), setError(null))}
          onConfirm={() => void act(confirming, dialog!.version)}
        >
          <p>{t('visit.confirm.body')}</p>
          {confirming === 'confirm' && <p>{t('visit.confirm.payout')}</p>}
          {(RELEASING.has(confirming) || (confirming === 'stop' && STOP_RELEASES.has(v.state ?? ''))) && <p data-testid="visit-release-note">{t('visit.confirm.release')}</p>}
          {confirming === 'stop' && !STOP_RELEASES.has(v.state ?? '') && <p data-testid="visit-review-note-stop">{t('visit.confirm.review')}</p>}
          {(confirming === 'emergency' || (confirming === 'file_incident' && severity === 'urgent')) && (
            <p class="notice warn" role="note" data-testid="visit-emergency-warning">
              {t('visit.emergency.warning')}
            </p>
          )}
          {confirming === 'dispute' && (
            <label class="field">
              <span>{t('visit.dispute.reason')}</span>
              <select value={reason} onChange={(e) => setReason((e.target as HTMLSelectElement).value)} data-testid="visit-dispute-reason">
                {DISPUTE_REASONS.map((r) => (
                  <option key={r} value={r}>
                    {t(dynKey(`dispute.reason.${r}`, 'dispute.reason.other'))}
                  </option>
                ))}
              </select>
            </label>
          )}
          {confirming === 'file_incident' && (
            <>
              <p class="muted">{t('visit.incident.title')}</p>
              <label class="field">
                <span>{t('visit.incident.category')}</span>
                <select value={category} onChange={(e) => setCategory((e.target as HTMLSelectElement).value)} data-testid="visit-incident-category">
                  {INCIDENT_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {t(`incident.category.${c}` as MessageKey)}
                    </option>
                  ))}
                </select>
              </label>
              <label class="field">
                <span>{t('visit.incident.severity')}</span>
                <select value={severity} onChange={(e) => setSeverity((e.target as HTMLSelectElement).value)} data-testid="visit-incident-severity">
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

const PRIMARY: ReadonlySet<VisitAction> = new Set(['confirm', 'arrive', 'check_in', 'arrival_grant']);
/** One visit action button (the same testid, label and enabled state as before VI-2D). */
function VisitButton({ a, disabled, onOpen }: { a: VisitAction; disabled: boolean; onOpen: () => void }) {
  const { t } = useI18n();
  const cls = a === 'emergency' ? 'btn danger' : a === 'stop' ? 'btn secondary danger-quiet' : PRIMARY.has(a) ? 'btn' : 'btn secondary';
  return (
    <button type="button" class={cls} disabled={disabled} onClick={onOpen} data-testid={`visit-${a.replaceAll('_', '-')}`}>
      {t(`visit.action.${a}` as MessageKey)}
    </button>
  );
}
