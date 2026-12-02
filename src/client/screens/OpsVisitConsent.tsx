// M06 Batch 3 (T5): OPS · 长者本人到访同意（模拟）(#/ops-visit-consent, B3-Q1; R1, OD-M6-2/3).
// Opening this screen asks the server to clear the operator's acting persona, so no persona —
// least of all the family manager — can be the actor of a recipient's visit consent. Only
// accountless recipients' bookings with an actionable decision are listed (B2-Q2 Option C), and
// only the decisions the server allows are offered. No price, no meeting detail, no decline count.
// Each decision simulates a consent obtained independently outside the app; it is never real.
import { useEffect, useRef, useState } from 'preact/hooks';
import { api } from '../api.ts';
import { announceIdentityChange } from '../identity.ts';
import { ActionConfirm } from '../components/ActionConfirm.tsx';
import { badgeOf, isUncertain, type OpsDecision, type OpsItem, type OpsList } from '../booking.ts';
import { type MessageKey, useI18n } from '../i18n.ts';
import { codeLabel } from '../messages.ts';
import type { ScreenProps } from '../session.ts';
import { badgeText, bookingError, venueLabel } from './bookingViews.tsx';
import { startText } from './negotiationViews.tsx';
import { useOrderText } from './orderViews.tsx';

export function OpsVisitConsent({ session, refreshSession }: ScreenProps) {
  const { t, locale } = useI18n();
  const text = useOrderText();
  const [items, setItems] = useState<OpsItem[] | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<MessageKey | null>(null);
  const [confirming, setConfirming] = useState<{ item: OpsItem; decision: OpsDecision } | null>(null);
  const [pending, setPending] = useState(false);
  const inFlight = useRef(false);

  async function open() {
    const res = await api.post<OpsList>('/api/ops/visit-consent/open');
    if (res.status === 200 && res.data && Array.isArray(res.data.items)) {
      setItems(res.data.items);
      setLoadError(false);
    } else setLoadError(true);
    if (res.status === 200) announceIdentityChange(); // M08 IC-M8-4: the server cleared the acting persona
    await refreshSession(); // the acting persona is now cleared on the server
  }
  useEffect(() => {
    if (session.operator) void open();
  }, []);

  async function decide(item: OpsItem, decision: OpsDecision) {
    if (inFlight.current) return;
    inFlight.current = true;
    setPending(true);
    setError(null);
    setNotice(null);
    try {
      const res = await api.post('/api/ops/visit-consent', { bookingId: item.booking_id, expectedVersion: item.version, decision });
      setConfirming(null);
      if (res.status === 200) setNotice('bk.ops.done');
      else if (isUncertain(res.status)) setNotice('bk.uncertain.action'); // never retried
      else setError(bookingError(t, res.status, res.data));
      await open();
    } finally {
      inFlight.current = false;
      setPending(false);
    }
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
      <div class="card sim-panel">
        <p class="sim-badge">{t('bk.ops.note')}</p>
        <p>{t('bk.ops.actor')}</p>
        <p class="muted">{t('bk.ops.scope')}</p>
      </div>
      {notice && (
        <p class="notice" role="status" data-testid="bk-ops-notice">
          {t(notice)}
        </p>
      )}
      {error && (
        <p class="error" role="alert" data-testid="bk-ops-error">
          {error}
        </p>
      )}
      {loadError && <p class="error">{t('common.loadError')}</p>}
      {items === null && !loadError && <p class="muted">{t('common.loading')}</p>}
      {items?.length === 0 && (
        <p class="muted" data-testid="bk-ops-empty">
          {t('bk.ops.empty')}
        </p>
      )}
      {items?.map((i) => (
        <div class="card" key={i.booking_id} data-testid="bk-ops-item" data-booking={i.booking_id} data-status={i.status}>
          <div class="row">
            <strong>{i.recipient_display_name}</strong>
            <span class="badge">{badgeText(t, badgeOf(i))}</span>
          </div>
          <p>
            {codeLabel(t, 'category', i.category)} · {startText(i.start_local)} · {text.duration(i.duration_min)}
          </p>
          <p>{venueLabel(locale, i)}</p>
          <p class="muted">{t('bk.companion', { alias: i.companion_alias })}</p>
          <div class="btn-row">
            {i.decisions_allowed.map((d) => (
              <button
                key={d}
                type="button"
                class={d === 'grant' ? 'btn' : 'btn secondary'}
                disabled={pending}
                onClick={() => setConfirming({ item: i, decision: d })}
                data-testid={`bk-ops-${d}`}
              >
                {t(`bk.ops.${d}` as MessageKey)}
              </button>
            ))}
          </div>
        </div>
      ))}
      {confirming && (
        <ActionConfirm
          title={t(`bk.ops.${confirming.decision}` as MessageKey)}
          confirmLabel={t(`bk.ops.${confirming.decision}` as MessageKey)}
          danger={confirming.decision !== 'grant'}
          pending={pending}
          error={null}
          onCancel={() => setConfirming(null)}
          onConfirm={() => void decide(confirming.item, confirming.decision)}
        >
          <p>{t('bk.ops.confirmBody', { name: confirming.item.recipient_display_name })}</p>
        </ActionConfirm>
      )}
    </>
  );
}
