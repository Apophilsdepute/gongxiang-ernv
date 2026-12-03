import { useI18n } from '../i18n.ts';
import { type Route, TABS } from '../router.ts';

/** Sub-screens that belong to a tab (M04: C03/C05 belong to 发现). */
const TAB_OF: Partial<Record<Route, Route>> = {
  listing: 'discover',
  companion: 'discover',
  'companion-profile': 'discover',
  // M08 (Batch 3)
  conversation: 'messages',
  'booking-chat': 'messages',
  // M09 (Batch 3)
  post: 'community',
  compose: 'community',
  'post-edit': 'community',
  member: 'community',
  notifications: 'messages',
};

/** `badges`: a count shown on a tab (M08: unread messages and incoming requests; never a preview). */
export function TabBar({ current, badges = {} }: { current: Route; badges?: Partial<Record<Route, number>> }) {
  const { t } = useI18n();
  const active = TAB_OF[current] ?? current;
  return (
    <nav class="tab-bar" aria-label={t('nav.main')}>
      {TABS.map((tab) => (
        <a
          key={tab.route}
          href={`#/${tab.route}`}
          class={tab.route === active ? 'tab active' : 'tab'}
          aria-current={tab.route === active ? 'page' : undefined}
        >
          {t(tab.key)}
          {(badges[tab.route] ?? 0) > 0 && (
            <span class="tab-badge" data-testid={`tab-badge-${tab.route}`}>
              <span aria-hidden="true">{badges[tab.route]! > 99 ? '99+' : badges[tab.route]}</span>
              <span class="visually-hidden">{t('messages.badgeAria', { n: badges[tab.route]! })}</span>
            </span>
          )}
        </a>
      ))}
    </nav>
  );
}
