// Re-fetches a server resource while a screen is open, so a stale screen cannot keep
// showing data the server no longer allows (e.g. after a manager authorization is
// revoked or the account is restricted). The server stays the only authority: this
// just asks again and shows whatever it now answers.
// - 401/403/404 are final for this screen: the data is dropped and polling stops.
//   (403 added in M03: a moderator who loses authority must not keep seeing case content.)
// - Out-of-order answers: an older answer never replaces a newer one, and nothing is
//   applied after a final denial (liveGate; M03 Batch 3 owner review correction).
// - A transient failure (offline, 5xx) keeps the last answer and sets `failing`, so one
//   dropped request does not blank the screen; the next successful poll clears it.
import { useEffect, useState } from 'preact/hooks';
import { api } from './api.ts';

export const LIVE_INTERVAL_MS = 3000;

export type Live<T> = { status: number | null; data: T | null; failing: boolean };

const isFinal = (status: number) => status === 401 || status === 403 || status === 404;

/**
 * Orders the answers of overlapping requests (interval + visibility can overlap): an answer
 * older than the last one applied is ignored, and after a final denial (401/403/404) nothing
 * is applied any more, so a late 200 can never bring back data the server already refused.
 */
export function liveGate() {
  let issued = 0;
  let applied = 0;
  let final = false;
  return {
    issue: () => ++issued,
    accept(seq: number, status: number): boolean {
      if (final || seq < applied) return false;
      applied = seq;
      if (isFinal(status)) final = true;
      return true;
    },
  };
}

export function useLive<T>(path: string, intervalMs = LIVE_INTERVAL_MS): Live<T> {
  const [state, setState] = useState<Live<T>>({ status: null, data: null, failing: false });
  useEffect(() => {
    let alive = true;
    const gate = liveGate();
    let timer: ReturnType<typeof setInterval> | undefined;
    const stop = () => {
      if (timer !== undefined) clearInterval(timer);
      timer = undefined;
      document.removeEventListener('visibilitychange', onVisible);
    };
    const load = async () => {
      const seq = gate.issue();
      const res = await api.get<T>(path);
      if (!alive || !gate.accept(seq, res.status)) return;
      if (res.status === 200) setState({ status: 200, data: res.data, failing: false });
      else if (isFinal(res.status)) {
        setState({ status: res.status, data: null, failing: false });
        stop();
      } else {
        setState((prev) => (prev.status === 200 ? { ...prev, failing: true } : { status: res.status, data: null, failing: true }));
      }
    };
    const onVisible = () => document.visibilityState === 'visible' && void load();
    void load();
    timer = setInterval(load, intervalMs);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      alive = false;
      stop();
    };
  }, [path, intervalMs]);
  return state;
}
