// Tiny hash router: no dependency, works when served from any local port.
import { useEffect, useState } from 'preact/hooks';
import type { MessageKey } from './i18n.ts';

export type Route =
  | 'community'
  | 'discover'
  | 'messages'
  | 'me'
  | 'demo'
  | 'ops'
  | 'family'
  | 'ops-accounts'
  | 'ops-confirm';

export const TABS = [
  { route: 'community', key: 'tab.community' },
  { route: 'discover', key: 'tab.discover' },
  { route: 'messages', key: 'tab.messages' },
  { route: 'me', key: 'tab.me' },
] as const satisfies readonly { route: Route; key: MessageKey }[];

const ROUTES: ReadonlySet<string> = new Set<Route>([
  'community',
  'discover',
  'messages',
  'me',
  'demo',
  'ops',
  'family',
  'ops-accounts',
  'ops-confirm',
]);

/** Routes that take one parameter ("#/family/<recipient id>"); all others take none. */
const PARAM_ROUTES: ReadonlySet<string> = new Set<Route>(['family']);

export function parseRoute(hash: string): Route {
  const parts = hash.replace(/^#\/?/, '').split('/');
  const r = parts[0] ?? '';
  const shapeOk = parts.length === 1 || (parts.length === 2 && PARAM_ROUTES.has(r));
  return shapeOk && ROUTES.has(r) ? (r as Route) : 'community';
}

/** The record id after the route ("#/family/r-li" → "r-li"), or '' if absent or malformed. */
export function parseParam(hash: string): string {
  const parts = hash.replace(/^#\/?/, '').split('/');
  return parts.length === 2 && /^[a-z0-9-]{1,64}$/i.test(parts[1]!) ? parts[1]! : '';
}

/** Where a session lands after a reset or when its state becomes stale. */
export function startRoute(session: { operator: boolean }): Route {
  return session.operator ? 'ops' : 'me';
}

export function navigate(route: Route): void {
  location.hash = `#/${route}`;
}

/** Current route plus its parameter; re-renders when either changes. */
export function useRoute(): { route: Route; param: string } {
  const [hash, setHash] = useState(() => location.hash);
  useEffect(() => {
    const onChange = () => setHash(location.hash);
    addEventListener('hashchange', onChange);
    return () => removeEventListener('hashchange', onChange);
  }, []);
  return { route: parseRoute(hash), param: parseParam(hash) };
}
