import { useCallback, useEffect, useState } from 'preact/hooks';
import { api } from './api.ts';
import { DemoBanner } from './components/DemoBanner.tsx';
import { NavBar } from './components/NavBar.tsx';
import { TabBar } from './components/TabBar.tsx';
import { navigate, type Route, startRoute, useRoute } from './router.ts';
import { D00 } from './screens/D00.tsx';
import { MeScreen } from './screens/Me.tsx';
import { OPS } from './screens/OPS.tsx';
import { Placeholder } from './screens/Placeholder.tsx';
import { GUEST, type ScreenProps, type SessionInfo } from './session.ts';

const TITLES: Record<Route, string> = {
  community: '社区',
  discover: '发现',
  messages: '消息',
  me: '我的',
  demo: '演示入口',
  ops: '演示控制台',
};

function Screen({ route, ...props }: ScreenProps & { route: Route }) {
  switch (route) {
    case 'community':
      return <Placeholder title="社区动态" detail="这里将展示虚构的社区故事与动态。" milestone="M09" />;
    case 'discover':
      return <Placeholder title="发现陪伴" detail="这里将展示虚构的陪伴订单与陪伴者资料。" milestone="M03–M04" />;
    case 'messages':
      return <Placeholder title="消息" detail="这里将展示站内消息与消息请求。" milestone="M08" />;
    case 'me':
      return <MeScreen {...props} />;
    case 'demo':
      return <D00 {...props} />;
    case 'ops':
      return <OPS {...props} />;
  }
}

export function App() {
  const route = useRoute();
  const [session, setSession] = useState<SessionInfo | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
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
      setNotice('演示数据已重置为初始测试数据（fixture-v1）· 当前无模拟身份');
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
    if (route !== 'ops') setNotice(null);
  }, [route]);

  const isConsole = route === 'demo' || route === 'ops';
  return (
    <div class="app">
      <DemoBanner />
      <NavBar title={TITLES[route]} back={isConsole ? 'me' : undefined} />
      <main class="content">
        {notice && route === 'ops' && (
          <div class="notice" role="status">
            {notice}
          </div>
        )}
        {session ? (
          <Screen key={`${generation}-${route}`} route={route} session={session} refreshSession={refreshSession} />
        ) : (
          <p class="muted">正在加载…</p>
        )}
      </main>
      {session?.operator && !isConsole && (
        <a class="floating-ops" href="#/ops">
          返回演示控制台
        </a>
      )}
      {!isConsole && <TabBar current={route} />}
    </div>
  );
}
