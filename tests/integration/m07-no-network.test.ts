// M07 Batch 2 CP-6: no outbound network and no real-world side effect (N34 / P-18 / AT-22; N44).
// Static: no M07 Batch 2 module imports or calls any network, process or messaging API. Runtime: a full
// HTTP scenario including an emergency long after G, notices and the sweep makes no external
// connection or DNS lookup (the accepted test guard records every attempt). Scratch databases only.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { at } from '../support/bookings.ts';
import { actingAs, json, makeBookingApp, operatorOnly, pathA, type T } from '../support/bookings-http.ts';
import { blockedAttempts } from '../support/no-network.ts';

const M07_B2_FILES = ['src/store/visits.ts', 'src/store/clock.ts', 'src/server/routes/visits.ts', 'src/server/routes/ops-visits.ts'];
const FORBIDDEN = [
  /\bfetch\s*\(/,
  /from ['"]node:(http|https|http2|net|tls|dgram|dns|child_process|worker_threads)['"]/,
  /from ['"](http|https|net|tls|dgram|dns|child_process|axios|node-fetch|undici|nodemailer|ws)['"]/,
  /\bXMLHttpRequest\b/,
  /\bWebSocket\b/,
  /\bnew\s+URL\s*\(\s*['"]https?:/,
  /\bsendSms\b|\bsendMail\b|\bnotifyExternal\b/i,
];

describe('N34 / N44 static: the Batch 2 modules contain no network, process or messaging call', () => {
  for (const f of M07_B2_FILES) {
    it(f, () => {
      const src = readFileSync(join(process.cwd(), f), 'utf8');
      for (const re of FORBIDDEN) expect(re.test(src), `${f} ${re}`).toBe(false);
    });
  }
});

describe('N34 / N44 runtime: a full visit scenario with an emergency after G makes no external connection', () => {
  let t: T | undefined;
  afterEach(() => t?.cleanup());
  it('arrive, grant, check-in, emergency long after G, incident, sweep and clock: no blocked attempt is recorded', async () => {
    const before = blockedAttempts.length;
    t = makeBookingApp();
    const { bookingId } = pathA.confirmed(t);
    const chen = await actingAs(t, 'p-chen');
    const wang = await actingAs(t, 'p-wang');
    const v = () => ({ expectedVersion: (t!.store.db.prepare('SELECT version FROM visits WHERE booking_id = ?').get(bookingId) as { version: number } | undefined)?.version ?? 0 });
    t.set(at('2026-12-19T09:50'));
    expect((await chen.post(`/api/bookings/${bookingId}/visit/arrive`, v())).status).toBe(200);
    expect((await wang.post(`/api/bookings/${bookingId}/visit/arrival-decision`, { ...v(), decision: 'grant' })).status).toBe(200);
    t.set(at('2026-12-19T10:05'));
    expect((await chen.post(`/api/bookings/${bookingId}/visit/check-in`, v())).status).toBe(200);
    t.set(at('2026-12-19T16:00')); // long after G (13:00)
    const e = await json(await wang.post(`/api/bookings/${bookingId}/visit/emergency`, v()));
    expect(e).toMatchObject({ status: 200, body: { effective_status: 'needs_review' } }); // N44: accepted after G
    expect((await chen.post(`/api/bookings/${bookingId}/visit/incidents`, { category: 'safety_concern', severity: 'urgent' })).status).toBe(200);
    const ops = await operatorOnly(t);
    expect((await ops.post('/api/ops/sweep', {})).status).toBe(200);
    expect((await ops.post('/api/ops/clock', { advance: '1h' })).status).toBe(200);
    expect(t.store.db.prepare('SELECT count(*) AS n FROM mock_notifications').get()).toMatchObject({ n: expect.any(Number) });
    expect(blockedAttempts.slice(before)).toEqual([]);
  });
});
