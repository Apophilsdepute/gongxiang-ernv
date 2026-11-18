// The only place the client talks to the server. Same-origin, relative /api/ paths only.
// Tracks the server's reset epoch so a reset (from any tab) clears stale client state.

export type ApiResult<T = unknown> = { status: number; data: T | null };

export function createApi(fetchImpl: typeof fetch = (input, init) => fetch(input, init)) {
  let epoch: string | null = null;
  const listeners = new Set<() => void>();

  async function request<T>(method: string, path: string, body?: unknown): Promise<ApiResult<T>> {
    if (!path.startsWith('/api/')) throw new Error('API paths must be relative /api/ paths');
    const init: RequestInit = { method, credentials: 'same-origin' };
    if (method !== 'GET') {
      // The server requires JSON + same Origin on every state-changing call.
      init.headers = { 'content-type': 'application/json' };
      init.body = JSON.stringify(body ?? {});
    }

    let res: Response;
    try {
      res = await fetchImpl(path, init);
    } catch {
      return { status: 0, data: null };
    }

    const next = res.headers.get('x-demo-epoch');
    if (next !== null) {
      const changed = epoch !== null && next !== epoch;
      epoch = next;
      if (changed) for (const l of listeners) l();
    }
    const data = (await res.json().catch(() => null)) as T | null;
    return { status: res.status, data };
  }

  return {
    get: <T>(path: string) => request<T>('GET', path),
    post: <T>(path: string, body?: unknown) => request<T>('POST', path, body),
    patch: <T>(path: string, body?: unknown) => request<T>('PATCH', path, body),
    onEpochChange(listener: () => void): () => void {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

export const api = createApi();
