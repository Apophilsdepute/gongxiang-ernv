// The only place the client talks to the server. Same-origin, relative /api/ paths only.
// Tracks the server's reset epoch so a reset (from any tab) clears stale client state.

/**
 * `generation` (M08 Batch 3, additive): the response's `X-Session-Generation` token, i.e. the identity
 * snapshot that response represents. Existing M01–M07 callers ignore it.
 */
export type ApiResult<T = unknown> = { status: number; data: T | null; generation?: string | null };

export function createApi(fetchImpl: typeof fetch = (input, init) => fetch(input, init)) {
  let epoch: string | null = null;
  const listeners = new Set<() => void>();

  async function request<T>(method: string, path: string, body?: unknown, extraHeaders?: Record<string, string>): Promise<ApiResult<T>> {
    if (!path.startsWith('/api/')) throw new Error('API paths must be relative /api/ paths');
    const init: RequestInit = { method, credentials: 'same-origin' };
    if (method !== 'GET') {
      // The server requires JSON + same Origin on every state-changing call.
      init.headers = { 'content-type': 'application/json', ...extraHeaders };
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
    return { status: res.status, data, generation: res.headers.get('x-session-generation') };
  }

  return {
    get: <T>(path: string) => request<T>('GET', path),
    post: <T>(path: string, body?: unknown) => request<T>('POST', path, body),
    patch: <T>(path: string, body?: unknown) => request<T>('PATCH', path, body),
    /** M08 Batch 3 (Option B): a mutation bound to the identity snapshot it was created under. */
    postBound: <T>(path: string, body: unknown, generation: string) => request<T>('POST', path, body, { 'x-expected-generation': generation }),
    /** M10 Batch 3 (D-M10-B3-1): the favorites routes are PUT / DELETE; the same identity binding as postBound. */
    putBound: <T>(path: string, body: unknown, generation: string) => request<T>('PUT', path, body, { 'x-expected-generation': generation }),
    deleteBound: <T>(path: string, body: unknown, generation: string) => request<T>('DELETE', path, body, { 'x-expected-generation': generation }),
    onEpochChange(listener: () => void): () => void {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

export const api = createApi();
