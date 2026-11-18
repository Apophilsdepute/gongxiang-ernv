// Re-fetches a server resource while a screen is open, so a stale screen cannot keep
// showing data the server no longer allows (e.g. after a manager authorization is
// revoked or the account is restricted). The server stays the only authority: this
// just asks again and shows whatever it now answers, including 401/404.
import { useEffect, useState } from 'preact/hooks';
import { api } from './api.ts';

export const LIVE_INTERVAL_MS = 3000;

export type Live<T> = { status: number | null; data: T | null };

export function useLive<T>(path: string, intervalMs = LIVE_INTERVAL_MS): Live<T> {
  const [state, setState] = useState<Live<T>>({ status: null, data: null });
  useEffect(() => {
    let alive = true;
    const load = async () => {
      const res = await api.get<T>(path);
      if (alive) setState({ status: res.status, data: res.status === 200 ? res.data : null });
    };
    void load();
    const timer = setInterval(load, intervalMs);
    const onVisible = () => document.visibilityState === 'visible' && void load();
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      alive = false;
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [path, intervalMs]);
  return state;
}
