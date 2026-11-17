import { DemoBanner } from './components/DemoBanner.tsx';
import { NavBar } from './components/NavBar.tsx';
import { TabBar } from './components/TabBar.tsx';
import { type Route, useRoute } from './router.ts';
import { Placeholder } from './screens/Placeholder.tsx';

const TITLES: Record<Route, string> = {
  community: '社区',
  discover: '发现',
  messages: '消息',
  me: '我的',
  demo: '演示入口',
  ops: '演示控制台',
};

function Screen({ route }: { route: Route }) {
  switch (route) {
    case 'community':
      return <Placeholder title="社区动态" detail="这里将展示虚构的社区故事与动态。" milestone="M09" />;
    case 'discover':
      return <Placeholder title="发现陪伴" detail="这里将展示虚构的陪伴订单与陪伴者资料。" milestone="M03–M04" />;
    case 'messages':
      return <Placeholder title="消息" detail="这里将展示站内消息与消息请求。" milestone="M08" />;
    case 'me':
      return <Placeholder title="我的" detail="当前为访客。" milestone="M01 T9" />;
    case 'demo':
    case 'ops':
      return <Placeholder title={TITLES[route]} detail="仅限演示操作员。" milestone="M01 T9" />;
  }
}

export function App() {
  const route = useRoute();
  const isConsole = route === 'demo' || route === 'ops';
  return (
    <div class="app">
      <DemoBanner />
      <NavBar title={TITLES[route]} back={isConsole ? 'me' : undefined} />
      <main class="content">
        <Screen route={route} />
      </main>
      {!isConsole && <TabBar current={route} />}
    </div>
  );
}
