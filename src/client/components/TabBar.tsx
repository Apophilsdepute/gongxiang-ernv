import { type Route, TABS } from '../router.ts';

export function TabBar({ current }: { current: Route }) {
  return (
    <nav class="tab-bar" aria-label="主导航">
      {TABS.map((t) => (
        <a
          key={t.route}
          href={`#/${t.route}`}
          class={t.route === current ? 'tab active' : 'tab'}
          aria-current={t.route === current ? 'page' : undefined}
        >
          {t.label}
        </a>
      ))}
    </nav>
  );
}
