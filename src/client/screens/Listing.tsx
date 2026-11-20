// C03 order detail for companions (M04 T5; WF_C03; PR-005, 022, 023; OD-M4-4, OD-M4-9).
// STRUCTURED fields only, exactly as GET /api/discover/orders/:ref returns them: no request
// text, no elder or requester name, no address (the API never sends them). Refreshes every
// ~3 s; any 401/403/404 drops the data for good (useLive), so an order that is closed,
// held, expired or no longer authorized disappears from an open screen with one generic
// message that never reveals why. "Apply" is a genuinely disabled M05 placeholder.
import { useEffect } from 'preact/hooks';
import type { ListingView } from '../discover.ts';
import { useI18n } from '../i18n.ts';
import { useLive } from '../live.ts';
import { codeLabel } from '../messages.ts';
import type { ScreenProps } from '../session.ts';
import { DisabledFutureAction, DiscoverDenied } from './discoverViews.tsx';
import { useOrderText } from './orderViews.tsx';

export function Listing({ listingRef, refreshSession }: ScreenProps & { listingRef: string }) {
  const { t } = useI18n();
  const text = useOrderText();
  // An empty or malformed ref is never sent as typed (router drops it); it is simply "not available".
  const live = useLive<ListingView>(`/api/discover/orders/${listingRef || '-'}`);

  useEffect(() => {
    if (live.status === 401) void refreshSession();
  }, [live.status]);

  if (live.status === null) return <p class="muted">{t('disc.loading')}</p>;
  if (live.status === 401 || live.status === 403 || live.status === 404 || live.status === 400) {
    return <DiscoverDenied title={t('listing.denied.title')} body={t('listing.denied.body')} testId="listing-denied" />;
  }
  if (live.status !== 200 || !live.data) return <p class="error">{t(live.status === 0 ? 'error.offline' : 'common.loadError')}</p>;
  const o = live.data;

  return (
    <>
      {live.failing && (
        <p class="error" role="status">
          {t('error.offline')}
        </p>
      )}
      <div class="card" data-testid="listing-detail" data-ref={o.ref}>
        <p class="sim-badge">{t('disc.sim')}</p>
        <div class="row">
          <span>{t('order.category')}</span>
          <strong>{codeLabel(t, 'category', o.category)}</strong>
        </div>
        <div class="row">
          <span>{t('order.duration')}</span>
          <strong>{text.duration(o.duration_min)}</strong>
        </div>
        <div class="row wrap">
          <span>{t('order.schedule')}</span>
          <strong>{text.schedule(o)}</strong>
        </div>
        <div class="row">
          <span>{t('order.area')}</span>
          <strong>{text.area(o)}</strong>
        </div>
        <div class="row">
          <span>{t('order.place')}</span>
          <strong>{text.place(o.place_type)}</strong>
        </div>
        <div class="row wrap">
          <span>{t('order.price')}</span>
          <strong>{o.price_fen === null ? t('common.notSet') : t('disc.price', { price: text.price(o.price_fen) })}</strong>
        </div>
        <p class="notice-inline" data-testid="listing-privacy">
          {t('listing.privacy')}
        </p>
        <p class="muted">{t('listing.structured')}</p>
      </div>
      <DisabledFutureAction label={t('listing.apply')} note={t('listing.applyNote')} testId="listing-apply" />
      <a class="btn secondary" href="#/discover">
        {t('listing.back')}
      </a>
    </>
  );
}
