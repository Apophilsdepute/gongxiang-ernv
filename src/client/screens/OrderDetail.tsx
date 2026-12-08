// Order detail (M03 T6). Refreshes every ~3 s (useLive), so an already-open screen drops
// the order as soon as the server stops allowing it (manager revoked, eligibility lost):
// a 401/404 becomes the generic "no access or order not found" state, never a hint that
// the record exists. Edit/submit/close are offered only when the server says can_modify;
// the server re-checks every action anyway.
import { useEffect, useRef, useState } from 'preact/hooks';
import { api } from '../api.ts';
import { ActionConfirm } from '../components/ActionConfirm.tsx';
import { useI18n } from '../i18n.ts';
import { useLive } from '../live.ts';
import { apiErrorMessage, codeLabel, relationKey } from '../messages.ts';
import { hrefFor } from '../router.ts';
import type { ScreenProps } from '../session.ts';
import { Icon } from '../components/Icon.tsx';
import { categoryIcon } from './discoverViews.tsx';
import { DiscoverableBadge, Fact, OrderDenied, type OrderView, RuleList, StatusBadge, useOrderText } from './orderViews.tsx';
import type { ProposalList } from '../negotiation.ts';
import { ProposalCard } from './negotiationViews.tsx';

export function OrderDetail({ orderId, refreshSession }: ScreenProps & { orderId: string }) {
  const { t } = useI18n();
  const text = useOrderText();
  // An empty or malformed id is never sent as typed; it is simply "no access".
  const live = useLive<OrderView>(`/api/orders/${orderId || '-'}`);
  const busy = useRef(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [closing, setClosing] = useState(false);
  const [override, setOverride] = useState<OrderView | null>(null);

  useEffect(() => {
    if (live.status === 401) void refreshSession();
  }, [live.status]);
  // A newer poll result replaces the local result of the last action.
  useEffect(() => setOverride(null), [live.data]);

  if (live.status === null) return <p class="muted">{t('common.loading')}</p>;
  if (live.status === 404 || live.status === 401) return <OrderDenied />;
  if (live.status !== 200 || !live.data) return <p class="error">{t(live.status === 0 ? 'error.offline' : 'common.loadError')}</p>;

  const o = override ?? live.data;

  async function act(path: 'submit' | 'close') {
    if (busy.current) return; // double-click guard
    busy.current = true;
    setPending(true);
    setError(null);
    try {
      const res = await api.post<OrderView>(`/api/orders/${o.id}/${path}`, { expectedRevision: o.revision });
      if (res.status === 200 && res.data) {
        setOverride(res.data);
        setClosing(false);
      } else if (res.status === 401) {
        void refreshSession();
      } else {
        setError(apiErrorMessage(t, res.status, res.data).message);
      }
    } finally {
      busy.current = false;
      setPending(false);
    }
  }

  const editable = o.can_modify && ['draft', 'published', 'held'].includes(o.status);
  return (
    <>
      {live.failing && (
        <p class="error" role="status">
          {t('error.offline')}
        </p>
      )}
      {/* VI-2D (007G): activity first, then the budget, then the facts. Every value is the
          server's own projection; the single status badge stays inside order-detail. */}
      <div class="card vi2d-order" data-testid="order-detail">
        <p class="sim-badge">{t('sim.order')}</p>
        <div class="vi2d-head">
          <span class="disc-cat-icon large">
            <Icon name={categoryIcon(o.category)} size={32} />
          </span>
          <div class="vi2d-head-text">
            <h2>{codeLabel(t, 'category', o.category)}</h2>
            <div class="vi2d-head-meta">
              <StatusBadge status={o.status} />
              <span class="muted" data-testid="order-revision">
                {t('order.revision', { n: o.revision })}
              </span>
            </div>
          </div>
        </div>
        <div class="vi2d-amount">
          <span class="vi2d-amount-label">{t('vi2d.order.budget')}</span>
          <strong class="price-figure">{text.price(o.price_fen)}</strong>
          <small class="muted">{t('price.illustrative')}</small>
        </div>
        <div class="vi2d-facts" role="group" aria-label={t('vi2d.facts.aria')}>
          <Fact icon="calendar" label={t('order.schedule')}>
            {text.schedule(o)}
          </Fact>
          <Fact icon="clock" label={t('order.duration')}>
            {text.duration(o.duration_min)}
          </Fact>
          <Fact icon="map" label={t('order.area')}>
            {text.area(o)}
          </Fact>
          <Fact icon="pin" label={t('order.place')}>
            {text.place(o.place_type)}
          </Fact>
          <Fact icon="people" label={t('order.recipient')}>
            {o.recipient.display_name} · {t(relationKey(o.recipient.relation))}
          </Fact>
        </div>
        <h3 class="sub-title">{t('order.description')}</h3>
        {/* User-entered fictional text: plain text node, never HTML. */}
        <p class="bio" data-testid="order-description">
          {o.description || t('order.noDescription')}
        </p>
        <p class="notice-inline">{t('privacy.area')}</p>
        <p>
          <DiscoverableBadge discoverable={o.discoverable} />
        </p>
      </div>

      <Applicants orderId={o.id} />

      <div class="card" data-testid="screening">
        <h2>{t('screen.title')}</h2>
        <p class="sim-badge">{t('screen.note')}</p>
        {o.screening === null ? (
          <p class="muted">{t('screen.none')}</p>
        ) : (
          <>
            <p data-outcome={o.screening.outcome}>
              <strong>{codeLabel(t, 'outcome', o.screening.outcome)}</strong>
            </p>
            {o.screening.rule_ids.length > 0 && <h3 class="sub-title">{t('screen.rules')}</h3>}
            <RuleList ruleIds={o.screening.rule_ids} />
          </>
        )}
      </div>

      {o.moderation && (
        <div class="card" data-testid="moderation">
          <h2>{t('moderation.title')}</h2>
          <p data-mstate={o.moderation.state}>
            <strong>{codeLabel(t, 'mstate', o.moderation.state)}</strong>
          </p>
          {o.moderation.reason_code && o.moderation.state === 'rejected' && (
            <p data-reason={o.moderation.reason_code}>
              {t('moderation.reason')}: {codeLabel(t, 'reason', o.moderation.reason_code)}
            </p>
          )}
          {o.moderation.state === 'pending_review' && o.moderation.severity === 'prohibited' && (
            <p class="muted">{t('moderation.prohibitedHint')}</p>
          )}
        </div>
      )}

      {error && !closing && (
        <p class="error" role="alert" data-testid="detail-error">
          {error}
        </p>
      )}
      {editable ? (
        <div class="btn-col vi2d-actions">
          <a class="btn secondary" href={hrefFor('order-edit', o.id)} data-testid="order-edit">
            {t('order.edit')}
          </a>
          {o.status === 'draft' && (
            <button
              type="button"
              class={pending ? 'btn is-pending' : 'btn'}
              aria-busy={pending}
              onClick={() => act('submit')}
              disabled={pending}
              data-testid="order-detail-submit"
            >
              {pending && <span class="spinner" aria-hidden="true" />}
              <span>{pending ? t('confirm.pending') : t('order.submit')}</span>
            </button>
          )}
          <button type="button" class="btn secondary danger-quiet" onClick={() => setClosing(true)} disabled={pending} data-testid="order-close">
            {t('order.close')}
          </button>
        </div>
      ) : (
        <p class="muted" data-testid="order-readonly-note">
          {t('order.readOnly')}
        </p>
      )}
      <a class="btn secondary" href="#/orders">
        {t('order.denied.back')}
      </a>
      {closing && (
        <ActionConfirm
          title={t('order.close.title')}
          confirmLabel={t('order.close')}
          danger
          pending={pending}
          error={error}
          onCancel={() => setClosing(false)}
          onConfirm={() => act('close')}
        >
          <p>{t('order.close.body')}</p>
        </ActionConfirm>
      )}
    </>
  );
}

/**
 * M05 E03 (B2-D1): applications and negotiations for the requester's own order, from
 * GET /api/orders/:id/proposals (exact M03 canReadOrder gate). Any refusal hides the section.
 */
function Applicants({ orderId }: { orderId: string }) {
  const { t } = useI18n();
  const live = useLive<ProposalList>(`/api/orders/${orderId}/proposals`);
  if (live.status !== 200 || !live.data) return null;
  return (
    <div class="card" data-testid="e03">
      <h2>
        {t('neg.e03.title')}
        {live.data.items.length > 0 && <span class="muted"> ({live.data.items.length})</span>}
      </h2>
      {live.data.items.length === 0 ? (
        <p class="muted" data-testid="e03-empty">
          {t('neg.e03.empty')}
        </p>
      ) : (
        live.data.items.map((p) => <ProposalCard key={p.proposal_id} p={p} />)
      )}
    </div>
  );
}
