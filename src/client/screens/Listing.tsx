// C03 order detail for companions (M04 T5; WF_C03; PR-005, 022, 023; OD-M4-4, OD-M4-9).
// STRUCTURED fields only, exactly as GET /api/discover/orders/:ref returns them: no request
// text, no elder or requester name, no address (the API never sends them). Refreshes every
// ~3 s; any 401/403/404 drops the data for good (useLive), so an order that is closed,
// held, expired or no longer authorized disappears from an open screen with one generic
// message that never reveals why.
// M05 Batch 3 (T5): "Apply" opens the C04 structured application (time from the order's own slot
// or window, duration, whole-yuan price). B3-IC2: when C03 is no longer available, the screen
// offers the caller's OWN live negotiation for this listing (found in the caller-scoped
// GET /api/proposals), and otherwise the same generic "not available" message.
import { useEffect, useState } from 'preact/hooks';
import { api } from '../api.ts';
import type { ListingView } from '../discover.ts';
import { useI18n } from '../i18n.ts';
import { useLive } from '../live.ts';
import { codeLabel } from '../messages.ts';
import type { ScreenProps } from '../session.ts';
import { Icon } from '../components/Icon.tsx';
import { ActivityPhoto, categoryIcon, DiscoverDenied, DiscoverSkeleton } from './discoverViews.tsx';
import { datesBetween, listingStartOptions, ownLiveProposalForListing, parseYuan, type ProposalList } from '../negotiation.ts';
import { hrefFor } from '../router.ts';
import { DurationPrice, TermsFormShell, UncertainNotice, useCreateFlow, startText } from './negotiationViews.tsx';
import { useOrderText } from './orderViews.tsx';

export function Listing({ listingRef, refreshSession }: ScreenProps & { listingRef: string }) {
  const { t } = useI18n();
  const text = useOrderText();
  // An empty or malformed ref is never sent as typed (router drops it); it is simply "not available".
  const live = useLive<ListingView>(`/api/discover/orders/${listingRef || '-'}`);

  useEffect(() => {
    if (live.status === 401) void refreshSession();
  }, [live.status]);

  if (live.status === null) return <DiscoverSkeleton rows={1} detail />;
  if (live.status === 401 || live.status === 403 || live.status === 404 || live.status === 400) {
    return (
      <>
        <DiscoverDenied title={t('listing.denied.title')} body={t('listing.denied.body')} testId="listing-denied" />
        {live.status === 404 && listingRef && <OwnNegotiationLink listingRef={listingRef} />}
      </>
    );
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
        <div class="listing-head">
          <span class="disc-cat-icon large" aria-hidden="true">
            <Icon name={categoryIcon(o.category)} />
          </span>
          <div class="listing-head-text">
            <span class="muted">{t('order.category')}</span>
            <h2>{codeLabel(t, 'category', o.category)}</h2>
          </div>
        </div>
        <ActivityPhoto category={o.category} compact />
        <div class="listing-price">
          <span class="visually-hidden">{t('order.price')}</span>
          {o.price_fen === null ? (
            <strong>{t('common.notSet')}</strong>
          ) : (
            <>
              <strong class="price-figure">{text.price(o.price_fen)}</strong>
              <small class="muted">{t('vi2b.price.proposed')}</small>
            </>
          )}
        </div>
        <dl class="fact-list">
          <div class="fact">
            <Icon name="clock" />
            <dt>{t('order.duration')}</dt>
            <dd>{text.duration(o.duration_min)}</dd>
          </div>
          <div class="fact">
            <Icon name="calendar" />
            <dt>{t('order.schedule')}</dt>
            <dd>{text.schedule(o)}</dd>
          </div>
          <div class="fact">
            <Icon name="pin" />
            <dt>{t('order.area')}</dt>
            <dd>{text.area(o)}</dd>
          </div>
          <div class="fact">
            <Icon name="home" />
            <dt>{t('order.place')}</dt>
            <dd>{text.place(o.place_type)}</dd>
          </div>
        </dl>
        <p class="notice-inline callout" data-testid="listing-privacy">
          {t('listing.privacy')}
        </p>
        <p class="muted">{t('listing.structured')}</p>
      </div>
      <ApplyPanel listing={o} />
      <a class="btn secondary" href="#/discover">
        {t('listing.back')}
      </a>
    </>
  );
}

/** B3-IC2: a link to the caller's OWN live negotiation for this listing, if exactly one exists. */
function OwnNegotiationLink({ listingRef }: { listingRef: string }) {
  const { t } = useI18n();
  const [id, setId] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    void api.get<ProposalList>('/api/proposals').then((res) => {
      if (alive && res.status === 200) setId(ownLiveProposalForListing(res.data, listingRef));
    });
    return () => {
      alive = false;
    };
  }, [listingRef]);
  if (!id) return null;
  return (
    <a class="btn" href={hrefFor('proposal', id)} data-testid="listing-own-negotiation">
      {t('neg.existing')}
    </a>
  );
}

/** C04: the structured application form (B3-IC1 guarded create). */
function ApplyPanel({ listing }: { listing: ListingView }) {
  const { t } = useI18n();
  const text = useOrderText();
  const [open, setOpen] = useState(false);
  const [duration, setDuration] = useState(listing.duration_min ?? 60);
  const [price, setPrice] = useState(String(listing.price_fen === null ? 50 : Math.round(listing.price_fen / 100)));
  const options = listingStartOptions(listing, duration);
  const dates = listing.schedule_kind === 'flexible' && listing.window_from && listing.window_to ? datesBetween(listing.window_from, listing.window_to) : [];
  const [date, setDate] = useState(dates[0] ?? '');
  const timesOnDate = options.filter((o) => o.startsWith(`${date}T`)).map((o) => o.slice(11, 16));
  const [time, setTime] = useState('');
  const start = listing.schedule_kind === 'fixed' ? (options[0] ?? '') : date && time ? `${date}T${time}` : '';
  const priceYuan = parseYuan(price);
  const terms = { startLocal: start, durationMin: duration, priceFen: (priceYuan ?? 0) * 100 };
  const flow = useCreateFlow(`/api/discover/orders/${listing.ref}/proposals`, () =>
    start && priceYuan !== null ? { origin: 'order', listingRef: listing.ref, terms } : null,
  );
  if (!open) {
    return (
      <button type="button" class="btn" onClick={() => setOpen(true)} data-testid="listing-apply">
        {t('listing.apply')}
      </button>
    );
  }
  return (
    <>
      {flow.uncertain && <UncertainNotice state={flow.uncertain} foundId={flow.foundId} onRefresh={() => void flow.reconcile()} />}
      <TermsFormShell
        title={t('neg.apply.title')}
        pending={flow.pending}
        canSubmit={!flow.locked && priceYuan !== null && start !== '' && options.includes(start)}
        error={flow.error}
        onSubmit={() => void flow.submit(terms)}
        onCancel={() => setOpen(false)}
        testId="c04-form"
      >
        {listing.schedule_kind === 'fixed' ? (
          <p data-testid="c04-fixed">{t('neg.form.fixedSlot', { time: startText(start) })}</p>
        ) : (
          <>
            <label class="field">
              <span>{t('neg.form.date')}</span>
              <select value={date} onChange={(e) => (setDate(e.currentTarget.value), setTime(''))} data-testid="c04-date">
                {dates.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </label>
            <label class="field">
              <span>{t('neg.form.time')}</span>
              <select value={time} onChange={(e) => setTime(e.currentTarget.value)} data-testid="c04-time">
                <option value="">{t('neg.form.choose')}</option>
                {timesOnDate.map((x) => (
                  <option key={x} value={x}>
                    {x}
                  </option>
                ))}
              </select>
              {timesOnDate.length === 0 && <small class="muted">{t('neg.form.noTimes')}</small>}
            </label>
          </>
        )}
        <DurationPrice duration={duration} priceText={price} onDuration={(d) => (setDuration(d), setTime(''))} onPrice={setPrice} />
        <p class="muted">{t('disc.price', { price: text.price(listing.price_fen) })}</p>
      </TermsFormShell>
    </>
  );
}


