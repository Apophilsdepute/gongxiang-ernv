// M06 Batch 3 (T5): 我的预约 (#/bookings, B3-Q1). The caller's own bookings only (the server
// returns nothing else), grouped into active and closed; each opens #/booking/<id>.
import { useEffect } from 'preact/hooks';
import type { BookingList } from '../booking.ts';
import { useI18n } from '../i18n.ts';
import { useLive } from '../live.ts';
import type { ScreenProps } from '../session.ts';
import { BookingCard } from './bookingViews.tsx';

export function Bookings({ refreshSession }: ScreenProps) {
  const { t } = useI18n();
  const live = useLive<BookingList>('/api/bookings');
  useEffect(() => {
    if (live.status === 401) void refreshSession();
  }, [live.status]);
  if (live.status === null) return <p class="muted">{t('common.loading')}</p>;
  if (live.status === 401) return <p class="muted">{t('orders.noPersona')}</p>;
  if (live.status !== 200 || !live.data) return <p class="error">{t(live.status === 0 ? 'error.offline' : 'common.loadError')}</p>;
  // A confirmed visit whose scheduled time has ended is closed for this list.
  const isActive = (b: (typeof live.data.items)[number]) => b.status === 'pending' || (b.status === 'confirmed' && b.phase !== 'after_end');
  const active = live.data.items.filter(isActive);
  const closed = live.data.items.filter((b) => !isActive(b));
  return (
    <>
      {live.failing && (
        <p class="error" role="status">
          {t('error.offline')}
        </p>
      )}
      <p class="sim-badge">{t('bk.simulated')}</p>
      {live.data.items.length === 0 && (
        <div class="card empty" data-testid="bk-list-empty">
          <p>{t('bk.list.empty')}</p>
        </div>
      )}
      {active.length > 0 && (
        <div class="card" data-testid="bk-list-active">
          <h2>{t('bk.list.active')}</h2>
          {active.map((b) => (
            <BookingCard key={b.booking_id} b={b} />
          ))}
        </div>
      )}
      {closed.length > 0 && (
        <div class="card" data-testid="bk-list-closed">
          <h2>{t('bk.list.closed')}</h2>
          {closed.map((b) => (
            <BookingCard key={b.booking_id} b={b} />
          ))}
        </div>
      )}
    </>
  );
}
