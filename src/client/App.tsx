import { useCallback, useEffect, useMemo, useState } from 'preact/hooks';
import { api } from './api.ts';
import { DemoBanner } from './components/DemoBanner.tsx';
import { NavBar } from './components/NavBar.tsx';
import { TabBar } from './components/TabBar.tsx';
import { I18nContext, type Locale, localeSearch, type MessageKey, parseLocale, translate } from './i18n.ts';
import { navigate, type Route, startRoute, useRoute } from './router.ts';
import { CompanionProfile, OwnCompanionProfile } from './screens/Companion.tsx';
import { D00 } from './screens/D00.tsx';
import { Discover } from './screens/Discover.tsx';
import { Family } from './screens/Family.tsx';
import { MeScreen } from './screens/Me.tsx';
import { ModCase, ModDesk } from './screens/Mod.tsx';
import { Listing } from './screens/Listing.tsx';
import { Negotiation } from './screens/Negotiation.tsx';
import { Negotiations } from './screens/Negotiations.tsx';
import { OPS } from './screens/OPS.tsx';
import { OpsAccounts } from './screens/OpsAccounts.tsx';
import { OrderDetail } from './screens/OrderDetail.tsx';
import { OrderForm } from './screens/OrderForm.tsx';
import { Orders } from './screens/Orders.tsx';
import { Placeholder } from './screens/Placeholder.tsx';
import { RecipientConfirm } from './screens/RecipientConfirm.tsx';
import { Booking } from './screens/Booking.tsx';
import { Bookings } from './screens/Bookings.tsx';
import { OpsVisitConsent } from './screens/OpsVisitConsent.tsx';
import { Notices } from './screens/Notices.tsx';
import { OpsVisits } from './screens/OpsVisits.tsx';
import { GUEST, type ScreenProps, type SessionInfo } from './session.ts';

const TITLES: Record<Route, MessageKey> = {
  community: 'tab.community',
  discover: 'tab.discover',
  messages: 'tab.messages',
  me: 'tab.me',
  demo: 'title.demo',
  ops: 'title.ops',
  family: 'title.family',
  'ops-accounts': 'title.opsAccounts',
  'ops-confirm': 'title.opsConfirm',
  orders: 'title.orders',
  'order-new': 'title.orderNew',
  'order-edit': 'title.orderEdit',
  order: 'title.order',
  mod: 'title.mod',
  'mod-case': 'title.modCase',
  listing: 'title.listing',
  companion: 'title.companion',
  'companion-profile': 'title.companionProfile',
  // M05 (Batch 3, B3-D1)
  proposal: 'title.proposal',
  negotiations: 'title.negotiations',
  // M06 (Batch 3, B3-Q1)
  booking: 'title.booking',
  bookings: 'title.bookings',
  'ops-visit-consent': 'title.opsVisitConsent',
  // M07 (Batch 4)
  notices: 'title.notices',
  'ops-visits': 'title.opsVisits',
};

/** Back-button target for screens that are not tabs. */
const BACK: Partial<Record<Route, Route>> = {
  demo: 'me',
  ops: 'me',
  family: 'me',
  'ops-accounts': 'ops',
  'ops-confirm': 'ops',
  orders: 'me',
  'order-new': 'orders',
  'order-edit': 'orders',
  order: 'orders',
  mod: 'me',
  'mod-case': 'mod',
  listing: 'discover',
  companion: 'discover',
  'companion-profile': 'discover',
  proposal: 'negotiations',
  negotiations: 'me',
  booking: 'bookings',
  bookings: 'me',
  'ops-visit-consent': 'ops',
  notices: 'me',
  'ops-visits': 'ops',
};

function Screen({ route, param, ...props }: ScreenProps & { route: Route; param: string }) {
  switch (route) {
    case 'community':
      return (
        <Placeholder title="placeholder.community.title" detail="placeholder.community.detail" milestone="M09" />
      );
    case 'discover':
      return <Discover {...props} />;
    case 'messages':
      return <Placeholder title="placeholder.messages.title" detail="placeholder.messages.detail" milestone="M08" />;
    case 'me':
      return <MeScreen {...props} />;
    case 'demo':
      return <D00 {...props} />;
    case 'ops':
      return <OPS {...props} />;
    case 'family':
      return <Family {...props} recipientId={param} />;
    case 'ops-accounts':
      return <OpsAccounts {...props} />;
    case 'ops-confirm':
      return <RecipientConfirm {...props} />;
    case 'orders':
      return <Orders {...props} />;
    case 'order-new':
      return <OrderForm {...props} orderId={null} />;
    case 'order-edit':
      return <OrderForm {...props} orderId={param} />;
    case 'order':
      return <OrderDetail {...props} orderId={param} />;
    case 'mod':
      return <ModDesk {...props} />;
    case 'mod-case':
      return <ModCase {...props} caseId={param} />;
    case 'listing':
      return <Listing {...props} listingRef={param} />;
    case 'companion':
      return <CompanionProfile {...props} profileId={param} />;
    case 'companion-profile':
      return <OwnCompanionProfile {...props} />;
    case 'proposal':
      return <Negotiation {...props} proposalId={param} />;
    case 'negotiations':
      return <Negotiations {...props} />;
    case 'booking':
      return <Booking {...props} bookingId={param} />;
    case 'bookings':
      return <Bookings {...props} />;
    case 'ops-visit-consent':
      return <OpsVisitConsent {...props} />;
    case 'notices':
      return <Notices {...props} />;
    case 'ops-visits':
      return <OpsVisits {...props} />;
  }
}

/** Language lives in the URL (?lang=en): survives reloads without browser storage. */
function useLocale() {
  const [locale, setLocaleState] = useState<Locale>(() => parseLocale(location.search));
  useEffect(() => {
    document.documentElement.lang = locale;
    document.title = translate(locale, 'app.title');
  }, [locale]);
  const setLocale = useCallback((next: Locale) => {
    // replaceState: no reload, so sessions, personas and unsaved form text are untouched.
    history.replaceState(history.state, '', location.pathname + localeSearch(location.search, next) + location.hash);
    setLocaleState(next);
  }, []);
  return { locale, setLocale };
}

export function App() {
  const { route, param } = useRoute();
  const { locale, setLocale } = useLocale();
  const i18n = useMemo(
    () => ({ locale, setLocale, t: (key: MessageKey, vars?: Record<string, string | number>) => translate(locale, key, vars) }),
    [locale, setLocale],
  );
  const { t } = i18n;
  const [session, setSession] = useState<SessionInfo | null>(null);
  const [resetNotice, setResetNotice] = useState(false);
  // Bumping this remounts every screen, discarding any per-screen state.
  const [generation, setGeneration] = useState(0);

  const refreshSession = useCallback(async () => {
    const res = await api.get<SessionInfo>('/api/session');
    const s = res.data ?? GUEST;
    setSession(s);
    return s;
  }, []);

  useEffect(() => {
    void refreshSession();
    // A reset happened (here or in another tab): drop all client state and go to the start screen.
    const off = api.onEpochChange(async () => {
      setGeneration((g) => g + 1);
      const s = await refreshSession();
      setResetNotice(true);
      navigate(startRoute(s));
    });
    const onVisible = () => document.visibilityState === 'visible' && void refreshSession();
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      off();
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, []);

  useEffect(() => {
    if (route !== 'ops') setResetNotice(false);
  }, [route]);

  const isConsole = route === 'demo' || route === 'ops' || route === 'ops-accounts' || route === 'ops-confirm' || route === 'ops-visit-consent' || route === 'ops-visits';
  return (
    <I18nContext.Provider value={i18n}>
      <div class="app">
        <DemoBanner />
        <NavBar title={t(TITLES[route])} back={BACK[route]} />
        <main class="content">
          {resetNotice && route === 'ops' && (
            <div class="notice" role="status">
              {t('notice.reset')}
            </div>
          )}
          {session ? (
            <Screen
              key={`${generation}-${route}-${param}`}
              route={route}
              param={param}
              session={session}
              refreshSession={refreshSession}
            />
          ) : (
            <p class="muted">{t('common.loading')}</p>
          )}
        </main>
        {session?.operator && !isConsole && (
          <a class="floating-ops" href="#/ops">
            {t('ops.floating')}
          </a>
        )}
        {!isConsole && <TabBar current={route} />}
      </div>
    </I18nContext.Provider>
  );
}
