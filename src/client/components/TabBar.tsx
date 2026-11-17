import { useI18n } from '../i18n.ts';
import { type Route, TABS } from '../router.ts';

export function TabBar({ current }: { current: Route }) {
  const { t } = useI18n();
  return (
    <nav class="tab-bar" aria-label={t('nav.main')}>
      {TABS.map((tab) => (
        <a
          key={tab.route}
          href={`#/${tab.route}`}
          class={tab.route === current ? 'tab active' : 'tab'}
          aria-current={tab.route === current ? 'page' : undefined}
        >
          {t(tab.key)}
        </a>
      ))}
    </nav>
  );
}
