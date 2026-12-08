// E01 我的陪伴需求 (WF_E01, M03 T6): the acting requester's own orders, grouped by status.
// The list is exactly what GET /api/orders returns for this session (refreshed every ~3 s),
// so revoked or ineligible access disappears from an open screen. No applications,
// companions, visits or payments here: those belong to later milestones.
import { useEffect } from 'preact/hooks';
import { useI18n } from '../i18n.ts';
import { useLive } from '../live.ts';
import { codeLabel, relationKey } from '../messages.ts';
import { hrefFor } from '../router.ts';
import type { ScreenProps } from '../session.ts';
import { Icon } from '../components/Icon.tsx';
import { categoryIcon } from './discoverViews.tsx';
import { DiscoverableBadge, type OrderView, StatusBadge, useOrderText } from './orderViews.tsx';

const GROUPS = ['draft', 'published', 'held', 'rejected', 'closed'] as const;

export function Orders({ refreshSession }: ScreenProps) {
  const { t } = useI18n();
  const text = useOrderText();
  const live = useLive<OrderView[]>('/api/orders');

  useEffect(() => {
    if (live.status === 401) void refreshSession();
  }, [live.status]);

  if (live.status === null) return <p class="muted">{t('common.loading')}</p>;
  if (live.status === 401) {
    return (
      <div class="card empty" data-testid="orders-no-persona">
        <p>{t('orders.noPersona')}</p>
        <a class="btn secondary" href="#/demo">
          {t('me.none.link')}
        </a>
      </div>
    );
  }
  if (live.status !== 200 || !live.data) {
    return <p class="error">{t(live.status === 0 ? 'error.offline' : 'common.loadError')}</p>;
  }

  const orders = live.data;
  return (
    <>
      {live.failing && (
        <p class="error" role="status">
          {t('error.offline')}
        </p>
      )}
      <p class="sim-badge">{t('sim.order')}</p>
      <a class="btn vi2d-create" href="#/orders/new" data-testid="order-create">
        <Icon name="plus" size={20} />
        <span>{t('orders.create')}</span>
      </a>
      {orders.length === 0 && (
        <div class="card empty">
          <p>{t('orders.empty')}</p>
        </div>
      )}
      {GROUPS.map((status) => {
        const items = orders.filter((o) => o.status === status);
        if (items.length === 0) return null;
        return (
          <section class="card" key={status} data-group={status}>
            <h2>
              {codeLabel(t, 'orderStatus', status)} <span class="muted">({items.length})</span>
            </h2>
            {items.map((o) => (
              <a class="list-item vi2d-order-row" key={o.id} href={hrefFor('order', o.id)} data-order={o.id}>
                <span class="disc-cat-icon">
                  <Icon name={categoryIcon(o.category)} size={20} />
                </span>
                <span class="vi2d-order-main">
                  <strong>{codeLabel(t, 'category', o.category)}</strong>
                  <small>
                    {t('orders.for', { name: o.recipient.display_name, relation: t(relationKey(o.recipient.relation)) })}
                  </small>
                  <small>
                    {text.area(o)} · {t('order.price')} {text.price(o.price_fen)}
                  </small>
                  <DiscoverableBadge discoverable={o.discoverable} />
                </span>
                <span class="list-end">
                  <StatusBadge status={o.status} />
                  <span class="chevron">{t('orders.view')} ›</span>
                </span>
              </a>
            ))}
          </section>
        );
      })}
      <p class="muted">{t('price.illustrative')}</p>
    </>
  );
}
