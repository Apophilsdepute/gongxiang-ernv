import { useI18n } from '../i18n.ts';
import { type Route, TABS } from '../router.ts';

/** Sub-screens that belong to a tab (M04: C03/C05 belong to 发现). */
const TAB_OF: Partial<Record<Route, Route>> = { listing: 'discover', companion: 'discover', 'companion-profile': 'discover' };

export function TabBar({ current }: { current: Route }) {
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
        </a>
      ))}
    </nav>
  );
}
