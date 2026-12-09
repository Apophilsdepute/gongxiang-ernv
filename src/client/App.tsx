import { useCallback, useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { api } from './api.ts';
import { DemoBanner } from './components/DemoBanner.tsx';
import { AudienceCoach } from './components/AudienceCoach.tsx';
import { AudienceWelcome, captureEventCode } from './screens/AudienceWelcome.tsx';
import { Icon } from './components/Icon.tsx';
import { NavBar } from './components/NavBar.tsx';
import { TabBar } from './components/TabBar.tsx';
import { advance, applySync, beginSync, identityGeneration, isSynced, markUncertain, onIdentityChange, onSync, setResync } from './identity.ts';
import { I18nContext, type Locale, localeSearch, type MessageKey, parseLocale, translate } from './i18n.ts';
import { navigate, parseRoute, type Route, startRoute, useRoute } from './router.ts';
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
import { RecipientConfirm } from './screens/RecipientConfirm.tsx';
import { Booking } from './screens/Booking.tsx';
import { BookingChat, Conversation } from './screens/Conversation.tsx';
import { Messages } from './screens/Messages.tsx';
import { ModMessages } from './screens/ModMessages.tsx';
import { useUnread } from './messaging.ts';
import { Bookings } from './screens/Bookings.tsx';
import { OpsVisitConsent } from './screens/OpsVisitConsent.tsx';
import { Notices } from './screens/Notices.tsx';
import { OpsVisits } from './screens/OpsVisits.tsx';
import { Community, MyPosts } from './screens/Community.tsx';
import { Compose, EditPost } from './screens/Compose.tsx';
import { MediaAuth } from './screens/MediaAuth.tsx';
import { Member } from './screens/Member.tsx';
import { ModCommunity } from './screens/ModCommunity.tsx';
import { NotificationCenter } from './screens/NotificationCenter.tsx';
import { OpsMediaAuth } from './screens/OpsMediaAuth.tsx';
import { PostDetail } from './screens/PostDetail.tsx';
import { AppealDetail, Appeals } from './screens/Appeal.tsx';
import { Enforcement } from './screens/Enforcement.tsx';
import { Favorites } from './screens/Favorites.tsx';
import { ModAppeals } from './screens/ModAppeals.tsx';
import { ModEnforcement } from './screens/ModEnforcement.tsx';
import { ModReviews } from './screens/ModReviews.tsx';
import { Policy } from './screens/Policy.tsx';
import { Rewards } from './screens/Rewards.tsx';
import { PlanDetail, Plans } from './screens/RecurringPlan.tsx';
import { Review } from './screens/Review.tsx';
import { GUEST, type ScreenProps, type SessionInfo } from './session.ts';
import { useWide } from './layout.ts';
import brandIcon from './assets/brand/icon-192.png';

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
  // M08 (Batch 3)
  conversation: 'title.conversation',
  'booking-chat': 'title.conversation',
  'mod-messages': 'title.modMessages',
  // M09 (Batch 3)
  post: 'title.post',
  compose: 'title.compose',
  'post-edit': 'title.postEdit',
  member: 'title.member',
  'me-posts': 'title.mePosts',
  'media-auth': 'title.mediaAuth',
  'ops-media': 'title.opsMedia',
  'mod-community': 'title.modCommunity',
  notifications: 'title.notifications',
  // M10 (Batch 3)
  favorites: 'm10.title.favorites',
  plans: 'm10.title.plans',
  plan: 'm10.title.plan',
  review: 'm10.title.review',
  enforcement: 'm10.title.enforcement',
  appeal: 'm10.title.appeal',
  appeals: 'm10.title.appeals',
  'mod-enforcement': 'm10.title.modEnforcement',
  'mod-reviews': 'm10.title.modReviews',
  'mod-appeals': 'm10.title.modAppeals',
  policy: 'm10.title.policy',
  // RW-B2
  rewards: 'rw.title',
  'rewards-notices': 'rw.title',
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
  conversation: 'messages',
  'booking-chat': 'messages',
  'mod-messages': 'mod',
  // M09 (Batch 3)
  post: 'community',
  compose: 'community',
  'post-edit': 'me-posts',
  member: 'community',
  'me-posts': 'me',
  'media-auth': 'me',
  'ops-media': 'ops',
  'mod-community': 'me',
  // M10 (Batch 3)
  favorites: 'me',
  plans: 'me',
  plan: 'plans',
  review: 'bookings',
  enforcement: 'me',
  appeal: 'appeals',
  appeals: 'me',
  'mod-enforcement': 'mod',
  'mod-reviews': 'mod',
  'mod-appeals': 'mod',
  policy: 'me',
  // RW-B2
  rewards: 'me',
  'rewards-notices': 'me',
};

/** M08 screens whose private state is discarded on every identity change (IC-M8-4). */
const MESSAGING_ROUTES: ReadonlySet<Route> = new Set<Route>(['messages', 'conversation', 'booking-chat', 'mod-messages']);
/**
 * M09 (M09_PLAN.md §H): the M09 screens get the same three identity behaviours as the messaging screens —
 * route-entry session synchronization, the identity-keyed screen key, and the unsynced retry / focus refresh
 * while open. MESSAGING_ROUTES itself and every other accepted screen are unchanged.
 */
const M09_IDENTITY_ROUTES: ReadonlySet<Route> = new Set<Route>(['community', 'post', 'compose', 'post-edit', 'member', 'me-posts', 'media-auth', 'ops-media', 'mod-community', 'notifications']);
/**
 * M10 (Batch 3; report §0.4): the member-bound M10 screens get the same identity behaviours as the M09 screens
 * (their private state — reviews, appeals, plans, moderator evidence — never survives an identity change).
 */
const M10_IDENTITY_ROUTES: ReadonlySet<Route> = new Set<Route>(['favorites', 'plans', 'plan', 'review', 'enforcement', 'appeal', 'appeals', 'mod-enforcement', 'mod-reviews', 'mod-appeals']);
/** RW-B2: the rewards screens hold the viewer's own balance, coupons and code; the same identity behaviours apply. */
/** VI-4R: routes shown in the messaging split pane on wide screens (the inbox and an open thread). */
const SPLIT_ROUTES: ReadonlySet<Route> = new Set<Route>(['messages', 'conversation', 'booking-chat']);
const RW_IDENTITY_ROUTES: ReadonlySet<Route> = new Set<Route>(['rewards', 'rewards-notices']);
const identityRoute = (r: Route) => MESSAGING_ROUTES.has(r) || M09_IDENTITY_ROUTES.has(r) || M10_IDENTITY_ROUTES.has(r) || RW_IDENTITY_ROUTES.has(r);

function Screen({ route, param, ...props }: ScreenProps & { route: Route; param: string }) {
  switch (route) {
    case 'community':
      return <Community {...props} />;
    case 'post':
      return <PostDetail {...props} postId={param} />;
    case 'compose':
      return <Compose {...props} />;
    case 'post-edit':
      return <EditPost {...props} postId={param} />;
    case 'member':
      return <Member {...props} handle={param} />;
    case 'me-posts':
      return <MyPosts {...props} />;
    case 'media-auth':
      return <MediaAuth {...props} />;
    case 'ops-media':
      return <OpsMediaAuth {...props} />;
    case 'mod-community':
      return <ModCommunity {...props} />;
    case 'notifications':
      return <NotificationCenter {...props} />;
    // M10 (Batch 3)
    case 'favorites':
      return <Favorites {...props} />;
    case 'plans':
      return <Plans {...props} />;
    case 'plan':
      return <PlanDetail {...props} planId={param} />;
    case 'review':
      return <Review {...props} bookingId={param} />;
    case 'enforcement':
      return <Enforcement {...props} />;
    case 'appeal':
      return <AppealDetail {...props} appealId={param} />;
    case 'appeals':
      return <Appeals {...props} />;
    case 'mod-enforcement':
      return <ModEnforcement {...props} />;
    case 'mod-reviews':
      return <ModReviews {...props} />;
    case 'mod-appeals':
      return <ModAppeals {...props} />;
    case 'policy':
      return <Policy {...props} />;
    // RW-B2
    case 'rewards':
      return <Rewards {...props} />;
    case 'rewards-notices':
      return <Rewards {...props} initial="notices" />;
    case 'discover':
      return <Discover {...props} />;
    case 'messages':
      return <Messages {...props} />;
    case 'conversation':
      return <Conversation {...props} threadId={param} />;
    case 'booking-chat':
      return <BookingChat {...props} bookingId={param} />;
    case 'mod-messages':
      return <ModMessages {...props} />;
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

// AUTH-AUDIENCE-MVP: an event code arriving in the QR link's fragment is taken into memory before the router reads
// the hash (no effect on any other link).
if (typeof location !== 'undefined') captureEventCode();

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

  // M08 Batch 3: the identity generation keys the messaging screens, so every identity change discards
  // their private state (conversations, drafts, pending sends, retries, moderator evidence).
  const [identity, setIdentity] = useState(identityGeneration());
  const [syncs, setSyncs] = useState(0); // re-renders when the identity is re-established (FIX-1 review L2)
  const latest = useRef<SessionInfo>(GUEST);

  const refreshSession = useCallback(async () => {
    const seq = beginSync(); // concurrent refreshes may complete out of order
    const res = await api.get<SessionInfo>('/api/session');
    if (res.status === 0 || res.status >= 500) {
      // A transient failure is not an identity change: block mutations until the next good read (review L2).
      markUncertain();
      return latest.current;
    }
    const s = res.data ?? GUEST;
    if (!applySync(seq, `${s.operator}|${s.actingPersonaId ?? ''}`, res.status === 200 ? (res.generation ?? null) : null)) return latest.current;
    latest.current = s;
    setSession(s);
    return s;
  }, []);

  useEffect(() => {
    // Identity re-establishment refreshes the global session only while a messaging screen is open, so
    // accepted M01–M07 screens keep their behaviour (e.g. a stale tab learns of a reset on its next action).
    const onMessagingRoute = () => identityRoute(parseRoute(location.hash));
    setResync(() => {
      if (onMessagingRoute()) void refreshSession();
    });
    const offSync = onSync(() => setSyncs((n) => n + 1));
    const offIdentity = onIdentityChange(() => {
      setIdentity(identityGeneration());
      if (location.hash.startsWith('#/conversation/') || location.hash.startsWith('#/booking-chat/')) navigate('messages');
      // M09: private compose and edit drafts never carry over to another identity.
      else if (location.hash.startsWith('#/compose') || /^#\/post\/[^/]+\/edit$/.test(location.hash)) navigate('community');
    });
    void refreshSession();
    // A reset happened (here or in another tab): drop all client state and go to the start screen.
    const off = api.onEpochChange(async () => {
      advance(); // the reset cleared every acting persona on the server
      setGeneration((g) => g + 1);
      const s = await refreshSession();
      setResetNotice(true);
      navigate(startRoute(s));
    });
    const onVisible = () => document.visibilityState === 'visible' && void refreshSession();
    document.addEventListener('visibilitychange', onVisible);
    const onFocus = () => onMessagingRoute() && void refreshSession(); // messaging screens revalidate on focus too (review L7)
    addEventListener('focus', onFocus);
    return () => {
      removeEventListener('focus', onFocus);
      off();
      offIdentity();
      offSync();
      setResync(null);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, []);

  useEffect(() => {
    if (route !== 'ops') setResetNotice(false);
  }, [route]);

  // AUTH-M08-B3-FIX-1: entering a messaging screen after an identity change seen elsewhere (where no
  // session re-read happens, to keep accepted M01–M07 behaviour) re-reads the authoritative session first.
  const messaging = identityRoute(route);
  // Until the read succeeds (e.g. offline or 5xx), it is retried while a messaging screen is open (review M1).
  useEffect(() => {
    if (!messaging || isSynced()) return;
    let pending = false; // one read at a time: a hanging server never piles reads up (review L-new)
    const attempt = async () => {
      if (pending) return;
      pending = true;
      try {
        await refreshSession();
      } finally {
        pending = false;
      }
    };
    void attempt();
    const timer = setInterval(() => void attempt(), 2000);
    return () => clearInterval(timer);
  }, [messaging, identity, syncs]);

  // AUTH-AUDIENCE-MVP: the audience instance (the server says so). The tutorial's progress is component state only.
  const audience = session?.audience === true;
  const [coach, setCoach] = useState(false);
  const isConsoleRoute = route === 'demo' || route.startsWith('ops');
  useEffect(() => {
    if (audience && isConsoleRoute) navigate('community'); // no operator console exists on the audience instance
  }, [audience, isConsoleRoute]);
  const onJoined = useCallback(async () => {
    await refreshSession();
    setGeneration((g) => g + 1);
    setCoach(true);
    navigate('community');
  }, [refreshSession]);

  const unread = useUnread(Boolean(session?.actingPersonaId));
  const wide = useWide();
  const isConsole = route === 'demo' || route === 'ops' || route === 'ops-accounts' || route === 'ops-confirm' || route === 'ops-visit-consent' || route === 'ops-visits' || route === 'ops-media';
  if (audience && !session?.actingPersonaId) {
    return (
      <I18nContext.Provider value={i18n}>
        <div class="app aud-app" data-route="welcome">
          <DemoBanner />
          <main class="content">
            <AudienceWelcome onJoined={onJoined} />
          </main>
        </div>
      </I18nContext.Provider>
    );
  }
  return (
    <I18nContext.Provider value={i18n}>
      <div class="app" data-route={route}>
        <DemoBanner />
        <NavBar title={t(TITLES[route])} back={BACK[route]} brand={route === 'community' ? t('vi2a.brand') : undefined} />
        <main class="content route-in">
          {audience && (
            <div class="aud-strip" role="note" data-testid="aud-strip">
              {t('aud.notice.short')}
            </div>
          )}
          {resetNotice && route === 'ops' && (
            <div class="notice" role="status">
              {t('notice.reset')}
            </div>
          )}
          {session && !(messaging && !isSynced()) ? (
            wide && SPLIT_ROUTES.has(route) ? (
              /* VI-4R: on wide screens the existing inbox sits beside the open conversation (the same
                 components and routes; one business logic). On the inbox itself the detail pane is a hint. */
              <div class="split-pane" data-testid="split-pane">
                <section class="split-list" aria-label={t('vi4r.split.inbox')}>
                  <Screen key={`${generation}-${identity}-messages-pane`} route="messages" param="" session={session} refreshSession={refreshSession} />
                </section>
                <section class="split-detail">
                  {route === 'messages' ? (
                    <p class="muted split-hint" data-testid="split-hint">{t('vi4r.split.hint')}</p>
                  ) : (
                    <Screen
                      key={`${generation}-${identityRoute(route) ? identity : ''}-${route}-${param}`}
                      route={route}
                      param={param}
                      session={session}
                      refreshSession={refreshSession}
                    />
                  )}
                </section>
              </div>
            ) : (
              <Screen
                key={`${generation}-${identityRoute(route) ? identity : ''}-${route}-${param}`}
                route={route}
                param={param}
                session={session}
                refreshSession={refreshSession}
              />
            )
          ) : (
            <p class="muted">{t('common.loading')}</p>
          )}
        </main>
        {/* VI-2A: the operator strip and the tab bar share one docked footer in normal flow after the
            content, so the strip never covers content; its role, name, route and operator-only
            visibility are unchanged. The TabBar (and its publishing sheet) remounts on every identity,
            session or reset change. */}
        {!isConsole && (
          <div class="bottom-dock">
            {/* VI-4R: the sidebar's wordmark (desktop only; decorative, the page heading names the screen). */}
            <div class="side-brand" aria-hidden="true">
              <span class="side-brand-logo" data-testid="side-brand-logo" style={{ backgroundImage: `url(${brandIcon})` }} />
              <span class="side-brand-text">
                <span class="side-brand-name">{t('vi2a.brand')}</span>
                <span class="side-brand-slogan">{t('vi2a.hero.slogan')}</span>
              </span>
            </div>
            {session?.operator && (
              <a class="floating-ops" href="#/ops">
                <span>{t('ops.floating')}</span>
                <Icon name="chevron" size={20} />
              </a>
            )}
            <TabBar
              key={`${generation}-${identity}-${session?.operator ? 1 : 0}-${session?.actingPersonaId ?? ''}`}
              current={route}
              badges={{ messages: unread }}
              session={session}
            />
          </div>
        )}
        {audience && coach && <AudienceCoach onClose={() => setCoach(false)} />}
      </div>
    </I18nContext.Provider>
  );
}
