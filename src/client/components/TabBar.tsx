import { useEffect, useRef, useState } from 'preact/hooks';
import { useI18n } from '../i18n.ts';
import { type Route, TABS } from '../router.ts';
import type { SessionInfo } from '../session.ts';
import { Icon, type IconName } from './Icon.tsx';
import { PublishSheet } from './PublishSheet.tsx';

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

/** VI-2A: one generic line icon per accepted tab (decorative; the label names the tab). */
const ICON: Partial<Record<Route, IconName>> = { community: 'home', discover: 'compass', messages: 'chat', me: 'person' };

/**
 * `badges`: a count shown on a tab (M08: unread messages and incoming requests; never a preview).
 * VI-2A: the four accepted tabs and their routes are unchanged; the central 发布 / Post control is a
 * button that opens the publishing sheet, not a fifth route or tab. The App remounts this bar on every
 * identity, session or reset change, which closes the sheet; a route change closes it too.
 */
export function TabBar({ current, badges = {}, session }: { current: Route; badges?: Partial<Record<Route, number>>; session: SessionInfo | null }) {
  const { t, locale } = useI18n();
  const active = TAB_OF[current] ?? current;
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => setOpen(false), [current]);
  const close = (restoreFocus: boolean) => {
    setOpen(false);
    if (restoreFocus) requestAnimationFrame(() => button.current?.focus());
  };
  const tab = (tab: (typeof TABS)[number]) => (
    <a
      key={tab.route}
      href={`#/${tab.route}`}
      class={tab.route === active ? 'tab active' : 'tab'}
      aria-current={tab.route === active ? 'page' : undefined}
    >
      {ICON[tab.route] && <Icon name={ICON[tab.route]!} class="tab-icon" filled={false} />}
      <span class="tab-label">{t(tab.key)}</span>
      {(badges[tab.route] ?? 0) > 0 && (
        <span class="tab-badge" data-testid={`tab-badge-${tab.route}`}>
          <span aria-hidden="true">{badges[tab.route]! > 99 ? '99+' : badges[tab.route]}</span>
          <span class="visually-hidden">{t('messages.badgeAria', { n: badges[tab.route]! })}</span>
        </span>
      )}
    </a>
  );
  return (
    <>
      <nav class={locale === 'en' ? 'tab-bar lang-en' : 'tab-bar'} aria-label={t('nav.main')}>
        {TABS.slice(0, 2).map(tab)}
        <button
          ref={button}
          type="button"
          class="tab-publish"
          data-testid="publish-open"
          aria-haspopup="dialog"
          aria-expanded={open}
          onClick={() => setOpen((o) => !o)}
        >
          <span class="tab-publish-mark">
            <Icon name="plus" size={26} />
          </span>
          <span class="tab-label">{t('vi2a.publish')}</span>
        </button>
        {TABS.slice(2).map(tab)}
      </nav>
      {open && session && <PublishSheet session={session} onClose={close} />}
    </>
  );
}
