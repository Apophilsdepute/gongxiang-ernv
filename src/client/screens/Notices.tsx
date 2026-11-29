// M07 Batch 4 (AUTH-M07-B4 §9): 模拟通知 (#/notices). The acting account's own simulated, append-only
// notices from the read-only GET /api/me/notifications (server-scoped and eligibility-checked; the
// client sends no account id). Display only: no read/unread state, no deletion, no external delivery.
// A persona switch, reset or loss of access drops the list (useLive: 401/403/404 are final).
import { useEffect } from 'preact/hooks';
import { useI18n } from '../i18n.ts';
import { useLive } from '../live.ts';
import { hrefFor } from '../router.ts';
import type { ScreenProps } from '../session.ts';
import { beijingTime, dynKey, type NoticeList } from '../visit.ts';

export function Notices({ refreshSession }: ScreenProps) {
  const { t } = useI18n();
  const live = useLive<NoticeList>('/api/me/notifications');
  useEffect(() => {
    if (live.status === 401) void refreshSession();
  }, [live.status]);
  if (live.status === null) return <p class="muted">{t('common.loading')}</p>;
  if (live.status === 401) return <p class="muted">{t('orders.noPersona')}</p>;
  if (live.status !== 200 || !live.data || !Array.isArray(live.data.items)) return <p class="error">{t(live.status === 0 ? 'error.offline' : 'common.loadError')}</p>;
  const items = live.data.items;
  return (
    <>
      <p class="sim-badge" data-testid="notices-label">
        {t('notices.label')}
      </p>
      {items.length === 0 ? (
        <div class="card empty" data-testid="notices-empty">
          <p>{t('notices.empty')}</p>
        </div>
      ) : (
        <div class="card" data-testid="notices-list">
          {items.map((n) => (
            <a class="list-item" key={n.id} href={hrefFor('booking', n.booking_id)} data-testid="notice-item" data-type={n.type} data-booking={n.booking_id}>
              <span>
                <strong>{t(dynKey(`notice.type.${n.type}`, 'notices.label'))}</strong>
                <small>{beijingTime(n.at)}</small>
                <small class="muted">{t('notices.label')}</small>
              </span>
              <span class="chevron">›</span>
            </a>
          ))}
        </div>
      )}
    </>
  );
}
