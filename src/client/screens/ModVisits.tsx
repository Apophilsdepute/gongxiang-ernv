// M07 Batch 4 (AUTH-M07-B4 §8): the moderator's visit queue inside the accepted M03 审核台.
// - Shows only the server's moderator projections (GET /api/mod/queue): opaque ids, states, structured
//   reasons, flags, money indicators and action hints. Never D3, names, locations, account ids,
//   consent text, verification data or audit payloads; this screen never requests a booking view.
// - Urgent incidents first (server order). Binary payout/release only, with an explicit decision;
//   triage → close only. Every button is a server hint; the server re-checks everything.
// - A conflicted moderator gets no action control (L-B3-1). A 404 (not a moderator) hides the section.
import { useEffect, useRef, useState } from 'preact/hooks';
import { api } from '../api.ts';
import { ActionConfirm } from '../components/ActionConfirm.tsx';
import { type MessageKey, useI18n } from '../i18n.ts';
import { useLive } from '../live.ts';
import { type ModIncidentItem, type ModQueue, type ModVisitItem, moneyKey, shortRef, visitErrorKey, visitStatusKey } from '../visit.ts';

type Pending = { kind: 'resolve'; item: ModVisitItem; outcome: 'payout' | 'release' } | { kind: 'incident'; item: ModIncidentItem; action: 'triage' | 'close' };

export function ModVisitQueue() {
  const { t } = useI18n();
  const live = useLive<ModQueue>('/api/mod/queue');
  const [confirming, setConfirming] = useState<Pending | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<MessageKey | null>(null);
  const [done, setDone] = useState(false);
  const [local, setLocal] = useState<ModQueue | null>(null);
  const busy = useRef(false);
  // The re-read after an own action is shown only until the next live poll replaces it.
  useEffect(() => setLocal(null), [live.data]);
  if (live.status !== 200 || !live.data) return null; // not a moderator (404) or not loaded yet
  const q = local ?? live.data;

  async function submit(p: Pending) {
    if (busy.current) return;
    busy.current = true;
    setPending(true);
    setError(null);
    setDone(false);
    try {
      const res =
        p.kind === 'resolve'
          ? await api.post(`/api/mod/visits/${p.item.booking_id}/resolve`, { expectedVersion: p.item.visit_version, outcome: p.outcome })
          : await api.post(`/api/mod/incidents/${p.item.incident_id}/${p.action}`, {});
      setConfirming(null);
      if (res.status === 200) setDone(true);
      else setError(visitErrorKey(res.status, res.data));
      const fresh = await api.get<ModQueue>('/api/mod/queue'); // the authoritative state, never a resend
      setLocal(fresh.status === 200 && fresh.data ? fresh.data : null);
    } finally {
      busy.current = false;
      setPending(false);
    }
  }

  return (
    <>
      {done && (
        <p class="notice ok" role="status" data-testid="modv-done">
          {t('modv.done')}
        </p>
      )}
      {error && !confirming && (
        <p class="error" role="alert" data-testid="modv-error">
          {t(error)}
        </p>
      )}
      <section class="card" data-testid="modv-incidents">
        <h2>
          {t('modv.title.incidents')} <span class="muted">({q.incidents.length})</span>
        </h2>
        {q.incidents.length === 0 && <p class="muted">{t('modv.empty.incidents')}</p>}
        {q.incidents.map((i) => (
          <div class="card" key={i.incident_id} data-testid="modv-incident" data-incident={i.incident_id} data-severity={i.severity} data-status={i.status}>
            <div class="row">
              <strong>{t(`incident.category.${i.category}` as MessageKey)}</strong>
              <span class={i.severity === 'urgent' ? 'badge warn' : 'badge'}>{t(`incident.severity.${i.severity}` as MessageKey)}</span>
            </div>
            <p>
              {t('modv.item.booking', { ref: shortRef(i.booking_id) })} · {t(`incident.status.${i.status}` as MessageKey)}
            </p>
            <p class="muted">
              {t(`modv.reporter.${i.reporter_role}` as MessageKey)} · {t(i.post_settlement ? 'modv.postSettlement' : i.blocking ? 'modv.blocking' : 'modv.nonBlocking')} ·{' '}
              {t(`modv.settlement.${i.settlement}` as MessageKey)}
            </p>
            {i.demo_notice && (
              <p class="notice warn" role="note" data-testid="modv-demo-notice">
                {t('visit.emergency.warning')}
              </p>
            )}
            {i.conflict_of_interest && <p class="muted" data-testid="modv-conflict">{t('modv.conflict')}</p>}
            <div class="btn-row">
              {i.allowed_actions.map((a) => (
                <button key={a} type="button" class="btn secondary" disabled={pending} onClick={() => (setError(null), setConfirming({ kind: 'incident', item: i, action: a }))} data-testid={`modv-${a}`}>
                  {t(`modv.action.${a}` as MessageKey)}
                </button>
              ))}
            </div>
          </div>
        ))}
      </section>
      <section class="card" data-testid="modv-visits">
        <h2>
          {t('modv.title.visits')} <span class="muted">({q.visits.length})</span>
        </h2>
        {q.visits.length === 0 && <p class="muted">{t('modv.empty.visits')}</p>}
        {q.visits.map((v) => (
          <div class="card" key={v.booking_id} data-testid="modv-visit" data-booking={v.booking_id} data-state={v.visit_state ?? ''}>
            <p>
              <strong>{t('modv.item.booking', { ref: shortRef(v.booking_id) })}</strong>
            </p>
            <p>{t(visitStatusKey({ effective_status: v.effective_status, visit: { state: v.visit_state, version: v.visit_version, phase: null, deadlines: null, actions_allowed: [] } }))}</p>
            {v.dispute && <p>{t('modv.dispute', { reason: t(`dispute.reason.${v.dispute.reason_code}` as MessageKey) })}</p>}
            {v.review_reason && <p>{t('modv.reason', { reason: t(`review.reason.${v.review_reason}` as MessageKey) })}</p>}
            <p>{t(moneyKey(v.money))}</p>
            <p class="muted">{t('modv.blockingCounts', { open: v.blocking_incidents.open, triaged: v.blocking_incidents.triaged })}</p>
            {v.payout_blocked_by && <p class="notice warn" data-testid="modv-payout-blocked">{t('modv.payoutBlocked')}</p>}
            {v.conflict_of_interest && <p class="muted" data-testid="modv-conflict">{t('modv.conflict')}</p>}
            <div class="btn-row">
              {v.allowed_actions.map((a) => (
                <button key={a} type="button" class={a === 'payout' ? 'btn' : 'btn secondary'} disabled={pending} onClick={() => (setError(null), setConfirming({ kind: 'resolve', item: v, outcome: a }))} data-testid={`modv-${a}`}>
                  {t(`modv.action.${a}` as MessageKey)}
                </button>
              ))}
            </div>
          </div>
        ))}
      </section>
      {confirming && (
        <ActionConfirm
          title={t(confirming.kind === 'resolve' ? (`modv.confirm.${confirming.outcome}` as MessageKey) : (`modv.confirm.${confirming.action}` as MessageKey))}
          confirmLabel={t(confirming.kind === 'resolve' ? (`modv.action.${confirming.outcome}` as MessageKey) : (`modv.action.${confirming.action}` as MessageKey))}
          danger={confirming.kind === 'resolve'}
          pending={pending}
          error={error ? t(error) : null}
          onCancel={() => setConfirming(null)}
          onConfirm={() => void submit(confirming)}
        >
          <p>{t('visit.confirm.body')}</p>
        </ActionConfirm>
      )}
    </>
  );
}
