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
import { Icon } from '../components/Icon.tsx';
import { EmptyState, ThreadAvatar } from './messagingViews.tsx';
// VI-2C (AUTH-VI-2C): list rows with a neutral type icon and the time; still no read state (as accepted).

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
        <EmptyState icon="bell" text={t('notices.empty')} testId="notices-empty" />
      ) : (
        <div class="card chat-list" data-testid="notices-list">
          {items.map((n) => (
            <a class="list-item chat-row" key={n.id} href={hrefFor('booking', n.booking_id)} data-testid="notice-item" data-type={n.type} data-booking={n.booking_id}>
              <ThreadAvatar icon="calendar" />
              <span class="chat-main">
                <strong>{t(dynKey(`notice.type.${n.type}`, 'notices.label'))}</strong>
                <small>{beijingTime(n.at)}</small>
                <small class="muted">{t('notices.label')}</small>
              </span>
              <span class="chevron" aria-hidden="true">
                <Icon name="chevron" size={20} />
              </span>
            </a>
          ))}
        </div>
      )}
    </>
  );
}
