// Minimal cookie-keeping client for app.request() tests. Sends same-origin JSON by default.
export const ORIGIN = 'http://localhost';

type Requester = { request: (path: string, init?: RequestInit) => Response | Promise<Response> };

export function client(app: Requester) {
  let sid: string | undefined;
  const c = {
    get sid() {
      return sid;
    },
    set sid(v: string | undefined) {
      sid = v;
    },
    async req(
      method: string,
      path: string,
      opts: { body?: unknown; headers?: Record<string, string>; cookie?: string } = {},
    ) {
      const headers: Record<string, string> = { ...opts.headers };
      if (method !== 'GET') {
        headers['content-type'] ??= 'application/json';
        headers.origin ??= ORIGIN;
      }
      const cookies = [sid ? `gx_sid=${sid}` : '', opts.cookie ?? ''].filter(Boolean).join('; ');
      if (cookies) headers.cookie = cookies;
      const res = await app.request(path, {
        method,
        headers,
        body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
      });
      // Like a browser: when several gx_sid cookies are set, the last one wins.
      for (const set of res.headers.getSetCookie()) {
        const m = set.match(/^gx_sid=([^;]*)/);
        if (m) sid = m[1] || undefined;
      }
      return res;
    },
    get: (path: string, opts?: { headers?: Record<string, string>; cookie?: string }) =>
      c.req('GET', path, opts),
    post: (path: string, body?: unknown, opts?: { headers?: Record<string, string>; cookie?: string }) =>
      c.req('POST', path, { ...opts, body }),
    async session() {
      return (await (await c.get('/api/session')).json()) as {
        operator: boolean;
        actingPersonaId: string | null;
      };
    },
  };
  return c;
}
