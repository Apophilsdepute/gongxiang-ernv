// Tiny hash router: no dependency, works when served from any local port.
import { useEffect, useState } from 'preact/hooks';
import type { MessageKey } from './i18n.ts';

export type Route = 'community' | 'discover' | 'messages' | 'me' | 'demo' | 'ops';

export const TABS = [
  { route: 'community', key: 'tab.community' },
  { route: 'discover', key: 'tab.discover' },
  { route: 'messages', key: 'tab.messages' },
  { route: 'me', key: 'tab.me' },
] as const satisfies readonly { route: Route; key: MessageKey }[];

const ROUTES: ReadonlySet<string> = new Set<Route>(['community', 'discover', 'messages', 'me', 'demo', 'ops']);

export function parseRoute(hash: string): Route {
  const r = hash.replace(/^#\/?/, '');
  return ROUTES.has(r) ? (r as Route) : 'community';
}

/** Where a session lands after a reset or when its state becomes stale. */
export function startRoute(session: { operator: boolean }): Route {
  return session.operator ? 'ops' : 'me';
}

export function navigate(route: Route): void {
  location.hash = `#/${route}`;
}

export function useRoute(): Route {
  const [route, setRoute] = useState(() => parseRoute(location.hash));
  useEffect(() => {
    const onChange = () => setRoute(parseRoute(location.hash));
    addEventListener('hashchange', onChange);
    return () => removeEventListener('hashchange', onChange);
  }, []);
  return route;
}
